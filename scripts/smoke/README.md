# Browser-Rauchtest

Der Rauchtest prueft die zentrale E1-Reise in CheckIt in einem echten Headless-Chrome/Edge. Mausaktionen werden als DevTools-Eingabeereignisse gesendet, nicht ueber `element.click()`. Der Lauf prueft Navigation, Authentifizierung, Feldfehler und Fokus, Benutzerverwaltung, Passwort-Reset und den Loeschdialog.

## Voraussetzungen

- Node.js gemaess `frontend/package.json` (Node 22.22.2, 24.15.0 oder >= 26); keine zusaetzlichen npm-Pakete.
- Docker Compose mit dem eigenen CheckIt-Stack gestartet und erreichbar (Frontend standardmaessig unter `http://127.0.0.1:18081`).
- Chrome oder Edge installiert. Bei abweichendem Ort `CHROME_PATH` setzen.
- `SMOKE_ADMIN_START_PASSWORD` gesetzt auf den aktuellen Initialwert aus der lokalen `.env` (`SECURITY_ADMIN_PASSWORD`). Das Skript liest `.env` nicht selbst.

**Wichtig:** Der Test aendert das Passwort des Administratorkontos. Danach passt das Initialpasswort nicht mehr; fuer einen weiteren Lauf ist ein frischer Stack noetig: im Repo-Root `docker compose down -v` und danach `docker compose up -d --build`. Am Ende eines Testlaufs den Stack mit `docker compose down` stoppen.

## Aufruf

PowerShell aus dem Repo-Root (Initialpasswort wird nicht ausgegeben):

```powershell
$env:SMOKE_ADMIN_START_PASSWORD = ((Get-Content .env | Where-Object { $_ -like 'SECURITY_ADMIN_PASSWORD=*' }) -replace '^[^=]*=','')
node scripts/smoke/smoke.mjs
Remove-Item Env:\SMOKE_ADMIN_START_PASSWORD
```

Alternativ kann die URL als erstes positionsbezogenes Argument oder mit `--base-url` uebergeben werden:

```powershell
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:18081
```

## Konfiguration

| Variable / Argument | Standard | Bedeutung |
|---|---|---|
| `BASE_URL` / `--base-url URL` / erstes Argument | `http://127.0.0.1:18081` | Basisadresse der Webanwendung |
| `SMOKE_ADMIN_START_PASSWORD` | kein Standard; Pflicht | Initialpasswort des Administrators; nie in Dateien ablegen oder ausgeben |
| `SMOKE_ADMIN_NEW_PASSWORD` | zufaellig je Lauf | Neues Administratorpasswort; wird nicht ausgegeben. Bei gesetztem Wert muss es die Passwortregeln erfuellen und vom Startpasswort abweichen. |
| `CHROME_PATH` / `--chrome PFAD` | automatische Suche | Chrome-/Edge-Executable; Windows-Installationsorte sowie gaengige Linux-Befehle werden erkannt |
| `SMOKE_TIMEOUT_MS` | `10000` | Zeitlimit fuer UI-Polling in Millisekunden |

## Exit-Codes

- `0`: alle Pruefschritte bestanden.
- `1`: mindestens eine fachliche Assertion ist fehlgeschlagen.
- `2`: Konfiguration unvollstaendig (z. B. kein Startpasswort oder kein Browser).

Jeder Schritt gibt `OK` oder `FAIL` mit Laufzeit und gegebenenfalls einem Fehlergrund aus. Passwoerter werden weder in URLs noch in Protokollausgaben geschrieben.

## Gegenprobe

Zum Nachweis, dass die Fokus-Assertion nicht tautologisch ist: Repo ohne `.git`, `node_modules`, `target`, `dist` und `.opencode` in ein Temp-Verzeichnis kopieren, `.env` dort hinein kopieren und eigene Ports/Compose-Projektnamen verwenden. Erst den unveraenderten Stand mit frischer Datenbank starten und den Rauchtest aus dem Original gegen ihn ausfuehren (14/14). Dann in der Kopie entweder die Login-Felder waehrend `pending` deaktivieren oder im Hook `useSubmit` die Fokus-Rueckgabe entfernen; fuer jede Variante mit `docker compose -p <probe> down -v` frisch starten. Den Rauchtest jeweils mit `BASE_URL` der Kopie und `SMOKE_ADMIN_START_PASSWORD` aus deren `.env` aus dem Original ausfuehren. Erwartung: Exit-Code 1 und ein Fokus-Schritt `FAIL`; danach unveraenderten Kontrollstand pruefen und Kopie sowie Compose-Ressourcen entfernen. Zugangsdaten nie ausgeben.

## Erweiterung fuer eine neue Story

Ergaenze fuer eine neue UI-Story einen benannten `step('…', async () => { … })` in der Reise und pruefe das Ergebnis mit expliziten Assertions (`require`) statt nur einen Zustand auszugeben. Verwende `click`/`clickText` fuer echte Mausereignisse, `fill` fuer Texteingaben und `waitExpression` fuer zustandsbasierte Polling-Wartezeiten. Neue Testdaten muessen eindeutig sein und im Erfolgsfall in `attemptCleanup` entfernt werden. Bei Fokus-Akzeptanzkriterien den tatsaechlichen Fokus abfragen; bei Abweichung die Assertion nicht abschwaechen.
