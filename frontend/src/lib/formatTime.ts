/** Formatiert eine Uhrzeit nach der Locale des Browsers (kein festes Muster). */
export function formatTime(date: Date): string {
  const locale = typeof navigator === 'undefined' ? undefined : navigator.language;
  try {
    return new Intl.DateTimeFormat(locale, { timeStyle: 'medium' }).format(date);
  } catch {
    return new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' }).format(date);
  }
}
