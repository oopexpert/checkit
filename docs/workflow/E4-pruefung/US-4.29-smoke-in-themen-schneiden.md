# US-4.29: smoke.mjs grob in Themen-Dateien schneiden

> Skript-Story, **nicht klein**. Anregung des Auftraggebers (2026-12-11): ein schlankeres Rauchtest-Skript. Schritt 1 ("grob klein schneiden"); feineres Schneiden, Streichen von Dopplungen und Umbau von E2/E3 folgen nur nach Freigabe.

- **Status:** Done
- **Etappe:** E4 Pruefung durchfuehren, Nachlauf Skript-Pflege
- **Prioritaet:** Should - das Skript hat 5940 Zeilen und 602 KB in einer Datei; jede Story fasst dieselbe Datei an
- **Abhaengigkeiten:** US-4.28
- **Groesse:** gross
- **Parallelisierbar mit:** keine (aendert `smoke.mjs`)

## Story

Als Entwickler moechte ich, dass das Rauchtest-Skript in Dateien nach Themen zerlegt ist, damit ich je Story nur eine kleine Datei lesen und aendern muss und Aenderungen sich nicht mehr in einer 600-KB-Datei treffen.

## Scope

- IN: `smoke.mjs` bleibt Einstieg (Argumente, Phasen, Ergebnis). Hilfsfunktionen und gemeinsamer Zustand wandern nach `scripts/smoke/lib/`, die Schritte nach `scripts/smoke/sections/<thema>.mjs` (je Datei `export async function run(ctx)`), grob in die 12 Bloecke der Ablauffolge (Kopf/Hilfen, E2 Mandanten, E2 Benutzer/Manager, E2 Schema, E2 Loeschen, E2 Pruefer/Demo, E3 Profile 1-5, E3 Rest, E4 Versionierung, E4 Abschluss, E4 Pruefung, Abschluss/Aufraeumen). Verhalten unveraendert.
- OUT: Schritte aendern, streichen oder zusammenlegen; E2/E3 auf die Datenbasis umstellen; feinere Aufteilung je Story.

## Gilt

`S-A11Y`, `S-I18N` unveraendert (kein Produktcode).

## Eigene Akzeptanzkriterien

- **AC1 - Gleiche Schrittfolge:** Given der Volllauf vor und nach dem Schnitt auf frischem Stack, Then ist die geordnete Liste (Status und Schrittname) identisch zu `baseline-schritte.txt` (255 Schritte, Lauf `volllauf-umbau-w2b-sicher.txt`), und das Ergebnis ist `255/255`.
- **AC2 - Kleinere Dateien:** Given das Ergebnis, Then hat `smoke.mjs` hoechstens ca. 1000 Zeilen und jede Datei unter `sections/` hoechstens ca. 700 Zeilen; `node --check` aller Dateien gruen.
- **AC3 - Teillaeufe unveraendert:** Given `--only "<Praefix> " --login <konto>` und `--data-only --basis-restored`, Then verhalten sie sich wie vorher (Regression Datenabschnitte 69/69 gegen frische Datenbasis).
- **AC4 - Keine Altlast:** Given das Ergebnis, Then liegen keine Kopien, Hilfsskripte oder auskommentierten Bloecke im Repo (`Get-ChildItem scripts\\smoke -Recurse -Filter "_*"` leer); die README beschreibt die neue Struktur.
- **AC5 - Gegenprobe:** Ein bestehender Sollwert in einer ausgelagerten Datei wird in einer Kopie verfaelscht und der Schritt wird an genau dieser Assertion rot.

## Pruefung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T4 | Volllauf nach Teil 1 (`vl429a-sicher.txt`) und nach Stufe C (`vl3c-sicher.txt`): je `255/255`, geordnete Schrittliste identisch zur Baseline (Skriptvergleich: `identische geordnete Liste: true`); statisch 258 `step()`-Namen gleich Original | OK |
| AC2 | T4 | `smoke.mjs` 5940 -> 81 Zeilen; `sections/` 12 Dateien (205 bis 794 Zeilen, die zwei groessten `e2-loeschen` 794 und `e4-abschluss` 703 liegen knapp ueber dem Richtwert 700 und bleiben); `lib/` neun Dateien (34 bis 328 Zeilen); `node --check` aller Dateien gruen, U+FFFD 0 | OK (Abweichung: zwei Abschnitte > 700) |
| AC3 | T4 | `--data-only --basis-restored` je Stufe 69/69 (`429reg4.txt`, `smoke-us429-data*.out`, `v3b-p4.txt`, `3c-reg2.txt`), Teillauf `US-4.20` 7/7 | OK |
| AC4 | T4 | `Get-ChildItem scripts\smoke -Recurse -Filter "_*"` leer; README um Abschnitt "Skriptstruktur (US-4.29)" ergaenzt; Hilfsskripte des Entwicklers (`run-429*.ps1`, `split429-work.mjs`) aus `scripts/` entfernt | OK |
| AC5 | T4 | Teil 1: Sollwert `status === 404` in `sections/e4-pruefung.mjs` auf 200, rot mit `Fremder Pruefer erhielt nicht 404 CHECK_NOT_FOUND`; Stufe A: Startwert `browserDead` in `lib/state.mjs`; Stufe B: `--basis`-Validierung in `lib/config.mjs`; Stufe C: Escape-Taste in `lib/ui.mjs` auf Tab, rot mit `US-4.10 Escape erhaelt Mandant`; jeweils Hash vorher gleich nachher | OK |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-11 | Anregung des Auftraggebers |
| In Arbeit | 2026-12-11 23:00 | Teil 1 (Abschnitte, Commit 0788096), Stufe A (737aaf6), Stufe B (9fe2edb), Stufe C (069d587) |
| Done | 2026-12-12 | Volllauf 255/255 |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | ca. 4,5 h (23:00 bis 03:26), davon ca. 2 h in verworfenen Auftraegen |
| Zeilen smoke.mjs vorher/nachher | 5940 / 81 (plus 12 Abschnitte, 9 lib-Dateien) |
| Groesse smoke.mjs vorher/nachher | 602 KB / ca. 6 KB |
| Agentenuebergaben | 12 Auftraege (davon 5 verworfen oder ohne belastbares Ergebnis: Schnittwerkzeug v1, Installation v1, lib in einem Auftrag, Stufe C erster Versuch, Stufe C Fortsetzung abgebrochen); Stufe C wurde vom Orchestrator aus dem Arbeitsstand des Entwicklers geprueft und uebernommen |
| Im Browser gefundene Maengel | 0 Produktmaengel; 3 Schnittfehler (Schatten `profileName`, Zustand als Abbild, abgeschnittenes Programmende) |
| Laufzahlen (Teillaeufe, Volllaeufe) | 2 Docker-Volllaeufe (255/255), ca. 12 Regressionslaeufe der Datenabschnitte (5 rot: 3 durch Schnittfehler, 2 durch Umgebung), 4 Gegenproben |
