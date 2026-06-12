import Fastify from 'fastify';
import cors from '@fastify/cors';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { initDatabase } from '@mycontext/db';
import {
  loadConfig,
  saveConfig,
  scanForIngest,
  explore,
  JobRunner,
  ensureVaultSkeleton,
  hashExistsInDb,
  createJobRecord,
  insertJobFiles,
  appendLog,
  testLlmConnection,
  loadApiKey,
  saveApiKey,
  isApiKeySet,
  ensureDevKeySynced,
  readFileContent,
  writeFolderManifestForJob,
  refreshVaultViews,
} from '@mycontext/core';
import { contentHash } from '@mycontext/shared/node';
import type { AppConfig, IngestSubmitRequest } from '@mycontext/shared';

let jobRunner: JobRunner | null = null;

export async function createServer() {
  ensureDevKeySynced();
  const config = loadConfig();
  if (!fs.existsSync(path.join(process.env.APPDATA ?? '.', 'MyContext', 'config.json'))) {
    saveConfig(config);
  }
  const db = initDatabase();
  ensureVaultSkeleton(config.paths.vaultOutput);

  jobRunner = new JobRunner({ db, concurrency: config.queue.concurrency });

  const app = Fastify({ logger: true });
  await app.register(cors, { origin: true });

  app.get('/health', async () => ({ ok: true }));

  app.get('/api/stats', async () => {
    const recent = db
      .prepare(
        `SELECT id, status, source_path AS sourcePath, file_count AS fileCount, created_at AS createdAt, completed_at AS completedAt
         FROM ingestion_jobs ORDER BY created_at DESC LIMIT 5`,
      )
      .all();
    return {
      objectCount: (db.prepare('SELECT COUNT(*) AS c FROM ingestion_jobs').get() as { c: number }).c,
      entityCount: (db.prepare(`SELECT COUNT(*) AS c FROM nodes WHERE kind != 'document'`).get() as { c: number }).c,
      documentCount: (db.prepare(`SELECT COUNT(*) AS c FROM nodes WHERE kind = 'document'`).get() as { c: number }).c,
      categoryDistribution: [],
      recentJobs: recent,
    };
  });

  app.post<{ Body: { paths: string[] } }>('/api/ingest/scan', async (req) => {
    return scanForIngest(req.body.paths ?? [], config.paths.originDocument, (h) => hashExistsInDb(db, h));
  });

  app.post<{ Body: IngestSubmitRequest }>('/api/ingest/submit', async (req) => {
    const paths = req.body.paths ?? [];
    if (paths.length === 0) return { error: 'paths required' };
    const scan = scanForIngest(paths, config.paths.originDocument, (h) => hashExistsInDb(db, h));
    const jobId = randomUUID();
    let sourceType = 'file';
    try {
      if (paths.length === 1 && fs.statSync(paths[0]).isDirectory()) sourceType = 'folder';
    } catch {
      /* keep file */
    }

    createJobRecord(db, jobId, paths[0] ?? '', sourceType, scan.summary);

    const withHash = scan.files.map((f) => {
      let contentHashVal = 'skipped';
      try {
        if (f.skipReason !== 'file_too_large' && f.skipReason !== 'unsupported_type') {
          contentHashVal = contentHash(readFileContent(f.path));
        }
      } catch {
        contentHashVal = 'error';
      }
      return { ...f, contentHash: contentHashVal };
    });
    insertJobFiles(db, jobId, withHash);

    const pending = withHash.some((f) => f.admission !== 'dropped' && f.skipReason !== 'hash_unchanged' && f.skipReason !== 'file_too_large');
    if (pending) {
      jobRunner!.enqueue(jobId);
    } else {
      if (sourceType === 'folder') {
        writeFolderManifestForJob(db, config, jobId);
      }
      refreshVaultViews(db, config.paths.vaultOutput);
      db.prepare(`UPDATE ingestion_jobs SET status = 'completed', completed_at = datetime('now') WHERE id = ?`).run(jobId);
    }

    appendLog(db, 'info', 'Job submitted', jobId, { paths });
    return { jobId };
  });

  app.get<{ Querystring: { q?: string } }>('/api/explore', async (req) => explore(db, req.query.q ?? ''));

  app.get<{ Querystring: { status?: string; limit?: string } }>('/api/jobs', async (req) => {
    const limit = Number(req.query.limit ?? 50);
    if (req.query.status) {
      return db
        .prepare(
          `SELECT id, status, source_path AS sourcePath, file_count AS fileCount, created_at AS createdAt, completed_at AS completedAt, error
           FROM ingestion_jobs WHERE status = ? ORDER BY created_at DESC LIMIT ?`,
        )
        .all(req.query.status, limit);
    }
    return db
      .prepare(
        `SELECT id, status, source_path AS sourcePath, file_count AS fileCount, created_at AS createdAt, completed_at AS completedAt, error
         FROM ingestion_jobs ORDER BY created_at DESC LIMIT ?`,
      )
      .all(limit);
  });

  app.get<{ Params: { id: string } }>('/api/jobs/:id', async (req) => {
    const job = db.prepare(`SELECT * FROM ingestion_jobs WHERE id = ?`).get(req.params.id) as Record<string, unknown> | undefined;
    const files = db.prepare(`SELECT * FROM job_files WHERE job_id = ?`).all(req.params.id);
    const logs = db
      .prepare(`SELECT * FROM app_logs WHERE job_id = ? ORDER BY created_at DESC LIMIT 100`)
      .all(req.params.id);
    const manifestVaultPath = job?.manifest_vault_path as string | undefined;
    return {
      job: job
        ? {
            ...job,
            sourcePath: job.source_path,
            sourceType: job.source_type,
            fileCount: job.file_count,
            createdAt: job.created_at,
            completedAt: job.completed_at,
            manifestVaultPath,
          }
        : null,
      files,
      logs,
    };
  });

  app.post<{ Params: { id: string } }>('/api/jobs/:id/retry', async (req) => {
    db.prepare(`UPDATE job_files SET status = 'pending', error = NULL WHERE job_id = ? AND status = 'error'`).run(req.params.id);
    db.prepare(`UPDATE ingestion_jobs SET status = 'pending', error = NULL, completed_at = NULL WHERE id = ?`).run(req.params.id);
    jobRunner!.enqueue(req.params.id);
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>('/api/jobs/:id/cancel', async (req) => {
    db.prepare(`UPDATE ingestion_jobs SET status = 'cancelled' WHERE id = ? AND status = 'pending'`).run(req.params.id);
    return { ok: true };
  });

  app.get<{ Querystring: { jobId?: string; level?: string } }>('/api/logs', async (req) => {
    if (req.query.jobId) {
      return db
        .prepare(`SELECT * FROM app_logs WHERE job_id = ? ORDER BY created_at DESC LIMIT 200`)
        .all(req.query.jobId);
    }
    return db.prepare(`SELECT * FROM app_logs ORDER BY created_at DESC LIMIT 200`).all();
  });

  app.get('/api/config', async () => {
    const cfg = loadConfig();
    return {
      llm: { ...cfg.llm, apiKeySet: isApiKeySet() },
      paths: cfg.paths,
      queue: cfg.queue,
      server: cfg.server,
    };
  });

  app.put<{ Body: Partial<AppConfig> & { apiKey?: string } }>('/api/config', async (req) => {
    const current = loadConfig();
    const next: AppConfig = {
      llm: { ...current.llm, ...req.body.llm },
      paths: { ...current.paths, ...req.body.paths },
      queue: { ...current.queue, ...req.body.queue },
      server: { ...current.server, ...req.body.server },
    };
    saveConfig(next);
    if (req.body.apiKey) saveApiKey(req.body.apiKey);
    if (jobRunner) jobRunner = new JobRunner({ db, concurrency: next.queue.concurrency });
    return { ok: true };
  });

  app.post<{ Body: { apiKey?: string } }>('/api/config/test-llm', async (req) => {
    const cfg = loadConfig();
    const key = req.body?.apiKey?.trim() || loadApiKey();
    if (!key) return { ok: false, error: 'API Key 未配置' };
    try {
      const ok = await testLlmConnection(cfg, key);
      return ok ? { ok: true } : { ok: false, error: '模型未返回 OK' };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: message };
    }
  });

  return { app, config, db };
}

export async function startServer(port = 3721) {
  const { app, config } = await createServer();
  await app.listen({ port: config.server.port || port, host: '127.0.0.1' });
  return app;
}

const isDirectRun = process.argv[1]?.includes('index.ts') || process.argv[1]?.includes('index.js');
if (isDirectRun) {
  startServer().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
