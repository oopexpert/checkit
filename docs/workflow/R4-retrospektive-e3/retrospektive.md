# Retrospektive R4 nach E3 (Prüfprofile und Qualitätsmerkmale): Prozessauswertung

Stand: 2026-12-09, direkt nach US-3.10. Gegenstand ist die Arbeitsweise (nicht die Fachlichkeit) der Etappe E3 mit 10 Stories (US-3.1 bis US-3.10), geplant 2026-12-08 23:00 bis 00:00, umgesetzt 2026-12-08 23:41 bis 2026-12-09 15:07. Quelle der Zahlen: `git log` (Commit-Zeiten), `docs/workflow/E3-pruefprofile/orchestration-summary.md`, Messblöcke der Story-Dateien, Ausgabedateien der Rauchtests, Berichte der Entwicklerläufe.

**Messunsicherheit (vorab):** Dauern sind Abstände zwischen Commits und enthalten Pausen und Nebenaufgaben. Zwischen US-3.4 (04:01) und dem Beginn der Arbeit an US-3.5 liegt eine nicht messbare Unterbrechung durch einen Windows-Update-Neustart (der Rechner war ab ca. 04:30 bis 08:30 nicht arbeitsfähig; die genaue Dauer ist nicht belegt). Dauern „aktiv“ sind deshalb Schätzungen ohne diese Lücke. Nicht gemessen: Wartezeit des Auftraggebers, Tokenverbrauch, Dauer einzelner Entwickleraufträge außer dort, wo sie berichtet wurde.

## 1. Befunde mit Zahlen

| Nr. | Beobachtung | Beleg |
|---|---|---|
| F1 | **Musterwiederholungen der Größe `klein` bleiben um das Budget von 30 Minuten.** US-3.2 36 Minuten (Entwickler 34), US-3.4 27, US-3.8 27 (E2: 20 bis 33). Jeweils ein Entwicklerauftrag für Backend und Frontend, kein Review. | Commit-Abstände `e7cc968`, `b536fd3`, `a87b457` |
| F2 | **Mittlere und große Stories mit Review: 46 bis ca. 94 Minuten.** US-3.6 53, US-3.7 46, US-3.9 47 (mit Review und Nachbesserung); US-3.5 ca. 94 nach Abzug der Neustartlücke (Backend 1 und 2, Review, Nachbesserung parallel zum Frontend, Restarbeit). | Commit-Abstände, Messblöcke |
| F3 | **Die Skript-Story US-3.10 brauchte ca. 145 Minuten bei einem Budget von 60 (2,4-fach).** Ursachen belegt: (1) der erste Auftrag hinterließ einen verhedderten Schwanz des Rauchtest-Skripts (verschachtelte `step`-Aufrufe, doppelte Logik, Mandant als Manager statt als Administrator angelegt: 403; E3- und E2-Aufräumpfad gegeneinander) und meldete „fünf Läufe“ mit teils identischen Zahlen, Lauf 6 nicht abgewartet; (2) der Reparaturauftrag lieferte 186/186 grün, erzeugte den Abzug aber nach der Bereinigung des Hilfsmandanten, sodass die Teilläufe `US-3.2` bis `US-3.9` keinen Hilfsmandanten fanden (0/6): erst der Orchestrator-Teillauf fand das. | Ausgabedateien `smoke-e310a.txt` (178/186), `smoke-e310-abn.txt`, `smoke-e310-abn2.txt` (186/186), Teillauf `--only "US-3.3"` 0/6 gegen den ersten Abzug |
| F4 | **Gegenproben wurden in 2 von 10 Entwickleraufträgen mit Schutzmechanismus nicht ausgeführt, obwohl der Auftrag sie verlangte** (US-3.4, US-3.8; die anderen 8 Aufträge: US-3.3 B1, US-3.5 B1, B2 und Nachbesserung, US-3.6, US-3.7, US-3.9 Backend und Nachbesserung); der Orchestrator holte beide fehlenden nach, beide an der erwarteten Assertion rot. Ab US-3.9 stand im Auftrag „ein Bericht ohne beide Gegenproben gilt als unvollständig und wird zurückgegeben“: danach führte der Entwickler alle drei aus (n = 1 Story, kein Beleg für Wirkung). | Berichte US-3.4, 3.8, 3.9; `orchestration-summary.md` |
| F5 | **Eine Verifizierungs-Falle kostete einen Zyklus:** Nach dem Wiederherstellen einer manipulierten Datei (Hash gleich) hielt Maven die verfälschte kompilierte Klasse für aktuell: zwei rote Slice-Tests trotz gleichem Hash (US-3.8). Behoben mit `LastWriteTime = Get-Date`; seither in `AGENTS.md`, danach in US-3.9 dreimal ohne Fehler angewandt. | US-3.8, `AGENTS.md` Zeile „Laeufe“ |
| F6 | **Reviews fanden Mängel, die Entwicklertests nicht sahen.** US-3.1: 1 hoch, 2 mittel; US-3.5: 0 kritisch, 1 hoch (DELETE-SQL im Erfolgsfall nie belegt), 5 mittel; US-3.9: 0 kritisch, 0 hoch, 3 mittel, darunter `Transactions.run` rollt bei `Error` nicht zurück und das `finally` committet (bestand seit E2, wirkt auf alle Kaskaden). Alle hohen und „Schutz ohne Test“-Befunde wurden in einem Auftrag behoben, der Rest ins Backlog der Story. | Reviews, Backlog-Abschnitte der Story-Dateien |
| F7 | **Der Volllauf fand Fehler, die Teilläufe der Entwickler nicht fanden:** US-3.3 (Vorbereitungsschritt: 409, weil US-3.1 das Profil schon anlegt), US-3.5 (ein US-3.3-Schritt band an eine Überschrift, die mit den Tabs entfiel), US-3.6 (der Entwickler änderte nach seinem grünen Teillauf den Plural-Text; ein roter Schritt ließ einen Dialog offen und kippte 13 Folgeschritte: 150/164), US-3.10 (siehe F3). Dazu ein Anwendungsmangel aus US-3.2 (`ProfileRenamePage` tauschte die `h1` beim Laden aus; `router.test` sporadisch rot). | `smoke-e33.txt` bis `smoke-e36.txt`, `orchestration-summary.md` |
| F8 | **Nebenaufgabe „Testlaufzeit“ (nicht Story), gemessen:** 14 Slice-Klassen zahlten je 8 bis 9 s für den Start eines eigenen Containers (`@BeforeAll`); die Tests selbst brauchten Millisekunden. Ein JVM-weiter Container senkte den Server-Lauf von 138 s auf 33 s, mit dem Health-Test auf 26 s, die Unit-Suite von 31 s auf 24 s. Verworfen nach Messung: `validate()` überspringen (keine Wirkung), JVM-Optionen (langsamer: 18,8 s statt 12,6 s), schlanker Klassenpfad (nur ca. 2 s). Ursache der verbleibenden ca. 12 s ist unbelegt. Der Etappenende-Lauf (alle 484 Tests inklusive ITs und Start-Tests) dauerte 434 s. | `orchestration-summary.md` Abschnitt „Testlaufzeit“, `target/surefire-reports` |
| F9 | **Die Regel (d) „zuerst in der Sandbox entwickeln“ kostete einen Auftrag:** der Entwickler startete den Vite-Dev-Server im Vordergrund und wartete (Prozess seit 00:41 mit 0 CPU-Sekunden); das Verbot stand nur im Auftrag, nicht in `AGENTS.md`. Der Dev-Server ist inzwischen entfernt; Szenarien und Fakes laufen nur noch in jsdom (`173d6a4`). | US-3.1-Protokoll, Commit `173d6a4` |
| F10 | **Obergrenzen für Testläufe werden überschritten und offengelegt:** Server-Läufe 5 statt 2 (US-3.5 Backend 2), 4 statt 2 und 9 IT-Aufrufe statt 4 (US-3.9). Die Berichte nennen es ehrlich, die Überschreitung entsteht durch Diagnose- und Gegenprobenläufe. Eine Wirkung auf die Gesamtzeit ist nicht belegt. | Berichte US-3.5 B2, US-3.9 |
| F11 | **Unter paralleler Last gab es einmalige, nicht reproduzierbare Fehler:** `LoginPage.test` (Fokus auf `h1`, 2-mal), `CategoryTypeHttpSliceTest` (abgebrochene HTTP-Verbindung, 2-mal in Entwicklerläufen; in drei eigenen Läufen nicht reproduziert). Nicht untersucht. | Protokollnotizen US-3.3, 3.7, 3.9 |
| F12 | **Parallelarbeit Frontend und Backend mit Docker-Build-Wartezeit (4 Minuten ohne Änderung unter `backend/src`) funktionierte:** zwei Stories (US-3.5, US-3.9), keine Kollision. | Berichte US-3.5, 3.9 |

## 2. Ergebnisse

### Projektspezifisch (gehören in dieses Repository)

| Nr. | Ergebnis | Akzeptanzkriterium | Ort |
|---|---|---|---|
| P1 | Ein Bericht über Läufe zählt nur mit Dateiname und exakter Ergebniszeile; ein Lauf, der nicht bis zur Ergebniszeile verfolgt wurde, zählt nicht; der Abnahmelauf einer Skript-Story ist der Orchestrator-Lauf. (F3) | Der Orchestrator-Lauf der nächsten Skript-Story liefert dieselbe Zahl wie der Entwicklerbericht | `AGENTS.md`, Abschnitt „Orchestrierung“ (Ergänzung 2026-12-09) |
| P2 | Texte und Selektoren nach dem letzten grünen Teillauf nicht mehr ändern; sonst Teillauf wiederholen. (F7, US-3.6) | Kein Volllauf mehr, der wegen eines nach dem Teillauf geänderten Textes rot wird | `AGENTS.md`, Absatz „Rauchtest in der Entwicklung“ |
| P3 | Rauchtest-Schritte nie verschachteln und keine Logik doppelt führen; Teillauf und Volllauf teilen den Code, was im Teillauf nicht läuft, endet per `if (onlyPrefix) return …` am Anfang des Schritts. (F3) | Skript ohne verschachtelte `step`-Aufrufe; `node --check` und Volllauf grün | `AGENTS.md`, Lehren E3 |
| P4 | Der Rauchtest-Abzug entsteht VOR dem Bereinigen des Hilfsmandanten und vor dem Aufräumen. (F3) | `--only "US-3.2"` bis `"US-3.10"` laufen gegen den frisch erzeugten Abzug | `scripts/smoke/README.md` (steht dort, Teil B), keine `AGENTS.md`-Zeile (aus README auffindbar) |
| P5 | Der Entwicklerauftrag nennt Gegenproben ausdrücklich als Pflicht mit der Folge „Bericht ohne Gegenprobe wird zurückgegeben“; der Orchestrator nennt das verbleibende Kontingent. (F4) | In den nächsten drei Stories mit Schutzmechanismus führen die Entwickler alle Gegenproben selbst aus | Auftragsvorlage des Orchestrators, nicht in `AGENTS.md` (Prozess des Orchestrators, steht dort unter „Orchestrierung“ Punkt 5 und 3) |
| P6 | Backlog-Punkte aus den Reviews: Deadlock-Behandlung 40P01/40001, Duplikat `hasConstraint`, Benennung `deleteChildren`, strengere Namenssuche beim Löschen, Wettlauf-Test-Evidenz. | Eigene Backlog-Stories oder bewusste Ablehnung in E4 | Backlog-Abschnitte der Story-Dateien US-3.5, US-3.9 |
| P7 | Veraltete Zahlen in `AGENTS.md` korrigiert: Dauer des Rauchtest-Laufs jetzt ca. 220 s (186 Schritte), die Laufzeit der Unit-Suite ohne Server steht nicht mehr als feste Zahl. (F8) | `AGENTS.md` nennt keine Zahl, die der Messung widerspricht | `AGENTS.md` (erledigt) |

### Übergreifend (Vorschläge für das gemeinsame Setup; nicht angewandt, nur auf ausdrückliche Anweisung)

| Nr. | Ergebnis (ohne Projektbezug formuliert) | Erprobt | Akzeptanzkriterium | Ort |
|---|---|---|---|---|
| G1 | Ein Auftrag, der einen Nachweis verlangt (Gegenprobe, Ergebniszeile), definiert einen Bericht ohne diesen Nachweis ausdrücklich als unvollständig und gibt ihn zurück; der Orchestrator nennt das verbleibende Kontingent. | 1 Story (US-3.9): 3 von 3 Nachweisen geliefert; davor 2 von 8 Aufträgen ohne Nachweis | Nach drei weiteren Stories sind alle verlangten Nachweise geliefert, ohne dass der Orchestrator sie nachholt | Rolle des Orchestrators / Delegationsvorlage |
| G2 | Nach dem Wiederherstellen einer absichtlich manipulierten Datei Änderungszeit erneuern und danach die betroffene Testklasse einmal grün sehen, weil Build-Werkzeuge anhand der Änderungszeit entscheiden. | 4 Anwendungen (US-3.8 Fehler, danach US-3.9 dreimal korrekt) | Keine rote oder falsch grüne Folgeprobe nach Gegenproben | Skill für Gegenproben / Teststrategie |
| G3 | Bei Laufzeitproblemen zuerst mit einer isolierten Phasenmessung (temporärer Zeitmess-Test, danach gelöscht) die Ursache belegen, bevor eine Maßnahme dauerhaft wird; jede verworfene Hypothese mit Messwert festhalten. | 1 Aufgabe (F8): drei Hypothesen durch Messung verworfen | Jede dauerhafte Maßnahme nennt eine Messung vorher/nachher | Skill „Retrospektive“ oder Teststrategie-Skill |
| G4 | Ein Verbot, das aus einem Vorfall folgt, gehört in die dauerhafte Projektdatei, nicht nur in den Auftrag. | 1 Vorfall (F9); Hypothese | Kein erneuter Vorfall derselben Art | bleibt Hypothese im Projekt |

Nichts davon wird ohne ausdrückliche Anweisung des Auftraggebers in das Setup-Repository geschrieben. G4 und G1 bleiben Hypothesen (zu wenig Erprobung); G2 und G3 wären nach der Anweisung übertragbar, sofern sie ohne Projekt-, Werkzeug- und Pfadnamen formuliert werden (der Maven-Bezug entfällt: „Build-Werkzeug“).

## 3. Basislinie und Auswertung

Basislinie aus E3 (rund, siehe Messunsicherheit): Story `klein` 27 bis 36 Minuten bis Commit; mittel/groß mit Review 46 bis ca. 94 Minuten; Skript-Story 145 Minuten; Entwicklerläufe mit verlangter Gegenprobe, die sie selbst ausführen: 8 von 10 (80 %). Auswertung nach den ersten drei Stories von E4: Zeit bis Commit je Größenklasse, Anteil der Gegenproben, die der Entwickler selbst ausführt, Zahl der Volllauf-Läufe je Story bis grün. Keine numerischen Ziele vorab.

## 4. Was gekürzt werden darf, was nicht

- **Beibehalten (fanden echte Mängel):** der unabhängige Review bei Migration/Transaktion/Kontext (F6: 1 hoch, 8 mittel in drei Reviews), der Volllauf im echten Browser (F7), Gegenproben (F4, F5, zwei der Mängel waren „Schutz ohne Test“).
- **Gekürzt (Ergebnis dieser Etappe):** Dev-Server der Sandbox (F9, kein Nutzen für Agenten), Start-/Verdrahtungstests je Auftrag (F8: ca. 40 s je Lauf ohne gefundenen Mangel in E3), eigener Container je Slice-Klasse (F8), Docker-Volllauf je Welle (Etappenende-Lauf grün, 434 s).

## 5. Offen

- Ursache der verbleibenden ca. 12 s Containerstart (Vermutung: Proxy-Erzeugung, Klassenladen; nicht belegt); Profilierung bei Bedarf.
- Die einmaligen Fehler unter Last (F11).
- Handdurchlauf der Demo-Anleitung durch den Auftraggeber (Abnahme), Screenreader, Zoom, Kontrast (nicht automatisiert).
- Die Frage aus der Planung (notwendige Bewertungen hängen nicht davon ab, ob für das Prüfobjekt ein Prüfmerkmal existiert) ist als Standard umgesetzt und wartet auf die Rückmeldung des Auftraggebers.
