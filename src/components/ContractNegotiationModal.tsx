import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import {
  buildDefaultOffer,
  calculateAnnualWage,
  calculateExpectedWeeklyWage,
  calculateMonthlyWage,
  formatRemainingContract,
  getExternalInterestLevel,
  negotiationStatusLabel,
  roleLabelId,
  type ContractEvaluationResult,
  type ContractRenewalOffer,
} from '../engine/contractEngine';
import { calculateWeeklyStaffWages, calculateWeeklyWageBill } from '../engine/financeEngine';
import { formatDate, formatMoney, overallFromCa } from '../utils/format';
import type { Player } from '../engine/types';

export function ContractNegotiationModal() {
  const {
    career,
    settings,
    negotiatingPlayerId,
    setNegotiatingPlayerId,
    submitContractNegotiation,
  } = useGameStore();

  const [offer, setOffer] = useState<ContractRenewalOffer | null>(null);
  const [lastResult, setLastResult] = useState<ContractEvaluationResult | null>(null);

  const player = negotiatingPlayerId && career
    ? career.players.find((p) => p.id === negotiatingPlayerId) ?? null
    : null;
  const club = career ? career.clubs.find((c) => c.id === career.userClubId) ?? null : null;

  useEffect(() => {
    if (!player || !career) {
      setOffer(null);
      setLastResult(null);
      return;
    }
    if (player.contract.pendingCounter) {
      setOffer({ ...player.contract.pendingCounter });
    } else {
      setOffer(buildDefaultOffer(player, career.currentDate));
    }
    setLastResult(null);
  }, [negotiatingPlayerId]);

  if (!player || !club || !career || !offer) return null;

  const isOwn = player.clubId === club.id;
  const externalInterest = getExternalInterestLevel(career, player, club);
  const expectedWage = calculateExpectedWeeklyWage(player, club, externalInterest);
  const currentTotalWeekly =
    calculateWeeklyWageBill(career.players, club.id) + calculateWeeklyStaffWages(career.staff, club.id);
  const projectedTotalWeekly = currentTotalWeekly - player.contract.wage + offer.wage;
  const projectedRemaining = club.wageBudget - projectedTotalWeekly;
  const willExceedBudget = projectedTotalWeekly > club.wageBudget;
  const avgRating =
    player.stats.appearances > 0 ? (player.stats.ratingSum / player.stats.appearances).toFixed(2) : '-';
  const upfrontCost = offer.signingOnFee + Math.round(offer.wage * 1.5);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitContractNegotiation(player.id, offer);
    if (res) {
      setLastResult(res);
    }
  };

  const applyCounterTerms = () => {
    const terms = lastResult?.counterOffer ?? player.contract.pendingCounter;
    if (terms) {
      setOffer({ ...terms });
    }
  };

  const updateField = <K extends keyof ContractRenewalOffer>(key: K, value: ContractRenewalOffer[K]) => {
    setOffer((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const interestLabel =
    externalInterest === 'high'
      ? 'Tinggi (Ada minat serius)'
      : externalInterest === 'moderate'
      ? 'Sedang (Dipantau klub lain)'
      : 'Rendah';

  return (
    <div
      className="fixed inset-0 z-[55] bg-black/65 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Negosiasi Kontrak ${player.name}`}
    >
      <div className="w-full max-w-2xl max-h-[92vh] bg-white dark:bg-[var(--pc-surface)] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold tracking-tight truncate">Negosiasi Kontrak · {player.name}</h2>
              <span className="px-2 py-0.5 text-[11px] font-mono rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                {player.primaryPosition} · OVR {overallFromCa(player.currentAbility)}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {player.age} th · Nilai Pasar {formatMoney(player.marketValue, settings.currency)} · Agen: {player.contract.agentName} · Status: {negotiationStatusLabel(player.contract.negotiationStatus)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setNegotiatingPlayerId(null)}
            aria-label="Tutup negosiasi kontrak"
            className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Context snapshot */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
            <div>
              <div className="text-slate-500">Gaji Saat Ini</div>
              <div className="font-mono font-bold tabular-nums mt-0.5">{formatMoney(player.contract.wage, settings.currency)}/mgg</div>
            </div>
            <div>
              <div className="text-slate-500">Sisa Kontrak</div>
              <div className="font-mono font-bold mt-0.5">{formatRemainingContract(career.currentDate, player.contract.endDate)}</div>
              <div className="text-[10px] text-slate-400">{formatDate(player.contract.endDate, settings.language)}</div>
            </div>
            <div>
              <div className="text-slate-500">Performa Musim</div>
              <div className="font-mono font-bold tabular-nums mt-0.5">
                {player.stats.appearances} main · {player.stats.goals}G/{player.stats.assists}A
              </div>
              <div className="text-[10px] text-slate-400">Rating {avgRating}</div>
            </div>
            <div>
              <div className="text-slate-500">Minat Klub Lain</div>
              <div className={`font-semibold mt-0.5 ${externalInterest === 'high' ? 'text-rose-500' : externalInterest === 'moderate' ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {interestLabel}
              </div>
            </div>
          </div>

          {!isOwn && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
              Pemain ini bukan bagian dari klub Anda saat ini. Gunakan menu Transfer untuk mengajukan tawaran resmi.
            </div>
          )}

          {/* Negotiation Response Banner */}
          {lastResult && (
            <div
              className={`p-3.5 rounded-lg border space-y-2.5 ${
                lastResult.outcome === 'accepted'
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                  : lastResult.outcome === 'counter_offer'
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-800 dark:text-amber-200'
                  : 'bg-rose-500/10 border-rose-500/40 text-rose-800 dark:text-rose-200'
              }`}
            >
              <div className="flex items-start gap-2">
                {lastResult.outcome === 'accepted' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                ) : lastResult.outcome === 'counter_offer' ? (
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                )}
                <div className="space-y-1 flex-1">
                  <div className="font-semibold text-sm">
                    {lastResult.outcome === 'accepted'
                      ? 'Kontrak Diterima & Ditandatangani!'
                      : lastResult.outcome === 'counter_offer'
                      ? 'Pemain Mengajukan Tawaran Balasan'
                      : 'Tawaran Ditolak'}
                  </div>
                  <div>{lastResult.reason}</div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-1.5 pt-2 border-t border-current/15 text-[11px]">
                {lastResult.factors.map((f) => (
                  <div key={f.label} className="flex items-start gap-1.5">
                    <span
                      className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                        f.impact === 'positive' ? 'bg-emerald-500' : f.impact === 'negative' ? 'bg-rose-500' : 'bg-slate-400'
                      }`}
                    />
                    <span><span className="font-semibold">{f.label}:</span> {f.note}</span>
                  </div>
                ))}
              </div>

              {lastResult.outcome === 'counter_offer' && lastResult.counterOffer && (
                <button
                  type="button"
                  onClick={applyCounterTerms}
                  className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
                >
                  Ikuti Permintaan Agen ({formatMoney(lastResult.counterOffer.wage, settings.currency)}/mgg · {lastResult.counterOffer.years} th)
                </button>
              )}
            </div>
          )}

          {/* Pending Counter Prompt when reopening modal */}
          {!lastResult && player.contract.pendingCounter && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-amber-800 dark:text-amber-200">
              <span>
                Permintaan aktif agen: <strong className="font-mono">{formatMoney(player.contract.pendingCounter.wage, settings.currency)}/mgg</strong> selama {player.contract.pendingCounter.years} th ({roleLabelId(player.contract.pendingCounter.rolePromise)}).
              </span>
              <button
                type="button"
                onClick={applyCounterTerms}
                className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold cursor-pointer"
              >
                Terapkan Angka
              </button>
            </div>
          )}

          {/* Offer Inputs */}
          <div className="grid sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Gaji Mingguan (€)</span>
                <span className="text-[11px] text-slate-400">Est. ekspektasi ~{formatMoney(expectedWage, settings.currency)}</span>
              </div>
              <input
                type="number"
                min={500}
                step={500}
                value={offer.wage}
                onChange={(e) => updateField('wage', Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono text-sm"
                required
              />
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                Bulanan: {formatMoney(calculateMonthlyWage(offer.wage), settings.currency)} · Tahunan: {formatMoney(calculateAnnualWage(offer.wage), settings.currency)}
              </div>
            </label>

            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Durasi Kontrak</span>
              <select
                value={offer.years}
                onChange={(e) => updateField('years', Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)] text-sm"
              >
                {[1, 2, 3, 4, 5].map((y) => (
                  <option key={y} value={y}>{y} tahun</option>
                ))}
              </select>
              <div className="text-[11px] text-slate-500">
                Peran dijanjikan saat negosiasi
              </div>
            </label>

            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Peran Skuad</span>
              <select
                value={offer.rolePromise}
                onChange={(e) => updateField('rolePromise', e.target.value as Player['squadRole'])}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--pc-surface)] text-sm"
              >
                {(['star', 'important', 'regular', 'squad', 'fringe', 'youth'] as Player['squadRole'][]).map((r) => (
                  <option key={r} value={r}>{roleLabelId(r)}</option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Klausul Rilis (€)</span>
              <input
                type="number"
                min={0}
                step={100_000}
                value={offer.releaseClause}
                onChange={(e) => updateField('releaseClause', Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono text-sm"
              />
            </label>
          </div>

          {/* Bonuses Grid */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="font-semibold text-sm">Paket Bonus Kontrak</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-500">Bonus Penampilan (€)</span>
                <input
                  type="number"
                  min={0}
                  step={250}
                  value={offer.appearanceBonus}
                  onChange={(e) => updateField('appearanceBonus', Math.max(0, Number(e.target.value)))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Bonus Gol (€)</span>
                <input
                  type="number"
                  min={0}
                  step={250}
                  value={offer.goalBonus}
                  onChange={(e) => updateField('goalBonus', Math.max(0, Number(e.target.value)))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Bonus Assist (€)</span>
                <input
                  type="number"
                  min={0}
                  step={250}
                  value={offer.assistBonus}
                  onChange={(e) => updateField('assistBonus', Math.max(0, Number(e.target.value)))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Bonus Tanda Tangan (€)</span>
                <input
                  type="number"
                  min={0}
                  step={5_000}
                  value={offer.signingOnFee}
                  onChange={(e) => updateField('signingOnFee', Math.max(0, Number(e.target.value)))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Bonus Loyalitas / Thn (€)</span>
                <input
                  type="number"
                  min={0}
                  step={5_000}
                  value={offer.loyaltyBonus}
                  onChange={(e) => updateField('loyaltyBonus', Math.max(0, Number(e.target.value)))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
                />
              </label>
            </div>
          </div>

          {/* Live Budget Impact */}
          <div
            className={`p-3.5 rounded-lg border space-y-1.5 ${
              willExceedBudget
                ? 'bg-rose-500/8 border-rose-500/35'
                : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold flex items-center gap-1.5">
                {willExceedBudget && <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />}
                Dampak ke Anggaran Gaji Klub
              </span>
              <span className={`font-mono font-bold tabular-nums ${willExceedBudget ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                Sisa {formatMoney(projectedRemaining, settings.currency)}/mgg
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
              <span>Proyeksi Total: {formatMoney(projectedTotalWeekly, settings.currency)} / {formatMoney(club.wageBudget, settings.currency)}</span>
              <span>Biaya Langsung (Signing + Agen): {formatMoney(upfrontCost, settings.currency)}</span>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setNegotiatingPlayerId(null)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {lastResult?.outcome === 'accepted' ? 'Selesai' : 'Batal'}
            </button>
            {lastResult?.outcome !== 'accepted' && isOwn && (
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
              >
                Ajukan Tawaran Kontrak
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
