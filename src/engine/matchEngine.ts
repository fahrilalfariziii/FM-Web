import { SeededRng, clamp } from './prng';
import { buildSlotsFromFormation, calculateRoleSuitability, createStyleInstructions } from './tacticsEngine';
import type {
  Club,
  MatchEvent,
  MatchEventType,
  MatchFixture,
  MatchKeyframe,
  MatchKeyframePlayer,
  MatchPlayerRating,
  MatchReport,
  MatchTeamStats,
  PassingEdge,
  Player,
  ShotPoint,
  TacticPreset,
} from './types';

export interface SimulateMatchInput {
  fixture: MatchFixture;
  homeClub: Club;
  awayClub: Club;
  homePlayers: Player[];
  awayPlayers: Player[];
  homeTactic?: TacticPreset;
  awayTactic?: TacticPreset;
  generateKeyframes?: boolean;
  startMinute?: number;
  initialHomeScore?: number;
  initialAwayScore?: number;
  teamTalkBonusHome?: number; // -0.1 to +0.15
  teamTalkBonusAway?: number; // -0.1 to +0.15
  weatherOverride?: MatchReport['weather'];
  knockout?: boolean;
}

export interface SimulateMatchOutput {
  homeScore: number;
  awayScore: number;
  extraTime: boolean;
  homePenalties?: number;
  awayPenalties?: number;
  events: MatchEvent[];
  keyframes: MatchKeyframe[];
  report: MatchReport;
}

const REFEREES = [
  'B. Santoso', 'R. Pratama', 'H. Wijaya', 'A. Kurniawan',
  'M. Rahman', 'D. Kusuma', 'L. Ferreira', 'T. Nakamura',
];

const INJURY_TYPES = [
  { type: 'Kram Otot Betis', severity: 'minor' as const, minW: 1, maxW: 2 },
  { type: 'Cedera Hamstring Ringan', severity: 'minor' as const, minW: 2, maxW: 3 },
  { type: 'Keseleo Pergelangan Kaki', severity: 'moderate' as const, minW: 3, maxW: 5 },
  { type: 'Sobekan Otot Paha', severity: 'moderate' as const, minW: 4, maxW: 7 },
  { type: 'Cedera Ligamen Lutut', severity: 'severe' as const, minW: 8, maxW: 14 },
];

function createEmptyTeamStats(): MatchTeamStats {
  return {
    possession: 50,
    shots: 0,
    shotsOnTarget: 0,
    xg: 0,
    passes: 0,
    passesCompleted: 0,
    tackles: 0,
    interceptions: 0,
    fouls: 0,
    corners: 0,
    offsides: 0,
    saves: 0,
    yellowCards: 0,
    redCards: 0,
    bigChances: 0,
    distanceKm: 0,
  };
}

function getEffectiveLineup(players: Player[], tactic?: TacticPreset, club?: Club) {
  const map = new Map(players.map((p) => [p.id, p]));
  const baseTactic = tactic ?? {
    id: 'ai',
    clubId: club?.id ?? 'ai',
    name: 'AI Default',
    formation: club?.preferredFormation ?? '4-3-3',
    slots: buildSlotsFromFormation(
      club?.preferredFormation && club.preferredFormation !== 'custom' ? club.preferredFormation : '4-3-3',
      players
    ),
    instructions: createStyleInstructions(club?.aiManagerStyle ?? 'balanced'),
    setPieces: { penaltyTakerId: null, freeKickTakerId: null, cornerLeftTakerId: null, cornerRightTakerId: null },
    familiarity: 74,
    matchesPlayed: 0,
    wins: 0,
    goalsFor: 0,
    goalsAgainst: 0,
  };

  const starters: Array<{ player: Player; slot: TacticPreset['slots'][number]; fit: number }> = [];
  const used = new Set<string>();
  for (let i = 0; i < 11; i++) {
    const slot = baseTactic.slots[i];
    if (!slot) continue;
    let p = slot.playerId ? map.get(slot.playerId) : undefined;
    if (!p || used.has(p.id) || p.injury || p.suspendedMatches > 0) {
      p = players
        .filter((cand) => !used.has(cand.id) && !cand.injury && cand.suspendedMatches <= 0)
        .sort((a, b) => calculateRoleSuitability(b, slot.positionLabel, slot.role) - calculateRoleSuitability(a, slot.positionLabel, slot.role))[0];
    }
    if (!p) {
      p = players.find((cand) => !used.has(cand.id));
    }
    if (p) {
      used.add(p.id);
      starters.push({
        player: p,
        slot,
        fit: calculateRoleSuitability(p, slot.positionLabel, slot.role),
      });
    }
  }

  return { tactic: baseTactic, starters };
}

function teamPhaseRatings(
  starters: Array<{ player: Player; slot: TacticPreset['slots'][number]; fit: number }>,
  tactic: TacticPreset,
  isHome: boolean,
  weather: MatchReport['weather'],
  teamTalkBonus = 0
) {
  let attack = 0;
  let midfield = 0;
  let defense = 0;
  let gk = 0;
  let avgFitness = 0;
  let avgMorale = 0;

  for (const { player: p, slot, fit } of starters) {
    const fitMult = 0.8 + (fit / 100) * 0.25;
    const staminaMult = 0.78 + (p.fitness / 100) * 0.22;
    const moraleMult = 0.88 + (p.morale / 100) * 0.16;
    const m = fitMult * staminaMult * moraleMult;
    avgFitness += p.fitness;
    avgMorale += p.morale;

    const a = p.attributes;
    if (slot.positionLabel === 'GK') {
      gk += ((a.reflexes + a.handling + a.diving + a.oneOnOnes + a.commandArea) / 5) * m;
    } else if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(slot.positionLabel)) {
      defense += ((a.tackling + a.marking + a.positioning + a.heading + a.pace * 0.5) / 4.5) * m;
      midfield += ((a.passing + a.decisions) / 2) * 0.35 * m;
      if (slot.positionLabel !== 'CB') attack += ((a.crossing + a.pace) / 2) * 0.3 * m;
    } else if (['DM', 'CM', 'LM', 'RM', 'AM'].includes(slot.positionLabel)) {
      midfield += ((a.passing + a.vision + a.decisions + a.stamina + a.teamwork) / 5) * m;
      defense += ((a.tackling + a.positioning + a.workRate) / 3) * 0.55 * m;
      attack += ((a.offTheBall + a.dribbling + a.passing) / 3) * 0.65 * m;
    } else {
      attack += ((a.finishing + a.offTheBall + a.dribbling + a.pace + a.composure) / 5) * m;
      midfield += ((a.firstTouch + a.passing) / 2) * 0.3 * m;
    }
  }

  let dutyAtkMod = 1.0;
  let dutyDefMod = 1.0;
  let attackDuties = 0;
  let defendDuties = 0;
  for (const { slot } of starters) {
    if (slot.positionLabel === 'GK') continue;
    if (slot.duty === 'attack') attackDuties++;
    else if (slot.duty === 'defend') defendDuties++;
  }
  dutyAtkMod = 0.94 + clamp(attackDuties, 0, 6) * 0.025;
  dutyDefMod = 0.94 + clamp(defendDuties, 0, 6) * 0.022;

  const ins = tactic.instructions;
  const famMult = 0.9 + (tactic.familiarity / 100) * 0.15;
  const mentalityMod: Record<TacticPreset['instructions']['mentality'], [number, number]> = {
    very_defensive: [0.76, 1.24],
    defensive: [0.87, 1.14],
    balanced: [1.0, 1.0],
    positive: [1.11, 0.95],
    attacking: [1.22, 0.87],
    very_attacking: [1.34, 0.78],
  };
  const [mAtk, mDef] = mentalityMod[ins.mentality];
  const widthAtkMod = 0.96 + ins.width * 0.015 + (ins.overlapLeft ? 0.025 : 0) + (ins.overlapRight ? 0.025 : 0) + (ins.earlyCrosses ? 0.02 : 0);
  const midControlMod = (ins.buildUpFromBack ? 1.05 : 0.97) * (ins.counterPress ? 1.04 : 0.99) * (ins.underlap ? 1.02 : 1.0);
  const defShapeMod = (ins.defensiveLine <= 2 ? 1.07 : ins.defensiveLine >= 4 ? (ins.offsideTrap ? 0.98 : 0.92) : 1.0) * (ins.regroup ? 1.04 : 1.0);
  const homeAdv = isHome ? 1.06 : 0.97;
  const rainMod = weather === 'rain' ? 0.94 : weather === 'snow' ? 0.9 : 1.0;
  const talkMod = 1 + teamTalkBonus;

  return {
    attack: Math.max(8, (attack / 4.2) * famMult * mAtk * dutyAtkMod * widthAtkMod * homeAdv * rainMod * talkMod),
    midfield: Math.max(8, (midfield / 4.6) * famMult * midControlMod * homeAdv * talkMod),
    defense: Math.max(8, (defense / 4.4) * famMult * mDef * dutyDefMod * defShapeMod * homeAdv * talkMod),
    gk: Math.max(8, gk * homeAdv * talkMod),
    avgFitness: avgFitness / Math.max(1, starters.length),
    avgMorale: avgMorale / Math.max(1, starters.length),
  };
}

function buildKeyframePlayers(
  starters: Array<{ player: Player; slot: TacticPreset['slots'][number] }>,
  side: 'home' | 'away',
  ballX: number,
  ballY: number,
  inPossession: boolean,
  rng: SeededRng,
  phase: MatchKeyframe['phase']
): MatchKeyframePlayer[] {
  return starters.map(({ player, slot }) => {
    const baseTx = inPossession ? slot.inPossX : slot.outPossX;
    const baseTy = inPossession ? slot.inPossY : slot.outPossY;

    // Home attacks left -> right (0 -> 100); Away attacks right -> left (100 -> 0)
    const tx = side === 'home' ? baseTx : 100 - baseTx;
    const ty = side === 'home' ? baseTy : 100 - baseTy;

    let x = tx;
    let y = ty;

    if (slot.positionLabel !== 'GK') {
      const pullStrength = phase === 'celebration' ? 0.55 : phase === 'attack' ? 0.36 : 0.25;
      x = tx + (ballX - 50) * pullStrength + rng.float(-2.8, 2.8);
      y = ty + (ballY - 50) * 0.22 + rng.float(-2.6, 2.6);
      if (phase === 'celebration') {
        x = tx * 0.35 + ballX * 0.65 + rng.float(-5, 5);
        y = ty * 0.35 + ballY * 0.65 + rng.float(-5, 5);
      }
    } else {
      x = side === 'home' ? clamp(5 + (ballX / 100) * 9, 4, 15) : clamp(95 - ((100 - ballX) / 100) * 9, 85, 96);
      y = clamp(50 + (ballY - 50) * 0.22, 39, 61);
    }

    return {
      id: player.id,
      num: player.shirtNumber,
      x: Math.round(clamp(x, 2, 98) * 10) / 10,
      y: Math.round(clamp(y, 3, 97) * 10) / 10,
      pos: slot.positionLabel,
    };
  });
}

function pickCommentary(rng: SeededRng, type: MatchEventType, actor: string, team: string, assist?: string, extra?: string): string {
  const bank: Partial<Record<MatchEventType, string[]>> = {
    goal: [
      `GOL! ${actor} menuntaskan peluang dengan dingin untuk ${team}!`,
      `GOL INDAH! ${actor} melepaskan tembakan keras yang tak terbendung bagi ${team}!`,
      `JARING BERGETAR! ${actor} membawa ${team} bersorak lewat penyelesaian klinis${assist ? ` hasil umpan ${assist}` : ''}.`,
      `GOL! Pergerakan apik ${team} diakhiri sepakan akurat ${actor}${assist ? ` (assist: ${assist})` : ''}!`,
    ],
    penalty_scored: [
      `GOL PENALTI! ${actor} sukses mengecoh kiper untuk ${team}.`,
      `Eksekusi tenang dari titik putih oleh ${actor}! ${team} mencetak gol.`,
    ],
    penalty_missed: [
      `PENALTI GAGAL! Tembakan ${actor} berhasil ditepis kiper!`,
      `Peluang emas terbuang! Penalti ${actor} melambung tipis di atas mistar.`,
    ],
    shot_saved: [
      `Penyelamatan gemilang! Sepakan ${actor} ditepis dengan refleks cepat.`,
      `${actor} mengancam gawang lawan, tetapi kiper berhasil mengamankan bola.`,
    ],
    shot_missed: [
      `Tembakan ${actor} masih melebar di sisi tiang gawang.`,
      `${actor} mencoba peruntungan dari ${extra ?? 'area penalti'}, bola melambung tipis.`,
    ],
    shot_blocked: [
      `Sepakan ${actor} diblok bek lawan dengan tekel berani.`,
    ],
    yellow_card: [
      `Kartu kuning untuk ${actor} (${team}) akibat pelanggaran taktis.`,
      `Wasit mencabut kartu kuning untuk ${actor} setelah menghentikan serangan balik.`,
    ],
    red_card: [
      `KARTU MERAH! ${actor} (${team}) diusir keluar lapangan! Situasi berubah drastis.`,
    ],
    corner: [
      `Tendangan sudut untuk ${team}. Pemain tinggi mulai maju ke kotak penalti.`,
    ],
    offside: [
      `Bendera hakim garis terangkat! ${actor} (${team}) terjebak offside.`,
    ],
    var_review: [
      `VAR memeriksa insiden di kotak penalti... ${extra ?? 'Keputusan wasit tetap sah.'}`,
    ],
    injury: [
      `${actor} (${team}) tampak kesakitan setelah duel fisik (${extra ?? 'membutuhkan perawatan'}).`,
    ],
    foul: [
      `Pelanggaran dilakukan oleh ${actor} (${team}) di area tengah lapangan.`,
    ],
  };

  const options = bank[type];
  if (options && options.length > 0) return rng.pick(options);
  return `${team}: aksi dari ${actor}.`;
}

/**
 * Unified Match Engine — SINGLE SOURCE OF TRUTH.
 * Used identically by Instant Result, Background AI leagues, and Live 2D Canvas viewer.
 */
export function simulateMatch(input: SimulateMatchInput): SimulateMatchOutput {
  const {
    fixture,
    homeClub,
    awayClub,
    homePlayers,
    awayPlayers,
    homeTactic,
    awayTactic,
    generateKeyframes = true,
    startMinute = 0,
    initialHomeScore = 0,
    initialAwayScore = 0,
    teamTalkBonusHome = 0,
    teamTalkBonusAway = 0,
    weatherOverride,
    knockout = false,
  } = input;

  const rng = new SeededRng(fixture.seed);
  const kfRng = new SeededRng(SeededRng.combine(fixture.seed, 'keyframes'));
  const weather: MatchReport['weather'] =
    weatherOverride ??
    rng.weightedPick(
      ['sunny', 'cloudy', 'rain', 'windy', 'snow'] as const,
      [42, 30, 18, 8, 2]
    );

  const refereeName = rng.pick(REFEREES);
  const homeSetup = getEffectiveLineup(homePlayers, homeTactic, homeClub);
  const awaySetup = getEffectiveLineup(awayPlayers, awayTactic, awayClub);

  const homeRatingsInit = teamPhaseRatings(homeSetup.starters, homeSetup.tactic, true, weather, teamTalkBonusHome);
  const awayRatingsInit = teamPhaseRatings(awaySetup.starters, awaySetup.tactic, false, weather, teamTalkBonusAway);

  const homeStats = createEmptyTeamStats();
  const awayStats = createEmptyTeamStats();

  const events: MatchEvent[] = [];
  const keyframes: MatchKeyframe[] = [];
  const shotMap: ShotPoint[] = [];
  const xgTimeline: Array<{ minute: number; homeXg: number; awayXg: number }> = [{ minute: 0, homeXg: 0, awayXg: 0 }];
  const passEdgesMap = new Map<string, PassingEdge>();
  const injuriesOccurred: MatchReport['injuriesOccurred'] = [];
  const suspensionsOccurred: MatchReport['suspensionsOccurred'] = [];

  const playerStatsMap = new Map<string, MatchPlayerRating>();
  const initRatings = (list: typeof homeSetup.starters, team: 'home' | 'away') => {
    for (const { player, slot } of list) {
      const tx = team === 'home' ? slot.baseX : 100 - slot.baseX;
      const ty = team === 'home' ? slot.baseY : 100 - slot.baseY;
      playerStatsMap.set(player.id, {
        playerId: player.id,
        name: player.name,
        position: slot.positionLabel,
        team,
        minutes: 90,
        goals: 0,
        assists: 0,
        xg: 0,
        shots: 0,
        keyPasses: 0,
        passesCompleted: 0,
        tackles: 0,
        saves: 0,
        yellowCards: 0,
        redCards: 0,
        rating: 6.6,
        avgX: tx,
        avgY: ty,
        heatPoints: [{ x: tx, y: ty }],
      });
    }
  };
  initRatings(homeSetup.starters, 'home');
  initRatings(awaySetup.starters, 'away');

  let homeScore = initialHomeScore;
  let awayScore = initialAwayScore;
  let homePossTicks = 0;
  let awayPossTicks = 0;
  let homeRed = 0;
  let awayRed = 0;
  let varDecisions = 0;
  const sentOffIds = new Set<string>();

  let ballX = 50;
  let ballY = 50;
  let possession: 'home' | 'away' = 'home';

  const recordPass = (team: 'home' | 'away', from: Player, to: Player) => {
    const key = `${from.id}->${to.id}`;
    const existing = passEdgesMap.get(key);
    if (existing) {
      existing.count++;
    } else {
      passEdgesMap.set(key, {
        fromId: from.id,
        fromName: from.name,
        toId: to.id,
        toName: to.name,
        team,
        count: 1,
      });
    }
    const stat = playerStatsMap.get(from.id);
    if (stat) stat.passesCompleted++;
  };

  if (startMinute === 0) {
    events.push({
      id: `${fixture.id}-ev-kickoff`,
      minute: 1,
      second: 0,
      team: 'home',
      type: 'kickoff',
      x: 50,
      y: 50,
      isKeyHighlight: false,
      isExtendedHighlight: false,
      commentary: `Kick-off! ${homeClub.name} menjamu ${awayClub.name} di ${homeClub.stadiumName}.`,
    });
  }

  const pickOutfield = (team: 'home' | 'away', bias: 'fwd' | 'mid' | 'def' | 'any') => {
    const rawList = (team === 'home' ? homeSetup.starters : awaySetup.starters).filter(
      (s) => s.slot.positionLabel !== 'GK'
    );
    const activeList = rawList.filter((s) => !sentOffIds.has(s.player.id));
    const list = activeList.length > 0 ? activeList : rawList;
    if (list.length === 0) return (team === 'home' ? homeSetup.starters : awaySetup.starters)[0].player;
    const weights = list.map(({ slot }) => {
      if (bias === 'fwd') return ['ST', 'LW', 'RW'].includes(slot.positionLabel) ? 5 : ['AM', 'LM', 'RM'].includes(slot.positionLabel) ? 2.5 : 0.7;
      if (bias === 'mid') return ['CM', 'DM', 'AM', 'LM', 'RM'].includes(slot.positionLabel) ? 4 : 1.3;
      if (bias === 'def') return ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(slot.positionLabel) ? 4.5 : 1.1;
      return 1;
    });
    return rng.weightedPick(list, weights).player;
  };

  const getGk = (team: 'home' | 'away') => {
    const list = team === 'home' ? homeSetup.starters : awaySetup.starters;
    return list.find((s) => s.slot.positionLabel === 'GK')?.player ?? list[0].player;
  };

  const totalMinutes = 90;
  const pushKf = (minute: number, second: number, ballZ: number, phase: MatchKeyframe['phase'], eventType?: MatchEventType) => {
    if (!generateKeyframes) return;
    keyframes.push({
      minute,
      second,
      ballX: Math.round(clamp(ballX, 2, 98) * 10) / 10,
      ballY: Math.round(clamp(ballY, 3, 97) * 10) / 10,
      ballZ: Math.round(clamp(ballZ, 0, 1) * 100) / 100,
      possession,
      phase,
      home: buildKeyframePlayers(homeSetup.starters, 'home', ballX, ballY, possession === 'home', kfRng, phase),
      away: buildKeyframePlayers(awaySetup.starters, 'away', ballX, ballY, possession === 'away', kfRng, phase),
      eventType,
    });
  };

  const simulateMinute = (minute: number) => {
    const hManFactor = Math.max(0.6, 1 - homeRed * 0.14);
    const aManFactor = Math.max(0.6, 1 - awayRed * 0.14);

    // Subtle fatigue decay after 60 mins influenced by pressing intensity
    const hFatigue = minute > 60 ? 1 - ((minute - 60) / 30) * (0.04 + homeSetup.tactic.instructions.pressingIntensity * 0.012) : 1;
    const aFatigue = minute > 60 ? 1 - ((minute - 60) / 30) * (0.04 + awaySetup.tactic.instructions.pressingIntensity * 0.012) : 1;

    const hMid = homeRatingsInit.midfield * hManFactor * hFatigue;
    const aMid = awayRatingsInit.midfield * aManFactor * aFatigue;
    const homePossProb = clamp(hMid / (hMid + aMid), 0.28, 0.72);

    possession = rng.chance(homePossProb) ? 'home' : 'away';
    if (possession === 'home') homePossTicks++;
    else awayPossTicks++;

    const attTeam = possession;
    const defTeam: 'home' | 'away' = attTeam === 'home' ? 'away' : 'home';
    const attClub = attTeam === 'home' ? homeClub : awayClub;
    const defClub = defTeam === 'home' ? homeClub : awayClub;
    const attStats = attTeam === 'home' ? homeStats : awayStats;
    const defStats = defTeam === 'home' ? homeStats : awayStats;
    const attTactic = attTeam === 'home' ? homeSetup.tactic : awaySetup.tactic;
    const defTactic = defTeam === 'home' ? homeSetup.tactic : awaySetup.tactic;

    const attPow = (attTeam === 'home' ? homeRatingsInit.attack * hManFactor * hFatigue : awayRatingsInit.attack * aManFactor * aFatigue);
    const defPow = (defTeam === 'home' ? homeRatingsInit.defense * hManFactor * hFatigue : awayRatingsInit.defense * aManFactor * aFatigue);
    const gkPow = (defTeam === 'home' ? homeRatingsInit.gk : awayRatingsInit.gk);

    // Passes in this minute influenced by tempo & directness
    const passCount = rng.int(
      Math.max(2, 6 - attTactic.instructions.passingDirectness),
      Math.max(5, 11 - attTactic.instructions.passingDirectness)
    );
    attStats.passes += passCount;
    const passSuccessRate = clamp(0.72 + (attTactic.familiarity / 100) * 0.1 + (attPow - defPow) * 0.008 - (weather === 'rain' ? 0.04 : 0), 0.62, 0.93);
    attStats.passesCompleted += Math.round(passCount * passSuccessRate);

    const passer = pickOutfield(attTeam, 'mid');
    const receiver = pickOutfield(attTeam, rng.chance(0.55) ? 'fwd' : 'mid');
    if (passer.id !== receiver.id) recordPass(attTeam, passer, receiver);

    // Move ball realistically based on attacking side
    ballX = attTeam === 'home' ? rng.float(34, 82) : rng.float(18, 66);
    ballY = rng.float(15, 85);

    const pStat = playerStatsMap.get(receiver.id);
    if (pStat && pStat.heatPoints.length < 24) {
      pStat.heatPoints.push({ x: Math.round(ballX), y: Math.round(ballY) });
    }

    // Event chances scaled realistically (~24-30 shots total per match, ~2.5-3.0 goals avg)
    const timeWasteMod = attTactic.instructions.timeWasting >= 4 && minute >= 75 ? 0.8 : 1.0;
    const tempoBoost = (0.85 + attTactic.instructions.tempo * 0.06) * timeWasteMod;
    const ratio = clamp(attPow / Math.max(8, defPow), 0.6, 1.8);
    const shotChance = clamp(0.24 * ratio * tempoBoost, 0.11, 0.48);
    const foulChance = 0.18 + (defTactic.instructions.pressingIntensity >= 4 ? 0.06 : 0) + (defTactic.instructions.counterPress ? 0.02 : 0);

    let evPhase: MatchKeyframe['phase'] = 'buildup';
    let evType: MatchEventType | undefined;

    if (rng.chance(shotChance)) {
      evPhase = 'attack';
      const shooter = pickOutfield(attTeam, 'fwd');
      const assister = passer.id !== shooter.id ? passer : pickOutfield(attTeam, 'mid');
      const shooterStat = playerStatsMap.get(shooter.id);
      const assistStat = playerStatsMap.get(assister.id);
      const gk = getGk(defTeam);
      const gkStat = playerStatsMap.get(gk.id);

      // Distance from goal determines xG
      const isClose = rng.chance(0.45 + (ratio - 1) * 0.18);
      const isPenalty = rng.chance(0.025);
      ballX = attTeam === 'home' ? (isPenalty ? 88.5 : isClose ? rng.float(83, 94) : rng.float(71, 83)) : (isPenalty ? 11.5 : isClose ? rng.float(6, 17) : rng.float(17, 29));
      ballY = isPenalty ? 50 : rng.float(28, 72);

      const finishingSkill = shooter.attributes.finishing / 20;
      const composureSkill = shooter.attributes.composure / 20;
      const gkSkill = gkPow / 20;
      const baseXg = isPenalty ? 0.78 : isClose ? rng.float(0.11, 0.34) : rng.float(0.03, 0.09);
      const xg = Math.round(clamp(baseXg * (0.85 + finishingSkill * 0.3), 0.02, 0.82) * 100) / 100;

      attStats.shots++;
      attStats.xg = Math.round((attStats.xg + xg) * 100) / 100;
      if (xg >= 0.25) attStats.bigChances++;
      if (shooterStat) {
        shooterStat.shots++;
        shooterStat.xg = Math.round((shooterStat.xg + xg) * 100) / 100;
      }

      const goalProb = isPenalty
        ? clamp(0.76 + composureSkill * 0.1 - gkSkill * 0.08, 0.58, 0.9)
        : clamp(xg * (0.95 + finishingSkill * 0.28 - gkSkill * 0.24), 0.02, 0.65);

      const roll = rng.next();
      let outcome: ShotPoint['outcome'] = 'missed';

      if (roll < goalProb) {
        // Check optional VAR disallowance on close non-penalty goals
        if (fixture.varEnabled && !isPenalty && rng.chance(0.07)) {
          varDecisions++;
          events.push({
            id: `${fixture.id}-ev-${minute}-var`,
            minute,
            second: rng.int(10, 50),
            team: attTeam,
            type: 'var_review',
            playerId: shooter.id,
            playerName: shooter.name,
            x: ballX,
            y: ballY,
            isKeyHighlight: true,
            isExtendedHighlight: true,
            commentary: pickCommentary(rng, 'var_review', shooter.name, attClub.name, undefined, 'Gol dianulir karena offside tipis!'),
          });
          outcome = 'missed';
          evType = 'offside';
          attStats.offsides++;
        } else {
          outcome = 'goal';
          evType = isPenalty ? 'penalty_scored' : 'goal';
          evPhase = 'celebration';
          if (attTeam === 'home') homeScore++;
          else awayScore++;
          attStats.shotsOnTarget++;
          if (shooterStat) {
            shooterStat.goals++;
            shooterStat.rating = clamp(shooterStat.rating + 0.95, 4.5, 10);
          }
          if (!isPenalty && assistStat && assister.id !== shooter.id) {
            assistStat.assists++;
            assistStat.keyPasses++;
            assistStat.rating = clamp(assistStat.rating + 0.5, 4.5, 10);
          }
          if (gkStat) gkStat.rating = clamp(gkStat.rating - 0.35, 4.2, 10);

          events.push({
            id: `${fixture.id}-ev-${minute}-g`,
            minute,
            second: rng.int(5, 55),
            team: attTeam,
            type: evType,
            playerId: shooter.id,
            playerName: shooter.name,
            assistPlayerId: !isPenalty && assister.id !== shooter.id ? assister.id : undefined,
            assistPlayerName: !isPenalty && assister.id !== shooter.id ? assister.name : undefined,
            x: ballX,
            y: ballY,
            endX: attTeam === 'home' ? 100 : 0,
            endY: rng.float(45, 55),
            xg,
            isKeyHighlight: true,
            isExtendedHighlight: true,
            commentary: pickCommentary(rng, evType, shooter.name, attClub.name, !isPenalty ? assister.name : undefined),
          });
        }
      } else if (roll < goalProb + (isPenalty ? 0.16 : 0.34)) {
        outcome = 'saved';
        evType = isPenalty ? 'penalty_missed' : 'shot_saved';
        attStats.shotsOnTarget++;
        defStats.saves++;
        if (gkStat) {
          gkStat.saves++;
          gkStat.rating = clamp(gkStat.rating + 0.3, 4.5, 10);
        }
        if (shooterStat) shooterStat.rating = clamp(shooterStat.rating + (xg > 0.25 ? -0.15 : 0.12), 4.5, 10);
        events.push({
          id: `${fixture.id}-ev-${minute}-sv`,
          minute,
          second: rng.int(5, 55),
          team: attTeam,
          type: evType,
          playerId: shooter.id,
          playerName: shooter.name,
          x: ballX,
          y: ballY,
          xg,
          isKeyHighlight: isPenalty || xg >= 0.22,
          isExtendedHighlight: true,
          commentary: pickCommentary(rng, evType, shooter.name, attClub.name),
        });
        if (!isPenalty && rng.chance(0.45)) {
          attStats.corners++;
        }
      } else if (roll < goalProb + 0.6) {
        outcome = 'blocked';
        evType = 'shot_blocked';
        defStats.tackles++;
        const defender = pickOutfield(defTeam, 'def');
        const defStat = playerStatsMap.get(defender.id);
        if (defStat) {
          defStat.tackles++;
          defStat.rating = clamp(defStat.rating + 0.12, 4.5, 10);
        }
        events.push({
          id: `${fixture.id}-ev-${minute}-blk`,
          minute,
          second: rng.int(5, 55),
          team: attTeam,
          type: 'shot_blocked',
          playerId: shooter.id,
          playerName: shooter.name,
          x: ballX,
          y: ballY,
          xg,
          isKeyHighlight: false,
          isExtendedHighlight: false,
          commentary: pickCommentary(rng, 'shot_blocked', shooter.name, attClub.name),
        });
      } else {
        outcome = 'missed';
        evType = 'shot_missed';
        events.push({
          id: `${fixture.id}-ev-${minute}-ms`,
          minute,
          second: rng.int(5, 55),
          team: attTeam,
          type: 'shot_missed',
          playerId: shooter.id,
          playerName: shooter.name,
          x: ballX,
          y: ballY,
          xg,
          isKeyHighlight: false,
          isExtendedHighlight: xg >= 0.14,
          commentary: pickCommentary(rng, 'shot_missed', shooter.name, attClub.name, undefined, isClose ? 'dalam kotak penalti' : 'luar kotak penalti'),
        });
      }

      shotMap.push({
        x: Math.round(ballX * 10) / 10,
        y: Math.round(ballY * 10) / 10,
        xg,
        outcome,
        team: attTeam,
        minute,
        playerName: shooter.name,
      });
    } else if (rng.chance(foulChance)) {
      evPhase = 'setpiece';
      const fouler = pickOutfield(defTeam, rng.chance(0.5) ? 'mid' : 'def');
      const foulerStat = playerStatsMap.get(fouler.id);
      defStats.fouls++;

      if (rng.chance(0.18 + (fouler.hidden.dirtiness / 20) * 0.08)) {
        if (foulerStat && foulerStat.yellowCards >= 1 && rng.chance(0.28)) {
          foulerStat.redCards = 1;
          foulerStat.rating = clamp(foulerStat.rating - 1.1, 4.0, 10);
          defStats.redCards++;
          sentOffIds.add(fouler.id);
          if (defTeam === 'home') homeRed++;
          else awayRed++;
          evType = 'red_card';
          suspensionsOccurred.push({ playerId: fouler.id, playerName: fouler.name, team: defTeam, reason: 'Kartu merah' });
        } else {
          if (foulerStat) {
            foulerStat.yellowCards++;
            foulerStat.rating = clamp(foulerStat.rating - 0.15, 4.0, 10);
          }
          defStats.yellowCards++;
          evType = 'yellow_card';
        }
        events.push({
          id: `${fixture.id}-ev-${minute}-card`,
          minute,
          second: rng.int(5, 55),
          team: defTeam,
          type: evType,
          playerId: fouler.id,
          playerName: fouler.name,
          x: ballX,
          y: ballY,
          isKeyHighlight: evType === 'red_card',
          isExtendedHighlight: true,
          commentary: pickCommentary(rng, evType, fouler.name, defClub.name),
        });
      }
    } else {
      // General defensive action
      const defender = pickOutfield(defTeam, rng.chance(0.5) ? 'def' : 'mid');
      const defStat = playerStatsMap.get(defender.id);
      if (rng.chance(0.45)) {
        defStats.interceptions++;
        if (defStat) defStat.rating = clamp(defStat.rating + 0.04, 4.5, 10);
      } else {
        defStats.tackles++;
        if (defStat) {
          defStat.tackles++;
          defStat.rating = clamp(defStat.rating + 0.05, 4.5, 10);
        }
      }
      if (rng.chance(0.06)) {
        attStats.corners++;
      } else if (rng.chance(0.04)) {
        attStats.offsides++;
      }
    }

    // Small realistic injury risk
    if (rng.chance(0.0085)) {
      const hurtTeam: 'home' | 'away' = rng.chance(0.5) ? 'home' : 'away';
      const victim = pickOutfield(hurtTeam, 'any');
      const inj = rng.pick(INJURY_TYPES);
      injuriesOccurred.push({
        playerId: victim.id,
        playerName: victim.name,
        team: hurtTeam,
        type: inj.type,
        weeks: rng.int(inj.minW, inj.maxW),
      });
      events.push({
        id: `${fixture.id}-ev-${minute}-inj`,
        minute,
        second: rng.int(5, 55),
        team: hurtTeam,
        type: 'injury',
        playerId: victim.id,
        playerName: victim.name,
        x: ballX,
        y: ballY,
        isKeyHighlight: false,
        isExtendedHighlight: true,
        commentary: pickCommentary(rng, 'injury', victim.name, hurtTeam === 'home' ? homeClub.name : awayClub.name, undefined, inj.type),
      });
    }

    if (minute % 5 === 0 || evType === 'goal' || evType === 'penalty_scored') {
      xgTimeline.push({ minute, homeXg: homeStats.xg, awayXg: awayStats.xg });
    }

    if (minute === 45) {
      events.push({
        id: `${fixture.id}-ev-ht`,
        minute: 45,
        second: 0,
        team: 'home',
        type: 'halftime',
        x: 50,
        y: 50,
        isKeyHighlight: true,
        isExtendedHighlight: true,
        commentary: `Turun minum! Skor sementara ${homeClub.name} ${homeScore} - ${awayScore} ${awayClub.name}.`,
      });
    }

    pushKf(minute, 15, evType === 'goal' ? 0.55 : evType === 'shot_saved' ? 0.45 : 0.1, evPhase, evType);
    if (generateKeyframes && (evType === 'goal' || evType === 'shot_saved' || minute % 2 === 0)) {
      pushKf(minute, 45, 0.05, evPhase === 'celebration' ? 'celebration' : 'transition');
    }
  };

  for (let m = Math.max(1, startMinute + 1); m <= totalMinutes; m++) {
    simulateMinute(m);
  }

  let extraTime = false;
  let homePenalties: number | undefined;
  let awayPenalties: number | undefined;

  if (knockout && homeScore === awayScore) {
    extraTime = true;
    events.push({
      id: `${fixture.id}-ev-et`,
      minute: 90,
      second: 0,
      team: 'home',
      type: 'extratime',
      x: 50,
      y: 50,
      isKeyHighlight: true,
      isExtendedHighlight: true,
      commentary: 'Skor imbang! Pertandingan dilanjutkan ke babak perpanjangan waktu.',
    });
    for (let m = 91; m <= 120; m++) {
      if (rng.chance(0.45)) simulateMinute(m);
    }
    if (homeScore === awayScore) {
      homePenalties = 0;
      awayPenalties = 0;
      for (let k = 0; k < 5; k++) {
        if (rng.chance(0.77)) homePenalties++;
        if (rng.chance(0.77)) awayPenalties++;
      }
      while (homePenalties === awayPenalties) {
        const hs = rng.chance(0.72);
        const as = rng.chance(0.72);
        if (hs && !as) homePenalties++;
        else if (!hs && as) awayPenalties++;
      }
      events.push({
        id: `${fixture.id}-ev-so`,
        minute: 120,
        second: 0,
        team: homePenalties > awayPenalties ? 'home' : 'away',
        type: 'shootout',
        x: 50,
        y: 50,
        isKeyHighlight: true,
        isExtendedHighlight: true,
        commentary: `Adu penalti berakhir ${homePenalties} - ${awayPenalties} untuk ${homePenalties > awayPenalties ? homeClub.name : awayClub.name}!`,
      });
    }
  }

  events.push({
    id: `${fixture.id}-ev-ft`,
    minute: extraTime ? 120 : 90,
    second: 0,
    team: homeScore > awayScore ? 'home' : awayScore > homeScore ? 'away' : 'home',
    type: 'fulltime',
    x: 50,
    y: 50,
    isKeyHighlight: true,
    isExtendedHighlight: true,
    commentary: `Peluit panjang berbunyi! Hasil akhir ${homeClub.name} ${homeScore} - ${awayScore} ${awayClub.name}.`,
  });

  const totalPoss = Math.max(1, homePossTicks + awayPossTicks);
  homeStats.possession = Math.round((homePossTicks / totalPoss) * 100);
  awayStats.possession = 100 - homeStats.possession;
  homeStats.distanceKm = Math.round((102 + homeSetup.tactic.instructions.pressingIntensity * 3.2 + rng.float(-2, 3)) * 10) / 10;
  awayStats.distanceKm = Math.round((100 + awaySetup.tactic.instructions.pressingIntensity * 3.2 + rng.float(-2, 3)) * 10) / 10;

  // Apply clean sheet / result rating bonuses
  const allRatings = Array.from(playerStatsMap.values()).map((r) => {
    let delta = 0;
    if (r.team === 'home') {
      delta = homeScore > awayScore ? 0.3 : homeScore < awayScore ? -0.25 : 0;
      if (awayScore === 0 && ['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB'].includes(r.position)) delta += 0.45;
    } else {
      delta = awayScore > homeScore ? 0.3 : awayScore < homeScore ? -0.25 : 0;
      if (homeScore === 0 && ['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB'].includes(r.position)) delta += 0.45;
    }
    const finalRating = Math.round(clamp(r.rating + delta, 4.5, 10.0) * 10) / 10;
    return { ...r, rating: finalRating };
  });

  const motm = allRatings.slice().sort((a, b) => b.rating - a.rating)[0];
  const fillRatio = clamp(
    0.58 +
      (homeClub.supporterMood / 100) * 0.25 +
      (fixture.isDerby ? 0.16 : 0) -
      Math.max(0, (homeClub.ticketPrice - 28) * 0.006) -
      (weather === 'rain' ? 0.06 : 0),
    0.25,
    1.0
  );
  const attendance = Math.round(homeClub.stadiumCapacity * fillRatio);

  const tacticalSummary =
    homeStats.possession >= 56
      ? `${homeClub.name} mendominasi penguasaan bola (${homeStats.possession}%) dengan xG ${homeStats.xg.toFixed(2)}.`
      : awayStats.possession >= 56
      ? `${awayClub.name} mengontrol tempo (${awayStats.possession}%) sementara ${homeClub.name} mengandalkan transisi cepat.`
      : `Laga berlangsung sengit dan seimbang. ${homeClub.name} mencatat ${homeStats.shots} tembakan (xG ${homeStats.xg.toFixed(2)}) berbanding ${awayStats.shots} (xG ${awayStats.xg.toFixed(2)}).`;

  const report: MatchReport = {
    homeStats,
    awayStats,
    playerRatings: allRatings,
    shotMap,
    passingNetwork: Array.from(passEdgesMap.values()).filter((e) => e.count >= 2),
    xgTimeline,
    motmPlayerId: motm?.playerId ?? '',
    motmName: motm?.name ?? '',
    attendance,
    weather,
    pitchCondition: homeClub.pitchCondition,
    refereeName,
    varDecisions,
    tacticalSummary,
    injuriesOccurred,
    suspensionsOccurred,
  };

  return {
    homeScore,
    awayScore,
    extraTime,
    homePenalties,
    awayPenalties,
    events,
    keyframes,
    report,
  };
}
