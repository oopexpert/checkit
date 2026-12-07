# US-2.21: Prüfobjekte anlegen und auflisten

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – Prüfobjekte (z. B. „Raum 1.04“) sind das, was später geprüft wird.
- **Abhängigkeiten:** US-2.17, Migration `V8__unit_under_test`
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.20, US-2.23 (Konfliktstellen: Sprachdatei, Routen, Mandantennavigation)

## Story

Als Manager möchte ich Prüfobjekte anlegen, jeweils genau einer Kategorie zugeordnet, und auflisten, damit ich festlege, was geprüft wird und welche Prüfmerkmale gelten.

## Scope

- IN: Bereich „Prüfobjekte“ im Mandantenkontext (nur Manager), Liste (Name, Kategorie), Anlegen (Name, Kategorie), Namenseindeutigkeit je Mandant (nicht je Kategorie), Kategorie nach dem Anlegen nicht änderbar.
- OUT: Umbenennen (2.22), Prüfmerkmale (2.24), Löschen (2.26), Kategoriewechsel (Weg: löschen und neu anlegen). Rechte, Zustände, Fokus, Struktur wie US-2.17.

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-2.17 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`UNIT_UNDER_TEST_ALREADY_EXISTS`, `NAME_TAKEN`)

## Eigene Akzeptanzkriterien

- **AC1 – Liste:** Given Prüfobjekte, When „Prüfobjekte“ geöffnet wird, Then Tabelle mit „Name“ und „Kategorie“ (Kategoriename, nie eine ID), deutsch sortiert nach Name ohne Beachtung der Groß-/Kleinschreibung, „4 Prüfobjekte“ („1 Prüfobjekt“) daneben, Überschrift nicht wiederholt; Zustände wie US-2.17 AC4.
- **AC2 – Anlegen mit Kategorie:** Given Kategorien, When „Prüfobjekt anlegen“ (fester Platz über der Liste) betätigt, Name eingegeben und die Kategorie über ihren Namen gewählt wird (lesbare Auswahl, filterbar und per Tastatur bedienbar, ohne Vorbelegung), Then Rückkehr zur Liste, Eintrag „Neu angelegt“ markiert, Fokus darauf, keine Erfolgsmeldung; Abbrechen mit Rückfrage wie US-2.17 AC9.
- **AC3 – Keine Kategorie vorhanden:** Given der Mandant hat keine Kategorie, When das Formular geöffnet wird, Then ist nur die Kategorie-Auswahl nicht nutzbar, mit Hinweis „Legen Sie zuerst eine Kategorie an.“ und Link zu „Kategorien“; andere Felder bleiben bedienbar.
- **AC4 – Kategorie Pflicht und gültig:** Given keine oder eine nicht (mehr) vorhandene Kategorie, When gesendet wird, Then 422 `CATEGORY_REQUIRED` bzw. `CATEGORY_UNKNOWN`, am Feld „Kategorie auswählen“ bzw. „Diese Kategorie gibt es nicht mehr. Wählen Sie eine andere.“, Name bleibt, Fokus im Feld; eine Kategorie eines anderen Mandanten gilt als unbekannt.
- **AC5 – Name:** Given Namensregeln wie US-2.17 AC7, When verletzt, Then Meldung am Feld; Eindeutigkeit gilt mandantenweit: gleicher Name in einer anderen Kategorie ergibt `NAME_TAKEN`; Namensraum ist eigen (neben Kategorie „Büro“ ist Prüfobjekt „Büro“ zulässig).
- **AC6 – Kategorie unveränderlich:** Given ein Prüfobjekt, When die Schnittstelle zum Ändern mit einer Kategorie aufgerufen wird, Then wird diese abgelehnt und die Kategorie bleibt; die Oberfläche bietet keinen Weg, sie zu ändern.
- **AC7 – Persistenz:** Given `V8__unit_under_test`, When Constraints (`UNIQUE (check_schema_id, name_key)`, zusammengesetzter Schlüssel Kategorie/Schema) einzeln provoziert werden, Then Fachfehler statt 500; Antwort: Name, Kategoriename, `version`, keine `id`.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `klein`: ein Entwicklerauftrag, kein Review. **T3:** neue SQL-Art nur im zusammengesetzten Fremdschlüssel (`(category_id, check_schema_id)` → `category(id, check_schema_id)`): höchstens EINE neue Methode in der vorhandenen `CategoryRepositoryIT` (Unique je Schema über Kategorien hinweg, Fremdschlüssel verhindert Kategorie eines anderen Schemas, Mandantenfilter, Stempel); keine neue Klasse. Die Kategorie-Auswahl nutzt die vorhandene filterbare Auswahl (verallgemeinern statt kopieren). AC6 (Kategorie unveränderlich): es gibt in dieser Story keinen Änderungspfad; der Beleg folgt mit US-2.22 (Umbenennen darf keine Kategorie annehmen). Seiten zuerst in der Sandbox-Struktur (Regel (d)); Verdrahtungstest mit Router-State; Fokus-Assertions mit `waitFor`.

Backend Unit/Slice 250 Tests (1 begründeter Skip, voller Lauf ohne Docker inklusive Server-Tests), `CategoryRepositoryIT` 5/5 (6,4 s, Docker); Frontend 375 Tests in 44 Dateien, Typecheck und Build grün; Rauchtest 74/74 gegen frischen Stack. Kein Review (Größe `klein`), keine Gegenprobe.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `UnitUnderTestHttpSliceTest.requiresManagerForBothRoutesAndChecksPermissionBeforeBody` (GET und POST: 401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, fremd == fehlend, Rechte vor Body), `…rejectsMissingOrInvalidCsrfWithoutCreatingAnything`; `RouteInventoryTest` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `UnitUnderTestCreate.test › maps a server duplicate to the name field and preserves the entered value`, `… requires category, chooses by keyboard and creates with selected category` | ✔ |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | T1 (Frontend), T4 | `UnitsUnderTestPage.test › markiert und fokussiert den neuen Eintrag auch nach dem Löschen des Router-States; fokussiert h1 als Fallback`; axe in `sandbox/registry.test`; `i18n.test`; Rauchtest US-2.21 | ✔ |
| S-DOPPELTER-NAME | T1, T2, T1 (Frontend) | `UnitUnderTestServiceTest.validatesCategoryThenChecksClientWideNameAndWritesActor` (mandantenweit); `UnitUnderTestHttpSliceTest.validatesNamesAndCategoriesUsingTheProblemContract` (409 `NAME_TAKEN`); `UnitUnderTestCreate.test › shows no-category guidance …, and maps duplicate errors inline` | ✔ |
| AC1, AC2 | T1, T2, T1 (Frontend), T4 | `UnitUnderTestServiceTest.sortsInGermanOrder`; `UnitUnderTestHttpSliceTest.createsAndListsSortedClientScopedUnitsWithoutIdentifiers`; `UnitsUnderTest.test › lists names with human-readable category and marks/focuses …`; `UnitUnderTestCreate.test › requires category, chooses by keyboard …`; `UnitUnderTestCreatePage.test › legt an und navigiert mit newlyCreated in den Router-State zur Liste`; Rauchtest Anlegen | ✔ |
| AC3, AC4 | T1, T2, T1 (Frontend), T4 | `UnitUnderTestServiceTest.validatesRequiredAndUnknownCategoryBeforeDuplicateLookup`; `UnitUnderTestHttpSliceTest.validatesNamesAndCategoriesUsingTheProblemContract` (422 am Feld `category`, fremder Mandant = unbekannt); `UnitUnderTestCreate.test › shows no-category guidance …`; Rauchtest „Pflichtmeldung am Feld Kategorie“ | ✔ |
| AC5 | T1, T2 | `UnitUnderTestNameTest.sharesSchemaNameRulesAndReservesAddressSegments`; `UnitUnderTestHttpSliceTest.validatesNamesAndCategoriesUsingTheProblemContract` | ✔ |
| AC6 | T2 | Beleg mit US-2.22: `UnitUnderTestHttpSliceTest.findsAndRenamesUnitWithCategoryReadOnlyAndOldAddressNotFound` (PUT mit `category` ergibt 422, Kategorie bleibt) | ✔ |
| AC7 | T3 | `CategoryRepositoryIT` (eine neue Methode für `unit_under_test`: Unique je Schema über Kategorien, zusammengesetzter Fremdschlüssel `23503`, Mandantenfilter, Stempel); `MigrationRulesTest`; `FlywayMigrationsIT` | ✔ |
| Verdrahtung | T1 (Frontend) | `UnitsUnderTestPage.test › verweigert Prüfern den API-Aufruf und führt bei unbekanntem Mandanten zurück`; `UnitUnderTestCreatePage.test › bricht ohne Eingabe ohne Rückfrage zur Liste ab` | ✔ |
## Annahmen und offene Fragen

- Annahme: Die Kategorie-Auswahl ist eine filterbare Namensauswahl (Anzahl unbegrenzt); die Bauform legt der Architekt fest.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 |
| In Progress (**Beginn**) | 2026-12-07 23:14 | Prüftabelle auf Ebenen (R2); Adressen `/my-clients/:client/units-under-test[/new]`, API `GET/POST /api/clients/{client}/units-under-test` |
| Done (**Commit**) | siehe `git log` | kein Review (klein); Nachbesserung Slice-Test (Schutz ohne Test) und Verdrahtungstests durch Orchestrator-Befund |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 23:14; Entwickleraufträge: Hauptauftrag 22:48 min (Grenzen überschritten), Slice-Test-Nachbesserung 1:04 min, Verdrahtungstests 0:44 min plus Orchestrator: Rauchtest 57 s, Backend-Suite 100 s, Frontend 25 s |
| Zeilen der Story-Datei | ca. 70 |
| Eigene AC | 7 |
| Standardkriterien | 10 |
| Agentenübergaben | 3 |
| Im Browser gefundene Mängel | 0 (74/74 im ersten Lauf) |
| Laufzahlen Hauptauftrag | Maven 5 (Grenze 4), npm 7 (Grenze 3), Rauchtest 0 (der Orchestrator führte ihn aus) |

## Backlog

- AC6 (Kategorie unveränderlich) wird mit US-2.22 belegt (Umbenennen darf keine Kategorie annehmen).
- Extraktion gemeinsamer Bausteine der drei Liste-und-Anlegen-Seiten (Marker/Fokus-Hook, Leave-Guard, Zähltext) wurde nicht gemacht; Kategorien, Prüfmerkmaltypen und Prüfobjekte behalten eigene, sehr ähnliche Implementierungen. Vor weiteren Seiten (Zuordnung/Gewichtung 2.23) abwägen.
- Der Hauptauftrag lieferte die Slice-Tests unvollständig (2 Tests, 52 Zeilen): Rechte nur für einen Teil der Routen. Gefunden vom Orchestrator beim Gegenlesen; Lehre: Der Auftrag muss die Rechtematrix je Route ausdrücklich verlangen (jetzt in der Auftragsvorlage).