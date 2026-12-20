import { describe, expect, it } from 'vitest';
import { compareText, toLowerCaseFor } from './textCompare';

describe('textCompare', () => {
  it('sortiert deutsche Umlaute in der Sprache de und beachtet die Basisempfindlichkeit', () => {
    const sorted = ['Zebra', 'Äpfel', 'Aerger'].sort((a, b) => compareText(a, b, 'de', { sensitivity: 'base' }));
    expect(sorted).toEqual(['Aerger', 'Äpfel', 'Zebra']);
    expect(compareText('äpfel', 'Äpfel', 'de', { sensitivity: 'base' })).toBe(0);
  });

  it('sortiert Zahlen mit numeric-Option numerisch statt lexikographisch', () => {
    const withNumeric = ['Wert 10', 'Wert 2'].sort((a, b) => compareText(a, b, 'de', { numeric: true }));
    const withoutNumeric = ['Wert 10', 'Wert 2'].sort((a, b) => compareText(a, b, 'de'));
    expect(withNumeric).toEqual(['Wert 2', 'Wert 10']);
    expect(withoutNumeric).toEqual(['Wert 10', 'Wert 2']);
  });

  it('unterscheidet Akzente nur ohne Basisempfindlichkeit', () => {
    expect(compareText('a', 'á', 'de', { sensitivity: 'base' })).toBe(0);
    expect(compareText('a', 'á', 'de')).not.toBe(0);
    expect(compareText('a', 'A', 'de', { sensitivity: 'base' })).toBe(0);
  });

  it('beachtet die Sprachregeln beim Sortieren (schwedisch: ä hinter z)', () => {
    expect(compareText('ä', 'z', 'sv')).toBeGreaterThan(0);
    expect(compareText('ä', 'z', 'de')).toBeLessThan(0);
  });

  it('wandelt Grossbuchstaben I je nach Sprache in tuerkisches bzw. lateinisches i um', () => {
    expect(toLowerCaseFor('I', 'tr')).toBe('ı');
    expect(toLowerCaseFor('I', 'de')).toBe('i');
    expect(toLowerCaseFor('I', 'en')).toBe('i');
  });

  it('arbeitet ohne Sprache mit der Standardlocale', () => {
    expect(typeof compareText('a', 'B', undefined)).toBe('number');
    expect(toLowerCaseFor('ABC', undefined)).toBe('abc');
  });

  it('wirft bei ungueltiger Sprachkennung nicht', () => {
    expect(() => compareText('a', 'b', 'invalid_locale')).not.toThrow();
    expect(compareText('a', 'b', 'invalid_locale')).toBeLessThan(0);
    expect(() => toLowerCaseFor('ABC', 'invalid_locale')).not.toThrow();
    expect(toLowerCaseFor('ABC', 'invalid_locale')).toBe('abc');
  });
});
