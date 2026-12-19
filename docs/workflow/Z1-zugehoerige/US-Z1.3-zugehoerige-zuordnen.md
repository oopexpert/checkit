# US-Z1.3: Administrator ordnet Zugehörige einem Mandanten zu, Liste der Zugehörigen

- **Status:** Done (Rauchtest T4 in Z1.7)
- **Etappe:** Z1 Zugehörige je Mandant
- **Priorität:** Must – erst zugeordnete Zugehörige machen die Rolle nutzbar; der Manager kann Prüfer nur aus Zugehörigen wählen (Z1.5). **Erste Story des Musters „Zugehörige pflegen“, ausführlich.**
- **Abhängigkeiten:** US-Z1.1 (Rolle und Recht), US-2.10 (Vergabe-Protokoll), US-2.12 (Muster Zuordnung, Seite „Manager“), US-2.29 (Mandant löschen)
- **Größe:** groß (Backend, Frontend, Rauchtest getrennt; Rauchtest-Abschnitt hier, Gesamtlauf und Demo in Z1.7)
- **Parallelisierbar mit:** US-Z1.2 nur im Frontend (nach dem Backend-Vertrag dieser Story); Konfliktstellen: Sprachdatei, Routen, Mandantenliste, `dataset`/`seed`

## Story

Als Administrator möchte ich einem Mandanten Benutzer als Zugehörige zuordnen und die Zugehörigen des Mandanten sehen, damit diese Benutzer den Mandanten sehen können, ohne dass sie Fachrechte erhalten, und damit der Manager sie danach als Prüfer wählen kann.

## Scope

- IN: Seite „Zugehörige“ je Mandant (Link aus der Mandantenliste, eigene Adresse): Liste, Auswahl, Zuordnen; mehrere Zugehörige je Mandant; Fachregeln „Administrator nicht Zugehöriger“, „Manager nicht zusätzlich Zugehöriger“; Protokolleinträge mit der neuen Rolle; Benutzerauswahl im Kontext des Administrators; Mandant löschen mit Zugehörigen (Text und Verhalten); Daten und Rauchtest-Abschnitt (`dataset`, Abzug neu).
- OUT: Entziehen (Z1.4); Prüfer-Vergabe (Z1.5); Manager-Zuordnung bei vorhandener Zugehörigkeit (Z1.6); Sicht des Managers auf eine Zugehörigenliste (nicht vorgesehen); Mehrfachauswahl in einem Zug (Annahme P11); Einsicht in das Protokoll (später).

## Gilt

`S-AUTH` (Recht: Zugehörige zuordnen, nur Administrator; Manager des Mandanten, Prüfer und Zugehörige erhalten 403 `FORBIDDEN` vor jeder Mandantensuche), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER` (auch 503 `RIGHTS_SETUP_UNAVAILABLE`), `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `CLIENT_NOT_FOUND`, Rückweg zur Mandantenliste)

## Eigene Akzeptanzkriterien

- **AC1 – Ortswechsel, Seite und Struktur:** Given der Administrator in der Mandantenliste, When er „Zugehörige“ eines Mandanten öffnet (Link mit eigener Adresse neben „Manager“ und „Umbenennen“, Linkname nennt den Mandanten: „Zugehörige von ‚Klinik Nord‘“; kein Tab, kein Select als Umschalter), Then zeigt die Seite die `h1` „Zugehörige von Klinik Nord“ (Fokus darauf), die Zahl mit Bezugswort („2 Zugehörige“, „1 Zugehöriger“) und die Zugehörigen als Anmeldenamen in deutscher Sortierung; kein Eyebrow, keine zweite Überschrift mit demselben Begriff; ohne Eintrag „Diesem Mandanten sind noch keine Zugehörigen zugeordnet.“ mit Hinweis auf die Auswahl darüber; keine Links zu Fachbereichen; Manager des Mandanten erscheinen hier nicht (A4), der Hilfetext vor dem Feld sagt „Manager gehören automatisch zum Mandanten.“
- **AC2 – Auswahl ohne Kennungen:** Given die Seite, When der Administrator das Feld „Benutzer“ bedient (filterbare Auswahl, sichtbares Label, Hilfetext vor Fehler, Tastatur), Then bietet es nur Anmeldenamen aus der Benutzerabfrage im Kontext des Administrators an, nicht technische Konten und nicht Benutzer, die schon Zugehörige oder Manager dieses Mandanten sind; es gibt Zustände Laden, „Kein passender Benutzer gefunden“ und Fehler (mit „Erneut versuchen“); nirgends erscheint eine Zahl oder Kennung.
- **AC3 – Zuordnen:** Given ein gewählter Benutzer, When „Zugehörigen zuordnen“ ausgelöst wird, Then ist er sofort Zugehöriger (kann sich anmelden und sieht den Mandanten unter „Meine Mandanten“ mit der Rolle „Zugehöriger“, sonst nichts, Z1.1 AC3), erscheint mit dem Text „Neu zugeordnet“ (nicht nur farbig, vorübergehend; bei reduzierter Bewegung bleibt die Kennzeichnung bis zur nächsten Aktion; als Statustext für Hilfstechnik bereitgestellt), das Feld ist geleert und behält Fokus und Position (die Liste wächst darunter), keine zusätzliche Erfolgsmeldung; bereits vorhandene Zugehörige bleiben unverändert (mehrere möglich).
- **AC4 – Pflichtauswahl:** Given kein Benutzer gewählt, When „Zugehörigen zuordnen“ ausgelöst wird, Then steht am Feld „Wählen Sie einen Benutzer aus.“ (`USERNAME_REQUIRED`), der Fokus liegt im Feld, die Schaltfläche bleibt bedienbar, nichts wird zugeordnet.
- **AC5 – Administrator nicht Zugehöriger (P1):** Given der gewählte Benutzer ist Administrator (auch das eigene Konto), When zugeordnet wird, Then 409 `ADMINISTRATOR_CANNOT_ASSOCIATE`, am Feld „<Name> ist Administrator und kann nicht Zugehöriger eines Mandanten sein.“, Fokus im Feld, nichts verändert.
- **AC6 – Manager nicht doppelt (A1):** Given der Anmeldename gehört einem Manager dieses Mandanten (Direktaufruf oder zwischenzeitlich zum Manager geworden), When zugeordnet wird, Then 409 `ASSOCIATE_VIA_MANAGER`, am Feld „<Name> ist Manager dieses Mandanten und gehört deshalb bereits dazu.“, Liste und Auswahl aktualisiert, nichts angelegt.
- **AC7 – Bereits zugeordnet, Benutzer weg:** Given zwischenzeitlich wurde der Benutzer zugeordnet oder gelöscht, When zugeordnet wird, Then 409 `ASSIGNMENT_ALREADY_EXISTS` („<Name> ist bereits Zugehöriger dieses Mandanten.“) bzw. 422 `USERNAME_UNKNOWN` („Dieser Benutzer existiert nicht mehr.“) am Feld; Liste und Auswahl aktualisiert, nichts doppelt; Groß-/Kleinschreibung des Anmeldenamens ergibt denselben Benutzer; ein technisches Konto, das nicht Administrator ist, ergibt 422 `USERNAME_UNKNOWN`.
- **AC8 – Rechte-Grundausstattung:** Given die Grundausstattung ist unvollständig oder der Mandant nicht registriert, When zugeordnet wird, Then wird sie vor der Zuordnung hergestellt und die Zuordnung gelingt; schlägt das fehl, 503 `RIGHTS_SETUP_UNAVAILABLE`, nichts zugeordnet. Die Zuordnung ist ein einziger Schritt (keine Nebenrolle): es gibt keinen Teilausfall und keinen Wiederanlauf.
- **AC9 – Administrator ohne Fachdaten:** Given Zugehörige sind zugeordnet, When der Administrator Fachadressen des Mandanten aufruft, Then 403 `FORBIDDEN`; Antworten und Liste der Seite enthalten nur Anmeldenamen, keine Kennungen, Rechte oder Rollen.
- **AC10 – Protokoll:** Given Zuordnung oder Ablehnung, When sie abgeschlossen ist, Then steht je Zuordnung ein Eintrag (Handelnder, Benutzer, Mandantenname, Rolle „Zugehöriger“, Zuordnen, `SUCCESS`), bei AC5 und AC6 ein Eintrag `DENIED` mit dem Grund (`ADMINISTRATOR_CANNOT_ASSOCIATE`, `ASSOCIATE_VIA_MANAGER`), bei AC8-Störung `FAILED`; AC4 und AC7 erzeugen keinen Eintrag; bestehende Einträge bleiben lesbar; die Einträge sind in der Oberfläche nicht einsehbar.
- **AC11 – Mandant löschen mit Zugehörigen (Änderung US-2.29):** Given ein sonst leerer Mandant mit Zugehörigen, When der Administrator ihn löscht, Then gelingt es (Zugehörige blockieren nicht, P2), der Dialog nennt „Seine zugeordneten Manager, Prüfer und Zugehörigen verlieren den Zugriff.“, die Zugehörigen sehen den Mandanten nicht mehr (404) und bleiben als Benutzer bestehen; ein neuer Mandant gleichen Namens hat keine Zugehörigen.
- **AC12 – Layout und Responsivität:** Given die Seite auf 320 px bis Desktop, Then bleiben Feld und Aktion an gleicher Stelle vor der Liste (die wachsende Liste verschiebt sie nicht), alle Inhalte, Funktionen und Hinweise bleiben erhalten (nur Umbruch), Überschrift und Folgeelement haben angemessenen Abstand; die Rückmeldung „Neu zugeordnet“ steht an der neuen Zeile, nicht in einer Meldung am Seitenrand.

## Prüfung

> Testnamen sind Vorschläge. Größe `groß`, Review wegen neuer Berührung der Zuordnung durch Administrator (neue Rolle in Vergabe und Protokoll). T3 nur: neue Rolle im Vergabeprotokoll gegen echte Datenbank, falls eine Migration der Protokollspalte nötig ist (`@architect` klärt; dann **eine** Methode in `AssignmentLogRepositoryIT`), und Aufheben der Zugehörigen bei Mandant löschen als zusätzliche Aussage in der vorhandenen Methode `LibraryClientAssignmentContractTest.removalUnregistersAllAssignmentsAndReleasesOnlyOrphanedReaders` (keine neue Methode). Rest T1/T2.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T1, T2, T1 (Frontend) | `AssociateAssignmentServiceTest.checksAdministratorBeforeClientLookup` (Rekorder-Fake, Gegenprobe Prüfung entfernt: rot); `AssociateHttpSliceTest.allRoutesRequireSessionAndNonAdministratorsAreRejectedBeforeClientLookupOrBodyParsing` (Manager, Prüfer, Zugehöriger: 403; anonym 401); `RouteInventoryTest`; `router.test` und `guards.test` (Forbidden) | ✖ |
| S-CSRF | T2 | `AssociateHttpSliceTest.passwordChangeAndCsrfAreEnforced` (POST und DELETE-Route) | ✖ |
| S-DOPPELKLICK, S-FEHLER-SERVER | T1 (Frontend) | `AssociatesPage.test › verhindert eine doppelte Anfrage`, `› behält Auswahl bei %s und meldet Fehler am Auslöser`; `AssociateHttpSliceTest.assignmentSetupFailuresUseStable503Errors` | ✖ |
| S-FOKUS-SEITENWECHSEL, S-FOKUS-FEHLER | T1 (Frontend), T4 | `AssociatesPage.test › zeigt Fokus, Titel, Leerzustand`, `› zeigt Pflichtfehler mit Fokus`; Rauchtest `US-Z1.3` (Seite öffnen, leere Auswahl, Tastatur) | ✖ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `AssociatesPage.test`; Rauchtest 320 px | ✖ |
| S-SITZUNGSABLAUF | – | zentral (`api/client`) | n. p. (zentral) |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `AssociateHttpSliceTest` (Administrator + unbekannter Mandant: 404); `AssociatesPage.test › zeigt den Rückweg bei CLIENT_NOT_FOUND` | ✖ |
| AC1, AC2 | T2, T1 (Frontend), T4 | `AssociateHttpSliceTest.administratorRoutesReturnViewsAndCandidatesWithoutIds` (Kandidaten ohne technische Konten, Zugehörige, Manager); `AssociatesPage.test › zeigt Titel, Zählung mit Bezugswort, Hilfetext, Auswahlzustände`; Rauchtest | ✖ |
| AC3 | T2, T1 (Frontend), T4 | `AssociateHttpSliceTest` (zwei Zugehörige, danach Meine Mandanten des Zugehörigen mit Rolle „Zugehöriger“); `AssociatesPage.test › ordnet zu, kennzeichnet die neue Zeile, leert das Feld`; Rauchtest „Zugehörigen zuordnen“, „Zugehöriger sieht Meine Mandanten“ | ✖ |
| AC4 | T1 (Frontend), T4 | `AssociatesPage.test › zeigt Pflichtfehler am Feld`; Rauchtest „Leere Auswahl“ | ✖ |
| AC5, AC6, AC7 | T1, T1 (Frontend) | `AssociateAssignmentServiceTest.administratorAndManagerAreDeniedAndRecorded`, `…unknownTechnicalAndDuplicateNamesHaveFieldCodesWithoutProtocol`; `AssociatesPage.test` (Feldfehler je Code) | ✖ |
| AC8 | T1 | `AssociateAssignmentServiceTest.rightsSetupPrecedesAssignmentAndFailureLogsFailed` | ✖ |
| AC9 | T2 | `AssociateHttpSliceTest` (Antworten nur Anmeldenamen); Fachadresse des Mandanten für Administrator 403 (bestehender Test des Mandantenkontexts) | ✖ |
| AC10 | T1, T3 | `AssociateAssignmentServiceTest.recordsSuccessDeniedAndFailedWithoutOthers`; `AssignmentLogRepositoryIT.storesAssociateRoleAndKeepsExistingEntries` (nur falls Migration nötig) | ✖ |
| AC11 | T1, T2, T3, T1 (Frontend) | `ClientDeletionServiceTest.deletesClientWithAssociatesWithoutBlocking`; `ClientHttpSliceTest.administratorDeletesClientWithAssociates`; erweiterte Aussage in `LibraryClientAssignmentContractTest.removalUnregistersAllAssignmentsAndReleasesOnlyOrphanedReaders`; `ClientRenamePage.test › nennt Manager, Prüfer und Zugehörige im Löschdialog` | ✖ |
| AC12 | T4, T1 (Frontend) | Rauchtest 320 px und „Liste wächst, Feld bleibt“ (Position vorher/nachher gemessen); `AssociatesPage.test › Layout` | ✖ |

## Annahmen und offene Fragen

- Annahme P1: Administratoren können nicht Zugehörige sein (wie bei Manager, K5); sonst erschiene der Administrator unter „Meine Mandanten“, was der Rollenfestlegung (US-2.14 AC4) widerspricht.
- Annahme P2: Zugehörige zählen beim Löschen eines Mandanten nicht als Inhalt (sie sind Zuordnungen wie Manager und Prüfer, US-2.29 AC4); sie werden mit der Registrierung des gesicherten Objekts aufgehoben. Kein neuer Inhaltszähler.
- Annahme P11: Einzelzuordnung wie bei Managern; Mehrfachauswahl wäre eine eigene Story.
- Vorschlag Codes: `ADMINISTRATOR_CANNOT_ASSOCIATE` (409), `ASSOCIATE_VIA_MANAGER` (409), `ASSIGNMENT_ALREADY_EXISTS` (409), `USERNAME_UNKNOWN`/`USERNAME_REQUIRED` (422), `RIGHTS_SETUP_UNAVAILABLE` (503); `@architect` übernimmt oder meldet Abweichungen in `design.md`.
- Frage `@architect`: Muss die Protokollspalte der Rolle migriert werden (neuer Rollenwert)? Adresse der Seite (Vorschlag `/clients/<Mandant>/associates`), Routenrolle Administrator.
- UX: Die Seite ist ein Ortswechsel (eigene Überschrift, Liste, Formular, Adresse), kein Tab: „Manager“, „Zugehörige“ und „Umbenennen“ sind Aktionen je Mandant in der Liste; höchstens zwei Ebenen (Mandantenliste, Seite).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-19 | Product Owner, Muster „Zugehörige pflegen“, ausführlich |
| In Progress (**Beginn**) | 2026-12-19 19:48 | Backend A |
| Done (**Commit**) | siehe git log | Review mit 3 mittleren Befunden (behoben), Rest Backlog; Rauchtest-Abschnitt und Daten gebündelt in Z1.7 (Abweichung, siehe unten) |

## Umsetzungsabweichungen und reale Tests (beim Abschluss)

- **Rauchtest (T4) verschoben nach Z1.7 (Entscheidung des Orchestrators):** Wegen der Reihenfolge der Backend-Stories (Z1.4, Z1.5) und der Seed-Anpassung (Prüfer brauchen ab Z1.5 vorher die Zugehörigkeit) werden die Rauchtest-Abschnitte und die Daten für Z1.3 bis Z1.5 gebündelt in Z1.7 geschrieben und gegen den frischen Stack gefahren. Damit sind AC12 und die T4-Zeilen dieser Story bis Z1.7 offen; die Story gilt für Backend und Frontend (T1 bis T3) als Done.
- **Reale Tests:** `AssociateAssignmentServiceTest` (`emptyUnknownAndAlreadyAssignedAreNotRecorded`, `administratorAndManagerAreDeniedAndRecorded`, `successNormalizesUsernameAndRecordsAssociateRole`, `candidatesExcludeManagersAssociatesTechnicalAndAdministratorsAndSort`, `listUsesGermanOrderAndManagerCheckPrecedesGrant`, `technicalAccountIsUnknownAndRightsSetupFailureIsRecordedBeforeAssignment`, `userDeletedBetweenLookupAndGrantBecomesUnknownWithoutProtocol`, `adapterManagerConflictIsRecordedAsDeniedAndRethrown`); `AssociateHttpSliceTest` (Liste/Kandidaten ohne IDs, Fehlerformen, Recht vor Suche und Body, CSRF, 503); `LibraryClientAssignmentContractTest.associatesAreVisibleToAdministratorsButExcludeManagersAndSecurityAdmin` (beide Stores, mit Fehlerfall Manager-Ziel und unbekannter Benutzer an der echten Adapterform); `ClientDeletionServiceTest.deletesClientWithAssociatesWithoutBlocking`; `FlywayMigrationsIT.assignmentLogAcceptsAssociateRoleAndRejectsUnknownRole` (V24, direkt per Flyway). Der in der Tabelle genannte `ClientHttpSliceTest.administratorDeletesClientWithAssociates` und `AssignmentLogRepositoryIT` entfallen (kein neuer Schutz bzw. durch die Flyway-Methode ersetzt).
- **Gegenproben (Orchestrator, Wrapper, rot an erwarteter Assertion):** G1 Managerprüfung im Dienst entfernt, G2 Kandidaten ohne Managerabzug, G3 POST nur für Manager statt Administrator, P1 Feldfehler `ASSOCIATE_VIA_MANAGER` entfernt, P2 unbekannter Benutzer als `CLIENT_NOT_FOUND`. **G4** (`associate-candidates` in `HttpServer.isClientDetailPath` entfernt) blieb grün: der Eintrag wirkt nur bei Aufrufen ohne passende Route (falsche Methode, leerer Mandantenname) und ist wie bei `managers`/`inspectors` ungetestet; Backlog.
- **Frontend-Nachbesserung (Review):** reale Fehlerform von `USERNAME_UNKNOWN` (Top-Level-Code ohne `fieldErrors`), Szenario `associates-assign-error` wird ausgelöst, tote Konstrukte entfernt.
- **Backlog:** `isClientDetailPath` Segmente prüfen oder streichen; Last je Zuordnung (mehrfache Benutzerabfragen, R10).

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | siehe `orchestration-summary.md` (Beginn 19:48) |
| Zeilen der Story-Datei | ca. 105 |
| Eigene AC | 12 |
| Standardkriterien | 9 |
| Agentenübergaben | 9 (Backend A, B, Frontend, Review, Nachbesserung Backend und Frontend, Orchestrator-Läufe) |
| Im Browser gefundene Mängel | n. p. (Rauchtest in Z1.7) |
| In Komponententests gefundene Mängel | 0; Review-Befunde: Feldfehler ohne `fieldErrors`, Benutzer-gelöscht-Fall mit gefälschter Fehlerform |
| Laufzahlen | Unit-Suite 539/0 (`z1-3-unit.log`), Startup 4/0, ITs 13/0, Frontend 967/967 (`VERIFY: GRUEN`) |
