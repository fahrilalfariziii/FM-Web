import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Search, Wallet } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import {
  alertTypeLabel,
  calculateAnnualWage,
  calculateMonthlyWage,
  formatRemainingContract,
  getClubContractAlerts,
  getPlayerContractAlerts,
  negotiationStatusLabel,
  remainingContractDays,
  roleLabelId,
} from '../engine/contractEngine';
import {
  calculateFfpStatus,
  calculateWeeklyStaffWages,
  calculateWeeklyWageBill,
} from '../engine/financeEngine';
import { formatDate, formatMoney, overallFromCa, positionToGroup } from '../utils/format';
import type { PositionGroup } from '../engine/types';

type WageSortKey = 'wage_desc' | 'wage_asc' | 'expiry_asc' | 'value_desc' | 'ovr_desc' | 'name_asc';
type AlertFilter = 'ALL' | 'ALERT' | 'EXPIRING' | 'UNHAPPY' | 'FREE_RISK' | 'OK';

export function WageManagementView() {
  const {
    career,
    settings,
    setSelectedPlayerId,
    setNegotiatingPlayerId,
    adjustBudgetSlider,
    navigateTo,
  } = useGameStore();

  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | PositionGroup>('ALL');
  const [alertFilter, setAlertFilter] = useState<AlertFilter>('ALL');
  const [sortBy, setSortBy] = useState<WageSortKey>('wage_desc');

  const computed = useMemo(() => {
    if (!career) return null;
    const club = career.clubs.find((c) => c.id === career.userClubId);
    if (!club) return null;

    const squad = career.players.filter((p) => p.clubId === club.id && !p.retirementPlanned);
    const weeklyPlayerWages = calculateWeeklyWageBill(career.players, club.id);
    const weeklyStaffWages = calculateWeeklyStaffWages(career.staff, club.id);
    const totalWeekly = weeklyPlayerWages + weeklyStaffWages;
    const totalAnnual = calculateAnnualWage(totalWeekly);
    const annualPlayerWages = calculateAnnualWage(weeklyPlayerWages);
    const remainingWeekly = club.wageBudget - totalWeekly;
    const isOverBudget = remainingWeekly < 0;
    const usagePct = Math.min(100, Math.round((totalWeekly / Math.max(1, club.wageBudget)) * 100));
    const playerPct = Math.min(100, Math.round((weeklyPlayerWages / Math.max(1, club.wageBudget)) * 100));
    const staffPct = Math.min(100 - playerPct, Math.round((weeklyStaffWages / Math.max(1, club.wageBudget)) * 100));
    const ffp = calculateFfpStatus(club, career.players);
    const alerts = getClubContractAlerts(career, club.id);

    const rows = squad.map((p) => ({
      player: p,
      monthly: calculateMonthlyWage(p.contract.wage),
      annual: calculateAnnualWage(p.contract.wage),
      daysLeft: remainingContractDays(career.currentDate, p.contract.endDate),
      alerts: getPlayerContractAlerts(p, club, career.currentDate, career),
    }));

    const wageLedger = career.financeLedger
      .filter((tx) => tx.clubId === club.id && ['wages', 'staff_wages', 'contract_bonus', 'agent_fee'].includes(tx.category))
      .slice(0, 12);

    return {
      club,
      rows,
      weeklyPlayerWages,
      weeklyStaffWages,
      totalWeekly,
      totalAnnual,
      annualPlayerWages,
      remainingWeekly,
      isOverBudget,
      usagePct,
      playerPct,
      staffPct,
      ffp,
      alerts,
      wageLedger,
    };
  }, [career]);

  const filteredRows = useMemo(() => {
    if (!computed) return [];
    const q = query.trim().toLowerCase();
    return computed.rows
      .filter(({ player, alerts }) => {
        if (q && !player.name.toLowerCase().includes(q) && !player.primaryPosition.toLowerCase().includes(q)) return false;
        if (posFilter !== 'ALL' && positionToGroup(player.primaryPosition) !== posFilter) return false;
        if (alertFilter === 'ALERT' && alerts.length === 0) return false;
        if (alertFilter === 'EXPIRING' && !alerts.some((a) => ['expired', 'expiring_critical', 'expiring_soon'].includes(a.type))) return false;
        if (alertFilter === 'UNHAPPY' && !alerts.some((a) => ['wage_unhappy', 'requested_renewal'].includes(a.type))) return false;
        if (alertFilter === 'FREE_RISK' && !alerts.some((a) => a.type === 'free_transfer_risk' || a.type === 'expired')) return false;
        if (alertFilter === 'OK' && alerts.length > 0) return false;
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'wage_desc': return b.player.contract.wage - a.player.contract.wage;
          case 'wage_asc': return a.player.contract.wage - b.player.contract.wage;
          case 'expiry_asc': return a.daysLeft - b.daysLeft;
          case 'value_desc': return b.player.marketValue - a.player.marketValue;
          case 'ovr_desc': return b.player.currentAbility - a.player.currentAbility;
          case 'name_asc': return a.player.name.localeCompare(b.player.name);
        }
      });
  }, [computed, query, posFilter, alertFilter, sortBy]);

  if (!career || !computed) return null;

  const { club } = computed;
  const criticalCount = computed.alerts.filter((a) => a.severity === 'critical').length;

  return (
    <div className="space-y-5">
      {/* Over-budget warning banner */}
      {computed.isOverBudget && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/40 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <div className="text-sm font-bold text-rose-600 dark:text-rose-400">
                Peringatan: Pengeluaran Gaji Melewati Batas Anggaran!
              </div>
              <div className="text-slate-700 dark:text-slate-300">
                Beban gaji mingguan saat ini ({formatMoney(computed.totalWeekly, settings.currency)}) melebihi anggaran ({formatMoney(club.wageBudget, settings.currency)}) sebesar{' '}
                <strong className="font-mono text-rose-600 dark:text-rose-400">{formatMoney(Math.abs(computed.remainingWeekly), settings.currency)}/mgg</strong>.
                Ini dapat menurunkan kepercayaan Dewan Direksi.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => adjustBudgetSlider(500_000)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
            >
              Geser €500K ke Gaji
            </button>
            <button
              type="button"
              onClick={() => navigateTo('club.finance')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-500/40 hover:bg-rose-500/10 cursor-pointer"
            >
              Buka Keuangan
            </button>
          </div>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500">Gaji Mingguan (Total)</div>
          <div className="font-mono text-lg sm:text-xl font-bold tabular-nums mt-1">
            {formatMoney(computed.totalWeekly, settings.currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
            Pemain {formatMoney(computed.weeklyPlayerWages, settings.currency)} · Staf {formatMoney(computed.weeklyStaffWages, settings.currency)}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500">Gaji Tahunan (52 mgg)</div>
          <div className="font-mono text-lg sm:text-xl font-bold tabular-nums mt-1">
            {formatMoney(computed.totalAnnual, settings.currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
            Skuad: {formatMoney(computed.annualPlayerWages, settings.currency)}/thn
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500">Anggaran Gaji Klub</div>
          <div className="font-mono text-lg sm:text-xl font-bold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
            {formatMoney(club.wageBudget, settings.currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
            {formatMoney(calculateAnnualWage(club.wageBudget), settings.currency)}/thn
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500">Sisa Anggaran Gaji</div>
          <div className={`font-mono text-lg sm:text-xl font-bold tabular-nums mt-1 ${computed.isOverBudget ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {computed.remainingWeekly >= 0 ? '+' : ''}{formatMoney(computed.remainingWeekly, settings.currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {computed.isOverBudget ? 'Melebihi batas!' : `Terpakai ${computed.usagePct}%`}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500">Peringatan Kontrak</div>
          <div className={`font-mono text-lg sm:text-xl font-bold tabular-nums mt-1 ${criticalCount > 0 ? 'text-rose-500' : computed.alerts.length > 0 ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {computed.alerts.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {criticalCount > 0 ? `${criticalCount} kritis · FFP ${(computed.ffp.ratio * 100).toFixed(0)}%` : `FFP ${(computed.ffp.ratio * 100).toFixed(0)}% (${computed.ffp.compliant ? 'Patuh' : 'Waspada'})`}
          </div>
        </div>
      </div>

      {/* Budget Utilization Bar & Quick Rebalance */}
      <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-semibold flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-500" />
            Pemakaian Anggaran Gaji Mingguan
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => adjustBudgetSlider(260_000)}
              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              +€5K/mgg dari Transfer
            </button>
            <button
              type="button"
              onClick={() => adjustBudgetSlider(-260_000)}
              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              −€5K/mgg ke Transfer
            </button>
          </div>
        </div>
        <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
          <div
            className={`h-full transition-all ${computed.isOverBudget ? 'bg-rose-500' : 'bg-emerald-500'}`}
            style={{ width: `${computed.playerPct}%` }}
            title={`Gaji Pemain: ${formatMoney(computed.weeklyPlayerWages, settings.currency)}/mgg`}
          />
          <div
            className="h-full bg-sky-500 transition-all"
            style={{ width: `${computed.staffPct}%` }}
            title={`Gaji Staf: ${formatMoney(computed.weeklyStaffWages, settings.currency)}/mgg`}
          />
        </div>
        <div className="flex flex-wrap gap-4 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-sm ${computed.isOverBudget ? 'bg-rose-500' : 'bg-emerald-500'}`} />
            Pemain ({formatMoney(computed.weeklyPlayerWages, settings.currency)}/mgg)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
            Staf ({formatMoney(computed.weeklyStaffWages, settings.currency)}/mgg)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-300 dark:bg-slate-700" />
            Transfer Tersisa: <strong className="font-mono text-slate-700 dark:text-slate-300">{formatMoney(club.transferBudget, settings.currency)}</strong>
          </span>
        </div>
      </div>

      {/* Contract Alerts Panel */}
      <div className="bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Peringatan Kontrak Aktif ({computed.alerts.length})</h2>
          {computed.alerts.length > 0 && (
            <button
              type="button"
              onClick={() => setAlertFilter((f) => (f === 'ALERT' ? 'ALL' : 'ALERT'))}
              className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {alertFilter === 'ALERT' ? 'Tampilkan Semua Pemain' : 'Filter di Tabel'}
            </button>
          )}
        </div>
        {computed.alerts.length === 0 ? (
          <div className="p-4 text-xs text-slate-500 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            Seluruh kontrak skuad dalam kondisi aman dan tidak ada keluhan gaji saat ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-60 overflow-y-auto">
            {computed.alerts.slice(0, 12).map((alert, idx) => (
              <div key={`${alert.playerId}-${alert.type}-${idx}`} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide ${
                        alert.severity === 'critical'
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {alertTypeLabel(alert.type)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedPlayerId(alert.playerId)}
                      className="font-semibold hover:text-emerald-500 cursor-pointer"
                    >
                      {alert.playerName} ({alert.position})
                    </button>
                  </div>
                  <div className="text-slate-500 mt-0.5">{alert.detail}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setNegotiatingPlayerId(alert.playerId)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer shrink-0"
                >
                  Negosiasi
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filters & Sorting Toolbar */}
      <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end text-xs">
        <label className="block space-y-1">
          <span className="text-slate-500">Cari Pemain</span>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nama atau posisi..."
              className="bg-transparent outline-none w-full"
            />
          </div>
        </label>

        <label className="block space-y-1">
          <span className="text-slate-500">Posisi</span>
          <select
            value={posFilter}
            onChange={(e) => setPosFilter(e.target.value as typeof posFilter)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]"
          >
            <option value="ALL">Semua Posisi</option>
            <option value="GK">Kiper (GK)</option>
            <option value="DEF">Bertahan (DEF)</option>
            <option value="MID">Gelandang (MID)</option>
            <option value="FWD">Penyerang (FWD)</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-slate-500">Status Kontrak</span>
          <select
            value={alertFilter}
            onChange={(e) => setAlertFilter(e.target.value as AlertFilter)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]"
          >
            <option value="ALL">Semua Pemain</option>
            <option value="ALERT">Perlu Perhatian</option>
            <option value="FREE_RISK">Risiko Pergi Gratis / Habis</option>
            <option value="EXPIRING">Kontrak Hampir Habis</option>
            <option value="UNHAPPY">Tidak Puas / Minta Perpanjangan</option>
            <option value="OK">Aman & Stabil</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-slate-500">Urutkan Berdasarkan</span>
          <select
            aria-label="Urutkan daftar gaji"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as WageSortKey)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111720]"
          >
            <option value="wage_desc">Gaji Tertinggi</option>
            <option value="wage_asc">Gaji Terendah</option>
            <option value="expiry_asc">Sisa Kontrak Terpendek</option>
            <option value="value_desc">Nilai Pasar Tertinggi</option>
            <option value="ovr_desc">OVR Tertinggi</option>
            <option value="name_asc">Nama A–Z</option>
          </select>
        </label>
      </div>

      {/* Player Wages Table (Desktop) & Cards (Mobile) */}
      <div className="bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Daftar Gaji & Kontrak Skuad ({filteredRows.length})</h2>
          <span className="text-[11px] text-slate-500">Gaji diproses otomatis setiap minggu</span>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50/70 dark:bg-slate-900/40 whitespace-nowrap">
                <th className="py-2.5 pl-4 pr-2 text-left">Pemain</th>
                <th className="py-2.5 px-2 text-left">Peran</th>
                <th className="py-2.5 px-2 text-right">Nilai Pasar</th>
                <th className="py-2.5 px-2 text-right">Mingguan</th>
                <th className="py-2.5 px-2 text-right">Bulanan</th>
                <th className="py-2.5 px-2 text-right">Tahunan</th>
                <th className="py-2.5 px-2 text-left">Sisa Kontrak</th>
                <th className="py-2.5 px-2 text-left">Bonus Kontrak</th>
                <th className="py-2.5 px-2 text-left">Status</th>
                <th className="py-2.5 pr-4 pl-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredRows.map(({ player, monthly, annual, daysLeft, alerts }) => {
                const topAlert = alerts[0];
                return (
                  <tr key={player.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 pl-4 pr-2">
                      <button
                        type="button"
                        onClick={() => setSelectedPlayerId(player.id)}
                        className="font-semibold text-left hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer block"
                      >
                        {player.name}
                      </button>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {player.primaryPosition} · {player.age} th · OVR {overallFromCa(player.currentAbility)}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {roleLabelId(player.squadRole)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatMoney(player.marketValue, settings.currency)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatMoney(player.contract.wage, settings.currency)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatMoney(monthly, settings.currency)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatMoney(annual, settings.currency)}
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <div className={`font-mono font-semibold ${daysLeft <= 180 ? 'text-rose-500' : daysLeft <= 365 ? 'text-amber-500' : 'text-slate-700 dark:text-slate-300'}`}>
                        {formatRemainingContract(career.currentDate, player.contract.endDate)}
                      </div>
                      <div className="text-[10px] text-slate-400">{formatDate(player.contract.endDate, settings.language)}</div>
                    </td>
                    <td className="py-2.5 px-2 text-[11px] font-mono text-slate-500 whitespace-nowrap">
                      <div>T: {formatMoney(player.contract.appearanceBonus || 0, settings.currency)} · G: {formatMoney(player.contract.goalBonus || 0, settings.currency)}</div>
                      <div>A: {formatMoney(player.contract.assistBonus || 0, settings.currency)} · L: {formatMoney(player.contract.loyaltyBonus || 0, settings.currency)}</div>
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      {topAlert ? (
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                            topAlert.severity === 'critical'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {alertTypeLabel(topAlert.type)}
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                          {negotiationStatusLabel(player.contract.negotiationStatus)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 pl-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setNegotiatingPlayerId(player.id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                      >
                        Negosiasi
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={10} className="p-6 text-center text-slate-500">
                    Tidak ada pemain yang cocok dengan filter saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
          {filteredRows.map(({ player, monthly, annual, daysLeft, alerts }) => {
            const topAlert = alerts[0];
            return (
              <div key={player.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedPlayerId(player.id)}
                      className="text-sm font-bold text-left hover:text-emerald-500 cursor-pointer truncate block"
                    >
                      {player.name}
                    </button>
                    <div className="text-slate-500 mt-0.5">
                      {player.primaryPosition} · {player.age} th · OVR {overallFromCa(player.currentAbility)} · {roleLabelId(player.squadRole)}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-sm font-bold">{formatMoney(player.contract.wage, settings.currency)}/mgg</div>
                    <div className="text-[11px] text-slate-500">{formatMoney(annual, settings.currency)}/thn</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 text-[11px] font-mono tabular-nums">
                  <div><span className="text-slate-500 font-sans block">Bulanan</span>{formatMoney(monthly, settings.currency)}</div>
                  <div><span className="text-slate-500 font-sans block">Nilai</span>{formatMoney(player.marketValue, settings.currency)}</div>
                  <div className={daysLeft <= 180 ? 'text-rose-500 font-bold' : daysLeft <= 365 ? 'text-amber-500 font-bold' : ''}>
                    <span className="text-slate-500 font-sans block font-normal">Kontrak</span>
                    {formatRemainingContract(career.currentDate, player.contract.endDate)}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    {topAlert ? (
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                          topAlert.severity === 'critical'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {alertTypeLabel(topAlert.type)}
                      </span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        {negotiationStatusLabel(player.contract.negotiationStatus)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setNegotiatingPlayerId(player.id)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer shrink-0"
                  >
                    Negosiasi
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Automated Payroll & Bonus Ledger */}
      <div className="bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Riwayat Pembayaran Gaji & Bonus Kontrak</h2>
          <button
            type="button"
            onClick={() => navigateTo('club.finance')}
            className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Lihat Buku Besar Lengkap
          </button>
        </div>
        {computed.wageLedger.length === 0 ? (
          <div className="p-4 text-xs text-slate-500">
            Pembayaran gaji mingguan otomatis dan bonus kontrak akan tercatat di sini setelah pekan pertama berjalan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pl-4 text-left">Tanggal</th>
                  <th className="py-2 px-2 text-left">Kategori</th>
                  <th className="py-2 px-2 text-left">Keterangan</th>
                  <th className="py-2 pr-4 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {computed.wageLedger.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2 pl-4 font-mono text-slate-500 whitespace-nowrap">{tx.date}</td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      {({ wages: 'Gaji Pemain', staff_wages: 'Gaji Staf', contract_bonus: 'Bonus Kontrak', agent_fee: 'Komisi Agen' } as Record<string, string>)[tx.category] ?? tx.category}
                    </td>
                    <td className="py-2 px-2">{tx.description}</td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums text-rose-500 whitespace-nowrap">
                      {formatMoney(tx.amount, settings.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
