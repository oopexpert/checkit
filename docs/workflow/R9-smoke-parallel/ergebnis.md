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

## Nachtrag: Ursache gefunden und behoben (2026-12-21)

Die wiederkehrenden roten Schritte (`US-2.24`, `US-2.25`, `US-2.26`, `US-3.11`) hatten EINE Ursache, belegt per Ereignisprotokoll mit erzwungener Verzoegerung der Typantwort (nicht durch CPU-Drosselung, die allein keinen Schritt rot machte): Auf der Seite "Pruefobjekt" sprangen "Pruefmerkmal entfernen" und "Pruefobjekt loeschen" nach unten bzw. oben, sobald die Kategorie-Typen eintrafen (Formular erschien oder entfiel). Der Rauchtest-Klick traf dann den Container (`EVT click div.site-content`). Das ist auch fuer echte Nutzer ein Fehlklick-Risiko (UI-Standard 7, "Stable layout"). `US-3.11` hatte eine zweite Ursache im Skript (Typauswahl beim Laden deaktiviert, Eingaben gingen ins Leere).

Korrektur: `CheckElementsSection` zeichnet bis zum ersten Eintreffen der Typen nur Ueberschrift und Ladehinweis; Formular, Liste und die Gefahrenzone ("Pruefobjekt loeschen") erscheinen gemeinsam danach und bleiben an ihrer Stelle. Neuer Komponententest (vor der Korrektur rot) und neuer Rauchtest-Schritt `E2 anna US-2.24 Layout bleibt stabil ...` (rot am alten Stand, gruen danach). Skriptseitig wartet `US-3.11` auf die aktivierte Typauswahl, `openUnit` auf das stabile Signal. Neu: Option `--cpu-throttle <Faktor>` (Stabilitaetspruefung ohne Parallellauf).

Messung danach (Docker-Stack, 4 Worker, Versatz 10 s): 6 Laeufe in Folge gruen (H1 voll `356/356` in 177 s, H2 bis H6 nur Daten `348/348` in 174 bis 177 s). Vorher bei gleicher Konfiguration 4 von 7 gruen (Zufallswahrscheinlichkeit fuer sechs Gruene bei damaliger Quote: ca. 3 %). Serieller Lauf zum Vergleich: 494 s.

Offen: zwei Abstuerze eines Workers ohne Fehlerausgabe (Exit `3221226505` = 0xC0000409) in Lauf D und G6, in den sechs Laeufen danach keiner. Ursache nicht geklaert. Weitere Seiten mit demselben Muster (nur gemeldet, nicht geaendert): `ProfileDetailPage.tsx:181/223`, `QualityElementTypesSection.tsx:157/166`, `ClientRenamePage.tsx:163/189` (vermutlich unkritisch).

## Nachtrag: Paralleler Lauf als Standard (2026-12-22)

Auf Entscheidung des Auftraggebers ist `-Workers 4 -Stagger 10` jetzt der Standard von `run-isolated.ps1` und `run-parallel.mjs`; die fruehere Entscheidung "Standard 1" ist damit abgeloest. Parallellauf ist zu bevorzugen, bis Hinweise auf Instabilitaet vorliegen; erst dann `-Workers 1` (seriell) und Ursache klaeren. Belege: 13 frische Volllaeufe in Folge mit 4 Workern unter Node 26.15.1 waren gruen (je `356/356`; Laufzeiten 184850 bis 194968 ms). Der harte Worker-Abbruch (`0xC0000409`) bleibt ungeklaert.