import de from './locales/de.json';
import en from './locales/en.json';

export const defaultLanguage = 'de';

// Compile-Zeit-Pruefung: de.json und en.json muessen dieselbe Struktur haben
// (fehlt ein Schluessel in einer Datei, schlaegt `npm run typecheck` fehl).
const german: typeof en = de;
const english: typeof de = en;

/** Gebuendelte Sprachressourcen: eine Datei je Sprache. Weitere Sprachen = weitere Datei hier eintragen. */
export const resources = {
  de: { translation: german },
  en: { translation: english },
} as const;

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: (typeof resources)['de'];
  }
}
