# US-4.23: Umbau US-4.9 und US-4.10 datenbasiert

> Umbau des Altlaufs (Plan: [umbau/plan.md](umbau/plan.md), Welle 1); Skript-Story, **nicht klein**. Neue Story nach `_vorlage.md`, schlank.

- **Status:** Done
- **Etappe:** E4 Pruefung durchfuehren, Nachlauf Altlauf-Umbau
- **Prioritaet:** Should - verkuerzt den Volllauf (Retrospektive R5, F1) ohne Verlust an Pruefabdeckung
- **Abhaengigkeiten:** US-4.22
- **Groesse:** gross (Skript, Datenbasis, Gegenprobe)
- **Parallelisierbar mit:** keine (gemeinsame Dateien `smoke.mjs`, `dataset.mjs`)

## Story

Als Entwickler moechte ich, dass die Rauchtest-Abschnitte ihre Daten aus der festen Datenbasis lesen, damit der Volllauf kuerzer und die Fehlerstelle eindeutig wird.

## Scope

- IN: Mandanten `Pruefung Beginnen` (ben, cora, 0 Pruefungen) und `Pruefung Loeschen` (genau eine Pruefung); US-4.9 (2 Schritte) und US-4.10 (2 Schritte). Analyse: [umbau/analyse-b3.md](umbau/analyse-b3.md).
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
| AC1, AC2 | T4 | `--only "US-4.9 "` 2/2 (`us423-us49.out`), `--only "US-4.10 "` 2/2 (`us423-us410.out`); Regression `--data-only --basis-restored` 39/39, Datenabschnitte 38/38 in 143 s (`423-reg.txt`) | OK |
| AC3 | T4 | US-4.9: Erwartung fuer cora auf 1 verfaelscht, rot mit `Fremde Pruefierin sieht Pruefung in Liste` (`423-gp49.txt`); US-4.10: Dialogzahl, rot mit `Dialog nennt nicht exakt "1 Pruefung"`. Die erste Gegenprobe des Entwicklers wurde NICHT rot (falsche Stelle verfaelscht), der Orchestrator wiederholte sie | OK |
| AC4 | T4 | Datenbasis unveraendert gegenueber US-4.22 (`verify-dataset.mjs` im Regressionslauf gruen) | OK |
| AC5 | T4 | US-4.9 20,5 s -> 10,6 s, US-4.10 13,9 s -> 4,7 s (Teillauf Dev-Server); Volllauf in US-4.26 | OK (Teil) |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-11 | Plan umbau/plan.md |
| In Arbeit | 2026-12-11 18:00 | ein Auftrag, danach Nachpruefung durch den Orchestrator |
| Done | 2026-12-11 | Regression 39/39, beide Gegenproben rot an erwarteter Erwartung |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | Beginn 18:00, Commit siehe `git log` (ca. 40 min) |
| Zeilen der Story-Datei | |
| Eigene AC | 5 |
| Agentenuebergaben | 1 Auftrag, Nachpruefung und Gegenprobe durch den Orchestrator |
| Im Browser gefundene Maengel | 0 |
| In Sandbox/Komponententests gefundene Maengel vor dem Browser (auch 0) | 0 |
| Zeit je Phase | Auftrag ca. 25 min, Nachpruefung ca. 8 min |
| Laufzahlen (Teillaeufe aus Logdateien, Volllauf) | Teillaeufe 2 + 2 (Entwickler), Gegenprobe 1 + 1, Regression 1 (Orchestrator); kein Volllauf (Welle) |
| Zeit der Abschnitte vorher / nachher (s) | |
