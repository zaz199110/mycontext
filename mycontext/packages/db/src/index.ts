import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function getDefaultDbPath(): string {
  const appData = process.env.APPDATA ?? path.join(process.env.USERPROFILE ?? '.', 'AppData', 'Roaming');
  return path.join(appData, 'MyContext', 'mycontext.db');
}

export function openDatabase(dbPath = getDefaultDbPath()): Database.Database {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

export function migrate(db: Database.Database): void {
  const schemaPath = path.join(__dirname, '..', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf-8');
  db.exec(sql);
  migrateColumns(db);
}

function migrateColumns(db: Database.Database): void {
  const cols = db.prepare('PRAGMA table_info(ingestion_jobs)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'manifest_vault_path')) {
    db.exec('ALTER TABLE ingestion_jobs ADD COLUMN manifest_vault_path TEXT');
  }
}

export function initDatabase(dbPath?: string): Database.Database {
  const db = openDatabase(dbPath);
  migrate(db);
  return db;
}
