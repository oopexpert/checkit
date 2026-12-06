# US-2.15: Prüfer zuordnen, Liste der Prüfer

- **Status:** Draft | **Etappe:** E2 Mandanten und Schema | **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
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
- **AC2 – Manager erscheint als Manager:** Given ein Manager des Mandanten, When die Liste angezeigt wird, Then steht er mit Rolle „Manager“ und dem Hinweis „Prüfrecht über die Rolle Manager“ in der Liste, ohne Aktion zum Entziehen; normale Prüfer stehen mit Rolle „Prüfer“; die Zahl trägt ihr Bezugswort („4 Personen mit Prüfrecht“).
- **AC3 – Manager nicht als Prüfer zuordnen:** Given der gewählte Benutzer ist Manager dieses Mandanten (er wird in der Auswahl nicht angeboten), When die Zuordnung über eine veraltete Auswahl oder die Schnittstelle erfolgt, Then 409 `INSPECTOR_VIA_MANAGER`, am Feld „<Name> ist Manager dieses Mandanten und prüft bereits über diese Rolle.“, nichts verändert.
- **AC4 – Bereits Prüfer, Benutzer weg:** Given zwischenzeitlich zugeordnet oder gelöscht (der Anmeldename lässt sich im Kontext des Managers keinem Benutzer mehr zuordnen), When zugeordnet wird, Then 409 `ASSIGNMENT_ALREADY_EXISTS` („<Name> ist bereits Prüfer dieses Mandanten.“) bzw. 422 `USERNAME_UNKNOWN` („Dieser Benutzer existiert nicht mehr.“; auch bei technischen Konten), Fokus im Feld, Liste aktualisiert.
- **AC5 – Obergrenze (API-Ebene):** Given ein Manager, When er über die Schnittstelle versucht, die Rolle Manager zu vergeben (eigener oder fremder Mandant), Then 403 `FORBIDDEN`; es entsteht keine Zuordnung, und eine Wiederholung nach vollständigem Rechte-Setup ändert nichts.
- **AC6 – Mandantengrenze:** Given ein Manager von Mandant A, When er Prüfer von Mandant B (existiert) oder eines nicht vorhandenen Mandanten liest oder zuordnet, Then identische 404-Antwort `CLIENT_NOT_FOUND`; Prüfer von B erscheinen nirgends in A. Ein Prüfer und der Administrator erhalten auf Prüfer-Routen 403 `FORBIDDEN`.
- **AC7 – Auswahl im Kontext des Managers:** Given ein Manager mit Leserolle (US-2.12 AC12), When er die Auswahl öffnet, Then enthält sie alle Anmeldenamen der Benutzer, die die Bibliothek ihm liefert, außer technischen Konten (z. B. dem Startkonto des Systems), außer den Managern und Prüfern dieses Mandanten und außer ihm selbst; es erscheinen nur Anmeldenamen, keine weiteren Benutzerdaten, keine Zahl oder Kennung, auch nicht in Antworten und Adressen.
- **AC8 – Protokoll:** Given Zuordnung oder Ablehnung, When abgeschlossen, Then Eintrag Rolle Prüfer, Zuordnen, `SUCCESS` bzw. `DENIED` (Grund `INSPECTOR_VIA_MANAGER`); Handelnder ist der Manager.
- **AC9 – Manager ohne Leserolle:** Given ein Manager, dem die Leserolle fehlt (Fehlerfall im Betrieb, z. B. nach Teilausfall, siehe US-2.12 AC13), When er die Auswahl öffnet oder bedient, Then erscheint am Feld die klare Meldung „Die Benutzerauswahl ist derzeit nicht verfügbar. Bitte wenden Sie sich an den Administrator.“ (eigener Fehlerzustand, **nicht** der Leerzustand „Kein passender Benutzer gefunden“ und keine stillschweigend leere Liste; Code `@architect`), die Liste der Prüfer bleibt sichtbar, es wird nichts zugeordnet und keine Benutzerdaten werden offengelegt; Given der Administrator ordnet den Manager erneut zu (US-2.12 AC12), Then funktioniert die Auswahl ohne weitere Schritte des Managers wieder.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF | `InspectorAssignmentApiIT.refusesAnonymousInspectorAdministratorAndMissingProof` | |
| S-DOPPELKLICK, S-FEHLER-SERVER | `InspectorsPage.test › eine Anfrage; sichere Meldung bei 503` | |
| S-FOKUS-SEITENWECHSEL, S-FOKUS-FEHLER | `InspectorsPage.test › Fokus auf h1 und im Feld`; Rauchtest: Fehlzuordnung (Manager) | |
| S-I18N, S-A11Y, S-SITZUNGSABLAUF | `i18n.test`; `InspectorsPage.test › besteht axe`; Rauchtest: 320 px, widerrufene Sitzung | |
| S-NICHT-MEHR-VORHANDEN | `InspectorAssignmentApiIT.unknownClientIsNotFound`; `InspectorsPage.test › Rückweg` | |
| AC1, AC2 | `InspectorAssignmentApiIT.inspectorHasOnlyInspectRight`; `InspectorsPage.test › Rolle „Manager“ ohne Entziehen` | |
| AC3, AC4 | `InspectorAssignmentServiceTest` (Manager, doppelt, unbekannt); `InspectorsPage.test › Feldfehler` | |
| AC5 | `InspectorAssignmentApiIT.managerCannotAppointManager` (nach vollständigem und nach abgebrochenem Setup) | |
| AC6 | `InspectorAssignmentApiIT.foreignClientLooksNonexistent` | |
| AC7 | `InspectorAssignmentApiIT.optionsOnlyUsernamesWithoutTechnicalAccounts`; Rauchtest: Tastaturauswahl | |
| AC8 | `AssignmentLogIT.recordsInspectorAssignAndDenied` | |
| AC9 | `InspectorAssignmentApiIT.managerWithoutReaderRoleGetsUnavailableNotEmptyList`; `InspectorsPage.test › Fehlerzustand statt Leerzustand`; Rauchtest: Manager ohne Leserolle (Rolle in der Testvorbereitung entzogen), danach erneute Zuordnung | |

## Annahmen und offene Fragen

- Frage Auftraggeber: Darf ein Administrator als Prüfer zugeordnet werden (er erhielte damit Fachrecht)? Entscheidung 4 regelt nur Manager; Annahme: bis zur Antwort nicht verhindert, in der Liste erkennbar nicht.
- Annahme: Durch die Leserolle sieht jeder Manager die Anmeldenamen **aller** Benutzer des Systems, auch solcher anderer Mandanten (Folge der Auftraggeberentscheidung K13, 2026-12-06); Datenschutz bestätigen.
- Frage `@architect`: Die Liste der Prüfer inkl. Manager per Vererbung kommt aus einer Abfrage; Annahme: möglich (`getUsersWithAuthority`).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | schlank, Muster US-2.12 |
| Draft (geändert) | 2026-12-06 | K13: Auswahl im Kontext des Managers (AC7), Fehlerfall ohne Leserolle (AC9); Abhängigkeit 2.8 entfernt |

## Messung

| Zeit bis Commit | Zeilen | Eigene AC | Standardkriterien | Übergaben | Mängel im Browser |
|---|---|---|---|---|---|
| – | – | – | – | – | – |
