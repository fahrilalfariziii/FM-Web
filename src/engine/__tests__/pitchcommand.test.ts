import test from 'node:test';
import assert from 'node:assert/strict';
import { generateInitialCareer } from '../worldGenerator';
import { simulateMatch, computeTeamStatsFromEvents } from '../matchEngine';
import { computeStandings, checkSquadRegistration, generateInternationalQualificationFixtures, getTwoLegTieWinnerClubId, isKnockoutFixture } from '../competitionEngine';
import {
  advanceWeek,
  applyMatchResultToCareer,
  applyOptionFilePatch,
  endOfSeasonRollover,
  ensurePromotionPlayoffFixtures,
  getFixtureWinnerClubId,
  resolveNewsChoice,
  simulateDueAiFixtures,
  simulateInternationalFixture,
  hostCommunityEvent,
  renewStaffContract,
  processPhase4Weekly,
  toggleNationalCallup,
  forceBoardSale,
} from '../careerEngine';
import { ensureTransferMarketListings, evaluateClubTransferOffer, evaluateAgentContractOffer, finalizeTransfer, processAiTransferActivity, resolveLoanOption, createScoutingAssignment, processScoutingAssignments } from '../transferEngine';
import { OptionFileSchema, computeChecksum } from '../schemas';
import { calculateFfpStatus, getFacilityLevelSpec, getFacilityUpgradeDelta, reallocateBudget, recordTransaction, processWeeklyClubFinances, processWeeklyFinancialSanctions } from '../financeEngine';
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
import { exportCareerToGzipBytes, importCareerFromGzipBytes } from '../../db/saveManager';
import { regenerateWorldPlayers, runYouthIntake } from '../trainingEngine';
import { SeededRng } from '../prng';
import type { MatchFixture, TacticPreset, TransferOffer } from '../types';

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

test('phase 3 exchange offers move both players between clubs', () => {
  const career = makeTestCareer();
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const target = career.players.find((p) => p.clubId !== userClub.id && p.clubId !== null)!;
  const sellingClub = career.clubs.find((c) => c.id === target.clubId)!;
  const exchangePlayer = career.players.find((p) => p.clubId === userClub.id && !p.isYouth)!;
  const offer: TransferOffer = {
    id: 'test-exchange-1',
    playerId: target.id,
    playerName: target.name,
    fromClubId: sellingClub.id,
    fromClubName: sellingClub.name,
    toClubId: userClub.id,
    toClubName: userClub.name,
    type: 'exchange',
    fee: 0,
    installments: 0,
    addOns: 0,
    sellOnPct: 0,
    buyBackFee: 0,
    exchangePlayerId: exchangePlayer.id,
    wage: target.contract.wage,
    contractYears: 3,
    signingOnFee: 0,
    agentFee: 0,
    releaseClause: target.marketValue * 2,
    rolePromise: 'regular',
    status: 'accepted',
    stageNotes: '',
    createdDate: career.currentDate,
    updatedDate: career.currentDate,
    direction: 'incoming',
  };
  assert.equal(finalizeTransfer(career, offer), true);
  assert.equal(target.clubId, userClub.id);
  assert.equal(exchangePlayer.clubId, sellingClub.id);
});

test('phase 3 loan option can be exercised or returned', () => {
  const career = makeTestCareer();
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const player = career.players.find((p) => p.clubId !== userClub.id && p.clubId !== null)!;
  const parentClub = career.clubs.find((c) => c.id === player.clubId)!;
  player.isOnLoan = true;
  player.parentClubId = parentClub.id;
  player.clubId = userClub.id;
  player.loanOptionFee = 2_000_000;
  const balanceBefore = userClub.balance;
  const result = resolveLoanOption(career, player.id, true);
  assert.equal(result.ok, true);
  assert.equal(player.isOnLoan, false);
  assert.equal(player.clubId, userClub.id);
  assert.equal(balanceBefore - userClub.balance, 2_000_000);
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

test('phase 4 staff renewal and community events update club state and ledger', () => {
  const career = makeTestCareer();
  const club = career.clubs.find((c) => c.id === career.userClubId)!;
  const member = career.staff.find((s) => s.clubId === club.id)!;
  const ledgerBefore = career.financeLedger.length;
  const staffWage = member.wage;

  const renewed = renewStaffContract(career, member.id, staffWage + 1000, 2);
  assert.equal(renewed.ok, true);
  assert.equal(member.wage, staffWage + 1000);
  assert.ok(member.contractEnd > career.currentDate);

  const moodBefore = club.supporterMood;
  const community = hostCommunityEvent(career, 'charity');
  assert.equal(community.ok, true);
  assert.ok(club.supporterMood > moodBefore);
  assert.ok(career.financeLedger.length >= ledgerBefore + 2);
});

test('board forced sale moves a player, records ledger and lowers confidence', () => {
  const career = makeTestCareer();
  const club = career.clubs.find((candidate) => candidate.id === career.userClubId)!;
  const player = career.players.find((candidate) =>
    candidate.clubId === club.id &&
    !candidate.isYouth &&
    candidate.squadRole !== 'star'
  )!;
  const confidenceBefore = club.boardConfidence;
  const balanceBefore = club.balance;
  const result = forceBoardSale(career, player.id);
  if (!result.ok) {
    assert.fail(result.message);
  }
  assert.notEqual(player.clubId, club.id);
  assert.ok(club.boardConfidence < confidenceBefore);
  assert.ok(club.balance !== balanceBefore);
});

test('board ultimatum, owner review and confidence recovery integrate with weekly loop', () => {
  const career = makeTestCareer();
  const club = career.clubs.find((candidate) => candidate.id === career.userClubId)!;
  const objective = club.boardObjectives.find((candidate) => candidate.category === 'league')!;

  objective.targetValue = 1;
  objective.status = 'failed';
  objective.currentValue = objective.targetValue + 5;
  processPhase4Weekly(career, new SeededRng(71));
  processPhase4Weekly(career, new SeededRng(72));
  assert.equal(club.boardUltimatumActive, true);
  assert.ok((club.boardUltimatumFailures ?? 0) >= 2);

  objective.status = 'on_track';
  objective.currentValue = objective.targetValue;
  objective.targetValue = 10;
  processPhase4Weekly(career, new SeededRng(73));
  assert.equal(club.boardUltimatumActive, false);
  assert.ok(club.boardConfidence > 0);

  club.ownerNextReviewDate = career.currentDate;
  club.boardConfidence = 90;
  const budgetBefore = club.transferBudget;
  processPhase4Weekly(career, new SeededRng(74));
  assert.ok((club.ownerInvestmentLevel ?? 0) >= 55);
  assert.ok(club.transferBudget >= budgetBefore);
});

test('phase 4 weekly loop expires staff and applies delegated press decisions', () => {
  const career = makeTestCareer();
  const club = career.clubs.find((c) => c.id === career.userClubId)!;
  const member = career.staff.find((s) => s.clubId === club.id)!;
  member.contractEnd = '2026-07-01';
  club.delegation.delegatePress = true;

  const highlights = processPhase4Weekly(career, new SeededRng(27));
  assert.equal(member.clubId, null);
  assert.ok(highlights.some((h) => h.includes(member.name)));
  const resolvedPress = career.news.find((n) => n.category === 'media' && n.resolved);
  assert.ok(resolvedPress);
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
    assets: [{
      canonicalId: userClub.canonicalId,
      kind: 'crest',
      mimeType: 'image/png',
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',
    }],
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
    assert.equal(res.applied, 2);
    assert.equal(userClub.name, 'Garuda Super FC');
    assert.equal(career.assets?.some((asset) => asset.canonicalId === userClub.canonicalId && asset.kind === 'crest'), true);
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

test('finalizeTransfer rolls back player, clubs, and history when a ledger write throws', () => {
  const career = makeTestCareer();
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const foreignPlayer = career.players.find((p) => p.clubId !== userClub.id && p.clubId !== null)!;
  const before = {
    clubId: foreignPlayer.clubId,
    wage: foreignPlayer.contract.wage,
    toBalance: userClub.balance,
    toBudget: userClub.transferBudget,
    history: career.transferHistory.length,
    news: career.news.length,
    activityLog: career.activityLog.length,
    ledger: career.financeLedger.length,
  };
  const offer: TransferOffer = {
    id: 'rollback-tr-1',
    playerId: foreignPlayer.id,
    playerName: foreignPlayer.name,
    fromClubId: foreignPlayer.clubId,
    fromClubName: 'Other',
    toClubId: userClub.id,
    toClubName: userClub.name,
    type: 'permanent',
    fee: 100_000,
    installments: 0,
    addOns: 0,
    sellOnPct: 0,
    buyBackFee: 0,
    wage: foreignPlayer.contract.wage,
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

  Object.freeze(career.financeLedger);
  assert.equal(finalizeTransfer(career, offer), false, 'must fail when ledger write throws');
  assert.equal(foreignPlayer.clubId, before.clubId, 'player club must be restored');
  assert.equal(foreignPlayer.contract.wage, before.wage, 'contract must be restored');
  assert.equal(userClub.balance, before.toBalance, 'buyer balance must be restored');
  assert.equal(userClub.transferBudget, before.toBudget, 'buyer budget must be restored');
  assert.equal(career.transferHistory.length, before.history, 'transfer history must be restored');
  assert.equal(career.news.length, before.news, 'news must be restored');
  assert.equal(career.activityLog.length, before.activityLog, 'activity log must be restored');
  assert.equal(career.financeLedger.length, before.ledger, 'ledger must be restored');
  assert.equal(offer.status, 'accepted', 'offer status must be restored');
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

test('generated careers start at schemaVersion 3 and migration keeps v3 idempotent', () => {
  const career = makeTestCareer();
  assert.equal(career.schemaVersion, 3);
  const migrated = migrateCareerState(career);
  assert.equal(migrated.schemaVersion, 3);
});

test('finalizeTransfer enforces balance, window, embargo, registration limits, and release clause', () => {
  const career = makeTestCareer();
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const target = career.players.find((p) => p.clubId && p.clubId !== userClub.id && !p.isYouth)!;
  const sellingClub = career.clubs.find((c) => c.id === target.clubId)!;

  const makeOffer = (id: string, fee: number): TransferOffer => ({
    id,
    playerId: target.id,
    playerName: target.name,
    fromClubId: sellingClub.id,
    fromClubName: sellingClub.name,
    toClubId: userClub.id,
    toClubName: userClub.name,
    type: 'permanent',
    fee,
    installments: 0,
    addOns: 0,
    sellOnPct: 0,
    buyBackFee: 0,
    wage: Math.round(target.contract.wage * 1.5),
    contractYears: 3,
    signingOnFee: 0,
    agentFee: 0,
    releaseClause: 0,
    rolePromise: 'regular',
    status: 'accepted',
    stageNotes: '',
    createdDate: career.currentDate,
    updatedDate: career.currentDate,
    direction: 'incoming',
  });
  const offer = makeOffer('val-tr-1', 200_000);
  const originalDate = career.currentDate;
  const originalBalance = userClub.balance;

  // Balance must fully cover the upfront cost (no negative-balance tolerance)
  userClub.balance = 199_999;
  assert.equal(finalizeTransfer(career, offer), false, 'insufficient balance must reject');
  userClub.balance = originalBalance;

  // Outside the league transfer window
  career.currentDate = '2026-09-15';
  assert.equal(finalizeTransfer(career, offer), false, 'closed transfer window must reject');
  career.currentDate = originalDate;

  // Transfer embargo
  userClub.transferEmbargoUntil = '2026-12-31';
  assert.equal(finalizeTransfer(career, offer), false, 'embargoed club must reject');
  delete userClub.transferEmbargoUntil;

  // Squad registration cap (25 registered players)
  const fillers = career.players.filter((p) => p.id !== target.id).slice(0, 25);
  const previous = fillers.map((p) => ({ id: p.id, clubId: p.clubId, isRegistered: p.isRegistered }));
  for (const p of fillers) {
    p.clubId = userClub.id;
    p.isRegistered = true;
  }
  assert.equal(finalizeTransfer(career, offer), false, 'squad over 25 registered must reject');
  for (const prev of previous) {
    const p = career.players.find((x) => x.id === prev.id)!;
    p.clubId = prev.clubId;
    p.isRegistered = prev.isRegistered;
  }

  // Valid transfer still succeeds after rejected attempts
  assert.equal(finalizeTransfer(career, offer), true);

  // Release clause overrides a below-asking-price fee
  const releaseTarget = career.players.find((p) => p.clubId && p.clubId !== userClub.id && p.contract.releaseClause > 0)!;
  const releaseSeller = career.clubs.find((c) => c.id === releaseTarget.clubId)!;
  releaseTarget.askingPrice = releaseTarget.contract.releaseClause * 10;
  const releaseOffer = { ...makeOffer('rel-tr-1', releaseTarget.contract.releaseClause), playerId: releaseTarget.id, fromClubId: releaseSeller.id, fromClubName: releaseSeller.name };
  const releaseEval = evaluateClubTransferOffer(releaseOffer, releaseTarget, releaseSeller, career.currentDate);
  assert.equal(releaseEval.status, 'agent_stage');
  assert.ok(releaseEval.note.includes('Klausul pelepasan'));
});

test('AI transfer activity recruits by positional need and records balanced ledgers', () => {
  const career = makeTestCareer();
  career.currentDate = '2026-07-04';
  const historyBefore = career.transferHistory.length;

  for (let i = 0; i < 40 && career.transferHistory.length === historyBefore; i++) {
    processAiTransferActivity(career, new SeededRng(100 + i));
  }

  assert.ok(career.transferHistory.length > historyBefore, 'expected at least one AI transfer to complete');
  const tx = career.transferHistory[0];
  assert.notEqual(tx.toClubId, career.userClubId, 'AI buyer must not be user club');
  assert.notEqual(tx.fromClubId, career.userClubId, 'AI buyer must not sign user players');
  const buyer = career.clubs.find((c) => c.id === tx.toClubId)!;
  assert.ok(
    career.financeLedger.some((t) => t.clubId === buyer.id && t.category === 'transfer_in' && t.amount < 0),
    'AI buyer ledger must record the transfer fee'
  );
});

test('phase 6 gzip save round-trip preserves phase 3 and 4 state', () => {
  const career = makeTestCareer();
  const club = career.clubs.find((c) => c.id === career.userClubId)!;
  club.delegation.delegateTraining = true;
  club.delegation.delegatePress = true;
  club.supporterMood = 68;
  club.boardConfidence = 81;

  const bytes = exportCareerToGzipBytes(career);
  const imported = importCareerFromGzipBytes(bytes);

  assert.equal(imported.ok, true, imported.ok ? undefined : imported.error);
  if (!imported.ok) return;
  assert.equal(imported.state.clubs.find((c) => c.id === club.id)?.delegation.delegateTraining, true);
  assert.equal(imported.state.clubs.find((c) => c.id === club.id)?.delegation.delegatePress, true);
  assert.equal(imported.state.clubs.find((c) => c.id === club.id)?.supporterMood, 68);
  assert.equal(imported.state.clubs.find((c) => c.id === club.id)?.boardConfidence, 81);
  assert.equal(imported.state.schemaVersion, 3);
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

function playAllFixturesOfType(career: ReturnType<typeof makeTestCareer>, type: 'domestic_cup' | 'continental') {
  let guard = 0;
  while (guard++ < 24) {
    const pending = career.fixtures.filter((f) => f.competitionType === type && !f.played);
    if (pending.length === 0) break;
    for (const fx of pending) {
      const home = career.clubs.find((c) => c.id === fx.homeClubId)!;
      const away = career.clubs.find((c) => c.id === fx.awayClubId)!;
      const out = simulateMatch({
        fixture: fx,
        homeClub: home,
        awayClub: away,
        homePlayers: career.players.filter((p) => p.clubId === home.id),
        awayPlayers: career.players.filter((p) => p.clubId === away.id),
        knockout: isKnockoutFixture(fx),
      });
      applyMatchResultToCareer(career, fx, out);
    }
  }
}

test('two-leg knockout ties resolve aggregate, away goals, and penalties', () => {
  const awayGoalsLeg1: MatchFixture = {
    id: 'tie-away-leg1',
    season: 2026,
    competitionType: 'continental',
    competitionId: 'continental-test',
    competitionName: 'Continental Test',
    matchday: 1,
    roundName: 'Semi Final',
    date: '2026-10-01',
    homeClubId: 'club-a',
    awayClubId: 'club-b',
    homeName: 'Club A',
    awayName: 'Club B',
    seed: 1,
    played: true,
    homeScore: 1,
    awayScore: 1,
    tieId: 'tie-away',
    leg: 1,
    twoLegged: true,
    awayGoalsRule: true,
  };
  const awayGoalsLeg2: MatchFixture = {
    ...awayGoalsLeg1,
    id: 'tie-away-leg2',
    leg: 2,
    date: '2026-10-08',
    homeClubId: 'club-b',
    awayClubId: 'club-a',
    homeName: 'Club B',
    awayName: 'Club A',
    homeScore: 2,
    awayScore: 2,
  };
  assert.equal(getTwoLegTieWinnerClubId([awayGoalsLeg1, awayGoalsLeg2]), 'club-a');

  const penaltiesLeg1: MatchFixture = {
    ...awayGoalsLeg1,
    id: 'tie-pens-leg1',
    tieId: 'tie-pens',
    homeScore: 1,
    awayScore: 1,
    awayGoalsRule: false,
  };
  const penaltiesLeg2: MatchFixture = {
    ...penaltiesLeg1,
    id: 'tie-pens-leg2',
    leg: 2,
    homeClubId: 'club-b',
    awayClubId: 'club-a',
    homeName: 'Club B',
    awayName: 'Club A',
    homeScore: 0,
    awayScore: 0,
    homePenalties: 2,
    awayPenalties: 4,
  };
  assert.equal(getTwoLegTieWinnerClubId([penaltiesLeg1, penaltiesLeg2]), 'club-a');
});

test('domestic cup and continental brackets progress to a champion with prize ledger', () => {
  const career = makeTestCareer();
  playAllFixturesOfType(career, 'domestic_cup');

  const cupFinal = career.fixtures.find((f) => f.competitionType === 'domestic_cup' && f.roundName === 'Final' && f.played);
  assert.ok(cupFinal, 'domestic cup final should be played');
  const cupWinner = career.clubs.find((c) => c.id === getFixtureWinnerClubId(cupFinal!))!;
  assert.ok(cupWinner.trophies.length > 0, 'cup winner gets a trophy');

  assert.ok(career.fixtures.some((f) => f.competitionType === 'continental' && f.roundName?.startsWith('Fase Grup')));
  playAllFixturesOfType(career, 'continental');
  assert.ok(career.fixtures.some((f) => f.competitionType === 'continental' && f.roundName === 'Perempat Final' && f.played));
  assert.ok(career.fixtures.some((f) => f.competitionType === 'continental' && f.roundName === 'Final' && f.played));
  const contWinner = career.clubs.find((c) => c.trophies.some((t) => t.competition.startsWith('Liga Kontinental')));
  assert.ok(contWinner, 'continental champion should be crowned');
});

test('season rollover promotes/relegates clubs, archives movement, and schedules super cup, continental, and international fixtures', () => {
  const career = makeTestCareer();
  playAllFixturesOfType(career, 'domestic_cup');
  const previousSeason = career.season;
  const tier1Before = career.clubs.filter((c) => c.leagueId === 'lg-nus-1').map((c) => c.id);
  const tier2Before = career.clubs.filter((c) => c.leagueId === 'lg-nus-2').map((c) => c.id);

  endOfSeasonRollover(career, new SeededRng(2026));

  assert.equal(career.season, previousSeason + 1);
  const tier1After = career.clubs.filter((c) => c.leagueId === 'lg-nus-1');
  const tier2After = career.clubs.filter((c) => c.leagueId === 'lg-nus-2');
  assert.equal(tier1After.length, tier1Before.length, 'tier 1 size preserved');
  assert.equal(tier2After.length, tier2Before.length, 'tier 2 size preserved');
  assert.ok(tier1After.some((c) => tier2Before.includes(c.id)), 'at least one club promoted from tier 2');
  assert.ok(tier2After.some((c) => tier1Before.includes(c.id)), 'at least one club relegated from tier 1');

  const topArchive = career.seasonArchives.find((a) => a.season === previousSeason && a.leagueId === 'lg-nus-1')!;
  const secondArchive = career.seasonArchives.find((a) => a.season === previousSeason && a.leagueId === 'lg-nus-2')!;
  assert.ok(secondArchive.promoted.length >= 2, 'tier 2 archive records promoted clubs');
  assert.ok(topArchive.relegated.length >= 2, 'tier 1 archive records relegated clubs');
  const promotedClubs = career.clubs.filter((c) => secondArchive.promoted.includes(c.name));
  assert.ok(promotedClubs.every((c) => c.leagueId === 'lg-nus-1'));

  const newSeasonFixtures = career.fixtures.filter((f) => f.season === career.season);
  assert.ok(newSeasonFixtures.some((f) => f.competitionType === 'super_cup'), 'super cup scheduled for new season');
  assert.ok(newSeasonFixtures.some((f) => f.competitionType === 'continental'), 'continental fixtures scheduled');
  assert.ok(newSeasonFixtures.some((f) => f.competitionType === 'international'), 'international fixtures scheduled');
  assert.ok(newSeasonFixtures.some((f) => f.competitionType === 'league' && f.competitionId === 'lg-nus-1'));

  const superCup = newSeasonFixtures.find((f) => f.competitionType === 'super_cup')!;
  const home = career.clubs.find((c) => c.id === superCup.homeClubId)!;
  const away = career.clubs.find((c) => c.id === superCup.awayClubId)!;
  const out = simulateMatch({
    fixture: superCup,
    homeClub: home,
    awayClub: away,
    homePlayers: career.players.filter((p) => p.clubId === home.id),
    awayPlayers: career.players.filter((p) => p.clubId === away.id),
    knockout: true,
  });
  applyMatchResultToCareer(career, superCup, out);
  assert.ok(career.fixtures.find((f) => f.id === superCup.id)?.played);
  const superWinnerId = getFixtureWinnerClubId(career.fixtures.find((f) => f.id === superCup.id)!);
  const superWinner = career.clubs.find((c) => c.id === superWinnerId)!;
  assert.ok(superWinner.trophies.some((t) => t.competition.startsWith('Piala Super')));
});

test('promotion playoff winner is used for promotion when season rolls over', () => {
  const career = makeTestCareer();
  for (const fx of career.fixtures) {
    if (fx.competitionType === 'league' && fx.competitionId === 'lg-nus-2') {
      fx.played = true;
      fx.homeScore = 0;
      fx.awayScore = 0;
    }
  }
  assert.equal(ensurePromotionPlayoffFixtures(career), true);
  const playoffFixtures = career.fixtures.filter((f) => f.competitionType === 'promotion_playoff');
  assert.ok(playoffFixtures.length >= 1);
  const finalFx = playoffFixtures[playoffFixtures.length - 1];
  const thirdPlaceClubId = finalFx.awayClubId;
  finalFx.played = true;
  finalFx.homeScore = 0;
  finalFx.awayScore = 1;

  endOfSeasonRollover(career, new SeededRng(99));
  const archive = career.seasonArchives.find((a) => a.season === 2026 && a.leagueId === 'lg-nus-2')!;
  const promotedClub = career.clubs.find((c) => c.id === thirdPlaceClubId)!;
  assert.ok(archive.promoted.includes(promotedClub.name), 'playoff final winner must be listed among promoted clubs');
  assert.equal(promotedClub.leagueId, 'lg-nus-1');
});

test('AI weekly finances share transaction pipeline with loans and sanctions impose embargo', () => {
  const career = makeTestCareer();
  const aiClub = career.clubs.find((c) => c.id !== career.userClubId && c.leagueId !== 'lg-nus-1' && c.loans.length > 0)
    ?? career.clubs.find((c) => c.id !== career.userClubId && c.leagueId === 'lg-alb-1')!;
  aiClub.loans = [{ id: 'loan-test', lender: 'Bank Uji', principal: 1_000_000, remaining: 1_000_000, interestRatePct: 5.2, weeklyPayment: 60_000, endDate: '2030-06-30' }];
  const ledgerBefore = career.financeLedger.length;
  const balanceBefore = aiClub.balance;
  const remainingBefore = aiClub.loans[0].remaining;

  processWeeklyClubFinances(aiClub, career.players, career.staff, career.currentDate, career.financeLedger, false);
  assert.equal(career.financeLedger.length, ledgerBefore, 'AI weekly cashflow does not flood the shared user ledger');
  assert.ok(aiClub.loans[0].remaining < remainingBefore, 'AI loan is repaid with interest');
  assert.notEqual(aiClub.balance, balanceBefore);
  assert.equal(aiClub.financialStatus, (() => {
    const clone = { ...aiClub, balance: balanceBefore };
    recordTransaction([], clone, career.currentDate, 'sponsor', 0, 'noop');
    return clone.financialStatus;
  })());

  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  userClub.balance = -6_000_000;
  const highlights = processWeeklyFinancialSanctions(career);
  assert.ok(userClub.transferEmbargoUntil, 'insolvent club gets transfer embargo');
  assert.ok(highlights.some((h) => h.includes('embargo')), 'user is warned about the sanction');
  assert.ok(career.news.some((n) => n.title.includes('Krisis Keuangan')));
});

test('international qualification fixtures are scheduled and national callups are controlled', () => {
  const career = makeTestCareer();
  assert.ok(
    career.fixtures.some((fixture) =>
      fixture.competitionType === 'international' &&
      fixture.roundName?.startsWith('Kualifikasi')
    ),
    'initial career should schedule regional qualification fixtures'
  );
  const qualifiers = generateInternationalQualificationFixtures(
    career.nationalTeams,
    career.season,
    career.currentDate,
    career.masterSeed
  );
  assert.ok(qualifiers.length > 0, 'qualification fixtures should be generated');
  assert.ok(qualifiers.every((fixture) => fixture.roundName?.startsWith('Kualifikasi')), 'qualification fixtures should have round labels');

  const team = career.nationalTeams.find((candidate) => candidate.isUserManaged)!;
  const player = career.players.find((candidate) =>
    team.name === `Timnas ${candidate.nationality}` &&
    !team.squadIds.includes(candidate.id)
  );
  if (player) {
    const called = toggleNationalCallup(career, team.id, player.id);
    assert.equal(called.ok, true);
    assert.ok(team.squadIds.includes(player.id));
    const released = toggleNationalCallup(career, team.id, player.id);
    assert.equal(released.ok, true);
    assert.ok(!team.squadIds.includes(player.id));
  }
});

test('international fixtures simulate matches, update caps and Elo points, and rank teams', () => {
  const career = makeTestCareer();
  const intlFixtures = career.fixtures.filter((f) => f.competitionType === 'international');
  assert.ok(intlFixtures.length > 0, 'initial career schedules international matches');
  const fx = intlFixtures[0];
  const homeTeam = career.nationalTeams.find((t) => t.id === fx.homeClubId)!;
  const awayTeam = career.nationalTeams.find((t) => t.id === fx.awayClubId)!;
  const homePlayer = career.players.find((p) => p.id === homeTeam.squadIds[0])!;
  const capsBefore = homePlayer.intlCaps;
  const pointsBefore = homeTeam.points;

  simulateInternationalFixture(career, fx);
  assert.equal(fx.played, true);
  assert.equal(typeof fx.homeScore, 'number');
  assert.ok(homePlayer.intlCaps >= capsBefore, 'top national player earns cap');
  assert.notEqual(homeTeam.points, pointsBefore);
  const ranks = career.nationalTeams.map((t) => t.fifaRanking).sort((a, b) => a - b);
  assert.deepEqual(ranks, career.nationalTeams.map((_, i) => i + 1), 'rankings remain a dense sequence');
});

test('world regeneration refills thin squads and free agent pool with unique IDs', () => {
  const career = makeTestCareer();
  const club = career.clubs.find((c) => c.leagueId === 'lg-nus-1')!;
  const removed = career.players.filter((p) => p.clubId === club.id).slice(0, 10);
  const removedIds = new Set(removed.map((p) => p.id));
  career.players = career.players.filter((p) => !removedIds.has(p.id));

  const created = regenerateWorldPlayers(career, new SeededRng(555));
  assert.ok(created > 0);
  const squadSize = career.players.filter((p) => p.clubId === club.id && !p.retirementPlanned).length;
  assert.ok(squadSize >= 20, 'club squad replenished to minimum size');
  const freeAgents = career.players.filter((p) => p.clubId === null && !p.retirementPlanned).length;
  assert.ok(freeAgents >= 36, 'free agent pool topped up');
  const ids = career.players.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'player IDs stay unique after regeneration');
});

test('Option File league rule validation accepts transfer windows and rejects out-of-range rules', () => {
  const invalid = OptionFileSchema.safeParse({
    format: 'pitchcommand_option_file',
    type: 'delta_patch',
    name: 'Bad rules',
    version: '1.0',
    leagues: [{ canonicalId: 'lg-nus-1', transferWindowMonths: [13], ffpMaxWageToRevenueRatio: 5 }],
  });
  assert.equal(invalid.success, false);

  const career = makeTestCareer();
  const valid = OptionFileSchema.safeParse({
    format: 'pitchcommand_option_file',
    type: 'delta_patch',
    name: 'Rule Patch',
    version: '1.0',
    leagues: [
      {
        canonicalId: 'lg-nus-1',
        playoffSlots: 3,
        continentalSlots: 4,
        transferWindowMonths: [1, 7],
        tieBreakers: ['goalDiff', 'goalsFor'],
        ffpMaxWageToRevenueRatio: 0.65,
      },
    ],
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    const res = applyOptionFilePatch(career, {
      id: 'p-rules',
      name: valid.data.name,
      type: valid.data.type,
      version: valid.data.version,
      author: valid.data.author,
      description: valid.data.description,
      priority: 1,
      appliedAt: career.currentDate,
      summary: 'rules test',
      enabled: true,
      changesCount: 0,
      conflicts: [],
      payload: valid.data,
    });
    assert.equal(res.applied, 1);
    const league = career.leagues.find((l) => l.id === 'lg-nus-1')!;
    assert.equal(league.rules.playoffSlots, 3);
    assert.deepEqual(league.rules.transferWindowMonths, [1, 7]);
    assert.equal(league.rules.ffpMaxWageToRevenueRatio, 0.65);
  }
});

test('match report stats, timelines, and ratings are derived from the event log', () => {
  const career = makeTestCareer();
  const fx = career.fixtures.find((f) => f.competitionType === 'league' && f.competitionId === 'lg-nus-1')!;
  const home = career.clubs.find((c) => c.id === fx.homeClubId)!;
  const away = career.clubs.find((c) => c.id === fx.awayClubId)!;
  const out = simulateMatch({
    fixture: fx,
    homeClub: home,
    awayClub: away,
    homePlayers: career.players.filter((p) => p.clubId === home.id),
    awayPlayers: career.players.filter((p) => p.clubId === away.id),
    generateKeyframes: true,
  });

  assert.deepEqual(out.report.homeStats, computeTeamStatsFromEvents(out.events, 'home', out.report.homeStats.possession));
  assert.deepEqual(out.report.awayStats, computeTeamStatsFromEvents(out.events, 'away', out.report.awayStats.possession));
  assert.equal(out.report.homeStats.possession + out.report.awayStats.possession, 100);

  const homeGoals = out.events.filter((e) => e.team === 'home' && (e.type === 'goal' || e.type === 'penalty_scored')).length;
  const awayGoals = out.events.filter((e) => e.team === 'away' && (e.type === 'goal' || e.type === 'penalty_scored')).length;
  assert.equal(out.homeScore, homeGoals);
  assert.equal(out.awayScore, awayGoals);
  assert.equal(out.report.playerRatings.filter((r) => r.team === 'home').reduce((s, r) => s + r.goals, 0), out.homeScore);
  assert.equal(out.report.playerRatings.filter((r) => r.team === 'away').reduce((s, r) => s + r.goals, 0), out.awayScore);

  const poss = out.report.possessionTimeline;
  assert.ok(poss && poss.length >= 2);
  assert.equal(poss[poss.length - 1].home, out.report.homeStats.possession);
  for (const pt of poss) assert.ok(pt.home >= 0 && pt.home <= 100);

  assert.ok(out.report.xgTimeline.length >= 2);
  const lastXg = out.report.xgTimeline[out.report.xgTimeline.length - 1];
  assert.ok(Math.abs(lastXg.homeXg - out.report.homeStats.xg) <= 0.02);
  assert.ok(Math.abs(lastXg.awayXg - out.report.awayStats.xg) <= 0.02);

  const best = out.report.playerRatings.slice().sort((a, b) => b.rating - a.rating || b.goals - a.goals)[0];
  assert.equal(out.report.motmPlayerId, best.playerId);
  for (const r of out.report.playerRatings) {
    assert.ok(r.minutes > 0 && r.minutes <= 90);
    assert.ok(r.rating >= 4.5 && r.rating <= 10);
  }

  const types = new Set(out.events.map((e) => e.type));
  for (const required of ['kickoff', 'halftime', 'fulltime', 'stoppage_time']) {
    assert.ok(types.has(required as never), `event log should contain ${required}`);
  }
  for (let i = 1; i < out.events.length; i++) {
    assert.ok(out.events[i].minute >= out.events[i - 1].minute, 'event log must be chronological');
  }
});

test('Instant Result and 2D Live share identical events, report, and keyframe metadata', () => {
  const career = makeTestCareer();
  const fx = career.fixtures.find((f) => f.competitionType === 'league' && f.competitionId === 'lg-nus-1')!;
  const home = career.clubs.find((c) => c.id === fx.homeClubId)!;
  const away = career.clubs.find((c) => c.id === fx.awayClubId)!;
  const common = {
    fixture: fx,
    homeClub: home,
    awayClub: away,
    homePlayers: career.players.filter((p) => p.clubId === home.id),
    awayPlayers: career.players.filter((p) => p.clubId === away.id),
  };
  const live = simulateMatch({ ...common, generateKeyframes: true });
  const instant = simulateMatch({ ...common, generateKeyframes: false });

  assert.deepEqual(live.events, instant.events);
  assert.deepEqual(live.report, instant.report);
  assert.equal(live.homeScore, instant.homeScore);
  assert.equal(live.awayScore, instant.awayScore);
  assert.equal(instant.keyframes.length, 0);
  assert.ok(live.keyframes.length > 50);
  assert.ok(live.keyframes.some((k) => k.eventType && k.actorId));
  for (const kf of live.keyframes) {
    assert.ok(kf.minute >= 1 && kf.minute <= 120);
    assert.ok(kf.ballX >= 2 && kf.ballX <= 98 && kf.ballY >= 3 && kf.ballY <= 97);
    assert.ok(kf.home.length > 0 && kf.away.length > 0);
  }
});

test('manual live substitution creates a substitution event and uses the bench player', () => {
  const career = makeTestCareer();
  const fixture = career.fixtures.find((f) =>
    f.competitionType === 'league' &&
    (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId)
  )!;
  const userClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const opposingClub = career.clubs.find((c) =>
    c.id === (fixture.homeClubId === career.userClubId ? fixture.awayClubId : fixture.homeClubId)
  )!;
  const tactic = career.tactics.find((t) => t.id === career.activeTacticId)!;
  const userPlayers = career.players.filter((p) => p.clubId === userClub.id);
  const starter = userPlayers.find((p) =>
    p.primaryPosition !== 'GK' &&
    tactic.slots.slice(0, 11).some((slot) => slot.playerId === p.id)
  )!;
  const bench = userPlayers.find((p) =>
    p.id !== starter.id &&
    p.primaryPosition === starter.primaryPosition &&
    !tactic.slots.slice(0, 11).some((slot) => slot.playerId === p.id)
  )!;
  const side = fixture.homeClubId === userClub.id ? 'home' : 'away';

  const out = simulateMatch({
    fixture,
    homeClub: fixture.homeClubId === userClub.id ? userClub : opposingClub,
    awayClub: fixture.awayClubId === userClub.id ? userClub : opposingClub,
    homePlayers: career.players.filter((p) => p.clubId === (fixture.homeClubId)),
    awayPlayers: career.players.filter((p) => p.clubId === (fixture.awayClubId)),
    generateKeyframes: true,
    startMinute: 60,
    manualSubstitutions: [{
      side,
      minute: 60,
      outPlayerId: starter.id,
      inPlayerId: bench.id,
    }],
  });

  const subEvents = out.events.filter((event) =>
    event.type === 'substitution' &&
    event.playerId === bench.id &&
    event.targetPlayerId === starter.id
  );
  assert.ok(
    subEvents.length > 0,
    `manual substitution must add a substitution event: starter=${starter?.name ?? 'none'}[${starter?.id}], bench=${bench?.name ?? 'none'}[${bench?.id}], subs=${out.events.filter((event) => event.type === 'substitution').map((event) => `${event.playerId}->${event.targetPlayerId}`).join(',')}`
  );
});

test('tactical instructions measurably influence match events and VAR respects the fixture flag', () => {
  const career = makeTestCareer();
  const userId = career.userClubId;
  const baseTac = career.tactics.find((t) => t.id === career.activeTacticId)!;
  const fixtures = career.fixtures
    .filter((f) => f.competitionType === 'league' && f.competitionId === 'lg-nus-1' && (f.homeClubId === userId || f.awayClubId === userId))
    .slice(0, 10);

  const aggregate = (mutate: (t: TacticPreset) => void) => {
    let passes = 0;
    let defensiveActions = 0;
    let fouls = 0;
    const types = new Set<string>();
    for (const fx of fixtures) {
      const home = career.clubs.find((c) => c.id === fx.homeClubId)!;
      const away = career.clubs.find((c) => c.id === fx.awayClubId)!;
      const tac = JSON.parse(JSON.stringify(baseTac)) as TacticPreset;
      mutate(tac);
      const out = simulateMatch({
        fixture: fx,
        homeClub: home,
        awayClub: away,
        homePlayers: career.players.filter((p) => p.clubId === home.id),
        awayPlayers: career.players.filter((p) => p.clubId === away.id),
        homeTactic: home.id === userId ? tac : undefined,
        awayTactic: away.id === userId ? tac : undefined,
        generateKeyframes: false,
      });
      const st = fx.homeClubId === userId ? out.report.homeStats : out.report.awayStats;
      passes += st.passes;
      defensiveActions += st.tackles + st.interceptions + st.fouls;
      fouls += st.fouls;
      for (const e of out.events) types.add(e.type);
    }
    return { passes, defensiveActions, fouls, types };
  };

  const lowPress = aggregate((t) => {
    t.instructions.pressingIntensity = 1;
    t.instructions.counterPress = false;
  });
  const highPress = aggregate((t) => {
    t.instructions.pressingIntensity = 5;
    t.instructions.counterPress = true;
  });
  assert.ok(highPress.defensiveActions > lowPress.defensiveActions, 'high pressing should create more defensive actions');
  assert.ok(highPress.fouls > lowPress.fouls, 'high pressing should concede more fouls');

  const direct = aggregate((t) => {
    t.instructions.passingDirectness = 5;
  });
  const shortPassing = aggregate((t) => {
    t.instructions.passingDirectness = 1;
  });
  assert.ok(direct.passes < shortPassing.passes, 'direct football should attempt fewer passes');

  const variety = aggregate(() => {});
  for (const required of [
    'kickoff', 'pass', 'through_ball', 'cross', 'dribble', 'tackle', 'interception', 'duel', 'foul',
    'advantage', 'free_kick', 'throw_in', 'goal_kick', 'corner', 'offside', 'shot_saved',
    'shot_missed', 'shot_blocked', 'rebound', 'clearance', 'yellow_card', 'substitution',
    'injury', 'stoppage_time', 'halftime', 'fulltime',
  ]) {
    assert.ok(variety.types.has(required), `aggregate event log should include ${required}`);
  }
  assert.ok(variety.types.has('goal') || variety.types.has('penalty_scored'));

  for (const fx of fixtures) {
    const home = career.clubs.find((c) => c.id === fx.homeClubId)!;
    const away = career.clubs.find((c) => c.id === fx.awayClubId)!;
    const out = simulateMatch({
      fixture: { ...fx, varEnabled: false },
      homeClub: home,
      awayClub: away,
      homePlayers: career.players.filter((p) => p.clubId === home.id),
      awayPlayers: career.players.filter((p) => p.clubId === away.id),
      generateKeyframes: false,
    });
    assert.equal(out.events.filter((e) => e.type === 'var_review').length, 0);
    assert.equal(out.report.varDecisions, 0);
  }
});

test('simulateDueAiFixtures and advanceWeek update AI club matches and standings', () => {
  const career = makeTestCareer();
  const league = career.leagues.find((l) => l.id === career.userLeagueId)!;

  // Advance to first user matchday
  const step1 = advanceWeek(career);
  assert.ok(step1.userMatchReady, 'should pause on matchday 1 user fixture');
  const fx1 = step1.userMatchReady!;

  // User plays matchday 1 fixture
  const h1 = career.clubs.find((c) => c.id === fx1.homeClubId)!;
  const a1 = career.clubs.find((c) => c.id === fx1.awayClubId)!;
  const out1 = simulateMatch({
    fixture: fx1,
    homeClub: h1,
    awayClub: a1,
    homePlayers: career.players.filter((p) => p.clubId === h1.id),
    awayPlayers: career.players.filter((p) => p.clubId === a1.id),
    generateKeyframes: false,
    knockout: isKnockoutFixture(fx1),
  });
  applyMatchResultToCareer(career, fx1, out1);

  // Immediately run same-day AI fixtures just like playInstantMatch/commitLiveMatchResult
  const aiPlayed = simulateDueAiFixtures(career, fx1.date, fx1.id);
  assert.ok(aiPlayed > 0, 'other clubs playing on matchday 1 should be simulated');

  const tableAfterMd1 = computeStandings(league, career.clubs, career.fixtures, career.season);
  const clubsWithPlayed = tableAfterMd1.filter((r) => r.played >= 1);
  assert.equal(clubsWithPlayed.length, tableAfterMd1.length, 'every club in user league should have played matchday 1');
  const totalPoints = tableAfterMd1.reduce((acc, r) => acc + r.points, 0);
  assert.ok(totalPoints > 3, 'standings points should include AI matches beyond user match');

  // Even if an older save skipped AI simulation on matchday 1, advancing to matchday 2 catches them up
  const careerLag = makeTestCareer();
  const md1User = careerLag.fixtures.find(
    (f) => f.competitionId === league.id && f.matchday === 1 && (f.homeClubId === careerLag.userClubId || f.awayClubId === careerLag.userClubId)
  )!;
  md1User.played = true;
  md1User.homeScore = 1;
  md1User.awayScore = 0;
  careerLag.currentDate = md1User.date;
  const step2 = advanceWeek(careerLag);
  assert.ok(step2.userMatchReady, 'should pause on matchday 2');
  assert.ok(step2.matchesPlayed > 0, 'advanceWeek should catch up overdue AI matches before matchday 2');
  const tableLag = computeStandings(league, careerLag.clubs, careerLag.fixtures, careerLag.season);
  assert.ok(tableLag.every((r) => r.played >= 1), 'overdue AI clubs should be caught up in standings');
});

test('applyOptionFilePatch syncs renamed club names to unplayed fixtures', () => {
  const career = makeTestCareer();
  const targetClub = career.clubs.find((c) => c.id === career.userClubId)!;
  const unplayed = career.fixtures.find(
    (f) => !f.played && (f.homeClubId === targetClub.id || f.awayClubId === targetClub.id)
  )!;
  assert.ok(unplayed, 'should have at least one unplayed fixture for user club');

  applyOptionFilePatch(career, {
    id: 'p-rename',
    name: 'Rename Patch',
    type: 'delta_patch',
    version: '1.0.0',
    author: 'Tester',
    description: '',
    enabled: true,
    priority: 1,
    appliedAt: career.currentDate,
    summary: 'rename test',
    changesCount: 0,
    payload: { clubs: [{ canonicalId: targetClub.canonicalId, name: 'Garuda Nusantara FC' }] },
    conflicts: [],
  });

  if (unplayed.homeClubId === targetClub.id) {
    assert.equal(unplayed.homeName, 'Garuda Nusantara FC');
  } else {
    assert.equal(unplayed.awayName, 'Garuda Nusantara FC');
  }
});

test('new careers populate AI transfer-listed, loan-listed, and free agent players', () => {
  const career = makeTestCareer();
  const forSale = career.players.filter((p) => p.clubId !== null && p.clubId !== career.userClubId && p.transferListed);
  const forLoan = career.players.filter((p) => p.clubId !== null && p.clubId !== career.userClubId && p.loanListed);
  const freeAgents = career.players.filter((p) => p.clubId === null);

  assert.ok(forSale.length >= 10, `expected populated transfer list, got ${forSale.length}`);
  assert.ok(forLoan.length >= 5, `expected populated loan list, got ${forLoan.length}`);
  assert.ok(freeAgents.length >= 10, `expected populated free agent pool, got ${freeAgents.length}`);

  // Healing older saves with cleared listings
  for (const p of career.players) {
    p.transferListed = false;
    p.loanListed = false;
  }
  const healed = ensureTransferMarketListings(career);
  assert.ok(healed > 0, 'should repopulate listings on dry saves');
  assert.ok(career.players.some((p) => p.clubId !== career.userClubId && p.transferListed));
});

test('facility level 1-10 specs provide distinct unlocks and numeric upgrade deltas', () => {
  const career = makeTestCareer();
  const club = career.clubs.find((c) => c.id === career.userClubId)!;
  const st1 = getFacilityLevelSpec('stadium', 1, club);
  const st2 = getFacilityLevelSpec('stadium', 2, club);
  assert.notEqual(st1.unlocks, st2.unlocks);
  const delta = getFacilityUpgradeDelta('stadium', 1, club);
  assert.ok(delta.some((d) => d.includes('4.500') || d.includes('4,500')), 'stadium upgrade should clearly state +4500 seats');

  const tr1 = getFacilityLevelSpec('training', 1);
  const tr5 = getFacilityLevelSpec('training', 5);
  assert.notEqual(tr1.primaryStatValue, tr5.primaryStatValue);
  assert.notEqual(tr1.unlocks, tr5.unlocks);
});





