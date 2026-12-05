interface AnnouncerProps {
  message: string;
}

/**
 * Hoefliche Live-Region fuer Hilfstechnologien. Bleibt dauerhaft im DOM; ein leerer Text
 * (waehrend des Ladens) und der anschliessende Ergebnistext werden als Aenderung angesagt.
 */
export function Announcer({ message }: AnnouncerProps) {
  return (
    <div role="status" aria-live="polite" className="visually-hidden">
      {message}
    </div>
  );
}
