# Lehren: Pruefliste und Rollenzuordnung

Zweck und Herkunft: aus AGENTS.md, Stand 2026-12-14. Die Langfassungen (woertlich aus der Originalversion, mit Belegen) liegen in den Dateien dieses Ordners; AGENTS.md enthaelt nur die Regelzusammenfassung. Diese Pruefliste belegt je Regel, dass sie in AGENTS.md erhalten ist und wo die Langfassung steht. Abkuerzungen der Dateien: **E2W23** = `e2-welle23-teststrategie-details.md`, **RT** = `rauchtest-entwicklung.md`, **UI** = `ui-feinschliff.md`, **EA** = `entwickler-arbeitsweise.md`, **GIT** = `git-release.md`.

## Welche Lehren-Datei nennt der Orchestrator im Auftrag?

| Rolle | Pflicht im Auftrag | Zusaetzlich bei Bedarf |
|---|---|---|
| Orchestrator (eigene Arbeit) | EA (Orchestrierung nach US-2.12, Auftragsschnitt, Review), E2W23 (Lehren E2/Welle 23, Tore) | RT (Volllauf, Abzug, Berichte pruefen), GIT (Release) |
| Backend-Entwickler | EA (Regeln (a), (a2)), E2W23 (Ebenen T1 bis T4, Tags `server`/`startup`, gemeinsamer Container, Gegenproben) | GIT (Maven-Parameter, Zeitzone) |
| Frontend-Entwickler | EA (Regeln (a), (a2), (d) Szenarien/Fakes), UI (CSS- und PowerShell-Fallen, Commit-Ketten) | RT (wenn Rauchtest-Abschnitt in derselben Story) |
| Rauchtest-Autor | RT (beide Wege, Datenbasis, Altlauf-Umbau, Zerlegung), UI (3), (4), (6) (Stack, Template-Literale, Waitbedingungen), EA (b), (c) | E2W23 (Lehren E2 (4), Welle 23) |
| Reviewer | EA (Review-Absatz, Trivialitaeten), E2W23 (T3-Kriterien, "Nie per IT", Gegenprobe-Regeln) | RT (Lehren Altlauf-Umbau (4): Gegenprobe) |

## Pruefliste

Spalte "in AGENTS.md": Abschnitt der neuen AGENTS.md, in dem die Regel als Zusammenfassung steht.

| Regel (Kurzfassung) | in AGENTS.md (ja, Abschnitt) | Details in Datei |
|---|---|---|
| Gesamtplan, Detailplanung nur naechste Etappe, Demo-Anleitung, Glossar | ja, Arbeitsweise | EA (Originalabsatz) |
| Story-Historie/Index, Dateien nie loeschen, Vorlage, Kennungen, Commit-Hash nicht nachtragen | ja, Arbeitsweise | EA |
| "Done" erst nach Tests und Akzeptanzpruefung, ein Commit je Story | ja, Arbeitsweise | EA |
| UI-Story braucht Rauchtest-Abschnitt, Skript erweitern, frischer Stack, Startpasswort, Gegenprobe in Kopie | ja, Arbeitsweise | EA |
| Frontend-Fehlercodes = Backend-Codes (`TOO_SHORT`) | ja, Arbeitsweise | EA |
| Subagenten-Auftrag max. ca. 25 min, "entscheide selbst", Schnitt klein/gross, parallel/nacheinander, Messblock | ja, Arbeitsweise | EA |
| Review nur bei Sicherheits-/Vertragsbezug, Befunde mit Datei:Zeile, Ablehnung begruendet, Reviewer-Aussagen pruefen | ja, Arbeitsweise; Teststrategie (Tore nach Risiko) | EA, E2W23 |
| UI-Standards-Skill, IDs nie offenlegen | ja, Arbeitsweise | EA |
| Sprache, i18n, AGENTS.md ohne Umlaute | ja, Arbeitsweise | EA |
| Ebenen T1 bis T4, Fake-Beleg nach T1/T2 | ja, Teststrategie | E2W23 |
| T3 nur bei Integrationsrisiko, Javadoc-Satz, Pruefffrage Fake | ja, Teststrategie | E2W23 |
| Nie per IT: Statuscodes, CSRF, Namensregeln u. a. | ja, Teststrategie | E2W23 |
| Form von T3 (je Klasse eine DB, max. 3 Methoden, `*IT`-Namen) | ja, Teststrategie | E2W23 |
| Standardkriterien S-AUTH/S-CSRF/S-SITZUNGSABLAUF zentral, Spalte "Ebene" | ja, Teststrategie | E2W23 |
| Laeufe: gezielt, Unit-Suite vor Commit, voller Docker-Lauf nur Etappenende | ja, Teststrategie | E2W23 |
| Nach Wiederherstellen der Originaldatei `LastWriteTime` neu setzen | ja, Teststrategie (Laeufe) | E2W23 |
| Gegenproben max. 2 je Story, nur Schutzmechanismen | ja, Teststrategie (Laeufe); Orchestrierung | E2W23, EA |
| Tag `server`: hoechstens zweimal je Auftrag, Befehle, Bericht nennt Zahl | ja, Teststrategie | E2W23 |
| Gemeinsamer Container `TestApplication.slice()`, `reset()`, `resetFakes()` | ja, Teststrategie | E2W23 |
| Tag `startup`: nur Etappenende oder Diff-Nachweis, Migrationen/Routen kein Grund, Befehle | ja, Teststrategie | E2W23 |
| Tore nach Risiko (`klein`: ein Auftrag, kein Review, 30 min) | ja, Teststrategie | E2W23 |
| Abbruchregel bei doppelter Zeitueberschreitung | ja, Teststrategie | E2W23 |
| Orchestrierung (1) bis (8) nach US-2.12 (Zeit messen, rot diagnostizieren, Gegenprobe-Pflicht, Auftragszahl, Ergebniszeilen) | ja, Orchestrierung | EA |
| Lehren E2 (1) Gegenprobe an erwarteter Assertion | ja, Orchestrierung | E2W23 |
| Lehren E2 (2) Kaskaden einzeln gegenpruefen, Rechte-Belege mit Objekt | ja, Orchestrierung | E2W23 |
| Lehren E2 (3) Bericht "Mangel/Skriptfehler" ohne Browserbeleg nicht uebernehmen | ja, Orchestrierung | E2W23 |
| Lehren E2 (4) Abschnitte einsortieren, auf Element warten, Fokus-Assertion, mind. 4 Gesamtlaeufe | ja, Orchestrierung | E2W23 |
| Lehren E2 (5) Edit-Tool nicht mit Konsolenausgabe, U+FFFD-Pruefung, Trefferzahl | ja, Orchestrierung | E2W23 |
| Lehren Welle 23: Rauchtest im Hintergrund, `run-isolated.ps1`, 7-min-Abbruch, `HINWEIS` | ja, Orchestrierung | E2W23 |
| Lehren Welle 23: Schutz mit zwei Wegen je Weg ein Test; Basisvergleich; Image neu bauen; `git archive` nie per Pipe | ja, Orchestrierung | E2W23 |
| Zwei Rauchtest-Wege: neu = Datenbasis ohne Docker; Altlauf E1-E3 = Abzug | ja, Rauchtest-Entwicklung (Kopf) | RT |
| Vite-Dev-Server aus `scripts\dev`, `npm run sandbox` existiert nicht, Backend lokal, nur DB in Docker | ja, Rauchtest-Entwicklung | RT |
| `Start-Process` nie, `run-detached.ps1` fuer Dauerprozesse/lange Laeufe | ja, Rauchtest-Entwicklung (Dauerprozesse); Shell und Umgebung | RT |
| Datenbasis: `seed.ps1`, `dataset.mjs`, neue Abschnitte legen keine Daten an, Aufrufform | ja, Rauchtest-Entwicklung | RT |
| Aelterer Weg: `restore-snapshot.ps1`, Teillauf, Volllauf nur Orchestrator, Texte nach Teillauf nicht aendern | ja, Rauchtest-Entwicklung | RT |
| Lehren E4 (1) ein Volllauf je Welle, Ausnahmen | ja, Rauchtest-Entwicklung (Lehren E4) | RT |
| Lehren E4 (2) kleine UI-Stories in einem Auftrag | ja, Rauchtest-Entwicklung (Lehren E4) | RT |
| Lehren E4 (3) Berichte am Beleg pruefen, `scripts\test-result.ps1` | ja, Rauchtest-Entwicklung (Lehren E4) | RT |
| Lehren E4 (4) neue Abschnitte: benannte `step()`, Zustand im Kommentar, eigener Mandant | ja, Rauchtest-Entwicklung (Lehren E4) | RT |
| Lehren E4 (5) Story-Messung ausfuellen | ja, Rauchtest-Entwicklung (Lehren E4) | RT |
| Lehren E4 Abnahme (1) bis (5): Volllauf nach Phasenaenderung, Textsuche, 6 Wiederholungen, Verzoegerung erzwingen, kein `\/` | ja, Rauchtest-Entwicklung (Lehren E4) | RT |
| Lehren Altlauf-Umbau (1) alten Block loeschen statt auskommentieren | ja, Rauchtest-Entwicklung (Altlauf-Umbau) | RT |
| Lehren Altlauf-Umbau (2) Abzug neu erzeugen bei Aenderung `dataset/`/`seed.mjs` | ja, Rauchtest-Entwicklung (Altlauf-Umbau) | RT |
| Lehren Altlauf-Umbau (3) bis (5) Texte aus Meldung, Gegenprobe an bestehendem Sollwert, `_*`-Kopien, ein Abschnitt je Auftrag | ja, Rauchtest-Entwicklung (Altlauf-Umbau) | RT |
| Lehren Skript-Zerlegung (1) bis (5): Typ-Checker, Namensvergleich, ein Zustandsobjekt, eine Stufe je Auftrag, keine Referenz ueberschreiben | ja, Rauchtest-Entwicklung (Altlauf-Umbau und Skript-Zerlegung) | RT |
| UI-Feinschliff (1) `Link` mit Klasse `button` braucht `display: flex` | ja, UI-Feinschliff | UI |
| UI-Feinschliff (2) `hidden` bei eigenem `display`: `.x[hidden]` | ja, UI-Feinschliff | UI |
| UI-Feinschliff (3) keine `dev-up`/`backend-up` waehrend Hintergrundlauf, `dev-status.ps1` | ja, UI-Feinschliff | UI |
| UI-Feinschliff (4) Template-Literale nur per `@'...'@`/Edit-Tool, CRLF, Listenindex | ja, UI-Feinschliff | UI |
| UI-Feinschliff (5) `npm test; git commit` bricht nicht ab, sporadische Tests doppelt | ja, UI-Feinschliff | UI |
| UI-Feinschliff (6) `waitExpression` nie mit Promise, `until(() => evaluate(...))` | ja, UI-Feinschliff | UI |
| Entwickler (a) Befunde buendeln (mind. fuenf unabhaengige) | ja, Arbeitsweise der Entwickler | EA |
| Entwickler (a2) Reihenfolge Implementierung, Tests, Lauf; max. drei Laeufe | ja, Arbeitsweise der Entwickler | EA |
| Entwickler (b) Stack nicht neu aufsetzen, Frontend-Image nur bei Quellaenderung | ja, Arbeitsweise der Entwickler | EA |
| Entwickler (c) eigenen Rauchtest-Abschnitt selbst ausfuehren | ja, Arbeitsweise der Entwickler | EA |
| Entwickler (d) Szenarien/Fakes (jsdom), `deps`, Gegenproben nur in Kopien | ja, Arbeitsweise der Entwickler | EA |
| Git: Commit pro Story, kein Push/Release/Force/Amend, Staging, `user.name` | ja, Git | (unveraendert in AGENTS.md) |
| Release/Deployment: Praefixe, Release nur auf Anweisung, ein Artefakt, `deploy.yml`, HTTPS-Reihenfolge | ja, Git | GIT |
| Shell: kein `&&`, Maven-Umgebung, Node, Docker, BOM-Falle, relative Pfade, Zugangsdaten | ja, Shell und Umgebung | (unveraendert in AGENTS.md) |
| Architektur: Schichten, oopsecurity, oopdi, Migrationen, Cookie/CSRF, Grenzen der Bibliothek | ja, Harte Architekturregeln | (unveraendert in AGENTS.md) |
| Abschluss: Reflexion und Retrospektive je Etappe | ja, Abschluss groesserer Aufgaben | (unveraendert in AGENTS.md) |
| Lehren Z1 (1) bis (5): Gegenproben nie von Hand, Berichte nicht ungeprueft, T3-Altzustand je Store, Slice-Client, Rauchtest-Konten | ja, Orchestrierung (Lehren Z1) | z1-zugehoerige.md (Prozessauswertung: docs/workflow/R8-retrospektive-z1/retrospektive.md; neutrale Fassung im Setup-Repository gent-setup, Zweig z1-retrospektive-erfahrungen) |
| Lehren I1 (1) bis (7): Entwickler nur gezielte Laeufe, Mutationen kompilierbar, Wrapper-Fallen, `run-isolated` nur detached, Eingaberegeln in Texten, Sprachwahl/Rauchtest-Pin, Modellwahl | ja, Orchestrierung (Lehren I1) | i1-sprache-lehren.md |
