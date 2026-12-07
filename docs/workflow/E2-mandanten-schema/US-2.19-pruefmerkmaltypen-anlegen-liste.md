# US-2.19: Prüfmerkmaltypen anlegen und auflisten

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – Prüfmerkmaltypen (z. B. „Fenster“ in Stück) sind Voraussetzung für Zuordnung und Gewichtung (2.23).
- **Abhängigkeiten:** US-2.17 (Muster), Migration `V7__check_element_type`
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.16, US-2.18 (Konfliktstellen: Sprachdatei, Routen, Mandantennavigation)

## Story

Als Manager möchte ich Prüfmerkmaltypen mit optionaler Einheit anlegen und auflisten, damit ich festlegen kann, was an Prüfobjekten gemessen oder gezählt wird.

## Scope

- IN: Bereich „Prüfmerkmaltypen“ im Mandantenkontext (nur Manager), Liste (Name, Einheit), Anlegen (Name, Einheit optional), Namenseindeutigkeit je Mandant ohne Beachtung der Groß-/Kleinschreibung.
- OUT: Ändern (2.20), Zuordnung zu Kategorien (2.23), Löschen (2.28). Aufbau und Regeln wie US-2.17 (Rechte, Zustände, Fokus, Struktur).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-2.17 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`CHECK_ELEMENT_TYPE_ALREADY_EXISTS`, `NAME_TAKEN`)

## Eigene Akzeptanzkriterien

- **AC1 – Liste:** Given Typen, When „Prüfmerkmaltypen“ geöffnet wird, Then Tabelle mit „Name“ und „Einheit“, deutsch sortiert ohne Beachtung der Groß-/Kleinschreibung, „2 Prüfmerkmaltypen“ („1 Prüfmerkmaltyp“) daneben, Überschrift nicht wiederholt; Zustände laden/leer/Fehler wie US-2.17 AC4; ohne Einheit zeigt die Zelle „–“ mit zugänglichem Text „ohne Einheit“.
- **AC2 – Anlegen:** Given „Prüfmerkmaltyp anlegen“ (fester Platz über der Liste), When Name und optional Einheit („Optional, zum Beispiel Stück, höchstens 20 Zeichen“, vor dem Fehler) gesendet werden, Then Rückkehr zur Liste, Eintrag „Neu angelegt“ markiert, Fokus darauf, keine Erfolgsmeldung; Abbrechen mit Rückfrage bei Eingabe wie US-2.17 AC9.
- **AC3 – Namensregeln:** Given Namensregeln wie US-2.17 AC7 (`NAME_REQUIRED`, `NAME_TOO_LONG`, `NAME_INVALID`), When verletzt, Then Meldung am Feld, Eingabe bleibt, Fokus im Feld. Namensraum ist eigen: „Büro“ als Typ ist neben Kategorie „Büro“ zulässig.
- **AC4 – Einheit:** Given eine Einheit, When sie leer oder nur Leerzeichen ist, Then wird der Typ ohne Einheit gespeichert; When sie getrimmt länger als 20 Zeichen ist, Then 422 `UNIT_TOO_LONG` (max 20), am Feld „Die Einheit darf höchstens 20 Zeichen lang sein“, Fokus im Feld, nichts angelegt. Die Einheit hat keine Eindeutigkeit.
- **AC5 – Persistenz:** Given `V7__check_element_type`, When Constraints (`UNIQUE (check_schema_id, name_key)`, Einheit 1 bis 20 oder `NULL`) einzeln provoziert werden, Then Fachfehler statt 500; Antwort enthält Name, Einheit, `version`, keine `id`.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `klein`: ein Entwicklerauftrag, kein Review (Musterwiederholung von US-2.17). **T3:** neue Tabelle, aber dieselbe SQL-Art wie `category` (Unique je Schema, Wettlauf `23505`): höchstens EINE neue Methode in der vorhandenen `CategoryRepositoryIT`, nur für das Neue (Einheit-`CHECK` 1 bis 20 oder `NULL`, Mandantenfilter der Lese-SQLs der neuen Tabelle); keine neue IT-Klasse. Die Seiten werden zuerst in der Sandbox entwickelt (Regel (d)); die Verdrahtung (Router-State, Marker) prüft ein Test mit Router (Lehre aus US-2.18).

Backend Unit/Slice 239 Tests (1 begründeter Skip, voller Lauf ohne Docker inklusive Server-Tests), `CategoryRepositoryIT` 4/4 (6,5 s, Docker); Frontend 359 Tests in 39 Dateien, Typecheck und Build grün; Rauchtest 68/68 gegen frischen Stack. Kein Review (Größe `klein`), keine Gegenprobe.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `CheckElementTypeHttpSliceTest.accessIsCheckedBeforeBodyAndForeignClientIsHidden` (401, 403 Administrator/nur Prüfer, fremd == fehlend, Rechte vor Body), `…validatesListsCreatesUnitsAndProtectsCsrf` (CSRF fehlt/falsch); `RouteInventoryTest` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `CheckElementTypeCreate.test › prevents duplicate submissions and shows server failure`, `… creates optional unit and maps duplicate/unit validation with focus and preserved input` | ✔ |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | T1 (Frontend), T4 | `CheckElementTypes.test › shows empty or sorted table with unit accessibility, count and focused new item`; axe in `sandbox/registry.test` (alle Szenarien); `i18n.test`; Rauchtest US-2.19 | ✔ |
| S-DOPPELTER-NAME | T1, T2, T1 (Frontend) | `CheckElementTypeServiceTest.validatesUnitAndNameBeforeLookingUpAndCreating`; `CheckElementTypeHttpSliceTest.validatesListsCreatesUnitsAndProtectsCsrf` (409 `CHECK_ELEMENT_TYPE_ALREADY_EXISTS`/`NAME_TAKEN`); `CheckElementTypeCreate.test` | ✔ |
| AC1, AC2 | T1, T2, T1 (Frontend), T4 | `CheckElementTypeServiceTest.sortsValues`; `CheckElementTypeHttpSliceTest` (Liste, 201 mit Location, ohne ids); `CheckElementTypes.test` (Tabelle Name/Einheit, „ohne Einheit“, Zählung, Marker, Fokus); Rauchtest Anlegen mit/ohne Einheit | ✔ |
| AC3, AC4 | T1, T2, T1 (Frontend), T4 | `CheckElementTypeNameTest.sharesNameRulesAndReservesPathSegments`; `CheckElementTypeServiceTest.validatesUnitAndNameBeforeLookingUpAndCreating` (Einheit leer = ohne, genau 20, `UNIT_TOO_LONG`); `CheckElementTypeHttpSliceTest` (422 für `name` und `unit`); `CheckElementTypeCreate.test`; Rauchtest Einheit mit 21 Zeichen | ✔ |
| AC5 | T3 | `CategoryRepositoryIT.checkElementTypesEnforceSchemaUniquenessUnitBoundsAndClientScopedReads` (Unique je Schema, Einheit-`CHECK` per leerer Einheit `23514`, Mandantenfilter, Stempel/`version`); `MigrationRulesTest`; `FlywayMigrationsIT` | ✔ |
| Verdrahtung | T1 (Frontend) | `CheckElementTypes.test › keeps new marker label after router state is cleared` (Lehre US-2.18) | ✔ |
## Annahmen und offene Fragen

- Annahme: Einheit ist Freitext; geprüft wird nur die Länge (design kennt keinen Code für Zeichenregeln). Entscheidung Orchestrator: reicht für E2, kein `UNIT_INVALID`.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 |
| In Progress (**Beginn**) | 2026-12-07 21:57 | Prüftabelle auf Ebenen (R2); Adressen /my-clients/:client/check-element-types[/new], API GET/POST /api/clients/{client}/check-element-types |
| Done (**Commit**) | siehe git log | kein Review (klein); Wellenlauf durch den Orchestrator |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 21:57; ein Entwicklerauftrag 17:27 min (21:58 bis 22:16), danach Orchestrator: IT-Korrektur, Backend-Suite 84 s, Frontend 32 s, Rauchtest 47 s (frischer Stack) |
| Zeilen der Story-Datei | ca. 60 |
| Eigene AC | 5 |
| Standardkriterien | 10 |
| Agentenübergaben | 1 |
| Im Browser gefundene Mängel | 0 Anwendungsmängel; im Entwickler-Lauf 1 zu strikte Textassertion (Schreibweise), vorab behoben |
| Laufzahlen Entwickler | Maven 5 (Grenze 4 überschritten), npm 5, Rauchtest 3 (Grenze 1 überschritten) |

## Backlog

- Die Kategorien- und Prüfmerkmaltyp-Seiten sind sich sehr ähnlich (Liste, Anlegen, Marker, Verwerfen-Dialog, Fokus); gemeinsame Bausteine wurden nur teilweise geteilt. Ab der dritten Wiederholung (Prüfobjekte) lohnt eine Extraktion; vor US-2.21 prüfen.
- Die Sandbox wurde vom Entwickler nicht tatsächlich gestartet (nur Registry/Szenarien und deren Tests); ihr Nutzen ist weiter ungemessen.