import { SeededRng, clamp } from './prng';
import { recordTransaction } from './financeEngine';
import { checkSquadRegistration } from './competitionEngine';
import { addDays, positionToGroup } from '../utils/format';
import type {
  CareerState,
  Club,
  Player,
  ScoutReport,
  ScoutingAssignment,
  TransferOffer,
} from './types';

export function evaluateClubTransferOffer(
  offer: TransferOffer,
  player: Player,
  sellingClub: Club | null,
  currentDate: string
): { status: TransferOffer['status']; counterFee?: number; note: string } {
  // Free agent skips club stage straight to agent negotiation
  if (!sellingClub || offer.type === 'free' || offer.type === 'bosman') {
    return {
      status: 'agent_stage',
      note: 'Pemain bebas transfer. Lanjutkan langsung ke negosiasi kontrak dengan agen.',
    };
  }

  const totalValue = offer.fee + offer.installments * 0.9 + offer.addOns * 0.55;
  const target = player.transferListed ? player.marketValue * 0.85 : player.askingPrice;

  if (offer.type === 'loan' || offer.type === 'loan_option' || offer.type === 'loan_obligation') {
    if (player.squadRole === 'star' || player.squadRole === 'important') {
      return { status: 'rejected', note: `${sellingClub.name} menolak meminjamkan pemain kunci mereka.` };
    }
    if (offer.type === 'loan_obligation' && offer.fee <= 0) {
      return { status: 'club_counter', counterFee: player.marketValue, note: `${sellingClub.name} hanya menyetujui wajib beli dengan nilai pembelian yang jelas.` };
    }
    if (offer.type === 'loan_option' && offer.fee <= 0) {
      return { status: 'club_counter', counterFee: Math.round(player.marketValue * 0.85), note: `${sellingClub.name} meminta opsi beli dengan nilai yang disepakati.` };
    }
    return {
      status: 'agent_stage',
      note: `${sellingClub.name} menyetujui proposal peminjaman. Lanjutkan ke negosiasi dengan agen.`,
    };
  }

  if (offer.type === 'exchange') {
    if (!offer.exchangePlayerId) {
      return { status: 'rejected', note: `${sellingClub.name} membutuhkan pemain penukar dalam paket ini.` };
    }
  }

  // Release clause triggers automatic acceptance once the fee reaches it
  if (player.contract.releaseClause > 0 && offer.fee >= player.contract.releaseClause) {
    return {
      status: 'agent_stage',
      note: `Klausul pelepasan ${player.name} terpenuhi. ${sellingClub.name} wajib menerima tawaran.`,
    };
  }

  if (totalValue >= target * 0.96) {
    return {
      status: 'agent_stage',
      note: `${sellingClub.name} menerima tawaran sebesar ${Math.round(totalValue).toLocaleString('en-US')}. Negosiasi agen dibuka!`,
    };
  }

  if (totalValue >= target * 0.72) {
    const counter = Math.round(target * 1.04);
    return {
      status: 'club_counter',
      counterFee: counter,
      note: `${sellingClub.name} mengajukan counter-offer. Mereka meminta paket sekitar ${Math.round(counter).toLocaleString('en-US')}.`,
    };
  }

  return {
    status: 'rejected',
    note: `${sellingClub.name} menolak tawaran karena dinilai terlalu rendah (${currentDate}).`,
  };
}

export function evaluateAgentContractOffer(
  offer: TransferOffer,
  player: Player,
  buyingClub: Club
): { status: TransferOffer['status']; counterWage?: number; note: string } {
  const repGap = buyingClub.reputation - (player.currentAbility * 45);
  if (repGap < -2400 && offer.wage < player.contract.wage * 1.6) {
    return {
      status: 'rejected',
      note: `${player.name} meragukan reputasi ${buyingClub.name} untuk saat ini.`,
    };
  }

  const expectedWage = Math.round(
    Math.max(player.contract.wage * (player.clubId === buyingClub.id ? 1.05 : 1.15), player.marketValue * 0.004)
  );
  const roleOk =
    player.squadRole === 'star'
      ? ['star', 'important'].includes(offer.rolePromise)
      : true;

  if (!roleOk) {
    return {
      status: 'agent_counter',
      counterWage: expectedWage,
      note: `Agen meminta jaminan peran minimal "Pemain Penting" untuk ${player.name}.`,
    };
  }

  if (offer.wage >= expectedWage * 0.95) {
    return {
      status: 'accepted',
      note: `Agen dan ${player.name} menyetujui seluruh syarat kontrak! Siap dikonfirmasi.`,
    };
  }

  if (offer.wage >= expectedWage * 0.74) {
    return {
      status: 'agent_counter',
      counterWage: expectedWage,
      note: `Agen meminta kenaikan gaji menjadi sekitar ${expectedWage.toLocaleString('en-US')}/pekan.`,
    };
  }

  return {
    status: 'rejected',
    note: `Agen menghentikan negosiasi karena tawaran gaji terlalu jauh dari ekspektasi.`,
  };
}

export function finalizeTransfer(state: CareerState, offer: TransferOffer): boolean {
  const player = state.players.find((p) => p.id === offer.playerId);
  const toClub = state.clubs.find((c) => c.id === offer.toClubId);
  if (!player || !toClub) return false;
  if (player.clubId === toClub.id) return false;
  if (state.transferHistory.some((h) => h.id === `tr-hist-${offer.id}`)) return false;

  const exchangePlayer = offer.exchangePlayerId
    ? state.players.find((p) => p.id === offer.exchangePlayerId)
    : undefined;
  if (offer.type === 'exchange' && (!exchangePlayer || exchangePlayer.clubId !== toClub.id)) return false;

  const fromClub = offer.fromClubId ? state.clubs.find((c) => c.id === offer.fromClubId) : undefined;
  const toLeague = state.leagues.find((l) => l.id === toClub.leagueId);
  if (!toLeague) return false;

  const windowMonth = parseInt(state.currentDate.slice(5, 7), 10);
  if (!toLeague.rules.transferWindowMonths.includes(windowMonth)) return false;
  if (toClub.transferEmbargoUntil && state.currentDate <= toClub.transferEmbargoUntil) return false;

  const upfrontCost = offer.fee + offer.signingOnFee + offer.agentFee;
  if (toClub.balance < upfrontCost) return false;

  const existingSquad = state.players.filter((p) => p.clubId === toClub.id && p.isRegistered && p.id !== player.id);
  const beforeReg = checkSquadRegistration(existingSquad, toLeague);
  const afterReg = checkSquadRegistration(
    [...existingSquad, { ...player, clubId: toClub.id, isRegistered: true }],
    toLeague
  );
  if (afterReg.registeredCount > 25 || afterReg.foreignCount > toLeague.rules.maxForeignPlayers) return false;
  if (beforeReg.homegrownCount >= toLeague.rules.minHomegrown && afterReg.homegrownCount < toLeague.rules.minHomegrown) return false;
  if (beforeReg.u21Count >= toLeague.rules.u21SlotsRequired && afterReg.u21Count < toLeague.rules.u21SlotsRequired) return false;

  const snapshot = {
    player: structuredClone(player),
    exchangePlayer: exchangePlayer ? structuredClone(exchangePlayer) : null,
    toClub: structuredClone(toClub),
    fromClub: fromClub ? structuredClone(fromClub) : null,
    offerStatus: offer.status,
    offerUpdatedDate: offer.updatedDate,
    financeLedger: state.financeLedger.slice(),
    transferHistory: state.transferHistory.slice(),
    news: state.news.slice(),
    activityLog: state.activityLog.slice(),
  };

  try {
  // Record history entry on previous club
  if (fromClub) {
    player.careerHistory.push({
      season: state.season,
      clubCanonicalId: fromClub.canonicalId,
      clubName: fromClub.name,
      appearances: player.stats.appearances,
      goals: player.stats.goals,
      assists: player.stats.assists,
      avgRating: player.stats.appearances > 0 ? Math.round((player.stats.ratingSum / player.stats.appearances) * 10) / 10 : 6.5,
      transferFee: offer.fee,
    });
  }

  if (offer.type === 'loan' || offer.type === 'loan_option' || offer.type === 'loan_obligation') {
    player.parentClubId = fromClub?.id ?? null;
    player.isOnLoan = true;
    player.loanEndDate = addDays(state.currentDate, 300);
    player.loanObligation = offer.type === 'loan_obligation';
    if (offer.type !== 'loan') player.loanOptionFee = offer.fee;
  } else {
    player.isOnLoan = false;
    player.parentClubId = null;
    player.contract = {
      ...player.contract,
      wage: offer.wage,
      startDate: state.currentDate,
      endDate: addDays(state.currentDate, offer.contractYears * 365),
      releaseClause: offer.releaseClause || Math.round(player.marketValue * 2.2),
      assistBonus: player.contract.assistBonus ?? Math.round(offer.wage * 0.05),
      signingOnFee: offer.signingOnFee,
      agentFee: offer.agentFee,
      sellOnClausePct: offer.sellOnPct,
      negotiationStatus: 'idle',
      negotiationNote: undefined,
      pendingCounter: undefined,
    };
  }

  if (offer.type === 'exchange' && exchangePlayer && fromClub) {
    exchangePlayer.clubId = fromClub.id;
    exchangePlayer.isRegistered = true;
    exchangePlayer.isYouth = false;
    exchangePlayer.transferListed = false;
  }

  player.clubId = toClub.id;
  player.squadRole = offer.rolePromise;
  player.isRegistered = true;
  player.transferListed = false;
  player.loanListed = false;
  player.isYouth = false;
  player.morale = clamp(player.morale + 10, 40, 100);
  player.happiness = clamp(player.happiness + 12, 40, 100);
  if (toClub.id === state.userClubId) {
    player.scoutKnowledge = 100;
  }

  // Handle finances atomically, with ledger entries for both user and AI clubs
  if (offer.fee > 0) recordTransaction(state.financeLedger, toClub, state.currentDate, 'transfer_in', -offer.fee, `Biaya transfer ${player.name}`);
  if (offer.agentFee + offer.signingOnFee > 0) {
    recordTransaction(state.financeLedger, toClub, state.currentDate, 'agent_fee', -(offer.agentFee + offer.signingOnFee), `Biaya agen & signing ${player.name}`);
  }
  toClub.transferBudget = Math.max(0, toClub.transferBudget - offer.fee);

  if (fromClub) {
    if (offer.fee > 0) recordTransaction(state.financeLedger, fromClub, state.currentDate, 'transfer_out', offer.fee, `Penjualan ${player.name} ke ${toClub.name}`);
    fromClub.transferBudget += Math.round(offer.fee * 0.75);
    if (!fromClub.recordTransferOut || offer.fee > fromClub.recordTransferOut.fee) {
      fromClub.recordTransferOut = { player: player.name, fee: offer.fee, season: state.season };
    }
  }
  if (!toClub.recordTransferIn || offer.fee > toClub.recordTransferIn.fee) {
    toClub.recordTransferIn = { player: player.name, fee: offer.fee, season: state.season };
  }

  offer.status = 'completed';
  offer.updatedDate = state.currentDate;

  state.transferHistory.unshift({
    id: `tr-hist-${offer.id}`,
    season: state.season,
    date: state.currentDate,
    playerId: player.id,
    playerName: player.name,
    fromClubId: fromClub?.id ?? null,
    fromClubName: fromClub?.name ?? 'Bebas Transfer',
    toClubId: toClub.id,
    toClubName: toClub.name,
    type: offer.type,
    fee: offer.fee,
  });

  state.news.unshift({
    id: `news-tr-${offer.id}`,
    date: state.currentDate,
    category: 'transfer',
    urgency: toClub.id === state.userClubId || fromClub?.id === state.userClubId ? 'urgent' : 'low',
    title: `Resmi: ${player.name} bergabung ke ${toClub.name}`,
    body: `${toClub.name} menyelesaikan transfer ${player.name} dari ${fromClub?.name ?? 'status bebas transfer'} (${offer.type === 'free' ? 'Gratis' : `€${offer.fee.toLocaleString('en-US')}`}).`,
    sender: 'Bursa Transfer',
    read: false,
    relatedPlayerId: player.id,
    relatedClubId: toClub.id,
  });

  state.activityLog.unshift({
    date: state.currentDate,
    text: `Transfer selesai: ${player.name} → ${toClub.name}`,
  });

  return true;
  } catch {
    Object.assign(player, snapshot.player);
    if (exchangePlayer && snapshot.exchangePlayer) Object.assign(exchangePlayer, snapshot.exchangePlayer);
    Object.assign(toClub, snapshot.toClub);
    if (fromClub && snapshot.fromClub) Object.assign(fromClub, snapshot.fromClub);
    offer.status = snapshot.offerStatus;
    offer.updatedDate = snapshot.offerUpdatedDate;
    state.financeLedger = snapshot.financeLedger;
    state.transferHistory = snapshot.transferHistory;
    state.news = snapshot.news;
    state.activityLog = snapshot.activityLog;
    return false;
  }
}

export function processScoutingAssignments(state: CareerState, rng: SeededRng): void {
  const userClubId = state.userClubId;
  for (const asg of state.scoutingAssignments) {
    if (asg.status !== 'active') continue;
    asg.weeksRemaining = Math.max(0, asg.weeksRemaining - 1);

    // Reveal 2 matching players per week
    const candidates = state.players.filter((p) => {
      if (p.clubId === userClubId) return false;
      if (p.scoutKnowledge >= 95) return false;
      if (asg.region !== 'ALL' && p.nationality !== asg.region) return false;
      if (asg.positionFilter !== 'ALL' && positionToGroup(p.primaryPosition) !== asg.positionFilter) return false;
      if (p.age > asg.maxAge) return false;
      return true;
    });

    const picked = rng.shuffle(candidates).slice(0, 2);
    for (const p of picked) {
      const scout = state.staff.find((s) => s.id === asg.scoutId);
      const gain = clamp(18 + (scout?.judging ?? 10) * 2.2, 20, 48);
      p.scoutKnowledge = Math.min(100, Math.round(p.scoutKnowledge + gain));
      if (!asg.foundPlayerIds.includes(p.id)) asg.foundPlayerIds.push(p.id);

      const pros: string[] = [];
      const cons: string[] = [];
      if (p.potentialAbility >= p.currentAbility + 18) pros.push('Potensi berkembang sangat tinggi');
      if (p.personality.professionalism >= 14) pros.push('Profesionalisme dan mentalitas baik');
      if (p.attributes.pace >= 15) pros.push('Kecepatan eksplosif');
      if (p.hidden.injuryProneness >= 13) cons.push('Riwayat/risiko cedera cukup tinggi');
      if (p.contract.wage > 60_000) cons.push('Ekspektasi gaji cukup berat');
      if (pros.length === 0) pros.push('Profil solid untuk rotasi skuad');
      if (cons.length === 0) cons.push('Tidak ada kelemahan mencolok');

      const report: ScoutReport = {
        id: `sr-${p.id}-${state.currentWeek}`,
        playerId: p.id,
        playerName: p.name,
        date: state.currentDate,
        scoutName: asg.scoutName,
        confidence: p.scoutKnowledge,
        abilityEstimate: Math.round(p.currentAbility / 2),
        potentialEstimate: Math.round(p.potentialAbility / 2),
        tacticalFit: clamp(Math.round(58 + p.hidden.versatility * 1.6 + rng.int(-5, 10)), 45, 96),
        pros,
        cons,
        recommendation:
          p.potentialAbility >= 145 || (p.currentAbility >= 132 && p.marketValue < 8_000_000)
            ? 'sign'
            : p.currentAbility >= 115
            ? 'monitor'
            : 'avoid',
      };
      state.scoutReports.unshift(report);
      if (state.scoutReports.length > 80) state.scoutReports.length = 80;
    }

    if (asg.weeksRemaining === 0) {
      asg.status = 'completed';
      state.news.unshift({
        id: `news-sc-${asg.id}`,
        date: state.currentDate,
        category: 'club',
        urgency: 'normal',
        title: `Penugasan Scout Selesai: ${asg.region}`,
        body: `${asg.scoutName} menyelesaikan misi pencarian bakat dan menemukan ${asg.foundPlayerIds.length} laporan pemain baru.`,
        sender: asg.scoutName,
        read: false,
      });
    }
  }
}

const POSITION_GROUPS = ['GK', 'DEF', 'MID', 'FWD'] as const;
const MIN_GROUP_DEPTH: Record<(typeof POSITION_GROUPS)[number], number> = { GK: 2, DEF: 6, MID: 6, FWD: 4 };

/**
 * Populates realistic transfer-listed and loan-listed players across AI clubs so the
 * transfer market is alive from Day 1 and heals older saves with zero listed players.
 */
export function ensureTransferMarketListings(state: CareerState, providedRng?: SeededRng): number {
  const rng = providedRng ?? new SeededRng(SeededRng.combine(state.masterSeed, 'market-list', state.season, state.currentWeek));
  let updated = 0;

  for (const club of state.clubs) {
    if (club.id === state.userClubId) continue;
    const squad = state.players.filter((p) => p.clubId === club.id && !p.retirementPlanned && !p.isOnLoan);
    if (squad.length < 14) continue;

    const currentForSale = squad.filter((p) => p.transferListed).length;
    const currentForLoan = squad.filter((p) => p.loanListed).length;

    // Target 2-3 players for sale per AI club (preferring surplus, older, or unhappy players)
    if (currentForSale < 2) {
      const saleCandidates = squad
        .filter((p) => !p.transferListed && !p.loanListed && !p.isYouth && p.squadRole !== 'star')
        .sort((a, b) => {
          const scoreA = (a.happiness < 65 ? 25 : 0) + (a.age >= 28 ? 18 : 0) + (a.squadRole === 'fringe' ? 20 : a.squadRole === 'squad' ? 10 : 0) - a.currentAbility * 0.2;
          const scoreB = (b.happiness < 65 ? 25 : 0) + (b.age >= 28 ? 18 : 0) + (b.squadRole === 'fringe' ? 20 : b.squadRole === 'squad' ? 10 : 0) - b.currentAbility * 0.2;
          return scoreB - scoreA;
        })
        .slice(0, 6);

      const picks = rng.shuffle(saleCandidates).slice(0, Math.min(3 - currentForSale, saleCandidates.length));
      for (const p of picks) {
        p.transferListed = true;
        p.askingPrice = Math.max(25_000, Math.round(p.marketValue * rng.float(0.8, 0.96)));
        updated++;
      }
    }

    // Target 1-2 young prospects available for loan per AI club
    if (currentForLoan < 1) {
      const loanCandidates = squad
        .filter((p) => !p.transferListed && !p.loanListed && p.age <= 22 && !['star', 'important'].includes(p.squadRole))
        .sort((a, b) => b.potentialAbility - a.potentialAbility)
        .slice(0, 5);
      const loanPicks = rng.shuffle(loanCandidates).slice(0, Math.min(2 - currentForLoan, loanCandidates.length));
      for (const p of loanPicks) {
        p.loanListed = true;
        updated++;
      }
    }
  }

  return updated;
}

export function processAiTransferActivity(state: CareerState, rng: SeededRng): void {
  // Keep transfer/loan market refreshed weekly across AI clubs
  if (rng.chance(0.35)) {
    ensureTransferMarketListings(state, rng);
  }
  if (!rng.chance(0.65)) return;

  const month = parseInt(state.currentDate.slice(5, 7), 10);
  const aiClubs = state.clubs.filter((c) => {
    if (c.id === state.userClubId || c.transferBudget <= 450_000) return false;
    const league = state.leagues.find((l) => l.id === c.leagueId);
    if (!league || !league.rules.transferWindowMonths.includes(month)) return false;
    if (c.transferEmbargoUntil && state.currentDate <= c.transferEmbargoUntil) return false;
    return true;
  });
  if (aiClubs.length === 0) return;

  const buyer = rng.weightedPick(aiClubs, aiClubs.map((c) => Math.max(1, c.transferBudget)));
  const squad = state.players.filter((p) => p.clubId === buyer.id && !p.retirementPlanned);

  const needs = POSITION_GROUPS.map((group) => {
    const list = squad.filter((p) => positionToGroup(p.primaryPosition) === group);
    const avgAbility = list.length > 0 ? list.reduce((sum, p) => sum + p.currentAbility, 0) / list.length : 0;
    return {
      group,
      avgAbility,
      priority: Math.max(0, MIN_GROUP_DEPTH[group] - list.length) * 15 + (130 - avgAbility),
    };
  }).sort((a, b) => b.priority - a.priority);

  for (const need of needs) {
    const candidates = state.players.filter((p) => {
      if (!p.clubId || p.clubId === buyer.id || p.clubId === state.userClubId) return false;
      if (positionToGroup(p.primaryPosition) !== need.group) return false;
      if (p.age > 29 || p.squadRole === 'star') return false;
      if (p.currentAbility < need.avgAbility - 3) return false;
      const cost = Math.round(Math.max(p.askingPrice * 1.02, p.marketValue * 1.05));
      return cost <= buyer.transferBudget * 0.85 && cost <= buyer.balance;
    });
    if (candidates.length === 0) continue;

    const scored = candidates
      .map((p) => ({
        p,
        score: p.currentAbility + (p.potentialAbility - p.currentAbility) * 0.25 - p.marketValue / 250_000,
      }))
      .sort((a, b) => b.score - a.score);
    const shortlist = scored.slice(0, 5);
    const target = rng.pick(shortlist).p;
    const sellingClub = state.clubs.find((c) => c.id === target.clubId);
    if (!sellingClub) continue;

    const fee = Math.round(Math.max(target.askingPrice * 1.02, target.marketValue * 1.05));
    const offer: TransferOffer = {
      id: `ai-tr-${state.currentWeek}-${state.transferHistory.length}`,
      playerId: target.id,
      playerName: target.name,
      fromClubId: sellingClub.id,
      fromClubName: sellingClub.name,
      toClubId: buyer.id,
      toClubName: buyer.name,
      type: 'permanent',
      fee,
      installments: 0,
      addOns: 0,
      sellOnPct: 0,
      buyBackFee: 0,
      wage: Math.round(target.contract.wage * 1.15),
      contractYears: 3,
      signingOnFee: 0,
      agentFee: 0,
      releaseClause: Math.round(target.marketValue * 2.1),
      rolePromise: target.currentAbility > need.avgAbility + 8 ? 'important' : 'regular',
      status: 'accepted',
      stageNotes: 'AI transfer',
      createdDate: state.currentDate,
      updatedDate: state.currentDate,
      direction: 'incoming',
    };
    if (finalizeTransfer(state, offer)) return;
  }
}

export function createScoutingAssignment(
  state: CareerState,
  scoutId: string,
  region: string,
  positionFilter: ScoutingAssignment['positionFilter'],
  maxAge: number,
  weeksTotal: number
): ScoutingAssignment | null {
  const scout = state.staff.find((s) => s.id === scoutId && s.clubId === state.userClubId);
  if (!scout) return null;
  if (state.scoutingAssignments.some((a) => a.scoutId === scoutId && a.status === 'active')) return null;
  const cost = weeksTotal * 3500;
  const club = state.clubs.find((c) => c.id === state.userClubId);
  if (!club || club.balance < cost) return null;
  recordTransaction(state.financeLedger, club, state.currentDate, 'other', -cost, `Biaya penugasan scout (${region})`);
  const asg: ScoutingAssignment = {
    id: `sc-asg-${Date.now()}`,
    scoutId: scout.id,
    scoutName: scout.name,
    region,
    positionFilter,
    maxAge,
    minPotentialHint: 120,
    weeksTotal,
    weeksRemaining: weeksTotal,
    cost,
    status: 'active',
    foundPlayerIds: [],
  };
  state.scoutingAssignments.unshift(asg);
  return asg;
}

export function resolveLoanOption(
  state: CareerState,
  playerId: string,
  exercise: boolean
): { ok: boolean; message: string } {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.isOnLoan || !player.parentClubId) {
    return { ok: false, message: 'Pemain bukan sedang dalam status pinjaman.' };
  }
  if (!player.loanOptionFee) {
    return { ok: false, message: 'Pemain ini tidak memiliki opsi beli.' };
  }

  const buyingClub = state.clubs.find((c) => c.id === player.clubId);
  const parentClub = state.clubs.find((c) => c.id === player.parentClubId);
  if (!buyingClub || !parentClub) {
    return { ok: false, message: 'Klub induk atau klub peminjam tidak ditemukan.' };
  }

  if (!exercise) {
    player.clubId = parentClub.id;
    player.isOnLoan = false;
    player.parentClubId = null;
    player.loanEndDate = undefined;
    player.loanOptionFee = undefined;
    player.loanObligation = false;
    player.isRegistered = true;
    return { ok: true, message: `${player.name} dikembalikan ke ${parentClub.name}.` };
  }

  if (buyingClub.balance < player.loanOptionFee) {
    return { ok: false, message: 'Saldo klub tidak cukup untuk menjalankan opsi beli.' };
  }

  const fee = player.loanOptionFee;
  buyingClub.transferBudget = Math.max(0, buyingClub.transferBudget - fee);
  recordTransaction(state.financeLedger, buyingClub, state.currentDate, 'transfer_in', -fee, `Opsi beli ${player.name}`);
  recordTransaction(state.financeLedger, parentClub, state.currentDate, 'transfer_out', fee, `Penjualan opsi beli ${player.name}`);
  parentClub.transferBudget += Math.round(fee * 0.75);
  player.isOnLoan = false;
  player.parentClubId = null;
  player.loanEndDate = undefined;
  player.loanOptionFee = undefined;
  player.loanObligation = false;
  player.contract = {
    ...player.contract,
    startDate: state.currentDate,
    endDate: addDays(state.currentDate, 365 * 3),
  };
  player.isRegistered = true;
  player.transferListed = false;
  state.transferHistory.unshift({
    id: `tr-loan-option-${player.id}-${state.season}`,
    season: state.season,
    date: state.currentDate,
    playerId: player.id,
    playerName: player.name,
    fromClubId: parentClub.id,
    fromClubName: parentClub.name,
    toClubId: buyingClub.id,
    toClubName: buyingClub.name,
    type: 'loan_option',
    fee,
  });
  state.news.unshift({
    id: `news-loan-option-${player.id}-${state.season}`,
    date: state.currentDate,
    category: 'transfer',
    urgency: 'urgent',
    title: `Opsi Beli Aktif: ${player.name}`,
    body: `${buyingClub.name} membeli ${player.name} secara permanen dengan nilai €${fee.toLocaleString('en-US')}.`,
    sender: 'Bursa Transfer',
    read: false,
    relatedPlayerId: player.id,
    relatedClubId: buyingClub.id,
  });
  return { ok: true, message: `Opsi beli ${player.name} diselesaikan senilai €${fee.toLocaleString('en-US')}.` };
}
