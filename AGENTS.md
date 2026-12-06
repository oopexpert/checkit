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
- UI-Stories brauchen zusaetzlich einen Browser-Rauchtest (Chrome headless per DevTools-Protokoll, echte Mausklicks statt `.click()`, frischer Stack mit `docker compose down -v` und `up -d --build`, weil ein geaendertes Admin-Passwort im Volume bleibt). Er fand in E1 Fehler, die Unit-Tests nicht sahen: deaktivierte Buttons verlieren im echten Browser den Fokus (jsdom nicht; zentral im Hook `useSubmit` geloest), Fokus nach Seitenwechsel auf die `h1`, CSS-Reihenfolge, Token-Bindung nach Sitzungsablauf.
- Frontend-Fehlercodes muessen exakt den Backend-Codes entsprechen; Tests bilden die reale Fehlerform der API nach (E1: `TOO_SHORT` statt `PASSWORD_TOO_SHORT` blieb im Test unbemerkt).
- Auftraege an Subagenten klein schneiden (Backend, Frontend, Browser-Rauchtest getrennt, je hoechstens ca. 25 Minuten): Zwischenstaende sind fuer den Orchestrator und den Auftraggeber nicht sichtbar. Waehrend der Entwicklung schnelle Tests (`-DexcludedGroups=integration`, `npm test -- <Datei>`), den vollen Lauf mit Docker einmal am Ende; bei Instabilitaet mehrfach wiederholen und die Ursache beheben statt Zeitlimits zu erhoehen.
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
- Node ^22.22.2 oder ^24.15.0 oder >= 26 (so in `frontend/package.json` unter `engines`), npm ist der einzige Paketmanager; Installation reproduzierbar mit `npm ci`.
- `mvn test` im Backend braucht laufendes Docker (Testcontainers startet eigene Container, nie fremde); ohne Integrationstests: `mvn test "-DexcludedGroups=integration"`.
- Dauerprozesse (Backend, Vite, Chrome headless) nie im Vordergrund starten (blockiert den Agentenlauf): `Start-Process -PassThru -WindowStyle Hidden` mit Ausgabe in Dateien, per Polling mit Zeitlimit auf Bereitschaft warten, PID merken und in `finally` beenden; `docker compose up` nur mit `-d`. Am Ende `docker compose down` (ohne `-v`, ausser fuer frischen Lauf des eigenen Projekts).
- Quelldateien nur mit dem Write-/Edit-Tool schreiben; `Set-Content -Encoding UTF8` fuegt in Windows PowerShell 5.1 eine BOM ein (javac: "Unzulaessiges Zeichen \ufeff").
- Die Bibliotheken `oopdi-core` und `security` liegen als Maven-Dateirepository in `backend/libs-repo` (eingecheckt, mit SHA-256 in dessen README); spaeter Umstellung auf ein Repository mit Zugangsdaten ist vorgesehen. Docker-Builds brauchen deshalb keine Zugangsdaten.
- `~\.m2\settings.xml` enthaelt Zugangsdaten: nie lesen oder ausgeben. `oopdi-core:2.0.0` und `security:1.0.0` liegen im lokalen `~\.m2\repository`; neue Versionen nur auf ausdrueckliche Anweisung.
- Die Quellen von `oopdi` und `oopsecurity` sind oeffentlich lesbar (`https://github.com/oopexpert/oopdi`, `.../oopsecurity`, dort `security/` und `security/AGENTS.md`; `main` entspricht `security:1.0.0`). Fuer Verhaltensfragen zur Bibliothek zuerst die Quellen lesen (webfetch auf `raw.githubusercontent.com`), nicht nur Bytecode per `javap`; Aenderungsvorschlaege an die Bibliothek als Anfrage dokumentieren, nie selbst im fremden Repo aendern.
- Docker: Auf dem Rechner laufen fremde Container (`aitest-*`, `security-postgres-test*`); diese nie anfassen, stoppen oder loeschen. Eigene Compose-Projekte verwenden das Projektpraefix `checkit` und eigene Host-Ports (nicht 5432, 55433, 3306).
- Keine Credentials in Dateien, Logs oder Commits. Entwicklungs-Zugangsdaten nur in `.env.example`-artigen Dateien mit offensichtlichen Dummy-Werten.

## Harte Architekturregeln (Kurzfassung, Details: `docs/workflow/00-masterplan/architecture.md`)
- Schichten zeigen nur nach innen: `adapters`/`bootstrap` -> `application` -> `domain`. Die finale Rechtepruefung ("darf Benutzer X Recht R auf Objekt O?") laeuft ausschliesslich ueber die oeffentliche API von oopsecurity (`SecurityUseCase`, Commands, Views); kein zweites Autorisierungssystem (z. B. Cerbos, Active Directory) und keine eigene Rechte-Datenhaltung daneben. Fachregeln der Anwendung (z. B. "ein Manager darf nur Pruefer zuweisen", "Administrator nicht als eigener Manager", Dienstbenutzer fuer Delegation) sind Fachlichkeit und ausdruecklich erlaubt, solange die Rechtepruefung selbst in oopsecurity bleibt (Auftraggeberentscheidung 2026-12-06).
- oopdi: genau ein Konstruktor je verwalteter Klasse, Klassen nicht `final`, keine `new`-Konstruktion verwalteter Klassen, Selbstaufrufe umgehen den Proxy. Interfaces sind nicht injizierbar: Ports sind konkrete Vertragsklassen im Wurzelpackage `de.oopexpert.checkit` (Profil `port`), Adapter Unterklassen (Profil `prod`), Testdoubles (Profil `test`). `getInstance` liefert einen Proxy; Konfigurationsfehler in `@PostConstruct` erscheinen erst beim ersten Aufruf. `ArchitectureTest` (ArchUnit) erzwingt diese Regeln und muss gruen bleiben.
- Persistenz-Schema nur ueber versionierte Migrationen, nie manuell.
- Authentifizierung: HttpOnly-Cookie, CSRF-Schutz fuer Mutationen; Thread-Kontext der Security-Sitzung wird je Request gebunden und in `finally` geloest.
- Grenzen von `security:1.0.0` (Details `docs/workflow/E1-login-benutzer/design.md`): keine administrative Sperre (Backlog US-1.7); `createUser` setzt das Passwortwechsel-Flag nicht (Workaround `updateUser`, Kompensation bei Fehler); nach Admin-Passwort-Reset zwingend `revokeUserCliSessions`; Anmeldenamen unterscheiden Gross-/Kleinschreibung (Anwendung normalisiert auf Kleinschreibung). Kein zweites Autorisierungssystem daneben bauen; Bibliothekserweiterungen nur auf Anweisung.

## Abschluss groesserer Aufgaben
Am Ende jeder Etappe die AGENTS.md gegen gewonnene, verifizierte Projekterkenntnisse pruefen (Skill `session-reflection-agents-md`), nur dauerhaft relevante Regeln aufnehmen.
