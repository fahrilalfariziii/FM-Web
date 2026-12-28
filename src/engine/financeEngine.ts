import { clamp } from './prng';
import type { Club, Facility, FacilityType, FinanceTransaction, Player, StaffMember } from './types';

let txSeq = 0;

export function recordTransaction(
  ledger: FinanceTransaction[],
  club: Club,
  date: string,
  category: FinanceTransaction['category'],
  amount: number,
  description: string
): FinanceTransaction {
  club.balance = Math.round(club.balance + amount);
  updateFinancialStatus(club);
  txSeq = (txSeq + 1) % 1_000_000;
  const tx: FinanceTransaction = {
    id: `tx-${date}-${Date.now().toString(36)}-${txSeq}`,
    clubId: club.id,
    date,
    category,
    amount: Math.round(amount),
    description,
    balanceAfter: club.balance,
  };
  ledger.unshift(tx);
  if (ledger.length > 400) ledger.length = 400;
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

  if (isUserClub) {
    if (sponsorIncome > 0) recordTransaction(ledger, club, date, 'sponsor', sponsorIncome, 'Cicilan sponsor mingguan');
    if (merchIncome > 0) recordTransaction(ledger, club, date, 'merchandise', merchIncome, 'Penjualan merchandise & lisensi');
    if (broadcastIncome > 0) recordTransaction(ledger, club, date, 'broadcast', broadcastIncome, 'Distribusi hak siar liga');
    recordTransaction(ledger, club, date, 'wages', -playerWages, 'Gaji mingguan skuad utama');
    if (staffWages > 0) recordTransaction(ledger, club, date, 'staff_wages', -staffWages, 'Gaji mingguan staf klub');
    for (const loan of club.loans) {
      if (loan.remaining > 0) {
        const pay = Math.min(loan.remaining, loan.weeklyPayment);
        loan.remaining -= pay;
        recordTransaction(ledger, club, date, 'loan_repayment', -pay, `Cicilan pinjaman (${loan.lender})`);
      }
    }
  } else {
    club.balance += sponsorIncome + merchIncome + broadcastIncome - playerWages - staffWages;
    updateFinancialStatus(club);
  }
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
      }
      if (club) {
        messages.push(`${facilityLabel(f.type)} ${club.name} selesai ditingkatkan ke Level ${f.level}!`);
      }
    }
  }
  return messages;
}
