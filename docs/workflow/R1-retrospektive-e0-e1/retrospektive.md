# Retrospektive R1 nach E0/E1: Meta-Ebene (Prozess, Agenten-Setup, Fallstudie)

Stand: 2026-12-06. Status: Planung (Ergebnisse beschlossen, noch nicht umgesetzt).

## Gegenstand und Abgrenzung

Diese Retrospektive wertet die Arbeitsweise aus, nicht die Fachlichkeit: das Agenten-Setup, Prozessverbesserungen, Ideen und Erkenntnisse aus der Fallstudie eines unabhängig erzeugten Stands (`fallstudie-fremdstand.md`) und aus den eigenen Etappen E0/E1.

**Nicht Teil der Retrospektive:** die Erweiterung von oopsecurity (Anfrage zur Delegation je Zielobjekt). Sie gehört zu E2 (`docs/workflow/E2-mandanten-schema/`).

## Grundsatz der Ablage

| Ort | Enthält | Prüffrage |
|---|---|---|
| **Dieses Repository** (CheckIt) | Projektspezifische Verbesserungen: Code, Tests, Skripte, konkrete Kataloge, Projektregeln in `AGENTS.md` | Die Regel braucht Wissen über CheckIt, den Stack, den Code oder die Etappen |
| **`agent-setup`** (`oopexpert/agent-setup`, lokal `C:\Daten\Programmierung\workspaces\agent-setup`) | Projektübergreifende Elemente: Skills, Agentenrollen, Prompts, Verfahren | Die Regel ist ohne Projektwissen verständlich und anwendbar, ohne Werkzeug-, Projekt- und Pfadbezug |

Ein Ergebnis darf in beide Orte wirken, aber geteilt: Das **Verfahren** steht im Setup, die **Ausprägung** im Projekt (Beispiel: Setup beschreibt, wie ein Standardkriterien-Katalog aufgebaut wird; das Projekt hält den Katalog mit seinen Kennungen und Fehlercodes). Aus dem Projekt wandert nichts ins Setup, was einen Projektnamen, Pfad, Fehlercode oder Bibliotheksnamen braucht. `AGENTS.md` verweist auf die allgemeinen Bausteine und regelt nur die Abweichungen und Ausprägungen.

## Befund aus E0/E1 (gemessen)

| Beobachtung | Beleg |
|---|---|
| Jede Story führt im Mittel etwa 10 Akzeptanzkriterien (AC) und etwa 10 Prüfzeilen; jedes Kriterium steht zweimal im Dokument | Auswertung der Story-Dateien US-0.1 bis US-1.6: 7 bis 24 AC, 8 bis 24 Prüfzeilen, 50 bis 90 Zeilen je Datei |
| Viele AC wiederholen sich in jeder Story: CSRF, Berechtigung, Doppelklick, Fokus nach Seitenwechsel, Fehler-Banner, doppelter Name | US-1.2 AC5/AC8 wird in US-1.3 bis US-1.6 jeweils neu verwiesen und neu geprüft |
| Der Browser-Rauchtest wird je Story neu geschrieben; im Repo liegt kein wiederholbares Skript | kein `scripts/`-Verzeichnis |
| Zeit je Story laut Commits: US-1.1 bis US-1.4 etwa 30 bis 70 Minuten; danach Nacht, Neustart, Nutzungslimit | `git log`; Anteil von Übergaben, Doku und Prüfläufen **nicht gemessen** |
| Die Lehren aus E0/E1 stehen nur in `AGENTS.md` und Story-Dateien; das Agenten-Setup enthält sie nicht (keine Treffer zu Rauchtest, Spike, Standardkriterien, Auftragszuschnitt) | Suche in `.opencode/agents` und `.opencode/skills` |
| `.opencode/` ist unversioniert; das neutrale Setup-Repo existiert (Skills identisch, Agenten nur im Frontmatter anders) | `git check-ignore`; Dateivergleich |

Was **nicht** gekürzt wird: Spikes vor dem Design, Browser-Rauchtest, Integrationstests mit echter Datenbank. Sie fanden die realen Fehler (US-1.1 AC7 und Sperren als nicht machbar; CSRF nach Sitzungsablauf, `TOO_SHORT` statt `PASSWORD_TOO_SHORT`, Fokusverlust, falsche Farbe der Löschen-Schaltfläche). Die Fallstudie bestätigt das: Der Fremdstand ohne diese Prüfungen hatte genau die Fokus-Falle wieder.

## Ergebnisse A: Projekt (dieses Repository)

| Nr. | Ergebnis | Ablage | Abnahme (Kern) | Wann |
|---|---|---|---|---|
| A1 | **Standardkriterien-Katalog** mit Kennungen (S-AUTH, S-CSRF, S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-SEITENWECHSEL, S-FOKUS-FEHLER, S-DOPPELTER-NAME, S-LOESCHEN-REFERENZ, S-I18N, S-A11Y) mit Given/When/Then, Testtyp und Verweis auf den vorhandenen E1-Test | `docs/stories/standard-kriterien.md` | Jede Kennung hat mindestens ein Beispiel aus E1 (Datei und Testname); Fehlercodes exakt wie im Backend | vor E2-Story-Schnitt |
| A2 | **Story-Vorlage** nach dem allgemeinen Verfahren (B2): eine Prüftabelle (Kriterium, Test, Ergebnis), Verweis auf Kennungen aus A1, Verlauf nur bei Statuswechsel mit fester Zeile für Beginn und Commit-Zeit (Messung) | `docs/stories/_vorlage.md` | Beispielstory (erste E2-Story) höchstens etwa halb so lang wie US-1.4, ohne Informationsverlust bei Abweichungen | vor E2-Story-Schnitt |
| A3 | **Browser-Rauchtest als eingechecktes Skript**, zunächst die E1-Reise (Schutz ohne Anmeldung, Anmeldung, Passwortwechsel, Feldfehler und Fokus, Benutzer anlegen, doppelter Name, Passwort zurücksetzen, Löschen mit Dialog, Abmelden); je Story kommt nur ein Zusatzabschnitt dazu; Ausgangsbasis sind die zwei Chrome-Skripte aus der Fallstudie (kopieren, nicht verlinken) | `scripts/smoke/`, ohne zusätzliche Abhängigkeiten; Aufruf in `AGENTS.md` | Lauf gegen frischen Stack grün; **Gegenprobe**: absichtlich eingebauter Fokus-Fehler macht den Lauf rot | vor E2-Story-Schnitt |
| A4 | **Vorarbeiten am Code** aus dem Vergleich: T-B1 bis T-B4 und T-F1 bis T-F3 (typisierte Routenrollen, zentrales JSON-Lesen, `SessionToken`-Wertobjekt, Übersetzer-Feldmapping; Formularbausteine, Rückkehrziel, Layout-Routen) | `vorarbeiten-aus-vergleich.md`; später Stories | je Vorarbeit verhaltensneutral, bestehende Tests (Backend 100, Frontend 144) plus genannte neue Tests grün | vor den fachlichen E2-Stories |
| A5 | **Projektregeln in `AGENTS.md`**: Auftragszuschnitt (klein: Backend und Frontend gemeinsam, groß: getrennt; unabhängige Stories parallel), Aufruf des Rauchtests, Verweis auf Katalog und Vorlage, Regel „Quellen der Bibliotheken zuerst lesen“ (bereits eingetragen) | `AGENTS.md` | Regeln stehen ohne Duplikat der allgemeinen Verfahren; verweisen auf `agent-setup` | mit A1 bis A3 |
| A6 | **Messung in E2:** je Story Zeit bis Commit, Länge der Story-Datei, Zahl der AC (davon Standardkriterien), Zahl der Übergaben, im Browser gefundene Mängel | Verlauf der Story-Dateien, `orchestration-summary.md` | nach drei Stories ausgewertet gegen die Baseline (30 bis 70 Minuten) | während E2 |

Zusammenspiel: T-F1 und T-F3 verkleinern den Aufwand je Pflegeseite; T-B1 entlastet S-AUTH/S-CSRF.

## Ergebnisse B: Agenten-Setup (projektübergreifend)

Alle Änderungen auf einem **eigenen Zweig** des Setup-Repos, je Baustein ein Commit, README-Katalog aktualisiert, Skills auf Englisch, Rollen auf Deutsch, UTF-8 mit LF ohne BOM, keine Projektbezüge. Änderungen dort nur auf ausdrückliche Anweisung des Auftraggebers (das Repo gehört nicht zu diesem Projekt).

| Nr. | Ergebnis | Ziel im Setup | Art |
|---|---|---|---|
| B1 | **Browser-Rauchtest als Verfahren:** echte Zeigerereignisse im echten Browser, frischer Zustand, Aufräumen im `finally`, Gegenprobe mit absichtlichem Fehler, Fokus nach Seitenwechsel und nach Fehlern prüfen, Befund mit zweitem Werkzeug gegenprüfen (Lehre aus dem Messartefakt); werkzeugneutral formuliert | neuer Skill `browser-smoke-testing`; Verweis in `e2e-tester` und `frontend-developer` | neu |
| B2 | **Standardkriterien und schlanke Story-Vorlage:** Kriterien mit Kennung, Story nennt nur Abweichungen, eine Prüftabelle, erste Story je Muster ausführlich, Folgestories schlank | `story-breakdown-acceptance-criteria` und `product-owner` | Ergänzung |
| B3 | **Spike vor dem Design bei externen Bibliotheken:** Quellen vor Bytecode lesen, Grenzen und Workarounds mit Beleg dokumentieren, Annahme im Experiment bestätigen | `architect` und `agent-workflow-orchestration` | Ergänzung |
| B4 | **Auftragszuschnitt und Messung:** kleine Aufträge, weil Zwischenstände unsichtbar sind; kleine vertikale Stories gemeinsam, große getrennt; unabhängige parallel; Zeit je Story messen | `agent-workflow-orchestration` und `agile-manager` | Ergänzung |
| B5 | **Aussagen eines Reviewers über den eigenen Code vor der Planung nachprüfen** (in der Fallstudie waren 2 von 5 Behauptungen über uns falsch) | `agent-workflow-orchestration` (Verifikation) und `clean-code-guardian` (Belege mit Datei und Zeile) | Ergänzung |
| B6 | **Übergabebericht mit ehrlicher Lücke:** vorn „nicht geprüft“, was nicht gebaut oder ausgeführt wurde, und ein Prüfbericht der tatsächlich durchgeführten Prüfungen (Muster aus der Fallstudie) | `agent-workflow-orchestration` | Ergänzung |
| B7 | **Spezifikations-Nachbau als Qualitätsprobe:** Ein unabhängiger Nachbau aus den Planungsdokumenten zeigt, ob sie als Spezifikation genügen und wo nur Nachweise (Tests, Rauchtest) das Ergebnis sichern | Retrospektiven-Skill (B8) als optionale Methode | Idee |
| B8 | **Retrospektive nach einer Etappe:** Befund mit Zahlen, Ergebnisse getrennt nach Projekt und Setup, Abnahme je Ergebnis, Messung der Wirkung; Entscheidung bei der Umsetzung, ob Erweiterung von `session-reflection-agents-md` oder eigener Skill (Regel des Repos: ein Skill je Aufgabenart) | `session-reflection-agents-md` oder neuer Skill | Ergänzung/neu |
| B9 | **Prompt-Hinweis:** Auftragsformulierung nennt ausdrücklich, ob Tests mitgeliefert werden sollen (Lehre des Chat-Assistenten) | `prompts/orchestrate.md` oder Skill-Hinweis | Ergänzung |

**Vorgehen im Setup:**
1. Erst A1 bis A3 im Projekt erproben (an den ersten drei E2-Stories), dann die bewährte Form verallgemeinern. B1, B2 und B4 hängen daran. B3, B5, B6 sind unabhängig und können früher übernommen werden, weil sie auf belegten Erfahrungen beruhen, nicht auf noch zu erprobenden Verfahren.
2. Jede Übernahme erhält einen Beleg aus diesem Projekt (Zahl, Fund oder Story) in der Commit-Beschreibung, damit Dritte die Herkunft nachvollziehen.
3. Danach unser `.opencode/` aus dem neutralen Stand neu ableiten (`role/creativity/access` zu `mode/temperature/permission`; E1-Erfahrung: eine nicht passende `temperature`-Zeile musste lokal entfernt werden). Kein Zurückschreiben aus `.opencode/` ins Setup per Hand.
4. Die Fallstudie des Freundes ist **informelles Feedback** und abgeschlossen. Ins Setup wandert nur, was in den bisherigen Bewertungen und Erkenntnissen (`fallstudie-fremdstand.md`) steht; eine laufende Rückmeldeschleife mit dem Freund ist nicht geplant. Neue externe Rückmeldungen würden nur auf ausdrückliche Anweisung des Auftraggebers in einer Retrospektive bewertet.
5. Nach jeder Etappe prüft die Retrospektive, ob neue allgemeine Lehren ins Setup gehören; das Ergebnis steht im Etappenprotokoll, auch wenn nichts zu übernehmen ist.

## Reihenfolge

1. A1, A2 (Product Owner, Orchestrator) und A3 (Frontend-Entwickler oder Browser-Test-Rolle) parallel, da getrennte Dateien; danach A5.
2. A4: Vorarbeiten am Code vor den fachlichen E2-Stories.
3. B3, B5, B6 jederzeit auf Anweisung ins Setup (belegt).
4. Nach den ersten drei E2-Stories: A6 auswerten, danach B1, B2, B4, B8, B9 aus den erprobten Verfahren übernehmen und `.opencode/` neu ableiten.

## Messung (Erfolgskriterium)

- **Baseline:** Zeit bis Commit je Story in E1 etwa 30 bis 70 Minuten (ohne Unterbrechungen), 50 bis 90 Zeilen je Story-Datei, 8 bis 24 AC.
- **Bewertung nach drei E2-Stories:** Sinkt die Zeit je vergleichbarer Story spürbar, ohne dass mehr Mängel erst nach dem Commit auffallen? Wenn nicht, nachjustieren. Keine Zahlenziele vorab; die Baseline ist grob.

## Risiken

- Zu knappe Stories verschlucken Abweichungen. Gegenmaßnahme: Abweichungen stehen immer als eigene Kriterien; Standardkriterien gelten nur, wo die Story sie nennt.
- Ein eingechecktes Rauchtest-Skript veraltet oder wird tautologisch. Gegenmaßnahme: Gegenprobe in A3, Lauf in jeder UI-Story.
- Parallele Stories stören sich bei `de.json` und `router.tsx`. Gegenmaßnahme: nach T-F3 klein; sonst in Reihenfolge.
- Projektwissen sickert ins Setup. Gegenmaßnahme: Prüffrage aus „Grundsatz der Ablage“ vor jedem Setup-Commit; Durchsicht auf Projektnamen, Pfade, Fehlercodes.
- Verfahren wandern zu früh ins Setup. Gegenmaßnahme: nur Erprobtes verallgemeinern (Vorgehen 1).

## Offene Punkte

- Wer A3 ausführt und ob das Skript unter `scripts/smoke/` liegt (Vorschlag ja; Node 22 hat `WebSocket` und `fetch`, keine Zusatzpakete). Die beiden Chrome-Skripte, die als Ausgangsbasis dienen, liegen bisher nur im Temp-Verzeichnis (`%TEMP%\opencode\friend`: `cdp-journey.mjs`, `cdp-focus.mjs`); es sind eigene Arbeitsartefakte der Prüfung, keine Teile der Fallstudie. Sie sind zu Beginn von A3 ins Repo zu übernehmen, bevor das Temp-Verzeichnis geräumt wird.
- Ob die Standardkriterien rückwirkend in E0/E1-Stories eingetragen werden: Empfehlung nein (Story-Dateien werden fortgeschrieben, nie umgeschrieben).

## Entschieden (Auftraggeber, 2026-12-06)

- Der Zugriff auf das Setup-Repo (`oopexpert/agent-setup`, lokal ausgecheckt) ist vorhanden; Änderungen dort wie oben beschrieben auf eigenem Zweig und nur auf ausdrückliche Anweisung.
- Rückmeldungen des Freundes: nur im Rahmen der bisherigen Bewertungen und Erkenntnisse (informelles Feedback), kein laufender Kanal.
- Die Fallstudien-Quelldatei wird **nicht aufbewahrt**. Beleg sind allein die Befunde in `fallstudie-fremdstand.md`; deshalb sind die Vorarbeiten aus Anlass und Abnahme heraus umsetzbar zu halten.
- Commits: semantisch zusammenfassen und trennen (Retrospektive R1 getrennt von den E2-Dokumenten).
