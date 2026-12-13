# Server-Einrichtung und Auslieferung (Strato-Server)

Zweck: CheckIt läuft auf dem Server `h2738179.stratoserver.net` als systemd-Dienst `checkit` (Benutzer `checkit`, ohne sudo). Dieses Verzeichnis enthält die einmalige Einrichtung; die laufende Auslieferung übernimmt `scripts\deploy\deploy.ps1`. Zugang, Schlüssel und Host-Fakten stehen im Serververzeichnis (`C:\Daten\Programmierung\server\h2738179.stratoserver.net`: `ACCESS.md`, `SECURITY.md`).

| Datei | Inhalt |
|---|---|
| `server-setup.sh` | Einrichtung auf dem Server (bash, idempotent): Java 21 und PostgreSQL per apt, Datenbankrolle und Datenbank `checkit`, `/opt/checkit/releases`, `/etc/checkit/checkit.env`, systemd-Unit |
| `checkit.service` | systemd-Unit (Port 80 ohne Root, gehärtet, Logs im Journal) |
| `..\..\scripts\deploy\server-setup.ps1` | Arbeitsplatz-Hilfsskript: lädt die beiden Dateien nach `/tmp` und führt `server-setup.sh` per `sudo bash` aus |
| `..\..\scripts\deploy\deploy.ps1` | Auslieferung einer Version (Download, Prüfung, Upload, Umschalten, Gesundheitsprüfung, Rollback) |

Voraussetzungen am Arbeitsplatz: Windows PowerShell 5.1, Modul Posh-SSH, für Release-Downloads `gh` (angemeldet), der Schlüssel `keys\oopexpert.ppl.ppk` im Serververzeichnis. Beide Skripte kennen `-DryRun` (lokale Prüfung und Ausgabe der geplanten Schritte, keine Verbindung, keine Änderung).

## Einmalige Einrichtung

```powershell
.\scripts\deploy\server-setup.ps1 -DryRun   # Plan ansehen
.\scripts\deploy\server-setup.ps1           # ausführen (Paketinstallation, einige Minuten)
```

Das Skript ist wiederholbar: Vorhandene Rolle, Datenbank und `/etc/checkit/checkit.env` bleiben unverändert (Passwörter werden nie überschrieben). Es legt an:

- Datenbankrolle und Datenbank `checkit` (nur lokal über `127.0.0.1` erreichbar) mit zufälligem Passwort,
- `/opt/checkit/releases/` (Eigentümer `checkit`),
- `/etc/checkit/checkit.env` (Modus 0640, `root:checkit`) mit den Variablen `CHECKIT_DB_URL`, `CHECKIT_DB_USER`, `CHECKIT_DB_PASSWORD`, `SECURITY_ADMIN_PASSWORD`, `CHECKIT_HTTP_HOST`, `CHECKIT_HTTP_PORT` (80), `CHECKIT_ALLOWED_ORIGINS`, `CHECKIT_COOKIE_SECURE` (`false`), `CHECKIT_CSRF_SECRET`,
- `/etc/checkit/initial-admin-password` (Modus 0600, nur root) mit dem Startpasswort des Administrators `security_admin`,
- die aktivierte (nicht gestartete) Unit `/etc/systemd/system/checkit.service`.

Die Ausgabe enthält keine Geheimnisse.

## Auslieferung

```powershell
.\scripts\deploy\deploy.ps1 -DryRun                                   # Plan ansehen
.\scripts\deploy\deploy.ps1 -JarPath .\deployment\target\checkit-0.1.0.jar   # lokal gebautes Jar (vor dem ersten Release)
.\scripts\deploy\deploy.ps1 -Version 0.1.0                            # GitHub-Release v0.1.0 (oopexpert/checkit)
.\scripts\deploy\deploy.ps1                                           # neuestes Release
```

Ablauf: Jar prüfen (Name, Größe über 10 MB, `Main-Class`, `static/index.html`), nach `/opt/checkit/releases/checkit-<version>.jar` legen, den Symlink `current.jar` umschalten, `systemctl restart checkit`, bis zu 90 Sekunden auf `http://127.0.0.1:80/api/health` (auf dem Server) mit `"status":"ok"` warten. Misslingt das, gibt das Skript einen Journal-Ausschnitt aus (letzte 30 Zeilen, Passwörter maskiert), schaltet automatisch auf die vorige Version zurück und endet mit Exit-Code 1; bei der ersten Auslieferung gibt es kein Rückfallziel. Nach Erfolg bleiben die letzten drei Releases (plus aktuelle und vorige Version) erhalten.

Die Anwendung ist danach unter <http://h2738179.stratoserver.net/> erreichbar. Das Schema legt Flyway beim ersten Start an; der erste Start einer leeren Datenbank kann einige Sekunden länger dauern.

## Startpasswort des Administrators

Anmeldename `security_admin`. Das Passwort einmalig auf dem Server lesen (SSH als `oopexpert`, z. B. mit `scripts\connect.ps1` aus dem Serververzeichnis):

```
sudo cat /etc/checkit/initial-admin-password
```

Beim ersten Anmelden verlangt die Anwendung ein neues Passwort. Danach die Datei löschen (`sudo rm /etc/checkit/initial-admin-password`); der Eintrag `SECURITY_ADMIN_PASSWORD` in `checkit.env` wirkt nur beim ersten Start einer leeren Datenbank und ist danach bedeutungslos.

## Betrieb

| Aufgabe | Befehl (auf dem Server, mit `sudo`) |
|---|---|
| Status | `systemctl status checkit` |
| Logs | `journalctl -u checkit -n 100 --no-pager` (laufend: `-f`) |
| Neustart | `systemctl restart checkit` |
| Gesundheit | `curl -fsS http://127.0.0.1/api/health` |
| Aktive Version | `readlink /opt/checkit/current.jar` |

**Aufbau der Versionen:** `/opt/checkit/releases/checkit-<version>.jar` (eine Datei je Version) und der Symlink `/opt/checkit/current.jar` auf die aktive Datei; die Unit startet `/opt/checkit/current.jar`. Ein Versionswechsel ist ein atomarer Symlink-Tausch plus Neustart.

**Rollback von Hand** (auf die vorige Version):

```
ls -1t /opt/checkit/releases
sudo ln -sfn /opt/checkit/releases/checkit-<alte-version>.jar /opt/checkit/current.jar.new
sudo mv -T /opt/checkit/current.jar.new /opt/checkit/current.jar
sudo systemctl restart checkit
```

Achtung: Hat die neuere Version das Datenbankschema per Migration weitergeführt, kann die ältere Version damit nicht mehr laufen (Flyway). Ein Rollback über Migrationsgrenzen hinweg braucht eine Datenbanksicherung.

**Konfiguration ändern:** `sudo nano /etc/checkit/checkit.env` (bearbeiten, nie ausgeben oder weitergeben), danach `sudo systemctl restart checkit`. Bedeutung der Variablen: README im Wurzelverzeichnis, Abschnitt „Release und Deployment“. Beim Wechsel auf HTTPS `CHECKIT_COOKIE_SECURE=true` setzen und die Ursprungsadressen in `CHECKIT_ALLOWED_ORIGINS` auf `https://…` umstellen.

## Bekannte Grenzen

- **Anmeldung über HTTP (Risiko):** Bis ein Zertifikat steht, laufen Passwörter und Sitzungscookie unverschlüsselt (`CHECKIT_COOKIE_SECURE=false`). Empfehlung: das Startpasswort erst nach dem Einrichten von HTTPS ändern und bis dahin nur Testdaten verwenden.
- **Keine Firewall:** UFW ist inaktiv, aus dem Internet ist alles erreichbar, was lauscht (SSH, Port 80). Empfehlung aus `SECURITY.md` des Serververzeichnisses: UFW mit eingehend nur 22, 80, 443. PostgreSQL lauscht nur auf `127.0.0.1`.
- **Keine Datenbanksicherung:** Empfehlung: täglicher Cron-Job als Benutzer `postgres` mit `pg_dump -Fc checkit`, Ablage außerhalb des Servers, Wiederherstellung regelmäßig üben.
- **HTTPS folgt (Entscheidung offen):** Geplante Richtungen sind ein Reverse-Proxy (z. B. nginx mit Let's Encrypt, Anwendung dann auf `127.0.0.1:8080`) oder ein Zertifikat direkt im Dienst. Bis zur Entscheidung bleibt Port 80 direkt an der Anwendung.
- **Eine Instanz, kein Hochverfügbarkeitskonzept:** Ein Neustart unterbricht den Betrieb für die Startzeit der Anwendung (einige Sekunden bis zur Gesundheitsmeldung).
