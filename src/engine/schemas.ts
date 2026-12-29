import { z } from 'zod';

/**
 * Strict Zod schemas for Option File, Delta Patch, Asset Pack,
 * Tactic Presets, and Career Save import validation.
 * Zero code execution allowed; text strings are bounded and sanitized.
 */

const safeText = (max = 120) =>
  z.string().trim().min(1).max(max).transform((s) => s.replace(/<[^>]*>/g, ''));

export const AssetImageSchema = z.object({
  canonicalId: z.string().regex(/^[a-z0-9_-]{3,64}$/i),
  kind: z.enum(['crest', 'kit', 'face', 'flag', 'competition']),
  mimeType: z.enum(['image/png', 'image/webp', 'image/avif']),
  dataUrl: z
    .string()
    .max(512_000)
    .refine(
      (val) =>
        val.startsWith('data:image/png;base64,') ||
        val.startsWith('data:image/webp;base64,') ||
        val.startsWith('data:image/avif;base64,'),
      { message: 'Hanya format data URL PNG, WebP, atau AVIF yang diizinkan.' }
    ),
});

export const OptionFileClubPatchSchema = z.object({
  canonicalId: z.string().min(2).max(64),
  name: safeText(80).optional(),
  shortName: safeText(20).optional(),
  city: safeText(60).optional(),
  stadiumName: safeText(80).optional(),
  stadiumCapacity: z.number().int().min(500).max(150_000).optional(),
  reputation: z.number().int().min(1).max(10_000).optional(),
  balance: z.number().int().min(-500_000_000).max(5_000_000_000).optional(),
  transferBudget: z.number().int().min(0).max(2_000_000_000).optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const OptionFilePlayerPatchSchema = z.object({
  canonicalId: z.string().min(2).max(64),
  name: safeText(80).optional(),
  nationality: safeText(40).optional(),
  currentAbility: z.number().int().min(1).max(200).optional(),
  potentialAbility: z.number().int().min(1).max(200).optional(),
  marketValue: z.number().int().min(0).max(500_000_000).optional(),
  clubCanonicalId: z.string().min(2).max(64).optional(),
});

export const OptionFileLeagueRulePatchSchema = z.object({
  canonicalId: z.string().min(2).max(64),
  name: safeText(80).optional(),
  promotionSlots: z.number().int().min(0).max(6).optional(),
  playoffSlots: z.number().int().min(0).max(6).optional(),
  relegationSlots: z.number().int().min(0).max(6).optional(),
  continentalSlots: z.number().int().min(0).max(8).optional(),
  maxForeignPlayers: z.number().int().min(0).max(30).optional(),
  minHomegrown: z.number().int().min(0).max(25).optional(),
  u21SlotsRequired: z.number().int().min(0).max(25).optional(),
  prizeMoneyChampion: z.number().int().min(0).max(500_000_000).optional(),
  prizeMoneyPerPlace: z.number().int().min(0).max(100_000_000).optional(),
  ffpMaxWageToRevenueRatio: z.number().min(0.1).max(2).optional(),
  transferWindowMonths: z.array(z.number().int().min(1).max(12)).min(1).max(12).optional(),
  tieBreakers: z.array(z.enum(['goalDiff', 'goalsFor', 'headToHead', 'wins'])).min(1).max(4).optional(),
  awayGoalsRule: z.boolean().optional(),
  varEnabled: z.boolean().optional(),
  subsAllowed: z.number().int().min(1).max(7).optional(),
});

export const OptionFileSchema = z.object({
  format: z.literal('pitchcommand_option_file'),
  type: z.enum(['base_db', 'delta_patch', 'asset_pack']),
  name: safeText(80),
  version: safeText(24),
  author: safeText(60).default('Community'),
  description: z.string().max(400).default('').transform((s) => s.replace(/<[^>]*>/g, '')),
  clubs: z.array(OptionFileClubPatchSchema).max(5000).optional(),
  players: z.array(OptionFilePlayerPatchSchema).max(100_000).optional(),
  leagues: z.array(OptionFileLeagueRulePatchSchema).max(200).optional(),
  assets: z.array(AssetImageSchema).max(500).optional(),
});

export const TacticExportSchema = z.object({
  format: z.literal('pitchcommand_tactic'),
  name: safeText(60),
  formation: z.enum(['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '5-3-2', '3-4-3', '4-1-4-1', 'custom']),
  instructions: z.object({
    mentality: z.enum(['very_defensive', 'defensive', 'balanced', 'positive', 'attacking', 'very_attacking']),
    style: z.enum(['possession', 'gegenpress', 'counter', 'direct', 'wing_play', 'balanced']),
    tempo: z.number().int().min(1).max(5),
    width: z.number().int().min(1).max(5),
    passingDirectness: z.number().int().min(1).max(5),
    pressingIntensity: z.number().int().min(1).max(5),
    defensiveLine: z.number().int().min(1).max(5),
    lineOfEngagement: z.number().int().min(1).max(5),
    timeWasting: z.number().int().min(1).max(5),
    offsideTrap: z.boolean(),
    counterPress: z.boolean(),
    regroup: z.boolean(),
    buildUpFromBack: z.boolean(),
    overlapLeft: z.boolean(),
    overlapRight: z.boolean(),
    underlap: z.boolean(),
    earlyCrosses: z.boolean(),
    gkDistribution: z.enum(['short', 'mixed', 'long']),
  }),
});

export const CareerSaveEnvelopeSchema = z.object({
  format: z.literal('pitchcommand_save'),
  schemaVersion: z.number().int().min(1).max(20),
  exportedAt: z.string(),
  checksum: z.string().min(4),
  career: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    currentDate: z.string().min(8),
    season: z.number().int().min(2000).max(2200),
    userClubId: z.string().min(1),
    userLeagueId: z.string().min(1),
    leagues: z.array(z.unknown()).min(1),
    clubs: z.array(z.unknown()).min(2),
    players: z.array(z.unknown()).min(11),
  }).passthrough(),
});

export function computeChecksum(payload: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function sanitizePlainText(input: string, maxLen = 200): string {
  return input.replace(/<[^>]*>/g, '').replace(/javascript:/gi, '').trim().slice(0, maxLen);
}
