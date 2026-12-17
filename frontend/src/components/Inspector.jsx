import { useEffect, useRef, useState } from 'react';
import { findingTime, findingsOf, fmt } from '../lib/audits';

const sevColor = (s) => (String(s).toUpperCase() === 'CRITICAL' ? 'var(--red)' : 'var(--amb)');

export default function Inspector({ audit, sel, setSel, seek, t, update, tab, setTab }) {
  const [copied, setCopied] = useState(null);
  const r = audit.result;
  const findings = findingsOf(audit);
  const fixed = new Set(audit.fixed || []);
  const selRef = useRef(null);

  useEffect(() => {
    if (sel != null) selRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [sel]);

  const toggleFixed = (i) => {
    const next = new Set(fixed);
    next.has(i) ? next.delete(i) : next.add(i);
    update(audit.id, { fixed: [...next] });
  };

  const copy = async (f, i) => {
    const at = findingTime(f);
    const text = `${at != null ? fmt(at) + ' ' : ''}${f.category} (${f.severity}): ${f.description}${f.evidence ? `\nEvidence: ${f.evidence}` : ''}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(i);
    } catch {
      setCopied(-1);
    }
    setTimeout(() => setCopied(null), 1500);
  };

  const tabs = [['f', `Findings ${findings.length}`], ['t', 'Transcript'], ['d', 'Details']];

  return (
    <aside className="ins">
      <div className="itabs" role="tablist">
        {tabs.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'f' && (
        <div className="pane">
          <p className="hand">the short version</p>
          <p className="sum">{r.final_report}</p>
          {findings.length === 0 && <p className="m">No findings. The model found nothing that breaks the retrieved rules.</p>}
          {findings.map((f, i) => {
            const at = findingTime(f);
            const first = i === findings.findIndex((x, j) => String(x.severity).toUpperCase() === 'CRITICAL' && !fixed.has(j));
            return (
              <article key={i} ref={sel === i ? selRef : null} className={`f${fixed.has(i) ? ' done' : ''}`} data-on={sel === i} onClick={() => setSel(i)}>
                {first && <span className="hand first">fix this one first</span>}
                <div className="fh">
                  <span className="sd" style={{ '--c': sevColor(f.severity) }} />
                  <b>{f.category}</b>
                  {at != null && (
                    <button className="tcb mono" onClick={(e) => { e.stopPropagation(); seek(Math.max(0, at - 1)); }} aria-label={`Jump to ${fmt(at)}`}>
                      {fmt(at)}
                    </button>
                  )}
                </div>
                <span className="sev" style={{ '--c': sevColor(f.severity) }}>{String(f.severity).toLowerCase()}</span>
                {f.evidence && <q>{f.evidence}</q>}
                <p className="desc">{f.description}</p>
                <div className="acts">
                  <button className="b" onClick={(e) => { e.stopPropagation(); toggleFixed(i); }}>{fixed.has(i) ? 'Reopen' : 'Mark fixed'}</button>
                  <button className="b" onClick={(e) => { e.stopPropagation(); copy(f, i); }}>
                    {copied === i ? 'Copied' : copied === -1 ? 'Copy blocked' : 'Copy for editor'}
                  </button>
                </div>
              </article>
            );
          })}
          {(r.rules_used || []).length > 0 && (
            <>
              <h3 className="ph">Rules the model was given</h3>
              {r.rules_used.map((x, i) => (
                <div className="rule" key={i}>
                  <span className="mono">{x.source}{x.page != null ? ` · p.${x.page + 1}` : ''}</span>
                  {x.excerpt}
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {tab === 't' && (
        <div className="pane tight">
          {(r.transcript_segments || []).length === 0 && <p className="m">No timed transcript in this result.</p>}
          {(r.transcript_segments || []).map((s, i) => (
            <button key={i} className={`tr${t >= s.start && t < s.end ? ' now' : ''}`} onClick={() => seek(s.start)}>
              <span className="mono m">{fmt(s.start)}</span>
              <span>{s.text}</span>
            </button>
          ))}
          {(r.ocr_frames || []).length > 0 && (
            <>
              <h3 className="ph">On-screen text</h3>
              {r.ocr_frames.map((f, i) => (
                <button key={i} className="tr" onClick={() => seek(f.t)}>
                  <span className="mono m">{fmt(f.t)}</span>
                  <span>{f.text}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {tab === 'd' && (
        <div className="pane">
          <dl className="kv">
            <dt>Session</dt><dd className="mono">{r.session_id}</dd>
            <dt>Mode</dt><dd>{r.mode === 'demo' ? 'Demo (canned answer, no analysis)' : 'Live analysis'}</dd>
            {audit.url && (<><dt>Video</dt><dd><a href={audit.url} target="_blank" rel="noreferrer">{audit.url}</a></dd></>)}
            <dt>Run time</dt><dd>{audit.elapsedMs ? `${(audit.elapsedMs / 1000).toFixed(1)}s` : '—'}</dd>
            <dt>Video length</dt><dd>{r.duration ? fmt(r.duration) : '—'}</dd>
            <dt>Transcript</dt><dd>{(r.transcript_segments || []).length} segments</dd>
            <dt>OCR</dt><dd>{(r.ocr_frames || []).length} frames with text</dd>
            <dt>Rules retrieved</dt><dd>{(r.rules_used || []).length}</dd>
          </dl>
          {(r.errors || []).length > 0 && (
            <>
              <h3 className="ph">Errors</h3>
              <pre className="err">{r.errors.join('\n')}</pre>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
