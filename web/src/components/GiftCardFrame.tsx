import type { ReactNode } from 'react';

interface GiftCardFrameProps {
  day: number;
  children: ReactNode;
}

function FiligreeCorner({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 36 36" className={`stamp-corner ${className}`} aria-hidden="true">
      <path
        d="M3 33 C3 16 10 8 33 3 M6 24 C8 14 14 8 24 6 M11 16 C11 12 14 10 17 11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="9" cy="9" r="2" fill="currentColor" />
    </svg>
  );
}

export function GiftCardFrame({ day, children }: GiftCardFrameProps) {
  const theme = day >= 1 && day <= 5 ? `d${day}` : 'd4';

  return (
    <div className={`stamp-card stamp-card--${theme}`}>
      <div className="stamp-inner-zig">
        <div className="stamp-inner-gold">
          <FiligreeCorner className="stamp-corner--tl" />
          <FiligreeCorner className="stamp-corner--tr" />
          <FiligreeCorner className="stamp-corner--bl" />
          <FiligreeCorner className="stamp-corner--br" />
          {children}
        </div>
      </div>
    </div>
  );
}
