import { Check, QuestionMark } from 'lucide-react';

/**
 * Zustandssymbol: gruener Kreis mit weissem Haken (erledigt/abgeschlossen) oder blauer Kreis mit weissem Fragezeichen (offen).
 * Mit `label` steht der Text fuer Screenreader im Dokument; ohne `label` ist das Symbol rein dekorativ (der Text steht daneben).
 */
export function ItemStatusSymbol({ done, label }: { done: boolean; label?: string }) {
  const Icon = done ? Check : QuestionMark;
  return <span className={`status-symbol ${done ? 'status-symbol--done' : 'status-symbol--open'}`}>
    <Icon className="status-symbol__icon" aria-hidden="true" focusable={false} strokeWidth={3} />
    {label && <span className="visually-hidden">{label}</span>}
  </span>;
}
