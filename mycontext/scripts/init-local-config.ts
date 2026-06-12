/**
 * 本地初始化配置（API Key 仅通过环境变量注入，勿写入仓库）
 *
 * PowerShell:
 *   $env:MYCONTEXT_API_KEY="your-key"
 *   pnpm setup:local
 */
import { saveConfig, ensureVaultSkeleton } from '../packages/core/dist/config/store.js';
import { saveApiKey } from '../packages/core/dist/config/secrets.js';
import { DEFAULT_CONFIG } from '../packages/shared/dist/index.js';

const apiKey = process.env.MYCONTEXT_API_KEY;
if (!apiKey) {
  console.error('请设置环境变量 MYCONTEXT_API_KEY');
  process.exit(1);
}

saveConfig(DEFAULT_CONFIG);
saveApiKey(apiKey);
ensureVaultSkeleton(DEFAULT_CONFIG.paths.vaultOutput);

console.log('已写入 config.json 与加密 secrets.json');
console.log(`LLM: ${DEFAULT_CONFIG.llm.baseUrl} / ${DEFAULT_CONFIG.llm.model}`);
