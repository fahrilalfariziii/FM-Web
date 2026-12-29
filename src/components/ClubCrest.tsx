import type { CrestConfig } from '../engine/types';

interface ClubCrestProps {
  crest: CrestConfig;
  size?: number;
  className?: string;
  imageUrl?: string;
}

export function ClubCrest({ crest, size = 36, className = '', imageUrl }: ClubCrestProps) {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={`Logo ${crest.initials}`}
        width={size}
        height={size}
        className={`shrink-0 rounded-sm object-contain ${className}`}
      />
    );
  }
  const uid = `${crest.initials}-${crest.primaryColor.slice(1)}-${crest.shape}`.replace(/[^a-z0-9-]/gi, '');
  const clipId = `crest-clip-${uid}-${size}`;

  const shapePath =
    crest.shape === 'circle'
      ? 'M 50 6 A 44 44 0 1 0 50 94 A 44 44 0 1 0 50 6 Z'
      : crest.shape === 'diamond'
      ? 'M 50 6 L 92 50 L 50 94 L 8 50 Z'
      : crest.shape === 'banner'
      ? 'M 14 8 H 86 V 62 L 50 94 L 14 62 Z'
      : 'M 14 8 H 86 V 52 C 86 72 68 85 50 94 C 32 85 14 72 14 52 Z';

  // Ensure readable initials contrast
  const textColor =
    crest.primaryColor === '#ffffff' || crest.primaryColor === '#f8fafc' || crest.primaryColor === '#fef08a'
      ? '#0f172a'
      : '#ffffff';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label={`Logo ${crest.initials}`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={shapePath} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="100" height="100" fill={crest.primaryColor} />
        {crest.pattern === 'stripes' && (
          <>
            <rect x="20" y="0" width="14" height="100" fill={crest.secondaryColor} opacity="0.88" />
            <rect x="46" y="0" width="14" height="100" fill={crest.secondaryColor} opacity="0.88" />
            <rect x="72" y="0" width="14" height="100" fill={crest.secondaryColor} opacity="0.88" />
          </>
        )}
        {crest.pattern === 'halves' && (
          <rect x="50" y="0" width="50" height="100" fill={crest.secondaryColor} opacity="0.9" />
        )}
        {crest.pattern === 'sash' && (
          <polygon points="0,78 78,0 100,0 100,22 22,100 0,100" fill={crest.secondaryColor} opacity="0.85" />
        )}
        {crest.pattern === 'chevron' && (
          <polygon points="0,35 50,62 100,35 100,52 50,79 0,52" fill={crest.secondaryColor} opacity="0.85" />
        )}
        <rect x="0" y="34" width="100" height="32" fill="#0b0f14" opacity="0.72" />
      </g>
      <path d={shapePath} fill="none" stroke={crest.accentColor} strokeWidth="4.5" />
      <text
        x="50"
        y="56"
        textAnchor="middle"
        fill={crest.pattern === 'solid' ? textColor : '#ffffff'}
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fontWeight="700"
        fontSize="26"
        letterSpacing="1"
      >
        {crest.initials.slice(0, 3).toUpperCase()}
      </text>
    </svg>
  );
}
