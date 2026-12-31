import { useState } from 'react';
import { X, Star } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';
import { useGameStore } from '../store/useGameStore';
import { attrColorClass, formatDate, formatMoney, formatScoutedAttr, formatScoutedCa, overallFromCa } from '../utils/format';
import {
  calculateAnnualWage,
  calculateMonthlyWage,
  formatRemainingContract,
  negotiationStatusLabel,
  roleLabelId,
} from '../engine/contractEngine';
import type { Player } from '../engine/types';
import { EntityPhoto } from './EntityPhoto';
import { ClubBadge } from './ClubBadge';
import { ConfirmDialog } from './ConfirmDialog';

type TabId = 'overview' | 'attributes' | 'stats' | 'contract' | 'history' | 'development';

export function PlayerProfileModal() {
  const {
    career,
    settings,
    selectedPlayerId,
    setSelectedPlayerId,
    setNegotiatingPlayerId,
    toggleShortlist,
    togglePlayerTransferList,
    togglePlayerLoanList,
    updatePlayerTrainingFocus,
    updatePlayerTrainingRoleTarget,
    updatePlayerMentor,
    resolveLoanOption,
    renewPlayerContract,
    promoteYouthPlayer,
    setCaptain,
    submitTransferOffer,
    setActiveView,
  } = useGameStore();

  const [tab, setTab] = useState<TabId>('overview');
  const [renewWage, setRenewWage] = useState<number>(0);
  const [renewYears, setRenewYears] = useState<number>(3);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    tone: 'danger' | 'warning' | 'primary';
    confirmLabel: string;
    action: () => void;
  } | null>(null);

  if (!selectedPlayerId || !career) return null;
  const player = career.players.find((p) => p.id === selectedPlayerId);
  if (!player) return null;

  const club = career.clubs.find((c) => c.id === player.clubId);
  const userClub = career.clubs.find((c) => c.id === career.userClubId);
  const isOwn = player.clubId === career.userClubId;
  const isShortlisted = career.shortlistIds.includes(player.id);
  const mentors = career.players.filter((p) => p.clubId === career.userClubId && p.id !== player.id && p.age >= 27);
  const avgRating = player.stats.appearances > 0 ? (player.stats.ratingSum / player.stats.appearances).toFixed(2) : '-';

  const technical: Array<[string, keyof Player['attributes']]> = [
    ['Finishing', 'finishing'], ['Passing', 'passing'], ['Dribbling', 'dribbling'],
    ['First Touch', 'firstTouch'], ['Crossing', 'crossing'], ['Long Shots', 'longShots'],
    ['Tackling', 'tackling'], ['Marking', 'marking'], ['Heading', 'heading'], ['Set Pieces', 'setPieces'],
  ];
  const mental: Array<[string, keyof Player['attributes']]> = [
    ['Decisions', 'decisions'], ['Vision', 'vision'], ['Positioning', 'positioning'],
    ['Composure', 'composure'], ['Anticipation', 'anticipation'], ['Work Rate', 'workRate'],
    ['Aggression', 'aggression'], ['Leadership', 'leadership'], ['Off the Ball', 'offTheBall'], ['Teamwork', 'teamwork'],
  ];
  const physical: Array<[string, keyof Player['attributes']]> = [
    ['Pace', 'pace'], ['Acceleration', 'acceleration'], ['Stamina', 'stamina'],
    ['Strength', 'strength'], ['Agility', 'agility'], ['Natural Fitness', 'naturalFitness'],
  ];
  const gkAttrs: Array<[string, keyof Player['attributes']]> = [
    ['Reflexes', 'reflexes'], ['Handling', 'handling'], ['Diving', 'diving'],
    ['Kicking', 'kicking'], ['One on Ones', 'oneOnOnes'], ['Command Area', 'commandArea'],
  ];

  const handleQuickBid = () => {
    if (!userClub) return;
    submitTransferOffer({
      playerId: player.id,
      playerName: player.name,
      fromClubId: player.clubId,
      fromClubName: club?.name ?? 'Bebas Transfer',
      toClubId: userClub.id,
      toClubName: userClub.name,
      type: player.clubId ? 'permanent' : 'free',
      fee: player.clubId ? Math.round(player.askingPrice * 0.96) : 0,
      installments: 0,
      addOns: 0,
      sellOnPct: 0,
      buyBackFee: 0,
      wage: Math.round(player.contract.wage * 1.15),
      contractYears: 3,
      signingOnFee: Math.round(player.contract.wage * 4),
      agentFee: Math.round(player.contract.wage * 2),
      releaseClause: Math.round(player.marketValue * 2.2),
      rolePromise: 'regular',
      direction: 'incoming',
    });
    setSelectedPlayerId(null);
    setActiveView('transfers');
  };

  return (
    <div className="pc-modal-backdrop fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={`Profil ${player.name}`}>
      <div className="pc-modal-panel w-full max-w-4xl max-h-[88vh] bg-white dark:bg-[var(--pc-surface)] border border-slate-200 dark:border-slate-700 rounded-lg flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <EntityPhoto career={career} kind="face" canonicalId={player.canonicalId} name={player.name} size={56} />
            <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400">#{player.shirtNumber || '-'}</span>
              <h2 className="text-xl font-bold tracking-tight">{player.name}</h2>
              <span className="text-xs font-mono text-slate-500">
                {player.primaryPosition}{player.secondaryPositions.length > 0 ? ` (${player.secondaryPositions.join(', ')})` : ''}
              </span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {club?.name ?? 'Bebas Transfer'} · {player.nationality} · {player.age} th · {player.heightCm} cm · Kaki {player.preferredFoot} · Pengetahuan Scout {player.scoutKnowledge}%
            </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isOwn && (
              <>
                <button
                  type="button"
                  onClick={() => toggleShortlist(player.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1 cursor-pointer ${
                    isShortlisted ? 'border-amber-500 text-amber-500 bg-amber-500/10' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" />
                  {isShortlisted ? 'Shortlist' : 'Simpan'}
                </button>
                <button
                  type="button"
                  onClick={handleQuickBid}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                >
                  Ajukan Tawaran
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setSelectedPlayerId(null)}
              aria-label="Tutup profil pemain"
              className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto">
          {([
            ['overview', 'Ringkasan'],
            ['attributes', 'Atribut'],
            ['stats', 'Statistik'],
            ['contract', 'Kontrak'],
            ['history', 'Riwayat'],
            ['development', 'Perkembangan'],
          ] as Array<[TabId, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === id
                  ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 font-semibold'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">OVR / Potensi</div>
                  <div className="font-mono text-lg font-bold tabular-nums mt-0.5 text-emerald-600 dark:text-emerald-400">
                    {formatScoutedCa(player.currentAbility, player.scoutKnowledge)} / {formatScoutedCa(player.potentialAbility, player.scoutKnowledge)}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">Nilai Pasar</div>
                  <div className="font-mono text-lg font-bold tabular-nums mt-0.5">{formatMoney(player.marketValue, settings.currency)}</div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">Kebugaran / Sharpness</div>
                  <div className="font-mono text-lg font-bold tabular-nums mt-0.5">{player.fitness}% / {player.sharpness}%</div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">Moral / Kepuasan</div>
                  <div className="font-mono text-lg font-bold tabular-nums mt-0.5">{player.morale}% / {player.happiness}%</div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="font-semibold text-sm">Kepribadian & Status</div>
                  <div className="flex justify-between"><span className="text-slate-500">Profesionalisme</span><span className="font-mono">{player.scoutKnowledge >= 70 ? player.personality.professionalism : '?'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Ambisi</span><span className="font-mono">{player.scoutKnowledge >= 70 ? player.personality.ambition : '?'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Loyalitas</span><span className="font-mono">{player.scoutKnowledge >= 70 ? player.personality.loyalty : '?'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Konsistensi (tersembunyi)</span><span className="font-mono">{player.scoutKnowledge >= 85 ? player.hidden.consistency : '?'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Laga Besar</span><span className="font-mono">{player.scoutKnowledge >= 85 ? player.hidden.bigMatches : '?'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Grup Sosial</span><span className="capitalize">{player.socialGroup}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Caps Internasional</span><span className="font-mono">{player.intlCaps} ({player.intlGoals} gol)</span></div>
                </div>

                {isOwn && (
                  <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="font-semibold text-sm">Tindakan Skuad</div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setCaptain(player.id, false)} className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer">
                        Jadikan Kapten
                      </button>
                      <button type="button" onClick={() => setCaptain(player.id, true)} className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer">
                        Wakil Kapten
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePlayerTransferList(player.id)}
                        className="pc-press px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                      >
                        {player.transferListed ? 'Hapus Daftar Jual' : 'Masukkan Daftar Jual'}
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePlayerLoanList(player.id)}
                        className="pc-press px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                      >
                        {player.loanListed ? 'Hapus Daftar Pinjam' : 'Tawarkan Pinjaman'}
                      </button>
                      {player.isYouth && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: `Promosikan ${player.name}?`,
                              description: 'Pemain akan dipindahkan permanen dari Akademi ke Skuad Utama dan dapat tampil di laga resmi.',
                              tone: 'primary',
                              confirmLabel: 'Promosikan',
                              action: () => promoteYouthPlayer(player.id),
                            })
                          }
                          className="pc-press px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-md cursor-pointer"
                        >
                          Promosi ke Tim Utama
                        </button>
                      )}
                      {player.isOnLoan && player.loanOptionFee && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: `Jalankan Opsi Beli ${player.name}?`,
                                description: `Klub akan membayar biaya opsi beli sebesar ${formatMoney(player.loanOptionFee!, settings.currency)} untuk mempermanenkan ${player.name}.`,
                                tone: 'primary',
                                confirmLabel: 'Beli Permanen',
                                action: () => resolveLoanOption(player.id, true),
                              })
                            }
                            className="pc-press px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-md cursor-pointer"
                          >
                            Jalankan Opsi Beli
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: `Kembalikan ${player.name} ke Klub Induk?`,
                                description: 'Masa peminjaman akan dihentikan lebih awal dan pemain kembali ke klub asalnya.',
                                tone: 'warning',
                                confirmLabel: 'Ya, Kembalikan',
                                action: () => resolveLoanOption(player.id, false),
                              })
                            }
                            className="pc-press px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                          >
                            Kembalikan ke Klub Induk
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'attributes' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {([
                ['Teknikal', technical],
                ['Mental', mental],
                ['Fisik', physical],
                ['Penjaga Gawang', gkAttrs],
              ] as const).map(([title, list]) => (
                <div key={title} className="space-y-2">
                  <div className="text-xs font-semibold text-slate-500 border-b border-slate-200 dark:border-slate-800 pb-1.5">{title}</div>
                  {list.map(([label, key]) => (
                    <div key={key} className="flex items-center justify-between text-xs py-0.5">
                      <span className="text-slate-600 dark:text-slate-400">{label}</span>
                      <span className={`font-mono tabular-nums ${player.scoutKnowledge >= 85 ? attrColorClass(player.attributes[key]) : 'text-slate-500'}`}>
                        {formatScoutedAttr(player.attributes[key], player.scoutKnowledge)}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {tab === 'stats' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              {[
                ['Penampilan', player.stats.appearances],
                ['Menit Bermain', player.stats.minutes],
                ['Gol', player.stats.goals],
                ['Assist', player.stats.assists],
                ['xG', player.stats.xg.toFixed(2)],
                ['Tembakan', player.stats.shots],
                ['Umpan Kunci', player.stats.keyPasses],
                ['Tekel', player.stats.tackles],
                ['Penyelamatan', player.stats.saves],
                ['Clean Sheet', player.stats.cleanSheets],
                ['Kartu Kuning / Merah', `${player.stats.yellowCards} / ${player.stats.redCards}`],
                ['Rating Rata-rata', avgRating],
              ].map(([label, val]) => (
                <div key={String(label)} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">{label}</div>
                  <div className="font-mono text-lg font-bold tabular-nums mt-1">{val}</div>
                </div>
              ))}
            </div>
          )}

          {tab === 'contract' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Gaji Mingguan</div>
                  <div className="font-mono text-base font-bold tabular-nums mt-1">{formatMoney(player.contract.wage, settings.currency)}</div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Gaji Bulanan</div>
                  <div className="font-mono text-base font-bold tabular-nums mt-1">{formatMoney(calculateMonthlyWage(player.contract.wage), settings.currency)}</div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Gaji Tahunan</div>
                  <div className="font-mono text-base font-bold tabular-nums mt-1">{formatMoney(calculateAnnualWage(player.contract.wage), settings.currency)}</div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Sisa Kontrak</div>
                  <div className="font-mono text-base font-bold mt-1">{formatRemainingContract(career.currentDate, player.contract.endDate)}</div>
                  <div className="text-[10px] text-slate-400">s/d {formatDate(player.contract.endDate, settings.language)}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500">Bonus Penampilan</div>
                  <div className="font-mono font-semibold mt-0.5">{formatMoney(player.contract.appearanceBonus || 0, settings.currency)}</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500">Bonus Gol</div>
                  <div className="font-mono font-semibold mt-0.5">{formatMoney(player.contract.goalBonus || 0, settings.currency)}</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500">Bonus Assist</div>
                  <div className="font-mono font-semibold mt-0.5">{formatMoney(player.contract.assistBonus || 0, settings.currency)}</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500">Bonus Loyalitas / Thn</div>
                  <div className="font-mono font-semibold mt-0.5">{formatMoney(player.contract.loyaltyBonus || 0, settings.currency)}</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500">Bonus Tanda Tangan</div>
                  <div className="font-mono font-semibold mt-0.5">{formatMoney(player.contract.signingOnFee || 0, settings.currency)}</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-slate-500">Klausul Rilis</div>
                  <div className="font-mono font-semibold mt-0.5">{formatMoney(player.contract.releaseClause, settings.currency)}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Agen: <strong className="text-slate-800 dark:text-slate-200">{player.contract.agentName}</strong> · Peran: <strong className="text-slate-800 dark:text-slate-200">{roleLabelId(player.squadRole)}</strong>
                </span>
                <span>
                  Status Negosiasi: <strong className="text-emerald-600 dark:text-emerald-400">{negotiationStatusLabel(player.contract.negotiationStatus)}</strong>
                </span>
              </div>

              {isOwn && (
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-sm">Negosiasi & Perpanjangan Kontrak</div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlayerId(null);
                        setNegotiatingPlayerId(player.id);
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                    >
                      Buka Negosiasi Lengkap
                    </button>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3 items-end">
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-500">Gaji Baru / pekan (€)</span>
                      <input
                        type="number"
                        value={renewWage || Math.round(player.contract.wage * 1.1)}
                        onChange={(e) => setRenewWage(Number(e.target.value))}
                        className="w-full px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-500 font-medium">Target Peran Pengembangan</span>
                      <select
                        value={player.trainingRoleTarget ?? ''}
                        onChange={(e) => updatePlayerTrainingRoleTarget(player.id, e.target.value ? e.target.value as Player['trainingRoleTarget'] : undefined)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                      >
                        <option value="">Tidak ada target</option>
                        <option value="CD">Center Back</option>
                        <option value="FB">Full Back</option>
                        <option value="WB">Wing Back</option>
                        <option value="DM_HOLD">Holding Midfielder</option>
                        <option value="DLP">Deep-Lying Playmaker</option>
                        <option value="CM_SUP">Box-to-Box Midfielder</option>
                        <option value="AP">Advanced Playmaker</option>
                        <option value="W">Winger</option>
                        <option value="AF">Advanced Forward</option>
                        <option value="GK_TRAD">Traditional Goalkeeper</option>
                        <option value="SK">Sweeper Keeper</option>
                      </select>
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-500">Durasi (tahun)</span>
                      <select
                        value={renewYears}
                        onChange={(e) => setRenewYears(Number(e.target.value))}
                        className="w-full px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                      >
                        {[1, 2, 3, 4, 5].map((y) => <option key={y} value={y}>{y} tahun</option>)}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => renewPlayerContract(player.id, renewWage || Math.round(player.contract.wage * 1.1), renewYears)}
                      className="px-4 py-2 text-xs font-semibold rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 cursor-pointer"
                    >
                      Ajukan Cepat
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-4">
              {player.careerHistory.length === 0 ? (
                <div className="text-sm text-slate-500 py-4">Riwayat transfer & musim akan muncul setelah perpindahan klub atau tutup musim.</div>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-2 text-left">Musim</th>
                      <th className="py-2 text-left">Klub</th>
                      <th className="py-2 text-right">Tampil</th>
                      <th className="py-2 text-right">Gol</th>
                      <th className="py-2 text-right">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {player.careerHistory.map((h, i) => (
                      <tr key={i}>
                        <td className="py-2 font-mono">{h.season}</td>
                        <td className="py-2 font-medium">
                          <ClubBadge career={career} clubName={h.clubName} size={16} />
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">{h.appearances}</td>
                        <td className="py-2 text-right font-mono tabular-nums">{h.goals}</td>
                        <td className="py-2 text-right font-mono tabular-nums">{h.avgRating.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {player.injuryHistory.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-500 mb-2">Riwayat Cedera</div>
                  <div className="space-y-1 text-xs">
                    {player.injuryHistory.map((ih, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>{ih.type}</span>
                        <span className="font-mono text-slate-500">{ih.date} · {ih.weeks} pekan</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'development' && (
            <div className="space-y-5">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={player.devHistory.map((d) => ({ date: d.date.slice(5), ovr: overallFromCa(d.ca) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="ovr" name="OVR" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              {isOwn && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-500 font-medium">Fokus Latihan Individu</span>
                    <select
                      value={player.trainingFocus}
                      onChange={(e) => updatePlayerTrainingFocus(player.id, e.target.value as Player['trainingFocus'])}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                    >
                      <option value="balanced">Seimbang</option>
                      <option value="attacking">Penyerangan</option>
                      <option value="defending">Pertahanan</option>
                      <option value="technical">Teknikal</option>
                      <option value="physical">Fisik</option>
                      <option value="mental">Mental</option>
                      <option value="goalkeeping">Kiper</option>
                      <option value="setPieces">Bola Mati</option>
                    </select>
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-500 font-medium">Mentor Senior</span>
                    <select
                      value={player.mentorId ?? ''}
                      onChange={(e) => updatePlayerMentor(player.id, e.target.value || null)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                    >
                      <option value="">Tidak ada mentor</option>
                      {mentors.map((m) => (
                        <option key={m.id} value={m.id}>{m.name} ({m.age} th · Prof {m.personality.professionalism})</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          confirmState?.action();
          setConfirmState(null);
        }}
      />
    </div>
  );
}
