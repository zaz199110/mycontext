import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONFIG, type AppConfig } from '@mycontext/shared';

const CONFIG_PATH = path.join(process.env.APPDATA ?? '.', 'MyContext', 'config.json');

export function loadConfig(): AppConfig {
  if (!fs.existsSync(CONFIG_PATH)) return { ...DEFAULT_CONFIG };
  return { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8')) };
}
