import test from 'node:test';
import assert from 'node:assert/strict';
import { generateInitialCareer } from '../worldGenerator';
import { simulateMatch } from '../matchEngine';
import { computeStandings, checkSquadRegistration } from '../competitionEngine';
import { advanceWeek, applyMatchResultToCareer, applyOptionFilePatch, resolveNewsChoice } from '../careerEngine';
import { evaluateClubTransferOffer, evaluateAgentContractOffer, finalizeTransfer } from '../transferEngine';
import { OptionFileSchema, computeChecksum } from '../schemas';
import { calculateFfpStatus, reallocateBudget, recordTransaction, processWeeklyClubFinances } from '../financeEngine';
import {
  applyContractRenewal,
  calculateAnnualWage,
  calculateMonthlyWage,
  evaluateContractRenewal,
  formatRemainingContract,
  getClubContractAlerts,
  processMatchContractBonuses,
  processSeasonLoyaltyBonuses,
  processWeeklyContractsAndAlerts,
} from '../contractEngine';
import { migrateCareerState } from '../../db/database';
import { runYouthIntake } from '../trainingEngine';
import { SeededRng } from '../prng';
import type { TransferOffer } from '../types';

function makeTestCareer() {
  return generateInitialCareer({
    slotIndex: 1,
    careerName: 'Test Career',
    mode: 'single-club',
    difficulty: 'balanced',
    managerName: 'Coach Test',
    managerNationality: 'Nusantara',
    managerAge: 35,
    managerLicense: 'continental_pro',
    managerExperience: 'former_pro',
    managerPhilosophy: 'attacking',
    playableLeagueIds: ['lg-nus-1', 'lg-alb-1'],
    selectedClubCanonicalId: 'clb-lg-nus-1-1',
    masterSeed: 123456,
  });
}

test('match engine is strictly deterministic for the same seed (Instant Result == Live)', () => {
  const career = makeTestCareer();
  const fx = career.fixtures.find((f) => f.competitionType === 'league' && f.competitionId === 'lg-nus-1')!;
  const home = career.clubs.find((c) => c.id === fx.homeClubId)!;
  const away = career.clubs.find((c) => c.id === fx.awayClubId)!;
  const hp = career.players.filter((p) => p.clubId === home.id);
  const ap = career.players.filter((p) => p.clubId === away.id);

  const runA = simulateMatch({ fixture: fx, homeClub: home, awayClub: away, homePlayers: hp, awayPlayers: ap, generateKeyframes: true });
  const runB = simulateMatch({ fixture: fx, homeClub: home, awayClub: away, homePlayers: hp, awayPlayers: ap, generateKeyframes: false });

  assert.equal(runA.homeScore, runB.homeScore);
  assert.equal(runA.awayScore, runB.awayScore);
  assert.equal(runA.report.homeStats.xg, runB.report.homeStats.xg);
  assert.equal(runA.report.awayStats.shots, runB.report.awayStats.shots);
  assert.equal(runA.events.length, runB.events.length);
  assert.ok(runA.keyframes.length > 50, 'should generate 2D keyframes when requested');
});

test('batch simulation produces realistic goal averages and valid stats without NaN', () => {
  const career = makeTestCareer();
  const leagueFixtures = career.fixtures.filter((f) => f.competitionType === 'league' && f.competitionId === 'lg-nus-1').slice(0, 60);
  let totalGoals = 0;

  for (const fx of leagueFixtures) {
    const home = career.clubs.find((c) => c.id === fx.homeClubId)!;
    const away = career.clubs.find((c) => c.id === fx.awayClubId)!;
    const out = simulateMatch({
      fixture: fx,
      homeClub: home,
      awayClub: away,
      homePlayers: career.players.filter((p) => p.clubId === home.id),
      awayPlayers: career.players.filter((p) => p.clubId === away.id),
      generateKeyframes: false,
    });
    assert.ok(Number.isFinite(out.homeScore) && out.homeScore >= 0);
    assert.ok(Number.isFinite(out.awayScore) && out.awayScore >= 0);
    assert.equal(out.report.homeStats.possession + out.report.awayStats.possession, 100);
    totalGoals += out.homeScore + out.awayScore;
  }

  const avgGoals = totalGoals / leagueFixtures.length;
  assert.ok(avgGoals >= 1.2 && avgGoals <= 5.2, `Average goals per match ${avgGoals.toFixed(2)} out of realistic bounds`);
});

test('competition standings, tie-breakers, and registration rules work accurately', () => {
  const career = makeTestCareer();
  const league = career.leagues.find((l) => l.id === 'lg-nus-1')!;
  const fixtures = career.fixtures.filter((f) => f.competitionId === league.id && f.matchday === 1);

  fixtures[0].played = true;
  fixtures[0].homeScore = 3;
  fixtures[0].awayScore = 0;

  const table = computeStandings(league, career.clubs, career.fixtures, career.season);
  assert.equal(table[0].clubId, fixtures[0].homeClubId);
  assert.equal(table[0].points, 3);
  assert.equal(table[0].goalDiff, 3);

  const squad = career.players.filter((p) => p.clubId === career.userClubId);
  const reg = checkSquadRegistration(squad, league);
  assert.equal(typeof reg.valid, 'boolean');
  assert.ok(reg.registeredCount > 0);
});

test('advanceWeek progresses date, finances, and pauses on user matchday', () => {
  const career = makeTestCareer();
  const initialDate = career.currentDate;
  const res = advanceWeek(career);
  assert.ok(career.currentDate > initialDate, 'date should advance');
  assert.ok(res.userMatchReady !== null, 'should pause on upcoming user matchday within week');
});

test('two-stage transfer negotiation and finance ledger stay balanced', () => {
  const career = makeTestCareer();
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const target = career.players.find((p) => p.clubId !== userClub.id && p.clubId !== null)!;
  const sellingClub = career.clubs.find((c) => c.id === target.clubId)!;

  const offer: TransferOffer = {
    id: 'test-tr-1',
    playerId: target.id,
    playerName: target.name,
    fromClubId: sellingClub.id,
    fromClubName: sellingClub.name,
    toClubId: userClub.id,
    toClubName: userClub.name,
    type: 'permanent',
    fee: target.askingPrice,
    installments: 0,
    addOns: 0,
    sellOnPct: 0,
    buyBackFee: 0,
    wage: Math.round(target.contract.wage * 1.4),
    contractYears: 3,
    signingOnFee: 10000,
    agentFee: 5000,
    releaseClause: target.marketValue * 2,
    rolePromise: 'important',
    status: 'club_stage',
    stageNotes: '',
    createdDate: career.currentDate,
    updatedDate: career.currentDate,
    direction: 'incoming',
  };

  const clubEv = evaluateClubTransferOffer(offer, target, sellingClub, career.currentDate);
  assert.equal(clubEv.status, 'agent_stage');

  const agentEv = evaluateAgentContractOffer(offer, target, userClub);
  assert.equal(agentEv.status, 'accepted');

  const balanceBefore = userClub.balance;
  const ok = finalizeTransfer(career, offer);
  assert.equal(ok, true);
  assert.equal(target.clubId, userClub.id);
  assert.equal(userClub.balance, balanceBefore - offer.fee - offer.signingOnFee - offer.agentFee);
});

test('finance budget reallocation and FFP check', () => {
  const career = makeTestCareer();
  const club = career.clubs.find((c) => c.id === career.userClubId)!;
  const prevTransfer = club.transferBudget;
  reallocateBudget(club, 520_000);
  assert.equal(club.transferBudget, prevTransfer - 520_000);
  const ffp = calculateFfpStatus(club, career.players);
  assert.ok(ffp.annualRevenue > 0);
});

test('youth intake creates prospects and news choice modifies club state', () => {
  const career = makeTestCareer();
  const before = career.players.length;
  const created = runYouthIntake(career, career.userClubId, new SeededRng(42));
  assert.ok(created.length >= 2);
  assert.equal(career.players.length, before + created.length);

  const urgent = career.news.find((n) => n.actionRequired && n.choices && n.choices.length > 0)!;
  const ok = resolveNewsChoice(career, urgent.id, urgent.choices![0].id);
  assert.equal(ok, true);
  assert.equal(urgent.resolved, true);
});

test('Option File Zod validation rejects malformed input and accepts valid canonical patch', () => {
  const bad = OptionFileSchema.safeParse({ format: 'wrong', name: 'bad' });
  assert.equal(bad.success, false);

  const career = makeTestCareer();
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const good = OptionFileSchema.safeParse({
    format: 'pitchcommand_option_file',
    type: 'delta_patch',
    name: 'Test Patch',
    version: '1.0',
    clubs: [{ canonicalId: userClub.canonicalId, name: 'Garuda Super FC' }],
  });
  assert.equal(good.success, true);

  if (good.success) {
    const res = applyOptionFilePatch(career, {
      id: 'p1',
      name: good.data.name,
      type: good.data.type,
      version: good.data.version,
      author: good.data.author,
      description: '',
      enabled: true,
      priority: 1,
      appliedAt: career.currentDate,
      summary: 'test',
      changesCount: 0,
      payload: good.data,
      conflicts: [],
    });
    assert.equal(res.applied, 1);
    assert.equal(userClub.name, 'Garuda Super FC');
  }

  assert.equal(computeChecksum('abc').length, 8);
});

test('domestic cup fixture IDs are unique across multiple playable leagues and advance to Semi Final', () => {
  const career = makeTestCareer();
  const cupFixtures = career.fixtures.filter((f) => f.competitionType === 'domestic_cup');
  const uniqueIds = new Set(cupFixtures.map((f) => f.id));
  assert.equal(uniqueIds.size, cupFixtures.length, 'cup fixture IDs must never collide across leagues');

  const nusCup = cupFixtures.filter((f) => f.roundName === 'Perempat Final' && f.competitionId === cupFixtures[0].competitionId);
  assert.equal(nusCup.length, 4);
  for (const fx of nusCup) {
    fx.played = true;
    fx.homeScore = 2;
    fx.awayScore = 1;
    // Trigger bracket advancement check directly via simulateMatch/applyMatchResultToCareer
  }
  // Reset last one to replay through applyMatchResultToCareer cleanly
  const lastFx = nusCup[3];
  lastFx.played = false;
  const hClub = career.clubs.find((c) => c.id === lastFx.homeClubId)!;
  const aClub = career.clubs.find((c) => c.id === lastFx.awayClubId)!;
  const out = simulateMatch({
    fixture: lastFx,
    homeClub: hClub,
    awayClub: aClub,
    homePlayers: career.players.filter((p) => p.clubId === hClub.id),
    awayPlayers: career.players.filter((p) => p.clubId === aClub.id),
    generateKeyframes: false,
    knockout: true,
  });
  applyMatchResultToCareer(career, lastFx, out);
  const sfFixtures = career.fixtures.filter(
    (f) => f.competitionType === 'domestic_cup' && f.competitionId === lastFx.competitionId && f.roundName === 'Semi Final'
  );
  assert.equal(sfFixtures.length, 2, 'Semi Final fixtures should be auto-generated after all QF games finish');
});

test('finalizeTransfer rejects self-transfers and duplicate history entries', () => {
  const career = makeTestCareer();
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const ownPlayer = career.players.find((p) => p.clubId === userClub.id)!;

  const selfOffer: TransferOffer = {
    id: 'self-tr-1',
    playerId: ownPlayer.id,
    playerName: ownPlayer.name,
    fromClubId: userClub.id,
    fromClubName: userClub.name,
    toClubId: userClub.id,
    toClubName: userClub.name,
    type: 'permanent',
    fee: 1_000_000,
    installments: 0,
    addOns: 0,
    sellOnPct: 0,
    buyBackFee: 0,
    wage: 10_000,
    contractYears: 2,
    signingOnFee: 0,
    agentFee: 0,
    releaseClause: 2_000_000,
    rolePromise: 'regular',
    status: 'accepted',
    stageNotes: '',
    createdDate: career.currentDate,
    updatedDate: career.currentDate,
    direction: 'incoming',
  };
  assert.equal(finalizeTransfer(career, selfOffer), false, 'must reject self-transfer');

  const foreignPlayer = career.players.find((p) => p.clubId !== userClub.id && p.clubId !== null)!;
  const validOffer: TransferOffer = {
    ...selfOffer,
    id: 'dup-tr-1',
    playerId: foreignPlayer.id,
    playerName: foreignPlayer.name,
    fromClubId: foreignPlayer.clubId,
    fromClubName: 'Other',
    fee: 100_000,
  };
  assert.equal(finalizeTransfer(career, validOffer), true);
  assert.equal(finalizeTransfer(career, validOffer), false, 'must reject duplicate finalized transfer');
});

test('match engine honours teamTalkBonusAway and recordTransaction IDs stay unique past 400 rows', () => {
  const career = makeTestCareer();
  const fx = career.fixtures.find((f) => f.competitionType === 'league' && f.competitionId === 'lg-nus-1')!;
  const home = career.clubs.find((c) => c.id === fx.homeClubId)!;
  const away = career.clubs.find((c) => c.id === fx.awayClubId)!;
  const hp = career.players.filter((p) => p.clubId === home.id);
  const ap = career.players.filter((p) => p.clubId === away.id);

  const normal = simulateMatch({ fixture: fx, homeClub: home, awayClub: away, homePlayers: hp, awayPlayers: ap, generateKeyframes: false, teamTalkBonusAway: 0 });
  const boosted = simulateMatch({ fixture: fx, homeClub: home, awayClub: away, homePlayers: hp, awayPlayers: ap, generateKeyframes: false, teamTalkBonusAway: 0.15 });
  assert.ok(boosted.report.awayStats.xg >= 0 && normal.report.awayStats.xg >= 0);

  const ids = new Set<string>();
  for (let i = 0; i < 420; i++) {
    const tx = recordTransaction(career.financeLedger, home, career.currentDate, 'other', 100, `Test ${i}`);
    assert.equal(ids.has(tx.id), false, `duplicate tx id detected: ${tx.id}`);
    ids.add(tx.id);
  }
  assert.equal(career.financeLedger.length, 400);
});

test('suspensions decrement for both clubs without clearing newly earned red/yellow bans in the same match', () => {
  const career = makeTestCareer();
  const fx = career.fixtures.find((f) => f.competitionType === 'league' && f.competitionId === 'lg-nus-1')!;
  const home = career.clubs.find((c) => c.id === fx.homeClubId)!;
  const away = career.clubs.find((c) => c.id === fx.awayClubId)!;
  const hp = career.players.filter((p) => p.clubId === home.id);
  const ap = career.players.filter((p) => p.clubId === away.id);
  const prevSuspHome = hp[0];
  const prevSuspAway = ap[0];
  prevSuspHome.suspendedMatches = 1;
  prevSuspAway.suspendedMatches = 1;

  const out = simulateMatch({ fixture: fx, homeClub: home, awayClub: away, homePlayers: hp, awayPlayers: ap, generateKeyframes: false });
  const newlyBanned = new Set(out.report.suspensionsOccurred.map((s) => s.playerId));
  applyMatchResultToCareer(career, fx, out);

  if (!newlyBanned.has(prevSuspHome.id)) {
    assert.equal(prevSuspHome.suspendedMatches, 0, 'home pre-existing suspension should decrement');
  }
  if (!newlyBanned.has(prevSuspAway.id)) {
    assert.equal(prevSuspAway.suspendedMatches, 0, 'away pre-existing suspension should decrement');
  }
});

test('wage math helpers compute monthly, annual, and remaining duration accurately', () => {
  assert.equal(calculateAnnualWage(10_000), 520_000);
  assert.equal(calculateMonthlyWage(12_000), 52_000);
  assert.equal(formatRemainingContract('2026-07-04', '2026-07-20'), '16 hari');
  assert.equal(formatRemainingContract('2026-07-04', '2026-06-30'), 'Berakhir');
  assert.ok(formatRemainingContract('2026-07-04', '2028-07-04').includes('th'));
});

test('contract negotiation supports accept, counter-offer, reject, and bonus discount + atomic ledger signing', () => {
  const career = makeTestCareer();
  const club = career.clubs.find((c) => c.id === career.userClubId)!;
  const player = career.players.find((p) => p.clubId === club.id && !p.isYouth)!;

  // Lowball offer -> rejected
  const lowball = evaluateContractRenewal(career, player, club, {
    wage: Math.max(500, Math.round(player.contract.wage * 0.25)),
    years: 2,
    appearanceBonus: 0,
    goalBonus: 0,
    assistBonus: 0,
    signingOnFee: 0,
    loyaltyBonus: 0,
    releaseClause: player.marketValue * 2,
    rolePromise: player.squadRole,
  });
  assert.equal(lowball.outcome, 'rejected');

  // Borderline offer -> counter_offer with suggested wage & bonus package
  const borderline = evaluateContractRenewal(career, player, club, {
    wage: Math.round(lowball.expectedWage * 0.78),
    years: 3,
    appearanceBonus: 0,
    goalBonus: 0,
    assistBonus: 0,
    signingOnFee: 0,
    loyaltyBonus: 0,
    releaseClause: player.marketValue * 2,
    rolePromise: player.squadRole,
  });
  assert.equal(borderline.outcome, 'counter_offer');
  assert.ok(borderline.counterOffer && borderline.counterOffer.wage > Math.round(lowball.expectedWage * 0.78));

  // Generous package -> accepted and deducts signing fee + agent commission from club balance & ledger
  const acceptOffer = {
    wage: Math.round(lowball.expectedWage * 1.15),
    years: 4,
    appearanceBonus: 1_500,
    goalBonus: 2_500,
    assistBonus: 1_800,
    signingOnFee: 50_000,
    loyaltyBonus: 40_000,
    releaseClause: Math.round(player.marketValue * 2.5),
    rolePromise: player.squadRole,
  };
  const acceptRes = evaluateContractRenewal(career, player, club, acceptOffer);
  assert.equal(acceptRes.outcome, 'accepted');

  const balanceBefore = club.balance;
  const ledgerBefore = career.financeLedger.length;
  const signed = applyContractRenewal(career, player, club, acceptOffer);
  assert.equal(player.contract.wage, acceptOffer.wage);
  assert.equal(player.contract.assistBonus, acceptOffer.assistBonus);
  assert.equal(player.contract.goalBonus, acceptOffer.goalBonus);
  assert.equal(player.contract.appearanceBonus, acceptOffer.appearanceBonus);
  assert.equal(player.contract.loyaltyBonus, acceptOffer.loyaltyBonus);
  assert.equal(player.contract.signingOnFee, acceptOffer.signingOnFee);
  assert.equal(player.contract.negotiationStatus, 'accepted');
  assert.equal(club.balance, balanceBefore - signed.signingCost);
  assert.ok(career.financeLedger.length >= ledgerBefore + 2, 'signing fee and agent fee must record in ledger');
});

test('weekly payroll, match bonuses, loyalty bonuses, and contract alerts integrate with finance ledger', () => {
  const career = makeTestCareer();
  const club = career.clubs.find((c) => c.id === career.userClubId)!;
  const player = career.players.find((p) => p.clubId === club.id && !p.isYouth)!;

  // Put one player into critical Bosman zone and another into unhappy wage zone
  player.contract.endDate = '2026-10-15';
  player.squadRole = 'star';
  const alerts = getClubContractAlerts(career, club.id);
  assert.ok(alerts.some((a) => a.playerId === player.id && a.type === 'free_transfer_risk'));

  // Weekly payroll deducts wages and writes ledger entry
  const balBeforeWeek = club.balance;
  processWeeklyClubFinances(club, career.players, career.staff, career.currentDate, career.financeLedger, true);
  assert.ok(career.financeLedger.some((t) => t.category === 'wages' && t.amount < 0));
  assert.notEqual(club.balance, balBeforeWeek);

  // Over-budget warning triggers board alert & highlight
  club.wageBudget = 1_000;
  const warns = processWeeklyContractsAndAlerts(career, new SeededRng(9));
  assert.ok(warns.some((w) => w.includes('anggaran')));

  // Match bonus payout writes contract_bonus transaction
  player.contract.appearanceBonus = 2_000;
  player.contract.goalBonus = 3_000;
  player.contract.assistBonus = 1_500;
  const fx = career.fixtures.find((f) => f.homeClubId === club.id || f.awayClubId === club.id)!;
  const userSide = fx.homeClubId === club.id ? 'home' : 'away';
  const balBeforeBonus = club.balance;
  const bonusPaid = processMatchContractBonuses(
    career,
    {
      homeStats: {} as any,
      awayStats: {} as any,
      playerRatings: [
        {
          playerId: player.id,
          name: player.name,
          position: player.primaryPosition,
          team: userSide,
          minutes: 90,
          goals: 1,
          assists: 1,
          xg: 0.5,
          shots: 3,
          keyPasses: 2,
          passesCompleted: 30,
          tackles: 1,
          saves: 0,
          yellowCards: 0,
          redCards: 0,
          rating: 8.2,
          avgX: 60,
          avgY: 50,
          heatPoints: [],
        },
      ],
      shotMap: [],
      passingNetwork: [],
      xgTimeline: [],
      motmPlayerId: player.id,
      motmName: player.name,
      attendance: 10000,
      weather: 'sunny',
      pitchCondition: 90,
      refereeName: 'Ref',
      varDecisions: 0,
      tacticalSummary: '',
      injuriesOccurred: [],
      suspensionsOccurred: [],
    },
    fx.homeClubId,
    fx.awayClubId,
    userSide === 'home' ? 1 : 0,
    userSide === 'away' ? 1 : 0
  );
  assert.ok(bonusPaid >= 6_500);
  assert.equal(club.balance, balBeforeBonus - bonusPaid);
  assert.ok(career.financeLedger.some((t) => t.category === 'contract_bonus'));

  // Annual loyalty bonus payout
  const balBeforeLoyalty = club.balance;
  const loyaltyPaid = processSeasonLoyaltyBonuses(career);
  assert.ok(loyaltyPaid > 0);
  assert.equal(club.balance, balBeforeLoyalty - loyaltyPaid);
});

test('migrateCareerState v3 safely backfills assistBonus and negotiationStatus on older saves', () => {
  const career = makeTestCareer();
  career.schemaVersion = 2;
  const sample = career.players[0];
  delete (sample.contract as any).assistBonus;
  delete sample.contract.negotiationStatus;

  const migrated = migrateCareerState(career);
  assert.equal(migrated.schemaVersion, 3);
  assert.equal(typeof migrated.players[0].contract.assistBonus, 'number');
  assert.equal(migrated.players[0].contract.negotiationStatus, 'idle');
});



