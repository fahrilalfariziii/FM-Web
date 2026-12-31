import { SeededRng, clamp } from './prng';
import {
  autoPromotionCount,
  computeInternationalStandings,
  computeStandings,
  cupSlugFromName,
  generateContinentalGroupFixtures,
  generateDomesticCupFixtures,
  generateInternationalFixtures,
  generateKnockoutFixtures,
  generateLeagueFixtures,
  generatePromotionPlayoffFixtures,
  generateSuperCupFixture,
  getTwoLegTieWinnerClubId,
  isKnockoutFixture,
  knockoutRoundName,
} from './competitionEngine';
import {
  completeFinishedFacilities,
  processWeeklyClubFinances,
  processWeeklyFinancialSanctions,
  recordTransaction,
} from './financeEngine';
import { simulateMatch } from './matchEngine';
import {
  processPlayerAgingAndRetirements,
  processWeeklyTraining,
  regenerateWorldPlayers,
  runYouthIntake,
} from './trainingEngine';
import { finalizeTransfer, processAiTransferActivity, processScoutingAssignments } from './transferEngine';
import {
  processMatchContractBonuses,
  processSeasonLoyaltyBonuses,
  processWeeklyContractsAndAlerts,
} from './contractEngine';
import { addDays, positionToGroup } from '../utils/format';
import type {
  AwardRecord,
  CareerState,
  Club,
  League,
  MatchFixture,
  MatchReport,
  OptionFilePatch,
  SeasonArchive,
  StandingRow,
} from './types';

export interface AdvanceWeekResult {
  matchesPlayed: number;
  userMatchReady: MatchFixture | null;
  highlights: string[];
  seasonEnded: boolean;
}

/**
 * Applies the output of simulateMatch onto a fixture, updates player stats,
 * injuries, suspensions, morale, matchday revenue, board confidence, and news.
 */
export function applyMatchResultToCareer(
  state: CareerState,
  fixture: MatchFixture,
  result: {
    homeScore: number;
    awayScore: number;
    extraTime: boolean;
    homePenalties?: number;
    awayPenalties?: number;
    events: NonNullable<MatchFixture['events']>;
    keyframes: NonNullable<MatchFixture['keyframes']>;
    report: MatchReport;
  }
): void {
  fixture.played = true;
  fixture.homeScore = result.homeScore;
  fixture.awayScore = result.awayScore;
  fixture.extraTime = result.extraTime;
  fixture.homePenalties = result.homePenalties;
  fixture.awayPenalties = result.awayPenalties;
  const isUserFixture = fixture.homeClubId === state.userClubId || fixture.awayClubId === state.userClubId;
  fixture.events = isUserFixture
    ? result.events
    : result.events.filter(
        (e) =>
          e.isKeyHighlight ||
          e.isExtendedHighlight ||
          e.type === 'kickoff' ||
          e.type === 'halftime' ||
          e.type === 'fulltime' ||
          e.type === 'extratime' ||
          e.type === 'shootout' ||
          e.type === 'stoppage_time'
      );
  fixture.keyframes = result.keyframes;
  fixture.report = result.report;

  if (fixture.tieId) {
    const tieLegs = state.fixtures.filter((f) => f.tieId === fixture.tieId);
    if (tieLegs.length === 2 && tieLegs.every((leg) => leg.played)) {
      const leg1 = tieLegs.find((leg) => leg.leg === 1);
      const leg2 = tieLegs.find((leg) => leg.leg === 2);
      if (leg1 && leg2 && leg1.homeScore !== undefined && leg1.awayScore !== undefined && leg2.homeScore !== undefined && leg2.awayScore !== undefined) {
        const aggregateHomeGoals = leg1.homeScore + leg2.awayScore;
        const aggregateAwayGoals = leg1.awayScore + leg2.homeScore;
        const winnerClubId = getTwoLegTieWinnerClubId(tieLegs);
        for (const leg of tieLegs) {
          leg.aggregateHomeGoals = aggregateHomeGoals;
          leg.aggregateAwayGoals = aggregateAwayGoals;
          leg.aggregateHomeAwayGoals = leg2.awayScore;
          leg.aggregateAwayAwayGoals = leg1.awayScore;
          leg.winnerClubId = winnerClubId ?? undefined;
        }
      }
    }
  }

  const homeClub = state.clubs.find((c) => c.id === fixture.homeClubId);
  const awayClub = state.clubs.find((c) => c.id === fixture.awayClubId);

  // Update player season statistics
  const newlySuspendedIds = new Set<string>();
  const pMap = new Map(state.players.map((p) => [p.id, p]));
  for (const r of result.report.playerRatings) {
    const p = pMap.get(r.playerId);
    if (!p) continue;
    p.stats.appearances += 1;
    p.stats.minutes += r.minutes;
    p.stats.goals += r.goals;
    p.stats.assists += r.assists;
    p.stats.xg = Math.round((p.stats.xg + r.xg) * 100) / 100;
    p.stats.shots += r.shots;
    p.stats.keyPasses += r.keyPasses;
    p.stats.passesCompleted += r.passesCompleted;
    p.stats.tackles += r.tackles;
    p.stats.saves += r.saves;
    p.stats.yellowCards += r.yellowCards;
    p.stats.redCards += r.redCards;
    if (r.position === 'GK') {
      const conceded = r.team === 'home' ? result.awayScore : result.homeScore;
      if (conceded === 0) p.stats.cleanSheets += 1;
    }
    if (result.report.motmPlayerId === r.playerId) p.stats.motm += 1;
    p.stats.ratingSum = Math.round((p.stats.ratingSum + r.rating) * 10) / 10;

    p.lastFiveRatings.push(r.rating);
    if (p.lastFiveRatings.length > 5) p.lastFiveRatings.shift();
    const avgLast = p.lastFiveRatings.reduce((a, b) => a + b, 0) / p.lastFiveRatings.length;
    p.recentForm = avgLast >= 7.6 ? 'hot' : avgLast >= 7.0 ? 'good' : avgLast >= 6.4 ? 'average' : 'poor';

    // Match stamina drain
    p.fitness = clamp(p.fitness - 9, 45, 100);
    p.fatigue = clamp(p.fatigue + 10, 0, 100);
    p.sharpness = clamp(p.sharpness + 4, 40, 100);

    // Yellow card accumulation suspension (5 yellows = 1 match ban)
    if (r.yellowCards > 0) {
      p.yellowAccumulated += r.yellowCards;
      if (p.yellowAccumulated >= 5) {
        p.yellowAccumulated = 0;
        p.suspendedMatches += 1;
        newlySuspendedIds.add(p.id);
      }
    }
  }

  // Apply injuries
  for (const inj of result.report.injuriesOccurred) {
    const p = pMap.get(inj.playerId);
    if (!p) continue;
    p.injury = {
      type: inj.type,
      severity: inj.weeks >= 7 ? 'severe' : inj.weeks >= 3 ? 'moderate' : 'minor',
      weeksRemaining: inj.weeks,
      returnDate: addDays(state.currentDate, inj.weeks * 7),
    };
    p.injuryHistory.push({ date: state.currentDate, type: inj.type, weeks: inj.weeks });
  }

  // Apply red card suspensions
  for (const susp of result.report.suspensionsOccurred) {
    const p = pMap.get(susp.playerId);
    if (p) {
      p.suspendedMatches += 1;
      newlySuspendedIds.add(p.id);
    }
  }

  // Decrement pre-existing suspensions for BOTH clubs after serving this match
  for (const p of state.players) {
    if (
      (p.clubId === fixture.homeClubId || p.clubId === fixture.awayClubId) &&
      p.suspendedMatches > 0 &&
      !newlySuspendedIds.has(p.id)
    ) {
      p.suspendedMatches -= 1;
    }
  }

  // Matchday ticket revenue for home club
  if (homeClub) {
    const gate = Math.round(result.report.attendance * homeClub.ticketPrice);
    recordTransaction(
      state.financeLedger,
      homeClub,
      state.currentDate,
      'matchday',
      gate,
      `Tiket laga vs ${fixture.awayName} (${result.report.attendance.toLocaleString('id-ID')} penonton)`
    );
  }

  // Match appearance, goal, assist & clean-sheet contract bonuses for user club
  processMatchContractBonuses(
    state,
    result.report,
    fixture.homeClubId,
    fixture.awayClubId,
    result.homeScore,
    result.awayScore
  );

  // User club consequences (morale, board confidence, manager record, news)
  const isUserHome = fixture.homeClubId === state.userClubId;
  const isUserAway = fixture.awayClubId === state.userClubId;
  if (isUserHome || isUserAway) {
    const userClub = isUserHome ? homeClub : awayClub;
    const userGoals = isUserHome ? result.homeScore : result.awayScore;
    const oppGoals = isUserHome ? result.awayScore : result.homeScore;
    const oppName = isUserHome ? fixture.awayName : fixture.homeName;

    state.manager.careerMatches++;
    let boardDelta = 0;
    let moraleDelta = 0;
    if (userGoals > oppGoals) {
      state.manager.careerWins++;
      boardDelta = fixture.isDerby ? 5 : 3;
      moraleDelta = fixture.isDerby ? 7 : 4;
      state.manager.reputation = clamp(state.manager.reputation + 1, 1, 100);
    } else if (userGoals < oppGoals) {
      state.manager.careerLosses++;
      boardDelta = fixture.isDerby ? -6 : -3;
      moraleDelta = -4;
    } else {
      state.manager.careerDraws++;
      boardDelta = 0;
      moraleDelta = 1;
    }

    const activeTac = state.tactics.find((t) => t.id === state.activeTacticId);
    if (activeTac) {
      activeTac.matchesPlayed++;
      if (userGoals > oppGoals) activeTac.wins++;
      activeTac.goalsFor += userGoals;
      activeTac.goalsAgainst += oppGoals;
    }

    if (userClub) {
      userClub.boardConfidence = clamp(userClub.boardConfidence + boardDelta, 5, 100);
      userClub.supporterMood = clamp(userClub.supporterMood + moraleDelta, 10, 100);
      userClub.boardConfidenceHistory.push({ date: state.currentDate, value: userClub.boardConfidence });
      if (userClub.boardConfidenceHistory.length > 40) userClub.boardConfidenceHistory.shift();
    }

    for (const p of state.players) {
      if (p.clubId === state.userClubId) {
        p.morale = clamp(p.morale + moraleDelta, 20, 100);
      }
    }

    state.news.unshift({
      id: `news-res-${fixture.id}`,
      date: state.currentDate,
      category: 'match',
      urgency: 'normal',
      title: `${fixture.homeName} ${result.homeScore}–${result.awayScore} ${fixture.awayName}`,
      body: `${result.report.tacticalSummary} Pemain terbaik laga ini adalah ${result.report.motmName}.`,
      sender: 'Laporan Pertandingan',
      read: false,
      relatedMatchId: fixture.id,
    });

    // Trigger post-match press conference prompt
    state.news.unshift({
      id: `news-pc-${fixture.id}`,
      date: state.currentDate,
      category: 'media',
      urgency: 'normal',
      title: `Konferensi Pers: ${userGoals > oppGoals ? 'Kemenangan' : userGoals < oppGoals ? 'Kekalahan' : 'Hasil Imbang'} vs ${oppName}`,
      body: `Media meminta tanggapan Anda terkait performa tim pada laga melawan ${oppName}.`,
      sender: 'Wartawan Olahraga',
      read: false,
      actionRequired: true,
      resolved: false,
      choices: [
        { id: 'praise', label: 'Puji perjuangan seluruh pemain', tone: 'supportive', effectSummary: 'Moral skuad +3, hubungan media +2' },
        { id: 'demand', label: 'Tuntut standar lebih tinggi laga berikutnya', tone: 'assertive', effectSummary: 'Kepercayaan dewan +2, motivasi naik' },
        { id: 'referee', label: 'Soroti detail taktis & keputusan wasit', tone: 'defensive', effectSummary: 'Suporter mendukung, hubungan media -2' },
      ],
    });

    state.activityLog.unshift({
      date: state.currentDate,
      text: `Hasil laga: ${fixture.homeName} ${result.homeScore}-${result.awayScore} ${fixture.awayName}`,
    });
  }

  // Advance knockout brackets (domestic cup, super cup, continental, promotion playoff)
  if (fixture.competitionType === 'continental' || isKnockoutFixture(fixture)) {
    advanceKnockoutCompetition(state, fixture);
  }
}

export function getFixtureWinnerClubId(fx: MatchFixture): string {
  if (fx.winnerClubId) return fx.winnerClubId;
  if (fx.aggregateHomeGoals !== undefined && fx.aggregateAwayGoals !== undefined) {
    if (fx.aggregateHomeGoals > fx.aggregateAwayGoals) return fx.homeClubId;
    if (fx.aggregateAwayGoals > fx.aggregateHomeGoals) return fx.awayClubId;
  }
  if ((fx.homeScore ?? 0) > (fx.awayScore ?? 0)) return fx.homeClubId;
  if ((fx.awayScore ?? 0) > (fx.homeScore ?? 0)) return fx.awayClubId;
  return (fx.homePenalties ?? 0) >= (fx.awayPenalties ?? 0) ? fx.homeClubId : fx.awayClubId;
}

function leagueForDomesticCupId(state: CareerState, competitionId: string): League | undefined {
  const slug = competitionId.replace(/^cup-/, '');
  return state.leagues.find((l) => cupSlugFromName(l.name) === slug);
}

function leagueForSuperCupId(state: CareerState, competitionId: string): League | undefined {
  const leagueId = competitionId.replace(/^super-/, '');
  return state.leagues.find((l) => l.id === leagueId);
}

function leagueForPromoId(state: CareerState, competitionId: string): League | undefined {
  const leagueId = competitionId.replace(/^promo-/, '');
  return state.leagues.find((l) => l.id === leagueId);
}

function awardCompetitionWinner(state: CareerState, fx: MatchFixture, winnerId: string): void {
  const champClub = state.clubs.find((c) => c.id === winnerId);
  if (!champClub) return;

  if (fx.competitionType === 'promotion_playoff') {
    const league = leagueForPromoId(state, fx.competitionId);
    if (league) {
      recordTransaction(state.financeLedger, champClub, state.currentDate, 'prize', 250_000, `Hadiah Playoff Promosi ${league.name}`);
    }
    state.news.unshift({
      id: `news-promo-winner-${fx.competitionId}-${fx.season}`,
      date: state.currentDate,
      category: 'match',
      urgency: champClub.id === state.userClubId ? 'urgent' : 'low',
      title: `${champClub.name} Menang Playoff Promosi!`,
      body: `${champClub.name} memastikan satu tempat promosi melalui babak playoff musim ${fx.season}.`,
      sender: 'Komite Kompetisi',
      read: false,
      relatedClubId: champClub.id,
    });
    return;
  }

  let prize = 2_500_000;
  let hallPoints = 120;
  let reputationGain = 4;
  if (fx.competitionType === 'domestic_cup') {
    const league = leagueForDomesticCupId(state, fx.competitionId);
    prize = Math.round((league?.rules.prizeMoneyChampion ?? 7_000_000) * 0.35);
    hallPoints = 120;
    reputationGain = 4;
  } else if (fx.competitionType === 'super_cup') {
    const league = leagueForSuperCupId(state, fx.competitionId);
    prize = Math.round((league?.rules.prizeMoneyChampion ?? 7_000_000) * 0.15);
    hallPoints = 100;
    reputationGain = 3;
  } else if (fx.competitionType === 'continental') {
    const tier1 = state.leagues.filter((l) => l.tier === 1);
    const avgRep = tier1.length > 0 ? tier1.reduce((s, l) => s + l.reputation, 0) / tier1.length : 7500;
    prize = Math.max(3_000_000, Math.round(avgRep * 1000));
    hallPoints = 300;
    reputationGain = 10;
  }

  champClub.trophies.push({ season: fx.season, competition: fx.competitionName });
  recordTransaction(state.financeLedger, champClub, state.currentDate, 'prize', prize, `Hadiah Juara ${fx.competitionName}`);
  if (champClub.id === state.userClubId) {
    state.manager.trophies.push({ season: fx.season, title: `Juara ${fx.competitionName}`, club: champClub.name });
    state.manager.hallOfFamePoints += hallPoints;
    state.manager.reputation = clamp(state.manager.reputation + reputationGain, 1, 100);
  }
  state.news.unshift({
    id: `news-champ-${fx.competitionType}-${fx.competitionId}-${fx.season}`,
    date: state.currentDate,
    category: 'match',
    urgency: 'urgent',
    title: `${champClub.name} Juara ${fx.competitionName}!`,
    body: `${champClub.name} mengangkat trofi ${fx.competitionName} musim ${fx.season} dan membawa pulang hadiah juara.`,
    sender: 'Komite Kompetisi',
    read: false,
    relatedClubId: champClub.id,
  });
}

function computeFixtureGroupTable(fixtures: MatchFixture[], state: CareerState): StandingRow[] {
  const rows = new Map<string, StandingRow>();
  for (const f of fixtures) {
    for (const clubId of [f.homeClubId, f.awayClubId]) {
      if (rows.has(clubId)) continue;
      const club = state.clubs.find((c) => c.id === clubId);
      if (!club) continue;
      rows.set(clubId, {
        clubId,
        clubName: club.name,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDiff: 0,
        points: 0,
        form: [],
      });
    }
  }
  for (const f of fixtures) {
    if (!f.played || f.homeScore === undefined || f.awayScore === undefined) continue;
    const h = rows.get(f.homeClubId);
    const a = rows.get(f.awayClubId);
    if (!h || !a) continue;
    h.played++;
    a.played++;
    h.goalsFor += f.homeScore;
    h.goalsAgainst += f.awayScore;
    a.goalsFor += f.awayScore;
    a.goalsAgainst += f.homeScore;
    if (f.homeScore > f.awayScore) {
      h.won++;
      a.lost++;
      h.points += 3;
    } else if (f.homeScore < f.awayScore) {
      a.won++;
      h.lost++;
      a.points += 3;
    } else {
      h.drawn++;
      a.drawn++;
      h.points++;
      a.points++;
    }
  }
  return Array.from(rows.values())
    .map((r) => ({ ...r, goalDiff: r.goalsFor - r.goalsAgainst }))
    .sort((a, b) => b.points - a.points || b.goalDiff - a.goalDiff || b.goalsFor - a.goalsFor || a.clubName.localeCompare(b.clubName));
}

function advanceContinentalGroupStage(state: CareerState, fx: MatchFixture): void {
  const allGroupFixtures = state.fixtures.filter(
    (f) => f.competitionType === 'continental' && f.competitionId === fx.competitionId && f.season === fx.season && f.roundName?.startsWith('Fase Grup')
  );
  if (allGroupFixtures.length === 0 || !allGroupFixtures.every((f) => f.played)) return;
  const alreadyCreated = state.fixtures.some(
    (f) => f.competitionType === 'continental' && f.competitionId === fx.competitionId && f.season === fx.season && f.roundName === 'Perempat Final'
  );
  if (alreadyCreated) return;

  const groupNames = Array.from(new Set(allGroupFixtures.map((f) => f.roundName!)));
  const groupWinners: StandingRow[] = [];
  const runnersUp: StandingRow[] = [];
  for (const groupName of groupNames) {
    const table = computeFixtureGroupTable(allGroupFixtures.filter((f) => f.roundName === groupName), state);
    if (table[0]) groupWinners.push(table[0]);
    if (table[1]) runnersUp.push(table[1]);
  }
  if (groupWinners.length === 0) return;
  runnersUp.sort((a, b) => b.points - a.points || b.goalDiff - a.goalDiff || b.goalsFor - a.goalsFor || a.clubName.localeCompare(b.clubName));
  // 7 group winners + best runner-up = 8 qualifiers for the default 7-league world;
  // if group count differs, fall back to filling the next power-of-two bracket size.
  let qualifierIds: string[] = groupWinners.map((r) => r.clubId);
  const targetSize = groupWinners.length <= 4 ? 4 : 8;
  if (runnersUp[0]) qualifierIds.push(runnersUp[0].clubId);
  qualifierIds = qualifierIds.slice(0, targetSize);
  if (qualifierIds.length < 2) return;
  const bracketSize = 2 ** Math.floor(Math.log2(qualifierIds.length));
  const seedOrder = bracketSize === 8 ? [0, 7, 3, 4, 1, 6, 2, 5] : bracketSize === 4 ? [0, 3, 1, 2] : [0, 1];
  const orderedIds = seedOrder.map((idx) => qualifierIds[idx]).filter(Boolean);
  if (orderedIds.length < 2) return;

  const lastGroupDate = allGroupFixtures.reduce((max, f) => (f.date > max ? f.date : max), allGroupFixtures[0].date);
  state.fixtures.push(
    ...generateKnockoutFixtures({
      competitionType: 'continental',
      competitionId: fx.competitionId,
      competitionName: fx.competitionName,
      season: fx.season,
      roundName: knockoutRoundName(orderedIds.length),
      matchday: 4,
      date: addDays(lastGroupDate, 14),
      participantIds: orderedIds,
      clubs: state.clubs,
      masterSeed: state.masterSeed,
      roundSlug: 'qf',
      varEnabled: true,
      twoLegged: true,
      awayGoalsRule: true,
      legSpacingDays: 14,
    })
  );
}

function advanceKnockoutCompetition(state: CareerState, fx: MatchFixture): void {
  if (fx.competitionType === 'continental' && fx.roundName?.startsWith('Fase Grup')) {
    advanceContinentalGroupStage(state, fx);
    return;
  }

  const roundFixtures = state.fixtures.filter(
    (f) => f.competitionType === fx.competitionType && f.competitionId === fx.competitionId && f.season === fx.season && f.roundName === fx.roundName
  );
  if (roundFixtures.length === 0) return;

  const tieGroups = new Map<string, MatchFixture[]>();
  for (const roundFixture of roundFixtures) {
    const key = roundFixture.tieId ?? roundFixture.id;
    const group = tieGroups.get(key) ?? [];
    group.push(roundFixture);
    tieGroups.set(key, group);
  }
  if ([...tieGroups.values()].some((tie) => tie.some((leg) => !leg.played))) return;

  if (fx.roundName === 'Final') {
    const finalTie = tieGroups.values().next().value as MatchFixture[] | undefined;
    const winnerId = finalTie?.[0]?.twoLegged
      ? getTwoLegTieWinnerClubId(finalTie)
      : getFixtureWinnerClubId(fx);
    if (!winnerId) return;
    awardCompetitionWinner(state, fx, winnerId);
    return;
  }

  const winners = Array.from(tieGroups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, tie]) =>
      tie[0]?.twoLegged
        ? getTwoLegTieWinnerClubId(tie)
        : getFixtureWinnerClubId(tie.sort((a, b) => a.id.localeCompare(b.id))[0])
    )
    .filter((winnerId): winnerId is string => Boolean(winnerId));
  if (winners.length < 2) return;
  const nextRound = knockoutRoundName(winners.length);
  const alreadyCreated = state.fixtures.some(
    (f) => f.competitionType === fx.competitionType && f.competitionId === fx.competitionId && f.season === fx.season && f.roundName === nextRound
  );
  if (alreadyCreated) return;

  const spacing = fx.competitionType === 'domestic_cup' ? 28 : fx.competitionType === 'continental' ? 14 : 7;
  const roundSlug = nextRound === 'Final' ? 'fin' : nextRound === 'Semi Final' ? 'sf' : nextRound === 'Perempat Final' ? 'qf' : nextRound.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  state.fixtures.push(
    ...generateKnockoutFixtures({
      competitionType: fx.competitionType,
      competitionId: fx.competitionId,
      competitionName: fx.competitionName,
      season: fx.season,
      roundName: nextRound,
      matchday: fx.matchday + 1,
      date: addDays(fx.date, spacing),
      participantIds: winners,
      clubs: state.clubs,
      masterSeed: state.masterSeed,
      roundSlug,
      varEnabled: fx.varEnabled ?? true,
      twoLegged: fx.competitionType === 'continental' || fx.competitionType === 'promotion_playoff',
      awayGoalsRule: fx.awayGoalsRule ?? fx.competitionType === 'continental',
      legSpacingDays: fx.competitionType === 'continental' ? 14 : 7,
    })
  );
}

export function ensurePromotionPlayoffFixtures(state: CareerState): boolean {
  let createdAny = false;
  for (const league of state.leagues) {
    if (league.tier !== 2 || league.rules.playoffSlots < 2) continue;
    const leagueIncomplete = state.fixtures.some(
      (f) => f.competitionType === 'league' && f.competitionId === league.id && f.season === state.season && !f.played
    );
    if (leagueIncomplete) continue;
    const existing = state.fixtures.some(
      (f) => f.competitionType === 'promotion_playoff' && f.competitionId === `promo-${league.id}` && f.season === state.season
    );
    if (existing) continue;
    const standings = computeStandings(league, state.clubs, state.fixtures, state.season);
    if (standings.length < 2) continue;
    const fixtures = generatePromotionPlayoffFixtures({
      league,
      season: state.season,
      date: addDays(state.currentDate, 2),
      masterSeed: state.masterSeed,
      standingsClubIds: standings.map((r) => r.clubId),
      clubs: state.clubs,
    });
    if (fixtures.length === 0) continue;
    state.fixtures.push(...fixtures);
    createdAny = true;
    state.news.unshift({
      id: `news-promo-sched-${league.id}-${state.season}`,
      date: state.currentDate,
      category: 'match',
      urgency: 'normal',
      title: `Playoff Promosi ${league.name} Dijadwalkan`,
      body: `Babak playoff promosi diikuti ${fixtures.length > 1 ? `${fixtures.length * 2} tim` : 'dua tim teratas yang belum promosi otomatis'} dan akan menentukan tiket promosi terakhir.`,
      sender: 'Komite Kompetisi',
      read: false,
    });
  }
  return createdAny;
}

export function simulateInternationalFixture(state: CareerState, fx: MatchFixture): void {
  const home = state.nationalTeams.find((t) => t.id === fx.homeClubId || t.canonicalId === fx.homeClubId);
  const away = state.nationalTeams.find((t) => t.id === fx.awayClubId || t.canonicalId === fx.awayClubId);
  if (!home || !away) return;
  const rng = new SeededRng(fx.seed);

  const squadRating = (ids: string[]): { top: typeof state.players; rating: number } => {
    const list = ids
      .map((id) => state.players.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .sort((a, b) => b.currentAbility - a.currentAbility);
    const top = list.slice(0, 11);
    const rating = top.length > 0 ? top.reduce((s, p) => s + p.currentAbility, 0) / top.length : 100;
    return { top, rating };
  };
  const homeSquad = squadRating(home.squadIds);
  const awaySquad = squadRating(away.squadIds);

  const poisson = (lambda: number): number => {
    const limit = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= rng.next();
    } while (p > limit && k < 12);
    return k - 1;
  };
  const diff = (homeSquad.rating - awaySquad.rating) / 16 + 0.25;
  const homeGoals = clamp(poisson(clamp(1.35 + diff * 0.55, 0.25, 3.4)), 0, 8);
  const awayGoals = clamp(poisson(clamp(1.12 - diff * 0.55, 0.2, 3.2)), 0, 8);

  fx.played = true;
  fx.homeScore = homeGoals;
  fx.awayScore = awayGoals;

  // Player international stats
  for (const p of homeSquad.top) p.intlCaps += 1;
  for (const p of awaySquad.top) p.intlCaps += 1;
  for (const p of [...homeSquad.top, ...awaySquad.top]) {
    if (!p.injury && rng.chance(0.012)) {
      p.injury = {
        type: 'Cedera tugas internasional',
        severity: 'minor',
        weeksRemaining: rng.int(1, 3),
        returnDate: addDays(state.currentDate, rng.int(7, 21)),
      };
    }
  }
  const creditScorer = (squad: typeof state.players, goals: number) => {
    if (goals <= 0 || squad.length === 0) return;
    const attackers = squad.filter((p) => ['ST', 'LW', 'RW', 'AM', 'CM', 'LM', 'RM'].includes(p.primaryPosition));
    const pool = attackers.length > 0 ? attackers : squad;
    for (let i = 0; i < goals; i++) {
      const weights = pool.map((p) => Math.max(1, p.currentAbility * (positionToGroup(p.primaryPosition) === 'FWD' ? 1.5 : 0.6)));
      rng.weightedPick(pool, weights).intlGoals += 1;
    }
  };
  creditScorer(homeSquad.top, homeGoals);
  creditScorer(awaySquad.top, awayGoals);

  // Elo-style ranking points
  const expectedHome = 1 / (1 + Math.pow(10, (away.points - home.points) / 400));
  const actualHome = homeGoals > awayGoals ? 1 : homeGoals < awayGoals ? 0 : 0.5;
  const delta = Math.round(28 * (actualHome - expectedHome));
  home.points = Math.max(500, home.points + delta);
  away.points = Math.max(500, away.points - delta);
  const resultChar = (gf: number, ga: number) => (gf > ga ? 'W' : gf < ga ? 'L' : 'D');
  home.recentResults = [...home.recentResults, resultChar(homeGoals, awayGoals)].slice(-5);
  away.recentResults = [...away.recentResults, resultChar(awayGoals, homeGoals)].slice(-5);

  const ranked = state.nationalTeams.slice().sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  ranked.forEach((team, idx) => {
    team.fifaRanking = idx + 1;
    team.reputation = clamp(Math.round(team.points / 20), 40, 98);
  });
}

function finalizeInternationalSeasonIfComplete(state: CareerState): void {
  const seasonFixtures = state.fixtures.filter((f) => f.competitionType === 'international' && f.season === state.season);
  if (seasonFixtures.length === 0 || !seasonFixtures.every((f) => f.played)) return;
  if (state.awards.some((a) => a.season === state.season && a.competition === 'Kejuaraan Internasional')) return;
  const table = computeInternationalStandings(state.nationalTeams, state.fixtures, state.season);
  const champion = table[0];
  if (!champion) return;
  state.awards.unshift({
    season: state.season,
    competition: 'Kejuaraan Internasional',
    awardName: 'Juara',
    winnerName: champion.teamName,
    clubName: champion.teamName,
    statLabel: `${champion.points} poin`,
  });
  state.news.unshift({
    id: `news-intl-champ-${state.season}`,
    date: state.currentDate,
    category: 'international',
    urgency: 'normal',
    title: `${champion.teamName} Juara Kejuaraan Internasional ${state.season}`,
    body: `${champion.teamName} finis di puncak klasemen round-robin internasional dengan ${champion.points} poin (${champion.won} menang, ${champion.drawn} seri, ${champion.lost} kalah).`,
    sender: 'Federasi Internasional',
    read: false,
  });
}

/**
 * Simulate all unplayed non-user fixtures scheduled on or before `upToDate`.
 * Ensures AI leagues, cups, and international matches stay synchronized with the calendar
 * and standings update even when `advanceWeek` pauses for the user's matchday.
 */
export function simulateDueAiFixtures(
  state: CareerState,
  upToDate: string,
  excludeFixtureId?: string
): number {
  let matchesPlayed = 0;
  for (const fx of state.fixtures) {
    if (fx.played || fx.date > upToDate || fx.id === excludeFixtureId) continue;
    if (fx.homeClubId === state.userClubId || fx.awayClubId === state.userClubId) continue;
    if (fx.competitionType === 'international') {
      simulateInternationalFixture(state, fx);
      matchesPlayed++;
      continue;
    }
    const hClub = state.clubs.find((c) => c.id === fx.homeClubId);
    const aClub = state.clubs.find((c) => c.id === fx.awayClubId);
    if (!hClub || !aClub) continue;
    const hPlayers = state.players.filter((p) => p.clubId === hClub.id);
    const aPlayers = state.players.filter((p) => p.clubId === aClub.id);

    const out = simulateMatch({
      fixture: fx,
      homeClub: hClub,
      awayClub: aClub,
      homePlayers: hPlayers,
      awayPlayers: aPlayers,
      generateKeyframes: false,
      knockout: isKnockoutFixture(fx),
    });
    applyMatchResultToCareer(state, fx, out);
    matchesPlayed++;
  }
  if (matchesPlayed > 0) {
    finalizeInternationalSeasonIfComplete(state);
  }
  return matchesPlayed;
}

export function advanceWeek(state: CareerState): AdvanceWeekResult {
  const highlights: string[] = [];
  const nextDate = addDays(state.currentDate, 7);
  const rng = new SeededRng(SeededRng.combine(state.masterSeed, state.season, state.currentWeek, 'week'));

  // 1. Check if there is an unplayed user fixture within this week window
  const pendingUserFixture = state.fixtures.find(
    (f) =>
      !f.played &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId) &&
      f.date <= nextDate
  );

  // If user has an upcoming match within the week, catch up overdue AI fixtures before kickoff and pause on matchday!
  if (pendingUserFixture) {
    const dayBeforeMatch = addDays(pendingUserFixture.date, -1);
    const matchesPlayed = simulateDueAiFixtures(state, dayBeforeMatch, pendingUserFixture.id);
    state.currentDate = pendingUserFixture.date;
    state.updatedAt = new Date().toISOString();
    return {
      matchesPlayed,
      userMatchReady: pendingUserFixture,
      highlights: [`Hari pertandingan tiba: ${pendingUserFixture.homeName} vs ${pendingUserFixture.awayName}`],
      seasonEnded: false,
    };
  }

  // 2. Otherwise advance a full week
  state.currentDate = nextDate;
  state.currentWeek += 1;

  // 3. Simulate all AI fixtures scheduled up to nextDate
  const matchesPlayed = simulateDueAiFixtures(state, nextDate);

  // 4. Training & Recovery
  highlights.push(processWeeklyTraining(state, rng));

  // 5. Finances for all clubs
  for (const club of state.clubs) {
    processWeeklyClubFinances(club, state.players, state.staff, state.currentDate, state.financeLedger, club.id === state.userClubId);
  }
  highlights.push(...processWeeklyFinancialSanctions(state, rng));

  // 5b. Weekly contract alerts, wage unhappiness & budget overspend checks
  highlights.push(...processWeeklyContractsAndAlerts(state, rng));

  // 5c. Phase 4: staff, delegation, media credibility, board, and supporter systems
  highlights.push(...processPhase4Weekly(state, rng));

  // 6. Facility completions
  const facMsgs = completeFinishedFacilities(state.facilities, state.clubs, state.currentDate);
  facMsgs.forEach((m, idx) => {
    highlights.push(m);
    state.news.unshift({
      id: `news-fac-${state.currentWeek}-${idx}-${m.slice(0, 6)}`,
      date: state.currentDate,
      category: 'club',
      urgency: 'urgent',
      title: 'Pembangunan Fasilitas Selesai',
      body: m,
      sender: 'Direktur Operasional',
      read: false,
    });
  });

  // 7. Scouting & AI transfers
  processScoutingAssignments(state, rng);
  processAiTransferActivity(state, rng);

  // 8. Annual Youth Intake around week 32
  if (state.currentWeek === 32) {
    runYouthIntake(state, state.userClubId, rng);
    highlights.push('Youth Intake tahunan telah tiba di Akademi!');
  }

  // 9. Update Board Objectives snapshot
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const userLeague = state.leagues.find((l) => l.id === state.userLeagueId);
  if (userClub && userLeague) {
    const standings = computeStandings(userLeague, state.clubs, state.fixtures, state.season);
    const pos = Math.max(1, standings.findIndex((r) => r.clubId === userClub.id) + 1);
    for (const obj of userClub.boardObjectives) {
      if (obj.category === 'league') {
        obj.currentValue = pos;
        obj.status = pos <= obj.targetValue ? 'on_track' : pos <= obj.targetValue + 2 ? 'at_risk' : 'failed';
      } else if (obj.category === 'finance') {
        obj.currentValue = userClub.balance;
        obj.status = userClub.balance >= 0 ? 'on_track' : 'at_risk';
      }
    }
  }

  // 10. Check End of Season (all leagues + promotion playoffs complete)
  const remainingLeagueFixtures = state.fixtures.some(
    (f) => f.competitionType === 'league' && f.season === state.season && !f.played
  );
  let seasonEnded = false;
  if (!remainingLeagueFixtures) {
    ensurePromotionPlayoffFixtures(state);
    const remainingPlayoffs = state.fixtures.some(
      (f) => f.competitionType === 'promotion_playoff' && f.season === state.season && !f.played
    );
    if (!remainingPlayoffs) {
      // Flush any leftover current-season fixtures (continental final, cup, international rounds)
      for (const fx of state.fixtures) {
        if (fx.season !== state.season || fx.played) continue;
        if (fx.competitionType === 'international') {
          simulateInternationalFixture(state, fx);
          continue;
        }
        const hClub = state.clubs.find((c) => c.id === fx.homeClubId);
        const aClub = state.clubs.find((c) => c.id === fx.awayClubId);
        if (!hClub || !aClub) continue;
        const out = simulateMatch({
          fixture: fx,
          homeClub: hClub,
          awayClub: aClub,
          homePlayers: state.players.filter((p) => p.clubId === hClub.id),
          awayPlayers: state.players.filter((p) => p.clubId === aClub.id),
          generateKeyframes: false,
          knockout: isKnockoutFixture(fx),
        });
        applyMatchResultToCareer(state, fx, out);
      }
      finalizeInternationalSeasonIfComplete(state);
      endOfSeasonRollover(state, rng);
      seasonEnded = true;
      highlights.push(`Musim ${state.season - 1} berakhir! Musim baru telah dimulai.`);
    }
  }

  // Trim news list for memory hygiene
  if (state.news.length > 120) state.news.length = 120;
  if (state.activityLog.length > 80) state.activityLog.length = 80;

  state.updatedAt = new Date().toISOString();
  return { matchesPlayed, userMatchReady: null, highlights, seasonEnded };
}

export function resolveNewsChoice(state: CareerState, newsId: string, choiceId: string): boolean {
  const item = state.news.find((n) => n.id === newsId);
  if (!item || item.resolved || !item.choices) return false;
  const choice = item.choices.find((c) => c.id === choiceId);
  if (!choice) return false;

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  item.resolved = true;
  item.read = true;
  item.actionRequired = false;

  if (userClub) {
    if (choice.tone === 'assertive') {
      userClub.boardConfidence = clamp(userClub.boardConfidence + 3, 5, 100);
      userClub.supporterMood = clamp(userClub.supporterMood + 2, 10, 100);
    } else if (choice.tone === 'supportive') {
      state.manager.mediaRelation = clamp(state.manager.mediaRelation + 4, 0, 100);
      for (const p of state.players) {
        if (p.clubId === userClub.id) p.morale = clamp(p.morale + 3, 20, 100);
      }
    } else if (choice.tone === 'cautious') {
      const tac = state.tactics.find((t) => t.id === state.activeTacticId);
      if (tac) tac.familiarity = clamp(tac.familiarity + 2, 30, 100);
      state.manager.mediaRelation = clamp(state.manager.mediaRelation + 2, 0, 100);
    } else {
      userClub.supporterMood = clamp(userClub.supporterMood + 4, 10, 100);
      state.manager.mediaRelation = clamp(state.manager.mediaRelation - 2, 0, 100);
    }
  }

  state.activityLog.unshift({
    date: state.currentDate,
    text: `Respon keputusan: "${choice.label}"`,
  });
  return true;
}

export function toggleNationalCallup(state: CareerState, teamId: string, playerId: string): { ok: boolean; message: string } {
  const team = state.nationalTeams.find((candidate) => candidate.id === teamId);
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!team || !team.isUserManaged || !player) return { ok: false, message: 'Tim nasional atau pemain tidak tersedia.' };
  const country = team.name.replace(/^Timnas\s+/i, '');
  if (player.nationality !== country) return { ok: false, message: 'Pemain tidak memenuhi kewarganegaraan tim nasional.' };

  if (team.squadIds.includes(playerId)) {
    team.squadIds = team.squadIds.filter((id) => id !== playerId);
    return { ok: true, message: `${player.name} dilepas dari skuad ${team.name}.` };
  }
  if (team.squadIds.length >= 23) return { ok: false, message: 'Skuad tim nasional sudah mencapai 23 pemain.' };
  team.squadIds.push(playerId);
  state.news.unshift({
    id: `news-intl-callup-${team.id}-${player.id}-${state.currentWeek}`,
    date: state.currentDate,
    category: 'international',
    urgency: 'normal',
    title: `${player.name} Dipanggil ${team.name}`,
    body: `${player.name} masuk dalam skuad pilihan untuk tugas internasional ${team.name}.`,
    sender: team.managerName,
    read: false,
    relatedPlayerId: player.id,
  });
  return { ok: true, message: `${player.name} dipanggil ke ${team.name}.` };
}

export function forceBoardSale(state: CareerState, playerId: string): { ok: boolean; message: string } {
  const club = state.clubs.find((candidate) => candidate.id === state.userClubId);
  const player = state.players.find((candidate) => candidate.id === playerId && candidate.clubId === state.userClubId);
  if (!club || !player) return { ok: false, message: 'Pemain pilihan tidak berada di skuad klub.' };

  const month = parseInt(state.currentDate.slice(5, 7), 10);
  const fee = Math.max(250_000, Math.round(player.marketValue * 0.82));
  const buyers = state.clubs
    .filter((candidate) => {
      if (candidate.id === club.id || candidate.balance < fee) return false;
      const league = state.leagues.find((item) => item.id === candidate.leagueId);
      return Boolean(league?.rules.transferWindowMonths.includes(month));
    })
    .sort((a, b) => b.reputation - a.reputation);

  for (const buyer of buyers) {
    const offer = {
      id: `tr-board-forced-${state.currentWeek}-${player.id}`,
      playerId: player.id,
      playerName: player.name,
      fromClubId: club.id,
      fromClubName: club.name,
      toClubId: buyer.id,
      toClubName: buyer.name,
      type: 'permanent' as const,
      fee,
      installments: 0,
      addOns: 0,
      sellOnPct: 0,
      buyBackFee: 0,
      wage: player.contract.wage,
      contractYears: 3,
      signingOnFee: 0,
      agentFee: 0,
      releaseClause: Math.round(player.marketValue * 2),
      rolePromise: 'regular' as const,
      status: 'accepted' as const,
      stageNotes: 'Penjualan wajib atas instruksi dewan',
      createdDate: state.currentDate,
      updatedDate: state.currentDate,
      direction: 'outgoing' as const,
    };
    if (finalizeTransfer(state, offer)) {
      club.boardConfidence = clamp(club.boardConfidence - 8, 5, 100);
      club.supporterMood = clamp(club.supporterMood - 5, 10, 100);
      club.ownerInvestmentLevel = clamp((club.ownerInvestmentLevel ?? 55) - 4, 0, 100);
      state.news.unshift({
        id: `news-board-forced-sale-${player.id}-${state.season}`,
        date: state.currentDate,
        category: 'board',
        urgency: 'urgent',
        title: `Dewan Memaksa Penjualan ${player.name}`,
        body: `${club.name} menjual ${player.name} ke ${buyer.name} senilai €${fee.toLocaleString('en-US')} atas instruksi dewan.`,
        sender: club.presidentName,
        read: false,
        relatedPlayerId: player.id,
        relatedClubId: buyer.id,
      });
      state.activityLog.unshift({
        date: state.currentDate,
        text: `Penjualan paksa dewan: ${player.name} → ${buyer.name}`,
      });
      return { ok: true, message: `Dewan menyelesaikan penjualan ${player.name} ke ${buyer.name}.` };
    }
  }
  return { ok: false, message: 'Tidak ada klub atau jendela transfer yang dapat menyelesaikan penjualan paksa.' };
}

export function hostCommunityEvent(state: CareerState, type: 'academy' | 'charity' | 'fan_meeting'): { ok: boolean; message: string } {
  const club = state.clubs.find((c) => c.id === state.userClubId);
  if (!club) return { ok: false, message: 'Klub aktif tidak ditemukan.' };

  const cost = type === 'academy' ? 25_000 : type === 'charity' ? 40_000 : 18_000;
  if (club.balance < cost) return { ok: false, message: 'Saldo klub tidak cukup untuk kegiatan komunitas.' };

  recordTransaction(
    state.financeLedger,
    club,
    state.currentDate,
    'other',
    -cost,
    type === 'academy'
      ? 'Kunjungan komunitas akademi muda'
      : type === 'charity'
        ? 'Program amal klub bersama suporter'
        : 'Temu penggemar dengan skuad'
  );

  const moodGain = type === 'academy' ? 3 : type === 'charity' ? 6 : 5;
  club.supporterMood = clamp(club.supporterMood + moodGain, 10, 100);
  club.fanBase = Math.round(club.fanBase * (type === 'fan_meeting' ? 1.002 : 1.001));
  state.news.unshift({
    id: `news-community-${state.currentWeek}-${type}`,
    date: state.currentDate,
    category: 'club',
    urgency: 'normal',
    title: type === 'academy'
      ? 'Akademi Terbuka untuk Komunitas'
      : type === 'charity'
        ? 'Klub Menyalurkan Bantuan Amal'
        : 'Suporter Bertemu Skuad',
    body: `${club.name} menggelar kegiatan komunitas yang disambut positif suporter. Mood suporter meningkat ${moodGain} poin.`,
    sender: 'Penghubung Suporter',
    read: false,
  });
  state.activityLog.unshift({
    date: state.currentDate,
    text: `Kegiatan komunitas: mood suporter +${moodGain}`,
  });
  return { ok: true, message: `Kegiatan komunitas selesai. Mood suporter +${moodGain}.` };
}

export function renewStaffContract(state: CareerState, staffId: string, wage: number, years: number): { ok: boolean; message: string } {
  const member = state.staff.find((s) => s.id === staffId);
  const club = state.clubs.find((c) => c.id === state.userClubId);
  if (!member || !club || member.clubId !== club.id) return { ok: false, message: 'Staf tidak ditemukan di klub aktif.' };

  const safeWage = Math.max(500, Math.round(wage));
  const safeYears = Math.max(1, Math.min(5, Math.round(years)));
  const signingCost = Math.round(safeWage * safeYears * 52 * 0.02);
  if (club.balance < signingCost) return { ok: false, message: 'Saldo klub tidak cukup untuk menandatangani kontrak staf.' };

  recordTransaction(
    state.financeLedger,
    club,
    state.currentDate,
    'staff_wages',
    -signingCost,
    `Kontrak baru ${member.name} selama ${safeYears} tahun`
  );
  member.wage = safeWage;
  member.contractEnd = addDays(state.currentDate, safeYears * 365).slice(0, 10);
  state.news.unshift({
    id: `news-staff-renew-${member.id}-${state.season}`,
    date: state.currentDate,
    category: 'club',
    urgency: 'normal',
    title: `Kontrak Diperbarui: ${member.name}`,
    body: `${member.name} menandatangani kontrak baru selama ${safeYears} tahun dengan gaji €${safeWage.toLocaleString('en-US')} per pekan.`,
    sender: 'Direktur Olahraga',
    read: false,
  });
  return { ok: true, message: `Kontrak ${member.name} diperbarui selama ${safeYears} tahun.` };
}

export function processPhase4Weekly(state: CareerState, rng: SeededRng): string[] {
  const highlights: string[] = [];
  const club = state.clubs.find((c) => c.id === state.userClubId);
  if (!club) return highlights;

  for (const member of state.staff) {
    if (member.clubId !== club.id) continue;
    if (member.contractEnd && member.contractEnd <= state.currentDate) {
      member.clubId = null;
      recordTransaction(
        state.financeLedger,
        club,
        state.currentDate,
        'staff_wages',
        -Math.round(member.wage * 4),
        `Pesangon kontrak staf berakhir: ${member.name}`
      );
      highlights.push(`Kontrak staf ${member.name} berakhir.`);
      state.news.unshift({
        id: `news-staff-exp-${member.id}-${state.currentWeek}`,
        date: state.currentDate,
        category: 'club',
        urgency: 'normal',
        title: `Kontrak Staf Berakhir: ${member.name}`,
        body: `Kontrak ${member.name} telah habis dan tidak diperpanjang otomatis. Klub dapat merekrut penggantinya dari bursa staf.`,
        sender: 'Direktur Olahraga',
        read: false,
      });
    }
  }

  if (club.delegation.delegatePress) {
    const pending = state.news.find((n) => n.category === 'media' && n.actionRequired && !n.resolved);
    if (pending) resolveNewsChoice(state, pending.id, pending.choices?.find((c) => c.tone === 'cautious')?.id ?? pending.choices?.[0]?.id ?? '');
  }

  if (club.delegation.delegateYouth) {
    const youth = state.players
      .filter((p) => p.clubId === club.id && p.isYouth && p.age >= 17)
      .sort((a, b) => b.potentialAbility - a.potentialAbility);
    if (youth.length > 0 && rng.chance(0.22)) {
      const prospect = youth[0];
      prospect.isYouth = false;
      prospect.isRegistered = true;
      prospect.squadRole = 'fringe';
      club.boardObjectives.find((o) => o.category === 'youth');
      const youthObjective = club.boardObjectives.find((o) => o.category === 'youth');
      if (youthObjective) {
        youthObjective.currentValue += 1;
        if (youthObjective.currentValue >= youthObjective.targetValue) youthObjective.status = 'achieved';
      }
      highlights.push(`Delegasi akademi mempromosikan ${prospect.name}.`);
    }
  }

  if (club.delegation.delegateScouting) {
    const scout = state.staff.find((s) => s.clubId === club.id && (s.role === 'scout' || s.role === 'chief_scout'));
    const busy = state.scoutingAssignments.some((a) => a.status === 'active' && a.scoutId === scout?.id);
    if (scout && !busy && club.balance >= 14_000) {
      recordTransaction(
        state.financeLedger,
        club,
        state.currentDate,
        'other',
        -14_000,
        `Delegasi scouting oleh ${scout.name}`
      );
      state.scoutingAssignments.unshift({
        id: `sc-delegated-${state.currentWeek}-${rng.int(100, 999)}`,
        scoutId: scout.id,
        scoutName: scout.name,
        region: 'ALL',
        positionFilter: 'ALL',
        maxAge: 23,
        minPotentialHint: 125,
        weeksTotal: 4,
        weeksRemaining: 4,
        cost: 14_000,
        status: 'active',
        foundPlayerIds: [],
      });
      highlights.push(`Delegasi scouting menugaskan ${scout.name}.`);
    }
  }

  if (club.delegation.delegateTraining) {
    const tactical = state.tactics.find((t) => t.id === state.activeTacticId);
    if (tactical) tactical.familiarity = clamp(tactical.familiarity + 1, 30, 100);
  }

  if (club.delegation.delegateTransfers && rng.chance(0.12)) {
    const candidates = state.players
      .filter((p) => {
        if (!p.clubId || p.clubId === club.id || p.age > 29) return false;
        const fee = Math.round(Math.max(p.askingPrice, p.marketValue));
        return fee <= club.transferBudget * 0.35 && fee <= club.balance;
      })
      .sort((a, b) => b.potentialAbility - a.potentialAbility);
    const target = candidates[0];
    if (target) {
      const sellingClub = state.clubs.find((c) => c.id === target.clubId);
      if (sellingClub) {
        const fee = Math.round(Math.max(target.askingPrice, target.marketValue));
        const offer = {
          id: `tr-delegated-${state.currentWeek}-${rng.int(100, 999)}`,
          playerId: target.id,
          playerName: target.name,
          fromClubId: sellingClub.id,
          fromClubName: sellingClub.name,
          toClubId: club.id,
          toClubName: club.name,
          type: 'permanent' as const,
          fee,
          installments: 0,
          addOns: 0,
          sellOnPct: 0,
          buyBackFee: 0,
          wage: Math.round(target.contract.wage * 1.08),
          contractYears: 3,
          signingOnFee: 0,
          agentFee: 0,
          releaseClause: Math.round(target.marketValue * 2),
          rolePromise: 'regular' as const,
          status: 'accepted' as const,
          stageNotes: 'Disetujui oleh delegasi direktur olahraga',
          createdDate: state.currentDate,
          updatedDate: state.currentDate,
          direction: 'incoming' as const,
        };
        if (finalizeTransfer(state, offer)) {
          highlights.push(`Delegasi transfer merekrut ${target.name}.`);
        }
      }
    }
  }

  if (rng.chance(0.18)) {
    const target = rng.pick(state.players.filter((p) => p.clubId !== club.id && p.clubId !== null));
    if (target) {
      const credibility = rng.int(35, 88);
      state.news.unshift({
        id: `news-rumor-${state.currentWeek}-${target.id}`,
        date: state.currentDate,
        category: 'rumor',
        urgency: 'low',
        title: `Rumor Transfer: ${target.name}`,
        body: `${club.name} dikabarkan memperhatikan ${target.name}. Informasi ini berasal dari sumber media yang belum tentu akurat.`,
        sender: 'Desk Rumor',
        read: false,
        credibility,
        relatedPlayerId: target.id,
        relatedClubId: target.clubId ?? undefined,
      });
    }
  }

  const league = state.leagues.find((l) => l.id === state.userLeagueId);
  if (league) {
    const standing = computeStandings(league, state.clubs, state.fixtures, state.season);
    const position = Math.max(1, standing.findIndex((r) => r.clubId === club.id) + 1);
    const objective = club.boardObjectives.find((o) => o.category === 'league');
    if (objective) {
      objective.currentValue = position;
      objective.status = position <= objective.targetValue
        ? 'on_track'
        : position <= objective.targetValue + 2
          ? 'at_risk'
          : 'failed';

      if (objective.status === 'failed') {
        club.boardUltimatumFailures = (club.boardUltimatumFailures ?? 0) + 1;
        if ((club.boardUltimatumFailures ?? 0) >= 2 && !club.boardUltimatumActive) {
          club.boardUltimatumActive = true;
          club.boardUltimatumDeadlineDate = addDays(state.currentDate, 56);
          club.boardConfidence = clamp(club.boardConfidence - 12, 5, 100);
          highlights.push('Dewan mengeluarkan ultimatum manajerial.');
          state.news.unshift({
            id: `news-board-ultimatum-${state.season}-${club.boardUltimatumFailures}`,
            date: state.currentDate,
            category: 'board',
            urgency: 'urgent',
            title: 'Ultimatum Dewan kepada Manajer',
            body: `Dewan memberi tenggat 8 pekan untuk memperbaiki posisi liga. Kegagalan berulang dapat berakhir dengan pemecatan manajer.`,
            sender: club.presidentName,
            read: false,
          });
        }
      } else if (objective.status === 'on_track') {
        club.boardUltimatumFailures = 0;
        club.boardConfidence = clamp(club.boardConfidence + 2, 5, 100);
        if (club.boardUltimatumActive) {
          club.boardUltimatumActive = false;
          club.boardUltimatumDeadlineDate = undefined;
          highlights.push('Ultimatum dewan dicabut setelah target kembali tercapai.');
          state.news.unshift({
            id: `news-board-recovered-${state.season}-${state.currentWeek}`,
            date: state.currentDate,
            category: 'board',
            urgency: 'normal',
            title: 'Kepercayaan Dewan Mulai Pulih',
            body: 'Perbaikan performa liga membuat dewan mencabut ultimatum dan memulihkan kepercayaan manajer.',
            sender: club.presidentName,
            read: false,
          });
        }
      }

      if (
        club.boardUltimatumActive &&
        club.boardUltimatumDeadlineDate &&
        club.boardUltimatumDeadlineDate <= state.currentDate &&
        objective.status === 'failed'
      ) {
        state.manager.isUnemployed = true;
        club.boardConfidence = clamp(club.boardConfidence - 20, 5, 100);
        highlights.push('Dewan memecat manajer setelah ultimatum gagal.');
        state.news.unshift({
          id: `news-board-fire-${state.season}-${state.currentWeek}`,
          date: state.currentDate,
          category: 'board',
          urgency: 'urgent',
          title: 'Manajer Diberhentikan oleh Dewan',
          body: `Dewan memutuskan pemecatan manajer setelah target liga tidak terpenuhi hingga batas ultimatum.`,
          sender: club.presidentName,
          read: false,
        });
      }
    }
  }

  if (!club.ownerNextReviewDate || club.ownerNextReviewDate <= state.currentDate) {
    club.ownerNextReviewDate = addDays(state.currentDate, 56);
    if (club.boardConfidence < 35) {
      club.ownerInvestmentLevel = clamp((club.ownerInvestmentLevel ?? 55) - 12, 0, 100);
      club.transferBudget = Math.max(0, Math.round(club.transferBudget * 0.9));
      highlights.push('Pemilik mengurangi dukungan investasi karena kepercayaan rendah.');
      state.news.unshift({
        id: `news-owner-cut-${state.season}-${state.currentWeek}`,
        date: state.currentDate,
        category: 'board',
        urgency: 'urgent',
        title: 'Pemilik Mengurangi Dukungan Klub',
        body: 'Kepercayaan dewan yang rendah membuat pemilik menunda investasi dan menurunkan anggaran transfer.',
        sender: club.ownerName,
        read: false,
      });
    } else if (club.boardConfidence >= 85) {
      const investment = 2_000_000;
      recordTransaction(state.financeLedger, club, state.currentDate, 'other', investment, 'Investasi pemilik setelah pencapaian dewan');
      club.ownerInvestmentLevel = clamp((club.ownerInvestmentLevel ?? 55) + 10, 0, 100);
      club.transferBudget += Math.round(investment * 0.75);
      highlights.push('Pemilik menambah investasi setelah pencapaian dewan.');
      state.news.unshift({
        id: `news-owner-invest-${state.season}-${state.currentWeek}`,
        date: state.currentDate,
        category: 'board',
        urgency: 'normal',
        title: 'Pemilik Menambah Investasi',
        body: 'Kepercayaan dewan yang kuat mendorong pemilik menambah dana operasional dan anggaran transfer.',
        sender: club.ownerName,
        read: false,
      });
    }
  }

  const confidenceDelta = club.supporterMood >= 65 ? 1 : club.supporterMood < 45 ? -2 : 0;
  club.boardConfidence = clamp(club.boardConfidence + confidenceDelta, 5, 100);
  club.boardConfidenceHistory.push({ date: state.currentDate, value: club.boardConfidence });
  if (club.boardConfidenceHistory.length > 40) club.boardConfidenceHistory.shift();

  return highlights;
}

export function endOfSeasonRollover(state: CareerState, rng: SeededRng): void {
  const finishedSeason = state.season;
  const standingsByLeague = new Map<string, StandingRow[]>();
  for (const league of state.leagues) {
    standingsByLeague.set(league.id, computeStandings(league, state.clubs, state.fixtures, finishedSeason));
  }

  const promotedByLeague = new Map<string, string[]>();
  const relegatedByLeague = new Map<string, string[]>();
  for (const league of state.leagues) {
    promotedByLeague.set(league.id, []);
    relegatedByLeague.set(league.id, []);
  }

  // Promotion and relegation directly between tier 1 and tier 2 leagues of the same country.
  for (const upper of state.leagues.filter((l) => l.tier === 1)) {
    const lower = state.leagues.find((l) => l.country === upper.country && l.tier === upper.tier + 1);
    if (!lower) continue;
    const upperTable = standingsByLeague.get(upper.id) ?? [];
    const lowerTable = standingsByLeague.get(lower.id) ?? [];
    if (upperTable.length < 2 || lowerTable.length < 2) continue;

    const autoCount = autoPromotionCount(lower.rules);
    const promotedIds = lowerTable.slice(0, autoCount).map((r) => r.clubId);
    if (promotedIds.length < lower.rules.promotionSlots) {
      const playoffFinal = state.fixtures
        .filter(
          (f) =>
            f.competitionType === 'promotion_playoff' &&
            f.competitionId === `promo-${lower.id}` &&
            f.season === finishedSeason &&
            f.roundName === 'Final' &&
            f.played
        )
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      const playoffWinnerId = playoffFinal ? getFixtureWinnerClubId(playoffFinal) : lowerTable[promotedIds.length]?.clubId;
      if (playoffWinnerId && !promotedIds.includes(playoffWinnerId)) promotedIds.push(playoffWinnerId);
    }

    const upperDown = upperTable.slice(-Math.max(0, upper.rules.relegationSlots));
    const swapCount = Math.min(upperDown.length, promotedIds.length);
    for (let i = 0; i < swapCount; i++) {
      const upClub = state.clubs.find((c) => c.id === promotedIds[i]);
      const downClub = state.clubs.find((c) => c.id === upperDown[i].clubId);
      if (!upClub || !downClub) continue;
      upClub.leagueId = upper.id;
      downClub.leagueId = lower.id;
      promotedByLeague.get(lower.id)!.push(upClub.name);
      relegatedByLeague.get(upper.id)!.push(downClub.name);
    }
  }
  for (const league of state.leagues) {
    league.clubIds = state.clubs.filter((c) => c.leagueId === league.id).map((c) => c.id);
  }
  const userClubAfterSwap = state.clubs.find((c) => c.id === state.userClubId);
  if (userClubAfterSwap) state.userLeagueId = userClubAfterSwap.leagueId;

  // Remember cup winners of the finished season for next season's super cups.
  const cupWinners = new Map<string, { winnerId: string; runnerUpId?: string }>();
  for (const league of state.leagues) {
    const finalFx = state.fixtures.find(
      (f) => f.competitionType === 'domestic_cup' && f.competitionId === `cup-${cupSlugFromName(league.name)}` && f.season === finishedSeason && f.roundName === 'Final' && f.played
    );
    if (!finalFx) continue;
    const winnerId = getFixtureWinnerClubId(finalFx);
    const runnerUpId = winnerId === finalFx.homeClubId ? finalFx.awayClubId : finalFx.homeClubId;
    cupWinners.set(league.id, { winnerId, runnerUpId });
  }

  for (const league of state.leagues) {
    const standings = standingsByLeague.get(league.id) ?? [];
    if (standings.length < 2) continue;

    const leaguePlayers = state.players.filter((p) => {
      const c = state.clubs.find((cl) => cl.id === p.clubId);
      return c?.leagueId === league.id;
    });
    const topScorerP = leaguePlayers.slice().sort((a, b) => b.stats.goals - a.stats.goals)[0];
    const topAssistP = leaguePlayers.slice().sort((a, b) => b.stats.assists - a.stats.assists)[0];
    const bestPlayerP = leaguePlayers
      .filter((p) => p.stats.appearances >= 3)
      .slice()
      .sort((a, b) => b.stats.ratingSum / Math.max(1, b.stats.appearances) - a.stats.ratingSum / Math.max(1, a.stats.appearances))[0];

    const champClub = state.clubs.find((c) => c.id === standings[0].clubId);
    if (champClub) {
      champClub.trophies.push({ season: finishedSeason, competition: league.name });
      if (champClub.id === state.userClubId) {
        state.manager.trophies.push({ season: finishedSeason, title: `Juara ${league.name}`, club: champClub.name });
        state.manager.hallOfFamePoints += 250;
        state.manager.reputation = clamp(state.manager.reputation + 8, 1, 100);
      }
      // Distribute prize money
      for (let i = 0; i < standings.length; i++) {
        const c = state.clubs.find((cl) => cl.id === standings[i].clubId);
        if (!c) continue;
        const prize = i === 0 ? league.rules.prizeMoneyChampion : Math.max(150_000, league.rules.prizeMoneyChampion - i * league.rules.prizeMoneyPerPlace);
        recordTransaction(
          state.financeLedger,
          c,
          state.currentDate,
          'prize',
          prize,
          `Hadiah peringkat #${i + 1} ${league.name}`,
          c.id === state.userClubId
        );
      }
    }

    const archive: SeasonArchive = {
      season: finishedSeason,
      leagueId: league.id,
      leagueName: league.name,
      champion: standings[0].clubName,
      runnerUp: standings[1].clubName,
      promoted: promotedByLeague.get(league.id) ?? [],
      relegated: relegatedByLeague.get(league.id) ?? [],
      topScorer: {
        name: topScorerP?.name ?? '-',
        club: state.clubs.find((c) => c.id === topScorerP?.clubId)?.name ?? '-',
        goals: topScorerP?.stats.goals ?? 0,
      },
      topAssists: {
        name: topAssistP?.name ?? '-',
        club: state.clubs.find((c) => c.id === topAssistP?.clubId)?.name ?? '-',
        assists: topAssistP?.stats.assists ?? 0,
      },
      bestPlayer: {
        name: bestPlayerP?.name ?? '-',
        club: state.clubs.find((c) => c.id === bestPlayerP?.clubId)?.name ?? '-',
        rating: bestPlayerP ? Math.round((bestPlayerP.stats.ratingSum / Math.max(1, bestPlayerP.stats.appearances)) * 10) / 10 : 7.0,
      },
      userFinish: league.id === state.userLeagueId ? Math.max(1, standings.findIndex((r) => r.clubId === state.userClubId) + 1) : undefined,
      userPoints: league.id === state.userLeagueId ? standings.find((r) => r.clubId === state.userClubId)?.points : undefined,
    };
    state.seasonArchives.unshift(archive);
    if (league.id === state.userLeagueId) {
      state.pendingSeasonSummary = archive;
    }

    const awards: AwardRecord[] = [
      { season: finishedSeason, competition: league.name, awardName: 'Golden Boot', winnerName: archive.topScorer.name, clubName: archive.topScorer.club, statLabel: `${archive.topScorer.goals} gol` },
      { season: finishedSeason, competition: league.name, awardName: 'Player of the Season', winnerName: archive.bestPlayer.name, clubName: archive.bestPlayer.club, statLabel: `Rating ${archive.bestPlayer.rating.toFixed(1)}` },
      { season: finishedSeason, competition: league.name, awardName: 'Manager of the Year', winnerName: champClub?.id === state.userClubId ? state.manager.name : champClub?.aiManagerName ?? '-', clubName: standings[0].clubName, statLabel: `${standings[0].points} poin` },
    ];
    state.awards.unshift(...awards);
  }

  // Pay annual loyalty bonuses before advancing season contracts/retirements
  processSeasonLoyaltyBonuses(state);

  // Advance season year, age players, retire veterans, generate new fixtures
  state.season = finishedSeason + 1;
  state.currentWeek = 1;
  state.currentDate = `${state.season}-07-04`;
  state.backupReminderDue = true;

  processPlayerAgingAndRetirements(state, rng);
  regenerateWorldPlayers(state, rng);

  // Refresh national team squads from current player pool
  for (const team of state.nationalTeams) {
    const country = team.name.replace(/^Timnas /, '');
    team.squadIds = state.players
      .filter((p) => p.nationality === country && p.clubId && !p.retirementPlanned)
      .sort((a, b) => b.currentAbility - a.currentAbility)
      .slice(0, 20)
      .map((p) => p.id);
  }

  for (const league of state.leagues) {
    const lClubs = state.clubs.filter((c) => c.leagueId === league.id);
    state.fixtures.push(...generateLeagueFixtures(league, lClubs, state.season, addDays(state.currentDate, 7), state.masterSeed));
    if (league.simMode === 'playable') {
      state.fixtures.push(...generateDomesticCupFixtures(lClubs, league.name, state.season, state.currentDate, state.masterSeed));
    }
    const championId = standingsByLeague.get(league.id)?.[0]?.clubId;
    const cup = cupWinners.get(league.id);
    if (championId && cup) {
      state.fixtures.push(
        ...generateSuperCupFixture({
          league,
          season: state.season,
          startDate: state.currentDate,
          masterSeed: state.masterSeed,
          leagueChampionId: championId,
          cupWinnerId: cup.winnerId,
          cupRunnerUpId: cup.runnerUpId,
          clubs: state.clubs,
        })
      );
    }
  }

  const entriesByLeague = state.leagues
    .filter((l) => l.tier === 1 && l.rules.continentalSlots > 0)
    .map((l) => ({
      leagueId: l.id,
      clubIds: (standingsByLeague.get(l.id) ?? []).slice(0, l.rules.continentalSlots).map((r) => r.clubId),
    }))
    .filter((e) => e.clubIds.length > 0);
  state.fixtures.push(
    ...generateContinentalGroupFixtures({
      entriesByLeague,
      clubs: state.clubs,
      season: state.season,
      startDate: state.currentDate,
      masterSeed: state.masterSeed,
    })
  );
  state.fixtures.push(...generateInternationalFixtures(state.nationalTeams, state.season, state.currentDate, state.masterSeed));

  state.news.unshift({
    id: `news-newseason-${state.season}`,
    date: state.currentDate,
    category: 'board',
    urgency: 'urgent',
    title: `Musim ${state.season}/${state.season + 1} Dimulai · Pengingat Backup Save`,
    body: `Selamat datang di musim baru! Kami menyarankan Anda mengekspor file backup .json.gz melalui menu Mod & Pengaturan agar riwayat karier tetap aman.`,
    sender: 'Sistem Karier',
    read: false,
  });
}

export function applyOptionFilePatch(state: CareerState, patch: OptionFilePatch): { applied: number; conflicts: string[] } {
  const payload = patch.payload as {
    assets?: Array<{ canonicalId: string; kind: 'crest' | 'kit' | 'face' | 'flag' | 'competition'; mimeType: 'image/png' | 'image/webp' | 'image/avif'; dataUrl: string }>;
    clubs?: Array<{ canonicalId: string; name?: string; shortName?: string; city?: string; stadiumName?: string; stadiumCapacity?: number; reputation?: number; balance?: number; transferBudget?: number; primaryColor?: string; secondaryColor?: string }>;
    players?: Array<{ canonicalId: string; name?: string; nationality?: string; currentAbility?: number; potentialAbility?: number; marketValue?: number; clubCanonicalId?: string }>;
    leagues?: Array<{
      canonicalId: string;
      name?: string;
      promotionSlots?: number;
      playoffSlots?: number;
      relegationSlots?: number;
      continentalSlots?: number;
      maxForeignPlayers?: number;
      minHomegrown?: number;
      u21SlotsRequired?: number;
      prizeMoneyChampion?: number;
      prizeMoneyPerPlace?: number;
      ffpMaxWageToRevenueRatio?: number;
      transferWindowMonths?: number[];
      tieBreakers?: Array<'goalDiff' | 'goalsFor' | 'headToHead' | 'wins'>;
      awayGoalsRule?: boolean;
      varEnabled?: boolean;
      subsAllowed?: number;
    }>;
  };

  let applied = 0;
  const conflicts: string[] = [];

  if (payload.clubs) {
    for (const cp of payload.clubs) {
      const target = state.clubs.find((c) => c.canonicalId === cp.canonicalId);
      if (!target) {
        conflicts.push(`Klub ${cp.canonicalId} tidak ditemukan`);
        continue;
      }
      if (cp.name) {
        target.name = cp.name;
        for (const fx of state.fixtures) {
          if (fx.played) continue;
          if (fx.homeClubId === target.id) fx.homeName = cp.name;
          if (fx.awayClubId === target.id) fx.awayName = cp.name;
        }
      }
      if (cp.shortName) target.shortName = cp.shortName;
      if (cp.city) target.city = cp.city;
      if (cp.stadiumName) target.stadiumName = cp.stadiumName;
      if (cp.stadiumCapacity) target.stadiumCapacity = cp.stadiumCapacity;
      if (cp.reputation) target.reputation = cp.reputation;
      if (cp.balance !== undefined) target.balance = cp.balance;
      if (cp.transferBudget !== undefined) target.transferBudget = cp.transferBudget;
      if (cp.primaryColor) target.crest.primaryColor = cp.primaryColor;
      if (cp.secondaryColor) target.crest.secondaryColor = cp.secondaryColor;
      applied++;
    }
  }

  if (payload.players) {
    for (const pp of payload.players) {
      const target = state.players.find((p) => p.canonicalId === pp.canonicalId);
      if (!target) {
        conflicts.push(`Pemain ${pp.canonicalId} tidak ditemukan`);
        continue;
      }
      if (pp.name) target.name = pp.name;
      if (pp.nationality) target.nationality = pp.nationality;
      if (pp.currentAbility) target.currentAbility = pp.currentAbility;
      if (pp.potentialAbility) target.potentialAbility = pp.potentialAbility;
      if (pp.marketValue !== undefined) target.marketValue = pp.marketValue;
      if (pp.clubCanonicalId) {
        const dest = state.clubs.find((c) => c.canonicalId === pp.clubCanonicalId);
        if (dest) {
          target.clubId = dest.id;
        } else {
          conflicts.push(`Klub tujuan ${pp.clubCanonicalId} untuk ${pp.canonicalId} tidak ditemukan`);
        }
      }
      applied++;
    }
  }

  if (payload.leagues) {
    for (const lp of payload.leagues) {
      const target = state.leagues.find((l) => l.canonicalId === lp.canonicalId);
      if (!target) {
        conflicts.push(`Liga ${lp.canonicalId} tidak ditemukan`);
        continue;
      }
      if (lp.name) target.name = lp.name;
      if (lp.promotionSlots !== undefined) target.rules.promotionSlots = lp.promotionSlots;
      if (lp.playoffSlots !== undefined) target.rules.playoffSlots = lp.playoffSlots;
      if (lp.relegationSlots !== undefined) target.rules.relegationSlots = lp.relegationSlots;
      if (lp.continentalSlots !== undefined) target.rules.continentalSlots = lp.continentalSlots;
      if (lp.maxForeignPlayers !== undefined) target.rules.maxForeignPlayers = lp.maxForeignPlayers;
      if (lp.minHomegrown !== undefined) target.rules.minHomegrown = lp.minHomegrown;
      if (lp.u21SlotsRequired !== undefined) target.rules.u21SlotsRequired = lp.u21SlotsRequired;
      if (lp.prizeMoneyChampion !== undefined) target.rules.prizeMoneyChampion = lp.prizeMoneyChampion;
      if (lp.prizeMoneyPerPlace !== undefined) target.rules.prizeMoneyPerPlace = lp.prizeMoneyPerPlace;
      if (lp.ffpMaxWageToRevenueRatio !== undefined) target.rules.ffpMaxWageToRevenueRatio = lp.ffpMaxWageToRevenueRatio;
      if (lp.transferWindowMonths !== undefined) target.rules.transferWindowMonths = lp.transferWindowMonths;
      if (lp.tieBreakers !== undefined) target.rules.tieBreakers = lp.tieBreakers;
      if (lp.awayGoalsRule !== undefined) target.rules.awayGoalsRule = lp.awayGoalsRule;
      if (lp.varEnabled !== undefined) target.rules.varEnabled = lp.varEnabled;
      if (lp.subsAllowed !== undefined) target.rules.subsAllowed = lp.subsAllowed;
      applied++;
    }
  }

  if (payload.assets) {
    state.assets = state.assets ?? [];
    for (const asset of payload.assets) {
      const index = state.assets.findIndex(
        (existing) => existing.canonicalId === asset.canonicalId && existing.kind === asset.kind
      );
      if (index >= 0) state.assets[index] = asset;
      else state.assets.push(asset);
      applied++;
    }
  }

  patch.changesCount = applied;
  patch.conflicts = conflicts;
  state.optionFiles.unshift(patch);
  return { applied, conflicts };
}
