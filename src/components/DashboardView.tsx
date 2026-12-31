import { useMemo, useState } from 'react';
import { Calendar, Eye, EyeOff, Play, SlidersHorizontal, ArrowRight, Download } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { computeStandings } from '../engine/competitionEngine';
import { calculateWeeklyStaffWages, calculateWeeklyWageBill } from '../engine/financeEngine';
import { getClubContractAlerts } from '../engine/contractEngine';
import { exportCareerToGzipBytes, triggerDownloadBytes } from '../db/saveManager';
import { formatDate, formatMoney, overallFromCa } from '../utils/format';
import { ClubCrest } from './ClubCrest';
import { ClubBadge } from './ClubBadge';
import { getClubAssetUrl } from '../utils/assets';

const WIDGET_META = [
  { id: 'next_match', label: 'Pertandingan Berikutnya' },
  { id: 'actions', label: 'Keputusan Mendesak' },
  { id: 'club_health', label: 'Ringkasan Kondisi Klub' },
  { id: 'news_feed', label: 'Berita & Aktivitas' },
  { id: 'league_mini', label: 'Klasemen Mini' },
  { id: 'calendar', label: 'Jadwal & Pintasan' },
  { id: 'finance_snap', label: 'Aktivitas Terbaru' },
];

export function DashboardView() {
  const {
    career,
    settings,
    activeRoute,
    navigateTo,
    updateSettings,
    setActiveFixtureId,
    setSelectedPlayerId,
    clearBackupReminder,
    showToast,
  } = useGameStore();
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const data = useMemo(() => {
    if (!career) return null;
    const club = career.clubs.find((c) => c.id === career.userClubId);
    const league = career.leagues.find((l) => l.id === career.userLeagueId);
    if (!club || !league) return null;
    const squad = career.players.filter((p) => p.clubId === club.id && !p.isYouth);
    const standings = computeStandings(league, career.clubs, career.fixtures, career.season);
    const position = Math.max(1, standings.findIndex((r) => r.clubId === club.id) + 1);
    const nextMatch = career.fixtures
      .filter((f) => !f.played && (f.homeClubId === club.id || f.awayClubId === club.id))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    const lastMatch = career.fixtures
      .filter((f) => f.played && (f.homeClubId === club.id || f.awayClubId === club.id))
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const upcoming = career.fixtures
      .filter((f) => !f.played && (f.homeClubId === club.id || f.awayClubId === club.id))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 6);
    const weeklyWages = calculateWeeklyWageBill(career.players, club.id);
    const weeklyStaffWages = calculateWeeklyStaffWages(career.staff, club.id);
    const isOverWageBudget = weeklyWages + weeklyStaffWages > club.wageBudget;
    const contractAlertCount = getClubContractAlerts(career, club.id).length;
    const avgMorale = Math.round(squad.reduce((s, p) => s + p.morale, 0) / Math.max(1, squad.length));
    const avgFitness = Math.round(squad.reduce((s, p) => s + p.fitness, 0) / Math.max(1, squad.length));
    const injured = squad.filter((p) => p.injury).length;
    const suspended = squad.filter((p) => p.suspendedMatches > 0).length;
    const urgentActions = career.news.filter((n) => n.actionRequired && !n.resolved);
    const keyPlayers = squad.slice().sort((a, b) => b.currentAbility - a.currentAbility).slice(0, 5);

    return {
      club,
      league,
      squad,
      standings,
      position,
      nextMatch,
      lastMatch,
      upcoming,
      weeklyWages,
      weeklyStaffWages,
      isOverWageBudget,
      contractAlertCount,
      avgMorale,
      avgFitness,
      injured,
      suspended,
      urgentActions,
      keyPlayers,
    };
  }, [career]);

  if (!career || !data) return null;
  const hidden = new Set(settings.dashboardHiddenWidgets);
  const toggleWidget = (id: string) => {
    const next = hidden.has(id)
      ? settings.dashboardHiddenWidgets.filter((x) => x !== id)
      : [...settings.dashboardHiddenWidgets, id];
    updateSettings({ dashboardHiddenWidgets: next });
  };

  const handleBackupDownload = () => {
    const bytes = exportCareerToGzipBytes(career);
    triggerDownloadBytes(bytes, `pitchcommand-s${career.season}-${career.userClubId}.json.gz`);
    clearBackupReminder();
    showToast('Backup .json.gz berhasil diunduh.', 'success');
  };

  const oppClub = data.nextMatch
    ? career.clubs.find((c) => c.id === (data.nextMatch!.homeClubId === data.club.id ? data.nextMatch!.awayClubId : data.nextMatch!.homeClubId))
    : undefined;

  const statusText = ({ healthy: 'Sehat', tight: 'Ketat', debt: 'Defisit', insolvent: 'Krisis', bankrupt: 'Bangkrut' } as Record<string, string>)[data.club.financialStatus] ?? data.club.financialStatus;

  // Subpage: Ringkasan Klub
  if (activeRoute === 'home.summary') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <ClubCrest crest={data.club.crest} size={48} imageUrl={getClubAssetUrl(career, data.club.canonicalId)} />
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Ringkasan Klub — {data.club.name}</h1>
              <p className="text-xs text-slate-500">
                {data.club.city}, {data.club.country} · Berdiri {data.club.founded} · {data.club.stadiumName} ({data.club.stadiumCapacity.toLocaleString('id-ID')} kursi)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('club.board')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Buka Dewan Direksi
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
            <div className="text-xs text-slate-500">Peringkat Liga</div>
            <div className="font-mono text-2xl font-bold tabular-nums mt-1">#{data.position}</div>
            <div className="text-xs text-slate-500 mt-1">{data.league.name}</div>
          </div>
          <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
            <div className="text-xs text-slate-500">Kepercayaan Dewan</div>
            <div className="font-mono text-2xl font-bold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">{data.club.boardConfidence}/100</div>
            <div className="text-xs text-slate-500 mt-1">Suporter: {data.club.supporterMood}%</div>
          </div>
          <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
            <div className="text-xs text-slate-500">Saldo Kas</div>
            <div className="font-mono text-2xl font-bold tabular-nums mt-1">{formatMoney(data.club.balance, settings.currency)}</div>
            <div className="text-xs text-slate-500 mt-1">Status: {statusText}</div>
          </div>
          <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
            <div className="text-xs text-slate-500">Reputasi Klub</div>
            <div className="font-mono text-2xl font-bold tabular-nums mt-1">{data.club.reputation}</div>
            <div className="text-xs text-slate-500 mt-1">Fans: {data.club.fanBase.toLocaleString('id-ID')}</div>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <section className="p-5 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Pemain Kunci</h2>
              <button type="button" onClick={() => navigateTo('squad.profile')} className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
                Semua Profil
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.keyPlayers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlayerId(p.id)}
                  className="w-full py-2.5 flex items-center justify-between hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                >
                  <span><span className="font-mono text-slate-400 mr-2">{p.primaryPosition}</span><span className="font-semibold">{p.name}</span></span>
                  <span className="font-mono font-bold tabular-nums">OVR {overallFromCa(p.currentAbility)}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="p-5 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
            <h2 className="text-sm font-semibold">Target Musim Ini</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.club.boardObjectives.map((obj) => (
                <div key={obj.id} className="py-2.5 flex items-center justify-between gap-2">
                  <span>{obj.title}</span>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {({ on_track: 'Sesuai Target', achieved: 'Tercapai', at_risk: 'Berisiko', failed: 'Gagal' } as Record<string, string>)[obj.status] ?? obj.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // Subpage: Agenda
  if (activeRoute === 'home.agenda') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Agenda & Tenggat</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Daftar pertandingan mendatang dan keputusan mendesak yang perlu Anda tindak lanjuti.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Keputusan Mendesak</h2>
              <span className="text-xs font-mono text-slate-500">{data.urgentActions.length}</span>
            </div>
            {data.urgentActions.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">Tidak ada keputusan mendesak saat ini.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.urgentActions.map((item) => (
                  <div key={item.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{item.title}</div>
                      <div className="text-xs text-slate-500">{item.sender} · {formatDate(item.date, settings.language)}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('home.inbox')}
                      className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                    >
                      Buka
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-6 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Jadwal Pertandingan Mendatang</h2>
              <button type="button" onClick={() => navigateTo('match.fixtures')} className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
                Semua Jadwal
              </button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {data.upcoming.map((fx) => {
                const isHome = fx.homeClubId === data.club.id;
                return (
                  <div key={fx.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-2.5">
                      <ClubBadge
                        career={career}
                        clubId={isHome ? fx.awayClubId : fx.homeClubId}
                        clubName={isHome ? fx.awayName : fx.homeName}
                        size={26}
                        hideName
                      />
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{isHome ? `vs ${fx.awayName}` : `@ ${fx.homeName}`}</div>
                        <div className="text-slate-500">{fx.competitionName} · {formatDate(fx.date, settings.language)}</div>
                      </div>
                    </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFixtureId(fx.id);
                      navigateTo('match.center');
                    }}
                    className="px-3 py-1.5 rounded-md bg-emerald-600/12 text-emerald-700 dark:text-emerald-300 font-medium cursor-pointer shrink-0"
                  >
                    Persiapan
                  </button>
                </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // Primary View: Command Center (strictly ordered per Section 7)
  return (
    <div className="space-y-6">
      {/* Backup reminder at end of season */}
      {career.backupReminderDue && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <span className="font-semibold text-amber-700 dark:text-amber-300">Pengingat Backup Akhir Musim:</span>{' '}
            <span className="text-slate-700 dark:text-slate-300">Ekspor save karier Anda ke file <span className="font-mono">.json.gz</span> agar riwayat musim tetap aman.</span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleBackupDownload} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white inline-flex items-center gap-1.5 cursor-pointer">
              <Download className="w-3.5 h-3.5" />
              Unduh Backup
            </button>
            <button type="button" onClick={clearBackupReminder} className="px-3 py-1.5 text-xs border border-amber-500/40 rounded-lg cursor-pointer">
              Nanti
            </button>
          </div>
        </div>
      )}

      {/* 1. Header Karier */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <ClubCrest crest={data.club.crest} size={46} imageUrl={getClubAssetUrl(career, data.club.canonicalId)} />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Command Center</h1>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {data.club.name} · Musim {career.season}/{career.season + 1} · {data.league.name} · Peringkat <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">#{data.position}</span> · Kepercayaan Dewan <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">{data.club.boardConfidence}/100</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCustomizeOpen((v) => !v)}
          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] hover:bg-slate-50 dark:hover:bg-slate-800/60 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Atur Widget
        </button>
      </div>

      {customizeOpen && (
        <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs font-medium text-slate-500 mb-3">Tampilkan atau sembunyikan panel Command Center:</div>
          <div className="flex flex-wrap gap-2">
            {WIDGET_META.map((w) => {
              const isHidden = hidden.has(w.id);
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => toggleWidget(w.id)}
                  className={`px-3 py-1.5 text-xs rounded-md border inline-flex items-center gap-1.5 cursor-pointer ${
                    isHidden
                      ? 'border-slate-200 dark:border-slate-800 text-slate-400'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium'
                  }`}
                >
                  {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Akses Cepat */}
      <section aria-label="Akses Cepat" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {([
          { label: 'Skuad', sub: `${data.squad.length} pemain`, route: 'squad.main' as const },
          { label: 'Taktik', sub: career.tactics.find((t) => t.id === career.activeTacticId)?.formation ?? 'Formasi', route: 'squad.tactics' as const },
          { label: 'Transfer', sub: `${career.shortlistIds.length} shortlist`, route: 'transfer.market' as const },
          { label: 'Latihan', sub: `${data.avgFitness}% fit`, route: 'squad.training' as const },
        ]).map((q) => (
          <button
            key={q.route}
            type="button"
            onClick={() => navigateTo(q.route)}
            className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 hover:bg-emerald-500/5 text-left transition-colors cursor-pointer flex items-center justify-between gap-2"
          >
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{q.label}</div>
              <div className="text-[11px] text-slate-500">{q.sub}</div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </button>
        ))}
      </section>

      {/* 2. Pertandingan Berikutnya */}
      {!hidden.has('next_match') && (
        <section className="p-5 sm:p-6 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-sm font-semibold">Pertandingan Berikutnya</h2>
              {data.nextMatch && (
                <div className="text-xs text-slate-500 mt-0.5">
                  {data.nextMatch.competitionName} · {formatDate(data.nextMatch.date, settings.language)} · {data.nextMatch.isDerby ? 'DERBY' : `Pekan ${data.nextMatch.matchday}`}
                </div>
              )}
            </div>
            {data.nextMatch && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateTo('squad.tactics')}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Atur Taktik
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveFixtureId(data.nextMatch!.id);
                    navigateTo('match.center');
                  }}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Match Center
                </button>
              </div>
            )}
          </div>

          {data.nextMatch ? (
            <div className="flex items-center justify-between gap-2 sm:gap-4 py-4 px-3 sm:px-4 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800">
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 min-w-0 flex-1 text-center sm:text-left">
                {data.nextMatch.homeClubId === data.club.id ? (
                  <ClubCrest crest={data.club.crest} size={42} imageUrl={getClubAssetUrl(career, data.club.canonicalId)} />
                ) : oppClub ? (
                  <ClubCrest crest={oppClub.crest} size={42} imageUrl={getClubAssetUrl(career, oppClub.canonicalId)} />
                ) : null}
                <div className="min-w-0 w-full">
                  <div className="text-xs sm:text-base font-bold leading-snug line-clamp-2 sm:truncate">{data.nextMatch.homeName}</div>
                  <div className="text-[11px] sm:text-xs text-slate-500">Kandang</div>
                </div>
              </div>
              <div className="text-center shrink-0 px-1 sm:px-2">
                <div className="font-[var(--font-display)] text-lg sm:text-2xl font-bold text-slate-400">VS</div>
              </div>
              <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 sm:gap-3 min-w-0 flex-1 text-center sm:text-right">
                <div className="min-w-0 w-full">
                  <div className="text-xs sm:text-base font-bold leading-snug line-clamp-2 sm:truncate">{data.nextMatch.awayName}</div>
                  <div className="text-[11px] sm:text-xs text-slate-500">Tandang</div>
                </div>
                {data.nextMatch.awayClubId === data.club.id ? (
                  <ClubCrest crest={data.club.crest} size={42} imageUrl={getClubAssetUrl(career, data.club.canonicalId)} />
                ) : oppClub ? (
                  <ClubCrest crest={oppClub.crest} size={42} imageUrl={getClubAssetUrl(career, oppClub.canonicalId)} />
                ) : null}
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-500 py-4">Tidak ada laga tersisa musim ini. Tekan Lanjut untuk tutup musim.</div>
          )}

          {data.lastMatch && (
            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span className="inline-flex flex-wrap items-center gap-1.5 min-w-0">
                <span>Hasil terakhir:</span>
                <ClubBadge career={career} clubId={data.lastMatch.homeClubId} clubName={data.lastMatch.homeName} size={18} textClassName="font-medium text-slate-800 dark:text-slate-200" />
                <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                  {data.lastMatch.homeScore}–{data.lastMatch.awayScore}
                </span>
                <ClubBadge career={career} clubId={data.lastMatch.awayClubId} clubName={data.lastMatch.awayName} size={18} reverse textClassName="font-medium text-slate-800 dark:text-slate-200" />
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveFixtureId(data.lastMatch!.id);
                  navigateTo('match.analysis');
                }}
                className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Lihat Analisis
              </button>
            </div>
          )}
        </section>
      )}

      {/* 3. Keputusan Mendesak */}
      {!hidden.has('actions') && (
        <section className="bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Keputusan Mendesak</h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">{data.urgentActions.length}</span>
          </div>
          {data.urgentActions.length === 0 ? (
            <div className="p-5 text-sm text-slate-500">Semua keputusan penting sudah ditangani.</div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.urgentActions.slice(0, 4).map((item) => (
                <div key={item.id} className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{item.title}</div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">{item.sender} · {formatDate(item.date, settings.language)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('home.inbox')}
                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                  >
                    Tindak
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Ringkasan Kondisi Klub */}
      {!hidden.has('club_health') && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => navigateTo('club.finance')}
            className="p-4 text-left bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 rounded-xl transition-colors cursor-pointer"
          >
            <div className="text-xs text-slate-500">Saldo Klub</div>
            <div className={`font-mono text-xl font-semibold tabular-nums mt-1 ${data.club.balance < 0 ? 'text-rose-500' : ''}`}>
              {formatMoney(data.club.balance, settings.currency)}
            </div>
            <div className="text-xs text-slate-500 mt-1">Status: {statusText}</div>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('club.wages')}
            className={`p-4 text-left bg-white dark:bg-[#111720] border rounded-xl transition-colors cursor-pointer ${
              data.isOverWageBudget ? 'border-rose-500/50 hover:border-rose-500' : 'border-slate-200 dark:border-slate-800 hover:border-emerald-500/40'
            }`}
          >
            <div className="text-xs text-slate-500">Gaji & Kontrak</div>
            <div className={`font-mono text-xl font-semibold tabular-nums mt-1 ${data.isOverWageBudget ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {formatMoney(data.weeklyWages + data.weeklyStaffWages, settings.currency)}/mgg
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {data.isOverWageBudget
                ? 'Melewati anggaran gaji!'
                : data.contractAlertCount > 0
                ? `${data.contractAlertCount} peringatan kontrak`
                : 'Anggaran aman'}
            </div>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('squad.training')}
            className="p-4 text-left bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 rounded-xl transition-colors cursor-pointer"
          >
            <div className="text-xs text-slate-500">Kebugaran & Moral</div>
            <div className="font-mono text-xl font-semibold tabular-nums mt-1">{data.avgFitness}% · {data.avgMorale}%</div>
            <div className="text-xs text-slate-500 mt-1">{data.injured} cedera · {data.suspended} suspensi</div>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('club.board')}
            className="p-4 text-left bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 rounded-xl transition-colors cursor-pointer"
          >
            <div className="text-xs text-slate-500">Target Dewan</div>
            <div className="text-[13px] font-semibold mt-1.5 leading-snug line-clamp-2">
              {data.club.boardObjectives[0]?.title ?? 'Stabil di liga'}
            </div>
            <div className="text-xs text-slate-500 mt-1">Suporter: {data.club.supporterMood}%</div>
          </button>
        </div>
      )}

      {/* 5. Berita dan Aktivitas */}
      <div className="grid lg:grid-cols-12 gap-6">
        {!hidden.has('news_feed') && (
          <section className="lg:col-span-8 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Berita Klub & Dunia</h2>
              <button type="button" onClick={() => navigateTo('home.inbox')} className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
                Buka Inbox
              </button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {career.news.slice(0, 5).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => navigateTo('home.inbox')}
                  className="w-full px-5 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm ${!n.read ? 'font-semibold' : 'font-medium text-slate-700 dark:text-slate-300'}`}>{n.title}</span>
                    <span className="text-xs font-mono text-slate-400 shrink-0">{formatDate(n.date, settings.language)}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-1">{n.body}</p>
                </button>
              ))}
            </div>
          </section>
        )}

        {!hidden.has('finance_snap') && (
          <section className="lg:col-span-4 p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Aktivitas Terbaru</h2>
              <button type="button" onClick={() => navigateTo('club.finance')} className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
                Keuangan
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
              {career.activityLog.slice(0, 6).map((log, i) => (
                <div key={i} className="leading-snug py-1 border-b border-slate-100 dark:border-slate-800/60 last:border-0">
                  <span className="font-mono text-slate-400 mr-1.5">{log.date.slice(5)}</span>
                  {log.text}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* 6. Klasemen dan Jadwal */}
      <div className="grid lg:grid-cols-12 gap-6">
        {!hidden.has('league_mini') && (
          <section className="lg:col-span-7 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold truncate">{data.league.name}</h2>
              <button type="button" onClick={() => navigateTo('match.standings')} className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap">
                Klasemen Lengkap
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 pl-4 pr-1 text-left font-medium">#</th>
                    <th className="py-2 px-1 text-left font-medium">Klub</th>
                    <th className="py-2 px-1 text-right font-medium">M</th>
                    <th className="py-2 px-1 text-right font-medium">SG</th>
                    <th className="py-2 pl-1 pr-4 text-right font-medium">Poin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {data.standings.slice(0, 8).map((row, idx) => {
                    const isMe = row.clubId === data.club.id;
                    return (
                      <tr key={row.clubId} className={isMe ? 'bg-emerald-500/8 font-semibold' : ''}>
                        <td className="py-2 pl-4 pr-1 font-mono tabular-nums text-slate-500">{idx + 1}</td>
                        <td className="py-2 px-1 max-w-[200px]">
                          <ClubBadge career={career} clubId={row.clubId} clubName={row.clubName} size={18} />
                        </td>
                        <td className="py-2 px-1 text-right font-mono tabular-nums">{row.played}</td>
                        <td className="py-2 px-1 text-right font-mono tabular-nums">{row.goalDiff >= 0 ? `+${row.goalDiff}` : row.goalDiff}</td>
                        <td className="py-2 pl-1 pr-4 text-right font-mono tabular-nums font-semibold">{row.points}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {!hidden.has('calendar') && (
          <section className="lg:col-span-5 p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Calendar className="w-4 h-4 text-emerald-500" />
                Jadwal Terdekat
              </div>
              <button type="button" onClick={() => navigateTo('home.agenda')} className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
                Agenda
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {data.upcoming.slice(0, 5).map((fx) => {
                const isHome = fx.homeClubId === data.club.id;
                return (
                  <div key={fx.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800/70 last:border-0">
                    <ClubBadge
                      career={career}
                      clubId={isHome ? fx.awayClubId : fx.homeClubId}
                      clubName={isHome ? fx.awayName : fx.homeName}
                      showPrefix={isHome ? 'vs' : '@'}
                      size={18}
                      textClassName="font-medium"
                    />
                    <span className="font-mono text-slate-500 shrink-0">{formatDate(fx.date, settings.language)}</span>
                  </div>
                );
              })}
            </div>
            <div className="pt-2 flex flex-wrap gap-2">
              {[
                { label: 'Skuad', route: 'squad.main' as const },
                { label: 'Taktik', route: 'squad.tactics' as const },
                { label: 'Transfer', route: 'transfer.market' as const },
                { label: 'Latihan', route: 'squad.training' as const },
              ].map((sc) => (
                <button
                  key={sc.route}
                  type="button"
                  onClick={() => navigateTo(sc.route)}
                  className="px-2.5 py-1 text-xs rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
