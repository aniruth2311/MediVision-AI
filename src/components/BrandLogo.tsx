interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = '' }: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="2" y="2" width="28" height="28" rx="9" fill="#d7ebe5" stroke="#2d6f67" strokeWidth="1.5" />
        <path
          d="M16 7.5V24.5M7.5 16H24.5"
          stroke="#2d6f67"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="16" cy="16" r="4.2" fill="#e2edf6" stroke="#3f6f98" strokeWidth="1.4" />
      </svg>
      <span className="font-display text-[17px] font-bold tracking-[-0.02em] text-[#1e2f2b]">
        MediVision AI
      </span>
    </span>
  );
}
