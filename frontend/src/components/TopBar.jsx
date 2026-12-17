import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { findingsOf, fmt } from '../lib/audits';

export default function TopBar({ view, audit, onRerun }) {
  const [saved, setSaved] = useState(false);

  const exportReport = () => {
    const r = audit.result;
    const lines = [
      `Brand Guardian audit: ${audit.title || audit.url || audit.id}`,
      `Session: ${r.session_id}   Result: ${r.status}   Mode: ${r.mode || 'live'}`,
      audit.url ? `Video: ${audit.url}` : '',
      '',
      'Summary',
      r.final_report,
      '',
      'Findings',
      ...findingsOf(audit).map(
        (f, i) =>
          `${i + 1}. [${f.severity}] ${f.category}${f.timestamp ? ` @ ${f.timestamp}` : ''}\n   ${f.description}${f.evidence ? `\n   Evidence: ${f.evidence}` : ''}`,
      ),
      '',
      'Rules retrieved',
      ...(r.rules_used || []).map((x) => `- ${x.source}${x.page != null ? ` p.${x.page + 1}` : ''}: ${x.excerpt}`),
      '',
      'Transcript',
      ...(r.transcript_segments || []).map((s) => `[${fmt(s.start)}] ${s.text}`),
    ];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }));
    a.download = `audit_${r.session_id}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <header className="top">
      <span className="mark" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      </span>
      <div className="crumb">
        <span className="m">Brand Guardian</span>
        {view === 'review' && audit && (
          <>
            <span className="m">/</span>
            <b>{audit.title || audit.url || 'Audit'}</b>
          </>
        )}
      </div>
      <nav className="seg" aria-label="View">
        <NavLink to="/" end className={() => (view === 'review' ? 'on' : '')}>Review</NavLink>
        <NavLink to="/overview" className={({ isActive }) => (isActive ? 'on' : '')}>Overview</NavLink>
      </nav>
      <span className="sp" />
      <a className="by" href="https://portfolio-51ar356.vercel.app" target="_blank" rel="noreferrer">
        <span className="hide-s">Built by </span>Shivam Mehta ↗
      </a>
      {view === 'review' && audit?.result && (
        <>
          {audit.url && <button className="b hide-s" onClick={onRerun}>Re-run</button>}
          <button className="b pri" onClick={exportReport}>{saved ? 'Saved' : 'Export'}</button>
        </>
      )}
    </header>
  );
}
