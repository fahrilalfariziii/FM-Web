export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" className="shrink-0">
      <rect width="36" height="36" rx="9" fill="#0b6d47" />
      <rect x="4.5" y="4.5" width="27" height="27" rx="4" fill="none" stroke="#d5eddf" strokeOpacity="0.45" strokeWidth="1" />
      <line x1="18" y1="4.5" x2="18" y2="31.5" stroke="#eaf6ef" strokeWidth="1.3" />
      <circle cx="18" cy="18" r="5.2" fill="none" stroke="#eaf6ef" strokeWidth="1.3" />
      <circle cx="18" cy="18" r="1.4" fill="#eaf6ef" />
    </svg>
  );
}
