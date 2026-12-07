# US-2.13: Manager entziehen

- **Status:** In Progress | **Etappe:** E2 Mandanten und Schema | **Größe:** klein (Backend und Frontend)
- **Priorität:** Must – ohne Entzug bleibt eine falsche Zuordnung bestehen. **Abhängigkeiten:** US-2.12 (setzt Leserolle aus US-2.7 voraus)
- **Parallelisierbar mit:** US-2.14 (Konfliktstellen: Sprachdatei, Routen)

## Story

Als Administrator möchte ich einem Benutzer die Manager-Rolle für einen Mandanten entziehen, damit er dessen Fachdaten nicht mehr pflegen kann.

## Scope

- IN: Aktion je Eintrag der Manager-Liste (US-2.12) mit Bestätigung; **Mitentzug der Leserolle „User Directory Reader“, wenn es die letzte Manager-Berechtigung des Benutzers war**; Verhalten bei Teilausfall; Protokolleintrag. OUT: Prüfer (US-2.16); Löschen des Mandanten (US-2.29).

## Gilt

`S-AUTH` (nur Administrator), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `ASSIGNMENT_NOT_FOUND`, Liste wird aktualisiert)

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given die Manager-Liste, When „Manager entziehen“ bei „anna“ ausgelöst wird (Name der Schaltfläche nennt „anna“), Then fragt ein Dialog „anna verliert den Zugriff auf die Fachdaten von <Mandant>. Zugeordnete Prüfer bleiben bestehen.“; Fokus zuerst auf „Abbrechen“, Escape bricht ab, die Liste bleibt unverändert.
- **AC2 – Entzug:** Given die Bestätigung, When „Manager entziehen“ bestätigt wird, Then ist „anna“ nicht mehr Manager, fehlt in der Liste (Zahl mit Bezugswort aktualisiert), der Fokus liegt auf der Auswahl „Benutzer“, der Mandant ist für „anna“ nicht mehr sichtbar (404 `CLIENT_NOT_FOUND`), eine Meldung erscheint nicht; „anna“ steht wieder in der Auswahl.
- **AC3 – Letzter Manager:** Given nur ein Manager, When er entzogen wird, Then gelingt es und der Leerzustand aus US-2.12 erscheint.
- **AC4 – Nur Administrator (API-Ebene):** Given ein Manager (auch des eigenen Mandanten) oder Prüfer, When er einen Manager entziehen will, Then 403 `FORBIDDEN`, nichts verändert.
- **AC5 – Protokoll:** Given ein Entzug, When er abgeschlossen ist, Then steht ein Eintrag (Rolle Manager, Entziehen, `SUCCESS`); bei Störung (auch AC7) `FAILED`; bei `ASSIGNMENT_NOT_FOUND` keiner.
- **AC6 – Leserolle bei letzter Manager-Berechtigung:** Given „anna“ ist nur Manager von Mandant A, When sie dort entzogen wird, Then verliert sie auch die Leserolle (gezählt wird über alle Mandate, auf denen sie Manager ist; Prüfer-Zuordnungen zählen nicht) und kann keine Benutzer mehr abfragen; Given „anna“ ist zusätzlich Manager von Mandant B, When sie bei A entzogen wird, Then behält sie die Leserolle und ihre Auswahl für B funktioniert weiter. Die Leserolle erscheint dabei nirgends in den Dialog- oder Listentexten.
- **AC7 – Teilausfall:** Given die Reihenfolge „erst Manager-Berechtigung entziehen, dann Leserolle“, When die Berechtigung entzogen ist und der Entzug der Leserolle scheitert, Then bleibt der Dialog offen mit der allgemeinen Fehlermeldung („Der Entzug konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.“, 503), „anna“ hat den Mandanten bereits nicht mehr (Zugriff fail-closed); When der Entzug im Dialog wiederholt wird, Then gilt die bereits entzogene Berechtigung nicht als Fehler (kein `ASSIGNMENT_NOT_FOUND`), die Leserolle wird entzogen bzw. bei weiterem Mandat belassen, und die Liste ist aktualisiert; schließt der Nutzer den Dialog ohne Wiederholung, bleibt höchstens die Leserolle ohne Manager-Berechtigung zurück (liest nur Anmeldenamen) und die nächste Zuordnung oder der nächste Entzug des Benutzers stellt den Sollzustand wieder her.

## Prüfung

Ebenen nach `AGENTS.md`: Fachverhalt und HTTP auf T1/T2; T3 nur, was die Bibliothek belegt (bereits in US-2.12 gebaut: `revokeManager`, Zählung 2→1→0, Teilausfall beim Entziehen, `LibraryClientAssignment*ContractTest`); hier **keine neue IT-Klasse** und keine neue SQL-Art. Rauchtest: Abschnitt im Skript, Lauf einmal je Welle.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `ManagerAssignmentServiceTest` (Rekorder: Administrator vor Mandantensuche, auch beim Entzug); `ManagerHttpSliceTest` (DELETE: 401 anonym, 403 Nicht-Administrator vor Suche, CSRF fehlt/falsch 403, Routenzeile in `RouteInventoryTest`) | |
| S-DOPPELKLICK, S-FEHLER-SERVER | T1 (Frontend) | `ManagersPage.test › Entzug: eine Anfrage; 503 hält den Dialog offen` | |
| S-FOKUS-FEHLER, S-NICHT-MEHR-VORHANDEN | T1 (Frontend), T2 | `ManagersPage.test › Fokus im Dialog; bereits entzogen mit aktualisierter Liste`; `ManagerHttpSliceTest` (404 `ASSIGNMENT_NOT_FOUND`) | |
| S-I18N, S-A11Y, S-SITZUNGSABLAUF | T1 (Frontend), T4 | `i18n.test`; `ManagersPage.test › Dialog besteht axe`; Rauchtest 320 px | |
| AC1, AC2 | T1 (Frontend), T2, T4 | `ManagersPage.test › Bestätigung benennt Benutzer und Folge`; `ManagerHttpSliceTest` (204, danach fehlt der Eintrag); Rauchtest Entzug | |
| AC3 | T2 | `ManagerHttpSliceTest` (letzter Manager entziehbar) | |
| AC4 | T2 | `ManagerHttpSliceTest` (Nicht-Administrator 403, nichts verändert) | |
| AC5 | T1 | `ManagerAssignmentServiceTest` (Protokollmatrix: `SUCCESS` je Entzug, `FAILED` bei Teilausfall, keiner bei `ASSIGNMENT_NOT_FOUND`) | |
| AC6 | T3 (vorhanden), T1 | `LibraryClientAssignmentContractTest.readerRoleCountAcrossClientsIsReconciled` (beide Stores, aus US-2.12); `ManagerAssignmentServiceTest` (Dienst ruft Entzug auf, Antwort ohne Rollen) | |
| AC7 | T3 (vorhanden), T1, T1 (Frontend) | `LibraryClientAssignmentContractTest.partialReaderGrantAndRevokeFailuresAreHealedByRetry` (aus US-2.12); `ManagerAssignmentServiceTest` (Wiederholung = 204 statt 404); `ManagersPage.test › Teilausfall hält Dialog offen, Wiederholung gelingt` | |
## Annahmen und offene Fragen

- Annahme: Vom Manager zugeordnete Prüfer bleiben bestehen. Ist „anna“ zugleich ausdrücklich Prüfer, bleibt sie es (Anzeige dann „Prüfer“, US-2.15); Frage `@architect`: bildet die Bibliothek das ab?
- Frage `@architect`: Zählung „letzte Manager-Berechtigung“ über die Mandate des Benutzers (zielbezogene Abfrage der Bibliothek); Verhalten im Wettlauf mit einer gleichzeitigen Zuordnung desselben Benutzers (Rolle darf nicht entzogen werden, wenn gleichzeitig ein neues Mandat entsteht; Wiederanlauf aus US-2.12 AC12 heilt).
- Entscheidung Auftraggeber 2026-12-06 (K13): Leserolle statt US-2.8.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | schlank, Muster US-2.12 |
| Draft (geändert) | 2026-12-06 | K13: Leserolle mitentziehen (AC6, AC7) |
| In Progress (**Beginn**) | 2026-12-07 01:52 | Prüftabelle auf Ebenen T1 bis T3 (R2) |

## Messung

| Zeit bis Commit | Zeilen | Eigene AC | Standardkriterien | Übergaben | Mängel im Browser |
|---|---|---|---|---|---|
| – | – | – | – | – | – |
