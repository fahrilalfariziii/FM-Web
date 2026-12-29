import type { CareerState, VisualAsset } from '../engine/types';

export function findVisualAsset(
  career: CareerState,
  kind: VisualAsset['kind'],
  canonicalId: string
): VisualAsset | undefined {
  return career.assets?.find((asset) => asset.kind === kind && asset.canonicalId === canonicalId);
}

export function getClubAssetUrl(career: CareerState, canonicalId: string): string | undefined {
  return findVisualAsset(career, 'crest', canonicalId)?.dataUrl;
}

export function getPlayerAssetUrl(career: CareerState, canonicalId: string): string | undefined {
  return findVisualAsset(career, 'face', canonicalId)?.dataUrl;
}

export function getLeagueAssetUrl(career: CareerState, canonicalId: string): string | undefined {
  return findVisualAsset(career, 'flag', canonicalId)?.dataUrl
    ?? findVisualAsset(career, 'competition', canonicalId)?.dataUrl;
}

export function getCompetitionAssetUrl(career: CareerState, canonicalId: string): string | undefined {
  return findVisualAsset(career, 'competition', canonicalId)?.dataUrl;
}
