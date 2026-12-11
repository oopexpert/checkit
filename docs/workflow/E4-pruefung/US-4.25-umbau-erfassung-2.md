# US-4.25: Umbau US-4.15, US-4.16 datenbasiert; alte Hilfen entfernen

> Umbau des Altlaufs (Plan: [umbau/plan.md](umbau/plan.md), Welle 1); Skript-Story, **nicht klein**. Neue Story nach `_vorlage.md`, schlank.

- **Status:** Ready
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
| AC1, AC2 | T4 | Teillauf je Abschnitt gegen frische Datenbasis | offen |
| AC3 | T4 | Gegenprobe in Kopie | offen |
| AC4 | T4 | `verify-dataset.mjs` | offen |
| AC5 | T4 | Ausgabedateien Teil-/Volllauf | offen |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-11 | Plan umbau/plan.md |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | |
| Zeilen der Story-Datei | |
| Eigene AC | 5 |
| Agentenuebergaben | |
| Im Browser gefundene Maengel | |
| In Sandbox/Komponententests gefundene Maengel vor dem Browser (auch 0) | |
| Zeit je Phase | |
| Laufzahlen (Teillaeufe aus Logdateien, Volllauf) | |
| Zeit der Abschnitte vorher / nachher (s) | |
