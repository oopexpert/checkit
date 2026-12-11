# US-4.24: Umbau US-4.12 bis US-4.14 datenbasiert

> Umbau des Altlaufs (Plan: [umbau/plan.md](umbau/plan.md), Welle 1); Skript-Story, **nicht klein**. Neue Story nach `_vorlage.md`, schlank.

- **Status:** Done
- **Etappe:** E4 Pruefung durchfuehren, Nachlauf Altlauf-Umbau
- **Prioritaet:** Should - verkuerzt den Volllauf (Retrospektive R5, F1) ohne Verlust an Pruefabdeckung
- **Abhaengigkeiten:** US-4.23
- **Groesse:** gross (Skript, Datenbasis, Gegenprobe)
- **Parallelisierbar mit:** keine (gemeinsame Dateien `smoke.mjs`, `dataset.mjs`)

## Story

Als Entwickler moechte ich, dass die Rauchtest-Abschnitte ihre Daten aus der festen Datenbasis lesen, damit der Volllauf kuerzer und die Fehlerstelle eindeutig wird.

## Scope

- IN: Mandant `Erfassung` mit eigenem Profil (WC 10 ohne Standardmenge, 6 Bewertungen) und je Interaktion einer Pruefung; US-4.12, US-4.13, US-4.14. Analyse: [umbau/analyse-b3.md](umbau/analyse-b3.md).
- OUT: andere Abschnitte (siehe Plan, Abschnitt 2); keine Aenderung an Produktcode ausser echten Maengeln aus dem Lauf.

## Gilt

`S-A11Y` und `S-I18N` unveraendert (Bildschirme ungeaendert).

## Eigene Akzeptanzkriterien

- **AC1 - Datenbasis statt Selbstanlegen:** Given frisch eingespielte Datenbasis, When die umgestellten Abschnitte per `--only "<Praefix> "` laufen, Then sind alle Schritte gruen und es wird kein Mandant, Benutzer oder Profil im Abschnitt angelegt (Ausnahme: Interaktion, die der Abschnitt ausdruecklich pruefen soll, laut Analyse).
- **AC2 - Abdeckung bleibt:** Given der bisherige Abschnitt, Then bleiben alle Interaktionen (Dialoge, Doppelklick, Fehlerpfade, 320 px, Rechte, Fokus) als benannte Schritte erhalten; entfallene Einrichtungs- und Aufraeumschritte stehen mit Begruendung im Verlauf.
- **AC3 - Gegenprobe:** Given hoechstens zwei Schutz-Assertions der Abschnitte (Kopie, nie im Original), Then werden sie an der erwarteten Assertion rot; Original per Textsuche unveraendert.
- **AC4 - Datenbasis konsistent:** `node scripts/smoke/verify-dataset.mjs` ist gruen, der Abzug `basis.dump` ist neu erzeugt und `datasetHash` passt.
- **AC5 - Messung:** Zeit der umgestellten Abschnitte vorher (Lauf 4) und nachher steht im Messblock; der Volllauf der Welle nennt Schrittzahl und Laufzeit.

## Pruefung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1, AC2 | T4 | `--only "US-4.12 "` 1/1, `"US-4.13 "` 3/3, `"US-4.14 "` 2/2 (`us424-412/413/414.log`); Regression `--data-only --basis-restored` 45/45, Datenabschnitte 44/44 in 166 s (`us424-regression.log`) | OK |
| AC3 | T4 | US-4.14: `savedValues.Sichtbar === 1` auf 2 verfaelscht, rot mit `Sammelklick ueberschrieb Bestand oder liess Felder offen` (`us424-counter14.log`); US-4.13: Mengenfehlertext "Hoechstens 3" auf "Hoechstens 4", rot am Schritt `Wert ueber Menge` mit Zeitlimit `exakter Mengenfehler und Fokus auf Bewertungsfeld` (`424-gp413.txt`, vom Orchestrator wiederholt, weil die Probe des Entwicklers eine eigene Zusatz-Assertion getroffen hatte) | OK |
| AC4 | T4 | Datenbasis unveraendert gegenueber US-4.22; `verify-dataset.mjs` im Regressionslauf gruen | OK |
| AC5 | T4 | US-4.12 17,5 s -> 3,2 s, US-4.13 19,0 s -> 11,4 s, US-4.14 19,3 s -> 7,3 s (Teillaeufe Dev-Server); Volllauf in US-4.26 | OK (Teil) |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-11 | Plan umbau/plan.md |
| In Arbeit | 2026-12-11 18:42 | ein Auftrag (Rueckgabe brach ab, Sitzung fortgesetzt), Gegenprobe 4.13 durch den Orchestrator |
| Done | 2026-12-11 | Regression 45/45 |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | Beginn 18:42, Commit siehe `git log` (ca. 40 min) |
| Zeilen der Story-Datei | |
| Eigene AC | 5 |
| Agentenuebergaben | 2 (Auftrag, Nachlieferung des Berichts), Gegenprobe durch den Orchestrator |
| Im Browser gefundene Maengel | 0 |
| In Sandbox/Komponententests gefundene Maengel vor dem Browser (auch 0) | 0 |
| Zeit je Phase | Auftrag ca. 30 min, Nachpruefung und Gegenprobe ca. 6 min |
| Laufzahlen (Teillaeufe aus Logdateien, Volllauf) | 3 Teillaeufe, 1 Regression, 2 Gegenproben (Entwickler, eine ungueltig) + 1 (Orchestrator); kein Volllauf (Welle) |
| Zeit der Abschnitte vorher / nachher (s) | |
