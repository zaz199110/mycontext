import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_IMAGE_FILE_BYTES,
  MAX_TEXT_FILE_BYTES,
  SUPPORTED_IMAGE_EXT,
  SUPPORTED_TEXT_EXT,
  type SourceType,
} from '@mycontext/shared';

const SKIP_DIRS = new Set(['.git', 'node_modules', '.obsidian', '__pycache__', 'Vault', 'origin-document']);

export { SKIP_DIRS };

function extOf(p: string): string {
  return path.extname(p).toLowerCase();
}

export function classifyFile(p: string): SourceType | null {
  const ext = extOf(p);
  if ((SUPPORTED_TEXT_EXT as readonly string[]).includes(ext)) return 'file';
  if ((SUPPORTED_IMAGE_EXT as readonly string[]).includes(ext)) return 'image';
  return null;
}

export function maxBytesForPath(p: string): number {
  const kind = classifyFile(p);
  if (kind === 'image') return MAX_IMAGE_FILE_BYTES;
  if (kind === 'file') return MAX_TEXT_FILE_BYTES;
  return 0;
}

export interface WalkEntry {
  path: string;
  sourceType: SourceType;
  size: number;
}

/** 递归收集 md/txt/图片；文件夹入口本身不列入（由 scan 逻辑单独处理结构清单） */
export function walkInputs(inputPaths: string[]): WalkEntry[] {
  const out: WalkEntry[] = [];
  const seen = new Set<string>();

  function walkFile(filePath: string, sourceType: SourceType): void {
    const norm = path.normalize(filePath);
    if (seen.has(norm)) return;
    seen.add(norm);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(norm);
    } catch {
      return;
    }
    if (!stat.isFile()) return;
    out.push({ path: norm, sourceType, size: stat.size });
  }

  function walkDir(dir: string): void {
    const norm = path.normalize(dir);
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(norm, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = path.join(norm, ent.name);
      if (ent.isDirectory()) {
        if (SKIP_DIRS.has(ent.name)) continue;
        walkDir(full);
      } else if (ent.isFile()) {
        const kind = classifyFile(full);
        if (kind) walkFile(full, kind);
      }
    }
  }

  for (const input of inputPaths) {
    const norm = path.normalize(input);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(norm);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      walkDir(norm);
    } else if (stat.isFile()) {
      const kind = classifyFile(norm);
      if (kind) walkFile(norm, kind);
    }
  }

  return out;
}

export function isInsideOrigin(filePath: string, originRoot: string): boolean {
  const a = path.normalize(filePath).toLowerCase();
  const b = path.normalize(originRoot).toLowerCase();
  return a.startsWith(b + path.sep) || a === b;
}
