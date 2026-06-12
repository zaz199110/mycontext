import type Database from 'better-sqlite3';
import {
  EXPLORE_CHAR_BUDGET,
  EXPLORE_MAX_NODES,
  type ExploreResponse,
} from '@mycontext/shared';

export function explore(db: Database.Database, query: string): ExploreResponse {
  if (!query.trim()) {
    return {
      query,
      markdown: `# MyContext Explore: ${query}\n\n_请输入关键词。_\n`,
      meta: { nodeCount: 0, charCount: 0, budget: EXPLORE_CHAR_BUDGET },
    };
  }

  const ftsQuery = query.split(/\s+/).map((t) => `"${t.replace(/"/g, '')}"`).join(' OR ');
  let hits: Array<{ id: string; kind: string; name: string; content: string | null }> = [];

  const likeFallback = () =>
    db
      .prepare(`SELECT id, kind, name, content FROM nodes WHERE name LIKE ? OR content LIKE ? LIMIT 5`)
      .all(`%${query}%`, `%${query}%`) as typeof hits;

  try {
    hits = db
      .prepare(
        `SELECT n.id, n.kind, n.name, n.content FROM nodes_fts f
         JOIN nodes n ON n.rowid = f.rowid
         WHERE nodes_fts MATCH ?
         LIMIT 5`,
      )
      .all(ftsQuery) as typeof hits;
  } catch {
    hits = likeFallback();
  }
  if (hits.length === 0) hits = likeFallback();

  const nodeIds = new Set(hits.map((h) => h.id));
  const extra: typeof hits = [];

  for (const id of [...nodeIds]) {
    if (nodeIds.size >= EXPLORE_MAX_NODES) break;
    const neighbors = db
      .prepare(
        `SELECT n.id, n.kind, n.name, n.content FROM edges e
         JOIN nodes n ON (n.id = e.target_id OR n.id = e.source_id)
         WHERE (e.source_id = ? OR e.target_id = ?) AND n.id NOT IN (${[...nodeIds].map(() => '?').join(',') || "''"}) 
         LIMIT 10`,
      )
      .all(id, id, ...[...nodeIds]) as typeof hits;
    for (const n of neighbors) {
      if (!nodeIds.has(n.id) && nodeIds.size < EXPLORE_MAX_NODES) {
        nodeIds.add(n.id);
        extra.push(n);
      }
    }
  }

  const all = [...hits, ...extra];
  const ids = [...nodeIds];
  const edges =
    ids.length > 0
      ? (db
          .prepare(
            `SELECT e.kind, s.name AS source, t.name AS target FROM edges e
         JOIN nodes s ON s.id = e.source_id
         JOIN nodes t ON t.id = e.target_id
         WHERE e.source_id IN (${ids.map(() => '?').join(',')}) OR e.target_id IN (${ids.map(() => '?').join(',')})
         LIMIT 30`,
          )
          .all(...ids, ...ids) as Array<{ kind: string; source: string; target: string }>)
      : [];

  let markdown = `# MyContext Explore: ${query}\n\n## 匹配实体\n`;
  for (const n of all.filter((x) => x.kind !== 'document')) {
    markdown += `- **${n.name}** (${n.kind})\n`;
  }

  markdown += `\n## 关系链\n`;
  for (const e of edges) {
    markdown += `${e.source} --[${e.kind}]--> ${e.target}\n`;
  }

  markdown += `\n## 相关文档\n`;
  for (const n of all.filter((x) => x.kind === 'document')) {
    markdown += `### ${n.name}\n${n.content ?? ''}\n\n`;
  }

  if (all.length === 0) {
    markdown += `_暂无匹配。请换关键词或先入库资料。_\n`;
  }

  if (markdown.length > EXPLORE_CHAR_BUDGET) {
    markdown = markdown.slice(0, EXPLORE_CHAR_BUDGET) + `\n\n---\n_truncated_\n`;
  }

  markdown += `\n---\n_budget: ${markdown.length}/${EXPLORE_CHAR_BUDGET}_\n`;

  return {
    query,
    markdown,
    meta: { nodeCount: all.length, charCount: markdown.length, budget: EXPLORE_CHAR_BUDGET },
  };
}
