import { resources } from './resources';

/** Schluessel im `localStorage`: die bewusste Sprachwahl des Benutzers (pro Browser, kein Backend). */
export const languageStorageKey = 'checkit.language';

export type SelectableLanguage = keyof typeof resources;

/** Waehlbare Sprachen = Sprachdateien in `resources` (nicht doppelt gepflegt). */
export const selectableLanguages = Object.keys(resources) as SelectableLanguage[];

export function isSelectableLanguage(value: unknown): value is SelectableLanguage {
  return typeof value === 'string' && (selectableLanguages as string[]).includes(value);
}

/** Gespeicherte Wahl; unbekannte Werte und ein nicht verfuegbarer Speicher ergeben `undefined`. */
export function readStoredLanguage(): SelectableLanguage | undefined {
  try {
    const stored = localStorage.getItem(languageStorageKey);
    return isSelectableLanguage(stored) ? stored : undefined;
  } catch {
    return undefined;
  }
}

/** Speichert die Wahl; ein nicht verfuegbarer Speicher ist kein Fehler (der Wechsel gilt dann nur fuer die Sitzung). */
export function storeLanguage(language: SelectableLanguage): void {
  try {
    localStorage.setItem(languageStorageKey, language);
  } catch {
    // Datenschutzmodus oder Speicher voll: die Wahl gilt nur fuer die laufende Sitzung.
  }
}
