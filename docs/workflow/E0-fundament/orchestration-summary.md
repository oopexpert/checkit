# E0 Fundament – Orchestrierungszusammenfassung

Stand: 2026-12-05.

## Auftrag

Greenfield-Neuaufbau von CheckIt auf dem Zielstack (React/TypeScript, Java 21 mit Javalin und oopdi, oopsecurity, PostgreSQL, Docker Compose). Etappe E0 „Fundament“ liefert ein sichtbares, ausprobierbares Ergebnis: ein System aus Datenbank, Backend und Statusseite, das mit einem Befehl startet und dessen Ausfallverhalten (Datenbank gestoppt/gestartet) in der Oberfläche nachvollziehbar ist. Grundlage: `docs/workflow/00-masterplan/` (Strategie, Roadmap, Architektur) und `docs/workflow/E0-fundament/design.md`.

## Phasen

1. **Planung:** Masterplan, Architektur (Spikes zu oopdi/Javalin/oopsecurity/Frontend-Toolchain), Stories US-0.1 bis US-0.4 sowie E1-Planung (Commit `95b5973`).
2. **Umsetzung je Story** in der Reihenfolge US-0.1 → US-0.2 → US-0.3 → US-0.4, je Story Tests, Prüfung der Akzeptanzkriterien und genau ein Commit.
3. **Etappenabschluss:** Gesamtstart verifiziert (US-0.4), Architekturdokument nachgezogen, `AGENTS.md`-Prüfung (Skill `session-reflection-agents-md`) durch den Orchestrator.

## Stories

| Story | Titel | Status | Commit |
|---|---|---|---|
| US-0.1 | Lokale Datenbank per Docker Compose mit Konfiguration ohne Geheimnisse | Done | `e5734b7` |
| US-0.2 | Backend mit Statusabfrage und versionierten Migrationen | Done | `8e0fe4d` |
| US-0.3 | Statusseite im Frontend mit Sprachdateien (i18n) | Done | `29b27b4` |
| US-0.4 | Gesamtstart mit einem Befehl, Testbefehle und README mit Demo-Anleitung | Done | `<Hash vom Orchestrator nachzutragen>` |

Vorangestellt: `95b5973` (docs: Masterplan, Architektur und Stories für E0 und E1).

## Artefakte

- `docker-compose.yml` (Projekt `checkit`: `db`, `backend`, `frontend`), `.env.example`, `.gitignore`, `README.md`
- `backend/`: `pom.xml`, `Dockerfile`, `Dockerfile.dockerignore`, `libs-repo/` (ADR-11), `src/{main,test}` (Javalin, oopdi, Hikari, Flyway, `V1__app_metadata.sql`, 53 Tests)
- `frontend/`: `package.json`/`package-lock.json`, `Dockerfile`, `Dockerfile.dockerignore`, `nginx.conf`, `src/` (Statusseite, i18n `de.json`, 66 Tests)
- `docs/workflow/00-masterplan/` (Strategie, Roadmap, Architektur), `docs/workflow/E0-fundament/` (Design, Stories, diese Zusammenfassung), `docs/stories/INDEX.md`

## Entscheidungen des Auftraggebers

- **PostgreSQL** als Datenbank (MySQL verworfen, solange kein Grund entsteht).
- **ADR-11:** Bibliotheken `oopdi-core` und `security` als eingechecktes Maven-Dateirepository `backend/libs-repo` (Host- und Docker-Build ohne GitHub-Zugangsdaten).
- **Neuschnitt von US-1.1 und US-1.5 akzeptiert** (Auswirkung der Bibliotheksgrenzen; Sperren/Entsperren wandert in den Backlog als US-1.7).
- **Git-Identität gesetzt** (lokal), Commit pro abgeschlossener Story erlaubt; kein Push.

## Tatsächlich ausgeführte Checks (US-0.4, 2026-12-05)

- `docker compose build` beider Images; `docker compose down -v`, dann `docker compose up -d --build` (frischer Start): alle Dienste `healthy`.
- HTTP: `/api/health` direkt (Port 18080) und über den nginx-Proxy (Port 18081); SPA-Fallback, 404 für fehlende Assets, Sicherheitsheader.
- Chrome headless (DevTools-Skript, nicht im Repo): Statusseite ok → `docker compose stop db` → „Status aktualisieren“ → „Datenbank: nicht erreichbar“ → `docker compose start db` → „Datenbank: ok“; keine Neustarts von Backend/Frontend; keine CSP-Meldungen.
- Startreihenfolge: Backend allein bei gestoppter Datenbank (Wartezeilen im Log, Proxy 502), danach Datenbankstart.
- Isolation: `docker ps -a` vor/nach (fremde Container unverändert); Listener nur 55440/18080/18081.
- Geheimnisse: Passwortsuche in `docker history --no-trunc`, `docker image inspect` und `docker compose logs` ohne Treffer; Build-Kontext je Dienst geprüft.
- Nicht-Root: Backend `checkit`, nginx `nginx`.
- Fehlerpfade: fehlende `.env`, Portkonflikt (Meldungen in die README übernommen).
- Tests: `mvn test` (Backend) **53 Tests grün**; Frontend `npm ci`, `npm run typecheck`, `npm test` (**66 Tests grün**), `npm run build` grün.
- Aufräumen: `docker compose down` (ohne `-v`); fremde Container unverändert; keine eigenen Prozesse offen.

## Hinweis zur Durchführung

Der Agent `backend-developer` war wegen eines Parameterfehlers nicht startbar; die Rolle wurde vom Agenten `general` übernommen.

## Demo-Anleitung E0

Siehe `README.md` im Repo-Wurzelverzeichnis (Abschnitt „Demo: Ausfall und Erholung der Datenbank“): `docker compose up -d --build` → <http://127.0.0.1:18081> zeigt „Backend: ok“, „Datenbank: ok“ → `docker compose stop db` → „Status aktualisieren“ → „Datenbank: nicht erreichbar“ → `docker compose start db` → „Status aktualisieren“ → ok.

## Offene Punkte

- **AC6 von US-0.4:** Trockenlauf der README durch eine unbeteiligte Person steht aus; der Autor hat sie nur selbst nachvollzogen.
- Nicht geprüft: Screenreader-Ausgabe, echte Geräte/Touch, Firefox/Safari, Betrieb mit `CHECKIT_BIND_ADDRESS=0.0.0.0`, ein echter frischer `git clone` mit den Dateien von US-0.4.
- `AGENTS.md`: Node-Mindestversion (steht dort „≥ 22.12“, tatsächlich `^22.22.2 || ^24.15.0 || >=26`) und Präzisierung der `new`-Regel für Tests angleichen (Etappenende-Prüfung).
- `package.json`-`engines` und README nennen Node ≥ 22.22.2; ältere Versionen sind nicht unterstützt.

## Erkenntnisse für `architecture.md` (bereits eingearbeitet, soweit dauerhaft relevant)

- **oopdi-Proxy:** `getInstance` liefert einen Proxy; Konfigurations-/Verdrahtungsfehler der Bean erscheinen erst beim ersten Aufruf (`start()`), nicht bei `getInstance` (K4 ergänzt).
- **Hikari-Loglevel `error` statt `warn`:** Hikari loggt Verbindungsfehler als WARN mit Stacktrace und Host/Port; die eigenen Logzeilen (Klassenname + `SQLState`) genügen (Abschnitt 3.9 angepasst).
- **Neue Settings `CHECKIT_HTTP_HOST`/`CHECKIT_HTTP_PORT`** (Standard `0.0.0.0`/`8080`; Tests nutzen Port 0) in Abschnitt 3.8.
- **Klassenpfad-Wildcard:** Funktioniert im Container; ENTRYPOINT in Exec-Form ohne Shell, der Launcher expandiert `/app/lib/*`, oopdi findet alle Beans (Abschnitt 3.1).
- **Frontend-Container:** nginx läuft als Nicht-Root auf Port 8080 (statt 80; Abschnitt 6 angepasst); `.dockerignore` je Dockerfile (`<Dockerfile>.dockerignore`) wegen gemeinsamer Kontextwurzel. Image-Größen: Backend 328 MB, Frontend 102 MB.
- **Backend-Healthcheck:** `unhealthy` bei Datenbankausfall (503) ist beabsichtigt und löst keinen Neustart aus.
