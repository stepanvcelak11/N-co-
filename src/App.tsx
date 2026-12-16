import { Dashboard, OrientationGuard, Rail, TopBar } from './components/Shell';
import { useEffect } from 'react';
import { sound } from './audio/soundEngine';
import { dayChecklist } from './engine/advisor';
import { TitleScreen } from './components/TitleScreen';
import { Coach } from './components/Coach';
import { Briefing, ConfirmEndModal, DayReportModal, EndingScreen, EventModal, LastStandBanner, SettingsModal, Toasts } from './components/Overlays';
import { tensionLevel, useGame, type ViewId } from './store/gameStore';
import { DiplomacyView } from './views/DiplomacyView';
import { ManagementView } from './views/ManagementView';
import { MapView } from './views/MapView';
import { WorkshopView } from './views/WorkshopView';

export default function App() {
  const view = useGame((s) => s.view);
  const screen = useGame((s) => s.screen);
  const lowFx = useGame((s) => s.lowFx);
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
    const views: ViewId[] = ['map', 'workshop', 'diplomacy', 'management'];
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const st = useGame.getState();
      if (st.screen !== 'game') return;
      if (e.key === 'Escape') {
        if (st.confirmEnd) st.setConfirmEnd(false);
        else if (st.showSettings) st.setShowSettings(false);
        else if (st.dayReport) st.setDayReport(false);
        return;
      }
      const blocked = st.briefingStep >= 0 || !!st.game.pendingEventId || !!st.game.ending || st.showSettings;
      if (blocked) return;
      if (e.key >= '1' && e.key <= '4') {
        st.setView(views[Number(e.key) - 1]);
        return;
      }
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
    <div className={`flex h-full w-full flex-col overflow-hidden bg-coal text-parchment${lowFx ? ' lowfx' : ''}`}>
      {screen === 'title' ? (
        <TitleScreen />
      ) : (
        <>
      <TopBar />
      <LastStandBanner />
      <div className="flex min-h-0 flex-1">
        <Rail />
        <main className="min-h-0 min-w-0 flex-1">
          {view === 'map' && <MapView />}
          {view === 'workshop' && <WorkshopView />}
          {view === 'diplomacy' && <DiplomacyView />}
          {view === 'management' && <ManagementView />}
        </main>
        <Dashboard />
      </div>
      <DayReportModal />
      <ConfirmEndModal />
      <EventModal />
      <SettingsModal />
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
