import { Dashboard, OrientationGuard, Rail, TopBar } from './components/Shell';
import { Briefing, DayReportModal, EndingScreen, EventModal, LastStandBanner, SettingsModal, Toasts } from './components/Overlays';
import { useGame } from './store/gameStore';
import { DiplomacyView } from './views/DiplomacyView';
import { ManagementView } from './views/ManagementView';
import { MapView } from './views/MapView';
import { WorkshopView } from './views/WorkshopView';

export default function App() {
  const view = useGame((s) => s.view);
  return (
    <div className="flex h-[100dvh] w-[100dvw] flex-col overflow-hidden bg-coal text-parchment">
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
      <EventModal />
      <SettingsModal />
      <Briefing />
      <EndingScreen />
      <Toasts />
      <OrientationGuard />
    </div>
  );
}
