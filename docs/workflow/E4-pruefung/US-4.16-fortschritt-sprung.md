# US-4.16: Fortschrittsbalken, „Nächste offene Bewertung“, Fortsetzen an der letzten Position

> Folgestory zu US-4.13, schlank. Entscheidungen F-E4-11 (Fortschrittsbalken ja), V-E4-16 (Übersicht mit Sprung und „Zum nächsten Fehlenden“).

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – ohne Fortschritt und Sprung bleibt unklar, was noch fehlt (das Altsystem hatte beides nicht).
- **Abhängigkeiten:** US-4.15 (Zustände), US-4.13, US-4.11; [ux-pruefung.md](ux-pruefung.md) Abschnitt 3; Schnitt Annahme 2
- **Größe:** mittel (Backend: Zählung und letzte Position; Frontend: Balken, Sprung, Übersicht; Rauchtest-Abschnitt im Frontend-Auftrag)
- **Parallelisierbar mit:** keine

## Story

Als Prüfer möchte ich jederzeit sehen, wie viel der Prüfung erledigt ist, und mit einem Klick zur nächsten offenen Bewertung springen oder dort fortsetzen, wo ich aufgehört habe, damit ich nichts vergesse und nicht suchen muss.

## Scope

- IN: Fortschritt „12 von 30 erledigt“ (erledigt = bewertet oder begründet unbewertet, Annahme 2) mit Balken am Erfassungsbildschirm (Kopf) und in der Übersicht; Fortschritt je Prüfobjekt („2 von 6 erledigt“) und je Prüfmerkmal in der Übersicht; Schaltfläche „Nächste offene Bewertung“; „Fortsetzen“ in der Übersicht; Zahlen aus der Strukturantwort (eine Berechnung auf dem Server).
- OUT: Zusammenfassung mit Fehlendenliste (US-4.17); Auswertung (E5).

## Gilt

`S-AUTH` (wie US-4.11), `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL` (Sprung fokussiert die Hauptüberschrift), `S-I18N`, `S-A11Y`; nur lesend, `S-CSRF` und `S-DOPPELKLICK` nicht anwendbar.

## Eigene Akzeptanzkriterien

- **AC1 – Balken und Text:** Given 30 notwendige Bewertungen, davon 10 bewertet und 2 begründet unbewertet, Then zeigt der Kopf des Erfassungsbildschirms und der Übersicht „12 von 30 erledigt“ als Text und einen Balken mit zugänglichem Namen „Fortschritt der Prüfung“ (Text trägt die Aussage, der Balken ist Zusatz; Zahlen mit Bezugswort); Menge 0 zählt die Qualitätsmerkmale des Prüfmerkmals als erledigt; eine leere Prüfung zeigt „0 von 30 erledigt“; bei reduzierter Bewegung gibt es keine Animation, der Zustand bleibt bestehen.
- **AC2 – Aktualisierung:** Given der Prüfer speichert, leert oder nimmt etwas zurück, Then folgt Balken und Zahl ohne Neuladen (aus der Antwort oder durch Neuberechnung), der Text springt nicht (reservierter Platz) und die Änderung ist für Hilfstechnik wahrnehmbar (Statusbereich).
- **AC3 – Fortschritt in der Übersicht:** Given die Übersicht, Then trägt jedes Prüfobjekt „2 von 6 erledigt“ und jedes Prüfmerkmal „3 von 3 erledigt“ bzw. „offen“ als Wort (nie nur Farbe oder Symbol); die Zahlen stimmen mit der Summe im Kopf überein.
- **AC4 – Nächste offene Bewertung:** Given der Prüfer ist an Position 5 von 12 Bildschirmen und Bildschirme 3, 7 und 9 haben fehlende Bewertungen, When er „Nächste offene Bewertung“ betätigt, Then öffnet Bildschirm 7 (ab der aktuellen Position, am Ende wieder von vorn: von Position 9 aus Bildschirm 3); „fehlend“ heißt Zustand „fehlend“ (begründet unbewertete gelten nicht); sind alle erledigt, ist die Schaltfläche nicht vorhanden; der Fokus liegt auf der Hauptüberschrift des Ziels.
- **AC5 – Fortsetzen:** Given die Prüfung wird erneut geöffnet, When „Fortsetzen“ in der Übersicht betätigt wird, Then öffnet der erste Bildschirm mit fehlender Bewertung ab dem zuletzt bearbeiteten Prüfmerkmal (abgeleitet aus der Erfassung, geräteunabhängig, keine zusätzliche Speicherung durch den Prüfer); bei leerer Prüfung der erste Bildschirm; sind alle erledigt, entfällt die Aktion.
- **AC6 – Rechte und Eigentum:** wie US-4.11 AC6; 320 px: Kopf, Balken und Schaltfläche bleiben vollständig erhalten (nur Anordnung wechselt).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T1, T2 | `CheckProgressServiceTest.checksPermissionAndOwnershipBeforeLookup`; `CheckHttpSliceTest.structureProgressRequiresMembership` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-FEHLER-SERVER, S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `CaptureScreen.test › Sprung fokussiert h1`; Rauchtest „US-4.16 Nächste offene Bewertung“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers progress states`; Rauchtest „US-4.16 320 px“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC1, AC3 | T1, T2, T1 (Frontend), T4 | `ProgressTest.countsDoneAsRatedOrReasoned`, `.quantityZeroCountsAsDone`; `CheckHttpSliceTest.structureContainsProgressNumbers`; `CheckOverviewPage.test › Zahlen und Wörter je Ebene`; Rauchtest „US-4.16 Fortschritt“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC2 | T1 (Frontend) | `CaptureScreen.test › Balken folgt Speichern und Leeren, Statusbereich` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC4 | T1 (Frontend), T4 | `nextMissing.test › ab Position, am Ende von vorn, ignoriert begründet unbewertet, nichts offen`; Rauchtest „US-4.16 Sprung“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC5 | T1, T1 (Frontend) | `ProgressTest.lastEditedPositionIsDerivedFromData`; `CheckOverviewPage.test › Fortsetzen` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC6 | T2, T4 | `CheckHttpSliceTest.foreignCheckIsNotFoundOnStructure` (bestehend, erweitert); Rauchtest „US-4.16 320 px“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |

## Annahmen und offene Fragen

- Annahme 2 (erledigt statt bewertet). Frage `@architect`: „zuletzt bearbeitet“ aus Änderungsstempeln der Erfassungszeilen ableiten (bestehende Spalten, keine neue Migration vorgesehen).
- Gegenprobe: keine (nur lesend, keine Schutzfunktion).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | 2026-12-10 19:50 bis 2026-12-10 20:20 (Zeitstempel, ohne Abzug von Unterbrechungen) |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 0 berichtet |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | Frontend 717, typecheck/build Exit 0 |
