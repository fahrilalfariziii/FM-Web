import { useEffect, useMemo, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { computeInternationalStandings, computeStandings } from '../engine/competitionEngine';
import { formatDate } from '../utils/format';
import type { MatchFixture } from '../engine/types';
import { ClubCrest } from './ClubCrest';
import { ClubBadge } from './ClubBadge';
import { getClubAssetUrl } from '../utils/assets';
import { EntityPhoto } from './EntityPhoto';
import { Dialog } from './Dialog';

export function CompetitionsView() {
  const { career, settings, activeRoute, navigateTo, setActiveFixtureId, setActiveView, setSelectedPlayerId, toggleNationalCallup } = useGameStore();
  const [selectedLeagueId, setSelectedLeagueId] = useState(career?.userLeagueId ?? '');
  const [tab, setTab] = useState<'overview' | 'table' | 'fixtures' | 'cups' | 'clubs' | 'stats' | 'international' | 'history'>('table');
  const [fixtureFilter, setFixtureFilter] = useState<'all' | 'upcoming' | 'played'>('all');
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    switch (activeRoute) {
      case 'match.standings': setTab('table'); break;
      case 'match.fixtures': setTab('fixtures'); setFixtureFilter('upcoming'); break;
      case 'match.results': setTab('fixtures'); setFixtureFilter('played'); break;
      case 'world.competitions': setTab('overview'); break;
      case 'world.leagues_cups': setTab('cups'); break;
      case 'world.clubs_nations': setTab('clubs'); break;
      case 'world.national': setTab('international'); break;
      case 'world.history': setTab('stats'); break;
    }
  }, [activeRoute]);

  const league = useMemo(() => {
    if (!career) return undefined;
    return career.leagues.find((l) => l.id === selectedLeagueId) ?? career.leagues[0];
  }, [career, selectedLeagueId]);

  const standings = useMemo(() => {
    if (!career || !league) return [];
    return computeStandings(league, career.clubs, career.fixtures, career.season);
  }, [career, league]);

  const leagueFixtures = useMemo(() => {
    if (!career || !league) return [];
    return career.fixtures.filter((f) => {
      if (f.competitionId !== league.id || f.season !== career.season) return false;
      if (fixtureFilter === 'upcoming') return !f.played;
      if (fixtureFilter === 'played') return f.played;
      return true;
    });
  }, [career, league, fixtureFilter]);

  const cupGroups = useMemo(() => {
    if (!career) return [];
    const knockoutTypes: MatchFixture['competitionType'][] = ['domestic_cup', 'super_cup', 'continental', 'promotion_playoff'];
    const map = new Map<string, { key: string; type: MatchFixture['competitionType']; name: string; fixtures: MatchFixture[] }>();
    for (const fx of career.fixtures) {
      if (fx.season !== career.season || !knockoutTypes.includes(fx.competitionType)) continue;
      const key = `${fx.competitionType}:${fx.competitionId}`;
      if (!map.has(key)) map.set(key, { key, type: fx.competitionType, name: fx.competitionName, fixtures: [] });
      map.get(key)!.fixtures.push(fx);
    }
    return Array.from(map.values()).map((g) => ({
      ...g,
      fixtures: g.fixtures.slice().sort((a, b) => a.date.localeCompare(b.date) || a.matchday - b.matchday),
    }));
  }, [career]);

  const intlFixtures = useMemo(() => {
    if (!career) return [];
    return career.fixtures
      .filter((f) => f.competitionType === 'international' && f.season === career.season)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.matchday - b.matchday);
  }, [career]);

  const intlStandings = useMemo(() => {
    if (!career) return [];
    return computeInternationalStandings(career.nationalTeams, career.fixtures, career.season);
  }, [career]);

  const topPlayers = useMemo(() => {
    if (!career || !league) return { scorers: [], assists: [], rated: [] };
    const clubSet = new Set(league.clubIds);
    const pool = career.players.filter((p) => p.clubId && clubSet.has(p.clubId));
    return {
      scorers: pool.slice().sort((a, b) => b.stats.goals - a.stats.goals).slice(0, 10),
      assists: pool.slice().sort((a, b) => b.stats.assists - a.stats.assists).slice(0, 10),
      rated: pool.filter((p) => p.stats.appearances > 0).sort((a, b) => b.stats.ratingSum / b.stats.appearances - a.stats.ratingSum / a.stats.appearances).slice(0, 10),
    };
  }, [career, league]);

  if (!career || !league) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="pc-title">Kompetisi & Dunia</h1>
            <button type="button" onClick={() => setRulesOpen(true)} className="pc-btn">
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              Aturan Liga
            </button>
          </div>
          <select
            aria-label="Pilih liga"
            value={league.id}
            onChange={(e) => setSelectedLeagueId(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
          >
            {career.leagues.map((l) => (
              <option key={l.id} value={l.id}>{l.name} ({l.simMode === 'playable' ? 'Playable' : 'View-Only'})</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/70">
          {([
            ['overview', 'Kompetisi'],
            ['table', 'Klasemen'],
            ['fixtures', 'Jadwal & Hasil'],
            ['cups', 'Piala'],
            ['clubs', 'Klub & Negara'],
            ['stats', 'Statistik'],
            ['international', 'Tim Nasional'],
            ['history', 'Arsip'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                if (id === 'fixtures') setFixtureFilter('all');
              }}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === id ? 'bg-white dark:bg-[var(--pc-surface)] text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {career.leagues.map((l) => (
            <div key={l.id} className="p-4 pc-panel space-y-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <EntityPhoto career={career} kind="flag" canonicalId={l.canonicalId} name={l.name} size={28} />
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{l.name}</div>
                  <div className="text-xs text-slate-500">{l.country} · Tier {l.tier} · {l.simMode === 'playable' ? 'Playable' : 'View-Only'}</div>
                </div>
              </div>
              <div className="flex justify-between text-xs text-slate-500 font-mono tabular-nums border-t border-slate-100 dark:border-slate-800 pt-2">
                <span>{l.clubIds.length} Klub</span>
                <span>Rep {l.reputation}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { setSelectedLeagueId(l.id); navigateTo('match.standings'); }}
                  className="flex-1 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Klasemen
                </button>
                <button
                  type="button"
                  onClick={() => { setSelectedLeagueId(l.id); navigateTo('match.fixtures'); }}
                  className="flex-1 py-1.5 text-xs font-medium rounded-md bg-emerald-600/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/20 cursor-pointer"
                >
                  Jadwal
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'cups' && (
        <div className="space-y-4">
          {cupGroups.length === 0 ? (
            <div className="pc-panel p-8 text-center text-xs text-slate-500">
              Belum ada pertandingan piala, super cup, kontinental, atau playoff promosi yang dijadwalkan.
            </div>
          ) : (
            cupGroups.map((group) => (
              <div key={group.key} className="pc-panel overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <EntityPhoto career={career} kind="competition" canonicalId={group.fixtures[0]?.competitionId ?? group.key} name={group.name} size={28} />
                    {group.name}
                  </span>
                  <span className="text-[11px] text-slate-500 font-normal">
                    {({ domestic_cup: 'Piala Domestik', super_cup: 'Piala Super', continental: 'Kontinental', promotion_playoff: 'Playoff Promosi' } as Record<string, string>)[group.type] ?? group.type}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-[52vh] overflow-y-auto">
                  {group.fixtures.map((fx) => (
                    <div key={fx.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="font-mono text-slate-500 w-24 shrink-0">{formatDate(fx.date, settings.language)}</div>
                      <div className="text-[11px] text-slate-500 w-24 shrink-0 truncate">
                        {fx.roundName ?? `MD ${fx.matchday}`}{fx.twoLegged && fx.leg ? ` · Leg ${fx.leg}` : ''}
                      </div>
                      <div className="flex-1 min-w-0 flex justify-end">
                        <ClubBadge career={career} clubId={fx.homeClubId} clubName={fx.homeName} size={20} reverse align="right" textClassName="font-medium" />
                      </div>
                      <div className="font-mono font-bold tabular-nums w-16 text-center shrink-0">
                        {fx.twoLegged && fx.aggregateHomeGoals !== undefined
                          ? `${fx.aggregateHomeGoals} – ${fx.aggregateAwayGoals}`
                          : fx.played
                            ? `${fx.homeScore} – ${fx.awayScore}`
                            : 'vs'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <ClubBadge career={career} clubId={fx.awayClubId} clubName={fx.awayName} size={20} textClassName="font-medium" />
                      </div>
                      <button
                        type="button"
                        onClick={() => { setActiveFixtureId(fx.id); setActiveView('match'); }}
                        className="text-emerald-600 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                      >
                        {fx.played ? 'Laporan' : 'Buka'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'clubs' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {career.clubs
            .filter((c) => c.leagueId === league.id)
            .sort((a, b) => b.reputation - a.reputation)
            .map((c) => (
              <div key={c.id} className="p-4 pc-panel flex items-center gap-3.5">
                <ClubCrest crest={c.crest} size={40} imageUrl={getClubAssetUrl(career, c.canonicalId)} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold truncate">{c.name}</div>
                  <div className="text-xs text-slate-500 truncate">{c.city}, {c.country}</div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">{c.stadiumName} · Rep <span className="font-mono">{c.reputation}</span></div>
                </div>
              </div>
            ))}
        </div>
      )}

      {tab === 'table' && (
        <div className="pc-panel overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 flex flex-wrap justify-between gap-2">
            <span className="flex items-center gap-2">
              <EntityPhoto career={career} kind="flag" canonicalId={league.canonicalId} name={league.name} size={28} />
              {league.name} · Musim {career.season} · Koefisien {league.coefficient}
            </span>
            <span>Penentu posisi: {league.rules.tieBreakers.map((tb) => ({ goalDiff: 'Selisih Gol', goalsFor: 'Gol Cetak', headToHead: 'Head-to-Head', wins: 'Menang' } as Record<string, string>)[tb] ?? tb).join(' → ')}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 pl-4 text-left">#</th>
                  <th className="py-2.5 px-2 text-left">Klub</th>
                  <th className="py-2.5 px-2 text-right">M</th>
                  <th className="py-2.5 px-2 text-right">Mn</th>
                  <th className="py-2.5 px-2 text-right">S</th>
                  <th className="py-2.5 px-2 text-right">K</th>
                  <th className="py-2.5 px-2 text-right">GM</th>
                  <th className="py-2.5 px-2 text-right">GK</th>
                  <th className="py-2.5 px-2 text-right">SG</th>
                  <th className="py-2.5 px-2 text-center">Form</th>
                  <th className="py-2.5 pr-4 text-right">Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {standings.map((r, idx) => {
                  const isMe = r.clubId === career.userClubId;
                  const isReleg = league.rules.relegationSlots > 0 && idx >= standings.length - league.rules.relegationSlots;
                  const isCont = league.rules.continentalSlots > 0 && idx < league.rules.continentalSlots;
                  return (
                    <tr key={r.clubId} className={isMe ? 'bg-emerald-500/10 font-semibold' : ''}>
                      <td className={`py-2.5 pl-4 font-mono tabular-nums ${isCont ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : isReleg ? 'text-rose-500 font-semibold' : 'text-slate-500'}`}>
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2">
                        <ClubBadge career={career} clubId={r.clubId} clubName={r.clubName} size={20} />
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.played}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.won}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.drawn}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.lost}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.goalsFor}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.goalsAgainst}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.goalDiff >= 0 ? `+${r.goalDiff}` : r.goalDiff}</td>
                      <td className="py-2.5 px-2 text-center font-mono text-[11px]">
                        {r.form.length === 0 ? '-' : r.form.join(' ')}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-bold">{r.points}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'fixtures' && (
        <div className="pc-panel overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold">
              {fixtureFilter === 'upcoming' ? 'Jadwal Mendatang' : fixtureFilter === 'played' ? 'Hasil Pertandingan' : 'Semua Jadwal & Hasil'}
            </span>
            <div className="flex items-center gap-1">
              {([
                ['all', 'Semua'],
                ['upcoming', 'Jadwal'],
                ['played', 'Hasil'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFixtureFilter(id)}
                  className={`px-2.5 py-1 rounded cursor-pointer ${
                    fixtureFilter === id ? 'bg-emerald-600 text-white font-semibold' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {leagueFixtures.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {fixtureFilter === 'played'
                ? 'Belum ada pertandingan liga yang selesai dimainkan musim ini.'
                : 'Tidak ada jadwal pertandingan tersisa untuk filter ini.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-[65vh] overflow-y-auto">
              {leagueFixtures.map((fx) => (
                <div key={fx.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="font-mono text-slate-500 w-24 shrink-0">{formatDate(fx.date, settings.language)}</div>
                  <div className="flex-1 min-w-0 flex justify-end">
                    <ClubBadge career={career} clubId={fx.homeClubId} clubName={fx.homeName} size={20} reverse align="right" textClassName="font-medium" />
                  </div>
                  <div className="font-mono font-bold tabular-nums w-16 text-center shrink-0">
                    {fx.twoLegged && fx.aggregateHomeGoals !== undefined
                      ? `${fx.aggregateHomeGoals} – ${fx.aggregateAwayGoals}`
                      : fx.played
                        ? `${fx.homeScore} – ${fx.awayScore}`
                        : 'vs'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <ClubBadge career={career} clubId={fx.awayClubId} clubName={fx.awayName} size={20} textClassName="font-medium" />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFixtureId(fx.id);
                      setActiveView('match');
                    }}
                    className="text-emerald-600 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                  >
                    {fx.played ? 'Laporan' : 'Buka'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'stats' && (
        <div className="grid md:grid-cols-3 gap-4">
          {([
            ['Top Skor', topPlayers.scorers, (p: (typeof career.players)[number]) => `${p.stats.goals} gol`],
            ['Top Assist', topPlayers.assists, (p: (typeof career.players)[number]) => `${p.stats.assists} ast`],
            ['Rating Tertinggi', topPlayers.rated, (p: (typeof career.players)[number]) => (p.stats.ratingSum / Math.max(1, p.stats.appearances)).toFixed(2)],
          ] as const).map(([title, list, valFn]) => (
            <div key={title} className="p-4 pc-panel space-y-2.5">
              <h3 className="text-sm font-semibold border-b border-slate-200 dark:border-slate-800 pb-2">{title}</h3>
              {list.length === 0 ? (
                <div className="text-xs text-slate-500">Belum ada statistik musim ini.</div>
              ) : (
                list.map((p, idx) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 text-xs py-1">
                    <button type="button" onClick={() => setSelectedPlayerId(p.id)} className="inline-flex items-center gap-1.5 min-w-0 truncate hover:text-emerald-500 cursor-pointer text-left">
                      <span className="font-mono text-slate-400 shrink-0">{idx + 1}.</span>
                      <ClubBadge career={career} clubId={p.clubId} size={16} hideName />
                      <span className="truncate">{p.name}</span>
                    </button>
                    <span className="font-mono font-semibold tabular-nums shrink-0">{valFn(p)}</span>
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'international' && (
        <div className="space-y-4">
          <div className="pc-panel overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">Klasemen Kejuaraan Internasional · Musim {career.season}</div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 pl-4 text-left">#</th>
                  <th className="py-2.5 px-2 text-left">Tim Nasional</th>
                  <th className="py-2.5 px-2 text-right">M</th>
                  <th className="py-2.5 px-2 text-right">Mn</th>
                  <th className="py-2.5 px-2 text-right">S</th>
                  <th className="py-2.5 px-2 text-right">K</th>
                  <th className="py-2.5 px-2 text-right">SG</th>
                  <th className="py-2.5 pr-4 text-right">Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {intlStandings.map((r, idx) => (
                  <tr key={r.teamId} className={idx === 0 ? 'bg-emerald-500/10' : ''}>
                    <td className="py-2.5 pl-4 font-mono">{idx + 1}</td>
                    <td className="py-2.5 px-2 font-semibold">{r.teamName}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.played}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.won}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.drawn}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.lost}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.goalDiff >= 0 ? `+${r.goalDiff}` : r.goalDiff}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-bold">{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pc-panel overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">Jadwal & Hasil Tim Nasional</div>
            {intlFixtures.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">Belum ada jadwal pertandingan internasional musim ini.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-[40vh] overflow-y-auto">
                {intlFixtures.map((fx) => (
                  <div key={fx.id} className="px-4 py-2.5 grid grid-cols-[5.5rem_1fr_4rem_1fr] items-center gap-2 text-xs">
                    <span className="font-mono text-slate-500">{formatDate(fx.date, settings.language)}</span>
                    <span className="font-medium text-right truncate">{fx.homeName}</span>
                    <span className="font-mono font-bold tabular-nums text-center">
                      {fx.twoLegged && fx.aggregateHomeGoals !== undefined
                        ? `${fx.aggregateHomeGoals} – ${fx.aggregateAwayGoals}`
                        : fx.played
                          ? `${fx.homeScore} – ${fx.awayScore}`
                          : 'vs'}
                    </span>
                    <span className="font-medium truncate">{fx.awayName}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {career.nationalTeams.filter((team) => team.isUserManaged).map((team) => {
            const country = team.name.replace(/^Timnas\s+/i, '');
            const eligible = career.players
              .filter((player) => player.nationality === country && !player.isYouth)
              .sort((a, b) => b.currentAbility - a.currentAbility);
            return (
              <div key={team.id} className="pc-panel overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold">Manajemen Skuad {team.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{team.squadIds.length}/23 pemain dipanggil</div>
                  </div>
                  <span className="text-xs text-slate-500">Manajer: {team.managerName}</span>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 p-3 max-h-[360px] overflow-y-auto">
                  {eligible.map((player) => {
                    const called = team.squadIds.includes(player.id);
                    return (
                      <button
                        key={player.id}
                        type="button"
                        onClick={() => toggleNationalCallup(team.id, player.id)}
                        className={`p-3 rounded-lg border text-left text-xs cursor-pointer ${
                          called
                            ? 'border-emerald-500/50 bg-emerald-500/8'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{player.name}</span>
                          <span className="font-mono text-slate-500">{player.primaryPosition}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          {called ? 'Dipanggil tim nasional' : 'Belum dipanggil'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="pc-panel overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">Ranking Dunia & Tim Nasional</div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 pl-4 text-left">#</th>
                  <th className="py-2.5 px-2 text-left">Tim Nasional</th>
                  <th className="py-2.5 px-2 text-left">Konfederasi</th>
                  <th className="py-2.5 px-2 text-left">Manajer</th>
                  <th className="py-2.5 px-2 text-left">5 Laga</th>
                  <th className="py-2.5 px-2 text-right">Skuad</th>
                  <th className="py-2.5 pr-4 text-right">Poin Ranking</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {career.nationalTeams.slice().sort((a, b) => a.fifaRanking - b.fifaRanking).map((nt) => (
                  <tr key={nt.id}>
                    <td className="py-2.5 pl-4 font-mono">{nt.fifaRanking}</td>
                    <td className="py-2.5 px-2 font-semibold">{nt.name}</td>
                    <td className="py-2.5 px-2 text-slate-500">{nt.region}</td>
                    <td className="py-2.5 px-2">{nt.managerName}</td>
                    <td className="py-2.5 px-2 font-mono text-[11px]">{nt.recentResults.join(' ')}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{nt.squadIds.length}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold">{nt.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          <div className="pc-panel p-5">
            <h2 className="text-sm font-semibold mb-3">Arsip Musim & Penghargaan</h2>
            {career.seasonArchives.length === 0 ? (
              <div className="text-xs text-slate-500">Arsip juara, promosi/degradasi, dan penghargaan akan tercatat otomatis setelah tutup musim.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {career.seasonArchives.map((a, i) => (
                  <div key={i} className="py-3 space-y-1">
                    <div className="flex flex-wrap justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold mr-2">{a.season}</span>
                        <span className="font-semibold">{a.leagueName}</span> · Juara: <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{a.champion}</span>
                      </div>
                      <div className="text-slate-500">Top Skor: {a.topScorer.name} ({a.topScorer.goals})</div>
                    </div>
                    {(a.promoted.length > 0 || a.relegated.length > 0) && (
                      <div className="text-[11px] text-slate-500">
                        {a.promoted.length > 0 && <span className="mr-3">Promosi: <span className="text-emerald-600 dark:text-emerald-400">{a.promoted.join(', ')}</span></span>}
                        {a.relegated.length > 0 && <span>Degradasi: <span className="text-rose-500">{a.relegated.join(', ')}</span></span>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          {career.awards.length > 0 && (
            <div className="pc-panel p-5">
              <h2 className="text-sm font-semibold mb-3">Daftar Penghargaan</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {career.awards.map((aw, i) => (
                  <div key={i} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">{aw.season} · {aw.competition}</div>
                    <div className="font-semibold text-sm mt-0.5">{aw.awardName}</div>
                    <div className="text-emerald-600 dark:text-emerald-400 mt-0.5">{aw.winnerName} ({aw.statLabel})</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <Dialog
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        title={`Aturan & Status ${league.name}`}
        description={`${league.country} · Tier ${league.tier} · Musim ${career.season}/${career.season + 1}`}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setTab('table');
                setRulesOpen(false);
              }}
              className="pc-btn"
            >
              Buka Klasemen
            </button>
            <button type="button" onClick={() => setRulesOpen(false)} className="pc-btn pc-btn-primary">
              Tutup
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Klub Peserta</div>
            <div className="font-mono font-semibold tabular-nums">{league.clubIds.length}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Total Laga Musim Ini</div>
            <div className="font-mono font-semibold tabular-nums">
              {career.fixtures.filter((f) => f.competitionId === league.id && f.season === career.season).length}
            </div>
          </div>
        </div>
        <div className="text-xs divide-y divide-[var(--pc-border)]">
          {([
            ['Kuota Pemain Asing', `${league.rules.maxForeignPlayers} pemain`],
            ['Minimum Homegrown', `${league.rules.minHomegrown} pemain`],
            ['Slot Wajib U-21', `${league.rules.u21SlotsRequired} pemain`],
            ['Pemain Pengganti', `${league.rules.subsAllowed} pemain`],
            ['VAR', league.rules.varEnabled ? 'Aktif' : 'Nonaktif'],
            ['Jendela Transfer', `Bulan ${league.rules.transferWindowMonths.join(', ')}`],
            ['Batas Rasio Gaji/FFP', `${Math.round(league.rules.ffpMaxWageToRevenueRatio * 100)}%`],
            ['Aturan Gol Tandang', league.rules.awayGoalsRule ? 'Berlaku' : 'Tidak berlaku'],
            ['Zona Promosi / Playoff', `${league.rules.promotionSlots} / ${league.rules.playoffSlots}`],
            ['Zona Degradasi', `${league.rules.relegationSlots} tim`],
          ] as const).map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-3 py-1.5">
              <span className="text-slate-500">{label}</span>
              <span className="font-medium text-right">{value}</span>
            </div>
          ))}
        </div>
      </Dialog>
    </div>
  );
}
