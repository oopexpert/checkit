# CheckIt

CheckIt ist eine Anwendung zur Qualitätsprüfung im Reinigungsgewerbe (Mandanten, Prüfschemata, Prüfprofile, Prüfungen, Bewertungen). Dieses Repository ist der Neuaufbau auf neuem Stack (React/TypeScript, Java 21 mit Javalin und oopdi, PostgreSQL, Docker Compose).

**Stand: Etappe E0 „Fundament“.** Das System besteht aus Datenbank, Backend und einer Statusseite, die den Zustand von Backend und Datenbank anzeigt. Fachfunktionen folgen in späteren Etappen (Plan: `docs/workflow/00-masterplan/`).

## Voraussetzungen

| Zweck | Voraussetzung |
|---|---|
| System starten | Docker mit Compose v2 (`docker compose version`), laufender Docker-Dienst. Getestet mit Docker 29.4.1. Internetzugang beim ersten Build (Images und Pakete werden geladen). |
| Backend-Tests | JDK 21, Maven 3.9, laufendes Docker (die Integrationstests starten PostgreSQL per Testcontainers) |
| Frontend-Tests | Node.js ≥ 22.22.2 (oder ≥ 24.15.0), npm |

Zum reinen Starten und Ausprobieren genügen Git und Docker; JDK, Maven und Node sind nicht nötig.

## Konfiguration (`.env`)

Die Konfiguration steht in der Datei `.env` im Repo-Wurzelverzeichnis. Sie ist nicht versioniert. Eine Vorlage mit Dummy-Werten liegt in `.env.example`:

```powershell
Copy-Item .env.example .env        # Windows PowerShell
# cp .env.example .env             # Linux/macOS
```

Für den lokalen Test genügen die Dummy-Werte. Wichtigste Einstellungen:

| Variable | Bedeutung | Standard |
|---|---|---|
| `POSTGRES_PASSWORD` | Passwort der Datenbank (Pflicht; ohne Wert bricht `docker compose` mit einer Meldung ab) | – |
| `POSTGRES_DB`, `POSTGRES_USER` | Name von Datenbank und Benutzer | `checkit` |
| `CHECKIT_BIND_ADDRESS` | Netzadresse der veröffentlichten Ports (`127.0.0.1` = nur dieser Rechner, `0.0.0.0` = auch im LAN) | `127.0.0.1` |
| `CHECKIT_DB_PORT`, `CHECKIT_BACKEND_PORT`, `CHECKIT_FRONTEND_PORT` | Host-Ports | `55440`, `18080`, `18081` |
| `SECURITY_ADMIN_PASSWORD` | Initialpasswort des Start-Administrators `security_admin` (Pflicht, mindestens 12 Zeichen; wirkt nur beim ersten Start einer leeren Datenbank; wird nie ausgegeben oder geloggt) | – |
| `CHECKIT_COOKIE_SECURE` | `true`, sobald die Anwendung über HTTPS ausgeliefert wird | `false` |

Die übrigen Einträge der Vorlage (`CHECKIT_ALLOWED_ORIGINS`, `CHECKIT_CSRF_SECRET`, …) haben sinnvolle Standardwerte.

## URLs und Ports

| Dienst | Adresse auf dem Host | Zweck |
|---|---|---|
| Frontend | <http://127.0.0.1:18081> | Anwendung (Anmeldung, Benutzerverwaltung); `/status` zeigt den Systemstatus ohne Anmeldung; leitet `/api/…` an das Backend weiter |
| Backend | <http://127.0.0.1:18080/api/health> | Statusabfrage als JSON (`200` = ok, `503` = Datenbank nicht erreichbar) |
| Datenbank | `127.0.0.1:55440` (PostgreSQL) | nur für Werkzeuge/Fehlersuche |

Die Ports sind so gewählt, dass sie 5432, 3306, 55433, 8080 und 5173 nicht belegen. Der Compose-Projektname ist `checkit` (Container `checkit-db-1`, `checkit-backend-1`, `checkit-frontend-1`).

## Start

Im Repo-Wurzelverzeichnis (nach dem Anlegen der `.env`):

```powershell
docker compose up -d --build
```

Der erste Lauf baut die Images für Backend und Frontend und dauert einige Minuten. Compose startet die Dienste in der richtigen Reihenfolge: Datenbank, dann Backend (führt die Datenbankmigration aus), dann Frontend. Wenn `docker compose ps` für alle drei Dienste `healthy` zeigt, ist das System bereit:

```powershell
docker compose ps
```

Danach <http://127.0.0.1:18081> im Browser öffnen: Ohne Anmeldung führt die Adresse zur Anmeldeseite (siehe Demo Anmeldung und Benutzerverwaltung). Die Seite „Systemstatus“ unter <http://127.0.0.1:18081/status> ist auch ohne Anmeldung erreichbar und zeigt **„Backend: ok“** und **„Datenbank: ok“**.

## Demo: Anmeldung und Benutzerverwaltung (Etappe E1)

Voraussetzung: frischer Start mit leerer Datenbank (`docker compose down -v`, dann `docker compose up -d --build`), `SECURITY_ADMIN_PASSWORD` in `.env` gesetzt.

1. <http://127.0.0.1:18081> öffnen. Es erscheint die Anmeldeseite.
2. Mit Anmeldename `security_admin` und dem Wert von `SECURITY_ADMIN_PASSWORD` aus `.env` anmelden. Es erscheint **„Neues Passwort festlegen“**: Aus Sicherheitsgründen muss das Initialpasswort geändert werden, andere Seiten sind bis dahin gesperrt (nur „Abmelden“ geht).
3. Neues Passwort (mindestens 8 Zeichen) vergeben. Es erscheint die Startseite „Start“ mit „Angemeldet als security_admin“.
4. In der Navigation **„Benutzer“** öffnen: Die Liste zeigt `security_admin (Sie)`. Mit **„Benutzer anlegen“** z. B. `anna` mit einem Initialpasswort anlegen; die Liste markiert den neuen Eintrag.
5. Auf `anna` klicken: Mit **„Passwort zurücksetzen“** lässt sich ein neues Initialpasswort setzen (bestehende Sitzungen von `anna` enden, sie muss das Passwort bei der nächsten Anmeldung ändern). Mit **„Benutzer löschen“** (Bestätigungsdialog) wird der Benutzer entfernt.
6. **„Mein Konto“** erlaubt das freiwillige Ändern des eigenen Passworts. **„Abmelden“** beendet die Sitzung.
7. Als `anna` (nach dem ersten Passwortwechsel) anmelden: Der Navigationspunkt „Benutzer“ fehlt, `/users` zeigt „Keine Berechtigung“.

Hinweise: Nach fünf falschen Anmeldeversuchen wird ein Konto vorübergehend gesperrt (Bibliotheksverhalten, 15 Minuten). Eine administrative Sperre mit eigener Meldung ist als Backlog-Story US-1.7 vorgemerkt. Das Passwort des Start-Administrators lässt sich nach dem ersten Wechsel in `.env` durch einen beliebigen nichtleeren Dummy-Wert ersetzen.

Ohne `-d` läuft Compose im Vordergrund und zeigt die Logs; beenden mit Strg+C. Logs eines laufenden Systems: `docker compose logs --tail 50 backend`.

## Demo: Ausfall und Erholung der Datenbank

1. **Normalzustand:** <http://127.0.0.1:18081/status> öffnen. Es erscheinen „Backend: ok“ und „Datenbank: ok“.
2. **Datenbank stoppen:**
   ```powershell
   docker compose stop db
   ```
3. Auf der Seite **„Status aktualisieren“** betätigen. Es erscheint **„Backend: ok“** und **„Datenbank: nicht erreichbar“** (nach etwa 2 bis 3 Sekunden). Das Backend läuft weiter.
4. **Datenbank wieder starten:**
   ```powershell
   docker compose start db
   ```
   Etwa 10 Sekunden warten, bis `docker compose ps` die Datenbank als `healthy` zeigt.
5. Erneut **„Status aktualisieren“** betätigen. Es erscheint wieder **„Datenbank: ok“**. Backend und Frontend wurden dabei nicht neu gestartet (Spalte `STATUS` in `docker compose ps` zeigt unveränderte Laufzeiten).

Optional – Backend nicht erreichbar: `docker compose stop backend`, dann „Status aktualisieren“ zeigt „Backend: nicht erreichbar“ und „Datenbank: unbekannt“; `docker compose start backend` stellt den Normalzustand wieder her (das Backend braucht etwa 5 Sekunden zum Starten).

## Tests

**Backend** (JDK 21, Maven 3.9, Docker nötig):

```powershell
cd backend
mvn test
```

Das führt alle Tests aus (53 Tests, rund 1 Minute, die Integrationstests starten kurzlebige PostgreSQL-Container auf zufälligen Ports). Ohne Docker nur die schnellen Tests: `mvn test "-DexcludedGroups=integration"`.

**Frontend** (Node ≥ 22.22.2):

```powershell
cd frontend
npm ci
npm run typecheck
npm test
npm run build
```

Für die Frontend-Entwicklung mit automatischem Neuladen: Backend und Datenbank per Compose laufen lassen (`docker compose up -d db backend`), dann `npm run dev` im Ordner `frontend` und <http://127.0.0.1:5173> öffnen. Der Dev-Server leitet `/api` an `http://127.0.0.1:18080` weiter (anderes Ziel über die Umgebungsvariable `CHECKIT_API_TARGET`).

## Stoppen und Zurücksetzen

| Ziel | Befehl | Wirkung |
|---|---|---|
| Stoppen und Container entfernen | `docker compose down` | Daten der Datenbank bleiben im Volume `checkit_db-data` erhalten |
| Nur anhalten | `docker compose stop` | Container bleiben bestehen; `docker compose start` startet sie wieder |
| **Zurücksetzen (löscht Daten)** | `docker compose down -v` | Entfernt zusätzlich das Datenbank-Volume. **Alle Daten der Datenbank gehen unwiderruflich verloren;** der nächste Start legt das Schema neu an. |

Alle Befehle betreffen nur das Compose-Projekt `checkit`; andere Container auf dem Rechner bleiben unberührt.

## Fehlerbehebung

- **`required variable POSTGRES_PASSWORD is missing a value …`:** Die Datei `.env` fehlt oder `POSTGRES_PASSWORD` ist leer. `Copy-Item .env.example .env` ausführen (oder Wert eintragen) und den Befehl wiederholen.
- **`Bind for 127.0.0.1:18081 failed: port is already allocated`** (oder 18080/55440): Der Host-Port ist belegt. In `.env` `CHECKIT_FRONTEND_PORT` (bzw. `CHECKIT_BACKEND_PORT`, `CHECKIT_DB_PORT`) auf einen freien Port ändern und `docker compose up -d` wiederholen. Die URL in der Anleitung entsprechend anpassen.
- **Die Seite zeigt „Backend: nicht erreichbar“:** Das Backend startet noch (es wartet auf die Datenbank, bis zu 60 Sekunden) oder ist beendet. `docker compose ps` und `docker compose logs --tail 50 backend` prüfen. Bei einem Startfehler startet Compose das Backend automatisch neu (`restart: on-failure`).
- **Backend meldet einen Fehler bei der Anmeldung an der Datenbank, nachdem `POSTGRES_PASSWORD` geändert wurde:** Die Datenbank übernimmt das Passwort nur bei der ersten Initialisierung des Volumes. Entweder das alte Passwort wieder eintragen oder – wenn die Daten nicht gebraucht werden – `docker compose down -v` und neu starten.
- **`docker compose up` bricht mit Verbindungsfehlern zu Docker ab:** Docker-Dienst (Docker Desktop) starten und `docker version` prüfen.
- **Build schlägt wegen fehlender Netzverbindung fehl:** Beim ersten Build werden Images (Docker Hub) und Pakete (Maven Central, npm) geladen; die beiden Bibliotheken `oopdi-core` und `security` liegen im Repository (`backend/libs-repo`) und brauchen keinen Zugang.
- **`mvn test` meldet Docker-/Testcontainers-Fehler:** Docker muss laufen; ohne Docker `mvn test "-DexcludedGroups=integration"` verwenden.

## Projektstruktur

```
docker-compose.yml   Dienste db, backend, frontend (Projektname checkit)
.env.example         Konfigurationsvorlage (nur Dummy-Werte)
backend/             Java 21, Javalin, oopdi, Flyway (Dockerfile, libs-repo, src)
frontend/            React, TypeScript, Vite (Dockerfile, nginx.conf, src)
docs/                Masterplan, Architektur, Stories (docs/stories/INDEX.md)
```

Architektur und Konventionen: `docs/workflow/00-masterplan/architecture.md`; Regeln für die Zusammenarbeit: `AGENTS.md`.
