# US-4.14: Sammelklick „Alle n erfüllt, weiter“ und „Übrige m erfüllt, weiter“

> Folgestory zu US-4.13 (Erfassungsbildschirm), schlank. Entscheidung V-E4-12 (Variante A) und Leitziel F-E4-11: im Regelfall ein Klick je Prüfmerkmal.

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – senkt den Aufwand im Normalfall (Menge wie Standard, alles erfüllt) auf einen Klick je Prüfmerkmal.
- **Abhängigkeiten:** US-4.13, US-4.12 ([ux-pruefung.md](ux-pruefung.md) Abschnitt 2.1)
- **Größe:** mittel (Backend: atomarer Sammelvorgang; Frontend: Schaltflächenlogik; Rauchtest-Abschnitt im Frontend-Auftrag)
- **Parallelisierbar mit:** keine (gleicher Bildschirm, Routen, Sprachdatei)

## Story

Als Prüfer möchte ich mit einem Klick alle noch leeren Qualitätsmerkmale eines Prüfmerkmals als voll erfüllt übernehmen und weitergehen, damit ich im Normalfall nichts tippen muss und abweichende Werte trotzdem einzeln eintragen kann.

## Scope

- IN: Primärschaltfläche am Erfassungsbildschirm mit Beschriftung nach Zustand; atomarer Sammelvorgang (Menge, leere Felder auf voll erfüllt) in einer Anfrage; danach Wechsel zum nächsten Bildschirm; nachträgliche Anpassbarkeit jeder Bewertung (solange offen).
- OUT: Menge 0 und Begründung (US-4.15); Fortschritt (US-4.16).

## Gilt

`S-AUTH` (wie US-4.12), `S-CSRF`, `S-DOPPELKLICK` (genau ein Sammelvorgang), `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-FOKUS-SEITENWECHSEL`, `S-I18N`, `S-A11Y`; Abgeschlossene Prüfung: 409 `CHECK_COMPLETED` wie US-4.12 AC9.

## Eigene Akzeptanzkriterien

- **AC1 – Beschriftung nennt Wirkung und Zahl:** Given Menge 3 (gültig) und drei Qualitätsmerkmale, Then heißt die Primärschaltfläche bei drei leeren Feldern „Alle 3 erfüllt, weiter“ (3 = Zahl der Qualitätsmerkmale) mit sekundärer Schaltfläche „Weiter“ (ohne Eintrag); bei einem gefüllten Feld „Übrige 2 erfüllt, weiter“ mit „Weiter“; bei allen gefüllten „Weiter“ ohne Sekundärschaltfläche; am letzten Bildschirm endet die Beschriftung auf „… zur Übersicht“ (ab US-4.17 „… zur Zusammenfassung“); die Beschriftung folgt der Menge und den Eingaben sofort („Alle 4 erfüllt, weiter“ nach Änderung der Menge auf 4).
- **AC2 – Wirkung:** Given Menge 3 vorbelegt (nicht gespeichert) und drei leere Felder, When „Alle 3 erfüllt, weiter“ betätigt wird, Then entsteht **eine** Anfrage, die Menge 3 und je Qualitätsmerkmal „3 von 3“ speichert; danach öffnet der nächste Bildschirm (Fokus auf Überschrift). Given ein Feld hat „1“ eingetippt (noch nicht gespeichert), When „Übrige 2 erfüllt, weiter“ betätigt wird, Then ist „1 von 3“ gespeichert, die anderen zwei „3 von 3“.
- **AC3 – Überschreibt nie:** Given auf dem Server steht schon ein Wert für ein Feld (z. B. in einem zweiten Fenster erfasst), Then setzt der Sammelvorgang nur die zu diesem Zeitpunkt noch leeren Felder und lässt vorhandene Werte unverändert.
- **AC4 – Alles oder nichts:** Given ein Teil des Vorgangs scheitert (ungültige Eingabe, Fehler), Then ist nichts gespeichert; die Oberfläche bleibt am Bildschirm, zeigt den Fehler nach US-4.13 AC8 am Feld, Fokus auf dem ersten fehlerhaften Feld; die Wiederholung gelingt.
- **AC5 – Menge leer oder ungültig:** Given die Menge ist leer, When die Primärschaltfläche betätigt wird, Then meldet das Mengenfeld „Menge eintragen“, der Fokus geht dorthin (die Schaltfläche bleibt aktiv), nichts wird gesendet.
- **AC6 – Nachträglich anpassbar und zurücknehmbar:** Given ein Prüfmerkmal wurde per Sammelklick erfasst, When der Prüfer den Bildschirm erneut öffnet, Then zeigt er die Werte (Primärschaltfläche „Weiter“), jedes Feld ist änderbar und leerbar (US-4.12 AC7), solange die Prüfung offen ist; eine Änderung der Menge nach dem Sammelklick folgt US-4.12 AC5 (kein stilles Anpassen der x).
- **AC7 – Menge 0:** Given Menge 0, Then wird kein Sammelklick angeboten (Primärschaltfläche „Weiter“; Beschriftung und Sonderfall „Keine Gegenstände, weiter“ folgen in US-4.15).

## Prüfung

Gegenprobe (höchstens eine, Einzeltest): Filter „nur leere Felder“ im Sammelvorgang entfernen → `CheckRatingServiceTest.bulkFillNeverOverwritesExistingValues` rot an „vorhandener Wert bleibt“. Kein T3 (dieselbe SQL-Art wie US-4.12; entscheidet `@architect` für neue SQL-Art, dann höchstens eine Methode in `CheckRatingRepositoryIT`).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CheckRatingServiceTest.bulkFillChecksPermissionAndOwnershipBeforeLookup`; `CheckHttpSliceTest.bulkRouteRequiresMembershipOwnershipAndCsrf` (Routenzeile) | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `CaptureScreen.test › Doppelklick auf Sammelklick sendet einmal`, `› 503 bleibt am Bildschirm`; Rauchtest „US-4.14 Doppelklick Sammelklick“ (ein `PUT`/`POST`) | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test` (Plural/Zahlen); axe in `registry.test.tsx › covers bulk states`; Rauchtest „US-4.14 320 px“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC1 | T1 (Frontend) | `CaptureScreen.test › Beschriftungen: alle leer, einige gefüllt, alle gefüllt, letzter Bildschirm, folgt der Menge` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC2 | T1, T2, T4 | `CheckRatingServiceTest.bulkFillSetsQuantityAndEmptyValues`; `CheckHttpSliceTest.bulkFillRoundTrip`; Rauchtest „US-4.14 Alle erfüllt, weiter“, „Übrige erfüllt, weiter“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC3 | T1 | `CheckRatingServiceTest.bulkFillNeverOverwritesExistingValues` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC4 | T1, T1 (Frontend) | `CheckRatingServiceTest.bulkFillIsAllOrNothing` (Rekorder-Fake: Fehler nach erstem Schritt, nichts bleibt); `CaptureScreen.test › Fehler beim Sammelklick bleibt am Bildschirm` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC5 | T1 (Frontend) | `CaptureScreen.test › Sammelklick ohne Menge meldet „Menge eintragen“` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC6 | T1 (Frontend), T4 | `CaptureScreen.test › erneut geöffnet zeigt Werte und Weiter`; Rauchtest „US-4.14 Wert nach Sammelklick ändern und leeren“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC7 | T1 (Frontend) | `CaptureScreen.test › Menge 0 bietet keinen Sammelklick` | ✔ grün (Rauchtest-Belege am Ende der Welle) |

## Annahmen und offene Fragen

- Frage `@architect`: Sammelvorgang als eigener atomarer Vorgang am Prüfmerkmal (Menge plus „leere Felder auf Menge“), serverseitig gegen aktuellen Bestand ausgewertet.
- Klickzahl-Beleg (Rauchtest, Zählung echter Klicks): Prüfung mit 2 Prüfmerkmalen, Standardmenge, alles erfüllt = Beginnen (2) + je Prüfmerkmal 1 Klick; sie wird im Rauchtest-Abschnitt von US-4.21 als Messwert ausgewiesen.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | 2026-12-10 19:25 bis 2026-12-10 20:07 (Zeitstempel, ohne Abzug von Unterbrechungen) |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 0 berichtet |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | Frontend 713, typecheck gruen (Orchestrator) |
