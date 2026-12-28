import { lazy, Suspense, useEffect } from 'react';
import { useGameStore } from './store/useGameStore';
import { TitleScreen } from './components/TitleScreen';
import { NewCareerWizard } from './components/NewCareerWizard';
import { AppShell } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { ContractNegotiationModal } from './components/ContractNegotiationModal';

// Code-split secondary workspace views for faster initial load
const InboxMediaView = lazy(() => import('./components/InboxMediaView').then((m) => ({ default: m.InboxMediaView })));
const SquadView = lazy(() => import('./components/SquadView').then((m) => ({ default: m.SquadView })));
const TacticsView = lazy(() => import('./components/TacticsView').then((m) => ({ default: m.TacticsView })));
const MatchCenterView = lazy(() => import('./components/MatchCenterView').then((m) => ({ default: m.MatchCenterView })));
const TransfersScoutingView = lazy(() => import('./components/TransfersScoutingView').then((m) => ({ default: m.TransfersScoutingView })));
const TrainingAcademyView = lazy(() => import('./components/TrainingAcademyView').then((m) => ({ default: m.TrainingAcademyView })));
const ClubFinanceView = lazy(() => import('./components/ClubFinanceView').then((m) => ({ default: m.ClubFinanceView })));
const CompetitionsView = lazy(() => import('./components/CompetitionsView').then((m) => ({ default: m.CompetitionsView })));
const ModEditorView = lazy(() => import('./components/ModEditorView').then((m) => ({ default: m.ModEditorView })));

function ViewLoadingFallback() {
  return (
    <div className="p-8 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-center min-h-[240px]">
      <div className="text-xs text-slate-500 animate-pulse">Memuat halaman...</div>
    </div>
  );
}

export default function App() {
  const {
    initialized,
    init,
    screen,
    activeView,
    career,
    toast,
    clearToast,
    clearPendingSeasonSummary,
  } = useGameStore();

  useEffect(() => {
    init();
  }, [init]);

  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f6f8] dark:bg-[#0b0f14] text-slate-900 dark:text-slate-100">
        <div className="text-center space-y-2">
          <div className="font-[var(--font-display)] text-3xl font-bold tracking-tight">PitchCommand</div>
          <div className="text-xs text-slate-500">Memuat database lokal...</div>
        </div>
      </div>
    );
  }

  const renderView = () => {
    switch (activeView) {
      case 'dashboard': return <DashboardView />;
      case 'inbox': return <InboxMediaView />;
      case 'squad': return <SquadView />;
      case 'tactics': return <TacticsView />;
      case 'match': return <MatchCenterView />;
      case 'transfers': return <TransfersScoutingView />;
      case 'training': return <TrainingAcademyView />;
      case 'club': return <ClubFinanceView />;
      case 'competitions': return <CompetitionsView />;
      case 'mods': return <ModEditorView />;
    }
  };

  return (
    <>
      {screen === 'title' && <TitleScreen />}
      {screen === 'wizard' && <NewCareerWizard />}
      {screen === 'game' && (
        <AppShell>
          <Suspense fallback={<ViewLoadingFallback />}>
            {renderView()}
          </Suspense>
          <GlobalSearchModal />
          <PlayerProfileModal />
          <ContractNegotiationModal />

          {/* End of Season Summary Modal */}
          {career?.pendingSeasonSummary && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
              <div className="w-full max-w-md bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-700 rounded-xl p-6 space-y-4">
                <h2 className="text-lg font-bold">Ringkasan Akhir Musim {career.pendingSeasonSummary.season}</h2>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-slate-500">Liga</span><span className="font-semibold">{career.pendingSeasonSummary.leagueName}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Juara</span><span className="font-semibold text-emerald-600 dark:text-emerald-400">{career.pendingSeasonSummary.champion}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Posisi Anda</span><span className="font-mono font-bold">#{career.pendingSeasonSummary.userFinish ?? '-'} ({career.pendingSeasonSummary.userPoints ?? 0} poin)</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Top Skor</span><span>{career.pendingSeasonSummary.topScorer.name} ({career.pendingSeasonSummary.topScorer.goals})</span></div>
                </div>
                <button
                  type="button"
                  onClick={clearPendingSeasonSummary}
                  className="w-full py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                >
                  Mulai Musim Baru
                </button>
              </div>
            </div>
          )}
        </AppShell>
      )}

      {/* Toast Notice */}
      {toast && (
        <div
          role="status"
          className={`fixed top-16 lg:top-auto lg:bottom-5 left-3 right-3 sm:left-auto sm:right-5 z-[60] max-w-sm px-4 py-3 rounded-lg shadow-lg border text-xs font-medium flex items-center justify-between gap-3 ${
            toast.tone === 'success'
              ? 'bg-emerald-950 text-emerald-100 border-emerald-700'
              : toast.tone === 'error'
              ? 'bg-rose-950 text-rose-100 border-rose-700'
              : toast.tone === 'warning'
              ? 'bg-amber-950 text-amber-100 border-amber-700'
              : 'bg-slate-900 text-slate-100 border-slate-700'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={clearToast} aria-label="Tutup notifikasi" className="text-white/70 hover:text-white cursor-pointer">×</button>
        </div>
      )}
    </>
  );
}
