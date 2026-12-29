import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import { CareerSaveEnvelopeSchema, computeChecksum } from '../engine/schemas';
import { migrateCareerState } from './database';
import type { CareerState } from '../engine/types';

export function exportCareerToGzipBytes(state: CareerState): Uint8Array {
  const serializedCareer = JSON.stringify(state);
  const checksum = computeChecksum(serializedCareer);
  const envelope = {
    format: 'pitchcommand_save' as const,
    schemaVersion: state.schemaVersion,
    exportedAt: new Date().toISOString(),
    checksum,
    career: state,
  };
  return gzipSync(strToU8(JSON.stringify(envelope)), { level: 6 });
}

export function triggerDownloadBytes(bytes: Uint8Array, filename: string, mime = 'application/gzip'): void {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerDownloadJson(obj: unknown, filename: string): void {
  const bytes = strToU8(JSON.stringify(obj, null, 2));
  triggerDownloadBytes(bytes, filename, 'application/json');
}

export function importCareerFromGzipBytes(bytes: Uint8Array): { ok: true; state: CareerState } | { ok: false; error: string } {
  try {
    let rawText: string;
    // Detect gzip magic bytes (0x1f, 0x8b) or fallback to raw JSON
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      rawText = strFromU8(gunzipSync(bytes));
    } else {
      rawText = strFromU8(bytes);
    }
    const parsed = JSON.parse(rawText);
    const result = CareerSaveEnvelopeSchema.safeParse(parsed);
    if (!result.success) {
      return { ok: false, error: 'Struktur file save tidak valid atau korup.' };
    }
    const parsedCareer = (parsed as { career: unknown }).career;
    const expectedChecksum = computeChecksum(JSON.stringify(parsedCareer));
    if (result.data.checksum !== expectedChecksum) {
      return { ok: false, error: 'Checksum integritas tidak cocok. File mungkin telah rusak atau dimodifikasi.' };
    }
    const migrated = migrateCareerState(result.data.career as unknown as CareerState);
    return { ok: true, state: migrated };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal membaca file save.' };
  }
}
