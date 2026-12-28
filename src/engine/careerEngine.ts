import { SeededRng, clamp } from './prng';
import { computeStandings, generateDomesticCupFixtures, generateLeagueFixtures } from './competitionEngine';
import { completeFinishedFacilities, processWeeklyClubFinances, recordTransaction } from './financeEngine';
import { simulateMatch } from './matchEngine';
import { processPlayerAgingAndRetirements, processWeeklyTraining, runYouthIntake } from './trainingEngine';
import { processAiTransferActivity, processScoutingAssignments } from './transferEngine';
import {
  processMatchContractBonuses,
  processSeasonLoyaltyBonuses,
  processWeeklyContractsAndAlerts,
} from './contractEngine';
import { addDays } from '../utils/format';
import type {
  AwardRecord,
  CareerState,
  MatchFixture,
  MatchReport,
  OptionFilePatch,
  SeasonArchive,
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
  fixture.events = result.events;
  fixture.keyframes = result.keyframes;
  fixture.report = result.report;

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
    if (homeClub.id === state.userClubId) {
      recordTransaction(
        state.financeLedger,
        homeClub,
        state.currentDate,
        'matchday',
        gate,
        `Tiket laga vs ${fixture.awayName} (${result.report.attendance.toLocaleString('id-ID')} penonton)`
      );
    } else {
      homeClub.balance += gate;
    }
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

  // Advance domestic cup bracket (Perempat Final -> Semi Final -> Final -> Juara)
  if (fixture.competitionType === 'domestic_cup') {
    advanceDomesticCupBracket(state, fixture);
  }
}

function getCupWinnerClubId(fx: MatchFixture): string {
  if ((fx.homeScore ?? 0) > (fx.awayScore ?? 0)) return fx.homeClubId;
  if ((fx.awayScore ?? 0) > (fx.homeScore ?? 0)) return fx.awayClubId;
  return (fx.homePenalties ?? 0) >= (fx.awayPenalties ?? 0) ? fx.homeClubId : fx.awayClubId;
}

function advanceDomesticCupBracket(state: CareerState, fx: MatchFixture): void {
  const roundFixtures = state.fixtures.filter(
    (f) => f.competitionType === 'domestic_cup' && f.competitionId === fx.competitionId && f.season === fx.season && f.roundName === fx.roundName
  );
  if (roundFixtures.length === 0 || !roundFixtures.every((f) => f.played)) return;

  if (fx.roundName === 'Final') {
    const winnerId = getCupWinnerClubId(fx);
    const champClub = state.clubs.find((c) => c.id === winnerId);
    if (champClub) {
      champClub.trophies.push({ season: fx.season, competition: fx.competitionName });
      const prize = 2_500_000;
      if (champClub.id === state.userClubId) {
        recordTransaction(state.financeLedger, champClub, state.currentDate, 'prize', prize, `Hadiah Juara ${fx.competitionName}`);
        state.manager.trophies.push({ season: fx.season, title: `Juara ${fx.competitionName}`, club: champClub.name });
        state.manager.hallOfFamePoints += 120;
        state.manager.reputation = clamp(state.manager.reputation + 4, 1, 100);
      } else {
        champClub.balance += prize;
      }
      state.news.unshift({
        id: `news-cup-champ-${fx.competitionId}-${fx.season}`,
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
    return;
  }

  const nextRound = fx.roundName === 'Perempat Final' ? 'Semi Final' : fx.roundName === 'Semi Final' ? 'Final' : null;
  if (!nextRound) return;

  const alreadyCreated = state.fixtures.some(
    (f) => f.competitionType === 'domestic_cup' && f.competitionId === fx.competitionId && f.season === fx.season && f.roundName === nextRound
  );
  if (alreadyCreated) return;

  const winners = roundFixtures
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((f) => getCupWinnerClubId(f));
  const nextDate = addDays(fx.date, 28);
  const slug = nextRound === 'Semi Final' ? 'sf' : 'fin';

  for (let i = 0; i < winners.length; i += 2) {
    if (!winners[i + 1]) break;
    const hClub = state.clubs.find((c) => c.id === winners[i]);
    const aClub = state.clubs.find((c) => c.id === winners[i + 1]);
    if (!hClub || !aClub) continue;
    state.fixtures.push({
      id: `${fx.competitionId}-${fx.season}-${slug}-${i / 2}`,
      season: fx.season,
      competitionType: 'domestic_cup',
      competitionId: fx.competitionId,
      competitionName: fx.competitionName,
      matchday: nextRound === 'Semi Final' ? 2 : 3,
      roundName: nextRound,
      date: nextDate,
      homeClubId: hClub.id,
      awayClubId: aClub.id,
      homeName: hClub.name,
      awayName: aClub.name,
      seed: SeededRng.combine(state.masterSeed, fx.season, fx.competitionId, slug, i),
      played: false,
      varEnabled: true,
    });
  }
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

  // If user has an upcoming match within the week, advance up to match day and pause!
  if (pendingUserFixture) {
    state.currentDate = pendingUserFixture.date;
    state.updatedAt = new Date().toISOString();
    return {
      matchesPlayed: 0,
      userMatchReady: pendingUserFixture,
      highlights: [`Hari pertandingan tiba: ${pendingUserFixture.homeName} vs ${pendingUserFixture.awayName}`],
      seasonEnded: false,
    };
  }

  // 2. Otherwise advance a full week
  state.currentDate = nextDate;
  state.currentWeek += 1;

  // 3. Simulate all AI fixtures scheduled up to nextDate
  let matchesPlayed = 0;
  for (const fx of state.fixtures) {
    if (fx.played || fx.date > nextDate) continue;
    const hClub = state.clubs.find((c) => c.id === fx.homeClubId);
    const aClub = state.clubs.find((c) => c.id === fx.awayClubId);
    if (!hClub || !aClub) continue;
    const hPlayers = state.players.filter((p) => p.clubId === hClub.id);
    const aPlayers = state.players.filter((p) => p.clubId === aClub.id);
    const isLight = state.leagues.find((l) => l.id === fx.competitionId)?.simMode === 'view-only';

    const out = simulateMatch({
      fixture: fx,
      homeClub: hClub,
      awayClub: aClub,
      homePlayers: hPlayers,
      awayPlayers: aPlayers,
      generateKeyframes: !isLight && (fx.homeClubId === state.userClubId || fx.awayClubId === state.userClubId),
      knockout: fx.competitionType === 'domestic_cup',
    });
    applyMatchResultToCareer(state, fx, out);
    matchesPlayed++;
  }

  // 4. Training & Recovery
  highlights.push(processWeeklyTraining(state, rng));

  // 5. Finances for all clubs
  for (const club of state.clubs) {
    processWeeklyClubFinances(club, state.players, state.staff, state.currentDate, state.financeLedger, club.id === state.userClubId);
  }

  // 5b. Weekly contract alerts, wage unhappiness & budget overspend checks
  highlights.push(...processWeeklyContractsAndAlerts(state, rng));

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

  // 10. Check End of Season (all league fixtures in user league played)
  const remainingUserLeague = state.fixtures.filter(
    (f) => f.competitionType === 'league' && f.competitionId === state.userLeagueId && f.season === state.season && !f.played
  );
  let seasonEnded = false;
  if (remainingUserLeague.length === 0) {
    endOfSeasonRollover(state, rng);
    seasonEnded = true;
    highlights.push(`Musim ${state.season - 1} berakhir! Musim baru telah dimulai.`);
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

export function endOfSeasonRollover(state: CareerState, rng: SeededRng): void {
  const finishedSeason = state.season;

  for (const league of state.leagues) {
    const standings = computeStandings(league, state.clubs, state.fixtures, finishedSeason);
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
        if (c.id === state.userClubId) {
          recordTransaction(state.financeLedger, c, state.currentDate, 'prize', prize, `Hadiah peringkat #${i + 1} ${league.name}`);
        } else {
          c.balance += prize;
        }
      }
    }

    const archive: SeasonArchive = {
      season: finishedSeason,
      leagueId: league.id,
      leagueName: league.name,
      champion: standings[0].clubName,
      runnerUp: standings[1].clubName,
      promoted: [],
      relegated: standings.slice(-league.rules.relegationSlots).map((r) => r.clubName),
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

  for (const league of state.leagues) {
    const lClubs = state.clubs.filter((c) => c.leagueId === league.id);
    state.fixtures.push(...generateLeagueFixtures(league, lClubs, state.season, addDays(state.currentDate, 7), state.masterSeed));
    if (league.simMode === 'playable') {
      state.fixtures.push(...generateDomesticCupFixtures(lClubs, league.name, state.season, state.currentDate, state.masterSeed));
    }
  }

  state.news.unshift({
    id: `news-newseason-${state.season}`,
    date: state.currentDate,
    category: 'board',
    urgency: 'urgent',
    title: `Musim ${state.season}/${state.season + 1} Dimulai — Pengingat Backup Save`,
    body: `Selamat datang di musim baru! Kami menyarankan Anda mengekspor file backup .json.gz melalui menu Mod & Pengaturan agar riwayat karier tetap aman.`,
    sender: 'Sistem Karier',
    read: false,
  });
}

export function applyOptionFilePatch(state: CareerState, patch: OptionFilePatch): { applied: number; conflicts: string[] } {
  const payload = patch.payload as {
    clubs?: Array<{ canonicalId: string; name?: string; shortName?: string; city?: string; stadiumName?: string; stadiumCapacity?: number; reputation?: number; balance?: number; transferBudget?: number; primaryColor?: string; secondaryColor?: string }>;
    players?: Array<{ canonicalId: string; name?: string; nationality?: string; currentAbility?: number; potentialAbility?: number; marketValue?: number; clubCanonicalId?: string }>;
    leagues?: Array<{ canonicalId: string; name?: string; promotionSlots?: number; relegationSlots?: number; maxForeignPlayers?: number; varEnabled?: boolean; subsAllowed?: number }>;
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
      if (cp.name) target.name = cp.name;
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
      if (lp.relegationSlots !== undefined) target.rules.relegationSlots = lp.relegationSlots;
      if (lp.maxForeignPlayers !== undefined) target.rules.maxForeignPlayers = lp.maxForeignPlayers;
      if (lp.varEnabled !== undefined) target.rules.varEnabled = lp.varEnabled;
      if (lp.subsAllowed !== undefined) target.rules.subsAllowed = lp.subsAllowed;
      applied++;
    }
  }

  patch.changesCount = applied;
  patch.conflicts = conflicts;
  state.optionFiles.unshift(patch);
  return { applied, conflicts };
}
