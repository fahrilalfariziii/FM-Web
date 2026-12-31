import { useEffect, useState } from 'react';
import { Ticket } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useGameStore } from '../store/useGameStore';
import {
  calculateFfpStatus,
  calculateProjectedAnnualRevenue,
  calculateWeeklyStaffWages,
  calculateWeeklyWageBill,
  facilityLabel,
  facilityUpgradeCost,
  facilityUpgradeWeeks,
  getFacilityLevelSpec,
  getFacilityUpgradeDelta,
} from '../engine/financeEngine';
import type { FacilityType } from '../engine/types';
import { formatDate, formatMoney } from '../utils/format';
import { ClubCrest } from './ClubCrest';
import { ClubBadge } from './ClubBadge';
import { ConfirmDialog } from './ConfirmDialog';
import { WageManagementView } from './WageManagementView';
import { getClubAssetUrl } from '../utils/assets';
import { EntityPhoto } from './EntityPhoto';
import { Dialog } from './Dialog';

export function ClubFinanceView() {
  const {
    career,
    settings,
    adjustBudgetSlider,
    updateTicketPrice,
    startFacilityUpgrade,
    toggleDelegation,
    hireStaffMember,
    fireStaffMember,
    renewStaffContract,
    hostCommunityEvent,
    forceBoardSale,
    applyForJob,
    resignOrRetire,
    activeRoute,
    navigateTo,
  } = useGameStore();
  const [tab, setTab] = useState<'overview' | 'finance' | 'wages' | 'facilities' | 'staff' | 'supporters' | 'jobs'>('overview');
  const [forcedSalePlayerId, setForcedSalePlayerId] = useState('');
  const [ticketOpen, setTicketOpen] = useState(false);
  const [expandedFacilityType, setExpandedFacilityType] = useState<FacilityType | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    details?: Array<{ label: string; value: string }>;
    tone: 'danger' | 'warning' | 'primary';
    confirmLabel: string;
    action: () => void;
  } | null>(null);

  useEffect(() => {
    const map: Record<string, typeof tab> = {
      'club.board': 'overview',
      'club.finance': 'finance',
      'club.wages': 'wages',
      'club.facilities': 'facilities',
      'club.staff': 'staff',
      'club.supporters': 'supporters',
      'club.jobs': 'jobs',
    };
    if (map[activeRoute]) setTab(map[activeRoute]);
  }, [activeRoute]);

  if (!career) return null;
  const club = career.clubs.find((c) => c.id === career.userClubId)!;
  const facilities = career.facilities.filter((f) => f.clubId === club.id);
  const clubStaff = career.staff.filter((s) => s.clubId === club.id);
  const forcedSaleCandidates = career.players
    .filter((p) => p.clubId === club.id && !p.isYouth)
    .sort((a, b) => b.marketValue - a.marketValue);
  const freeStaff = career.staff.filter((s) => s.clubId === null).slice(0, 10);
  const weeklyPlayerWages = calculateWeeklyWageBill(career.players, club.id);
  const weeklyStaffWages = calculateWeeklyStaffWages(career.staff, club.id);
  const projectedRevenue = calculateProjectedAnnualRevenue(club);
  const ffp = calculateFfpStatus(club, career.players);

  const ledgerSummary = [
    { label: 'Pemasukan', total: career.financeLedger.filter((t) => t.clubId === club.id && t.amount > 0).reduce((s, t) => s + t.amount, 0) },
    { label: 'Pengeluaran', total: Math.abs(career.financeLedger.filter((t) => t.clubId === club.id && t.amount < 0).reduce((s, t) => s + t.amount, 0)) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ClubCrest crest={club.crest} size={40} imageUrl={getClubAssetUrl(career, club.canonicalId)} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="pc-title">{club.name}</h1>
              <button type="button" onClick={() => setTicketOpen(true)} className="pc-btn">
                <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
                Tiket & Fasilitas
              </button>
            </div>
            <div className="text-xs text-slate-500">
              {club.city} · Berdiri {club.founded} · {club.stadiumName} ({club.stadiumCapacity.toLocaleString('id-ID')} kursi)
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/70">
          {([
            ['overview', 'Dewan Direksi'],
            ['finance', 'Keuangan'],
            ['wages', 'Manajemen Gaji'],
            ['facilities', 'Stadion & Fasilitas'],
            ['staff', 'Staf'],
            ['supporters', 'Suporter'],
            ['jobs', 'Karier & Lowongan'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                const routeMap = {
                  overview: 'club.board',
                  finance: 'club.finance',
                  wages: 'club.wages',
                  facilities: 'club.facilities',
                  staff: 'club.staff',
                  supporters: 'club.supporters',
                  jobs: 'club.jobs',
                } as const;
                navigateTo(routeMap[id]);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === id ? 'bg-white dark:bg-[var(--pc-surface)] text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-5 pc-panel space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Kepercayaan Dewan Direksi</h2>
              <span className="font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{club.boardConfidence}/100</span>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={club.boardConfidenceHistory.map((h) => ({ date: h.date.slice(5), val: h.value }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="val" name="Kepercayaan Dewan" stroke="#10b981" strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">Target Musim Ini</div>
              {club.boardObjectives.map((obj) => (
                <div key={obj.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800/60 last:border-0">
                  <span>{obj.title}</span>
                  <span className={`font-mono font-semibold uppercase ${obj.status === 'on_track' || obj.status === 'achieved' ? 'text-emerald-500' : obj.status === 'at_risk' ? 'text-amber-500' : 'text-rose-500'}`}>
                    {({ on_track: 'Sesuai Target', achieved: 'Tercapai', at_risk: 'Berisiko', failed: 'Gagal' } as Record<string, string>)[obj.status] ?? obj.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 p-5 pc-panel space-y-2.5 text-xs">
            <h2 className="text-sm font-semibold mb-2">Identitas & Kepemilikan</h2>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"><span className="text-slate-500">Pemilik</span><span className="font-medium">{club.ownerName}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"><span className="text-slate-500">Presiden</span><span className="font-medium">{club.presidentName}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"><span className="text-slate-500">Status Klub</span><span>{club.status === 'professional' ? 'Profesional' : 'Semi-Profesional'}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"><span className="text-slate-500">Filosofi</span><span>{({ attacking: 'Menyerang', possession: 'Penguasaan Bola', counter: 'Serangan Balik', youth: 'Pengembangan Muda', pragmatic: 'Pragmatis', direct: 'Permainan Langsung' } as Record<string, string>)[club.philosophy] ?? club.philosophy}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"><span className="text-slate-500">Mood Suporter</span><span className="font-mono">{club.supporterMood}%</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"><span className="text-slate-500">Basis Fans</span><span className="font-mono tabular-nums">{club.fanBase.toLocaleString('id-ID')}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"><span className="text-slate-500">Reputasi Klub</span><span className="font-mono">{club.reputation}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Dukungan Pemilik</span>
              <span className="font-mono">{club.ownerInvestmentLevel ?? 55}/100</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Ultimatum Dewan</span>
              <span className={club.boardUltimatumActive ? 'font-semibold text-rose-500' : 'text-slate-500'}>
                {club.boardUltimatumActive
                  ? `Aktif s/d ${formatDate(club.boardUltimatumDeadlineDate ?? career.currentDate, settings.language)}`
                  : `${club.boardUltimatumFailures ?? 0} kegagalan berturut-turut`}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500">Kepatuhan Anggaran Gaji</span>
              <span className={`font-mono font-semibold ${weeklyPlayerWages + weeklyStaffWages > club.wageBudget ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {weeklyPlayerWages + weeklyStaffWages > club.wageBudget ? 'Melebihi Batas' : 'Aman'}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <label className="block space-y-1">
                <span className="text-slate-500">Instruksi Penjualan Paksa Dewan</span>
                <select
                  value={forcedSalePlayerId}
                  onChange={(event) => setForcedSalePlayerId(event.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)]"
                >
                  <option value="">Pilih pemain</option>
                  {forcedSaleCandidates.map((player) => (
                    <option key={player.id} value={player.id}>
                      {player.name} ({player.primaryPosition} · {formatMoney(player.marketValue, settings.currency)})
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={!forcedSalePlayerId}
                onClick={() =>
                  setConfirmState({
                    title: 'Laksanakan Penjualan Paksa Dewan?',
                    description: 'Dewan akan menjual pemain pilihan ke klub dengan anggaran dan jendela transfer yang sesuai. Kepercayaan dewan serta mood suporter dapat turun.',
                    tone: 'warning',
                    confirmLabel: 'Jual Pemain',
                    action: () => forceBoardSale(forcedSalePlayerId),
                  })
                }
                className="w-full py-2 text-xs font-semibold rounded-lg border border-rose-500/50 text-rose-500 disabled:opacity-50 cursor-pointer"
              >
                Eksekusi Penjualan Paksa
              </button>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('club.wages')}
              className="w-full mt-2 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Buka Manajemen Gaji & Kontrak
            </button>
          </div>
        </div>
      )}

      {tab === 'finance' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 pc-panel">
              <div className="text-xs text-slate-500">Saldo Kas</div>
              <div className={`font-mono text-xl font-bold tabular-nums mt-1 ${club.balance < 0 ? 'text-rose-500' : ''}`}>{formatMoney(club.balance, settings.currency)}</div>
            </div>
            <div className="p-4 pc-panel">
              <div className="text-xs text-slate-500">Proyeksi Pendapatan / Thn</div>
              <div className="font-mono text-xl font-bold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">{formatMoney(projectedRevenue, settings.currency)}</div>
            </div>
            <div className="p-4 pc-panel">
              <div className="text-xs text-slate-500">Beban Gaji / Pekan</div>
              <div className="font-mono text-xl font-bold tabular-nums mt-1">{formatMoney(weeklyPlayerWages + weeklyStaffWages, settings.currency)}</div>
            </div>
            <div className="p-4 pc-panel">
              <div className="text-xs text-slate-500">Status FFP (Gaji/Pendapatan)</div>
              <div className={`font-mono text-xl font-bold tabular-nums mt-1 ${ffp.compliant ? 'text-emerald-500' : 'text-rose-500'}`}>
                {(ffp.ratio * 100).toFixed(0)}% · {ffp.compliant ? 'Patuh' : 'Waspada'}
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 p-5 pc-panel space-y-4">
              <h2 className="text-sm font-semibold">Penyesuaian Anggaran & Harga Tiket</h2>
              <div className="space-y-3 text-xs">
                <div className="flex justify-between">
                  <span>Transfer: <span className="font-mono font-semibold">{formatMoney(club.transferBudget, settings.currency)}</span></span>
                  <span>Plafon Gaji: <span className="font-mono font-semibold">{formatMoney(club.wageBudget, settings.currency)}/mgg</span></span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => adjustBudgetSlider(500_000)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                    Geser €500K ke Gaji
                  </button>
                  <button type="button" onClick={() => adjustBudgetSlider(-500_000)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                    Geser €500K ke Transfer
                  </button>
                  <button type="button" onClick={() => navigateTo('club.wages')} className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer">
                    Kelola Gaji Pemain
                  </button>
                </div>
                <label className="block pt-2 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Harga Tiket Rata-rata (€)</span>
                    <span className="font-mono font-semibold">€{club.ticketPrice}</span>
                  </div>
                  <input type="range" min={8} max={120} value={club.ticketPrice} onChange={(e) => updateTicketPrice(Number(e.target.value))} className="w-full accent-emerald-600" />
                </label>
              </div>
              <div className="h-44 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ledgerSummary}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="total" name="Total (€)" fill="#10b981" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-6 p-5 pc-panel space-y-3 text-xs">
              <h2 className="text-sm font-semibold">Sponsor & Pinjaman</h2>
              {club.sponsors.map((sp) => (
                <div key={sp.id} className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="font-semibold">{sp.name}</div>
                    <div className="text-slate-500 capitalize">Sponsor {sp.type} · s/d {formatDate(sp.endDate, settings.language)}</div>
                  </div>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">{formatMoney(sp.annualValue, settings.currency)}/thn</span>
                </div>
              ))}
              {club.loans.length === 0 ? (
                <div className="text-slate-500 pt-2">Klub tidak memiliki utang bank aktif.</div>
              ) : (
                club.loans.map((ln) => (
                  <div key={ln.id} className="flex justify-between py-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="font-semibold">{ln.lender}</div>
                      <div className="text-slate-500">Bunga {ln.interestRatePct}% · Cicilan {formatMoney(ln.weeklyPayment, settings.currency)}/mgg</div>
                    </div>
                    <span className="font-mono text-rose-500">{formatMoney(ln.remaining, settings.currency)}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pc-panel overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">Buku Besar Keuangan (Audit Ledger)</div>
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pl-4 text-left">Tanggal</th>
                    <th className="py-2 px-2 text-left">Kategori</th>
                    <th className="py-2 px-2 text-left">Deskripsi</th>
                    <th className="py-2 px-2 text-right">Nominal</th>
                    <th className="py-2 pr-4 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {career.financeLedger.filter((t) => t.clubId === club.id).slice(0, 40).map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2 pl-4 font-mono text-slate-500">{tx.date}</td>
                      <td className="py-2 px-2">{({ matchday: 'Tiket Laga', wages: 'Gaji Pemain', staff_wages: 'Gaji Staf', contract_bonus: 'Bonus Kontrak', sponsor: 'Sponsor', merchandise: 'Merchandise', broadcast: 'Hak Siar', transfer_in: 'Transfer Masuk', transfer_out: 'Transfer Keluar', agent_fee: 'Biaya Agen', facility: 'Fasilitas', prize: 'Hadiah', loan_repayment: 'Cicilan Pinjaman', loan_interest: 'Bunga Pinjaman', other: 'Lainnya' } as Record<string, string>)[tx.category] ?? tx.category.replace('_', ' ')}</td>
                      <td className="py-2 px-2">{tx.description}</td>
                      <td className={`py-2 px-2 text-right font-mono tabular-nums ${tx.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                        {tx.amount >= 0 ? '+' : ''}{formatMoney(tx.amount, settings.currency)}
                      </td>
                      <td className="py-2 pr-4 text-right font-mono tabular-nums">{formatMoney(tx.balanceAfter, settings.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'wages' && <WageManagementView />}

      {tab === 'facilities' && (
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {facilities.map((f) => {
              const cost = facilityUpgradeCost(f.type, f.level);
              const weeks = facilityUpgradeWeeks(f.type, f.level);
              const upgrading = Boolean(f.upgradeFinishDate);
              const spec = getFacilityLevelSpec(f.type, f.level, club);
              const nextDeltas = getFacilityUpgradeDelta(f.type, f.level, club);
              const isExpanded = expandedFacilityType === f.type;
              return (
                <div key={f.id} className="p-5 bg-white dark:bg-[var(--pc-surface)] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{facilityLabel(f.type)}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{spec.tierTitle.split('·')[1]?.trim()} · Kondisi {f.condition}%</div>
                      </div>
                      <div className="font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                        Lv.{f.level}/10
                      </div>
                    </div>

                    <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 transition-[width] duration-300" style={{ width: `${f.level * 10}%` }} />
                    </div>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-2 py-2.5 border-y border-slate-100 dark:border-slate-800 text-xs">
                      <div>
                        <div className="text-slate-500">{spec.primaryStatLabel}</div>
                        <div className="font-mono font-semibold tabular-nums mt-0.5">{spec.primaryStatValue}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">{spec.secondaryStatLabel}</div>
                        <div className="font-mono font-semibold tabular-nums mt-0.5">{spec.secondaryStatValue}</div>
                      </div>
                    </div>

                    <div className="space-y-1 text-xs">
                      <div className="text-slate-500">Aktif saat ini: <span className="text-slate-700 dark:text-slate-300">{spec.unlocks}</span></div>
                      {f.level < 10 && (
                        <div className="pt-1 space-y-1">
                          <div className="font-medium text-emerald-700 dark:text-emerald-400">Manfaat upgrade ke Lv.{f.level + 1}:</div>
                          <ul className="space-y-0.5 text-slate-600 dark:text-slate-300 list-disc pl-4">
                            {nextDeltas.map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    {upgrading ? (
                      <div className="text-xs text-amber-600 dark:text-amber-400 font-medium py-1.5">
                        Sedang dibangun ke Lv.{f.upgradeTargetLevel} · Selesai {formatDate(f.upgradeFinishDate!, settings.language)}
                      </div>
                    ) : f.level >= 10 ? (
                      <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium py-1.5">Level Maksimal Tercapai</div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            title: `Upgrade ${facilityLabel(f.type)} ke Level ${f.level + 1}?`,
                            description: nextDeltas.join(' · '),
                            tone: 'primary',
                            confirmLabel: 'Mulai Pembangunan',
                            details: [
                              { label: 'Biaya Proyek', value: formatMoney(cost, settings.currency) },
                              { label: 'Estimasi Waktu', value: `${weeks} pekan` },
                              { label: 'Saldo Klub Saat Ini', value: formatMoney(club.balance, settings.currency) },
                              { label: 'Sisa Saldo Setelah Proyek', value: formatMoney(club.balance - cost, settings.currency) },
                            ],
                            action: () => startFacilityUpgrade(f.type),
                          })
                        }
                        className="pc-press w-full py-2 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition-colors"
                      >
                        Upgrade ke Lv.{f.level + 1} · {formatMoney(cost, settings.currency)} ({weeks} mgg)
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedFacilityType(isExpanded ? null : f.type)}
                      className="w-full py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-md cursor-pointer transition-colors"
                    >
                      {isExpanded ? 'Tutup Roadmap Level' : 'Lihat Roadmap Level 1–10'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {expandedFacilityType && (
            <div className="pc-modal-panel p-5 bg-white dark:bg-[var(--pc-surface)] border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Roadmap {facilityLabel(expandedFacilityType)} (Level 1–10)</h2>
                  <p className="text-xs text-slate-500">Perbandingan dampak & fasilitas yang dibuka pada setiap level.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedFacilityType(null)}
                  className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
                >
                  Tutup
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3 text-left">Level</th>
                      <th className="py-2 px-3 text-left">Fasilitas Dibuka</th>
                      <th className="py-2 px-3 text-right">Dampak Utama</th>
                      <th className="py-2 px-3 text-right">Dampak Sekunder</th>
                      <th className="py-2 pl-3 text-right">Biaya Upgrade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {Array.from({ length: 10 }, (_, idx) => idx + 1).map((lv) => {
                      const currentFac = facilities.find((fac) => fac.type === expandedFacilityType);
                      const isCurrent = currentFac?.level === lv;
                      const previewClub = expandedFacilityType === 'stadium' && currentFac
                        ? { ...club, stadiumCapacity: Math.max(4000, club.stadiumCapacity + (lv - currentFac.level) * 4500) }
                        : club;
                      const rowSpec = getFacilityLevelSpec(expandedFacilityType, lv, previewClub);
                      const costLv = lv === 1 ? 0 : facilityUpgradeCost(expandedFacilityType, lv - 1);
                      return (
                        <tr key={lv} className={isCurrent ? 'bg-emerald-500/8 font-medium' : ''}>
                          <td className="py-2 pr-3 font-mono tabular-nums whitespace-nowrap">
                            Lv.{lv}{isCurrent ? ' (Saat ini)' : ''}
                          </td>
                          <td className="py-2 px-3">{rowSpec.unlocks}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">{rowSpec.primaryStatValue}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">{rowSpec.secondaryStatValue}</td>
                          <td className="py-2 pl-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-500">
                            {lv === 1 ? 'Awal' : formatMoney(costLv, settings.currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'staff' && (
        <div className="space-y-5">
          <div className="p-4 pc-panel space-y-3">
            <h2 className="text-sm font-semibold">Delegasi Tugas ke Staf</h2>
            <div className="flex flex-wrap gap-4 text-xs">
              {([
                ['delegateTransfers', 'Delegasi Transfer'],
                ['delegateTraining', 'Delegasi Latihan'],
                ['delegatePress', 'Delegasi Konferensi Pers'],
                ['delegateYouth', 'Delegasi Akademi'],
                ['delegateScouting', 'Delegasi Scouting'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={club.delegation[key]} onChange={() => toggleDelegation(key)} className="accent-emerald-600" />
                  {label}
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Delegasi aktif akan dijalankan dalam loop mingguan: staf menjalankan tugas terpilih, hasil muncul di laporan, inbox, dan pembaruan klub.
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="pc-panel overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">Staf Klub Saat Ini ({clubStaff.length})</div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {clubStaff.map((s) => (
                  <div key={s.id} className="p-3.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <EntityPhoto career={career} kind="face" canonicalId={s.canonicalId} name={s.name} size={36} />
                      <div>
                        <div className="font-semibold">{s.name}</div>
                        <div className="text-slate-500 capitalize">{s.role.replace(/_/g, ' ')} · Rating {s.rating}/20 · {formatMoney(s.wage, settings.currency)}/mgg</div>
                        <div className="text-slate-500 mt-0.5">Kontrak s/d {formatDate(s.contractEnd, settings.language)}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => renewStaffContract(s.id, Math.round(s.wage * 1.1), 2)}
                        className="px-2.5 py-1 border border-emerald-500/50 text-emerald-600 dark:text-emerald-400 rounded cursor-pointer"
                      >
                        Perbarui 2 th
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            title: `Lepas Staf ${s.name}?`,
                            description: `Mengakhiri kontrak ${s.name} (${s.role.replace(/_/g, ' ')}) akan segera menghapusnya dari struktur staf klub Anda.`,
                            tone: 'warning',
                            confirmLabel: 'Ya, Lepas Staf',
                            action: () => fireStaffMember(s.id),
                          })
                        }
                        className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 hover:border-rose-500 hover:text-rose-500 rounded cursor-pointer"
                      >
                        Lepas
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pc-panel overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">Bursa Staf Tersedia</div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {freeStaff.map((s) => (
                  <div key={s.id} className="p-3.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <EntityPhoto career={career} kind="face" canonicalId={s.canonicalId} name={s.name} size={36} />
                      <div>
                        <div className="font-semibold">{s.name}</div>
                        <div className="text-slate-500 capitalize">{s.role.replace(/_/g, ' ')} · Rating {s.rating}/20 · {formatMoney(s.wage, settings.currency)}/mgg</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          title: `Rekrut ${s.name}?`,
                          description: `Menambah ${s.name} (${s.role.replace(/_/g, ' ')}) ke struktur staf klub Anda.`,
                          tone: 'primary',
                          confirmLabel: 'Ya, Rekrut Staf',
                          details: [
                            { label: 'Rating', value: `${s.rating}/20` },
                            { label: 'Gaji Mingguan', value: formatMoney(s.wage, settings.currency) },
                            { label: 'Kontrak Hingga', value: formatDate(s.contractEnd, settings.language) },
                          ],
                          action: () => hireStaffMember(s.id),
                        })
                      }
                      className="pc-press px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md font-semibold cursor-pointer"
                    >
                      Rekrut
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'jobs' && (
        <div className="space-y-5">
          <div className="p-5 pc-panel flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-base font-bold">{career.manager.name}</div>
              <div className="text-xs text-slate-500 mt-0.5">
                Reputasi {career.manager.reputation}/100 · Rekor {career.manager.careerWins}M–{career.manager.careerDraws}S–{career.manager.careerLosses}K · Hall of Fame {career.manager.hallOfFamePoints} poin
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: 'Mengundurkan Diri dari Klub?',
                    description: `Anda akan meninggalkan posisi manajer ${club.name} dan masuk ke bursa manajer bebas (Mode Journeyman).`,
                    tone: 'warning',
                    confirmLabel: 'Ya, Mengundurkan Diri',
                    action: () => resignOrRetire(false),
                  })
                }
                className="px-3 py-1.5 text-xs border border-amber-500/50 text-amber-600 dark:text-amber-400 rounded-lg cursor-pointer"
              >
                Mengundurkan Diri
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: 'Pensiun dari Karier Ini?',
                    description: 'Tindakan ini mengakhiri peran aktif manajer pada save karier ini. Pastikan Anda sudah menyimpan cadangan .json.gz jika ingin mengulang.',
                    tone: 'danger',
                    confirmLabel: 'Ya, Pensiun',
                    action: () => resignOrRetire(true),
                  })
                }
                className="px-3 py-1.5 text-xs border border-rose-500/50 text-rose-500 rounded-lg cursor-pointer"
              >
                Pensiun Karier
              </button>
            </div>
          </div>

          <div className="pc-panel divide-y divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3 text-sm font-semibold">Lowongan Klub Tersedia (Mode Journeyman)</div>
            {career.jobVacancies.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">Tidak ada lowongan terbuka saat ini.</div>
            ) : (
              career.jobVacancies.map((v) => (
                <div key={v.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="text-sm font-semibold flex flex-wrap items-center gap-1.5">
                      <ClubBadge career={career} clubId={v.clubId} clubName={v.clubName} size={22} textClassName="font-semibold" />
                      <span className="text-slate-500 font-normal">({v.leagueName})</span>
                    </div>
                    <div className="text-slate-500 mt-0.5">Budget {formatMoney(v.transferBudget, settings.currency)} · Syarat Reputasi: {v.minManagerReputation} · {v.reason}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyForJob(v.id)}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                  >
                    Lamar Posisi
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
      {tab === 'supporters' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-5 pc-panel space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Sentimen & Basis Suporter</h2>
              <span className={`font-mono text-lg font-bold tabular-nums ${club.supporterMood >= 65 ? 'text-emerald-600 dark:text-emerald-400' : club.supporterMood >= 45 ? 'text-amber-500' : 'text-rose-500'}`}>
                {club.supporterMood}%
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${club.supporterMood >= 65 ? 'bg-emerald-500' : club.supporterMood >= 45 ? 'bg-amber-500' : 'bg-rose-500'}`}
                style={{ width: `${Math.min(100, Math.max(0, club.supporterMood))}%` }}
              />
            </div>
            <div className="grid sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Total Basis Fans</div>
                <div className="font-mono text-base font-bold tabular-nums mt-1">{club.fanBase.toLocaleString('id-ID')}</div>
              </div>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Kapasitas Stadion</div>
                <div className="font-mono text-base font-bold tabular-nums mt-1">{club.stadiumCapacity.toLocaleString('id-ID')}</div>
              </div>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Harga Tiket Rata-rata</div>
                <div className="font-mono text-base font-bold tabular-nums mt-1">€{club.ticketPrice}</div>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {club.ticketPrice <= 28
                ? 'Suporter sangat mengapresiasi harga tiket yang terjangkau sehingga atmosfer kandang lebih penuh.'
                : club.ticketPrice <= 55
                ? 'Harga tiket dinilai wajar oleh sebagian besar suporter selama performa tim tetap kompetitif.'
                : 'Harga tiket tergolong tinggi; sebagian suporter mengharapkan trofi atau permainan menyerang untuk membenarkannya.'}
            </p>
            <button
              type="button"
              onClick={() => navigateTo('club.finance')}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Atur Harga Tiket di Keuangan
            </button>
            <div className="grid sm:grid-cols-3 gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: 'Adakan Hari Terbuka Akademi?',
                    description: 'Meningkatkan mood suporter dan memperkuat ikatan komunitas lokal.',
                    tone: 'primary',
                    confirmLabel: 'Selenggarakan',
                    details: [{ label: 'Biaya Acara', value: '€25,000' }],
                    action: () => hostCommunityEvent('academy'),
                  })
                }
                className="pc-press px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-md hover:border-emerald-500 cursor-pointer"
              >
                Hari Terbuka Akademi (€25K)
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: 'Jalankan Program Amal?',
                    description: 'Meningkatkan kepercayaan suporter dan citra positif klub.',
                    tone: 'primary',
                    confirmLabel: 'Selenggarakan',
                    details: [{ label: 'Biaya Acara', value: '€40,000' }],
                    action: () => hostCommunityEvent('charity'),
                  })
                }
                className="pc-press px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-md hover:border-emerald-500 cursor-pointer"
              >
                Program Amal (€40K)
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: 'Adakan Temu Suporter?',
                    description: 'Meredam ketegangan suporter dan menaikkan atmosfer kandang.',
                    tone: 'primary',
                    confirmLabel: 'Selenggarakan',
                    details: [{ label: 'Biaya Acara', value: '€18,000' }],
                    action: () => hostCommunityEvent('fan_meeting'),
                  })
                }
                className="pc-press px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-md hover:border-emerald-500 cursor-pointer"
              >
                Temu Suporter (€18K)
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 p-5 pc-panel space-y-3 text-xs">
            <h2 className="text-sm font-semibold">Ekspektasi & Atmosfer</h2>
            <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Stadion Kandang</span>
              <span className="font-medium">{club.stadiumName}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Gaya yang Diharapkan</span>
              <span className="font-medium">{({ attacking: 'Menyerang', possession: 'Penguasaan Bola', counter: 'Serangan Balik', youth: 'Pengembangan Muda', pragmatic: 'Pragmatis', direct: 'Permainan Langsung' } as Record<string, string>)[club.philosophy] ?? club.philosophy}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Laga Rival Terdekat</span>
              <span className="font-medium">
                {career.fixtures.find((f) => !f.played && f.isDerby && (f.homeClubId === club.id || f.awayClubId === club.id))
                  ? formatDate(career.fixtures.find((f) => !f.played && f.isDerby && (f.homeClubId === club.id || f.awayClubId === club.id))!.date, settings.language)
                  : 'Tidak terjadwal'}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-500">Status Dukungan</span>
              <span className={`font-semibold ${club.supporterMood >= 65 ? 'text-emerald-600 dark:text-emerald-400' : club.supporterMood >= 45 ? 'text-amber-500' : 'text-rose-500'}`}>
                {club.supporterMood >= 65 ? 'Solid & Antusias' : club.supporterMood >= 45 ? 'Waspada' : 'Kritis'}
              </span>
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={ticketOpen}
        onClose={() => setTicketOpen(false)}
        title="Konfirmasi Tiket & Fasilitas"
        description="Atur harga tiket kandang dan cek kesiapan fasilitas klub."
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setTab('facilities');
                navigateTo('club.facilities');
                setTicketOpen(false);
              }}
              className="pc-btn"
            >
              Buka Fasilitas
            </button>
            <button type="button" onClick={() => setTicketOpen(false)} className="pc-btn pc-btn-primary">
              Tutup
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Saldo Kas</div>
            <div className="font-mono font-semibold tabular-nums">{formatMoney(club.balance, settings.currency)}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)]">
            <div className="text-slate-500">Proyeksi Pendapatan</div>
            <div className="font-mono font-semibold tabular-nums">{formatMoney(projectedRevenue, settings.currency)}</div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)] col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Harga Tiket Kandang</span>
              <span className="font-mono font-semibold tabular-nums">€{club.ticketPrice}</span>
            </div>
            <input
              type="range"
              min={8}
              max={120}
              aria-label="Harga tiket kandang"
              value={club.ticketPrice}
              onChange={(e) => updateTicketPrice(Number(e.target.value))}
              className="w-full mt-2 accent-emerald-600"
            />
            <div className="text-[11px] text-slate-500 mt-1">
              {club.ticketPrice <= 28
                ? 'Terjangkau: atmosfer kandang lebih penuh.'
                : club.ticketPrice <= 55
                ? 'Wajar untuk performa kompetitif.'
                : 'Tinggi: suporter menuntut hasil bagus.'}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-[var(--pc-border)] col-span-2">
            <div className="text-slate-500 mb-1.5">Kepatuhan FFP (rasio gaji/pendapatan)</div>
            <div className={`font-semibold ${ffp.compliant ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
              {Math.round(ffp.ratio * 100)}% · {ffp.compliant ? 'Patuh' : 'Melampaui batas'}
            </div>
          </div>
        </div>
        <div className="space-y-1.5 text-xs">
          <div className="font-semibold text-slate-900 dark:text-slate-100">Fasilitas Klub</div>
          {facilities.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-2 py-1 border-b border-[var(--pc-border)] last:border-0">
              <span>{facilityLabel(f.type)}</span>
              <span className="font-mono tabular-nums text-slate-500">
                Lv {f.level}/10 · {f.upgradeTargetLevel ? `Upgrade ke ${f.upgradeTargetLevel}` : formatMoney(facilityUpgradeCost(f.type, f.level), settings.currency)}
              </span>
            </div>
          ))}
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        details={confirmState?.details}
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
