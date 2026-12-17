import { useState } from 'react';
import { Link } from 'react-router-dom';
import { findingsOf, fmt, durationOf, relTime, youtubeId } from '../lib/audits';

const color = (a) =>
  a.status === 'running' ? 'var(--acc)' : a.status === 'error' ? 'var(--mute)' : a.result?.status === 'PASS' ? 'var(--grn)' : 'var(--red)';

const sub = (a) => {
  if (a.status === 'running') return 'Running…';
  if (a.status === 'error') return 'Failed to run';
  const n = findingsOf(a).length;
  return `${n ? `${n} finding${n > 1 ? 's' : ''}` : 'No findings'} · ${a.sample ? 'sample' : relTime(a.created)}`;
};

export default function AuditList({ audits, current, onSubmit }) {
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('all');

  const submit = (e) => {
    e.preventDefault();
    const u = url.trim();
    if (!youtubeId(u)) {
      setErr('Paste a YouTube link (youtube.com/watch, youtu.be or shorts).');
      return;
    }
    setErr('');
    setUrl('');
    onSubmit(u);
  };

  const shown = audits.filter(
    (a) => filter === 'all' || (filter === 'fail' ? a.result?.status === 'FAIL' : a.result?.status === 'PASS'),
  );

  return (
    <aside className="list">
      <form className="new" onSubmit={submit}>
        <label htmlFor="new-url" className="sr">YouTube link</label>
        <div className="nrow">
          <input id="new-url" type="url" placeholder="Paste a YouTube link" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="b" type="submit">Audit</button>
        </div>
        {err && <p className="ferr">{err}</p>}
        {audits.length === 1 && !err && <p className="hand" style={{ marginTop: 8 }}>paste any YouTube ad to try it</p>}
      </form>
      <div className="filt" role="group" aria-label="Filter">
        {[['all', 'All'], ['fail', 'Failing'], ['pass', 'Passing']].map(([k, l]) => (
          <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      <div className="items">
        {shown.map((a) => (
          <Link key={a.id} to={`/audits/${a.id}`} className="it" aria-current={a.id === current ? 'page' : undefined}>
            <span className={`sd${a.status === 'running' ? ' pulse' : ''}`} style={{ '--c': color(a) }} />
            <span className="t">{a.title || a.url}</span>
            <span className="m mono">{a.result ? fmt(durationOf(a)) : ''}</span>
            <span className="s">{sub(a)}</span>
          </Link>
        ))}
      </div>
      <p className="foot">Audits are saved in this browser.</p>
    </aside>
  );
}
