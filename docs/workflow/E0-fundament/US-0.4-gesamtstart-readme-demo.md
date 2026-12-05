# US-0.4: Gesamtstart mit einem Befehl, Testbefehle und README mit Demo-Anleitung

- **Status:** Done
- **Etappe:** E0 Fundament
- **Priorität:** Must (Etappenabnahme)
- **Abhängigkeiten:** US-0.1, US-0.2, US-0.3

## Story

Als Auftraggeber oder neuer Entwickler möchte ich nach einem frischen Checkout das gesamte System mit einem Befehl starten, prüfen und anhand einer README ausprobieren, damit ich ohne manuelle Zusatzschritte die Etappe E0 abnehmen und weiterarbeiten kann.

## INVEST-Begründung

Verbindet die drei Bausteine zum abnehmbaren Gesamtergebnis (Demo laut Roadmap). Wert: Erfolgssignal „frischer Checkout startet ohne manuelle Zusatzschritte". Klein, da nur Verdrahtung und Dokumentation.

## Scope

- IN: Compose-Services für Datenbank, Backend, Frontend (Projektpräfix `checkit`, eigene Host-Ports); Startreihenfolge; README mit Voraussetzungen, Start, Demo-Anleitung, Testbefehlen, Stoppen/Zurücksetzen, Fehlerbehebung; `.gitignore`; `architecture.md` mit Schichtenregeln und Erkenntnissen zu Javalin+oopdi und Java 17/21 (Risiken R2–R4 bewertet).
- OUT: CI-Pipeline, Produktionshärtung, Cloud-Betrieb, weitere Sprachen.

## Akzeptanzkriterien

- **AC1 – Ein Befehl:** Given ein frischer Checkout, installiertes Docker und eine `.env` aus `.env.example`, When `docker compose up` (ggf. mit `--build`) ausgeführt wird, Then starten Datenbank, Backend (inkl. automatischer Migration) und Frontend ohne weitere manuelle Schritte; die Frontend-URL aus der README zeigt „Backend: ok" und „Datenbank: ok" auf Deutsch.
- **AC2 – Startreihenfolge:** Given alle Services starten gleichzeitig, When die Datenbank noch nicht bereit ist, Then wartet das Backend kontrolliert (oder startet neu), und die Statusseite zeigt nie dauerhaft einen falschen Zustand; nach Bereitschaft zeigt sie „ok".
- **AC3 – Ausfalldemo:** Given das System läuft, When der Datenbank-Container gestoppt und „Status aktualisieren" betätigt wird, Then zeigt die Seite „Datenbank: nicht erreichbar"; When der Container wieder startet und erneut aktualisiert wird, Then zeigt sie „Datenbank: ok", ohne Neustart von Backend oder Frontend.
- **AC4 – Isolation:** Given fremde Container laufen auf dem Rechner, When das System gestartet, gestoppt (`docker compose down`) oder neu gestartet wird, Then bleiben fremde Container unberührt, und kein Host-Port von 5432, 55433, 3306 wird belegt.
- **AC5 – Testbefehle:** Given die in der README genannten Voraussetzungen (JDK 21, Maven, Node ≥ 22.12), When `mvn test` (Backend) sowie `npm ci`, `npm run typecheck`, `npm test`, `npm run build` (Frontend) ausgeführt werden, Then laufen alle grün; je Teil genügt ein Befehl bzw. eine Befehlsfolge, die in der README steht.
- **AC6 – README vollständig:** Given die README, When eine Person, die das Projekt nicht kennt, ihr Schritt für Schritt folgt, Then erreicht sie die Statusseite und kann die Demo (ok → Datenbank stoppen → Fehler → starten → ok) nachvollziehen. Die README enthält: Voraussetzungen, Konfiguration (`.env`), URLs und Ports, Start, Demo-Anleitung, Testbefehle, Stoppen, Zurücksetzen (Hinweis, dass das Löschen der Volumes Daten entfernt), Fehlerbehebung bei Portkonflikt/fehlender `.env`.
- **AC7 – Keine Geheimnisse:** Given das Repository und die Container-Logs nach dem Start, When nach Zugangsdaten gesucht wird, Then finden sich nur Dummy-Werte in `.env.example`; `.env`, `node_modules/`, `target/`, `dist/` sind von der Versionierung ausgeschlossen.
- **AC8 – Architekturdokument:** Given `docs/workflow/00-masterplan/architecture.md`, When es gelesen wird, Then enthält es Schichtenregeln, die oopdi-Regeln, das Ergebnis zu Javalin+oopdi (Lebenszyklus), die Bewertung der Java-17/21-Kompatibilität (R4) sowie die Entscheidung zur Koexistenz von eigenen Migrationen und dem `sec_*`-Schema.

## Annahmen / Notizen

- UX-Kriterien liegen in US-0.3; hier keine neue UI.
- Für den Architekten: Port-Vergabe, Basis-Images, Healthchecks und Dev-Proxy; ob ein Sammelskript für alle Tests sinnvoll ist (nicht gefordert).
- Etappenende: `AGENTS.md` per Skill `session-reflection-agents-md` prüfen (Roadmap-Regel).

## Verifikation

Stand 2026-12-05, Docker 29.4.1, Windows PowerShell 5.1. Alle Befehle im Repo-Wurzelverzeichnis, `.env` aus `.env.example` (Dummy-Werte). Alle langlaufenden Befehle mit `-d` bzw. Zeitlimit; keine Prozesse im Vordergrund offen gelassen.

**Umgesetzt:** `backend/Dockerfile` (Build `maven:3.9-eclipse-temurin-21`, Laufzeit `eclipse-temurin:21-jre-alpine`, Benutzer `checkit`), `frontend/Dockerfile` + `frontend/nginx.conf` (Build `node:24-slim`, Laufzeit `nginx:1.30-alpine`, Benutzer `nginx`), `backend/Dockerfile.dockerignore` und `frontend/Dockerfile.dockerignore` (BuildKit-Variante der `.dockerignore` je Dockerfile, da beide Dienste dieselbe Kontextwurzel nutzen), Dienste `backend` und `frontend` in `docker-compose.yml`, `README.md`. Images: Backend 328 MB, Frontend 102 MB.

**Risiko Klassenpfad-Wildcard (design.md 7): kein Problem.** Der Eintrag `-cp /app/checkit-backend.jar:/app/lib/*` im ENTRYPOINT (Exec-Form, ohne Shell) funktioniert unter Linux im Container: Der Java-Launcher expandiert das Wildcard, der oopdi-Scan findet alle Beans; der Container startet, Flyway migriert (`1 Migration(en) angewandt, Schemaversion 1`), `GET /api/health` liefert `200 {"status":"ok",…}`. Eine explizit aufgezählte Klassenpfadliste war nicht nötig.

| AC | Prüfung und Ergebnis | Bewertung |
|---|---|---|
| AC1 | `docker compose down -v` (nur Projekt `checkit`), dann `docker compose up -d --build`: db → backend → frontend starten ohne weitere Schritte, nach rund 20 s alle drei `healthy`. Chrome headless (DevTools-Skript, außerhalb des Repos) öffnet `http://127.0.0.1:18081/`: Weiterleitung auf `/status`, Titel „Systemstatus – CheckIt“, `lang="de"`, Text „Backend: ok“ und „Datenbank: ok“, kein horizontaler Scroll. Außer dem erwarteten 503 (siehe AC3) keine Konsolen-/CSP-Meldung. Migration läuft im Backend-Start (Log siehe oben). Nicht geprüft: ein echter frischer `git clone` in ein neues Verzeichnis (neue Dateien dieser Story waren noch nicht committet); Ersatz: Docker-Build-Kontext enthält nur eingecheckte Quellen (siehe AC7). | **Erfüllt** |
| AC2 | Backend isoliert gestartet, während die DB gestoppt war (`docker compose stop db`, `up -d --no-deps --force-recreate backend`): Log zeigt „Datenbank noch nicht erreichbar (Versuch n)“ im 2-s-Takt ohne URL/Zugangsdaten; währenddessen liefert der Frontend-Proxy für `/api/health` `502` (Seite: „Backend: nicht erreichbar“, nie „ok“); Backend direkt: keine Verbindung (HTTP startet erst nach Migration). Nach `start db` (ca. 20 s später geprüft): „Backend bereit“, `/api/health` `200`. Im Normalstart sorgt `depends_on: service_healthy` (db → backend → frontend) dafür, dass das Backend erst nach gesunder Datenbank startet. | **Erfüllt** |
| AC3 | Browser-Skript mit echten Klicks auf „Status aktualisieren“: ok → `docker compose stop db` → Klick → „Backend: ok“, „Datenbank: nicht erreichbar“ → `docker compose start db` (bis `healthy`) → Klick → „Datenbank: ok“. HTTP-Prüfung `http://127.0.0.1:18081/api/health`: 200 → 503 `{"status":"error","components":{"backend":"ok","database":"unreachable"}}` (Antwortzeit ca. 2 s) → 200. `StartedAt` und `RestartCount` von Backend und Frontend vor und nach dem Ausfall identisch (`restarts=0`). Backend-Log: nur eine Zeile `Datenbankpruefung fehlgeschlagen: SQLTransientConnectionException SQLState=08003`. | **Erfüllt** |
| AC4 | `docker ps -a` vor und nach allen Läufen: `aitest-db-1` (Up, healthy), `aitest-backend-1`, `aitest-frontend-1`, `security-postgres-test`, `security-postgres-test-v18` unverändert (gleiche Status, Ports, keine Neustarts). `Get-NetTCPConnection -State Listen` auf 55440, 18080, 18081, 5432, 55433, 3306: nur 127.0.0.1:55440/18080/18081 (von den checkit-Containern); 5432, 55433 und 3306 werden nicht von uns belegt. Alle Befehle (`up`, `stop`, `start`, `down`) nur im Projekt `checkit`. | **Erfüllt** |
| AC5 | Backend: `. $env:USERPROFILE\.agent-env\java-maven.ps1; mvn test` in `backend/` → **Tests run: 53, Failures: 0, Errors: 0, Skipped: 0, BUILD SUCCESS** (inkl. Integrationstests mit Testcontainers). Frontend: `npm ci` (107 Pakete), `npm run typecheck` (grün), `npm test` → **66 Tests in 4 Dateien grün**, `npm run build` (grün, 382 kB JS). | **Erfüllt** |
| AC6 | README enthält alle geforderten Teile: Voraussetzungen, Konfiguration (`.env`), URLs und Ports, Start, Demo-Anleitung (ok → DB stoppen → „Status aktualisieren“ → „Datenbank: nicht erreichbar“ → DB starten → ok), Testbefehle, Stoppen, Zurücksetzen (mit Hinweis auf Datenverlust bei `down -v`), Fehlerbehebung (fehlende `.env`, Portkonflikt, Backend startet/wartet, geändertes Passwort bei bestehendem Volume, Docker-Dienst, Netz, Testcontainers). Die dort genannten Fehlermeldungen wurden real erzeugt und im Wortlaut übernommen (fehlende `.env`: `required variable POSTGRES_PASSWORD is missing a value …`; Portkonflikt: `Bind for 127.0.0.1:18080 failed: port is already allocated`); Demo-Schritte inkl. optionalem Backend-Ausfall (502 → „Backend: nicht erreichbar“, Neustart in ca. 3 s) selbst durchgespielt. **Nicht belegt: der Trockenlauf durch eine unbeteiligte Person.** Ich habe die README nur selbst Schritt für Schritt nachvollzogen; der Auftraggeber soll sie ohne Vorwissen gegenprüfen. | **Erfüllt**, Dritt-Trockenlauf offen (Auftraggeber) |
| AC7 | `git grep -n -i passw` (ohne Quellcode/Doku): Treffer nur `.env.example` (Dummy-Werte), `docker-compose.yml` (Variablen-Platzhalter) und die Bibliotheks-Jar (Binärtreffer); im Testcode steht die Konstante `Dummy-Initial-Passwort-1`. Das Passwort aus `.env` kommt weder in `docker history --no-trunc` der beiden Images noch in `docker image inspect` noch in `docker compose logs` (db, backend, frontend) vor; die Logs enthalten keine JDBC-URL. Das Passwort steht nur als Umgebungsvariable des laufenden Backend-/DB-Containers (sichtbar per `docker inspect` des Containers, üblich für lokale Entwicklung). `git check-ignore -v`: `.env`, `backend/target`, `frontend/node_modules`, `frontend/dist` sind ignoriert. Per temporärem Test-Dockerfile geprüft, dass der Build-Kontext von beiden Diensten weder `.env` noch `node_modules`, `target` oder `dist` enthält (Backend 61 Dateien, Frontend 33 Dateien; temporäre Prüfdateien wieder gelöscht). | **Erfüllt** |
| AC8 | In US-0.2 erfüllt (Abschnitte 3.2–3.6 in `architecture.md`); jetzt um das Docker-Ergebnis (Klassenpfad-Wildcard, Image-Größen, Port 8080 im Frontend-Container, Hikari-Loglevel) nachgezogen. | **Erfüllt** |

**Weitere Prüfungen (design.md 6.1/7):**
- **nginx:** `/api/…` wird an `backend:8080` weitergeleitet (Laufzeit-Namensauflösung über `127.0.0.11`; nach `--force-recreate` des Backends mit neuer IP wieder erreichbar, ohne nginx-Neustart); unbekannte API-Pfade liefern das Backend-404; SPA-Fallback: `/status` und `/gibt/es/nicht` liefern `index.html` (200), fehlende `/assets/…`-Dateien 404; Header `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy` an jeder Antwort; `index.html` `Cache-Control: no-cache`; Zugriffsprotokoll ohne Query-String.
- **Relative Aufrufe:** `fetch('/api/health')` im Frontend (Quelltext und Browserlauf im Container); Browserlauf zeigt keine CSP-Verstöße.
- **Healthchecks:** `db` (`pg_isready`), `backend` (`wget` auf `/api/health`), `frontend` (`wget` auf `/`) alle `healthy`; `depends_on: service_healthy` verkettet den Start. Das Backend meldet sich bei Datenbankausfall als `unhealthy` (503), Compose startet es dadurch nicht neu (`restart: on-failure` greift nur bei Prozessende).
- **Nicht-Root:** Backend-Prozess läuft als `checkit` (uid 100), nginx-Master und -Worker als `nginx` (uid 101).
- **Fehlerpfad fehlende `.env`:** `docker compose config` ohne `.env` bricht mit der Hinweismeldung ab.

**Abweichungen vom Design:** (1) Frontend-Container lauscht auf **8080** statt 80 (Nicht-Root ohne Spezialrechte, `architecture.md` Abschnitt 6 angepasst); (2) `.dockerignore` je Dienst als `<Dockerfile>.dockerignore` neben dem jeweiligen Dockerfile (Kontext ist die Repo-Wurzel; BuildKit); (3) `HEALTHCHECK` steht in `docker-compose.yml`, nicht im Dockerfile; (4) `SECURITY_ADMIN_PASSWORD` wird noch nicht an das Backend gereicht (erst E1).

**Nicht geprüft:** Trockenlauf durch Dritte (AC6), echter frischer `git clone`, Firefox/Safari/Geräte, Betrieb mit `CHECKIT_BIND_ADDRESS=0.0.0.0`.

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
| 2026-12-05 | Done | Umgesetzt (CI/CD-/Docker-Spezialist): Dockerfiles, nginx.conf, `.dockerignore`, Compose-Dienste, README; alle AC geprüft (siehe Verifikation), `mvn test` 53 Tests und Frontend-Befehle grün; Dritt-Trockenlauf der README (AC6) beim Auftraggeber offen; Commit durch den Orchestrator |
