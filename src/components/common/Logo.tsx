export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`logo ${compact ? 'is-compact' : ''}`} aria-label="lumadisplay">
      <svg className="logo-mark" viewBox="0 0 40 40" aria-hidden="true">
        <defs>
          <linearGradient id="lf-logo-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#A78BFA" />
            <stop offset="0.55" stopColor="#6DD6E8" />
            <stop offset="1" stopColor="#F3B87A" />
          </linearGradient>
          <radialGradient id="lf-logo-bg" cx="0.35" cy="0.25" r="1">
            <stop offset="0" stopColor="#2A2350" />
            <stop offset="1" stopColor="#101018" />
          </radialGradient>
        </defs>
        <rect x="1" y="1" width="38" height="38" rx="11" fill="url(#lf-logo-bg)" stroke="rgba(167,139,250,0.35)" />
        <path
          d="M20 6.5c1.5 8 4.5 11.3 13.2 15.6-8.7 4.3-11.7 7.6-13.2 15.6-1.5-8-4.5-11.3-13.2-15.6C15.5 17.8 18.5 14.5 20 6.5Z"
          fill="url(#lf-logo-grad)"
        />
        <circle cx="20" cy="22.1" r="2.7" fill="#0B0B12" />
        <circle cx="20" cy="22.1" r="1.2" fill="#F6F2FF" />
      </svg>
      {!compact ? (
        <>
          <span className="logo-word">
            luma<span>display</span>
          </span>
          <span className="logo-tag">Studio</span>
        </>
      ) : null}
    </div>
  )
}
