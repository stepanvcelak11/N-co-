// Two languages: Czech (original) and English. Texts are written side by side
// with L('česky', 'English'). The language is picked once at start-up (saved
// choice, else the browser language); switching reloads the page so that
// module-level tables (catalog, map, events) are rebuilt in the new language.
export type Lang = 'cs' | 'en';

const KEY = 'balance-of-iron-lang';

function detect(): Lang {
  if (typeof window === 'undefined') return 'cs'; // tests and tools run in Czech
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (saved === 'cs' || saved === 'en') return saved;
    const nav = typeof navigator !== 'undefined' ? (navigator.languages?.[0] ?? navigator.language ?? '') : '';
    if (!nav) return 'cs';
    return /^(cs|sk)\b/i.test(nav) ? 'cs' : 'en';
  } catch {
    return 'cs';
  }
}

export const lang: Lang = detect();
export const isEn = lang === 'en';

// Every text pair the game has produced (cs -> en). A running game keeps texts it
// already wrote (chronicle, reports, contracts...) in its save; when the player
// switches language those saved texts are translated through these pairs.
const PAIRS_KEY = 'balance-of-iron-lang-pairs';
const PAIRS_MAX = 20000;
const PAIRS_KEEP = 4000;
const pairs = new Map<string, string>();
let startupPairs = 0;
const browser = typeof window !== 'undefined' && typeof localStorage !== 'undefined';

/** Pick the text for the current language. */
export function L(cs: string, en: string): string {
  if (browser && cs !== en && cs.length > 1 && !pairs.has(cs)) {
    if (pairs.size >= PAIRS_MAX) pairs.delete(pairs.keys().next().value as string);
    pairs.set(cs, en);
    // Names are sometimes written in lower case inside a sentence ("(déšť)").
    const lc = cs.toLowerCase();
    if (cs.length < 30 && lc !== cs && !pairs.has(lc)) pairs.set(lc, en.toLowerCase());
  }
  return isEn ? en : cs;
}

function storePairs() {
  try {
    // Static texts come back on every start; keep only the dynamic ones, newest last.
    const dyn = [...pairs].slice(Math.max(startupPairs, pairs.size - PAIRS_KEEP));
    localStorage.setItem(PAIRS_KEY, JSON.stringify(dyn));
  } catch {
    /* storage full or blocked: translation of old texts is best effort */
  }
}

if (browser) {
  try {
    const old = JSON.parse(localStorage.getItem(PAIRS_KEY) ?? '[]') as [string, string][];
    for (const [cs, en] of old) if (typeof cs === 'string' && typeof en === 'string') pairs.set(cs, en);
  } catch {
    /* ignore a damaged list */
  }
  window.addEventListener('pagehide', storePairs);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && storePairs());
  // Pairs known after start-up (catalog, map, events) are rebuilt every time.
  queueMicrotask(() => (startupPairs = pairs.size));
}

/** Translate every known text in a saved value (deep), from the current language to `to`. */
export function translateSaved(value: unknown, to: Lang): unknown {
  const dict = new Map<string, string>();
  for (const [cs, en] of pairs) to === 'en' ? dict.set(cs, en) : dict.set(en, cs);
  // Longer known pieces also replace text inside composed lines ("Impérium: …").
  // Short pieces only when they are unmistakably Czech (names like "déšť", "Čepele").
  const czech = /[ěščřžýůňťďáíéúĚŠČŘŽÝŮŇŤĎÁÍÉÚ]/;
  const pieces = [...dict.keys()].filter((k) => k.length >= 10 || (to === 'en' && k.length >= 4 && (czech.test(k) || k.includes(' ')))).sort((a, b) => b.length - a.length);
  // Templates filled in later ("{F} kuje beranidla u {N}") match by pattern.
  const esc = (x: string) => x.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  const templates = [...dict.keys()]
    .filter((k) => /\{[A-Z]+\}/.test(k))
    .map((k) => {
      const names: string[] = [];
      const src = esc(k).replace(/\\?\{([A-Z]+)\\?\}/g, (_m, n: string) => (names.push(n), '(.+?)'));
      return { re: new RegExp(src.replace(/\(\.\+\?\)$/, '(.+)')), names, to: dict.get(k)! };
    });
  const parts = (s: string): string => {
    let out = s;
    for (const t of templates) {
      const m = t.re.exec(out);
      if (!m) continue;
      let filled = t.to;
      t.names.forEach((n, i) => (filled = filled.split(`{${n}}`).join(m[i + 1])));
      out = out.slice(0, m.index) + filled + out.slice(m.index + m[0].length);
    }
    for (const k of pieces) {
      if (k.length > out.length || !out.includes(k)) continue;
      // Short pieces only as whole words, so "Uhlí" does not eat into "Uhlířová".
      out = k.length >= 10 ? out.split(k).join(dict.get(k)!) : out.replace(new RegExp(`(?<!\\p{L})${esc(k).replace(/[{}]/g, "\\$&")}(?!\\p{L})`, 'gu'), () => dict.get(k)!);
    }
    return out;
  };
  // A whole line may itself hold names that were written in the old language.
  const tr = (s: string): string => {
    // Plain ASCII words are ids and keys ("night", "FORGE"), never shown text.
    if (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(s)) return s;
    const hit = dict.get(s);
    if (hit !== undefined) return parts(hit);
    return s.length < 4 ? s : parts(s);
  };
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return tr(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) o[k] = walk(x);
      return o;
    }
    return v;
  };
  return walk(value);
}

/** Saved data that holds game texts: the running game and the hall of fame. */
const TEXT_KEYS = ['balance-of-iron-save', 'boi-hall'];

export function setLang(l: Lang) {
  try {
    for (const key of TEXT_KEYS) {
      const raw = localStorage.getItem(key);
      if (raw) localStorage.setItem(key, JSON.stringify(translateSaved(JSON.parse(raw), l)));
    }
    localStorage.setItem(KEY, l);
    storePairs();
  } catch {
    /* private mode: the choice lasts this session only */
  }
  if (typeof window !== 'undefined') window.location.reload();
}

/** Thousands-separated number in the current language. */
export function num(n: number): string {
  return Math.round(n).toLocaleString(isEn ? 'en-US' : 'cs-CZ');
}

/** Currency label: "zl." (zlatých) / "g". */
export const GOLD = L('zl.', 'g');

/** "1 den / 2 dny / 5 dní" or "1 day / 2 days". */
export function days(n: number): string {
  if (isEn) return `${n} ${n === 1 ? 'day' : 'days'}`;
  return `${n} ${n === 1 ? 'den' : n >= 2 && n <= 4 ? 'dny' : 'dní'}`;
}

/** Czech three-form plural, English two-form. */
export function plural(n: number, cs: [string, string, string], en: [string, string]): string {
  if (isEn) return n === 1 ? en[0] : en[1];
  return n === 1 ? cs[0] : n >= 2 && n <= 4 ? cs[1] : cs[2];
}

if (typeof document !== 'undefined') document.documentElement.lang = lang;

/** "12. den" / "day 12". */
export function dayN(n: number): string {
  return isEn ? `day ${n}` : `${n}. den`;
}
