import { useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Pause, Play, Eye, ZoomIn, Zap } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { computeTeamStatsFromEvents, simulateMatch } from '../engine/matchEngine';
import { isKnockoutFixture } from '../engine/competitionEngine';
import { MatchCanvas2D } from './MatchCanvas2D';
import { MatchAnalyticsCharts } from './MatchAnalyticsCharts';
import { ClubCrest } from './ClubCrest';
import { playSfx } from '../utils/audio';
import { formatDate, ratingTone } from '../utils/format';
import type { MatchFixture, MatchKeyframe } from '../engine/types';
import { getClubAssetUrl } from '../utils/assets';

type ViewMode = 'full' | 'extended' | 'key' | 'commentary';

const DETAIL_DEFAULTS: Record<'full' | 'balanced' | 'fast', { speed: 0 | 1 | 2 | 4; viewMode: ViewMode }> = {
  full: { speed: 1, viewMode: 'full' },
  balanced: { speed: 2, viewMode: 'extended' },
  fast: { speed: 4, viewMode: 'key' },
};

export function MatchCenterView() {
  const {
    career,
    settings,
    activeFixtureId,
    setActiveFixtureId,
    activeRoute,
    playInstantMatch,
    commitLiveMatchResult,
    setActiveView,
  } = useGameStore();

  const detailDefaults = DETAIL_DEFAULTS[settings.simDetail] ?? DETAIL_DEFAULTS.balanced;
  const [mode, setMode] = useState<'pre' | 'live' | 'replay' | 'report'>('pre');
  const [speed, setSpeed] = useState<0 | 1 | 2 | 4>(detailDefaults.speed);
  const [viewMode, setViewMode] = useState<ViewMode>(detailDefaults.viewMode);
  const [showShape, setShowShape] = useState(true);
  const [zoomFollowBall, setZoomFollowBall] = useState(false);
  const [teamTalkBonus, setTeamTalkBonus] = useState(0.03);
  const [liveSim, setLiveSim] = useState<ReturnType<typeof simulateMatch> | null>(null);
  const [displayMinute, setDisplayMinute] = useState(0);
  const [liveDecisionOpen, setLiveDecisionOpen] = useState<'sub' | 'talk' | 'tactic' | null>(null);
  const [liveSubOut, setLiveSubOut] = useState('');
  const [liveSubIn, setLiveSubIn] = useState('');
  const [liveSubstitutions, setLiveSubstitutions] = useState<Array<{
    side: 'home' | 'away';
    minute: number;
    outPlayerId: string;
    inPlayerId: string;
  }>>([]);
  const [liveTacticId, setLiveTacticId] = useState('');
  const [liveTeamTalk, setLiveTeamTalk] = useState(teamTalkBonus);

  const frameFloatRef = useRef(0);
  const lastGoalRef = useRef(0);

  const fixture: MatchFixture | undefined = useMemo(() => {
    if (!career) return undefined;
    if (activeRoute === 'match.analysis') {
      if (activeFixtureId) {
        const picked = career.fixtures.find((f) => f.id === activeFixtureId && f.played);
        if (picked) return picked;
      }
      return career.fixtures
        .filter((f) => f.played && (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId))
        .sort((a, b) => b.date.localeCompare(a.date))[0];
    }
    if (activeFixtureId) {
      const found = career.fixtures.find((f) => f.id === activeFixtureId);
      if (found) return found;
    }
    return (
      career.fixtures.find((f) => !f.played && (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId)) ??
      career.fixtures.filter((f) => f.played && (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId)).sort((a, b) => b.date.localeCompare(a.date))[0]
    );
  }, [career, activeFixtureId, activeRoute]);

  useEffect(() => {
    if (!fixture) return;
    if (activeRoute === 'match.analysis' && fixture.played) {
      setMode('report');
    } else if (fixture.played && mode === 'pre') {
      setMode('report');
    } else if (!fixture.played && mode === 'report') {
      setMode('pre');
    }
  }, [fixture?.id, fixture?.played, activeRoute]);

  // Playback loop advancing frameFloatRef smoothly for live and replay modes
  useEffect(() => {
    if ((mode !== 'live' && mode !== 'replay') || !fixture) return;
    const sim = mode === 'live' ? liveSim : null;
    const keyframes = mode === 'live' ? sim?.keyframes : fixture.keyframes;
    const events = mode === 'live' ? sim?.events : fixture.events;
    if (!keyframes || keyframes.length === 0) return;
    const kfCount = keyframes.length;
    const evList = events ?? [];

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (speed > 0) {
        // ~1x plays full match in ~45s; 4x in ~11s
        const baseFramesPerSec = kfCount / 45;
        frameFloatRef.current = Math.min(kfCount - 1, frameFloatRef.current + dt * baseFramesPerSec * speed);
        const idx = Math.floor(frameFloatRef.current);
        const kf = keyframes[idx];
        if (kf && kf.minute !== displayMinute) {
          setDisplayMinute(kf.minute);
          const gCount = evList.filter((e) => e.minute <= kf.minute && (e.type === 'goal' || e.type === 'penalty_scored')).length;
          if (gCount > lastGoalRef.current) {
            lastGoalRef.current = gCount;
            playSfx('goal', settings.audioEnabled);
          }
        }
        if (frameFloatRef.current >= kfCount - 1) {
          if (mode === 'live' && sim) {
            commitLiveMatchResult(fixture.id, sim).then(() => {
              playSfx('whistle', settings.audioEnabled);
              setMode('report');
            });
          }
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mode, liveSim, speed, fixture, displayMinute, commitLiveMatchResult, settings.audioEnabled]);

  useEffect(() => {
    if (mode !== 'live') return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === 'Escape') {
        setLiveDecisionOpen(null);
      } else if (event.key === ' ') {
        event.preventDefault();
        setSpeed((current) => current === 0 ? 2 : 0);
      } else if (event.key.toLowerCase() === 's') {
        setLiveDecisionOpen((current) => current === 'sub' ? null : 'sub');
      } else if (event.key.toLowerCase() === 't') {
        setLiveDecisionOpen((current) => current === 'talk' ? null : 'talk');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode]);

  if (!career || !fixture) {
    return (
      <div className="p-8 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl text-center space-y-3">
        <div className="text-base font-bold">
          {activeRoute === 'match.analysis' ? 'Belum Ada Analisis Pertandingan' : 'Tidak Ada Pertandingan Tersedia'}
        </div>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          {activeRoute === 'match.analysis'
            ? 'Mainkan pertandingan pertama Anda melalui Match Center untuk melihat Shot Map, linimasa xG, Passing Network, Heatmap, dan rating pemain.'
            : 'Tidak ada pertandingan yang tersedia saat ini.'}
        </p>
        <div className="flex items-center justify-center gap-2 pt-1">
          <button type="button" onClick={() => setActiveView('match')} className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white cursor-pointer">
            Buka Match Center
          </button>
          <button type="button" onClick={() => setActiveView('dashboard')} className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">
            Kembali ke Beranda
          </button>
        </div>
      </div>
    );
  }

  const homeClub = career.clubs.find((c) => c.id === fixture.homeClubId)!;
  const awayClub = career.clubs.find((c) => c.id === fixture.awayClubId)!;
  const activeTac = career.tactics.find((t) => t.id === career.activeTacticId);
  const userClub = career.clubs.find((c) => c.id === career.userClubId);
  const userSide = userClub?.id === homeClub.id ? 'home' : userClub?.id === awayClub.id ? 'away' : null;
  const userTactic = career.tactics.find((t) => t.id === liveTacticId) ?? activeTac;
  const startingIds = new Set((userTactic?.slots ?? []).slice(0, 11).map((slot) => slot.playerId).filter(Boolean));
  const userPlayers = career.players.filter((p) => p.clubId === career.userClubId);
  const liveStartingPlayers = userPlayers.filter((p) => startingIds.has(p.id));
  const liveBenchPlayers = userPlayers.filter((p) => !startingIds.has(p.id) && !p.injury);

  const startLiveMatch = () => {
    const hPlayers = career.players.filter((p) => p.clubId === homeClub.id);
    const aPlayers = career.players.filter((p) => p.clubId === awayClub.id);
    const out = simulateMatch({
      fixture,
      homeClub,
      awayClub,
      homePlayers: hPlayers,
      awayPlayers: aPlayers,
      homeTactic: homeClub.id === career.userClubId ? activeTac : undefined,
      awayTactic: awayClub.id === career.userClubId ? activeTac : undefined,
      generateKeyframes: true,
      teamTalkBonusHome: homeClub.id === career.userClubId ? teamTalkBonus : 0,
      teamTalkBonusAway: awayClub.id === career.userClubId ? teamTalkBonus : 0,
      knockout: isKnockoutFixture(fixture),
    });
    frameFloatRef.current = 0;
    lastGoalRef.current = 0;
    setDisplayMinute(1);
    setSpeed(detailDefaults.speed);
    setLiveDecisionOpen(null);
    setLiveSubstitutions([]);
    setLiveSubOut('');
    setLiveSubIn('');
    setLiveTacticId(career.activeTacticId);
    setLiveTeamTalk(teamTalkBonus);
    setLiveSim(out);
    setMode('live');
    playSfx('whistle', settings.audioEnabled);
  };

  const startReplay = () => {
    if (!fixture.keyframes?.length) return;
    frameFloatRef.current = 0;
    lastGoalRef.current = 0;
    setDisplayMinute(1);
    setSpeed(detailDefaults.speed === 0 ? 2 : detailDefaults.speed);
    setMode('replay');
  };

  const handleInstant = async () => {
    const played = await playInstantMatch(fixture.id, teamTalkBonus);
    if (played) {
      setActiveFixtureId(played.id);
      setMode('report');
    }
  };

  const finishLiveImmediately = async () => {
    if (!liveSim) return;
    await commitLiveMatchResult(fixture.id, liveSim);
    setMode('report');
  };

  const isTimelineMode = (mode === 'live' && !!liveSim) || (mode === 'replay' && !!fixture.keyframes?.length && !!fixture.events?.length);
  const timelineEvents = mode === 'live' && liveSim ? liveSim.events : mode === 'replay' ? fixture.events ?? [] : [];
  const timelineReport = mode === 'live' && liveSim ? liveSim.report : fixture.report;

  const activeEvents = isTimelineMode
    ? timelineEvents.filter((e) => e.minute <= displayMinute && (viewMode === 'full' || viewMode === 'commentary' || (viewMode === 'extended' ? e.isExtendedHighlight : e.isKeyHighlight)))
    : fixture.events ?? [];

  const liveHomeScore = isTimelineMode
    ? timelineEvents.filter((e) => e.minute <= displayMinute && e.team === 'home' && (e.type === 'goal' || e.type === 'penalty_scored')).length
    : fixture.homeScore ?? 0;
  const liveAwayScore = isTimelineMode
    ? timelineEvents.filter((e) => e.minute <= displayMinute && e.team === 'away' && (e.type === 'goal' || e.type === 'penalty_scored')).length
    : fixture.awayScore ?? 0;

  const currentKeyframes: MatchKeyframe[] = (mode === 'live' ? liveSim?.keyframes : fixture.keyframes) ?? [];
  const report = fixture.report;

  const liveStats = useMemo(() => {
    if (!isTimelineMode) return null;
    const eventsSource = mode === 'live' && liveSim ? liveSim.events : fixture.events ?? [];
    const reportSource = mode === 'live' && liveSim ? liveSim.report : fixture.report;
    const upToNow = eventsSource.filter((e) => e.minute <= displayMinute);
    const possTimeline = reportSource?.possessionTimeline;
    const possPoint = possTimeline ? [...possTimeline].reverse().find((pt) => pt.minute <= displayMinute) : undefined;
    const homePoss = possPoint ? possPoint.home : 50;
    const homeStats = computeTeamStatsFromEvents(upToNow, 'home', homePoss);
    const awayStats = computeTeamStatsFromEvents(upToNow, 'away', 100 - homePoss);
    return { homePoss, awayPoss: 100 - homePoss, homeStats, awayStats };
  }, [isTimelineMode, mode, liveSim, fixture, displayMinute]);

  const resimulateFromLiveMinute = (
    tacticId: string,
    teamTalk: number,
    substitutions: typeof liveSubstitutions
  ) => {
    if (!liveSim || !fixture) return;
    const minute = displayMinute;
    const existingEvents = liveSim.events.filter((event) => event.minute <= minute);
    const existingKeyframes = liveSim.keyframes.filter((keyframe) => keyframe.minute <= minute);
    const initialHomeScore = existingEvents.filter(
      (event) => event.team === 'home' && (event.type === 'goal' || event.type === 'penalty_scored')
    ).length;
    const initialAwayScore = existingEvents.filter(
      (event) => event.team === 'away' && (event.type === 'goal' || event.type === 'penalty_scored')
    ).length;
    const tactic = career.tactics.find((t) => t.id === tacticId);
    const remaining = simulateMatch({
      fixture,
      homeClub,
      awayClub,
      homePlayers: career.players.filter((p) => p.clubId === homeClub.id),
      awayPlayers: career.players.filter((p) => p.clubId === awayClub.id),
      homeTactic: homeClub.id === career.userClubId ? tactic : undefined,
      awayTactic: awayClub.id === career.userClubId ? tactic : undefined,
      generateKeyframes: true,
      startMinute: minute,
      initialHomeScore,
      initialAwayScore,
      teamTalkBonusHome: homeClub.id === career.userClubId ? teamTalk : 0,
      teamTalkBonusAway: awayClub.id === career.userClubId ? teamTalk : 0,
      knockout: isKnockoutFixture(fixture),
      manualSubstitutions: substitutions,
    });
    const combinedEvents = [
      ...existingEvents,
      ...remaining.events.filter((event) => event.minute > minute),
    ];
    const combinedKeyframes = [
      ...existingKeyframes,
      ...remaining.keyframes.filter((keyframe) => keyframe.minute > minute),
    ];
    setLiveSim({
      ...remaining,
      events: combinedEvents,
      keyframes: combinedKeyframes,
      report: liveSim.report,
    });
    frameFloatRef.current = Math.max(0, existingKeyframes.length - 1);
  };

  const weatherLabel = (w: string) => {
    const map: Record<string, string> = {
      clear: 'Cerah',
      sunny: 'Cerah',
      cloudy: 'Berawan',
      rain: 'Hujan',
      rainy: 'Hujan',
      windy: 'Berangin',
      snow: 'Salju',
    };
    return map[w.toLowerCase()] ?? w;
  };

  return (
    <div className="space-y-5">
      {/* Match Scoreboard Header */}
      <div className="p-5 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="text-center text-xs text-slate-500 mb-3">
          {fixture.competitionName} · {formatDate(fixture.date, settings.language)} · {homeClub.stadiumName}
          {fixture.isDerby ? ' · DERBY' : ''} {fixture.varEnabled ? ' · VAR Aktif' : ''}
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <ClubCrest crest={homeClub.crest} size={46} imageUrl={getClubAssetUrl(career, homeClub.canonicalId)} />
            <div className="min-w-0">
              <div className="text-base sm:text-lg font-bold truncate">{homeClub.name}</div>
              <div className="text-xs text-slate-500">Kandang</div>
            </div>
          </div>

          <div className="text-center shrink-0 px-4">
            <div className="font-[var(--font-display)] text-4xl sm:text-5xl font-bold tabular-nums leading-none">
              {mode === 'pre' ? '— : —' : `${liveHomeScore} : ${liveAwayScore}`}
            </div>
            <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              {mode === 'live'
                ? `${displayMinute}'${speed === 0 ? ' · JEDA' : ` · ${speed}x`}`
                : mode === 'replay'
                ? `${displayMinute}' · REPLAY${speed === 0 ? ' · JEDA' : ` · ${speed}x`}`
                : fixture.played
                ? 'FULL TIME'
                : fixture.twoLegged
                  ? `Leg ${fixture.leg ?? 1} · PRAPERTANDINGAN`
                  : 'PRAPERTANDINGAN'}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 min-w-0 flex-1 text-right">
            <div className="min-w-0">
              <div className="text-base sm:text-lg font-bold truncate">{awayClub.name}</div>
              <div className="text-xs text-slate-500">Tandang</div>
            </div>
            <ClubCrest crest={awayClub.crest} size={46} imageUrl={getClubAssetUrl(career, awayClub.canonicalId)} />
          </div>
        </div>
      </div>

      {/* PRE-MATCH BRIEFING */}
      {mode === 'pre' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-6 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
            <div>
              <h2 className="text-base font-bold">Persiapan & Team Talk Pra-Laga</h2>
              <p className="text-xs text-slate-500 mt-1">
                Pilih pesan motivasi sebelum kick-off. Match Engine 2D dan Instant Result menggunakan simulasi deterministik yang sama (Seed: <span className="font-mono">{fixture.seed}</span>).
              </p>
            </div>

            <div className="space-y-2">
              {([
                [0.05, 'Tegas: "Kalian harus menang demi suporter hari ini!"', 'Bonus motivasi +5% (risiko tekanan)'],
                [0.03, 'Mendukung: "Bermain tenang dan nikmati sepak bola kalian."', 'Bonus stabilitas +3%'],
                [0.01, 'Fokus Taktik: "Jaga bentuk pertahanan dan tunggu transisi."', 'Disiplin defensif meningkat'],
              ] as const).map(([val, label, desc]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setTeamTalkBonus(val)}
                  className={`w-full p-3.5 text-left rounded-lg border transition-colors cursor-pointer ${
                    teamTalkBonus === val
                      ? 'border-emerald-500 bg-emerald-500/8'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="text-sm font-medium">{label}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{desc}</div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={startLiveMatch}
                className="px-6 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Kick-Off (2D Live)
              </button>
              <button
                type="button"
                onClick={handleInstant}
                className="px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                Instant Result
              </button>
              <button
                type="button"
                onClick={() => setActiveView('tactics')}
                className="px-4 py-3 rounded-lg text-sm text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Cek Taktik & Lineup
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 p-6 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 text-xs">
            <h3 className="text-sm font-semibold">Analisis Lawan</h3>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"><span className="text-slate-500">Manajer Lawan</span><span className="font-medium">{awayClub.aiManagerName}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"><span className="text-slate-500">Gaya Bermain</span><span className="font-medium">{({ attacking: 'Menyerang', possession: 'Penguasaan Bola', counter: 'Serangan Balik', gegenpress: 'Gegenpress', wing_play: 'Serangan Sayap', direct: 'Langsung', balanced: 'Seimbang', defensive: 'Bertahan' } as Record<string, string>)[awayClub.aiManagerStyle] ?? awayClub.aiManagerStyle.replace('_', ' ')}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"><span className="text-slate-500">Formasi Favorit</span><span className="font-mono">{awayClub.preferredFormation}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"><span className="text-slate-500">Reputasi Klub</span><span className="font-mono">{awayClub.reputation}</span></div>
            <div className="flex justify-between py-1.5"><span className="text-slate-500">Taktik Aktif Anda</span><span className="font-medium">{activeTac?.name} ({activeTac?.formation})</span></div>
          </div>
        </div>
      )}

      {/* LIVE 2D MATCH VIEWER */}
      {isTimelineMode && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 space-y-3">
            {/* Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
              <div className="flex items-center gap-1">
                {([
                  [0, Pause, 'Jeda'],
                  [1, Play, '1x'],
                  [2, FastForward, '2x'],
                  [4, FastForward, '4x'],
                ] as const).map(([spd, Icon, label]) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setSpeed(spd)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1 cursor-pointer ${
                      speed === spd ? 'bg-emerald-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              {mode === 'live' && userSide && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLiveDecisionOpen((current) => current === 'sub' ? null : 'sub')}
                    className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    Pergantian (S)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveDecisionOpen((current) => current === 'talk' ? null : 'talk')}
                    className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    Team Talk (T)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveDecisionOpen((current) => current === 'tactic' ? null : 'tactic')}
                    className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    Taktik
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowShape((v) => !v)}
                  className={`px-2.5 py-1.5 text-xs rounded-md border inline-flex items-center gap-1 cursor-pointer ${
                    showShape ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400' : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Shape
                </button>
                <button
                  type="button"
                  onClick={() => setZoomFollowBall((v) => !v)}
                  className={`px-2.5 py-1.5 text-xs rounded-md border inline-flex items-center gap-1 cursor-pointer ${
                    zoomFollowBall ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400' : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  Zoom
                </button>
                <select
                  aria-label="Mode highlight"
                  value={viewMode}
                  onChange={(e) => setViewMode(e.target.value as ViewMode)}
                  className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]"
                >
                  <option value="full">Full Match</option>
                  <option value="extended">Extended Highlights</option>
                  <option value="key">Key Highlights</option>
                  <option value="commentary">Komentar Teks</option>
                </select>
                <button
                  type="button"
                  onClick={mode === 'replay' ? () => setMode('report') : finishLiveImmediately}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-900 dark:bg-slate-700 text-white cursor-pointer"
                >
                  {mode === 'replay' ? 'Tutup Replay' : 'Selesai'}
                </button>
              </div>
            </div>

            {mode === 'live' && liveDecisionOpen && (
              <div className="p-3.5 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
                {liveDecisionOpen === 'sub' && (
                  <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-500">Pemain Keluar</span>
                      <select
                        value={liveSubOut}
                        onChange={(event) => setLiveSubOut(event.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]"
                      >
                        <option value="">Pilih starter</option>
                        {liveStartingPlayers.map((player) => (
                          <option key={player.id} value={player.id}>
                            {player.name} ({player.primaryPosition})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-500">Pemain Masuk</span>
                      <select
                        value={liveSubIn}
                        onChange={(event) => setLiveSubIn(event.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]"
                      >
                        <option value="">Pilih cadangan</option>
                        {liveBenchPlayers.map((player) => (
                          <option key={player.id} value={player.id}>
                            {player.name} ({player.primaryPosition})
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      disabled={!liveSubOut || !liveSubIn || liveSubstitutions.filter((sub) => sub.side === userSide).length >= 5}
                      onClick={() => {
                        if (!liveSubOut || !liveSubIn || !userSide) return;
                        const sub: typeof liveSubstitutions[number] = {
                          side: userSide,
                          minute: displayMinute,
                          outPlayerId: liveSubOut,
                          inPlayerId: liveSubIn,
                        };
                        const nextSubstitutions = [...liveSubstitutions, sub];
                        setLiveSubstitutions(nextSubstitutions);
                        setLiveSubOut('');
                        setLiveSubIn('');
                        setLiveDecisionOpen(null);
                        resimulateFromLiveMinute(liveTacticId, liveTeamTalk, nextSubstitutions);
                        setSpeed(0);
                      }}
                      className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white cursor-pointer"
                    >
                      Terapkan
                    </button>
                  </div>
                )}

                {liveDecisionOpen === 'talk' && (
                  <div className="flex flex-wrap items-end gap-2">
                    {([
                      [0.05, 'Tegas'],
                      [0.03, 'Mendukung'],
                      [0.01, 'Fokus Taktik'],
                    ] as const).map(([bonus, label]) => (
                      <button
                        key={bonus}
                        type="button"
                        onClick={() => {
                          setLiveTeamTalk(bonus);
                          setLiveDecisionOpen(null);
                          resimulateFromLiveMinute(liveTacticId, bonus, liveSubstitutions);
                        }}
                        className={`px-3 py-2 text-xs rounded-lg border cursor-pointer ${
                          liveTeamTalk === bonus
                            ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}

                {liveDecisionOpen === 'tactic' && (
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="block space-y-1 text-xs grow max-w-sm">
                      <span className="text-slate-500">Preset Taktik untuk Sisa Pertandingan</span>
                      <select
                        value={liveTacticId}
                        onChange={(event) => setLiveTacticId(event.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]"
                      >
                        {career.tactics.map((tactic) => (
                          <option key={tactic.id} value={tactic.id}>
                            {tactic.name} ({tactic.formation})
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setLiveDecisionOpen(null);
                        resimulateFromLiveMinute(liveTacticId, liveTeamTalk, liveSubstitutions);
                      }}
                      className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                    >
                      Terapkan Taktik
                    </button>
                  </div>
                )}
              </div>
            )}

            {viewMode !== 'commentary' && (
              <MatchCanvas2D
                keyframes={currentKeyframes}
                frameFloatRef={frameFloatRef}
                homeClub={homeClub}
                awayClub={awayClub}
                showShape={showShape}
                zoomFollowBall={zoomFollowBall}
                reducedMotion={settings.reducedMotion}
                visualQuality={settings.visualQuality}
              />
            )}

            {/* Quick Live Stats Strip (progressive up to current minute, zero spoilers) */}
            <div className="grid grid-cols-4 gap-3 p-3.5 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl text-center text-xs">
              <div>
                <div className="text-slate-500">Penguasaan</div>
                <div className="font-mono font-bold tabular-nums mt-0.5">{liveStats ? `${liveStats.homePoss}% - ${liveStats.awayPoss}%` : '50% - 50%'}</div>
              </div>
              <div>
                <div className="text-slate-500">Tembakan</div>
                <div className="font-mono font-bold tabular-nums mt-0.5">
                  {liveStats ? `${liveStats.homeStats.shots} - ${liveStats.awayStats.shots}` : '0 - 0'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">xG</div>
                <div className="font-mono font-bold tabular-nums mt-0.5">
                  {liveStats ? `${liveStats.homeStats.xg.toFixed(2)} - ${liveStats.awayStats.xg.toFixed(2)}` : '0.00 - 0.00'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Kartu K/M</div>
                <div className="font-mono font-bold tabular-nums mt-0.5">
                  {liveStats
                    ? `${liveStats.homeStats.yellowCards}/${liveStats.homeStats.redCards} · ${liveStats.awayStats.yellowCards}/${liveStats.awayStats.redCards}`
                    : '0/0 · 0/0'}
                </div>
              </div>
            </div>
          </div>

          {/* Live Commentary Feed */}
          <div className="lg:col-span-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[540px]">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
              {mode === 'replay' ? 'Replay Highlight' : 'Komentar Langsung'}
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 p-2 text-xs">
              {activeEvents.slice().reverse().map((ev) => (
                <div key={ev.id} className={`p-2.5 rounded ${ev.type === 'goal' || ev.type === 'penalty_scored' ? 'bg-emerald-500/12 font-semibold' : ''}`}>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 mr-2 tabular-nums">{ev.minute}'</span>
                  <span>{ev.commentary}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* POST-MATCH REPORT */}
      {mode === 'report' && report && (
        <div className="space-y-6">
          <div className="p-5 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-semibold">{report.tacticalSummary}</div>
              <div className="text-xs text-slate-500">
                MOTM: <span className="font-semibold text-emerald-600 dark:text-emerald-400">{report.motmName}</span> · Penonton: <span className="font-mono tabular-nums">{report.attendance.toLocaleString('id-ID')}</span> · Cuaca: {weatherLabel(report.weather)} · Wasit: {report.refereeName}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!!fixture.keyframes?.length && !!fixture.events?.length && (
                <button
                  type="button"
                  onClick={startReplay}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-emerald-500 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Tonton Replay
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveView('dashboard')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
              >
                Kembali ke Dashboard
              </button>
            </div>
          </div>

          {/* Side-by-side Team Stats */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {([
              ['Penguasaan Bola', `${report.homeStats.possession}%`, `${report.awayStats.possession}%`],
              ['Tembakan (Tepat)', `${report.homeStats.shots} (${report.homeStats.shotsOnTarget})`, `${report.awayStats.shots} (${report.awayStats.shotsOnTarget})`],
              ['Expected Goals (xG)', report.homeStats.xg.toFixed(2), report.awayStats.xg.toFixed(2)],
              ['Umpan Akurat', `${report.homeStats.passesCompleted}/${report.homeStats.passes}`, `${report.awayStats.passesCompleted}/${report.awayStats.passes}`],
              ['Tekel / Intersep', `${report.homeStats.tackles}/${report.homeStats.interceptions}`, `${report.awayStats.tackles}/${report.awayStats.interceptions}`],
              ['Penyelamatan Kiper', report.homeStats.saves, report.awayStats.saves],
              ['Pelanggaran / Sudut', `${report.homeStats.fouls} / ${report.homeStats.corners}`, `${report.awayStats.fouls} / ${report.awayStats.corners}`],
              ['Jarak Tempuh (km)', report.homeStats.distanceKm.toFixed(1), report.awayStats.distanceKm.toFixed(1)],
            ] as const).map(([label, hVal, aVal]) => (
              <div key={label} className="p-3.5 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
                <div className="text-slate-500 text-center mb-1.5">{label}</div>
                <div className="flex justify-between font-mono font-bold text-sm tabular-nums">
                  <span className="text-emerald-600 dark:text-emerald-400">{hVal}</span>
                  <span className="text-sky-600 dark:text-sky-400">{aVal}</span>
                </div>
              </div>
            ))}
          </div>

          <MatchAnalyticsCharts report={report} homeName={homeClub.name} awayName={awayClub.name} />

          {/* Event Timeline */}
          <div className="bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
              Timeline Kejadian
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 p-2 text-xs">
              {(fixture.events ?? [])
                .filter((e) => e.isKeyHighlight || e.isExtendedHighlight)
                .slice()
                .reverse()
                .map((ev) => (
                  <div key={ev.id} className={`p-2.5 rounded ${ev.type === 'goal' || ev.type === 'penalty_scored' ? 'bg-emerald-500/12 font-semibold' : ''}`}>
                    <span className="font-mono text-emerald-600 dark:text-emerald-400 mr-2 tabular-nums">{ev.minute}'</span>
                    <span>{ev.commentary}</span>
                  </div>
                ))}
            </div>
          </div>

          {/* Player Ratings */}
          <div className="grid md:grid-cols-2 gap-5">
            {(['home', 'away'] as const).map((side) => (
              <div key={side} className="bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
                  Rating Pemain — {side === 'home' ? homeClub.name : awayClub.name}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                        <th className="py-2 pl-4 text-left">Pemain</th>
                        <th className="py-2 px-1 text-left">Pos</th>
                        <th className="py-2 px-1 text-right">G</th>
                        <th className="py-2 px-1 text-right">A</th>
                        <th className="py-2 px-1 text-right">xG</th>
                        <th className="py-2 pr-4 text-right">Rating</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {report.playerRatings
                        .filter((r) => r.team === side)
                        .sort((a, b) => b.rating - a.rating)
                        .map((r) => (
                          <tr key={r.playerId}>
                            <td className="py-2 pl-4 font-medium">{r.name}</td>
                            <td className="py-2 px-1 font-mono text-slate-500">{r.position}</td>
                            <td className="py-2 px-1 text-right font-mono tabular-nums">{r.goals}</td>
                            <td className="py-2 px-1 text-right font-mono tabular-nums">{r.assists}</td>
                            <td className="py-2 px-1 text-right font-mono tabular-nums">{r.xg.toFixed(2)}</td>
                            <td className={`py-2 pr-4 text-right font-mono tabular-nums font-bold ${ratingTone(r.rating)}`}>{r.rating.toFixed(1)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
