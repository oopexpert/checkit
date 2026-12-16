# R7: Retrospektive Umbau des Rauchtests auf die Datenbasis (Wellen 1 bis 6, 2026-12-15/16)

Grundlage: `docs/workflow/R6-tempo-massnahmen/protokoll.md` (Abschnitte 5a, Wellen 1 bis 6, Messungen aus Ausgabedateien der Volllaeufe), `git log`, Berichte der Entwicklerauftraege. Zahlen sind aus den Protokollen uebernommen, nicht neu gemessen. Nicht gemessen: Token-Kosten, Wartezeit des Auftraggebers, Zeit je Auftrag ausser der von den Entwicklern selbst gemeldeten Start-/Endzeit.

## 1. Befunde mit Zahlen

| Nr | Befund | Zahl / Beleg | Unsicherheit |
|---|---|---|---|
| F1 | Der Umbau brachte KEINEN Zeitgewinn im Volllauf. | Volllauf 310,7 s (nach Welle 5) -> 328,8 s (nach Welle 6, 299/299). Basislinie vor R6: 376 bis 378 s; 315,5 s nach Option F (Passwort-Hash). Der Selbstaufbau-Lauf (120 s) entfiel, die Datenabschnitte wuchsen von 181 s auf 318 s. | je 1 bis 2 Laeufe; Schwankung ca. +-10 s |
| F2 | Der einzige echte Hebel war der Datenlauf ohne Selbstaufbau-Lauf, solange er noch existierte. | `-Scope data` 187,0 s gegen 310,7 s (-40 %) in Welle 5; nach Welle 6 spart `-Scope data` nur noch den Vortest (ca. 10 s). | |
| F3 | Der Nutzen liegt in Entkopplung, nicht in Zeit: je Abschnitt Teillauf ohne Kette, kein Zufallsnamen-/Aufraeumcode, kein Abzug `vor-aufraeumen`. | 6 Dateien mit Altlauf-Code geloescht, `restore-snapshot.ps1` entfernt, 7 Datenmodule und 5 Konten neu; Seed 737 statt 606 Aufrufe (304 s). | Entkopplung nicht in Zeit gemessen |
| F4 | Entwicklerauftraege ueberschritten ihr Zeitbudget haeufig. | Welle 3: 97 min (Budget 30); Welle 6: Paket 1 40 min (30), 2a 50 min in zwei Anlaeufen (25), 4 zwei Anlaeufe, 12 erster Anlauf ohne Ergebnis zurueckgesetzt. Ab Paket 5 meist 18 bis 25 min. | Zeiten aus Berichten der Entwickler |
| F5 | Haeufigste Ursache roter oder ungueltiger Laeufe: Schrittnamen ohne `DATA_SECTIONS`-Praefix. | 5 Pakete betroffen (3, 6, 10, 11, 12a); Teillauf gruen, Volllauf rot; jeweils erst im Volllauf des Orchestrators sichtbar. | |
| F6 | Zweithaeufigste Ursache: Erwartungswerte aus Plan/Altschritt statt aus der Oberflaeche. | Welle 3 Teil C (falscher Zaehler, Meldungsform), Paket 4 (alte Adresse `/clients/<Name>/rename` zeigt Managern `Keine Berechtigung`), Paket 5a (Dialogtext `sein 2` statt `sein 1`), Paket 11 (Startseitentext). | |
| F7 | Gegenproben der Entwickler waren oft ungueltig oder nicht abgeschlossen. | In 8 von 20 Paketen/Teilen fehlte der gruene Nachlauf oder der Sollwert wurde nicht ersetzt ("NICHT ERSETZT") bzw. die Probe wurde an anderer Stelle rot (Paket 4, 5a, 5b, 6, 7, 10 G1, 11 G2). Mit dem Werkzeug (Regex-Ersatz, frische Basis, Hash, gruener Lauf) in einem Aufruf entfiel das ab Paket 8. | grobe Zaehlung aus den Berichten |
| F8 | Orchestrator-Pruefung am Beleg fand Mangel, die der Bericht nicht nannte. | Altblock nur per `return` deaktiviert (Paket 4), fehlender `ctx`-Name `smokeDir` (Volllauf nach 12b: Vortest rot / Datenbasis nicht bereit), `US-2.16` nicht registriert (Paket 6), Behauptung "Grep 0 Treffer" ohne Beleg (Paket 2a). | |
| F9 | Zwei Produktmaengel kamen durch den Umbau ans Licht. | Anlegeformular Pruefprofil fokussierte die Ueberschrift statt des Namensfelds (reproduzierbar); Fokusverlust in `QualityElementTypesSection` bei Zwischenantwort (sporadisch ca. 1 von 15 Laeufen, jetzt 3 gruene Volllaeufe in Folge, kein Beweis). Offen: Ausloeser des zweiten Ladezyklus in `ProfileDetailPage`, gleiches Fokusmuster in `CategoryCreatePage` u. a. (ungeprueft). | |
| F10 | Ein Startfehler des Docker-Stacks blieb ungeklaert. | 1 von 4 Abschluss-Volllaeufen: `ERR_CONNECTION_REFUSED` nach 10 s trotz drei `healthy`-Containern; Port antwortete kurz danach mit 200. | 1 Auftreten |

## 2. Ergebnisse

### Projektspezifisch

| Nr | Ergebnis | Abnahmekriterium | Ort | Stand |
|---|---|---|---|---|
| E1 | Praefixpruefung als Werkzeug | `node scripts/smoke/tools/check-prefixes.mjs` meldet 0 Verstoesse; liefert bei absichtlich nicht registriertem Schrittnamen Exit 1 | `scripts/smoke/tools/check-prefixes.mjs`, Regel in `AGENTS.md` | umgesetzt, 0 Verstoesse am aktuellen Stand; negative Probe nicht gefahren |
| E2 | Gegenprobe und Kette als Werkzeuge | `tools\gegenprobe.ps1` ergibt rot an der verfaelschten Assertion, gleicher Hash, gruenen Lauf; `tools\kette.ps1` fuehrt frische Basis + Teillaeufe aus | `scripts/smoke/tools/`, Regel in `AGENTS.md` | umgesetzt; Probelauf `US-3.2`: rot `Zeitlimit: NAME_TAKEN ...`, Hash gleich, gruen 3/3 |
| E3 | Erwartungswerte aus der Oberflaeche, Adressregel fuer Manager | Regel in `AGENTS.md` Lehren Rauchtest-Umbau | `AGENTS.md` | umgesetzt |
| E4 | Namensabgleich der `ctx`-Namen (ein fehlender Name zeigt sich nur im Lauf) | Skript meldet fehlende Namen; der Volllauf nach einer Aufraeumung scheitert nicht mehr an `ctx` | noch nicht im Repository (lag in `%TEMP%`, importiert alle Module und braucht `SMOKE_ADMIN_START_PASSWORD`-Attrappe) | offen: eigenes kleines Werkzeug, Hypothese |
| E5 | Wartebedingung in `run-isolated.ps1` auf HTTP-Antwort der Frontend-URL statt nur Containerstatus | 10 Volllaeufe in Folge ohne `ERR_CONNECTION_REFUSED` im ersten Schritt | `scripts/smoke/run-isolated.ps1` | offen, erst beim zweiten Auftreten (Regel "Sporadisches Rot") |
| E6 | Produktbefunde aus F9 abarbeiten | Auslöser des zweiten Ladezyklus geklaert; `CategoryCreatePage` und Geschwister geprueft | Backlog | offen |
| E7 | Kommentare in `sections/*.mjs`, die geloeschte Dateien nennen (16 Treffer) | Select-String auf `e3-profile-1-5`, `e3-rest-nachlauf`, `e3-matrix-nachlauf`, `aufraeumen-datenbasis`, `Altlauf` ohne Treffer | `scripts/smoke/sections/` | offen (Kleinschritt) |

### Uebergreifend (nur nach Erprobung in einem weiteren Vorhaben)

Hypothesen, nicht uebernommen: (a) Bei einem Umbau vieler gleichartiger Pruefschritte pro Paket EIN Werkzeug fuer "Pruefschritt verfaelschen, rot sehen, wiederherstellen, gruen sehen" bereitstellen, statt es jedem Entwicklerauftrag selbst bauen zu lassen (F7, Wirkung: ungueltige Gegenproben von 8 auf 0 ab Paket 8). (b) Eine mechanische Konsistenzpruefung zwischen Registrierung und Schrittnamen vor jeder Abnahme (F5). (c) Erwartungswerte aus der laufenden Anwendung uebernehmen, nicht aus dem Plan (F6). Herkunft: R6/R7, Wellen 3 bis 6. Nichts davon wird ohne Anweisung in das Setup-Repository `agent-setup` geschrieben.

## 3. Wirkung messen

Basislinie: Volllauf 328,8 s, 299 Schritte, Teillauf je Abschnitt 1 bis 40 s. Auswertung nach drei vergleichbaren Stories mit Rauchtest-Abschnitt (E4-Stories): Zahl der Volllaeufe je Welle, Zahl roter Volllaeufe mit Ursache "Praefix/Registrierung/ctx" (Ziel dieser Werkzeuge: 0), Zahl nachgeholter Gegenproben durch den Orchestrator. Keine Zielwerte vorab.

## 4. Was gekuerzt werden darf

Nichts gekuerzt. Der Selbstaufbau-Lauf wurde nicht aus Zeitgruenden, sondern wegen Kopplung entfernt; die Browser-Abnahme blieb vollstaendig (299 Schritte). Die Doppelungen, die im Plan als Streichkandidaten standen (Mandantengrenze, Mandant nicht mehr vorhanden, Aufraeumen und Mandant loeschen), wurden gestrichen, weil je eine andere Stelle dieselbe Aussage belegt (Belege im Protokoll, Welle 6, Pakete 2b/4); sie hatten im Altlauf keinen Mangel gefunden (Protokoll R5: kein roter Altlauf mit Produktfehler).

## 5. Ergebnis fuer das Setup-Repository

Nichts zu uebernehmen, bis die Hypothesen (a) bis (c) in einem weiteren Vorhaben erprobt sind.
