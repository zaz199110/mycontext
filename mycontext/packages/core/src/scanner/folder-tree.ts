import fs from 'node:fs';
import path from 'node:path';
import { SKIP_DIRS } from './walk.js';

interface TreeEntry {
  name: string;
  isDirectory: boolean;
}

function listEntries(dir: string): TreeEntry[] {
  let dirents: fs.Dirent[];
  try {
    dirents = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const entries: TreeEntry[] = [];
  for (const ent of dirents) {
    if (ent.isDirectory() && SKIP_DIRS.has(ent.name)) continue;
    entries.push({ name: ent.name, isDirectory: ent.isDirectory() });
  }

  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });

  return entries;
}

function appendTreeLines(dir: string, prefix: string, lines: string[]): void {
  const entries = listEntries(dir);
  for (let i = 0; i < entries.length; i += 1) {
    const ent = entries[i]!;
    const isLast = i === entries.length - 1;
    const connector = isLast ? '└── ' : '├── ';
    const suffix = ent.isDirectory ? '/' : '';
    lines.push(`${prefix}${connector}${ent.name}${suffix}`);

    if (ent.isDirectory) {
      const childPrefix = prefix + (isLast ? '    ' : '│   ');
      appendTreeLines(path.join(dir, ent.name), childPrefix, lines);
    }
  }
}

/** 递归生成文件夹 ASCII 树（跳过与 walk 相同的目录） */
export function buildFolderTree(folderPath: string): string {
  const norm = path.normalize(folderPath);
  const rootName = `${path.basename(norm)}/`;
  const lines = [rootName];
  appendTreeLines(norm, '', lines);
  return lines.join('\n');
}
