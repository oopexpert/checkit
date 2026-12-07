import { describe, expect, it } from 'vitest';
import de from './locales/de.json';

const sources = import.meta.glob(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts', '!../**/*.test.tsx', '!../test/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function flatten(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? flatten(value as Record<string, unknown>, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

describe('i18n: keine hartkodierten Benutzertexte', () => {
  it('findet Quelldateien (Test ist nicht leer gelaufen)', () => {
    expect(Object.keys(sources).some((path) => path.endsWith('StatusPage.tsx'))).toBe(true);
  });

  it('JSX enthaelt keinen Textinhalt ausser Ausdruecken ueber t(...)', () => {
    const jsxText = />[ \t]*[A-Za-zÄÖÜäöüß][^<>{}\n]*</;
    const offenders = Object.entries(sources)
      .filter(([path]) => path.endsWith('.tsx'))
      .filter(([, code]) => jsxText.test(code.replace(/=>/g, '  ')))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it('Textattribute (aria-label, title, alt, placeholder) sind keine festen Zeichenketten', () => {
    const literalAttribute = /\b(aria-label|aria-description|title|alt|placeholder)="[^"]+"/;
    const offenders = Object.entries(sources)
      .filter(([, code]) => literalAttribute.test(code))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it('jeder Schluessel der deutschen Sprachdatei wird im Code verwendet', () => {
    const code = Object.values(sources).join('\n');
    const unused = flatten(de)
      .filter((key) => !key.startsWith('status.state.'))
      .filter((key) => {
        const escapedKey = key.replaceAll('.', '\\.');
        return !new RegExp(`(?:'|"|\x60)${escapedKey}(?:'|"|\x60)`).test(code);
      });
    expect(unused).toEqual([]);
    expect(code).toContain('`status.state.${');
  });
});
