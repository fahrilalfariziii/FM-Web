import { clamp } from './prng';
import type {
  Duty,
  FormationId,
  LineupSlot,
  Player,
  PlayerRole,
  PositionCode,
  TacticPreset,
  TeamInstructions,
} from './types';

export interface FormationTemplateSlot {
  pos: PositionCode;
  role: PlayerRole;
  duty: Duty;
  x: number;
  y: number;
}

export const FORMATION_TEMPLATES: Record<Exclude<FormationId, 'custom'>, FormationTemplateSlot[]> = {
  '4-3-3': [
    { pos: 'GK', role: 'SK', duty: 'defend', x: 7, y: 50 },
    { pos: 'LB', role: 'WB', duty: 'support', x: 24, y: 14 },
    { pos: 'CB', role: 'BPD', duty: 'defend', x: 21, y: 37 },
    { pos: 'CB', role: 'CD', duty: 'defend', x: 21, y: 63 },
    { pos: 'RB', role: 'WB', duty: 'support', x: 24, y: 86 },
    { pos: 'DM', role: 'DLP', duty: 'defend', x: 40, y: 50 },
    { pos: 'CM', role: 'BBM', duty: 'support', x: 54, y: 31 },
    { pos: 'CM', role: 'MEZ', duty: 'attack', x: 54, y: 69 },
    { pos: 'LW', role: 'IF', duty: 'attack', x: 74, y: 18 },
    { pos: 'ST', role: 'AF', duty: 'attack', x: 82, y: 50 },
    { pos: 'RW', role: 'IW', duty: 'support', x: 74, y: 82 },
  ],
  '4-2-3-1': [
    { pos: 'GK', role: 'SK', duty: 'defend', x: 7, y: 50 },
    { pos: 'LB', role: 'FB', duty: 'support', x: 24, y: 14 },
    { pos: 'CB', role: 'BPD', duty: 'defend', x: 21, y: 37 },
    { pos: 'CB', role: 'CD', duty: 'defend', x: 21, y: 63 },
    { pos: 'RB', role: 'FB', duty: 'support', x: 24, y: 86 },
    { pos: 'DM', role: 'BWM', duty: 'defend', x: 39, y: 36 },
    { pos: 'DM', role: 'DLP', duty: 'support', x: 39, y: 64 },
    { pos: 'LW', role: 'IW', duty: 'support', x: 64, y: 18 },
    { pos: 'AM', role: 'AP', duty: 'attack', x: 66, y: 50 },
    { pos: 'RW', role: 'IF', duty: 'attack', x: 64, y: 82 },
    { pos: 'ST', role: 'AF', duty: 'attack', x: 83, y: 50 },
  ],
  '4-4-2': [
    { pos: 'GK', role: 'GK_TRAD', duty: 'defend', x: 7, y: 50 },
    { pos: 'LB', role: 'FB', duty: 'defend', x: 24, y: 15 },
    { pos: 'CB', role: 'CD', duty: 'defend', x: 21, y: 37 },
    { pos: 'CB', role: 'CD', duty: 'defend', x: 21, y: 63 },
    { pos: 'RB', role: 'FB', duty: 'support', x: 24, y: 85 },
    { pos: 'LM', role: 'W', duty: 'support', x: 52, y: 14 },
    { pos: 'CM', role: 'BBM', duty: 'support', x: 48, y: 38 },
    { pos: 'CM', role: 'CM_SUP', duty: 'defend', x: 48, y: 62 },
    { pos: 'RM', role: 'W', duty: 'attack', x: 52, y: 86 },
    { pos: 'ST', role: 'DLF', duty: 'support', x: 78, y: 38 },
    { pos: 'ST', role: 'AF', duty: 'attack', x: 81, y: 62 },
  ],
  '3-5-2': [
    { pos: 'GK', role: 'SK', duty: 'defend', x: 7, y: 50 },
    { pos: 'CB', role: 'BPD', duty: 'defend', x: 22, y: 26 },
    { pos: 'CB', role: 'CD', duty: 'defend', x: 19, y: 50 },
    { pos: 'CB', role: 'BPD', duty: 'defend', x: 22, y: 74 },
    { pos: 'LWB', role: 'WB', duty: 'attack', x: 46, y: 10 },
    { pos: 'DM', role: 'DM_HOLD', duty: 'defend', x: 38, y: 50 },
    { pos: 'CM', role: 'BBM', duty: 'support', x: 54, y: 31 },
    { pos: 'CM', role: 'MEZ', duty: 'attack', x: 54, y: 69 },
    { pos: 'RWB', role: 'WB', duty: 'attack', x: 46, y: 90 },
    { pos: 'ST', role: 'TF', duty: 'support', x: 79, y: 38 },
    { pos: 'ST', role: 'P', duty: 'attack', x: 82, y: 62 },
  ],
  '5-3-2': [
    { pos: 'GK', role: 'GK_TRAD', duty: 'defend', x: 7, y: 50 },
    { pos: 'LWB', role: 'WB', duty: 'support', x: 30, y: 11 },
    { pos: 'CB', role: 'CD', duty: 'defend', x: 21, y: 30 },
    { pos: 'CB', role: 'NCB', duty: 'defend', x: 18, y: 50 },
    { pos: 'CB', role: 'CD', duty: 'defend', x: 21, y: 70 },
    { pos: 'RWB', role: 'WB', duty: 'support', x: 30, y: 89 },
    { pos: 'CM', role: 'BWM', duty: 'defend', x: 48, y: 30 },
    { pos: 'CM', role: 'DLP', duty: 'support', x: 44, y: 50 },
    { pos: 'CM', role: 'BBM', duty: 'support', x: 48, y: 70 },
    { pos: 'ST', role: 'DLF', duty: 'support', x: 75, y: 38 },
    { pos: 'ST', role: 'AF', duty: 'attack', x: 80, y: 62 },
  ],
  '3-4-3': [
    { pos: 'GK', role: 'SK', duty: 'defend', x: 7, y: 50 },
    { pos: 'CB', role: 'BPD', duty: 'defend', x: 22, y: 27 },
    { pos: 'CB', role: 'CD', duty: 'defend', x: 19, y: 50 },
    { pos: 'CB', role: 'BPD', duty: 'defend', x: 22, y: 73 },
    { pos: 'LM', role: 'W', duty: 'support', x: 49, y: 12 },
    { pos: 'CM', role: 'BBM', duty: 'support', x: 46, y: 37 },
    { pos: 'CM', role: 'DLP', duty: 'defend', x: 46, y: 63 },
    { pos: 'RM', role: 'W', duty: 'support', x: 49, y: 88 },
    { pos: 'LW', role: 'IF', duty: 'attack', x: 74, y: 20 },
    { pos: 'ST', role: 'CF', duty: 'attack', x: 82, y: 50 },
    { pos: 'RW', role: 'IF', duty: 'attack', x: 74, y: 80 },
  ],
  '4-1-4-1': [
    { pos: 'GK', role: 'GK_TRAD', duty: 'defend', x: 7, y: 50 },
    { pos: 'LB', role: 'FB', duty: 'defend', x: 24, y: 14 },
    { pos: 'CB', role: 'CD', duty: 'defend', x: 21, y: 37 },
    { pos: 'CB', role: 'CD', duty: 'defend', x: 21, y: 63 },
    { pos: 'RB', role: 'FB', duty: 'support', x: 24, y: 86 },
    { pos: 'DM', role: 'DM_HOLD', duty: 'defend', x: 37, y: 50 },
    { pos: 'LM', role: 'W', duty: 'support', x: 56, y: 15 },
    { pos: 'CM', role: 'BBM', duty: 'support', x: 53, y: 37 },
    { pos: 'CM', role: 'MEZ', duty: 'support', x: 53, y: 63 },
    { pos: 'RM', role: 'W', duty: 'attack', x: 56, y: 85 },
    { pos: 'ST', role: 'DLF', duty: 'attack', x: 80, y: 50 },
  ],
};

export const ROLE_LABELS: Record<PlayerRole, { label: string; group: PositionCode[]; keyAttrs: Array<keyof Player['attributes']> }> = {
  SK: { label: 'Sweeper Keeper', group: ['GK'], keyAttrs: ['reflexes', 'kicking', 'oneOnOnes', 'decisions'] },
  GK_TRAD: { label: 'Goalkeeper', group: ['GK'], keyAttrs: ['reflexes', 'handling', 'diving', 'commandArea'] },
  FB: { label: 'Full-Back', group: ['LB', 'RB'], keyAttrs: ['tackling', 'positioning', 'stamina', 'crossing'] },
  WB: { label: 'Wing-Back', group: ['LB', 'RB', 'LWB', 'RWB'], keyAttrs: ['pace', 'crossing', 'stamina', 'workRate'] },
  IFB: { label: 'Inverted Full-Back', group: ['LB', 'RB'], keyAttrs: ['passing', 'tackling', 'decisions', 'marking'] },
  CD: { label: 'Central Defender', group: ['CB'], keyAttrs: ['tackling', 'marking', 'heading', 'positioning'] },
  BPD: { label: 'Ball-Playing Defender', group: ['CB'], keyAttrs: ['passing', 'composure', 'tackling', 'vision'] },
  NCB: { label: 'No-Nonsense CB', group: ['CB'], keyAttrs: ['heading', 'strength', 'tackling', 'positioning'] },
  DM_HOLD: { label: 'Anchor / Holding DM', group: ['DM'], keyAttrs: ['positioning', 'tackling', 'decisions', 'teamwork'] },
  DLP: { label: 'Deep-Lying Playmaker', group: ['DM', 'CM'], keyAttrs: ['passing', 'vision', 'firstTouch', 'composure'] },
  BWM: { label: 'Ball-Winning Mid', group: ['DM', 'CM'], keyAttrs: ['tackling', 'aggression', 'workRate', 'stamina'] },
  BBM: { label: 'Box-to-Box Mid', group: ['CM'], keyAttrs: ['stamina', 'workRate', 'passing', 'offTheBall'] },
  CM_SUP: { label: 'Central Midfielder', group: ['CM'], keyAttrs: ['passing', 'decisions', 'teamwork', 'firstTouch'] },
  MEZ: { label: 'Mezzala', group: ['CM', 'AM'], keyAttrs: ['dribbling', 'offTheBall', 'acceleration', 'passing'] },
  AP: { label: 'Advanced Playmaker', group: ['CM', 'AM'], keyAttrs: ['vision', 'passing', 'firstTouch', 'decisions'] },
  SS: { label: 'Shadow Striker', group: ['AM'], keyAttrs: ['finishing', 'offTheBall', 'acceleration', 'composure'] },
  W: { label: 'Winger', group: ['LM', 'RM', 'LW', 'RW'], keyAttrs: ['pace', 'crossing', 'dribbling', 'agility'] },
  IW: { label: 'Inverted Winger', group: ['LM', 'RM', 'LW', 'RW'], keyAttrs: ['dribbling', 'passing', 'vision', 'acceleration'] },
  IF: { label: 'Inside Forward', group: ['LW', 'RW'], keyAttrs: ['finishing', 'dribbling', 'offTheBall', 'pace'] },
  AF: { label: 'Advanced Forward', group: ['ST'], keyAttrs: ['finishing', 'pace', 'offTheBall', 'composure'] },
  TF: { label: 'Target Forward', group: ['ST'], keyAttrs: ['heading', 'strength', 'finishing', 'teamwork'] },
  P: { label: 'Poacher', group: ['ST'], keyAttrs: ['finishing', 'anticipation', 'offTheBall', 'composure'] },
  DLF: { label: 'Deep-Lying Forward', group: ['ST'], keyAttrs: ['passing', 'firstTouch', 'vision', 'composure'] },
  CF: { label: 'Complete Forward', group: ['ST'], keyAttrs: ['finishing', 'dribbling', 'passing', 'strength'] },
};

export const DEFAULT_INSTRUCTIONS: TeamInstructions = {
  mentality: 'positive',
  style: 'gegenpress',
  tempo: 4,
  width: 3,
  passingDirectness: 2,
  pressingIntensity: 4,
  defensiveLine: 4,
  lineOfEngagement: 4,
  timeWasting: 1,
  offsideTrap: true,
  counterPress: true,
  regroup: false,
  buildUpFromBack: true,
  overlapLeft: false,
  overlapRight: false,
  underlap: false,
  earlyCrosses: false,
  gkDistribution: 'short',
};

export function createStyleInstructions(style: TeamInstructions['style']): TeamInstructions {
  switch (style) {
    case 'possession':
      return {
        ...DEFAULT_INSTRUCTIONS,
        style: 'possession',
        mentality: 'positive',
        tempo: 2,
        width: 4,
        passingDirectness: 1,
        pressingIntensity: 3,
        defensiveLine: 4,
        buildUpFromBack: true,
        counterPress: true,
        regroup: false,
        gkDistribution: 'short',
      };
    case 'counter':
      return {
        ...DEFAULT_INSTRUCTIONS,
        style: 'counter',
        mentality: 'balanced',
        tempo: 5,
        width: 3,
        passingDirectness: 4,
        pressingIntensity: 2,
        defensiveLine: 2,
        lineOfEngagement: 2,
        offsideTrap: false,
        counterPress: false,
        regroup: true,
        buildUpFromBack: false,
        earlyCrosses: true,
        gkDistribution: 'long',
      };
    case 'direct':
      return {
        ...DEFAULT_INSTRUCTIONS,
        style: 'direct',
        mentality: 'positive',
        tempo: 4,
        width: 3,
        passingDirectness: 5,
        pressingIntensity: 3,
        defensiveLine: 3,
        buildUpFromBack: false,
        earlyCrosses: true,
        gkDistribution: 'long',
      };
    case 'wing_play':
      return {
        ...DEFAULT_INSTRUCTIONS,
        style: 'wing_play',
        mentality: 'positive',
        tempo: 3,
        width: 5,
        passingDirectness: 3,
        pressingIntensity: 3,
        defensiveLine: 3,
        overlapLeft: true,
        overlapRight: true,
        earlyCrosses: true,
        gkDistribution: 'mixed',
      };
    case 'gegenpress':
      return { ...DEFAULT_INSTRUCTIONS };
    default:
      return {
        ...DEFAULT_INSTRUCTIONS,
        style: 'balanced',
        mentality: 'balanced',
        tempo: 3,
        width: 3,
        passingDirectness: 3,
        pressingIntensity: 3,
        defensiveLine: 3,
        lineOfEngagement: 3,
        offsideTrap: false,
        counterPress: false,
        gkDistribution: 'mixed',
      };
  }
}

export function buildInOutPositions(baseX: number, baseY: number, pos: PositionCode, duty: Duty): {
  inPossX: number;
  inPossY: number;
  outPossX: number;
  outPossY: number;
} {
  if (pos === 'GK') {
    return { inPossX: 11, inPossY: 50, outPossX: 6, outPossY: 50 };
  }
  const dutyShift = duty === 'attack' ? 11 : duty === 'support' ? 5 : -2;
  const inPossX = clamp(baseX + dutyShift + (baseX > 45 ? 5 : 2), 14, 92);
  const inPossY = clamp(baseY + (baseY < 50 ? -3 : baseY > 50 ? 3 : 0), 8, 92);
  const outPossX = clamp(baseX - (baseX > 55 ? 10 : 6), 12, 74);
  const outPossY = clamp(50 + (baseY - 50) * 0.85, 14, 86);
  return { inPossX, inPossY, outPossX, outPossY };
}

export function calculateRoleSuitability(player: Player, pos: PositionCode, role: PlayerRole): number {
  const roleDef = ROLE_LABELS[role];
  const avgKey =
    roleDef.keyAttrs.reduce((acc, k) => acc + player.attributes[k], 0) / roleDef.keyAttrs.length;
  const baseScore = (avgKey / 20) * 100;

  let posMultiplier = 1.0;
  if (player.primaryPosition === pos) {
    posMultiplier = 1.0;
  } else if (player.secondaryPositions.includes(pos)) {
    posMultiplier = 0.92;
  } else if (pos === 'GK' || player.primaryPosition === 'GK') {
    posMultiplier = 0.35;
  } else {
    posMultiplier = 0.72 + (player.hidden.versatility / 20) * 0.14;
  }

  return Math.round(clamp(baseScore * posMultiplier, 15, 100));
}

export function buildSlotsFromFormation(formation: Exclude<FormationId, 'custom'>, players: Player[]): LineupSlot[] {
  const tpl = FORMATION_TEMPLATES[formation];
  const available = players
    .filter((p) => !p.injury && p.suspendedMatches <= 0)
    .slice()
    .sort((a, b) => b.currentAbility - a.currentAbility);

  const usedIds = new Set<string>();
  const startingSlots: LineupSlot[] = tpl.map((t, idx) => {
    // Pick best fit not yet assigned
    let best: Player | null = null;
    let bestScore = -1;
    for (const p of available) {
      if (usedIds.has(p.id)) continue;
      const fit = calculateRoleSuitability(p, t.pos, t.role);
      const score = fit * 0.65 + (p.currentAbility / 2) * 0.35 + (p.fitness - 70) * 0.25;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) usedIds.add(best.id);
    const io = buildInOutPositions(t.x, t.y, t.pos, t.duty);
    return {
      slotIndex: idx,
      positionLabel: t.pos,
      role: t.role,
      duty: t.duty,
      playerId: best ? best.id : null,
      baseX: t.x,
      baseY: t.y,
      ...io,
      instructions: {
        marking: 'standard',
        pressing: t.pos === 'GK' ? 'less' : 'standard',
        passingRisk: t.role === 'DLP' || t.role === 'AP' ? 'risky' : 'standard',
        dribbling: t.role === 'IF' || t.role === 'IW' || t.role === 'W' ? 'more' : 'standard',
        shooting: t.role === 'AF' || t.role === 'P' || t.role === 'SS' ? 'more' : 'standard',
        roam: t.role === 'MEZ' || t.role === 'AP' || t.role === 'CF',
      },
    };
  });

  // Fill up to 7 bench slots
  const benchCandidates = available.filter((p) => !usedIds.has(p.id)).slice(0, 7);
  const benchSlots: LineupSlot[] = benchCandidates.map((p, idx) => ({
    slotIndex: 11 + idx,
    positionLabel: p.primaryPosition,
    role: p.primaryPosition === 'GK' ? 'GK_TRAD' : 'CM_SUP',
    duty: 'support',
    playerId: p.id,
    baseX: 0,
    baseY: 0,
    inPossX: 0,
    inPossY: 0,
    outPossX: 0,
    outPossY: 0,
    instructions: {
      marking: 'standard',
      pressing: 'standard',
      passingRisk: 'standard',
      dribbling: 'standard',
      shooting: 'standard',
      roam: false,
    },
  }));

  return [...startingSlots, ...benchSlots];
}

export function createDefaultTacticPresets(clubId: string, players: Player[], primaryFormation: FormationId = '4-3-3'): TacticPreset[] {
  const safeFormation: Exclude<FormationId, 'custom'> = primaryFormation === 'custom' ? '4-3-3' : primaryFormation;
  const pickByPos = (pos: PositionCode[]) =>
    players.find((p) => pos.includes(p.primaryPosition))?.id ?? players[0]?.id ?? null;

  const setPieces = {
    penaltyTakerId: pickByPos(['ST', 'AM', 'LW', 'RW']),
    freeKickTakerId: pickByPos(['AM', 'CM', 'LW', 'RW']),
    cornerLeftTakerId: pickByPos(['LW', 'LM', 'LB', 'CM']),
    cornerRightTakerId: pickByPos(['RW', 'RM', 'RB', 'CM']),
  };

  return [
    {
      id: `${clubId}-tac-1`,
      clubId,
      name: 'Gegenpress Utama',
      formation: safeFormation,
      slots: buildSlotsFromFormation(safeFormation, players),
      instructions: createStyleInstructions('gegenpress'),
      setPieces,
      familiarity: 78,
      matchesPlayed: 0,
      wins: 0,
      goalsFor: 0,
      goalsAgainst: 0,
    },
    {
      id: `${clubId}-tac-2`,
      clubId,
      name: 'Kontrol Penguasaan',
      formation: '4-2-3-1',
      slots: buildSlotsFromFormation('4-2-3-1', players),
      instructions: createStyleInstructions('possession'),
      setPieces,
      familiarity: 66,
      matchesPlayed: 0,
      wins: 0,
      goalsFor: 0,
      goalsAgainst: 0,
    },
    {
      id: `${clubId}-tac-3`,
      clubId,
      name: 'Blok Rendah & Serang Balik',
      formation: '5-3-2',
      slots: buildSlotsFromFormation('5-3-2', players),
      instructions: createStyleInstructions('counter'),
      setPieces,
      familiarity: 60,
      matchesPlayed: 0,
      wins: 0,
      goalsFor: 0,
      goalsAgainst: 0,
    },
  ];
}

export function generateAssistantTacticalAdvice(tactic: TacticPreset, players: Player[]): string[] {
  const tips: string[] = [];
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const starters = tactic.slots.slice(0, 11);

  const missingCount = starters.filter((s) => !s.playerId || !playerMap.has(s.playerId)).length;
  if (missingCount > 0) {
    tips.push(`Ada ${missingCount} slot inti yang belum terisi pemain fit. Gunakan tombol Auto-Pick XI.`);
  }

  let lowFitCount = 0;
  let tiredCount = 0;
  for (const s of starters) {
    const p = s.playerId ? playerMap.get(s.playerId) : undefined;
    if (!p) continue;
    if (calculateRoleSuitability(p, s.positionLabel, s.role) < 62) lowFitCount++;
    if (p.fitness < 72) tiredCount++;
  }

  if (lowFitCount > 1) {
    tips.push(`${lowFitCount} pemain bermain di peran/posisi kurang cocok. Pertimbangkan ubah role atau rotasi.`);
  }
  if (tiredCount > 0) {
    tips.push(`${tiredCount} starter mengalami kelelahan (fitness < 72%). Risiko cedera meningkat di babak kedua.`);
  }
  if (tactic.instructions.defensiveLine >= 4 && !tactic.instructions.offsideTrap) {
    tips.push('Garis pertahanan tinggi tanpa perangkap offside rentan terhadap umpan terobosan.');
  }
  if (tactic.instructions.style === 'gegenpress' && tactic.instructions.tempo <= 2) {
    tips.push('Tempo rendah kurang optimal untuk gaya Gegenpress. Naikkan tempo ke 4 atau 5.');
  }
  if (tactic.familiarity < 70) {
    tips.push(`Familiaritas taktik masih ${tactic.familiarity}%. Tambahkan sesi Taktik di kalender latihan.`);
  }
  if (tips.length === 0) {
    tips.push('Keseimbangan taktik, kecocokan peran, dan kebugaran inti sangat solid untuk laga berikutnya.');
  }
  return tips;
}
