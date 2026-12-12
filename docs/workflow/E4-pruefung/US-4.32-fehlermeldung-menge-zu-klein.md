# US-4.32: Fehlermeldung "Menge zu klein" nennt den richtigen Wert und die richtige Zeile

> Folge der manuellen Abnahme E4 (Befund 4). Nur Frontend, klein. Gleiche Datei wie US-4.31, daher danach.

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Nachlauf (Bedienung der Erfassung)
- **Priorität:** Should - eine irreführende Fehlermeldung kostet Zeit vor Ort.
- **Abhängigkeiten:** US-4.13, US-4.31 (Dateikonflikt)
- **Größe:** klein (nur Frontend, eine Funktion, kein neues Recht, keine neue SQL-Art, kein neues Interaktionsmuster; Rauchtest-Abschnitt nicht nötig, ein Komponententest genügt; Budget 30 Minuten)
- **Parallelisierbar mit:** US-4.33

## Story

Als Prüfer möchte ich, wenn ich die Menge unter einen schon eingetragenen Wert setze, die Zeile und den Wert genannt bekommen, die das verhindern, damit ich weiß, was ich korrigieren muss.

## Scope

- IN: `validationMessage` für `QUANTITY_BELOW_VALUES` in `CheckCapturePage.tsx` (Zeile 579): Der Text nennt die Zeile mit dem **größten** Wert und diesen Wert (heute: größter Wert, aber die ERSTE Zeile mit einem Wert); der Stand umfasst auch lokal noch nicht gesendete Werte (US-4.20).
- OUT: Layout (US-4.31), Backend.

## Gilt

`S-I18N` (bestehender Schlüssel `checks.capture.errors.QUANTITY_BELOW_VALUES`), `S-A11Y` (bestehende Fehlerzuordnung).

## Eigene Akzeptanzkriterien

- **AC1 - Richtige Zeile und Wert:** Given Geruch 3, Sichtbar 1,5, Vollständig leer, When die Menge auf 2,5 gesetzt wird und der Server mit `QUANTITY_BELOW_VALUES` antwortet, Then lautet der Fehler: Die Menge kann nicht unter 3 liegen; bei "Geruch" sind 3 erfüllt eingetragen.
- **AC2 - Gleiche Werte:** Given zwei Zeilen mit demselben größten Wert, Then wird die erste dieser Zeilen genannt (reihenfolgestabil).
- **AC3 - Lokale Werte:** Given ein lokal gespeicherter, noch nicht gesendeter Wert ist der größte, Then wird dieser genannt (Anzeigestand, nicht Serverstand).
- **AC4 - Dezimalformat:** Der Wert erscheint mit Dezimalkomma (3, 1,5).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 bis AC4 | T1 | Komponententest in `CheckCapturePage.test.tsx` (neuer Test, mit Gegenprobe: alte Logik muss rot werden) | ✔ geprüft |
| S-I18N, S-A11Y | T1 | bestehende Tests | ✔ geprüft |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-12 05:25 | aus der Abnahme geschnitten |
| In Progress (**Beginn**) | 2026-12-12 05:47 | nach US-4.31 (gleiche Datei) |
| Done (**Commit**) | 2026-12-12 08:25 | zusammen mit US-4.31 committet (gleiche Datei CheckCapturePage.tsx, nicht trennbar) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | ca. 10 Minuten Entwicklerauftrag (05:47 bis 05:57), Commit gemeinsam mit US-4.31 |
| Agentenübergaben | 1 |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser | 1 (Testaufbaufehler bei AC3, korrigiert); Gegenprobe: 3 Tests rot mit alter Logik |
