import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getAppDir } from './store.js';

const APP_SALT = 'mycontext-secrets-v1';
const SECRETS_FILE = () => path.join(getAppDir(), 'secrets.json');
const require = createRequire(import.meta.url);

function deriveKey(): Buffer {
  const seed = `${os.hostname()}:${os.userInfo().username}:${APP_SALT}`;
  return scryptSync(seed, APP_SALT, 32);
}

export function encryptApiKey(plain: string): string {
  const key = deriveKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

export function decryptApiKey(encoded: string): string {
  const key = deriveKey();
  const buf = Buffer.from(encoded, 'base64');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

/** 可选本地文件 dev-key.local.ts（gitignore），编译后为 dev-key.local.js */
function loadDevKeyFromLocalFile(): string | null {
  try {
    const mod = require('./dev-key.local.js') as { DEV_API_KEY?: string };
    const k = mod.DEV_API_KEY?.trim();
    if (k && !k.includes('your-mimo')) return k;
  } catch {
    /* 未创建 dev-key.local.ts */
  }
  return null;
}

let devKeySynced = false;

export function loadApiKey(): string | null {
  if (process.env.MYCONTEXT_API_KEY?.trim()) return process.env.MYCONTEXT_API_KEY.trim();

  const p = SECRETS_FILE();
  if (fs.existsSync(p)) {
    try {
      const raw = JSON.parse(fs.readFileSync(p, 'utf-8')) as { apiKeyEnc?: string };
      if (raw.apiKeyEnc) return decryptApiKey(raw.apiKeyEnc);
    } catch {
      /* fall through */
    }
  }

  return loadDevKeyFromLocalFile();
}

export function saveApiKey(apiKey: string): void {
  fs.mkdirSync(getAppDir(), { recursive: true });
  fs.writeFileSync(SECRETS_FILE(), JSON.stringify({ apiKeyEnc: encryptApiKey(apiKey) }, null, 2), 'utf-8');
}

export function isApiKeySet(): boolean {
  const key = loadApiKey();
  return !!key && key.length > 0;
}

/** 启动时将 env / dev-key.local 同步到加密 secrets.json（若已配置） */
export function ensureDevKeySynced(): void {
  if (devKeySynced) return;
  devKeySynced = true;

  const fromEnv = process.env.MYCONTEXT_API_KEY?.trim();
  const fromLocal = loadDevKeyFromLocalFile();
  const key = fromEnv || fromLocal;
  if (key) saveApiKey(key);
}
