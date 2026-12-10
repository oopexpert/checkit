/** Formatiert ein Datum (ISO-Zeitpunkt) als Tag.Monat.Jahr nach der angegebenen Sprache. */
export function formatDate(iso: string, language: string | undefined): string {
  const date = new Date(iso);
  const options: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' };
  try {
    return new Intl.DateTimeFormat(language, options).format(date);
  } catch {
    return new Intl.DateTimeFormat(undefined, options).format(date);
  }
}
