# US-2.15: Prüfer zuordnen, Liste der Prüfer

- **Status:** Draft | **Etappe:** E2 Mandanten und Schema | **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Priorität:** Must – Prüfer müssen vor E4 zugeordnet werden können. **Abhängigkeiten:** US-2.8, US-2.10, US-2.14
- **Parallelisierbar mit:** US-2.17 (Konfliktstellen: Sprachdatei, Routen, Bereichsnavigation)

## Story

Als Manager möchte ich Benutzer meinem Mandanten als Prüfer zuordnen und die Prüfer sehen, damit sie Prüfungen durchführen können, ohne dass ich Rechte über meinen Mandanten hinaus oder höhere Rollen vergeben kann.

## Scope

- IN: Bereich „Prüfer“ in der Mandantenübersicht (US-2.14): Liste, Auswahl, Zuordnen; Rolle ausschließlich Prüfer; Mandantengrenze; Protokolleinträge. OUT: Entziehen (US-2.16); Manager-Zuordnung (US-2.12); Prüfungen (E4).

## Gilt

`S-AUTH` (Recht: Mandant pflegen), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `CLIENT_NOT_FOUND`). Seitenaufbau, Auswahl ohne Kennungen, Neu-Kennzeichnung, Pflichtauswahl und Leerzustand wie US-2.12 AC1 bis AC3, AC5 (Überschrift „Prüfer von <Mandant>“, Feld „Benutzer“, Aktion „Prüfer zuordnen“).

## Eigene Akzeptanzkriterien

- **AC1 – Zuordnen als Prüfer:** Given ein Manager im Bereich „Prüfer“, When er einen Benutzer zuordnet, Then ist der Benutzer Prüfer dieses Mandanten und hat sonst kein Recht (kann Manager-Seiten nicht aufrufen: 403 `FORBIDDEN`); mehrere Prüfer sind möglich.
- **AC2 – Manager erscheint als Manager:** Given ein Manager des Mandanten, When die Liste angezeigt wird, Then steht er mit Rolle „Manager“ und dem Hinweis „Prüfrecht über die Rolle Manager“ in der Liste, ohne Aktion zum Entziehen; normale Prüfer stehen mit Rolle „Prüfer“; die Zahl trägt ihr Bezugswort („4 Personen mit Prüfrecht“).
- **AC3 – Manager nicht als Prüfer zuordnen:** Given der gewählte Benutzer ist Manager dieses Mandanten (er wird in der Auswahl nicht angeboten), When die Zuordnung über eine veraltete Auswahl oder die Schnittstelle erfolgt, Then 409 `INSPECTOR_VIA_MANAGER`, am Feld „<Name> ist Manager dieses Mandanten und prüft bereits über diese Rolle.“, nichts verändert.
- **AC4 – Bereits Prüfer, Benutzer weg:** Given zwischenzeitlich zugeordnet oder gelöscht, When zugeordnet wird, Then 409 `ASSIGNMENT_ALREADY_EXISTS` („<Name> ist bereits Prüfer dieses Mandanten.“) bzw. 422 `USERNAME_UNKNOWN`, Fokus im Feld, Liste aktualisiert.
- **AC5 – Obergrenze (API-Ebene):** Given ein Manager, When er über die Schnittstelle versucht, die Rolle Manager zu vergeben (eigener oder fremder Mandant), Then 403 `FORBIDDEN`; es entsteht keine Zuordnung, und eine Wiederholung nach vollständigem Rechte-Setup ändert nichts.
- **AC6 – Mandantengrenze:** Given ein Manager von Mandant A, When er Prüfer von Mandant B (existiert) oder eines nicht vorhandenen Mandanten liest oder zuordnet, Then identische 404-Antwort `CLIENT_NOT_FOUND`; Prüfer von B erscheinen nirgends in A. Ein Prüfer und der Administrator erhalten auf Prüfer-Routen 403 `FORBIDDEN`.
- **AC7 – Auswahl für Manager:** Given die Auswahl, When der Manager sie öffnet, Then enthält sie nur Anmeldenamen (keine technischen Konten, keine Manager oder Prüfer dieses Mandanten), keine weiteren Benutzerdaten.
- **AC8 – Protokoll:** Given Zuordnung oder Ablehnung, When abgeschlossen, Then Eintrag Rolle Prüfer, Zuordnen, `SUCCESS` bzw. `DENIED` (Grund `INSPECTOR_VIA_MANAGER`); Handelnder ist der Manager.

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
| AC7 | `InspectorAssignmentApiIT.optionsOnlyUsernames`; Rauchtest: Tastaturauswahl | |
| AC8 | `AssignmentLogIT.recordsInspectorAssignAndDenied` | |

## Annahmen und offene Fragen

- Frage Auftraggeber: Darf ein Administrator als Prüfer zugeordnet werden (er erhielte damit Fachrecht)? Entscheidung 4 regelt nur Manager; Annahme: bis zur Antwort nicht verhindert, in der Liste erkennbar nicht.
- Annahme: Der Manager sieht alle Anmeldenamen des Verzeichnisses (AC7). Datenschutz bestätigen.
- Frage `@architect`: Die Liste der Prüfer inkl. Manager per Vererbung kommt aus einer Abfrage; Annahme: möglich (`getUsersWithAuthority`).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | schlank, Muster US-2.12 |

## Messung

| Zeit bis Commit | Zeilen | Eigene AC | Standardkriterien | Übergaben | Mängel im Browser |
|---|---|---|---|---|---|
| – | – | – | – | – | – |
