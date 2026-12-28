import { SeededRng } from './prng';
import { addDays } from '../utils/format';
import type { Club, League, MatchFixture, Player, StandingRow } from './types';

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

export function generateDomesticCupFixtures(
  clubs: Club[],
  leagueName: string,
  season: number,
  startDate: string,
  masterSeed: number
): MatchFixture[] {
  const cupSlug = leagueName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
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
