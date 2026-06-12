import { useCallback, useState } from 'react';
import { apiPost } from '../lib/api';
import type { IngestScanResponse } from '@mycontext/shared';

function getBridge(): Window['mycontext'] | null {
  return typeof window !== 'undefined' && window.mycontext ? window.mycontext : null;
}

export default function IngestPage() {
  const [scan, setScan] = useState<IngestScanResponse | null>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');

  const scanPaths = useCallback(async (nextPaths: string[], warnings: string[] = []) => {
    if (nextPaths.length === 0) {
      setMessage('未选择有效路径');
      setScan(null);
      return;
    }

    setPaths(nextPaths);
    try {
      const result = await apiPost<{ paths: string[] }, IngestScanResponse>('/api/ingest/scan', {
        paths: nextPaths,
      });
      setScan(result);
      const warnText = warnings.length ? `${warnings.join(' ')} ` : '';
      setMessage(warnText);
    } catch (err) {
      setScan(null);
      setMessage(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const resolveAndScan = useCallback(
    async (files: File[]) => {
      const bridge = getBridge();
      if (!bridge) {
        setMessage('请在 MyContext Desktop 中使用拖拽（浏览器环境不支持路径解析）');
        return;
      }

      const result = await bridge.resolveDroppedPaths(files);

      if (result.incomplete.length > 0) {
        setMessage(
          `无法解析完整路径：${result.incomplete.join(', ')}。请使用下方「选择文件夹」或「选择文件」。`,
        );
        setScan(null);
        setPaths([]);
        return;
      }

      await scanPaths(result.paths, result.warnings);
    },
    [scanPaths],
  );

  const onDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files);
      if (files.length === 0) return;
      await resolveAndScan(files);
    },
    [resolveAndScan],
  );

  const onPickFiles = async () => {
    const bridge = getBridge();
    if (!bridge) return;
    const picked = await bridge.pickFiles();
    if (picked.length === 0) return;
    await scanPaths(picked);
  };

  const onPickFolder = async () => {
    const bridge = getBridge();
    if (!bridge) return;
    const picked = await bridge.pickFolder();
    if (picked.length === 0) return;
    await scanPaths(picked);
  };

  const onConfirm = async () => {
    setSubmitting(true);
    setMessage('');
    try {
      const res = await apiPost<{ paths: string[]; confirm: true }, { jobId: string }>(
        '/api/ingest/submit',
        { paths, confirm: true },
      );
      setMessage(`已提交任务 ${res.jobId}`);
      setScan(null);
      setPaths([]);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h1 className="page-title">快速入库</h1>
      <div className="dropzone" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
        拖拽文件、文件夹或图片到此处
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
        <button type="button" onClick={onPickFiles}>
          选择文件
        </button>
        <button type="button" onClick={onPickFolder}>
          选择文件夹
        </button>
      </div>

      {scan && (
        <div className="card" style={{ marginTop: '1rem' }}>
          <p>
            共 {scan.summary.total} 项 · 复制 {scan.summary.toCopy} · admit {scan.summary.admitted} · skip{' '}
            {scan.summary.skipped}
          </p>
          <ul style={{ fontSize: '0.85rem', maxHeight: 160, overflow: 'auto' }}>
            {scan.files.slice(0, 20).map((f) => (
              <li key={f.path}>
                {f.path.split(/[/\\]/).pop()} — {f.admission}
                {f.skipReason ? ` (${f.skipReason})` : ''}
              </li>
            ))}
          </ul>
          <button type="button" onClick={onConfirm} disabled={submitting} style={{ marginTop: '0.75rem' }}>
            {submitting ? '提交中…' : '确认萃取'}
          </button>
        </div>
      )}
      {message && <p style={{ marginTop: '1rem' }}>{message}</p>}
    </div>
  );
}
