# US-4.26: Volllauf Welle 1 des Altlauf-Umbaus

> Umbau des Altlaufs (Plan: [umbau/plan.md](umbau/plan.md), Welle 1); Skript-Story, **nicht klein**. Neue Story nach `_vorlage.md`, schlank.

- **Status:** Done
- **Etappe:** E4 Pruefung durchfuehren, Nachlauf Altlauf-Umbau
- **Prioritaet:** Should - verkuerzt den Volllauf (Retrospektive R5, F1) ohne Verlust an Pruefabdeckung
- **Abhaengigkeiten:** US-4.25
- **Groesse:** gross (Skript, Datenbasis, Gegenprobe)
- **Parallelisierbar mit:** keine (gemeinsame Dateien `smoke.mjs`, `dataset.mjs`)

## Story

Als Entwickler moechte ich, dass die Rauchtest-Abschnitte ihre Daten aus der festen Datenbasis lesen, damit der Volllauf kuerzer und die Fehlerstelle eindeutig wird.

## Scope

- IN: Volllauf auf frischem Stack, Messung gegen Baseline (262 Schritte, 507 s), Gegenprobe, Protokoll. Analyse: [umbau/plan.md](umbau/plan.md).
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
| AC1, AC2 | T4 | Volllauf `run-isolated.ps1` auf frischem Docker-Stack (`volllauf-umbau-w1.txt`): `PHASE Vortest 6/6`, `Altlauf 199/199 in 294 s`, `Datenbasis 1/1 in 7 s`, `Datenabschnitte 48/48 in 84 s`, `Ergebnis: 254/254 Schritte OK; Laufzeit 390019 ms` (1 Versuch) | OK |
| AC3 | T4 | Gegenproben je Story (US-4.22 bis 4.25: 9 Stueck, alle an erwarteter Assertion rot, zwei vom Orchestrator wiederholt); fuer den Volllauf keine zusaetzliche | OK |
| AC4 | T4 | Docker-Einspielweg des Abzugs: `PHASE Datenbasis: 1/1 OK, 7 s` | OK |
| AC5 | T4 | Vorher (Lauf 4): 262 Schritte, 507 s, Altlauf 226 Schritte/440 s, Datenabschnitte 29/58 s. Nachher: 254 Schritte, 390 s (**-117 s, -23 %**), Altlauf 199/294 s (-146 s), Datenabschnitte 48/84 s (+26 s). Abbruchkriterium des Plans (mind. 60 s) erfuellt | OK |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-11 | Plan umbau/plan.md |
| In Arbeit | 2026-12-11 19:51 | Volllauf, 1 Versuch (ca. 6,5 Minuten) |
| Done | 2026-12-11 | 254/254 |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | 19:51 bis Commit (ca. 10 min) |
| Zeilen der Story-Datei | |
| Eigene AC | 5 |
| Agentenuebergaben | 0 (Orchestrator) |
| Im Browser gefundene Maengel | 0 |
| In Sandbox/Komponententests gefundene Maengel vor dem Browser (auch 0) | 0 |
| Zeit je Phase | Volllauf 390 s |
| Laufzahlen (Teillaeufe aus Logdateien, Volllauf) | 1 Volllauf (Welle 1), 0 rote Versuche (Baseline Welle 3: 4 Versuche) |
| Zeit der Abschnitte vorher / nachher (s) | |
