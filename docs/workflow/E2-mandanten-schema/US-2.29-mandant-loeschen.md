# US-2.29: Mandant löschen (nur wenn leer, Zuordnungen werden aufgeräumt)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Fehlanlagen und Testmandanten müssen verschwinden können, ohne Fachdaten zu gefährden.
- **Abhängigkeiten:** US-2.13, US-2.16 (Entziehen), US-2.27, US-2.28 (Muster Blockade)
- **Größe:** klein (Backend und Frontend in einem Auftrag)
- **Parallelisierbar mit:** keine (Welle 13)

## Story

Als Administrator möchte ich einen leeren Mandanten löschen, damit nicht mehr benötigte Mandanten samt ihrer Manager- und Prüfer-Zuordnungen aus dem System verschwinden, ohne dass Fachdaten verloren gehen.

## Scope

- IN: Aktion „Mandant löschen“ in der Mandantenansicht des Administrators (US-2.9), abgesetzt von Umbenennen und Manager-Zuordnung; Bestätigung; Blockade `CLIENT_NOT_EMPTY`; Aufräumen der Zuordnungen; Verhalten bei Teilausfall.
- OUT: Mandant mit Inhalten löschen; Löschen von Benutzern (bleiben bestehen); Einsicht in das Zuordnungsprotokoll.

## Gilt

`S-AUTH` (Recht „Mandanten verwalten“ nur Administrator; Manager und Prüfer 403 `FORBIDDEN`), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`CLIENT_NOT_FOUND`: „Dieser Mandant existiert nicht mehr.“ mit Rückweg), `S-LOESCHEN-REFERENZ` (Code `CLIENT_NOT_EMPTY`, Dialog wie US-2.25 AC5/AC7/AC8; Abweichung in AC3). Dialogverhalten wie US-2.25 AC3.

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given ein leerer Mandant „Klinik Nord“ mit Manager „anna“, When „Mandant löschen“ betätigt wird, Then erscheint „Mandant ‚Klinik Nord‘ löschen?“ mit „Der Mandant wird endgültig entfernt. Seine zugeordneten Manager und Prüfer verlieren den Zugriff. Das lässt sich nicht rückgängig machen.“, Aktionen „Mandant löschen“ und „Abbrechen“.
- **AC2 – Löschen und Aufräumen:** Given die Bestätigung, When „Mandant löschen“ betätigt wird, Then genau eine Anfrage, Wechsel zur Liste „Mandanten (n)“ ohne den Eintrag, Fokus auf deren `h1`, keine Erfolgsmeldung; „anna“ besteht als Benutzer weiter, sieht den Mandanten aber nicht mehr unter „Meine Mandanten“; ein Direktaufruf der alten Adresse ergibt „Dieser Mandant existiert nicht mehr.“; der Name ist wieder vergebbar, ein neuer Mandant gleichen Namens hat weder Manager noch Prüfer; das Zuordnungsprotokoll bleibt erhalten.
- **AC3 – Nur wenn leer:** Given der Mandant hat 2 Kategorien, 1 Prüfmerkmaltyp, 5 Prüfobjekte, When bestätigt wird, Then 409 `CLIENT_NOT_EMPTY`; nichts wird verändert (Manager und Prüfer behalten ihren Zugriff); der Dialog bleibt offen mit „Der Mandant kann nicht gelöscht werden, weil er noch Inhalte hat: 2 Kategorien, 1 Prüfmerkmaltyp, 5 Prüfobjekte. Ein Manager des Mandanten muss sie zuerst löschen.“ und Fokus auf der Hauptaktion. **Abweichung von US-2.25:** nur Anzahlen je Art, keine Namen, weil der Administrator keine Schema-Daten sieht; nach dem Leeren gelingt die Wiederholung.
- **AC4 – Zuordnungen blockieren nicht:** Given ein leerer Mandant mit Managern und Prüfern, Then ist er löschbar; der Administrator sperrt sich nicht aus.
- **AC5 – Reihenfolge und Fehler vor der Wirkung:** Given das Löschen, Then wird zuerst die Registrierung des gesicherten Objekts samt seiner Zuordnungen aufgehoben und danach Zeile und Prüfschema des Mandanten gelöscht. Schlägt der erste Schritt fehl, ist nichts verändert (S-FEHLER-SERVER).
- **AC6 – Teilausfall:** Given die Registrierung ist aufgehoben, das Löschen der Zeile scheitert, Then zeigt die Oberfläche die allgemeine Fehlermeldung, der Mandant bleibt in der Liste (ohne Zuordnungen, fail-closed), erneutes Löschen gelingt, und alternativ stellt die Manager-Zuordnung (US-2.12) ihn wieder her.
- **AC7 – Wettlauf:** Given ein Manager legt zwischen Prüfung und Löschen eine Kategorie an, Then verhindert die Datenbank das Löschen der Zeile (`23503`) mit `CLIENT_NOT_EMPTY`; der Zustand entspricht AC6 (Zugriff entzogen, Mandant bleibt) und ist durch erneutes Zuordnen heilbar.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF | `ClientApiIT.deletionIsAdministratorOnlyAndNeedsCsrf` (anonym 401, Manager/Prüfer 403, ohne CSRF 403) | |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | `ClientPage.test.tsx › Doppelklick genau eine Anfrage`, `› sichere Meldung, Fokus auf Hauptaktion`; Rauchtest: „Mandant löschen: Doppelklick, Fokus nach Blockade“ | |
| S-I18N, S-A11Y, S-FOKUS-SEITENWECHSEL, S-SITZUNGSABLAUF | `i18n.test.ts`; `ClientPage.test.tsx › Dialog besteht axe`, `› Rückkehr fokussiert h1`; `AuthProvider.test.tsx` | |
| S-NICHT-MEHR-VORHANDEN | `ClientApiIT.deletionOfMissingClientReturns404`; `ClientPage.test.tsx › 404 im offenen Dialog` | |
| S-LOESCHEN-REFERENZ, AC3 | `ClientApiIT.deletionBlockedByContentReportsCountsOnlyAndChangesNothing`; `ClientPage.test.tsx › hält den Dialog bei CLIENT_NOT_EMPTY offen und nennt Anzahlen`; Rauchtest: „Mandant löschen: blockiert“ | |
| AC1, AC2 | `ClientPage.test.tsx › Dialog nennt Mandant und Folge`; `ClientApiIT.deletionRemovesAssignmentsAndKeepsUsersAndLog`; Rauchtest: „Mandant löschen“ | |
| AC4, AC5 | `ClientServiceTest.deletesEmptyClientUnregisteringFirst`, `failureOfUnregisterChangesNothing` | |
| AC6, AC7 | `ClientServiceTest.partialFailureLeavesClientWithoutAssignmentsAndAllowsRetry`; `ClientRepositoryIT.restrictViolationMapsToNotEmpty` | |

## Annahmen und offene Fragen

- Widerspruch zu Design Abschnitt 4 (`references` mit Namen für alle `*_IN_USE`/`CLIENT_NOT_EMPTY`): Der Administrator hat kein Fachrecht, Namen von Schema-Objekten würden ihm Daten zeigen; gefordert sind nur Anzahlen je Art. Entscheidung `@architect`.
- Frage `@architect`: Ist die Aufhebung der Registrierung bei wiederholtem Löschen idempotent? Bei Wettlauf (AC7) verliert der Mandant seine Zuordnungen, bleibt aber bestehen; Alternative: erst prüfen und Zeile löschen, dann Registrierung aufheben (anderes Waisenrisiko).
- Annahme: Aufräumen schreibt keine Protokollzeilen (Mandant gelöscht, Schnappschuss bleibt); keine Namenseingabe zur Bestätigung (nur leere Mandanten, Schaden begrenzt).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt und Design Abschnitt 2.3 (Reihenfolge, Teilausfall) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
