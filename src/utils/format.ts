import type { CurrencyCode, LanguageCode, PositionCode, PositionGroup } from '../engine/types';

const CURRENCY_RATES: Record<CurrencyCode, { symbol: string; mult: number }> = {
  EUR: { symbol: '€', mult: 1 },
  GBP: { symbol: '£', mult: 0.86 },
  USD: { symbol: '$', mult: 1.09 },
  IDR: { symbol: 'Rp', mult: 17000 },
};

export function formatMoney(amountEur: number, currency: CurrencyCode = 'EUR', compact = true): string {
  const { symbol, mult } = CURRENCY_RATES[currency];
  const val = amountEur * mult;
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';

  if (compact) {
    if (currency === 'IDR') {
      if (abs >= 1_000_000_000_000) return `${sign}${symbol}${(abs / 1_000_000_000_000).toFixed(2)}T`;
      if (abs >= 1_000_000_000) return `${sign}${symbol}${(abs / 1_000_000_000).toFixed(1)}M`;
      if (abs >= 1_000_000) return `${sign}${symbol}${(abs / 1_000_000).toFixed(0)}jt`;
      return `${sign}${symbol}${Math.round(abs).toLocaleString('id-ID')}`;
    }
    if (abs >= 1_000_000_000) return `${sign}${symbol}${(abs / 1_000_000_000).toFixed(2)}B`;
    if (abs >= 1_000_000) return `${sign}${symbol}${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `${sign}${symbol}${(abs / 1_000).toFixed(0)}K`;
    return `${sign}${symbol}${Math.round(abs)}`;
  }

  return `${sign}${symbol}${Math.round(abs).toLocaleString(currency === 'IDR' ? 'id-ID' : 'en-US')}`;
}

export function formatDate(isoDate: string, lang: LanguageCode = 'id'): string {
  const d = new Date(isoDate + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  const da = new Date(a + 'T00:00:00Z').getTime();
  const db = new Date(b + 'T00:00:00Z').getTime();
  return Math.round((db - da) / 86_400_000);
}

export function positionToGroup(pos: PositionCode): PositionGroup {
  if (pos === 'GK') return 'GK';
  if (pos === 'LB' || pos === 'CB' || pos === 'RB' || pos === 'LWB' || pos === 'RWB') return 'DEF';
  if (pos === 'DM' || pos === 'CM' || pos === 'LM' || pos === 'RM' || pos === 'AM') return 'MID';
  return 'FWD';
}

export function attrColorClass(value: number): string {
  if (value >= 16) return 'text-emerald-600 dark:text-emerald-400 font-semibold';
  if (value >= 12) return 'text-sky-600 dark:text-sky-400 font-medium';
  if (value >= 8) return 'text-slate-700 dark:text-slate-200';
  return 'text-amber-600 dark:text-amber-400';
}

/**
 * Formats a player attribute with Fog of War uncertainty range based on scoutKnowledge (0-100).
 */
export function formatScoutedAttr(trueVal: number, scoutKnowledge: number): string {
  if (scoutKnowledge >= 85) return String(trueVal);
  const spread = scoutKnowledge >= 60 ? 1 : scoutKnowledge >= 35 ? 3 : 5;
  const low = Math.max(1, trueVal - spread);
  const high = Math.min(20, trueVal + spread);
  return low === high ? String(low) : `${low}-${high}`;
}

export function formatScoutedCa(trueCa: number, scoutKnowledge: number): string {
  const ovr = Math.round(trueCa / 2);
  if (scoutKnowledge >= 85) return String(ovr);
  const spread = scoutKnowledge >= 60 ? 3 : scoutKnowledge >= 35 ? 7 : 12;
  const low = Math.max(15, ovr - spread);
  const high = Math.min(99, ovr + spread);
  return `${low}-${high}`;
}

export function ratingTone(rating: number): string {
  if (rating >= 8.0) return 'text-emerald-600 dark:text-emerald-400';
  if (rating >= 7.0) return 'text-sky-600 dark:text-sky-400';
  if (rating >= 6.4) return 'text-slate-700 dark:text-slate-200';
  return 'text-rose-600 dark:text-rose-400';
}

export function overallFromCa(ca: number): number {
  return Math.max(20, Math.min(99, Math.round(ca / 2)));
}

export function starsFromAbility(ca: number): number {
  return Math.max(0.5, Math.min(5, Math.round((ca / 40) * 2) / 2));
}
