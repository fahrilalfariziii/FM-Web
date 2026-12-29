import type { CareerState, VisualAsset } from '../engine/types';
import { findVisualAsset } from '../utils/assets';

interface EntityPhotoProps {
  career: CareerState;
  kind: VisualAsset['kind'];
  canonicalId: string;
  name: string;
  size?: number;
  className?: string;
}

export function EntityPhoto({
  career,
  kind,
  canonicalId,
  name,
  size = 40,
  className = '',
}: EntityPhotoProps) {
  const asset = findVisualAsset(career, kind, canonicalId);
  const initials = name
    .replace(/^Timnas\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200 ${className}`}
      style={{ width: size, height: size }}
    >
      {asset ? (
        <img
          src={asset.dataUrl}
          alt={name}
          width={size}
          height={size}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="text-[11px] font-bold" aria-label={name}>
          {initials || '?'}
        </span>
      )}
    </span>
  );
}
