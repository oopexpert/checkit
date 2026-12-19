# US-Z1.4: Administrator entzieht Zugehörige

- **Status:** Done (Rauchtest T4 in Z1.7)
- **Etappe:** Z1 Zugehörige je Mandant
- **Priorität:** Must – ein ausgeschiedener Benutzer muss den Mandanten verlieren, und kein Prüfer darf ohne Zugehörigkeit zurückbleiben. Schlank, Muster US-2.13.
- **Abhängigkeiten:** US-Z1.3 (Seite, Liste), US-Z1.2 (Lesepfad „Prüfer braucht Zugehörigkeit“), US-1.6 (Benutzer löschen)
- **Größe:** klein (Backend und Frontend in einem Auftrag, Budget 30 Minuten; Kaskade und Teilausfall folgen dem Muster der Leserolle aus US-2.13 und sind hier die einzige neue Fachlogik; kein Review, dafür zwei Gegenproben auf die Reihenfolge der Kaskade)
- **Parallelisierbar mit:** US-Z1.5 im Frontend (Backend-Aufträge nacheinander; Konfliktstellen: Sprachdatei, Routen, `dataset`/`seed`)

## Story

Als Administrator möchte ich einem Benutzer die Zugehörigkeit zu einem Mandanten entziehen, damit er den Mandanten nicht mehr sieht und, falls er dort Prüfer war, auch nicht mehr prüft.

## Scope

- IN: Aktion je Eintrag der Zugehörigenliste (Z1.3) mit Bestätigung; Kaskade „erst Prüferrolle, dann Zugehörigkeit“ samt Teilausfall; Manager nicht entziehbar; Protokolleinträge; Verhalten beim Löschen eines Benutzers (US-1.6).
- OUT: Entzug von Managern und die Folgen für ausdrücklich zugeordnete Prüferrolle des Managers (Z1.6); Entzug der Prüferrolle allein durch den Manager (Z1.5).

## Gilt

`S-AUTH` (nur Administrator), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `ASSIGNMENT_NOT_FOUND`, Liste wird aktualisiert, Dialog bleibt mit Meldung offen), `S-LOESCHEN-DIALOG`

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given die Zugehörigenliste, When „Zugehörigen entziehen“ bei „emil“ ausgelöst wird (Name der Schaltfläche nennt „emil“), Then fragt ein Dialog „emil verliert den Zugriff auf Klinik Nord. Eine vorhandene Prüferrolle für diesen Mandanten entfällt ebenfalls.“; Fokus zuerst auf „Abbrechen“, Escape bricht ab, die Liste bleibt unverändert.
- **AC2 – Entzug:** Given die Bestätigung, When „Zugehörigen entziehen“ bestätigt wird, Then ist „emil“ nicht mehr Zugehöriger, fehlt in der Liste (Zahl mit Bezugswort aktualisiert), der Fokus liegt auf der Auswahl „Benutzer“, der Mandant ist für „emil“ nicht mehr sichtbar (404 `CLIENT_NOT_FOUND`, fehlt unter „Meine Mandanten“), keine Meldung; „emil“ steht wieder in der Auswahl; ein letzter Zugehöriger lässt sich entziehen (Leerzustand aus Z1.3).
- **AC3 – Kaskade Prüfer:** Given „emil“ ist Zugehöriger und ausdrücklich Prüfer des Mandanten, When die Zugehörigkeit entzogen wird, Then ist er danach weder Zugehöriger noch Prüfer; er fehlt in der Prüferliste des Managers (Zahl aktualisiert) und kann keine Prüfung mehr beginnen oder erfassen. Die Reihenfolge ist: erst Prüferrolle entziehen, dann Zugehörigkeit; zu keinem Zeitpunkt ist er Prüfer ohne Zugehörigkeit.
- **AC4 – Teilausfall:** Given die Prüferrolle ist entzogen und der Entzug der Zugehörigkeit scheitert, When der Dialog die Antwort zeigt, Then bleibt er offen mit „Der Entzug konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.“ (503 `ASSIGNMENT_INCOMPLETE`), „emil“ ist nur noch Zugehöriger (nie Prüfer ohne Zugehörigkeit); When der Entzug wiederholt wird, Then gilt die bereits entzogene Prüferrolle nicht als Fehler (kein `ASSIGNMENT_NOT_FOUND`), die Zugehörigkeit wird entzogen, und die Liste ist aktualisiert. Given umgekehrt der Entzug der Prüferrolle scheitert, Then bleibt alles unverändert und die Zugehörigkeit besteht weiter.
- **AC5 – Manager nicht entziehbar:** Given der Anmeldename gehört einem Manager dieses Mandanten (Direktaufruf), When ein Entzug über die Schnittstelle versucht wird, Then 409 `ASSOCIATE_VIA_MANAGER`, nichts verändert, Protokolleintrag `DENIED`; der Manager steht nicht in der Liste und es gibt dafür keine Aktion.
- **AC6 – Protokoll:** Given ein Entzug, When er abgeschlossen ist, Then steht je entzogener Rolle ein Eintrag (Rolle „Zugehöriger“ und gegebenenfalls Rolle „Prüfer“, Entziehen, Handelnder Administrator, `SUCCESS`); bei Störung (auch AC4) `FAILED`; bei `ASSIGNMENT_NOT_FOUND` keiner.
- **AC7 – Benutzer löschen (US-1.6):** Given „emil“ ist Zugehöriger und Prüfer von Mandant A, When der Administrator den Benutzer löscht, Then verschwinden Zugehörigkeit und Prüferrolle mit ihm (er fehlt in beiden Listen, Zahlen aktualisiert, es bleibt keine verwaiste Zuordnung); ein danach neu angelegter Benutzer gleichen Namens ist weder Zugehöriger noch Prüfer.
- **AC8 – Nur Administrator (API-Ebene):** Given ein Manager (auch des eigenen Mandanten), ein Prüfer oder ein Zugehöriger, When er einen Zugehörigen entziehen will, Then 403 `FORBIDDEN`, nichts verändert (S-AUTH, hier als eigene Zeile, weil die Kaskade sonst Prüferrechte des Managers berührte).

## Prüfung

> Testnamen sind Vorschläge. Größe `klein`: ein Entwicklerauftrag, kein Review. T3 nur eine Methode für AC7 (Löschverhalten der Bibliothek bei einem Benutzer mit objektbezogener Rolle; ein Fake könnte das Verhalten nicht belegen, Beleg bisher fehlend): `LibraryClientAssignmentContractTest.deletingUserRemovesClientRoleAssignments` (beide Stores, Javadoc-Satz mit dem Risiko). Gegenproben (Restkontingent 2): (1) Reihenfolge der Kaskade vertauscht, (2) Entzug der Prüferrolle ausgelassen.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `AssociateAssignmentServiceTest.revokeChecksRightsFirst…`; `AssociateHttpSliceTest.allRoutesRequireSession…` (DELETE eingeschlossen), `…passwordChangeAndCsrfAreEnforced`; `RouteInventoryTest` | ✖ |
| S-DOPPELKLICK, S-FEHLER-SERVER | T1 (Frontend) | `AssociatesPage.test › hält bei Teilausfall den Dialog offen und erlaubt die erfolgreiche Wiederholung` (eine Anfrage je Bestätigung) | ✖ |
| S-FOKUS-FEHLER, S-NICHT-MEHR-VORHANDEN | T1 (Frontend), T2, T4 | `AssociatesPage.test › aktualisiert bei ASSIGNMENT_NOT_FOUND und zeigt die Meldung im offenen Dialog`; `AssociateHttpSliceTest` (404 `ASSIGNMENT_NOT_FOUND`, unbekannter Mandant `CLIENT_NOT_FOUND`); Rauchtest `US-Z1.4` | ✖ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe im offenen Entzugsdialog; Rauchtest 320 px | ✖ |
| S-SITZUNGSABLAUF | – | zentral (`api/client`) | n. p. (zentral) |
| S-LOESCHEN-DIALOG | T1 (Frontend), T4 | `AssociatesPage.test › bestätigt den Entzug mit Name und Folge, startet sicher, erlaubt Escape`; Rauchtest „Entzug abbrechen“ (echte Escape-Taste) | ✖ |
| AC1, AC2 | T1 (Frontend), T2, T4 | `AssociatesPage.test › entzieht, aktualisiert Zählung und Auswahl, setzt den Fokus zurück`; `AssociateHttpSliceTest` (204, danach fehlt der Eintrag, Mandant für den Benutzer 404); Rauchtest „Entzug bestätigen“ | ✖ |
| AC3 | T1 | `AssociateAssignmentServiceTest.revokeCascadesInspectorBeforeAssociation` (Rekorder-Fake; Gegenproben 1 und 2: rot) | ✖ |
| AC4 | T1, T1 (Frontend) | `AssociateAssignmentServiceTest.partialFailureNeverLeavesInspectorWithoutAssociationAndRetryCompletes` (Fehlerinjektion je Schritt einzeln aufrufbar); `AssociatesPage.test › hält bei Teilausfall den Dialog offen …` | ✖ |
| AC5, AC6 | T1, T2 | `AssociateAssignmentServiceTest.managerRevokeIsDeniedAndEntriesPerRole`; `AssociateHttpSliceTest` (409 `ASSOCIATE_VIA_MANAGER`) | ✖ |
| AC7 | T3, T1 | `LibraryClientAssignmentContractTest.deletingUserRemovesClientRoleAssignments` (beide Stores); `UserAdministrationServiceTest` (keine Zusatzarbeit nötig, Hinweistest) | ✖ |
| AC8 | T2 | `AssociateHttpSliceTest.allRoutesRequireSession…` | ✖ |

## Annahmen und offene Fragen

- Annahme: Bestehende Prüfungen eines entzogenen Prüfers bleiben unverändert (Daten des Mandanten, wie beim Entzug der Prüferrolle in US-2.16); der Manager kann sie weiter verwalten.
- Annahme P3: Die Bibliothek entfernt beim Löschen eines Benutzers dessen Berechtigungen (Spike E2, `spike-rollenvergabe.md` Abschnitt 5, 8); fehlender Beleg im Repository wird durch den T3-Test geschlossen.
- Frage `@architect`: Eine Sperre (`ASSIGNMENT_LOCK`) für Kaskade und Prüfer-Vergabe (Z1.5 AC8) soll dieselbe sein; Abstimmung der Reihenfolge im Entwurf.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-19 | Product Owner, schlank, Muster US-2.13 |
| In Progress (**Beginn**) | 2026-12-19 21:23 | Backend |
| Done (**Commit**) | siehe git log | Kein Review (Größe klein, Plan); Rauchtest in Z1.7 |

## Umsetzungsabweichungen und reale Tests (beim Abschluss)

- **Rauchtest (T4) in Z1.7** (wie Z1.3, Begründung dort); AC1/AC2 im Browser und 320 px bis dahin offen.
- **Reale Tests:** `AssociateAssignmentServiceTest.revokeCascadesInspectorBeforeAssociationAndRecordsBothRoles` (+ Teilausfall, Manager `DENIED`, 404 ohne Protokoll); `LibraryClientAssignmentContractTest.revokeCascadesInspectorBeforeAssociationAndRetryHealsPartialFailure` (beide Stores; beobachtet am Checkpoint, dass das Prüferrecht schon weg ist, solange die Zugehörigkeit noch besteht: nie Prüfer ohne Zugehörigkeit) und `deletingUserRemovesClientRoleAssignments` (T3, AC7: Löschverhalten der Bibliothek); `AssociateHttpSliceTest.deleteRequiresSessionAndAdministratorBeforeLookup`, `deleteRequiresCsrfAndMissingCsrfIsForbidden`; Frontend `AssociatesPage.test` (Dialog mit Name und Folge, Entzug mit Fokus, `ASSIGNMENT_INCOMPLETE` hält den Dialog offen, `ASSIGNMENT_NOT_FOUND`, Doppelklick, axe).
- **Gegenproben (Orchestrator, rot an erwarteter Assertion, Hash gleich):** G1 Associate-Entzug vor Prüfer-Entzug, G2 Prüfer-Entzug ausgelassen, G3 DELETE nur für Manager statt Administrator.
- **Frontend-Fund:** Bei offenem Dialog nach `ASSIGNMENT_NOT_FOUND` lag der Fokus auf dem Dokument; jetzt auf „Schließen“.

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | siehe `orchestration-summary.md` (Beginn 21:23) |
| Zeilen der Story-Datei | ca. 90 |
| Eigene AC | 8 |
| Standardkriterien | 10 |
| Agentenübergaben | 3 (Backend, Frontend, Orchestrator-Läufe) |
| Im Browser gefundene Mängel | n. p. (Rauchtest in Z1.7) |
| In Sandbox/Komponententests gefundene Mängel (auch 0) | 1 (Fokus nach `ASSIGNMENT_NOT_FOUND`) |
| Laufzahlen | Unit-Suite 547/0 (`z1-4-unit.log`), Startup 4/0, IT 11/0, Frontend 973/973 (`VERIFY: GRUEN`) |
