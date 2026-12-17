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
      <a className="by hand" href="https://portfolio-51ar356.vercel.app" target="_blank" rel="noreferrer">
        <span className="hide-s">built by </span>Shivam ↗
      </a>
      <a className="gh" href="https://github.com/ShivamMehta02/-Brand_Guardian-MLOps-GenAI-Multimodal" target="_blank" rel="noreferrer" aria-label="Source code on GitHub">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
        </svg>
        <span className="hide-s">GitHub</span>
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
