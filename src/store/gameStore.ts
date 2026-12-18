import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { sound, type SoundName } from '../audio/soundEngine';
import { haptics } from '../audio/haptics';
import { createInitialState, endDay, ENDING_INFO, importSave, migrateSave, netWorth, SAVE_VERSION } from '../engine/simulation';
import { canRewind, clearRewind, dailySetup, popRewind, pushRewind, recordBest, recordDaily, todayKey, unlockAch } from './meta';
import { DIFFICULTY } from '../engine/difficulty';
import { SECRET_INFO } from '../engine/variety';
import { warTension } from '../engine/advisor';
import type { ActionResult, DifficultyId, GameState, ItemId, StartPackId, WorkshopId } from '../engine/types';
import { L } from '../i18n';

export interface HallEntry {
  at: number;
  ending: string;
  title: string;
  win: boolean;
  day: number;
  gold: number;
  difficulty: string;
  seed: number;
  /** Secret commission: its title and whether it was met. */
  goal?: string;
  goalDone?: boolean;
}

const HALL_KEY = 'boi-hall';
export function readHall(): HallEntry[] {
  try {
    return JSON.parse(localStorage.getItem(HALL_KEY) ?? '[]') as HallEntry[];
  } catch {
    return [];
  }
}
function recordHall(g: GameState) {
  if (!g.ending) return;
  const e: HallEntry = {
    at: Date.now(),
    ending: g.ending,
    title: ENDING_INFO[g.ending].title,
    win: ENDING_INFO[g.ending].win,
    day: g.day,
    gold: Math.round(g.gold),
    difficulty: DIFFICULTY[g.difficulty].name,
    seed: g.seed,
    goal: g.secretGoal ? SECRET_INFO[g.secretGoal.id].title : undefined,
    goalDone: g.secretGoal?.done,
  };
  try {
    const all = [e, ...readHall()].slice(0, 30);
    localStorage.setItem(HALL_KEY, JSON.stringify(all));
  } catch {
    /* storage full or unavailable */
  }
  if (g.tutorial) return;
  const worth = Math.round(netWorth(g));
  recordBest(g, worth, e.title);
  if (g.flags.dailyDate) recordDaily(g.flags.dailyDate, { worth, ending: g.ending, title: e.title, win: e.win });
}

/** Toasts every achievement this state unlocks. */
function checkAch(g: GameState) {
  for (const a of unlockAch(g, netWorth(g))) {
    setTimeout(() => {
      useGame.getState().toast(L(`🏆 Úspěch: ${a.title} — ${a.text}`, `🏆 Achievement: ${a.title} — ${a.text}`), 'good');
      sound.play('gong');
    }, 700);
  }
}

export function tensionLevel(g: GameState): number {
  const t = warTension(g);
  return Math.min(1, Math.abs(t.pressure) * 1.2 + (t.threatened ? 0.35 : 0) + (g.lastStand ? 0.5 : 0));
}

export interface WorkshopDraft {
  workshop: WorkshopId;
  item: ItemId;
  qty: number;
}

export type ViewId = 'map' | 'workshop' | 'diplomacy' | 'management' | 'town' | 'skills';

export interface Toast {
  id: number;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
  /** Same message repeated while still on screen: shown once with ×N. */
  count?: number;
}

interface Store {
  game: GameState;
  view: ViewId;
  muted: boolean;
  toasts: Toast[];
  briefingStep: number; // -1 = finished
  showSettings: boolean;
  dayReport: boolean; // show the day-transition summary
  music: boolean;
  haptic: boolean;
  showKeys: boolean;
  setShowKeys: (b: boolean) => void;
  toggleHaptic: () => void;
  confirmEnd: boolean;
  /** 'title' = main menu; the game is only shown after the player chooses. */
  screen: 'title' | 'game';
  setScreen: (s: 'title' | 'game') => void;
  coachStep: number;
  coachMin: boolean;
  setCoachStep: (n: number) => void;
  setCoachMin: (b: boolean) => void;
  lowFx: boolean;
  /** true once the player chose low-FX themselves; until then Android defaults to it */
  lowFxSet: boolean;
  /** Each new day opens on the Map (front news, battle) instead of staying where the day was ended. */
  homeOnNewDay: boolean;
  toggleHomeOnNewDay: () => void;
  toggleLowFx: () => void;
  /** Colour-blind friendly palette (green → blue). */
  cb: boolean;
  toggleCb: () => void;
  /** Undo the last ended day (not on Iron Fist or in a daily challenge). */
  rewind: () => void;
  showJournal: boolean;
  setShowJournal: (b: boolean) => void;
  addNote: (text: string) => void;
  toggleNote: (id: number) => void;
  removeNote: (id: number) => void;
  draft: WorkshopDraft | null;
  setDraft: (d: WorkshopDraft | null) => void;
  setConfirmEnd: (b: boolean) => void;
  toggleMusic: () => void;
  setView: (v: ViewId) => void;
  /** Applies an engine action; plays sound on success, shows a toast. */
  run: (fn: (s: GameState) => ActionResult, okSound?: SoundName) => boolean;
  nextDay: () => void;
  newGame: (seed?: number, difficulty?: DifficultyId, opts?: { tutorial?: boolean; pack?: StartPackId; daily?: boolean }) => void;
  importGame: (json: string) => string | null;
  toggleMute: () => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: number) => void;
  setBriefingStep: (n: number) => void;
  setShowSettings: (b: boolean) => void;
  setDayReport: (b: boolean) => void;
}

let toastId = 1;
/** Some Android GPUs corrupt raster tiles while the page animates: start those in low-FX mode. */
const PREFERS_LOW_FX = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

export const useGame = create<Store>()(
  persist(
    (set, get) => ({
      game: createInitialState(),
      view: 'map',
      muted: false,
      toasts: [],
      briefingStep: 0,
      showSettings: false,
      dayReport: false,
      music: true,
      haptic: true,
      showKeys: false,
      setShowKeys: (b) => set({ showKeys: b }),
      toggleHaptic: () => {
        const h = !get().haptic;
        haptics.setEnabled(h);
        set({ haptic: h });
        haptics.play('tap');
      },
      confirmEnd: false,
      screen: 'title',
      setScreen: (sc) => {
        set({ screen: sc });
        if (sc === 'game') sound.setTension(tensionLevel(get().game));
      },
      coachStep: 0,
      coachMin: false,
      setCoachStep: (n) => set({ coachStep: n, coachMin: false }),
      setCoachMin: (b) => set({ coachMin: b }),
      lowFx: PREFERS_LOW_FX,
      lowFxSet: false,
      homeOnNewDay: true,
      toggleHomeOnNewDay: () => set({ homeOnNewDay: !get().homeOnNewDay }),
      toggleLowFx: () => set({ lowFx: !get().lowFx, lowFxSet: true }),
      cb: false,
      toggleCb: () => set({ cb: !get().cb }),
      rewind: () => {
        const g = popRewind(get().game);
        if (!g) {
          get().toast(L('Není kam se vrátit.', 'There is nothing to go back to.'), 'bad');
          return;
        }
        set({ game: g, dayReport: false, confirmEnd: false, showSettings: false });
        sound.setTension(tensionLevel(g));
        sound.play('paper');
        get().toast(L(`Vráceno na ráno ${g.day}. dne.`, `Back to the morning of day ${g.day}.`), 'good');
      },
      showJournal: false,
      setShowJournal: (b) => set({ showJournal: b }),
      addNote: (text) => {
        const t = text.trim();
        if (!t) return;
        const g = get().game;
        const notes = g.notes ?? [];
        const id = notes.reduce((m, n) => Math.max(m, n.id), 0) + 1;
        set({ game: { ...g, notes: [...notes, { id, text: t.slice(0, 140), done: false, day: g.day }] } });
      },
      toggleNote: (id) => {
        const g = get().game;
        set({ game: { ...g, notes: (g.notes ?? []).map((n) => (n.id === id ? { ...n, done: !n.done } : n)) } });
      },
      removeNote: (id) => {
        const g = get().game;
        set({ game: { ...g, notes: (g.notes ?? []).filter((n) => n.id !== id) } });
      },
      draft: null,
      setDraft: (d) => set({ draft: d }),
      setConfirmEnd: (b) => set({ confirmEnd: b }),
      toggleMusic: () => {
        const m = !get().music;
        sound.setMusic(m);
        set({ music: m });
      },
      setView: (v) => {
        if (v !== get().view) sound.play('paper');
        set({ view: v });
      },
      run: (fn, okSound = 'click') => {
        const prevEnding = get().game.ending;
        const r = fn(get().game);
        if (r.ok) {
          set({ game: r.state });
          if (r.state.ending && !prevEnding) recordHall(r.state);
          sound.play(okSound);
          if (r.message) {
            // A risky deal that went wrong (caught cheating, ...) is logged with a 'bad' tone: show it as such.
            const last = r.state.chronicle[r.state.chronicle.length - 1];
            get().toast(r.message, last?.text === r.message && last.tone === 'bad' ? 'bad' : 'good');
          }
          if (r.state.ending && !prevEnding) {
            sound.play('gong');
            haptics.play('ending');
          }
          checkAch(r.state);
        } else {
          sound.play('fail');
          haptics.play('fail');
          get().toast(r.message, 'bad');
        }
        return r.ok;
      },
      nextDay: () => {
        const before = get().game;
        const r = endDay(before);
        if (!r.ok) {
          sound.play('fail');
          get().toast(r.message, 'bad');
          return;
        }
        const s = r.state;
        if (canRewind(before)) pushRewind(before);
        set({ game: s, dayReport: !s.ending, confirmEnd: false, ...(get().homeOnNewDay && !s.ending ? { view: 'map' as const } : {}) });
        if (s.ending) recordHall(s);
        checkAch(s);
        sound.setTension(tensionLevel(s));
        const fought = s.reports.length && s.reports[s.reports.length - 1].day === before.day;
        if (fought) {
          sound.play('drum');
          sound.play('cannon');
        } else sound.play('paper');
        const flipped = s.nodeOwner.some((o, i) => o !== before.nodeOwner[i]);
        const produced = s.stock.reduce((a, l) => a + l.qty, 0) > before.stock.reduce((a, l) => a + l.qty, 0);
        haptics.play(s.ending ? 'ending' : flipped ? 'captured' : fought ? 'battle' : produced ? 'produced' : 'tap');
        const maxSusp = Math.max(s.factions.EMPIRE.suspicion, s.factions.ALLIANCE.suspicion);
        if (maxSusp >= 70 || s.lastStand || s.ending) setTimeout(() => sound.play('gong'), 900);
      },
      newGame: (seed, difficulty, opts) => {
        const tutorial = !!opts?.tutorial;
        const prev = get().game.difficulty ?? 'MASTER';
        clearRewind();
        let game: GameState;
        if (opts?.daily) {
          const k = todayKey();
          const d = dailySetup(k);
          game = createInitialState(d.seed, 'MASTER', { variety: true, pack: d.pack, paths: true });
          game.flags.dailyDate = k;
        } else game = createInitialState(seed, difficulty ?? (prev === 'APPRENTICE' && get().game.tutorial ? 'MASTER' : prev), { tutorial, variety: !tutorial, pack: opts?.pack, paths: !tutorial });
        game.flags.startedAt = Date.now();
        set({
          game,
          screen: 'game',
          coachStep: 0,
          coachMin: false,
          draft: null,
          confirmEnd: false,
          view: 'map',
          briefingStep: tutorial ? -1 : 0,
          showSettings: false,
          dayReport: false,
        });
        sound.play('hammer');
      },
      importGame: (json) => {
        try {
          const g = importSave(json);
          set({ game: g, showSettings: false, screen: 'game' });
          sound.setTension(tensionLevel(g));
          get().toast(L('Uložená hra načtena.', "Saved game loaded."), 'good');
          return null;
        } catch (e) {
          return e instanceof Error ? e.message : String(e);
        }
      },
      toggleMute: () => {
        const m = !get().muted;
        sound.setMuted(m);
        set({ muted: m });
      },
      toast: (text, tone = 'neutral') => {
        const id = toastId++;
        const same = get().toasts.find((t) => t.text === text && t.tone === tone);
        const rest = get().toasts.filter((t) => t !== same);
        set({ toasts: [...rest.slice(-3), { id, text, tone, count: (same?.count ?? 1) + (same ? 1 : 0) }] });
        setTimeout(() => get().dismissToast(id), tone === 'bad' ? 5200 : 3800);
      },
      dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
      setBriefingStep: (n) => set({ briefingStep: n }),
      setShowSettings: (b) => set({ showSettings: b }),
      setDayReport: (b) => set({ dayReport: b }),
    }),
    {
      name: 'balance-of-iron-save',
      version: SAVE_VERSION,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ game: s.game, view: s.view, muted: s.muted, music: s.music, haptic: s.haptic, briefingStep: s.briefingStep, coachStep: s.coachStep, coachMin: s.coachMin, lowFx: s.lowFx, lowFxSet: s.lowFxSet, homeOnNewDay: s.homeOnNewDay, cb: s.cb }),
      migrate: (persisted) => {
        const p = persisted as { game?: GameState };
        if (p?.game) p.game = migrateSave(p.game);
        return p as unknown as Store;
      },
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        if (state.game) state.game = migrateSave(state.game);
        if (!state.lowFxSet && PREFERS_LOW_FX && !state.lowFx) queueMicrotask(() => useGame.setState({ lowFx: true }));
        sound.musicOn = state.music ?? true;
        haptics.setEnabled(state.haptic ?? true);
        sound.setMuted(state.muted);
        sound.setTension(tensionLevel(state.game));
      },
    },
  ),
);
