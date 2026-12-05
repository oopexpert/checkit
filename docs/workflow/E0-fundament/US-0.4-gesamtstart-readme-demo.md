# US-0.4: Gesamtstart mit einem Befehl, Testbefehle und README mit Demo-Anleitung

- **Status:** Ready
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

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
