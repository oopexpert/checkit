import de from './locales/de.json';

export const defaultLanguage = 'de';

/** Gebuendelte Sprachressourcen: eine Datei je Sprache. Weitere Sprachen = weitere Datei hier eintragen. */
export const resources = {
  de: { translation: de },
} as const;

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: (typeof resources)['de'];
  }
}
