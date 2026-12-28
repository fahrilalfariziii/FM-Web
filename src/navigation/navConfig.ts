import {
  Building2,
  Globe,
  Home,
  PlayCircle,
  Settings,
  ArrowLeftRight,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { AppView } from '../engine/types';

export type NavGroupId =
  | 'home'
  | 'squad_dev'
  | 'matches'
  | 'transfers_nav'
  | 'club_mgmt'
  | 'world'
  | 'system';

export type NavRouteId =
  // 1. Beranda
  | 'home.command'
  | 'home.summary'
  | 'home.agenda'
  | 'home.inbox'
  // 2. Skuad & Pengembangan
  | 'squad.main'
  | 'squad.profile'
  | 'squad.tactics'
  | 'squad.training'
  | 'squad.academy'
  // 3. Pertandingan
  | 'match.center'
  | 'match.fixtures'
  | 'match.results'
  | 'match.standings'
  | 'match.analysis'
  // 4. Transfer & Scouting
  | 'transfer.market'
  | 'transfer.search'
  | 'transfer.scouting'
  | 'transfer.negotiations'
  | 'transfer.history'
  // 5. Manajemen Klub
  | 'club.finance'
  | 'club.wages'
  | 'club.staff'
  | 'club.facilities'
  | 'club.board'
  | 'club.supporters'
  | 'club.jobs'
  // 6. Dunia Sepak Bola
  | 'world.competitions'
  | 'world.leagues_cups'
  | 'world.clubs_nations'
  | 'world.national'
  | 'world.history'
  // 7. Data & Pengaturan
  | 'data.option_file'
  | 'data.editor'
  | 'data.saves'
  | 'data.settings';

export interface NavItemDef {
  id: NavRouteId;
  groupId: NavGroupId;
  labelId: string;
  labelEn: string;
  view: AppView;
  subTab?: string;
  hiddenInSidebar?: boolean;
  descriptionId: string;
}

export interface NavGroupDef {
  id: NavGroupId;
  labelId: string;
  labelEn: string;
  icon: LucideIcon;
  defaultRoute: NavRouteId;
  items: NavItemDef[];
}

export const NAV_GROUPS: NavGroupDef[] = [
  {
    id: 'home',
    labelId: 'Beranda',
    labelEn: 'Home',
    icon: Home,
    defaultRoute: 'home.command',
    items: [
      { id: 'home.command', groupId: 'home', labelId: 'Command Center', labelEn: 'Command Center', view: 'dashboard', subTab: 'command', descriptionId: 'Pusat komando dan ringkasan harian karier Anda.' },
      { id: 'home.summary', groupId: 'home', labelId: 'Ringkasan Klub', labelEn: 'Club Summary', view: 'dashboard', subTab: 'summary', descriptionId: 'Performa klub, identitas, keuangan, dan pemain kunci.' },
      { id: 'home.agenda', groupId: 'home', labelId: 'Agenda', labelEn: 'Agenda', view: 'dashboard', subTab: 'agenda', descriptionId: 'Jadwal mendatang, tenggat, dan keputusan mendesak.' },
      { id: 'home.inbox', groupId: 'home', labelId: 'Inbox & Media', labelEn: 'Inbox & Media', view: 'inbox', hiddenInSidebar: true, descriptionId: 'Pesan masuk, berita klub, dan konferensi pers.' },
    ],
  },
  {
    id: 'squad_dev',
    labelId: 'Skuad & Pengembangan',
    labelEn: 'Squad & Development',
    icon: Users,
    defaultRoute: 'squad.main',
    items: [
      { id: 'squad.main', groupId: 'squad_dev', labelId: 'Skuad Utama', labelEn: 'First Team', view: 'squad', subTab: 'list', descriptionId: 'Daftar pemain, depth chart, hierarki, dan registrasi.' },
      { id: 'squad.profile', groupId: 'squad_dev', labelId: 'Profil Pemain', labelEn: 'Player Profiles', view: 'squad', subTab: 'profile', descriptionId: 'Inspeksi atribut, kontrak, statistik, dan perkembangan pemain.' },
      { id: 'squad.tactics', groupId: 'squad_dev', labelId: 'Taktik & Formasi', labelEn: 'Tactics & Shape', view: 'tactics', descriptionId: 'Papan taktik interaktif, instruksi tim, peran, dan bola mati.' },
      { id: 'squad.training', groupId: 'squad_dev', labelId: 'Latihan & Kebugaran', labelEn: 'Training & Fitness', view: 'training', subTab: 'schedule', descriptionId: 'Jadwal latihan mingguan, fokus individu, dan pantauan medis.' },
      { id: 'squad.academy', groupId: 'squad_dev', labelId: 'Akademi & Pemain Muda', labelEn: 'Academy & Youth', view: 'training', subTab: 'academy', descriptionId: 'Kelola pemain muda, youth intake, dan promosi ke tim utama.' },
    ],
  },
  {
    id: 'matches',
    labelId: 'Pertandingan',
    labelEn: 'Matches',
    icon: PlayCircle,
    defaultRoute: 'match.center',
    items: [
      { id: 'match.center', groupId: 'matches', labelId: 'Match Center', labelEn: 'Match Center', view: 'match', subTab: 'center', descriptionId: 'Persiapan pra-laga, pertandingan 2D live, dan Instant Result.' },
      { id: 'match.fixtures', groupId: 'matches', labelId: 'Jadwal', labelEn: 'Fixtures', view: 'competitions', subTab: 'fixtures_upcoming', descriptionId: 'Jadwal pertandingan mendatang di liga dan piala.' },
      { id: 'match.results', groupId: 'matches', labelId: 'Hasil', labelEn: 'Results', view: 'competitions', subTab: 'fixtures_played', descriptionId: 'Hasil pertandingan yang telah dimainkan beserta akses laporan.' },
      { id: 'match.standings', groupId: 'matches', labelId: 'Klasemen', labelEn: 'Standings', view: 'competitions', subTab: 'table', descriptionId: 'Tabel klasemen liga dengan zona Eropa dan degradasi.' },
      { id: 'match.analysis', groupId: 'matches', labelId: 'Analisis Pertandingan', labelEn: 'Match Analysis', view: 'match', subTab: 'report', descriptionId: 'Shot map, linimasa xG, passing network, heatmap, dan rating.' },
    ],
  },
  {
    id: 'transfers_nav',
    labelId: 'Transfer & Scouting',
    labelEn: 'Transfers & Scouting',
    icon: ArrowLeftRight,
    defaultRoute: 'transfer.market',
    items: [
      { id: 'transfer.market', groupId: 'transfers_nav', labelId: 'Pasar Transfer', labelEn: 'Transfer Market', view: 'transfers', subTab: 'market', descriptionId: 'Pemain masuk daftar jual, bebas transfer, dan peluang pasar.' },
      { id: 'transfer.search', groupId: 'transfers_nav', labelId: 'Pencarian Pemain', labelEn: 'Player Search', view: 'transfers', subTab: 'search', descriptionId: 'Cari seluruh basis data pemain dengan filter posisi dan harga.' },
      { id: 'transfer.scouting', groupId: 'transfers_nav', labelId: 'Scouting Network', labelEn: 'Scouting Network', view: 'transfers', subTab: 'scouting', descriptionId: 'Penugasan scout, shortlist pemain, dan laporan fog-of-war.' },
      { id: 'transfer.negotiations', groupId: 'transfers_nav', labelId: 'Negosiasi & Kontrak', labelEn: 'Negotiations', view: 'transfers', subTab: 'negotiations', descriptionId: 'Pantau penawaran klub, kontrak agen, dan finalisasi transfer.' },
      { id: 'transfer.history', groupId: 'transfers_nav', labelId: 'Riwayat Transfer', labelEn: 'Transfer History', view: 'transfers', subTab: 'history', descriptionId: 'Arsip seluruh kepindahan pemain di dunia sepak bola.' },
    ],
  },
  {
    id: 'club_mgmt',
    labelId: 'Manajemen Klub',
    labelEn: 'Club Management',
    icon: Building2,
    defaultRoute: 'club.finance',
    items: [
      { id: 'club.finance', groupId: 'club_mgmt', labelId: 'Keuangan', labelEn: 'Finances', view: 'club', subTab: 'finance', descriptionId: 'Saldo kas, anggaran, harga tiket, sponsor, FFP, dan buku besar.' },
      { id: 'club.wages', groupId: 'club_mgmt', labelId: 'Manajemen Gaji', labelEn: 'Wages & Contracts', view: 'club', subTab: 'wages', descriptionId: 'Kelola gaji pemain, anggaran gaji, peringatan kontrak, dan negosiasi perpanjangan.' },
      { id: 'club.staff', groupId: 'club_mgmt', labelId: 'Staf', labelEn: 'Staff', view: 'club', subTab: 'staff', descriptionId: 'Delegasi tugas, rekrutmen, dan evaluasi staf pelatih.' },
      { id: 'club.facilities', groupId: 'club_mgmt', labelId: 'Stadion & Fasilitas', labelEn: 'Stadium & Facilities', view: 'club', subTab: 'facilities', descriptionId: 'Kapasitas stadion dan peningkatan 5 fasilitas klub.' },
      { id: 'club.board', groupId: 'club_mgmt', labelId: 'Dewan Direksi', labelEn: 'Boardroom', view: 'club', subTab: 'overview', descriptionId: 'Kepercayaan dewan, target musim, dan identitas klub.' },
      { id: 'club.supporters', groupId: 'club_mgmt', labelId: 'Suporter', labelEn: 'Supporters', view: 'club', subTab: 'supporters', descriptionId: 'Sentimen suporter, basis fans, dan dampak harga tiket.' },
      { id: 'club.jobs', groupId: 'club_mgmt', labelId: 'Karier & Lowongan', labelEn: 'Jobs & Career', view: 'club', subTab: 'jobs', descriptionId: 'Rekor manajer, lowongan mode Journeyman, atau pensiun.' },
    ],
  },
  {
    id: 'world',
    labelId: 'Dunia Sepak Bola',
    labelEn: 'Football World',
    icon: Globe,
    defaultRoute: 'world.competitions',
    items: [
      { id: 'world.competitions', groupId: 'world', labelId: 'Kompetisi', labelEn: 'Competitions', view: 'competitions', subTab: 'overview', descriptionId: 'Ringkasan seluruh liga playable dan view-only di dunia.' },
      { id: 'world.leagues_cups', groupId: 'world', labelId: 'Liga & Piala', labelEn: 'Leagues & Cups', view: 'competitions', subTab: 'cups', descriptionId: 'Jadwal piala domestik dan aturan masing-masing liga.' },
      { id: 'world.clubs_nations', groupId: 'world', labelId: 'Klub & Negara', labelEn: 'Clubs & Nations', view: 'competitions', subTab: 'clubs', descriptionId: 'Direktori klub berdasarkan liga, reputasi, dan negara.' },
      { id: 'world.national', groupId: 'world', labelId: 'Tim Nasional', labelEn: 'National Teams', view: 'competitions', subTab: 'international', descriptionId: 'Peringkat dunia, manajer timnas, dan ukuran skuad.' },
      { id: 'world.history', groupId: 'world', labelId: 'Sejarah & Statistik', labelEn: 'History & Stats', view: 'competitions', subTab: 'stats', descriptionId: 'Top skor, assist, rating tertinggi, arsip musim, dan penghargaan.' },
    ],
  },
  {
    id: 'system',
    labelId: 'Data & Pengaturan',
    labelEn: 'Data & Settings',
    icon: Settings,
    defaultRoute: 'data.option_file',
    items: [
      { id: 'data.option_file', groupId: 'system', labelId: 'Option File', labelEn: 'Option Files', view: 'mods', subTab: 'mods', descriptionId: 'Impor dan kelola delta patch komunitas yang aman.' },
      { id: 'data.editor', groupId: 'system', labelId: 'Editor Database', labelEn: 'Database Editor', view: 'mods', subTab: 'editor', descriptionId: 'Sunting atribut klub, pemain, dan aturan liga secara langsung.' },
      { id: 'data.saves', groupId: 'system', labelId: 'Impor & Ekspor Save', labelEn: 'Import & Export Save', view: 'mods', subTab: 'save', descriptionId: 'Cadangkan atau pulihkan karier Anda dalam format .json.gz.' },
      { id: 'data.settings', groupId: 'system', labelId: 'Pengaturan Game', labelEn: 'Game Settings', view: 'mods', subTab: 'settings', descriptionId: 'Tema, bahasa, mata uang, audio, dan kualitas visual.' },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItemDef[] = NAV_GROUPS.flatMap((g) => g.items);

export const NAV_ITEM_BY_ID: Record<NavRouteId, NavItemDef> = Object.fromEntries(
  ALL_NAV_ITEMS.map((item) => [item.id, item])
) as Record<NavRouteId, NavItemDef>;

export const NAV_GROUP_BY_ID: Record<NavGroupId, NavGroupDef> = Object.fromEntries(
  NAV_GROUPS.map((g) => [g.id, g])
) as Record<NavGroupId, NavGroupDef>;

export function defaultRouteForView(view: AppView): NavRouteId {
  const map: Record<AppView, NavRouteId> = {
    dashboard: 'home.command',
    inbox: 'home.inbox',
    squad: 'squad.main',
    tactics: 'squad.tactics',
    match: 'match.center',
    transfers: 'transfer.search',
    training: 'squad.training',
    club: 'club.board',
    competitions: 'match.standings',
    mods: 'data.option_file',
  };
  return map[view];
}

export function isValidRouteId(val: string | null | undefined): val is NavRouteId {
  return Boolean(val && val in NAV_ITEM_BY_ID);
}

export function routeToHash(route: NavRouteId): string {
  return `#/${route.replace('.', '/')}`;
}

export function parseHashToRoute(hash: string): NavRouteId | null {
  if (!hash || !hash.startsWith('#/')) return null;
  const candidate = hash.slice(2).replace('/', '.');
  return isValidRouteId(candidate) ? candidate : null;
}

export const MOBILE_BOTTOM_NAV_ITEMS: Array<{
  id: 'beranda' | 'skuad' | 'pertandingan' | 'transfer' | 'lainnya';
  labelId: string;
  labelEn: string;
  route?: NavRouteId;
  matchGroups?: NavGroupId[];
  icon: LucideIcon;
}> = [
  { id: 'beranda', labelId: 'Beranda', labelEn: 'Home', route: 'home.command', matchGroups: ['home'], icon: Home },
  { id: 'skuad', labelId: 'Skuad', labelEn: 'Squad', route: 'squad.main', matchGroups: ['squad_dev'], icon: Users },
  { id: 'pertandingan', labelId: 'Pertandingan', labelEn: 'Matches', route: 'match.center', matchGroups: ['matches'], icon: PlayCircle },
  { id: 'transfer', labelId: 'Transfer', labelEn: 'Transfers', route: 'transfer.market', matchGroups: ['transfers_nav'], icon: ArrowLeftRight },
  { id: 'lainnya', labelId: 'Lainnya', labelEn: 'More', matchGroups: ['club_mgmt', 'world', 'system'], icon: Settings },
];
