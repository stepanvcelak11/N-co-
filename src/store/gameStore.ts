import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { sound, type SoundName } from '../audio/soundEngine';
import { createInitialState, endDay, importSave, SAVE_VERSION } from '../engine/simulation';
import type { ActionResult, GameState } from '../engine/types';

export type ViewId = 'map' | 'workshop' | 'diplomacy' | 'management';

export interface Toast {
  id: number;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
}

interface Store {
  game: GameState;
  view: ViewId;
  muted: boolean;
  toasts: Toast[];
  briefingStep: number; // -1 = finished
  showSettings: boolean;
  dayReport: boolean; // show the day-transition summary
  setView: (v: ViewId) => void;
  /** Applies an engine action; plays sound on success, shows a toast. */
  run: (fn: (s: GameState) => ActionResult, okSound?: SoundName) => boolean;
  nextDay: () => void;
  newGame: (seed?: number) => void;
  importGame: (json: string) => string | null;
  toggleMute: () => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: number) => void;
  setBriefingStep: (n: number) => void;
  setShowSettings: (b: boolean) => void;
  setDayReport: (b: boolean) => void;
}

let toastId = 1;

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
      setView: (v) => {
        if (v !== get().view) sound.play('paper');
        set({ view: v });
      },
      run: (fn, okSound = 'click') => {
        const r = fn(get().game);
        if (r.ok) {
          set({ game: r.state });
          sound.play(okSound);
          if (r.message) get().toast(r.message, 'good');
          if (r.state.ending && !get().game.ending) sound.play('gong');
        } else {
          sound.play('fail');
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
        set({ game: s, dayReport: !s.ending });
        const fought = s.reports.length && s.reports[s.reports.length - 1].day === before.day;
        if (fought) {
          sound.play('drum');
          sound.play('cannon');
        } else sound.play('paper');
        const maxSusp = Math.max(s.factions.EMPIRE.suspicion, s.factions.ALLIANCE.suspicion);
        if (maxSusp >= 70 || s.lastStand || s.ending) setTimeout(() => sound.play('gong'), 900);
      },
      newGame: (seed) => {
        set({ game: createInitialState(seed), view: 'map', briefingStep: 0, showSettings: false, dayReport: false });
        sound.play('hammer');
      },
      importGame: (json) => {
        try {
          const g = importSave(json);
          set({ game: g, showSettings: false });
          get().toast('Uložená hra načtena.', 'good');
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
        set({ toasts: [...get().toasts.slice(-3), { id, text, tone }] });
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
      partialize: (s) => ({ game: s.game, view: s.view, muted: s.muted, briefingStep: s.briefingStep }),
      onRehydrateStorage: () => (state) => {
        if (state) sound.setMuted(state.muted);
      },
    },
  ),
);
