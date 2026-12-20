# R9: Paralleler Rauchtest, Ergebnis der Messreihe (2026-12-20)

Bezug: `unabhaengigkeit.md` (Analyse), README `scripts/smoke/README.md` ("Worker-Modus"). Alle Laeufe: frischer Docker-Stack `checkitsmoke` (`run-isolated.ps1`), 6 logische Prozessoren, Frontend unveraendert seit dem letzten Build. Ausgabedateien liegen unter `%TEMP%\opencode\par-docker-*.txt` (fluechtig, hier nur die Zeilen).

## Messreihe

| Lauf | Umfang | Worker | Versatz | Ergebnis | Wanduhr |
|---|---|---|---|---|---|
| S | voll (Vortest, Datenbasis, Datenabschnitte) | 1 (seriell, neuer Code) | - | 355/355 | 494 s |
| A | voll | 4 | 10 s | 355/355 | 261 s |
| B | Datenbasis + Datenabschnitte | 4 | 10 s | 347/347 | 241 s |
| E | dto. | 4 | 10 s | 347/347 | 239 s |
| F1 | dto. | 4 | 10 s | 347/347 | 216 s |
| F2 | dto. | 4 | 10 s | 346/347, rot: `E2 anna US-2.25 Zuordnung mit Pruefmerkmal blockiert ...` (Zeitlimit "Pruefmerkmal-Loeschdialog") | 206 s |
| F3 | dto. | 4 | 10 s | 346/347, rot: `E2 anna US-2.24 Pruefmerkmal entfernen -> Dialogfokus ...` (Zeitlimit "Pruefmerkmal-Bestaetigungsdialog") | 229 s |
| F4 | dto. | 4 | 10 s | 345/347, rot: 2 Schritte `US-3.11 Dezimal ...` (Zeitlimit "Dezimaltyp auswaehlen: Auswahl uebernommen") | 252 s |
| C | dto. | 6 | 5 s | 344/347, rot: 3 Schritte `US-3.11 Dezimal ...` | 205 s |
| D | dto. | 3 | 10 s | 257/260, Worker w2 abgestuerzt (Exit `3221226505` = 0xC0000409, keine Fehlerausgabe), rot: `US-2.24 Pruefmerkmal entfernen ...` | 246 s |

Die Schrittmengen waren in allen vollstaendigen Laeufen identisch mit dem seriellen Lauf (346 Datenschritte, Vollstaendigkeitspruefung des Starters, 14 Node-Tests, 3 Gegenproben).

## Bewertung

- **Gewinn:** 4 Worker sparen rund die Haelfte (261 s statt 494 s voll, 216 bis 252 s statt ca. 470 s nur Daten). Mehr als 4 bringt auf diesem Rechner (6 Prozessoren) nichts mehr (6 Worker: 205 s, aber rot).
- **Zuverlaessigkeit: nicht ausreichend.** Bei 4 Workern waren 4 von 7 Laeufen gruen. Die roten Stellen sind keine Zufallstreffer in beliebigen Schritten, sondern kehren wieder: drei Schritte, die auf eine Oberflaechenreaktion warten (Dialog oeffnet, Auswahl wird uebernommen): `US-2.24`, `US-2.25`, `US-3.11`. Im seriellen Lauf waren sie in allen Laeufen des Tages gruen. Das ist ein Lastsignal: die Schritte haben eine Zeitabhaengigkeit, die unter Last sichtbar wird. Ob die Ursache im Test (Klick trifft ein sich neu aufbauendes Element) oder in der Oberflaeche (Zustand geht bei spaetem Neuladen verloren) liegt, ist NICHT geklaert.
- Der Absturz von Worker w2 in Lauf D (0xC0000409) ist ein Einzelereignis ohne Erklaerung.
- Regel: Zeitlimits nicht erhoehen, Ursache beheben (AGENTS.md).

## Entscheidung

`-Workers` bleibt Standard 1 (seriell). Der parallele Modus ist als Werkzeug vorhanden (`run-isolated.ps1 -Workers 4 -Stagger 10`), aber nicht Standard und nicht als Abnahme zu verwenden, bis die drei Schritte unter Last stabil sind. Naechster Schritt: Ursache der drei lastabhaengigen Schritte klaeren (Vorschlag: Reproduktion per CPU-Drosselung des Browsers, `Emulation.setCPUThrottlingRate`, statt per Parallellauf).
