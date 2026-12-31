import type { CareerState, Club } from '../engine/types';
import { getClubAssetUrl } from '../utils/assets';
import { ClubCrest } from './ClubCrest';

interface ClubBadgeProps {
  career: CareerState;
  clubId?: string | null;
  clubName?: string;
  size?: number;
  reverse?: boolean;
  align?: 'left' | 'right';
  className?: string;
  textClassName?: string;
  showPrefix?: string;
  hideName?: boolean;
}

export function resolveClub(
  career: CareerState,
  clubId?: string | null,
  clubName?: string
): Club | undefined {
  if (clubId) {
    const byId = career.clubs.find((c) => c.id === clubId || c.canonicalId === clubId);
    if (byId) return byId;
  }
  if (clubName) {
    const normalized = clubName.trim().toLowerCase();
    return career.clubs.find(
      (c) => c.name.trim().toLowerCase() === normalized || c.shortName.trim().toLowerCase() === normalized
    );
  }
  return undefined;
}

export function ClubBadge({
  career,
  clubId,
  clubName,
  size = 18,
  reverse = false,
  align = 'left',
  className = '',
  textClassName = '',
  showPrefix,
  hideName = false,
}: ClubBadgeProps) {
  const club = resolveClub(career, clubId, clubName);
  const label = club?.name ?? clubName ?? 'Bebas Transfer';
  const crestEl = club ? (
    <ClubCrest
      crest={club.crest}
      size={size}
      imageUrl={getClubAssetUrl(career, club.canonicalId)}
    />
  ) : null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 min-w-0 max-w-full ${
        reverse ? 'flex-row-reverse' : ''
      } ${align === 'right' ? 'justify-end text-right' : ''} ${className}`}
    >
      {crestEl}
      {!hideName && (
        <span className={`truncate ${textClassName}`}>
          {showPrefix ? `${showPrefix} ` : ''}
          {label}
        </span>
      )}
    </span>
  );
}
