# Arbeitsauftrag: Absturz einzelner Rauchtest-Worker (Exit 3221226505) eingrenzen

Stand: 2026-12-21, Repository `C:\Daten\Ablage\checkitnew`, Commit `dec5f46` (HEAD, nichts offen). Dieses Dokument ist fuer eine frische Sitzung mit einem anderen Modell gedacht und enthaelt alles, was man braucht, um ohne Vorwissen zu beginnen. Fakten sind von Vermutungen getrennt.

## 1. Auftrag in einem Satz

Finde mit Belegen heraus, warum einzelne Worker-Prozesse des parallelen Rauchtests hart abstuerzen (Windows-Exitcode `3221226505` = `0xC0000409`, keine Fehlerausgabe), und mache `-Workers 6` zuverlaessig nutzbar: durch Behebung der Ursache oder, wenn sie ausserhalb unseres Codes liegt, durch eine belegte, saubere Umgehung.

## 2. Hintergrund (kurz)

- Der Rauchtest-Volllauf (`scripts/smoke/`) dauert seriell rund 450 bis 490 s. Seit R9 gibt es einen Parallelmodus: `scripts/smoke/run-parallel.mjs` startet N Worker-Prozesse (`node scripts/smoke/smoke.mjs --data-only --basis-restored --worker-name wK --worker-sections <Datei>`), jeder mit eigenem Chrome (eigenes Profil, `--remote-debugging-port=0`), gegen EINEN Docker-Stack (Backend, DB, nginx). Aufruf ueber `scripts\smoke\run-isolated.ps1 -Scope full -Workers N -Stagger S` (Hintergrundlauf, siehe Abschnitt 6).
- Gemessen (Docker-Stack, 6 logische Prozessoren, Intel i5-8500): 4 Worker ca. 175 bis 217 s, 6 Worker ca. 160 bis 168 s; mehr Worker bringen kaum etwas. Stabilitaet nach der Behebung des Layoutsprungs (Commit `6de701c`, vorher waren mehrere Laeufe wegen dieses Sprungs rot, siehe `ergebnis.md`): 4 Worker 7 von 7 Laeufen gruen (`reihe5-summary.txt` H1 bis H6 und `alle-tests-summary.txt` S2), 6 Worker 3 von 3 in `reihe6-summary.txt` plus 1 Absturz in `alle-tests-summary.txt` (S3), 5 Worker 3 von 3, 8 Worker 1 von 2 (ein Absturz). Der Absturz in Lauf D und G6 lag VOR bzw. neben dem Layout-Fix und tritt unabhaengig davon auf.
- Der Absturz verhindert, dass `-Workers 6` (schnellster stabiler Modus) Standard werden kann.

## 3. Befund (belegt)

Der abstuerzende Prozess ist der **Node-Prozess des Workers** (`smoke.mjs`), nicht ein Testschritt und nicht der Starter:

- Der Starter meldet `FAIL Parallel: Worker wK ohne Abschlusszeile (Exit 3221226505)` und danach `FAIL Parallel: Schrittmenge weicht ab (...)`. Die `.err`-Datei des Workers hat 0 Byte, es gibt kein JavaScript-Fehlerbild. `3221226505` ist `0xC0000409` (`STATUS_STACK_BUFFER_OVERRUN` / Fail-Fast, harter Abbruch durch Laufzeit oder Windows, kein `throw`).
- Der Worker schreibt je Schritt eine Zeile bei Schrittende. Der Absturz fiel jeweils **zwischen** zwei Schritten bzw. in den **naechsten** Schritt. Der naechste Schritt wurde aus der Schrittreihenfolge des seriellen Laufs (`C:\Users\arnel\AppData\Local\Temp\opencode\orch-smoke-ds.txt`, nicht im Repo) und der Abschnittsliste des Workers abgeleitet (Naeherung, nicht aus dem Worker selbst belegt).

Die vier bekannten Faelle (Belege liegen im Repo unter `docs/workflow/R9-smoke-parallel/belege/`):

| Fall | Lauf | Worker | Letzter erledigter Schritt | Vermutlich naechster Schritt (abgeleitet) | Beleg |
|---|---|---|---|---|---|
| D | 3 Worker, 2026-12-20 ca. 21:00 | w2 | `US-4.2 Erstfreigabe mit Inhalt` | `US-4.2 Aenderungen erkennen und erneut freigeben` | `absturz-D-3worker-w2.txt`, `.sections.txt`, `reihe2-summary.txt` |
| G6 | 4 Worker, 2026-12-20 ca. 23:55 | w1 | `E2 admin E1 Abmelden -> Login; direkter Aufruf /users bleibt geschuetzt` (8 von 9 Schritten des Abschnitts) | `E2 admin E1 Anmeldung bewahrt geschuetzten Rueckkehrpfad mit Query und Fragment` | `absturz-G6-4worker-w1.txt`, `reihe4-summary.txt` |
| W8a | 8 Worker, 2026-12-21 08:30 | w7 | `US-4.20 Netz weg: lokal sichern, Bildschirmwechsel und 320 px` | `US-4.20 Netz zurueck: genau ein Sendedurchlauf ...` | `absturz-W8a-8worker-w7.txt`, `reihe6-summary.txt` |
| S3 | 6 Worker, 2026-12-21 10:12 | w3 | `US-4.20 Netz zurueck: genau ein Sendedurchlauf ...` | `US-4.20 Neuladen: lokalen Wert wiederherstellen und automatisch senden` | `absturz-S3-6worker-w3.txt`, `alle-tests-summary.txt` |

Haeufigkeit (parallele Docker-Laeufe mit Abschlussergebnis, Zaehlung aus den `reihe*-summary.txt` und `alle-tests-summary.txt`, grob): 3 Worker 1 von 1 (Lauf D), 4 Worker 1 von etwa 18 (G6), 6 Worker 1 von 5, 8 Worker 1 von 2. Keiner bei 5 Workern (3 Laeufe), keiner im seriellen Lauf (alle seriellen Volllaeufe dieses Zeitraums waren gruen).

Beobachtung: In 3 der 4 Faelle liegt der Absturz im Bereich des Abschnitts `US-4.20` (Offline-Simulation des Browsers: `Netz weg`, `Netz zurueck`, `Neuladen`; Datei `scripts/smoke/sections/e4-erfassung-layout.mjs` bzw. der Abschnitt mit Praefix `US-4.20 `, per Select-String nach `US-4.20` im Verzeichnis `scripts/smoke/sections/` auffindbar). Die Faelle D und G6 liegen in anderen Abschnitten (Freigabe `US-4.2`, Benutzer/Anmeldung `E2 admin E1`). Das ist ein Hinweis, aber **kein Beleg einer Bindung an US-4.20**: 4 Faelle sind zu wenig, und `US-4.20` ist ein haeufiger Abschnitt.

Technische Umgebung: Node `v24.15.0`, Windows 11 Pro `10.0.26300`, Chrome headless (Version nicht erhoben), Docker Desktop. Die Worker nutzen Nodes eingebaute Globals `WebSocket` (CDP, `scripts/smoke/lib/browser.mjs`, ca. Zeile 157) und `fetch`; Chrome wird mit `spawn` gestartet und beim Beenden per `taskkill /T` auf die eigene PID beendet. Die Windows-Ereignisanzeige (Application, Ids 1000/1001) zeigte fuer die Absturzzeitpunkte keinen passenden Eintrag (nur `LiveKernelEvent`, nicht zuordenbar; nicht systematisch geprueft).

## 4. Nicht belegt (Vermutungen, nicht als Tatsache behandeln)

1. Last: Die Abstuerze treten bei hoher Gesamtlast auf (gemessen 92 bis 95 % CPU bei 6 Workern). Ob Last Ausloeser ist oder nur die Wahrscheinlichkeit erhoeht, ist offen.
2. Fehler in Node `v24.15.0` (z. B. in `WebSocket`/`undici`/`fetch` oder einer nativen Komponente). Offen.
3. Zusammenhang mit der Offline-Emulation (`Network.emulateNetworkConditions` o. ae.) oder dem Seiten-Neuladen im Chrome des Workers. Offen.
4. Andere Prozesse beenden den Worker (z. B. fremdes `taskkill`). Im Repo ist das nur ueber PID gebaut; nicht gegengeprueft, ob ein Fremdprozess beteiligt war.
5. Ob der Absturz auch im Dev-Stack (Vite, ohne Docker) und bei einem einzelnen Worker auftritt: unbekannt.

## 5. Vorgehen (Vorschlag, Rahmen 90 Minuten, danach ehrlich berichten)

1. **Diagnose einschalten, ohne das Verhalten zu aendern.** Worker mit `node --report-on-fatalerror --report-uncaught-exception --report-on-signal` und `--report-directory <Pfad>` starten (der Starter reicht Node-Optionen heute nicht durch: `scripts/smoke/run-parallel.mjs`, Spawn der Worker; per Umgebungsvariable `NODE_OPTIONS` im Wrapper geht es ohne Codeaenderung). Zusaetzlich im Worker je Schritt Beginn UND Ende mit Zeitstempel in eine eigene Datei schreiben (Beginn ist heute nicht protokolliert, deshalb ist der "naechste Schritt" nur abgeleitet), und die letzte CDP-Nachricht (Methode, Zeit) mitprotokollieren. Windows-Absturzdumps (WER LocalDumps fuer `node.exe`) optional, wenn der Bericht nichts liefert.
2. **Reproduzieren.** Reihe von 6-Worker-Laeufen (`scripts\smoke\run-isolated.ps1 -Scope data -Workers 6 -Stagger 5`, je ca. 3 Minuten, nacheinander, nie parallel zu anderen Laeufen) bis der Absturz mit Bericht auftritt (Erwartung: 4 bis 8 Laeufe). Wiederholungsrate und Workerzahl festhalten.
3. **Auswerten.** Aus Bericht/Dump: Node selbst (nativer Stack) oder Folge eines anderen Fehlers? Welche Operation lief (WebSocket, fetch, Zeitgeber)? Passt es zu `US-4.20`?
4. **Gegenprobe der Hypothese.** Den verdaechtigen Abschnitt (z. B. `--only "US-4.20 " --login ben`) isoliert wiederholen, mit und ohne zusaetzliche Last (z. B. 5 parallele Worker mit anderen Abschnitten), bzw. die Node-Version wechseln (z. B. 22 LTS, `engines` in `frontend/package.json` erlaubt ^22.22.2, ^24.15.0 oder >= 26; nur fuer den Rauchtest-Lauf, nicht fuer das Projekt umstellen ohne Rueckfrage).
5. **Beheben oder umgehen.** Liegt die Ursache in unserem Skript: beheben (mit Test/Gegenprobe). Liegt sie in Node/Chrome/Windows: Umgehung bauen und belegen, z. B. Worker bei hartem Absturz im Starter automatisch mit den NOCH NICHT erledigten Abschnitten neu starten (`scripts/smoke/run-parallel.mjs`, Konsolidierung in `scripts/smoke/lib/parallel-run.mjs`; Gefahr: ein Wiederholungsversuch darf rote Schritte NICHT verdecken, nur den Prozessabsturz), oder Workerzahl begrenzen. Ein automatischer Neustart ist nur zulaessig, wenn die Ausgabe den Absturz weiterhin sichtbar meldet (z. B. Zeile `HINWEIS Worker wK abgestuerzt (Exit ...), neu gestartet mit n Abschnitten`) und der Gesamtlauf bei einem Absturz in der Wiederholung rot bleibt.
6. **Nachweis.** 10 Laeufe mit 6 Workern nacheinander, alle gruen (`Ergebnis: n/n`), Zeiten nennen. "Nicht mehr aufgetreten" nach wenigen Laeufen ist kein Beleg.

## 6. Randbedingungen (aus `AGENTS.md`, hier verdichtet; vollstaendig lesen: Abschnitte "Rauchtest-Entwicklung", "Lehren I1", "Shell und Umgebung")

- Windows PowerShell 5.1, kein `&&`. Lange Laeufe und Dauerprozesse NIE direkt aus der Werkzeug-Shell, sondern: `powershell -NoProfile -File scripts\dev\run-detached.ps1 -File <Wrapper.ps1>`, Wrapper und Ausgabedateien unter `C:\Users\arnel\AppData\Local\Temp\opencode`, Ausgabedateien nur einmal verwenden, in kurzen Abfragen (hoechstens 100 s) lesen. **Abfragen nicht in einem Befehlsblock buendeln**: mehrere gleichzeitige Warteschleifen kehren sofort zurueck.
- `run-isolated.ps1` kehrt sofort zurueck (Hintergrundlauf, Projekt `checkitsmoke`, Ports 58441/38080/38081). Auf das Ende warten (Zeile `Ergebnis:` in der Ausgabedatei), danach `docker compose -p checkitsmoke down -v`. Die Instanz `checkit` des Auftraggebers und fremde Container (`aitest-*`, `checkitsonar-*`, `checkitdev-*`) nie anfassen. Vor einem Lauf pruefen, dass kein anderer Hintergrundlauf aktiv ist (`docker ps --filter "name=checkitsmoke"`).
- Prozesse nur per PID beenden, nie per Namensmuster. Ein fremder Chrome-Prozess (Profil `SaK2Pi`, seit Tagen laufend) gehoert nicht zu den Laeufen und wird nicht angefasst.
- Keine Zeitlimits erhoehen, keine Assertions abschwaechen, keinen roten Schritt automatisch wiederholen. Gegenproben macht der Orchestrator/Auftraggeber per Wrapper mit Hash-Wiederherstellung; Mutationen nie von Hand im Original.
- Dateien UTF-8 ohne BOM, kein U+FFFD; Skripte mit Nicht-ASCII nur mit dem Edit-Tool bearbeiten. Kein Commit ohne Anweisung; Commit-Format `fix:`/`test:`/`chore:`/`docs:` (Praefix `fix:`/`feat:` loest beim Release eine neue Version aus).
- Nach Aenderungen an `scripts/smoke/`: `node scripts/smoke/tools/check-prefixes.mjs` (0 Verstoesse), `node scripts/smoke/tools/check-parallel-plan.mjs` (0 Verstoesse), `node --test scripts/smoke/tools/parallel-run.tests.mjs` (14 von 14), TS-Check laut `AGENTS.md`, `Get-ChildItem scripts\smoke -Filter "_*"` leer.

## 7. Wo steht was (Referenzen)

| Thema | Ort |
|---|---|
| Analyse, welche Abschnitte unabhaengig sind | `docs/workflow/R9-smoke-parallel/unabhaengigkeit.md` |
| Messreihen, Ursache des frueheren Layoutsprungs, Nachtrag | `docs/workflow/R9-smoke-parallel/ergebnis.md` |
| Rohbelege der Abstuerze und Reihen-Zusammenfassungen | `docs/workflow/R9-smoke-parallel/belege/` (`absturz-*`, `reihe*-summary.txt`, `alle-tests-summary.txt`) |
| Starter, Konsolidierung, Plan | `scripts/smoke/run-parallel.mjs`, `scripts/smoke/lib/parallel-run.mjs`, `scripts/smoke/lib/parallel.mjs`, `scripts/smoke/lib/worker.mjs`, `scripts/smoke/lib/parallel-durations.json` |
| Browser/CDP | `scripts/smoke/lib/browser.mjs`, Option `--cpu-throttle` |
| Parallelmodus Anleitung | `scripts/smoke/README.md`, Abschnitt "Worker-Modus" |
| Startskript Docker-Lauf | `scripts/smoke/run-isolated.ps1` (`-Workers`, `-Stagger`, `-Scope`) |
| Projektregeln | `AGENTS.md` (Wurzel), Lehren `docs/lehren/INDEX.md`, `docs/lehren/i1-sprache-lehren.md` |
| Zeitmetriken aller Testebenen (Stand `dec5f46`) | `docs/workflow/R9-smoke-parallel/belege/alle-tests-summary.txt` |

## 8. Erwartetes Ergebnis

1. Ein kurzer Bericht (Datei im selben Ordner, z. B. `absturz-ursache.md`): was belegt ist (mit Dateiverweisen), was Vermutung bleibt, Ursache oder Umgehung, Zahlen der Wiederholungsreihe.
2. Falls Code geaendert wurde: ein sauberer Diff mit Tests, nicht committet, mit Gegenprobe-Spezifikationen fuer den Auftraggeber.
3. Eine Empfehlung: Standard-Workerzahl fuer Zwischenlaeufe (heute belegt: 4) und ob `-Workers 6` freigegeben werden kann.

Zeitrahmen: 90 Minuten bis zum ersten ehrlichen Zwischenbericht. Wenn die Ursache dann nicht belegt ist, sag das und nenne, welche Daten noch fehlen, statt zu raten.
