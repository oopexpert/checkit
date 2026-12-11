# US-4.17: Prüfung abschließen mit Hinweis; abgeschlossene Prüfung nur lesbar

> Erste Story des Musters „Zustandswechsel der Prüfung“: ausführlich. Entscheidungen F-E4-8, V-E4-13, V-E4-14, V-E4-15; [ux-pruefung.md](ux-pruefung.md) Abschnitt 4 (Wortlaut der Zählung nach V-E4-14, Schnitt Annahme 3).

- **Status:** Done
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

**T3: die bestehende Methode `completeWaitsForConcurrentWriteAndRejectsLaterWrites` in `CheckEntryRepositoryIT`** (Integrationsrisiko: Zustandswechsel gegen Schreiben, Sperre; Fake-Repository belegt das nicht). Sie belegt (nach Review) beide Richtungen: der Abschluss wartet auf einen laufenden Schreibvorgang, und ein auf die Sperre wartender Schreiber wird nach dem Abschluss mit `CheckCompletedException` abgewiesen; alle vier Schreibpfade (Menge, Wert, Begründung, Sammelvorgang) lehnen nach dem Abschluss ab; positiver Lauf mit Prüfer-Scope.

Gegenproben (alle an der erwarteten Assertion rot, Original wiederhergestellt, Hash gleich, Belege in den Ausgabedateien `us417-probe-*`/`us417-counter-*`): (a) `FOR UPDATE` beim Abschluss entfernt → „Abschluss muss an der ersten SELECT-FOR-UPDATE-Anweisung warten“; (b) Eigentumsfilter im Dienst entfernt → `CheckLifecycleServiceTest.inspectorCannotCompleteForeignCheck` rot; (c) `requireOpen` in `putRatings` entfernt → Assertion für `putRatings` rot; (d) Zustandsprüfung vor die Sperre gelegt → Gegenrichtung rot. Rauchtest: Gegenprobe am Schritt „Parallel“ (Lesend-Umschalten entfernt) rot an „CHECK_COMPLETED-Status, lesend und Fokus auf h1“.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CheckLifecycleServiceTest.checksPermissionBeforeLookupAndParsesIdAfterPermission`, `inspectorCannotCompleteForeignCheck`, `administratorIsForbiddenBeforeCheckLookup`; `CheckHttpSliceTest.completionRouteRequiresOwnerInspectorAndMembership` (Administrator 403, fremder Prüfer 404, Nichtmitglied 404); `RouteInventoryTest` (Routenzeile); CSRF zentral | ✔ grün |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `CheckSummaryPage.test › sendet bei Doppelklick nur einmal und fokussiert nach Abschluss die Überschrift`, `› 503 hält die Seite und den Fokus auf dem Auslöser`; Rauchtest „US-4.17 Doppelklick“, „Lücken abschließen: Hinweis und h1-Fokus“ | ✔ grün |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test` (Einzahl/Mehrzahl); axe in `registry.test.tsx`; Rauchtest „US-4.17 320 px“ | ✔ grün |
| S-SITZUNGSABLAUF, S-NICHT-MEHR-VORHANDEN | T1 (Frontend), T4 | `CheckSummaryPage.test › 404 CHECK_NOT_FOUND zeigt den Link zur Prüfungsliste`; Rauchtest „US-4.17 404“; Sitzungsablauf zentral | ✔ grün |
| AC1, AC2 | T1, T2, T1 (Frontend), T4 | `CheckEntryServiceTest.getSortsUnitsItemsAndQualityNamesNaturallyAndLoadsStructureOnce` (`missingRatings`); `CheckHttpSliceTest.structureIsReleaseBasedScopedAndContainsOnlyBusinessValues`; `CheckSummaryPage.test › Wortlaut, Einzahl, vollständige Liste, Links und keine IDs`, `› zeigt Einzahl und die primäre Abschlussaktion ohne Lücken`; Rauchtest „Lücken“, „Komplett“ | ✔ grün |
| AC3 | T1, T2, T4 | `CheckLifecycleServiceTest.completesWithOrWithoutMissingRatingsAndRejectsSecondCompletion`; `CheckHttpSliceTest.structureIsReleaseBased…` (Abschluss mit `completedAt`); `CheckSummaryPage.test › ist ohne jede Bewertung abschließbar…`; Rauchtest „Leer als Manager“ | ✔ grün |
| AC4 | T3 | `CheckEntryRepositoryIT.completeWaitsForConcurrentWriteAndRejectsLaterWrites` | ✔ grün |
| AC5 | T1, T2, T1 (Frontend), T4 | `CheckLifecycleServiceTest.completesWith…`; `CheckHttpSliceTest.structureIsReleaseBased…` (zweiter Abschluss 409); `CheckSummaryPage.test › meldet bereits abgeschlossen…`; Rauchtest „Doppelklick: genau ein Abschluss, Wiederaufruf lesend“ | ✔ grün |
| AC6 | T1 (Frontend), T4 | `CheckOverview.test › abgeschlossen: lesbar, aufklappbar, ohne Felder und Sprungaktionen`; `CheckCapturePage.test › leitet den Direktaufruf einer abgeschlossenen Prüfung zur Übersicht…`; Rauchtest „Abgeschlossen: nur lesbar und Erfassung leitet um“ | ✔ grün |
| AC7 | T1 (Frontend), T4 | `CheckCapturePage.test › macht nach CHECK_COMPLETED lesend, erhält Eingaben, fokussiert die Überschrift und sendet nichts mehr`; `› führt die Weiter-Aktion am letzten Bildschirm zur Zusammenfassung`; Rauchtest „Parallel: Abschluss während Eingabe“ | ✔ grün |
| AC8 | T2, T1 (Frontend) | `CheckHttpSliceTest.structureIsReleaseBased…` (nur Fachwerte, keine Ids); `checks.test.ts › Abschluss: exakte Codes` | ✔ grün |

## Annahmen und offene Fragen

- Schnitt Annahme 3 (Wortlaut V-E4-14 vor UX-Entwurf). Annahme: der Abschlusszeitpunkt wird gespeichert und angezeigt; die Auswertung in E5 entscheidet, wie „fehlend“ zählt (O6).
- Sicherheit: Reihenfolge Recht, Eigentum, Zustand; kein neues Recht, aber neue Nebenläufigkeit (Review).
- Kandidat für Kennung `S-PRUEFUNG-ABGESCHLOSSEN` (US-4.12 AC9, US-4.17 AC4/AC5, US-4.18, US-4.19): beantragen, sobald US-4.18 oder US-4.19 sie ein zweites Mal braucht.
- Zählung nach dem Abschluss: Der Dienst schließt ab und lädt dann `entries.get` neu. Fällt dieses Laden aus (z. B. gleichzeitiges Löschen), steht die Prüfung als abgeschlossen fest, der Client sieht einen Fehler; die Wiederholung liefert 409 und die Oberfläche bietet die Ansicht (akzeptiert).

## Review (clean-code-guardian, eine Runde, 2026-12-11)

Kein kritisch. Behoben im selben Paket: A1 (hoch, drei weitere Schreibpfade nach Abschluss), A2 (Gegenrichtung der Sperre), A3 (Rechte der Route auf HTTP-Ebene), A4 (positiver Prüfer-Lauf), B1 (hoch, Rauchtest-Abschnitt lief im Volllauf mit; jetzt in `step()` übersprungen), B2 (CSS-Token der Aufklapp-Schaltfläche), B9 (Kommentar).

**Backlog (mittel/niedrig, nicht umgesetzt):** B3 `completedConflict` beim Wechsel der Prüfung zurücksetzen (nur Browser-Historie); B4 toter Zweig `detail?.state === 'COMPLETED'` in `CheckCapturePage`; B5 Strg-/Mittelklick auf „Weiter zur Zusammenfassung“ speichert nicht vorher; B6 UUID-Prüfung dreifach (`CheckLifecycleService`, `CheckEntryService`, `CheckService`) → `CheckId.parse` im Domain-Paket; B7 `Check`-Record erzwingt `state`/`completedAt` nicht wie die Datenbank; B8 Kleinigkeiten (`UPDATE … WHERE id`, `completed_at` einmal lesen, Sammeltest `completesWith…` in drei Fälle teilen).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |
| In Arbeit | 2026-12-10 21:56 | Backend, Frontend, danach Aufbau der Entwicklung ohne Docker und der Datenbasis (Auftraggeber) |
| Done | 2026-12-11 | Tests grün, Review eingearbeitet, Rauchtest-Teillauf 9/9 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | Beginn 2026-12-10 21:56, Commit siehe `git log` (nach 01:10); davon Aufbau Dev-Umgebung und Datenbasis (Auftraggeber, nicht Story-Arbeit) und mehrere hängende Befehle (`Start-Process`, siehe AGENTS.md) |
| Zeilen der Story-Datei | ca. 100 |
| Eigene AC | 8 |
| Standardkriterien (Kennungen unter „Gilt“) | 10 |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | 6 Aufträge (Backend, Frontend ×2, Rauchtest ×2, Review, Nachbesserung) plus 2 abgebrochene |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | 0 echte Produktmängel; 2 Skriptfehler (falsches Prüfmerkmal in Erwartung, bereits gespeicherter Wert beim Parallelpfad) |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 2 (Fixtures ohne `missingRatings`/Abschlusszeit; Redirect-Testaufbau); Review fand 1 Mangel, den kein Test sah: CSS-Token (B2) |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | nicht je Phase gemessen (Beginn der Story 21:56, Dateizeitpunkte: Backend-Auftrag bis ca. 22:14, Frontend bis 22:45, danach Umbau Entwicklungsumgebung); Volllauf der Welle steht aus |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | letzter Teillauf 9/9 (`smoke-us417-after-review.txt`, 21 s); Zahl der Teilläufe davor nicht aus Logs gezählt (Entwicklerbericht: mehrere, Datenbasis je Lauf frisch); Volllauf am Wellenende (US-4.17 bis 4.21) |
