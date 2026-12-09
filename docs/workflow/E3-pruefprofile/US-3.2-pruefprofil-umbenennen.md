# US-3.2: Prüfprofil umbenennen

- **Status:** Done
- **Etappe:** E3 Prüfprofile und Qualitätsmerkmale
- **Priorität:** Should – Tippfehler und Umbenennungen ohne Löschen und Neuanlegen (im Altsystem gab es die Funktion nur im Modell, die Oberfläche war leer; F-E3-12).
- **Abhängigkeiten:** US-3.1
- **Größe:** klein (Backend und Frontend gemeinsam, Budget 30 Minuten; Musterwiederholung von US-2.18, kein Review)
- **Parallelisierbar mit:** US-3.3 nur im Backend-Anteil (Konfliktstellen: Sprachdatei, Routen, `ProfilesPage`, `HttpServer`)

## Story

Als Manager möchte ich ein Prüfprofil umbenennen, damit ich Namen korrigieren kann, ohne dessen spätere Qualitätsmerkmale zu verlieren.

## Scope

- IN: Aufgabe „Prüfprofil umbenennen“ aus der Liste (Name, ein Speichern); `version` wird gesendet und geprüft; keine neue Migration.
- OUT: Weitere Felder; Wechsel des Prüfschemas (unveränderlich, auch nicht per Schnittstelle); Detailseite (3.3); Löschen (3.9).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-3.1 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`PROFILE_ALREADY_EXISTS`, `NAME_TAKEN`), `S-NICHT-MEHR-VORHANDEN` (`PROFILE_NOT_FOUND`: „Dieses Prüfprofil existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Umbenennen:** Given ein Prüfprofil „Standard“, When „Prüfprofil umbenennen“ (zugänglicher Name nennt das Prüfprofil) betätigt, das Feld „Name“ (vorbelegt) geändert und „Umbenennen“ gesendet wird, Then steht der neue Name an seiner Sortierposition, Fokus auf dem Eintrag, Textzusatz „Umbenannt“ (nicht nur farblich, bei reduzierter Bewegung bis zur nächsten Aktion), ohne Erfolgsmeldung; „Abbrechen“ ändert nichts, bei geänderter Eingabe mit Rückfrage „Eingaben verwerfen?“.
- **AC2 – Namensregeln ohne Selbstkollision (Altfehler L2 nicht übernehmen):** Given Namensregeln wie US-3.1 AC8, When auf „STANDARD“ (nur Schreibweise) umbenannt wird, Then gelingt es; When der Name unverändert bleibt, Then kein Fehler und nichts wird geschrieben; When auf den Namen eines anderen Prüfprofils des Prüfschemas, Then 409 mit `NAME_TAKEN` am Feld, Eingabe bleibt.
- **AC3 – Veraltete Version:** Given das Prüfprofil wurde zwischenzeitlich geändert, When mit alter `version` gesendet wird, Then 409 `VERSION_CONFLICT`, Meldung „Zwischenzeitlich geändert, bitte neu laden.“ nahe der Aktion, Eingabe bleibt, nichts überschrieben; „Neu laden“ übernimmt den aktuellen Stand.
- **AC4 – Prüfschema bleibt:** Given ein Prüfprofil, When es umbenannt wird (auch bei einer Anfrage mit zusätzlicher Schemaangabe), Then bleibt es im Prüfschema des Mandanten; das Prüfschema ist nicht änderbar.
- **AC5 – Adresse:** Given der Name ändert sich, When das Prüfprofil unter eigener Adresse offen ist, Then führt die Oberfläche zur neuen Adresse (Fokus auf `h1`); die alte Adresse ergibt `PROFILE_NOT_FOUND`.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `klein`: ein Entwicklerauftrag, kein Review (Musterwiederholung von US-2.18, kein neues Recht, keine neue SQL-Art). **T3:** `UPDATE … WHERE version` für Profile ist dieselbe SQL-Art wie bei Kategorien: keine neue Methode; die vorhandene Wettlaufmethode `ProfileRepositoryIT.concurrentSameNameCreatesExactlyOneProfile` wird um zwei gleichzeitige Umbenennungen mit gleicher `version` erweitert (genau eine gewinnt). Neue Seite zuerst in der Sandbox (Regel (d)); Verdrahtungstest mit Router-State (Lehre US-2.18).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CheckProfileHttpSliceTest.findsAndRenamesWithAuthorizationValidationVersionAndNotFoundContracts`, `…profilePermissionAndForeignClientAreCheckedBeforeBodyOrLookup` (GET/PUT: 401, 403, fremd == fehlend, Rechte vor Body und Suche, CSRF); `RouteInventoryTest` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `ProfileRename.test › verhindert Doppelklick`, `… kehrt bei unverändertem Namen ohne API-Aufruf zurück und behandelt 503 fokussiert`, `… zeigt Duplikatfehler mit erhaltenem Wert und Eingabefokus` | ✔ |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | T1 (Frontend), T4 | `ProfileRename.test › lädt vorbelegt und meldet den fokussierten Eintrag`; `ProfilesPage.test › markiert umbenanntes Prüfprofil mit Text und fokussiert den Eintrag (Marker bleibt nach Löschen des Router-State)`; axe in `sandbox/registry.test`; `i18n.test`; Rauchtest: „US-3.2 Schreibweise ändern -> Marker und Fokus“ | ✔ |
| S-DOPPELTER-NAME | T1, T2, T1 (Frontend), T4 | `CheckProfileServiceTest.findsAndRenamesWithinSchemaAllowsCaseChangeNoOpAndRejectsOtherNameOrStaleVersion`; `CheckProfileHttpSliceTest.findsAndRenamesWithAuthorizationValidationVersionAndNotFoundContracts` (409 `NAME_TAKEN`); `ProfileRename.test › zeigt Duplikatfehler mit erhaltenem Wert und Eingabefokus`; Rauchtest: „US-3.2 Duplikat“ | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `CheckProfileHttpSliceTest.findsAndRenamesWithAuthorizationValidationVersionAndNotFoundContracts` (404 `PROFILE_NOT_FOUND`, alter Name inkl. abweichender Großschreibung 404); `ProfileRename.test › zeigt Prüfprofil-404 mit Rückweg` | ✔ |
| AC1, AC2 | T1, T1 (Frontend), T4 | `CheckProfileServiceTest.findsAndRenamesWithinSchemaAllowsCaseChangeNoOpAndRejectsOtherNameOrStaleVersion` (Umbenennen, Normalisierung, Schreibweise, No-Op); `ProfileRename.test › lädt vorbelegt und meldet den fokussierten Eintrag`, `… kehrt bei unverändertem Namen ohne API-Aufruf zurück und behandelt 503 fokussiert`; Rauchtest: „US-3.2 Schreibweise ändern -> Marker und Fokus“, „US-3.2 Abbrechen“ | ✔ |
| AC3 | T2, T3, T1 (Frontend) | `CheckProfileHttpSliceTest.findsAndRenamesWithAuthorizationValidationVersionAndNotFoundContracts` (409 `VERSION_CONFLICT` ohne Feldfehler); `CheckProfileRepositoryIT.concurrentSameNameCreatesExactlyOneProfile` (Race zweier Umbenennungen mit gleicher `version`); `ProfileRename.test › zeigt Versionskonflikt und lädt den aktuellen Stand neu` | ✔ |
| AC4 | T1, T2 | `CheckProfileServiceTest.renameKeepsSchema`; Schemaangeabe im PUT wird durch `JsonSupport` abgelehnt; bestehendes Schema bleibt beim Dienst-Rename unverändert | ✔ |
| AC5 | T2, T1 (Frontend) | `CheckProfileHttpSliceTest.findsAndRenamesWithAuthorizationValidationVersionAndNotFoundContracts` (alter Name 404); `ProfilesPage.test › markiert umbenanntes Prüfprofil mit Text und fokussiert den Eintrag (Marker bleibt nach Löschen des Router-State)` | ✔ |

## Annahmen und offene Fragen

- Annahme: Unveränderter Name ist kein Fehler und schreibt nichts. Vorschlag Adresse: `/my-clients/:client/profiles/:profile/rename`, API `GET/PUT /api/clients/{client}/profiles/{profile}`.
- Reihenfolge laut Schnitt: 3.2 vor 3.3. Die Liste behält den Auslöser „Prüfprofil umbenennen“; die Detailseite aus 3.3 bietet zusätzlich einen Link auf dieselbe Seite.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 |
| In Progress (**Beginn**) | 2026-12-09 01:09 | Implementierung Backend und Frontend gestartet |
| Done (**Commit**) | 2026-12-09 (Zeit laut `git log`) | Backend/Frontend, Integrationstest und 4/4 Rauchtest-Teilschritte grün; Orchestrator-Prüfung: Backend-Unit 276/0, Frontend 531/0 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | ca. 41 Minuten (Beginn 01:09; Entwickler 34 Minuten, Prüfung ca. 7 Minuten; Budget 30 Minuten überschritten) |
| Zeilen der Story-Datei | 70 |
| Eigene AC | 5 |
| Standardkriterien (Kennungen unter „Gilt“) | 11 |
| Agentenübergaben | 1 (ein Entwicklerauftrag Backend und Frontend) |
| Im Browser gefundene Mängel | 0 (Teillauf 4/4 grün) |
