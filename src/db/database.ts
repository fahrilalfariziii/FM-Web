import Dexie, { type Table } from 'dexie';
import type { AppSettings, CareerState, CareerSummaryMeta } from '../engine/types';

export interface StoredCareerRecord {
  id: string;
  slotIndex: number;
  meta: CareerSummaryMeta;
  state: CareerState;
  backupState?: CareerState;
}

export interface StoredSettingsRecord {
  key: string;
  value: AppSettings;
}

export class PitchCommandDB extends Dexie {
  careers!: Table<StoredCareerRecord, string>;
  settings!: Table<StoredSettingsRecord, string>;

  constructor() {
    super('PitchCommandDB');
    this.version(1).stores({
      careers: 'id, slotIndex',
      settings: 'key',
    });
  }
}

export const db = new PitchCommandDB();

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  language: 'id',
  currency: 'EUR',
  audioEnabled: true,
  reducedMotion: false,
  visualQuality: 'high',
  simDetail: 'balanced',
  dashboardHiddenWidgets: [],
  dashboardWidgetOrder: [
    'next_match',
    'league_mini',
    'squad_health',
    'finance_snap',
    'actions',
    'inbox_preview',
    'news_feed',
    'calendar',
  ],
};

export function extractCareerMeta(state: CareerState): CareerSummaryMeta {
  const club = state.clubs.find((c) => c.id === state.userClubId);
  const league = state.leagues.find((l) => l.id === state.userLeagueId);
  return {
    id: state.id,
    slotIndex: state.slotIndex,
    name: state.name,
    managerName: state.manager.name,
    clubName: club?.name ?? 'Klub',
    leagueName: league?.name ?? 'Liga',
    currentDate: state.currentDate,
    season: state.season,
    mode: state.mode,
    databaseVersion: state.databaseVersion,
    schemaVersion: state.schemaVersion,
    updatedAt: state.updatedAt,
  };
}

export async function listCareerSlots(): Promise<CareerSummaryMeta[]> {
  try {
    const records = await db.careers.toArray();
    return records.map((r) => r.meta).sort((a, b) => a.slotIndex - b.slotIndex);
  } catch {
    return [];
  }
}

export async function saveCareerToDb(state: CareerState, keepBackup = false): Promise<void> {
  const existing = await db.careers.get(state.id);
  const record: StoredCareerRecord = {
    id: state.id,
    slotIndex: state.slotIndex,
    meta: extractCareerMeta(state),
    state,
    backupState: keepBackup ? existing?.state ?? existing?.backupState : existing?.backupState,
  };
  await db.careers.put(record);
}

export async function loadCareerFromDb(id: string): Promise<CareerState | null> {
  const rec = await db.careers.get(id);
  if (!rec) return null;
  const migrated = migrateCareerState(rec.state);
  if (migrated.schemaVersion !== rec.state.schemaVersion) {
    // Keep the pre-migration save as an automatic backup before overwriting
    await db.careers.put({
      ...rec,
      state: migrated,
      meta: extractCareerMeta(migrated),
      backupState: rec.backupState ?? rec.state,
    });
  }
  return migrated;
}

export async function deleteCareerFromDb(id: string): Promise<void> {
  await db.careers.delete(id);
}

export async function loadSettingsFromDb(): Promise<AppSettings> {
  try {
    const rec = await db.settings.get('app_settings');
    if (rec?.value) return { ...DEFAULT_SETTINGS, ...rec.value };
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_SETTINGS };
}

export async function saveSettingsToDb(settings: AppSettings): Promise<void> {
  try {
    await db.settings.put({ key: 'app_settings', value: settings });
  } catch {
    // ignore storage errors
  }
}

/**
 * Sequential schema migration keeping older saves compatible.
 */
export function migrateCareerState(raw: CareerState): CareerState {
  const s = { ...raw };
  s.assets = s.assets ?? [];
  if (Array.isArray(s.clubs)) {
    s.clubs = s.clubs.map((club) => ({
      ...club,
      boardUltimatumFailures: club.boardUltimatumFailures ?? 0,
      boardUltimatumActive: club.boardUltimatumActive ?? false,
      ownerInvestmentLevel: club.ownerInvestmentLevel ?? 55,
    }));
  }
  if (!s.schemaVersion || s.schemaVersion < 2) {
    s.optionFiles = s.optionFiles ?? [];
    s.activityLog = s.activityLog ?? [];
    s.awards = s.awards ?? [];
    s.seasonArchives = s.seasonArchives ?? [];
    s.jobVacancies = s.jobVacancies ?? [];
    s.nationalTeams = s.nationalTeams ?? [];
    s.shortlistIds = s.shortlistIds ?? [];
    s.scoutingAssignments = s.scoutingAssignments ?? [];
    s.scoutReports = s.scoutReports ?? [];
    s.schemaVersion = 2;
  }
  if (!s.schemaVersion || s.schemaVersion < 3) {
    if (Array.isArray(s.players)) {
      s.players = s.players.map((p) => ({
        ...p,
        contract: {
          ...p.contract,
          assistBonus:
            typeof p.contract.assistBonus === 'number'
              ? p.contract.assistBonus
              : ['AM', 'LW', 'RW', 'CM', 'LM', 'RM'].includes(p.primaryPosition)
              ? Math.round(p.contract.wage * 0.09)
              : Math.round(p.contract.wage * 0.03),
          negotiationStatus: p.contract.negotiationStatus ?? 'idle',
        },
      }));
    }
    s.schemaVersion = 3;
  }
  return s;
}
