import type Database from 'better-sqlite3';
import fs from 'node:fs';
import type { AppConfig } from '@mycontext/shared';
import { buildFolderTree } from '../scanner/folder-tree.js';
import { writeFolderManifest } from '../vault/writer.js';
import { appendLog, setJobManifestVaultPath } from './job-store.js';

interface JobRow {
  source_path: string;
  source_type: string;
  manifest_vault_path: string | null;
}

/** 文件夹 Job：写入 Vault manifest（幂等，不走 LLM） */
export function writeFolderManifestForJob(
  db: Database.Database,
  config: AppConfig,
  jobId: string,
): string | null {
  const job = db
    .prepare(`SELECT source_path, source_type, manifest_vault_path FROM ingestion_jobs WHERE id = ?`)
    .get(jobId) as JobRow | undefined;

  if (!job || job.source_type !== 'folder') return null;
  if (job.manifest_vault_path) return job.manifest_vault_path;

  if (!fs.existsSync(job.source_path) || !fs.statSync(job.source_path).isDirectory()) {
    appendLog(db, 'warn', 'Folder manifest skipped: source path missing or not a directory', jobId, {
      sourcePath: job.source_path,
    });
    return null;
  }

  const tree = buildFolderTree(job.source_path);
  const vaultPath = writeFolderManifest(config.paths.vaultOutput, jobId, job.source_path, tree);
  setJobManifestVaultPath(db, jobId, vaultPath);
  appendLog(db, 'info', 'Folder manifest written', jobId, { vaultPath });
  return vaultPath;
}
