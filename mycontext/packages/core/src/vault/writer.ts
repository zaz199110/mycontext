import fs from 'node:fs';
import path from 'node:path';
import { sanitizeCategoryDir, ENTITY_CARD_MIN_MENTIONS } from '@mycontext/shared';
import { fileSlug, hash8 } from '@mycontext/shared/node';
import type { ExtractResult } from '../extract/pipeline.js';

export interface VaultDocInput {
  jobId: string;
  sourcePath: string;
  originalPath?: string;
  sourceType: string;
  contentHash: string;
  admission: string;
  bodyContent: string;
  extract: ExtractResult;
}

function yamlEscape(s: string): string {
  return s.replace(/"/g, '\\"');
}

function buildFrontMatter(input: VaultDocInput, slug: string): string {
  const e = input.extract;
  const entitiesYaml = e.entities.map((x) => `  - kind: ${x.kind}\n    text: "${yamlEscape(x.text)}"`).join('\n');
  return `---
mycontext_version: 1
job_id: "${input.jobId}"
source_path: "${input.sourcePath.replace(/\\/g, '/')}"
${input.originalPath ? `original_path: "${input.originalPath.replace(/\\/g, '/')}"` : ''}
source_type: ${input.sourceType}
content_hash: "${input.contentHash}"
ingested_at: "${new Date().toISOString()}"
primary_category: "${yamlEscape(sanitizeCategoryDir(e.primary_category))}"
secondary_categories: [${e.secondary_categories.map((c) => `"${yamlEscape(sanitizeCategoryDir(c))}"`).join(', ')}]
admission: ${input.admission}
slug: "${slug}"
entities:
${entitiesYaml || '  []'}
short_summary: "${yamlEscape(e.short_summary)}"
---`;
}

function resolveVaultPath(vaultRoot: string, category: string, slug: string): string {
  const dir = path.join(vaultRoot, sanitizeCategoryDir(category), 'documents');
  fs.mkdirSync(dir, { recursive: true });
  let fp = path.join(dir, `${slug}.md`);
  if (fs.existsSync(fp)) {
    fp = path.join(dir, `${slug}-${hash8(fp)}.md`);
  }
  return fp;
}

export function writeDocument(vaultRoot: string, input: VaultDocInput): string {
  const category = sanitizeCategoryDir(input.extract.primary_category || 'uncategorized');
  const slug = fileSlug(input.sourcePath);
  const vaultPath = resolveVaultPath(vaultRoot, category, slug);

  const fm = buildFrontMatter(input, path.basename(vaultPath, '.md'));
  const body = input.admission === 'borderline' ? input.extract.detailed_summary || input.extract.short_summary : input.bodyContent;
  fs.writeFileSync(vaultPath, `${fm}\n\n${body}\n`, 'utf-8');

  const primaryRel = path.relative(vaultRoot, vaultPath).replace(/\\/g, '/');
  for (const sec of input.extract.secondary_categories) {
    const secCat = sanitizeCategoryDir(sec);
    if (secCat === category) continue;
    const idxDir = path.join(vaultRoot, secCat, 'documents');
    fs.mkdirSync(idxDir, { recursive: true });
    const idxPath = path.join(idxDir, `${slug}.md`);
    const title = path.basename(vaultPath, '.md');
    fs.writeFileSync(
      idxPath,
      `---
mycontext_version: 1
kind: category_index
canonical: "[[${primaryRel}|${title}]]"
---

# ${title}

[[${primaryRel}|查看正文]]

> ${input.extract.short_summary}
`,
      'utf-8',
    );
  }

  return vaultPath;
}

export function writeFolderManifest(
  vaultRoot: string,
  jobId: string,
  folderPath: string,
  tree: string,
): string {
  const dir = path.join(vaultRoot, 'uncategorized', 'documents');
  fs.mkdirSync(dir, { recursive: true });
  const fp = path.join(dir, `_folder-${jobId}.md`);
  fs.writeFileSync(
    fp,
    `---
mycontext_version: 1
kind: folder_manifest
job_id: "${jobId}"
source_folder: "${folderPath.replace(/\\/g, '/')}"
---

# 文件夹结构

\`\`\`
${tree}
\`\`\`
`,
    'utf-8',
  );
  return fp;
}

export function upsertEntityCard(
  vaultRoot: string,
  kind: string,
  text: string,
  mentionCount: number,
  vaultDocRel: string,
  snippet: string,
): void {
  if (mentionCount < ENTITY_CARD_MIN_MENTIONS) return;
  const dir = path.join(vaultRoot, 'entities');
  fs.mkdirSync(dir, { recursive: true });
  const safeName = text.replace(/[\\/:*?"<>|]/g, '-');
  const fp = path.join(dir, `${kind}-${safeName}.md`);
  fs.writeFileSync(
    fp,
    `---
kind: entity
entity_kind: ${kind}
text: "${yamlEscape(text)}"
mention_count: ${mentionCount}
---

# ${text}

## 出现记录

- [[${vaultDocRel}|${path.basename(vaultDocRel)}]]：${snippet.slice(0, 120)}

`,
    'utf-8',
  );
}

export function touchIndex(vaultRoot: string, stats: { jobs: number; entities: number; docs: number }): void {
  const fp = path.join(vaultRoot, '_index.md');
  fs.writeFileSync(
    fp,
    `---
title: MyContext Index
updated: "${new Date().toISOString()}"
---

# MyContext 知识索引

| 指标 | 数量 |
| --- | --- |
| 入库任务 | ${stats.jobs} |
| 文档 | ${stats.docs} |
| 实体 | ${stats.entities} |
`,
    'utf-8',
  );
}
