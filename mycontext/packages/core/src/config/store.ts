import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONFIG, type AppConfig } from '@mycontext/shared';

const APP_DIR = path.join(process.env.APPDATA ?? '.', 'MyContext');
const CONFIG_PATH = path.join(APP_DIR, 'config.json');

export function getAppDir(): string {
  return APP_DIR;
}

export function loadConfig(): AppConfig {
  if (!fs.existsSync(CONFIG_PATH)) {
    return structuredClone(DEFAULT_CONFIG);
  }
  const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8')) as Partial<AppConfig>;
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    llm: { ...DEFAULT_CONFIG.llm, ...raw.llm },
    paths: { ...DEFAULT_CONFIG.paths, ...raw.paths },
    queue: { ...DEFAULT_CONFIG.queue, ...raw.queue },
    server: { ...DEFAULT_CONFIG.server, ...raw.server },
  };
}

export function saveConfig(config: AppConfig): void {
  fs.mkdirSync(APP_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8');
}

export function ensureVaultSkeleton(vaultOutput: string): void {
  for (const dir of ['summaries', 'entities', 'relations', 'uncategorized/documents']) {
    fs.mkdirSync(path.join(vaultOutput, dir), { recursive: true });
  }
  const indexPath = path.join(vaultOutput, '_index.md');
  if (!fs.existsSync(indexPath)) {
    fs.writeFileSync(
      indexPath,
      '---\ntitle: MyContext Index\n---\n\n# MyContext 知识索引\n\n> 由 MyContext 自动生成\n',
      'utf-8',
    );
  }
}
