import { Dashboard, OrientationGuard, Rail, TopBar } from './components/Shell';
import { SkillsView } from './views/SkillsView';
import { useEffect, useRef } from 'react';
import { JournalModal } from './components/Journal';
import { KeyHelp } from './components/KeyHelp';
import { AccentContext, SECTION } from './theme';
import { sound } from './audio/soundEngine';
import { dayChecklist } from './engine/advisor';
import { TitleScreen } from './components/TitleScreen';
import { Coach } from './components/Coach';
import { Briefing, ConfirmEndModal, DayReportModal, EndingScreen, EventModal, LastStandBanner, SettingsModal, Toasts } from './components/Overlays';
import { tensionLevel, useGame, type ViewId } from './store/gameStore';
import { DiplomacyView } from './views/DiplomacyView';
import { TownView } from './views/TownView';
import { ManagementView } from './views/ManagementView';
import { MapView } from './views/MapView';
import { WorkshopView } from './views/WorkshopView';

export default function App() {
  const view = useGame((s) => s.view);
  const screen = useGame((s) => s.screen);
  const lowFx = useGame((s) => s.lowFx);
  const cb = useGame((s) => s.cb);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.documentElement.classList.toggle('cb', cb);
  }, [cb]);
  // Some Android GPUs keep showing stale raster tiles of the previous view after a switch.
  // Nudging the background colour for one frame forces the whole layer to be re-rastered.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    // Repaint now, on the next frames and once more after late layout (fonts, images).
    // Hiding <main> for a frame drops its raster tiles entirely, which a colour nudge alone
    // did not always do on Android tablets.
    const ids: number[] = [];
    const timers: number[] = [];
    const nudge = () => {
      const main = el.querySelector('main') as HTMLElement | null;
      el.style.backgroundColor = '#0e1013';
      if (main) main.style.visibility = 'hidden';
      ids.push(
        requestAnimationFrame(() => {
          el.style.backgroundColor = '';
          if (main) main.style.visibility = '';
        }),
      );
    };
    ids.push(requestAnimationFrame(nudge));
    timers.push(window.setTimeout(nudge, 250), window.setTimeout(nudge, 900));
    const onVis = () => document.visibilityState === 'visible' && nudge();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('resize', nudge);
    return () => {
      ids.forEach(cancelAnimationFrame);
      timers.forEach(clearTimeout);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', nudge);
      el.style.backgroundColor = '';
      const main = el.querySelector('main') as HTMLElement | null;
      if (main) main.style.visibility = '';
    };
  }, [view, screen]);
  useEffect(() => {
    // Browsers only allow audio after a gesture: start the ambient score on the first one.
    const start = () => {
      const st = useGame.getState();
      sound.musicOn = st.music;
      if (!st.muted && st.music) {
        sound.startAmbient();
        sound.setTension(tensionLevel(st.game));
      }
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
    };
    window.addEventListener('pointerdown', start);
    window.addEventListener('keydown', start);
    const views: ViewId[] = ['map', 'workshop', 'diplomacy', 'management', 'town', 'skills'];
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const st = useGame.getState();
      if (st.screen !== 'game') return;
      if (st.showKeys) {
        if (e.key === 'Escape' || e.key === '?') st.setShowKeys(false);
        return;
      }
      if (e.key === '?') {
        st.setShowKeys(true);
        return;
      }
      if (e.key === 'Escape') {
        if (st.showJournal) st.setShowJournal(false);
        else if (st.confirmEnd) st.setConfirmEnd(false);
        else if (st.showSettings) st.setShowSettings(false);
        else if (st.dayReport) st.setDayReport(false);
        return;
      }
      const blocked = st.briefingStep >= 0 || !!st.game.pendingEventId || !!st.game.ending || st.showSettings;
      if (blocked) return;
      if (e.key >= '1' && e.key <= '6') {
        st.setView(views[Number(e.key) - 1]);
        return;
      }
      if (e.key === 'j' || e.key === 'J') {
        st.setShowJournal(!st.showJournal);
        return;
      }
      if (st.showJournal) return;
      if (e.key === 'm' || e.key === 'M') {
        st.toggleMute();
        return;
      }
      if (e.key === 'Enter' && !(t && t.tagName === 'BUTTON')) {
        e.preventDefault();
        if (st.dayReport) st.setDayReport(false);
        else if (st.confirmEnd) st.nextDay();
        else if (dayChecklist(st.game).length) st.setConfirmEnd(true);
        else st.nextDay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
    };
  }, []);
  return (
    <div ref={rootRef} className={`flex h-full w-full flex-col overflow-hidden text-parchment${lowFx ? ' lowfx' : ''}`}>
      {cb && (
        <svg width="0" height="0" className="absolute" aria-hidden>
          <filter id="boi-cb" colorInterpolationFilters="sRGB">
            {/* Red-green safe: green leans to sky blue, red to orange; greys and parchment stay put. */}
            <feColorMatrix type="matrix" values="1 0 0 0 0  0.2 0.8 0 0 0  -0.6 0.6 1 0 0  0 0 0 1 0" />
          </filter>
        </svg>
      )}
      {screen === 'title' ? (
        <TitleScreen />
      ) : (
        <>
      <TopBar />
      <LastStandBanner />
      <div className="flex min-h-0 flex-1">
        <Rail />
        <AccentContext.Provider value={SECTION[view].color}>
        <main key={view} className="min-h-0 min-w-0 flex-1 overflow-hidden">
          {view === 'map' && <MapView />}
          {view === 'workshop' && <WorkshopView />}
          {view === 'diplomacy' && <DiplomacyView />}
          {view === 'management' && <ManagementView />}
          {view === 'town' && <TownView />}
          {view === 'skills' && <SkillsView />}
        </main>
        </AccentContext.Provider>
        {view !== 'skills' && <Dashboard />}
      </div>
      <DayReportModal />
      <ConfirmEndModal />
      <EventModal />
      <SettingsModal />
      <JournalModal />
      <KeyHelp />
      <Briefing />
      <EndingScreen />
        </>
      )}
      <Coach />
      <Toasts />
      <OrientationGuard />
    </div>
  );
}
