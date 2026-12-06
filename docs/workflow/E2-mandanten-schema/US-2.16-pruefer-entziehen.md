# US-2.16: Prüfer entziehen

- **Status:** Draft | **Etappe:** E2 Mandanten und Schema | **Größe:** klein (Backend und Frontend)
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
- **AC2 – Manager nicht entziehbar:** Given ein Manager in der Prüferliste, When man ihn entziehen will, Then gibt es dafür keine Aktion („Prüfrecht über die Rolle Manager“); über die Schnittstelle 409 `INSPECTOR_VIA_MANAGER`, nichts verändert.
- **AC3 – Mandantengrenze und Rolle (API-Ebene):** Given ein Manager von Mandant A, ein Prüfer, ein Administrator, When sie einen Prüfer in Mandant B entziehen wollen, Then 404 `CLIENT_NOT_FOUND` (identisch zu „nicht vorhanden“) für den Manager, 403 `FORBIDDEN` für Prüfer und Administrator.
- **AC4 – Protokoll:** Given ein Entzug, When er abgeschlossen ist, Then ein Eintrag (Rolle Prüfer, Entziehen, `SUCCESS`; `DENIED` mit `INSPECTOR_VIA_MANAGER`; `FAILED` bei Störung); bei `ASSIGNMENT_NOT_FOUND` keiner.
- **AC5 – Auswahl nach dem Entzug:** Given „bob“ wurde als Prüfer entzogen, When der Manager die Auswahl „Benutzer“ öffnet, Then steht „bob“ wieder zur Wahl (Auswahl im Kontext des Managers, US-2.15 AC7: nur Anmeldenamen, keine technischen Konten); fehlt dem Manager die Leserolle, gilt der Fehlerzustand aus US-2.15 AC9 statt einer leeren Auswahl, und der Entzug selbst bleibt davon unberührt (er braucht die Benutzerauswahl nicht).

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF | `InspectorAssignmentApiIT.revokeRefusedForAnonymousInspectorAndWithoutProof` | |
| S-DOPPELKLICK, S-FEHLER-SERVER | `InspectorsPage.test › Entzug: eine Anfrage; 503 hält den Dialog offen` | |
| S-FOKUS-FEHLER, S-NICHT-MEHR-VORHANDEN | `InspectorsPage.test › Fokus im Dialog; bereits entzogen`; Rauchtest: Entzug in zwei Browserkontexten | |
| S-I18N, S-A11Y, S-SITZUNGSABLAUF | `i18n.test`; `InspectorsPage.test › Dialog besteht axe`; Rauchtest: 320 px, widerrufene Sitzung | |
| AC1 | `InspectorsPage.test › Bestätigung benennt Prüfer und Folge`; `InspectorAssignmentApiIT.revokedInspectorLosesClientAccess`; Rauchtest: Entzug | |
| AC2 | `InspectorAssignmentApiIT.managerCannotBeRevokedAsInspector`; `InspectorsPage.test › kein Entziehen bei Manager` | |
| AC3 | `InspectorAssignmentApiIT.revokeInForeignClientLooksNonexistent` | |
| AC4 | `AssignmentLogIT.recordsInspectorRevoke` | |
| AC5 | `InspectorAssignmentApiIT.revokedInspectorIsOfferedAgainWithoutTechnicalAccounts`, `…revokeWorksWithoutReaderRole`; `InspectorsPage.test › nach Entzug wieder in der Auswahl` | |

## Annahmen und offene Fragen

- Annahme: Prüfungen gibt es in E2 noch nicht; ab E4 muss der Dialogtext die Folge für bestehende Prüfungen nennen (dann ergänzen).
- Entscheidung Auftraggeber 2026-12-06 (K13): Benutzerauswahl über die Leserolle des Managers (US-2.8 entfallen).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | schlank, Muster US-2.12/2.13 |
| Draft (geändert) | 2026-12-06 | K13: Auswahl im Managerkontext (AC5) |

## Messung

| Zeit bis Commit | Zeilen | Eigene AC | Standardkriterien | Übergaben | Mängel im Browser |
|---|---|---|---|---|---|
| – | – | – | – | – | – |
