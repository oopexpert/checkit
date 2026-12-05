# US-0.1: Lokale Datenbank per Docker Compose mit Konfiguration ohne Geheimnisse

- **Status:** Done
- **Etappe:** E0 Fundament
- **Priorität:** Must (Basis aller weiteren Stories)
- **Abhängigkeiten:** keine

## Story

Als Entwickler (oder Auftraggeber beim Ausprobieren) möchte ich die PostgreSQL-Datenbank des Projekts mit einem Compose-Befehl und einer Beispiel-Umgebungsdatei lokal starten, damit ich ohne manuelle Installation und ohne Konflikte mit anderen Containern auf dem Rechner eine laufende Datenbank habe.

## INVEST-Begründung

Eigenständig (keine Vorbedingung), klein (nur Datenbank + Konfiguration), prüfbar über `docker compose ps` und eine Datenbankverbindung. Wert: Fundament für Backend, Migrationen und spätere Sicherheits-Tabellen.

## Scope

- IN: Compose-Projekt mit Projektpräfix `checkit`; Service für PostgreSQL mit Health-Prüfung; persistentes Volume; Host-Port aus `.env` (eigener Port, nicht 5432/55433/3306); `.env.example` mit offensichtlichen Dummy-Werten; `.gitignore`-Einträge für `.env`.
- OUT: Backend- und Frontend-Container (US-0.4), Migrationen (US-0.2), README (US-0.4), Zugangsdaten für produktiven Betrieb.

## Akzeptanzkriterien

- **AC1 – Start:** Given ein frischer Checkout mit `.env` (Kopie von `.env.example`), When `docker compose up -d` für den Datenbank-Service ausgeführt wird, Then läuft ein Container im Compose-Projekt `checkit` und meldet sich nach kurzer Zeit als „healthy". *(Verifikation: `docker compose ps`)*
- **AC2 – Eigene Ports:** Given die Standardwerte aus `.env.example`, When die Datenbank läuft, Then ist sie auf dem Host über einen Port erreichbar, der weder 5432 noch 55433 noch 3306 ist, und der Port ist in `.env` änderbar, ohne eine Compose-Datei zu bearbeiten.
- **AC3 – Fremde Container unberührt:** Given auf dem Rechner laufen fremde Container (z. B. `aitest-*`, `security-postgres-test*`), When die Datenbank gestartet, gestoppt oder neu gestartet wird, Then bleiben diese Container unverändert; `docker compose down` betrifft nur das Projekt `checkit`.
- **AC4 – Persistenz:** Given die Datenbank enthält eine angelegte Testtabelle, When `docker compose down` (ohne Volumes zu löschen) und danach erneut `up` ausgeführt wird, Then ist die Tabelle noch vorhanden.
- **AC5 – Keine Geheimnisse im Repository:** Given das Repository, When nach Zugangsdaten gesucht wird, Then stehen Zugangsdaten nur als offensichtliche Dummy-Werte in `.env.example`; `.env` ist von der Versionierung ausgeschlossen.
- **AC6 – Fehlende Konfiguration:** Given `.env` fehlt oder ein Pflichtwert (z. B. Datenbank-Passwort) ist leer, When `docker compose up` ausgeführt wird, Then bricht der Start mit einem verständlichen Hinweis ab, welche Datei/Variable fehlt; es wird nicht still mit einem Standard-Passwort gestartet.
- **AC7 – Portkonflikt:** Given der konfigurierte Host-Port ist bereits belegt, When der Start versucht wird, Then ist die Fehlermeldung eindeutig auf den Port bezogen, und das Ändern des Ports in `.env` behebt das Problem.

## Annahmen / Notizen

- Es gibt keine UI in dieser Story; UX-Kriterien entfallen.
- Konkrete Portnummern, Image-Version und Volume-Namen legt der Architekt fest.
- Hinweis Architekt: Der Datenbankbenutzer des Backends soll später sowohl eigene Migrationen als auch das von oopsecurity verwaltete Schema (`sec_*`) bearbeiten dürfen (siehe US-0.2, Koexistenz).

## Umsetzung

- `docker-compose.yml` (Repo-Wurzel): `name: checkit`, nur Dienst `db` (`postgres:18-alpine`, Volume `db-data` auf `/var/lib/postgresql`, Port `${CHECKIT_BIND_ADDRESS:-127.0.0.1}:${CHECKIT_DB_PORT:-55440}:5432`, Healthcheck `pg_isready`, Pflichtpasswort per `:?`-Meldung mit Abhilfe). Backend/Frontend folgen in US-0.4.
- `.env.example`: alle Variablen aus Architektur Abschnitt 6 mit Dummy-Werten; Werte für spätere Stories kommentiert als „derzeit ungenutzt“.
- `.gitignore` enthielt `.env` bereits (unverändert).

## Verifikation (2026-12-05, Docker 29.4.1, Compose v5.1.3, lokale `.env` = Kopie von `.env.example`)

Vorher/nachher: `docker ps -a --no-trunc --format "{{.ID}}|{{.Names}}|{{.Status}}|{{.CreatedAt}}|{{.Ports}}"` gespeichert und verglichen (`Compare-Object`).

| AC | Befehl(e) | Ergebnis |
|---|---|---|
| AC1 | `docker compose up -d db`, nach 20 s `docker compose ps` | Exit 0; `checkit-db-1  postgres:18-alpine  Up 20 seconds (healthy)  127.0.0.1:55440->5432/tcp`; Label `com.docker.compose.project=checkit`. `docker exec … psql -U checkit -d checkit` liefert PostgreSQL 18.6. **Erfüllt** |
| AC2 | `docker compose config`; `docker port checkit-db-1`; `Get-NetTCPConnection -State Listen -LocalPort 55440`; Port in `.env` auf 55442 geändert, `up -d db` | Standard: `published: "55440"`, `host_ip: 127.0.0.1` (nicht 5432/55433/3306); Listener nur auf `127.0.0.1:55440`. Nach Änderung nur in `.env` lauscht der Container auf `127.0.0.1:55442`, TCP-Test `True`; keine Compose-Bearbeitung. **Erfüllt** |
| AC3 | `docker compose up/restart/down` mehrfach; Vergleich `docker ps -a` vor/nach (gesamter Lauf, inkl. `down -v`) | Kein Unterschied: `aitest-db-1` weiter `Up … (healthy)`, `aitest-frontend-1`, `aitest-backend-1`, `security-postgres-test`, `security-postgres-test-v18` weiter `Exited`; IDs, Status, Erstellzeit und Ports identisch. Fremde Container wurden nie angesprochen. **Erfüllt** |
| AC4 | Tabelle `persist_test` angelegt und befüllt; `docker compose down` (ohne `-v`; Volume `checkit_db-data` bleibt, per `docker volume ls` bestätigt); `up -d db`; `select * from persist_test` | Zeile `1 \| bleibt` vorhanden. **Erfüllt** |
| AC5 | `git grep -n -i --untracked -E "passw\|secret\|token" -- . ":!docs" ":!.opencode" ":!AGENTS.md"`; `git check-ignore -v .env` | Treffer nur in `.env.example` (Dummy-Werte `dummy-…-aendern`), in `docker-compose.yml` (nur Variablenreferenz/Meldung, kein Wert) und `.gitignore`-Kommentar; `.env` wird durch `.gitignore:11` ignoriert. **Erfüllt** |
| AC6 | (a) `.env` gelöscht, `docker compose up -d db`; (b) `--env-file` mit `POSTGRES_PASSWORD=`; (c) `--env-file` ohne die Zeile | Jeweils Exit 1, kein Container gestartet: `required variable POSTGRES_PASSWORD is missing a value: POSTGRES_PASSWORD fehlt oder ist leer. Abhilfe: Datei .env aus .env.example anlegen (Copy-Item .env.example .env) und POSTGRES_PASSWORD setzen`. **Erfüllt** |
| AC7 | Eigener `TcpListener` auf `127.0.0.1:55441`, `CHECKIT_DB_PORT=55441` in `.env`, `up -d db`; danach Port in `.env` auf 55442 | Exit 1: `Error response from daemon: ports are not available: exposing port TCP 127.0.0.1:55441 … bind: Only one usage of each socket address …` (Port genannt). Nach Änderung auf 55442 (Listener noch offen) Start erfolgreich, `healthy`. Listener danach geschlossen. **Erfüllt** |

Aufräumen: Portänderung in lokaler `.env` auf 55440 zurückgesetzt; `docker compose down` und `down -v` ausgeführt (keine `checkit`-Container, -Volumes oder -Netze übrig); keine Listener auf 55440–55442. Die lokale `.env` bleibt bestehen (gitignored, nicht Teil des Commits).

Abweichungen/Hinweise (ehrlich):
- Erster Entwurf der `:?`-Meldung als unquotierter YAML-Wert scheiterte (`mapping values are not allowed`, wegen „: “ im Text); der Wert ist jetzt in doppelte Anführungszeichen gesetzt.
- Ein erster AC6-Lauf war ungültig, weil durch einen fehlgeschlagenen Skriptlauf bereits eine `.env` existierte (DB startete). Das eigene Projekt wurde mit `down -v` zurückgesetzt, AC6a danach ohne `.env` korrekt wiederholt. Fremde Container waren davon nicht betroffen (Vergleich s. AC3).
- Compose-Meldung bei fehlendem Wert ist der englische Compose-Text plus unsere deutsche Meldung (Compose-Standardformat, nicht änderbar).
- Compose nutzt `.env` automatisch; `.env.example` enthält ungenutzte Variablen (Backend/Frontend/E1), die Compose ohne Verwendung ignoriert (keine Warnung beobachtet).

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
| 2026-12-05 | Done | Umgesetzt (`docker-compose.yml`, `.env.example`); AC1–AC7 praktisch verifiziert (siehe Verifikation) |
