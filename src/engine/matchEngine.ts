import { SeededRng, clamp } from './prng';
import { buildSlotsFromFormation, calculateRoleSuitability, createStyleInstructions } from './tacticsEngine';
import type {
  Club,
  LineupSlot,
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
  PositionCode,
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
  teamTalkBonusHome?: number;
  teamTalkBonusAway?: number;
  weatherOverride?: MatchReport['weather'];
  knockout?: boolean;
  manualSubstitutions?: Array<{
    side: 'home' | 'away';
    minute: number;
    outPlayerId: string;
    inPlayerId: string;
  }>;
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

const SHOT_TYPES: ReadonlySet<MatchEventType> = new Set([
  'goal', 'penalty_scored', 'penalty_missed', 'shot_saved', 'shot_blocked', 'shot_missed',
]);
const ON_TARGET_TYPES: ReadonlySet<MatchEventType> = new Set([
  'goal', 'penalty_scored', 'shot_saved', 'penalty_missed',
]);
const PASS_TYPES: ReadonlySet<MatchEventType> = new Set(['pass', 'through_ball', 'cross']);
const DEF_GROUP: ReadonlySet<PositionCode> = new Set(['CB', 'LB', 'RB', 'LWB', 'RWB']);
const MID_GROUP: ReadonlySet<PositionCode> = new Set(['DM', 'CM', 'LM', 'RM', 'AM']);
const ATT_GROUP: ReadonlySet<PositionCode> = new Set(['ST', 'LW', 'RW']);

export function createEmptyTeamStats(): MatchTeamStats {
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

/**
 * Derives team statistics purely from the match event log.
 * Possession is supplied separately (derived from possession ticks / timeline).
 */
export function computeTeamStatsFromEvents(
  events: readonly MatchEvent[],
  side: 'home' | 'away',
  possession = 50
): MatchTeamStats {
  const stats = createEmptyTeamStats();
  stats.possession = possession;
  let xgTotal = 0;
  let actionCount = 0;
  const opp = side === 'home' ? 'away' : 'home';

  for (const e of events) {
    if (e.team === side) {
      if (SHOT_TYPES.has(e.type)) {
        stats.shots++;
        const xg = e.xg ?? 0;
        xgTotal += xg;
        if (xg >= 0.25) stats.bigChances++;
      }
      if (ON_TARGET_TYPES.has(e.type)) stats.shotsOnTarget++;
      if (PASS_TYPES.has(e.type)) {
        stats.passes++;
        if (e.success) stats.passesCompleted++;
      }
      if (e.type === 'tackle' && e.success !== false) stats.tackles++;
      if (e.type === 'interception') stats.interceptions++;
      if (e.type === 'foul') stats.fouls++;
      if (e.type === 'corner') stats.corners++;
      if (e.type === 'offside') stats.offsides++;
      if (e.type === 'yellow_card') stats.yellowCards++;
      if (e.type === 'red_card') stats.redCards++;
      if (
        PASS_TYPES.has(e.type) || e.type === 'dribble' || e.type === 'tackle' ||
        e.type === 'interception' || e.type === 'clearance' || SHOT_TYPES.has(e.type) ||
        e.type === 'duel'
      ) {
        actionCount++;
      }
    } else if (e.team === opp) {
      if (e.type === 'shot_saved' || e.type === 'penalty_missed') stats.saves++;
    }
  }
  stats.xg = Math.round(xgTotal * 100) / 100;
  stats.distanceKm = Math.round(clamp(97 + actionCount * 0.04, 92, 126) * 10) / 10;
  return stats;
}

interface LineupEntry {
  player: Player;
  slot: LineupSlot;
  fit: number;
}

function getEffectiveLineup(players: Player[], tactic?: TacticPreset, club?: Club) {
  const map = new Map(players.map((p) => [p.id, p]));
  const baseTactic: TacticPreset = tactic ?? {
    id: 'ai',
    clubId: club?.id ?? 'ai',
    name: 'AI Default',
    formation: club?.preferredFormation && club.preferredFormation !== 'custom' ? club.preferredFormation : '4-3-3',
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

  const starters: LineupEntry[] = [];
  const used = new Set<string>();
  const available = players.filter((p) => !p.injury && p.suspendedMatches <= 0);

  for (let i = 0; i < 11; i++) {
    const fallbackSlots = baseTactic.slots.length > i ? baseTactic.slots : buildSlotsFromFormation('4-3-3', players);
    const slot = fallbackSlots[i];
    if (!slot) continue;
    let p = slot.playerId ? map.get(slot.playerId) : undefined;
    if (!p || used.has(p.id) || p.injury || p.suspendedMatches > 0) {
      p = available
        .filter((cand) => !used.has(cand.id))
        .sort(
          (a, b) =>
            calculateRoleSuitability(b, slot.positionLabel, slot.role) -
            calculateRoleSuitability(a, slot.positionLabel, slot.role)
        )[0];
    }
    if (!p) p = players.find((cand) => !used.has(cand.id));
    if (p) {
      used.add(p.id);
      starters.push({ player: p, slot, fit: calculateRoleSuitability(p, slot.positionLabel, slot.role) });
    }
  }

  const benchPlayers = baseTactic.slots
    .slice(11)
    .map((s) => (s.playerId ? map.get(s.playerId) : undefined))
    .filter((p): p is Player => !!p && !used.has(p.id) && !p.injury && p.suspendedMatches <= 0);
  const benchIds = new Set(benchPlayers.map((p) => p.id));
  const extraBench = players
    .filter((p) => !used.has(p.id) && !benchIds.has(p.id) && !p.injury && p.suspendedMatches <= 0)
    .sort((a, b) => b.currentAbility - a.currentAbility);
  const bench = [...benchPlayers, ...extraBench].slice(0, 7);

  return { tactic: baseTactic, starters, bench };
}

interface SlotState {
  player: Player;
  slot: LineupSlot;
  fit: number;
  onPitch: boolean;
  sentOff: boolean;
  started: boolean;
}

interface BenchEntry {
  player: Player;
  position: PositionCode;
  fit: number;
}

interface TeamState {
  side: 'home' | 'away';
  club: Club;
  tactic: TacticPreset;
  slots: SlotState[];
  bench: BenchEntry[];
  subsUsed: number;
  redCards: number;
  talkBonus: number;
}

interface Appearance {
  player: Player;
  team: 'home' | 'away';
  position: PositionCode;
  slot: LineupSlot;
  minutes: number;
  started: boolean;
}

interface KfPlayerSnap {
  id: string;
  num: number;
  pos: PositionCode;
  x: number;
  y: number;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
}

interface KfSnapshot {
  minute: number;
  second: number;
  ballX: number;
  ballY: number;
  ballZ: number;
  possession: 'home' | 'away';
  phase: MatchKeyframe['phase'];
  eventType?: MatchEventType;
  actorId?: string;
  targetId?: string;
  home: KfPlayerSnap[];
  away: KfPlayerSnap[];
}

function createTeamState(
  side: 'home' | 'away',
  club: Club,
  players: Player[],
  tactic: TacticPreset | undefined,
  talkBonus: number
): TeamState {
  const lineup = getEffectiveLineup(players, tactic, club);
  const slots: SlotState[] = lineup.starters.map(({ player, slot, fit }) => ({
    player,
    slot,
    fit,
    onPitch: true,
    sentOff: false,
    started: true,
  }));
  const bench: BenchEntry[] = lineup.bench.map((p) => ({
    player: p,
    position: p.primaryPosition,
    fit: 70,
  }));
  return {
    side,
    club,
    tactic: lineup.tactic,
    slots,
    bench,
    subsUsed: 0,
    redCards: 0,
    talkBonus,
  };
}

function activeSlots(team: TeamState): SlotState[] {
  return team.slots.filter((s) => s.onPitch && !s.sentOff);
}

function getActiveGK(team: TeamState): SlotState | undefined {
  const active = activeSlots(team);
  return active.find((s) => s.slot.positionLabel === 'GK') ?? active[0] ?? team.slots[0];
}

function pickActive(
  team: TeamState,
  bias: 'gk' | 'def' | 'mid' | 'fwd' | 'any',
  rng: SeededRng,
  excludeId?: string
): SlotState | undefined {
  let list = activeSlots(team);
  if (bias === 'gk') {
    const gk = list.find((s) => s.slot.positionLabel === 'GK');
    if (gk) return gk;
  }
  if (bias !== 'any' && bias !== 'gk') {
    list = list.filter((s) => s.slot.positionLabel !== 'GK');
  }
  if (excludeId) {
    const filtered = list.filter((s) => s.player.id !== excludeId);
    if (filtered.length > 0) list = filtered;
  }
  if (list.length === 0) return activeSlots(team)[0] ?? team.slots[0];
  const weights = list.map(({ slot }) => {
    const pos = slot.positionLabel;
    if (bias === 'fwd') return ATT_GROUP.has(pos) ? 6 : pos === 'AM' || pos === 'LM' || pos === 'RM' ? 3 : 0.6;
    if (bias === 'mid') return MID_GROUP.has(pos) ? 4.5 : ATT_GROUP.has(pos) ? 1.6 : DEF_GROUP.has(pos) ? 1.2 : 0.2;
    if (bias === 'def') return DEF_GROUP.has(pos) ? 5 : MID_GROUP.has(pos) ? 1.6 : 0.4;
    return pos === 'GK' ? 0.05 : 1;
  });
  return rng.weightedPick(list, weights);
}

function playerCondition(player: Player, elapsed: number, tactic: TacticPreset): number {
  const ins = tactic.instructions;
  const staminaScale = clamp(1.35 - player.attributes.stamina / 45, 0.45, 1.25);
  const drainRate = (0.00042 + ins.pressingIntensity * 0.00009 + ins.tempo * 0.00005) * staminaScale;
  const base = clamp(player.fitness / 100, 0.4, 1.05);
  return clamp(base * (1 - elapsed * drainRate), 0.45, 1.05);
}

function computeTeamPower(
  team: TeamState,
  elapsed: number,
  isHome: boolean,
  weather: MatchReport['weather'],
  pitchCondition: number
) {
  let attack = 0;
  let midfield = 0;
  let defense = 0;
  let gkRaw = 0;
  let condSum = 0;
  let activeCount = 0;
  const ins = team.tactic.instructions;

  for (const s of activeSlots(team)) {
    const p = s.player;
    const a = p.attributes;
    const cond = playerCondition(p, elapsed, team.tactic);
    const fitMult = 0.82 + (s.fit / 100) * 0.22;
    const moraleMult = 0.9 + (p.morale / 100) * 0.14;
    const m = fitMult * cond * moraleMult;
    condSum += cond;
    activeCount++;

    const pos = s.slot.positionLabel;
    if (pos === 'GK') {
      gkRaw += ((a.reflexes + a.handling + a.diving + a.oneOnOnes + a.commandArea) / 5) * m;
    } else if (DEF_GROUP.has(pos)) {
      defense += ((a.tackling + a.marking + a.positioning + a.heading + a.pace * 0.5) / 4.5) * m;
      midfield += ((a.passing + a.decisions) / 2) * 0.35 * m;
      if (pos !== 'CB') attack += ((a.crossing + a.pace) / 2) * 0.3 * m;
    } else if (MID_GROUP.has(pos)) {
      midfield += ((a.passing + a.vision + a.decisions + a.stamina + a.teamwork) / 5) * m;
      defense += ((a.tackling + a.positioning + a.workRate) / 3) * 0.55 * m;
      attack += ((a.offTheBall + a.dribbling + a.passing) / 3) * 0.65 * m;
    } else {
      attack += ((a.finishing + a.offTheBall + a.dribbling + a.pace + a.composure) / 5) * m;
      midfield += ((a.firstTouch + a.passing) / 2) * 0.3 * m;
    }
  }

  let attackDuties = 0;
  let defendDuties = 0;
  for (const { slot } of activeSlots(team)) {
    if (slot.positionLabel === 'GK') continue;
    if (slot.duty === 'attack') attackDuties++;
    else if (slot.duty === 'defend') defendDuties++;
  }
  const dutyAtkMod = 0.94 + clamp(attackDuties, 0, 6) * 0.025;
  const dutyDefMod = 0.94 + clamp(defendDuties, 0, 6) * 0.022;

  const famMult = 0.9 + (team.tactic.familiarity / 100) * 0.15;
  const mentalityMod: Record<TacticPreset['instructions']['mentality'], [number, number]> = {
    very_defensive: [0.76, 1.24],
    defensive: [0.87, 1.14],
    balanced: [1.0, 1.0],
    positive: [1.11, 0.95],
    attacking: [1.22, 0.87],
    very_attacking: [1.34, 0.78],
  };
  const [mAtk, mDef] = mentalityMod[ins.mentality];
  const widthAtkMod =
    0.96 + ins.width * 0.015 + (ins.overlapLeft ? 0.025 : 0) + (ins.overlapRight ? 0.025 : 0) +
    (ins.underlap ? 0.012 : 0) + (ins.earlyCrosses ? 0.02 : 0) + (ins.passingDirectness - 3) * 0.012;
  const midControlMod =
    (ins.buildUpFromBack ? 1.05 : 0.97) * (ins.counterPress ? 1.04 : 0.99) * (ins.underlap ? 1.02 : 1) +
    (ins.style === 'possession' ? 0.06 : 0);
  const defShapeMod =
    (ins.defensiveLine <= 2 ? 1.07 : ins.defensiveLine >= 4 ? (ins.offsideTrap ? 0.98 : 0.92) : 1.0) *
    (ins.regroup ? 1.04 : 1.0) * (1 - (ins.pressingIntensity - 3) * 0.012);
  const homeAdv = isHome ? 1.06 : 0.97;
  const weatherAtk = weather === 'rain' ? 0.94 : weather === 'snow' ? 0.9 : weather === 'windy' ? 0.97 : 1.0;
  const weatherDef = weather === 'rain' ? 0.96 : weather === 'snow' ? 0.93 : 1.0;
  const pitchMod = clamp(0.9 + (pitchCondition / 100) * 0.12, 0.9, 1.02);
  const talkMod = 1 + team.talkBonus;
  const redMod = 1 - team.redCards * 0.05;

  return {
    attack: Math.max(6, (attack / 4.2) * famMult * mAtk * dutyAtkMod * widthAtkMod * homeAdv * weatherAtk * pitchMod * talkMod * redMod),
    midfield: Math.max(6, (midfield / 4.6) * famMult * midControlMod * homeAdv * pitchMod * talkMod * redMod),
    defense: Math.max(6, (defense / 4.4) * famMult * mDef * dutyDefMod * defShapeMod * homeAdv * weatherDef * pitchMod * talkMod * redMod),
    gk: Math.max(6, gkRaw * homeAdv * weatherDef * talkMod),
    avgCondition: activeCount > 0 ? condSum / activeCount : 0.8,
  };
}

function pickCommentary(
  rng: SeededRng,
  type: MatchEventType,
  actor: string,
  team: string,
  extra?: string
): string {
  const banks: Partial<Record<MatchEventType, string[]>> = {
    goal: [
      `GOL! ${actor} menuntaskan peluang dengan dingin untuk ${team}!`,
      `GOL INDAH! ${actor} melepaskan tembakan keras yang tak terbendung bagi ${team}!`,
      `JARING BERGETAR! ${actor} membawa ${team} bersorak lewat penyelesaian klinis${extra ? ` hasil umpan ${extra}` : ''}.`,
      `GOL! Pergerakan apik ${team} diakhiri sepakan akurat ${actor}${extra ? ` (assist: ${extra})` : ''}!`,
    ],
    penalty_scored: [
      `GOL PENALTI! ${actor} sukses mengecoh kiper untuk ${team}.`,
      `Eksekusi tenang dari titik putih oleh ${actor}! ${team} mencetak gol.`,
    ],
    penalty_missed: [
      `PENALTI GAGAL! Tembakan ${actor} berhasil ditepis kiper!`,
      `Peluang emas terbuang! Penalti ${actor} diamankan kiper lawan.`,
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
      `Tembakan ${actor} terhenti di badan pemain bertahan ${team}.`,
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
    free_kick: [
      `Tendangan bebas untuk ${team} di area berbahaya.`,
    ],
    throw_in: [`Lemparan ke dalam untuk ${team}.`],
    goal_kick: [`Tendangan gawang untuk ${team}.`],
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
    advantage: [`Wasit memberi keuntungan bermain setelah pelanggaran ${actor} (${team}).`],
    substitution: [` pergantian ${team}: ${actor} masuk${extra ? ` menggantikan ${extra}` : ''}.`],
    pass: [`${actor} (${team}) mengalirkan bola.`],
    through_ball: [`${actor} (${team}) melepas umpan terobosan.`],
    cross: [`${actor} (${team}) mengirim umpan silang ke kotak penalti.`],
    dribble: [`${actor} (${team}) menggiring bola melewati lawan.`],
    tackle: [`${actor} (${team}) merebut bola dengan tekel bersih.`],
    interception: [`${actor} (${team}) memotong umpan lawan.`],
    clearance: [`${actor} (${team}) menyapu bola jauh dari area bahaya.`],
    duel: [`${actor} (${team}) memenangkan duel udara.`],
    rebound: [`Bola rebound jatuh di depan ${actor} (${team})!`],
    stoppage_time: [`Tambahan waktu: +${extra ?? '2'} menit.`],
  };
  if (type === 'kickoff') return `Kick-off! ${extra ?? team}.`;
  if (type === 'halftime') return `Turun minum! Skor sementara ${extra ?? ''}.`;
  if (type === 'fulltime') return `Peluit panjang berbunyi! Hasil akhir ${extra ?? ''}.`;
  if (type === 'extratime') return 'Skor imbang! Pertandingan dilanjutkan ke babak perpanjangan waktu.';
  if (type === 'shootout') return extra ?? 'Adu penalti!';
  if (type === 'own_goal') return `GOL BUNUH DIRI! ${actor} (${team}) mencetak gol ke gawang sendiri.`;
  if (type === 'substitution') return extra ?? `${team}: pergantian pemain.`;
  const options = banks[type];
  if (options && options.length > 0) return rng.pick(options);
  return `${team}: aksi dari ${actor}.`;
}

const PHASE_PULL: Record<MatchKeyframe['phase'], number> = {
  buildup: 0.28,
  attack: 0.38,
  transition: 0.22,
  setpiece: 0.4,
  defense: 0.18,
  celebration: 0.58,
};

function buildKeyframePlayers(
  snapPlayers: KfPlayerSnap[],
  side: 'home' | 'away',
  snap: KfSnapshot,
  kfRng: SeededRng,
  tactic?: TacticPreset
): MatchKeyframePlayer[] {
  const ins = tactic?.instructions;
  const widthMod = ins ? 0.92 + ins.width * 0.035 : 1;
  const pull = PHASE_PULL[snap.phase] ?? 0.28;
  const inPoss = snap.possession === side;
  const ballX = snap.ballX;
  const ballY = snap.ballY;

  return snapPlayers.map((sp) => {
    const ownX = inPoss ? sp.inX : sp.outX;
    const ownY = inPoss ? sp.inY : sp.outY;
    let tx = side === 'home' ? ownX : 100 - ownX;
    let ty = side === 'home' ? ownY : 100 - ownY;

    if (sp.pos !== 'GK') {
      const isDef = DEF_GROUP.has(sp.pos);
      const isAtt = ATT_GROUP.has(sp.pos);
      if (MID_GROUP.has(sp.pos) || isAtt) {
        ty = 50 + (ty - 50) * widthMod;
      }
      let x = tx;
      let y = ty;

      if (ins) {
        if (inPoss) {
          const mentShift = (ins.mentality === 'attacking' || ins.mentality === 'very_attacking') ? 3 : ins.mentality === 'positive' ? 1.5 : 0;
          if (isDef) x += (ins.buildUpFromBack ? -4 : 0) + mentShift * 0.5;
          if (isAtt) x += mentShift + (ins.earlyCrosses ? 2 : 0);
          if (ins.overlapLeft || ins.overlapRight) {
            if ((sp.pos === 'LB' || sp.pos === 'LWB' || sp.pos === 'LM') && sp.y < 35 && ins.overlapLeft) x += 12;
            if ((sp.pos === 'RB' || sp.pos === 'RWB' || sp.pos === 'RM') && sp.y > 65 && ins.overlapRight) x += 12;
          }
          if (ins.underlap && (sp.pos === 'CM' || sp.pos === 'AM')) x += 4;
        } else {
          const lineShift = (ins.defensiveLine - 3) * 3.2;
          if (isDef || MID_GROUP.has(sp.pos)) x += lineShift;
          if (DEF_GROUP.has(sp.pos)) {
            const lineX = 25 + (ins.defensiveLine - 3) * 4;
            x = x * 0.55 + lineX * 0.45;
          }
          if (ins.pressingIntensity >= 4 && (isAtt || sp.pos === 'AM')) x += 4;
          if (ins.regroup) y = 50 + (y - 50) * 0.82;
        }
      }

      x += (ballX - 50) * pull;
      y += (ballY - 50) * 0.24;
      if (snap.actorId === sp.id) {
        x = x * 0.25 + ballX * 0.75;
        y = y * 0.25 + ballY * 0.75;
      } else if (snap.targetId === sp.id) {
        x = x * 0.55 + ballX * 0.45;
        y = y * 0.55 + ballY * 0.45;
      }
      if (snap.phase === 'celebration') {
        x = x * 0.35 + ballX * 0.65 + kfRng.float(-4, 4);
        y = y * 0.35 + ballY * 0.65 + kfRng.float(-4, 4);
      } else {
        x += kfRng.float(-2.4, 2.4);
        y += kfRng.float(-2.2, 2.2);
      }
      return {
        id: sp.id,
        num: sp.num,
        x: Math.round(clamp(x, 3, 97) * 10) / 10,
        y: Math.round(clamp(y, 4, 96) * 10) / 10,
        pos: sp.pos,
      };
    }

    const gkX = Math.round(clamp(side === 'home' ? 5 + (ballX / 100) * 9 : 95 - ((100 - ballX) / 100) * 9, 4, 96) * 10) / 10;
    const gkY = Math.round(clamp(50 + (ballY - 50) * 0.22, 40, 60) * 10) / 10;
    return { id: sp.id, num: sp.num, x: gkX, y: gkY, pos: sp.pos };
  });
}

function buildKeyframes(
  snapshots: KfSnapshot[],
  kfRng: SeededRng,
  homeTactic?: TacticPreset,
  awayTactic?: TacticPreset
): MatchKeyframe[] {
  return snapshots.map((snap) => ({
    minute: snap.minute,
    second: snap.second,
    ballX: Math.round(clamp(snap.ballX, 2, 98) * 10) / 10,
    ballY: Math.round(clamp(snap.ballY, 3, 97) * 10) / 10,
    ballZ: Math.round(clamp(snap.ballZ, 0, 1) * 100) / 100,
    possession: snap.possession,
    phase: snap.phase,
    home: buildKeyframePlayers(snap.home, 'home', snap, kfRng, homeTactic),
    away: buildKeyframePlayers(snap.away, 'away', snap, kfRng, awayTactic),
    eventType: snap.eventType,
    actorId: snap.actorId,
    targetId: snap.targetId,
  }));
}

/**
 * Unified Match Engine — SINGLE SOURCE OF TRUTH.
 * Instant Result, AI background leagues, and the 2D Live viewer all call this.
 * All stats / reports are derived from the event log; keyframes only decorate it.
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
    manualSubstitutions = [],
  } = input;

  const rng = new SeededRng(fixture.seed);
  const kfRng = new SeededRng(SeededRng.combine(fixture.seed, 'keyframes'));
  const weather: MatchReport['weather'] =
    weatherOverride ??
    rng.weightedPick(['sunny', 'cloudy', 'rain', 'windy', 'snow'] as const, [42, 30, 18, 8, 2]);
  const refereeName = rng.pick(REFEREES);
  const pitchCondition = clamp(homeClub.pitchCondition ?? 75, 0, 100);

  const home = createTeamState('home', homeClub, homePlayers, homeTactic, teamTalkBonusHome);
  const away = createTeamState('away', awayClub, awayPlayers, awayTactic, teamTalkBonusAway);
  const teamOf = (side: 'home' | 'away') => (side === 'home' ? home : away);
  const otherSide = (side: 'home' | 'away') => (side === 'home' ? 'away' : 'home');
  const teamName = (side: 'home' | 'away') => (side === 'home' ? homeClub.name : awayClub.name);

  const events: MatchEvent[] = [];
  const snapshots: KfSnapshot[] = [];
  const shotMap: ShotPoint[] = [];
  const injuriesOccurred: MatchReport['injuriesOccurred'] = [];
  const suspensionsOccurred: MatchReport['suspensionsOccurred'] = [];
  const appearances = new Map<string, Appearance>();
  const cardCounts = new Map<string, { y: number; r: number }>();

  const registerAppearance = (team: TeamState, s: SlotState, started: boolean) => {
    if (appearances.has(s.player.id)) return;
    appearances.set(s.player.id, {
      player: s.player,
      team: team.side,
      position: s.slot.positionLabel,
      slot: s.slot,
      minutes: 0,
      started,
    });
  };
  for (const s of home.slots) if (s.onPitch) registerAppearance(home, s, true);
  for (const s of away.slots) if (s.onPitch) registerAppearance(away, s, true);

  let homeScore = initialHomeScore;
  let awayScore = initialAwayScore;
  let extraTime = false;
  let homePenalties: number | undefined;
  let awayPenalties: number | undefined;
  let possession: 'home' | 'away' = 'home';
  let ball = { x: 50, y: 50, z: 0 };
  let elapsed = startMinute;
  let curMinute = Math.max(1, startMinute + 1);
  let curSecond = 0;
  let secStep = 0;
  const homeTicks = new Array<number>(26).fill(0);
  const awayTicks = new Array<number>(26).fill(0);
  let possessionBucket = 0;

  const round1 = (v: number) => Math.round(v * 10) / 10;
  const round2 = (v: number) => Math.round(v * 100) / 100;
  const isNotableKf = (type: MatchEventType) =>
    type === 'goal' || type === 'penalty_scored' || type === 'penalty_missed' ||
    type === 'shot_saved' || type === 'shot_blocked' || type === 'shot_missed' ||
    type === 'corner' || type === 'free_kick' || type === 'yellow_card' || type === 'red_card' ||
    type === 'var_review' || type === 'injury' || type === 'substitution' || type === 'offside' ||
    type === 'rebound' || type === 'kickoff' || type === 'halftime' || type === 'fulltime' ||
    type === 'extratime' || type === 'shootout' || type === 'stoppage_time' || type === 'clearance';

  const snapshotTeam = (team: TeamState): KfPlayerSnap[] =>
    activeSlots(team).map((s) => ({
      id: s.player.id,
      num: s.player.shirtNumber,
      pos: s.slot.positionLabel,
      x: s.slot.baseX,
      y: s.slot.baseY,
      inX: s.slot.inPossX,
      inY: s.slot.inPossY,
      outX: s.slot.outPossX,
      outY: s.slot.outPossY,
    }));

  const takeSnap = (
    minute: number,
    second: number,
    phase: MatchKeyframe['phase'],
    opts: {
      ballX?: number;
      ballY?: number;
      ballZ?: number;
      possession?: 'home' | 'away';
      eventType?: MatchEventType;
      actorId?: string;
      targetId?: string;
    } = {}
  ) => {
    if (!generateKeyframes) return;
    snapshots.push({
      minute,
      second,
      ballX: opts.ballX ?? ball.x,
      ballY: opts.ballY ?? ball.y,
      ballZ: opts.ballZ ?? ball.z,
      possession: opts.possession ?? possession,
      phase,
      eventType: opts.eventType,
      actorId: opts.actorId,
      targetId: opts.targetId,
      home: snapshotTeam(home),
      away: snapshotTeam(away),
    });
  };

  type LogOpts = Omit<Partial<MatchEvent>, 'id' | 'minute' | 'second' | 'team' | 'type' | 'commentary'> & {
    actorName?: string;
    commentary?: string;
    commentaryExtra?: string;
  };

  const logEvent = (team: 'home' | 'away', type: MatchEventType, opts: LogOpts = {}): MatchEvent => {
    const { actorName, commentary, commentaryExtra, ...rest } = opts;
    secStep++;
    const actor = actorName ?? rest.playerName ?? 'Pemain';
    const ev: MatchEvent = {
      id: `${fixture.id}-ev-${events.length}`,
      minute: curMinute,
      second: curSecond + secStep * 5,
      team,
      type,
      x: round1(rest.x ?? ball.x),
      y: round1(rest.y ?? ball.y),
      isKeyHighlight: false,
      isExtendedHighlight: false,
      ...rest,
      commentary: commentary ?? pickCommentary(rng, type, actor, teamName(team), commentaryExtra),
    };
    events.push(ev);
    if (isNotableKf(type)) {
      const phase: MatchKeyframe['phase'] =
        type === 'goal' || type === 'penalty_scored' ? 'celebration' :
        type === 'shot_saved' || type === 'shot_missed' || type === 'shot_blocked' || type === 'rebound' ? 'attack' :
        type === 'corner' || type === 'free_kick' ? 'setpiece' :
        type === 'kickoff' || type === 'halftime' || type === 'fulltime' || type === 'stoppage_time' ? 'buildup' :
        type === 'yellow_card' || type === 'red_card' || type === 'var_review' ? 'transition' :
        'buildup';
      takeSnap(ev.minute, ev.second, phase, {
        ballX: ev.x,
        ballY: ev.y,
        eventType: ev.type,
        actorId: ev.playerId,
        targetId: ev.targetPlayerId ?? ev.assistPlayerId,
      });
    }
    return ev;
  };

  const applyCard = (team: TeamState, slot: SlotState, straightRed: boolean) => {
    const key = slot.player.id;
    const cc = cardCounts.get(key) ?? { y: 0, r: 0 };
    const isRed = straightRed || (cc.y >= 1 && rng.chance(0.32));
    if (isRed) {
      cc.r++;
      cardCounts.set(key, cc);
      if (!slot.sentOff) {
        slot.onPitch = false;
        slot.sentOff = true;
        team.redCards++;
        suspensionsOccurred.push({
          playerId: slot.player.id,
          playerName: slot.player.name,
          team: team.side,
          reason: cc.y >= 1 ? 'Kartu merah (akumulasi kuning)' : 'Kartu merah',
        });
        logEvent(team.side, 'red_card', {
          playerId: slot.player.id,
          playerName: slot.player.name,
          isKeyHighlight: true,
          isExtendedHighlight: true,
        });
      }
    } else {
      cc.y++;
      cardCounts.set(key, cc);
      logEvent(team.side, 'yellow_card', {
        playerId: slot.player.id,
        playerName: slot.player.name,
        isKeyHighlight: false,
        isExtendedHighlight: true,
      });
    }
  };

  const maybeDiscipline = (team: TeamState, fouler: SlotState) => {
    const ins = team.tactic.instructions;
    const agg = 0.16 + (fouler.player.hidden?.dirtiness ?? 8) / 200 + (ins.pressingIntensity - 1) * 0.02;
    if (rng.chance(clamp(agg, 0.1, 0.42))) {
      const straightRed = rng.chance(0.012);
      applyCard(team, fouler, straightRed);
    }
  };

  const pickSubCandidate = (team: TeamState, victim: SlotState): BenchEntry | undefined => {
    if (team.bench.length === 0 || team.subsUsed >= 5) return undefined;
    const wantGK = victim.slot.positionLabel === 'GK';
    const pool = team.bench.filter((b) => wantGK || b.position !== 'GK');
    if (pool.length === 0) return undefined;
    const best = pool
      .slice()
      .sort(
        (a, b) =>
          calculateRoleSuitability(b.player, victim.slot.positionLabel, victim.slot.role) -
          calculateRoleSuitability(a.player, victim.slot.positionLabel, victim.slot.role)
      )[0];
    return best;
  };

  const performSub = (team: TeamState, victim: SlotState, candidate: BenchEntry) => {
    const outgoing = victim.player;
    team.bench = team.bench.filter((b) => b.player.id !== candidate.player.id);
    victim.player = candidate.player;
    victim.fit = calculateRoleSuitability(candidate.player, victim.slot.positionLabel, victim.slot.role);
    victim.started = false;
    victim.onPitch = true;
    registerAppearance(team, victim, false);
    team.subsUsed++;
    logEvent(team.side, 'substitution', {
      playerId: candidate.player.id,
      playerName: candidate.player.name,
      targetPlayerId: outgoing.id,
      isKeyHighlight: false,
      isExtendedHighlight: true,
      commentary: `Pergantian ${teamName(team.side)}: ${candidate.player.name} masuk menggantikan ${outgoing.name}.`,
    });
  };

  const applyManualSubstitutions = (minute: number) => {
    for (const sub of manualSubstitutions) {
      if (sub.minute > minute) continue;
      const team = sub.side === 'home' ? home : away;
      const victim = team.slots.find((s) => s.player.id === sub.outPlayerId);
      let candidate = team.bench.find((b) => b.player.id === sub.inPlayerId);
      if (!candidate) {
        const pool = sub.side === 'home' ? homePlayers : awayPlayers;
        const replacement = pool.find((player) =>
          player.id === sub.inPlayerId &&
          !activeSlots(team).some((slot) => slot.player.id === player.id)
        );
        if (replacement) {
          candidate = {
            player: replacement,
            position: replacement.primaryPosition,
            fit: 70,
          };
        }
      }
      if (!victim || !candidate || team.subsUsed >= 5 || !victim.onPitch) continue;
      performSub(team, victim, candidate);
    }
  };

  const ballPos = (side: 'home' | 'away', adv: number, y: number) => ({
    x: side === 'home' ? 12 + adv * 78 : 88 - adv * 78,
    y,
  });

  const isShotEvent = (type: MatchEventType) => SHOT_TYPES.has(type);

  const pickTaker = (team: TeamState, kind: 'penalty' | 'freeKick' | 'corner') => {
    const active = activeSlots(team);
    const sp = team.tactic.setPieces;
    const prefId =
      kind === 'penalty' ? sp.penaltyTakerId : kind === 'freeKick' ? sp.freeKickTakerId : sp.cornerLeftTakerId;
    const pref = prefId ? active.find((s) => s.player.id === prefId) : undefined;
    if (pref) return pref;
    const outfield = active.filter((s) => s.slot.positionLabel !== 'GK');
    const pool = outfield.length > 0 ? outfield : active;
    if (pool.length === 0) return undefined;
    if (kind === 'penalty') {
      return pool.slice().sort((a, b) =>
        (b.player.attributes.finishing + b.player.attributes.composure) -
        (a.player.attributes.finishing + a.player.attributes.composure)
      )[0];
    }
    return pool.slice().sort((a, b) => b.player.attributes.setPieces - a.player.attributes.setPieces)[0];
  };

  const resolveShot = (
    attTeam: TeamState,
    defTeam: TeamState,
    shooter: SlotState,
    assister: SlotState | null,
    adv: number,
    isPenalty = false,
    depth = 0,
    isFreeKick = false,
    lastPassEvent: MatchEvent | null = null
  ): 'goal' | 'saved' | 'blocked' | 'missed' => {
    const side = attTeam.side;
    const gk = getActiveGK(defTeam);
    const gkPlayer = gk?.player;

    let x: number;
    let y: number;
    if (isPenalty) {
      x = side === 'home' ? 88 : 12;
      y = 50;
    } else if (isFreeKick) {
      x = side === 'home' ? 78 + rng.float(0, 6) : 22 - rng.float(0, 6);
      y = rng.float(32, 68);
    } else if (adv >= 0.8) {
      x = side === 'home' ? rng.float(86, 94) : rng.float(6, 14);
      y = rng.float(34, 66);
    } else {
      x = side === 'home' ? rng.float(72, 85) : rng.float(15, 28);
      y = rng.float(26, 74);
    }
    ball = { x, y, z: 0 };

    const a = shooter.player.attributes;
    const finishingSkill = a.finishing / 20;
    const composureSkill = a.composure / 20;
    const gkSkill = gkPlayer
      ? (gkPlayer.attributes.reflexes + gkPlayer.attributes.oneOnOnes + gkPlayer.attributes.handling) / 60
      : 0.6;
    const closeRange = isPenalty || adv >= 0.8 || isFreeKick;
    let baseXg = isPenalty
      ? 0.78
      : isFreeKick
      ? rng.float(0.05, 0.12)
      : adv >= 0.8
      ? rng.float(0.12, 0.34)
      : rng.float(0.03, 0.09);
    if (adv >= 0.9 && !isPenalty && !isFreeKick) baseXg += 0.04;
    if (depth > 0) baseXg *= 0.75;
    const xg = round2(clamp(baseXg * (0.85 + finishingSkill * 0.3), 0.02, 0.82));

    const assistSlot = !isPenalty && assister && assister.player.id !== shooter.player.id ? assister : null;
    if (assistSlot && lastPassEvent && lastPassEvent.success) lastPassEvent.keyPass = true;

    let goalProb: number;
    if (isPenalty) {
      goalProb = clamp(0.77 + composureSkill * 0.1 - gkSkill * 0.08, 0.58, 0.9);
    } else {
      const cond = playerCondition(shooter.player, elapsed, attTeam.tactic);
      goalProb = clamp(xg * (0.95 + finishingSkill * 0.28 - gkSkill * 0.22) * (0.85 + cond * 0.15), 0.015, 0.65);
    }
    const roll = rng.next();
    const saveBand = isPenalty ? 0.18 : 0.34;
    const blockBand = isPenalty ? 0 : 0.25;

    const pushShot = (outcome: ShotPoint['outcome']) => {
      shotMap.push({
        x: round1(x),
        y: round1(y),
        xg,
        outcome,
        team: side,
        minute: curMinute,
        playerName: shooter.player.name,
      });
    };

    if (roll < goalProb) {
      if (fixture.varEnabled && !isPenalty && !isFreeKick && depth === 0 && rng.chance(0.055)) {
        const disallow = rng.chance(0.55);
        logEvent(side, 'var_review', {
          playerId: shooter.player.id,
          playerName: shooter.player.name,
          x,
          y,
          isKeyHighlight: true,
          isExtendedHighlight: true,
          commentaryExtra: disallow ? 'Gol dianulir karena offside tipis!' : 'Keputusan wasit: gol sah!',
        });
        if (disallow) {
          logEvent(side, 'shot_missed', {
            playerId: shooter.player.id,
            playerName: shooter.player.name,
            targetPlayerId: gkPlayer?.id,
            x,
            y,
            xg,
            success: false,
            isKeyHighlight: true,
            isExtendedHighlight: true,
            commentary: `Tembakan ${shooter.player.name} dianulir VAR! Gol dibatalkan karena offside.`,
          });
          logEvent(side, 'offside', {
            playerId: shooter.player.id,
            playerName: shooter.player.name,
            x,
            y,
            isExtendedHighlight: true,
          });
          pushShot('missed');
          return 'missed';
        }
      }

      if (side === 'home') homeScore++;
      else awayScore++;
      logEvent(side, isPenalty ? 'penalty_scored' : 'goal', {
        playerId: shooter.player.id,
        playerName: shooter.player.name,
        assistPlayerId: !isPenalty ? assistSlot?.player.id : undefined,
        assistPlayerName: !isPenalty ? assistSlot?.player.name : undefined,
        x,
        y,
        endX: side === 'home' ? 100 : 0,
        endY: rng.float(45, 55),
        xg,
        isKeyHighlight: true,
        isExtendedHighlight: true,
        commentaryExtra: !isPenalty ? assistSlot?.player.name : undefined,
      });
      pushShot('goal');
      return 'goal';
    }

    if (roll < goalProb + saveBand) {
      logEvent(side, isPenalty ? 'penalty_missed' : 'shot_saved', {
        playerId: shooter.player.id,
        playerName: shooter.player.name,
        targetPlayerId: gkPlayer?.id,
        x,
        y,
        xg,
        success: false,
        isKeyHighlight: isPenalty || xg >= 0.22,
        isExtendedHighlight: true,
      });
      pushShot('saved');
      if (depth === 0) {
        if (rng.chance(0.34) && !isPenalty) {
          const rebounderSlot = pickActive(attTeam, 'fwd', rng, shooter.player.id) ?? shooter;
          logEvent(side, 'rebound', {
            playerId: rebounderSlot.player.id,
            playerName: rebounderSlot.player.name,
            x: side === 'home' ? clamp(x + 4, 0, 99) : clamp(x - 4, 1, 100),
            y: clamp(y + rng.float(-6, 6), 15, 85),
            isExtendedHighlight: true,
          });
          if (rng.chance(0.5)) {
            const second = resolveShot(attTeam, defTeam, rebounderSlot, null, 0.9, false, 1);
            if (second === 'goal') return 'goal';
          }
        }
        if (rng.chance(0.42) && !isPenalty) {
          const taker = pickActive(attTeam, 'mid', rng);
          logEvent(side, 'corner', {
            playerId: taker?.player.id,
            playerName: taker?.player.name,
            x: side === 'home' ? 99 : 1,
            y: rng.chance(0.5) ? 2 : 98,
            isExtendedHighlight: true,
          });
        } else {
          const kicker = getActiveGK(defTeam);
          logEvent(defTeam.side, 'goal_kick', {
            playerId: kicker?.player.id,
            playerName: kicker?.player.name,
            x: defTeam.side === 'home' ? 5 : 95,
            y: 50,
          });
        }
      }
      return 'saved';
    }

    if (roll < goalProb + saveBand + blockBand) {
      const blocker = pickActive(defTeam, 'def', rng);
      logEvent(side, 'shot_blocked', {
        playerId: shooter.player.id,
        playerName: shooter.player.name,
        targetPlayerId: blocker?.player.id,
        x,
        y,
        xg,
        isExtendedHighlight: xg >= 0.14,
      });
      pushShot('blocked');
      if (depth === 0 && rng.chance(0.42)) {
        const taker = pickActive(attTeam, 'mid', rng);
        logEvent(side, 'corner', {
          playerId: taker?.player.id,
          playerName: taker?.player.name,
          x: side === 'home' ? 99 : 1,
          y: rng.chance(0.5) ? 2 : 98,
          isExtendedHighlight: true,
        });
      }
      return 'blocked';
    }

    logEvent(side, 'shot_missed', {
      playerId: shooter.player.id,
      playerName: shooter.player.name,
      x,
      y,
      xg,
      success: false,
      isExtendedHighlight: xg >= 0.14,
      commentaryExtra: closeRange ? 'dalam kotak penalti' : 'luar kotak penalti',
    });
    pushShot('missed');
    if (depth === 0) {
      const kicker = getActiveGK(defTeam);
      logEvent(defTeam.side, 'goal_kick', {
        playerId: kicker?.player.id,
        playerName: kicker?.player.name,
        x: defTeam.side === 'home' ? 5 : 95,
        y: 50,
      });
    }
    return 'missed';
  };

  const resolvePenalty = (attTeam: TeamState, defTeam: TeamState) => {
    const taker = pickTaker(attTeam, 'penalty');
    if (!taker) return 'missed' as const;
    return resolveShot(attTeam, defTeam, taker, null, 0.95, true);
  };

  const loseBall = (
    attTeam: TeamState,
    defTeam: TeamState,
    kind: 'pass' | 'through' | 'cross' | 'dribble',
    adv: number,
    failedEvent?: MatchEvent
  ): 'continued' | 'ended' => {
    const defIns = defTeam.tactic.instructions;
    const press = defIns.pressingIntensity;
    const inBox = adv >= 0.82;
    const x = ball.x;
    const y = ball.y;
    const foulChance = clamp(
      0.15 + (press - 1) * 0.025 + (defIns.counterPress ? 0.03 : 0) + (kind === 'dribble' ? 0.06 : 0),
      0.06,
      0.45
    );
    if (rng.chance(foulChance)) {
      const fouler = pickActive(defTeam, adv > 0.6 ? 'def' : 'mid', rng);
      if (!fouler) return 'ended';
      logEvent(defTeam.side, 'foul', {
        playerId: fouler.player.id,
        playerName: fouler.player.name,
        x,
        y,
        isExtendedHighlight: inBox || adv > 0.65,
      });
      maybeDiscipline(defTeam, fouler);
      if (inBox && rng.chance(0.22)) {
        resolvePenalty(attTeam, defTeam);
        return 'ended';
      }
      if (rng.chance(0.32) && adv > 0.4) {
        logEvent(defTeam.side, 'advantage', {
          playerId: fouler.player.id,
          playerName: fouler.player.name,
          x,
          y,
        });
        return 'continued';
      }
      const taker = pickTaker(attTeam, 'freeKick') ?? pickActive(attTeam, 'mid', rng);
      logEvent(attTeam.side, 'free_kick', {
        playerId: taker?.player.id,
        playerName: taker?.player.name,
        x,
        y,
        isExtendedHighlight: adv > 0.55,
      });
      if (adv >= 0.58 && rng.chance(0.4) && taker) {
        resolveShot(attTeam, defTeam, taker, null, clamp(adv, 0.55, 0.86), false, 0, true);
        return 'ended';
      }
      const p = ballPos(attTeam.side, clamp(adv * 0.8, 0.2, 0.7), clamp(y, 15, 85));
      ball = { x: p.x, y: p.y, z: 0 };
      return 'continued';
    }

    const defender = pickActive(defTeam, adv > 0.58 ? 'def' : 'mid', rng);
    if (!defender) return 'ended';
    if (kind === 'dribble') {
      logEvent(defTeam.side, 'tackle', {
        playerId: defender.player.id,
        playerName: defender.player.name,
        targetPlayerId: failedEvent?.playerId,
        x,
        y,
        success: true,
        isExtendedHighlight: adv > 0.65,
      });
    } else if (rng.chance(0.55)) {
      logEvent(defTeam.side, 'interception', {
        playerId: defender.player.id,
        playerName: defender.player.name,
        x,
        y,
        success: true,
        isExtendedHighlight: adv > 0.7,
      });
    } else {
      logEvent(defTeam.side, 'tackle', {
        playerId: defender.player.id,
        playerName: defender.player.name,
        x,
        y,
        success: true,
      });
    }
    if (kind === 'cross' && adv > 0.6) {
      if (rng.chance(0.4)) {
        const taker = pickTaker(attTeam, 'corner') ?? pickActive(attTeam, 'mid', rng);
        logEvent(attTeam.side, 'corner', {
          playerId: taker?.player.id,
          playerName: taker?.player.name,
          x: attTeam.side === 'home' ? 99 : 1,
          y: rng.chance(0.5) ? 2 : 98,
          isExtendedHighlight: true,
        });
        if (rng.chance(0.3)) {
          const headerSlot = activeSlots(attTeam)
            .filter((s) => s.slot.positionLabel !== 'GK')
            .sort((a, b) => b.player.attributes.heading - a.player.attributes.heading)[0];
          if (headerSlot) resolveShot(attTeam, defTeam, headerSlot, null, 0.84, false, 1);
        }
      } else if (rng.chance(0.35)) {
        const cl = pickActive(defTeam, 'def', rng);
        if (cl) {
          logEvent(defTeam.side, 'duel', {
            playerId: cl.player.id,
            playerName: cl.player.name,
            x,
            y,
            success: true,
          });
          logEvent(defTeam.side, 'clearance', {
            playerId: cl.player.id,
            playerName: cl.player.name,
            x,
            y,
            success: true,
          });
        }
      } else {
        const kicker = getActiveGK(defTeam);
        logEvent(defTeam.side, 'goal_kick', {
          playerId: kicker?.player.id,
          playerName: kicker?.player.name,
          x: defTeam.side === 'home' ? 5 : 95,
          y: 50,
        });
      }
    } else if (rng.chance(0.055)) {
      logEvent(attTeam.side, 'throw_in', { x, y: y < 50 ? 2 : 98 });
    }
    return 'ended';
  };

  const simulateMinute = (displayMinute: number, secondBase: number, scale = 1) => {
    curMinute = displayMinute;
    curSecond = secondBase;
    secStep = 0;
    elapsed++;
    for (const team of [home, away]) {
      for (const s of activeSlots(team)) {
        const app = appearances.get(s.player.id);
        if (app) app.minutes++;
      }
    }

    const pHome = computeTeamPower(home, elapsed, true, weather, pitchCondition);
    const pAway = computeTeamPower(away, elapsed, false, weather, pitchCondition);
    let homeProb = clamp(pHome.midfield / (pHome.midfield + pAway.midfield), 0.25, 0.75);
    const scoreDiff = homeScore - awayScore;
    homeProb += clamp(-scoreDiff, -2, 2) * 0.018;
    if (home.tactic.instructions.timeWasting >= 4 && homeScore > awayScore && elapsed > 70) homeProb -= 0.04;
    if (away.tactic.instructions.timeWasting >= 4 && awayScore > homeScore && elapsed > 70) homeProb += 0.04;
    homeProb = clamp(homeProb, 0.18, 0.82);
    possession = rng.chance(homeProb) ? 'home' : 'away';
    possessionBucket = Math.min(25, Math.floor((elapsed - 1) / 5));
    if (possession === 'home') homeTicks[possessionBucket]++;
    else awayTicks[possessionBucket]++;

    const attTeam = teamOf(possession);
    const defTeam = teamOf(otherSide(possession));
    const attPow = possession === 'home' ? pHome : pAway;
    const defPow = possession === 'home' ? pAway : pHome;
    const ins = attTeam.tactic.instructions;
    const defIns = defTeam.tactic.instructions;

    const timeWasteMod =
      ins.timeWasting >= 4 && elapsed >= 75 ? 0.72 : ins.timeWasting >= 3 && elapsed >= 80 ? 0.86 : 1;
    const actionsMax = clamp(
      Math.round(
        (2.9 + ins.tempo * 0.48 + (ins.style === 'possession' ? 0.6 : 0) - (ins.passingDirectness - 3) * 0.42) *
          timeWasteMod *
          scale
      ),
      1,
      7
    );
    let adv = clamp(0.24 + (attPow.midfield - defPow.midfield) * 0.002 + rng.float(-0.06, 0.12), 0.15, 0.5);
    if (ins.buildUpFromBack) adv += 0.04;
    if (ins.style === 'counter') adv += 0.1;
    let y = rng.float(28, 72);
    ball = { ...ballPos(possession, adv, y), z: 0 };

    let carrier = pickActive(attTeam, adv > 0.55 ? 'fwd' : 'mid', rng);
    let lastPass: MatchEvent | null = null;
    let lastPassActor: SlotState | null = null;
    let actions = 0;
    let lastPhase: MatchKeyframe['phase'] = 'buildup';
    let lastEventType: MatchEventType | undefined;

    while (actions < actionsMax && carrier) {
      actions++;
      const direct = ins.passingDirectness;
      const style = ins.style;
      const shotMentality =
        ins.mentality === 'attacking' || ins.mentality === 'very_attacking'
          ? 1.25
          : ins.mentality === 'defensive' || ins.mentality === 'very_defensive'
          ? 0.78
          : 1;
      const weights: Record<string, number> = {
        pass: 10 + (style === 'possession' ? 3 : 0) + (style === 'counter' ? -2 : 0) + (ins.buildUpFromBack ? 1 : 0),
        through_ball: (adv > 0.3 ? 1.4 + direct * 0.4 : 0.5) + (style === 'counter' ? 1.6 : 0) + (style === 'direct' ? 1 : 0),
        cross:
          adv > 0.48
            ? 0.7 + (ins.earlyCrosses ? 1.4 : 0) + (ins.overlapLeft || ins.overlapRight ? 0.5 : 0) +
              (style === 'wing_play' ? 1.2 : 0) + (direct - 3) * 0.25
            : 0.12,
        dribble: 1.25 + (style === 'wing_play' ? 0.35 : 0) + (carrier.slot.instructions.dribbling === 'more' ? 0.7 : 0),
        shot:
          adv > 0.45
            ? Math.pow((adv - 0.4) / 0.55, 2.2) * 9 * shotMentality
            : adv > 0.35
            ? 0.05 * shotMentality
            : 0.01,
      };
      const actionKeys = Object.keys(weights);
      const action = rng.weightedPick(actionKeys, actionKeys.map((k) => weights[k])) as keyof typeof weights;
      const passer = carrier;

      if (action === 'pass' || action === 'through_ball' || action === 'cross') {
        const isThrough = action === 'through_ball';
        const isCross = action === 'cross';
        const receiverBias = isCross
          ? 'fwd'
          : isThrough
          ? 'fwd'
          : direct >= 4
          ? 'fwd'
          : style === 'possession'
          ? adv < 0.4
            ? 'def'
            : 'mid'
          : adv > 0.6
          ? 'fwd'
          : 'mid';
        const receiver = pickActive(attTeam, receiverBias, rng, passer.player.id) ?? passer;
        const pa = passer.player.attributes;
        const press = defIns.pressingIntensity;
        let ok: number;
        if (isCross) {
          ok =
            0.44 + pa.crossing / 220 + pa.firstTouch / 400 + (ins.earlyCrosses ? 0.04 : 0) -
            (press - 3) * 0.02 - (defPow.defense - attPow.attack) * 0.004 - (defIns.counterPress ? 0.012 : 0);
        } else if (isThrough) {
          ok =
            0.5 + pa.vision / 250 + pa.passing / 300 - (press - 3) * 0.024 -
            (defPow.midfield - attPow.midfield) * 0.004 - (defIns.defensiveLine - 3) * 0.012 -
            (defIns.counterPress ? 0.015 : 0);
        } else {
          ok =
            0.72 + (pa.passing + pa.decisions) / 115 - (press - 3) * 0.024 -
            (defPow.midfield - attPow.midfield) * 0.004 - (direct - 3) * 0.012 -
            (defIns.counterPress ? 0.015 : 0);
          if (ins.buildUpFromBack && adv < 0.3) ok += 0.03;
        }
        ok += ((attTeam.tactic.familiarity - 70) / 100) * 0.1;
        ok -= weather === 'rain' ? 0.04 : weather === 'snow' ? 0.08 : weather === 'windy' ? 0.025 : 0;
        ok -= pitchCondition < 60 ? 0.03 : 0;
        ok -= (1 - playerCondition(passer.player, elapsed, attTeam.tactic)) * 0.25;
        if (ins.timeWasting >= 4 && ins.tempo <= 2) ok += 0.03;
        ok = clamp(ok, 0.35, 0.94);

        const startY = isCross ? (rng.chance(0.5) ? rng.float(8, 20) : rng.float(80, 92)) : y;
        const startAdv = isCross ? clamp(adv, 0.55, 0.88) : adv;
        const startPos = ballPos(possession, startAdv, startY);
        const nextAdv = isCross
          ? Math.max(adv, 0.82)
          : clamp(adv + (isThrough ? rng.float(0.16, 0.28) : rng.float(0.09, 0.17)), 0.1, 0.96);
        const nextY = isCross ? rng.float(38, 62) : clamp(startY + rng.float(-14, 14), 12, 88);
        const endPos = ballPos(possession, nextAdv, nextY);
        const success = rng.chance(ok);
        const ev = logEvent(possession, isCross ? 'cross' : isThrough ? 'through_ball' : 'pass', {
          playerId: passer.player.id,
          playerName: passer.player.name,
          targetPlayerId: receiver.player.id,
          x: startPos.x,
          y: startPos.y,
          endX: endPos.x,
          endY: endPos.y,
          success,
          isExtendedHighlight: !success && isCross && adv > 0.65,
        });
        if (success) {
          lastPass = ev;
          lastPassActor = passer;
          carrier = receiver;
          adv = nextAdv;
          y = nextY;
          ball = { ...endPos, z: isCross || isThrough ? 0.45 : 0.08 };
          lastPhase = adv > 0.6 ? 'attack' : 'buildup';
          lastEventType = ev.type;
        } else {
          lastPass = null;
          lastPassActor = null;
          if (
            isThrough &&
            rng.chance(clamp(0.12 + (defIns.offsideTrap ? 0.16 : 0) + (defIns.defensiveLine - 3) * 0.03, 0.05, 0.45))
          ) {
            logEvent(possession, 'offside', {
              playerId: receiver.player.id,
              playerName: receiver.player.name,
              x: endPos.x,
              y: endPos.y,
              isExtendedHighlight: true,
            });
            lastPhase = 'transition';
            lastEventType = 'offside';
            break;
          }
          const res = loseBall(attTeam, defTeam, isCross ? 'cross' : isThrough ? 'through' : 'pass', adv, ev);
          lastPhase = 'transition';
          lastEventType = isCross ? 'cross' : 'pass';
          if (res === 'continued') {
            carrier = pickActive(attTeam, 'mid', rng) ?? carrier;
            continue;
          }
          break;
        }
        continue;
      }

      if (action === 'dribble') {
        const pa = passer.player.attributes;
        const ok = clamp(
          0.48 + pa.dribbling / 260 + pa.acceleration / 500 - (defPow.defense - attPow.attack) * 0.005 -
            (defIns.pressingIntensity - 3) * 0.02 - (defIns.counterPress ? 0.015 : 0),
          0.25,
          0.86
        );
        const success = rng.chance(ok);
        const startPos = ballPos(possession, adv, y);
        const nextAdv = clamp(adv + rng.float(0.1, 0.19), 0.1, 0.96);
        const nextY = clamp(y + rng.float(-10, 10), 10, 90);
        const endPos = ballPos(possession, nextAdv, nextY);
        const ev = logEvent(possession, 'dribble', {
          playerId: passer.player.id,
          playerName: passer.player.name,
          x: startPos.x,
          y: startPos.y,
          endX: endPos.x,
          endY: endPos.y,
          success,
        });
        if (success) {
          adv = nextAdv;
          y = nextY;
          ball = { ...endPos, z: 0.05 };
          lastPass = null;
          lastPassActor = null;
          lastPhase = adv > 0.6 ? 'attack' : 'buildup';
          lastEventType = 'dribble';
        } else {
          const res = loseBall(attTeam, defTeam, 'dribble', adv, ev);
          lastPhase = 'transition';
          lastEventType = 'dribble';
          if (res === 'continued') continue;
          break;
        }
        continue;
      }

      const shooter = pickActive(attTeam, 'fwd', rng) ?? carrier;
      const assister = lastPassActor && lastPassActor.player.id !== shooter.player.id ? lastPassActor : null;
      lastPhase = 'attack';
      lastEventType = undefined;
      resolveShot(attTeam, defTeam, shooter, assister, adv, false, 0, false, lastPass);
      break;
    }

    takeSnap(curMinute, curSecond + (secStep + 1) * 5 + 1, lastPhase, {
      eventType: lastEventType,
      ballX: ball.x,
      ballY: ball.y,
      ballZ: 0.04,
    });

    for (const team of [home, away]) {
      if (
        displayMinute >= 62 && displayMinute <= 84 && team.subsUsed < 3 && team.bench.length > 0 && rng.chance(0.045)
      ) {
        const act = activeSlots(team).filter((s) => s.slot.positionLabel !== 'GK');
        if (act.length > 0) {
          const victim = act
            .slice()
            .sort((a, b) => playerCondition(a.player, elapsed, team.tactic) - playerCondition(b.player, elapsed, team.tactic))[0];
          const cand = pickSubCandidate(team, victim);
          if (cand && calculateRoleSuitability(cand.player, victim.slot.positionLabel, victim.slot.role) >= 35) {
            performSub(team, victim, cand);
          }
        }
      }
      if (rng.chance(0.0021)) {
        const act = activeSlots(team);
        if (act.length > 0) {
          const victim = rng.pick(act);
          const inj = rng.pick(INJURY_TYPES);
          const weeks = rng.int(inj.minW, inj.maxW);
          injuriesOccurred.push({
            playerId: victim.player.id,
            playerName: victim.player.name,
            team: team.side,
            type: inj.type,
            weeks,
          });
          logEvent(team.side, 'injury', {
            playerId: victim.player.id,
            playerName: victim.player.name,
            isExtendedHighlight: true,
            commentaryExtra: inj.type,
          });
          if (rng.chance(0.65)) {
            const cand = pickSubCandidate(team, victim);
            if (cand) performSub(team, victim, cand);
            else if (weeks >= 5) victim.onPitch = false;
          }
        }
      }
    }
  };

  applyManualSubstitutions(startMinute);

  if (startMinute === 0) {
    curMinute = 1;
    curSecond = 0;
    secStep = 0;
    logEvent('home', 'kickoff', {
      playerId: pickActive(home, 'mid', rng)?.player.id,
      x: 50,
      y: 50,
      isKeyHighlight: false,
      isExtendedHighlight: true,
      commentary: `Kick-off! ${homeClub.name} menjamu ${awayClub.name} di ${homeClub.stadiumName}.`,
    });
  }

  if (startMinute < 45) {
    const firstFrom = Math.max(1, startMinute + 1);
    for (let m = firstFrom; m <= 45; m++) simulateMinute(m, 0, 1);
    const added1 = rng.int(1, 4);
    curMinute = 45;
    curSecond = 55;
    secStep = 0;
    logEvent('home', 'stoppage_time', {
      x: 50,
      y: 50,
      isExtendedHighlight: true,
      commentary: `Tambahan waktu babak pertama: +${added1} menit.`,
    });
    for (let i = 0; i < added1; i++) simulateMinute(45, 60 + i * 20, 0.9);
    curMinute = 45;
    curSecond = 60 + added1 * 20;
    secStep = 0;
    logEvent('home', 'halftime', {
      x: 50,
      y: 50,
      isKeyHighlight: true,
      isExtendedHighlight: true,
      commentary: `Turun minum! Skor sementara ${homeClub.name} ${homeScore} - ${awayScore} ${awayClub.name}.`,
    });
  }

  if (startMinute < 90) {
    if (startMinute < 45) {
      curMinute = 46;
      curSecond = 0;
      secStep = 0;
      logEvent('home', 'kickoff', {
        playerId: pickActive(away, 'mid', rng)?.player.id,
        x: 50,
        y: 50,
        isExtendedHighlight: true,
        commentary: `Babak kedua dimulai! ${awayClub.name} melakukan kick-off.`,
      });
    }
    const secondFrom = Math.max(46, startMinute + 1);
    for (let m = secondFrom; m <= 90; m++) simulateMinute(m, 0, 1);
    const added2 = rng.int(2, 6);
    curMinute = 90;
    curSecond = 55;
    secStep = 0;
    logEvent('home', 'stoppage_time', {
      x: 50,
      y: 50,
      isExtendedHighlight: true,
      commentary: `Tambahan waktu babak kedua: +${added2} menit.`,
    });
    for (let i = 0; i < added2; i++) simulateMinute(90, 60 + i * 20, 0.9);
  }

  if (knockout && homeScore === awayScore) {
    extraTime = true;
    curMinute = 90;
    curSecond = 200;
    secStep = 0;
    logEvent('home', 'extratime', {
      x: 50,
      y: 50,
      isKeyHighlight: true,
      isExtendedHighlight: true,
    });
    for (let m = 91; m <= 120; m++) simulateMinute(m, 0, 0.82);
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
      curMinute = 120;
      curSecond = 59;
      secStep = 0;
      logEvent(homePenalties > awayPenalties ? 'home' : 'away', 'shootout', {
        x: 50,
        y: 50,
        isKeyHighlight: true,
        isExtendedHighlight: true,
        commentary: `Adu penalti berakhir ${homePenalties} - ${awayPenalties} untuk ${homePenalties > awayPenalties ? homeClub.name : awayClub.name}!`,
      });
    }
  }

  curMinute = extraTime ? 120 : 90;
  curSecond = extraTime ? 90 : 80;
  secStep = 0;
  logEvent(homeScore > awayScore ? 'home' : awayScore > homeScore ? 'away' : 'home', 'fulltime', {
    x: 50,
    y: 50,
    isKeyHighlight: true,
    isExtendedHighlight: true,
    commentary: `Peluit panjang berbunyi! Hasil akhir ${homeClub.name} ${homeScore} - ${awayScore} ${awayClub.name}.`,
  });

  const totalH = homeTicks.reduce((a, b) => a + b, 0);
  const totalA = awayTicks.reduce((a, b) => a + b, 0);
  const totalTicks = Math.max(1, totalH + totalA);
  const homePoss = Math.round((totalH / totalTicks) * 100);
  const homeStats = computeTeamStatsFromEvents(events, 'home', homePoss);
  const awayStats = computeTeamStatsFromEvents(events, 'away', 100 - homePoss);
  const finalDisplayMinute = extraTime ? 120 : 90;

  const possessionTimeline: Array<{ minute: number; home: number }> = [{ minute: 0, home: 50 }];
  {
    let ch = 0;
    let ca = 0;
    let maxBucket = 0;
    for (let i = 0; i < homeTicks.length; i++) {
      if (homeTicks[i] > 0 || awayTicks[i] > 0) maxBucket = i;
    }
    for (let i = 0; i <= maxBucket; i++) {
      ch += homeTicks[i];
      ca += awayTicks[i];
      if (ch + ca === 0) continue;
      const minute = Math.min(finalDisplayMinute, (i + 1) * 5);
      const pct = Math.round((ch / (ch + ca)) * 100);
      const last = possessionTimeline[possessionTimeline.length - 1];
      if (last.minute === minute) last.home = pct;
      else possessionTimeline.push({ minute, home: pct });
    }
    if (possessionTimeline.length === 1) {
      possessionTimeline.push({ minute: finalDisplayMinute, home: homePoss });
    } else {
      possessionTimeline[possessionTimeline.length - 1].home = homePoss;
    }
  }

  const xgTimeline: NonNullable<MatchReport['xgTimeline']> = [{ minute: 0, homeXg: 0, awayXg: 0 }];
  {
    const byMinute = new Map<number, { h: number; a: number; goal: boolean }>();
    for (const e of events) {
      if (!isShotEvent(e.type)) continue;
      const entry = byMinute.get(e.minute) ?? { h: 0, a: 0, goal: false };
      const xg = e.xg ?? 0;
      if (e.team === 'home') entry.h += xg;
      else entry.a += xg;
      if (e.type === 'goal' || e.type === 'penalty_scored') entry.goal = true;
      byMinute.set(e.minute, entry);
    }
    const points: typeof xgTimeline = [{ minute: 0, homeXg: 0, awayXg: 0 }];
    let ch = 0;
    let ca = 0;
    for (let m = 1; m <= finalDisplayMinute; m++) {
      const entry = byMinute.get(m);
      if (entry) {
        ch += entry.h;
        ca += entry.a;
      }
      if (m % 5 === 0 || entry?.goal) {
        points.push({ minute: m, homeXg: round2(ch), awayXg: round2(ca) });
      }
    }
    const lastPt = points[points.length - 1];
    if (!lastPt || lastPt.minute < finalDisplayMinute) {
      points.push({ minute: finalDisplayMinute, homeXg: round2(ch), awayXg: round2(ca) });
    }
    xgTimeline.length = 0;
    xgTimeline.push(...points);
  }

  const edgeMap = new Map<string, PassingEdge>();
  for (const e of events) {
    if (!PASS_TYPES.has(e.type) || !e.success || !e.playerId || !e.targetPlayerId) continue;
    if (e.playerId === e.targetPlayerId) continue;
    const key = `${e.playerId}->${e.targetPlayerId}`;
    const existing = edgeMap.get(key);
    if (existing) {
      existing.count++;
    } else {
      const fromApp = appearances.get(e.playerId);
      const toApp = appearances.get(e.targetPlayerId);
      edgeMap.set(key, {
        fromId: e.playerId,
        fromName: fromApp?.player.name ?? e.playerName ?? 'Pemain',
        toId: e.targetPlayerId,
        toName: toApp?.player.name ?? 'Pemain',
        team: e.team,
        count: 1,
      });
    }
  }
  const passingNetwork = Array.from(edgeMap.values()).filter((e) => e.count >= 2);

  interface RatingAcc {
    app: Appearance;
    goals: number;
    assists: number;
    xg: number;
    shots: number;
    keyPasses: number;
    passesCompleted: number;
    tackles: number;
    saves: number;
    yellowCards: number;
    redCards: number;
    rating: number;
  }
  const accMap = new Map<string, RatingAcc>();
  for (const [id, app] of appearances) {
    if (app.minutes <= 0) continue;
    accMap.set(id, {
      app,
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
      rating: 6.4,
    });
  }
  for (const e of events) {
    const actor = e.playerId ? accMap.get(e.playerId) : undefined;
    const target = e.targetPlayerId ? accMap.get(e.targetPlayerId) : undefined;

    if (PASS_TYPES.has(e.type) && actor) {
      if (e.success) {
        actor.passesCompleted++;
        actor.rating += 0.01;
      }
      if (e.keyPass) {
        actor.keyPasses++;
        actor.rating += 0.12;
      }
    }
    if (e.type === 'dribble' && e.success && actor) actor.rating += 0.04;
    if (e.type === 'tackle' && e.success !== false && actor) {
      actor.tackles++;
      actor.rating += 0.06;
    }
    if (e.type === 'interception' && actor) actor.rating += 0.05;
    if (e.type === 'goal' && actor) {
      actor.goals++;
      actor.rating += 1.0;
    }
    if (e.type === 'penalty_scored' && actor) {
      actor.goals++;
      actor.rating += 0.7;
    }
    if ((e.type === 'goal' || e.type === 'penalty_scored') && e.assistPlayerId) {
      const assistAcc = accMap.get(e.assistPlayerId);
      if (assistAcc) {
        assistAcc.assists++;
        assistAcc.rating += 0.5;
      }
    }
    if (
      e.type === 'shot_saved' ||
      e.type === 'penalty_missed' ||
      e.type === 'shot_missed' ||
      e.type === 'shot_blocked'
    ) {
      const xg = e.xg ?? 0;
      if (actor) {
        actor.shots++;
        actor.xg = round2(actor.xg + xg);
        if (e.type === 'shot_saved' || e.type === 'penalty_missed') actor.rating += xg >= 0.25 ? -0.1 : 0.08;
        else if (e.type === 'shot_missed') actor.rating -= 0.03;
      }
      if ((e.type === 'shot_saved' || e.type === 'penalty_missed') && target) {
        target.saves++;
        target.rating += 0.3;
      }
      if (e.type === 'shot_blocked' && target) target.rating += 0.06;
    }
    if (e.type === 'foul' && actor) actor.rating -= 0.1;
    if (e.type === 'yellow_card' && actor) {
      actor.yellowCards++;
      actor.rating -= 0.3;
    }
    if (e.type === 'red_card' && actor) {
      actor.redCards++;
      actor.rating -= 1.3;
    }
  }

  const DEF_POS: ReadonlySet<PositionCode> = new Set(['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB']);
  const playerRatings: MatchPlayerRating[] = [];
  for (const acc of accMap.values()) {
    const app = acc.app;
    const isHome = app.team === 'home';
    let delta = 0;
    if (isHome) {
      delta = homeScore > awayScore ? 0.3 : homeScore < awayScore ? -0.25 : 0;
      if (awayScore === 0 && DEF_POS.has(app.position)) delta += 0.45;
    } else {
      delta = awayScore > homeScore ? 0.3 : awayScore < homeScore ? -0.25 : 0;
      if (homeScore === 0 && DEF_POS.has(app.position)) delta += 0.45;
    }
    const finalRating = round1(clamp(acc.rating + delta, 4.5, 10.0));
    const baseTx = isHome ? app.slot.baseX : 100 - app.slot.baseX;
    const baseTy = isHome ? app.slot.baseY : 100 - app.slot.baseY;
    const heatPoints = [{ x: Math.round(baseTx), y: Math.round(baseTy) }];
    let sx = baseTx;
    let sy = baseTy;
    for (const e of events) {
      if (heatPoints.length >= 24) break;
      if (e.playerId === app.player.id || e.targetPlayerId === app.player.id) {
        heatPoints.push({ x: Math.round(e.x), y: Math.round(e.y) });
        sx += e.x;
        sy += e.y;
      }
    }
    const n = heatPoints.length;
    playerRatings.push({
      playerId: app.player.id,
      name: app.player.name,
      position: app.position,
      team: app.team,
      minutes: Math.min(app.minutes, extraTime ? 120 : 90),
      goals: acc.goals,
      assists: acc.assists,
      xg: acc.xg,
      shots: acc.shots,
      keyPasses: acc.keyPasses,
      passesCompleted: acc.passesCompleted,
      tackles: acc.tackles,
      saves: acc.saves,
      yellowCards: acc.yellowCards,
      redCards: acc.redCards,
      rating: finalRating,
      avgX: round1(sx / n),
      avgY: round1(sy / n),
      heatPoints,
    });
  }

  const motm = playerRatings
    .slice()
    .sort((a, b) => b.rating - a.rating || b.goals - a.goals || b.assists - a.assists || a.playerId.localeCompare(b.playerId))[0];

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
    playerRatings,
    shotMap,
    passingNetwork,
    xgTimeline,
    possessionTimeline,
    motmPlayerId: motm?.playerId ?? '',
    motmName: motm?.name ?? '',
    attendance,
    weather,
    pitchCondition,
    refereeName,
    varDecisions: events.filter((e) => e.type === 'var_review').length,
    tacticalSummary,
    injuriesOccurred,
    suspensionsOccurred,
  };

  const keyframes = generateKeyframes ? buildKeyframes(snapshots, kfRng, home.tactic, away.tactic) : [];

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


