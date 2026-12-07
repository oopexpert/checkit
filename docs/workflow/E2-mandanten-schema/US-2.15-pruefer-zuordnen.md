# US-2.15: Prüfer zuordnen, Liste der Prüfer

- **Status:** Done | **Etappe:** E2 Mandanten und Schema | **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Priorität:** Must – Prüfer müssen vor E4 zugeordnet werden können. **Abhängigkeiten:** US-2.7 (Leserolle), US-2.10, US-2.14 (die Leserolle des Managers entsteht in US-2.12)
- **Parallelisierbar mit:** US-2.17 (Konfliktstellen: Sprachdatei, Routen, Bereichsnavigation)

## Story

Als Manager möchte ich Benutzer meinem Mandanten als Prüfer zuordnen und die Prüfer sehen, damit sie Prüfungen durchführen können, ohne dass ich Rechte über meinen Mandanten hinaus oder höhere Rollen vergeben kann.

## Scope

- IN: Bereich „Prüfer“ in der Mandantenübersicht (US-2.14): Liste, Auswahl **der Benutzer im Kontext des Managers**, Zuordnen; Rolle ausschließlich Prüfer; Mandantengrenze; Protokolleinträge; Verhalten, wenn dem Manager die Benutzerauswahl fehlt. OUT: Entziehen (US-2.16); Manager-Zuordnung und Vergabe der Leserolle (US-2.12); Prüfungen (E4).

## Gilt

`S-AUTH` (Recht: Mandant pflegen), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `CLIENT_NOT_FOUND`). Seitenaufbau, Auswahl ohne Kennungen, Neu-Kennzeichnung, Pflichtauswahl und Leerzustand wie US-2.12 AC1 bis AC3, AC5 (Überschrift „Prüfer von <Mandant>“, Feld „Benutzer“, Aktion „Prüfer zuordnen“; Auswahlquelle und Fehlerfall abweichend in AC7 und AC9).

## Eigene Akzeptanzkriterien

- **AC1 – Zuordnen als Prüfer:** Given ein Manager im Bereich „Prüfer“, When er einen Benutzer zuordnet, Then ist der Benutzer Prüfer dieses Mandanten und hat sonst kein Recht (kann Manager-Seiten nicht aufrufen: 403 `FORBIDDEN`); mehrere Prüfer sind möglich.
- **AC2 – Rollen in der Liste (geändert 2026-12-07):** Given die Prüferliste, When sie angezeigt wird, Then steht jede Person mit Rolle als Text: „Prüfer“ (ausdrücklich zugeordnet), „Prüfer und Manager“ (Manager des Mandanten und ausdrücklich Prüfer, mit Entziehaktion für das Prüferrecht) oder „Manager“ (Prüfrecht nur über die Rolle Manager, Hinweis „Prüfrecht über die Rolle Manager“, ohne Entziehaktion); die Zahl trägt ihr Bezugswort („4 Personen mit Prüfrecht“).
- **AC3 – Manager als Prüfer zuordnen (geändert 2026-12-07):** Given der gewählte Benutzer ist Manager dieses Mandanten (auch der angemeldete Manager selbst), When er als Prüfer zugeordnet wird, Then gelingt es (201): Der Manager ist als für den Mandanten Zuständiger auch ausdrücklich Prüfer; er wird in der Auswahl angeboten (Auswahl: alle sichtbaren Benutzer ohne ausdrückliches Prüferrecht an diesem Mandanten; technische Konten nie). Die Liste zeigt ihn mit Rolle „Prüfer und Manager“. Schon ausdrücklich zugeordnet: 409 `ASSIGNMENT_ALREADY_EXISTS`. `INSPECTOR_VIA_MANAGER` entfällt hier.
- **AC4 – Bereits Prüfer, Benutzer weg:** Given zwischenzeitlich zugeordnet oder gelöscht (der Anmeldename lässt sich im Kontext des Managers keinem Benutzer mehr zuordnen), When zugeordnet wird, Then 409 `ASSIGNMENT_ALREADY_EXISTS` („<Name> ist bereits Prüfer dieses Mandanten.“) bzw. 422 `USERNAME_UNKNOWN` („Dieser Benutzer existiert nicht mehr.“; auch bei technischen Konten), Fokus im Feld, Liste aktualisiert.
- **AC5 – Obergrenze (API-Ebene):** Given ein Manager, When er über die Schnittstelle versucht, die Rolle Manager zu vergeben (eigener oder fremder Mandant), Then 403 `FORBIDDEN`; es entsteht keine Zuordnung, und eine Wiederholung nach vollständigem Rechte-Setup ändert nichts.
- **AC6 – Mandantengrenze:** Given ein Manager von Mandant A, When er Prüfer von Mandant B (existiert) oder eines nicht vorhandenen Mandanten liest oder zuordnet, Then identische 404-Antwort `CLIENT_NOT_FOUND`; Prüfer von B erscheinen nirgends in A. Ein Prüfer und der Administrator erhalten auf Prüfer-Routen 403 `FORBIDDEN`.
- **AC7 – Auswahl im Kontext des Managers:** Given ein Manager mit Leserolle (US-2.12 AC12), When er die Auswahl öffnet, Then enthält sie alle Anmeldenamen der Benutzer, die die Bibliothek ihm liefert, außer technischen Konten (z. B. dem Startkonto des Systems), außer den Managern und Prüfern dieses Mandanten und außer ihm selbst; es erscheinen nur Anmeldenamen, keine weiteren Benutzerdaten, keine Zahl oder Kennung, auch nicht in Antworten und Adressen.
- **AC8 – Protokoll:** Given Zuordnung, When abgeschlossen, Then Eintrag Rolle Prüfer, Zuordnen, `SUCCESS`; Handelnder ist der Manager. (Die frühere Ablehnung `DENIED`/`INSPECTOR_VIA_MANAGER` beim Zuordnen entfällt seit 2026-12-07; sie gilt nur noch beim Entziehen, siehe US-2.16 AC2.)
- **AC9 – Manager ohne Leserolle:** Given ein Manager, dem die Leserolle fehlt (Fehlerfall im Betrieb, z. B. nach Teilausfall, siehe US-2.12 AC13), When er die Auswahl öffnet oder bedient, Then erscheint am Feld die klare Meldung „Die Benutzerauswahl ist derzeit nicht verfügbar. Bitte wenden Sie sich an den Administrator.“ (eigener Fehlerzustand, **nicht** der Leerzustand „Kein passender Benutzer gefunden“ und keine stillschweigend leere Liste; Code `@architect`), die Liste der Prüfer bleibt sichtbar, es wird nichts zugeordnet und keine Benutzerdaten werden offengelegt; Given der Administrator ordnet den Manager erneut zu (US-2.12 AC12), Then funktioniert die Auswahl ohne weitere Schritte des Managers wieder.

## Prüfung

Backend 272 Tests im vollen Lauf mit Docker (1 begründeter Skip, 289 s), danach nach Review-Nachbesserung Unit-Suite 220 Tests und `LibraryClientAssignmentPostgresContractIT` (4 Tests, 18 s); Frontend 321 Tests in 31 Dateien; Rauchtest 52/52 gegen frischen Stack. T3 nur in der vorhandenen Vertragsklasse (eine neue Methode je Store, keine neue IT-Klasse).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `ClientContextResolverTest.managerContextChecksRoleBeforeLookupAndHidesForeignClients`, `…administratorAndInspectorAreRejectedForManagerContext`, `…managerContextChecksPasswordChangeBeforeRoleLookup`; `InspectorHttpSliceTest.requiresManagerAndHidesForeignClientEquallyWithMissing` (alle drei Routen: 401, Administrator 403, nur Prüfer 403, fremd == fehlend), `…authorizationAndCsrfPrecedeBodyParsing`; `RouteInventoryTest` | ✔ |
| S-DOPPELKLICK, S-FEHLER-SERVER | T1 (Frontend) | `InspectorsPage.test › verhindert Doppelklick und sendet nur einen Zuordnungsrequest` | ✔ |
| S-FOKUS-SEITENWECHSEL, S-FOKUS-FEHLER | T1 (Frontend), T4 | `InspectorsPage.test › zeigt h1-Fokus, Titel, Leerzustand, Rücklink und barrierefreie Aufgabe`, `… zeigt bei leerer Auswahl Feldfehler und Fokus ohne Request`; Rauchtest US-2.15 | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `InspectorsPage.test`; Rauchtest 320 px | ✔ |
| S-SITZUNGSABLAUF | – | zentral (`api/client`) | n. p. (zentral) |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `InspectorHttpSliceTest.requiresManagerAndHidesForeignClientEquallyWithMissing`; `InspectorsPage.test › zeigt bei 404 CLIENT_NOT_FOUND einen Rückweg zur Mandantenliste` | ✔ |
| AC1, AC2 | T3, T2, T1 (Frontend) | `LibraryClientAssignmentContractTest.managerAssignsInspectorWithinCeilingAndCannotAssignManagerOrActOnForeignClient` (beide Stores); `InspectorHttpSliceTest.listsRolesAndCandidatesAndAssignsWithFieldConflictsAndUnavailableSelection`; `InspectorsPage.test › zeigt Managerrolle als Text samt Hinweis ohne Entziehaktion und zählt Personen`, `… ordnet per Auswahl zu, …` | ✔ |
| AC3, AC4 | T1, T2, T1 (Frontend) | `InspectorAssignmentServiceTest.managerCheckPrecedesUserLookupAndManagerAssignmentIsDeniedAndLogged`, `…unknownDuplicateAndSelectionFailureHaveStableOutcomes`; `InspectorHttpSliceTest` (409 `INSPECTOR_VIA_MANAGER`, 409 `ASSIGNMENT_ALREADY_EXISTS`, 422); `InspectorsPage.test` | ✔ |
| AC5 | T3 | `LibraryClientAssignmentContractTest.managerAssignsInspectorWithinCeilingAndCannotAssignManagerOrActOnForeignClient` (Manager vergibt Manager abgelehnt, fremder Mandant abgelehnt; Gegenprobe Obergrenze entfernt: rot) | ✔ |
| AC6 | T2 | `InspectorHttpSliceTest.requiresManagerAndHidesForeignClientEquallyWithMissing` | ✔ |
| AC7 | T3, T2 | `LibraryClientAssignmentContractTest.managerReadsOwnClientRightsAndReaderPlausibility`, `…administratorQueriesHideTechnicalAccountAndDetectAdministrators` (Managerkontext ohne technische Konten und ohne Akteur); `InspectorHttpSliceTest` (Kandidaten nur Namen); Rauchtest Tastaturauswahl | ✔ (siehe Backlog M2) |
| AC8 | T1 | `InspectorAssignmentServiceTest` (SUCCESS mit Ziel und Mandant, DENIED/`INSPECTOR_VIA_MANAGER`, FAILED mit festem Code, keiner bei 422/409) | ✔ |
| AC9 | T3, T2, T1 (Frontend) | `LibraryClientAssignmentContractTest.managerReadsOwnClientRightsAndReaderPlausibility` (Manager ohne Leserolle: 503); `InspectorHttpSliceTest.listsRolesAndCandidatesAndAssignsWithFieldConflictsAndUnavailableSelection` (Liste bleibt 200); `InspectorsPage.test › stellt bei USER_SELECTION_UNAVAILABLE einen Feldfehler dar und lässt Prüfer sichtbar`, `… macht die Benutzerauswahl nach erneutem Laden wieder verfügbar`, `… zeigt USER_SELECTION_UNAVAILABLE beim Zuordnen am Feld …` | ✔ (Browserpfad „Manager ohne Leserolle“ entfällt, siehe Annahmen) |
## Annahmen und offene Fragen

- Frage Auftraggeber: Darf ein Administrator als Prüfer zugeordnet werden (er erhielte damit Fachrecht)? Entscheidung 4 regelt nur Manager; Annahme: bis zur Antwort nicht verhindert, in der Liste erkennbar nicht.
- Annahme: Durch die Leserolle sieht jeder Manager die Anmeldenamen **aller** Benutzer des Systems, auch solcher anderer Mandanten (Folge der Auftraggeberentscheidung K13, 2026-12-06); Datenschutz bestätigen.
- Frage `@architect`: Die Liste der Prüfer inkl. Manager per Vererbung kommt aus einer Abfrage; Annahme: möglich (`getUsersWithAuthority`).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | schlank, Muster US-2.12 |
| Draft (geändert) | 2026-12-06 | K13: Auswahl im Kontext des Managers (AC7), Fehlerfall ohne Leserolle (AC9); Abhängigkeit 2.8 entfernt |
| In Progress (**Beginn**) | 2026-12-07 02:56 | Prüftabelle auf Ebenen (R2); erste Vergabe durch den Manager: Review |
| Done (**Commit**) | siehe git log | Review: 1 hoch (Schutz ohne Test), behoben |
| Geändert | 2026-12-07 23:05 | Anforderungsänderung des Auftraggebers: Manager sind ausdrücklich als Prüfer zuordenbar und entziehbar (AC geändert, Design E12 ersetzt); Backend, Frontend, Rauchtest angepasst, Rauchtest 71/71 |

## Messung

| Zeit bis Commit | Zeilen | Eigene AC | Standardkriterien | Übergaben | Mängel im Browser |
|---|---|---|---|---|---|
| Aufträge: Backend 1 20:27 min (03:17 Ende), Backend 2 24:07 min, Frontend 8:19 min, Review ca. 6 min, Nachbesserung 2:14 min; Wellenlauf 289 s Backend plus 1 Rauchtest-Lauf. Maven-Läufe im Auftrag Backend 2: **20** (Regel: höchstens 3) | ca. 80 | 9 | 9 | 5 Entwickler-/Review-Aufträge | 0 Anwendungsmängel; 1 Skript-Erwartung veraltet (Hinweis ‚keine Bereiche‘) |

## Backlog (Review, nicht blockierend)

- M2: FakeClientAssignment.userExists kennt den Managerkontext nicht (liefert für security_admin 	rue); „technisches Konto im Body gleich 422“ ist auf T1/T2 nicht prüfbar, nur durch den Adapter-Vertragstest belegt.
- M3: Jeder Fehler beim Laden der Kandidaten zeigt „Benutzerauswahl nicht verfügbar … wenden Sie sich an den Administrator“, nicht nur USER_SELECTION_UNAVAILABLE; der Hook sollte die Fehlerart unterscheiden.
- Niedrig: doppelter i18n-Text userSelectionUnavailable; redundanter Override ASSIGNMENT_ALREADY_EXISTS in InspectorsPage; LibraryClientAssignmentPostgresContractIT hat vier Methoden (Soll höchstens drei); Wortkonkatenation {count} plus Nomen im Panel; geteilter AssignmentPanel (Fokusverhalten der Manager-Seite geändert, Rauchtest grün).
- Auslassung: Browserpfad „Manager ohne Leserolle“ (Rolle müsste über die Bibliothek entzogen werden); belegt durch T3 und Frontend-Tests. Fehlzuordnung (Manager) im Browser nur als leere Auswahl.
