import type Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { sanitizeCategoryDir } from '@mycontext/shared';

const RECENT_DOCS_LIMIT = 20;
const TOP_ENTITIES_LIMIT = 30;
const GRAPH_MAX_EDGES = 100;
const GRAPH_MAX_NODES = 60;

interface DocRow {
  name: string;
  content: string | null;
  metadata_json: string | null;
  updated_at: string;
}

interface EntityRow {
  kind: string;
  name: string;
  mention_count: number;
}

interface EdgeRow {
  edge_kind: string;
  source_name: string;
  source_kind: string;
  target_name: string;
  target_kind: string;
}

interface DocMeta {
  vault_path?: string;
  topics?: string[];
  primary_category?: string;
}

function parseMeta(raw: string | null): DocMeta {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as DocMeta;
  } catch {
    return {};
  }
}

function vaultRel(vaultRoot: string, absPath: string): string {
  return path.relative(vaultRoot, absPath).replace(/\\/g, '/');
}

function topicFileName(topic: string): string {
  const safe = sanitizeCategoryDir(topic).replace(/\s+/g, '-');
  return `topic-${safe}.md`;
}

function mermaidId(kind: string, name: string): string {
  return `${kind}_${name}`.replace(/[^a-zA-Z0-9_\u4e00-\u9fff]/g, '_').slice(0, 48);
}

function mermaidLabel(name: string): string {
  return name.replace(/"/g, "'").slice(0, 40);
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

/** 从 DB 全量重建 summaries/topic-*.md（幂等覆盖） */
export function refreshTopicSummaries(db: Database.Database, vaultRoot: string): void {
  const docs = db
    .prepare(
      `SELECT name, content, metadata_json, updated_at FROM nodes WHERE kind = 'document' ORDER BY updated_at DESC`,
    )
    .all() as DocRow[];

  const byTopic = new Map<string, Array<{ rel: string; title: string; summary: string }>>();

  for (const doc of docs) {
    const meta = parseMeta(doc.metadata_json);
    if (!meta.vault_path) continue;
    const rel = vaultRel(vaultRoot, meta.vault_path);
    const title = path.basename(meta.vault_path, '.md');
    const summary = (doc.content ?? '').slice(0, 160);
    const topics = meta.topics?.length ? meta.topics : ['未分类'];

    for (const topic of topics) {
      const key = topic.trim() || '未分类';
      if (!byTopic.has(key)) byTopic.set(key, []);
      byTopic.get(key)!.push({ rel, title, summary });
    }
  }

  const summariesDir = path.join(vaultRoot, 'summaries');
  ensureDir(summariesDir);

  const written = new Set<string>();
  const now = new Date().toISOString();

  for (const [topic, entries] of byTopic) {
    const fp = path.join(summariesDir, topicFileName(topic));
    written.add(fp);
    const lines = entries.map((e) => `- [[${e.rel}|${e.title}]] — ${e.summary || '（无摘要）'}`);
    fs.writeFileSync(
      fp,
      `---
mycontext_version: 1
kind: topic_summary
topic: "${topic.replace(/"/g, '\\"')}"
updated: "${now}"
---

# ${topic}

## 相关文档

${lines.join('\n')}
`,
      'utf-8',
    );
  }

  // 移除已无文档的 topic 文件
  if (fs.existsSync(summariesDir)) {
    for (const ent of fs.readdirSync(summariesDir, { withFileTypes: true })) {
      if (!ent.isFile() || !ent.name.startsWith('topic-') || !ent.name.endsWith('.md')) continue;
      const fp = path.join(summariesDir, ent.name);
      if (!written.has(fp)) fs.unlinkSync(fp);
    }
  }
}

/** 从 DB 重建 summaries/_global-summary.md（模板拼接，无 LLM） */
export function refreshGlobalSummary(db: Database.Database, vaultRoot: string): void {
  const recentDocs = db
    .prepare(
      `SELECT name, content, metadata_json FROM nodes WHERE kind = 'document' ORDER BY updated_at DESC LIMIT ?`,
    )
    .all(RECENT_DOCS_LIMIT) as DocRow[];

  const topEntities = db
    .prepare(
      `SELECT kind, name, mention_count FROM nodes WHERE kind != 'document' ORDER BY mention_count DESC, updated_at DESC LIMIT ?`,
    )
    .all(TOP_ENTITIES_LIMIT) as EntityRow[];

  const docLines = recentDocs
    .map((doc) => {
      const meta = parseMeta(doc.metadata_json);
      if (!meta.vault_path) return null;
      const rel = vaultRel(vaultRoot, meta.vault_path);
      const title = path.basename(meta.vault_path, '.md');
      const summary = (doc.content ?? '').slice(0, 120);
      return `- [[${rel}|${title}]] — ${summary || '（无摘要）'}`;
    })
    .filter(Boolean);

  const entityLines = topEntities.map((e) => {
    const safeName = e.name.replace(/[\\/:*?"<>|]/g, '-');
    const cardRel = `entities/${e.kind}-${safeName}.md`;
    const cardAbs = path.join(vaultRoot, cardRel);
    const link = fs.existsSync(cardAbs) ? `[[${cardRel}|${e.name}]]` : `**${e.name}**`;
    return `- ${link}（${e.kind}，提及 ${e.mention_count} 次）`;
  });

  const now = new Date().toISOString();
  ensureDir(path.join(vaultRoot, 'summaries'));
  fs.writeFileSync(
    path.join(vaultRoot, 'summaries', '_global-summary.md'),
    `---
mycontext_version: 1
kind: global_summary
updated: "${now}"
---

# 全局摘要

> 由 MyContext 自动生成（最近 ${RECENT_DOCS_LIMIT} 篇文档 + Top ${TOP_ENTITIES_LIMIT} 实体）

## 最近入库文档

${docLines.length ? docLines.join('\n') : '_暂无文档_'}

## 高频实体

${entityLines.length ? entityLines.join('\n') : '_暂无实体_'}
`,
    'utf-8',
  );
}

/** 从 DB 重建 relations/_knowledge-graph.md（Mermaid + 链接列表） */
export function refreshKnowledgeGraph(db: Database.Database, vaultRoot: string): void {
  const edges = db
    .prepare(
      `SELECT e.kind AS edge_kind,
              sn.name AS source_name, sn.kind AS source_kind,
              tn.name AS target_name, tn.kind AS target_kind
       FROM edges e
       JOIN nodes sn ON sn.id = e.source_id
       JOIN nodes tn ON tn.id = e.target_id
       ORDER BY e.confidence DESC, e.kind
       LIMIT ?`,
    )
    .all(GRAPH_MAX_EDGES) as EdgeRow[];

  const nodeKeys = new Set<string>();
  const mermaidLines: string[] = ['graph LR'];
  const linkLines: string[] = [];

  for (const edge of edges) {
    const srcKey = `${edge.source_kind}:${edge.source_name}`;
    const tgtKey = `${edge.target_kind}:${edge.target_name}`;
    const nextKeys = new Set(nodeKeys);
    nextKeys.add(srcKey);
    nextKeys.add(tgtKey);
    if (nextKeys.size > GRAPH_MAX_NODES) continue;

    nodeKeys.add(srcKey);
    nodeKeys.add(tgtKey);

    const sid = mermaidId(edge.source_kind, edge.source_name);
    const tid = mermaidId(edge.target_kind, edge.target_name);
    mermaidLines.push(
      `  ${sid}["${mermaidLabel(edge.source_name)}"] -->|${edge.edge_kind}| ${tid}["${mermaidLabel(edge.target_name)}"]`,
    );
    linkLines.push(`- **${edge.source_name}** —${edge.edge_kind}→ **${edge.target_name}**`);
    if (linkLines.length >= GRAPH_MAX_EDGES) break;
  }

  const now = new Date().toISOString();
  ensureDir(path.join(vaultRoot, 'relations'));
  fs.writeFileSync(
    path.join(vaultRoot, 'relations', '_knowledge-graph.md'),
    `---
mycontext_version: 1
kind: knowledge_graph
updated: "${now}"
---

# 知识图谱

节点上限 ${GRAPH_MAX_NODES}，边上限 ${GRAPH_MAX_EDGES}。

\`\`\`mermaid
${mermaidLines.join('\n')}
\`\`\`

## 关系列表

${linkLines.length ? linkLines.join('\n') : '_暂无关系_'}
`,
    'utf-8',
  );
}

/** Job 完成后刷新 Vault 汇总视图（幂等覆盖写） */
export function refreshVaultViews(db: Database.Database, vaultRoot: string): void {
  refreshTopicSummaries(db, vaultRoot);
  refreshGlobalSummary(db, vaultRoot);
  refreshKnowledgeGraph(db, vaultRoot);
}
