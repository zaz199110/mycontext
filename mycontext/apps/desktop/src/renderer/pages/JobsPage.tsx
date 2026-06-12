import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiGet } from '../lib/api';
import type { StatsResponse } from '@mycontext/shared';

export default function JobsPage() {
  const [jobs, setJobs] = useState<StatsResponse['recentJobs']>([]);

  useEffect(() => {
    apiGet<Array<StatsResponse['recentJobs'][0]>>('/api/jobs?limit=50').then(setJobs).catch(console.error);
  }, []);

  return (
    <div>
      <h1 className="page-title">任务</h1>
      <div className="card">
        <table style={{ width: '100%', fontSize: '0.9rem' }}>
          <thead>
            <tr>
              <th align="left">状态</th>
              <th align="left">源路径</th>
              <th align="left">文件数</th>
              <th align="left">时间</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id}>
                <td>{j.status}</td>
                <td>
                  <Link to={`/jobs/${j.id}`}>{j.sourcePath.split(/[/\\]/).pop()}</Link>
                </td>
                <td>{j.fileCount}</td>
                <td>{j.createdAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
