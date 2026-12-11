# US-4.22: Umbau Grundlage (cora, Profile, group, loginAs) und US-4.8/4.11 datenbasiert

> Umbau des Altlaufs (Plan: [umbau/plan.md](umbau/plan.md), Welle 1); Skript-Story, **nicht klein**. Neue Story nach `_vorlage.md`, schlank.

- **Status:** Done
- **Etappe:** E4 Pruefung durchfuehren, Nachlauf Altlauf-Umbau
- **Prioritaet:** Should - verkuerzt den Volllauf (Retrospektive R5, F1) ohne Verlust an Pruefabdeckung
- **Abhaengigkeiten:** keine (Plan umbau/plan.md)
- **Groesse:** gross (Skript, Datenbasis, Gegenprobe)
- **Parallelisierbar mit:** keine (gemeinsame Dateien `smoke.mjs`, `dataset.mjs`)

## Story

Als Entwickler moechte ich, dass die Rauchtest-Abschnitte ihre Daten aus der festen Datenbasis lesen, damit der Volllauf kuerzer und die Fehlerstelle eindeutig wird.

## Scope

- IN: Mandant `Pruefung Anzeige` mit Entwurfsprofil; Grundlage laut Plan Abschnitt 3; US-4.8 (3 Schritte) und US-4.11 (2 Schritte) laufen aus der Datenbasis. Analyse: [umbau/analyse-b3.md](umbau/analyse-b3.md).
- OUT: andere Abschnitte (siehe Plan, Abschnitt 2); keine Aenderung an Produktcode ausser echten Maengeln aus dem Lauf.

## Gilt

`S-A11Y` und `S-I18N` unveraendert (Bildschirme ungeaendert).

## Eigene Akzeptanzkriterien

- **AC1 - Datenbasis statt Selbstanlegen:** Given frisch eingespielte Datenbasis, When die umgestellten Abschnitte per `--only "<Praefix> "` laufen, Then sind alle Schritte gruen und es wird kein Mandant, Benutzer oder Profil im Abschnitt angelegt (Ausnahme: Interaktion, die der Abschnitt ausdruecklich pruefen soll, laut Analyse).
- **AC2 - Abdeckung bleibt:** Given der bisherige Abschnitt, Then bleiben alle Interaktionen (Dialoge, Doppelklick, Fehlerpfade, 320 px, Rechte, Fokus) als benannte Schritte erhalten; entfallene Einrichtungs- und Aufraeumschritte stehen mit Begruendung im Verlauf.
- **AC3 - Gegenprobe:** Given hoechstens zwei Schutz-Assertions der Abschnitte (Kopie, nie im Original), Then werden sie an der erwarteten Assertion rot; Original per Textsuche unveraendert.
- **AC4 - Datenbasis konsistent:** `node scripts/smoke/verify-dataset.mjs` ist gruen, der Abzug `basis.dump` ist neu erzeugt und `datasetHash` passt.
- **AC5 - Messung:** Zeit der umgestellten Abschnitte vorher (Lauf 4) und nachher steht im Messblock; der Volllauf der Welle nennt Schrittzahl und Laufzeit.

## Zusatz zum Scope (Entscheidung Orchestrator und Auftraggeber, 2026-12-11)

- Die Datenbasis wurde thematisch modularisiert (`scripts/smoke/dataset/*.mjs`, Fassade `dataset.mjs`, Hash ueber das ganze Verzeichnis; Anregung des Auftraggebers) und in einem Rutsch fuer die ganze Welle 1 erweitert (vier Mandanten, Konto `cora`, mehrere Profile je Mandant), damit der Abzug nur einmal neu entsteht.
- Im Lauf gefundene und behobene Skriptmaengel (alle belegt): (1) `step()` rief die Vorbereitung bei jedem Schritt statt nur beim Abschnittswechsel auf und setzte das Netz zurueck (US-4.20 "Netz zurueck" rot, reproduzierbar 2 von 2); (2) bei rotem Schritt "Datenbasis verifizieren" stellten sich die Datenschritte endlos wieder zurueck (Node-Prozess 3,4 GB, Gegenprobe: Lauf endet nach 55 ms mit `FAIL Datenabschnitte uebersprungen`); (3) `verify-dataset.mjs` braucht inzwischen ca. 28 s und scheiterte am Limit von 30 s (jetzt 120 s); (4) Aufraeumen eines Hilfsskripts (`Page.removeScriptToEvaluateOnNewDocument`) darf den Schritt nicht rot machen (1 von ca. 10 Laeufen "Script not found"); zusaetzlich fiel der Vite-Dev-Server nach Backend-Neustarts aus (`ERR_CONNECTION_REFUSED`, Stolperstein b).

## Pruefung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1, AC2 | T4 | `--only "US-4.8 "` 3/3 (`us48-final.txt`), `--only "US-4.11 "` 2/2 (`us411-final.txt`); Regression aller Datenabschnitte `--data-only --basis-restored` 35/35 (`data-regression.txt`, Datenabschnitte 34/34 in 134 s im Dev-Server) | OK |
| AC3 | T4 | Gegenprobe US-4.8 (Administrator-Navigation: rot mit `Administrator sieht keinen Navigationspunkt Pruefungen`), US-4.11 (Reihenfolge: rot mit `Pruefobjekte nicht natuerlich sortiert`), Hash-Schutz (neue Dateiliste aendert sich, alte nicht), Endlosschleife (Lauf endet nach 55 ms); Originale per Textsuche unveraendert, Kopien geloescht | OK |
| AC4 | T4 | `verify-dataset.mjs`: `Ergebnis: Datenbasis in Ordnung` (28 bis 31 s); Gleichheitsvergleich der 15 Exporte alt/neu: gleich; Abzug neu (seed 131 s, 321 API-Aufrufe) | OK |
| AC5 | T4 | Abschnitte US-4.8 und US-4.11 vorher 28,1 s (Lauf 4, Docker), nachher 9,6 s im Teillauf (Dev-Server, Regression 12,1 s); Volllauf der Welle steht in US-4.26 aus | OK (Teil) |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-11 16:39 | Plan umbau/plan.md |
| In Arbeit | 2026-12-11 16:40 | Teil A (Grundlage, Datenbasis), Teil B (Modularisierung), Teil C (US-4.8, 4.11) in drei Auftraegen |
| Done | 2026-12-11 | Regression 35/35, Gegenproben rot an erwarteter Erwartung |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | Beginn 16:40, Commit siehe `git log` (ca. 80 min; davon ca. 30 min Diagnose der Regression aus Teil A) |
| Zeilen der Story-Datei | |
| Eigene AC | 5 |
| Agentenuebergaben | 3 Auftraege (Teil A, B, C), 1 Korrektur durch den Orchestrator |
| Im Browser gefundene Maengel | 0 Produktmaengel; 4 Skriptmaengel (siehe Zusatz) |
| In Sandbox/Komponententests gefundene Maengel vor dem Browser (auch 0) | 0 |
| Zeit je Phase | Teil A bis ca. 17:05; Regressionsdiagnose 17:06 bis 17:35; Teil B 17:22 bis 17:29; Teil C 17:40 bis 17:56 |
| Laufzahlen (Teillaeufe aus Logdateien, Volllauf) | Regressionslaeufe der Datenabschnitte 7 (davon 3 rot: Gruppenfehler, Vite weg, Endlosschleife), 6 Wiederholungen US-4.20; Volllauf keiner (Welle) |
| Zeit der Abschnitte vorher / nachher (s) | |
