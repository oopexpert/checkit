import { describe, expect, it } from 'vitest';
import { safeReturnPath } from './returnPath';

describe('sicheres Rueckkehrziel', () => {
  it.each([
    ['undefined', undefined],
    ['null', null],
    ['Zahl', 42],
    ['leer', ''],
    ['relativer Pfad', 'users'],
    ['HTTPS-URL', 'https://evil.example'],
    ['JavaScript-URL', 'javascript:alert(1)'],
    ['protokollrelativer Pfad', '//evil.example'],
    ['Backslash am Anfang', '/\\evil'],
    ['Backslash im Pfad', '/users\\evil'],
    ['Tabulator', '/\\t/evil'],
    ['Tabulatorzeichen', '/\t/evil'],
    ['Zeilenumbruch', '/a\nb'],
    ['Wagenruecklauf', '/a\rb'],
    ['Steuerzeichen', '/a\u0000b'],
    ['Steuerzeichen am Ende', '/users\u007f'],
  ])('verwirft %s zu /', (_label, target) => {
    expect(safeReturnPath(target)).toBe('/');
  });

  it.each(['/login', '/login?x=1', '/login#a', '/login/', '/login/?x=1#top'])(
    'verwirft die Anmeldeschleife %s zu /', (target) => {
      expect(safeReturnPath(target)).toBe('/');
    },
  );

  it.each([
    ['/users?sort=name#list', '/users?sort=name#list'],
    ['/users?tab=a#details', '/users?tab=a#details'],
    ['/', '/'],
  ])('behaelt das lokale Ziel %s unveraendert', (target, expected) => {
    expect(safeReturnPath(target)).toBe(expected);
  });
});
