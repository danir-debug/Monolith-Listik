interface LogoMarkProps {
  className?: string;
}

export function LogoMark({ className = 'w-5 h-5' }: LogoMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        stroke="currentColor"
        strokeWidth="2"
      />
      <rect x="7" y="7" width="3.5" height="3.5" fill="currentColor" />
      <rect x="13.5" y="7" width="3.5" height="3.5" fill="currentColor" />
      <rect x="7" y="14" width="10" height="2.5" fill="currentColor" />
    </svg>
  );
}
