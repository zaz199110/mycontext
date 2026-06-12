import fs from 'node:fs';
import path from 'node:path';
import {
  type FileAdmission,
  type IngestScanFilePreview,
  type IngestScanResponse,
} from '@mycontext/shared';
import { contentHash } from '@mycontext/shared/node';
import { analyzeMarkdown, scoreAdmission } from '../admission/score.js';
import { maxBytesForPath } from './walk.js';
import { isInsideOrigin, walkInputs } from './walk.js';

function previewFile(
  filePath: string,
  originRoot: string,
  dbHashExists: (hash: string) => boolean,
): IngestScanFilePreview {
  const normalized = path.normalize(filePath);
  const willCopy = !isInsideOrigin(normalized, originRoot);
  let size = 0;
  try {
    size = fs.statSync(normalized).size;
  } catch {
    return {
      path: normalized,
      willCopy,
      sourceType: 'file',
      admission: 'dropped',
      score: 0,
      skipReason: 'unsupported_type',
    };
  }

  const maxB = maxBytesForPath(normalized);
  if (maxB === 0) {
    return {
      path: normalized,
      willCopy,
      sourceType: 'file',
      admission: 'dropped',
      score: 0,
      skipReason: 'unsupported_type',
    };
  }

  if (size > maxB) {
    return {
      path: normalized,
      willCopy,
      sourceType: normalized.match(/\.(png|jpe?g|webp|gif)$/i) ? 'image' : 'file',
      admission: 'skipped',
      score: 0,
      skipReason: 'file_too_large',
    };
  }

  const buf = fs.readFileSync(normalized);
  const hash = contentHash(buf);
  const isImage = /\.(png|jpe?g|webp|gif)$/i.test(normalized);

  if (dbHashExists(hash)) {
    return {
      path: normalized,
      willCopy,
      sourceType: normalized.match(/\.(png|jpe?g|webp|gif)$/i) ? 'image' : 'file',
      admission: 'skipped',
      score: 0,
      skipReason: 'hash_unchanged',
    };
  }

  const text = isImage ? '[image]' : buf.toString('utf-8');
  const { score, admission } = isImage
    ? { score: 0.85, admission: 'admitted' as const }
    : scoreAdmission(analyzeMarkdown(text));

  return {
    path: normalized,
    willCopy,
    sourceType: isImage ? 'image' : 'file',
    admission: admission as FileAdmission,
    score,
    skipReason: undefined,
  };
}

export function scanForIngest(
  inputPaths: string[],
  originDocumentRoot: string,
  dbHashExists: (hash: string) => boolean = () => false,
): IngestScanResponse {
  const entries = walkInputs(inputPaths);
  const files = entries.map((e) => previewFile(e.path, originDocumentRoot, dbHashExists));

  const summary = {
    total: files.length,
    toCopy: files.filter((f) => f.willCopy).length,
    admitted: files.filter((f) => f.admission === 'admitted').length,
    borderline: files.filter((f) => f.admission === 'borderline').length,
    dropped: files.filter((f) => f.admission === 'dropped').length,
    skipped: files.filter((f) => f.admission === 'skipped').length,
  };

  return { files, summary };
}

export function readFileContent(filePath: string): Buffer {
  return fs.readFileSync(filePath);
}
