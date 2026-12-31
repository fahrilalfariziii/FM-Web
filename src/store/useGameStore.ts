import { create } from 'zustand';
import {
  DEFAULT_SETTINGS,
  deleteCareerFromDb,
  listCareerSlots,
  loadCareerFromDb,
  loadSettingsFromDb,
  saveCareerToDb,
  saveSettingsToDb,
} from '../db/database';
import { advanceWeek, applyMatchResultToCareer, applyOptionFilePatch, forceBoardSale, hostCommunityEvent, renewStaffContract, resolveNewsChoice, simulateDueAiFixtures, toggleNationalCallup } from '../engine/careerEngine';
import { facilityUpgradeCost, facilityUpgradeWeeks, reallocateBudget, recordTransaction } from '../engine/financeEngine';
import { simulateMatch } from '../engine/matchEngine';
import { isKnockoutFixture } from '../engine/competitionEngine';
import { SeededRng } from '../engine/prng';
import { runYouthIntake } from '../engine/trainingEngine';
import {
  createScoutingAssignment,
  ensureTransferMarketListings,
  evaluateAgentContractOffer,
  evaluateClubTransferOffer,
  finalizeTransfer,
  resolveLoanOption,
} from '../engine/transferEngine';
import {
  applyContractRenewal,
  evaluateContractRenewal,
  type ContractEvaluationResult,
  type ContractRenewalOffer,
} from '../engine/contractEngine';
import { generateInitialCareer, type CreateWorldOptions } from '../engine/worldGenerator';
import { addDays } from '../utils/format';
import { playSfx } from '../utils/audio';
import {
  defaultRouteForView,
  NAV_ITEM_BY_ID,
  parseHashToRoute,
  routeToHash,
  type NavRouteId,
} from '../navigation/navConfig';
import type {
  AppSettings,
  AppView,
  CareerState,
  CareerSummaryMeta,
  FacilityType,
  MatchFixture,
  OptionFilePatch,
  Player,
  PlayerRole,
  ScoutingAssignment,
  TacticPreset,
  TrainingFocusType,
  TransferOffer,
} from '../engine/types';
import type { AdvanceWeekResult } from '../engine/careerEngine';

export interface ToastNotice {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface GameStore {
  initialized: boolean;
  screen: 'title' | 'wizard' | 'game';
  activeView: AppView;
  activeRoute: NavRouteId;
  navHistory: NavRouteId[];
  sidebarCollapsed: boolean;
  saveStatus: 'saved' | 'saving' | 'error';
  lastSavedAt: string | null;
  career: CareerState | null;
  slots: CareerSummaryMeta[];
  settings: AppSettings;
  activeFixtureId: string | null;
  selectedPlayerId: string | null;
  negotiatingPlayerId: string | null;
  comparePlayerIds: string[];
  globalSearchOpen: boolean;
  toast: ToastNotice | null;
  busy: boolean;

  // Boot & navigation
  init: () => Promise<void>;
  setScreen: (screen: GameStore['screen']) => void;
  setActiveView: (view: AppView) => void;
  navigateTo: (route: NavRouteId, opts?: { replace?: boolean; fromPopState?: boolean }) => void;
  goBack: () => void;
  toggleSidebarCollapsed: () => void;
  setGlobalSearchOpen: (open: boolean) => void;
  setSelectedPlayerId: (id: string | null) => void;
  setNegotiatingPlayerId: (id: string | null) => void;
  toggleComparePlayer: (id: string) => void;
  clearComparePlayers: () => void;
  setActiveFixtureId: (id: string | null) => void;
  showToast: (text: string, tone?: ToastNotice['tone']) => void;
  clearToast: () => void;

  // Settings
  updateSettings: (partial: Partial<AppSettings>) => void;

  // Career slots
  createCareer: (opts: CreateWorldOptions) => Promise<void>;
  loadCareer: (id: string) => Promise<void>;
  renameCareer: (id: string, newName: string) => Promise<void>;
  deleteCareer: (id: string) => Promise<void>;
  importCareerState: (state: CareerState) => Promise<void>;
  saveCurrentCareer: (silent?: boolean) => Promise<void>;
  quickStartDemoCareer: () => Promise<void>;

  // Core simulation loop
  advanceOneWeek: () => Promise<void>;
  playInstantMatch: (fixtureId: string, teamTalkBonus?: number) => Promise<MatchFixture | null>;
  commitLiveMatchResult: (fixtureId: string, result: ReturnType<typeof simulateMatch>) => Promise<void>;

  // News & Media
  markNewsRead: (newsId: string) => void;
  answerNewsChoice: (newsId: string, choiceId: string) => void;

  // Tactics
  updateTactic: (tactic: TacticPreset) => void;
  setActiveTactic: (tacticId: string) => void;
  addTacticPreset: (preset: TacticPreset) => void;

  // Squad & Player actions
  updatePlayerTrainingFocus: (playerId: string, focus: Player['trainingFocus']) => void;
  updatePlayerTrainingRoleTarget: (playerId: string, role: PlayerRole | undefined) => void;
  updatePlayerMentor: (playerId: string, mentorId: string | null) => void;
  resolveLoanOption: (playerId: string, exercise: boolean) => boolean;
  togglePlayerTransferList: (playerId: string) => void;
  togglePlayerLoanList: (playerId: string) => void;
  togglePlayerRegistered: (playerId: string) => void;
  setPlayerShirtNumber: (playerId: string, num: number) => void;
  promoteYouthPlayer: (playerId: string) => void;
  setCaptain: (playerId: string, vice?: boolean) => void;
  renewPlayerContract: (playerId: string, wage: number, years: number) => void;
  submitContractNegotiation: (playerId: string, offer: ContractRenewalOffer) => ContractEvaluationResult | null;

  // Transfers & Scouting
  toggleShortlist: (playerId: string) => void;
  submitTransferOffer: (offer: Omit<TransferOffer, 'id' | 'status' | 'stageNotes' | 'createdDate' | 'updatedDate'>) => TransferOffer | null;
  reviseTransferOffer: (offerId: string, fee: number, wage: number, rolePromise: Player['squadRole']) => void;
  confirmAcceptedTransfer: (offerId: string) => boolean;
  withdrawTransferOffer: (offerId: string) => void;
  sendScoutAssignment: (scoutId: string, region: string, pos: ScoutingAssignment['positionFilter'], maxAge: number, weeks: number) => boolean;

  // Training & Academy
  updateTrainingIntensity: (intensity: CareerState['training']['intensity']) => void;
  updateTrainingDaySlot: (dayIndex: number, half: 'morning' | 'afternoon', focus: TrainingFocusType) => void;
  triggerManualYouthIntake: () => void;

  // Club, Finance, Facilities, Staff, Career Jobs
  adjustBudgetSlider: (deltaToWageEur: number) => void;
  updateTicketPrice: (price: number) => void;
  startFacilityUpgrade: (type: FacilityType) => boolean;
  toggleDelegation: (key: keyof CareerState['clubs'][number]['delegation']) => void;
  hireStaffMember: (staffId: string) => boolean;
  fireStaffMember: (staffId: string) => void;
  renewStaffContract: (staffId: string, wage: number, years: number) => boolean;
  hostCommunityEvent: (type: 'academy' | 'charity' | 'fan_meeting') => boolean;
  toggleNationalCallup: (teamId: string, playerId: string) => boolean;
  forceBoardSale: (playerId: string) => boolean;
  applyForJob: (vacancyId: string) => boolean;
  resignOrRetire: (retire: boolean) => void;

  // Option Files & Editor
  applyPatch: (patch: OptionFilePatch) => { applied: number; conflicts: string[] };
  togglePatchEnabled: (patchId: string) => void;
  updateEntityInline: (kind: 'player' | 'club' | 'league', id: string, fields: Record<string, unknown>) => void;
  clearBackupReminder: () => void;
  clearPendingSeasonSummary: () => void;
}

function applyThemeToDom(theme: 'dark' | 'light') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') root.classList.add('dark');
  else root.classList.remove('dark');
}

let persistSeq = 0;

// Fire-and-forget persistence with centralized saveStatus tracking
function persistCareer(state: CareerState, keepBackup = false) {
  const seq = ++persistSeq;
  state.updatedAt = new Date().toISOString();
  useGameStore.setState({ saveStatus: 'saving' });
  void saveCareerToDb(state, keepBackup).then(
    () => {
      if (seq >= persistSeq) useGameStore.setState({ saveStatus: 'saved', lastSavedAt: state.updatedAt });
    },
    () => {
      if (seq >= persistSeq) useGameStore.setState({ saveStatus: 'error' });
    }
  );
}

interface CareerWorkerResponse {
  requestId: string;
  ok: boolean;
  career?: CareerState;
  result?: AdvanceWeekResult;
  error?: string;
}

async function advanceWeekInWorker(career: CareerState): Promise<{
  career: CareerState;
  result: AdvanceWeekResult;
}> {
  if (typeof Worker === 'undefined') {
    const fallback = JSON.parse(JSON.stringify(career)) as CareerState;
    return { career: fallback, result: advanceWeek(fallback) };
  }

  const requestId = `career-week-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const worker = new Worker(new URL('../workers/careerWorker.ts', import.meta.url), {
    type: 'module',
  });
  const payload = JSON.parse(JSON.stringify(career)) as CareerState;

  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      worker.terminate();
      reject(new Error('Worker pemrosesan pekan melewati batas waktu.'));
    }, 30_000);

    worker.onmessage = (event: MessageEvent<CareerWorkerResponse>) => {
      window.clearTimeout(timeout);
      worker.terminate();
      const response = event.data;
      if (response.requestId !== requestId || !response.ok || !response.career || !response.result) {
        reject(new Error(response.error ?? 'Worker tidak mengembalikan hasil karier.'));
        return;
      }
      resolve({ career: response.career, result: response.result });
    };
    worker.onerror = (event) => {
      window.clearTimeout(timeout);
      worker.terminate();
      reject(new Error(event.message || 'Worker pemrosesan pekan gagal.'));
    };
    worker.postMessage({ requestId, career: payload });
  });
}

export const useGameStore = create<GameStore>((set, get) => ({
  initialized: false,
  screen: 'title',
  activeView: 'dashboard',
  activeRoute: 'home.command',
  navHistory: [],
  sidebarCollapsed: typeof window !== 'undefined' ? window.localStorage.getItem('pc_sidebar_collapsed') === '1' : false,
  saveStatus: 'saved',
  lastSavedAt: null,
  career: null,
  slots: [],
  settings: { ...DEFAULT_SETTINGS },
  activeFixtureId: null,
  selectedPlayerId: null,
  negotiatingPlayerId: null,
  comparePlayerIds: [],
  globalSearchOpen: false,
  toast: null,
  busy: false,

  init: async () => {
    const [settings, slots] = await Promise.all([loadSettingsFromDb(), listCareerSlots()]);
    applyThemeToDom(settings.theme);
    const hashRoute = typeof window !== 'undefined' ? parseHashToRoute(window.location.hash) : null;
    if (hashRoute) {
      set({
        settings,
        slots,
        initialized: true,
        activeRoute: hashRoute,
        activeView: NAV_ITEM_BY_ID[hashRoute].view,
      });
    } else {
      set({ settings, slots, initialized: true });
    }

    // Support ?autostart=1 to jump directly into gameplay for quick demos/verification
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1') {
      if (slots.length > 0) {
        await get().loadCareer(slots[0].id);
      } else {
        await get().quickStartDemoCareer();
      }
      if (hashRoute) {
        get().navigateTo(hashRoute, { replace: true });
      }
    }
  },

  setScreen: (screen) => set({ screen }),
  setActiveView: (activeView) => {
    get().navigateTo(defaultRouteForView(activeView));
  },
  navigateTo: (route, opts) => {
    const def = NAV_ITEM_BY_ID[route];
    if (!def) return;
    const prev = get().activeRoute;
    const isSame = prev === route;
    const nextHistory =
      opts?.replace || opts?.fromPopState || isSame
        ? get().navHistory
        : [...get().navHistory.slice(-24), prev];
    if (typeof window !== 'undefined' && !opts?.fromPopState) {
      const targetHash = routeToHash(route);
      if (window.location.hash !== targetHash) {
        if (opts?.replace) window.history.replaceState({ route }, '', targetHash);
        else window.history.pushState({ route }, '', targetHash);
      }
    }
    set({
      activeRoute: route,
      activeView: def.view,
      navHistory: nextHistory,
    });
  },
  goBack: () => {
    const hist = get().navHistory;
    if (hist.length > 0) {
      const prevRoute = hist[hist.length - 1];
      const def = NAV_ITEM_BY_ID[prevRoute];
      set({
        activeRoute: prevRoute,
        activeView: def.view,
        navHistory: hist.slice(0, -1),
      });
      if (typeof window !== 'undefined') {
        window.history.replaceState({ route: prevRoute }, '', routeToHash(prevRoute));
      }
    } else {
      get().navigateTo('home.command', { replace: true });
    }
  },
  toggleSidebarCollapsed: () => {
    const next = !get().sidebarCollapsed;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('pc_sidebar_collapsed', next ? '1' : '0');
    }
    set({ sidebarCollapsed: next });
  },
  setGlobalSearchOpen: (globalSearchOpen) => set({ globalSearchOpen }),
  setSelectedPlayerId: (selectedPlayerId) => set({ selectedPlayerId }),
  setNegotiatingPlayerId: (negotiatingPlayerId) => set({ negotiatingPlayerId }),
  toggleComparePlayer: (id) =>
    set((s) => {
      if (s.comparePlayerIds.includes(id)) {
        return { comparePlayerIds: s.comparePlayerIds.filter((x) => x !== id) };
      }
      if (s.comparePlayerIds.length >= 2) {
        return { comparePlayerIds: [s.comparePlayerIds[1], id] };
      }
      return { comparePlayerIds: [...s.comparePlayerIds, id] };
    }),
  clearComparePlayers: () => set({ comparePlayerIds: [] }),
  setActiveFixtureId: (activeFixtureId) => set({ activeFixtureId }),

  showToast: (text, tone = 'info') => {
    const id = String(Date.now() + Math.random());
    set({ toast: { id, text, tone } });
    setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null });
    }, 3600);
  },
  clearToast: () => set({ toast: null }),

  updateSettings: (partial) => {
    const next = { ...get().settings, ...partial };
    applyThemeToDom(next.theme);
    set({ settings: next });
    saveSettingsToDb(next);
  },

  createCareer: async (opts) => {
    set({ busy: true });
    const career = generateInitialCareer(opts);
    await saveCareerToDb(career, false);
    const slots = await listCareerSlots();
    if (typeof document !== 'undefined') document.body.dataset.state = 'playing';
    set({ career, slots, screen: 'game', activeView: 'dashboard', activeRoute: 'home.command', navHistory: [], saveStatus: 'saved', lastSavedAt: career.updatedAt, busy: false });
    if (typeof window !== 'undefined') window.history.replaceState({ route: 'home.command' }, '', routeToHash('home.command'));
    get().showToast(`Karier "${career.name}" berhasil dimulai.`, 'success');
  },

  quickStartDemoCareer: async () => {
    const slots = get().slots;
    const slotIndex = slots.length < 5 ? slots.length + 1 : 1;
    await get().createCareer({
      slotIndex,
      careerName: 'Garuda Nusantara 2026',
      mode: 'single-club',
      difficulty: 'balanced',
      managerName: 'Budi Santoso',
      managerNationality: 'Nusantara',
      managerAge: 34,
      managerLicense: 'continental_pro',
      managerExperience: 'former_pro',
      managerPhilosophy: 'attacking',
      playableLeagueIds: ['lg-nus-1', 'lg-nus-2', 'lg-alb-1'],
      selectedClubCanonicalId: 'clb-lg-nus-1-1',
      masterSeed: 20260704,
    });
  },

  loadCareer: async (id) => {
    set({ busy: true });
    const loaded = await loadCareerFromDb(id);
    if (!loaded) {
      set({ busy: false });
      get().showToast('Gagal memuat slot karier.', 'error');
      return;
    }
    const hasAiListings = loaded.players.some((p) => p.clubId !== null && p.clubId !== loaded.userClubId && (p.transferListed || p.loanListed));
    if (!hasAiListings) {
      ensureTransferMarketListings(loaded);
      await saveCareerToDb(loaded);
    }
    if (typeof document !== 'undefined') document.body.dataset.state = 'playing';
    set({ career: loaded, screen: 'game', activeView: 'dashboard', activeRoute: 'home.command', navHistory: [], saveStatus: 'saved', lastSavedAt: loaded.updatedAt, busy: false });
    if (typeof window !== 'undefined') window.history.replaceState({ route: 'home.command' }, '', routeToHash('home.command'));
    get().showToast(`Karier "${loaded.name}" dimuat.`, 'info');
  },

  renameCareer: async (id, newName) => {
    const trimmed = newName.trim().slice(0, 60);
    if (!trimmed) return;
    const current = get().career;
    if (current && current.id === id) {
      const updated = { ...current, name: trimmed, updatedAt: new Date().toISOString() };
      await saveCareerToDb(updated);
      set({ career: updated, slots: await listCareerSlots() });
    } else {
      const loaded = await loadCareerFromDb(id);
      if (loaded) {
        loaded.name = trimmed;
        loaded.updatedAt = new Date().toISOString();
        await saveCareerToDb(loaded);
        set({ slots: await listCareerSlots() });
      }
    }
    get().showToast('Nama karier diperbarui.', 'success');
  },

  deleteCareer: async (id) => {
    await deleteCareerFromDb(id);
    const slots = await listCareerSlots();
    const isCurrent = get().career?.id === id;
    set({ slots, ...(isCurrent ? { career: null, screen: 'title' as const } : {}) });
    get().showToast('Slot karier dihapus.', 'info');
  },

  importCareerState: async (state) => {
    set({ saveStatus: 'saving' });
    await saveCareerToDb(state, true);
    const slots = await listCareerSlots();
    set({ career: state, slots, screen: 'game', activeView: 'dashboard', activeRoute: 'home.command', navHistory: [], saveStatus: 'saved', lastSavedAt: state.updatedAt });
    get().showToast(`Save "${state.name}" berhasil diimpor.`, 'success');
  },

  saveCurrentCareer: async (silent = false) => {
    const career = get().career;
    if (!career) return;
    set({ saveStatus: 'saving' });
    try {
      career.updatedAt = new Date().toISOString();
      await saveCareerToDb(career, false);
      const slots = await listCareerSlots();
      set({ slots, saveStatus: 'saved', lastSavedAt: career.updatedAt });
      if (!silent) get().showToast('Permainan disimpan lokal (IndexedDB).', 'success');
    } catch {
      set({ saveStatus: 'error' });
      get().showToast('Gagal menyimpan karier lokal.', 'error');
    }
  },

  advanceOneWeek: async () => {
    const current = get().career;
    if (!current || get().busy) return;
    set({ busy: true, saveStatus: 'saving' });
    playSfx('advance', get().settings.audioEnabled);

    try {
      let next: CareerState;
      let result: AdvanceWeekResult;
      try {
        const workerResult = await advanceWeekInWorker(current);
        next = workerResult.career;
        result = workerResult.result;
      } catch {
        next = JSON.parse(JSON.stringify(current)) as CareerState;
        result = advanceWeek(next);
        get().showToast('Pemrosesan pekan memakai jalur utama karena Worker tidak tersedia.', 'warning');
      }

      await saveCareerToDb(next, result.seasonEnded);
      const slots = await listCareerSlots();

      if (result.userMatchReady) {
        set({
          career: next,
          slots,
          busy: false,
          saveStatus: 'saved',
          lastSavedAt: next.updatedAt,
          activeFixtureId: result.userMatchReady.id,
          activeView: 'match',
          activeRoute: 'match.center',
          navHistory: [...get().navHistory.slice(-24), get().activeRoute],
        });
        if (typeof window !== 'undefined') window.history.pushState({ route: 'match.center' }, '', routeToHash('match.center'));
        get().showToast(`Hari Pertandingan: ${result.userMatchReady.homeName} vs ${result.userMatchReady.awayName}`, 'info');
      } else {
        set({ career: next, slots, busy: false, saveStatus: 'saved', lastSavedAt: next.updatedAt });
        get().showToast(result.highlights[0] ?? `Pekan ${next.currentWeek} selesai.`, result.seasonEnded ? 'success' : 'info');
      }
    } catch {
      set({ busy: false, saveStatus: 'error' });
      get().showToast('Gagal menyimpan perkembangan karier ke penyimpanan lokal.', 'error');
    }
  },

  playInstantMatch: async (fixtureId, teamTalkBonus = 0) => {
    const current = get().career;
    if (!current) return null;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const fx = next.fixtures.find((f) => f.id === fixtureId);
    if (!fx || fx.played) return fx ?? null;
    const hClub = next.clubs.find((c) => c.id === fx.homeClubId)!;
    const aClub = next.clubs.find((c) => c.id === fx.awayClubId)!;
    const hPlayers = next.players.filter((p) => p.clubId === hClub.id);
    const aPlayers = next.players.filter((p) => p.clubId === aClub.id);
    const activeTac = next.tactics.find((t) => t.id === next.activeTacticId);

    const out = simulateMatch({
      fixture: fx,
      homeClub: hClub,
      awayClub: aClub,
      homePlayers: hPlayers,
      awayPlayers: aPlayers,
      homeTactic: hClub.id === next.userClubId ? activeTac : undefined,
      awayTactic: aClub.id === next.userClubId ? activeTac : undefined,
      generateKeyframes: true,
      teamTalkBonusHome: hClub.id === next.userClubId ? teamTalkBonus : 0,
      teamTalkBonusAway: aClub.id === next.userClubId ? teamTalkBonus : 0,
      knockout: isKnockoutFixture(fx),
    });

    applyMatchResultToCareer(next, fx, out);
    simulateDueAiFixtures(next, fx.date, fx.id);
    playSfx('whistle', get().settings.audioEnabled);
    set({ saveStatus: 'saving' });
    try {
      next.updatedAt = new Date().toISOString();
      await saveCareerToDb(next);
      const slots = await listCareerSlots();
      set({ career: next, slots, activeFixtureId: fx.id, saveStatus: 'saved', lastSavedAt: next.updatedAt });
      get().showToast(`Hasil Akhir: ${fx.homeName} ${out.homeScore}–${out.awayScore} ${fx.awayName}`, 'success');
    } catch {
      set({ career: next, activeFixtureId: fx.id, saveStatus: 'error' });
      get().showToast('Hasil laga dimainkan namun gagal tersimpan lokal.', 'error');
    }
    return fx;
  },

  commitLiveMatchResult: async (fixtureId, result) => {
    const current = get().career;
    if (!current) return;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const fx = next.fixtures.find((f) => f.id === fixtureId);
    if (!fx || fx.played) return;
    applyMatchResultToCareer(next, fx, result);
    simulateDueAiFixtures(next, fx.date, fx.id);
    set({ saveStatus: 'saving' });
    try {
      next.updatedAt = new Date().toISOString();
      await saveCareerToDb(next);
      const slots = await listCareerSlots();
      set({ career: next, slots, activeFixtureId: fx.id, saveStatus: 'saved', lastSavedAt: next.updatedAt });
    } catch {
      set({ career: next, activeFixtureId: fx.id, saveStatus: 'error' });
      get().showToast('Gagal menyimpan hasil pertandingan langsung.', 'error');
    }
  },

  markNewsRead: (newsId) => {
    const current = get().career;
    if (!current) return;
    const next: CareerState = {
      ...current,
      news: current.news.map((n) => (n.id === newsId ? { ...n, read: true } : n)),
    };
    set({ career: next });
    persistCareer(next);
  },

  answerNewsChoice: (newsId, choiceId) => {
    const current = get().career;
    if (!current) return;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    if (resolveNewsChoice(next, newsId, choiceId)) {
      set({ career: next });
      persistCareer(next);
      get().showToast('Respon Anda telah diterapkan.', 'success');
    }
  },

  updateTactic: (tactic) => {
    const current = get().career;
    if (!current) return;
    const next: CareerState = {
      ...current,
      tactics: current.tactics.map((t) => (t.id === tactic.id ? tactic : t)),
    };
    set({ career: next });
    persistCareer(next);
  },

  setActiveTactic: (tacticId) => {
    const current = get().career;
    if (!current) return;
    const next = { ...current, activeTacticId: tacticId };
    set({ career: next });
    persistCareer(next);
    get().showToast('Preset taktik aktif diperbarui.', 'info');
  },

  addTacticPreset: (preset) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      tactics: [...current.tactics, preset],
      activeTacticId: preset.id,
    };
    set({ career: next });
    persistCareer(next);
    get().showToast(`Taktik "${preset.name}" ditambahkan.`, 'success');
  },

  updatePlayerTrainingFocus: (playerId, focus) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      players: current.players.map((p) => (p.id === playerId ? { ...p, trainingFocus: focus } : p)),
    };
    set({ career: next });
    persistCareer(next);
  },

  updatePlayerTrainingRoleTarget: (playerId, role) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      players: current.players.map((p) => (p.id === playerId ? { ...p, trainingRoleTarget: role } : p)),
    };
    set({ career: next });
    persistCareer(next);
  },

  updatePlayerMentor: (playerId, mentorId) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      players: current.players.map((p) => (p.id === playerId ? { ...p, mentorId } : p)),
    };
    set({ career: next });
    persistCareer(next);
    get().showToast('Pengaturan mentoring diperbarui.', 'success');
  },

  resolveLoanOption: (playerId, exercise) => {
    const current = get().career;
    if (!current) return false;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const result = resolveLoanOption(next, playerId, exercise);
    if (!result.ok) {
      get().showToast(result.message, 'error');
      return false;
    }
    set({ career: next });
    persistCareer(next);
    get().showToast(result.message, 'success');
    return true;
  },

  togglePlayerTransferList: (playerId) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      players: current.players.map((p) => (p.id === playerId ? { ...p, transferListed: !p.transferListed } : p)),
    };
    set({ career: next });
    persistCareer(next);
  },

  togglePlayerLoanList: (playerId) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      players: current.players.map((p) => (p.id === playerId ? { ...p, loanListed: !p.loanListed } : p)),
    };
    set({ career: next });
    persistCareer(next);
  },

  togglePlayerRegistered: (playerId) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      players: current.players.map((p) => (p.id === playerId ? { ...p, isRegistered: !p.isRegistered } : p)),
    };
    set({ career: next });
    persistCareer(next);
  },

  setPlayerShirtNumber: (playerId, num) => {
    const current = get().career;
    if (!current) return;
    const safeNum = Math.max(1, Math.min(99, Math.round(num)));
    const next = {
      ...current,
      players: current.players.map((p) => (p.id === playerId ? { ...p, shirtNumber: safeNum } : p)),
    };
    set({ career: next });
    persistCareer(next);
  },

  promoteYouthPlayer: (playerId) => {
    const current = get().career;
    if (!current) return;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const p = next.players.find((pl) => pl.id === playerId);
    if (!p) return;
    p.isYouth = false;
    p.isRegistered = true;
    p.squadRole = 'fringe';
    const userClub = next.clubs.find((c) => c.id === next.userClubId);
    if (userClub) {
      const yObj = userClub.boardObjectives.find((o) => o.category === 'youth');
      if (yObj) {
        yObj.currentValue += 1;
        if (yObj.currentValue >= yObj.targetValue) yObj.status = 'achieved';
      }
    }
    next.activityLog.unshift({ date: next.currentDate, text: `Promosi akademi: ${p.name} naik ke tim utama.` });
    set({ career: next });
    persistCareer(next);
    get().showToast(`${p.name} resmi dipromosikan ke tim utama!`, 'success');
  },

  setCaptain: (playerId, vice = false) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      clubs: current.clubs.map((c) =>
        c.id === current.userClubId
          ? vice
            ? { ...c, viceCaptainId: playerId }
            : { ...c, captainId: playerId }
          : c
      ),
    };
    set({ career: next });
    persistCareer(next);
    get().showToast(vice ? 'Wakil kapten diperbarui.' : 'Kapten tim diperbarui.', 'success');
  },

  renewPlayerContract: (playerId, wage, years) => {
    const current = get().career;
    if (!current) return;
    const p = current.players.find((pl) => pl.id === playerId);
    if (!p) return;
    const offer: ContractRenewalOffer = {
      wage: Math.max(500, Math.round(wage)),
      years,
      appearanceBonus: p.contract.appearanceBonus || Math.round(wage * 0.08),
      goalBonus: p.contract.goalBonus || 0,
      assistBonus: p.contract.assistBonus || 0,
      signingOnFee: Math.round(wage * 2),
      loyaltyBonus: p.contract.loyaltyBonus || Math.round(wage * 3),
      releaseClause: p.contract.releaseClause || Math.round(p.marketValue * 2.1),
      rolePromise: p.squadRole,
    };
    const res = get().submitContractNegotiation(playerId, offer);
    if (res && res.outcome !== 'accepted') {
      set({ negotiatingPlayerId: playerId });
    }
  },

  submitContractNegotiation: (playerId, offer) => {
    const current = get().career;
    if (!current) return null;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const player = next.players.find((pl) => pl.id === playerId);
    const club = next.clubs.find((c) => c.id === next.userClubId);
    if (!player || !club || player.clubId !== club.id) return null;

    const evalRes = evaluateContractRenewal(next, player, club, offer);

    if (evalRes.outcome === 'accepted') {
      const { overBudget } = applyContractRenewal(next, player, club, offer);
      set({ career: next });
      persistCareer(next);
      get().showToast(
        overBudget
          ? `Kontrak ${player.name} disepakati! Perhatian: beban gaji melewati batas anggaran.`
          : `${player.name} menerima tawaran dan menandatangani kontrak ${offer.years} tahun!`,
        overBudget ? 'warning' : 'success'
      );
    } else if (evalRes.outcome === 'counter_offer') {
      player.contract.negotiationStatus = 'counter_offer';
      player.contract.negotiationNote = evalRes.reason;
      player.contract.lastNegotiationDate = next.currentDate;
      player.contract.pendingCounter = evalRes.counterOffer;
      set({ career: next });
      persistCareer(next);
      get().showToast(evalRes.reason, 'info');
    } else {
      player.contract.negotiationStatus = 'rejected';
      player.contract.negotiationNote = evalRes.reason;
      player.contract.lastNegotiationDate = next.currentDate;
      player.contract.pendingCounter = undefined;
      player.happiness = Math.max(10, player.happiness - 4);
      player.morale = Math.max(15, player.morale - 3);
      next.activityLog.unshift({
        date: next.currentDate,
        text: `Negosiasi kontrak ditolak: ${player.name}`,
      });
      set({ career: next });
      persistCareer(next);
      get().showToast(evalRes.reason, 'warning');
    }
    return evalRes;
  },

  toggleShortlist: (playerId) => {
    const current = get().career;
    if (!current) return;
    const exists = current.shortlistIds.includes(playerId);
    const next = {
      ...current,
      shortlistIds: exists ? current.shortlistIds.filter((id) => id !== playerId) : [playerId, ...current.shortlistIds],
    };
    set({ career: next });
    persistCareer(next);
    get().showToast(exists ? 'Dihapus dari shortlist.' : 'Ditambahkan ke shortlist.', 'info');
  },

  submitTransferOffer: (payload) => {
    const current = get().career;
    if (!current) return null;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const player = next.players.find((p) => p.id === payload.playerId);
    const sellingClub = payload.fromClubId ? next.clubs.find((c) => c.id === payload.fromClubId) ?? null : null;
    if (!player) return null;

    const offer: TransferOffer = {
      ...payload,
      id: `tr-${Date.now()}`,
      status: 'club_stage',
      stageNotes: '',
      createdDate: next.currentDate,
      updatedDate: next.currentDate,
    };

    const clubEval = evaluateClubTransferOffer(offer, player, sellingClub, next.currentDate);
    offer.status = clubEval.status;
    offer.stageNotes = clubEval.note;
    if (clubEval.counterFee) offer.fee = clubEval.counterFee;

    next.transfers.unshift(offer);
    set({ career: next });
    persistCareer(next);
    get().showToast(clubEval.note, clubEval.status === 'rejected' ? 'warning' : 'success');
    return offer;
  },

  reviseTransferOffer: (offerId, fee, wage, rolePromise) => {
    const current = get().career;
    if (!current) return;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const offer = next.transfers.find((t) => t.id === offerId);
    if (!offer) return;
    const player = next.players.find((p) => p.id === offer.playerId);
    const sellingClub = offer.fromClubId ? next.clubs.find((c) => c.id === offer.fromClubId) ?? null : null;
    const buyingClub = next.clubs.find((c) => c.id === offer.toClubId);
    if (!player || !buyingClub) return;

    offer.fee = Math.max(0, Math.round(fee));
    offer.wage = Math.max(500, Math.round(wage));
    offer.rolePromise = rolePromise;
    offer.updatedDate = next.currentDate;

    if (offer.status === 'club_stage' || offer.status === 'club_counter') {
      const ev = evaluateClubTransferOffer(offer, player, sellingClub, next.currentDate);
      offer.status = ev.status;
      offer.stageNotes = ev.note;
      if (ev.counterFee) offer.fee = ev.counterFee;
      get().showToast(ev.note, ev.status === 'rejected' ? 'warning' : 'success');
    } else if (offer.status === 'agent_stage' || offer.status === 'agent_counter') {
      const ev = evaluateAgentContractOffer(offer, player, buyingClub);
      offer.status = ev.status;
      offer.stageNotes = ev.note;
      if (ev.counterWage) offer.wage = ev.counterWage;
      get().showToast(ev.note, ev.status === 'rejected' ? 'warning' : 'success');
    }

    set({ career: next });
    persistCareer(next);
  },

  confirmAcceptedTransfer: (offerId) => {
    const current = get().career;
    if (!current) return false;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const offer = next.transfers.find((t) => t.id === offerId);
    if (!offer || offer.status !== 'accepted') return false;
    const ok = finalizeTransfer(next, offer);
    if (ok) {
      set({ career: next });
      persistCareer(next);
      get().showToast(`${offer.playerName} resmi bergabung dengan klub!`, 'success');
    } else {
      get().showToast('Transfer gagal: periksa dana, kuota skuad/asing, jendela transfer, atau embargo klub.', 'error');
    }
    return ok;
  },

  withdrawTransferOffer: (offerId) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      transfers: current.transfers.map((t) => (t.id === offerId ? { ...t, status: 'withdrawn' as const } : t)),
    };
    set({ career: next });
    persistCareer(next);
    get().showToast('Tawaran transfer ditarik.', 'info');
  },

  sendScoutAssignment: (scoutId, region, pos, maxAge, weeks) => {
    const current = get().career;
    if (!current) return false;
    const alreadyBusy = current.scoutingAssignments.some((a) => a.scoutId === scoutId && a.status === 'active');
    if (alreadyBusy) {
      get().showToast('Scout tersebut masih menjalankan misi aktif.', 'warning');
      return false;
    }
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const res = createScoutingAssignment(next, scoutId, region, pos, maxAge, weeks);
    if (!res) {
      get().showToast('Saldo klub tidak cukup atau scout tidak tersedia.', 'error');
      return false;
    }
    set({ career: next });
    persistCareer(next);
    get().showToast(`Scout ditugaskan ke ${region} selama ${weeks} pekan.`, 'success');
    return true;
  },

  updateTrainingIntensity: (intensity) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      training: {
        ...current.training,
        intensity,
        injuryRiskLevel: intensity === 'high' ? 'high' as const : intensity === 'normal' ? 'moderate' as const : 'low' as const,
      },
    };
    set({ career: next });
    persistCareer(next);
  },

  updateTrainingDaySlot: (dayIndex, half, focus) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      training: {
        ...current.training,
        days: current.training.days.map((d) =>
          d.dayIndex === dayIndex ? { ...d, [half]: focus } : d
        ),
      },
    };
    set({ career: next });
    persistCareer(next);
  },

  triggerManualYouthIntake: () => {
    const current = get().career;
    if (!current) return;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const created = runYouthIntake(next, next.userClubId, new SeededRng(Date.now()));
    set({ career: next });
    persistCareer(next);
    get().showToast(`Youth Intake: ${created.length} pemain muda baru bergabung ke Akademi.`, 'success');
  },

  adjustBudgetSlider: (deltaToWageEur) => {
    const current = get().career;
    if (!current) return;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const club = next.clubs.find((c) => c.id === next.userClubId);
    if (!club) return;
    reallocateBudget(club, deltaToWageEur);
    set({ career: next });
    persistCareer(next);
    get().showToast('Alokasi anggaran transfer/gaji diperbarui.', 'success');
  },

  updateTicketPrice: (price) => {
    const current = get().career;
    if (!current) return;
    const safePrice = Math.max(5, Math.min(180, Math.round(price)));
    const next = {
      ...current,
      clubs: current.clubs.map((c) => (c.id === current.userClubId ? { ...c, ticketPrice: safePrice } : c)),
    };
    set({ career: next });
    persistCareer(next);
  },

  startFacilityUpgrade: (type) => {
    const current = get().career;
    if (!current) return false;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const club = next.clubs.find((c) => c.id === next.userClubId);
    const fac = next.facilities.find((f) => f.clubId === next.userClubId && f.type === type);
    if (!club || !fac || fac.level >= 10 || fac.upgradeFinishDate) return false;
    const cost = facilityUpgradeCost(type, fac.level);
    if (club.balance < cost) {
      get().showToast('Saldo kas klub tidak mencukupi untuk peningkatan ini.', 'error');
      return false;
    }
    const weeks = facilityUpgradeWeeks(type, fac.level);
    fac.upgradeTargetLevel = fac.level + 1;
    fac.upgradeFinishDate = addDays(next.currentDate, weeks * 7);
    fac.upgradeCost = cost;
    recordTransaction(next.financeLedger, club, next.currentDate, 'facility', -cost, `Upgrade fasilitas ${type} → Lv.${fac.level + 1}`);
    set({ career: next });
    persistCareer(next);
    get().showToast(`Peningkatan dimulai! Estimasi selesai dalam ${weeks} pekan.`, 'success');
    return true;
  },

  toggleDelegation: (key) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      clubs: current.clubs.map((c) =>
        c.id === current.userClubId
          ? { ...c, delegation: { ...c.delegation, [key]: !c.delegation[key] } }
          : c
      ),
    };
    set({ career: next });
    persistCareer(next);
  },

  hireStaffMember: (staffId) => {
    const current = get().career;
    if (!current) return false;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const member = next.staff.find((s) => s.id === staffId);
    const club = next.clubs.find((c) => c.id === next.userClubId);
    if (!member || !club || member.clubId === club.id) return false;
    const fee = member.wage * 2;
    if (club.balance < fee) {
      get().showToast('Saldo klub tidak mencukupi untuk merekrut staf ini.', 'error');
      return false;
    }
    member.clubId = club.id;
    recordTransaction(next.financeLedger, club, next.currentDate, 'other', -fee, `Kompensasi perekrutan staf ${member.name}`);
    set({ career: next });
    persistCareer(next);
    get().showToast(`${member.name} resmi bergabung sebagai staf.`, 'success');
    return true;
  },

  fireStaffMember: (staffId) => {
    const current = get().career;
    if (!current) return;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const member = next.staff.find((s) => s.id === staffId);
    const club = next.clubs.find((c) => c.id === next.userClubId);
    if (!member || !club || member.clubId !== club.id) return;
    member.clubId = null;
    recordTransaction(next.financeLedger, club, next.currentDate, 'other', -member.wage * 4, `Pesangon pemutusan kontrak staf ${member.name}`);
    set({ career: next });
    persistCareer(next);
    get().showToast(`${member.name} dilepas dari klub.`, 'info');
  },

  renewStaffContract: (staffId, wage, years) => {
    const current = get().career;
    if (!current) return false;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const result = renewStaffContract(next, staffId, wage, years);
    if (!result.ok) {
      get().showToast(result.message, 'error');
      return false;
    }
    set({ career: next });
    persistCareer(next);
    get().showToast(result.message, 'success');
    return true;
  },

  hostCommunityEvent: (type) => {
    const current = get().career;
    if (!current) return false;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const result = hostCommunityEvent(next, type);
    if (!result.ok) {
      get().showToast(result.message, 'error');
      return false;
    }
    set({ career: next });
    persistCareer(next);
    get().showToast(result.message, 'success');
    return true;
  },

  toggleNationalCallup: (teamId, playerId) => {
    const current = get().career;
    if (!current) return false;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const result = toggleNationalCallup(next, teamId, playerId);
    if (!result.ok) {
      get().showToast(result.message, 'error');
      return false;
    }
    set({ career: next });
    persistCareer(next);
    get().showToast(result.message, 'success');
    return true;
  },

  forceBoardSale: (playerId) => {
    const current = get().career;
    if (!current) return false;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const result = forceBoardSale(next, playerId);
    if (!result.ok) {
      get().showToast(result.message, 'error');
      return false;
    }
    set({ career: next });
    persistCareer(next);
    get().showToast(result.message, 'success');
    return true;
  },

  applyForJob: (vacancyId) => {
    const current = get().career;
    if (!current) return false;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const vac = next.jobVacancies.find((j) => j.id === vacancyId);
    if (!vac) return false;
    if (next.manager.reputation < vac.minManagerReputation) {
      get().showToast(`Reputasi belum cukup (butuh ${vac.minManagerReputation}, saat ini ${next.manager.reputation}).`, 'warning');
      return false;
    }
    const newClub = next.clubs.find((c) => c.id === vac.clubId);
    if (!newClub) return false;
    next.userClubId = newClub.id;
    next.userLeagueId = newClub.leagueId;
    next.manager.isUnemployed = false;
    next.manager.clubHistory.push({ clubName: newClub.name, fromSeason: next.season, winPct: 0 });
    next.jobVacancies = next.jobVacancies.filter((j) => j.id !== vacancyId);
    for (const p of next.players) {
      if (p.clubId === newClub.id) p.scoutKnowledge = 100;
    }
    set({ career: next, activeView: 'dashboard', activeRoute: 'home.command', navHistory: [] });
    if (typeof window !== 'undefined') window.history.replaceState({ route: 'home.command' }, '', routeToHash('home.command'));
    persistCareer(next);
    get().showToast(`Selamat! Anda resmi menjadi manajer ${newClub.name}.`, 'success');
    return true;
  },

  resignOrRetire: (retire) => {
    const current = get().career;
    if (!current) return;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    if (retire) {
      next.manager.isRetired = true;
      get().showToast('Manajer pensiun. Ringkasan karier tersedia di profil klub.', 'info');
    } else {
      next.manager.isUnemployed = true;
      get().showToast('Anda mengundurkan diri. Silakan lamar lowongan pekerjaan baru.', 'warning');
    }
    set({ career: next });
    persistCareer(next);
  },

  applyPatch: (patch) => {
    const current = get().career;
    if (!current) return { applied: 0, conflicts: ['Tidak ada karier aktif'] };
    const next: CareerState = JSON.parse(JSON.stringify(current));
    const res = applyOptionFilePatch(next, patch);
    set({ career: next });
    persistCareer(next);
    get().showToast(`Patch "${patch.name}" diterapkan (${res.applied} perubahan).`, 'success');
    return res;
  },

  togglePatchEnabled: (patchId) => {
    const current = get().career;
    if (!current) return;
    const next = {
      ...current,
      optionFiles: current.optionFiles.map((p) => (p.id === patchId ? { ...p, enabled: !p.enabled } : p)),
    };
    set({ career: next });
    persistCareer(next);
  },

  updateEntityInline: (kind, id, fields) => {
    const current = get().career;
    if (!current) return;
    const next: CareerState = JSON.parse(JSON.stringify(current));
    if (kind === 'player') {
      const p = next.players.find((x) => x.id === id);
      if (p) {
        if (typeof fields.name === 'string' && fields.name.trim()) p.name = fields.name.trim().slice(0, 80);
        if (typeof fields.currentAbility === 'number' && Number.isFinite(fields.currentAbility)) {
          p.currentAbility = Math.max(1, Math.min(200, Math.round(fields.currentAbility)));
        }
        if (typeof fields.potentialAbility === 'number' && Number.isFinite(fields.potentialAbility)) {
          p.potentialAbility = Math.max(p.currentAbility, Math.min(200, Math.round(fields.potentialAbility)));
        }
      }
    } else if (kind === 'club') {
      const c = next.clubs.find((x) => x.id === id);
      if (c) {
        if (typeof fields.name === 'string' && fields.name.trim()) c.name = fields.name.trim().slice(0, 80);
        if (typeof fields.balance === 'number' && Number.isFinite(fields.balance)) {
          c.balance = Math.max(-500_000_000, Math.min(5_000_000_000, Math.round(fields.balance)));
        }
      }
    } else {
      const l = next.leagues.find((x) => x.id === id);
      if (l) Object.assign(l, fields);
    }
    set({ career: next });
    persistCareer(next);
    get().showToast('Perubahan editor disimpan.', 'success');
  },

  clearBackupReminder: () => {
    const current = get().career;
    if (!current) return;
    const next = { ...current, backupReminderDue: false };
    set({ career: next });
    persistCareer(next);
  },

  clearPendingSeasonSummary: () => {
    const current = get().career;
    if (!current) return;
    const next = { ...current, pendingSeasonSummary: null };
    set({ career: next });
    persistCareer(next);
  },
}));
