import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

// Real audits: the YouTube video itself, driven through the iframe postMessage API
// (no extra script). Sample/demo audits: an illustrated frame with the captions and
// OCR text from the audit drawn on top, so the timeline still has something to show.

const Stage = forwardRef(function Stage({ videoId, audit, t, playing, onTime, onPlaying }, ref) {
  const frame = useRef(null);
  const r = audit.result;

  const send = (func, args = []) =>
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');

  useImperativeHandle(ref, () => ({ seek: (s) => videoId && send('seekTo', [s, true]) }), [videoId]);

  useEffect(() => {
    if (!videoId) return;
    const onMsg = (e) => {
      if (!/youtube(-nocookie)?\.com$/.test(new URL(e.origin).hostname)) return;
      let d;
      try {
        d = JSON.parse(e.data);
      } catch {
        return;
      }
      if (d.event !== 'infoDelivery' || !d.info) return;
      if (typeof d.info.currentTime === 'number') onTime(d.info.currentTime);
      if (d.info.playerState === 1) onPlaying(true);
      if (d.info.playerState === 2 || d.info.playerState === 0) onPlaying(false);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [videoId, onTime, onPlaying]);

  useEffect(() => {
    if (videoId) send(playing ? 'playVideo' : 'pauseVideo');
  }, [playing, videoId]);

  if (videoId) {
    return (
      <div className="stage">
        <iframe
          ref={frame}
          title="Audited video"
          src={`https://www.youtube-nocookie.com/embed/${videoId}?enablejsapi=1&rel=0&playsinline=1&origin=${encodeURIComponent(window.location.origin)}`}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          onLoad={() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*')}
        />
      </div>
    );
  }

  const seg = (r.transcript_segments || []).find((s) => t >= s.start && t < s.end);
  const frames = r.ocr_frames || [];
  const fi = frames.findIndex((f, i) => t >= f.t && t < (frames[i + 1]?.t ?? Infinity) && t < f.t + 11);
  const ocr = fi >= 0 ? frames[fi] : null;

  return (
    <div className="stage">
      <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="bgG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3b3530" /><stop offset="1" stopColor="#16130f" /></linearGradient>
          <radialGradient id="bgL" cx=".72" cy=".35" r=".6"><stop offset="0" stopColor="#e9d6bf" stopOpacity=".35" /><stop offset="1" stopColor="#e9d6bf" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="640" height="360" fill="url(#bgG)" />
        <rect width="640" height="360" fill="url(#bgL)" />
        <rect x="0" y="262" width="640" height="98" fill="#0f0d0b" opacity=".55" />
        <ellipse cx="456" cy="132" rx="54" ry="64" fill="#7a6656" />
        <path d="M352 360c6-88 50-130 104-130s98 42 104 130z" fill="#2b2724" />
        <rect x="498" y="196" width="34" height="96" rx="10" fill="#d8cfc4" />
        <rect x="505" y="178" width="20" height="22" rx="4" fill="#3b342e" />
        <rect x="502" y="228" width="26" height="26" rx="3" fill="#f4efe8" />
      </svg>
      {ocr && (
        <div className="ocr">
          <span className="ocrtag">OCR · frame {ocr.frame}</span>
          {ocr.text}
        </div>
      )}
      <div className="tc mono">{`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`}</div>
      {seg && <div className="cc">{seg.text}</div>}
      <span className="stagenote hand">sample: a drawn frame, no real video</span>
    </div>
  );
});

export default Stage;
