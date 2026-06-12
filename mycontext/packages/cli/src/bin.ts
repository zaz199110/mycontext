#!/usr/bin/env node
import { Command } from 'commander';
import { loadConfig } from './client.js';

const OFFLINE = 'MyContext 未运行。请先启动 MyContext Desktop。';

function nestKey(keyPath: string, value: unknown): Record<string, unknown> {
  const parts = keyPath.split('.').filter(Boolean);
  if (parts.length === 0) throw new Error('key 不能为空');
  if (parts.length === 1) return { [parts[0]!]: value };
  const [head, ...tail] = parts;
  return { [head!]: nestKey(tail.join('.'), value) };
}

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const cfg = loadConfig();
  return fetch(`http://127.0.0.1:${cfg.server.port}${path}`, init);
}

const program = new Command();
program.name('mycontext').description('MyContext CLI');

program
  .command('status')
  .description('Show queue and stats')
  .action(async () => {
    const res = await apiFetch('/api/stats');
    if (!res.ok) {
      console.error(OFFLINE);
      process.exit(1);
    }
    console.log(JSON.stringify(await res.json(), null, 2));
  });

program
  .command('explore')
  .argument('<query>', 'keyword or phrase')
  .action(async (query: string) => {
    const url = `/api/explore?q=${encodeURIComponent(query)}`;
    const res = await apiFetch(url);
    if (!res.ok) {
      console.error(OFFLINE);
      process.exit(1);
    }
    const data = (await res.json()) as { markdown: string };
    process.stdout.write(data.markdown);
  });

program
  .command('ingest')
  .argument('<paths...>', 'files or folders')
  .action(async (paths: string[]) => {
    const res = await apiFetch('/api/ingest/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths, confirm: true }),
    });
    if (!res.ok) {
      console.error('提交失败。请确认 MyContext Desktop 已启动。');
      process.exit(1);
    }
    console.log(JSON.stringify(await res.json(), null, 2));
  });

const jobs = program.command('jobs').description('Job management');
jobs
  .command('list')
  .action(async () => {
    const res = await apiFetch('/api/jobs');
    if (!res.ok) {
      console.error(OFFLINE);
      process.exit(1);
    }
    console.log(JSON.stringify(await res.json(), null, 2));
  });
jobs
  .command('get')
  .argument('<id>')
  .action(async (id: string) => {
    const res = await apiFetch(`/api/jobs/${id}`);
    if (!res.ok) {
      console.error(OFFLINE);
      process.exit(1);
    }
    console.log(JSON.stringify(await res.json(), null, 2));
  });
jobs
  .command('retry')
  .argument('<id>')
  .action(async (id: string) => {
    const res = await apiFetch(`/api/jobs/${id}/retry`, { method: 'POST' });
    if (!res.ok) {
      console.error(OFFLINE);
      process.exit(1);
    }
    console.log(JSON.stringify(await res.json(), null, 2));
  });

const configCmd = program.command('config').description('Config');
configCmd
  .command('get')
  .argument('[key]', 'optional key path')
  .action(async (key?: string) => {
    const res = await apiFetch('/api/config');
    if (!res.ok) {
      console.error(OFFLINE);
      process.exit(1);
    }
    const data = await res.json();
    if (!key) {
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    const parts = key.split('.');
    let cur: unknown = data;
    for (const p of parts) cur = (cur as Record<string, unknown>)?.[p];
    console.log(JSON.stringify(cur, null, 2));
  });

configCmd
  .command('set')
  .description('Set config value via PUT /api/config')
  .argument('<key>', 'dot path, e.g. llm.model or apiKey')
  .argument('<json>', 'JSON value, e.g. \\"mimo-v2.5\\" or 2')
  .action(async (key: string, jsonStr: string) => {
    let value: unknown;
    try {
      value = JSON.parse(jsonStr);
    } catch {
      console.error('第二个参数必须是合法 JSON，例如: "mimo-v2.5" 或 2');
      process.exit(1);
    }

    const body = key === 'apiKey' ? { apiKey: value } : nestKey(key, value);

    const res = await apiFetch('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      console.error(OFFLINE);
      process.exit(1);
    }

    console.log(JSON.stringify(await res.json(), null, 2));
  });

program.parse();
