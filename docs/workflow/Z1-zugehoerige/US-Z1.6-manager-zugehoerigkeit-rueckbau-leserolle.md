# US-Z1.6: Manager und Zugehörigkeit; Rückbau der Wurzelrolle „User Directory Reader“

- **Status:** Done (Rauchtest in Z1.7)
- **Etappe:** Z1 Zugehörige je Mandant
- **Priorität:** Must – erst mit dem Rückbau sieht ein Manager tatsächlich keine Benutzer außerhalb seiner Mandanten mehr (Entscheidung Z7); die Manager-Zuordnung muss zugleich die Zugehörigkeit konsistent halten (A1, A2).
- **Abhängigkeiten:** US-Z1.5 (Kandidaten kommen nicht mehr aus der Leserolle; **vorher darf nichts zurückgebaut werden**, sonst ist die Prüfer-Auswahl leer), US-Z1.2 (Bootstrap-Ablauf, Übergangsmodus), US-Z1.4 (Kaskaden-Sperre), US-2.12, US-2.13, US-2.29
- **Größe:** groß (nur Backend in zwei Aufträgen: Manager-Zuordnung/-Entzug, Rückbau im Bootstrap; Frontend nur Dialogtext; Review Pflicht, weil Rechte-Bootstrap und Rollenlöschung; Rauchtest-Anpassung in Z1.7)
- **Parallelisierbar mit:** keine (berührt `ManagerAssignmentService`, Bootstrap, `ClientDeletionService`)

## Story

Als Administrator möchte ich, dass Manager keine Benutzer außerhalb ihrer Mandanten mehr sehen können und dass die Zuordnung und der Entzug von Managern die Zugehörigkeit richtig mitführen, damit Benutzerdaten nur dort sichtbar sind, wo sie fachlich gebraucht werden.

## Scope

- IN: Manager-Zuordnung ohne Vergabe der Leserolle; Manager-Entzug ohne Mitentzug und Zählung der Leserolle; Mandant löschen ohne Leserollen-Schritte; Zugehörigkeit bei der Beförderung zum Manager (unverändert, unsichtbar) und beim Manager-Entzug (Mandant wird vollständig entzogen, A2); Rückbau der Wurzelrolle und aller ihrer Vergaben im Bootstrap; Dialogtext „Manager entziehen“.
- OUT: Zuordnung und Entzug von Zugehörigen (Z1.3, Z1.4); Prüfer-Vergabe (Z1.5); Rauchtest-Anpassungen (Z1.7).
- **Ersetzt** aus E2: US-2.12 AC12 und AC13, US-2.13 AC6 und AC7, US-2.29 AC8 sowie den Leserollen-Teil von AC5 (Reihenfolge 2); in AC1 (Dialogtext) ändert sich US-2.13 AC1.

## Gilt

`S-AUTH` (unverändert: nur Administrator), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER` (503 `ASSIGNMENT_INCOMPLETE` bleibt für den Entzug, 503 `RIGHTS_SETUP_UNAVAILABLE` für Bootstrapfehler), `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-NICHT-MEHR-VORHANDEN` (404 `ASSIGNMENT_NOT_FOUND`), `S-LOESCHEN-DIALOG` (geänderter Text AC2)

## Eigene Akzeptanzkriterien

- **AC1 – Beförderung eines Zugehörigen (D3 aus `design.md`):** Given „bob“ ist ausdrücklich Zugehöriger von A (und vielleicht Prüfer), When der Administrator ihn als Manager von A zuordnet, Then ist „bob“ Manager in einem Schritt (kein Teilausfall, kein Wiederanlauf nötig); sein Mandant bleibt zu jedem Zeitpunkt sichtbar; er steht in der Managerliste und fehlt in der Zugehörigenliste (Manager erscheinen dort nie, A4); eine ausdrückliche Prüferrolle bleibt unverändert (Anzeige „Prüfer und Manager“); die zuvor ausdrückliche Zugehörigkeit bleibt unsichtbar bestehen und wird mit dem Entzug der Managerrolle vollständig entfernt (AC2; P4).
- **AC2 – Manager entziehen entzieht vollständig (A2, P5):** Given „anna“ ist Manager von A und ausdrücklich Prüfer von A, When der Administrator sie entzieht (Dialog: „anna verliert den Zugriff auf Klinik Nord vollständig, auch als Prüfer. Soll anna weiter dazugehören, ordnen Sie sie danach als Zugehörige zu.“; Fokus zuerst auf „Abbrechen“, Escape bricht ab), Then ist „anna“ weder Manager noch Prüfer noch Zugehörige von A (auch keine unsichtbare ausdrückliche Zugehörigkeit aus einer früheren Beförderung bleibt zurück), der Mandant ist für sie nicht mehr sichtbar (404 `CLIENT_NOT_FOUND`), andere Prüfer und Zugehörige bleiben bestehen, der Fokus liegt auf der Auswahl, keine Meldung.
- **AC3 – Reihenfolge und Teilausfall des Entzugs:** Given der Entzug einer Managerin mit ausdrücklicher Prüferrolle und/oder ausdrücklicher Zugehörigkeit, Then gilt: erst die ausdrückliche Prüferrolle, dann die ausdrückliche Zugehörigkeit, zuletzt die Managerrolle; scheitert ein früherer Schritt, bleibt sie Manager (weniger Rechte, nie mehr); scheitert der letzte, bleibt sie Manager, der Dialog bleibt offen mit „Der Entzug konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.“ (503 `ASSIGNMENT_INCOMPLETE`), und die Wiederholung gelingt ohne `ASSIGNMENT_NOT_FOUND` für bereits entzogene ausdrückliche Rollen; es entsteht nie eine Person mit Prüferrolle ohne Zugehörigkeit.
- **AC4 – Keine Leserolle mehr in der Zuordnung:** Given die Zuordnung, der Entzug oder das Löschen eines Mandanten, When sie ablaufen, Then werden keine Leserolle vergeben, entzogen, gezählt oder kompensiert; die Zuordnung ist nach der Manager-Vergabe abgeschlossen (ein Schritt); Teilausfall „Leserolle fehlt“ gibt es nicht mehr; Dialog und Fehlermeldungen erwähnen die Leserolle nirgends.
- **AC5 – Bestandsrückbau im Bootstrap:** Given der Altzustand: Manager „anna“ und „ben“ halten die Leserolle an der Wurzel, die Rolle ist in „Manager“ komponiert (falls so eingerichtet) und in der Allowlist der Wurzel, When der Bootstrap im Administratorkontext durchläuft (nach der Migration aus Z1.2), Then sind in dieser Reihenfolge erledigt: (1) Komposition geprüft/entfernt und alle Vergaben der Rolle widerrufen, (2) Rolle aus der Allowlist der Wurzel entfernt, (3) Rolle gelöscht, (4) Referenzeintrag der Rolle entfernt (letzter Schritt, schaltet zugleich die strenge Regel aus Z1.2 scharf); danach hält niemand außer Administratoren das Recht „Benutzer lesen“ an der Wurzel; jeder Schritt ist einzeln aufrufbar; die Rolle wird nie wieder angelegt.
- **AC6 – Rückbau idempotent und wiederanlauffähig:** Given der Rückbau lief, When der Bootstrap erneut läuft, Then geschieht nichts (kein Fehler, keine Doppelung, kein Protokolleintrag, die Rolle wird nicht neu angelegt). Given ein Schritt scheitert, Then bleibt der Übergangsmodus aus Z1.2 bestehen (niemand ist ausgesperrt; bis zum Abschluss sieht der Manager noch die Benutzer wie in der Vorversion); eine Mandanten- oder Zuordnungsaktion des Administrators antwortet 503 `RIGHTS_SETUP_UNAVAILABLE`, die Anmeldung gelingt, der Betriebslog nennt Schritt und Fehlerart ohne Namen; der nächste Bootstrap setzt dort fort; es entstehen keine verwaisten Vergaben einer gelöschten Rolle (Reihenfolge aus Spike S5). Der Rückbau nimmt keine Berechtigung zurück, die nicht zur Wurzelrolle gehört.
- **AC7 – Manager sieht keine fremden Benutzer:** Given Manager „anna“ von A und der Benutzer „carl“ ohne Zugehörigkeit zu A, When sie alle ihr zugänglichen Listen und Auswahlen der Anwendung aufruft und (auf Bibliotheksebene) die Benutzerabfrage ausführt, Then erscheint „carl“ nirgends; die Abfrage liefert nur sie selbst; der Hilfsweg „Anmeldenamen aller Benutzer“ existiert nicht mehr.
- **AC8 – Rollback-Hinweis:** Given die Auslieferung dieser Story, Then enthält die Demo-Anleitung (Z1.7) den Hinweis, dass der Rückbau nicht rückgängig ist: Ein Wechsel auf die Vorversion braucht danach die erneute Zuordnung der Manager (P14).

## Prüfung

> Testnamen sind Vorschläge. T3 nur für den Rückbau gegen den echten Store (neue Nutzungsart der Bibliothek: Rolle aus Komposition und Allowlist entfernen, Vergaben widerrufen, Rolle löschen, Neustart): **eine** Methode in der vorhandenen Vertragsklasse `LibraryClientAccessContractTest.readerRoleDecommissionIsOrderedIdempotentAndRestartable` (beide Stores; Altzustand herstellen, zweimal ausführen, Fehlerinjektion je Schritt). Gegenproben (Restkontingent 2): (1) Schritt 2 (Vergaben widerrufen) vor Schritt 4 ausgelassen: rot an „verwaiste Vergabe“, (2) Reihenfolge der Kaskade in AC3 vertauscht.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `ManagerHttpSliceTest.allRoutesRequireSession…` (bestehend, unverändert grün); `RouteInventoryTest` | ✖ |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `ManagersPage.test › hält bei Teilausfall den Dialog offen und erlaubt die Wiederholung` (angepasst: Teilausfall = Beförderung/Entzug) | ✖ |
| S-I18N, S-A11Y | T1 (Frontend) | `i18n.test`; axe im Entzugsdialog (`ManagersPage.test`) | ✖ |
| S-NICHT-MEHR-VORHANDEN | T2 | `ManagerHttpSliceTest` (404 `ASSIGNMENT_NOT_FOUND`) | ✖ |
| S-LOESCHEN-DIALOG | T1 (Frontend) | `ManagersPage.test › bestätigt den Entzug mit dem neuen Text, startet sicher, erlaubt Escape` | ✖ |
| AC1 | T1, T2 | `ManagerAssignmentServiceTest.promotionKeepsAccessAndIsOneStep`; `ManagerHttpSliceTest` (bob in Managerliste, nicht in Zugehörigenliste, Mandant bleibt sichtbar) | ✖ |
| AC2, AC3 | T1, T2, T1 (Frontend) | `ManagerAssignmentServiceTest.revokeRemovesExplicitInspectorAndAssociationBeforeManager…` (Gegenprobe 2; Fehlerinjektion je Schritt einzeln), `…partialFailureKeepsManagerAndRetryCompletes`; `ManagerHttpSliceTest`; `ManagersPage.test` | ✖ |
| AC4 | T1 | `ManagerAssignmentServiceTest.assignmentAndRevokeTouchNoReaderRole`; `ClientDeletionServiceTest.deletesWithoutReaderSteps` (Alt-Test `failureAtEachStepBeforeRowDeletion…` angepasst, Leserollen-Schritte entfernt, per Suche 0 Treffer) | ✖ |
| AC5, AC6 | T3, T1 | `LibraryClientAccessContractTest.readerRoleDecommissionIsOrderedIdempotentAndRestartable` (Gegenprobe 1); `ReaderRetirementTest.failureKeepsLegacyModeAndRetryContinues` (je Schritt einzeln aufrufbar) | ✖ |
| AC7 | T3, T2 | dieselbe T3-Methode (Manager ruft `getUsers` auf: nur sie selbst); `InspectorHttpSliceTest.candidatesNeverContainForeignUsers` | ✖ |
| AC8 | – | Prüfung der Demo-Anleitung in Z1.7 | ✖ |

## Annahmen und offene Fragen

- Annahme P4 (angepasst an `design.md` D3): Die Beförderung ändert die ausdrückliche Zugehörigkeit nicht (die Zugehörigenliste blendet Manager ohnehin aus, A4); sie wird erst mit dem vollständigen Entzug der Managerrolle (A2) entfernt. Eine ausdrückliche Prüferrolle bleibt ebenfalls unverändert (kein stiller Verlust).
- Annahme P5/A2: Der Entzug der Managerrolle entzieht den Mandanten vollständig; wer weiter dazugehören soll, wird vom Administrator neu als Zugehöriger eingetragen (der Dialogtext sagt es).
- Annahme P7 (neu): Ein Fehler im Rückbau lässt die Anwendung im Übergangsmodus (Verhalten der Vorversion); Wiederholung idempotent. Bis zum Abschluss (erste Administratoranmeldung) sieht der Manager die Benutzer noch wie bisher; das Datenschutzziel gilt ab Abschluss des Bootstraps.
- Annahme P14: Ein Zurück auf die Vorversion nach dem Rückbau ist nicht vorgesehen; dort fehlen die Leserollen der Manager (Prüfer-Auswahl unbrauchbar), bis die Manager neu zugeordnet sind.
- Frage `@architect`: Reihenfolge der Bootstrap-Schritte (Grundausstattung, Migration Z1.2, Rückbau, Referenzen) und Ort der Sperre (`design.md` 2.3, 2.4: abgestimmt); Bestandsermittlung der Vergaben der Rolle nur unter Administratorzugriff (Spike S5).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-19 | Product Owner; vorgeschlagener Schnitt abgewandelt: Rückbau nach Z1.5 (Abhängigkeit der Auswahl), Zugehörigkeit des Managers hier |
| Draft (geändert) | 2026-12-19 | Abgleich mit `design.md`: Rückbau im Bootstrap der Administratorsitzung statt beim Start (AC5, AC6), Beförderung nach D3 ohne Teilausfall (AC1) |
| In Progress (**Beginn**) | 2026-12-20 00:14 | Backend Teil A |
| Done (**Commit**) | siehe git log | Review mit 3 hohen (rote ITs auf dem echten Store, `ClientApiIT`), 4 mittleren Befunden; alle behoben bzw. belegt. Rauchtest (AC2/AC3 im Browser, AC8 Demo) in Z1.7 |

## Umsetzungsabweichungen und reale Tests (beim Abschluss)

- **Rückbau:** `LibraryClientAccess.retireReader()` (Checkpoints `reader_permissions_revoked`, `reader_allowance_removed`, `reader_role_deleted`; Referenzen als letzter Schritt). Statt einer eigenen Klasse `ReaderRetirement` (Design 2.3) als private Methode umgesetzt (Klassengröße im Backlog). Referenzzustände: 6 (Übergang) und 7 (endgültig); ein Entwicklungszwischenstand mit 8 Referenzen ist fail-closed (nur lokale Entwicklungsdatenbanken aus Z1.1 bis Z1.5 betroffen: einmal frisch aufsetzen).
- **Reale Tests:** `LibraryClientAccessContractTest.readerRoleDecommissionIsOrderedIdempotentAndRestartable` (T3, beide Stores: echter Altzustand mit Referenztabelle von 6 Einträgen, Reader-Rolle mit Vergaben, Allowlist-Erhalt, Abbruch je Checkpoint mit Legacy-Funktion, Manager sieht per `getUsers()` nur sich selbst, zweiter Lauf ändert nichts; Ergebnis PostgreSQL: der echte Store liefert die gelöschte Rolle nicht mehr in `getRoles()`); `LibraryClientAssignmentContractTest` (Manager-Beförderung unsichtbar, Entzug vollständig inkl. Kaskade Prüfer, Zugehörigkeit, Manager; Hook-Beobachtung der Reihenfolge); `ManagerAssignmentServiceTest`, `ManagerHttpSliceTest`, `ClientDeletionServiceTest` (nur noch `ensureAuthorities`, `ensureUnregistered`, `deleteWithSchema`); `ClientApiIT` ohne Reader-Rolle (Schutzaussage „Nicht-Administrator mit `USER_READ` ist kein Benutzerverwalter“ bleibt).
- **Gegenproben (Orchestrator, Wrapper, je rot an erwarteter Assertion, Hash gleich; mehr als das Kontingent von zwei, weil Rückbau und Kaskade getrennte Schutzmechanismen sind):** B-G1 Reader-Vergaben nicht widerrufen („Schritt 1 ist abgeschlossen“), B-G2 Referenzen vor dem Rückbau („Referenzen bleiben bis zum vollständigen Abschluss im Legacy-Zustand“), B-G3 Wurzel-Allowlist geleert, A-G1 Manager-Entzug ohne Prüfer-Entzug, A-G2 Zugehörigkeit nicht mit entzogen.
- **Funde des Orchestrators:** Der erste Entwickler lieferte zweimal Berichte ohne Verifikation des Endstands und überschritt die Laufgrenze (9 statt 6 und 7 statt 6 Maven-Aufrufe); die rote PostgreSQL-Suite fand erst der Orchestrator (T3 stellte den Altzustand nur im InMemory-Port her).
- **Backlog:** `LibraryClientAccess` 478 Zeilen (Auslagerung); Laufzeit des Rückbaus (R10, je Benutzer ein `getPermission`) nicht gegen große Bestände gemessen (Log nennt die Dauer); `InspectorHttpSliceTest.candidatesNeverContainForeignUsers` (AC7 auf HTTP-Ebene) nicht eigens.

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | siehe `orchestration-summary.md` (Beginn 00:14) |
| Zeilen der Story-Datei | ca. 95 |
| Eigene AC | 8 |
| Standardkriterien | 9 |
| Agentenübergaben | 9 (Backend A, Backend B, Frontend, Review, Nachbesserung, Orchestrator-Läufe) |
| Im Browser gefundene Mängel | n. p. (Rauchtest in Z1.7) |
| In Komponententests gefundene Mängel (auch 0) | 3 (T3-Altzustand nur InMemory, `ClientApiIT` setzt Reader-Rolle voraus, Postgres-Test mit inkonsistentem Szenario) |
| Laufzahlen | siehe Etappenprotokoll |
