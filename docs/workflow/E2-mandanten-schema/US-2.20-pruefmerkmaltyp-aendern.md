# US-2.20: Prüfmerkmaltyp ändern (Name und Einheit)

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Korrektur von Name und Einheit ohne Löschen und neu Zuordnen.
- **Abhängigkeiten:** US-2.19
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.21, US-2.23 (Konfliktstellen: Sprachdatei, Routen)

## Story

Als Manager möchte ich Name und Einheit eines Prüfmerkmaltyps ändern, damit ich Fehler berichtigen kann, ohne bestehende Zuordnungen zu verlieren.

## Scope

- IN: Aufgabe „Prüfmerkmaltyp ändern“ aus der Liste (Name und Einheit, ein Speichern); `version` wird gesendet und geprüft; keine neue Migration.
- OUT: Zuordnung/Gewichtung (2.23), Löschen (2.28).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-2.17 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`CHECK_ELEMENT_TYPE_ALREADY_EXISTS`, `NAME_TAKEN`), `S-NICHT-MEHR-VORHANDEN` (`CHECK_ELEMENT_TYPE_NOT_FOUND`, „Dieser Prüfmerkmaltyp existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Ändern:** Given ein Typ, When „Prüfmerkmaltyp ändern“ (zugänglicher Name nennt den Typ) betätigt, Name und/oder Einheit (vorbelegt) geändert und „Änderungen speichern“ gesendet werden, Then zeigt die Liste die neuen Werte an der Sortierposition, Fokus auf dem Eintrag, keine Erfolgsmeldung; „Abbrechen“ ändert nichts (Rückfrage bei geänderter Eingabe).
- **AC2 – Einheitsänderung wirkt (Altfehler nicht übernehmen):** Given ein Typ mit Einheit „Stück“, When sie auf „m²“ geändert wird, Then liefern Liste und ein erneuter Abruf nach Neuladen „m²“ und `version` ist erhöht; When die Einheit geleert wird, Then ist der Typ danach ohne Einheit („–“); eine Änderung nur der Einheit (Name unverändert) kollidiert nicht mit dem eigenen Namen. Einheitsregeln wie US-2.19 AC4 (`UNIT_TOO_LONG`).
- **AC3 – Name ohne Selbstkollision:** Given Namensregeln wie US-2.17 AC7, When nur die Schreibweise („büro“ zu „Büro“) geändert wird, Then gelingt es; When auf den Namen eines anderen Typs des Mandanten, Then 409 mit `NAME_TAKEN` am Feld.
- **AC4 – Veraltete Version:** Given zwischenzeitliche Änderung, When mit alter `version` gesendet wird, Then 409 `VERSION_CONFLICT` und „Zwischenzeitlich geändert, bitte neu laden.“ wie US-2.18 AC3; nichts wird überschrieben.
- **AC5 – Adresse:** Given der Name ändert sich, When der Typ unter eigener Adresse offen ist, Then folgt die Oberfläche der neuen Adresse (Fokus auf `h1`); die alte Adresse ergibt `CHECK_ELEMENT_TYPE_NOT_FOUND`.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `klein`: ein Entwicklerauftrag, kein Review (Musterwiederholung von US-2.18). **T3:** keine neue SQL-Art außer dem Neuen: Einheit per `UPDATE` auf `NULL` setzen und lesen (Altsystemfehler). Dafür die vorhandene Methode für `check_element_type` in `CategoryRepositoryIT` erweitern (Rename mit `version`, Einheit ändern, Einheit leeren, Race gleiche `version`); keine neue Klasse. Seite zuerst in der Sandbox (Regel (d)); Verdrahtungstest mit Router-State (Lehre US-2.18).

Backend Unit/Slice 241 Tests (1 begründeter Skip, voller Lauf ohne Docker inklusive Server-Tests), `CategoryRepositoryIT` 4/4 (5,4 s, Docker); Frontend 364 Tests in 40 Dateien, Typecheck und Build grün; Rauchtest 70/70 gegen frischen Stack. Kein Review (Größe `klein`), keine Gegenprobe. Die Seite wurde in der Sandbox-Struktur entwickelt (Registry, Fake, `deps`), der Server selbst wurde in diesem Auftrag nicht gestartet.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `CheckElementTypeHttpSliceTest.readsAndUpdatesTypeWithVersionAndStableNotFound` (GET/PUT: 401, 403, fremd == fehlend, CSRF), `…accessIsCheckedBeforeBodyAndForeignClientIsHidden`; `RouteInventoryTest` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `CheckElementTypeEdit.test › keeps form values and focuses mapped field errors`, `… updates unit and name, clears the unit and navigates to the changed marker` | ✔ |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | T1 (Frontend), T4 | `CheckElementTypes.test › renders edit link and retains changed marker after router state is cleared`; axe in `sandbox/registry.test`; `i18n.test`; Rauchtest US-2.20 | ✔ |
| S-DOPPELTER-NAME | T1, T2, T1 (Frontend), T4 | `CheckElementTypeServiceTest.updatesNameAndUnitAndRejectsOtherNameButAllowsOwnCaseAndNoOp`; `CheckElementTypeHttpSliceTest` (409 `NAME_TAKEN`); `CheckElementTypeEdit.test › keeps form values …`; Rauchtest „Duplikat“ | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `CheckElementTypeHttpSliceTest.readsAndUpdatesTypeWithVersionAndStableNotFound` (404 `CHECK_ELEMENT_TYPE_NOT_FOUND`, alte Adresse); `CheckElementTypeEdit.test › does not load for inspectors and reports removed types with list link` | ✔ |
| AC1, AC3 | T1, T1 (Frontend), T4 | `CheckElementTypeServiceTest.updatesNameAndUnitAndRejectsOtherNameButAllowsOwnCaseAndNoOp`; `CheckElementTypeEdit.test › updates unit and name, …`; Rauchtest „Einheit ändern“ | ✔ |
| AC2 | T2, T3, T1 (Frontend), T4 | `CheckElementTypeHttpSliceTest` (Einheit ändern, leeren, neu lesen); `CategoryRepositoryIT.checkElementTypesEnforceSchemaUniquenessUnitBoundsAndClientScopedReads` (Einheit `NULL` per `UPDATE` gesetzt und gelesen, `version` 2); Rauchtest „persistiert nach Neuladen“, „Einheit leeren -> ohne Einheit“ | ✔ |
| AC4, AC5 | T2, T3, T1 (Frontend) | `CheckElementTypeHttpSliceTest` (409 `VERSION_CONFLICT`, alte Adresse 404); `CategoryRepositoryIT` (Race gleiche `version`: genau einer gewinnt); `CheckElementTypeEdit.test › shows version conflict without discarding input and reloads current data`; `CheckElementTypes.test` (Marker „Geändert“ nach dem Löschen des Router-States) | ✔ |
## Annahmen und offene Fragen

- Altsystem: Ein leerer `updateEinheit` blieb wirkungslos; das Verhalten wird bewusst nicht übernommen, AC2 ist der Gegentest.
- Annahme: Speichern ohne Änderung ist kein Fehler und schreibt nichts.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 |
| In Progress (**Beginn**) | 2026-12-07 22:24 | Prüftabelle auf Ebenen (R2); eigene Adresse `/my-clients/:client/check-element-types/:type/edit`, API `GET/PUT /api/clients/{client}/check-element-types/{type}` |
| Done (**Commit**) | siehe `git log` | kein Review (klein); Auftrag durch Nutzungslimit des Anbieters unterbrochen, Rest durch den Orchestrator |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 22:24; ein Entwicklerauftrag lief ca. 10 min und wurde vom Nutzungslimit des Anbieters beendet (Arbeit größtenteils fertig, kein Bericht); danach Orchestrator: Frontend-Korrekturen (ungenutzter Sprachschlüssel, feste Spaltenbreite), IT-Erwartung, Rauchtest-Skript (Navigation zur Liste), Gesamtläufe |
| Zeilen der Story-Datei | ca. 65 |
| Eigene AC | 5 |
| Standardkriterien | 10 |
| Agentenübergaben | 1 (unterbrochen) plus Korrekturen durch den Orchestrator |
| Im Browser gefundene Mängel | 0 Anwendungsmängel; 1 Skriptfehler (Abschnitt setzte die Typenliste voraus, Browser stand auf der Mandantenübersicht) |
| Laufzahlen Orchestrator | Maven 3 (IT 2, Suite 1), npm 3, Rauchtest 3 (1 vor Skriptkorrektur) |

## Backlog

- Instabile Frontend-Tests unter Last: In einem vollen Lauf war `ClientOverviewPage.test › zeigt den kanonischen Namen, Rolle, …` rot (einzeln und im Wiederholungslauf grün); bereits zuvor trat dasselbe bei `CategoryCreatePage.test` auf. Gemeinsames Muster (erste Tests einer Datei unter Last, vermutlich Standardzeitlimit von 5 s oder Asynchronität): bei der nächsten Wiederholung systematisch untersuchen.
- Der Entwickler-Auftrag hinterließ einen laufenden Stack; Aufträge sollen `docker compose down` in `finally` ausführen.