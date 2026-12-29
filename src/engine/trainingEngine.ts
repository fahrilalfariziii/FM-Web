import { SeededRng, clamp } from './prng';
import { generatePlayer } from './worldGenerator';
import { addDays } from '../utils/format';
import { recordTransaction } from './financeEngine';
import type { CareerState, Player, PlayerAttributes, PositionCode } from './types';

const FOCUS_ATTR_MAP: Record<Player['trainingFocus'], Array<keyof PlayerAttributes>> = {
  balanced: ['passing', 'decisions', 'stamina', 'firstTouch'],
  attacking: ['finishing', 'offTheBall', 'dribbling', 'composure'],
  defending: ['tackling', 'marking', 'positioning', 'heading'],
  technical: ['passing', 'firstTouch', 'dribbling', 'crossing'],
  physical: ['pace', 'acceleration', 'stamina', 'strength'],
  mental: ['decisions', 'vision', 'anticipation', 'teamwork'],
  goalkeeping: ['reflexes', 'handling', 'diving', 'commandArea'],
  setPieces: ['setPieces', 'crossing', 'heading', 'longShots'],
};

export function processWeeklyTraining(state: CareerState, rng: SeededRng): string {
  const userClubId = state.userClubId;
  const trainingFacility = state.facilities.find((f) => f.clubId === userClubId && f.type === 'training');
  const medicalFacility = state.facilities.find((f) => f.clubId === userClubId && f.type === 'medical');
  const coachAvg = (() => {
    const coaches = state.staff.filter((s) => s.clubId === userClubId && ['assistant_manager', 'tactical_coach', 'fitness_coach', 'gk_coach'].includes(s.role));
    if (coaches.length === 0) return 10;
    return coaches.reduce((s, c) => s + c.coaching, 0) / coaches.length;
  })();

  const facBonus = ((trainingFacility?.level ?? 5) - 5) * 0.06;
  const medBonus = ((medicalFacility?.level ?? 5) - 5) * 0.07;
  const intensityMult = state.training.intensity === 'high' ? 1.35 : state.training.intensity === 'low' ? 0.65 : 1.0;

  let improvedCount = 0;
  let injuredCount = 0;

  // Recover injuries across all players
  for (const p of state.players) {
    if (p.injury) {
      const recoveryBoost = p.clubId === userClubId && medBonus > 0 && rng.chance(0.18 + medBonus) ? 1.3 : 1;
      p.injury.weeksRemaining = Math.max(0, p.injury.weeksRemaining - recoveryBoost);
      if (p.injury.weeksRemaining <= 0) {
        if (p.clubId === userClubId) {
          state.news.unshift({
            id: `news-rec-${p.id}-${state.currentWeek}`,
            date: state.currentDate,
            category: 'injury',
            urgency: 'normal',
            title: `${p.name} pulih dari cedera`,
            body: `Tim medis menyatakan ${p.name} telah fit dan dapat kembali berlatih penuh bersama skuad.`,
            sender: 'Tim Medis',
            read: false,
            relatedPlayerId: p.id,
          });
        }
        p.injury = null;
        p.fitness = Math.max(p.fitness, 76);
      }
      continue;
    }

    // Natural weekly recovery for non-injured players
    const isUserPlayer = p.clubId === userClubId;
    const clubIntensity = isUserPlayer ? state.training.intensity : 'normal';
    const restBias = clubIntensity === 'low' ? 8 : 3;
    p.fitness = clamp(p.fitness + restBias + Math.round(p.attributes.naturalFitness * 0.25), 55, 100);
    p.fatigue = clamp(p.fatigue - (clubIntensity === 'high' ? 2 : 7), 0, 100);
    p.sharpness = clamp(p.sharpness + (clubIntensity === 'high' ? 3 : 1), 40, 100);

    // Development / Aging (more active for user club, lightweight for AI)
    if (p.clubId === userClubId) {
      // Mentoring boost from senior player
      const mentor = p.mentorId ? state.players.find((m) => m.id === p.mentorId) : undefined;
      if (mentor && p.age <= 22 && rng.chance(0.16)) {
        if (mentor.personality.professionalism > p.personality.professionalism) {
          p.personality.professionalism = Math.min(20, p.personality.professionalism + 1);
        }
      }

      const agePotentialFactor = p.age <= 20 ? 1.45 : p.age <= 23 ? 1.15 : p.age <= 26 ? 0.65 : p.age <= 29 ? 0.2 : -0.35;
      const room = p.potentialAbility - p.currentAbility;
      const coachMult = 0.7 + coachAvg / 22 + facBonus;

      if (agePotentialFactor > 0 && room > 0 && rng.chance(clamp(0.14 * agePotentialFactor * intensityMult * coachMult, 0.03, 0.42))) {
        p.currentAbility = Math.min(p.potentialAbility, p.currentAbility + 1);
        const focusAttrs = FOCUS_ATTR_MAP[p.trainingFocus];
        const roleAttrBonus: Partial<Record<string, Array<keyof PlayerAttributes>>> = {
          GK_TRAD: ['reflexes', 'handling', 'diving'],
          SK: ['reflexes', 'commandArea', 'oneOnOnes'],
          CD: ['tackling', 'marking', 'heading'],
          FB: ['pace', 'crossing', 'stamina'],
          WB: ['pace', 'crossing', 'stamina'],
          DM_HOLD: ['tackling', 'positioning', 'decisions'],
          DLP: ['passing', 'vision', 'composure'],
          CM_SUP: ['passing', 'workRate', 'stamina'],
          AP: ['vision', 'passing', 'composure'],
          W: ['pace', 'crossing', 'dribbling'],
          AF: ['finishing', 'composure', 'offTheBall'],
        };
        const roleAttrs = p.trainingRoleTarget ? roleAttrBonus[p.trainingRoleTarget] : undefined;
        const attrKey = rng.pick(roleAttrs?.length ? roleAttrs : focusAttrs);
        p.attributes[attrKey] = Math.min(20, p.attributes[attrKey] + 1);
        p.marketValue = Math.round(p.marketValue * 1.035);
        improvedCount++;
      } else if (p.age >= 31 && rng.chance(0.11)) {
        p.currentAbility = Math.max(55, p.currentAbility - 1);
        if (p.attributes.pace > 5) p.attributes.pace -= 1;
        if (p.attributes.stamina > 5) p.attributes.stamina -= 1;
        p.marketValue = Math.round(p.marketValue * 0.96);
      }

      // Training injury check
      const injProb = clamp((0.004 + (p.hidden.injuryProneness / 20) * 0.012) * intensityMult * (1 - medBonus * 0.5), 0.002, 0.045);
      if (rng.chance(injProb)) {
        const weeks = rng.int(1, 3);
        p.injury = {
          type: rng.pick(['Cedera otot ringan saat latihan', 'Memar engkel', 'Ketegangan hamstring']),
          severity: weeks >= 3 ? 'moderate' : 'minor',
          weeksRemaining: weeks,
          returnDate: addDays(state.currentDate, weeks * 7),
        };
        p.injuryHistory.push({ date: state.currentDate, type: p.injury.type, weeks });
        injuredCount++;
      }

      // Track dev point every 4 weeks
      if (state.currentWeek % 4 === 0) {
        p.devHistory.push({
          date: state.currentDate,
          ca: p.currentAbility,
          value: p.marketValue,
          morale: p.morale,
        });
        if (p.devHistory.length > 24) p.devHistory.shift();
      }
    } else if (p.clubId) {
      // Lightweight AI squad development and decline
      const ageFactor = p.age <= 20 ? 1.45 : p.age <= 23 ? 1.15 : p.age <= 26 ? 0.65 : p.age <= 29 ? 0.2 : -0.35;
      if (ageFactor > 0 && p.currentAbility < p.potentialAbility && rng.chance(clamp(0.035 * ageFactor, 0.01, 0.12))) {
        p.currentAbility = Math.min(p.potentialAbility, p.currentAbility + 1);
        p.marketValue = Math.round(p.marketValue * 1.02);
      } else if (p.age >= 31 && rng.chance(0.04)) {
        p.currentAbility = Math.max(55, p.currentAbility - 1);
        p.marketValue = Math.round(p.marketValue * 0.97);
      }
    }
  }

  // Tactical familiarity gain from training schedule
  const tacticalSessions = state.training.days.reduce(
    (s, d) => s + (d.morning === 'tactical' || d.morning === 'matchPrep' ? 1 : 0) + (d.afternoon === 'tactical' || d.afternoon === 'matchPrep' ? 1 : 0),
    0
  );
  const activeTac = state.tactics.find((t) => t.id === state.activeTacticId);
  if (activeTac) {
    activeTac.familiarity = clamp(Math.round(activeTac.familiarity + Math.max(1, tacticalSessions * 0.7)), 30, 100);
  }

  state.training.injuryRiskLevel = state.training.intensity === 'high' ? 'high' : state.training.intensity === 'normal' ? 'moderate' : 'low';
  state.training.cohesionGain = Math.max(1, Math.round(tacticalSessions * 0.8));
  const summary = `Pekan ${state.currentWeek}: ${improvedCount} pemain mencatat peningkatan atribut, ${injuredCount} cedera latihan. Familiaritas taktik +${state.training.cohesionGain}%.`;
  state.training.lastReportSummary = summary;
  return summary;
}

export function runYouthIntake(state: CareerState, clubId: string, rng: SeededRng): Player[] {
  const club = state.clubs.find((c) => c.id === clubId);
  if (!club) return [];
  const academy = state.facilities.find((f) => f.clubId === clubId && f.type === 'academy');
  const level = academy?.level ?? 4;
  const count = clamp(Math.round(2 + level / 2.8), 2, 5);
  const baseCa = 58 + level * 4;
  const positions: PositionCode[] = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];
  const startIdx = state.players.length + 100 + rng.int(1, 900);
  const created: Player[] = [];

  for (let i = 0; i < count; i++) {
    const p = generatePlayer(
      rng,
      startIdx + i,
      clubId,
      club.country,
      rng.pick(positions),
      baseCa + rng.int(-6, 10),
      state.currentDate,
      true,
      30 + i
    );
    p.scoutKnowledge = clubId === state.userClubId ? 85 : 20;
    p.potentialAbility = clamp(p.currentAbility + rng.int(24, 55 + level * 3), p.currentAbility + 15, 194);
    state.players.push(p);
    created.push(p);
  }

  if (clubId === state.userClubId) {
    state.news.unshift({
      id: `news-youth-${state.season}-${state.currentWeek}`,
      date: state.currentDate,
      category: 'youth',
      urgency: 'urgent',
      title: `Youth Intake Musim ${state.season}: ${created.length} Talenta Baru`,
      body: `Akademi ${club.name} mempromosikan ${created.map((c) => `${c.name} (${c.primaryPosition}, ${c.age} th)`).join(', ')} ke tim muda.`,
      sender: 'Kepala Akademi',
      read: false,
    });
  }

  return created;
}

export function processPlayerAgingAndRetirements(state: CareerState, rng: SeededRng): void {
  const userClubId = state.userClubId;
  for (const p of state.players) {
    p.age += 1;
    p.stats = {
      season: state.season,
      appearances: 0,
      minutes: 0,
      goals: 0,
      assists: 0,
      xg: 0,
      xa: 0,
      shots: 0,
      shotsOnTarget: 0,
      keyPasses: 0,
      passesCompleted: 0,
      passesAttempted: 0,
      tackles: 0,
      interceptions: 0,
      saves: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      motm: 0,
      ratingSum: 0,
    };

    if (p.age >= 36 && rng.chance(p.age >= 39 ? 0.85 : 0.45)) {
      // Transition retiring veteran to staff pool
      if (p.attributes.leadership >= 13 || p.clubId === userClubId) {
        state.staff.push({
          id: `st-ret-${p.id}`,
          canonicalId: `stf-ret-${p.canonicalId}`,
          clubId: null,
          name: p.name,
          nationality: p.nationality,
          age: p.age,
          role: p.primaryPosition === 'GK' ? 'gk_coach' : 'tactical_coach',
          rating: clamp(Math.round(p.currentAbility / 11), 7, 16),
          coaching: clamp(Math.round(p.currentAbility / 11), 7, 16),
          tactical: clamp(p.attributes.decisions, 7, 17),
          judging: clamp(p.attributes.vision, 6, 16),
          medical: 6,
          motivation: clamp(p.attributes.leadership ?? 12, 8, 17),
          reputation: clamp(Math.round(p.currentAbility / 2), 25, 85),
          wage: 3500,
          contractEnd: `${state.season + 2}-06-30`,
          personality: 'Mantan Pemain',
        });
      }
      if (p.clubId === userClubId) {
        state.news.unshift({
          id: `news-ret-${p.id}`,
          date: state.currentDate,
          category: 'club',
          urgency: 'normal',
          title: `${p.name} Resmi Pensiun`,
          body: `Setelah karier panjang bersama ${state.clubs.find((c) => c.id === userClubId)?.name ?? 'klub'}, ${p.name} menggantung sepatu pada usia ${p.age} tahun.`,
          sender: 'Manajemen Klub',
          read: false,
        });
      }
      p.clubId = null;
      p.retirementPlanned = true;
      for (const tac of state.tactics) {
        for (const slot of tac.slots) {
          if (slot.playerId === p.id) slot.playerId = null;
        }
      }
      continue;
    }

    // Return expired loans back to parent club
    if (p.isOnLoan && p.parentClubId && p.loanEndDate && p.loanEndDate <= state.currentDate) {
      const parentExists = state.clubs.some((c) => c.id === p.parentClubId);
      const parentClubId = p.parentClubId;
      if (p.loanObligation && parentExists) {
        const buyingClub = state.clubs.find((c) => c.id === p.clubId);
        const purchaseFee = p.loanOptionFee ?? p.marketValue;
        if (buyingClub && buyingClub.balance >= purchaseFee) {
          buyingClub.transferBudget = Math.max(0, buyingClub.transferBudget - purchaseFee);
          p.isOnLoan = false;
          p.parentClubId = null;
          p.loanEndDate = undefined;
          p.loanOptionFee = undefined;
          p.loanObligation = false;
          p.contract = {
            ...p.contract,
            startDate: state.currentDate,
            endDate: addDays(state.currentDate, 365 * 3),
          };
          recordTransaction(state.financeLedger, buyingClub, state.currentDate, 'transfer_in', -purchaseFee, `Pembelian wajib pinjaman ${p.name}`);
          if (parentExists) {
            const parentClub = state.clubs.find((c) => c.id === parentClubId);
            if (parentClub) recordTransaction(state.financeLedger, parentClub, state.currentDate, 'transfer_out', purchaseFee, `Penjualan wajib ${p.name}`);
          }
          state.news.unshift({
            id: `news-loan-obligation-${p.id}-${state.season}`,
            date: state.currentDate,
            category: 'transfer',
            urgency: 'urgent',
            title: `${p.name} Resmi Dibeli Secara Wajib`,
            body: `${buyingClub.name} menyelesaikan kewajiban pembelian senilai ${purchaseFee.toLocaleString('en-US')} untuk ${p.name}.`,
            sender: 'Bursa Transfer',
            read: false,
            relatedPlayerId: p.id,
            relatedClubId: buyingClub.id,
          });
          continue;
        }
        state.news.unshift({
          id: `news-loan-obligation-fail-${p.id}-${state.season}`,
          date: state.currentDate,
          category: 'board',
          urgency: 'urgent',
          title: `Pembelian Wajib ${p.name} Gagal`,
          body: `${buyingClub?.name ?? 'Klub peminjam'} tidak memiliki dana untuk menyelesaikan klausul wajib beli. Pemain dikembalikan ke klub induk.`,
          sender: 'Direktur Olahraga',
          read: false,
          relatedPlayerId: p.id,
        });
        p.clubId = p.parentClubId;
      } else if (parentExists) {
        p.clubId = p.parentClubId;
      }
      p.isOnLoan = false;
      p.parentClubId = null;
      p.loanEndDate = undefined;
      p.loanOptionFee = undefined;
      p.loanObligation = false;
    }

    // Release expired contracts (AI or non-renewed user players) cleanly to free agency
    if (p.clubId && !p.isOnLoan && p.contract.endDate && p.contract.endDate < state.currentDate) {
      if (p.clubId === userClubId) {
        // Notify manager and grant 1-year emergency auto-extension notice if key/regular player, else release
        if (['star', 'important', 'regular'].includes(p.squadRole)) {
          p.contract.endDate = addDays(state.currentDate, 365);
          state.news.unshift({
            id: `news-exp-ext-${p.id}-${state.season}`,
            date: state.currentDate,
            category: 'transfer',
            urgency: 'urgent',
            title: `Opsi Perpanjangan Otomatis: ${p.name}`,
            body: `Kontrak ${p.name} hampir habis tanpa pembaruan; klausul opsi klub 1 tahun telah diaktifkan sementara. Harap segera negosiasikan kontrak baru.`,
            sender: 'Direktur Olahraga',
            read: false,
            relatedPlayerId: p.id,
          });
        } else {
          p.clubId = null;
          for (const tac of state.tactics) {
            for (const slot of tac.slots) {
              if (slot.playerId === p.id) slot.playerId = null;
            }
          }
          state.news.unshift({
            id: `news-exp-rel-${p.id}-${state.season}`,
            date: state.currentDate,
            category: 'transfer',
            urgency: 'normal',
            title: `Kontrak Berakhir: ${p.name}`,
            body: `${p.name} meninggalkan klub sebagai pemain bebas transfer setelah kontraknya berakhir.`,
            sender: 'Direktur Olahraga',
            read: false,
            relatedPlayerId: p.id,
          });
        }
      } else {
        p.clubId = null;
      }
    }
  }
}

/** Replenishes squads and the free-agent pool each season so the world stays populated. */
export function regenerateWorldPlayers(state: CareerState, rng: SeededRng): number {
  const positions: PositionCode[] = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];
  const maxExistingIndex = state.players.reduce((max, p) => {
    const n = parseInt(p.canonicalId.replace(/[^0-9]/g, ''), 10);
    return Number.isFinite(n) && n > max ? n : max;
  }, 0);
  let nextIndex = maxExistingIndex + 1;
  let created = 0;

  for (const club of state.clubs) {
    let squad = state.players.filter((p) => p.clubId === club.id && !p.retirementPlanned);
    let guard = 0;
    while (squad.length < 20 && guard < 8) {
      guard++;
      const gkCount = squad.filter((p) => p.primaryPosition === 'GK').length;
      const pos: PositionCode = gkCount < 2 ? 'GK' : rng.pick(positions.filter((x) => x !== 'GK'));
      const targetCa = clamp(Math.round(club.reputation / 70) + 35, 58, 152);
      const p = generatePlayer(rng, nextIndex++, club.id, club.country, pos, targetCa, state.currentDate, true, 30 + guard);
      p.scoutKnowledge = club.id === state.userClubId ? 80 : 20;
      state.players.push(p);
      squad = [...squad, p];
      created++;
    }
  }

  let freeAgents = state.players.filter((p) => p.clubId === null && !p.retirementPlanned).length;
  let guard = 0;
  while (freeAgents < 36 && guard < 12) {
    guard++;
    const country = rng.pick(Object.keys(state.nationalTeams).length > 0 ? state.nationalTeams.map((t) => t.name.replace('Timnas ', '')) : ['Nusantara']);
    const pos = rng.pick(positions);
    const p = generatePlayer(rng, nextIndex++, null, country, pos, rng.int(84, 140), state.currentDate, false, 0);
    state.players.push(p);
    freeAgents++;
    created++;
  }
  return created;
}
