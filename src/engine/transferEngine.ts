import { SeededRng, clamp } from './prng';
import { recordTransaction } from './financeEngine';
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
    return {
      status: 'agent_stage',
      note: `${sellingClub.name} menyetujui proposal peminjaman. Lanjutkan ke negosiasi dengan agen.`,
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

  const fromClub = offer.fromClubId ? state.clubs.find((c) => c.id === offer.fromClubId) : undefined;
  const upfrontCost = offer.fee + offer.signingOnFee + offer.agentFee;
  if (toClub.id === state.userClubId && toClub.balance < upfrontCost - 2_000_000) {
    return false;
  }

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
    if (offer.type !== 'loan') player.loanOptionFee = offer.fee;
    if (offer.type === 'loan_obligation') player.loanObligation = true;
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

  // Handle finances atomically
  if (toClub.id === state.userClubId) {
    if (offer.fee > 0) recordTransaction(state.financeLedger, toClub, state.currentDate, 'transfer_in', -offer.fee, `Biaya transfer ${player.name}`);
    if (offer.agentFee + offer.signingOnFee > 0) {
      recordTransaction(state.financeLedger, toClub, state.currentDate, 'agent_fee', -(offer.agentFee + offer.signingOnFee), `Biaya agen & signing ${player.name}`);
    }
    toClub.transferBudget = Math.max(0, toClub.transferBudget - offer.fee);
  } else {
    toClub.balance -= upfrontCost;
    toClub.transferBudget = Math.max(0, toClub.transferBudget - offer.fee);
  }

  if (fromClub) {
    if (fromClub.id === state.userClubId) {
      if (offer.fee > 0) recordTransaction(state.financeLedger, fromClub, state.currentDate, 'transfer_out', offer.fee, `Penjualan ${player.name} ke ${toClub.name}`);
      fromClub.transferBudget += Math.round(offer.fee * 0.75);
    } else {
      fromClub.balance += offer.fee;
      fromClub.transferBudget += Math.round(offer.fee * 0.75);
    }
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

export function processAiTransferActivity(state: CareerState, rng: SeededRng): void {
  const month = parseInt(state.currentDate.slice(5, 7), 10);
  if (![1, 6, 7, 8].includes(month)) return; // Only during transfer window months
  if (!rng.chance(0.45)) return;

  const aiClubs = state.clubs.filter((c) => c.id !== state.userClubId && c.transferBudget > 450_000);
  if (aiClubs.length === 0) return;

  const buyer = rng.pick(aiClubs);
  const candidates = state.players.filter(
    (p) => p.clubId !== buyer.id && p.clubId !== state.userClubId && p.marketValue <= buyer.transferBudget * 0.85 && p.age <= 29
  );
  if (candidates.length === 0) return;

  const target = rng.pick(candidates);
  const offer: TransferOffer = {
    id: `ai-tr-${state.currentWeek}-${target.id}`,
    playerId: target.id,
    playerName: target.name,
    fromClubId: target.clubId,
    fromClubName: state.clubs.find((c) => c.id === target.clubId)?.name ?? 'Bebas Transfer',
    toClubId: buyer.id,
    toClubName: buyer.name,
    type: target.clubId ? 'permanent' : 'free',
    fee: target.clubId ? Math.round(target.marketValue * rng.float(0.95, 1.2)) : 0,
    installments: 0,
    addOns: 0,
    sellOnPct: 0,
    buyBackFee: 0,
    wage: Math.round(target.contract.wage * 1.15),
    contractYears: 3,
    signingOnFee: 0,
    agentFee: 0,
    releaseClause: Math.round(target.marketValue * 2.1),
    rolePromise: 'regular',
    status: 'accepted',
    stageNotes: 'AI transfer',
    createdDate: state.currentDate,
    updatedDate: state.currentDate,
    direction: 'incoming',
  };
  finalizeTransfer(state, offer);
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
