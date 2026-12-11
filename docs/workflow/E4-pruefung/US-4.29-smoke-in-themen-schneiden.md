# US-4.29: smoke.mjs grob in Themen-Dateien schneiden

> Skript-Story, **nicht klein**. Anregung des Auftraggebers (2026-12-11): ein schlankeres Rauchtest-Skript. Schritt 1 ("grob klein schneiden"); feineres Schneiden, Streichen von Dopplungen und Umbau von E2/E3 folgen nur nach Freigabe.

- **Status:** Ready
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
| AC1 | T4 | Volllauf, Schrittliste gegen Baseline | offen |
| AC2 | T4 | Zeilenzahl, `node --check` | offen |
| AC3 | T4 | Regression Datenabschnitte | offen |
| AC4 | T4 | Dateisuche, README | offen |
| AC5 | T4 | Gegenprobe in Kopie | offen |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-11 | Anregung des Auftraggebers |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | |
| Zeilen smoke.mjs vorher/nachher | 5940 / |
| Groesse smoke.mjs vorher/nachher | 602 KB / |
| Agentenuebergaben | |
| Im Browser gefundene Maengel | |
| Laufzahlen (Teillaeufe, Volllaeufe) | |
