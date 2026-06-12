import fs from 'node:fs';
import path from 'node:path';
import type { AppConfig } from '@mycontext/shared';
import { llmChat, splitIntoChunks, CHUNK_THRESHOLD_CHARS, type LlmMessage } from '../llm/client.js';

export interface EntityItem {
  kind: string;
  text: string;
}

export interface RelationItem {
  subject: string;
  predicate: string;
  object: string;
  evidence: string;
  confidence: number;
}

export interface ExtractResult {
  entities: EntityItem[];
  relations: RelationItem[];
  short_summary: string;
  detailed_summary: string;
  primary_category: string;
  secondary_categories: string[];
  key_decisions: string[];
  topics: string[];
}

const ENTITY_PROMPT = `你是精确的实体提取器。严格返回 JSON，无其他内容。
实体类型: person, organization, project, concept, tool, date, location, event
格式: {"entities":[{"kind":"person","text":"张三"}],"topics":["主题"],"importance":0.7}`;

const RELATION_PROMPT = `基于实体与文档推断关系。严格 JSON。
关系: WORKS_ON, BELONGS_TO, USES, DECIDES, RELATED_TO, REFERENCES, PART_OF
格式: {"relations":[{"subject":"A","predicate":"WORKS_ON","object":"B","evidence":"原文依据","confidence":0.9}]}`;

const SUMMARY_PROMPT = `生成摘要与分类。严格 JSON。
格式: {"short_summary":"","detailed_summary":"","primary_category":"中文分类","secondary_categories":[],"key_decisions":[],"key_dates":[],"key_people":[]}`;

function filterHallucinatedEntities(entities: EntityItem[], content: string): EntityItem[] {
  return entities.filter((e) => content.includes(e.text));
}

async function extractEntities(
  config: AppConfig,
  apiKey: string,
  title: string,
  content: string,
): Promise<{ entities: EntityItem[]; topics: string[] }> {
  const messages: LlmMessage[] = [
    { role: 'system', content: ENTITY_PROMPT },
    { role: 'user', content: `标题: ${title}\n\n${content.slice(0, CHUNK_THRESHOLD_CHARS)}` },
  ];
  const raw = await llmChat(config, apiKey, messages, true);
  const parsed = JSON.parse(raw) as { entities?: EntityItem[]; topics?: string[] };
  const entities = filterHallucinatedEntities(parsed.entities ?? [], content);
  return { entities, topics: parsed.topics ?? [] };
}

async function extractRelations(
  config: AppConfig,
  apiKey: string,
  entities: EntityItem[],
  content: string,
): Promise<RelationItem[]> {
  if (entities.length === 0) return [];
  const messages: LlmMessage[] = [
    { role: 'system', content: RELATION_PROMPT },
    {
      role: 'user',
      content: `实体: ${JSON.stringify(entities)}\n\n${content.slice(0, CHUNK_THRESHOLD_CHARS)}`,
    },
  ];
  const raw = await llmChat(config, apiKey, messages, true);
  const parsed = JSON.parse(raw) as { relations?: RelationItem[] };
  return parsed.relations ?? [];
}

async function extractSummary(
  config: AppConfig,
  apiKey: string,
  title: string,
  content: string,
  entities: EntityItem[],
): Promise<Omit<ExtractResult, 'entities' | 'relations' | 'topics'>> {
  const messages: LlmMessage[] = [
    { role: 'system', content: SUMMARY_PROMPT },
    {
      role: 'user',
      content: `标题: ${title}\n实体: ${JSON.stringify(entities)}\n\n${content.slice(0, CHUNK_THRESHOLD_CHARS * 2)}`,
    },
  ];
  const raw = await llmChat(config, apiKey, messages, true);
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  return {
    short_summary: String(parsed.short_summary ?? ''),
    detailed_summary: String(parsed.detailed_summary ?? ''),
    primary_category: String(parsed.primary_category ?? 'uncategorized'),
    secondary_categories: (parsed.secondary_categories as string[]) ?? [],
    key_decisions: (parsed.key_decisions as string[]) ?? [],
  };
}


export async function describeImage(
  config: AppConfig,
  apiKey: string,
  imagePath: string,
): Promise<string> {
  const buf = fs.readFileSync(imagePath);
  const ext = path.extname(imagePath).slice(1).toLowerCase();
  const mime = ext === 'jpg' ? 'jpeg' : ext;
  const b64 = buf.toString('base64');
  const messages: LlmMessage[] = [
    {
      role: 'user',
      content: [
        { type: 'text', text: '描述这张图片的全部可见文字与语义内容，输出 Markdown，客观不编造。' },
        { type: 'image_url', image_url: { url: `data:image/${mime};base64,${b64}` } },
      ],
    },
  ];
  return llmChat(config, apiKey, messages, false);
}

export async function extractDocument(
  config: AppConfig,
  apiKey: string,
  title: string,
  content: string,
  mode: 'admitted' | 'borderline',
): Promise<ExtractResult> {
  if (mode === 'borderline') {
    const summary = await extractSummary(config, apiKey, title, content, []);
    return {
      entities: [],
      relations: [],
      topics: [],
      ...summary,
    };
  }

  const chunks = splitIntoChunks(content);
  const allEntities: EntityItem[] = [];
  const allRelations: RelationItem[] = [];
  const topicsSet = new Set<string>();

  for (const chunk of chunks) {
    const { entities, topics } = await extractEntities(config, apiKey, title, chunk);
    for (const e of entities) {
      if (!allEntities.some((x) => x.text === e.text && x.kind === e.kind)) allEntities.push(e);
    }
    topics.forEach((t) => topicsSet.add(t));
    const rels = await extractRelations(config, apiKey, entities, chunk);
    for (const r of rels) {
      if (!allRelations.some((x) => x.subject === r.subject && x.predicate === r.predicate && x.object === r.object)) {
        allRelations.push(r);
      }
    }
  }

  const summary = await extractSummary(config, apiKey, title, content, allEntities);

  return {
    entities: allEntities,
    relations: allRelations,
    topics: [...topicsSet],
    ...summary,
  };
}
