import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Scale, CheckCircle2, AlertTriangle, ClipboardCheck } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { checkSquadRegistration } from '../engine/competitionEngine';
import { formatMoney, overallFromCa, positionToGroup, ratingTone } from '../utils/format';
import { formatRemainingContract, remainingContractDays } from '../engine/contractEngine';
import type { Player, PositionGroup } from '../engine/types';
import { EntityPhoto } from './EntityPhoto';
import { Dialog } from './Dialog';

type SortKey = 'shirtNumber' | 'name' | 'age' | 'ca' | 'fitness' | 'morale' | 'marketValue' | 'wage';

export function SquadView() {
  const {
    career,
    settings,
    setSelectedPlayerId,
    toggleComparePlayer,
    comparePlayerIds,
    clearComparePlayers,
    activeRoute,
    navigateTo,
    togglePlayerRegistered,
    setPlayerShirtNumber,
  } = useGameStore();

  const [tab, setTab] = useState<'list' | 'profile' | 'depth' | 'hierarchy' | 'registration'>(
    activeRoute === 'squad.profile' ? 'profile' : 'list'
  );

  useEffect(() => {
    if (activeRoute === 'squad.profile') setTab('profile');
    else if (activeRoute === 'squad.main' && tab === 'profile') setTab('list');
  }, [activeRoute]);
  const [groupFilter, setGroupFilter] = useState<'ALL' | PositionGroup>('ALL');
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('ca');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [regOpen, setRegOpen] = useState(false);

  const data = useMemo(() => {
    if (!career) return null;
    const club = career.clubs.find((c) => c.id === career.userClubId);
    const league = career.leagues.find((l) => l.id === career.userLeagueId);
    if (!club || !league) return null;
    const squad = career.players.filter((p) => p.clubId === club.id && !p.isYouth);
    const youth = career.players.filter((p) => p.clubId === club.id && p.isYouth);
    const reg = checkSquadRegistration(squad, league);
    return { club, league, squad, youth, reg };
  }, [career]);

  const sortedSquad = useMemo(() => {
    if (!data || !career) return [];
    const list = data.squad.filter((p) => {
      if (groupFilter !== 'ALL' && positionToGroup(p.primaryPosition) !== groupFilter) return false;
      if (expiringOnly) {
        const endYear = parseInt(p.contract.endDate.slice(0, 4), 10);
        if (endYear > career.season + 1) return false;
      }
      return true;
    });
    return list.slice().sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      switch (sortKey) {
        case 'shirtNumber': return (a.shirtNumber - b.shirtNumber) * mul;
        case 'name': return a.name.localeCompare(b.name) * mul;
        case 'age': return (a.age - b.age) * mul;
        case 'ca': return (a.currentAbility - b.currentAbility) * mul;
        case 'fitness': return (a.fitness - b.fitness) * mul;
        case 'morale': return (a.morale - b.morale) * mul;
        case 'marketValue': return (a.marketValue - b.marketValue) * mul;
        case 'wage': return (a.contract.wage - b.contract.wage) * mul;
      }
    });
  }, [data, career, groupFilter, expiringOnly, sortKey, sortDir]);

  if (!career || !data) return null;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'shirtNumber' ? 'asc' : 'desc');
    }
  };

  const compared = comparePlayerIds
    .map((id) => career.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));

  const renderStatusText = (p: Player) => {
    if (p.injury) return <span className="text-rose-500 font-medium">Cedera ({Math.ceil(p.injury.weeksRemaining)}mgg)</span>;
    if (p.suspendedMatches > 0) return <span className="text-amber-500 font-medium">Suspensi ({p.suspendedMatches})</span>;
    if (p.transferListed) return <span className="text-sky-500">Daftar Jual</span>;
    if (p.loanListed) return <span className="text-indigo-400">Pinjam</span>;
    if (p.fitness < 72) return <span className="text-amber-500">Lelah</span>;
    return <span className="text-emerald-600 dark:text-emerald-400">Fit</span>;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="pc-title">Manajemen Skuad</h1>
            <button type="button" onClick={() => setRegOpen(true)} className="pc-btn">
              <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Cek Registrasi
            </button>
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {data.squad.length} tim utama · {data.youth.length} akademi · Kapten: {data.squad.find((p) => p.id === data.club.captainId)?.name ?? '-'}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/70">
          {([
            ['list', 'Daftar Skuad'],
            ['profile', 'Profil Pemain'],
            ['depth', 'Depth Chart'],
            ['hierarchy', 'Hierarki'],
            ['registration', 'Registrasi'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                if (id === 'profile') navigateTo('squad.profile');
                else if (id === 'list') navigateTo('squad.main');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === id
                  ? 'bg-white dark:bg-[var(--pc-surface)] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Dedicated Player Profiles Directory */}
      {tab === 'profile' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.squad
            .slice()
            .sort((a, b) => b.currentAbility - a.currentAbility)
            .map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPlayerId(p.id)}
                className="p-4 bg-white dark:bg-[var(--pc-surface)] border border-slate-200 dark:border-slate-800 hover:border-emerald-500/60 rounded-xl text-left transition-colors cursor-pointer space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <EntityPhoto career={career} kind="face" canonicalId={p.canonicalId} name={p.name} size={36} />
                    <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{p.name}</div>
                    <div className="text-xs text-slate-500">
                      #{p.shirtNumber} · {p.primaryPosition} · {p.age} th · {p.nationality}
                    </div>
                    </div>
                  </div>
                  <div className="px-2.5 py-1 rounded-lg bg-emerald-500/12 font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                    {overallFromCa(p.currentAbility)}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono tabular-nums">
                  <div><span className="text-slate-500 block font-sans">Nilai</span>{formatMoney(p.marketValue, settings.currency)}</div>
                  <div><span className="text-slate-500 block font-sans">Fit</span>{p.fitness}%</div>
                  <div><span className="text-slate-500 block font-sans">Moral</span>{p.morale}%</div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{renderStatusText(p)}</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">Buka Profil →</span>
                </div>
              </button>
            ))}
        </div>
      )}

      {/* Player Comparison Strip */}
      {compared.length === 2 && (
        <div className="p-4 bg-white dark:bg-[var(--pc-surface)] border border-emerald-500/40 rounded-xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-500" />
              Perbandingan Pemain: {compared[0].name} vs {compared[1].name}
            </div>
            <button type="button" onClick={clearComparePlayers} className="text-xs text-slate-500 hover:underline cursor-pointer">
              Tutup
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
            <div className="text-right font-semibold text-emerald-600 dark:text-emerald-400">{compared[0].name}</div>
            <div className="text-center text-slate-500">Atribut</div>
            <div className="font-semibold text-sky-600 dark:text-sky-400">{compared[1].name}</div>
            {([
              ['OVR', overallFromCa(compared[0].currentAbility), overallFromCa(compared[1].currentAbility)],
              ['Finishing', compared[0].attributes.finishing, compared[1].attributes.finishing],
              ['Passing', compared[0].attributes.passing, compared[1].attributes.passing],
              ['Dribbling', compared[0].attributes.dribbling, compared[1].attributes.dribbling],
              ['Tackling', compared[0].attributes.tackling, compared[1].attributes.tackling],
              ['Pace', compared[0].attributes.pace, compared[1].attributes.pace],
              ['Decisions', compared[0].attributes.decisions, compared[1].attributes.decisions],
            ] as const).map(([label, a, b]) => (
              <div key={label} className="contents">
                <div className={`text-right ${a > b ? 'font-bold text-emerald-500' : ''}`}>{a}</div>
                <div className="text-center text-slate-500 font-sans">{label}</div>
                <div className={`${b > a ? 'font-bold text-sky-500' : ''}`}>{b}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'list' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[var(--pc-surface)] border border-slate-200 dark:border-slate-800">
              {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroupFilter(g)}
                  className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                    groupFilter === g ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {g === 'ALL' ? 'Semua' : g}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs flex items-center gap-2 text-slate-600 dark:text-slate-400 cursor-pointer">
                <input type="checkbox" checked={expiringOnly} onChange={(e) => setExpiringOnly(e.target.checked)} />
                Kontrak hampir habis saja
              </label>
              <button
                type="button"
                onClick={() => navigateTo('club.wages')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Manajemen Gaji →
              </button>
            </div>
          </div>

          <div className="pc-panel overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50/70 dark:bg-slate-900/40">
                    <th className="py-2.5 pl-4 pr-2 text-left"><button type="button" onClick={() => toggleSort('shirtNumber')} className="inline-flex items-center gap-1 cursor-pointer">#</button></th>
                    <th className="py-2.5 px-2 text-left"><button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 cursor-pointer">Pemain <ArrowUpDown className="w-3 h-3" /></button></th>
                    <th className="py-2.5 px-2 text-left">Posisi</th>
                    <th className="py-2.5 px-2 text-right"><button type="button" onClick={() => toggleSort('age')} className="cursor-pointer">Usia</button></th>
                    <th className="py-2.5 px-2 text-right"><button type="button" onClick={() => toggleSort('ca')} className="cursor-pointer">OVR</button></th>
                    <th className="py-2.5 px-2 text-right"><button type="button" onClick={() => toggleSort('fitness')} className="cursor-pointer">Fit</button></th>
                    <th className="py-2.5 px-2 text-right"><button type="button" onClick={() => toggleSort('morale')} className="cursor-pointer">Moral</button></th>
                    <th className="py-2.5 px-2 text-right">Rating</th>
                    <th className="py-2.5 px-2 text-right"><button type="button" onClick={() => toggleSort('marketValue')} className="cursor-pointer">Nilai</button></th>
                    <th className="py-2.5 px-2 text-right"><button type="button" onClick={() => toggleSort('wage')} className="cursor-pointer">Gaji/mgg</button></th>
                    <th className="py-2.5 px-2 text-left">Kontrak</th>
                    <th className="py-2.5 px-2 text-left">Status</th>
                    <th className="py-2.5 pr-4 text-right">Banding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {sortedSquad.map((p) => {
                    const avg = p.stats.appearances > 0 ? p.stats.ratingSum / p.stats.appearances : 0;
                    const inCmp = comparePlayerIds.includes(p.id);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 pl-4 pr-2 font-mono tabular-nums text-slate-500">
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={p.shirtNumber}
                            aria-label={`Nomor punggung ${p.name}`}
                            onChange={(e) => setPlayerShirtNumber(p.id, Number(e.target.value))}
                            className="w-10 bg-transparent text-xs font-mono tabular-nums focus:bg-slate-100 dark:focus:bg-slate-800 rounded px-1"
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <button
                            type="button"
                            onClick={() => setSelectedPlayerId(p.id)}
                            className="font-semibold text-left hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                          >
                            {p.name}
                            {data.club.captainId === p.id && <span className="ml-1.5 text-[10px] font-mono text-amber-500">(C)</span>}
                          </button>
                        </td>
                        <td className="py-2.5 px-2 font-mono">{p.primaryPosition}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.age}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">{overallFromCa(p.currentAbility)}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.fitness}%</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.morale}%</td>
                        <td className={`py-2.5 px-2 text-right font-mono tabular-nums ${avg > 0 ? ratingTone(avg) : 'text-slate-400'}`}>
                          {avg > 0 ? avg.toFixed(1) : '-'}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">{formatMoney(p.marketValue, settings.currency)}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">{formatMoney(p.contract.wage, settings.currency)}</td>
                        <td className={`py-2.5 px-2 font-mono whitespace-nowrap ${remainingContractDays(career.currentDate, p.contract.endDate) <= 180 ? 'text-rose-500 font-semibold' : remainingContractDays(career.currentDate, p.contract.endDate) <= 365 ? 'text-amber-500' : 'text-slate-500'}`}>
                          {formatRemainingContract(career.currentDate, p.contract.endDate)}
                        </td>
                        <td className="py-2.5 px-2">{renderStatusText(p)}</td>
                        <td className="py-2.5 pr-4 text-right">
                          <button
                            type="button"
                            onClick={() => toggleComparePlayer(p.id)}
                            className={`px-2 py-1 rounded text-[11px] border cursor-pointer ${
                              inCmp ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' : 'border-slate-300 dark:border-slate-700 text-slate-500'
                            }`}
                          >
                            {inCmp ? 'Dipilih' : 'Banding'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Reflow */}
            <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
              {sortedSquad.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlayerId(p.id)}
                  className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/30 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-semibold">{p.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {p.primaryPosition} · {p.age} th · Fit {p.fitness}% · {renderStatusText(p)}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">OVR {overallFromCa(p.currentAbility)}</div>
                    <div className="text-[11px] text-slate-500">{formatMoney(p.marketValue, settings.currency)}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === 'depth' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(['GK', 'DEF', 'MID', 'FWD'] as PositionGroup[]).map((group) => {
            const list = data.squad
              .filter((p) => positionToGroup(p.primaryPosition) === group)
              .sort((a, b) => b.currentAbility - a.currentAbility);
            return (
              <div key={group} className="pc-panel p-4 space-y-3">
                <div className="text-sm font-semibold border-b border-slate-200 dark:border-slate-800 pb-2 flex justify-between">
                  <span>{group === 'GK' ? 'Penjaga Gawang' : group === 'DEF' ? 'Bertahan' : group === 'MID' ? 'Gelandang' : 'Penyerang'}</span>
                  <span className="font-mono text-xs text-slate-500">{list.length}</span>
                </div>
                <div className="space-y-2">
                  {list.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPlayerId(p.id)}
                      className="w-full flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800/60 last:border-0 text-left cursor-pointer hover:text-emerald-500"
                    >
                      <span className="truncate">{p.name} <span className="text-slate-400 font-mono">({p.primaryPosition})</span></span>
                      <span className="font-mono font-semibold tabular-nums">{overallFromCa(p.currentAbility)}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'hierarchy' && (
        <div className="grid sm:grid-cols-2 gap-4">
          {(['senior', 'core', 'international', 'youth'] as const).map((grp) => {
            const members = data.squad.filter((p) => p.socialGroup === grp).sort((a, b) => b.attributes.leadership - a.attributes.leadership);
            return (
              <div key={grp} className="p-4 pc-panel space-y-2.5">
                <div className="text-sm font-semibold capitalize">Grup Sosial: {grp}</div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                  {members.map((p) => (
                    <div key={p.id} className="py-1.5 flex items-center justify-between">
                      <span>{p.name} {p.id === data.club.captainId ? '· Kapten' : p.id === data.club.viceCaptainId ? '· Wakil' : ''}</span>
                      <span className="font-mono text-slate-500">Lead {p.attributes.leadership} · Moral {p.morale}%</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'registration' && (
        <div className="space-y-4">
          <div className={`p-4 rounded-xl border flex items-start gap-3 ${data.reg.valid ? 'border-emerald-500/40 bg-emerald-500/8' : 'border-amber-500/40 bg-amber-500/8'}`}>
            {data.reg.valid ? <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" /> : <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />}
            <div className="text-xs space-y-1">
              <div className="text-sm font-semibold">{data.reg.valid ? 'Skuad memenuhi regulasi kompetisi' : 'Ada pelanggaran regulasi registrasi'}</div>
              <div>
                Terdaftar: <span className="font-mono">{data.reg.registeredCount}/25</span> · Asing: <span className="font-mono">{data.reg.foreignCount}/{data.league.rules.maxForeignPlayers}</span> · Homegrown: <span className="font-mono">{data.reg.homegrownCount}/{data.league.rules.minHomegrown}</span> · U-21: <span className="font-mono">{data.reg.u21Count}/{data.league.rules.u21SlotsRequired}</span>
              </div>
              {data.reg.issues.map((i, idx) => <div key={idx} className="text-amber-600 dark:text-amber-300">{i}</div>)}
            </div>
          </div>

          <div className="pc-panel divide-y divide-slate-100 dark:divide-slate-800/70">
            {data.squad.map((p) => (
              <div key={p.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-slate-500 ml-2">{p.primaryPosition} · {p.nationality}{p.homegrown ? ' · Homegrown' : ''}{p.age <= 21 ? ' · U-21' : ''}</span>
                </div>
                <button
                  type="button"
                  onClick={() => togglePlayerRegistered(p.id)}
                  className={`px-3 py-1 rounded border cursor-pointer ${
                    p.isRegistered ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {p.isRegistered ? 'Terdaftar' : 'Tidak Terdaftar'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <Dialog
        open={regOpen}
        onClose={() => setRegOpen(false)}
        title="Pemeriksaan Registrasi Skuad"
        description={`${data.league.name} · Musim ${career.season}/${career.season + 1}`}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setTab('registration');
                setRegOpen(false);
              }}
              className="pc-btn"
            >
              Buka Tab Registrasi
            </button>
            <button type="button" onClick={() => setRegOpen(false)} className="pc-btn pc-btn-primary">
              Tutup
            </button>
          </>
        }
      >
        <div
          className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
            data.reg.valid ? 'border-emerald-500/40 bg-emerald-500/8' : 'border-amber-500/40 bg-amber-500/8'
          }`}
        >
          {data.reg.valid ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span className="font-medium">
            {data.reg.valid
              ? 'Skuad memenuhi regulasi kompetisi.'
              : `${data.reg.issues.length} pelanggaran registrasi perlu diperbaiki.`}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Terdaftar</div>
            <div className="font-mono font-semibold tabular-nums">{data.reg.registeredCount}/25</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Pemain Asing</div>
            <div className="font-mono font-semibold tabular-nums">{data.reg.foreignCount}/{data.league.rules.maxForeignPlayers}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Homegrown</div>
            <div className="font-mono font-semibold tabular-nums">{data.reg.homegrownCount}/{data.league.rules.minHomegrown}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Slot U-21</div>
            <div className="font-mono font-semibold tabular-nums">{data.reg.u21Count}/{data.league.rules.u21SlotsRequired}</div>
          </div>
        </div>
        {data.reg.issues.length > 0 && (
          <ul className="space-y-1 text-xs text-amber-600 dark:text-amber-300 list-disc pl-4">
            {data.reg.issues.map((issue, idx) => (
              <li key={idx}>{issue}</li>
            ))}
          </ul>
        )}
      </Dialog>
    </div>
  );
}
