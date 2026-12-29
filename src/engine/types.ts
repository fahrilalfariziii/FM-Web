export type CurrencyCode = 'EUR' | 'GBP' | 'USD' | 'IDR';
export type LanguageCode = 'id' | 'en';
export type CareerMode = 'single-club' | 'journeyman';
export type LeagueSimMode = 'playable' | 'view-only';
export type ClubStatus = 'professional' | 'semi-pro' | 'amateur';
export type DifficultyLevel = 'relaxed' | 'balanced' | 'challenging';
export type VisualQuality = 'low' | 'medium' | 'high';
export type FinancialStatus = 'healthy' | 'tight' | 'debt' | 'insolvent' | 'bankrupt';

export type PositionCode =
  | 'GK'
  | 'LB' | 'CB' | 'RB' | 'LWB' | 'RWB'
  | 'DM' | 'CM' | 'LM' | 'RM' | 'AM'
  | 'LW' | 'RW' | 'ST';

export type PositionGroup = 'GK' | 'DEF' | 'MID' | 'FWD';
export type PreferredFoot = 'left' | 'right' | 'both';

export type PlayerRole =
  | 'SK' | 'GK_TRAD'
  | 'FB' | 'WB' | 'IFB' | 'CD' | 'BPD' | 'NCB'
  | 'DM_HOLD' | 'DLP' | 'BWM' | 'BBM' | 'CM_SUP' | 'MEZ' | 'AP' | 'SS'
  | 'W' | 'IW' | 'IF' | 'AF' | 'TF' | 'P' | 'DLF' | 'CF';

export type Duty = 'defend' | 'support' | 'attack';

export interface VisualAsset {
  canonicalId: string;
  kind: 'crest' | 'kit' | 'face' | 'flag' | 'competition';
  mimeType: 'image/png' | 'image/webp' | 'image/avif';
  dataUrl: string;
}

export interface PlayerAttributes {
  // Technical
  finishing: number;
  passing: number;
  dribbling: number;
  firstTouch: number;
  crossing: number;
  longShots: number;
  tackling: number;
  marking: number;
  heading: number;
  setPieces: number;
  // Mental
  decisions: number;
  vision: number;
  positioning: number;
  composure: number;
  anticipation: number;
  workRate: number;
  aggression: number;
  leadership: number;
  offTheBall: number;
  teamwork: number;
  // Physical
  pace: number;
  acceleration: number;
  stamina: number;
  strength: number;
  agility: number;
  naturalFitness: number;
  // Goalkeeping
  reflexes: number;
  handling: number;
  diving: number;
  kicking: number;
  oneOnOnes: number;
  commandArea: number;
}

export interface HiddenAttributes {
  consistency: number;        // 1-20
  bigMatches: number;         // 1-20
  injuryProneness: number;    // 1-20 (higher = more injury prone)
  versatility: number;        // 1-20
  adaptability: number;       // 1-20
  dirtiness: number;          // 1-20
}

export interface PlayerPersonality {
  professionalism: number;    // 1-20
  ambition: number;           // 1-20
  loyalty: number;            // 1-20
  temperament: number;        // 1-20
  sportsmanship: number;      // 1-20
}

export interface PlayerInjury {
  type: string;
  severity: 'minor' | 'moderate' | 'severe';
  weeksRemaining: number;
  returnDate: string;
}

export interface PlayerSeasonStats {
  season: number;
  appearances: number;
  minutes: number;
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  shots: number;
  shotsOnTarget: number;
  keyPasses: number;
  passesCompleted: number;
  passesAttempted: number;
  tackles: number;
  interceptions: number;
  saves: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  motm: number;
  ratingSum: number;
}

export interface PlayerHistoryEntry {
  season: number;
  clubCanonicalId: string;
  clubName: string;
  appearances: number;
  goals: number;
  assists: number;
  avgRating: number;
  transferFee?: number;
}

export interface PlayerDevelopmentPoint {
  date: string;
  ca: number;
  value: number;
  morale: number;
}

export interface PlayerPromise {
  id: string;
  type: 'playing_time' | 'contract_renewal' | 'trophies' | 'promotion' | 'transfer_exit';
  description: string;
  deadlineDate: string;
  status: 'active' | 'kept' | 'broken';
}

export interface Player {
  id: string;
  canonicalId: string;
  name: string;
  birthDate: string;
  age: number;
  nationality: string;
  heightCm: number;
  weightKg: number;
  primaryPosition: PositionCode;
  secondaryPositions: PositionCode[];
  preferredFoot: PreferredFoot;
  clubId: string | null; // null = free agent
  parentClubId?: string | null; // when on loan
  isOnLoan?: boolean;
  loanEndDate?: string;
  loanOptionFee?: number;
  loanObligation?: boolean;
  shirtNumber: number;
  homegrown: boolean;
  isYouth: boolean;
  isRegistered: boolean;
  squadRole: 'star' | 'important' | 'regular' | 'squad' | 'fringe' | 'youth';
  transferListed: boolean;
  loanListed: boolean;
  askingPrice: number;
  marketValue: number;
  currentAbility: number;   // 1-200
  potentialAbility: number; // 1-200
  attributes: PlayerAttributes;
  hidden: HiddenAttributes;
  personality: PlayerPersonality;
  fitness: number;          // 0-100
  sharpness: number;        // 0-100
  fatigue: number;          // 0-100
  morale: number;           // 0-100
  happiness: number;        // 0-100
  managerRelation: number;  // 0-100
  socialGroup: 'core' | 'senior' | 'youth' | 'international';
  injury: PlayerInjury | null;
  injuryHistory: Array<{ date: string; type: string; weeks: number }>;
  yellowAccumulated: number;
  suspendedMatches: number;
  trainingFocus: 'balanced' | 'attacking' | 'defending' | 'technical' | 'physical' | 'mental' | 'goalkeeping' | 'setPieces';
  trainingRoleTarget?: PlayerRole;
  mentorId?: string | null;
  promises: PlayerPromise[];
  stats: PlayerSeasonStats;
  intlCaps: number;
  intlGoals: number;
  careerHistory: PlayerHistoryEntry[];
  devHistory: PlayerDevelopmentPoint[];
  lastFiveRatings: number[];
  recentForm: 'hot' | 'good' | 'average' | 'poor';
  scoutKnowledge: number;   // 0-100 (100 for own club players)
  contract: Contract;
  retirementPlanned?: boolean;
}

export type ContractNegotiationStatus =
  | 'idle'
  | 'negotiating'
  | 'counter_offer'
  | 'accepted'
  | 'rejected'
  | 'requested_renewal'
  | 'wage_unhappy';

export interface Contract {
  wage: number; // weekly
  startDate: string;
  endDate: string;
  releaseClause: number;
  appearanceBonus: number;
  goalBonus: number;
  assistBonus: number;
  cleanSheetBonus: number;
  loyaltyBonus: number;
  signingOnFee: number;
  agentFee: number;
  agentName: string;
  sellOnClausePct: number;
  negotiationStatus?: ContractNegotiationStatus;
  negotiationNote?: string;
  lastNegotiationDate?: string;
  pendingCounter?: {
    wage: number;
    years: number;
    appearanceBonus: number;
    goalBonus: number;
    assistBonus: number;
    signingOnFee: number;
    loyaltyBonus: number;
    releaseClause: number;
    rolePromise: Player['squadRole'];
  };
}

export type StaffRole =
  | 'assistant_manager'
  | 'director_of_football'
  | 'head_of_youth'
  | 'chief_scout'
  | 'scout'
  | 'fitness_coach'
  | 'gk_coach'
  | 'tactical_coach'
  | 'head_physio'
  | 'data_analyst';

export interface StaffMember {
  id: string;
  canonicalId: string;
  clubId: string | null;
  name: string;
  nationality: string;
  age: number;
  role: StaffRole;
  rating: number;       // 1-20
  coaching: number;     // 1-20
  tactical: number;     // 1-20
  judging: number;      // 1-20
  medical: number;      // 1-20
  motivation: number;   // 1-20
  reputation: number;   // 1-100
  wage: number;         // weekly
  contractEnd: string;
  personality: string;
}

export type FacilityType = 'stadium' | 'training' | 'academy' | 'medical' | 'scouting';

export interface Facility {
  id: string;
  clubId: string;
  type: FacilityType;
  level: number; // 1-10
  condition: number; // 0-100
  upgradeTargetLevel?: number;
  upgradeFinishDate?: string;
  upgradeCost?: number;
}

export interface ClubSponsor {
  id: string;
  name: string;
  type: 'main' | 'kit' | 'sleeve' | 'stadium';
  annualValue: number;
  endDate: string;
  bonusCondition?: string;
}

export interface ClubLoan {
  id: string;
  lender: string;
  principal: number;
  remaining: number;
  interestRatePct: number;
  weeklyPayment: number;
  endDate: string;
}

export interface BoardObjective {
  id: string;
  title: string;
  category: 'league' | 'cup' | 'finance' | 'youth' | 'style';
  targetValue: number;
  currentValue: number;
  importance: 'high' | 'medium' | 'low';
  status: 'on_track' | 'at_risk' | 'failed' | 'achieved';
}

export interface CrestConfig {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  shape: 'shield' | 'circle' | 'diamond' | 'banner';
  pattern: 'solid' | 'stripes' | 'sash' | 'halves' | 'chevron';
  initials: string;
}

export interface DelegationSettings {
  delegateTransfers: boolean;
  delegateTraining: boolean;
  delegatePress: boolean;
  delegateYouth: boolean;
  delegateScouting: boolean;
}

export interface Club {
  id: string;
  canonicalId: string;
  leagueId: string;
  name: string;
  shortName: string;
  country: string;
  city: string;
  founded: number;
  status: ClubStatus;
  reputation: number;        // 1-10000
  intlReputation: number;    // 1-10000
  philosophy: 'attacking' | 'possession' | 'counter' | 'youth' | 'pragmatic' | 'direct';
  ownerName: string;
  presidentName: string;
  crest: CrestConfig;
  stadiumName: string;
  stadiumCapacity: number;
  pitchCondition: number;    // 0-100
  ticketPrice: number;
  supporterMood: number;     // 0-100
  fanBase: number;
  rivals: string[];          // club canonicalIds
  balance: number;
  transferBudget: number;
  wageBudget: number;        // weekly budget
  financialStatus: FinancialStatus;
  boardConfidence: number;   // 0-100
  boardConfidenceHistory: Array<{ date: string; value: number }>;
  boardObjectives: BoardObjective[];
  transferEmbargoUntil?: string;
  sponsors: ClubSponsor[];
  loans: ClubLoan[];
  delegation: DelegationSettings;
  aiManagerName: string;
  aiManagerStyle: TacticalStyle;
  preferredFormation: FormationId;
  trophies: Array<{ season: number; competition: string }>;
  captainId?: string | null;
  viceCaptainId?: string | null;
  isNewStadiumBuilding?: boolean;
  alternateStadiumCapacity?: number;
  recordTransferIn?: { player: string; fee: number; season: number };
  recordTransferOut?: { player: string; fee: number; season: number };
  recordGoalscorer?: { player: string; goals: number };
  boardUltimatumFailures?: number;
  boardUltimatumActive?: boolean;
  boardUltimatumDeadlineDate?: string;
  ownerInvestmentLevel?: number;
  ownerNextReviewDate?: string;
}

export interface LeagueRules {
  promotionSlots: number;
  playoffSlots: number;
  relegationSlots: number;
  continentalSlots: number;
  tieBreakers: Array<'goalDiff' | 'goalsFor' | 'headToHead' | 'wins'>;
  maxForeignPlayers: number;
  minHomegrown: number;
  u21SlotsRequired: number;
  prizeMoneyChampion: number;
  prizeMoneyPerPlace: number;
  varEnabled: boolean;
  transferWindowMonths: number[]; // 1-12
  ffpMaxWageToRevenueRatio: number;
  awayGoalsRule: boolean;
  subsAllowed: number;
}

export interface League {
  id: string;
  canonicalId: string;
  name: string;
  country: string;
  tier: number; // 1 = top flight, 2 = second tier
  simMode: LeagueSimMode;
  reputation: number; // 1-10000
  coefficient: number;
  rules: LeagueRules;
  clubIds: string[];
  color: string;
}

export type FormationId = '4-3-3' | '4-2-3-1' | '4-4-2' | '3-5-2' | '5-3-2' | '3-4-3' | '4-1-4-1' | 'custom';
export type TacticalStyle = 'possession' | 'gegenpress' | 'counter' | 'direct' | 'wing_play' | 'balanced';
export type Mentality = 'very_defensive' | 'defensive' | 'balanced' | 'positive' | 'attacking' | 'very_attacking';

export interface LineupSlot {
  slotIndex: number; // 0..10 starting, 11..17 bench
  positionLabel: PositionCode;
  role: PlayerRole;
  duty: Duty;
  playerId: string | null;
  // Normalized pitch coords (0..100 x = own goal to opp goal, 0..100 y = left touchline to right)
  baseX: number;
  baseY: number;
  inPossX: number;
  inPossY: number;
  outPossX: number;
  outPossY: number;
  instructions: {
    marking: 'standard' | 'tight' | 'zonal';
    pressing: 'less' | 'standard' | 'more';
    passingRisk: 'safe' | 'standard' | 'risky';
    dribbling: 'less' | 'standard' | 'more';
    shooting: 'less' | 'standard' | 'more';
    roam: boolean;
  };
}

export interface TeamInstructions {
  mentality: Mentality;
  style: TacticalStyle;
  tempo: number;          // 1-5
  width: number;          // 1-5
  passingDirectness: number; // 1-5
  pressingIntensity: number; // 1-5
  defensiveLine: number;  // 1-5
  lineOfEngagement: number; // 1-5
  timeWasting: number;    // 1-5
  offsideTrap: boolean;
  counterPress: boolean;
  regroup: boolean;
  buildUpFromBack: boolean;
  overlapLeft: boolean;
  overlapRight: boolean;
  underlap: boolean;
  earlyCrosses: boolean;
  gkDistribution: 'short' | 'mixed' | 'long';
}

export interface SetPieceTakers {
  penaltyTakerId: string | null;
  freeKickTakerId: string | null;
  cornerLeftTakerId: string | null;
  cornerRightTakerId: string | null;
}

export interface TacticPreset {
  id: string;
  clubId: string;
  name: string;
  formation: FormationId;
  slots: LineupSlot[];
  instructions: TeamInstructions;
  setPieces: SetPieceTakers;
  familiarity: number; // 0-100
  matchesPlayed: number;
  wins: number;
  goalsFor: number;
  goalsAgainst: number;
}

export type MatchEventType =
  | 'kickoff'
  | 'pass'
  | 'through_ball'
  | 'cross'
  | 'dribble'
  | 'shot_saved'
  | 'shot_missed'
  | 'shot_blocked'
  | 'goal'
  | 'penalty_scored'
  | 'penalty_missed'
  | 'own_goal'
  | 'rebound'
  | 'tackle'
  | 'interception'
  | 'clearance'
  | 'duel'
  | 'foul'
  | 'advantage'
  | 'yellow_card'
  | 'red_card'
  | 'corner'
  | 'free_kick'
  | 'throw_in'
  | 'goal_kick'
  | 'offside'
  | 'var_review'
  | 'injury'
  | 'substitution'
  | 'stoppage_time'
  | 'halftime'
  | 'fulltime'
  | 'extratime'
  | 'shootout';

export interface MatchEvent {
  id: string;
  minute: number;
  second: number;
  team: 'home' | 'away';
  type: MatchEventType;
  playerId?: string;
  playerName?: string;
  assistPlayerId?: string;
  assistPlayerName?: string;
  targetPlayerId?: string;
  x: number;
  y: number;
  endX?: number;
  endY?: number;
  xg?: number;
  success?: boolean;
  keyPass?: boolean;
  isKeyHighlight: boolean;
  isExtendedHighlight: boolean;
  commentary: string;
}

export interface MatchKeyframePlayer {
  id: string;
  num: number;
  x: number; // 0-100
  y: number; // 0-100
  pos: PositionCode;
}

export interface MatchKeyframe {
  minute: number;
  second: number;
  ballX: number;
  ballY: number;
  ballZ: number; // 0-1 height arc
  possession: 'home' | 'away';
  phase: 'buildup' | 'attack' | 'transition' | 'setpiece' | 'defense' | 'celebration';
  home: MatchKeyframePlayer[];
  away: MatchKeyframePlayer[];
  eventType?: MatchEventType;
  actorId?: string;
  targetId?: string;
}

export interface MatchTeamStats {
  possession: number;
  shots: number;
  shotsOnTarget: number;
  xg: number;
  passes: number;
  passesCompleted: number;
  tackles: number;
  interceptions: number;
  fouls: number;
  corners: number;
  offsides: number;
  saves: number;
  yellowCards: number;
  redCards: number;
  bigChances: number;
  distanceKm: number;
}

export interface MatchPlayerRating {
  playerId: string;
  name: string;
  position: PositionCode;
  team: 'home' | 'away';
  minutes: number;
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
  avgX: number;
  avgY: number;
  heatPoints: Array<{ x: number; y: number }>;
}

export interface PassingEdge {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  team: 'home' | 'away';
  count: number;
}

export interface ShotPoint {
  x: number;
  y: number;
  xg: number;
  outcome: 'goal' | 'saved' | 'missed' | 'blocked';
  team: 'home' | 'away';
  minute: number;
  playerName: string;
}

export interface MatchReport {
  homeStats: MatchTeamStats;
  awayStats: MatchTeamStats;
  playerRatings: MatchPlayerRating[];
  shotMap: ShotPoint[];
  passingNetwork: PassingEdge[];
  xgTimeline: Array<{ minute: number; homeXg: number; awayXg: number }>;
  possessionTimeline?: Array<{ minute: number; home: number }>;
  motmPlayerId: string;
  motmName: string;
  attendance: number;
  weather: 'sunny' | 'cloudy' | 'rain' | 'windy' | 'snow';
  pitchCondition: number;
  refereeName: string;
  varDecisions: number;
  tacticalSummary: string;
  homeTeamTalkImpact?: string;
  injuriesOccurred: Array<{ playerId: string; playerName: string; team: 'home' | 'away'; type: string; weeks: number }>;
  suspensionsOccurred: Array<{ playerId: string; playerName: string; team: 'home' | 'away'; reason: string }>;
}

export interface MatchFixture {
  id: string;
  season: number;
  competitionType:
    | 'league'
    | 'domestic_cup'
    | 'super_cup'
    | 'continental'
    | 'promotion_playoff'
    | 'international'
    | 'friendly';
  competitionId: string;
  competitionName: string;
  matchday: number;
  roundName?: string;
  date: string;
  homeClubId: string;
  awayClubId: string;
  homeName: string;
  awayName: string;
  seed: number;
  played: boolean;
  homeScore?: number;
  awayScore?: number;
  extraTime?: boolean;
  homePenalties?: number;
  awayPenalties?: number;
  tieId?: string;
  leg?: 1 | 2;
  twoLegged?: boolean;
  awayGoalsRule?: boolean;
  aggregateHomeGoals?: number;
  aggregateAwayGoals?: number;
  aggregateHomeAwayGoals?: number;
  aggregateAwayAwayGoals?: number;
  winnerClubId?: string;
  isDerby?: boolean;
  varEnabled?: boolean;
  events?: MatchEvent[];
  keyframes?: MatchKeyframe[];
  report?: MatchReport;
}

export interface StandingRow {
  clubId: string;
  clubName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  form: Array<'W' | 'D' | 'L'>;
}

export type TransferType = 'permanent' | 'free' | 'bosman' | 'loan' | 'loan_option' | 'loan_obligation' | 'exchange';

export interface TransferOffer {
  id: string;
  playerId: string;
  playerName: string;
  fromClubId: string | null;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  type: TransferType;
  fee: number;
  installments: number;
  addOns: number;
  sellOnPct: number;
  buyBackFee: number;
  exchangePlayerId?: string;
  // Stage 2: Contract terms
  wage: number;
  contractYears: number;
  signingOnFee: number;
  agentFee: number;
  releaseClause: number;
  rolePromise: Player['squadRole'];
  status: 'club_stage' | 'club_counter' | 'agent_stage' | 'agent_counter' | 'accepted' | 'rejected' | 'withdrawn' | 'completed';
  stageNotes: string;
  createdDate: string;
  updatedDate: string;
  direction: 'incoming' | 'outgoing';
}

export interface TransferRecord {
  id: string;
  season: number;
  date: string;
  playerId: string;
  playerName: string;
  fromClubId: string | null;
  fromClubName: string;
  toClubId: string | null;
  toClubName: string;
  type: TransferType;
  fee: number;
}

export interface ScoutingAssignment {
  id: string;
  scoutId: string;
  scoutName: string;
  region: string;
  positionFilter: PositionGroup | 'ALL';
  maxAge: number;
  minPotentialHint: number;
  weeksTotal: number;
  weeksRemaining: number;
  cost: number;
  status: 'active' | 'completed';
  foundPlayerIds: string[];
}

export interface ScoutReport {
  id: string;
  playerId: string;
  playerName: string;
  date: string;
  scoutName: string;
  confidence: number; // 0-100
  abilityEstimate: number;
  potentialEstimate: number;
  tacticalFit: number;
  pros: string[];
  cons: string[];
  recommendation: 'sign' | 'monitor' | 'avoid';
}

export type TrainingFocusType =
  | 'balanced' | 'attacking' | 'defending' | 'technical' | 'tactical'
  | 'physical' | 'mental' | 'goalkeeping' | 'setPieces'
  | 'matchPrep' | 'recovery' | 'rest';

export interface TrainingScheduleDay {
  dayIndex: number; // 0=Mon..6=Sun
  dayName: string;
  morning: TrainingFocusType;
  afternoon: TrainingFocusType;
}

export interface TrainingPlan {
  intensity: 'low' | 'normal' | 'high';
  days: TrainingScheduleDay[];
  lastReportSummary: string;
  cohesionGain: number;
  injuryRiskLevel: 'low' | 'moderate' | 'high';
}

export interface FinanceTransaction {
  id: string;
  clubId: string;
  date: string;
  category:
    | 'matchday' | 'sponsor' | 'broadcast' | 'prize' | 'merchandise'
    | 'transfer_in' | 'transfer_out' | 'wages' | 'staff_wages' | 'contract_bonus'
    | 'facility' | 'agent_fee' | 'tax' | 'loan_interest' | 'loan_repayment' | 'other';
  amount: number; // positive = income, negative = expense
  description: string;
  balanceAfter: number;
}

export type NewsCategory = 'club' | 'match' | 'transfer' | 'rumor' | 'injury' | 'board' | 'media' | 'youth' | 'world' | 'international';

export interface NewsChoice {
  id: string;
  label: string;
  tone: 'assertive' | 'supportive' | 'cautious' | 'defensive';
  effectSummary: string;
}

export interface NewsItem {
  id: string;
  date: string;
  category: NewsCategory;
  urgency: 'low' | 'normal' | 'urgent';
  title: string;
  body: string;
  sender?: string;
  read: boolean;
  actionRequired?: boolean;
  resolved?: boolean;
  credibility?: number; // for transfer rumors 0-100
  relatedPlayerId?: string;
  relatedClubId?: string;
  relatedMatchId?: string;
  choices?: NewsChoice[];
}

export interface NationalTeam {
  id: string;
  canonicalId: string;
  name: string;
  region: string;
  fifaRanking: number;
  points: number;
  reputation: number;
  managerName: string;
  isUserManaged?: boolean;
  color: string;
  squadIds: string[];
  recentResults: string[];
}

export interface AwardRecord {
  season: number;
  competition: string;
  awardName: string;
  winnerName: string;
  clubName: string;
  statLabel: string;
}

export interface SeasonArchive {
  season: number;
  leagueId: string;
  leagueName: string;
  champion: string;
  runnerUp: string;
  promoted: string[];
  relegated: string[];
  topScorer: { name: string; club: string; goals: number };
  topAssists: { name: string; club: string; assists: number };
  bestPlayer: { name: string; club: string; rating: number };
  userFinish?: number;
  userPoints?: number;
}

export interface ManagerProfile {
  name: string;
  nationality: string;
  age: number;
  license: 'none' | 'national_c' | 'national_a' | 'continental_pro';
  experience: 'sunday' | 'semi_pro' | 'former_pro' | 'international';
  philosophy: Club['philosophy'];
  reputation: number; // 1-100
  mediaRelation: number; // 0-100
  careerMatches: number;
  careerWins: number;
  careerDraws: number;
  careerLosses: number;
  trophies: Array<{ season: number; title: string; club: string }>;
  clubHistory: Array<{ clubName: string; fromSeason: number; toSeason?: number; winPct: number }>;
  hallOfFamePoints: number;
  isUnemployed: boolean;
  isRetired: boolean;
  salary: number;
}

export interface JobVacancy {
  id: string;
  clubId: string;
  clubName: string;
  leagueName: string;
  reputation: number;
  balance: number;
  transferBudget: number;
  minManagerReputation: number;
  reason: string;
}

export interface OptionFilePatch {
  id: string;
  name: string;
  type: 'base_db' | 'delta_patch' | 'asset_pack';
  version: string;
  author: string;
  description: string;
  enabled: boolean;
  priority: number;
  appliedAt: string;
  summary: string;
  changesCount: number;
  payload: unknown;
  conflicts: string[];
}

export interface AppSettings {
  theme: 'dark' | 'light';
  language: LanguageCode;
  currency: CurrencyCode;
  audioEnabled: boolean;
  reducedMotion: boolean;
  visualQuality: VisualQuality;
  simDetail: 'full' | 'balanced' | 'fast';
  dashboardHiddenWidgets: string[];
  dashboardWidgetOrder: string[];
}

export interface CareerState {
  id: string;
  slotIndex: number;
  name: string;
  mode: CareerMode;
  difficulty: DifficultyLevel;
  databaseVersion: string;
  schemaVersion: number;
  currentDate: string;
  season: number;
  currentWeek: number;
  userClubId: string;
  userLeagueId: string;
  createdAt: string;
  updatedAt: string;
  masterSeed: number;
  manager: ManagerProfile;
  leagues: League[];
  clubs: Club[];
  players: Player[];
  staff: StaffMember[];
  facilities: Facility[];
  tactics: TacticPreset[];
  activeTacticId: string;
  fixtures: MatchFixture[];
  transfers: TransferOffer[];
  transferHistory: TransferRecord[];
  shortlistIds: string[];
  scoutingAssignments: ScoutingAssignment[];
  scoutReports: ScoutReport[];
  training: TrainingPlan;
  financeLedger: FinanceTransaction[];
  news: NewsItem[];
  nationalTeams: NationalTeam[];
  awards: AwardRecord[];
  seasonArchives: SeasonArchive[];
  jobVacancies: JobVacancy[];
  optionFiles: OptionFilePatch[];
  activityLog: Array<{ date: string; text: string }>;
  backupReminderDue?: boolean;
  pendingSeasonSummary?: SeasonArchive | null;
  assets?: VisualAsset[];
}

export interface CareerSummaryMeta {
  id: string;
  slotIndex: number;
  name: string;
  managerName: string;
  clubName: string;
  leagueName: string;
  currentDate: string;
  season: number;
  mode: CareerMode;
  databaseVersion: string;
  schemaVersion: number;
  updatedAt: string;
}

export type AppView =
  | 'dashboard'
  | 'inbox'
  | 'squad'
  | 'tactics'
  | 'match'
  | 'transfers'
  | 'training'
  | 'club'
  | 'competitions'
  | 'mods';
