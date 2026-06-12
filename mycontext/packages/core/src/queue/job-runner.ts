import type Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { contentHash, fileSlug } from '@mycontext/shared/node';
import type { AppConfig } from '@mycontext/shared';
import { loadConfig } from '../config/store.js';
import { loadApiKey } from '../config/secrets.js';
import { copyToOrigin } from '../scanner/copy.js';
import { readFileContent } from '../scanner/ingest-scanner.js';
import { describeImage, extractDocument } from '../extract/pipeline.js';
import { writeDocument, upsertEntityCard, touchIndex } from '../vault/writer.js';
import { refreshVaultViews } from '../vault/summaries.js';
import { indexExtraction, recordFileHash, upsertDocumentNode } from '../graph/indexer.js';
import { appendLog } from './job-store.js';
import { writeFolderManifestForJob } from './folder-manifest.js';

export interface JobRunnerDeps {
  db: Database.Database;
  concurrency: number;
}

interface JobFileRow {
  id: string;
  source_path: string;
  admission: string;
  status: string;
}

export class JobRunner {
  private running = 0;
  private queue: string[] = [];

  constructor(private deps: JobRunnerDeps) {}

  enqueue(jobId: string): void {
    this.queue.push(jobId);
    void this.pump();
  }

  private async pump(): Promise<void> {
    while (this.running < this.deps.concurrency && this.queue.length > 0) {
      const jobId = this.queue.shift()!;
      this.running += 1;
      void this.processJob(jobId).finally(() => {
        this.running -= 1;
        void this.pump();
      });
    }
  }

  private async processJob(jobId: string): Promise<void> {
    const config = loadConfig();
    const apiKey = loadApiKey();
    const { db } = this.deps;

    db.prepare(`UPDATE ingestion_jobs SET status = 'running' WHERE id = ?`).run(jobId);
    appendLog(db, 'info', 'Job started', jobId);

    writeFolderManifestForJob(db, config, jobId);

    const files = db
      .prepare(`SELECT id, source_path, admission, status FROM job_files WHERE job_id = ? AND status = 'pending'`)
      .all(jobId) as JobFileRow[];

    let errors = 0;

    for (const file of files) {
      try {
        await this.processFile(jobId, file, config, apiKey);
        db.prepare(`UPDATE job_files SET status = 'done' WHERE id = ?`).run(file.id);
      } catch (err) {
        errors += 1;
        const msg = err instanceof Error ? err.message : String(err);
        db.prepare(`UPDATE job_files SET status = 'error', error = ? WHERE id = ?`).run(msg, file.id);
        appendLog(db, 'error', msg, jobId, { file: file.source_path });
      }
    }

    const stats = {
      jobs: (db.prepare('SELECT COUNT(*) AS c FROM ingestion_jobs').get() as { c: number }).c,
      docs: (db.prepare(`SELECT COUNT(*) AS c FROM nodes WHERE kind = 'document'`).get() as { c: number }).c,
      entities: (db.prepare(`SELECT COUNT(*) AS c FROM nodes WHERE kind != 'document'`).get() as { c: number }).c,
    };
    touchIndex(config.paths.vaultOutput, stats);
    refreshVaultViews(db, config.paths.vaultOutput);

    const status = errors > 0 ? (errors === files.length ? 'failed' : 'partial') : 'completed';
    db.prepare(
      `UPDATE ingestion_jobs SET status = ?, completed_at = datetime('now'), error = ? WHERE id = ?`,
    ).run(status, errors > 0 ? `${errors} file(s) failed` : null, jobId);

    appendLog(db, 'info', `Job ${status}`, jobId);
  }

  private async processFile(
    jobId: string,
    file: JobFileRow,
    config: AppConfig,
    apiKey: string | null,
  ): Promise<void> {
    const { db } = this.deps;
    const { originDocument, vaultOutput } = config.paths;

    if (file.admission === 'dropped') return;

    const { originPath, originalPath } = copyToOrigin(file.source_path, originDocument);
    const buf = readFileContent(originPath);
    const hash = contentHash(buf);
    const mtimeMs = fs.statSync(originPath).mtimeMs;

    let body = buf.toString('utf-8');
    let sourceType = originPath.match(/\.(png|jpe?g|webp|gif)$/i) ? 'image' : 'file';

    if (sourceType === 'image') {
      if (!apiKey) throw new Error('API Key 未配置');
      body = await describeImage(config, apiKey, originPath);
    }

    let extract;
    if (file.admission === 'borderline') {
      if (!apiKey) {
        extract = {
          entities: [],
          relations: [],
          topics: [],
          short_summary: body.slice(0, 200),
          detailed_summary: body.slice(0, 1000),
          primary_category: 'uncategorized',
          secondary_categories: [],
          key_decisions: [],
        };
      } else {
        extract = await extractDocument(config, apiKey, path.basename(originPath), body, 'borderline');
      }
    } else {
      if (!apiKey) throw new Error('API Key 未配置');
      extract = await extractDocument(config, apiKey, path.basename(originPath), body, 'admitted');
    }

    const vaultPath = writeDocument(vaultOutput, {
      jobId,
      sourcePath: originPath,
      originalPath,
      sourceType,
      contentHash: hash,
      admission: file.admission,
      bodyContent: body,
      extract,
    });

    const slug = fileSlug(originPath);
    const docNodeId = upsertDocumentNode(db, path.basename(originPath), slug, extract.short_summary, {
      primary_category: extract.primary_category,
      vault_path: vaultPath,
      topics: extract.topics,
    });

    const mentions = indexExtraction(db, docNodeId, extract, slug);
    const vaultRel = path.relative(vaultOutput, vaultPath).replace(/\\/g, '/');

    for (const entity of extract.entities) {
      const key = `${entity.kind}:${entity.text}`;
      const count = mentions.get(key) ?? 1;
      upsertEntityCard(vaultOutput, entity.kind, entity.text, count, vaultRel, extract.short_summary);
    }

    recordFileHash(db, hash, originPath, vaultPath, mtimeMs);

    db.prepare(
      `UPDATE job_files SET origin_path = ?, original_path = ?, content_hash = ?, vault_path = ? WHERE id = ?`,
    ).run(originPath, originalPath ?? null, hash, vaultPath, file.id);
  }
}
