import type Database from 'better-sqlite3';
import { nodeId, edgeId } from '@mycontext/shared/node';
import type { ExtractResult, RelationItem, EntityItem } from '../extract/pipeline.js';

export function upsertDocumentNode(
  db: Database.Database,
  name: string,
  slug: string,
  content: string,
  metadata: Record<string, unknown>,
): string {
  const id = nodeId('document', name, slug);
  db.prepare(
    `INSERT INTO nodes (id, kind, name, slug, content, metadata_json, mention_count, updated_at)
     VALUES (?, 'document', ?, ?, ?, ?, 1, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       content = excluded.content,
       metadata_json = excluded.metadata_json,
       updated_at = datetime('now')`,
  ).run(id, name, slug, content, JSON.stringify(metadata));
  return id;
}

export function upsertEntityNode(db: Database.Database, entity: EntityItem, slug: string): string {
  const id = nodeId(entity.kind, entity.text, slug);
  db.prepare(
    `INSERT INTO nodes (id, kind, name, slug, mention_count, updated_at)
     VALUES (?, ?, ?, ?, 1, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       mention_count = mention_count + 1,
       updated_at = datetime('now')`,
  ).run(id, entity.kind, entity.text, slug);
  return id;
}

export function upsertEdge(
  db: Database.Database,
  sourceId: string,
  targetId: string,
  kind: string,
  evidence: string,
  confidence: number,
): void {
  const id = edgeId(sourceId, targetId, kind);
  db.prepare(
    `INSERT INTO edges (id, source_id, target_id, kind, evidence, confidence)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET evidence = excluded.evidence, confidence = excluded.confidence`,
  ).run(id, sourceId, targetId, kind, evidence, confidence);
}

export function indexExtraction(
  db: Database.Database,
  docNodeId: string,
  extract: ExtractResult,
  slug: string,
): Map<string, number> {
  const mentionCounts = new Map<string, number>();

  for (const entity of extract.entities) {
    const eid = upsertEntityNode(db, entity, slug);
    mentionCounts.set(`${entity.kind}:${entity.text}`, getMentionCount(db, eid));
    upsertEdge(db, docNodeId, eid, 'REFERENCES', `mentioned in document`, 0.9);
  }

  for (const rel of extract.relations) {
    const sid = nodeId('concept', rel.subject, slug);
    const tid = nodeId('concept', rel.object, slug);
    db.prepare(
      `INSERT OR IGNORE INTO nodes (id, kind, name, mention_count) VALUES (?, 'concept', ?, 1)`,
    ).run(sid, rel.subject);
    db.prepare(
      `INSERT OR IGNORE INTO nodes (id, kind, name, mention_count) VALUES (?, 'concept', ?, 1)`,
    ).run(tid, rel.object);
    upsertEdge(db, sid, tid, rel.predicate, rel.evidence, rel.confidence);
  }

  return mentionCounts;
}

function getMentionCount(db: Database.Database, id: string): number {
  const row = db.prepare('SELECT mention_count FROM nodes WHERE id = ?').get(id) as { mention_count: number } | undefined;
  return row?.mention_count ?? 1;
}

export function recordFileHash(
  db: Database.Database,
  hash: string,
  originPath: string,
  vaultPath: string,
  mtimeMs: number,
): void {
  db.prepare(
    `INSERT INTO files (content_hash, origin_path, vault_path, mtime_ms, processed_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(content_hash) DO UPDATE SET
       origin_path = excluded.origin_path,
       vault_path = excluded.vault_path,
       mtime_ms = excluded.mtime_ms,
       processed_at = datetime('now')`,
  ).run(hash, originPath, vaultPath, mtimeMs);
}
