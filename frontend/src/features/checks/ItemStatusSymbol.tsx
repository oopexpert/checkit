import { Check, QuestionMark } from 'lucide-react';

/** Zustand eines Pruefmerkmals in der Pruefungsuebersicht: gruener Kreis mit weissem Haken (bewertet) oder blauer Kreis mit weissem Fragezeichen (offen). Der Text steht fuer Screenreader im Dokument. */
export function ItemStatusSymbol({ done, label }: { done: boolean; label: string }) {
  const Icon = done ? Check : QuestionMark;
  return <span className={`status-symbol ${done ? 'status-symbol--done' : 'status-symbol--open'}`}>
    <Icon className="status-symbol__icon" aria-hidden="true" focusable={false} strokeWidth={3} />
    <span className="visually-hidden">{label}</span>
  </span>;
}
