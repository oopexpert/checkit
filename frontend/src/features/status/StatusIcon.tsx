export type StatusSymbol = 'ok' | 'unreachable' | 'unknown';

interface StatusIconProps {
  symbol: StatusSymbol;
}

/**
 * Dekoratives Symbol als Zusatz zur Farbe (Haken, Kreuz, Fragezeichen). Die Bedeutung traegt
 * der Text daneben; das Symbol ist fuer Hilfstechnologien verborgen.
 */
export function StatusIcon({ symbol }: StatusIconProps) {
  return (
    <svg
      className={`status-icon status-icon--${symbol}`}
      data-symbol={symbol}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="11" className="status-icon__disc" />
      {symbol === 'ok' && <path d="M6.5 12.5l3.5 3.5 7.5-8" className="status-icon__mark" />}
      {symbol === 'unreachable' && <path d="M8 8l8 8M16 8l-8 8" className="status-icon__mark" />}
      {symbol === 'unknown' && (
        <>
          <path d="M9.2 9.5a2.8 2.8 0 1 1 4.2 2.4c-.9.5-1.4 1-1.4 2" className="status-icon__mark" />
          <circle cx="12" cy="17.2" r="0.6" className="status-icon__mark" />
        </>
      )}
    </svg>
  );
}
