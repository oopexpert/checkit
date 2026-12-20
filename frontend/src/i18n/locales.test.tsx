import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '.';
import { StatusPage } from '../features/status/StatusPage';
import { parseQuantityInput } from '../lib/quantity';
import { jsonResponse, okBody } from '../test/fakes';
import { renderWithI18n } from '../test/render';
import de from './locales/de.json';
import en from './locales/en.json';

type Translations = Record<string, string>;

function flatten(obj: Record<string, unknown>, prefix = ''): Translations {
  const result: Translations = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'object' && value !== null) {
      Object.assign(result, flatten(value as Record<string, unknown>, `${prefix}${key}.`));
    } else {
      result[`${prefix}${key}`] = String(value);
    }
  }
  return result;
}

const flatDe = flatten(de);
const flatEn = flatten(en);
const languages: Array<[string, Translations]> = [['de', flatDe], ['en', flatEn]];

function placeholders(text: string): string[] {
  return (text.match(/\{\{[^}]*\}\}/gu) ?? []).map((token) => token.replace(/\s+/gu, '')).sort();
}

function pluralBases(flat: Translations): { withOne: string[]; withOther: string[] } {
  const keys = Object.keys(flat);
  return {
    withOne: keys.filter((key) => key.endsWith('_one')).map((key) => key.slice(0, -4)),
    withOther: keys.filter((key) => key.endsWith('_other')).map((key) => key.slice(0, -6)),
  };
}

/** Simuliert die Browser-Sprachliste (der Detektor liest `navigator.languages`, dann `navigator.language`). */
function browserLanguages(...list: string[]): void {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(list);
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(list[0] ?? '');
}

describe('Sprachdateien: Vollstaendigkeit und Form', () => {
  it('en.json hat genau die Schluessel von de.json', () => {
    const missing = Object.keys(flatDe).filter((key) => !(key in flatEn));
    const extra = Object.keys(flatEn).filter((key) => !(key in flatDe));
    expect({ missing, extra }).toEqual({ missing: [], extra: [] });
  });

  it('je Schluessel stimmen die {{...}}-Platzhalter ueberein (als Multimenge)', () => {
    const mismatches = Object.keys(flatDe)
      .filter((key) => key in flatEn)
      .filter((key) => placeholders(flatDe[key]!).join('|') !== placeholders(flatEn[key]!).join('|'))
      .map((key) => `${key}: de ${placeholders(flatDe[key]!).join(' ')} / en ${placeholders(flatEn[key]!).join(' ')}`);
    expect(mismatches).toEqual([]);
  });

  it.each(languages)('%s: Pluralpaare _one/_other sind vollstaendig', (_language, flat) => {
    const { withOne, withOther } = pluralBases(flat);
    // _other darf auch ohne _one stehen, wenn der Basisschluessel die Einzahl traegt (i18next-Rueckfall).
    const missingOther = withOne.filter((base) => !withOther.includes(base));
    const missingOne = withOther.filter((base) => !withOne.includes(base) && !(base in flat));
    expect({ missingOther, missingOne }).toEqual({ missingOther: [], missingOne: [] });
    expect(withOne.length).toBeGreaterThan(20);
  });

  it.each(languages)('%s: kein Wert ist leer', (_language, flat) => {
    const empty = Object.entries(flat).filter(([, value]) => value.trim() === '').map(([key]) => key);
    expect(empty).toEqual([]);
  });

  it('en.json enthaelt keine deutschen Umlaute oder ß (unuebersetzte Reste)', () => {
    // Keine Ausnahmen noetig; falls ein deutscher Eigenname je erlaubt sein soll, hier ausdruecklich und mit Grund eintragen.
    const offenders = Object.entries(flatEn).filter(([, value]) => /[äöüßÄÖÜ]/u.test(value)).map(([key, value]) => `${key}: ${value}`);
    expect(offenders).toEqual([]);
  });

  it('englische Plurale werden von i18next richtig aufgeloest (Einzahl, Mehrzahl, Null)', () => {
    const { t } = createI18n({}, { language: 'en' });
    expect(t('inspectors.count', { count: 1 })).toBe('1 person');
    expect(t('inspectors.count', { count: 2 })).toBe('2 people');
    expect(t('users.count', { count: 1 })).toBe('1 user');
    expect(t('users.count', { count: 0 })).toBe('0 users');
    expect(t('unitsUnderTest.count', { count: 3 })).toBe('3 units under test');
  });

  it('jedes englische Pluralpaar liefert fuer 1 den _one- und fuer 2 den _other-Text', () => {
    const { t } = createI18n({}, { language: 'en' });
    const resolve = (base: string, suffix: 'one' | 'other', count: number): { actual: string; expected: string } => {
      const template = flatEn[`${base}_${suffix}`]!;
      const params: Record<string, string | number> = { count };
      for (const token of placeholders(template)) {
        const name = token.slice(2, -2);
        if (name !== 'count') params[name] = `<${name}>`;
      }
      const expected = template.replace(/\{\{(\w+)\}\}/gu, (_match, name: string) => String(params[name]));
      return { actual: String(t(base as never, params as never)), expected };
    };
    const wrong = pluralBases(flatEn).withOne
      .filter((base) => `${base}_other` in flatEn)
      .flatMap((base) => [
        { key: `${base}_one`, ...resolve(base, 'one', 1) },
        { key: `${base}_other`, ...resolve(base, 'other', 2) },
      ])
      .filter(({ actual, expected }) => actual !== expected)
      .map(({ key, actual, expected }) => `${key}: ${actual} != ${expected}`);
    expect(wrong).toEqual([]);
  });
});

describe('Sprachdateien: Eingaberegeln und Zahlenformate stimmen mit dem Code ueberein', () => {
  it('Beispiele in den englischen Mengenhinweisen verwenden das Dezimalkomma und werden vom Parser akzeptiert', () => {
    const keys = [
      'checks.capture.errors.VALUE_NOT_A_NUMBER',
      'checks.capture.errors.format',
      'unitsUnderTest.checkElements.errors.defaultQuantityFormat',
    ];
    for (const key of keys) {
      const examples = flatEn[key]!.match(/\d+(?:[.,]\d+)?/gu) ?? [];
      expect(examples.length, key).toBeGreaterThan(0);
      for (const example of examples) {
        expect(parseQuantityInput(example), `${key}: ${example}`).toMatchObject({ kind: 'value' });
      }
    }
    expect(parseQuantityInput('12.5')).toEqual({ kind: 'invalid' });
    expect(flatEn['unitsUnderTest.checkElements.errors.defaultQuantityFormat']).toContain('12,5');
    expect(flatEn['unitsUnderTest.checkElements.defaultQuantityHint']).toContain('decimal comma');
  });

  it('kein englischer Text nennt Tausendertrenner mit Komma oder Dezimalpunkt-Beispiele', () => {
    const offenders = Object.entries(flatEn)
      .filter(([, value]) => /\d{1,3}(?:,\d{3})+(?!\d)/u.test(value) || /\d\.\d/u.test(value))
      .map(([key, value]) => `${key}: ${value}`);
    expect(offenders).toEqual([]);
  });
});

describe('Spracherkennung (createI18n ohne feste Sprache)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['en-US', 'en', 'System status'],
    ['en-GB', 'en', 'System status'],
    ['de-DE', 'de', 'Systemstatus'],
    ['de-AT', 'de', 'Systemstatus'],
    ['de-CH', 'de', 'Systemstatus'],
    ['fr-FR', 'de', 'Systemstatus'],
  ])('Browser %s ergibt Sprache %s', (browserLanguage, expectedLanguage, expectedHeading) => {
    browserLanguages(browserLanguage);
    const i18n = createI18n();
    expect(i18n.resolvedLanguage).toBe(expectedLanguage);
    expect(i18n.t('status.heading')).toBe(expectedHeading);
    expect(document.documentElement.lang).toBe(expectedLanguage);
  });

  it('die Testumgebung selbst meldet Deutsch (zentrale Festlegung in src/test/setup.ts)', () => {
    // Ohne Mocks: jsdom meldet `en-US`. Bleibt dieser Test gruen, kippt keine Instanz ohne Sprache auf Englisch.
    const i18n = createI18n();
    expect(navigator.language).toBe('en-US');
    expect(i18n.resolvedLanguage).toBe('de');
    expect(i18n.t('status.heading')).toBe('Systemstatus');
  });
});

describe('Englische Oberflaeche: echte Seite', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('StatusPage zeigt englische Texte ohne Rohschluessel und setzt Titel und lang', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(okBody, 200))));
    const { container } = renderWithI18n(<StatusPage />, { i18n: createI18n({}, { language: 'en' }) });

    expect(screen.getByRole('heading', { level: 1, name: 'System status' })).toBeInTheDocument();
    expect(await screen.findByText('Backend: ok')).toBeInTheDocument();
    expect(screen.getByText('Database: ok')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh status' })).toBeInTheDocument();
    expect(document.title).toBe('System status – CheckIt');
    expect(document.documentElement.lang).toBe('en');
    expect(container.textContent).not.toMatch(/\b(status|app|auth|errors)\.[a-zA-Z]+/u);
    expect(screen.queryByText('Systemstatus')).not.toBeInTheDocument();
  });
});
