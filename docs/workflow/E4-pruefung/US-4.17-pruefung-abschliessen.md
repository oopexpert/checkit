# US-4.17: Prüfung abschließen mit Hinweis; abgeschlossene Prüfung nur lesbar

> Erste Story des Musters „Zustandswechsel der Prüfung“: ausführlich. Entscheidungen F-E4-8, V-E4-13, V-E4-14, V-E4-15; [ux-pruefung.md](ux-pruefung.md) Abschnitt 4 (Wortlaut der Zählung nach V-E4-14, Schnitt Annahme 3).

- **Status:** Ready
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – erst der Abschluss macht die Prüfung zum Nachweis und Grundlage der Auswertung (E5).
- **Abhängigkeiten:** US-4.16 (Zustände, Fortschritt, letzter Bildschirm), US-4.12
- **Größe:** groß (B: Zustandswechsel mit Sperre, Zählung; F: Zusammenfassung, Ansicht, Umschaltung auf lesend; Rauchtest; Review Pflicht: Nebenläufigkeit Abschluss gegen Schreiben)
- **Parallelisierbar mit:** keine (danach US-4.18/4.19)

## Story

Als Prüfer möchte ich meine Prüfung abschließen, nachdem ich gesehen habe, was fehlt und was begründet nicht bewertet wurde, damit sie als fertig und unverändert festgehalten ist.

## Scope

- IN: Seite „Prüfung abschließen“ (`/checks/:check/summary`); Hinweis mit Zahlen; Abschluss auch mit fehlenden Bewertungen; Zustand „Abgeschlossen“ mit Abschlusszeitpunkt (Annahme: Datum und Uhrzeit, wie Anlegezeitpunkt); Ansicht der abgeschlossenen Prüfung (nur lesbar) in der Übersicht; Umschaltung des Erfassungsbildschirms auf lesend; letzter Bildschirm führt „… zur Zusammenfassung“.
- OUT: Wiederöffnen (US-4.18); Löschen (US-4.19); Wertung „fehlend“ in der Auswertung (E5, O6); Begründung beim Abschluss (entfällt, V-E4-13).

## Gilt

`S-AUTH` (Recht „Prüfungen durchführen“ plus Eigentum, Administrator 403, fremde Prüfung 404 `CHECK_NOT_FOUND`), `S-CSRF`, `S-DOPPELKLICK` (genau ein Abschluss), `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-FOKUS-SEITENWECHSEL`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN`.

## Eigene Akzeptanzkriterien

- **AC1 – Zusammenfassung ohne Lücken:** Given alle 30 Bewertungen sind erledigt, When die Seite „Prüfung abschließen“ geöffnet wird, Then steht „Es fehlen keine Bewertungen.“, die Aktion „Prüfung abschließen“ und der Hinweis „Danach ist die Prüfung nur noch lesbar. Nur ein Manager kann sie wieder öffnen.“ (für den Manager: „Sie können sie wieder öffnen.“).
- **AC2 – Zusammenfassung mit Lücken (V-E4-14, V-E4-15):** Given 4 fehlende Bewertungen, 2 Prüfmerkmale mit Begründung und 1 Prüfmerkmal mit Menge 0, Then steht „4 Bewertungen fehlen.“ (Einzahl „1 Bewertung fehlt.“), gefolgt von der **vollständigen** Liste der fehlenden Bewertungen (nie gekürzt) gruppiert nach Prüfobjekt und Prüfmerkmal, jede Zeile ein Link zum Bildschirm („WC 1: Mülleimer, bestückt, geleert“); danach „2 Prüfmerkmale wurden begründet nicht bewertet.“ (nur wenn größer 0) und „1 Prüfmerkmal mit Menge 0.“ (Information, keine Warnung, nur wenn größer 0); begründete Lücken lösen keine Warnung aus; die Primäraktion heißt „Fehlende ausfüllen“ (zum ersten fehlenden Bildschirm), die sekundäre „Mit 4 fehlenden Bewertungen abschließen“ (die Seite ist die Bestätigung, kein weiterer Dialog); es gibt keine Begründungseingabe beim Abschluss.
- **AC3 – Abschließen:** Given die Zusammenfassung, When „Prüfung abschließen“ bzw. „Mit … abschließen“ betätigt wird, Then entsteht genau eine Anfrage, die Prüfung ist abgeschlossen (Zustand „Abgeschlossen“ mit Abschlusszeitpunkt), die Ansicht der Prüfung öffnet mit „Abgeschlossen am 10.12.2026, 14:32“ als Text (Fokus auf die Hauptüberschrift), **keine** Erfolgsmeldung; eine Prüfung ohne jede Bewertung ist abschließbar („30 Bewertungen fehlen.“).
- **AC4 – Abschluss gegen Schreiben:** Given der Abschluss und ein Schreibvorgang (Menge, Wert, Begründung, Sammelvorgang) laufen gleichzeitig, Then gilt genau eines: entweder ist der Schreibvorgang festgehalten und im Abschlusshinweis berücksichtigt, oder die Prüfung ist abgeschlossen und der Schreibvorgang endet mit 409 `CHECK_COMPLETED` ohne Wirkung; es gibt keinen Wert, der nach dem Abschluss entsteht.
- **AC5 – Doppelter oder veralteter Abschluss:** Given die Prüfung ist schon abgeschlossen (zweites Fenster), When abgeschlossen wird, Then 409 `CHECK_COMPLETED` ohne Wirkung; die Oberfläche meldet „Diese Prüfung wurde bereits abgeschlossen.“ und zeigt beim nächsten Schritt die Ansicht. Annahme: Der Abschluss gilt für den Stand zum Zeitpunkt der Anfrage; ändert ein Manager zwischen Anzeige und Bestätigung die Zahl der Lücken, wird nicht erneut gefragt.
- **AC6 – Ansicht abgeschlossen (nur lesbar):** Given eine abgeschlossene Prüfung, Then zeigt die Übersicht denselben Aufbau wie zuvor, aber keine Felder und keine Schaltflächen zum Erfassen; jedes Prüfmerkmal klappt sich per Aufklappen am selben Ort mit Textzeilen auf („bestückt: 2 von 3 erfüllt“, „geleert: nicht bewertet“, „Nicht bewertet: Tür verschlossen“, „Menge 0“); die Zusammenfassung (Fehlende, begründete, Menge 0) steht am Kopf; Fortschrittsbalken, „Nächste offene Bewertung“ und „Fortsetzen“ entfallen; ein Direktaufruf eines Erfassungsbildschirms oder der Zusammenfassung einer abgeschlossenen Prüfung leitet zur Ansicht (kein Fehler). Prüfer lesen eigene, Manager alle.
- **AC7 – Gleichzeitiges Abschließen in der Oberfläche:** Given die Seite eines Prüfers ist offen, während der Manager die Prüfung abschließt, When der Prüfer speichert, Then meldet die Statuszeile „Diese Prüfung wurde abgeschlossen. Ihre letzten Eingaben wurden nicht übernommen.“, die Seite wird lesend (Fokus auf Hauptüberschrift), die Eingabe bleibt zur Ansicht sichtbar bis zum Verlassen.
- **AC8 – Antwortform und Texte:** Given die Antworten, Then enthalten sie Zahlen (fehlend, begründet, Menge 0), Liste der fehlenden Bewertungen mit Namen (keine Ids als anzeigbare Werte), `completedAt`; Frontend-Codes exakt wie Backend; auf 320 px bleiben Liste, Zahlen und Aktionen vollständig (Umbruch statt Kürzung).

## Prüfung

**T3: eine neue Methode `completionExcludesConcurrentWrites` in der bestehenden Klasse `CheckRatingRepositoryIT`** (Integrationsrisiko: Zustandswechsel gegen Schreiben, `UPDATE … WHERE` auf Zustand bzw. Sperre; Fake-Repository belegt das nicht). Review Pflicht (eine Runde). Gegenproben (höchstens zwei, an erwarteter Assertion rot): (a) Zustandsbedingung/Sperre beim Schreiben entfernen → `completionExcludesConcurrentWrites` rot an „kein Wert nach Abschluss“; (b) Abschluss ohne Eigentumsprüfung (Prüfer schließt fremde Prüfung) → `CheckServiceTest.inspectorCannotCompleteForeignCheck` rot.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CheckServiceTest.completeChecksPermissionAndOwnershipBeforeLookup`; `CheckHttpSliceTest.completeRouteRequiresMembershipOwnershipAndCsrf` (Routenzeile; fremde Prüfung 404, Administrator 403) | ✖ offen |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `CheckSummaryPage.test › Doppelklick sendet einmal`, `› 503 hält Seite, Fokus auf Auslöser`, `› Fokus auf h1 nach Abschluss`; Rauchtest „US-4.17 Abschließen, Fokus auf Überschrift“ | ✖ offen |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test` (Einzahl/Mehrzahl); axe in `registry.test.tsx › covers summary and completed view`; Rauchtest „US-4.17 320 px“ | ✖ offen |
| S-SITZUNGSABLAUF, S-NICHT-MEHR-VORHANDEN | T1 (Frontend) | `CheckSummaryPage.test › 404 CHECK_NOT_FOUND mit Link zur Liste`; Sitzungsablauf zentral | ✖ offen |
| AC1, AC2 | T1, T2, T1 (Frontend), T4 | `CompletionSummaryTest.countsMissingReasonedAndQuantityZero`; `CheckHttpSliceTest.summaryListsMissingCompletely`; `CheckSummaryPage.test › Wortlaut, Einzahl, vollständige Liste, Links`; Rauchtest „US-4.17 Zusammenfassung mit Lücken“ | ✖ offen |
| AC3 | T1, T2, T4 | `CheckServiceTest.completesWithAndWithoutMissing`; `CheckHttpSliceTest.completeReturnsCompletedAt`; Rauchtest „US-4.17 Mit fehlenden abschließen“ | ✖ offen |
| AC4 | T3 | `CheckRatingRepositoryIT.completionExcludesConcurrentWrites` | ✖ offen |
| AC5 | T1, T2, T1 (Frontend) | `CheckServiceTest.completeTwiceIsRefused`; `CheckHttpSliceTest.secondCompleteReturns409CheckCompleted`; `CheckSummaryPage.test › bereits abgeschlossen` | ✖ offen |
| AC6 | T1 (Frontend), T4 | `CheckOverviewPage.test › abgeschlossen: lesbar, aufklappbar, ohne Felder und Sprungaktionen, Weiterleitung`; Rauchtest „US-4.17 Ansicht abgeschlossen, Erfassung leitet um“ | ✖ offen |
| AC7 | T1 (Frontend), T4 | `CaptureScreen.test › CHECK_COMPLETED macht die Seite lesend`; Rauchtest „US-4.17 zweites Fenster: Abschluss während Eingabe“ | ✖ offen |
| AC8 | T2, T1 (Frontend) | `CheckHttpSliceTest.summaryContainsOnlyBusinessValues`; `checks.test.ts › Abschluss: exakte Codes` | ✖ offen |

## Annahmen und offene Fragen

- Schnitt Annahme 3 (Wortlaut V-E4-14 vor UX-Entwurf). Annahme: der Abschlusszeitpunkt wird gespeichert und angezeigt; die Auswertung in E5 entscheidet, wie „fehlend“ zählt (O6).
- Sicherheit: Reihenfolge Recht, Eigentum, Zustand; kein neues Recht, aber neue Nebenläufigkeit (Review).
- Kandidat für Kennung `S-PRUEFUNG-ABGESCHLOSSEN` (US-4.12 AC9, US-4.17 AC4/AC5, US-4.18, US-4.19): beantragen, sobald US-4.17 belegt ist.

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
