// Audit history (this browser only), the built-in sample, and small helpers.

const KEY = 'brand_guardian_history';

export const fmt = (s) => {
  s = Math.max(0, Math.floor(Number(s) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// "0:32", "00:32", "1:02:03", "at 0:32" -> seconds; null if none
export const parseTs = (v) => {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  const m = String(v).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return m[3] ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
};

export const findingTime = (f) => parseTs(f.timestamp) ?? parseTs(f.description) ?? parseTs(f.evidence);

export const youtubeId = (url) => {
  const m = String(url || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/);
  return m ? m[1] : null;
};

export const relTime = (iso) => {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return 'just now';
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  if (d < 172800) return 'yesterday';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export const findingsOf = (a) => a?.result?.compliance_results || [];
export const durationOf = (a) => {
  const r = a?.result || {};
  const segEnd = Math.max(0, ...(r.transcript_segments || []).map((s) => s.end || 0));
  return r.duration || segEnd || 0;
};

// Old entries looked like {session_id, video_url, status, date, duration: "2.1s", results}
const normalize = (x) =>
  x.result
    ? x
    : {
        id: x.session_id,
        url: x.video_url,
        title: null,
        created: x.date,
        elapsedMs: parseFloat(x.duration) * 1000 || null,
        result: x.results,
        fixed: [],
      };

export function loadHistory() {
  try {
    return (JSON.parse(localStorage.getItem(KEY) || '[]') || []).map(normalize).filter((a) => a.id && a.result);
  } catch {
    return [];
  }
}

export function saveHistory(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.filter((a) => !a.sample && a.status !== 'running')));
  } catch {
    /* storage full or blocked: history just won't persist */
  }
}

// Same shape the API returns in demo mode, so the UI has one code path.
export const SAMPLE = {
  id: 'sample',
  sample: true,
  url: null,
  title: 'Glow serum, creator ad',
  created: new Date(Date.now() - 12 * 60000).toISOString(),
  elapsedMs: 38400,
  fixed: [],
  result: {
    session_id: 'sample',
    mode: 'demo',
    status: 'FAIL',
    duration: 45,
    final_report:
      "This video contains two compliance issues requiring immediate attention. A performance guarantee claim at 0:32 lacks the substantiation disclosure FTC rules require. The sponsored content label does not appear within the first three seconds, as YouTube's ad policies require.",
    compliance_results: [
      {
        category: 'Unsubstantiated performance claim',
        severity: 'CRITICAL',
        timestamp: '0:32',
        evidence: "It's guaranteed to clear your skin in seven days.",
        description: 'A guaranteed result is claimed with no substantiation or disclosure (FTC 16 CFR 255.1(a)).',
      },
      {
        category: 'Sponsorship label too late',
        severity: 'WARNING',
        timestamp: '0:03',
        evidence: '"Paid partnership" first detected at 0:06',
        description: 'Paid partnership must be disclosed clearly at the start; the label first appears at 0:06.',
      },
    ],
    transcript_segments: [
      [0, 4, "Hey guys, so I've been using this for two weeks"],
      [4, 9, 'and honestly my skin has never looked better.'],
      [9, 15, 'It has hyaluronic acid and vitamin C,'],
      [15, 20, 'and it absorbs really fast.'],
      [20, 27, "Link's in my bio, use code GLOW20."],
      [27, 32, "I'm not kidding about this one."],
      [32, 40, "It's guaranteed to clear your skin in seven days."],
      [40, 45, 'Seriously, go try it.'],
    ].map(([start, end, text]) => ({ start, end, text })),
    ocr_frames: [
      { t: 6, frame: 2, text: 'Paid partnership' },
      { t: 30, frame: 6, text: 'GUARANTEED RESULTS IN 7 DAYS' },
    ],
    rules_used: [
      {
        source: '1001a-influencer-guide-508_1.pdf',
        excerpt:
          'Endorsements must reflect the honest opinions of the endorser and may not convey any representation that would be deceptive if made directly by the advertiser.',
      },
      { source: 'youtube-ad-specs.pdf', excerpt: 'Paid product placements must be disclosed clearly at the start of the video.' },
    ],
    errors: [],
  },
};

export async function runAudit(url) {
  // Production: set VITE_API_BASE_URL to the backend (e.g. https://<ip>.sslip.io on Oracle).
  // Unset: relative /audit, which vercel.json rewrites to the backend.
  const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/^http:\/\/localhost.*/, '').replace(/\/$/, '');
  const res = await fetch(`${base}/audit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': 'dev_key_tenant_a' },
    body: JSON.stringify({ video_url: url }),
  });
  if (res.status === 429) throw new Error('Rate limited: 5 audits per minute. Try again shortly.');
  if (!res.ok) {
    let detail = '';
    try {
      detail = (await res.json()).detail || '';
    } catch {
      /* not JSON */
    }
    throw new Error(`Server returned ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  return res.json();
}

export async function fetchTitle(url) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`);
    if (!r.ok) return null;
    return (await r.json()).title || null;
  } catch {
    return null;
  }
}
