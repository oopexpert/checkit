# Lehren aus dem Refactoring- und Sprachvorhaben I1 (2026-12-20)

Herkunft: eine Sitzung mit neun Entwicklerauftraegen (Backend-Refactorings, Fehlercodes, Locale, Englisch, Sprachwahl) auf zwei verschiedenen Modellen. Kurzfassung in `AGENTS.md` ("Lehren I1"); hier die Belege.

## (1) Parallele Entwickler fahren nur gezielte Laeufe

Beleg: Zwei Frontend-Entwickler liefen gleichzeitig (Locale-Umstellung und Einbindung der englischen Sprachdatei) und fuhren beide den Gesamtlauf `verify-story.ps1`. Ergebnis: Zeitueberschreitungen (5000 ms) in `CheckOverview.test.tsx` ("zeigt alle 200 Pruefobjekte"), `QualityElementTypesSection.test.tsx` ("bricht 200 Eintraege") und ein roter Lauf in `CheckCapturePage.test.tsx`; ein Entwickler meldete diesen als "auch auf HEAD rot". Der Gesamtlauf des Orchestrators (kein anderer Lauf aktiv) war danach `Test Files 93 passed (93)`, `Tests 1007 passed (1007)`. Die Rotstellen waren Last, kein Mangel.

Regel: Arbeiten mehrere Entwickler gleichzeitig, fahren sie nur gezielte Laeufe (`npm test -- <Datei>`, `npm run typecheck`). Den Gesamtlauf faehrt der Orchestrator einmal danach, allein. Ein Rot unter Last wird zuerst einzeln und als Datei wiederholt, bevor jemand eine Ursache behauptet; eine Aussage "auch auf HEAD rot" braucht Ausgabedatei und Kopie von HEAD mit eigenem `node_modules`.

## (2) Mutationsspezifikationen muessen kompilieren

Beleg: In der Fehlercode-Story (Teil 1) schrieb ein Entwickler eine Spezifikation, die eine Konstante umbenannte (`INTERNAL_ERROR` -> `internal_error`); weil die Konstante woanders referenziert wird, brach der Build (`BUILD FAILURE` ohne Testfehler), die Gegenprobe war ungueltig. Die Angabe "Ersatz ist gueltiges Java" war nicht geprueft. Nach der Vorgabe "nur Ausdruecke aendern, nie Namen referenzierter Symbole, vorher Referenzsuche" lieferten die Entwickler in drei weiteren Runden (17 Spezifikationen) ausfuehrbare Spezifikationen.

Regel: Der Ersatz aendert nur Ausdruecke oder Werte, nie den Namen eines Symbols, das anderswo referenziert wird; Treffer genau 1 per Select-String, Referenzsuche vor Abgabe. Der Orchestrator fuehrt sie per Wrapper aus (Sicherung, Mutation, Einzeltest, Wiederherstellung per Hash in `finally`) und liest die Meldung: erst gilt sie, wenn der Test an der erwarteten Assertion rot wird und nicht der Build.

## (3) Wrapper-Skripte unter PowerShell 5.1

- `$ErrorActionPreference = 'Stop'` in Wrappern, die `npm` oder `mvn` aufrufen: stderr-Ausgabe der Programme wird zum terminierenden Fehler, der Wrapper endet nach dem ersten Fall (Beleg: Mutationswrapper lief nur bis zum ersten Fall, Wiederherstellung per `finally` griff). Fuer solche Wrapper `'Continue'`.
- Textvergleiche mit `-ceq`/`-cmatch`: `-eq` ignoriert Gross-/Kleinschreibung. Beleg: Mein Skript meldete `inspectors.count_one = "{{count}} Person"` als unuebersetzt, obwohl die englische Uebersetzung "person" lautete.
- Nicht-ASCII-Zeichen in Wrapper-Skripten ueber `[char]0x...` bilden (PowerShell 5.1 liest Skripte ohne BOM als ANSI).

## (4) Der isolierte Rauchtest laeuft nur ueber `run-detached.ps1`

Beleg: `scripts\smoke\run-isolated.ps1 ... -Build` direkt aus der Werkzeug-Shell kehrte nicht zurueck (Abbruch nach 60 s, keine Ausgabedatei, nichts lief). Ueber `scripts\dev\run-detached.ps1 -File <Wrapper>` lief er durch (Volllauf 348/348 Schritte OK, 462 s). Nach einem Lauf bleibt der Stack `checkitsmoke` stehen: `docker compose -p checkitsmoke down -v` (nur dieses Projekt; `checkit` nie anfassen).

## (5) Uebersetzungen: Eingaberegeln gegen den Code pruefen

Beleg: Ein Uebersetzer schrieb "number with a comma, for example 12.5". Der Parser `frontend/src/lib/quantity.ts` (`/^\d+(,\d{1,6})?$/`) lehnt den Punkt ab; die englischen Nutzer haetten genau die abgelehnte Eingabe gemacht. Der Entwickler der Einbindung fand und korrigierte sechs solcher Stellen ("decimal comma", "1 million" statt "1,000,000") und sicherte sie mit einem Test ab, der jedes Zahlenbeispiel durch den echten Parser schickt.

Regel: Texte, die eine Eingaberegel oder ein Zahlen-/Datumsformat beschreiben, werden gegen Parser/Validator geprueft und per Test abgesichert. Rohuebersetzungen mehrerer Agenten bekommen einen Nachlauf ueber alle Teile (Terminologie nach Glossar; im Beleg 34 Aenderungen).

## (6) Sprachwahl im Browser und Rauchtest

- Die Sprachwahl liegt im `localStorage` (`checkit.language`); die Browsersprache wird nie automatisch gespeichert.
- Der Rauchtest-Browser startet fest mit `--lang=de-DE` (`scripts/smoke/lib/browser.mjs`). Ohne Pin wuerde ein Chrome mit englischer Systemsprache rund 266 deutsche Pruefungen rot machen. Auf einem deutschen Rechner wird das Entfernen des Pins NICHT rot (Systemsprache ist ohnehin Deutsch); die Wirkung belegt nur der Variantenvergleich (`--lang=en-US` zeigt die Anwendung englisch).
- Abschnitte, die die Sprache aendern, stellen Deutsch und den Speichereintrag am Ende wieder her; jeder Schritt setzt seinen Ausgangszustand selbst, damit ein rotes Zwischenergebnis die Folgeschritte nicht auf Englisch zuruecklaesst.
- Test-Isolation in jsdom: `localStorage.clear()` zentral in `frontend/src/test/setup.ts`, `navigator.languages` zentral auf `['de-DE','de']`; sonst kippen alle Tests ohne ausdrueckliche Sprache auf Englisch.

## (7) Modellwahl fuer Entwickler (Beobachtung, kein Gesetz)

Gemessen ueber neun Auftraege (Zeiten bis Commit aus `git log`, Berichte gegen Ausgabedateien geprueft):

| Auftragsart | Beobachtung |
|---|---|
| mechanisches, stark spezifiziertes Refactoring (Literal -> Konstante, 23 und 20 Dateien) | schnell (10 bis 20 Min.), ohne Nacharbeit, Belege stimmten |
| Entwurf mit Abgrenzung und Schutztest (Fehlercodes, 60 und 27 Dateien) | gut, eine nicht kompilierende Mutationsspezifikation (siehe (2)) |
| reine Uebersetzung (924 Schluessel in vier Teilen) | strukturtreu (0 Platzhalterfehler), aber Eingaberegeln nicht gegen den Code geprueft (siehe (5)) |
| Auftraege mit Fachbezug zum Code (Eingaberegeln, Tests gegen den Parser, Review von Zwischenstaenden) | Standardmodell prueft selbst gegen den Code und schreibt den Test dazu |

Regel (Orientierung): mechanisch und stark spezifiziert darf ein schnelleres Modell laufen; Auftraege mit Fachbezug zum Code und Texte mit Regeln gehoeren auf das Standardmodell. Die Kontrolle durch Gegenproben und Gesamtlauf bleibt bei beiden Modellen Aufgabe des Orchestrators; in jeder Runde fand sie etwas.
