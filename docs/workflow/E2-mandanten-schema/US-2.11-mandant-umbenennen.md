# US-2.11: Mandant umbenennen

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Schreibfehler und Umfirmierungen sollen ohne Neuanlage korrigierbar sein.
- **Abhängigkeiten:** US-2.9
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.12 (Konfliktstellen: Sprachdatei `clients.*`, Routen, `ClientController`)

## Story

Als Administrator möchte ich einen Mandanten umbenennen, damit der Name stimmt, ohne dass Zuordnungen und Inhalte verloren gehen.

## Scope

- IN: Aktion „Umbenennen“ je Mandant in der Liste (Feld „Name“, vorbelegt), Prüfung mit Versionsstand, keine Migration.
- OUT: Löschen (US-2.29), Detailseite (US-2.14), Änderung anderer Eigenschaften (es gibt keine).

## Gilt

`S-AUTH` (nur Administrator, 403 vor Objektsuche), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-DOPPELTER-NAME` (`CLIENT_ALREADY_EXISTS`, Feld `NAME_TAKEN`; Namensregeln und Texte wie US-2.9 AC6), `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` („Dieser Mandant existiert nicht mehr.“, `CLIENT_NOT_FOUND`, Link zur Mandantenliste)

## Eigene Akzeptanzkriterien

- **AC1 – Aufruf:** Given die Mandantenliste, When „Umbenennen“ betätigt wird, Then erscheint eine Aufgabe mit „Name“ (vorbelegt), Hauptaktion „Umbenennen“, Nebenaktion „Abbrechen“; die Aktion trägt den Zugriffsnamen „Mandant ‚Acme‘ umbenennen“.
- **AC2 – Erfolg:** Given ein gültiger neuer Name, When „Umbenennen“ betätigt wird, Then kehrt der Administrator zur Liste zurück, der Eintrag steht unter dem neuen Namen an seiner alphabetischen Position mit Textzusatz „Umbenannt“ (vorübergehend, nicht nur farblich), Fokus auf dem Eintrag, keine Erfolgsmeldung, Zählung unverändert; Änderer und Zeitpunkt sind vermerkt.
- **AC3 – Schreibweise und Namensgleichheit:** Given „acme“, When es zu „ACME“ umbenannt wird, Then gelingt es (der Mandant kollidiert nicht mit sich selbst); When der neue Name einem **anderen** Mandanten gleicht, Then Feldfehler wie S-DOPPELTER-NAME.
- **AC4 – Unverändert:** Given der Name bleibt gleich, When „Umbenennen“ betätigt wird, Then kehrt die Oberfläche ohne Änderung und ohne Fehler zur Liste zurück (Annahme).
- **AC5 – Veralteter Stand:** Given der Mandant wurde zwischenzeitlich geändert (zweite Sitzung), When umbenannt wird, Then 409 `VERSION_CONFLICT`; es erscheint „Zwischenzeitlich geändert, bitte neu laden.“ mit Aktion „Neu laden“, die Eingabe bleibt, der Stand ist nie sichtbar.
- **AC6 – Alte Adresse:** Given ein umbenannter Mandant, When seine alte Adresse oder eine Aktion unter ihr aufgerufen wird, Then 404 `CLIENT_NOT_FOUND`, die Oberfläche zeigt die Meldung aus S-NICHT-MEHR-VORHANDEN.
- **AC7 – Rechte bleiben:** Given ein Mandant mit zugeordnetem Manager, When er umbenannt wird, Then bleiben Registrierung und Zuordnungen bestehen (der Name ist nicht die Rechtekennung).

## Prüfung

Backend-Unit/Slice 162 Tests (1 begründeter Skip, 33 s), Frontend 263 Tests, Rauchtest 30/30 (Abschnitt „US-2.11“, vor der Testumstellung auf Slice gelaufen; Produktionscode seitdem unverändert bis auf die Profilzuordnung `FlywayMigrations` = `prod`; nächster Lauf zum Wellenende). Ebenen nach `AGENTS.md` „Teststrategie und Tore“.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T1, T2 | `ClientServiceTest.renameChecksPermissionBeforeValidationBeforeObjectLookup` (Gegenprobe Prüfung entfernt: rot); `ClientHttpSliceTest` (Detail und PUT: 403 für Nicht-Administrator, Passwortwechsel-Pflicht); Frontend `guards.test`, `router.test` (Forbidden) | grün |
| S-CSRF | T2 | `ClientHttpSliceTest` (PUT ohne/mit falschem Nachweis 403); zentral `RouteProtectionTest` | grün |
| S-DOPPELKLICK | T1 (Frontend), T4 | `ClientRenamePage.test › sendet bei Doppelklick genau eine Anfrage und hält das Feld aktiv`; Rauchtest „Doppelklick“ | grün |
| S-FEHLER-SERVER | T1 (Frontend) | `ClientRenamePage.test` (500/503/Banner, Eingabe bleibt) | grün |
| S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `ClientRenamePage.test › ändert die Schreibweise … kehrt mit Marker sowie Fokus zur Liste zurück`; Rauchtest Fokus auf Eintrag | grün |
| S-FOKUS-FEHLER | T1 (Frontend), T4 | `ClientRenamePage.test` (Fehlerfeld, sonst Auslöser); Rauchtest nach Namenskonflikt | grün |
| S-DOPPELTER-NAME | T1, T2, T3 | `ClientServiceTest.renameConflictsOnlyWithOtherClients`; `ClientHttpSliceTest` (409 `NAME_TAKEN` gegen anderen Mandanten); `ClientRepositoryIT.uniqueIndexMapsConflictAndConcurrentRaceToDomainConflict`; Rauchtest | grün |
| S-I18N, S-A11Y | T1, T4 | `i18n.test`; axe in `ClientRenamePage.test`; Rauchtest 320 px | grün |
| S-SITZUNGSABLAUF | T1 (Frontend) | `ClientRenamePage.test › zeigt SESSION_EXPIRED sicher als Banner`; Weiterleitung zentral in `client.test.ts` | grün |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend), T4 | `ClientHttpSliceTest` (PUT/GET unbekannt 404, alte Adresse 404); `ClientRenamePage.test › zeigt beim Laden 404 die Meldung und einen Link zur Liste`; Rauchtest alte Adresse | grün |
| AC1, AC2 | T1 (Frontend), T4 | `ClientRenamePage.test › zeigt Laden, lädt Mandantenvorbelegung …`; `ClientsPage.test › bietet pro Mandant einen Umbenennen-Link …`, `… markiert umbenannten Eintrag …`; Rauchtest Umbenennen | grün |
| AC3, AC4 | T1, T2 | `ClientServiceTest.allowsCaseChangeOfSameClient`, `…unchangedNameIsNoOp`; `ClientHttpSliceTest` (`acme` → `ACME` 200) | grün |
| AC5 | T2, T3, T1 (Frontend) | `ClientHttpSliceTest` (409 `VERSION_CONFLICT` ohne `fieldErrors`); `ClientRepositoryIT.concurrentRenamesWithSameVersionHaveSingleWinnerAndCollisionIsDomainConflict` (Gegenprobe Versionsfilter entfernt: rot); `ClientRenamePage.test › zeigt Versionskonflikt mit Neu laden …`; Rauchtest | grün |
| AC6 | T2, T1 (Frontend) | `ClientHttpSliceTest` (alte Adresse 404); `ClientRenamePage.test` (Nicht-mehr-vorhanden) | grün |
| AC7 | T1 | `ClientServiceTest.renameDoesNotChangeSecuredObjectRegistration` (Rekorder: kein `ensureAuthorities`/`registerClient`/`unregisterClient`); die Registrierung hängt an der technischen Kennung (`ClientSecuredObject(long id)`) | grün |
| Audit (AC2) | T3 | `ClientRepositoryIT` (anderer Benutzer, `updated_by` und `updated_at` ändern sich; unbekannte Kennung `NotFoundException` getrennt von `VersionConflictException`) | grün |
## Annahmen und offene Fragen

- Frage an `@architect`: Aufgabe als Dialog oder eigene Adresse (AC6 gilt für beide); Meldung bei Nicht-Administratoren auf Adminrouten: Annahme 403 für alle, nicht 404.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:30 | Aus Story-Schnitt; `version` laut `design.md` Abschnitt 5 |
| In Arbeit | 2026-12-06 21:36 | Beginn (Backend, Frontend, Rauchtest, Review nach altem Prozess) |
| Unterbrochen | 2026-12-06 22:40 | Abbruch durch den Auftraggeber (Dauer unverhältnismäßig), Vorgehensanalyse R2, neue Teststrategie, HTTP-Slice T-B5 |
| Done | siehe `git log` | Tests auf T1/T2/T3 umgestellt, kein Review (Review-Befunde M1 bis M3 behoben, M4 durch Slice abgedeckt) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | ca. 110 Minuten brutto (Beginn 21:36); davon Analyse, Teststrategie und T-B5 ca. 45 Minuten, also ca. 65 Minuten für die Story selbst nach altem Prozess; Budget `klein` 30 Minuten wäre mit dem neuen Prozess einzuhalten |
| Zeilen der Story-Datei | ca. 85 |
| Eigene AC | 7 |
| Standardkriterien | 10 |
| Agentenübergaben | 8 (Backend, Frontend, Rauchtest, Review, Backend-Nachbesserung abgebrochen, Backend Slice T-B5, Backend Testumstellung; plus Architekt-Vorarbeit) |
| Im Browser gefundene Mängel | 0 (Rauchtest 30/30 beim ersten gültigen Lauf) |
| Testlaufzeit Backend | Unit/Slice 33 s; `ClientApiIT` von 13 Methoden/80 s auf 3/27 s |

## Review-Befunde (nicht blockierend, Backlog)

- M5 (AC5 „Eingabe bleibt“): Nach „Neu laden“ ersetzt der Servername die Eingabe; bewusste Auslegung (der Stand ist veraltet).
- M7 (Grenze): Name als Adresse plus `version` ohne Bindung an die Identität; Mandant A wird zu B umbenannt, ein neuer Mandant „A“ trägt Version 0: eine veraltete Seite des alten A könnte ihn umbenennen. Systembedingt bei Namen als Adresse (`design.md`), selten, als bekannte Grenze dokumentiert.
- Niedrig: ungenutztes `findById`, voll qualifizierte Namen, doppelter `catch` 23505, `ClientDetail` deklariert `version` doppelt.