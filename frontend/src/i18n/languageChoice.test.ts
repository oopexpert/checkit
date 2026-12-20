import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '.';
import { isSelectableLanguage, languageStorageKey, readStoredLanguage, selectableLanguages, storeLanguage } from './languageChoice';
import { resources } from './resources';

/** Simuliert die Browser-Sprachliste (der Detektor liest `navigator.languages`, dann `navigator.language`). */
function browserLanguages(...list: string[]): void {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(list);
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(list[0] ?? '');
}

function throwingStorage(method: 'getItem' | 'setItem') {
  return vi.spyOn(Storage.prototype, method).mockImplementation(() => {
    throw new DOMException('Speicher verweigert', 'SecurityError');
  });
}

describe('Sprachwahl: Speicher', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('waehlbar sind genau die Sprachdateien aus resources; der Speicherschluessel ist fest', () => {
    expect(selectableLanguages).toEqual(Object.keys(resources));
    expect(selectableLanguages).toEqual(['de', 'en']);
    expect(languageStorageKey).toBe('checkit.language');
    expect(isSelectableLanguage('en')).toBe(true);
    expect(isSelectableLanguage('fr')).toBe(false);
    expect(isSelectableLanguage('toString')).toBe(false);
    expect(isSelectableLanguage(undefined)).toBe(false);
  });

  it('schreibt und liest eine gueltige Wahl', () => {
    expect(readStoredLanguage()).toBeUndefined();
    storeLanguage('en');
    expect(localStorage.getItem(languageStorageKey)).toBe('en');
    expect(readStoredLanguage()).toBe('en');
  });

  it.each(['fr', 'EN', 'en-US', '', ' en', 'zufall', 'null', '__proto__'])('ignoriert den ungueltigen gespeicherten Wert "%s"', (value) => {
    localStorage.setItem(languageStorageKey, value);
    expect(readStoredLanguage()).toBeUndefined();
  });

  it('Lesen bei werfendem Speicher ergibt keine Wahl und keinen Fehler', () => {
    throwingStorage('getItem');
    expect(() => readStoredLanguage()).not.toThrow();
    expect(readStoredLanguage()).toBeUndefined();
  });

  it('Schreiben bei werfendem Speicher wirft nicht', () => {
    const setItem = throwingStorage('setItem');
    expect(() => storeLanguage('en')).not.toThrow();
    expect(setItem).toHaveBeenCalled();
  });
});

describe('Spracherkennung: Vorrang gespeicherte Wahl > Browsersprache > Deutsch', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['en', ['de-DE', 'de'], 'en'],
    ['de', ['en-US', 'en'], 'de'],
    ['en', ['fr-FR'], 'en'],
    ['fr', ['en-US', 'en'], 'en'],
    ['fr', ['de-DE', 'de'], 'de'],
    ['zufall', ['en-GB'], 'en'],
    ['EN', ['de-DE'], 'de'],
    ['', ['en-US'], 'en'],
  ])('gespeichert "%s", Browser %j ergibt %s', (stored, browser, expected) => {
    localStorage.setItem(languageStorageKey, stored);
    browserLanguages(...browser);
    const i18n = createI18n();
    expect(i18n.resolvedLanguage).toBe(expected);
    expect(document.documentElement.lang).toBe(expected);
    expect(i18n.t('app.account')).toBe(expected === 'en' ? 'My account' : 'Mein Konto');
  });

  it.each([
    [['en-US', 'en'], 'en'],
    [['de-AT'], 'de'],
    [['fr-FR'], 'de'],
  ])('ohne gespeicherte Wahl gilt die Browsersprache %j (%s) und wird nicht gespeichert', (browser, expected) => {
    browserLanguages(...browser);
    expect(createI18n().resolvedLanguage).toBe(expected);
    expect(localStorage.getItem(languageStorageKey)).toBeNull();
  });

  it('ein Wechsel ueber die Instanz allein speichert nichts (gespeichert wird nur die bewusste Wahl)', async () => {
    const i18n = createI18n();
    await i18n.changeLanguage('en');
    expect(localStorage.getItem(languageStorageKey)).toBeNull();
  });

  it('eine ausdrueckliche Sprache (Tests) hat Vorrang vor der gespeicherten Wahl', () => {
    localStorage.setItem(languageStorageKey, 'en');
    expect(createI18n({}, { language: 'de' }).resolvedLanguage).toBe('de');
  });

  it('ein werfender Speicher beim Lesen faellt auf die Browsersprache zurueck, ohne Fehler', () => {
    throwingStorage('getItem');
    browserLanguages('en-US');
    expect(() => createI18n()).not.toThrow();
    expect(createI18n().resolvedLanguage).toBe('en');
  });
});

describe('Test-Isolation (src/test/setup.ts leert localStorage nach jedem Test)', () => {
  it('Teil 1: hinterlaesst eine gespeicherte Wahl', () => {
    storeLanguage('en');
    expect(readStoredLanguage()).toBe('en');
  });

  it('Teil 2: findet die Wahl des vorigen Tests nicht mehr vor', () => {
    expect(localStorage.getItem(languageStorageKey)).toBeNull();
    expect(createI18n().resolvedLanguage).toBe('de');
  });
});