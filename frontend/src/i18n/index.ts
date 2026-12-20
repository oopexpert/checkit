import i18next, { type i18n, type Resource } from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { readStoredLanguage } from './languageChoice';
import { defaultLanguage, resources } from './resources';

export interface CreateI18nOptions {
  /** Erzwingt eine Sprache (Tests); sonst gespeicherte Wahl des Benutzers, sonst Erkennung ueber die Browser-Sprache. */
  language?: string;
}

function syncDocumentLanguage(instance: i18n): void {
  const apply = () => {
    document.documentElement.lang = instance.resolvedLanguage ?? defaultLanguage;
  };
  apply();
  instance.on('languageChanged', apply);
}

/**
 * Erzeugt eine eigenstaendige i18n-Instanz. `extraResources` ergaenzt zusaetzliche
 * Sprachen (z. B. eine Testsprache), ohne dass Komponenten geaendert werden muessen.
 */
export function createI18n(extraResources: Resource = {}, options: CreateI18nOptions = {}): i18n {
  const allResources: Resource = { ...resources, ...extraResources };
  const instance = i18next.createInstance();

  // Vorrang: ausdrueckliche Sprache (Tests), dann die bewusste Wahl des Benutzers, sonst Browsersprache.
  const language = options.language ?? readStoredLanguage();
  if (!language) {
    instance.use(LanguageDetector);
  }

  void instance.use(initReactI18next).init({
    resources: allResources,
    supportedLngs: Object.keys(allResources),
    nonExplicitSupportedLngs: true,
    load: 'languageOnly',
    fallbackLng: defaultLanguage,
    lng: language,
    initAsync: false,
    interpolation: { escapeValue: false },
    detection: {
      order: ['navigator'],
      caches: [],
    },
  });

  syncDocumentLanguage(instance);
  return instance;
}

let defaultInstance: i18n | undefined;

/** Standard-Instanz der Anwendung (Browser-Spracherkennung, Rueckfall Deutsch), einmalig und traege erzeugt. */
export function getI18n(): i18n {
  defaultInstance ??= createI18n();
  return defaultInstance;
}
