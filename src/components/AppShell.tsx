import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  FastForward,
  Home,
  Inbox,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Check,
  Loader2,
  AlertCircle,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import {
  MOBILE_BOTTOM_NAV_ITEMS,
  NAV_GROUP_BY_ID,
  NAV_GROUPS,
  NAV_ITEM_BY_ID,
  parseHashToRoute,
  type NavGroupId,
  type NavRouteId,
} from '../navigation/navConfig';
import { formatDate } from '../utils/format';
import { ClubCrest } from './ClubCrest';
import { getClubAssetUrl } from '../utils/assets';

export function AppShell({ children }: { children: ReactNode }) {
  const {
    career,
    activeRoute,
    activeView,
    navigateTo,
    goBack,
    sidebarCollapsed,
    toggleSidebarCollapsed,
    saveStatus,
    setScreen,
    settings,
    updateSettings,
    setGlobalSearchOpen,
    saveCurrentCareer,
    advanceOneWeek,
    busy,
  } = useGameStore();

  const currentItem = NAV_ITEM_BY_ID[activeRoute];
  const currentGroup = NAV_GROUP_BY_ID[currentItem.groupId];

  const [expandedGroups, setExpandedGroups] = useState<Record<NavGroupId, boolean>>({
    home: true,
    squad_dev: true,
    matches: false,
    transfers_nav: false,
    club_mgmt: false,
    world: false,
    system: false,
  });
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  // Sync browser Back/Forward hash navigation
  useEffect(() => {
    const onPopState = () => {
      const parsed = parseHashToRoute(window.location.hash);
      if (parsed) navigateTo(parsed, { fromPopState: true });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [navigateTo]);

  // Auto-expand active category when route changes
  useEffect(() => {
    setExpandedGroups((prev) =>
      prev[currentItem.groupId] ? prev : { ...prev, [currentItem.groupId]: true }
    );
  }, [currentItem.groupId]);

  // Global keyboard shortcuts: '/' for search, 'Space' for advance week when not typing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      if (isTyping) return;
      if (e.key === '/') {
        e.preventDefault();
        setGlobalSearchOpen(true);
      } else if (e.key === ' ' && activeView !== 'match') {
        e.preventDefault();
        advanceOneWeek();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeView, advanceOneWeek, setGlobalSearchOpen]);

  if (!career) return null;
  const userClub = career.clubs.find((c) => c.id === career.userClubId);
  const unreadCount = career.news.filter((n) => !n.read).length;

  const isId = settings.language === 'id';

  const toggleGroup = (groupId: NavGroupId) => {
    if (sidebarCollapsed) {
      navigateTo(NAV_GROUP_BY_ID[groupId].defaultRoute);
      return;
    }
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleRouteSelect = (route: NavRouteId) => {
    navigateTo(route);
    setMobileMoreOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#f4f6f8] dark:bg-[#0b0f14] text-slate-900 dark:text-slate-100 overflow-x-clip">
      {/* Desktop Single Left Sidebar */}
      <aside
        aria-label="Navigasi utama"
        className={`hidden lg:flex shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] sticky top-0 h-screen transition-[width] duration-200 z-30 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[256px]'
        }`}
      >
        {/* Sidebar Header */}
        <div className={`h-14 border-b border-slate-200 dark:border-slate-800 flex items-center shrink-0 ${sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => handleRouteSelect('home.command')}
              className="flex items-center gap-2.5 min-w-0 cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-[var(--font-display)] font-bold text-base shrink-0">
                P
              </span>
              <span className="font-[var(--font-display)] text-xl font-bold tracking-tight truncate">
                PitchCommand
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Categorized Expand/Collapse Navigation */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2 space-y-1">
          {NAV_GROUPS.map((group) => {
            const Icon = group.icon;
            const visibleItems = group.items.filter((i) => !i.hiddenInSidebar);
            const isGroupActive = currentItem.groupId === group.id;
            const isExpanded = expandedGroups[group.id] && !sidebarCollapsed;

            return (
              <div key={group.id} className="relative group/nav">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  title={sidebarCollapsed ? (isId ? group.labelId : group.labelEn) : undefined}
                  aria-expanded={!sidebarCollapsed ? isExpanded : undefined}
                  className={`w-full flex items-center rounded-lg text-[13px] transition-colors cursor-pointer ${
                    sidebarCollapsed ? 'justify-center p-2.5' : 'justify-between px-2.5 py-2'
                  } ${
                    isGroupActive
                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold bg-emerald-500/8'
                      : 'text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-100 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && (
                      <span className="truncate">{isId ? group.labelId : group.labelEn}</span>
                    )}
                  </span>
                  {!sidebarCollapsed && (
                    isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    )
                  )}
                </button>

                {/* Expanded Sub-items */}
                {isExpanded && (
                  <div className="mt-0.5 ml-3 pl-3 border-l border-slate-200 dark:border-slate-800 space-y-0.5">
                    {visibleItems.map((item) => {
                      const active = activeRoute === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleRouteSelect(item.id)}
                          aria-current={active ? 'page' : undefined}
                          className={`w-full flex items-center px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer text-left truncate ${
                            active
                              ? 'bg-emerald-600/14 text-emerald-700 dark:text-emerald-300 font-semibold'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/40 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          <span className="truncate">{isId ? item.labelId : item.labelEn}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Hover Flyout Submenu when Sidebar is Collapsed */}
                {sidebarCollapsed && (
                  <div className="hidden group-hover/nav:block absolute left-full top-0 ml-1 w-52 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2 z-50">
                    <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-100 dark:border-slate-800 mb-1">
                      {isId ? group.labelId : group.labelEn}
                    </div>
                    <div className="space-y-0.5">
                      {visibleItems.map((item) => {
                        const active = activeRoute === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleRouteSelect(item.id)}
                            className={`w-full text-left px-2 py-1.5 rounded-md text-xs cursor-pointer ${
                              active
                                ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {isId ? item.labelId : item.labelEn}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className={`p-3 border-t border-slate-200 dark:border-slate-800 flex items-center shrink-0 ${sidebarCollapsed ? 'justify-center' : 'justify-between'}`}>
          <button
            type="button"
            onClick={() => setScreen('title')}
            title="Kembali ke Menu Utama"
            className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Menu Utama</span>}
          </button>
          {!sidebarCollapsed && (
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">v2026.1</span>
          )}
        </div>
      </aside>

      {/* Mobile "Lainnya" Full Navigation Drawer */}
      {mobileMoreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end">
          <div className="fixed inset-0 bg-black/55" onClick={() => setMobileMoreOpen(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Semua menu navigasi"
            className="relative max-h-[86vh] w-full bg-white dark:bg-[#111720] rounded-t-2xl border-t border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl"
          >
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                {userClub && <ClubCrest crest={userClub.crest} size={28} imageUrl={getClubAssetUrl(career, userClub.canonicalId)} />}
                <div>
                  <div className="text-sm font-bold leading-tight">{userClub?.name}</div>
                  <div className="text-[11px] text-slate-500">{career.manager.name} · S{career.season} W{career.currentWeek}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Tutup menu lainnya"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Mobile Actions Row */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleRouteSelect('home.inbox')}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Inbox className="w-3.5 h-3.5" />
                <span>Inbox{unreadCount > 0 ? ` (${unreadCount})` : ''}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
                }}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {settings.theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{settings.theme === 'dark' ? 'Terang' : 'Gelap'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setScreen('title');
                }}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Menu</span>
              </button>
            </div>

            {/* All 7 Categories & Subpages */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
              {NAV_GROUPS.map((group) => {
                const Icon = group.icon;
                const visibleItems = group.items.filter((i) => !i.hiddenInSidebar);
                return (
                  <div key={group.id} className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <Icon className="w-3.5 h-3.5" />
                      <span>{isId ? group.labelId : group.labelEn}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {visibleItems.map((item) => {
                        const active = activeRoute === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleRouteSelect(item.id)}
                            className={`px-3 py-2 rounded-lg text-xs text-left truncate border cursor-pointer ${
                              active
                                ? 'bg-emerald-600/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-semibold'
                                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            {isId ? item.labelId : item.labelEn}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-20 h-14 px-3 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 flex items-center justify-between gap-2 sm:gap-4" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          {/* Left: Club Identity + Season/Date/Week */}
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => handleRouteSelect('home.summary')}
              className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
              title="Ringkasan Klub"
            >
              {userClub && <ClubCrest crest={userClub.crest} size={30} imageUrl={getClubAssetUrl(career, userClub.canonicalId)} />}
              <div className="min-w-0 text-left">
                <div className="text-xs sm:text-sm font-semibold truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                  {userClub?.name}
                </div>
                <div className="text-[10px] sm:text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums truncate">
                  S{career.season}<span className="hidden sm:inline"> · {formatDate(career.currentDate, settings.language)}</span> · W{career.currentWeek}
                </div>
              </div>
            </button>
          </div>

          {/* Right: Inbox + Search + Save Status + Theme + Lanjut */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Inbox & Media Trigger */}
            <button
              type="button"
              onClick={() => handleRouteSelect('home.inbox')}
              aria-label={`Inbox dan notifikasi (${unreadCount} belum dibaca)`}
              title="Inbox & Media"
              className={`relative p-2 rounded-lg transition-colors cursor-pointer ${
                activeRoute === 'home.inbox'
                  ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Inbox className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {/* Global Search (shortcut '/') */}
            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              aria-label="Pencarian global (/)"
              title="Pencarian global (tekan /)"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <Search className="w-4 h-4" />
              <span className="hidden xl:inline text-[11px] font-mono text-slate-400 border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 rounded leading-none">
                /
              </span>
            </button>

            {/* Live Save Status Indicator (clickable to save now) */}
            <button
              type="button"
              onClick={() => saveCurrentCareer(false)}
              aria-label="Status penyimpanan karier — klik untuk simpan manual"
              title="Klik untuk menyimpan karier secara manual (IndexedDB)"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {saveStatus === 'saving' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
                  <span className="hidden md:inline text-slate-500">Menyimpan...</span>
                </>
              ) : saveStatus === 'error' ? (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                  <span className="hidden md:inline text-rose-500">Gagal</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="hidden md:inline text-slate-600 dark:text-slate-400">Tersimpan</span>
                </>
              )}
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              aria-label="Ganti tema terang/gelap"
              title={settings.theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
              className="hidden sm:inline-flex p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Primary Advance Button */}
            <button
              type="button"
              disabled={busy}
              onClick={advanceOneWeek}
              className="px-3 sm:px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FastForward className="w-3.5 h-3.5 shrink-0" />
              <span>{busy ? 'Proses...' : 'Lanjut'}</span>
            </button>
          </div>
        </header>

        {/* Contextual Breadcrumb & Back Bar (shown on nested pages) */}
        {activeRoute !== 'home.command' && (
          <div className="px-4 sm:px-6 pt-3.5 pb-0 max-w-[1440px] w-full mx-auto flex items-center justify-between gap-3">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs min-w-0">
              <button
                type="button"
                onClick={goBack}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Kembali</span>
              </button>
              <span className="text-slate-400 truncate">
                {isId ? currentGroup.labelId : currentGroup.labelEn}
              </span>
              <span className="text-slate-400" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {isId ? currentItem.labelId : currentItem.labelEn}
              </span>
            </nav>
          </div>
        )}

        {/* Scrollable Workspace */}
        <main className="flex-1 p-4 sm:p-6 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Navigation (exactly 5 items, hidden on desktop) */}
        <nav
          aria-label="Navigasi bawah mobile"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[calc(64px+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-white dark:bg-[#111720] border-t border-slate-200 dark:border-slate-800 grid grid-cols-5"
        >
          {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.id === 'lainnya'
                ? mobileMoreOpen || (item.matchGroups?.includes(currentItem.groupId) ?? false)
                : !mobileMoreOpen && (item.matchGroups?.includes(currentItem.groupId) ?? false);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'lainnya') {
                    setMobileMoreOpen((v) => !v);
                  } else if (item.route) {
                    handleRouteSelect(item.route);
                  }
                }}
                aria-current={active && item.id !== 'lainnya' ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] cursor-pointer px-1 ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full">
                  {isId && item.labelId === 'Pertandingan' ? (
                    <>
                      <span className="sm:hidden">Laga</span>
                      <span className="hidden sm:inline">{item.labelId}</span>
                    </>
                  ) : (
                    isId ? item.labelId : item.labelEn
                  )}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
