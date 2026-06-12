import fs from 'node:fs';
import path from 'node:path';
import { hash8 } from '@mycontext/shared/node';
import { isInsideOrigin } from './walk.js';

export function copyToOrigin(
  sourcePath: string,
  originRoot: string,
): { originPath: string; originalPath?: string } {
  if (isInsideOrigin(sourcePath, originRoot)) {
    return { originPath: path.normalize(sourcePath) };
  }

  fs.mkdirSync(originRoot, { recursive: true });
  const base = path.basename(sourcePath);
  const ext = path.extname(base);
  const stem = path.basename(base, ext);
  let dest = path.join(originRoot, base);
  if (fs.existsSync(dest)) {
    dest = path.join(originRoot, `${stem}-${hash8(sourcePath)}${ext}`);
  }
  fs.copyFileSync(sourcePath, dest);
  return { originPath: dest, originalPath: path.normalize(sourcePath) };
}
