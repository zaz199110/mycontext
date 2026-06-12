import { spawn, execSync, type ChildProcess } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { app } from 'electron';

let serverProcess: ChildProcess | null = null;
let spawnedByApp = false;

function repoRoot(): string {
  // out/main → apps/desktop → apps → mycontext
  return path.join(__dirname, '../../../../');
}

function serverEntryPath(): string {
  return path.join(repoRoot(), 'packages/server/dist/index.js');
}

function healthCheck(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/health`, (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForHealth(port: number, timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await healthCheck(port)) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`API 未在 ${timeoutMs}ms 内启动（127.0.0.1:${port}）`);
}

/** 开发模式下清掉占用端口的旧 API，避免代码更新后仍连到旧进程 */
function killProcessOnPort(port: number): void {
  try {
    if (process.platform === 'win32') {
      const out = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf8' });
      const pids = new Set<number>();
      for (const line of out.split('\n')) {
        if (!line.includes('LISTENING')) continue;
        const pid = Number(line.trim().split(/\s+/).pop());
        if (pid > 0) pids.add(pid);
      }
      for (const pid of pids) {
        execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' });
      }
    } else {
      execSync(`lsof -ti :${port} | xargs kill -9`, { stdio: 'ignore' });
    }
  } catch {
    /* 无进程占用 */
  }
}

/** 用系统 Node 子进程启动 API，避免 Electron 与 better-sqlite3 ABI 冲突 */
export async function bootServer(port = 3721): Promise<void> {
  const isDev = !app.isPackaged;
  if (await healthCheck(port)) {
    if (isDev) {
      killProcessOnPort(port);
      await new Promise((r) => setTimeout(r, 400));
    } else {
      return;
    }
  }

  const entry = serverEntryPath();
  serverProcess = spawn(process.platform === 'win32' ? 'node.exe' : 'node', [entry], {
    cwd: repoRoot(),
    env: { ...process.env },
    stdio: 'inherit',
    windowsHide: true,
  });
  spawnedByApp = true;

  serverProcess.on('exit', (code, signal) => {
    if (code !== 0 && code !== null) {
      console.error(`MyContext API exited: code=${code} signal=${signal}`);
    }
    serverProcess = null;
    spawnedByApp = false;
  });

  app.on('will-quit', () => {
    if (spawnedByApp && serverProcess && !serverProcess.killed) {
      serverProcess.kill();
    }
  });

  await waitForHealth(port);
}
