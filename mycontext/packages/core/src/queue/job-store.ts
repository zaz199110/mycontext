import type Database from 'better-sqlite3';
import type { IngestScanFilePreview } from '@mycontext/shared';

export function hashExistsInDb(db: Database.Database, hash: string): boolean {
  const row = db.prepare('SELECT 1 FROM files WHERE content_hash = ?').get(hash);
  return !!row;
}

export function appendLog(
  db: Database.Database,
  level: string,
  message: string,
  jobId?: string,
  detail?: unknown,
): void {
  db.prepare(`INSERT INTO app_logs (job_id, level, message, detail_json) VALUES (?, ?, ?, ?)`).run(
    jobId ?? null,
    level,
    message,
    detail ? JSON.stringify(detail) : null,
  );
}

export function insertJobFiles(
  db: Database.Database,
  jobId: string,
  files: Array<IngestScanFilePreview & { contentHash: string }>,
): void {
  const insert = db.prepare(
    `INSERT INTO job_files (id, job_id, source_path, content_hash, admission, status, error)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const f of files) {
    let status = 'pending';
    if (f.skipReason === 'hash_unchanged' || f.skipReason === 'file_too_large') status = 'skipped';
    else if (f.admission === 'dropped') status = 'done';
    insert.run(
      crypto.randomUUID(),
      jobId,
      f.path,
      f.contentHash,
      f.admission,
      status,
      f.skipReason ?? null,
    );
  }
}

export function createJobRecord(
  db: Database.Database,
  jobId: string,
  sourcePath: string,
  sourceType: string,
  summary: { total: number; admitted: number; borderline: number; dropped: number; skipped: number },
): void {
  db.prepare(
    `INSERT INTO ingestion_jobs (id, status, source_path, source_type, file_count, admitted, borderline, dropped, skipped)
     VALUES (?, 'pending', ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    jobId,
    sourcePath,
    sourceType,
    summary.total,
    summary.admitted,
    summary.borderline,
    summary.dropped,
    summary.skipped,
  );
}

export function setJobManifestVaultPath(db: Database.Database, jobId: string, vaultPath: string): void {
  db.prepare(`UPDATE ingestion_jobs SET manifest_vault_path = ? WHERE id = ?`).run(vaultPath, jobId);
}
