# US-2.10: Vergabe-Protokoll (Zuordnung, Entzug, Ablehnung)

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – die Bibliothek protokolliert keine Verweigerungen; die fachliche Nachvollziehbarkeit von Manager- und Prüferzuordnung braucht ein eigenes Protokoll.
- **Abhängigkeiten:** US-2.7
- **Größe:** klein (Backend)
- **Parallelisierbar mit:** US-2.9 (Migration `V5__assignment_log` fest vergeben, keine Fremdschlüssel auf `client`)

## Story

Als Administrator möchte ich, dass jede Zuordnung, jeder Entzug und jede abgelehnte Vergabe von Manager und Prüfer in einem Protokoll festgehalten wird, damit später nachvollziehbar ist, wer wem wann welche Rolle an welchem Mandanten gegeben, genommen oder nicht vergeben durfte.

## Scope

- IN: Protokoll-Schnittstelle der Anwendung zum Einfügen, Tabelle `assignment_log` mit Migration `V5`, Verhalten bei Erfolg, Ablehnung durch Anwendungsregeln, Fehler.
- OUT: Einsicht/Oberfläche (später), Aufbewahrungsfrist-Automatik, Aufruf aus den Zuordnungs-Stories (je eigenes Kriterium in US-2.12, 2.13, 2.15, 2.16), Protokoll der Bibliothek.

## Gilt

`S-AUTH` (Abweichung: keine Route, siehe AC3)

## Eigene Akzeptanzkriterien

- **AC1 – Eintrag je Ereignis:** Given eine Zuordnung oder ein Entzug von Manager oder Prüfer, When sie gelingen, durch eine Anwendungsregel abgelehnt werden (z. B. `ADMINISTRATOR_CANNOT_MANAGE`, `INSPECTOR_VIA_MANAGER`) oder fehlschlagen, Then entsteht genau ein Eintrag mit Zeitpunkt, handelndem Anmeldenamen, Mandantenname, Zielbenutzer (Anmeldename), Rolle, Aktion, Ergebnis (Erfolg, abgelehnt, fehlgeschlagen) und bei Nicht-Erfolg dem Fehlercode (höchstens 64 Zeichen).
- **AC2 – Schnappschuss:** Given ein Eintrag, When der Mandant umbenannt oder gelöscht oder der Benutzer gelöscht wird, Then bleibt der Eintrag unverändert mit den damaligen Namen erhalten; es gibt keine Fremdschlüssel; die Mandantenkennung darf fehlen, wenn der Mandant nicht ermittelbar war.
- **AC3 – Nur Einfügen, keine Einsicht:** Given die Anwendung, When Routen und Schnittstelle geprüft werden, Then gibt es weder Ändern noch Löschen und keine Route, die Einträge ausliefert (auch nicht für Administrator oder Manager).
- **AC4 – Keine Geheimnisse:** Given ein Eintrag, When Spalten und Logausgabe geprüft werden, Then enthält er kein Passwort, kein Token, keine Sitzung und nur Fachwerte der Tabelle.
- **AC5 – Protokollfehler:** Given das Schreiben des Eintrags scheitert, When die Zuordnung lief, Then wird der Fehler im Betriebslog gemeldet und ändert das Ergebnis der Zuordnung nicht (Annahme, siehe unten).
- **AC6 – Migration:** Given `V5__assignment_log`, When sie läuft, Then erzwingen `CHECK`-Regeln die Werte von Rolle (`MANAGER`, `INSPECTOR`), Aktion (`ASSIGN`, `REVOKE`) und Ergebnis (`SUCCESS`, `DENIED`, `FAILED`); der Index `(client_id, occurred_at)` besteht; `MigrationRulesTest` bleibt grün.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | `RouteInventoryIT.noRouteDeliversAssignmentLog` (alle tatsächlich registrierten Routen, kein Zugriff auf Protokoll) | grün |
| AC1 | `AssignmentLogServiceTest.recordsSuccessDeniedAndFailedWithAllFields` | grün |
| AC2 | `AssignmentLogRepositoryIT.entrySurvivesClientAndUserDeletion` | grün |
| AC3 | `ArchitectureTest` (Port nur Einfügen); `RouteInventoryIT.noRouteDeliversAssignmentLog` | grün |
| AC4 | `AssignmentLogServiceTest.entryHoldsNoSecrets`; `AssignmentLogRepositoryIT.storesOnlyDocumentedColumns` | grün |
| AC5 | `AssignmentLogServiceTest.writeFailureIsLoggedAndDoesNotChangeOutcome` (Gegenprobe Fehlerbehandlung entfernt: rot) | grün |
| AC6 | `AssignmentLogRepositoryIT.rejectsUnknownRoleActionOutcome` (SQLSTATE `23514`; Gegenprobe Check entfernt: rot); `MigrationRulesTest`; `FlywayMigrationsIT` | grün |

Backend gesamt: 188 Tests, 0 Fehler, 1 begründeter Skip (mit Docker).

## Annahmen und offene Fragen

- Annahme zu AC5: Das Protokoll ist Nachvollziehbarkeit, keine Voraussetzung der Vergabe (best effort). Frage an Auftraggeber und `@architect`: Soll ein Protokollfehler die Zuordnung stattdessen verhindern (strenger, aber ein Ausfall sperrt die Vergabe)?
- Datenschutz: Das Protokoll enthält Anmeldenamen; Löschkonzept ist nicht Teil von E2.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:30 | Aus Entscheidung 3 der Zusammenfassung und `design.md` Abschnitt 2.2 |
| In Arbeit | 2026-12-06 20:50 | Beginn Backend-Auftrag |
| Done | siehe `git log` | Kein Review (kein Sicherheitsvertrag, nur Einfügen ohne Route); Gegenproben vom Entwickler ausgeführt |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | ca. 25 Minuten (Beginn 20:50, Commit siehe Etappenprotokoll) |
| Zeilen der Story-Datei | ca. 70 |
| Eigene AC | 6 |
| Standardkriterien | 1 |
| Agentenübergaben | 1 |
| Im Browser gefundene Mängel | n. p. (Backend) |
