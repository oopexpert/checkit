import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';

// Sprache der Testumgebung: jsdom meldet `en-US`; seit es eine englische Sprachdatei gibt, wuerde jede
// Instanz ohne ausdrueckliche Sprache (`createI18n()` mit Spracherkennung) auf Englisch kippen.
// Bestehende Tests erwarten Deutsch, daher steht `navigator.languages` zentral auf Deutsch (der Detektor
// wertet `languages` vor `language` aus). Als Zugriffsmethode (nicht als Wert) definiert, damit Tests sie
// weiter per `vi.spyOn(navigator, 'languages', 'get')` ersetzen und danach wiederherstellen koennen.
// `navigator.language` bleibt unveraendert (Zeit-/Datumsformate in Tests haengen daran).
Object.defineProperty(navigator, 'languages', { configurable: true, get: () => ['de-DE', 'de'] });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.title = '';
  document.documentElement.lang = '';
  // jsdom behaelt `localStorage` zwischen Tests derselben Datei: keine gespeicherte Sprachwahl in andere Tests leaken lassen.
  try {
    localStorage.clear();
  } catch {
    // Tests mit werfendem Speicher ersetzen `localStorage` selbst und stellen ihn wieder her.
  }
});
