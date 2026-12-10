# Entwicklungsumgebung ohne Docker und feste Datenbasis fuer den Rauchtest

Anlass (Auftraggeber, 2026-12-10): Ein Frontend-Entwickler aenderte wenige Zeilen im Rauchtest und fuhr danach den ganzen Rauchtest samt Docker-Build. Das ist zu muehsam und zu langsam (US-4.17 Rauchtest-Auftrag abgebrochen).

## Entscheidungen des Auftraggebers

1. **Datenbasis getrennt vom Rauchtest.** Ein eigenes Skript legt alle Testdaten ueber die Backend-API an (kein Browser). Die Daten sind so vorbereitet, dass jede Oberflaechen-Interaktion sofort ausgefuehrt werden kann. Beispiel Mandant: ein Mandant zum Umbenennen, einer zum Loeschen, einer mit Inhalt fuer die Inhaltstests. Jede Interaktion bekommt ihr eigenes, benanntes Datenobjekt (kein Teilen zwischen Schritten, damit Reihenfolge egal ist).
2. **Abzug der Datenbank** nach dem Anlegen; bei Bedarf einspielen (frischer Stand in Sekunden statt Minuten).
3. **Der Rauchtest legt keine Testdaten mehr selbst an**, sondern bezieht sich auf den festen Bestand (Namen und Konten aus einer gemeinsamen Datei). Angelegt wird nur, was die Interaktion selbst testet.
4. **Entwicklung ohne Docker fuer Anwendungsteile:** Frontend ueber den Vite-Dev-Server (Hot Reload, kein Neustart, Proxy auf das Backend), Backend als lokaler Java-Prozess. Docker nur fuer die Datenbank (PostgreSQL; kein lokales Postgres vorhanden) und fuer den Volllauf (Image-Build, frischer Stack, Abzug-Erzeugung am Ende der Welle).

## Annahmen (vom Orchestrator, korrigierbar)

- Die Datenbank bleibt im Entwicklungs-Loop ein Container (`postgres:18-alpine`, Projekt `checkitdev`, Port 58442); er wird nicht neu gebaut, nur gestartet und per `pg_restore` befuellt.
- Backend im Entwicklungs-Loop: `mvn package -DskipTests` bzw. vorhandenes Jar, Start als Hintergrundprozess auf Port 38090; Neustart nur bei Backend-Aenderung (kein Hot Reload).
- Frontend-Dev-Server auf 5173 (in `CHECKIT_ALLOWED_ORIGINS` bereits erlaubt), Proxy `/api` auf das Backend (`CHECKIT_API_TARGET`).
- Rauchtest-Aufruf im Entwicklungs-Loop gegen `http://127.0.0.1:5173`.
- Der Volllauf (`run-isolated.ps1`) bleibt Docker, erzeugt aber seine Daten ueber das Datenbasis-Skript statt ueber Browser-Schritte, sobald die Abschnitte migriert sind.

## Pakete

| Paket | Inhalt | Abhaengigkeit |
|---|---|---|
| D1 | `scripts/dev/`: Datenbank-Container starten/befuellen, Backend starten/stoppen, Frontend-Dev-Server starten/stoppen, alles im Hintergrund, mit PID-Datei, Bereitschaftsabfrage, ohne Docker-Build | - |
| D2 | `scripts/smoke/seed.mjs` + `scripts/smoke/dataset.json`: Datenbasis ueber API, Abzug `basis.dump` erzeugen; Konten feste Dummy-Passwoerter (`seed-accounts.json`) | D1 |
| D3 | Rauchtest nutzt die Datenbasis: Pilot US-4.17 (und ab da jeder neue Abschnitt); bestehende Abschnitte werden bei Anfassen oder in eigener Migrations-Story umgestellt | D2 |
| D4 | AGENTS.md, `scripts/smoke/README.md`: neue Regel (Entwicklung ohne Docker, Datenbasis), alte Regeln zu `restore-snapshot -Build` ersetzen | D1-D3 |
