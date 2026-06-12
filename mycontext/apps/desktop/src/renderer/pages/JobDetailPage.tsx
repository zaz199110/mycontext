import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiGet, apiPost } from '../lib/api';

export default function JobDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState<{ job: Record<string, unknown>; files: unknown[]; logs: unknown[] } | null>(
    null,
  );

  const load = () => {
    if (!id) return;
    apiGet(`/api/jobs/${id}`).then(setData).catch(console.error);
  };

  useEffect(load, [id]);

  if (!data) return <div>加载中…</div>;

  const manifestPath = data.job.manifestVaultPath as string | undefined;

  return (
    <div>
      <h1 className="page-title">任务 {id?.slice(0, 8)}</h1>
      {manifestPath && (
        <div className="card" style={{ marginBottom: 12 }}>
          <h3>文件夹结构清单</h3>
          <p style={{ fontSize: '0.85rem', wordBreak: 'break-all' }}>{manifestPath}</p>
        </div>
      )}
      <div className="card">
        <pre style={{ fontSize: '0.8rem', overflow: 'auto' }}>{JSON.stringify(data.job, null, 2)}</pre>
        <button type="button" onClick={() => id && apiPost(`/api/jobs/${id}/retry`, {}).then(load)}>
          重试失败项
        </button>
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <h3>文件</h3>
        <pre style={{ fontSize: '0.75rem' }}>{JSON.stringify(data.files, null, 2)}</pre>
      </div>
    </div>
  );
}
