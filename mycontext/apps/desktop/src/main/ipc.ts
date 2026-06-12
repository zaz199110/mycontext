import { BrowserWindow, dialog, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export interface PathValidationItem {
  input: string;
  path: string | null;
  exists: boolean;
  isDirectory: boolean;
  incomplete: boolean;
}

export interface FinalizePathsResult {
  paths: string[];
  incomplete: string[];
  warnings: string[];
}

function isLikelyIncomplete(p: string): boolean {
  const trimmed = p.trim();
  if (!trimmed) return true;
  return !path.isAbsolute(trimmed) && !trimmed.includes('/') && !trimmed.includes('\\');
}

function validateOne(input: string): PathValidationItem {
  if (isLikelyIncomplete(input)) {
    return { input, path: null, exists: false, isDirectory: false, incomplete: true };
  }

  const normalized = path.normalize(input);
  try {
    const stat = fs.statSync(normalized);
    return {
      input,
      path: normalized,
      exists: true,
      isDirectory: stat.isDirectory(),
      incomplete: false,
    };
  } catch {
    return { input, path: normalized, exists: false, isDirectory: false, incomplete: false };
  }
}

/** 文件夹拖拽常展开为多个文件；若共享同一父目录则折叠为 folder ingest */
function collapseToSharedFolder(validPaths: string[]): { paths: string[]; warnings: string[] } {
  if (validPaths.length <= 1) return { paths: validPaths, warnings: [] };

  const parents = new Set(validPaths.map((p) => path.dirname(path.normalize(p))));
  if (parents.size !== 1) return { paths: validPaths, warnings: [] };

  const parent = [...parents][0]!;
  try {
    if (fs.statSync(parent).isDirectory()) {
      return {
        paths: [parent],
        warnings: [`已识别为文件夹入库：${parent}（${validPaths.length} 个拖入项）`],
      };
    }
  } catch {
    /* keep individual files */
  }

  return { paths: validPaths, warnings: [] };
}

function finalizePaths(rawPaths: string[]): FinalizePathsResult {
  const validated = rawPaths.map(validateOne);
  const incomplete = validated.filter((v) => v.incomplete).map((v) => v.input);
  const missing = validated.filter((v) => !v.incomplete && !v.exists).map((v) => v.input);

  const existing = validated
    .filter((v) => v.exists && v.path)
    .map((v) => v.path!) as string[];

  const deduped = [...new Set(existing)];
  const { paths, warnings } = collapseToSharedFolder(deduped);

  const allWarnings = [...warnings];
  if (missing.length > 0) {
    allWarnings.push(`以下路径不存在或无法访问：${missing.join(', ')}`);
  }

  return { paths, incomplete, warnings: allWarnings };
}

function focusedWindow(): BrowserWindow | null {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
}

export function registerIpcHandlers(): void {
  ipcMain.handle('mycontext:finalize-paths', (_event, rawPaths: string[]) => {
    return finalizePaths(Array.isArray(rawPaths) ? rawPaths : []);
  });

  ipcMain.handle('mycontext:pick-files', async () => {
    const win = focusedWindow();
    const result = await dialog.showOpenDialog(win ?? undefined, {
      properties: ['openFile', 'multiSelections'],
      title: '选择文件',
    });
    if (result.canceled) return [] as string[];
    return result.filePaths;
  });

  ipcMain.handle('mycontext:pick-folder', async () => {
    const win = focusedWindow();
    const result = await dialog.showOpenDialog(win ?? undefined, {
      properties: ['openDirectory'],
      title: '选择文件夹',
    });
    if (result.canceled) return [] as string[];
    return result.filePaths;
  });
}
