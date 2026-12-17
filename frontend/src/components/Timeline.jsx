import { useEffect, useRef } from 'react';
import { findingTime, findingsOf, fmt } from '../lib/audits';

const sevColor = (s) => (String(s).toUpperCase() === 'CRITICAL' ? 'var(--red)' : 'var(--amb)');

export default function Timeline({ audit, D, t, playing, setPlaying, seek, onPick, external }) {
  const lanes = useRef(null);
  const r = audit.result;
  const segs = r.transcript_segments || [];
  const frames = r.ocr_frames || [];
  const findings = findingsOf(audit)
    .map((f, i) => ({ ...f, i, at: findingTime(f) }))
    .filter((f) => f.at != null && f.at <= D + 1);
  const flagged = new Set(findings.map((f) => Math.floor(f.at)));
  const pct = (s) => `${Math.min(100, (s / D) * 100)}%`;

  // Sample/demo audits have no video: play the timeline on its own clock.
  useEffect(() => {
    if (!playing || external) return;
    let last = performance.now();
    let raf;
    let cur = t >= D ? 0 : t;
    const loop = (now) => {
      cur += (now - last) / 1000;
      last = now;
      if (cur >= D) {
        seek(D);
        setPlaying(false);
        return;
      }
      seek(cur);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, external, D]);

  const at = (clientX) => {
    const b = lanes.current.getBoundingClientRect();
    const x = (clientX - b.left - 84) / (b.width - 94);
    seek(Math.max(0, Math.min(D, x * D)));
  };

  const ticks = [];
  const step = D > 600 ? 120 : D > 180 ? 30 : D > 60 ? 15 : 10;
  for (let s = 0; s < D; s += step) ticks.push(s);

  return (
    <div className="tlw">
      <div className="tbar">
        <button className="pp" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
            {playing ? <path d="M6 4h4v16H6zM14 4h4v16h-4z" /> : <path d="M6 4v16l14-8z" />}
          </svg>
        </button>
        <span className="mono">{fmt(t)} / {fmt(D)}</span>
        {findings.length > 0 && t === 0 && !playing && <span className="hand hide-s">click a mark to jump there</span>}
        <span className="sp" />
        <span className="m small">{segs.length} transcript segments · {frames.length} frames with text</span>
      </div>
      <div
        className="lanes"
        ref={lanes}
        role="slider"
        tabIndex={0}
        aria-label="Playhead"
        aria-valuemin={0}
        aria-valuemax={Math.round(D)}
        aria-valuenow={Math.round(t)}
        aria-valuetext={fmt(t)}
        onClick={(e) => !e.target.closest('.fnd') && at(e.clientX)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') seek(Math.min(D, t + 1));
          else if (e.key === 'ArrowLeft') seek(Math.max(0, t - 1));
          else if (e.key === ' ') setPlaying(!playing);
          else return;
          e.preventDefault();
        }}
      >
        <div className="ruler">{ticks.map((s) => <span key={s} style={{ left: pct(s) }}>{fmt(s)}</span>)}</div>
        <div className="lane" data-n="Transcript">
          {segs.map((s, i) => (
            <div
              key={i}
              className="blk"
              title={s.text}
              style={{
                left: pct(s.start),
                width: `calc(${pct(s.end - s.start)} - 2px)`,
                '--c': [...flagged].some((f) => f >= Math.floor(s.start) && f < s.end) ? 'color-mix(in srgb,var(--red) 35%,#2a2a2e)' : '#26262a',
              }}
            >
              {s.text}
            </div>
          ))}
        </div>
        <div className="lane" data-n="On-screen">
          {frames.map((f, i) => {
            const end = Math.min(frames[i + 1]?.t ?? D, f.t + 11, D);
            return (
              <div key={i} className="blk" title={f.text} style={{ left: pct(f.t), width: `calc(${pct(Math.max(end - f.t, D / 60))} - 2px)` }}>
                {f.text}
              </div>
            );
          })}
        </div>
        <div className="lane" data-n="Findings">
          {findings.map((f) => (
            <button
              key={f.i}
              className="fnd"
              style={{ left: pct(f.at), '--c': sevColor(f.severity) }}
              aria-label={`${f.category} at ${fmt(f.at)}`}
              onClick={() => {
                seek(Math.max(0, f.at - 1));
                onPick(f.i);
              }}
            />
          ))}
        </div>
        <div className="head" style={{ left: `calc(84px + (100% - 94px) * ${Math.min(1, t / D)})` }} />
      </div>
    </div>
  );
}
