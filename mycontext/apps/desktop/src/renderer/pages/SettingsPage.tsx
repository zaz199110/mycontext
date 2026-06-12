import { useEffect, useState } from 'react';
import type { AppConfig } from '@mycontext/shared';
import { apiGet, apiPost, apiPut } from '../lib/api';

export default function SettingsPage() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [apiKeySet, setApiKeySet] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    apiGet<{ llm: AppConfig['llm'] & { apiKeySet?: boolean }; paths: AppConfig['paths']; queue: AppConfig['queue'] }>(
      '/api/config',
    ).then((c) => {
      setApiKeySet(!!c.llm.apiKeySet);
      setConfig({
        llm: { baseUrl: c.llm.baseUrl, model: c.llm.model },
        paths: c.paths,
        queue: c.queue,
        server: { port: 3721 },
      });
    });
  }, []);

  const save = async () => {
    if (!config) return;
    await apiPut('/api/config', { ...config, apiKey: apiKey || undefined });
    setMsg('已保存');
    if (apiKey) setApiKeySet(true);
    setApiKey('');
  };

  const testLlm = async () => {
    try {
      const res = await apiPost<{ apiKey?: string }, { ok: boolean; error?: string }>(
        '/api/config/test-llm',
        apiKey.trim() ? { apiKey: apiKey.trim() } : {},
      );
      if (res.ok && apiKey.trim()) {
        await apiPut('/api/config', { ...config!, apiKey: apiKey.trim() });
        setApiKeySet(true);
        setApiKey('');
      }
      setMsg(res.ok ? 'LLM 连接成功' : `LLM 失败: ${res.error ?? 'unknown'}`);
    } catch (err) {
      setMsg(`请求失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  if (!config) return <div className="page-title">加载中…</div>;

  return (
    <div>
      <h1 className="page-title">设置</h1>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 560 }}>
        <label>
          LLM Base URL
          <input
            style={{ width: '100%' }}
            value={config.llm.baseUrl}
            onChange={(e) => setConfig({ ...config, llm: { ...config.llm, baseUrl: e.target.value } })}
          />
        </label>
        <label>
          Model
          <input
            style={{ width: '100%' }}
            value={config.llm.model}
            onChange={(e) => setConfig({ ...config, llm: { ...config.llm, model: e.target.value } })}
          />
        </label>
        <label>
          API Key（留空则使用已保存的 Key；测试成功会自动保存新 Key）
          <input type="password" style={{ width: '100%' }} value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
        </label>
        <p style={{ margin: 0, fontSize: '0.85rem', opacity: 0.75 }}>
          已保存 Key：{apiKeySet ? '是' : '否'}
        </p>
        <label>
          origin-document
          <input
            style={{ width: '100%' }}
            value={config.paths.originDocument}
            onChange={(e) => setConfig({ ...config, paths: { ...config.paths, originDocument: e.target.value } })}
          />
        </label>
        <label>
          Vault 输出
          <input
            style={{ width: '100%' }}
            value={config.paths.vaultOutput}
            onChange={(e) => setConfig({ ...config, paths: { ...config.paths, vaultOutput: e.target.value } })}
          />
        </label>
        <label>
          LLM 并发 (1-3)
          <input
            type="number"
            min={1}
            max={3}
            value={config.queue.concurrency}
            onChange={(e) =>
              setConfig({ ...config, queue: { concurrency: Math.min(3, Math.max(1, Number(e.target.value))) } })
            }
          />
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={save}>
            保存
          </button>
          <button type="button" onClick={testLlm}>
            测试 LLM
          </button>
        </div>
        {msg && <p>{msg}</p>}
      </div>
    </div>
  );
}
