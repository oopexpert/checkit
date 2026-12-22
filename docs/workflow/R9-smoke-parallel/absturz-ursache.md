# R9: Abbruch eines parallelen Rauchtest-Workers

## Ausgangsbefund

- Die vier [dokumentierten Abbrüche](auftrag-worker-absturz.md#3-befund-belegt) betreffen den Node-Worker: `3221226505` (`0xC0000409`), keine Worker-Abschlusszeile und kein stderr. Der Windows-Status bezeichnet einen harten Abbruch und allein weder die auslösende Komponente noch einen konkreten Speicherfehler.
- Zwei Fälle waren bei `US-4.20`, zwei an anderen Stellen. Die jeweils nächste Aktion ist aus der Schrittfolge abgeleitet. Aus den historischen Logs lässt sich kein aktiver Browserbefehl zum Abbruchzeitpunkt bestimmen.
- Der Starter erkennt den Abbruch bereits als Fehler und meldet zudem die fehlenden Schritte. Ein Neustart mitten in einem Abschnitt wäre nicht sicher: Die Schritte verändern gemeinsam die Testdatenbank, der Browserzustand geht verloren und die Anzahl fertiger Schritte sagt nicht, welche Nebenwirkungen der unterbrochene Schritt schon hatte. Einige Abschnitte bilden außerdem Ketten (`scripts/smoke/lib/parallel.mjs`).

## Messaufbau

Windows 11, Chrome `159.0.8154.108`, eigener Docker-Stack `checkitsmoke` mit frischer Datenbasis je Lauf, sechs Worker, fünf Sekunden Startversatz. Ausgangslaufzeit Node `v24.15.0`. Die optionale Ablaufspur schreibt Schrittbeginn/-ende und lediglich Namen und Kennungen der lokalen Browserbefehle, keine Nachrichteninhalte. Sie kann wegen ihrer synchronen Dateizugriffe das Timing beeinflussen. Die Vergleichslaufzeit Node `v22.24.0` wurde separat bezogen und nur für den Rauchtest-Prozess ausgewählt.

## Messwerte

Die Rohlogs liegen in `%TEMP%\opencode` (fluechtig); gekuerzt (nur Ergebnis-, Phasen-, Worker- und Fehlerzeilen) stehen sie in `belege/r9-ursache-ergebniszeilen.txt`, die kleinen Serien- und Pruefdateien vollstaendig in `belege/`. Die Laufzeit in der Ergebniszeile enthält den laufenden Rauchtest, aber nicht das anfängliche Hochfahren des Stacks.

| Node | Log | Ergebniszeile |
|---|---|---|
| 24.15.0 | `r9-diag-20261221-180009-1.log` | `Ergebnis: 347/348 Schritte OK; Laufzeit 159790 ms.` |
| 24.15.0 | `r9-diag-20261221-180009-2.log` | `Ergebnis: 348/348 Schritte OK; Laufzeit 147994 ms.` |
| 24.15.0 | `r9-diag-20261221-180009-3.log` | `Ergebnis: 347/348 Schritte OK; Laufzeit 177374 ms.` |
| 24.15.0 | `r9-diag-20261221-180009-4.log` | `Ergebnis: 348/348 Schritte OK; Laufzeit 165537 ms.` |
| 24.15.0 | `r9-diag-20261221-180009-5.log` | `Ergebnis: 348/348 Schritte OK; Laufzeit 165354 ms.` |
| 24.15.0 | `r9-diag-20261221-180009-6.log` | `Ergebnis: 348/348 Schritte OK; Laufzeit 161585 ms.` |
| 24.15.0 | `r9-diag-20261221-180009-7.log` | `Ergebnis: 348/348 Schritte OK; Laufzeit 161766 ms.` |
| 24.15.0 | `r9-diag-20261221-180009-8.log` | `Ergebnis: 348/348 Schritte OK; Laufzeit 164443 ms.` |
| 22.24.0, voll | `r9-compare-20261221-180855-1.log` | `Ergebnis: 356/356 Schritte OK; Laufzeit 158215 ms.` |
| 22.24.0, Daten | `r9-compare-20261221-180855-2.log` | `Ergebnis: 347/348 Schritte OK; Laufzeit 156296 ms.` |
| 24.15.0, ohne Spur | `r9-baseline-20261221-183201-1.log` | `Ergebnis: 348/348 Schritte OK; Laufzeit 151000 ms.` |
| 24.15.0, ohne Spur | `r9-baseline-20261221-183201-2.log` | `Ergebnis: 348/348 Schritte OK; Laufzeit 149445 ms.` |
| 24.15.0, ohne Spur | `r9-baseline-20261221-183201-3.log` | `Ergebnis: 348/348 Schritte OK; Laufzeit 149465 ms.` |
| 24.15.0, ohne Spur | `r9-baseline-20261221-183201-4.log` | `Ergebnis: 348/348 Schritte OK; Laufzeit 151254 ms.` |

**Node 24 mit Ablaufspur:** 0/8 harte Abbrüche, 6/8 grüne Läufe. Der letzte Browserbefehl eines hart abgebrochenen Workers wurde damit nicht erfasst. Bei einer hypothetischen konstanten Abbruchrate von 1/5 blieben acht unabhängige Läufe mit rund 17 % Wahrscheinlichkeit abbruchfrei; die geringe historische Stichprobe erlaubt keine belastbare Schätzung der Rate.

**Node 22 ohne Ablaufspur:** 0/2 harte Abbrüche, 1/2 grüne Läufe. Der zweite Lauf beendete die geplante Zehnerserie: `US-4.17 Abgeschlossen: nur lesbar und Erfassung leitet um` meldete `Begründetes Nichtbewerten fehlt im Lesemodus`; die anschließend erfasste Seite enthielt genau den gesuchten Text. Worker w6 endete mit Exit `1`, alle 347 Datenschritte erschienen. Das belegt einen weiteren zeitabhängigen Prüffehler, aber keine Verbesserung oder Verschlechterung der Absturzrate durch die Node-Version.

**Node 24 ohne Ablaufspur:** 0/4 harte Abbrüche, 4/4 grüne Läufe. Damit gibt es auch für die Ausgangsversion ohne die möglichen Timing-Effekte der Diagnose eine abbruchfreie Reihe. Über alle drei Reihen: **0/14 harte Abbrüche, 11/14 grüne Läufe**. Diese 14 Läufe haben unterschiedliche Einstellungen und zählen nicht als einheitliche Nachweisserie.

## Getrennte Befunde: US-4.17 und US-4.20

Im ersten und dritten Lauf der Diagnose meldete der Browser nach der Navigation auf `WC 10: Tür` vorübergehend oder dauerhaft noch Menge `2` statt `1`. Der Zähler war vorhanden, das Fehlerbanner leer. Der Worker beendete in beiden Fällen regulär mit Exit `1`, alle 347 Datenschritte erschienen. Diese Fehlschläge sind daher keine Wiederholung von `0xC0000409`.

Die Wiederholung mit einer Diagnosekopie des alten Rauchtests hatte in sechs Einzelläufen jeweils `7/7` grün (`r9-visible-observe-20261221-185736.series.txt`). Unter Last trat der Fehler im dritten Sechs-Worker-Lauf wieder auf (`r9-visible-observe-parallel-20261221-190120.3.log`: `Ergebnis: 346/347 Schritte OK; Laufzeit 151617 ms.`). Am Zielpfad las die alte Prüfung zunächst Menge `2`, nach einem Render-Frame `1`, im nächsten Frame weiterhin `1`. Der Browser war weiterhin offline, der Zähler blieb bei `4 Änderungen noch nicht gesendet`, die Fehlerbanner blieben leer. `CheckCapturePage.tsx` verwendet das Mengenfeld weiter und initialisiert den Feldwert nach einem Prüfmerkmalwechsel in einem React-Effekt. Damit ist die zu frühe Prüfung für den reproduzierten Fall belegt.

In `scripts/smoke/sections/e4-abschluss.mjs` wartet US-4.17 nun auf die sichtbare, exakte Begründung am richtigen Zielpfad. Die anschließende Prüfung auf ein leeres und schreibgeschütztes Mengenfeld bleibt bestehen. US-4.20 wartet vor dem Erfassen des Zielzustands auf Zielpfad, Menge `1` und Bewertungsfeld. Die anschließende Prüfung von Menge, lokalem Zähler und fehlendem Fehlerbanner findet weiterhin vor der Netzrückkehr statt. Beide verwenden das vorhandene Zeitlimit.

Gegenproben auf einer Kopie, jeweils mit frischer Datenbasis (`r9-visible-counter-20261221-190958.1-US-4.17.log` bzw. `…1-US-4.20.log`): Falscher Begründungstext → `Zeitlimit: Begründetes Nichtbewerten im Lesemodus des Waschbeckens sichtbar`, `Ergebnis: 14/15 Schritte OK; Laufzeit 25382 ms.` Falsche Sollmenge `999` → `Zeitlimit: Offline-Zielbildschirm mit Standardmenge 1 und Bewertungsfeld`, `Ergebnis: 6/7 Schritte OK; Laufzeit 24074 ms.` Der Hash der Arbeitsdatei war vor und nach beiden Gegenproben gleich (siehe `r9-visible-counter-20261221-190958.series.txt`).

Nach den Gegenproben waren mit frischer Datenbasis drei Teilläufe je Abschnitt grün (`r9-visible-green-20261221-191140.series.txt`): US-4.17 jeweils `15/15` (17029, 18100, 17511 ms) und US-4.20 jeweils `7/7` (15224, 15436, 14839 ms). Der frische Volllauf mit `-Scope full -Workers 6 -Stagger 5` war ebenfalls grün (`r9-visible-full-20261221-190220.log`: `Ergebnis: 356/356 Schritte OK; Laufzeit 166200 ms.`).

## Empfehlung

Standard ist `-Workers 4 -Stagger 10`: Damit sind [H1–H6](belege/reihe5-summary.txt) und [S2](belege/alle-tests-summary.txt) grün dokumentiert; am 2026-12-22 kamen 13 frische Vollläufe in Folge mit 4 Workern unter Node 26.15.1 hinzu (je `356/356`, 3 Läufe und 10er-Serie). Parallellauf ist zu bevorzugen, bis Hinweise auf Instabilität vorliegen; erst dann `-Workers 1` (seriell) und Ursache klären. Beim nächsten harten Abbruch die Ablaufspur, Worker-Ausgabe und Exitcode desselben Prozesses zusammen auswerten. Die Korrekturen an US-4.17 und US-4.20 liefern keinen Nachweis zum harten Abbruch.

**Der harte Abbruch (`0xC0000409`) ist damit weder ausgeloest noch erklaert noch behoben.** 0 Abbrueche in 14 uneinheitlichen Laeufen sind kein Nachweis einer Behebung (bei einer frueheren Abbruchrate von etwa 1 von 6 waere das mit rund 8 % Wahrscheinlichkeit Zufall); das Abnahmekriterium aus dem Auftrag (10 einheitliche Laeufe mit 6 Workern in Folge, mit gleicher Konfiguration) ist nicht erfuellt. Neu in dieser Untersuchung sind die optionale Ablaufspur (`scripts/smoke/lib/worker-trace.mjs`, nur mit `CHECKIT_SMOKE_WORKER_TRACE=1` aktiv, Schrittbeginn/-ende und CDP-Methoden) und zwei Korrekturen an Rauchtest-Schritten; die Worker-Ausfuehrungslogik blieb unveraendert. `r9-visible-static.log` belegt nach der Korrektur `Praefix-Verstoesse: 0`, `Parallelplan-Verstoesse: 0` und 14/14 bestandene Tests. Der JS-Quelltextcheck (`r9-visible-tsc.log`) hat keine `TS2304`- oder `TS2307`-Meldungen; der strikte Check ist wie vor der Korrektur aufgrund weiterer Typdiagnosen nicht grün.
