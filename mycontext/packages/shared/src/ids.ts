import { createHash } from 'node:crypto';
import path from 'node:path';

export function contentHash(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex').slice(0, 16);
}

export function nodeId(kind: string, name: string, slug = ''): string {
  return createHash('sha256').update(`${kind}:${name}:${slug}`).digest('hex').slice(0, 16);
}

export function edgeId(sourceId: string, targetId: string, kind: string): string {
  return createHash('sha256').update(`${sourceId}:${targetId}:${kind}`).digest('hex').slice(0, 16);
}

export function fileSlug(filePath: string): string {
  const base = path.basename(filePath, path.extname(filePath));
  return base.replace(/[^\w\u4e00-\u9fff.-]+/g, '-').replace(/^-+|-+$/g, '') || 'untitled';
}

export function hash8(data: string): string {
  return createHash('sha256').update(data).digest('hex').slice(0, 8);
}
