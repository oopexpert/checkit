# US-4.25: Umbau US-4.15, US-4.16 datenbasiert; alte Hilfen entfernen

> Umbau des Altlaufs (Plan: [umbau/plan.md](umbau/plan.md), Welle 1); Skript-Story, **nicht klein**. Neue Story nach `_vorlage.md`, schlank.

- **Status:** Done
- **Etappe:** E4 Pruefung durchfuehren, Nachlauf Altlauf-Umbau
- **Prioritaet:** Should - verkuerzt den Volllauf (Retrospektive R5, F1) ohne Verlust an Pruefabdeckung
- **Abhaengigkeiten:** US-4.24
- **Groesse:** gross (Skript, Datenbasis, Gegenprobe)
- **Parallelisierbar mit:** keine (gemeinsame Dateien `smoke.mjs`, `dataset.mjs`)

## Story

Als Entwickler moechte ich, dass die Rauchtest-Abschnitte ihre Daten aus der festen Datenbasis lesen, damit der Volllauf kuerzer und die Fehlerstelle eindeutig wird.

## Scope

- IN: Pruefungen `fortschritt`, `fremd` u. a. im Mandanten `Erfassung`; Hilfen `prepareCheckStory`, `prepareCaptureStory`, `startCaptureStory`, `cleanCaptureStory`, `loginCheckInspector`, `removeCheckStoryUsers` entfallen. Analyse: [umbau/analyse-b3.md](umbau/analyse-b3.md).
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
| AC1, AC2 | T4 | `--only "US-4.15 "` 2/2 (`us415.log`), `"US-4.16 "` 2/2 (`us416.log`); Regression `--data-only --basis-restored` auf dem endgueltigen Stand 49/49, Datenabschnitte 48/48 in 173 s (`425-reg.txt`) | OK |
| AC3 | T4 | US-4.16: Sollwert `status === 404` auf 200, rot mit `Fremder Pruefer erhielt nicht 404 CHECK_NOT_FOUND` (`gp416.log`); US-4.15: `reasonedItems === 1` auf 2, rot mit `Begruendung fehlt in der Uebersichtsdatenstruktur` (`gp415.log`); Originale per Textsuche unveraendert | OK |
| AC4 | T4 | Datenbasis unveraendert gegenueber US-4.22; `verify-dataset.mjs` im Regressionslauf gruen | OK |
| AC5 | T4 | US-4.15 19,0 s -> 8,4 s, US-4.16 22,4 s -> 11,6 s (Teillaeufe Dev-Server). Alte Hilfen (`prepareCheckStory`, `removeCheckStoryUsers`, `loginCheckInspector`, `prepareCaptureStory`, `startCaptureStory`, `cleanCaptureStory`, `waveCheckUsers`) entfernt; Grep: 0 Treffer; der Entwickler hatte sie nur auskommentiert, der Orchestrator loeschte den Block (137 Zeilen) und wiederholte die Regression. Volllauf in US-4.26 | OK (Teil) |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-11 | Plan umbau/plan.md |
| In Arbeit | 2026-12-11 19:25 | ein Auftrag, Nacharbeit (toter Block) durch den Orchestrator |
| Done | 2026-12-11 | Regression 49/49 |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | Beginn 19:25, Commit siehe `git log` (ca. 35 min) |
| Zeilen der Story-Datei | |
| Eigene AC | 5 |
| Agentenuebergaben | 1 Auftrag, Nacharbeit durch den Orchestrator |
| Im Browser gefundene Maengel | 0 |
| In Sandbox/Komponententests gefundene Maengel vor dem Browser (auch 0) | 0 |
| Zeit je Phase | Auftrag ca. 25 min, Nacharbeit und Regression ca. 10 min |
| Laufzahlen (Teillaeufe aus Logdateien, Volllauf) | 8 Laeufe des Entwicklers (2 Teillaeufe, 1 Diagnose, 2 Gegenproben, 2 Regressionen), 1 Regression des Orchestrators; kein Volllauf (Welle) |
| Zeit der Abschnitte vorher / nachher (s) | |
