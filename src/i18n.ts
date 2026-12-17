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

/** Pick the text for the current language. */
export function L(cs: string, en: string): string {
  return isEn ? en : cs;
}

export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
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
