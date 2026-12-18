// Things that live across wars in localStorage: achievements, daily challenge results,
// the best run's net-worth curve, save slots and the "undo a day" snapshots.
import { ACHIEVEMENTS, newAchievements, type Achievement } from '../engine/achievements';
import { exportSave, importSave } from '../engine/simulation';
import type { GameState, StartPackId } from '../engine/types';

const get = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
const put = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage full or unavailable */
  }
};

// ---------------------------------------------------------------- achievements
const ACH_KEY = 'boi-ach';
export function readAch(): Record<string, number> {
  return get<Record<string, number>>(ACH_KEY, {});
}
/** Unlocks what this state earns; returns the newly unlocked ones. */
export function unlockAch(s: GameState, worth: number): Achievement[] {
  const have = readAch();
  const fresh = newAchievements(s, worth, new Set(Object.keys(have)));
  if (!fresh.length) return [];
  for (const a of fresh) have[a.id] = Date.now();
  put(ACH_KEY, have);
  return fresh;
}
export function achProgress(): { got: number; total: number } {
  const have = readAch();
  return { got: ACHIEVEMENTS.filter((a) => have[a.id]).length, total: ACHIEVEMENTS.length };
}

// ---------------------------------------------------------------- daily challenge
const DAILY_KEY = 'boi-daily';
export interface DailyResult {
  worth: number;
  ending: string;
  title: string;
  win: boolean;
}
/** Today's date as yyyymmdd in the player's own time zone. */
export function todayKey(d = new Date()): number {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
export function dailyLabel(k: number): string {
  return `${k % 100}. ${Math.floor(k / 100) % 100}. ${Math.floor(k / 10000)}`;
}
const PACKS: StartPackId[] = ['ALCHEMY_HEIR', 'BANK_LOAN', 'MINE_SHARE', 'FAMILY_TIES', 'SMUGGLER_TIES', 'OLD_STOCK', 'GUILD_APPRENTICE', 'WAR_BONDS', 'MILITIA', 'ALLIANCE_FRIEND'];
/** Everyone gets the same war on the same day: seed and start come from the date. */
export function dailySetup(k = todayKey()): { seed: number; pack: StartPackId } {
  let h = k ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  const seed = ((h ^ (h >>> 16)) >>> 0) % 2147483647 || 1;
  return { seed, pack: PACKS[k % PACKS.length] };
}
export function readDaily(): Record<string, DailyResult> {
  return get<Record<string, DailyResult>>(DAILY_KEY, {});
}
export function recordDaily(k: number, r: DailyResult): void {
  const all = readDaily();
  const prev = all[k];
  if (!prev || r.worth > prev.worth) all[k] = r;
  put(DAILY_KEY, all);
}
/** Consecutive days with a finished daily challenge, ending today or yesterday. */
export function dailyStreak(): number {
  const all = readDaily();
  let n = 0;
  const d = new Date();
  if (!all[todayKey(d)]) d.setDate(d.getDate() - 1);
  while (all[todayKey(d)]) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

// ---------------------------------------------------------------- best run
const BEST_KEY = 'boi-best-run';
export interface BestRun {
  worth: number[];
  final: number;
  seed: number;
  title: string;
}
let bestBefore: BestRun | null | undefined;
export function readBest(): BestRun | null {
  return get<BestRun | null>(BEST_KEY, null);
}
/** Called when a war ends. Remembers the previous best so the ending screen can compare. */
export function recordBest(s: GameState, final: number, title: string): void {
  const old = readBest();
  bestBefore = old && old.seed === s.seed ? null : old;
  if (!old || final > old.final) put(BEST_KEY, { worth: s.legacy?.worth ?? [], final, seed: s.seed, title });
}
/** The best run before this one (null after a reload when this run already holds the record). */
export function bestToCompare(s: GameState): BestRun | null {
  if (bestBefore !== undefined) return bestBefore;
  const b = readBest();
  return b && b.seed !== s.seed ? b : null;
}

// ---------------------------------------------------------------- undo a day
const REWIND_KEY = 'boi-rewind';
export const REWIND_MAX = 3;
export function canRewind(s: GameState): boolean {
  return s.difficulty !== 'IRON' && !s.flags.dailyDate && !s.tutorial;
}
export function pushRewind(s: GameState): void {
  if (!canRewind(s)) return;
  const list = get<string[]>(REWIND_KEY, []).filter((j) => {
    try {
      return (JSON.parse(j) as { state: GameState }).state.seed === s.seed;
    } catch {
      return false;
    }
  });
  list.push(exportSave(s));
  put(REWIND_KEY, list.slice(-REWIND_MAX));
}
export function rewindCount(s: GameState): number {
  return get<string[]>(REWIND_KEY, []).filter((j) => j.includes(`"seed":${s.seed},`)).length;
}
export function popRewind(s: GameState): GameState | null {
  const list = get<string[]>(REWIND_KEY, []);
  for (let i = list.length - 1; i >= 0; i--) {
    if (!list[i].includes(`"seed":${s.seed},`)) continue;
    const j = list[i];
    list.splice(i, 1);
    put(REWIND_KEY, list);
    try {
      return importSave(j);
    } catch {
      return null;
    }
  }
  return null;
}
export function clearRewind(): void {
  put(REWIND_KEY, []);
}

// ---------------------------------------------------------------- save slots
export const SLOTS = 3;
export interface SlotMeta {
  day: number;
  gold: number;
  difficulty: string;
  at: number;
}
export function readSlot(i: number): SlotMeta | null {
  return get<SlotMeta | null>(`boi-slot-meta-${i}`, null);
}
export function saveSlot(i: number, s: GameState): void {
  try {
    localStorage.setItem(`boi-slot-${i}`, exportSave(s));
    put(`boi-slot-meta-${i}`, { day: s.day, gold: Math.round(s.gold), difficulty: s.difficulty, at: Date.now() });
  } catch {
    /* storage full */
  }
}
export function loadSlot(i: number): string | null {
  try {
    return localStorage.getItem(`boi-slot-${i}`);
  } catch {
    return null;
  }
}
