# US-4.18: Manager öffnet eine abgeschlossene Prüfung wieder

> Folgestory zu US-4.17, schlank. Entscheidungen F-E4-6 (Prüfer öffnet nie wieder), Roadmap O5.

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Should – korrigiert versehentliche Abschlüsse; ohne sie bliebe nur Löschen.
- **Abhängigkeiten:** US-4.17
- **Größe:** klein (Backend und Frontend in einem Auftrag, kein Review: Musterwiederholung des Zustandswechsels; Recht „Alle Prüfungen verwalten“ bereits durch US-4.9 belegt)
- **Parallelisierbar mit:** US-4.19 (nur Frontend; Backend nacheinander)

## Story

Als Manager möchte ich eine abgeschlossene Prüfung wieder öffnen, damit der Prüfer sie korrigieren oder vervollständigen kann.

## Scope

- IN: Aktion „Wieder öffnen“ in der Ansicht einer abgeschlossenen Prüfung (nur Manager); Zustand wird „Offen“.
- OUT: Wiederöffnen durch Prüfer (nie); Verlauf früherer Abschlüsse (keine Historie, nicht geplant).

## Gilt

`S-AUTH` (Recht „Alle Prüfungen des Mandanten verwalten“: Prüfer, auch für die eigene Prüfung, und Administrator 403 `FORBIDDEN` vor jeder Suche; fremder Mandant 404), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-NICHT-MEHR-VORHANDEN`.

## Eigene Akzeptanzkriterien

- **AC1 – Wieder öffnen:** Given der Manager in der Ansicht einer abgeschlossenen Prüfung, When er „Wieder öffnen“ betätigt (ohne Rückfrage, weil umkehrbar), Then entsteht genau eine Anfrage, die Prüfung ist „Offen“ und bearbeitbar (alle Werte, Mengen und Begründungen unverändert; der Abschlusszeitpunkt entfällt, Annahme), die Übersicht wechselt in den bearbeitbaren Zustand, der Fokus liegt auf der Hauptüberschrift, **keine** Erfolgsmeldung; der Ersteller und die Version bleiben unverändert; ein erneuter Abschluss gibt einen neuen Abschlusszeitpunkt.
- **AC2 – Nur Manager:** Given ein Prüfer (auch Ersteller der abgeschlossenen Prüfung), Then zeigt die Ansicht keine Aktion „Wieder öffnen“, und die Schnittstelle antwortet 403 `FORBIDDEN` ohne Wirkung.
- **AC3 – Bereits offen:** Given die Prüfung ist schon offen (zweites Fenster), When wieder geöffnet wird, Then 409 `CHECK_NOT_COMPLETED` ohne Wirkung; die Oberfläche meldet „Diese Prüfung ist bereits offen.“ und lädt neu.
- **AC4 – Prüfer arbeitet weiter:** Given der Manager öffnet die Prüfung des Prüfers Anna wieder, When Anna sie aufruft, Then ist sie in ihrer Liste „Offen“ und bearbeitbar (Eigentum bleibt beim Ersteller).

## Prüfung

Keine Gegenprobe, kein T3 (Zustandswechsel mit gleicher SQL-Art wie US-4.17).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CheckLifecycleServiceTest.reopenChecksManagerPermissionBeforeParsingIdOrLookingUp`; `CheckHttpSliceTest.reopenRouteRequiresManagerAndReturnsOpenCheck` (Prüfer 403 auch eigene, Administrator 403, Fremder 404; Routenzeile; CSRF zentral) | ✔ grün |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-NICHT-MEHR-VORHANDEN | T1 (Frontend) | `CheckOverview.test › Wieder öffnen: Doppelklick, 503-Fokus, bereits offen und 404` | ✔ grün |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers reopen visibility and completed manager action with axe`; Rauchtest „US-4.18 Manager sieht Aktion bei 320 px“ | ✔ grün |
| AC1 | T1, T2, T1 (Frontend), T4 | `CheckLifecycleServiceTest.reopenKeepsValuesAndClearsCompletion`; `CheckHttpSliceTest.reopenRouteRequiresManagerAndReturnsOpenCheck`; Rauchtest „US-4.18 Manager öffnet wieder mit Doppelklick-Schutz“, „Prüfer arbeitet an wieder geöffneter Prüfung weiter“ | ✔ grün |
| AC2 | T2, T1 (Frontend), T4 | `CheckHttpSliceTest.reopenRouteRequiresManagerAndReturnsOpenCheck`; `CheckOverview.test › Prüfer sieht bei abgeschlossener Prüfung keine Wiederöffnen-Aktion`; Rauchtest „US-4.18 Prüfer ohne Aktion und API-Rechtsschutz“ | ✔ grün |
| AC3 | T1, T2, T1 (Frontend), T4 | `CheckLifecycleServiceTest.reopenOfOpenCheckIsRefused`; `CheckHttpSliceTest.reopenRouteRequiresManagerAndReturnsOpenCheck`; `CheckOverview.test › Wieder öffnen: Doppelklick, 503-Fokus, bereits offen und 404`; Rauchtest „US-4.18 zweites Fenster meldet bereits offen und aktualisiert“ | ✔ grün |
| AC4 | T4 | Rauchtest „US-4.18 Prüfer arbeitet an wieder geöffneter Prüfung weiter“ (Prüfer meldet sich an, Liste zeigt „Offen“, Felder bearbeitbar) | ✔ grün |

## Annahmen und offene Fragen

- Annahme: Der Abschlusszeitpunkt entfällt beim Wiederöffnen; es gibt keine Historie der Abschlüsse.
- Frage an `@architect`: gleicher Zustandswechsel-Mechanismus wie US-4.17.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |
| In Arbeit | 2026-12-11 01:12 | Ein Auftrag Backend und Frontend (bis 01:22), danach Datenbasis und Rauchtest-Abschnitt (bis 01:29) |
| Done | 2026-12-11 | Tests grün, Rauchtest-Teillauf 5/5, kein Review (Größe klein) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | Beginn 2026-12-11 01:12:44; Commit siehe `git log` (ca. 20 Minuten, keine Unterbrechung) |
| Zeilen der Story-Datei | ca. 70 |
| Eigene AC | 4 |
| Standardkriterien (Kennungen unter „Gilt“) | 8 |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | 2 Aufträge (Backend und Frontend gemeinsam; Datenbasis und Rauchtest) |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | 0 |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 3 (Rekorder-Erwartung im Dienst-Test, mehrdeutige Textabfrage, fehlende `reopenCheck`-Exporte in bestehenden Test-Mocks) |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | Backend und Frontend gemeinsam 01:13 bis 01:22 (Dateizeiten), Datenbasis und Rauchtest bis 01:28; Volllauf der Welle steht aus |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | 2 Teilläufe US-4.18 (`us418-1.txt` 5/5, `us418-2.txt` 5/5, je ca. 17 s) plus 1 Gegenlauf US-4.17 (9/9); Datenbasis neu aufgebaut (142 API-Aufrufe, 74 s); Volllauf am Wellenende |
