import { SeededRng, clamp } from './prng';
import { calculateWeeklyStaffWages, calculateWeeklyWageBill, recordTransaction } from './financeEngine';
import { addDays, daysBetween } from '../utils/format';
import type {
  CareerState,
  Club,
  ContractNegotiationStatus,
  MatchReport,
  Player,
} from './types';

export type ContractAlertType =
  | 'expired'
  | 'free_transfer_risk'
  | 'expiring_critical'
  | 'expiring_soon'
  | 'requested_renewal'
  | 'wage_unhappy';

export interface ContractAlert {
  playerId: string;
  playerName: string;
  position: Player['primaryPosition'];
  type: ContractAlertType;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  daysLeft: number;
}

export interface ContractRenewalOffer {
  wage: number; // weekly
  years: number; // 1..5
  appearanceBonus: number;
  goalBonus: number;
  assistBonus: number;
  signingOnFee: number;
  loyaltyBonus: number;
  releaseClause: number;
  rolePromise: Player['squadRole'];
}

export interface ContractEvaluationResult {
  outcome: 'accepted' | 'counter_offer' | 'rejected';
  reason: string;
  factors: Array<{ label: string; impact: 'positive' | 'neutral' | 'negative'; note: string }>;
  expectedWage: number;
  externalInterestLevel: 'none' | 'moderate' | 'high';
  counterOffer?: ContractRenewalOffer;
}

export function calculateMonthlyWage(weeklyWage: number): number {
  return Math.round((weeklyWage * 52) / 12);
}

export function calculateAnnualWage(weeklyWage: number): number {
  return Math.round(weeklyWage * 52);
}

export function remainingContractDays(currentDate: string, endDate: string): number {
  if (!endDate) return 0;
  return daysBetween(currentDate, endDate);
}

export function formatRemainingContract(currentDate: string, endDate: string): string {
  const days = remainingContractDays(currentDate, endDate);
  if (days < 0) return 'Berakhir';
  if (days === 0) return 'Hari ini';
  if (days < 30) return `${days} hari`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} bln`;
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  return remMonths > 0 ? `${years} th ${remMonths} bln` : `${years} th`;
}

export function negotiationStatusLabel(status?: ContractNegotiationStatus): string {
  switch (status) {
    case 'negotiating': return 'Sedang Negosiasi';
    case 'counter_offer': return 'Meminta Revisi';
    case 'accepted': return 'Disepakati';
    case 'rejected': return 'Ditolak';
    case 'requested_renewal': return 'Minta Perpanjangan';
    case 'wage_unhappy': return 'Tidak Puas Gaji';
    default: return 'Stabil';
  }
}

export function alertTypeLabel(type: ContractAlertType): string {
  switch (type) {
    case 'expired': return 'Kontrak Berakhir';
    case 'free_transfer_risk': return 'Risiko Pergi Gratis';
    case 'expiring_critical': return 'Akan Berakhir (<6 bln)';
    case 'expiring_soon': return 'Hampir Habis (<1 th)';
    case 'requested_renewal': return 'Minta Perpanjangan';
    case 'wage_unhappy': return 'Tidak Puas Gaji';
  }
}

export function roleLabelId(role: Player['squadRole']): string {
  switch (role) {
    case 'star': return 'Pemain Bintang';
    case 'important': return 'Pemain Penting';
    case 'regular': return 'Pemain Inti';
    case 'squad': return 'Rotasi Skuad';
    case 'fringe': return 'Pelapis';
    case 'youth': return 'Akademi';
  }
}

export function getExternalInterestLevel(
  state: CareerState | null,
  player: Player,
  club: Club
): 'none' | 'moderate' | 'high' {
  if (state) {
    const hasIncomingOffer = state.transfers.some(
      (t) =>
        t.playerId === player.id &&
        t.toClubId !== club.id &&
        !['rejected', 'withdrawn', 'completed'].includes(t.status)
    );
    if (hasIncomingOffer) return 'high';
  }
  const daysLeft = state ? remainingContractDays(state.currentDate, player.contract.endDate) : 365;
  const avgRating =
    player.stats.appearances > 0 ? player.stats.ratingSum / player.stats.appearances : 6.7;
  const repMismatch = player.currentAbility * 45 - club.reputation;

  if ((daysLeft <= 210 && player.currentAbility >= 120) || repMismatch > 1300 || (avgRating >= 7.5 && player.age <= 27)) {
    return 'high';
  }
  if ((daysLeft <= 365 && player.currentAbility >= 105) || repMismatch > 600 || avgRating >= 7.15) {
    return 'moderate';
  }
  return 'none';
}

export function calculateExpectedWeeklyWage(
  player: Player,
  club: Club,
  externalInterest: 'none' | 'moderate' | 'high'
): number {
  const avgRating =
    player.stats.appearances > 0 ? player.stats.ratingSum / player.stats.appearances : 6.65;
  const formMult =
    player.stats.appearances >= 3
      ? avgRating >= 7.6
        ? 1.24
        : avgRating >= 7.2
        ? 1.12
        : avgRating <= 6.2
        ? 0.92
        : 1.0
      : 1.0;

  const abilityFloor = Math.max(
    1_500,
    player.marketValue * 0.0038 + Math.max(0, player.currentAbility - 80) * 165
  );
  const ageMult =
    player.age <= 21
      ? 0.92
      : player.age <= 28
      ? 1.06
      : player.age <= 31
      ? 0.97
      : 0.84;
  const repPremium = club.reputation > player.currentAbility * 45 ? 0.95 : 1.1;
  const interestMult = externalInterest === 'high' ? 1.18 : externalInterest === 'moderate' ? 1.07 : 1.0;
  const ambitionMult = 0.94 + (player.personality.ambition / 20) * 0.14;
  const loyaltyDiscount = 1 - (player.personality.loyalty / 20) * 0.08;

  const marketBaseline = abilityFloor * formMult * ageMult * repPremium * interestMult * ambitionMult * loyaltyDiscount;
  const currentAnchor =
    player.contract.wage * (player.age >= 32 ? 0.92 : player.stats.appearances >= 3 && avgRating >= 7.3 ? 1.12 : 1.03);

  return Math.max(1_000, Math.round(Math.max(currentAnchor, marketBaseline) / 100) * 100);
}

export function getPlayerContractAlerts(
  player: Player,
  club: Club,
  currentDate: string,
  state: CareerState | null = null
): ContractAlert[] {
  const alerts: ContractAlert[] = [];
  if (player.isYouth && player.currentAbility < 85 && player.contract.wage <= 2_000) {
    // Still check expiration for youth
  }
  const daysLeft = remainingContractDays(currentDate, player.contract.endDate);
  const externalInterest = getExternalInterestLevel(state, player, club);
  const expectedWage = calculateExpectedWeeklyWage(player, club, externalInterest);
  const isKeyPlayer = ['star', 'important', 'regular'].includes(player.squadRole) || player.currentAbility >= 120;

  if (daysLeft <= 0) {
    alerts.push({
      playerId: player.id,
      playerName: player.name,
      position: player.primaryPosition,
      type: 'expired',
      severity: 'critical',
      title: 'Kontrak telah berakhir',
      detail: `${player.name} memerlukan kontrak baru segera agar tidak meninggalkan klub.`,
      daysLeft,
    });
  } else if (daysLeft <= 180) {
    alerts.push({
      playerId: player.id,
      playerName: player.name,
      position: player.primaryPosition,
      type: 'expiring_critical',
      severity: 'critical',
      title: 'Kontrak akan segera berakhir',
      detail: `Tersisa ${formatRemainingContract(currentDate, player.contract.endDate)} (${player.contract.endDate}).`,
      daysLeft,
    });
    if (isKeyPlayer && !player.isOnLoan) {
      alerts.push({
        playerId: player.id,
        playerName: player.name,
        position: player.primaryPosition,
        type: 'free_transfer_risk',
        severity: 'critical',
        title: 'Berpotensi pergi gratis',
        detail: `${player.name} dapat bernegosiasi pra-kontrak dengan klub lain tanpa biaya transfer.`,
        daysLeft,
      });
    }
  } else if (daysLeft <= 365) {
    alerts.push({
      playerId: player.id,
      playerName: player.name,
      position: player.primaryPosition,
      type: 'expiring_soon',
      severity: 'warning',
      title: 'Kontrak hampir habis',
      detail: `Sisa ${formatRemainingContract(currentDate, player.contract.endDate)} — pertimbangkan perpanjangan lebih awal.`,
      daysLeft,
    });
  }

  if (player.contract.negotiationStatus === 'requested_renewal') {
    alerts.push({
      playerId: player.id,
      playerName: player.name,
      position: player.primaryPosition,
      type: 'requested_renewal',
      severity: 'warning',
      title: 'Meminta perpanjangan kontrak',
      detail: player.contract.negotiationNote || `${player.name} meminta pembicaraan kontrak baru.`,
      daysLeft,
    });
  }

  const isUnderpaid =
    !player.isYouth &&
    player.contract.wage < expectedWage * 0.72 &&
    (player.stats.appearances >= 2 || isKeyPlayer);

  if (player.contract.negotiationStatus === 'wage_unhappy' || isUnderpaid) {
    alerts.push({
      playerId: player.id,
      playerName: player.name,
      position: player.primaryPosition,
      type: 'wage_unhappy',
      severity: isKeyPlayer ? 'critical' : 'warning',
      title: 'Tidak puas dengan gaji',
      detail: `Gaji saat ini jauh di bawah nilai pasar/performa (ekspektasi ~€${Math.round(expectedWage).toLocaleString('en-US')}/mgg).`,
      daysLeft,
    });
  }

  return alerts;
}

export function getClubContractAlerts(state: CareerState, clubId: string): ContractAlert[] {
  const club = state.clubs.find((c) => c.id === clubId);
  if (!club) return [];
  const list: ContractAlert[] = [];
  for (const p of state.players) {
    if (p.clubId !== clubId || p.retirementPlanned) continue;
    list.push(...getPlayerContractAlerts(p, club, state.currentDate, state));
  }
  const severityOrder = { critical: 0, warning: 1, info: 2 };
  return list.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || a.daysLeft - b.daysLeft);
}

export function buildDefaultOffer(player: Player, currentDate: string): ContractRenewalOffer {
  const daysLeft = remainingContractDays(currentDate, player.contract.endDate);
  const suggestedWage = Math.max(1_000, Math.round((player.contract.wage * 1.12) / 100) * 100);
  const suggestedYears = player.age >= 32 ? 2 : player.age <= 24 ? 4 : daysLeft < 180 ? 3 : 3;
  return {
    wage: suggestedWage,
    years: suggestedYears,
    appearanceBonus: Math.max(player.contract.appearanceBonus || 0, Math.round(suggestedWage * 0.08)),
    goalBonus: Math.max(
      player.contract.goalBonus || 0,
      ['ST', 'LW', 'RW', 'AM'].includes(player.primaryPosition) ? Math.round(suggestedWage * 0.12) : Math.round(suggestedWage * 0.04)
    ),
    assistBonus: Math.max(
      player.contract.assistBonus || 0,
      ['AM', 'LW', 'RW', 'CM', 'LM', 'RM'].includes(player.primaryPosition) ? Math.round(suggestedWage * 0.09) : Math.round(suggestedWage * 0.03)
    ),
    signingOnFee: Math.round(suggestedWage * 5),
    loyaltyBonus: Math.round(suggestedWage * 4),
    releaseClause: Math.max(player.contract.releaseClause || 0, Math.round(player.marketValue * 2.1)),
    rolePromise: player.squadRole,
  };
}

const ROLE_RANK: Record<Player['squadRole'], number> = {
  youth: 0,
  fringe: 1,
  squad: 2,
  regular: 3,
  important: 4,
  star: 5,
};

export function evaluateContractRenewal(
  state: CareerState | null,
  player: Player,
  club: Club,
  offer: ContractRenewalOffer
): ContractEvaluationResult {
  const factors: ContractEvaluationResult['factors'] = [];
  const externalInterest = getExternalInterestLevel(state, player, club);
  const expectedWage = calculateExpectedWeeklyWage(player, club, externalInterest);
  const avgRating =
    player.stats.appearances > 0 ? player.stats.ratingSum / player.stats.appearances : 6.7;

  // 1. Club reputation factor
  const repGap = club.reputation - player.currentAbility * 45;
  if (repGap >= 400) {
    factors.push({ label: 'Reputasi Klub', impact: 'positive', note: `${club.name} punya reputasi tinggi sehingga pemain antusias bertahan.` });
  } else if (repGap < -1600) {
    factors.push({ label: 'Reputasi Klub', impact: 'negative', note: `${player.name} merasa levelnya mulai melampaui reputasi klub saat ini.` });
  } else {
    factors.push({ label: 'Reputasi Klub', impact: 'neutral', note: `Reputasi ${club.name} sesuai dengan level sang pemain.` });
  }

  // 2. Performance factor
  if (player.stats.appearances >= 3 && avgRating >= 7.2) {
    factors.push({ label: 'Performa Musim Ini', impact: 'positive', note: `Performa impresif (rating ${avgRating.toFixed(1)}) menaikkan nilai tawar pemain.` });
  } else if (player.stats.appearances >= 3 && avgRating < 6.35) {
    factors.push({ label: 'Performa Musim Ini', impact: 'neutral', note: `Performa belum optimal (${avgRating.toFixed(1)}), tuntutan lebih fleksibel.` });
  } else {
    factors.push({ label: 'Performa Musim Ini', impact: 'neutral', note: `Kontribusi stabil (${player.stats.goals} gol, ${player.stats.assists} assist).` });
  }

  // 3. Age & Duration preference
  const idealMinYears = player.age <= 24 ? 3 : player.age <= 29 ? 2 : 1;
  const idealMaxYears = player.age >= 32 ? 2 : player.age >= 29 ? 3 : 5;
  if (offer.years < idealMinYears) {
    factors.push({ label: 'Durasi Kontrak', impact: 'negative', note: `Di usia ${player.age} th, pemain mengharapkan kontrak minimal ${idealMinYears} tahun.` });
  } else if (offer.years > idealMaxYears && player.age >= 31) {
    factors.push({ label: 'Durasi Kontrak', impact: 'positive', note: `Kontrak ${offer.years} tahun memberi keamanan karier bagi pemain senior.` });
  } else {
    factors.push({ label: 'Durasi Kontrak', impact: 'positive', note: `Durasi ${offer.years} tahun sesuai dengan tahap karier pemain.` });
  }

  // 4. External interest factor
  if (externalInterest === 'high') {
    factors.push({ label: 'Ketertarikan Klub Lain', impact: 'negative', note: `Agen menyoroti minat serius klub lain sehingga meminta kompensasi lebih tinggi.` });
  } else if (externalInterest === 'moderate') {
    factors.push({ label: 'Ketertarikan Klub Lain', impact: 'neutral', note: `Ada beberapa pemantau yang melirik situasi kontrak pemain.` });
  } else {
    factors.push({ label: 'Ketertarikan Klub Lain', impact: 'positive', note: `Tidak ada tekanan tawaran konkret dari klub pesaing.` });
  }

  // 5. Squad role promise
  const currentRoleRank = ROLE_RANK[player.squadRole];
  const offeredRoleRank = ROLE_RANK[offer.rolePromise];
  if (offeredRoleRank < currentRoleRank && player.age <= 31) {
    factors.push({ label: 'Peran Skuad', impact: 'negative', note: `Pemain keberatan perannya diturunkan menjadi ${roleLabelId(offer.rolePromise)}.` });
  } else if (offeredRoleRank > currentRoleRank) {
    factors.push({ label: 'Peran Skuad', impact: 'positive', note: `Peningkatan peran menjadi ${roleLabelId(offer.rolePromise)} sangat diapresiasi.` });
  }

  // 6. Calculate effective weekly package including bonus incentives (up to 18% reduction in base wage requirement)
  const expectedSigning = Math.round(expectedWage * 5);
  const expectedLoyalty = Math.round(expectedWage * 4);
  const expectedApp = Math.round(expectedWage * 0.08);
  const expectedGoal = ['ST', 'LW', 'RW', 'AM'].includes(player.primaryPosition)
    ? Math.round(expectedWage * 0.12)
    : Math.round(expectedWage * 0.04);
  const expectedAssist = ['AM', 'LW', 'RW', 'CM', 'LM', 'RM'].includes(player.primaryPosition)
    ? Math.round(expectedWage * 0.09)
    : Math.round(expectedWage * 0.03);

  const bonusWeeklyEquivalent =
    offer.signingOnFee / Math.max(52, offer.years * 52) +
    offer.loyaltyBonus / Math.max(52, offer.years * 52) +
    offer.appearanceBonus * 0.65 +
    offer.goalBonus * (['ST', 'LW', 'RW', 'AM'].includes(player.primaryPosition) ? 0.35 : 0.1) +
    offer.assistBonus * (['AM', 'LW', 'RW', 'CM', 'LM', 'RM'].includes(player.primaryPosition) ? 0.3 : 0.1);

  const bonusCredit = Math.min(expectedWage * 0.18, bonusWeeklyEquivalent * 0.72);
  const roleBonusMod = offeredRoleRank > currentRoleRank ? 0.94 : offeredRoleRank < currentRoleRank && player.age <= 31 ? 1.12 : 1.0;
  const repMod = repGap < -2000 ? 1.2 : repGap < -1200 ? 1.08 : 1.0;
  const durationMod = offer.years < idealMinYears ? 1.08 : 1.0;

  const adjustedRequiredWage = Math.round((expectedWage * roleBonusMod * repMod * durationMod - bonusCredit) / 100) * 100;

  if (bonusCredit >= expectedWage * 0.08) {
    factors.push({ label: 'Paket Bonus', impact: 'positive', note: `Paket bonus penampilan, gol/assist, loyalitas & signing fee sangat menarik.` });
  } else if (offer.signingOnFee < expectedSigning * 0.4 && offer.loyaltyBonus < expectedLoyalty * 0.4) {
    factors.push({ label: 'Paket Bonus', impact: 'negative', note: `Bonus tanda tangan dan loyalitas dinilai terlalu minim.` });
  }

  // Hard reject for extreme club reputation gap without huge wage
  if (repGap < -2600 && offer.wage < expectedWage * 1.35) {
    return {
      outcome: 'rejected',
      reason: `${player.name} menolak perpanjangan karena merasa ambisinya tidak lagi sejalan dengan reputasi ${club.name}.`,
      factors,
      expectedWage,
      externalInterestLevel: externalInterest,
    };
  }

  // Accept if offer meets adjusted requirement AND role is acceptable
  const roleAcceptable = offeredRoleRank >= currentRoleRank || player.age >= 32 || offer.wage >= expectedWage * 1.18;
  const ratio = offer.wage / Math.max(1_000, adjustedRequiredWage);

  if (ratio >= 0.97 && roleAcceptable && offer.years >= 1) {
    return {
      outcome: 'accepted',
      reason: `${player.name} dan agennya puas dengan tawaran ini serta siap menandatangani kontrak baru!`,
      factors,
      expectedWage,
      externalInterestLevel: externalInterest,
    };
  }

  // Counter offer if reasonably close (>= 0.68 of adjusted requirement)
  if (ratio >= 0.68) {
    const counterWage = Math.max(
      offer.wage + 500,
      Math.round((Math.max(adjustedRequiredWage * 1.04, expectedWage * (externalInterest === 'high' ? 1.02 : 0.96))) / 100) * 100
    );
    const counterOffer: ContractRenewalOffer = {
      wage: counterWage,
      years: clamp(offer.years < idealMinYears ? idealMinYears : offer.years > idealMaxYears ? idealMaxYears : offer.years, 1, 5),
      appearanceBonus: Math.max(offer.appearanceBonus, expectedApp),
      goalBonus: Math.max(offer.goalBonus, expectedGoal),
      assistBonus: Math.max(offer.assistBonus, expectedAssist),
      signingOnFee: Math.max(offer.signingOnFee, Math.round(expectedSigning * 0.85)),
      loyaltyBonus: Math.max(offer.loyaltyBonus, Math.round(expectedLoyalty * 0.8)),
      releaseClause: Math.max(offer.releaseClause, Math.round(player.marketValue * 2.0)),
      rolePromise: !roleAcceptable ? player.squadRole : offer.rolePromise,
    };
    const roleHint = !roleAcceptable ? ` serta jaminan peran ${roleLabelId(counterOffer.rolePromise)}` : '';
    return {
      outcome: 'counter_offer',
      reason: `Agen meminta penyesuaian gaji menjadi €${counterWage.toLocaleString('en-US')}/mgg selama ${counterOffer.years} tahun${roleHint}.`,
      factors,
      expectedWage,
      externalInterestLevel: externalInterest,
      counterOffer,
    };
  }

  // Reject if lowball offer
  return {
    outcome: 'rejected',
    reason: `${player.name} menolak tawaran karena nilai gaji dan bonus dianggap terlalu jauh dari ekspektasi.`,
    factors,
    expectedWage,
    externalInterestLevel: externalInterest,
  };
}

export function applyContractRenewal(
  state: CareerState,
  player: Player,
  club: Club,
  offer: ContractRenewalOffer
): { signingCost: number; overBudget: boolean } {
  const safeWage = Math.max(500, Math.round(offer.wage));
  const safeYears = clamp(Math.round(offer.years), 1, 5);
  const safeSigning = Math.max(0, Math.round(offer.signingOnFee));
  const agentCommission = Math.round(safeWage * 1.5);
  const totalUpfront = safeSigning + agentCommission;

  player.contract = {
    ...player.contract,
    wage: safeWage,
    startDate: state.currentDate,
    endDate: addDays(state.currentDate, safeYears * 365),
    releaseClause: Math.max(0, Math.round(offer.releaseClause)),
    appearanceBonus: Math.max(0, Math.round(offer.appearanceBonus)),
    goalBonus: Math.max(0, Math.round(offer.goalBonus)),
    assistBonus: Math.max(0, Math.round(offer.assistBonus)),
    loyaltyBonus: Math.max(0, Math.round(offer.loyaltyBonus)),
    signingOnFee: safeSigning,
    agentFee: agentCommission,
    negotiationStatus: 'accepted',
    negotiationNote: `Kontrak baru disepakati hingga ${addDays(state.currentDate, safeYears * 365)}.`,
    lastNegotiationDate: state.currentDate,
    pendingCounter: undefined,
  };

  player.squadRole = offer.rolePromise;
  player.happiness = clamp(player.happiness + 14, 0, 100);
  player.morale = clamp(player.morale + 10, 0, 100);
  player.managerRelation = clamp(player.managerRelation + 8, 0, 100);

  // Clear active contract renewal promises
  for (const pr of player.promises) {
    if (pr.type === 'contract_renewal' && pr.status === 'active') pr.status = 'kept';
  }

  // Deduct signing-on fee + agent fee directly from club balance & finance ledger
  if (safeSigning > 0) {
    recordTransaction(
      state.financeLedger,
      club,
      state.currentDate,
      'contract_bonus',
      -safeSigning,
      `Bonus tanda tangan kontrak baru ${player.name}`
    );
  }
  if (agentCommission > 0) {
    recordTransaction(
      state.financeLedger,
      club,
      state.currentDate,
      'agent_fee',
      -agentCommission,
      `Komisi agen perpanjangan kontrak ${player.name}`
    );
  }

  const totalWeeklyWages = calculateWeeklyWageBill(state.players, club.id) + calculateWeeklyStaffWages(state.staff, club.id);
  const overBudget = totalWeeklyWages > club.wageBudget;

  state.activityLog.unshift({
    date: state.currentDate,
    text: `Kontrak baru: ${player.name} (${safeYears} th, €${safeWage.toLocaleString('en-US')}/mgg)`,
  });

  state.news.unshift({
    id: `news-renew-${player.id}-${state.currentWeek}-${Date.now().toString(36)}`,
    date: state.currentDate,
    category: 'club',
    urgency: overBudget ? 'urgent' : 'normal',
    title: `${player.name} Perpanjang Kontrak (${safeYears} Tahun)`,
    body: overBudget
      ? `${player.name} sepakat bertahan hingga ${player.contract.endDate}. Peringatan Dewan: total beban gaji mingguan kini melewati batas anggaran klub!`
      : `${player.name} menandatangani kontrak baru senilai €${safeWage.toLocaleString('en-US')}/pekan hingga ${player.contract.endDate}.`,
    sender: 'Direktur Olahraga',
    read: false,
    relatedPlayerId: player.id,
    relatedClubId: club.id,
  });

  if (overBudget) {
    club.boardConfidence = clamp(club.boardConfidence - 2, 5, 100);
  }

  return { signingCost: totalUpfront, overBudget };
}

/**
 * Pays match appearance, goal, assist, and clean sheet bonuses directly through the finance ledger.
 */
export function processMatchContractBonuses(
  state: CareerState,
  report: MatchReport,
  homeClubId: string,
  awayClubId: string,
  homeScore: number,
  awayScore: number
): number {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return 0;
  const userSide: 'home' | 'away' | null =
    homeClubId === userClub.id ? 'home' : awayClubId === userClub.id ? 'away' : null;
  if (!userSide) return 0;

  const conceded = userSide === 'home' ? awayScore : homeScore;
  const pMap = new Map(state.players.map((p) => [p.id, p]));
  let totalApp = 0;
  let totalGoals = 0;
  let totalAssists = 0;
  let totalCS = 0;

  for (const r of report.playerRatings) {
    if (r.team !== userSide) continue;
    const p = pMap.get(r.playerId);
    if (!p) continue;
    totalApp += p.contract.appearanceBonus || 0;
    if (r.goals > 0) totalGoals += (p.contract.goalBonus || 0) * r.goals;
    if (r.assists > 0) totalAssists += (p.contract.assistBonus || 0) * r.assists;
    if (conceded === 0 && (r.position === 'GK' || ['CB', 'LB', 'RB'].includes(r.position))) {
      totalCS += p.contract.cleanSheetBonus || 0;
    }
  }

  const grandTotal = Math.round(totalApp + totalGoals + totalAssists + totalCS);
  if (grandTotal > 0) {
    const parts: string[] = [];
    if (totalApp > 0) parts.push(`tampil`);
    if (totalGoals > 0) parts.push(`gol`);
    if (totalAssists > 0) parts.push(`assist`);
    if (totalCS > 0) parts.push(`clean sheet`);
    recordTransaction(
      state.financeLedger,
      userClub,
      state.currentDate,
      'contract_bonus',
      -grandTotal,
      `Bonus performa laga (${parts.join(', ')})`
    );
  }
  return grandTotal;
}

/**
 * Pays annual loyalty bonuses at end-of-season rollover for retained user club players.
 */
export function processSeasonLoyaltyBonuses(state: CareerState): number {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return 0;
  const totalLoyalty = state.players
    .filter((p) => p.clubId === userClub.id && !p.isOnLoan && !p.retirementPlanned)
    .reduce((sum, p) => sum + (p.contract.loyaltyBonus || 0), 0);

  if (totalLoyalty > 0) {
    recordTransaction(
      state.financeLedger,
      userClub,
      state.currentDate,
      'contract_bonus',
      -Math.round(totalLoyalty),
      `Bonus loyalitas tahunan skuad (Musim ${state.season})`
    );
  }
  return Math.round(totalLoyalty);
}

/**
 * Weekly contract monitoring: flags expiring contracts, free transfer risks,
 * unhappy wages, renewal requests, and wage-budget overspend warnings.
 */
export function processWeeklyContractsAndAlerts(state: CareerState, rng: SeededRng): string[] {
  const highlights: string[] = [];
  const club = state.clubs.find((c) => c.id === state.userClubId);
  if (!club) return highlights;

  const userPlayers = state.players.filter((p) => p.clubId === club.id && !p.retirementPlanned);

  // Check club wage budget overspend
  const weeklyPlayerWages = calculateWeeklyWageBill(state.players, club.id);
  const weeklyStaffWages = calculateWeeklyStaffWages(state.staff, club.id);
  const totalWeekly = weeklyPlayerWages + weeklyStaffWages;

  if (totalWeekly > club.wageBudget) {
    const overspend = totalWeekly - club.wageBudget;
    club.boardConfidence = clamp(club.boardConfidence - 1, 5, 100);
    const warnId = `news-wage-over-${state.season}-${Math.floor(state.currentWeek / 4)}`;
    if (!state.news.some((n) => n.id === warnId)) {
      state.news.unshift({
        id: warnId,
        date: state.currentDate,
        category: 'board',
        urgency: 'urgent',
        title: 'Peringatan Dewan: Gaji Melewati Batas Anggaran',
        body: `Pengeluaran gaji mingguan (€${totalWeekly.toLocaleString('en-US')}) melampaui anggaran (€${club.wageBudget.toLocaleString('en-US')}) sebesar €${overspend.toLocaleString('en-US')}/pekan. Segera sesuaikan anggaran atau jual pemain bergaji tinggi.`,
        sender: 'Dewan Direksi',
        read: false,
      });
      highlights.push('Peringatan: pengeluaran gaji melewati anggaran klub!');
    }
  }

  for (const p of userPlayers) {
    const daysLeft = remainingContractDays(state.currentDate, p.contract.endDate);
    const externalInterest = getExternalInterestLevel(state, p, club);
    const expectedWage = calculateExpectedWeeklyWage(p, club, externalInterest);
    const isKey = ['star', 'important', 'regular'].includes(p.squadRole) || p.currentAbility >= 120;

    // Auto-flag wage unhappiness when significantly underpaid & performing
    if (
      !p.isYouth &&
      p.contract.wage < expectedWage * 0.7 &&
      p.contract.negotiationStatus !== 'wage_unhappy' &&
      p.contract.negotiationStatus !== 'accepted' &&
      rng.chance(0.22)
    ) {
      p.contract.negotiationStatus = 'wage_unhappy';
      p.contract.negotiationNote = `Merasa gaji jauh di bawah kontribusi (ekspektasi ~€${expectedWage.toLocaleString('en-US')}/mgg).`;
      p.happiness = clamp(p.happiness - 6, 10, 100);
      p.morale = clamp(p.morale - 4, 15, 100);
      const newsId = `news-wunhappy-${p.id}-${state.season}`;
      if (!state.news.some((n) => n.id === newsId)) {
        state.news.unshift({
          id: newsId,
          date: state.currentDate,
          category: 'club',
          urgency: isKey ? 'urgent' : 'normal',
          title: `${p.name} Tidak Puas dengan Gajinya`,
          body: `${p.name} merasa layak mendapatkan kenaikan gaji sesuai kontribusi dan statusnya di skuad. Buka Manajemen Gaji untuk bernegosiasi.`,
          sender: p.contract.agentName,
          read: false,
          relatedPlayerId: p.id,
        });
      }
    }

    // Renewal request when contract under 10 months for key players
    if (
      isKey &&
      !p.isOnLoan &&
      daysLeft > 0 &&
      daysLeft <= 300 &&
      p.contract.negotiationStatus === 'idle' &&
      rng.chance(0.3)
    ) {
      p.contract.negotiationStatus = 'requested_renewal';
      p.contract.negotiationNote = `Meminta pembicaraan perpanjangan kontrak sebelum memasuki masa bebas transfer.`;
      const newsId = `news-reqren-${p.id}-${state.season}`;
      if (!state.news.some((n) => n.id === newsId)) {
        state.news.unshift({
          id: newsId,
          date: state.currentDate,
          category: 'transfer',
          urgency: daysLeft <= 180 ? 'urgent' : 'normal',
          title: `${p.name} Meminta Perpanjangan Kontrak`,
          body: `Kontrak ${p.name} tersisa ${formatRemainingContract(state.currentDate, p.contract.endDate)}. Agennya ingin segera membuka negosiasi kontrak baru.`,
          sender: p.contract.agentName,
          read: false,
          relatedPlayerId: p.id,
        });
      }
    }

    // Reset expired rejection cooldown after 28 days so user can re-negotiate
    if (
      p.contract.negotiationStatus === 'rejected' &&
      p.contract.lastNegotiationDate &&
      daysBetween(p.contract.lastNegotiationDate, state.currentDate) >= 28
    ) {
      p.contract.negotiationStatus = daysLeft <= 300 && isKey ? 'requested_renewal' : 'idle';
    }

    // Free transfer risk warning once inside 6 months
    if (isKey && !p.isOnLoan && daysLeft > 0 && daysLeft <= 180) {
      const ftId = `news-ftrisk-${p.id}-${state.season}`;
      if (!state.news.some((n) => n.id === ftId)) {
        state.news.unshift({
          id: ftId,
          date: state.currentDate,
          category: 'transfer',
          urgency: 'urgent',
          title: `Risiko Pergi Gratis: ${p.name}`,
          body: `Kontrak ${p.name} tersisa kurang dari 6 bulan (${p.contract.endDate}). Segera perpanjang kontrak di menu Manajemen Gaji agar tidak pergi gratis!`,
          sender: 'Direktur Olahraga',
          read: false,
          relatedPlayerId: p.id,
        });
        highlights.push(`Risiko Bosman: kontrak ${p.name} < 6 bulan!`);
      }
    }
  }

  return highlights;
}
