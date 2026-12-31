import { clamp } from './prng';
import { addDays } from '../utils/format';
import type { CareerState, Club, Facility, FacilityType, FinanceTransaction, Player, StaffMember } from './types';

function nextTransactionId(ledger: FinanceTransaction[], date: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  let id = `tx-${date}-${rand}`;
  let suffix = 1;
  while (ledger.some((t) => t.id === id)) id = `tx-${date}-${rand}-${suffix++}`;
  return id;
}

export function recordTransaction(
  ledger: FinanceTransaction[],
  club: Club,
  date: string,
  category: FinanceTransaction['category'],
  amount: number,
  description: string,
  storeInLedger = true
): FinanceTransaction {
  club.balance = Math.round(club.balance + amount);
  updateFinancialStatus(club);
  const tx: FinanceTransaction = {
    id: nextTransactionId(ledger, date),
    clubId: club.id,
    date,
    category,
    amount: Math.round(amount),
    description,
    balanceAfter: club.balance,
  };
  if (storeInLedger) {
    ledger.unshift(tx);
    if (ledger.length > 400) ledger.length = 400;
  }
  return tx;
}

export function updateFinancialStatus(club: Club): void {
  if (club.balance < -5_000_000) club.financialStatus = 'bankrupt';
  else if (club.balance < -1_500_000) club.financialStatus = 'insolvent';
  else if (club.balance < 0) club.financialStatus = 'debt';
  else if (club.balance < club.wageBudget * 8) club.financialStatus = 'tight';
  else club.financialStatus = 'healthy';
}

export function calculateWeeklyWageBill(players: Player[], clubId: string): number {
  return players
    .filter((p) => p.clubId === clubId && !p.retirementPlanned)
    .reduce((sum, p) => sum + p.contract.wage, 0);
}

export function calculateWeeklyStaffWages(staff: StaffMember[], clubId: string): number {
  return staff
    .filter((s) => s.clubId === clubId)
    .reduce((sum, s) => sum + s.wage, 0);
}

export function calculateProjectedAnnualRevenue(club: Club, avgAttendanceRatio = 0.72): number {
  const sponsors = club.sponsors.reduce((s, sp) => s + sp.annualValue, 0);
  const matchday = Math.round(club.stadiumCapacity * avgAttendanceRatio * club.ticketPrice * 18);
  const merch = Math.round(club.fanBase * 4.2);
  const broadcast = Math.round(club.reputation * 520);
  return sponsors + matchday + merch + broadcast;
}

export function calculateFfpStatus(club: Club, players: Player[], maxRatio = 0.72): {
  ratio: number;
  compliant: boolean;
  annualWages: number;
  annualRevenue: number;
} {
  const annualWages = calculateWeeklyWageBill(players, club.id) * 52;
  const annualRevenue = Math.max(1, calculateProjectedAnnualRevenue(club));
  const ratio = Math.round((annualWages / annualRevenue) * 100) / 100;
  return { ratio, compliant: ratio <= maxRatio, annualWages, annualRevenue };
}

export function facilityUpgradeCost(type: FacilityType, currentLevel: number): number {
  const base: Record<FacilityType, number> = {
    stadium: 2_800_000,
    training: 1_200_000,
    academy: 1_050_000,
    medical: 850_000,
    scouting: 650_000,
  };
  return Math.round(base[type] * Math.pow(1.48, currentLevel - 1));
}

export function facilityUpgradeWeeks(type: FacilityType, currentLevel: number): number {
  if (type === 'stadium') return 14 + currentLevel * 3;
  return 6 + currentLevel * 2;
}

export function facilityLabel(type: FacilityType): string {
  switch (type) {
    case 'stadium': return 'Stadion Utama';
    case 'training': return 'Pusat Latihan';
    case 'academy': return 'Akademi Muda';
    case 'medical': return 'Pusat Medis';
    case 'scouting': return 'Jaringan Scouting';
  }
}

export interface FacilityLevelSpec {
  level: number;
  tierTitle: string;
  unlocks: string;
  primaryStatLabel: string;
  primaryStatValue: string;
  secondaryStatLabel: string;
  secondaryStatValue: string;
}

const FACILITY_UNLOCKS: Record<FacilityType, string[]> = {
  stadium: [
    'Tribun dasar & rumput standar liga',
    'Drainase lapangan & lampu sorot malam',
    'Atap tribun utara & ruang media cetak',
    'Layar skor LED & akses suporter disabilitas',
    'Tribun VIP & ruang hospitality bisnis',
    'Rumput hybrid generasi pertama',
    'Area komersial stadion & fan zone',
    'Kabin broadcast TV HD & studio wawancara',
    'Sistem pemanas rumput & atap penuh',
    'Arena ikonik kelas dunia (5★)',
  ],
  training: [
    'Lapangan latihan rumput standar',
    'Ruang gym kekuatan dasar',
    'Lapangan sintetis tahan cuaca',
    'Ruang analisis taktik & proyektor video',
    'Lintasan sprint & zona kelincahan',
    'Kolam pemulihan hidroterapi',
    'Sistem pelacak GPS beban latihan',
    'Lab performa fisik & kardiologi',
    'Lapangan indoor berpendingin ruangan',
    'Kompleks latihan elit berstandar global',
  ],
  academy: [
    'Program pembinaan usia U-19 lokal',
    'Seleksi terbuka tahunan regional',
    'Lapangan latihan khusus pemain muda',
    'Pelatih teknik usia dini berlisensi',
    'Asrama pemain akademi & ruang belajar',
    'Turnamen persahabatan lintas provinsi',
    'Program nutrisi & pembentukan fisik U-17',
    'Jalur promosi terpadu ke skuad utama',
    'Kemitraan pencari bakat nasional',
    'Kampus akademi penghasil talenta dunia',
  ],
  medical: [
    'Ruang P3K & fisioterapi dasar',
    'Alat pemulihan otot & ruang pijat',
    'Unit pemeriksaan cedera & USG portable',
    'Rehabilitasi kolam air hangat',
    'Ruang konsultasi gizi & suplemen',
    'Teknologi cryotherapy pemulihan cepat',
    'Alat MRI internal & diagnosis cepat',
    'Lab pencegahan cedera & biomekanik',
    'Tim spesialis ortopedi purnawaktu',
    'Pusat kedokteran olahraga kelas dunia',
  ],
  scouting: [
    'Pencarian pemain wilayah domestik',
    'Basis data statistik pemain dasar',
    'Jaringan scout tambahan lintas divisi',
    'Pemantauan liga negara tetangga',
    'Analisis video rekaman laga lawan',
    'Akses jaringan agen regional penuh',
    'Database analitik performa & xG global',
    'Kantor cabang pemantauan internasional',
    'Filter proyeksi potensi pemain muda',
    'Jaringan scouting global 24/7',
  ],
};

const FACILITY_TIERS = [
  'Dasar', 'Dasar Plus', 'Berkembang', 'Regional', 'Menengah',
  'Lanjutan', 'Modern', 'Profesional', 'Elit', 'Kelas Dunia',
];

export function getFacilityLevelSpec(type: FacilityType, level: number, club?: Club): FacilityLevelSpec {
  const lv = clamp(Math.round(level), 1, 10);
  const unlocks = FACILITY_UNLOCKS[type][lv - 1];
  const tierTitle = `${facilityLabel(type)} · ${FACILITY_TIERS[lv - 1]}`;

  switch (type) {
    case 'stadium': {
      const baseCap = club ? club.stadiumCapacity : 15000 + (lv - 1) * 4500;
      const ticketPrice = club?.ticketPrice ?? 25;
      const estMatchday = Math.round(baseCap * 0.72 * ticketPrice);
      return {
        level: lv,
        tierTitle,
        unlocks,
        primaryStatLabel: 'Kapasitas Kursi',
        primaryStatValue: `${baseCap.toLocaleString('id-ID')} kursi`,
        secondaryStatLabel: 'Est. Tiket / Laga',
        secondaryStatValue: `€${estMatchday.toLocaleString('en-US')}`,
      };
    }
    case 'training':
      return {
        level: lv,
        tierTitle,
        unlocks,
        primaryStatLabel: 'Laju Latihan',
        primaryStatValue: `+${lv * 6}%`,
        secondaryStatLabel: 'Pemulihan Stamina',
        secondaryStatValue: `+${lv * 4}%`,
      };
    case 'academy':
      return {
        level: lv,
        tierTitle,
        unlocks,
        primaryStatLabel: 'Bonus Kualitas Intake',
        primaryStatValue: `+${lv * 2} OVR`,
        secondaryStatLabel: 'Peluang Wonderkid',
        secondaryStatValue: `${4 + lv * 3}%`,
      };
    case 'medical':
      return {
        level: lv,
        tierTitle,
        unlocks,
        primaryStatLabel: 'Risiko Cedera',
        primaryStatValue: `-${lv * 5}%`,
        secondaryStatLabel: 'Kecepatan Pulih',
        secondaryStatValue: `+${lv * 7}%`,
      };
    case 'scouting':
      return {
        level: lv,
        tierTitle,
        unlocks,
        primaryStatLabel: 'Kecepatan Laporan',
        primaryStatValue: `+${lv * 8}%`,
        secondaryStatLabel: 'Jangkauan Wilayah',
        secondaryStatValue: lv <= 2 ? 'Domestik' : lv <= 5 ? 'Regional' : lv <= 8 ? 'Kontinental' : 'Global',
      };
  }
}

export function getFacilityUpgradeDelta(type: FacilityType, currentLevel: number, club?: Club): string[] {
  const nextLv = Math.min(10, currentLevel + 1);
  if (nextLv === currentLevel) return ['Sudah berada di level maksimal.'];
  const unlock = FACILITY_UNLOCKS[type][nextLv - 1];
  switch (type) {
    case 'stadium': {
      const capGain = 4500;
      const ticketGain = Math.round(capGain * 0.72 * (club?.ticketPrice ?? 25) * 18);
      return [
        `+${capGain.toLocaleString('id-ID')} kursi stadion`,
        `+~€${ticketGain.toLocaleString('en-US')}/musim dari tiket`,
        `Buka: ${unlock}`,
      ];
    }
    case 'training':
      return ['+6% kecepatan perkembangan latihan', '+4% pemulihan stamina mingguan', `Buka: ${unlock}`];
    case 'academy':
      return ['+2 OVR kualitas rata-rata intake tahunan', '+3% peluang muncul wonderkid', `Buka: ${unlock}`];
    case 'medical':
      return ['-5% risiko cedera saat latihan & laga', '+7% kecepatan pemulihan cedera', `Buka: ${unlock}`];
    case 'scouting':
      return ['+8% kecepatan pengungkapan atribut', `Buka: ${unlock}`];
  }
}

export function processWeeklyClubFinances(
  club: Club,
  players: Player[],
  staff: StaffMember[],
  date: string,
  ledger: FinanceTransaction[],
  isUserClub: boolean
): void {
  const playerWages = calculateWeeklyWageBill(players, club.id);
  const staffWages = calculateWeeklyStaffWages(staff, club.id);
  const sponsorIncome = Math.round(club.sponsors.reduce((s, sp) => s + sp.annualValue, 0) / 52);
  const merchIncome = Math.round((club.fanBase * 4.2) / 52);
  const broadcastIncome = Math.round((club.reputation * 520) / 52);

  // AI clubs use the same transaction pipeline as the user club; only the user club writes to the shared ledger to keep save size bounded.
  const store = isUserClub;
  if (sponsorIncome > 0) recordTransaction(ledger, club, date, 'sponsor', sponsorIncome, 'Cicilan sponsor mingguan', store);
  if (merchIncome > 0) recordTransaction(ledger, club, date, 'merchandise', merchIncome, 'Penjualan merchandise & lisensi', store);
  if (broadcastIncome > 0) recordTransaction(ledger, club, date, 'broadcast', broadcastIncome, 'Distribusi hak siar liga', store);
  recordTransaction(ledger, club, date, 'wages', -playerWages, 'Gaji mingguan skuad utama', store);
  if (staffWages > 0) recordTransaction(ledger, club, date, 'staff_wages', -staffWages, 'Gaji mingguan staf klub', store);
  for (const loan of club.loans) {
    if (loan.remaining <= 0) continue;
    const interest = Math.round((loan.remaining * loan.interestRatePct) / 100 / 52);
    if (interest > 0) {
      loan.remaining += interest;
      recordTransaction(ledger, club, date, 'loan_interest', -interest, `Bunga pinjaman (${loan.lender})`, store);
    }
    const pay = Math.min(loan.remaining, loan.weeklyPayment);
    loan.remaining -= pay;
    recordTransaction(ledger, club, date, 'loan_repayment', -pay, `Cicilan pinjaman (${loan.lender})`, store);
  }
}

export function processWeeklyFinancialSanctions(state: CareerState, _rng?: unknown): string[] {
  const highlights: string[] = [];
  for (const club of state.clubs) {
    if (club.transferEmbargoUntil && club.transferEmbargoUntil > state.currentDate) continue;
    const league = state.leagues.find((l) => l.id === club.leagueId);
    const maxRatio = league?.rules.ffpMaxWageToRevenueRatio ?? 0.72;
    const ffp = calculateFfpStatus(club, state.players, maxRatio);
    const isBankrupt = club.balance < -5_000_000;
    const isInsolvent = club.balance < -1_500_000;
    const ffpBreach = !ffp.compliant && ffp.ratio > maxRatio * 1.15;
    if (!isInsolvent && !ffpBreach) continue;

    const days = isBankrupt ? 270 : isInsolvent ? 180 : 120;
    club.transferEmbargoUntil = addDays(state.currentDate, days);
    const isUser = club.id === state.userClubId;
    const reason = isInsolvent
      ? `krisis keuangan (saldo ${club.balance.toLocaleString('id-ID')})`
      : `pelanggaran FFP (rasio gaji/pendapatan ${Math.round(ffp.ratio * 100)}%)`;
    if (isBankrupt) {
      club.boardConfidence = clamp(club.boardConfidence - 12, 5, 100);
      highlights.push(`Krisis keuangan: ${club.name} berada di ambang kebangkrutan dan terkena embargo transfer ${days} hari.`);
    } else if (isUser) {
      highlights.push(`Sanksi klub: embargo transfer ${days} hari akibat ${reason}.`);
    }
    if (isUser || isBankrupt) {
      state.news.unshift({
        id: `news-sanction-${club.id}-${state.currentDate}`,
        date: state.currentDate,
        category: 'board',
        urgency: isUser || isBankrupt ? 'urgent' : 'normal',
        title: `${isBankrupt ? 'Krisis Keuangan' : 'Sanksi FFP'}: ${club.name}`,
        body: `${club.name} dikenai embargo transfer hingga ${club.transferEmbargoUntil} akibat ${reason}.`,
        sender: 'Komite Keuangan Liga',
        read: false,
        relatedClubId: club.id,
      });
    }
  }
  return highlights;
}

export function reallocateBudget(club: Club, transferToWageDelta: number): void {
  // Positive transfers € from transferBudget to weekly wageBudget (annualized ÷ 52)
  const safeDelta = clamp(transferToWageDelta, -club.wageBudget * 26, club.transferBudget);
  club.transferBudget = Math.round(club.transferBudget - safeDelta);
  club.wageBudget = Math.round(Math.max(5_000, club.wageBudget + safeDelta / 52));
}

export function completeFinishedFacilities(facilities: Facility[], clubs: Club[], currentDate: string): string[] {
  const messages: string[] = [];
  for (const f of facilities) {
    if (f.upgradeFinishDate && f.upgradeFinishDate <= currentDate && f.upgradeTargetLevel) {
      f.level = f.upgradeTargetLevel;
      f.condition = 100;
      f.upgradeFinishDate = undefined;
      f.upgradeTargetLevel = undefined;
      f.upgradeCost = undefined;
      const club = clubs.find((c) => c.id === f.clubId);
      if (club && f.type === 'stadium') {
        club.stadiumCapacity += 4500;
        club.pitchCondition = Math.min(100, (club.pitchCondition ?? 75) + 8);
      }
      if (club) {
        messages.push(`${facilityLabel(f.type)} ${club.name} selesai ditingkatkan ke Level ${f.level}!`);
      }
    }
  }
  return messages;
}
