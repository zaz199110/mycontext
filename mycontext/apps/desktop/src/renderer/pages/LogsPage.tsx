import { useEffect, useState } from 'react';
import { apiGet } from '../lib/api';

interface LogRow {
  id: number;
  level: string;
  message: string;
  job_id: string | null;
  created_at: string;
}

export default function LogsPage() {
  const [logs, setLogs] = useState<LogRow[]>([]);

  useEffect(() => {
    apiGet<LogRow[]>('/api/logs').then(setLogs).catch(console.error);
  }, []);

  return (
    <div>
      <h1 className="page-title">日志</h1>
      <div className="card" style={{ maxHeight: 480, overflow: 'auto', fontFamily: 'monospace', fontSize: '0.8rem' }}>
        {logs.map((l) => (
          <div key={l.id} style={{ marginBottom: 6 }}>
            <span style={{ color: '#666' }}>{l.created_at}</span> [{l.level}] {l.message}
            {l.job_id ? ` (job:${l.job_id.slice(0, 8)})` : ''}
          </div>
        ))}
      </div>
    </div>
  );
}
