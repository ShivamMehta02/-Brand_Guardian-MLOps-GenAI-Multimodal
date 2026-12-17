import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import TopBar from './components/TopBar';
import AuditList from './components/AuditList';
import Review from './components/Review';
import Overview from './components/Overview';
import { SAMPLE, fetchTitle, loadHistory, runAudit, saveHistory } from './lib/audits';

function Shell() {
  const [audits, setAudits] = useState(() => loadHistory());
  const navigate = useNavigate();
  const all = useMemo(() => [...audits, SAMPLE], [audits]);

  useEffect(() => saveHistory(audits), [audits]);

  const update = useCallback((id, patch) => setAudits((xs) => xs.map((a) => (a.id === id ? { ...a, ...patch } : a))), []);

  const start = useCallback(
    async (url) => {
      const tmp = `run_${Date.now()}`;
      const started = Date.now();
      setAudits((xs) => [{ id: tmp, url, title: null, created: new Date().toISOString(), status: 'running', fixed: [] }, ...xs]);
      navigate(`/audits/${tmp}`);
      fetchTitle(url).then((title) => title && update(tmp, { title }));
      try {
        const result = await runAudit(url);
        setAudits((xs) =>
          xs.map((a) => (a.id === tmp ? { ...a, id: result.session_id, status: undefined, result, elapsedMs: Date.now() - started } : a)),
        );
        navigate(`/audits/${result.session_id}`, { replace: true });
      } catch (e) {
        update(tmp, { status: 'error', error: e.message || 'Could not reach the audit server.' });
      }
    },
    [navigate, update],
  );

  const remove = useCallback(
    (id) => {
      setAudits((xs) => xs.filter((a) => a.id !== id));
      navigate('/');
    },
    [navigate],
  );

  return (
    <div className="app">
      <Routes>
        <Route path="/overview" element={<><TopBar view="overview" /><Overview audits={audits} /></>} />
        <Route path="/audits/:id" element={<ReviewRoute all={all} start={start} update={update} remove={remove} />} />
        <Route path="/results/:id" element={<LegacyResult />} />
        <Route path="*" element={<Navigate to={`/audits/${all[0].id}`} replace />} />
      </Routes>
    </div>
  );
}

function ReviewRoute({ all, start, update, remove }) {
  const { id } = useParams();
  const audit = all.find((a) => a.id === id);
  if (!audit) return <Navigate to={`/audits/${all[0].id}`} replace />;
  return (
    <>
      <TopBar view="review" audit={audit} onRerun={() => audit.url && start(audit.url)} />
      <div className="rev">
        <AuditList audits={all} current={id} onSubmit={start} />
        <Review key={id} audit={audit} update={update} remove={remove} />
      </div>
    </>
  );
}

function LegacyResult() {
  const { id } = useParams();
  return <Navigate to={`/audits/${id}`} replace />;
}

// VITE_HASH_ROUTER=1 builds a static preview (no server rewrites), e.g. for an artifact page.
const Router = import.meta.env.VITE_HASH_ROUTER ? HashRouter : BrowserRouter;

export default function App() {
  return (
    <Router>
      <Shell />
    </Router>
  );
}
