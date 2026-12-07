# US-2.13: Manager entziehen

- **Status:** Done | **Etappe:** E2 Mandanten und Schema | **Größe:** klein (Backend und Frontend)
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

Backend Unit/Slice 208 Tests, voller Lauf mit Docker 258 Tests (1 begründeter Skip) vor den Review-Handgriffen, danach `AuthApiIT`, `UserApiIT`, `ClientApiIT` einzeln grün; Frontend 303 Tests in 30 Dateien; Rauchtest 47/47 (Abschnitt „US-2.13“) gegen frischen Stack. **Keine neue IT-Klasse und kein neuer IT** (die Bibliothekslogik des Entzugs belegt der Vertragstest aus US-2.12).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `ManagerAssignmentServiceTest.revokeChecksRightsFirstLogsSuccessAndAllowsFinalManagerAndRetryAfterPartialFailure` (Rolle vor allem); `ManagerHttpSliceTest.allRoutesRequireSessionAndNonAdministratorsAreRejectedBeforeClientLookupOrBodyParsing`, `…passwordChangeAndCsrfAreEnforced` (DELETE eingeschlossen); `RouteInventoryTest` | ✔ |
| S-DOPPELKLICK, S-FEHLER-SERVER | T1 (Frontend) | `ManagersPage.test › hält bei Teilausfall den Dialog offen und erlaubt die erfolgreiche Wiederholung` (eine Anfrage je Bestätigung über `useSubmit`) | ✔ |
| S-FOKUS-FEHLER, S-NICHT-MEHR-VORHANDEN | T1 (Frontend), T2, T4 | `ManagersPage.test › aktualisiert bei ASSIGNMENT_NOT_FOUND und zeigt die Meldung im offenen Dialog`; `ManagerHttpSliceTest` (404 `ASSIGNMENT_NOT_FOUND` bzw. `CLIENT_NOT_FOUND` bei unbekanntem Mandanten); Rauchtest | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; `ManagersPage.test › besteht axe im offenen Entzugsdialog`; Rauchtest | ✔ |
| S-SITZUNGSABLAUF | – | zentral (`api/client`) | n. p. (zentral) |
| AC1, AC2 | T1 (Frontend), T2, T4 | `ManagersPage.test › bestätigt den Entzug mit Name und Folge, startet sicher, erlaubt Escape und belässt die Liste`, `… entzieht den letzten Manager, aktualisiert Zählung und Auswahl und setzt den Fokus zurück`; `ManagerHttpSliceTest` (204, danach fehlt der Eintrag); Rauchtest „Entzug abbrechen“, „Entzug bestätigen“ (Escape, Fokus auf Auswahl, `1 Manager`) | ✔ |
| AC3 | T1 (Frontend) | `ManagersPage.test › entzieht den letzten Manager, …` (Leerzustand) | ✔ |
| AC4 | T2 | `ManagerHttpSliceTest.allRoutesRequireSessionAndNonAdministratorsAreRejectedBeforeClientLookupOrBodyParsing` | ✔ |
| AC5 | T1 | `ManagerAssignmentServiceTest.revokeChecksRightsFirstLogsSuccessAndAllowsFinalManagerAndRetryAfterPartialFailure` (SUCCESS, FAILED, keiner bei NOT_FOUND), `…revokeAccessDeniedIsLoggedAsForbiddenDenial` | ✔ |
| AC6 | T3 (aus US-2.12) | `LibraryClientAssignmentContractTest.readerRoleCountAcrossClientsIsReconciled` (beide Stores) | ✔ |
| AC7 | T3 (aus US-2.12), T1, T1 (Frontend) | `LibraryClientAssignmentContractTest.partialReaderGrantAndRevokeFailuresAreHealedByRetry`; `ManagerAssignmentServiceTest.revokeChecksRightsFirstLogsSuccessAndAllowsFinalManagerAndRetryAfterPartialFailure` (Wiederholung 204); `ManagersPage.test › hält bei Teilausfall den Dialog offen …` | ✔ |
## Annahmen und offene Fragen

- Annahme: Vom Manager zugeordnete Prüfer bleiben bestehen. Ist „anna“ zugleich ausdrücklich Prüfer, bleibt sie es (Anzeige dann „Prüfer“, US-2.15); Frage `@architect`: bildet die Bibliothek das ab?
- Frage `@architect`: Zählung „letzte Manager-Berechtigung“ über die Mandate des Benutzers (zielbezogene Abfrage der Bibliothek); Verhalten im Wettlauf mit einer gleichzeitigen Zuordnung desselben Benutzers (Rolle darf nicht entzogen werden, wenn gleichzeitig ein neues Mandat entsteht; Wiederanlauf aus US-2.12 AC12 heilt).
- Entscheidung Auftraggeber 2026-12-06 (K13): Leserolle statt US-2.8.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | schlank, Muster US-2.12 |
| Draft (geändert) | 2026-12-06 | K13: Leserolle mitentziehen (AC6, AC7) |
| In Progress (**Beginn**) | 2026-12-07 01:52 | Prüftabelle auf Ebenen (R2) |
| Done (**Commit**) | siehe git log | gemeinsamer Commit mit US-2.14 (gemeinsame Dateien: Panel, Routen, Sprachdatei, HttpServer) |

## Messung

| Zeit bis Commit | Zeilen | Eigene AC | Standardkriterien | Übergaben | Mängel im Browser |
|---|---|---|---|---|---|
| Entwickleraufwand 8:39 min (ein Auftrag Backend und Frontend, 02:00 bis 02:09); bis Commit zusammen mit US-2.14 siehe Etappenprotokoll | ca. 85 | 7 | 9 | 1 Entwickler-Auftrag plus Review-Handgriffe (Review gemeinsam mit US-2.14) | 0 Anwendungsmängel; 2 Skriptfehler (Wartebedingung Pfad statt Element, Booleschwert) |

## Review-Befunde (gemeinsamer Review mit US-2.14; behoben oder Backlog)

- Behoben: M1 (DELETE auf unbekannten Mandanten: CLIENT_NOT_FOUND statt ASSIGNMENT_NOT_FOUND), N5, N6 (Tests), N2 (toter Code), Fokus nach Abbrechen auf den auslösenden Knopf, N3 (nach ASSIGNMENT_NOT_FOUND nur noch „Schließen“).
- Backlog (niedrig): ClientAccessService.myClientRoles ohne Aufrufer in Produktion, wiederholte voll qualifizierte Namen, ClientContextResolver.forMember wiederholt Prüfungen aus equireNonAdministrator, Methodenname evoke im Controller (ArchUnit-Regel gilt nur für String-Parameter).