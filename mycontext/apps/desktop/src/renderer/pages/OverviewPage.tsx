import { useEffect, useState } from 'react';
import { apiGet } from '../lib/api';

export default function OverviewPage() {
  const [stats, setStats] = useState<{ objectCount: number; entityCount: number; documentCount: number } | null>(null);

  useEffect(() => {
    apiGet('/api/stats').then(setStats).catch(console.error);
  }, []);

  return (
    <div>
      <h1 className="page-title">概览</h1>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
        <div className="card">入库对象：{stats?.objectCount ?? '—'}</div>
        <div className="card">实体数：{stats?.entityCount ?? '—'}</div>
        <div className="card">文档数：{stats?.documentCount ?? '—'}</div>
      </div>
    </div>
  );
}
