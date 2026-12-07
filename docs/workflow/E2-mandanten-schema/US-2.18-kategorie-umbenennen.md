# US-2.18: Kategorie umbenennen

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Tippfehler und Umbenennungen ohne Löschen und Neuanlegen (Altsystem kannte das nicht, Annahme A6).
- **Abhängigkeiten:** US-2.17
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.16, US-2.19 (Konfliktstellen: Sprachdatei, Routen)

## Story

Als Manager möchte ich eine Kategorie umbenennen, damit ich Namen korrigieren kann, ohne ihre Zuordnungen und Prüfobjekte zu verlieren.

## Scope

- IN: Aufgabe „Kategorie umbenennen“ aus der Liste (Name, ein Speichern); `version` wird gesendet und geprüft; keine neue Migration.
- OUT: Weitere Felder, Zuordnungen (2.23), Löschen (2.27).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-2.17 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`CATEGORY_ALREADY_EXISTS`, `NAME_TAKEN`), `S-NICHT-MEHR-VORHANDEN` (`CATEGORY_NOT_FOUND`, „Diese Kategorie existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Umbenennen:** Given eine Kategorie „Büro“, When „Kategorie umbenennen“ (zugänglicher Name nennt die Kategorie) betätigt, das Feld „Name“ (vorbelegt) geändert und „Umbenennen“ gesendet wird, Then steht der neue Name an seiner Sortierposition, Fokus auf dem Eintrag, ohne Erfolgsmeldung; „Abbrechen“ ändert nichts, bei geänderter Eingabe mit Rückfrage „Eingaben verwerfen?“.
- **AC2 – Namensregeln ohne Selbstkollision:** Given Namensregeln wie US-2.17 AC7, When auf „BÜRO“ (nur Schreibweise) umbenannt wird, Then gelingt es; When auf den Namen einer anderen Kategorie des Mandanten, Then 409 mit `NAME_TAKEN` am Feld, Eingabe bleibt.
- **AC3 – Veraltete Version:** Given die Kategorie wurde zwischenzeitlich geändert, When mit alter `version` gesendet wird, Then 409 `VERSION_CONFLICT`, Meldung „Zwischenzeitlich geändert, bitte neu laden.“ nahe der Aktion, Eingabe bleibt, nichts überschrieben; „Neu laden“ übernimmt den aktuellen Stand.
- **AC4 – Adresse:** Given der Name ändert sich, When die Kategorie unter eigener Adresse offen ist, Then führt die Oberfläche zur neuen Adresse (Fokus auf `h1`); die alte Adresse ergibt `CATEGORY_NOT_FOUND`.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `klein`: ein Entwicklerauftrag, kein Review (Musterwiederholung von US-2.11 und US-2.17, kein neues Recht, keine neue SQL-Art: `UPDATE ... WHERE version` für Kategorien = höchstens EINE Methode in `CategoryRepositoryIT`). Neue Seite wird zuerst in der Sandbox entwickelt (Regel (d)).

Backend Unit/Slice 234 Tests (1 begründeter Skip, voller Lauf ohne Docker inklusive Server-Tests), `CategoryRepositoryIT` 3/3 (7 s, Docker); Frontend 354 Tests in 37 Dateien; Rauchtest 62/62 gegen frischen Stack (nach Korrektur; im ersten Lauf 60/62, siehe Verlauf). Kein Review (Größe `klein`); keine Gegenprobe im Rauchtest. Ebenen nach `AGENTS.md`; neu: die Seite wurde zuerst in der Sandbox entwickelt (Regel (d)).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CategoryHttpSliceTest.findsAndRenamesWithAuthorizationValidationVersionAndNotFoundContracts`, `…categoryPermissionAndForeignClientAreCheckedBeforeBodyOrLookup` (GET/PUT: 401, 403, fremd == fehlend, Rechte vor Body und Suche, CSRF); `RouteInventoryTest` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `CategoryRename.test › zeigt Kategorie-404 mit Rückweg und verhindert Doppelklick`, `… kehrt bei unverändertem Namen ohne API-Aufruf zurück und behandelt 503 fokussiert`, `… zeigt Duplikatfehler mit erhaltenem Wert und Eingabefokus` | ✔ |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | T1 (Frontend), T4 | `CategoryRename.test › lädt vorbelegt, erlaubt Schreibweisenänderung und meldet den fokussierten Eintrag`; `CategoriesPage.test › markiert umbenannte Kategorie mit Text und fokussiert den Eintrag`; axe in `sandbox/registry.test` (alle Szenarien); `i18n.test`; Rauchtest | ✔ |
| S-DOPPELTER-NAME | T1, T2, T1 (Frontend), T4 | `CategoryServiceTest.findsAndRenamesWithinClientAllowsCaseChangeNoOpAndRejectsOtherNameOrStaleVersion` (Konflikt nur mit anderer Kategorie); `CategoryHttpSliceTest` (409 `NAME_TAKEN`); `CategoryRename.test › zeigt Duplikatfehler …`; Rauchtest „Duplikat“ | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `CategoryHttpSliceTest.findsAndRenames…` (404 `CATEGORY_NOT_FOUND`, alte Adresse 404); `CategoryRename.test › zeigt Kategorie-404 mit Rückweg …` | ✔ |
| AC1, AC2 | T1, T1 (Frontend), T4 | `CategoryServiceTest.findsAndRenames…` (Umbenennen, Normalisierung, Schreibweise, No-Op); `CategoryRename.test › lädt vorbelegt, …`, `… kehrt bei unverändertem Namen …`; Rauchtest „Schreibweise ändern -> Marker und Fokus“, „Abbrechen“ | ✔ |
| AC3 | T2, T3, T1 (Frontend) | `CategoryHttpSliceTest` (409 `VERSION_CONFLICT` ohne Feldfehler); `CategoryRepositoryIT.concurrentSameNameCreatesExactlyOneCategory` (Race zweier Umbenennungen mit gleicher `version`: genau eine gewinnt), `…enforcesSchemaNameAndReferenceConstraints` (Namenskollision, unbekannte Kennung), `…recordsAuditStampsAndVersionAndRehydratesWithoutValidation` (Stempel, `version` + 1); `CategoryRename.test › zeigt Versionskonflikt und lädt den aktuellen Stand neu` | ✔ |
| AC4 | T2, T1 (Frontend) | `CategoryHttpSliceTest` (alte Adresse 404); `CategoriesPage.test › markiert umbenannte Kategorie …` (Marker „Umbenannt“, bleibt nach dem Löschen des Router-States) | ✔ |
## Annahmen und offene Fragen

- Annahme: Unveränderter Name ist kein Fehler und schreibt nichts. Das Muster `VERSION_CONFLICT` (AC3) gehört in den Katalog, sobald 2.11 und dieser Test vorliegen (Kennung für zwei Stories).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 |
| In Progress (**Beginn**) | 2026-12-07 21:27 | Prüftabelle auf Ebenen (R2); eigene Adresse /my-clients/:client/categories/:category/rename, API GET/PUT /api/clients/{client}/categories/{category} |
| Done (**Commit**) | siehe git log | kein Review (klein); Rauchtest fand einen echten Frontend-Mangel (Marker-Art nach State-Löschen), behoben mit Regressionstest |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 21:27; der Auftrag (Backend, Frontend, Sandbox, Rauchtest-Abschnitt in einem) wurde nach rund 15 Minuten abgebrochen, war aber fertig (kein Bericht), danach Prüfung, Rauchtest-Diagnose und Korrektur durch den Orchestrator |
| Zeilen der Story-Datei | ca. 60 |
| Eigene AC | 4 |
| Standardkriterien | 10 |
| Agentenübergaben | 1 (ein Auftrag, abgebrochen) plus Korrektur durch den Orchestrator |
| Im Browser gefundene Mängel | 1: Beschriftung „Neu angelegt“ statt „Umbenannt“ nach dem Löschen des Router-States (Marker-Art wurde bei jedem Rendern abgeleitet); die Komponenten-Tests und die Sandbox sahen ihn nicht, weil sie die Verdrahtung mit dem Router-State umgehen |

## Backlog

- Die Sandbox deckt die Verdrahtung nicht ab: Der Mangel lag in der dünnen Verdrahtung (CategoriesPage), die nur ein Test mit Router belegt. Ein Verdrahtungstest je Seite mit State-Wechsel ist Pflicht (Lehre).
- Der Rauchtest beendet seinen Chrome nicht in jedem Abbruchfall; Reste (Debug-Port 9222) blockierten und mussten manuell beendet werden.