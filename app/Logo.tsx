type LogoProps = {
  compact?: boolean;
};

export function Logo({ compact = false }: LogoProps) {
  return (
    <span className={`logo-lockup${compact ? " logo-compact" : ""}`}>
      <svg className="logo-mark" viewBox="0 0 42 42" aria-hidden="true">
        <defs>
          <linearGradient id="logo-gradient" x1="5" y1="37" x2="37" y2="5">
            <stop stopColor="#5b4bff" />
            <stop offset="1" stopColor="#38bdf8" />
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="36" height="36" rx="11" fill="url(#logo-gradient)" />
        <path d="M12 11h12l6 6v14H12z" fill="white" opacity=".96" />
        <path d="M24 11v7h6M16 24h10M16 28h7" fill="none" stroke="#5b4bff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
        <path d="m27 25 3-3 3 3M30 22v8" fill="none" stroke="#38bdf8" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
      </svg>
      {!compact && <span className="logo-word">Resume<span>Lift</span></span>}
    </span>
  );
}
