# US-2.16: Prüfer entziehen

- **Status:** Done | **Etappe:** E2 Mandanten und Schema | **Größe:** klein (Backend und Frontend)
- **Priorität:** Must – ein ausgeschiedener Prüfer muss den Zugriff verlieren. **Abhängigkeiten:** US-2.15 (inkl. Auswahl im Kontext des Managers)
- **Parallelisierbar mit:** US-2.18, US-2.19 (Konfliktstellen: Sprachdatei, Routen)

## Story

Als Manager möchte ich einem Prüfer die Zuordnung zu meinem Mandanten entziehen, damit er dort nicht mehr prüfen kann.

## Scope

- IN: Aktion je Prüfer in der Liste (US-2.15) mit Bestätigung; Protokolleintrag. OUT: Entzug von Managern (US-2.13); Manager aus der Prüferliste entfernen (nicht möglich).

## Gilt

`S-AUTH` (Recht: Mandant pflegen), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `ASSIGNMENT_NOT_FOUND`, Liste aktualisiert)

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung und Entzug:** Given ein Prüfer „bob“, When „Prüfer entziehen“ bei „bob“ ausgelöst und bestätigt wird (Dialog: „bob kann <Mandant> nicht mehr prüfen.“; Fokus zuerst auf „Abbrechen“, Escape bricht ab), Then fehlt „bob“ in der Liste (Zahl mit Bezugswort aktualisiert), der Fokus liegt auf der Auswahl „Benutzer“, der Mandant ist für „bob“ nicht mehr sichtbar (404 `CLIENT_NOT_FOUND`), keine zusätzliche Erfolgsmeldung.
- **AC2 – Manager (geändert 2026-12-07):** Given ein Manager in der Prüferliste mit ausdrücklichem Prüferrecht („Prüfer und Manager“), When das Prüferrecht entzogen wird, Then bleibt er Manager und hat sein Prüfrecht über die Rolle (er steht danach als „Manager“ in der Liste); Given ein Manager nur mit dem Prüfrecht über die Rolle („Manager“), Then gibt es dafür keine Aktion; über die Schnittstelle 409 `INSPECTOR_VIA_MANAGER`, nichts verändert (Protokoll `DENIED`).
- **AC3 – Mandantengrenze und Rolle (API-Ebene):** Given ein Manager von Mandant A, ein Prüfer, ein Administrator, When sie einen Prüfer in Mandant B entziehen wollen, Then 404 `CLIENT_NOT_FOUND` (identisch zu „nicht vorhanden“) für den Manager, 403 `FORBIDDEN` für Prüfer und Administrator.
- **AC4 – Protokoll:** Given ein Entzug, When er abgeschlossen ist, Then ein Eintrag (Rolle Prüfer, Entziehen, `SUCCESS`; `DENIED` mit `INSPECTOR_VIA_MANAGER`; `FAILED` bei Störung); bei `ASSIGNMENT_NOT_FOUND` keiner.
- **AC5 – Auswahl nach dem Entzug:** Given „bob“ wurde als Prüfer entzogen, When der Manager die Auswahl „Benutzer“ öffnet, Then steht „bob“ wieder zur Wahl (Auswahl im Kontext des Managers, US-2.15 AC7: nur Anmeldenamen, keine technischen Konten); fehlt dem Manager die Leserolle, gilt der Fehlerzustand aus US-2.15 AC9 statt einer leeren Auswahl, und der Entzug selbst bleibt davon unberührt (er braucht die Benutzerauswahl nicht).

## Prüfung

Ebenen nach `AGENTS.md`. Größe `klein`: ein Entwicklerauftrag, kein Review. T3 nur eine Methode in der vorhandenen Vertragsklasse (Entzug durch den Manager gegen die Bibliothek, neue Art: Manager entzieht); sonst T1/T2.

Backend Unit/Slice 222 Tests (1 begründeter Skip, voller Lauf ohne Docker), Frontend 327 Tests in 31 Dateien, Rauchtest 53/53 gegen frischen Stack. **Kein Review** (Größe `klein`, kein neues Recht, keine neue SQL-Art); keine Gegenprobe in diesem Auftrag (der Schutz „Rolle vor Suche“ ist durch den Rekorder-Test und das Muster von US-2.13/2.15 abgedeckt, nicht erneut als Gegenprobe gelaufen).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `InspectorAssignmentServiceTest.revokesOnlyAfterManagerCheckAndRecordsOutcomeExceptNotFound`; `InspectorHttpSliceTest.requiresManagerAndHidesForeignClientEquallyWithMissing` (DELETE eingeschlossen), `…authorizationAndCsrfPrecedeBodyParsing` (DELETE ohne/mit falschem Nachweis 403); `RouteInventoryTest` | ✔ |
| S-DOPPELKLICK, S-FEHLER-SERVER | T1 (Frontend) | `InspectorsPage.test › verhindert Doppelklick beim Entzug und besteht axe im Bestätigungsdialog`, `… hält den Dialog bei Teilausfall offen, lädt bei 404 neu und meldet 409` | ✔ |
| S-FOKUS-FEHLER, S-NICHT-MEHR-VORHANDEN | T1 (Frontend), T2, T4 | `InspectorsPage.test › zeigt bei bereits entzogenem Prüfer nur Schließen und meldet INSPECTOR_VIA_MANAGER`; `InspectorHttpSliceTest` (404 `ASSIGNMENT_NOT_FOUND`); Rauchtest | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe im Dialog (siehe oben); Rauchtest | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| AC1 | T1 (Frontend), T2, T4 | `InspectorsPage.test › bestätigt den Prüferentzug, bietet Escape und Abbruch an und fokussiert danach die Auswahl`; `InspectorHttpSliceTest` (204, danach fehlt der Eintrag); Rauchtest US-2.16 (echte Escape-Taste) | ✔ |
| AC2 | T2, T1 (Frontend) | `InspectorHttpSliceTest` (409 `INSPECTOR_VIA_MANAGER`); `InspectorsPage.test › zeigt Managerrolle als Text samt Hinweis ohne Entziehaktion …` | ✔ |
| AC3 | T2 | `InspectorHttpSliceTest.requiresManagerAndHidesForeignClientEquallyWithMissing` (fremd == fehlend, Prüfer und Administrator 403) | ✔ |
| AC4 | T1 | `InspectorAssignmentServiceTest.revokesOnlyAfterManagerCheckAndRecordsOutcomeExceptNotFound` (Rolle vor Suche, SUCCESS/DENIED/FAILED mit Aktion `REVOKE`, keiner bei NOT_FOUND) | ✔ |
| AC5 | T3, T2, T1 (Frontend), T4 | `LibraryClientAssignmentInMemoryContractTest.managerRevokesExplicitInspectorRoleWithoutReaderAndCannotRevokeManagerRole` (Entzug, zweites Mal `UNCHANGED`, Manager nicht entziehbar, ohne Leserolle); `InspectorHttpSliceTest` (Entzug trotz 503 bei Kandidaten, Kandidat danach wieder da); `InspectorsPage.test › bietet bei nicht verfügbarer Auswahl weiter den Prüferentzug an`; Rauchtest | ✔ |
## Annahmen und offene Fragen

- Annahme: Prüfungen gibt es in E2 noch nicht; ab E4 muss der Dialogtext die Folge für bestehende Prüfungen nennen (dann ergänzen).
- Entscheidung Auftraggeber 2026-12-06 (K13): Benutzerauswahl über die Leserolle des Managers (US-2.8 entfallen).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | schlank, Muster US-2.12/2.13 |
| Draft (geändert) | 2026-12-06 | K13: Auswahl im Managerkontext (AC5) |
| In Progress (**Beginn**) | 2026-12-07 08:36 | Prüftabelle auf Ebenen (R2) |
| Done (**Commit**) | siehe git log | kein Review (klein); Unterbrechung 08:37 bis 19:38 durch Verbindungsabbruch zur Modell-API |
| Geändert | 2026-12-07 23:05 | Anforderungsänderung des Auftraggebers: Manager sind ausdrücklich als Prüfer zuordenbar und entziehbar (AC geändert, Design E12 ersetzt); Backend, Frontend, Rauchtest angepasst, Rauchtest 71/71 |

## Messung

| Zeit bis Commit | Zeilen | Eigene AC | Standardkriterien | Übergaben | Mängel im Browser |
|---|---|---|---|---|---|
| Entwickleraufwand ca. 10 min (Restauftrag 19:39 bis 19:49) plus der abgebrochene Erstauftrag (Dauer unbekannt, Bericht fehlt); Laufzahlen Restauftrag: Maven 1 (Suite mit Server), npm 2, Rauchtest 1 | ca. 60 | 5 | 8 | 2 (Erstauftrag abgebrochen, Restauftrag) | 0 Anwendungsmängel; 1 Implementierungsfehler im Frontend durch Unit-Test gefunden (Combobox-Popup blieb nach Fokus-Reset geschlossen) |

## Backlog

- Der Rauchtest meldet beim Aufräumen „Nicht gefunden: Benutzer löschen“ (bereits gelöschter Testbenutzer); der Lauf bleibt grün, die Aufräumlogik gehört bereinigt.
