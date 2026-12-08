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

  it('enthaelt die verbindlichen Texte zur Kategorienzuordnung', () => {
    expect(de.categories.types.importanceHint).toBe('Ganze Zahl von 1 bis 10. Je höher, desto stärker zählt der Typ in der Auswertung.');
    expect(de.categories.types.errors.typeAssigned).toBe('‚{{type}}‘ ist der Kategorie ‚{{category}}‘ bereits zugeordnet. Ändern Sie dort die Gewichtung.');
    expect(de.categories.types.empty).toBe('Dieser Kategorie ist noch kein Prüfmerkmaltyp zugeordnet.');
    expect(de.categories.notFound).toBe('Diese Kategorie existiert nicht mehr.');
    expect(de.categories.types.assignmentNotFound).toBe('Diese Zuordnung existiert nicht mehr.');
  });

  it('enthaelt die verbindlichen Texte der Prüfmerkmale', () => {
    expect(de.unitsUnderTest.detailHeading).toBe('Prüfobjekt ‚{{unit}}‘');
    expect(de.unitsUnderTest.detailBackToList).toBe('Zurück zu den Prüfobjekten');
    expect(de.unitsUnderTest.checkElements.empty).toBe('Dieses Prüfobjekt hat noch kein Prüfmerkmal.');
    expect(de.unitsUnderTest.checkElements.maxValueHint).toBe('Ganze Zahl ab 1, zum Beispiel die Anzahl der Fenster im Raum. Leer lassen, wenn es keinen Höchstwert gibt.');
    expect(de.unitsUnderTest.checkElements.errors.maxValueRange).toBe('Der Maximalwert muss eine ganze Zahl von 1 bis 1.000.000 sein.');
    expect(de.unitsUnderTest.checkElements.removeDescription).toBe('Das Prüfmerkmal und sein Maximalwert werden endgültig entfernt. Der Prüfmerkmaltyp bleibt der Kategorie zugeordnet.');
  });

  it('enthaelt die verbindlichen Texte zum Entfernen einer Prüfmerkmaltyp-Zuordnung', () => {
    expect(de.categories.types.remove.action).toBe('Zuordnung entfernen');
    expect(de.categories.types.remove.title).toBe('Zuordnung ‚{{type}}‘ aus Kategorie ‚{{category}}‘ entfernen?');
    expect(de.categories.types.remove.description).toBe('Der Prüfmerkmaltyp bleibt erhalten, gehört dann aber nicht mehr zu dieser Kategorie. Die Gewichtung ({{importance}}) geht verloren. Das lässt sich nicht rückgängig machen.');
    expect(de.categories.types.remove.inUse.intro).toBe('Die Zuordnung kann nicht entfernt werden, weil Prüfmerkmale sie noch verwenden. Betroffene Prüfobjekte ({{count}}):');
    expect(de.references.more).toBe('… und {{count}} weitere');
  });

  it('enthaelt die gezielte Bestätigung zum Löschen eines Prüfobjekts', () => {
    expect(de.unitsUnderTest.delete.title).toBe('Prüfobjekt ‚{{name}}‘ löschen?');
    expect(de.unitsUnderTest.delete.description).toBe('Das Prüfobjekt wird endgültig entfernt. Das lässt sich nicht rückgängig machen.');
    expect(de.unitsUnderTest.delete.descriptionWithCount_one).toContain('{{count}} Prüfmerkmal');
    expect(de.unitsUnderTest.delete.descriptionWithCount_other).toContain('{{count}} Prüfmerkmale');
    expect(de.unitsUnderTest.delete.notFound).toBe('Dieses Prüfobjekt existiert nicht mehr.');
  });
});
