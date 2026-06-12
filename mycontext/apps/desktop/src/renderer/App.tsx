import { NavLink, Route, Routes } from 'react-router-dom';
import { DESKTOP_ROUTES } from '@mycontext/shared';
import OverviewPage from './pages/OverviewPage';
import IngestPage from './pages/IngestPage';
import JobsPage from './pages/JobsPage';
import JobDetailPage from './pages/JobDetailPage';
import LogsPage from './pages/LogsPage';
import SettingsPage from './pages/SettingsPage';

const nav = [
  { to: DESKTOP_ROUTES.overview, label: '概览' },
  { to: DESKTOP_ROUTES.ingest, label: '快速入库' },
  { to: DESKTOP_ROUTES.jobs, label: '任务' },
  { to: DESKTOP_ROUTES.logs, label: '日志' },
  { to: DESKTOP_ROUTES.settings, label: '设置' },
];

export default function App() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">MyContext</div>
        <nav>
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="content">
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/ingest" element={<IngestPage />} />
          <Route path="/jobs" element={<JobsPage />} />
          <Route path="/jobs/:id" element={<JobDetailPage />} />
          <Route path="/logs" element={<LogsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  );
}
