import type { CheckStructure } from '../api/checks';

/** Anzahl der Bewertungen im Zustand "begruendet nicht bewertet" (zaehlt bei `summary.rated` mit). */
export function countReasonedRatings(units: CheckStructure['units']): number {
  return units.reduce((sum, unit) => sum + unit.items.reduce((itemSum, item) => itemSum
    + item.ratings.filter((rating) => rating.state === 'REASONED').length, 0), 0);
}

/**
 * Fortschrittsbalken: bewertet (blau) und begruendet nicht bewertet (gelb) hintereinander, Rest leer.
 * Die Farbe ist nie der einzige Hinweis; der Text neben dem Balken nennt beide Zahlen.
 */
export function RatingProgress({ rated, total, reasoned, label }: { rated: number; total: number; reasoned: number; label: string }) {
  const max = total || 1;
  const reasonedShare = Math.min(Math.max(reasoned, 0), rated);
  const percent = (count: number) => `${(100 * count) / max}%`;
  return <div className="rating-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={rated}>
    {rated - reasonedShare > 0 && <span className="rating-progress__segment rating-progress__segment--rated" style={{ width: percent(rated - reasonedShare) }} />}
    {reasonedShare > 0 && <span className="rating-progress__segment rating-progress__segment--reasoned" style={{ width: percent(reasonedShare) }} />}  </div>;
}
