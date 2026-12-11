# US-4.28: Umbau US-4.3, US-4.2, US-4.4 datenbasiert; Volllauf Welle 2

> Umbau des Altlaufs (Plan: [umbau/plan.md](umbau/plan.md), Welle 2); Skript-Story, **nicht klein**. Neue Story nach `_vorlage.md`, schlank.

- **Status:** Done
- **Etappe:** E4 Pruefung durchfuehren, Nachlauf Altlauf-Umbau
- **Prioritaet:** Should - verkuerzt den Volllauf (Retrospektive R5, F1) ohne Verlust an Pruefabdeckung
- **Abhaengigkeiten:** US-4.27
- **Groesse:** gross (Skript, Datenbasis, Gegenprobe)
- **Parallelisierbar mit:** keine (gemeinsame Dateien `smoke.mjs`, `dataset.mjs`)

## Story

Als Entwickler moechte ich, dass die Rauchtest-Abschnitte ihre Daten aus der festen Datenbasis lesen, damit der Volllauf kuerzer und die Fehlerstelle eindeutig wird.

## Scope

- IN: Mandanten `Freigabe Profile`, `Freigabe Aendern` (Konto cora als Managerin), `Freigabe Fremd`; Volllauf, Messung, Protokoll. Analyse: [umbau/analyse-b2.md](umbau/analyse-b2.md).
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
| AC1, AC2 | T4 | Teillaeufe: US-4.3 5/5 (`us43-partial.txt`), US-4.2 4/4 (`us42-smoke.out`), US-4.4 3/3 (`us44-smoke-final.out`); Regression `--data-only --basis-restored` 69/69, Datenabschnitte 68/68 in 254 s (`us44-regression.out`); Volllauf Welle 2: 255/255 in 366 s (`volllauf-umbau-w2b.txt`) | OK |
| AC3 | T4 | US-4.3: Dialogtext "ohne Versionen" (rot mit `Dialog nennt unerwartet Versionen`); US-4.2: `includes(Version 2)` auf `Version 3` (rot mit `Zeitlimit: US-4.2 Dialog nennt Version 2`); US-4.4: Mandantengrenze-Text verfaelscht (rot am Schritt `US-4.4 Mandantengrenze Freigabe`); jeweils Kopie geloescht | OK |
| AC4 | T4 | Datenbasis in diesem Teil unveraendert (Abzug vom 11.12. 20:5x); `verify-dataset.mjs` im Regressionslauf gruen | OK |
| AC5 | T4 | Teillaeufe (Dev-Server, bei erhoehter Last): US-4.3 11,9 -> 6,0 s, US-4.2 14,4 -> 29,2 s (vier Schritte, Kette Version 1 bis 3), US-4.4 20,0 -> 18,2 s. Volllauf Welle 2: 255 Schritte, 366 s (Welle 1: 390 s, Baseline 507 s), Altlauf 180 Schritte/230 s, Datenabschnitte 68/123 s | OK |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-11 | Plan umbau/plan.md |
| In Arbeit | 2026-12-11 20:55 | erster Auftrag (alle drei Abschnitte) ohne belastbares Ergebnis, zurueckgesetzt; danach drei Auftraege je Abschnitt (Commits da974ca, bdc841a, f499e45) |
| Done | 2026-12-11 | Volllauf Welle 2: 255/255 |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | 20:55 bis 22:26 (ca. 1 h 30; davon ca. 35 min verloren im ersten, zu grossen Auftrag) |
| Zeilen der Story-Datei | |
| Eigene AC | 5 |
| Agentenuebergaben | 4 Auftraege (1 verworfen) |
| Im Browser gefundene Maengel | 0 Produktmaengel; 1 Lastfehler (US-4.21 unter Last), 1 Absturz des Rauchtest-Prozesses ohne Meldung im ersten Volllaufversuch (Ursache nicht gefasst, nicht reproduziert) |
| In Sandbox/Komponententests gefundene Maengel vor dem Browser (auch 0) | 0 |
| Zeit je Phase | Teil 1 (US-4.3) 21:25 bis 21:48, Teil 2 (US-4.2) bis 22:09, Teil 3 (US-4.4) bis 22:26; Volllauf 22:31 bis 22:38 (zweiter Versuch) |
| Laufzahlen (Teillaeufe aus Logdateien, Volllauf) | 2 Volllaufversuche (1 Absturz, 255/255); Regressionslaeufe 5 (3 Teile + 2 des Orchestrators); 4 Gegenproben |
| Zeit der Abschnitte vorher / nachher (s) | |
