import { SeededRng } from './prng';
import { addDays } from '../utils/format';
import type { Club, League, LeagueRules, MatchFixture, NationalTeam, Player, StandingRow } from './types';

export function generateLeagueFixtures(
  league: League,
  clubs: Club[],
  season: number,
  seasonStartDate: string,
  masterSeed: number
): MatchFixture[] {
  const teamIds = clubs.map((c) => c.id);
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  if (teamIds.length < 2) return [];

  // Circle method round-robin
  const teams = teamIds.slice();
  if (teams.length % 2 === 1) teams.push('__BYE__');
  const n = teams.length;
  const half = n / 2;
  const rounds = n - 1;
  const fixtures: MatchFixture[] = [];

  for (let r = 0; r < rounds; r++) {
    const matchDateFirst = addDays(seasonStartDate, r * 7);
    const matchDateSecond = addDays(seasonStartDate, (r + rounds) * 7 + 7); // winter break gap

    for (let i = 0; i < half; i++) {
      const a = teams[i];
      const b = teams[n - 1 - i];
      if (a === '__BYE__' || b === '__BYE__') continue;

      const swap = (r + i) % 2 === 1;
      const homeId = swap ? b : a;
      const awayId = swap ? a : b;
      const homeClub = clubMap.get(homeId)!;
      const awayClub = clubMap.get(awayId)!;
      const isDerby = homeClub.rivals.includes(awayClub.canonicalId) || awayClub.rivals.includes(homeClub.canonicalId);

      // First leg
      fixtures.push({
        id: `fx-${season}-${league.id}-md${r + 1}-${i}`,
        season,
        competitionType: 'league',
        competitionId: league.id,
        competitionName: league.name,
        matchday: r + 1,
        date: matchDateFirst,
        homeClubId: homeId,
        awayClubId: awayId,
        homeName: homeClub.name,
        awayName: awayClub.name,
        seed: SeededRng.combine(masterSeed, season, league.id, r + 1, homeId, awayId),
        played: false,
        isDerby,
        varEnabled: league.rules.varEnabled,
      });

      // Second leg (reversed home/away)
      fixtures.push({
        id: `fx-${season}-${league.id}-md${r + 1 + rounds}-${i}`,
        season,
        competitionType: 'league',
        competitionId: league.id,
        competitionName: league.name,
        matchday: r + 1 + rounds,
        date: matchDateSecond,
        homeClubId: awayId,
        awayClubId: homeId,
        homeName: awayClub.name,
        awayName: homeClub.name,
        seed: SeededRng.combine(masterSeed, season, league.id, r + 1 + rounds, awayId, homeId),
        played: false,
        isDerby,
        varEnabled: league.rules.varEnabled,
      });
    }

    // Rotate keeping index 0 fixed
    const last = teams.pop()!;
    teams.splice(1, 0, last);
  }

  return fixtures.sort((a, b) => a.date.localeCompare(b.date) || a.matchday - b.matchday);
}

export function cupSlugFromName(leagueName: string): string {
  return leagueName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function knockoutRoundName(teamCount: number): string {
  if (teamCount <= 2) return 'Final';
  if (teamCount <= 4) return 'Semi Final';
  if (teamCount <= 8) return 'Perempat Final';
  if (teamCount <= 16) return '16 Besar';
  return '32 Besar';
}

export function isKnockoutFixture(fx: MatchFixture): boolean {
  if (fx.competitionType === 'domestic_cup' || fx.competitionType === 'super_cup' || fx.competitionType === 'promotion_playoff') {
    return true;
  }
  if (fx.competitionType === 'continental') return !fx.roundName?.startsWith('Fase Grup');
  return false;
}

export function getTwoLegTieWinnerClubId(legs: MatchFixture[]): string | null {
  if (legs.length !== 2 || legs.some((leg) => !leg.played || leg.homeScore === undefined || leg.awayScore === undefined)) {
    return null;
  }
  const leg1 = legs.find((leg) => leg.leg === 1);
  const leg2 = legs.find((leg) => leg.leg === 2);
  if (!leg1 || !leg2) return null;

  const clubA = leg1.homeClubId;
  const clubB = leg1.awayClubId;
  const aggregateA = leg1.homeScore! + leg2.awayScore!;
  const aggregateB = leg1.awayScore! + leg2.homeScore!;

  if (aggregateA !== aggregateB) return aggregateA > aggregateB ? clubA : clubB;
  if (leg1.awayGoalsRule) {
    const awayGoalsA = leg2.awayScore!;
    const awayGoalsB = leg1.awayScore!;
    if (awayGoalsA !== awayGoalsB) return awayGoalsA > awayGoalsB ? clubA : clubB;
  }

  if (leg2.homePenalties !== undefined && leg2.awayPenalties !== undefined) {
    const clubAPenalties = leg2.awayPenalties!;
    const clubBPenalties = leg2.homePenalties!;
    if (clubAPenalties !== clubBPenalties) return clubAPenalties > clubBPenalties ? clubA : clubB;
  }
  return clubA;
}

export function autoPromotionCount(rules: LeagueRules): number {
  return rules.playoffSlots > 0 ? Math.max(0, rules.promotionSlots - 1) : rules.promotionSlots;
}

/** Standard bracket seed order (0-based) for power-of-two fields up to 8. */
function seededBracketOrder(size: number): number[] {
  if (size <= 2) return [0, 1];
  if (size === 4) return [0, 3, 1, 2];
  if (size === 8) return [0, 7, 3, 4, 1, 6, 2, 5];
  return Array.from({ length: size }, (_, i) => i);
}

export function generateKnockoutFixtures(params: {
  competitionType: MatchFixture['competitionType'];
  competitionId: string;
  competitionName: string;
  season: number;
  roundName: string;
  matchday: number;
  date: string;
  participantIds: string[];
  clubs: Club[];
  masterSeed: number;
  roundSlug: string;
  varEnabled: boolean;
  homeBySeed?: boolean;
  twoLegged?: boolean;
  awayGoalsRule?: boolean;
  legSpacingDays?: number;
}): MatchFixture[] {
  const { participantIds, clubs, season, masterSeed, competitionType, competitionId, competitionName, roundName, matchday, date, roundSlug, varEnabled } = params;
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const fixtures: MatchFixture[] = [];
  for (let i = 0; i + 1 < participantIds.length; i += 2) {
    const first = clubMap.get(participantIds[i]);
    const second = clubMap.get(participantIds[i + 1]);
    if (!first || !second) continue;
    const home = params.homeBySeed ? first : (i / 2) % 2 === 0 ? first : second;
    const away = home.id === first.id ? second : first;
    const baseFixture: MatchFixture = {
      id: `${competitionId}-${season}-${roundSlug}-${i / 2}`,
      season,
      competitionType,
      competitionId,
      competitionName,
      matchday,
      roundName,
      date,
      homeClubId: home.id,
      awayClubId: away.id,
      homeName: home.name,
      awayName: away.name,
      seed: SeededRng.combine(masterSeed, season, competitionId, roundSlug, home.id, away.id),
      played: false,
      varEnabled,
    };
    if (!params.twoLegged) {
      fixtures.push(baseFixture);
      continue;
    }

    const tieId = `${competitionId}-${season}-${roundSlug}-${i / 2}`;
    fixtures.push({
      ...baseFixture,
      id: `${tieId}-leg1`,
      tieId,
      leg: 1,
      twoLegged: true,
      awayGoalsRule: params.awayGoalsRule ?? false,
      date,
    });
    fixtures.push({
      ...baseFixture,
      id: `${tieId}-leg2`,
      tieId,
      leg: 2,
      twoLegged: true,
      awayGoalsRule: params.awayGoalsRule ?? false,
      date: addDays(date, params.legSpacingDays ?? 7),
      homeClubId: away.id,
      awayClubId: home.id,
      homeName: away.name,
      awayName: home.name,
      seed: SeededRng.combine(masterSeed, season, competitionId, roundSlug, away.id, home.id),
    });
  }
  return fixtures;
}

export function generateSuperCupFixture(params: {
  league: League;
  season: number;
  startDate: string;
  masterSeed: number;
  leagueChampionId: string;
  cupWinnerId: string;
  cupRunnerUpId?: string;
  clubs: Club[];
}): MatchFixture[] {
  const { league, season, startDate, masterSeed, clubs } = params;
  const championId = params.leagueChampionId;
  let opponentId = params.cupWinnerId;
  if (opponentId === championId && params.cupRunnerUpId) opponentId = params.cupRunnerUpId;
  if (!championId || !opponentId || championId === opponentId) return [];
  return generateKnockoutFixtures({
    competitionType: 'super_cup',
    competitionId: `super-${league.id}`,
    competitionName: `Piala Super ${league.name}`,
    season,
    roundName: 'Final',
    matchday: 0,
    date: addDays(startDate, 2),
    participantIds: [championId, opponentId],
    clubs,
    masterSeed,
    roundSlug: 'final',
    varEnabled: league.rules.varEnabled,
    homeBySeed: true,
  });
}

export function generateContinentalGroupFixtures(params: {
  entriesByLeague: Array<{ leagueId: string; clubIds: string[] }>;
  clubs: Club[];
  season: number;
  startDate: string;
  masterSeed: number;
}): MatchFixture[] {
  const { entriesByLeague, clubs, season, startDate, masterSeed } = params;
  const groupCount = entriesByLeague.length;
  if (groupCount < 2) return [];
  const potCount = Math.min(...entriesByLeague.map((e) => e.clubIds.length));
  if (potCount < 2) return [];
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const competitionId = `continental-${season}`;
  const competitionName = `Liga Kontinental ${season}`;
  const fixtures: MatchFixture[] = [];
  const firstRoundDate = addDays(startDate, 45);

  for (let g = 0; g < groupCount; g++) {
    const members: string[] = [];
    for (let pot = 0; pot < potCount; pot++) {
      const leagueEntry = entriesByLeague[((g - pot) % groupCount + groupCount) % groupCount];
      const clubId = leagueEntry.clubIds[pot];
      if (clubId && clubMap.has(clubId) && !members.includes(clubId)) members.push(clubId);
    }
    if (members.length < 2) continue;

    const teams = members.slice();
    if (teams.length % 2 === 1) teams.push('__BYE__');
    const n = teams.length;
    const rounds = n - 1;
    const groupName = `Fase Grup ${String.fromCharCode(65 + g)}`;
    for (let r = 0; r < rounds; r++) {
      const matchDate = addDays(firstRoundDate, r * 14);
      let matchIdx = 0;
      for (let i = 0; i < n / 2; i++) {
        const a = teams[i];
        const b = teams[n - 1 - i];
        if (a === '__BYE__' || b === '__BYE__') continue;
        const swap = (r + i) % 2 === 1;
        const homeId = swap ? b : a;
        const awayId = swap ? a : b;
        const home = clubMap.get(homeId);
        const away = clubMap.get(awayId);
        if (!home || !away) continue;
        fixtures.push({
          id: `${competitionId}-g${g + 1}-md${r + 1}-${matchIdx}`,
          season,
          competitionType: 'continental',
          competitionId,
          competitionName,
          matchday: r + 1,
          roundName: groupName,
          date: matchDate,
          homeClubId: home.id,
          awayClubId: away.id,
          homeName: home.name,
          awayName: away.name,
          seed: SeededRng.combine(masterSeed, season, competitionId, g + 1, r + 1, home.id, away.id),
          played: false,
          varEnabled: true,
        });
        matchIdx++;
      }
      const last = teams.pop()!;
      teams.splice(1, 0, last);
    }
  }
  return fixtures.sort((a, b) => a.date.localeCompare(b.date) || a.matchday - b.matchday);
}

export function generatePromotionPlayoffFixtures(params: {
  league: League;
  season: number;
  date: string;
  masterSeed: number;
  standingsClubIds: string[];
  clubs: Club[];
}): MatchFixture[] {
  const { league, season, date, masterSeed, standingsClubIds, clubs } = params;
  const rules = league.rules;
  if (rules.playoffSlots < 2) return [];
  const autoCount = autoPromotionCount(rules);
  const candidates = standingsClubIds.slice(autoCount, autoCount + rules.playoffSlots);
  if (candidates.length < 2) return [];
  const size = 2 ** Math.floor(Math.log2(candidates.length));
  const field = seededBracketOrder(size).map((seedIdx) => candidates[seedIdx]).filter(Boolean);
  if (field.length < 2) return [];
  return generateKnockoutFixtures({
    competitionType: 'promotion_playoff',
    competitionId: `promo-${league.id}`,
    competitionName: `Playoff Promosi ${league.name}`,
    season,
    roundName: knockoutRoundName(field.length),
    matchday: 1,
    date,
    participantIds: field,
    clubs,
    masterSeed,
    roundSlug: knockoutRoundName(field.length).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    varEnabled: rules.varEnabled,
    homeBySeed: true,
    twoLegged: true,
    awayGoalsRule: rules.awayGoalsRule,
    legSpacingDays: 7,
  });
}

export interface InternationalStandingRow {
  teamId: string;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
}

export function computeInternationalStandings(
  teams: NationalTeam[],
  fixtures: MatchFixture[],
  season: number
): InternationalStandingRow[] {
  const rows = new Map<string, InternationalStandingRow>();
  for (const t of teams) {
    rows.set(t.id, {
      teamId: t.id,
      teamName: t.name,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0,
    });
  }
  const played = fixtures
    .filter((f) => f.competitionType === 'international' && f.season === season && !f.roundName?.startsWith('Kualifikasi') && f.played && f.homeScore !== undefined && f.awayScore !== undefined)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const f of played) {
    const h = rows.get(f.homeClubId);
    const a = rows.get(f.awayClubId);
    if (!h || !a) continue;
    h.played++;
    a.played++;
    h.goalsFor += f.homeScore!;
    h.goalsAgainst += f.awayScore!;
    a.goalsFor += f.awayScore!;
    a.goalsAgainst += f.homeScore!;
    if (f.homeScore! > f.awayScore!) {
      h.won++;
      a.lost++;
      h.points += 3;
    } else if (f.homeScore! < f.awayScore!) {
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
    .sort((a, b) => b.points - a.points || b.goalDiff - a.goalDiff || b.goalsFor - a.goalsFor || a.teamName.localeCompare(b.teamName));
}

export function generateInternationalQualificationFixtures(
  teams: NationalTeam[],
  season: number,
  startDate: string,
  masterSeed: number
): MatchFixture[] {
  const fixtures: MatchFixture[] = [];
  const regions = new Map<string, NationalTeam[]>();
  for (const team of teams) {
    const group = regions.get(team.region) ?? [];
    group.push(team);
    regions.set(team.region, group);
  }

  for (const [region, regionTeams] of regions) {
    const pool = regionTeams.slice(0, 8);
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        const home = j % 2 === 0 ? pool[i] : pool[j];
        const away = home.id === pool[i].id ? pool[j] : pool[i];
        const matchday = i + 1;
        const date = addDays(startDate, 14 + i * 14);
        fixtures.push({
          id: `intl-qual-${region}-${season}-${i}-${j}`,
          season,
          competitionType: 'international',
          competitionId: `intl-qual-${region}-${season}`,
          competitionName: `Kualifikasi ${region}`,
          roundName: `Kualifikasi ${region}`,
          matchday,
          date,
          homeClubId: home.id,
          awayClubId: away.id,
          homeName: home.name,
          awayName: away.name,
          seed: SeededRng.combine(masterSeed, season, region, i, j, home.id, away.id),
          played: false,
        });
      }
    }
  }
  return fixtures.sort((a, b) => a.date.localeCompare(b.date) || a.competitionId.localeCompare(b.competitionId));
}

export function generateInternationalFixtures(
  teams: NationalTeam[],
  season: number,
  startDate: string,
  masterSeed: number
): MatchFixture[] {
  if (teams.length < 2) return [];
  const competitionId = `intl-${season}`;
  const competitionName = `Kejuaraan Internasional ${season}`;
  const teamsList = teams.slice();
  if (teamsList.length % 2 === 1) teamsList.push(null as unknown as NationalTeam);
  const n = teamsList.length;
  const rounds = n - 1;
  const firstRoundDate = addDays(startDate, 35);
  const fixtures: MatchFixture[] = [];

  for (let r = 0; r < rounds; r++) {
    const matchDate = addDays(firstRoundDate, r * 7);
    let idx = 0;
    for (let i = 0; i < n / 2; i++) {
      const a = teamsList[i];
      const b = teamsList[n - 1 - i];
      if (!a || !b) continue;
      const swap = (r + i) % 2 === 1;
      const home = swap ? b : a;
      const away = swap ? a : b;
      fixtures.push({
        id: `intl-${season}-md${r + 1}-${idx}`,
        season,
        competitionType: 'international',
        competitionId,
        competitionName,
        matchday: r + 1,
        date: matchDate,
        homeClubId: home.id,
        awayClubId: away.id,
        homeName: home.name,
        awayName: away.name,
        seed: SeededRng.combine(masterSeed, season, competitionId, r + 1, home.id, away.id),
        played: false,
      });
      idx++;
    }
    const last = teamsList.pop()!;
    teamsList.splice(1, 0, last);
  }
  return fixtures.sort((a, b) => a.date.localeCompare(b.date) || a.matchday - b.matchday);
}

export function generateDomesticCupFixtures(
  clubs: Club[],
  leagueName: string,
  season: number,
  startDate: string,
  masterSeed: number
): MatchFixture[] {
  const cupSlug = cupSlugFromName(leagueName);
  const rng = new SeededRng(SeededRng.combine(masterSeed, season, 'cup', cupSlug));
  const pool = rng.shuffle(clubs.slice(0, 8)); // 8-team knockout quarterfinals -> final
  const fixtures: MatchFixture[] = [];
  for (let i = 0; i < pool.length; i += 2) {
    if (!pool[i + 1]) break;
    fixtures.push({
      id: `cup-${season}-${cupSlug}-qf-${i / 2}`,
      season,
      competitionType: 'domestic_cup',
      competitionId: `cup-${cupSlug}`,
      competitionName: `Piala ${leagueName}`,
      matchday: 1,
      roundName: 'Perempat Final',
      date: addDays(startDate, 24),
      homeClubId: pool[i].id,
      awayClubId: pool[i + 1].id,
      homeName: pool[i].name,
      awayName: pool[i + 1].name,
      seed: SeededRng.combine(masterSeed, season, 'cup', cupSlug, 'qf', i),
      played: false,
      varEnabled: true,
    });
  }
  return fixtures;
}

export function computeStandings(league: League, clubs: Club[], fixtures: MatchFixture[], season: number): StandingRow[] {
  const leagueClubs = clubs.filter((c) => c.leagueId === league.id);
  const rows = new Map<string, StandingRow>();
  for (const c of leagueClubs) {
    rows.set(c.id, {
      clubId: c.id,
      clubName: c.name,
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

  const playedFixtures = fixtures
    .filter((f) => f.competitionType === 'league' && f.competitionId === league.id && f.season === season && f.played)
    .sort((a, b) => a.date.localeCompare(b.date) || a.matchday - b.matchday);

  for (const f of playedFixtures) {
    const h = rows.get(f.homeClubId);
    const a = rows.get(f.awayClubId);
    if (!h || !a || f.homeScore === undefined || f.awayScore === undefined) continue;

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
      h.form.push('W');
      a.form.push('L');
    } else if (f.homeScore < f.awayScore) {
      a.won++;
      h.lost++;
      a.points += 3;
      h.form.push('L');
      a.form.push('W');
    } else {
      h.drawn++;
      a.drawn++;
      h.points += 1;
      a.points += 1;
      h.form.push('D');
      a.form.push('D');
    }
    if (h.form.length > 5) h.form.shift();
    if (a.form.length > 5) a.form.shift();
  }

  const list = Array.from(rows.values()).map((r) => ({ ...r, goalDiff: r.goalsFor - r.goalsAgainst }));

  // Configurable tie-breakers from league JSON rules
  list.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    for (const tb of league.rules.tieBreakers) {
      if (tb === 'goalDiff' && b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
      if (tb === 'goalsFor' && b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
      if (tb === 'wins' && b.won !== a.won) return b.won - a.won;
      if (tb === 'headToHead') {
        let h2hA = 0;
        let h2hB = 0;
        for (const f of playedFixtures) {
          if (f.homeClubId === a.clubId && f.awayClubId === b.clubId) {
            if ((f.homeScore ?? 0) > (f.awayScore ?? 0)) h2hA += 3;
            else if ((f.homeScore ?? 0) < (f.awayScore ?? 0)) h2hB += 3;
            else { h2hA++; h2hB++; }
          } else if (f.homeClubId === b.clubId && f.awayClubId === a.clubId) {
            if ((f.homeScore ?? 0) > (f.awayScore ?? 0)) h2hB += 3;
            else if ((f.homeScore ?? 0) < (f.awayScore ?? 0)) h2hA += 3;
            else { h2hA++; h2hB++; }
          }
        }
        if (h2hB !== h2hA) return h2hB - h2hA;
      }
    }
    return a.clubName.localeCompare(b.clubName);
  });

  return list;
}

export function checkSquadRegistration(players: Player[], league: League): {
  valid: boolean;
  registeredCount: number;
  foreignCount: number;
  homegrownCount: number;
  u21Count: number;
  issues: string[];
} {
  const registered = players.filter((p) => p.isRegistered);
  const foreignCount = registered.filter((p) => p.nationality !== league.country).length;
  const homegrownCount = registered.filter((p) => p.homegrown).length;
  const u21Count = registered.filter((p) => p.age <= 21).length;
  const issues: string[] = [];

  if (registered.length > 25) {
    issues.push(`Maksimal 25 pemain terdaftar (saat ini ${registered.length}).`);
  }
  if (foreignCount > league.rules.maxForeignPlayers) {
    issues.push(`Melebihi batas pemain asing: ${foreignCount}/${league.rules.maxForeignPlayers}.`);
  }
  if (homegrownCount < league.rules.minHomegrown) {
    issues.push(`Kurang pemain homegrown: ${homegrownCount}/${league.rules.minHomegrown}.`);
  }
  if (u21Count < league.rules.u21SlotsRequired) {
    issues.push(`Kurang slot U-21: ${u21Count}/${league.rules.u21SlotsRequired}.`);
  }

  return {
    valid: issues.length === 0,
    registeredCount: registered.length,
    foreignCount,
    homegrownCount,
    u21Count,
    issues,
  };
}
