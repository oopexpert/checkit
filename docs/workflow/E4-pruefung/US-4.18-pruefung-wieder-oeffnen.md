# US-4.18: Manager öffnet eine abgeschlossene Prüfung wieder

> Folgestory zu US-4.17, schlank. Entscheidungen F-E4-6 (Prüfer öffnet nie wieder), Roadmap O5.

- **Status:** Ready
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
| S-AUTH, S-CSRF | T1, T2 | `CheckServiceTest.reopenChecksPermissionBeforeLookup`; `CheckHttpSliceTest.reopenRequiresManagerBeforeAnyEffectsAndCsrf` (Prüfer 403 auch eigene, Administrator 403, Fremder 404; Routenzeile) | ✖ offen |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-NICHT-MEHR-VORHANDEN | T1 (Frontend) | `CheckOverviewPage.test › Wieder öffnen: Doppelklick, 503, Fokus, 404` | ✖ offen |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers reopen action`; Rauchtest „US-4.18 320 px“ | ✖ offen |
| AC1 | T1, T2, T1 (Frontend), T4 | `CheckServiceTest.reopenKeepsValuesAndClearsCompletion`; `CheckHttpSliceTest.reopenReturnsOpenCheck`; Rauchtest „US-4.18 Manager öffnet wieder, Prüfer bearbeitet weiter“ | ✖ offen |
| AC2 | T2, T1 (Frontend), T4 | `CheckHttpSliceTest.reopenRequiresManagerBeforeAnyEffectsAndCsrf`; `CheckOverviewPage.test › Prüfer sieht keine Aktion`; Rauchtest „US-4.18 Prüfer ohne Aktion“ | ✖ offen |
| AC3 | T1, T2, T1 (Frontend) | `CheckServiceTest.reopenOfOpenCheckIsRefused`; `CheckHttpSliceTest.reopenOfOpenReturns409`; `CheckOverviewPage.test › bereits offen` | ✖ offen |
| AC4 | T1 (Frontend), T4 | Rauchtest „US-4.18 Manager öffnet wieder, Prüfer bearbeitet weiter“ (Prüfer meldet sich an, Liste zeigt „Offen“) | ✖ offen |

## Annahmen und offene Fragen

- Annahme: Der Abschlusszeitpunkt entfällt beim Wiederöffnen; es gibt keine Historie der Abschlüsse.
- Frage an `@architect`: gleicher Zustandswechsel-Mechanismus wie US-4.17.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | |
