import { describe, expect, it } from 'vitest';
import de from './locales/de.json';
import en from './locales/en.json';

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
  it('enthält die übersetzten Namen für Logo-Link und Anmeldebild', () => {
    expect(de.app.brandHome).toBe('CheckIt – zur Startseite');
    expect(de.auth.login.logoAlt).toBe('CheckIt');
    expect(de.app).not.toHaveProperty('start');
    expect(de.app).not.toHaveProperty('name');
    expect(de.auth.login).not.toHaveProperty('lockoutHint');
  });
  it('enthält alle Texte für Footer und Impressum', () => {
    expect(de.legal).not.toHaveProperty('footerNavigation');
    expect(de.legal.imprint).toEqual({
      documentTitle: 'Impressum – CheckIt',
      heading: 'Impressum',
      sectionHeading: 'Angaben gemäß § 5 DDG',
      name: 'Name',
      address: 'Anschrift',
      contact: 'Kontakt',
      email: 'E-Mail',
      back: 'Zurück',
      toStart: 'Zur Startseite',
    });
  });
  it('findet Quelldateien (Test ist nicht leer gelaufen)', () => {
    expect(Object.keys(sources).some((path) => path.endsWith('StatusPage.tsx'))).toBe(true);
  });

  it('Sortierung, Textvergleich und Kleinschreibung nennen im Produktivcode keine feste Sprache', () => {
    const fixedGerman = /localeCompare\([^()]*,\s*['"]de['"]|Intl\.(?:Collator|DateTimeFormat|NumberFormat)\(\s*['"]de['"]|toLocale(?:Date|Time)?String\(\s*['"]de['"]/;
    const localeLessCase = /toLocale(?:Lower|Upper)Case\(\s*\)/;
    expect(fixedGerman.test("a.name.localeCompare(b.name, 'de', { sensitivity: 'base' })")).toBe(true);
    expect(fixedGerman.test('new Intl.Collator("de")')).toBe(true);
    expect(localeLessCase.test('name.toLocaleLowerCase()')).toBe(true);
    expect(localeLessCase.test('name.toLocaleLowerCase(language)')).toBe(false);
    const productionFiles = Object.entries(sources).filter(([path]) => !path.includes('/sandbox/'));
    expect(productionFiles.some(([path]) => path.endsWith('UnitsUnderTestPage.tsx'))).toBe(true);
    expect(productionFiles.some(([path]) => path.endsWith('textCompare.ts'))).toBe(true);
    const offenders = productionFiles
      .filter(([, code]) => fixedGerman.test(code) || localeLessCase.test(code))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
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
        const pluralBase = key.replace(/_(one|other)$/u, '');
        const exactUse = new RegExp(`(?:'|"|\x60)${escapedKey}(?:'|"|\x60)`).test(code);
        const i18nextPluralUse = key !== pluralBase && new RegExp(`(?:'|"|\x60)${pluralBase}(?:'|"|\x60)`).test(code);
        return !exactUse && !i18nextPluralUse;
      });
    expect(unused).toEqual([]);
    expect(code).toContain('`status.state.${');
  });

  it('enthaelt in deutschen Benutzertexten keinen veralteten Begriff Maximalwert', () => {
    expect(JSON.stringify(de)).not.toMatch(/maximalwert/iu);
  });

  it('enthaelt die verbindlichen Texte zur Kategorienzuordnung', () => {
    expect(de.categories.types.importanceHint).toBe('Ganze Zahl von 1 bis 10. Je höher, desto stärker zählt der Typ in der Auswertung.');
    expect(de.categories.types.errors.typeAssigned).toBe('‚{{type}}‘ ist der Kategorie ‚{{category}}‘ bereits zugeordnet. Ändern Sie dort die Gewichtung.');
    expect(de.categories.types.empty).toBe('Dieser Kategorie ist noch kein Prüfmerkmaltyp zugeordnet.');
    expect(de.categories.notFound).toBe('Diese Kategorie existiert nicht mehr.');
    expect(de.categories.types.assignmentNotFound).toBe('Diese Zuordnung existiert nicht mehr.');
  });

  it('trennt Ebene (Reihenfolge der Abfrage) und Gewichtung (Bedeutung in der Auswertung) in Texten und Sprachen', () => {
    expect(JSON.stringify(de)).not.toMatch(/priorit/iu);
    expect(JSON.stringify(en)).not.toMatch(/priorit/iu);
    expect(de.categories.types.level).toBe('Ebene');
    expect(de.categories.types.levelHint).toBe('Ganze Zahl von 1 bis 10. Legt fest, in welcher Reihenfolge die Prüfmerkmale in der Prüfung abgefragt werden (niedrige Ebene zuerst, bei gleicher Ebene nach Name). Hat keinen Einfluss auf die Gewichtung.');
    expect(de.categories.types.importanceHint).not.toMatch(/Reihenfolge|Ebene/u);
    expect(en.categories.types.level).toBe('Level');
    expect(en.categories.types.levelHint).toMatch(/order/u);
    expect(en.categories.types.levelHint).toMatch(/no effect on the importance/u);
    expect(en.categories.types.importanceHint).not.toMatch(/order|level/iu);
    expect(de.categories.types.importanceValue).toBe('Gewichtung {{value}}');
    expect(de.categories.types.levelValue).toBe('Ebene {{value}}');
    expect(en.categories.types.levelValue).toBe('Level {{value}}');
    expect(de.categories.types.errors.levelRequired).toBe('Geben Sie eine Ebene an.');
    expect(de.categories.types.errors.levelRange).toBe('Die Ebene muss eine ganze Zahl von {{min}} bis {{max}} sein.');
    expect(en.categories.types.errors.levelRequired).toBe('Enter a level.');
    expect(en.categories.types.errors.levelRange).toBe('The level must be an integer from {{min}} to {{max}}.');
    expect(de.categories.types.changeAccessible).toBe('Gewichtung und Ebene von ‚{{name}}‘ ändern');
    expect(en.categories.types.remove.description).toContain('level ({{level}})');
  });

  it('enthaelt die verbindlichen Texte der Prüfmerkmale', () => {
    expect(de.unitsUnderTest.detailHeading).toBe('Prüfobjekt ‚{{unit}}‘');
    expect(de.unitsUnderTest.detailBackToList).toBe('Zurück zu den Prüfobjekten');
    expect(de.unitsUnderTest.checkElements.empty).toBe('Dieses Prüfobjekt hat noch kein Prüfmerkmal.');
    expect(de.unitsUnderTest.checkElements.defaultQuantityHint).toBe('Zahl größer als 0, zum Beispiel die Anzahl der Fenster im Raum oder die Fläche. Dezimalstellen mit Komma, höchstens 6. Leer lassen, wenn zunächst keine Standardmenge vorgeschlagen werden soll. Eine in einer Prüfung eingetragene Menge wird sofort als neue Standardmenge übernommen; hier lässt sie sich von Hand setzen. Entfernen des Prüfmerkmals leert sie, die nächste Prüfung führt sie wieder nach. Die Standardmenge gehört nicht zur Version und löst keine neue Freigabe aus.');
    expect(de.unitsUnderTest.checkElements.errors.defaultQuantityFormat).toBe('Geben Sie die Standardmenge als Zahl mit Komma an, zum Beispiel 12,5.');
    expect(de.unitsUnderTest.checkElements.errors.defaultQuantityRange).toBe('Die Standardmenge muss eine Zahl größer als 0 und höchstens 1.000.000 sein, mit höchstens 6 Nachkommastellen.');
    expect(de.unitsUnderTest.checkElements.removeDescription).toBe('Das Prüfmerkmal und seine Standardmenge werden endgültig entfernt. Der Prüfmerkmaltyp bleibt der Kategorie zugeordnet.');
  });

  it('enthaelt die verbindlichen Texte zum Entfernen einer Prüfmerkmaltyp-Zuordnung', () => {
    expect(de.categories.types.remove.action).toBe('Zuordnung entfernen');
    expect(de.categories.types.remove.title).toBe('Zuordnung ‚{{type}}‘ aus Kategorie ‚{{category}}‘ entfernen?');
    expect(de.categories.types.remove.description).toBe('Der Prüfmerkmaltyp bleibt erhalten, gehört dann aber nicht mehr zu dieser Kategorie. Die Gewichtung ({{importance}}) und die Ebene ({{level}}) gehen verloren. Das lässt sich nicht rückgängig machen.');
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

  it('enthaelt die verbindlichen Texte zum Löschen einer Kategorie', () => {
    expect(de.categories.delete.action).toBe('Kategorie löschen');
    expect(de.categories.delete.title).toBe('Kategorie ‚{{name}}‘ löschen?');
    expect(de.categories.delete.description).toBe('Die Kategorie wird endgültig entfernt. Das lässt sich nicht rückgängig machen.');
    expect(de.categories.delete.descriptionWithCount_one).toBe('Die Kategorie und die Zuordnung ihres {{count}} Prüfmerkmaltyps werden endgültig entfernt. Die Prüfmerkmaltypen selbst bleiben erhalten. Das lässt sich nicht rückgängig machen.');
    expect(de.categories.delete.descriptionWithCount_other).toContain('Zuordnung ihrer {{count}} Prüfmerkmaltypen');
    expect(de.categories.delete.inUse.intro).toBe('Die Kategorie kann nicht gelöscht werden, weil ihr noch Prüfobjekte zugeordnet sind. Betroffene Prüfobjekte ({{count}}):');
    expect(de.categories.delete.inUse.hint).toBe('Löschen Sie zuerst diese Prüfobjekte.');
    expect(de.references.more).toBe('… und {{count}} weitere');
  });

  it('enthaelt die verbindlichen Texte zum Löschen eines Prüfmerkmaltyps', () => {
    expect(de.checkElementTypes.delete.action).toBe('Prüfmerkmaltyp löschen');
    expect(de.checkElementTypes.delete.title).toBe('Prüfmerkmaltyp ‚{{name}}‘ löschen?');
    expect(de.checkElementTypes.delete.description).toBe('Der Prüfmerkmaltyp wird endgültig entfernt. Das lässt sich nicht rückgängig machen.');
    expect(de.checkElementTypes.delete.inUse.intro).toBe('Der Prüfmerkmaltyp kann nicht gelöscht werden, weil Kategorien ihn noch verwenden. Betroffene Kategorien ({{count}}):');
    expect(de.checkElementTypes.delete.inUse.hint).toBe('Entfernen Sie zuerst die Zuordnung in diesen Kategorien.');
  });

  it('enthält die verbindlichen Texte zum Löschen eines Qualitätsmerkmaltyps', () => {
    expect(de.qualityElementTypes.delete.title).toBe('Qualitätsmerkmaltyp ‚{{name}}‘ löschen?');
    expect(de.qualityElementTypes.delete.description).toBe('Der Qualitätsmerkmaltyp wird endgültig entfernt. Das lässt sich nicht rückgängig machen.');
    expect(de.references.QUALITY_ELEMENT.intro_other).toContain('Betroffene Qualitätsmerkmale ({{count}}):');
    expect(de.qualityElementTypes.delete.inUse.hint).toBe('Entfernen Sie zuerst diese Qualitätsmerkmale im Tab ‚Qualitätsmerkmale‘.');
  });

  it('enthaelt die verbindlichen Texte zum Löschen eines Mandanten', () => {
    expect(de.clients.delete.action).toBe('Mandant löschen');
    expect(de.clients.delete.accessible).toBe('Mandant ‚{{name}}‘ mit allen Daten löschen');
    expect(de.clients.delete.title).toBe('Mandant ‚{{name}}‘ mit allen Daten löschen?');
    expect(de.clients.delete.descriptionWithCounts).toBe('Seine zugeordneten Manager, Prüfer und Zugehörigen verlieren den Zugriff. Endgültig entfernt werden: {{list}}. Das lässt sich nicht rückgängig machen.');
    expect(de.clients.delete.descriptionEmpty).toBe('Seine zugeordneten Manager, Prüfer und Zugehörigen verlieren den Zugriff. Der Mandant wird endgültig entfernt. Das lässt sich nicht rückgängig machen.');
    expect(de.clients.delete.counts.categories_one).toBe('{{count}} Kategorie');
    expect(de.clients.delete.counts.checkElementTypes_other).toBe('{{count}} Prüfmerkmaltypen');
    expect(de.clients.delete.counts.unitsUnderTest_other).toBe('{{count}} Prüfobjekte');
    expect(de.clients.delete.counts.checks_one).toBe('{{count}} Prüfung');
    expect(de.clients.delete.counts.checks_other).toBe('{{count}} Prüfungen');
    expect(de.clients.delete.counts.releasedProfiles_one).toBe(', davon {{count}} freigegebenes Prüfprofil');
  });

  it('enthält die Texte der Qualitätsmerkmalmatrix und ihrer Rückmeldungen', () => {
    expect(de.qualityElements.empty.noRows).toBe('Dieser Kategorie ist noch kein Prüfmerkmaltyp zugeordnet.');
    expect(de.qualityElements.conflicts.alreadyExists).toBe('Dieses Qualitätsmerkmal war bereits gesetzt. Die Matrix wurde aktualisiert.');
    expect(de.profiles.detail.elementsTab).toBe('Qualitätsmerkmale ({{count}})');
  });

  it('enthält die verbindlichen Texte zur Vorschau notwendiger Bewertungen', () => {
    expect(de.profiles.detail.requiredRatingsTab).toBe('Notwendige Bewertungen');
    expect(de.requiredRatings.summary_one).toBe('{{count}} notwendige Bewertung für {{unitCount}}');
    expect(de.requiredRatings.summary_other).toBe('{{count}} notwendige Bewertungen für {{unitCount}}');
    expect(de.requiredRatings.object_one).toBe('{{count}} Prüfobjekt');
    expect(de.requiredRatings.object_other).toBe('{{count}} Prüfobjekte');
    expect(de.requiredRatings.uncovered.explanation).toBe('Für diese Prüfobjekte verlangt das Prüfprofil keine Bewertung.');
    expect(de.requiredRatings.uncovered.allCovered).toBe('Alle Prüfobjekte sind abgedeckt.');
  });

  it('enthält die verbindlichen Texte zur Erstfreigabe', () => {
    expect(de.releases.heading).toBe('Freigabe');
    expect(de.releases.notReleased).toBe('Noch nicht freigegeben');
    expect(de.releases.action).toBe('Prüfprofil freigeben');
    expect(de.releases.conflict).toBe('Das Prüfprofil wurde zwischenzeitlich geändert. Schließen Sie den Dialog, um den aktuellen Stand zu sehen.');
    expect(de.releases.changed).toBe('Seit Version {{number}} geändert: {{changes}}');
    expect(de.releases.schema).toBe('Prüfschema');
    expect(de.releases.profile).toBe('Prüfprofil');
    expect(de.releases.schemaAndProfile).toBe('Prüfschema, Prüfprofil');
    expect(de.releases.schemaAppliesToAll).toBe('Das Prüfschema gilt für alle Prüfprofile dieses Mandanten.');
    expect(de.releases.noChanges).toBe('Keine Änderungen seit Version {{number}}');
    expect(de.releases.nothingToRelease).toBe('Seit Version {{number}} gibt es keine Änderungen.');
    expect(de.releases.draftChanged).toBe('Das Prüfprofil wurde inzwischen geändert. Prüfen Sie den aktuellen Stand und bestätigen Sie erneut.');
    expect(de.releases.dialogDescription).toContain('als Version {{number}} festgehalten');
    expect(de.releases.dialogChanges).toBe('Seit Version {{number}} geändert: {{changes}}.');
    expect(de.profiles.releaseVersion).toBe('Version {{number}}');
    expect(de.profiles.notReleased).toBe('Nicht freigegeben');
  });

  it('enthält die verbindlichen Texte beim Löschen eines Prüfprofils und nach der Freigabe', () => {
    expect(de.profiles.delete.descriptionWithCount).toBe('Das Prüfprofil, {{elements}} und {{types}} werden endgültig entfernt. Die Kategorien, Prüfmerkmaltypen und Prüfobjekte des Prüfschemas bleiben erhalten. Das lässt sich nicht rückgängig machen.');
    expect(de.profiles.delete.releasedHint).toBe('Ein freigegebenes Prüfprofil kann nicht gelöscht werden. Es wird zusammen mit dem Mandanten vom Administrator entfernt.');
    expect(de.profiles.delete.released).toBe('Das Prüfprofil wurde inzwischen freigegeben und kann nicht gelöscht werden.');
    expect(Object.keys(de.profiles.delete).filter((key) => /version/i.test(key))).toEqual([]);
  });

  it('enthält die Texte zur Prüfungsanlage und Prüfungsliste mit Zahlbezug', () => {
    expect(de.checks.count_one).toBe('{{count}} Prüfung');
    expect(de.checks.count_other).toBe('{{count}} Prüfungen');
    expect(de.checks.state.open).toBe('Offen');
    expect(de.checks.new.begin).toBe('Mit {{profile}} beginnen');
    expect(de.checks.new.errors.PROFILE_NOT_RELEASED).toBe('Dieses Prüfprofil ist nicht freigegeben.');
    expect(de.checks.new.errors.NO_REQUIRED_RATINGS).toBe('Dieses Prüfprofil verlangt keine Bewertungen. Eine Prüfung ist nicht möglich.');
  });

  it('enthält die Texte für Prüfer-Zugehörigkeiten und Lade-/Konfliktzustände', () => {
    expect(de.inspectors.noAssociates).toBe('Diesem Mandanten sind noch keine Zugehörigen zugeordnet. Der Administrator ordnet Benutzer zu; danach können Sie sie hier als Prüfer eintragen.');
    expect(de.inspectors.allAssigned).toBe('Alle Zugehörigen sind bereits Prüfer.');
    expect(de.inspectors.noCandidates).toBe('Kein passender Benutzer gefunden');
    expect(de.inspectors.errors.associateRequired).toBe('{{username}} gehört nicht zu diesem Mandanten. Der Administrator ordnet Benutzer dem Mandanten zu.');
    expect(de.inspectors.errors.inspectorViaManager).toBe('{{username}} ist Manager und hat das Prüfrecht über diese Rolle.');
    expect(de.inspectors.errors.userSelectionUnavailable).toBe('Die Benutzerauswahl konnte nicht geladen werden.');
    expect(de.inspectors.revokeConfirmDescription).toBe('{{username}} kann {{client}} nicht mehr prüfen. Der Zugriff als Zugehöriger bleibt bestehen.');
  });

  it('enthält den verbindlichen Hinweis beim Entzug der Managerrolle', () => {
    expect(de.managers.revokeConfirmDescription).toBe('{{username}} verliert den Zugriff auf {{client}} vollständig, auch als Prüfer. Soll {{username}} weiter dazugehören, ordnen Sie sie danach als Zugehörige zu.');
  });

  it('enthält die Texte der Prüfungsübersicht mit Bezugswörtern und Fortschritt', () => {
    expect(de.checks.overview.notFound).toBe('Diese Prüfung existiert nicht oder ist nicht zugänglich.');
    expect(de.checks.overview.completedLabel).toBe('Abgeschlossen am');
    expect(de.checks.overview).not.toHaveProperty('stateLabel');
    expect(de.checks.overview).not.toHaveProperty('unitCount_one');
    expect(de.checks.overview.progress).toBe('{{rated}} von {{total}} Bewertungen');
    expect(de.checks.overview.progressRatings).toBe('{{rated}} von {{total}} Bewertungen');
    expect(de.checks.overview.progressLabel).toBe('Fortschritt der Prüfung');
    expect(de.checks.overview.unitHeading).toBe('{{name}} ({{category}})');
    expect(de.checks.overview.itemNameColumn).toBe('Prüfmerkmal');
    expect(de.checks.overview.itemQuantityColumn).toBe('Menge');
    expect(de.checks.overview.itemHintColumn).toBe('Hinweis');
    expect(de.checks.overview.itemStatusColumn).toBe('Zustand');
    expect(de.checks.overview.itemQuantity).toBe('{{value}} {{unit}}');
    expect(de.checks.overview.itemQuantityNoUnit).toBe('{{value}}');
    expect(de.checks.overview.itemReasoned).toBe('Prüfmerkmal begründet nicht bewertet');
    expect(de.checks.overview.reasonedRatings_one).toBe('{{count}} Bewertung begründet nicht bewertet');
    expect(de.checks.overview.reasonedRatings_other).toBe('{{count}} Bewertungen begründet nicht bewertet');
    expect(de.checks.overview).not.toHaveProperty('reasonedSummary_one');
    expect(de.checks.overview).not.toHaveProperty('reasonedSummary_other');
    expect(de.checks.overview.itemDone).toBe('Bewertet');
    expect(de.checks.overview.itemOpen).toBe('Offen');
    expect(de.checks.overview.continue).toBe('Fortsetzen: Weiter mit {{unit}}');
    expect(de.checks.overview.allDone).toBe('Alles bewertet');
    expect(de.checks.capture).not.toHaveProperty('nextMissing');
  });

  it('enthält die Bestätigung und Rückmeldung zum Löschen einer Prüfung mit korrekter Einzahl und Nullzahl', () => {
    expect(de.checks.delete.title).toBe('Prüfung löschen?');
    expect(de.checks.delete.descriptionWithCount_one).toBe('Die Prüfung ‚{{profile}}‘ vom {{date}} mit {{count}} erfassten Bewertung wird endgültig gelöscht.');
    expect(de.checks.delete.descriptionWithCount_other).toBe('Die Prüfung ‚{{profile}}‘ vom {{date}} mit {{count}} erfassten Bewertungen wird endgültig gelöscht.');
    expect(de.checks.delete.descriptionEmpty).toBe('Die Prüfung ‚{{profile}}‘ vom {{date}} ohne erfasste Bewertungen wird endgültig gelöscht.');
    expect(de.checks.delete.notFound).toBe('Diese Prüfung existiert nicht mehr.');
    expect(de.checks.deleted).toBe('Prüfung vom {{date}} gelöscht');
  });

  it('beschreibt die Nachführung der Standardmenge im Hilfetext der Pflegeseite (Regel: jede Prüfmenge, von Hand setzbar, Entfernen leert, nicht versionsrelevant)', () => {
    for (const fragment of ['wird sofort als neue Standardmenge übernommen', 'von Hand setzen', 'Entfernen des Prüfmerkmals leert sie, die nächste Prüfung führt sie wieder nach', 'gehört nicht zur Version']) {
      expect(de.unitsUnderTest.checkElements.defaultQuantityHint).toContain(fragment);
    }
    expect(en.unitsUnderTest.checkElements.defaultQuantityHint).toContain('adopted as the new default quantity at once');
    expect(en.unitsUnderTest.checkElements.defaultQuantityHint).toContain('not part of the version');
    expect(de.unitsUnderTest.checkElements.defaultQuantityHint).toContain('Dezimalstellen mit Komma');
  });

  it('enthält Einzahl und Mehrzahl für Prüfungsabschluss', () => {
    expect(de.checks.summary.noMissing).toBe('Es fehlen keine Bewertungen.');
    expect(de.checks.summary.missing_one).toBe('{{count}} Bewertung fehlt.');
    expect(de.checks.summary.missing_other).toBe('{{count}} Bewertungen fehlen.');
    expect(de.checks.summary.reasoned_one).toContain('Prüfmerkmal wurde');
    expect(de.checks.summary.reasoned_other).toContain('Prüfmerkmale wurden');
    expect(de.checks.summary).not.toHaveProperty('zero_one');
    expect(de.checks.summary).not.toHaveProperty('zero_other');
    expect(de.checks.summary.inspectorHint).toBe('Danach ist die Prüfung nur noch lesbar. Nur ein Manager kann sie wieder öffnen.');
    expect(de.checks.summary.managerHint).toContain('Sie können sie wieder öffnen.');
  });

  it('enthält die Texte zur Erfassung und die exakten Feldfehlercodes', () => {
    expect(de.checks.capture.quantityHint).toBe('Die Menge wird für die nächste Prüfung vorgeschlagen.');
    expect(en.checks.capture.quantityHint).toBe('The quantity is suggested for the next check.');
    expect(de.checks.capture.quantityHint).not.toMatch(/Standardmenge/u);
    expect(de.checks.capture.overview).toBe('Übersicht');
    expect(de.checks.capture).not.toHaveProperty('quantityPlaceholder');
    expect(de.checks.capture).not.toHaveProperty('noDefault');
    expect(de.checks.capture.status.saved).toBe('Gespeichert');
    expect(de.checks.capture.status.saving).toBe('Wird gespeichert …');
    expect(de.checks.capture.unsent_one).toBe('{{count}} Änderung noch nicht gesendet');
    expect(de.checks.capture.unsent_other).toBe('{{count}} Änderungen noch nicht gesendet');
    expect(de.checks.capture.completedDuringEntry).toBe('Diese Prüfung wurde abgeschlossen. Ihre letzten Eingaben wurden nicht übernommen.');
    expect(de.checks.capture.completedDuringEntry_other).toBe('Diese Prüfung wurde abgeschlossen. {{count}} Eingaben wurden nicht übernommen.');
    expect(de.checks.capture.itemNotRatedDiscarded_one).toContain('{{count}} Eingabe wurde nicht übernommen');
    expect(de.checks.capture.itemNotRatedDiscarded_other).toContain('{{count}} Eingaben wurden nicht übernommen');
    expect(de.checks.capture.itemNotRatedAction).toBe('{{unit}} {{item}} nicht bewerten');
    expect(de.checks.capture.status.offline).toBe('Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.');
    expect(de.checks.capture.errors.VALUE_ABOVE_QUANTITY).toContain('Höchstens {{quantity}} möglich');
    expect(de.checks.capture.allNext).toBe('Alle {{quantity}} erfüllt, weiter');
    expect(de.checks.capture.remainingNext).toBe('Rest erfüllt, weiter');
    expect(de.checks.capture.reasonLabel).toBe('Begründung');
    expect(de.checks.capture.reasonRequired).toBe('Begründung eintragen.');
    expect(de.checks.capture.reasonTooLong).toBe('Höchstens 500 Zeichen.');
    expect(de.checks.capture.errors.QUANTITY_MUST_BE_POSITIVE).toContain('Menge 0 ist nicht möglich');
    expect(de.checks.capture.errors.QUANTITY_MUST_BE_POSITIVE).toContain('{{action}}');
    expect(de.checks.capture).not.toHaveProperty('zeroNext');
    expect(de.checks.overview).not.toHaveProperty('missingSummary_one');
    expect(de.checks.overview).not.toHaveProperty('missingSummary_other');
  });

  it('enthält die Texte zum Kommentar je Zeile in beiden Sprachen, die Eingaberegel nennt dieselbe Grenze wie der Prüfer', () => {
    expect(de.checks.capture.commentButton).toBe('Kommentar');
    expect(de.checks.capture.commentButtonFilled).toBe('Kommentar eingetragen');
    expect(de.checks.capture.commentToggle).toBe('Kommentar zu {{quality}}');
    expect(de.checks.capture.commentToggleFilled).toBe('Kommentar zu {{quality}}, Kommentar eingetragen');
    expect(de.checks.capture.commentHeading).toBe('Kommentar (optional)');
    expect(de.checks.capture.commentLabel).toBe('Kommentar (optional) zu {{quality}}');
    expect(de.checks.capture.commentReadOnly).toBe('Kommentar: {{comment}}');
    expect(de.checks.summary.commentsHeading).toBe('Kommentare ({{count}})');
    expect(de.checks.summary.commentEntry).toBe('{{unit}} / {{item}} / {{quality}}: {{comment}}');
    // Hinweis und Fehlertext beschreiben dieselbe Regel wie das Feld (maxLength 500) und der Prüfer (mehr als 500 nach Trim = abgelehnt).
    expect(de.checks.capture.commentHint).toBe('Höchstens 500 Zeichen.');
    expect(de.checks.capture.commentHint).toBe(de.checks.capture.reasonTooLong);
    expect(en.checks.capture.commentHint).toBe('At most 500 characters.');
    expect(en.checks.capture.commentHint).toBe(en.checks.capture.reasonTooLong);
    expect(en.checks.capture.commentHeading).toBe('Comment (optional)');
    expect(en.checks.summary.commentsHeading).toBe('Comments ({{count}})');
    expect(Object.keys(en.checks.capture).filter((key) => key.startsWith('comment')).sort())
      .toEqual(Object.keys(de.checks.capture).filter((key) => key.startsWith('comment')).sort());
  });
});
