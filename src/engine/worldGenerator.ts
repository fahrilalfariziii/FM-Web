import { SeededRng, clamp } from './prng';
import { createDefaultTacticPresets } from './tacticsEngine';
import {
  generateContinentalGroupFixtures,
  generateDomesticCupFixtures,
  generateInternationalFixtures,
  generateInternationalQualificationFixtures,
  generateLeagueFixtures,
} from './competitionEngine';
import { ensureTransferMarketListings } from './transferEngine';
import type {
  BoardObjective,
  CareerMode,
  CareerState,
  Club,
  DifficultyLevel,
  Facility,
  League,
  ManagerProfile,
  NationalTeam,
  NewsItem,
  Player,
  PlayerAttributes,
  PositionCode,
  StaffMember,
  StaffRole,
  TrainingPlan,
} from './types';

export interface WorldBlueprintLeague {
  canonicalId: string;
  name: string;
  country: string;
  tier: number;
  reputation: number;
  defaultPlayable: boolean;
  color: string;
  clubCount: number;
  varEnabled: boolean;
  maxForeignPlayers: number;
}

export const WORLD_BLUEPRINT_LEAGUES: WorldBlueprintLeague[] = [
  { canonicalId: 'lg-nus-1', name: 'Nusantara Premier', country: 'Nusantara', tier: 1, reputation: 7200, defaultPlayable: true, color: '#10b981', clubCount: 12, varEnabled: true, maxForeignPlayers: 6 },
  { canonicalId: 'lg-nus-2', name: 'Nusantara Championship', country: 'Nusantara', tier: 2, reputation: 5200, defaultPlayable: true, color: '#0ea5e9', clubCount: 10, varEnabled: false, maxForeignPlayers: 4 },
  { canonicalId: 'lg-alb-1', name: 'Albion Super League', country: 'Albion', tier: 1, reputation: 9100, defaultPlayable: true, color: '#6366f1', clubCount: 10, varEnabled: true, maxForeignPlayers: 12 },
  { canonicalId: 'lg-ibe-1', name: 'Iberia Primera', country: 'Iberia', tier: 1, reputation: 8800, defaultPlayable: false, color: '#f59e0b', clubCount: 8, varEnabled: true, maxForeignPlayers: 10 },
  { canonicalId: 'lg-val-1', name: 'Valoria Calcio', country: 'Valoria', tier: 1, reputation: 8400, defaultPlayable: false, color: '#3b82f6', clubCount: 8, varEnabled: true, maxForeignPlayers: 10 },
  { canonicalId: 'lg-sak-1', name: 'Sakura J-Division', country: 'Sakura', tier: 1, reputation: 6800, defaultPlayable: false, color: '#ec4899', clubCount: 8, varEnabled: true, maxForeignPlayers: 5 },
  { canonicalId: 'lg-sol-1', name: 'Solaria Liga', country: 'Solaria', tier: 1, reputation: 7600, defaultPlayable: false, color: '#14b8a6', clubCount: 8, varEnabled: true, maxForeignPlayers: 8 },
  { canonicalId: 'lg-nor-1', name: 'Nordica Elite', country: 'Nordica', tier: 1, reputation: 6400, defaultPlayable: false, color: '#8b5cf6', clubCount: 8, varEnabled: false, maxForeignPlayers: 7 },
];

const FIRST_NAMES_BY_COUNTRY: Record<string, string[]> = {
  Nusantara: ['Rizky', 'Bima', 'Bagas', 'Dimas', 'Arif', 'Fajar', 'Reza', 'Ilham', 'Satria', 'Naufal', 'Hendra', 'Bayu', 'Aditya', 'Dafa', 'Raka', 'Farhan', 'Yoga', 'Surya', 'Taufik', 'Kurnia'],
  Albion: ['Oliver', 'Harry', 'Jack', 'George', 'Noah', 'Liam', 'Mason', 'Ethan', 'Callan', 'Owen', 'Luke', 'Ben', 'Sam', 'Charlie', 'Declan'],
  Iberia: ['Mateo', 'Lucas', 'Diego', 'Hugo', 'Carlos', 'Adrian', 'Sergio', 'Javier', 'Pablo', 'Raul', 'Alvaro', 'Marco', 'Iker', 'Gael'],
  Valoria: ['Lorenzo', 'Matteo', 'Giulio', 'Federico', 'Nicolo', 'Alessandro', 'Andrea', 'Davide', 'Simone', 'Filippo', 'Marco', 'Luca'],
  Sakura: ['Haruto', 'Ren', 'Yuto', 'Sota', 'Kaito', 'Takumi', 'Daiki', 'Shun', 'Riku', 'Kota', 'Kazuki', 'Kenji'],
  Solaria: ['Gabriel', 'Rafael', 'Tiago', 'Bruno', 'Felipe', 'Gustavo', 'Eduardo', 'Henrique', 'Vinicius', 'Joao', 'Andre'],
  Nordica: ['Erik', 'Lukas', 'Emil', 'Jonas', 'Mikkel', 'Soren', 'Anders', 'Henrik', 'Mads', 'Filip', 'Oskar'],
};

const LAST_NAMES_BY_COUNTRY: Record<string, string[]> = {
  Nusantara: ['Pratama', 'Saputra', 'Wijaya', 'Santoso', 'Kurniawan', 'Hidayat', 'Nugroho', 'Setiawan', 'Ramadhan', 'Gunawan', 'Maulana', 'Fauzi', 'Permana', 'Susanto', 'Hakim', 'Putra', 'Utama', 'Firmansyah'],
  Albion: ['Cole', 'Carter', 'Ward', 'Hayes', 'Bennett', 'Price', 'Foster', 'Parker', 'Brooks', 'Turner', 'Bell', 'Gray', 'Barnes', 'Shaw'],
  Iberia: ['Navarro', 'Ramos', 'Morales', 'Serrano', 'Torres', 'Vargas', 'Mendez', 'Ruiz', 'Ortega', 'Castro', 'Silva', 'Delgado'],
  Valoria: ['Romano', 'Conti', 'Ricci', 'Greco', 'Bianchi', 'Moretti', 'Barbieri', 'Galli', 'Esposito', 'Ferrari', 'Lombardi'],
  Sakura: ['Tanaka', 'Sato', 'Suzuki', 'Takahashi', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato'],
  Solaria: ['Almeida', 'Santos', 'Oliveira', 'Pereira', 'Costa', 'Mendes', 'Ribeiro', 'Nunes', 'Ferreira', 'Teixeira'],
  Nordica: ['Lindholm', 'Hansen', 'Nystrom', 'Solberg', 'Berg', 'Dahl', 'Holm', 'Bakke', 'Larsen', 'Strand'],
};

const CLUB_NAMES_BY_LEAGUE: Record<string, Array<{ name: string; short: string; city: string; p: string; s: string; stadium: string }>> = {
  'lg-nus-1': [
    { name: 'Garuda Nusantara FC', short: 'GNF', city: 'Jakarta', p: '#dc2626', s: '#ffffff', stadium: 'Stadion Utama Senayan' },
    { name: 'Bandung Biru United', short: 'BBU', city: 'Bandung', p: '#1d4ed8', s: '#facc15', stadium: 'Gelora Lautan Api' },
    { name: 'Surabaya Putra FC', short: 'SPU', city: 'Surabaya', p: '#16a34a', s: '#ffffff', stadium: 'Stadion Bung Karno Timur' },
    { name: 'Bali Dewata FC', short: 'BDF', city: 'Gianyar', p: '#b91c1c', s: '#0f172a', stadium: 'Stadion Kapten Dipta' },
    { name: 'Makassar Bahari', short: 'MKB', city: 'Makassar', p: '#991b1b', s: '#f8fafc', stadium: 'Stadion Mattoanging' },
    { name: 'Medan Harimau', short: 'MDH', city: 'Medan', p: '#15803d', s: '#fef08a', stadium: 'Stadion Teladan Baru' },
    { name: 'Solo Keraton FC', short: 'SKF', city: 'Surakarta', p: '#be123c', s: '#f8fafc', stadium: 'Stadion Manahan' },
    { name: 'Borneo Khatulistiwa', short: 'BKH', city: 'Samarinda', p: '#ea580c', s: '#1e293b', stadium: 'Stadion Segiri' },
    { name: 'Semarang Tugu FC', short: 'STF', city: 'Semarang', p: '#0369a1', s: '#f8fafc', stadium: 'Stadion Jatidiri' },
    { name: 'Malang Singa FC', short: 'MSF', city: 'Malang', p: '#2563eb', s: '#ffffff', stadium: 'Stadion Kanjuruhan' },
    { name: 'Yogyakarta Mataram', short: 'YGM', city: 'Yogyakarta', p: '#0f172a', s: '#e2e8f0', stadium: 'Stadion Mandala Krida' },
    { name: 'Palembang Sriwijaya', short: 'PSW', city: 'Palembang', p: '#d97706', s: '#111827', stadium: 'Stadion Jakabaring' },
  ],
  'lg-nus-2': [
    { name: 'Bekasi Patriot FC', short: 'BPF', city: 'Bekasi', p: '#059669', s: '#ffffff', stadium: 'Stadion Chandrabhaga' },
    { name: 'Tangerang Benteng', short: 'TGB', city: 'Tangerang', p: '#7c3aed', s: '#f8fafc', stadium: 'Stadion Benteng' },
    { name: 'Bogor Pajajaran', short: 'BGP', city: 'Bogor', p: '#0d9488', s: '#ffffff', stadium: 'Stadion Pakansari' },
    { name: 'Cirebon Wali FC', short: 'CWF', city: 'Cirebon', p: '#0284c7', s: '#fef08a', stadium: 'Stadion Bima' },
    { name: 'Padang Minang FC', short: 'PMF', city: 'Padang', p: '#dc2626', s: '#facc15', stadium: 'Stadion Agus Salim' },
    { name: 'Lampung Siger FC', short: 'LSF', city: 'Lampung', p: '#ca8a04', s: '#0f172a', stadium: 'Stadion Sumpah Pemuda' },
    { name: 'Manado Kawanua', short: 'MNK', city: 'Manado', p: '#2563eb', s: '#ef4444', stadium: 'Stadion Klabat' },
    { name: 'Balikpapan Teluk', short: 'BPT', city: 'Balikpapan', p: '#1d4ed8', s: '#e2e8f0', stadium: 'Stadion Batakan' },
    { name: 'Jayapura Timur FC', short: 'JTF', city: 'Jayapura', p: '#111827', s: '#ef4444', stadium: 'Stadion Lukas Enembe' },
    { name: 'Pontianak Equator', short: 'PTE', city: 'Pontianak', p: '#166534', s: '#f8fafc', stadium: 'Stadion Sultan Syarif' },
  ],
  'lg-alb-1': [
    { name: 'Northbridge City', short: 'NBC', city: 'Northbridge', p: '#38bdf8', s: '#ffffff', stadium: 'Eastbank Arena' },
    { name: 'Redham Athletic', short: 'RHA', city: 'Redham', p: '#dc2626', s: '#f8fafc', stadium: 'Ironbridge Ground' },
    { name: 'Royal Thames FC', short: 'RTF', city: 'Westminster', p: '#1e3a8a', s: '#ffffff', stadium: 'Thames Park' },
    { name: 'Mersey Harbor FC', short: 'MHF', city: 'Mersey', p: '#b91c1c', s: '#fde047', stadium: 'Dockside Stadium' },
    { name: 'Highbury Rovers', short: 'HBR', city: 'Highbury', p: '#e11d48', s: '#f8fafc', stadium: 'Cannon Field' },
    { name: 'Whitevale Spurs', short: 'WVS', city: 'Whitevale', p: '#0f172a', s: '#f8fafc', stadium: 'Whitevale Lane' },
    { name: 'Tyneport United', short: 'TPU', city: 'Tyneport', p: '#111827', s: '#e2e8f0', stadium: 'St. James Quay' },
    { name: 'Midland Villa', short: 'MDV', city: 'Midland', p: '#7f1d1d', s: '#38bdf8', stadium: 'Holte Meadow' },
    { name: 'Albion Brighton', short: 'ABR', city: 'Brighton', p: '#2563eb', s: '#f8fafc', stadium: 'Southcoast Bowl' },
    { name: 'Crownshire FC', short: 'CSF', city: 'Crownshire', p: '#065f46', s: '#fef08a', stadium: 'Royal Oak Stadium' },
  ],
  'lg-ibe-1': [
    { name: 'Real Castilla FC', short: 'RCF', city: 'Castilla', p: '#f8fafc', s: '#6366f1', stadium: 'Estadio Imperial' },
    { name: 'Catalonia Blau', short: 'CTB', city: 'Catalonia', p: '#1d4ed8', s: '#b91c1c', stadium: 'Estadi Marina' },
    { name: 'Atletico Meseta', short: 'ATM', city: 'Meseta', p: '#dc2626', s: '#ffffff', stadium: 'Estadio del Sol' },
    { name: 'Andalusia Sur CF', short: 'ASC', city: 'Sevilla', p: '#ffffff', s: '#dc2626', stadium: 'Estadio Guadalquivir' },
    { name: 'Turia Costa CF', short: 'TCC', city: 'Turia', p: '#f97316', s: '#0f172a', stadium: 'Arena Turia' },
    { name: 'Cantabria Norte AC', short: 'CNA', city: 'Biscay', p: '#b91c1c', s: '#ffffff', stadium: 'San Ignacio Field' },
    { name: 'Solis Yellow CF', short: 'SYC', city: 'Castellon', p: '#eab308', s: '#1e3a8a', stadium: 'Arena Solis' },
    { name: 'Andalusia Verde CF', short: 'AVC', city: 'Andalusia', p: '#16a34a', s: '#ffffff', stadium: 'Estadio Palmera' },
  ],
  'lg-val-1': [
    { name: 'Lombardia Blu FC', short: 'LBF', city: 'Milano', p: '#1d4ed8', s: '#0f172a', stadium: 'Stadio Naviglio' },
    { name: 'Piemonte Bianconeri', short: 'PBN', city: 'Torino', p: '#0f172a', s: '#f8fafc', stadium: 'Alpi Arena' },
    { name: 'Lombardia Rossi AC', short: 'LRA', city: 'Milano', p: '#b91c1c', s: '#0f172a', stadium: 'Stadio Brera' },
    { name: 'Campania Azzurro', short: 'CAZ', city: 'Napoli', p: '#0ea5e9', s: '#ffffff', stadium: 'Stadio Vesuvio' },
    { name: 'Lazio Imperiale', short: 'LZI', city: 'Roma', p: '#991b1b', s: '#f59e0b', stadium: 'Stadio Tiber' },
    { name: 'Tevere Celeste', short: 'TVC', city: 'Roma', p: '#38bdf8', s: '#ffffff', stadium: 'Stadio Foro' },
    { name: 'Toscana Viola AC', short: 'TVA', city: 'Firenze', p: '#7c3aed', s: '#ffffff', stadium: 'Stadio Arno' },
    { name: 'Orobica Dea AC', short: 'ODA', city: 'Bergamo', p: '#1e40af', s: '#0f172a', stadium: 'Stadio Orobico' },
  ],
  'lg-sak-1': [
    { name: 'Kanto Bay Front', short: 'KBF', city: 'Tokyo', p: '#1d4ed8', s: '#ef4444', stadium: 'Kanto Dome' },
    { name: 'Kansai Sakura SC', short: 'KSS', city: 'Osaka', p: '#ec4899', s: '#1e293b', stadium: 'Kansai Park' },
    { name: 'Minato Port FC', short: 'MPF', city: 'Yokohama', p: '#2563eb', s: '#f8fafc', stadium: 'Harbor Stadium' },
    { name: 'Tamagawa Surge', short: 'TMS', city: 'Kawasaki', p: '#0ea5e9', s: '#0f172a', stadium: 'Tamagawa Arena' },
    { name: 'Aichi Crimson', short: 'ACR', city: 'Nagoya', p: '#b91c1c', s: '#facc15', stadium: 'Aichi Field' },
    { name: 'Harbor Maritime', short: 'HMT', city: 'Kobe', p: '#7f1d1d', s: '#ffffff', stadium: 'Misaki Ground' },
    { name: 'Musashi Red Pulse', short: 'MRP', city: 'Saitama', p: '#dc2626', s: '#111827', stadium: 'Kanto North Arena' },
    { name: 'Setouchi Arrow', short: 'STA', city: 'Hiroshima', p: '#7e22ce', s: '#f8fafc', stadium: 'Peace Field' },
  ],
  'lg-sol-1': [
    { name: 'Douro Azul FC', short: 'DAF', city: 'Porto', p: '#1d4ed8', s: '#f8fafc', stadium: 'Estadio do Norte' },
    { name: 'Tejo Encarnado', short: 'TJE', city: 'Lisboa', p: '#dc2626', s: '#f8fafc', stadium: 'Estadio Atlantico' },
    { name: 'Tejo Verde SC', short: 'TVS', city: 'Lisboa', p: '#16a34a', s: '#f8fafc', stadium: 'Estadio Tejo' },
    { name: 'Minho Guerra FC', short: 'MGF', city: 'Braga', p: '#b91c1c', s: '#fef08a', stadium: 'Pedreira Arena' },
    { name: 'Mondego Academica', short: 'MGA', city: 'Coimbra', p: '#0f172a', s: '#ffffff', stadium: 'Estadio Cidade' },
    { name: 'Faro Sul SC', short: 'FRS', city: 'Faro', p: '#eab308', s: '#0f172a', stadium: 'Algarve Bowl' },
    { name: 'Sado Vitoria CF', short: 'SVC', city: 'Setubal', p: '#059669', s: '#ffffff', stadium: 'Estadio do Sado' },
    { name: 'Castelo Preto SC', short: 'CPS', city: 'Guimaraes', p: '#334155', s: '#f8fafc', stadium: 'Afonso Ground' },
  ],
  'lg-nor-1': [
    { name: 'Fjordhaven BK', short: 'FJB', city: 'Bergen', p: '#dc2626', s: '#f8fafc', stadium: 'Fjord Arena' },
    { name: 'Nordic Star FF', short: 'NSF', city: 'Stockholm', p: '#1d4ed8', s: '#facc15', stadium: 'Solna Park' },
    { name: 'Skagerrak United', short: 'SKU', city: 'Oslo', p: '#1e3a8a', s: '#ef4444', stadium: 'Akershus Ground' },
    { name: 'Oresund Lion FC', short: 'OLF', city: 'Copenhagen', p: '#f8fafc', s: '#1d4ed8', stadium: 'Oresund Dome' },
    { name: 'Westcoast IF', short: 'WCI', city: 'Gothenburg', p: '#0284c7', s: '#f8fafc', stadium: 'Skagerrak Arena' },
    { name: 'Scania Sky Blue', short: 'SSB', city: 'Malmo', p: '#38bdf8', s: '#ffffff', stadium: 'Scania Park' },
    { name: 'Jutland Bay FC', short: 'JBF', city: 'Aarhus', p: '#0f172a', s: '#f8fafc', stadium: 'Ceres Field' },
    { name: 'Bothnia Frost', short: 'BTF', city: 'Helsinki', p: '#2563eb', s: '#e2e8f0', stadium: 'Baltic Arena' },
  ],
};

function generateAttributesForPosition(pos: PositionCode, ca: number, rng: SeededRng): PlayerAttributes {
  const base = clamp(Math.round(ca / 10), 4, 19);
  const v = (offset: number) => clamp(base + offset + rng.int(-2, 2), 2, 20);
  const isGk = pos === 'GK';
  const isDef = ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(pos);
  const isMid = ['DM', 'CM', 'LM', 'RM', 'AM'].includes(pos);
  const isFwd = ['LW', 'RW', 'ST'].includes(pos);

  return {
    finishing: v(isFwd ? 3 : pos === 'AM' ? 1 : isGk ? -7 : -3),
    passing: v(isMid ? 3 : pos === 'CB' ? 0 : isGk ? -2 : 0),
    dribbling: v(isFwd || pos === 'AM' || pos === 'LW' || pos === 'RW' ? 3 : isDef ? -2 : -5),
    firstTouch: v(isMid || isFwd ? 2 : -1),
    crossing: v(['LB', 'RB', 'LWB', 'RWB', 'LM', 'RM', 'LW', 'RW'].includes(pos) ? 3 : -3),
    longShots: v(isMid || isFwd ? 1 : -3),
    tackling: v(isDef || pos === 'DM' ? 3 : isFwd ? -5 : -1),
    marking: v(isDef || pos === 'DM' ? 3 : -3),
    heading: v(pos === 'CB' || pos === 'ST' ? 3 : -1),
    setPieces: v(isMid ? 1 : -2),

    decisions: v(1),
    vision: v(isMid || pos === 'AM' ? 3 : 0),
    positioning: v(isDef || pos === 'DM' ? 3 : 0),
    composure: v(isFwd || pos === 'CB' || isMid ? 1 : 0),
    anticipation: v(1),
    workRate: v(pos === 'CM' || pos === 'DM' ? 2 : 0),
    aggression: v(isDef || pos === 'DM' ? 2 : 0),
    leadership: v(rng.int(-3, 3)),
    offTheBall: v(isFwd || isMid ? 2 : -2),
    teamwork: v(1),

    pace: v(isFwd || ['LB', 'RB', 'LWB', 'RWB'].includes(pos) ? 2 : pos === 'CB' ? -1 : -3),
    acceleration: v(isFwd ? 2 : 0),
    stamina: v(isMid || ['LWB', 'RWB'].includes(pos) ? 2 : 0),
    strength: v(pos === 'CB' || pos === 'ST' ? 2 : -1),
    agility: v(isFwd || isGk ? 2 : 0),
    naturalFitness: v(1),

    reflexes: v(isGk ? 4 : -10),
    handling: v(isGk ? 4 : -10),
    diving: v(isGk ? 4 : -10),
    kicking: v(isGk ? 3 : -8),
    oneOnOnes: v(isGk ? 3 : -10),
    commandArea: v(isGk ? 3 : -10),
  };
}

export function generatePlayer(
  rng: SeededRng,
  index: number,
  clubId: string | null,
  country: string,
  pos: PositionCode,
  targetCa: number,
  startDate: string,
  isYouth = false,
  shirtNumber = 1
): Player {
  const fNames = FIRST_NAMES_BY_COUNTRY[country] ?? FIRST_NAMES_BY_COUNTRY.Nusantara;
  const lNames = LAST_NAMES_BY_COUNTRY[country] ?? LAST_NAMES_BY_COUNTRY.Nusantara;
  const name = `${rng.pick(fNames)} ${rng.pick(lNames)}`;
  const age = isYouth ? rng.int(15, 17) : rng.int(18, 33);
  const birthYear = parseInt(startDate.slice(0, 4), 10) - age;
  const birthMonth = String(rng.int(1, 12)).padStart(2, '0');
  const birthDay = String(rng.int(1, 28)).padStart(2, '0');

  const ca = clamp(Math.round(targetCa + rng.normal(0, isYouth ? 8 : 11)), isYouth ? 55 : 70, 192);
  const pa = clamp(Math.round(ca + (age <= 21 ? rng.int(16, 48) : age <= 24 ? rng.int(6, 22) : rng.int(0, 5))), ca, 198);
  const attrs = generateAttributesForPosition(pos, ca, rng);

  const secondaryMap: Record<PositionCode, PositionCode[]> = {
    GK: [],
    CB: ['DM'],
    LB: ['LWB', 'LM'],
    RB: ['RWB', 'RM'],
    LWB: ['LB', 'LM', 'LW'],
    RWB: ['RB', 'RM', 'RW'],
    DM: ['CM', 'CB'],
    CM: ['DM', 'AM'],
    LM: ['LW', 'CM'],
    RM: ['RW', 'CM'],
    AM: ['CM', 'ST'],
    LW: ['LM', 'ST', 'RW'],
    RW: ['RM', 'ST', 'LW'],
    ST: ['LW', 'RW', 'AM'],
  };

  const ageFactor = age <= 24 ? 1.35 : age <= 28 ? 1.05 : age <= 31 ? 0.68 : 0.35;
  const marketValue = Math.round(Math.pow(ca / 100, 3.6) * 2_200_000 * ageFactor);
  const wage = Math.round(clamp(marketValue * 0.0042 + 1200, 800, 280_000));
  const endYear = parseInt(startDate.slice(0, 4), 10) + rng.int(1, 4);

  const canonicalId = `plr-${String(index).padStart(6, '0')}`;
  return {
    id: canonicalId,
    canonicalId,
    name,
    birthDate: `${birthYear}-${birthMonth}-${birthDay}`,
    age,
    nationality: rng.chance(0.84) ? country : rng.pick(Object.keys(FIRST_NAMES_BY_COUNTRY)),
    heightCm: pos === 'GK' || pos === 'CB' ? rng.int(183, 196) : rng.int(167, 187),
    weightKg: rng.int(63, 88),
    primaryPosition: pos,
    secondaryPositions: secondaryMap[pos].filter(() => rng.chance(0.6)),
    preferredFoot: rng.weightedPick(['right', 'left', 'both'] as const, [65, 25, 10]),
    clubId,
    shirtNumber,
    homegrown: rng.chance(0.45),
    isYouth,
    isRegistered: !isYouth,
    squadRole: ca >= targetCa + 12 ? 'star' : ca >= targetCa ? 'important' : isYouth ? 'youth' : rng.chance(0.5) ? 'regular' : 'squad',
    transferListed: false,
    loanListed: false,
    askingPrice: Math.round(marketValue * rng.float(1.1, 1.35)),
    marketValue,
    currentAbility: ca,
    potentialAbility: pa,
    attributes: attrs,
    hidden: {
      consistency: rng.int(7, 18),
      bigMatches: rng.int(7, 18),
      injuryProneness: rng.int(4, 15),
      versatility: rng.int(6, 17),
      adaptability: rng.int(7, 17),
      dirtiness: rng.int(4, 14),
    },
    personality: {
      professionalism: rng.int(8, 19),
      ambition: rng.int(8, 19),
      loyalty: rng.int(7, 18),
      temperament: rng.int(7, 18),
      sportsmanship: rng.int(8, 18),
    },
    fitness: rng.int(88, 100),
    sharpness: rng.int(72, 92),
    fatigue: rng.int(0, 12),
    morale: rng.int(68, 86),
    happiness: rng.int(68, 86),
    managerRelation: rng.int(55, 78),
    socialGroup: age >= 28 ? 'senior' : isYouth ? 'youth' : rng.chance(0.6) ? 'core' : 'international',
    injury: null,
    injuryHistory: [],
    yellowAccumulated: 0,
    suspendedMatches: 0,
    trainingFocus: 'balanced',
    promises: [],
    stats: {
      season: parseInt(startDate.slice(0, 4), 10),
      appearances: 0,
      minutes: 0,
      goals: 0,
      assists: 0,
      xg: 0,
      xa: 0,
      shots: 0,
      shotsOnTarget: 0,
      keyPasses: 0,
      passesCompleted: 0,
      passesAttempted: 0,
      tackles: 0,
      interceptions: 0,
      saves: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      motm: 0,
      ratingSum: 0,
    },
    intlCaps: age > 22 && ca > 135 ? rng.int(1, 35) : 0,
    intlGoals: age > 22 && ca > 135 && ['ST', 'LW', 'RW', 'AM'].includes(pos) ? rng.int(0, 12) : 0,
    careerHistory: [],
    devHistory: [{ date: startDate, ca, value: marketValue, morale: 75 }],
    lastFiveRatings: [],
    recentForm: 'average',
    scoutKnowledge: 25,
    contract: {
      wage,
      startDate: `${parseInt(startDate.slice(0, 4), 10) - 1}-07-01`,
      endDate: `${endYear}-06-30`,
      releaseClause: Math.round(marketValue * 2.1),
      appearanceBonus: Math.round(wage * 0.08),
      goalBonus: ['ST', 'LW', 'RW', 'AM'].includes(pos) ? Math.round(wage * 0.12) : Math.round(wage * 0.04),
      assistBonus: ['AM', 'LW', 'RW', 'CM', 'LM', 'RM'].includes(pos) ? Math.round(wage * 0.09) : Math.round(wage * 0.03),
      cleanSheetBonus: ['GK', 'CB', 'LB', 'RB'].includes(pos) ? Math.round(wage * 0.1) : 0,
      loyaltyBonus: Math.round(wage * 4),
      signingOnFee: Math.round(wage * 6),
      agentFee: Math.round(wage * 2),
      agentName: `${rng.pick(FIRST_NAMES_BY_COUNTRY.Albion)} ${rng.pick(LAST_NAMES_BY_COUNTRY.Albion)} Sports`,
      sellOnClausePct: 0,
      negotiationStatus: 'idle',
    },
  };
}

function generateClubSquad(rng: SeededRng, club: Club, league: League, startDate: string, nextIdxRef: { val: number }): Player[] {
  const targetCa = clamp(Math.round((league.reputation / 10000) * 105 + (club.reputation / 10000) * 65), 88, 162);
  const positions: PositionCode[] = [
    'GK', 'GK', 'GK',
    'LB', 'LB', 'CB', 'CB', 'CB', 'CB', 'RB', 'RB',
    'DM', 'DM', 'CM', 'CM', 'CM', 'AM', 'LW', 'LW', 'RW', 'RW',
    'ST', 'ST',
  ];
  return positions.map((pos, i) => {
    const isYouth = i === 2 || i === 16 && rng.chance(0.4);
    const p = generatePlayer(rng, nextIdxRef.val++, club.id, league.country, pos, isYouth ? targetCa - 34 : targetCa, startDate, isYouth, i + 1);
    return p;
  });
}

function generateStaffForClub(rng: SeededRng, club: Club, country: string, startDate: string): StaffMember[] {
  const roles: StaffRole[] = [
    'assistant_manager',
    'director_of_football',
    'head_of_youth',
    'chief_scout',
    'scout',
    'fitness_coach',
    'gk_coach',
    'tactical_coach',
    'head_physio',
    'data_analyst',
  ];
  const fNames = FIRST_NAMES_BY_COUNTRY[country] ?? FIRST_NAMES_BY_COUNTRY.Nusantara;
  const lNames = LAST_NAMES_BY_COUNTRY[country] ?? LAST_NAMES_BY_COUNTRY.Nusantara;
  const baseRating = clamp(Math.round(club.reputation / 620), 6, 17);

  return roles.map((role, idx) => ({
    id: `${club.id}-st-${idx}`,
    canonicalId: `stf-${club.canonicalId}-${role}`,
    clubId: club.id,
    name: `${rng.pick(fNames)} ${rng.pick(lNames)}`,
    nationality: country,
    age: rng.int(32, 62),
    role,
    rating: clamp(baseRating + rng.int(-2, 3), 5, 20),
    coaching: clamp(baseRating + rng.int(-2, 3), 5, 20),
    tactical: clamp(baseRating + rng.int(-2, 3), 5, 20),
    judging: clamp(baseRating + rng.int(-2, 3), 5, 20),
    medical: clamp(baseRating + rng.int(-2, 3), 5, 20),
    motivation: clamp(baseRating + rng.int(-2, 3), 5, 20),
    reputation: clamp(Math.round(club.reputation / 110), 15, 95),
    wage: Math.round(club.reputation * 0.45 + rng.int(1200, 5000)),
    contractEnd: `${parseInt(startDate.slice(0, 4), 10) + rng.int(1, 3)}-06-30`,
    personality: rng.pick(['Analitis', 'Motivator', 'Disiplin', 'Visioner', 'Pragmatis']),
  }));
}

export function createDefaultTrainingPlan(): TrainingPlan {
  return {
    intensity: 'normal',
    lastReportSummary: 'Skuad memulai pramusim dengan beban kerja seimbang dan fokus pada kebugaran dasar.',
    cohesionGain: 2,
    injuryRiskLevel: 'low',
    days: [
      { dayIndex: 0, dayName: 'Senin', morning: 'physical', afternoon: 'tactical' },
      { dayIndex: 1, dayName: 'Selasa', morning: 'technical', afternoon: 'attacking' },
      { dayIndex: 2, dayName: 'Rabu', morning: 'defending', afternoon: 'setPieces' },
      { dayIndex: 3, dayName: 'Kamis', morning: 'tactical', afternoon: 'matchPrep' },
      { dayIndex: 4, dayName: 'Jumat', morning: 'goalkeeping', afternoon: 'recovery' },
      { dayIndex: 5, dayName: 'Sabtu', morning: 'matchPrep', afternoon: 'rest' },
      { dayIndex: 6, dayName: 'Minggu', morning: 'recovery', afternoon: 'rest' },
    ],
  };
}

export interface CreateWorldOptions {
  slotIndex: number;
  careerName: string;
  mode: CareerMode;
  difficulty: DifficultyLevel;
  managerName: string;
  managerNationality: string;
  managerAge: number;
  managerLicense: ManagerProfile['license'];
  managerExperience: ManagerProfile['experience'];
  managerPhilosophy: Club['philosophy'];
  playableLeagueIds: string[];
  selectedClubCanonicalId?: string;
  startDate?: string;
  masterSeed?: number;
}

export function generateInitialCareer(opts: CreateWorldOptions): CareerState {
  const startDate = opts.startDate ?? '2026-07-04';
  const season = parseInt(startDate.slice(0, 4), 10);
  const masterSeed = opts.masterSeed ?? Math.floor(Date.now() % 1_000_000_000);
  const rng = new SeededRng(masterSeed);

  const leagues: League[] = [];
  const clubs: Club[] = [];
  const players: Player[] = [];
  const staff: StaffMember[] = [];
  const facilities: Facility[] = [];
  const fixtures = [];

  const nextIdxRef = { val: 1 };

  for (const bp of WORLD_BLUEPRINT_LEAGUES) {
    const simMode = opts.playableLeagueIds.includes(bp.canonicalId) ? 'playable' : 'view-only';
    const league: League = {
      id: bp.canonicalId,
      canonicalId: bp.canonicalId,
      name: bp.name,
      country: bp.country,
      tier: bp.tier,
      simMode,
      reputation: bp.reputation,
      coefficient: Math.round((bp.reputation / 100) * 10) / 10,
      color: bp.color,
      clubIds: [],
      rules: {
        promotionSlots: bp.tier === 2 ? 2 : 0,
        playoffSlots: bp.tier === 2 ? 2 : 0,
        relegationSlots: bp.tier === 1 && bp.country === 'Nusantara' ? 2 : bp.tier === 1 ? 2 : 0,
        continentalSlots: bp.tier === 1 ? 3 : 0,
        tieBreakers: ['goalDiff', 'goalsFor', 'headToHead', 'wins'],
        maxForeignPlayers: bp.maxForeignPlayers,
        minHomegrown: 4,
        u21SlotsRequired: 2,
        prizeMoneyChampion: Math.round(bp.reputation * 950),
        prizeMoneyPerPlace: Math.round(bp.reputation * 180),
        varEnabled: bp.varEnabled,
        transferWindowMonths: [1, 6, 7, 8],
        ffpMaxWageToRevenueRatio: 0.72,
        awayGoalsRule: false,
        subsAllowed: 5,
      },
    };
    leagues.push(league);

    const presets = CLUB_NAMES_BY_LEAGUE[bp.canonicalId] ?? [];
    for (let i = 0; i < bp.clubCount; i++) {
      const p = presets[i] ?? {
        name: `${bp.country} Club ${i + 1}`,
        short: `${bp.country.slice(0, 2).toUpperCase()}${i + 1}`,
        city: `${bp.country} City`,
        p: ['#0284c7', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0f766e'][i % 6],
        s: '#f8fafc',
        stadium: `Arena ${bp.country} ${i + 1}`,
      };
      const clubCanonicalId = `clb-${bp.canonicalId}-${i + 1}`;
      const strengthDrop = (bp.clubCount - i) / bp.clubCount;
      const reputation = clamp(Math.round(bp.reputation * (0.68 + strengthDrop * 0.36)), 1800, 9600);
      const balance = Math.round(Math.pow(reputation / 4000, 2.5) * 4_500_000);
      const transferBudget = Math.round(balance * 0.42);
      const wageBudget = Math.round(Math.max(45_000, balance * 0.018));

      const fNames = FIRST_NAMES_BY_COUNTRY[bp.country] ?? FIRST_NAMES_BY_COUNTRY.Nusantara;
      const lNames = LAST_NAMES_BY_COUNTRY[bp.country] ?? LAST_NAMES_BY_COUNTRY.Nusantara;

      const club: Club = {
        id: clubCanonicalId,
        canonicalId: clubCanonicalId,
        leagueId: league.id,
        name: p.name,
        shortName: p.short,
        country: bp.country,
        city: p.city,
        founded: rng.int(1920, 2005),
        status: bp.tier === 1 ? 'professional' : 'semi-pro',
        reputation,
        intlReputation: Math.round(reputation * 0.85),
        philosophy: rng.pick(['attacking', 'possession', 'counter', 'youth', 'pragmatic', 'direct']),
        ownerName: `${rng.pick(fNames)} ${rng.pick(lNames)} Group`,
        presidentName: `${rng.pick(fNames)} ${rng.pick(lNames)}`,
        crest: {
          primaryColor: p.p,
          secondaryColor: p.s,
          accentColor: '#facc15',
          shape: (['shield', 'circle', 'diamond', 'banner'] as const)[i % 4],
          pattern: (['stripes', 'sash', 'halves', 'solid', 'chevron'] as const)[i % 5],
          initials: p.short.slice(0, 3),
        },
        stadiumName: p.stadium,
        stadiumCapacity: Math.round(clamp(reputation * 6.5 + rng.int(-3000, 8000), 8000, 78000)),
        pitchCondition: rng.int(78, 98),
        ticketPrice: bp.country === 'Nusantara' ? rng.int(10, 24) : rng.int(28, 65),
        supporterMood: rng.int(62, 82),
        fanBase: Math.round(reputation * 48),
        rivals: i % 2 === 0 && i + 1 < bp.clubCount ? [`clb-${bp.canonicalId}-${i + 2}`] : i > 0 ? [`clb-${bp.canonicalId}-${i}`] : [],
        balance,
        transferBudget,
        wageBudget,
        financialStatus: balance > 1_000_000 ? 'healthy' : 'tight',
        boardConfidence: 72,
        boardConfidenceHistory: [{ date: startDate, value: 72 }],
        boardObjectives: [],
        boardUltimatumFailures: 0,
        boardUltimatumActive: false,
        ownerInvestmentLevel: 55,
        sponsors: [
          {
            id: `${clubCanonicalId}-sp-main`,
            name: `${bp.country} Air & Mobility`,
            type: 'main',
            annualValue: Math.round(reputation * 420),
            endDate: `${season + 2}-06-30`,
          },
          {
            id: `${clubCanonicalId}-sp-kit`,
            name: 'Vektor Sportwear',
            type: 'kit',
            annualValue: Math.round(reputation * 165),
            endDate: `${season + 1}-06-30`,
          },
        ],
        loans: i > 6 ? [{
          id: `${clubCanonicalId}-loan-1`,
          lender: 'Bank Pembangunan Nasional',
          principal: Math.round(balance * 0.4),
          remaining: Math.round(balance * 0.32),
          interestRatePct: 4.5,
          weeklyPayment: Math.round(balance * 0.002),
          endDate: `${season + 4}-06-30`,
        }] : [],
        delegation: {
          delegateTransfers: false,
          delegateTraining: false,
          delegatePress: false,
          delegateYouth: false,
          delegateScouting: false,
        },
        aiManagerName: `${rng.pick(fNames)} ${rng.pick(lNames)}`,
        aiManagerStyle: rng.pick(['possession', 'gegenpress', 'counter', 'direct', 'wing_play', 'balanced']),
        preferredFormation: rng.pick(['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '4-1-4-1']),
        trophies: [],
      };
      clubs.push(club);
      league.clubIds.push(club.id);

      const squad = generateClubSquad(rng, club, league, startDate, nextIdxRef);
      players.push(...squad);
      club.captainId = squad[5]?.id ?? squad[0]?.id ?? null;
      club.viceCaptainId = squad[13]?.id ?? squad[1]?.id ?? null;

      // Staff only needed in detail for playable leagues (plus top view-only)
      if (simMode === 'playable' || i < 2) {
        staff.push(...generateStaffForClub(rng, club, bp.country, startDate));
      }

      const facBase = clamp(Math.round(reputation / 1100), 2, 9);
      for (const fType of ['stadium', 'training', 'academy', 'medical', 'scouting'] as const) {
        facilities.push({
          id: `${club.id}-fac-${fType}`,
          clubId: club.id,
          type: fType,
          level: clamp(facBase + rng.int(-1, 1), 1, 10),
          condition: rng.int(74, 96),
        });
      }
    }

    const leagueClubs = clubs.filter((c) => c.leagueId === league.id);
    fixtures.push(...generateLeagueFixtures(league, leagueClubs, season, addDaysHelper(startDate, 7), masterSeed));
    if (simMode === 'playable') {
      fixtures.push(...generateDomesticCupFixtures(leagueClubs, league.name, season, startDate, masterSeed));
    }
  }

  // Generate free agents pool for transfer market depth
  for (let i = 0; i < 48; i++) {
    const pos = rng.pick(['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'] as PositionCode[]);
    const country = rng.pick(Object.keys(FIRST_NAMES_BY_COUNTRY));
    players.push(generatePlayer(rng, nextIdxRef.val++, null, country, pos, rng.int(85, 138), startDate, false, 0));
  }

  // Free agent staff pool
  for (let i = 0; i < 16; i++) {
    const country = rng.pick(Object.keys(FIRST_NAMES_BY_COUNTRY));
    const role = rng.pick([
      'assistant_manager', 'chief_scout', 'scout', 'fitness_coach',
      'gk_coach', 'tactical_coach', 'head_physio', 'head_of_youth', 'data_analyst',
    ] as StaffRole[]);
    staff.push({
      id: `st-free-${i}`,
      canonicalId: `stf-free-${i}`,
      clubId: null,
      name: `${rng.pick(FIRST_NAMES_BY_COUNTRY[country])} ${rng.pick(LAST_NAMES_BY_COUNTRY[country])}`,
      nationality: country,
      age: rng.int(31, 59),
      role,
      rating: rng.int(8, 17),
      coaching: rng.int(7, 17),
      tactical: rng.int(7, 17),
      judging: rng.int(7, 17),
      medical: rng.int(7, 17),
      motivation: rng.int(7, 17),
      reputation: rng.int(25, 82),
      wage: rng.int(2200, 14000),
      contractEnd: `${season + 2}-06-30`,
      personality: rng.pick(['Analitis', 'Motivator', 'Disiplin', 'Visioner']),
    });
  }

  const userClub =
    (opts.selectedClubCanonicalId && clubs.find((c) => c.canonicalId === opts.selectedClubCanonicalId)) ||
    clubs.find((c) => c.leagueId === opts.playableLeagueIds[0]) ||
    clubs[0];

  // User club players are fully scouted (knowledge = 100)
  for (const p of players) {
    if (p.clubId === userClub.id) p.scoutKnowledge = 100;
  }

  // Board objectives tailored to club reputation inside its league
  const userLeagueClubs = clubs.filter((c) => c.leagueId === userClub.leagueId).sort((a, b) => b.reputation - a.reputation);
  const rankInLeague = Math.max(1, userLeagueClubs.findIndex((c) => c.id === userClub.id) + 1);
  const targetFinish = Math.min(userLeagueClubs.length, Math.max(1, rankInLeague + 1));

  userClub.boardObjectives = [
    {
      id: 'obj-league',
      title: `Finis di peringkat ${targetFinish} besar atau lebih baik`,
      category: 'league',
      targetValue: targetFinish,
      currentValue: rankInLeague,
      importance: 'high',
      status: 'on_track',
    },
    {
      id: 'obj-finance',
      title: 'Jaga saldo kas klub tetap positif',
      category: 'finance',
      targetValue: 0,
      currentValue: userClub.balance,
      importance: 'high',
      status: 'on_track',
    },
    {
      id: 'obj-youth',
      title: 'Promosikan minimal 1 pemain akademi musim ini',
      category: 'youth',
      targetValue: 1,
      currentValue: 0,
      importance: 'medium',
      status: 'on_track',
    },
  ];

  const userSquad = players.filter((p) => p.clubId === userClub.id);
  const tactics = createDefaultTacticPresets(userClub.id, userSquad, userClub.preferredFormation);

  const nationalTeams: NationalTeam[] = Object.keys(FIRST_NAMES_BY_COUNTRY).map((country, idx) => {
    const natPlayers = players
      .filter((p) => p.nationality === country && !p.isYouth)
      .sort((a, b) => b.currentAbility - a.currentAbility)
      .slice(0, 18);
    return {
      id: `nt-${country.toLowerCase()}`,
      canonicalId: `nt-${country.toLowerCase()}`,
      name: `Timnas ${country}`,
      region: country === 'Nusantara' || country === 'Sakura' ? 'AFC' : country === 'Solaria' ? 'CONMEBOL' : 'UEFA',
      fifaRanking: idx + 1,
      points: Math.round(1820 - idx * 55 + rng.int(-15, 15)),
      reputation: 90 - idx * 5,
      managerName: `${rng.pick(FIRST_NAMES_BY_COUNTRY[country])} ${rng.pick(LAST_NAMES_BY_COUNTRY[country])}`,
      color: ['#dc2626', '#1e3a8a', '#eab308', '#2563eb', '#ec4899', '#16a34a', '#0ea5e9'][idx % 7],
      squadIds: natPlayers.map((p) => p.id),
      recentResults: ['W', 'D', 'W', 'L', 'W'].slice(0, 4),
      isUserManaged: country === userClub.country,
    };
  });

  const tier1Leagues = leagues.filter((l) => l.tier === 1 && l.rules.continentalSlots > 0);
  fixtures.push(
    ...generateContinentalGroupFixtures({
      entriesByLeague: tier1Leagues.map((l) => ({
        leagueId: l.id,
        clubIds: clubs
          .filter((c) => c.leagueId === l.id)
          .sort((a, b) => b.reputation - a.reputation)
          .slice(0, l.rules.continentalSlots)
          .map((c) => c.id),
      })),
      clubs,
      season,
      startDate,
      masterSeed,
    })
  );
  fixtures.push(...generateInternationalFixtures(nationalTeams, season, startDate, masterSeed));
  fixtures.push(...generateInternationalQualificationFixtures(nationalTeams, season, startDate, masterSeed));

  const initialNews: NewsItem[] = [
    {
      id: 'news-welcome',
      date: startDate,
      category: 'board',
      urgency: 'urgent',
      title: `Selamat datang di ${userClub.name}`,
      body: `Dewan direksi ${userClub.name} resmi menunjuk ${opts.managerName} sebagai manajer kepala. Target utama musim ini adalah finis di ${targetFinish} besar dan menjaga kesehatan finansial klub.`,
      sender: userClub.presidentName,
      read: false,
      actionRequired: true,
      resolved: false,
      choices: [
        { id: 'ambitious', label: 'Janji berjuang untuk gelar', tone: 'assertive', effectSummary: 'Kepercayaan dewan +4, tekanan naik' },
        { id: 'realistic', label: 'Fokus memenuhi target realistis', tone: 'supportive', effectSummary: 'Kepercayaan dewan +2, moral stabil' },
        { id: 'youth', label: 'Utamakan pengembangan akademi', tone: 'cautious', effectSummary: 'Harapan suporter stabil, moral pemain muda naik' },
      ],
    },
    {
      id: 'news-press-intro',
      date: startDate,
      category: 'media',
      urgency: 'normal',
      title: 'Konferensi Pers Perdana Musim Ini',
      body: `Jurnalis menanyakan filosofi taktik yang akan Anda terapkan bersama ${userClub.name} menjelang pekan pembuka.`,
      sender: 'Media Olahraga Nasional',
      read: false,
      actionRequired: true,
      resolved: false,
      choices: [
        { id: 'attack', label: 'Kami akan bermain menyerang & agresif', tone: 'assertive', effectSummary: 'Mood suporter +5, moral penyerang +3' },
        { id: 'compact', label: 'Disiplin taktik adalah fondasi kami', tone: 'cautious', effectSummary: 'Familiaritas taktik +2, hubungan media +2' },
        { id: 'humble', label: 'Hormati setiap lawan, fokus laga demi laga', tone: 'supportive', effectSummary: 'Hubungan media +5, moral tim +2' },
      ],
    },
    {
      id: 'news-window',
      date: startDate,
      category: 'transfer',
      urgency: 'normal',
      title: 'Bursa Transfer Musim Panas Dibuka',
      body: `Bursa transfer resmi dibuka. Gunakan menu Transfer & Scouting untuk mengirim pemandu bakat dan bernegosiasi dengan klub maupun agen.`,
      sender: 'Direktur Olahraga',
      read: false,
    },
  ];

  const baseManagerRep =
    opts.managerExperience === 'international' ? 76 :
    opts.managerExperience === 'former_pro' ? 62 :
    opts.managerExperience === 'semi_pro' ? 45 : 28;

  const manager: ManagerProfile = {
    name: opts.managerName,
    nationality: opts.managerNationality,
    age: opts.managerAge,
    license: opts.managerLicense,
    experience: opts.managerExperience,
    philosophy: opts.managerPhilosophy,
    reputation: baseManagerRep,
    mediaRelation: 60,
    careerMatches: 0,
    careerWins: 0,
    careerDraws: 0,
    careerLosses: 0,
    trophies: [],
    clubHistory: [{ clubName: userClub.name, fromSeason: season, winPct: 0 }],
    hallOfFamePoints: 0,
    isUnemployed: false,
    isRetired: false,
    salary: Math.round(userClub.wageBudget * 0.06),
  };

  for (const team of nationalTeams) {
    if (team.isUserManaged) team.managerName = manager.name;
  }

  // Seed initial job vacancies for Journeyman feel
  const otherPlayable = clubs.filter((c) => c.id !== userClub.id && opts.playableLeagueIds.includes(c.leagueId));
  const jobVacancies = rng.shuffle(otherPlayable).slice(0, 3).map((c) => {
    const l = leagues.find((lg) => lg.id === c.leagueId);
    return {
      id: `job-${c.id}`,
      clubId: c.id,
      clubName: c.name,
      leagueName: l?.name ?? '',
      reputation: c.reputation,
      balance: c.balance,
      transferBudget: c.transferBudget,
      minManagerReputation: clamp(Math.round(c.reputation / 140), 20, 82),
      reason: 'Manajer sebelumnya mengundurkan diri',
    };
  });

  const nowIso = new Date().toISOString();
  const initialState: CareerState = {
    id: `career-slot-${opts.slotIndex}-${masterSeed}`,
    slotIndex: opts.slotIndex,
    name: opts.careerName,
    mode: opts.mode,
    difficulty: opts.difficulty,
    databaseVersion: 'Clean Core 2026.1',
    schemaVersion: 3,
    currentDate: startDate,
    season,
    currentWeek: 1,
    userClubId: userClub.id,
    userLeagueId: userClub.leagueId,
    createdAt: nowIso,
    updatedAt: nowIso,
    masterSeed,
    manager,
    leagues,
    clubs,
    players,
    staff,
    facilities,
    tactics,
    activeTacticId: tactics[0].id,
    fixtures,
    transfers: [],
    transferHistory: [],
    shortlistIds: [],
    scoutingAssignments: [],
    scoutReports: [],
    training: createDefaultTrainingPlan(),
    financeLedger: [
      {
        id: 'tx-init',
        clubId: userClub.id,
        date: startDate,
        category: 'sponsor',
        amount: Math.round(userClub.sponsors[0].annualValue * 0.25),
        description: `Uang muka sponsor utama (${userClub.sponsors[0].name})`,
        balanceAfter: userClub.balance,
      },
    ],
    news: initialNews,
    nationalTeams,
    awards: [],
    seasonArchives: [],
    jobVacancies,
    assets: [],
    optionFiles: [],
    activityLog: [{ date: startDate, text: `Karier dimulai bersama ${userClub.name}` }],
  };
  ensureTransferMarketListings(initialState, rng);
  return initialState;
}

function addDaysHelper(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
