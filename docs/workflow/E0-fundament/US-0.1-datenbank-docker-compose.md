# US-0.1: Lokale Datenbank per Docker Compose mit Konfiguration ohne Geheimnisse

- **Status:** Ready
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

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
