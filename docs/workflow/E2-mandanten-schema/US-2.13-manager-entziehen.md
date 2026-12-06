# US-2.13: Manager entziehen

- **Status:** Draft | **Etappe:** E2 Mandanten und Schema | **Größe:** klein (Backend und Frontend)
- **Priorität:** Must – ohne Entzug bleibt eine falsche Zuordnung bestehen. **Abhängigkeiten:** US-2.12
- **Parallelisierbar mit:** US-2.14 (Konfliktstellen: Sprachdatei, Routen)

## Story

Als Administrator möchte ich einem Benutzer die Manager-Rolle für einen Mandanten entziehen, damit er dessen Fachdaten nicht mehr pflegen kann.

## Scope

- IN: Aktion je Eintrag der Manager-Liste (US-2.12) mit Bestätigung; Protokolleintrag. OUT: Prüfer (US-2.16); Löschen des Mandanten (US-2.29).

## Gilt

`S-AUTH` (nur Administrator), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `ASSIGNMENT_NOT_FOUND`, Liste wird aktualisiert)

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given die Manager-Liste, When „Manager entziehen“ bei „anna“ ausgelöst wird (Name der Schaltfläche nennt „anna“), Then fragt ein Dialog „anna verliert den Zugriff auf die Fachdaten von <Mandant>. Zugeordnete Prüfer bleiben bestehen.“; Fokus zuerst auf „Abbrechen“, Escape bricht ab, die Liste bleibt unverändert.
- **AC2 – Entzug:** Given die Bestätigung, When „Manager entziehen“ bestätigt wird, Then ist „anna“ nicht mehr Manager, fehlt in der Liste (Zahl mit Bezugswort aktualisiert), der Fokus liegt auf der Auswahl „Benutzer“, der Mandant ist für „anna“ nicht mehr sichtbar (404 `CLIENT_NOT_FOUND`), eine Meldung erscheint nicht; „anna“ steht wieder in der Auswahl.
- **AC3 – Letzter Manager:** Given nur ein Manager, When er entzogen wird, Then gelingt es und der Leerzustand aus US-2.12 erscheint.
- **AC4 – Nur Administrator (API-Ebene):** Given ein Manager (auch des eigenen Mandanten) oder Prüfer, When er einen Manager entziehen will, Then 403 `FORBIDDEN`, nichts verändert.
- **AC5 – Protokoll:** Given ein Entzug, When er abgeschlossen ist, Then steht ein Eintrag (Rolle Manager, Entziehen, `SUCCESS`); bei Störung `FAILED`; bei `ASSIGNMENT_NOT_FOUND` keiner.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF | `ManagerAssignmentApiIT.revokeRefusedForAnonymousNonAdministratorAndWithoutProof` | |
| S-DOPPELKLICK, S-FEHLER-SERVER | `ManagersPage.test › Entzug: eine Anfrage; 503 hält den Dialog offen` | |
| S-FOKUS-FEHLER, S-NICHT-MEHR-VORHANDEN | `ManagersPage.test › Fokus im Dialog; bereits entzogen mit aktualisierter Liste`; Rauchtest: Entzug in zwei Browserkontexten | |
| S-I18N, S-A11Y, S-SITZUNGSABLAUF | `i18n.test`; `ManagersPage.test › Dialog besteht axe`; Rauchtest: 320 px, widerrufene Sitzung | |
| AC1, AC2 | `ManagersPage.test › Bestätigung benennt Benutzer und Folge`; `ManagerAssignmentApiIT.revokedManagerLosesClientAccess`; Rauchtest: Entzug | |
| AC3 | `ManagerAssignmentApiIT.lastManagerCanBeRevoked` | |
| AC4 | `ManagerAssignmentApiIT.managerCannotRevokeManager` | |
| AC5 | `AssignmentLogIT.recordsRevoke` | |

## Annahmen und offene Fragen

- Annahme: Vom Manager zugeordnete Prüfer bleiben bestehen. Ist „anna“ zugleich ausdrücklich Prüfer, bleibt sie es (Anzeige dann „Prüfer“, US-2.15); Frage `@architect`: bildet die Bibliothek das ab?

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | schlank, Muster US-2.12 |

## Messung

| Zeit bis Commit | Zeilen | Eigene AC | Standardkriterien | Übergaben | Mängel im Browser |
|---|---|---|---|---|---|
| – | – | – | – | – | – |
