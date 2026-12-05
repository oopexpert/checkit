import type { ReactNode } from 'react';
import { StatusIcon, type StatusSymbol } from './StatusIcon';

interface StatusRowProps {
  symbol: StatusSymbol;
  children: ReactNode;
}

/** Eine Statuszeile: Symbol plus Text mit Bezugswort, z. B. "Datenbank: ok". */
export function StatusRow({ symbol, children }: StatusRowProps) {
  return (
    <li className="status-row" data-state={symbol}>
      <StatusIcon symbol={symbol} />
      <span className="status-row__text">{children}</span>
    </li>
  );
}
