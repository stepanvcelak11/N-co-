// Portraits: the two envoys (expression follows their mood) and procedurally
// generated master faces, deterministic per name.
import type { Mood } from '../engine/envoys';
import type { Faction, Master } from '../engine/types';

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const SKIN = ['#e9c4a0', '#d9a57c', '#c58c63', '#a86f4c', '#f0d2b6'];
const HAIR = ['#2b1d14', '#5a3a22', '#8a5a34', '#b9893f', '#6b6b6b', '#c9c2b5', '#3d2a1e'];
const APRON = ['#5a4636', '#3f4a3c', '#4a3f55', '#55413a', '#394552'];

/** Eyebrow/mouth shapes per mood: [left brow, right brow, mouth]. */
function expression(mood: Mood): { brows: [string, string]; mouth: string; eyeOpen: number } {
  switch (mood) {
    case 'FURIOUS':
      return { brows: ['M17 19l6 2', 'M31 21l6-2'], mouth: 'M21 34q6-4 12 0', eyeOpen: 0.7 };
    case 'SUSPICIOUS':
      return { brows: ['M17 20l6 0.5', 'M31 19l6 1.5'], mouth: 'M22 33.5h9', eyeOpen: 0.45 };
    case 'DESPERATE':
      return { brows: ['M17 21l6-2', 'M31 19l6 2'], mouth: 'M22 34q5-2.5 10 0', eyeOpen: 1 };
    case 'TRIUMPHANT':
      return { brows: ['M17 19q3-2 6 0', 'M31 19q3-2 6 0'], mouth: 'M21 32q6 5 12 0', eyeOpen: 0.9 };
    case 'BROKE':
      return { brows: ['M17 21l6-1.5', 'M31 19.5l6 1.5'], mouth: 'M22 34.5q5-2 10 0', eyeOpen: 0.6 };
    case 'CORDIAL':
      return { brows: ['M17 19.5q3-1.5 6 0', 'M31 19.5q3-1.5 6 0'], mouth: 'M22 32.5q5 3.5 10 0', eyeOpen: 0.85 };
    default:
      return { brows: ['M17 20h6', 'M31 20h6'], mouth: 'M22 33.5h10', eyeOpen: 0.75 };
  }
}

function Eyes({ open, color = '#1d1a17' }: { open: number; color?: string }) {
  return (
    <g fill={color}>
      <ellipse cx="20" cy="24" rx="1.9" ry={1.9 * open} />
      <ellipse cx="34" cy="24" rx="1.9" ry={1.9 * open} />
    </g>
  );
}

export function EnvoyPortrait({ f, mood, size = 56 }: { f: Faction; mood: Mood; size?: number }) {
  const e = expression(mood);
  const empire = f === 'EMPIRE';
  const accent = empire ? '#dc4a3b' : '#2ea67d';
  const bg = empire ? '#2a1715' : '#132620';
  return (
    <svg viewBox="0 0 54 54" width={size} height={size} className="shrink-0 rounded-md" aria-hidden>
      <defs>
        <radialGradient id={`envbg-${f}`} cx="50%" cy="35%" r="70%">
          <stop offset="0" stopColor={accent} stopOpacity="0.45" />
          <stop offset="1" stopColor={bg} />
        </radialGradient>
      </defs>
      <rect width="54" height="54" rx="6" fill={`url(#envbg-${f})`} />
      {empire ? (
        <g>
          {/* General Vane: greying crop, scar, high collar with epaulettes */}
          <path d="M4 54c2-10 10-14 23-14s21 4 23 14z" fill="#3d1714" />
          <path d="M8 46l8-4M46 46l-8-4" stroke="#e8b04a" strokeWidth="3" strokeLinecap="round" />
          <path d="M21 40l6 7 6-7" fill="#dc4a3b" />
          <path d="M23 36h8v5h-8z" fill="#d9a57c" />
          <ellipse cx="27" cy="25" rx="11" ry="13" fill="#d9a57c" />
          <path d="M16 21c0-9 5-12 11-12s11 3 11 12c-2-5-5-6-11-6s-9 1-11 6z" fill="#8d8a86" />
          <path d="M37 22l-4 9" stroke="#a65a4a" strokeWidth="0.9" />
          <path d="M20 30q7 3 14 0" stroke="#8d8a86" strokeWidth="1.6" fill="none" />
        </g>
      ) : (
        <g>
          {/* Commissioner Lyra: dark braid, copper circlet, green scarf */}
          <path d="M4 54c2-10 10-14 23-14s21 4 23 14z" fill="#18352c" />
          <path d="M17 41c5 4 15 4 20 0l2 4c-6 4-18 4-24 0z" fill="#2ea67d" />
          <path d="M23 36h8v5h-8z" fill="#e9c4a0" />
          <path d="M14 27c0-12 6-17 13-17s13 5 13 17l-2 10-3-12H19l-3 12z" fill="#2b1d14" />
          <ellipse cx="27" cy="25" rx="10" ry="12.5" fill="#e9c4a0" />
          <path d="M17 19c2-6 6-8 10-8s8 2 10 8c-3-3-6-4-10-4s-7 1-10 4z" fill="#2b1d14" />
          <path d="M17 17q10-5 20 0" stroke="#c98a4b" strokeWidth="1.4" fill="none" />
          <circle cx="27" cy="13.5" r="1.4" fill="#5fbf96" />
          <path d="M39 30c3 5 2 10 0 14" stroke="#2b1d14" strokeWidth="3" strokeLinecap="round" fill="none" />
        </g>
      )}
      <g transform="translate(0 0)">
        <Eyes open={e.eyeOpen} />
        <path d={e.brows[0]} stroke={empire ? '#5f5c58' : '#2b1d14'} strokeWidth="1.6" strokeLinecap="round" fill="none" />
        <path d={e.brows[1]} stroke={empire ? '#5f5c58' : '#2b1d14'} strokeWidth="1.6" strokeLinecap="round" fill="none" />
        <path d={e.mouth} stroke="#6b3a2e" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      </g>
      {mood === 'FURIOUS' && <path d="M44 8l3 4-4 1 3 4" stroke="#ff6a4d" strokeWidth="1.5" fill="none" />}
      {mood === 'DESPERATE' && <path d="M38 27q1 3 0 4" stroke="#8fc9ff" strokeWidth="1.2" fill="none" />}
      <rect x="0.5" y="0.5" width="53" height="53" rx="6" fill="none" stroke={accent} />
    </svg>
  );
}

/** Deterministic artisan portrait from the master's name. */
export function MasterAvatar({ m, size = 40 }: { m: Pick<Master, 'name' | 'female' | 'loyalty' | 'sympathy'>; size?: number }) {
  const h = hash(m.name);
  const skin = SKIN[h % SKIN.length];
  const hair = HAIR[(h >> 3) % HAIR.length];
  const apron = APRON[(h >> 6) % APRON.length];
  const female = !!m.female;
  const beard = !female && ((h >> 9) & 3) !== 0;
  const cap = ((h >> 11) & 3) === 0;
  const goggles = ((h >> 13) & 7) === 0;
  const mood: Mood = m.loyalty < 35 ? 'FURIOUS' : m.loyalty < 55 ? 'SUSPICIOUS' : m.loyalty > 80 ? 'CORDIAL' : 'COLD';
  const e = expression(mood);
  const ring = m.sympathy === 'EMPIRE' ? '#dc4a3b' : m.sympathy === 'ALLIANCE' ? '#2ea67d' : '#5a606c';
  return (
    <svg viewBox="0 0 54 54" width={size} height={size} className="shrink-0 rounded-full" aria-hidden>
      <circle cx="27" cy="27" r="26" fill="#1d2129" />
      <path d="M6 54c2-10 9-14 21-14s19 4 21 14z" fill={apron} />
      <path d="M20 41h14v13H20z" fill="#7a5a3e" opacity="0.6" />
      <path d="M23 35h8v6h-8z" fill={skin} />
      {female && <path d="M14 30c0-14 6-19 13-19s13 5 13 19l-3 8H17z" fill={hair} />}
      <ellipse cx="27" cy="25" rx="10" ry="12" fill={skin} />
      {!cap && !female && <path d="M17 21c0-8 4-11 10-11s10 3 10 11c-2-4-5-5-10-5s-8 1-10 5z" fill={hair} />}
      {female && <path d="M17 20c2-6 6-8 10-8s8 2 10 8c-3-3-6-4-10-4s-7 1-10 4z" fill={hair} />}
      {cap && <path d="M15 20c0-8 5-11 12-11s12 3 12 11z" fill={apron} stroke="#00000040" />}
      {beard && <path d="M17 28c1 9 5 12 10 12s9-3 10-12c-3 3-6 4-10 4s-7-1-10-4z" fill={hair} />}
      <Eyes open={e.eyeOpen} />
      {goggles && (
        <g fill="#2c4a44" stroke="#e8b04a" strokeWidth="1">
          <circle cx="20" cy="24" r="3.4" fillOpacity="0.55" />
          <circle cx="34" cy="24" r="3.4" fillOpacity="0.55" />
          <path d="M23.4 24h7.2" />
        </g>
      )}
      <path d={e.brows[0]} stroke={hair} strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <path d={e.brows[1]} stroke={hair} strokeWidth="1.5" strokeLinecap="round" fill="none" />
      {!beard && <path d={e.mouth} stroke="#6b3a2e" strokeWidth="1.3" strokeLinecap="round" fill="none" />}
      <circle cx="27" cy="27" r="25.5" fill="none" stroke={ring} strokeWidth="2" />
    </svg>
  );
}

/** Old Grimm of the rival foundry: bald, soot, a grey beard and a leather apron. Mood follows his fortunes. */
export function GrimmPortrait({ mood, size = 48, idle }: { mood: 'smug' | 'angry' | 'sleepy' | 'calm'; size?: number; idle?: boolean }) {
  const brows = mood === 'angry' ? ['M16 20l7 2.5', 'M31 22.5l7-2.5'] : mood === 'smug' ? ['M16 20q3.5-2 7 0', 'M31 19l7 1'] : ['M16 20.5h7', 'M31 20.5h7'];
  const mouth = mood === 'smug' ? 'M22 34q5 3 10-1' : mood === 'angry' ? 'M22 35q5-3 10 0' : mood === 'sleepy' ? 'M24 34.5q3 1.5 6 0' : 'M22.5 34.5h9';
  const eye = mood === 'sleepy' ? 0.15 : mood === 'angry' ? 0.55 : 0.75;
  return (
    <svg viewBox="0 0 54 54" width={size} height={size} className={idle ? 'shrink-0 rounded-md grayscale' : 'shrink-0 rounded-md'} aria-hidden>
      <defs>
        <radialGradient id="grimmbg" cx="50%" cy="30%" r="75%">
          <stop offset="0" stopColor="#ff7a2a" stopOpacity={idle ? 0.1 : 0.45} />
          <stop offset="1" stopColor="#1d1426" />
        </radialGradient>
      </defs>
      <rect width="54" height="54" rx="6" fill="url(#grimmbg)" />
      <path d="M4 54c2-10 10-15 23-15s21 5 23 15z" fill="#3a2a22" />
      <path d="M17 42l3 12M37 42l-3 12" stroke="#6b4a30" strokeWidth="2.5" />
      <path d="M22 36h10v5H22z" fill="#c58c63" />
      <ellipse cx="27" cy="24" rx="11.5" ry="13" fill="#c58c63" />
      <path d="M16 21c-1-3 0-5 2-6M38 21c1-3 0-5-2-6" stroke="#9a9a98" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <path d="M16.5 28c1 10 5 15 10.5 15s9.5-5 10.5-15c-3 4-6 5-10.5 5s-7.5-1-10.5-5z" fill="#a9a6a0" />
      <path d="M21 31q6 2.5 12 0" stroke="#8a8783" strokeWidth="2" fill="none" />
      <ellipse cx="27" cy="27" rx="2.2" ry="1.6" fill="#a86f4c" />
      <g fill="#1d1a17">
        <ellipse cx="21" cy="24" rx="1.8" ry={1.8 * eye} />
        <ellipse cx="33" cy="24" rx="1.8" ry={1.8 * eye} />
      </g>
      <path d={brows[0]} stroke="#7a7774" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d={brows[1]} stroke="#7a7774" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d={mouth} stroke="#4a2a22" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <path d="M30 14l2 3M24 13l-1 3M35 30l2 1" stroke="#2a221c" strokeWidth="1" opacity="0.6" />
      {mood === 'angry' && <path d="M44 8l3 4-4 1 3 4" stroke="#ff6a4d" strokeWidth="1.5" fill="none" />}
      {mood === 'sleepy' && <text x="40" y="14" fontSize="8" fill="#9fe0bf">z</text>}
      <rect x="0.5" y="0.5" width="53" height="53" rx="6" fill="none" stroke="#8f7bb8" />
    </svg>
  );
}
