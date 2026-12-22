interface Props {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 36, className = "" }: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      aria-label="Vinayaka PrintHub logo"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id="vp-logo-grad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E3A8A" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#vp-logo-grad)" />
      <rect x="19" y="12" width="26" height="16" rx="3" fill="#E0E7FF" />
      <rect x="12" y="23" width="40" height="20" rx="5" fill="#FFFFFF" />
      <circle cx="37" cy="30" r="2.2" fill="#F59E0B" />
      <circle cx="42" cy="30" r="2.2" fill="#06B6D4" />
      <circle cx="47" cy="30" r="2.2" fill="#EC4899" />
      <rect x="18" y="36" width="28" height="3" rx="1.5" fill="#1E3A8A" opacity="0.2" />
      <rect x="19" y="38" width="26" height="15" rx="3" fill="#FFFFFF" stroke="#DBEAFE" strokeWidth="1.5" />
      <rect x="24" y="42.5" width="16" height="2.2" rx="1.1" fill="#2563EB" />
      <rect x="24" y="47" width="10" height="2.2" rx="1.1" fill="#93C5FD" />
    </svg>
  );
}
