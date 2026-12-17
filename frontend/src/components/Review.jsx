import { useCallback, useEffect, useRef, useState } from 'react';
import Stage from './Stage';
import Timeline from './Timeline';
import Inspector from './Inspector';
import { durationOf, findingsOf, fmt, youtubeId } from '../lib/audits';

const STEPS = [
  ['Download', 'yt-dlp fetches the video'],
  ['Transcribe', 'faster-whisper, on CPU'],
  ['Read the screen', 'Tesseract OCR on 8 frames'],
  ['Find the rules', 'ChromaDB, top 3 matches'],
  ['Judge', 'Llama 3, JSON findings'],
];

function Running({ audit }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t0 = new Date(audit.created).getTime();
    const id = setInterval(() => setS((Date.now() - t0) / 1000), 250);
    return () => clearInterval(id);
  }, [audit.created]);
  return (
    <main className="mid">
      <div className="vh">
        <h1>{audit.title || audit.url}</h1>
        <span className="verdict" style={{ '--c': 'var(--acc)' }}>Running · {fmt(s)}</span>
      </div>
      <div className="runbox">
        <p className="m">
          The server runs these steps in order and reports once, at the end. A one-minute ad usually takes 30 seconds to 2 minutes, depending on the model.
        </p>
        <ol className="steps">
          {STEPS.map(([n, d]) => (
            <li key={n}><b>{n}</b><span className="m">{d}</span></li>
          ))}
        </ol>
      </div>
    </main>
  );
}

export default function Review({ audit, update, remove }) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sel, setSel] = useState(null);
  const [tab, setTab] = useState('f');
  const stageRef = useRef(null);

  const seek = useCallback((x) => {
    setT(x);
    stageRef.current?.seek(x);
  }, []);

  if (audit.status === 'running') return <Running audit={audit} />;

  if (audit.status === 'error')
    return (
      <main className="mid">
        <div className="vh"><h1>{audit.title || audit.url}</h1></div>
        <div className="runbox">
          <p><b>The audit did not finish.</b></p>
          <p className="m">{audit.error}</p>
          <p className="m">If the backend is on a free host it may be waking up; that can take a minute.</p>
          <div className="acts"><button className="b" onClick={() => remove(audit.id)}>Remove from list</button></div>
        </div>
      </main>
    );

  const r = audit.result;
  const findings = findingsOf(audit);
  const D = durationOf(audit) || 1;
  const demo = r.mode === 'demo';
  const vid = !demo && youtubeId(audit.url);
  const nCrit = findings.filter((f) => f.severity?.toUpperCase() === 'CRITICAL').length;

  return (
    <>
      <main className="mid">
        <div className="vh">
          <h1>{audit.title || audit.url}</h1>
          <span className="verdict" style={{ '--c': r.status === 'PASS' ? 'var(--grn)' : 'var(--red)' }}>
            {r.status === 'PASS' ? 'Pass' : `Fail · ${findings.length} finding${findings.length === 1 ? '' : 's'}`}
          </span>
          <span className="m mono">
            {r.session_id?.slice(0, 8)}
            {audit.elapsedMs ? ` · ${(audit.elapsedMs / 1000).toFixed(1)}s` : ''}
            {nCrit ? ` · ${nCrit} critical` : ''}
          </span>
        </div>
        {demo && !audit.sample && (
          <p className="banner">
            The server is in demo mode, so it returned the sample audit below and did not analyze your video.
          </p>
        )}
        <Stage ref={stageRef} videoId={vid} audit={audit} t={t} playing={playing} onTime={setT} onPlaying={setPlaying} />
        <Timeline
          audit={audit}
          D={D}
          t={t}
          playing={playing}
          setPlaying={setPlaying}
          seek={seek}
          onPick={(i) => {
            setSel(i);
            setTab('f');
          }}
          external={!!vid}
        />
      </main>
      <Inspector audit={audit} sel={sel} setSel={setSel} seek={seek} t={t} update={update} tab={tab} setTab={setTab} />
    </>
  );
}
