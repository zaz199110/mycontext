-- MyContext SQLite schema (MVP)
-- Apply via packages/db/src/init.ts

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS ingestion_jobs (
  id            TEXT PRIMARY KEY,
  status        TEXT NOT NULL DEFAULT 'pending',
  source_path   TEXT NOT NULL,
  source_type   TEXT NOT NULL,
  file_count    INTEGER NOT NULL DEFAULT 0,
  admitted      INTEGER NOT NULL DEFAULT 0,
  borderline    INTEGER NOT NULL DEFAULT 0,
  dropped       INTEGER NOT NULL DEFAULT 0,
  skipped       INTEGER NOT NULL DEFAULT 0,
  manifest_vault_path TEXT,
  error         TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at  TEXT
);

CREATE TABLE IF NOT EXISTS job_files (
  id            TEXT PRIMARY KEY,
  job_id        TEXT NOT NULL REFERENCES ingestion_jobs(id) ON DELETE CASCADE,
  source_path   TEXT NOT NULL,
  origin_path   TEXT,
  original_path TEXT,
  content_hash  TEXT NOT NULL,
  admission     TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending',
  vault_path    TEXT,
  error         TEXT,
  UNIQUE(job_id, content_hash)
);

CREATE TABLE IF NOT EXISTS files (
  content_hash  TEXT PRIMARY KEY,
  origin_path   TEXT NOT NULL,
  vault_path    TEXT,
  mtime_ms      INTEGER NOT NULL,
  processed_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS nodes (
  id            TEXT PRIMARY KEY,
  kind          TEXT NOT NULL,
  name          TEXT NOT NULL,
  slug          TEXT,
  content       TEXT,
  metadata_json TEXT,
  mention_count INTEGER NOT NULL DEFAULT 1,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE VIRTUAL TABLE IF NOT EXISTS nodes_fts USING fts5(
  name,
  content,
  metadata_json,
  content='nodes',
  content_rowid='rowid'
);

CREATE TABLE IF NOT EXISTS edges (
  id            TEXT PRIMARY KEY,
  source_id     TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  target_id     TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,
  evidence      TEXT,
  confidence    REAL DEFAULT 1.0
);

CREATE TABLE IF NOT EXISTS app_logs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id        TEXT,
  level         TEXT NOT NULL,
  message       TEXT NOT NULL,
  detail_json   TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS config (
  key           TEXT PRIMARY KEY,
  value         TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON ingestion_jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_created ON ingestion_jobs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_files_job ON job_files(job_id);
CREATE INDEX IF NOT EXISTS idx_edges_source ON edges(source_id, kind);
CREATE INDEX IF NOT EXISTS idx_edges_target ON edges(target_id, kind);
CREATE INDEX IF NOT EXISTS idx_nodes_kind ON nodes(kind);

-- FTS 同步（PRD §10）
CREATE TRIGGER IF NOT EXISTS nodes_fts_insert AFTER INSERT ON nodes BEGIN
  INSERT INTO nodes_fts(rowid, name, content, metadata_json)
  VALUES (NEW.rowid, NEW.name, NEW.content, NEW.metadata_json);
END;

CREATE TRIGGER IF NOT EXISTS nodes_fts_delete AFTER DELETE ON nodes BEGIN
  INSERT INTO nodes_fts(nodes_fts, rowid, name, content, metadata_json)
  VALUES ('delete', OLD.rowid, OLD.name, OLD.content, OLD.metadata_json);
END;

CREATE TRIGGER IF NOT EXISTS nodes_fts_update AFTER UPDATE ON nodes BEGIN
  INSERT INTO nodes_fts(nodes_fts, rowid, name, content, metadata_json)
  VALUES ('delete', OLD.rowid, OLD.name, OLD.content, OLD.metadata_json);
  INSERT INTO nodes_fts(rowid, name, content, metadata_json)
  VALUES (NEW.rowid, NEW.name, NEW.content, NEW.metadata_json);
END;
