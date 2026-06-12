/**
 * 将 MYCONTEXT_API_KEY 或 dev-key.local.ts 写入 %APPDATA%/MyContext/secrets.json
 *
 * PowerShell:
 *   $env:MYCONTEXT_API_KEY="tp-xxxx"
 *   pnpm tsx scripts/sync-dev-key.ts
 */
import { saveApiKey, isApiKeySet, loadApiKey } from '../packages/core/dist/config/secrets.js';

const key = process.env.MYCONTEXT_API_KEY?.trim() || loadApiKey();
if (!key) {
  console.error('请设置 MYCONTEXT_API_KEY，或复制 dev-key.local.example.ts → dev-key.local.ts 并填入 Key');
  process.exit(1);
}

saveApiKey(key);
console.log(isApiKeySet() ? '已写入 secrets.json' : '写入失败');
