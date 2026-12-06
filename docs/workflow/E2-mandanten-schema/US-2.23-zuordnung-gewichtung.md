# US-2.23: Prüfmerkmaltyp einer Kategorie zuordnen, Gewichtung 1 bis 10 setzen und ändern

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – ohne Zuordnung gibt es keine Prüfmerkmale (US-2.24) und keine Gewichtung für die spätere Auswertung.
- **Abhängigkeiten:** US-2.17 (Kategorie), US-2.19 (Prüfmerkmaltypen); Migration `V9__categorized_check_element_type`
- **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Parallelisierbar mit:** US-2.20, US-2.21 (Konfliktstellen: Sprachdatei, Routen; lokales Volume bei Nummernfolge `V8`/`V9`: `docker compose down -v`)

## Story

Als Manager eines Mandanten möchte ich einer Kategorie Prüfmerkmaltypen mit einer Gewichtung zuordnen und diese später ändern, damit festgelegt ist, welche Typen für Prüfobjekte der Kategorie gelten und wie stark sie zählen.

## Scope

- IN: Abschnitt „Prüfmerkmaltypen (n)“ in der Detailansicht der Kategorie: Liste, Zuordnen, Gewichtung ändern (jeweils Versionsprüfung).
- OUT: Zuordnung entfernen (US-2.25); Typen anlegen/ändern (US-2.19/2.20); Prüfmerkmale (US-2.24); Auswertung mit der Gewichtung (E4/E5).

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“; Prüfer und Administrator 403 `FORBIDDEN`, fremder Mandant 404 `CLIENT_NOT_FOUND`), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL` (Rückweg nach „nicht mehr vorhanden“), `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`CATEGORY_NOT_FOUND`, `CATEGORY_TYPE_NOT_FOUND`: „Diese Zuordnung existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Liste:** Given eine Kategorie mit zugeordneten Typen, When der Manager sie öffnet, Then zeigt der Abschnitt „Prüfmerkmaltypen (2)“ die Typen alphabetisch (deutsche Sortierung) als „Sauberkeit (Stück)“ mit „Gewichtung 5“; ohne Zuordnung steht dort „Dieser Kategorie ist noch kein Prüfmerkmaltyp zugeordnet.“ mit Weg zum Zuordnen; hat der Mandant keine Typen, verweist der Hinweis auf die Prüfmerkmaltypen; es erscheinen keine technischen IDs.
- **AC2 – Zuordnen:** Given das Formular „Prüfmerkmaltyp zuordnen“ mit den Feldern „Prüfmerkmaltyp“ (filterbare Auswahl „Name (Einheit)“, nur noch nicht zugeordnete Typen des Mandanten) und „Gewichtung“ (ganze Zahl, Hilfetext vor Fehler: „Ganze Zahl von 1 bis 10. Je höher, desto stärker zählt der Typ in der Auswertung.“, kein Vorgabewert), When „Prüfmerkmaltyp zuordnen“ betätigt wird, Then erscheint der Eintrag in der Liste mit dem Text „Neu zugeordnet“ bis zur nächsten Aktion, der Zähler steigt, das Formular ist leer und der Fokus liegt im Feld „Prüfmerkmaltyp“; keine Erfolgsmeldung. Die Schaltfläche bleibt bis zum Absenden bedienbar.
- **AC3 – Gewichtung prüfen:** Given Absenden ohne Typ oder ohne Gewichtung, Then Feldfehler „Wählen Sie einen Prüfmerkmaltyp.“ bzw. „Geben Sie eine Gewichtung an.“ (`IMPORTANCE_REQUIRED`); Given 0, 11, −1 oder 2,5, Then „Die Gewichtung muss eine ganze Zahl von 1 bis 10 sein.“ (`IMPORTANCE_OUT_OF_RANGE`, `min` 1, `max` 10); jeweils Fokus auf dem ersten fehlerhaften Feld, Eingaben bleiben, nichts wird gespeichert.
- **AC4 – Bereits zugeordnet:** Given der Typ wurde zwischenzeitlich (anderes Fenster) zugeordnet, When abgesendet wird, Then 409 `CATEGORY_TYPE_ALREADY_EXISTS`, Meldung am Feld „‚Sauberkeit‘ ist der Kategorie ‚Sanitär‘ bereits zugeordnet. Ändern Sie dort die Gewichtung.“, die bestehende Gewichtung bleibt unverändert, die Liste ist aktuell.
- **AC5 – Typ weg oder fremd:** Given der Typ wurde gelöscht oder gehört zu einem anderen Mandanten, When abgesendet wird, Then 422 `CHECK_ELEMENT_TYPE_UNKNOWN`, Feldmeldung „Dieser Prüfmerkmaltyp existiert nicht mehr.“, Auswahl neu geladen; ein Typ eines anderen Mandanten ist weder wählbar noch über den Namen zuordenbar.
- **AC6 – Gewichtung ändern:** Given eine Zuordnung, When „Gewichtung von ‚Sauberkeit‘ ändern“ betätigt wird, Then ersetzt ein Zahlenfeld (vorbelegt, Fokus darin) die Anzeige mit „Gewichtung speichern“ und „Abbrechen“ (Escape bricht ab); nach dem Speichern zeigt die Zeile den neuen Wert, der Fokus liegt wieder auf dem Auslöser; Prüfung wie AC3; ein unveränderter Wert ist kein Fehler.
- **AC7 – Gleichzeitige Änderung:** Given veraltete Version (zwischenzeitlich geändert), When gespeichert wird, Then 409 `VERSION_CONFLICT`, Meldung „Zwischenzeitlich geändert, bitte neu laden.“ in der Zeile, Eingabe bleibt, Liste nach „Neu laden“ aktuell.
- **AC8 – Absicherung in der Datenbank:** Given Migration `V9`, Then sind Eindeutigkeit (Kategorie, Typ), Bereich 1 bis 10 und gleiches Schema je einzeln provoziert und auf `CATEGORY_TYPE_ALREADY_EXISTS`, `IMPORTANCE_OUT_OF_RANGE` bzw. einen Fachfehler abgebildet (SQLSTATE `23505`/`23514`/`23503`).

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF | Backend `CategoryTypeApiIT.requiresManageRightAndCsrfAndHidesForeignClient` (anonym 401, Prüfer/Administrator 403, fremd 404, ohne CSRF 403); Frontend `CategoryTypesSection.test.tsx › zeigt Zuordnen nur mit Pflegerecht` | |
| S-DOPPELKLICK, S-FOKUS-FEHLER, S-FEHLER-SERVER | `CategoryTypesSection.test.tsx › sendet bei Doppelklick höchstens eine Anfrage`, `› fokussiert das erste Fehlerfeld`, `› zeigt eine sichere Meldung bei 503`; Rauchtest: Schritt „Zuordnung: Fehlereingabe und Doppelklick“ | |
| S-I18N, S-A11Y, S-FOKUS-SEITENWECHSEL, S-SITZUNGSABLAUF | `i18n.test.ts` (Scan), `CategoryTypesSection.test.tsx › besteht axe in allen Zuständen`, `› Rückweg fokussiert h1`; `AuthProvider.test.tsx` (bestehend); Rauchtest: 320 px | |
| S-NICHT-MEHR-VORHANDEN | `CategoryTypeApiIT.reportsMissingAssignmentAndCategory`; `CategoryTypesSection.test.tsx › zeigt 404 mit Rückweg` | |
| AC1 | `CategoryTypesSection.test.tsx › listet alphabetisch mit Einheit und Gewichtung, Leerzustand`; Rauchtest: „Typ zuordnen“ | |
| AC2, AC3 | `CategoryTypeServiceTest.assignsWithImportanceAndValidatesRange`; `CategoryTypesSection.test.tsx › ordnet zu, kennzeichnet neu, Fokus im Feld`, `› validiert Gewichtung inline` | |
| AC4, AC5 | `CategoryTypeApiIT.conflictsKeepExistingImportance`, `rejectsUnknownAndForeignType` | |
| AC6, AC7 | `CategoryTypeServiceTest.changesImportanceWithVersion`; `CategoryTypesSection.test.tsx › ändert, bricht ab, Fokus zurück`, `› zeigt Versionskonflikt` | |
| AC8 | `CategorizedCheckElementTypeRepositoryIT.constraintsMapToDomainErrors`; `MigrationRulesTest` | |

## Annahmen und offene Fragen

- Annahme: Listen- und Hervorhebungsmuster (Sortierung, „Neu …“, Leerzustand) folgt US-2.17; Abweichungen stehen oben. Die Kategorie-Detailansicht stammt aus US-2.17; Prüfer sehen das Schema in E2 nicht (Lesen für Prüfer erst mit E4).
- Frage `@architect`: Code für fehlenden Typ (Design kennt nur `CHECK_ELEMENT_TYPE_UNKNOWN`) und für nicht ganzzahlige Gewichtung (`IMPORTANCE_OUT_OF_RANGE` angenommen); Feldnamen im Feldfehler.
- Frage Auftraggeber: Hilfetext zur Gewichtung („zählt stärker in der Auswertung“) trifft die gewollte Bedeutung (Altsystem: Punktzahl im Q-Index)?

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt, Design (V9) und Altsystem-Modell Abschnitt 3 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
