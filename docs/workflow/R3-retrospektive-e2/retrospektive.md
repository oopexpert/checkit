# Retrospektive R3 nach E2 (Mandanten und Schema-Stammdaten): Prozessauswertung

Stand: 2026-12-08, direkt nach US-2.30. Gegenstand ist die Arbeitsweise (nicht die Fachlichkeit) der Etappe E2 mit 29 aktiven Stories (US-2.1 bis US-2.30, US-2.8 entfallen). Methode: Skill `process-retrospective`. Quellen: `git log`, `docs/workflow/E2-mandanten-schema/orchestration-summary.md` (Wellen 1 bis 22), Messblöcke der Story-Dateien, `docs/workflow/R2-tempo-und-teststrategie/analyse.md`.

**Messunsicherheit (vorab):** Dauern sind Abstände zwischen Commits und enthalten Pausen, Docs-Commits und Nebenänderungen; über Nacht und bei Sitzungswechseln nicht auswertbar (dort `–`). Der Anteil von Übergaben, Testläufen und Diagnose an der Zeit ist nicht systematisch gemessen. Die Zahlen sind grob; ihr Wert liegt im Vergleich der Größenordnungen.

## 1. Befunde mit Zahlen

| Nr. | Beobachtung | Beleg |
|---|---|---|
| F1 | **Musterwiederholung ist schnell, erste Story eines Musters langsam.** Wiederholungen: US-2.18 31, 2.19 26, 2.20 20, 2.22 28, 2.27 33 Minuten. Erste Stories eines Musters oder mit neuer Berührung: US-2.17 95 (Sandbox neu), 2.23 49, 2.24 62, 2.26 48, 2.28 68, 2.29 81 Minuten | Commit-Abstände (`git log`); 2.28 trotz Muster 68, weil Gegenprobe aus dem falschen Grund rot wurde |
| F2 | **Skript-Story mit Größe `klein` brauchte 70 Minuten statt 30** (US-2.30, 12:29 bis 13:37). 41 Minuten im Entwicklerauftrag (5 Skriptläufe statt höchstens 3), danach 6 Orchestrator-Gesamtläufe mit je 2 bis 2,5 Minuten plus Stackaufbau. 5 Skriptfehler, 0 Anwendungsmängel | Wellen-Eintrag 22, Messblock US-2.30 |
| F3 | **Rauchtest-Fehler waren überwiegend Skriptfehler.** US-2.24: 3 Skriptfehler, 1 Mangel; US-2.25: 2 Skriptfehler (Fokus auf falsches Element, Abschnitt zwischen bestehende gesetzt); US-2.29: 1; US-2.30: 5, 0 Mängel. Echte Anwendungsmängel durch den Rauchtest in E2: mindestens 3 (US-2.18 falscher Marker „Neu angelegt“ statt „Umbenannt“, US-2.24 Fokus nach letztem Typ, dazu die Regression `409 USER_ALREADY_EXISTS` ohne Meldung laut `AGENTS.md`; keine vollständige Zählung) | Wellen 10, 16, 17, 21, 22 |
| F4 | **Entwicklerberichte „echter Mangel“ ohne Browserbeleg waren in 3 von 3 Fällen falsch** (US-2.24, 2.25, 2.29: jeweils Skriptfehler). Der Entwickler in US-2.30 ordnete dagegen richtig ein, mit Beleg im Bericht | Wellen 16, 17, 21, 22 |
| F5 | **Laufgrenzen im Auftrag wirken nur mit Zählregel.** Frontend npm je Auftrag: US-2.27 10 Läufe (Grenze 3), US-2.28 3 (nach Verschärfung „jeder Aufruf zählt“), US-2.29 7; Rauchtest US-2.30 5 (Grenze 3); Maven B1 US-2.29 7+4 (Grenzen 5 und 4) | Wellen 19, 20, 21, 22 |
| F6 | **Reviews fanden die schwerwiegenden Befunde, die Tests nicht sahen:** 4 hoch, jeweils „Schutz ohne Test“ (US-2.15 Rechte nur für einen Endpunkt getestet; US-2.17 und US-2.23 Mandantenfilter der SQL ungetestet; US-2.26 Kaskade belegte nur die erste Anweisung), 0 kritisch; mehrere mittel. Nach der Lehre aus 2.26 trug der Auftrag sie weiter: 2.27 und 2.28 liefen ohne Review, 2.29 (mit Review) hatte 0 hoch | Wellen 7, 9, 15, 18, 21 |
| F7 | **Gegenproben wurden mehrfach aus dem falschen Grund rot oder gar nicht rot:** US-2.28 (falsche Ausnahme, Parameterbindung nicht angepasst), US-2.29 (zwei Fälle: Vertragstest prüfte nach `ensureUnregistered`; Pool-Rollback statt `setAutoCommit(false)`). Jeder Fall wurde durch den Orchestrator oder im selben Paket behoben | Wellen 20, 21 |
| F8 | **Architektenentwurf vor der Story fand Lücken vor dem Bau:** fehlende Detailseiten (US-2.23, 2.24), Bibliotheksverhalten `unregister` nicht idempotent (US-2.29), Spezifikationskonflikt AC1/AC2 erst im Browser (US-2.24) | Wellen 15, 16, 21 |
| F9 | **Umfang des Rauchtests:** 14 Schritte (E1) auf 124 (E2), Skript `smoke.mjs` 22 KB auf ca. 270 KB und ca. 2800 Zeilen; ein Lauf dauert ca. 2 Minuten; er lässt sich nicht ab einem Schritt fortsetzen (Admin-Passwort bleibt im Volume) | `git diff`, Läufe in Welle 22 |
| F10 | **Teststrategie R2 wirkte:** Backend-Unit-Suite ohne Docker statt jede Story mit Postgres; 334 Tests, ITs 32 (Docker) zum Etappenende; Frontend 462 Tests. Die Abbruchregel „doppelte Überschreitung“ wurde in US-2.30 nicht ausgelöst, obwohl sie formal zutraf (70 min, Budget 30), weil jeder Lauf einen neuen Fehler hinter dem vorherigen fand | Wellen 11 bis 21, Welle 22 |
| F11 | **Werkzeugfehler:** Ein Edit mit aus der Konsole kopiertem Text schrieb U+FFFD in `smoke.mjs` (5 Zeichen, per Zeichenprüfung bemerkt und repariert); eine Textsuche per `IndexOf` traf das erste Vorkommen im `attemptCleanup` statt im Schritt (Laufzeitfehler `username is not defined`) | Welle 22 |

**Nicht gemessen:** Zeitanteile von Übergaben und Wartezeiten; Tokenverbrauch; ob die Sandbox (Regel (d)) Zeit gespart hat (nur dass sie den Mangel in der Verdrahtung nicht fand, Welle 10); Aufwand der Auftraggeberfragen.

## 2. Ergebnisse, getrennt nach Ort

### Projektspezifisch (CheckIt)

| Nr. | Ergebnis | Akzeptanzkriterium | Ort | Status |
|---|---|---|---|---|
| P1 | Fünf neue Regeln in `AGENTS.md` (Gegenprobe-Güte, Kaskaden/Rechte-Belege, Entwicklerbericht mit Browserbeleg, Rauchtest-Skript-Einsortierung und Warten auf Elemente, Edit nur mit Read-Text). Quellen F3, F4, F6, F7, F11 | Regeln stehen in der Orchestrierungsliste; nächste drei Stories zeigen weder „Gegenprobe aus falschem Grund rot“ noch „Skriptfehler als Mangel gemeldet“ | `AGENTS.md`, Abschnitt Teststrategie | umgesetzt (dieser Commit) |
| P2 | Stories, die nur das Rauchtest-Skript oder die Demo ändern, bekommen die Größe `mittel` und ein Budget von 60 Minuten; sie planen mit mindestens 4 Gesamtläufen. Quelle F2 | Story-Kopf nennt Größe und Budget; Abweichung wird im Messblock begründet | `docs/stories/_vorlage.md` (Hinweis zur Größe) | offen, bei E3-Planung |
| P3 | Rauchtest-Wiederaufnahme-Modus (Anmelden mit gesetztem Neu-Passwort, Schritte ab Nummer oder Name) | Ein Diagnoselauf ab dem roten Schritt dauert unter 1 Minute; frischer Stack nur für den Gesamtlauf | `scripts/smoke/smoke.mjs`, Story im E3-Backlog | offen |
| P4 | `smoke.mjs` in Module teilen (Helfer, Abschnitte je Etappe), damit Einsortieren und Zustandsende je Abschnitt prüfbar sind | Datei unter ca. 800 Zeilen je Modul; Lauf bleibt 124/124 | `scripts/smoke/`, Story im E3-Backlog | offen, Architektenentscheidung |
| P5 | Abnahme der E2-Demo von Hand durch den Auftraggeber anhand der README (der Handdurchlauf fehlt; Abgleich gegen `de.json` ist erfolgt) | Auftraggeber bestätigt oder nennt Abweichungen; Abweichungen fließen in README und Rauchtest | `README.md`, Etappenprotokoll | offen (Auftraggeber) |
| P6 | Offene Fragen aus dem Etappenprotokoll (F1 Datenschutz Anmeldenamen, F2 weitere Administratoren als Prüfer, Hilfetext Gewichtung, „Prüfobjekt verschieben“) vor E3 klären | Entscheidung je Frage dokumentiert oder bewusst vertagt | `orchestration-summary.md` | offen (Auftraggeber) |

### Projektübergreifend (Vorschlag für `agent-setup`, nicht übertragen)

Aufnahme nur auf ausdrückliche Anweisung des Auftraggebers, auf eigenem Zweig, mit Herkunftsbeleg. Die Verfahren wurden in E2 praktisch erprobt (Beleg je Zeile); sie enthalten keine Projektnamen.

| Nr. | Ergebnis | Akzeptanzkriterium | Ort im Setup | Herkunft |
|---|---|---|---|---|
| X1 | Eine Gegenprobe gilt nur, wenn sie an der erwarteten Assertion fehlschlägt (Meldung lesen) und den Schutzmechanismus statt einer redundanten Absicherung trifft | Prüfliste des Reviewers und des Entwicklers nennt beides; Beispiele für „aus falschem Grund rot“ | Rolle Entwickler/Reviewer, Skill zu Tests | F7 |
| X2 | Ein Entwicklerbericht über einen UI-Fehlschlag muss die Einordnung „Skriptfehler oder Anwendungsmangel“ mit Beleg (Browserzustand, Code) enthalten; der Orchestrator übernimmt keine Einordnung ohne Beleg und sichert den Zustand selbst | Berichtsformat der Rolle verlangt das Feld; Orchestrator-Checkliste prüft es | Rolle Entwickler, Skill Orchestrierung, Skill Browser-Rauchtest | F3, F4 |
| X3 | Laufgrenzen im Auftrag werden nur eingehalten, wenn der Auftrag die Zählregel ausdrücklich nennt („jeder Aufruf zählt“) und den Bericht die Laufzahl verlangen lässt; ein Auftrag, der trotzdem überschreitet, wird beim nächsten Mal kleiner geschnitten | Auftragsvorlage enthält Zählregel und Berichtsfeld | Skill Orchestrierung | F5 |
| X4 | Skriptbasierte UI-Smoke-Tests: nach Navigation auf das konkrete Element warten (Ladezustand zeigt Pfad und Überschrift schon früher); neue Abschnitte dort einsortieren, wo der Folgeschritt den Anmeldezustand vorfindet; Zustand am Abschnittsende dokumentieren; Wiederaufnahme ab Schritt vorsehen | Prüfliste im Skill; ein Skript mit Wiederaufnahme-Modus erfüllt sie | Skill Browser-Rauchtest | F3, F9 |
| X5 | Ein Architekturentwurf vor der Story-Umsetzung lohnt, wenn die Story Annahmen über nicht vorhandene Seiten oder über Bibliotheksverhalten macht; der Entwurf prüft den Quelltext der Bibliothek | Entscheidungsregel im Skill zur Story-Zerlegung oder Rolle Architekt | Rolle Architekt | F8 |
| X6 | Texte für Dateiänderungen nie aus Konsolenausgaben kopieren (Kodierung), sondern aus dem Lese-Werkzeug; nach Änderungen an Nicht-ASCII-Dateien Ersatzzeichen zählen | Prüfzeile in der Rolle Entwickler | Rolle Entwickler | F11 (ein Fall; **unerprobt als Verfahren, nur Hypothese**) |

## 3. Messung der Wirkung

- **Baseline:** F1 (Musterwiederholung 20 bis 33 min, erste Story 48 bis 95 min), F3 (Skriptfehler je UI-Story im Mittel 1 bis 2, Mängel 0 bis 1), F5 (Laufgrenzüberschreitungen in 5 von 6 betrachteten Frontend-/Skriptaufträgen).
- **Auswertung:** nach den ersten drei vergleichbaren Stories in E3 (zwei Musterwiederholungen, eine erste Story). Frage: Sank die Dauer der Wiederholungen unter 30 Minuten, und tauchten Mängel, die die Tests nicht sahen, nicht später statt früher auf? Ohne Verbesserung Regeln P1 und P2 nachschärfen.
- **Keine Zielwerte vorab.**

## 4. Was gekürzt werden darf, und was nicht

- **Kürzbar (Beleg: kein Befund durch den Schritt):** Review bei Musterwiederholungen ohne neue Rechte (US-2.27 und 2.28 liefen ohne Review, in Rauchtest und Nachprüfung kein später gefundener Mangel); Docs-Commits für Hashes (schon abgeschafft). Ob die Länge der Wellen-Einträge im Etappenprotokoll gekürzt werden kann, ist nicht belegt (nicht gemessen, wer sie liest).
- **Beizubehalten (fanden echte Defekte):** Rauchtest im Browser (mindestens 3 Anwendungsmängel in E2 neben allen Fokus-/Sitzungsfunden aus E1), Review bei neuem Recht/neuer Transaktion (2 hoch, mehrere „Schutz ohne Test“), Architektenentwurf bei Annahmen über Unbekanntes (F8), IT mit echter Infrastruktur bei Migration/Sperre (`23001` statt `23503` war nur dort sichtbar).

## 5. Ergebnis

Übernommen: P1 (`AGENTS.md`). Offen: P2 bis P6, X1 bis X6 (Setup nur auf Anweisung). **Nicht zu übernehmen:** eine Verschärfung der Abbruchregel (ihre Anwendung hätte in US-2.30 keinen Gewinn gebracht, weil jeder Lauf ein neues Fehlerbild lieferte; stattdessen P2 und P3).
