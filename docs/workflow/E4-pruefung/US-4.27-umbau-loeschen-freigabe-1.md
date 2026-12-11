# US-4.27: Umbau US-4.6, US-4.5, US-4.1 datenbasiert

> Umbau des Altlaufs (Plan: [umbau/plan.md](umbau/plan.md), Welle 2); Skript-Story, **nicht klein**. Neue Story nach `_vorlage.md`, schlank.

- **Status:** Done
- **Etappe:** E4 Pruefung durchfuehren, Nachlauf Altlauf-Umbau
- **Prioritaet:** Should - verkuerzt den Volllauf (Retrospektive R5, F1) ohne Verlust an Pruefabdeckung
- **Abhaengigkeiten:** US-4.26
- **Groesse:** gross (Skript, Datenbasis, Gegenprobe)
- **Parallelisierbar mit:** keine (gemeinsame Dateien `smoke.mjs`, `dataset.mjs`)

## Story

Als Entwickler moechte ich, dass die Rauchtest-Abschnitte ihre Daten aus der festen Datenbasis lesen, damit der Volllauf kuerzer und die Fehlerstelle eindeutig wird.

## Scope

- IN: Mandanten `Alles Loeschen`, `Freigabe Erst`, `Freigabe Loeschen`; Seed-Erweiterung Freigabe je Profil (aus Grundlage). Analyse: [umbau/analyse-b2.md](umbau/analyse-b2.md).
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
| AC1, AC2 | T4 | Teillaeufe des Entwicklers: US-4.6 3/3, US-4.5 1/1, US-4.1 4/4 (`us427-us46/us45/us41.out`); Regression `--data-only --basis-restored` auf dem endgueltigen Stand 57/57, Datenabschnitte 56/56 in 182 s (`427-reg3.txt`) | OK |
| AC3 | T4 | Entwickler lieferte keine gueltige Gegenprobe (Bericht ungueltig). Orchestrator: US-4.6 Sollwert `status === 204` auf 200, rot mit `US-4.6 erwartet genau ein DELETE 204, erhielt 1/204`; US-4.1 `before + 1` auf `+ 2`, rot mit `US-4.1 Konflikt muss genau einen POST ergeben, erhielt 1` (`427-gp46.txt`, `427-gp41.txt`); Kopien geloescht | OK |
| AC4 | T4 | Abzug neu (seed.ps1 160 s, 377 API-Aufrufe), `verify-dataset.mjs` im Regressionslauf gruen. Gefunden: der Abzug war nach der letzten Aenderung an `freigabe.mjs` veraltet (verify meldete `Alles Loeschen/loeschenMandant missing 1`); der Entwickler hatte weder neu geseedet noch gelaufen | OK |
| AC5 | T4 | US-4.1 8,7 s -> 11,0 s (4 statt 1 Schritt; Doppelklick, Konflikt, 320 px sind neu getrennt), US-4.5 8,3 s -> 2,7 s, US-4.6 6,9 s -> 5,0 s (Teillaeufe). Volllauf in US-4.28 | OK (Teil) |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-11 | Plan umbau/plan.md |
| In Arbeit | 2026-12-11 20:00 | ein Auftrag; danach Nacharbeit durch den Orchestrator (alte Altlauf-Bloecke entfernt, Soll-Text, Abzug neu, Gegenproben) |
| Done | 2026-12-11 | Regression 57/57 |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | Beginn 20:00, Commit siehe `git log` (ca. 2 h, davon ca. 1 h Nacharbeit) |
| Zeilen der Story-Datei | |
| Eigene AC | 5 |
| Agentenuebergaben | 1 Auftrag, Nacharbeit durch den Orchestrator |
| Im Browser gefundene Maengel | 0 Produktmaengel; Skript: alte Altlauf-Schritte mit gleichem Praefix wurden in Phase 3 mitgezogen (Doppelung), falscher Soll-Text im Dialog, veralteter Abzug |
| In Sandbox/Komponententests gefundene Maengel vor dem Browser (auch 0) | 0 |
| Zeit je Phase | Auftrag ca. 55 min, Nacharbeit und Laeufe ca. 65 min (Seed 160 s, Regression 3,7 min) |
| Laufzahlen (Teillaeufe aus Logdateien, Volllauf) | Entwickler: 3 Teillaeufe, 1 Regression; Orchestrator: 2 Gegenproben, 2 Regressionen (eine abgebrochen: falscher Soll-Text bzw. veralteter Abzug), 1 Seed; kein Volllauf (Welle) |
| Zeit der Abschnitte vorher / nachher (s) | |
