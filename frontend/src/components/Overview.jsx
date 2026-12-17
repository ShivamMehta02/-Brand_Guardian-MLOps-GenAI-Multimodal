import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { durationOf, findingsOf, fmt, relTime } from '../lib/audits';

const isCrit = (f) => String(f.severity).toUpperCase() === 'CRITICAL';

export default function Overview({ audits }) {
  const navigate = useNavigate();
  const [now] = useState(() => Date.now());
  const done = audits.filter((a) => a.result && a.result.mode !== 'demo');

  if (done.length === 0) {
    return (
      <section className="ov">
        <p className="hand" style={{ fontSize: 22, marginBottom: 6 }}>nothing here yet</p>
        <h2>No live audits yet</h2>
        <p className="m">
          This page fills in from the audits you run in this browser. Demo-mode answers are left out, since they don't analyze the video.
        </p>
        <button className="b pri" style={{ marginTop: 16 }} onClick={() => navigate('/')}>Run an audit</button>
      </section>
    );
  }

  const fails = done.filter((a) => a.result.status === 'FAIL');
  const all = done.flatMap(findingsOf);
  const times = done.map((a) => a.elapsedMs).filter(Boolean).sort((a, b) => a - b);
  const median = times.length ? times[Math.floor(times.length / 2)] / 1000 : null;

  // last 6 weeks, oldest first
  const weeks = Array.from({ length: 6 }, (_, i) => {
    const hi = now - (5 - i) * 7 * 864e5;
    const lo = hi - 7 * 864e5;
    const inW = done.filter((a) => {
      const c = new Date(a.created).getTime();
      return c > lo && c <= hi;
    });
    return { pass: inW.filter((a) => a.result.status === 'PASS').length, fail: inW.filter((a) => a.result.status === 'FAIL').length };
  });
  const wmax = Math.max(1, ...weeks.map((w) => w.pass + w.fail));

  const cats = Object.entries(
    all.reduce((m, f) => {
      const k = f.category || 'Other';
      m[k] = m[k] || { n: 0, crit: false };
      m[k].n += 1;
      m[k].crit ||= isCrit(f);
      return m;
    }, {}),
  )
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 6);
  const cmax = Math.max(1, ...cats.map((c) => c[1].n));

  return (
    <section className="ov">
      <h2>{fails.length} of {done.length} audited ads failed</h2>
      <p className="m">{cats[0] ? `“${cats[0][0]}” comes up most.` : 'No findings so far.'} Counts cover live audits run in this browser.</p>
      <div className="nums">
        <div><b>{done.length}</b><span>audits</span></div>
        <div><b>{Math.round((fails.length / done.length) * 100)}%</b><span>failed</span></div>
        <div><b>{all.filter(isCrit).length}</b><span>critical findings</span></div>
        <div><b>{median ? `${median.toFixed(0)}s` : '—'}</b><span>median run time</span></div>
      </div>
      <div className="two">
        <div className="box2">
          <h3>Audits per week <span className="m"><i style={{ color: 'var(--grn)' }}>■</i> pass <i style={{ color: 'var(--red)' }}>■</i> fail</span></h3>
          <div className="wk">
            {weeks.map((w, i) => (
              <div key={i} title={`${w.pass} pass, ${w.fail} fail`}>
                <i style={{ height: `${(w.fail / wmax) * 100}%`, background: 'var(--red)' }} />
                <i style={{ height: `${(w.pass / wmax) * 100}%`, background: 'var(--grn)' }} />
                <span>{i === 5 ? 'This wk' : `${5 - i}w ago`}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="box2">
          <h3>Most common findings</h3>
          {cats.length === 0 && <p className="m">None yet.</p>}
          {cats.map(([k, v]) => (
            <div className="rr" key={k}>
              <span className="t">{k}</span>
              <div className="hb"><i style={{ width: `${(v.n / cmax) * 100}%`, '--c': v.crit ? 'var(--red)' : 'var(--amb)' }} /></div>
              <span className="mono m">{v.n}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="box2 flush">
        <div className="tw">
          <table className="stack">
            <thead><tr><th>Video</th><th>Run</th><th>Length</th><th>Findings</th><th>Result</th></tr></thead>
            <tbody>
              {done.map((a) => (
                <tr key={a.id} onClick={() => navigate(`/audits/${a.id}`)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && navigate(`/audits/${a.id}`)}>
                  <td data-l="Video" className="t">{a.title || a.url}</td>
                  <td data-l="Run" className="m">{relTime(a.created)}</td>
                  <td data-l="Length" className="mono">{fmt(durationOf(a))}</td>
                  <td data-l="Findings">{findingsOf(a).length}</td>
                  <td data-l="Result">
                    <span className="verdict" style={{ '--c': a.result.status === 'PASS' ? 'var(--grn)' : 'var(--red)' }}>
                      {a.result.status === 'PASS' ? 'Pass' : 'Fail'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
