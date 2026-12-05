# AGENTS.md (CheckIt Neuaufbau)

CheckIt ist eine Anwendung zur Qualitaetspruefung im Reinigungsgewerbe (Mandanten, Pruefschemata, Pruefprofile, Pruefungen, Bewertungen). Dieses Repository ist der Greenfield-Neuaufbau auf neuem Stack. Das Altsystem (`../checkit`, Bare-Repo) dient nur als fachliche Referenz und wird nur gelesen, wenn eine Story es braucht.

## Zielstack (Entscheidungen des Auftraggebers)
- Frontend: React (TypeScript, responsive, i18n von Anfang an; Oberflaeche Deutsch, Sprachdateien erweiterbar).
- Backend: Java 21, Javalin als Webserver, Dependency Injection mit `de.oopexpert.oopdi:oopdi-core` (GitHub `oopexpert/oopdi`).
- Security: `de.oopexpert.security:security` (GitHub `oopexpert/oopsecurity`, Java 17, Ports and Adapters). Die Bibliothek kennt nur InMemory und PostgreSQL.
- Datenbank: PostgreSQL (erster Ansatz, weil der Security-Adapter schon existiert). MySQL ist verworfen, solange kein Grund entsteht.
- Betrieb lokal ueber Docker Compose. Greenfield: keine Datenmigration, keine produktiven Altdaten.
- Abstraktionen aus dem Altprojekt `general` (Validierung/FieldError, Referenzintegritaet, Parent-Konzept, Aenderungsstempel) werden bei Bedarf innerhalb dieser Anwendung neu und sauber umgesetzt, nicht als eigenes Repository und nicht als Code-Kopie.

## Arbeitsweise
- Gesamtplan steht in `docs/workflow/00-masterplan/`; Detailplanung (Stories, Design) nur fuer die jeweils naechste Etappe. Jede Etappe liefert ein sichtbares, ausprobierbares Ergebnis mit Demo-Anleitung.
- Story-Historie: `docs/workflow/E<n>-<slug>/` je Etappe (Strategie/Design/`orchestration-summary.md`, je Story `US-<n>.<m>-<slug>.md` mit Given/When/Then, Status und Verlaufstabelle). Gesamtindex: `docs/stories/INDEX.md`. Story-Dateien werden fortgeschrieben, nie geloescht.
- Eine Story gilt erst nach Tests und Pruefung der Akzeptanzkriterien als abgeschlossen. Danach genau ein Commit pro Story (inkl. Story-Datei mit Status "Done").
- Fuer alle UI-relevanten Stories und Implementierungen gelten die Standards aus `.opencode/skills/ui-ux-interaction-standards/SKILL.md`. Technische IDs nie als Formularwerte oder Auswahloptionen offenlegen.
- Sprache: Doku und Benutzertexte Deutsch, Code-Bezeichner Englisch. Benutzertexte nie hartkodiert im Code, sondern ueber i18n-Schluessel. AGENTS.md ohne Umlaute (ae/oe/ue/ss).
- Fachbegriffe: Die Zuordnung Deutsch (UI) zu Englisch (Code) steht im Glossar des Masterplans (`docs/workflow/00-masterplan/strategy.md`); nicht abweichend benennen.

## Git
- Das Git-Root ist dieses Verzeichnis, Branch `main`. Commit pro abgeschlossener Story ist vom Auftraggeber ausdruecklich erlaubt (Commit-Message: `US-<n>.<m>: <kurzer Titel>`; Nicht-Story-Arbeit mit Conventional-Commit-Praefix `docs:`/`chore:`/`feat:`/`fix:`).
- Kein Push, kein Release, kein Force, kein Amend ohne ausdrueckliche Anweisung. Vor jedem Commit `git status` und `git diff --stat` pruefen; nur beabsichtigte Dateien stagen; nie Secrets, `node_modules/`, `target/`, `dist/`, `.opencode/`.
- `git config --local user.name` und `user.email` muessen gesetzt sein; fehlen sie, den Auftraggeber fragen und nur lokal setzen.

## Shell und Umgebung (Windows PowerShell 5.1)
- Kein `&&` (stattdessen `cmd1; if ($?) { cmd2 }`), Pfade mit `\`, Classpaths mit `;` in Anfuehrungszeichen. Mehrzeilige Textaenderungen mit edit/write-Tool, nicht per PowerShell-Replace.
- Vor dem ersten `mvn`-Aufruf jeder Session: `. $env:USERPROFILE\.agent-env\java-maven.ps1` (setzt JDK 21 und Maven 3.9.15) im selben Befehl wie `mvn`. Maven-Ausgabe kompakt filtern: `mvn test 2>&1 | Select-String 'Tests run:|ERROR|BUILD'`; nicht mit `-q` laufen lassen.
- Node >= 22.12, npm ist der einzige Paketmanager; Installation reproduzierbar mit `npm ci`.
- `~\.m2\settings.xml` enthaelt Zugangsdaten: nie lesen oder ausgeben. `oopdi-core:2.0.0` und `security:1.0.0` liegen im lokalen `~\.m2\repository`; neue Versionen nur auf ausdrueckliche Anweisung.
- Docker: Auf dem Rechner laufen fremde Container (`aitest-*`, `security-postgres-test*`); diese nie anfassen, stoppen oder loeschen. Eigene Compose-Projekte verwenden das Projektpraefix `checkit` und eigene Host-Ports (nicht 5432, 55433, 3306).
- Keine Credentials in Dateien, Logs oder Commits. Entwicklungs-Zugangsdaten nur in `.env.example`-artigen Dateien mit offensichtlichen Dummy-Werten.

## Harte Architekturregeln (Kurzfassung, Details: `docs/workflow/00-masterplan/architecture.md`)
- Schichten zeigen nur nach innen: `adapters`/`bootstrap` -> `application` -> `domain`. Fachentscheidungen zur Sicherheit laufen ausschliesslich ueber die oeffentliche API von oopsecurity (`SecurityUseCase`, Commands, Views); keine eigene Rechtelogik daneben.
- oopdi: genau ein Konstruktor je verwalteter Klasse, Klassen nicht `final`, keine `new`-Konstruktion verwalteter Klassen, Selbstaufrufe umgehen den Proxy.
- Persistenz-Schema nur ueber versionierte Migrationen, nie manuell.
- Authentifizierung: HttpOnly-Cookie, CSRF-Schutz fuer Mutationen; Thread-Kontext der Security-Sitzung wird je Request gebunden und in `finally` geloest.

## Abschluss groesserer Aufgaben
Am Ende jeder Etappe die AGENTS.md gegen gewonnene, verifizierte Projekterkenntnisse pruefen (Skill `session-reflection-agents-md`), nur dauerhaft relevante Regeln aufnehmen.
