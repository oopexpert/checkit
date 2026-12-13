# Server-Einrichtung und Auslieferung (Strato-Server)

Zweck: CheckIt läuft auf dem Server `h2738179.stratoserver.net` als systemd-Dienst `checkit` (Benutzer `checkit`, ohne sudo) hinter dem Reverse-Proxy Caddy (HTTPS). Dieses Verzeichnis enthält die einmalige Einrichtung; die laufende Auslieferung übernimmt `scripts\deploy\deploy.ps1`. Zugang, Schlüssel und Host-Fakten stehen im Serververzeichnis (`C:\Daten\Programmierung\server\h2738179.stratoserver.net`: `ACCESS.md`, `SECURITY.md`).

**Reihenfolge bei einer Neuanlage:** `server-setup.ps1` → `deploy.ps1` → `server-https.ps1 -Mode staging` → `server-https.ps1 -Mode production` (optional davor oder danach `server-firewall.ps1`). Die Anwendung lauscht nach `server-setup.sh` nur noch auf `127.0.0.1:8080`; **ohne Caddy (`server-https`) ist sie von außen nicht erreichbar.** Details: Abschnitt „HTTPS (Caddy)“.

| Datei | Inhalt |
|---|---|
| `server-setup.sh` | Einrichtung auf dem Server (bash, idempotent): Java 21 und PostgreSQL per apt, Datenbankrolle und Datenbank `checkit`, `/opt/checkit/releases`, `/etc/checkit/checkit.env`, systemd-Unit, sudo-Regeln und Deploy-Schlüssel für die automatische Auslieferung aus GitHub Actions |
| `checkit.service` | systemd-Unit (Port 8080 ohne Capability, gehärtet, Logs im Journal) |
| `server-https.sh` | HTTPS auf dem Server (bash, idempotent): Caddy installieren, DNS-Vorprüfung, Anwendung auf `127.0.0.1:8080` und Cookie `Secure` umstellen, Caddyfile erzeugen, Zertifikate (Staging oder Produktion) |
| `server-firewall.sh` | UFW (bash, idempotent): eingehend nur SSH-Port, 80 und 443 |
| `..\..\scripts\deploy\server-setup.ps1` | Arbeitsplatz-Hilfsskript: lädt `server-setup.sh` und `checkit.service` nach `/tmp` und führt `server-setup.sh` per `sudo bash` aus |
| `..\..\scripts\deploy\server-https.ps1` | wie oben für `server-https.sh` (`-Mode staging\|production`, `-Hosts`, `-DryRun`, `-Check`) |
| `..\..\scripts\deploy\server-firewall.ps1` | wie oben für `server-firewall.sh` (`-DryRun`, `-Check`) |
| `..\..\scripts\deploy\deploy.ps1` | Auslieferung einer Version von Hand (Windows; Download, Prüfung, Upload, Umschalten, Gesundheitsprüfung, Rollback) |
| `..\..\scripts\deploy\deploy-remote.sh` | Auslieferung vom Linux-Runner (bash, gleicher Ablauf wie `deploy.ps1`, Anmeldung als `checkit` per Schlüssel); aufgerufen vom Workflow `.github/workflows/deploy.yml` |

Voraussetzungen am Arbeitsplatz: Windows PowerShell 5.1, Modul Posh-SSH, für Release-Downloads `gh` (angemeldet), der Schlüssel `keys\oopexpert.ppl.ppk` im Serververzeichnis. Alle Skripte kennen `-DryRun` (lokale Prüfung und Ausgabe der geplanten Schritte, keine Verbindung, keine Änderung); `server-https.ps1` und `server-firewall.ps1` zusätzlich `-Check` (verbindet sich und führt auf dem Server nur die Prüfungen aus, ändert nichts).

## Einmalige Einrichtung

```powershell
.\scripts\deploy\server-setup.ps1 -DryRun   # Plan ansehen
.\scripts\deploy\server-setup.ps1           # ausführen (Paketinstallation, einige Minuten)
```

Das Skript ist wiederholbar: Vorhandene Rolle, Datenbank und `/etc/checkit/checkit.env` bleiben unverändert (Passwörter werden nie überschrieben). Es legt an:

- Datenbankrolle und Datenbank `checkit` (nur lokal über `127.0.0.1` erreichbar) mit zufälligem Passwort,
- `/opt/checkit/releases/` (Eigentümer `checkit`),
- `/etc/checkit/checkit.env` (Modus 0640, `root:checkit`) mit den Variablen `CHECKIT_DB_URL`, `CHECKIT_DB_USER`, `CHECKIT_DB_PASSWORD`, `SECURITY_ADMIN_PASSWORD`, `CHECKIT_HTTP_HOST` (`127.0.0.1`), `CHECKIT_HTTP_PORT` (`8080`), `CHECKIT_ALLOWED_ORIGINS`, `CHECKIT_COOKIE_SECURE` (`false`, bis HTTPS steht), `CHECKIT_CSRF_SECRET`,
- `/etc/checkit/initial-admin-password` (Modus 0600, nur root) mit dem Startpasswort des Administrators `security_admin`,
- die aktivierte (nicht gestartete) Unit `/etc/systemd/system/checkit.service`. Bei einer **bestehenden** Umgebungsdatei mit Port unter 1024 (der alte Betrieb auf Port 80) bleibt die alte Unit erhalten, bis `server-https.sh` die Umgebungsdatei umgestellt hat: die neue Unit hat keine Capability für Port 80,
- `/etc/sudoers.d/checkit-deploy` (Modus 0440, `root:root`, vor dem Aktivieren mit `visudo -cf` geprüft, bei einem Fehler bleibt nichts zurück): der Benutzer `checkit` darf **ohne Passwort genau** `/usr/bin/systemctl restart checkit` und `/usr/bin/journalctl -u checkit -n 30 --no-pager` als root ausführen (keine Platzhalter, kein weiteres Recht; weichen die Programmpfade von `/usr/bin` ab, bricht das Skript ab),
- den **öffentlichen** Deploy-Schlüssel `checkit-github-deploy` in `~checkit/.ssh/authorized_keys` mit der Option `restrict` (kein Terminal, keine Weiterleitungen, kein Agent; Befehle ohne Terminal, `scp` und `sftp` bleiben möglich). Verzeichnis 0700, Datei 0600, Eigentümer `checkit`; vorhandene Schlüssel bleiben, die Zeile wird nur ergänzt (oder ersetzt, wenn derselbe Schlüssel mit anderen Optionen steht). Der **private** Teil liegt ausschließlich als GitHub-Secret `DEPLOY_SSH_KEY` (siehe „Automatische Auslieferung“).

Die Ausgabe enthält keine Geheimnisse.

## Auslieferung

Drei Wege, derselbe Ablauf (Artefakt prüfen, hochladen, Symlink umschalten, Neustart, Gesundheitsprüfung, Rollback):

| Weg | Wann | Aufruf |
|---|---|---|
| Automatisch | nach jedem erfolgreichen Release | Der Workflow `Release` (`release-version.yml`) ruft nach dem Release den Workflow `Deploy` auf; kein Eingriff nötig |
| Manuell per GitHub | Wiederholung nach einem Fehler, Zurückrollen auf eine ältere Version | `gh workflow run deploy.yml -f version=<X.Y.Z>` oder *Actions > Deploy > Run workflow* |
| Handweg | ohne GitHub-Lauf, lokal gebautes Jar (vor einem Release) | `scripts\deploy\deploy.ps1` (Windows, Benutzer `oopexpert` mit sudo), siehe unten |

Ein Fehler im Deployment macht das bereits erstellte Release **nicht** rückgängig (Release und Tag bleiben); das Deployment kann jederzeit wiederholt werden.

### Automatische Auslieferung (GitHub Actions)

`.github/workflows/deploy.yml` (Name `Deploy`, Trigger `workflow_dispatch` und `workflow_call`, Eingabe `version` im Format `X.Y.Z`) lädt das Jar `checkit-<version>.jar` aus dem GitHub-Release `v<version>` und ruft `scripts/deploy/deploy-remote.sh` auf. Der Job läuft in der Umgebung `production`, Nebenläufigkeit ist auf einen Lauf begrenzt (Gruppe `deploy`, kein Abbruch eines laufenden Laufs).

**Einmalige Einrichtung (Auftraggeber):**

1. Server: `scripts\deploy\server-setup.ps1` ausführen (sudo-Regeln und öffentlicher Schlüssel, siehe oben; idempotent).
2. GitHub: *Repository Settings > Environments > New environment* `production` anlegen; optional dort *Required reviewers* (Freigabe vor jedem Deployment) und *Deployment branches: Selected branches* `main`.
3. GitHub: *Environments > production > Environment secrets > Add secret* `DEPLOY_SSH_KEY` mit dem **gesamten** privaten Schlüssel (Datei mit `-----BEGIN ... KEY-----` bis `-----END ... KEY-----`). Fehlt das Secret, bricht der Lauf mit einem Hinweis darauf ab.

**Sicherheit:** Der Deploy-Schlüssel ist ein eigener ED25519-Schlüssel (Kommentar `checkit-github-deploy`), nur für `checkit` (ohne sudo außer den zwei Regeln), mit `restrict`. Der Workflow akzeptiert den Server nur, wenn sein ED25519-Host-Schlüssel den festen Fingerprint `SHA256:UEzWRNCdgeCYxl6NtH4mpYoRj98lya9A+vtkFvhysEQ` hat (sonst Abbruch); ändert sich der Host-Schlüssel (Neuinstallation des Servers), den Wert in `deploy.yml` (`EXPECTED_HOST_FINGERPRINT`) nach Prüfung auf dem Server nachziehen. Das Secret wird nie ausgegeben; die Schlüsseldatei liegt nur mit Modus 0600 in `$RUNNER_TEMP` und wird am Ende gelöscht. Eingaben gelangen nur über `env:` in die Skripte. Der Lauf startet nur von `main`.

**Ablauf von `deploy-remote.sh`:** Jar prüfen (Name, Größe über 10 MB, `Main-Class`, `static/index.html`); Server-Einrichtung prüfen (Schreibrechte, Unit, beide sudo-Regeln); Upload per `scp` als `/opt/checkit/releases/.checkit-<version>.jar.part`, Größenvergleich, `mv` auf den endgültigen Namen; Symlink `/opt/checkit/current.jar` atomar umschalten (`ln -sfn` + `mv -T`, möglich, weil `checkit` das Verzeichnis `/opt/checkit` besitzt); `sudo systemctl restart checkit`; bis zu 90 Sekunden auf `http://127.0.0.1:8080/api/health` (`curl` auf dem Server) mit `"status":"ok"` warten. Bei einem Fehler: Journal (30 Zeilen, Passwörter/Geheimnisse maskiert), Rollback auf das vorige Ziel, Exit-Code 1. Nach Erfolg bleiben die letzten drei Releases (plus aktuelle und vorige Version). Ist die Version bereits aktiv, gibt es keinen Upload und keinen Neustart (nur Gesundheitsprüfung). Lokaler Trockenlauf (keine Verbindung): `bash scripts/deploy/deploy-remote.sh --dry-run <version> <checkit-<version>.jar>`.

### Handweg (`deploy.ps1`)

```powershell
.\scripts\deploy\deploy.ps1 -DryRun                                   # Plan ansehen
.\scripts\deploy\deploy.ps1 -JarPath .\deployment\target\checkit-0.1.0.jar   # lokal gebautes Jar (vor dem ersten Release)
.\scripts\deploy\deploy.ps1 -Version 0.1.0                            # GitHub-Release v0.1.0 (oopexpert/checkit)
.\scripts\deploy\deploy.ps1                                           # neuestes Release
```

Ablauf: Jar prüfen (Name, Größe über 10 MB, `Main-Class`, `static/index.html`), nach `/opt/checkit/releases/checkit-<version>.jar` legen, den Symlink `current.jar` umschalten, `systemctl restart checkit`, bis zu 90 Sekunden auf `http://127.0.0.1:8080/api/health` (auf dem Server) mit `"status":"ok"` warten. Misslingt das, gibt das Skript einen Journal-Ausschnitt aus (letzte 30 Zeilen, Passwörter maskiert), schaltet automatisch auf die vorige Version zurück und endet mit Exit-Code 1; bei der ersten Auslieferung gibt es kein Rückfallziel. Nach Erfolg bleiben die letzten drei Releases (plus aktuelle und vorige Version) erhalten.

**Achtung (Port):** Der Standard `-HealthPort 8080` gilt für den Betrieb hinter Caddy. Solange `server-https.ps1` noch nicht gelaufen ist, lauscht die Anwendung auf einem bestehenden Server noch auf Port 80: dann `deploy.ps1 -HealthPort 80` verwenden, sonst scheitert der Gesundheitstest und die Auslieferung wird zurückgerollt.

Die Anwendung ist nach `server-https.ps1` unter <https://checkit-professional.de/> (sobald die Domain aufgelöst wird) und <https://h2738179.stratoserver.net/> erreichbar (der zweite Name leitet auf den ersten um). Die Erfolgsmeldung von `deploy.ps1` nennt standardmäßig `https://h2738179.stratoserver.net/`; nach einem Domainwechsel mit `-PublicUrl https://checkit-professional.de/` anpassen. Das Schema legt Flyway beim ersten Start an; der erste Start einer leeren Datenbank kann einige Sekunden länger dauern.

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
| Gesundheit | `curl -fsS http://127.0.0.1:8080/api/health` (direkt) bzw. `curl -fsS https://<host>/api/health` (über Caddy) |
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

**Konfiguration ändern:** `sudo nano /etc/checkit/checkit.env` (bearbeiten, nie ausgeben oder weitergeben), danach `sudo systemctl restart checkit`. Bedeutung der Variablen: README im Wurzelverzeichnis, Abschnitt „Release und Deployment“. Die Schlüssel `CHECKIT_HTTP_HOST`, `CHECKIT_HTTP_PORT`, `CHECKIT_COOKIE_SECURE` und `CHECKIT_ALLOWED_ORIGINS` setzt `server-https.sh` (Betrieb hinter Caddy: `127.0.0.1`, `8080`, `true`, `https://<host>` je aufgenommenem Hostnamen); nach einem Lauf nicht von Hand zurückstellen.

## HTTPS (Caddy)

**Aufbau:** Caddy (Paket `caddy`, Dienst `caddy`, Konfiguration `/etc/caddy/Caddyfile`, vom Skript erzeugt) lauscht auf 80 und 443, holt die Zertifikate von Let's Encrypt, erneuert sie automatisch und leitet an die Anwendung auf `127.0.0.1:8080` weiter. Der **primäre** Hostname (Standard `checkit-professional.de`, solange sein DNS nicht stimmt der Strato-Name) liefert die Anwendung; alle weiteren aufgenommenen Namen leiten nur dorthin um (temporär, 302), haben aber ein eigenes Zertifikat.

**Reihenfolge:**

```powershell
.\scripts\deploy\server-https.ps1 -Mode staging -DryRun    # Plan lokal ansehen (keine Verbindung)
.\scripts\deploy\server-https.ps1 -Mode staging -Check     # auf dem Server prüfen (DNS, erzeugte Caddyfile), ändert nichts
.\scripts\deploy\server-https.ps1 -Mode staging            # Test-Zertifikate (Staging)
curl.exe -kI https://h2738179.stratoserver.net/            # Test: -k, Staging-Zertifikate sind nicht vertrauenswürdig
.\scripts\deploy\server-https.ps1 -Mode production         # echte Zertifikate (nur nach erfolgreichem Staging)
```

Danach (oder davor) optional `.\scripts\deploy\server-firewall.ps1` (UFW: eingehend nur SSH, 80, 443; vorher eine zweite SSH-Sitzung offen halten, `-Check` zeigt zuerst den erkannten SSH-Port).

**Während Staging zeigen Browser eine Zertifikatswarnung** (Staging-Zertifikate sind absichtlich nicht vertrauenswürdig); die Anwendung ist dann von außen nur mit `curl -k` oder Warnung ignorieren nutzbar. Staging und Produktion deshalb zügig hintereinander ausführen. Beim Umstieg von HTTP auf HTTPS ist die Anwendung kurz (Neustart) nicht erreichbar.

**Schutz vor den Limits von Let's Encrypt** (5 fehlgeschlagene Validierungen je Hostname und Stunde, 5 identische Zertifikate je Woche, 50 Zertifikate je registrierter Domain und Woche). Alles in `server-https.sh`, ohne Schalter zum Umgehen:

| Schutz | Wirkung |
|---|---|
| Staging zuerst | `production` läuft nur, wenn für **alle** aufgenommenen Hostnamen ein gültiges Staging-Zertifikat ausgeliefert wird (Prüfung per `openssl s_client`, Aussteller enthält „STAGING“); sonst Abbruch. Ein schon vorhandenes Produktionszertifikat wird nie durch Staging ersetzt und nicht neu bestellt. |
| DNS-Vorprüfung | Ein Hostname kommt nur in die Caddyfile, wenn `dig +short A` genau die öffentliche IPv4 des Servers liefert und `dig +short AAAA` leer ist oder eine lokal vorhandene IPv6. Sonst wird er mit Grund übersprungen; ist keiner gültig, bricht das Skript ab, ohne etwas zu ändern. So wird `checkit-professional.de` erst aufgenommen, wenn sie aufgelöst wird. |
| Anwendung gesund | Vor Start/Reload von Caddy muss `http://127.0.0.1:8080/api/health` gesund antworten. |
| Konfiguration prüfen | `caddy validate` vor dem Anwenden (zuerst am Entwurf, nochmal an der installierten Datei), dann nur `systemctl reload caddy` (nie `restart`); alte Caddyfile als `.bak`; unveränderte Caddyfile wird nicht neu geladen; `/var/lib/caddy` wird nie angefasst. |
| Zeitlimit statt Dauerfeuer | Nach dem Start wartet das Skript höchstens 120 s (alle 5 s) auf die Zertifikate, gibt dann die letzten 40 Zeilen von `journalctl -u caddy` aus und bricht ab, ohne Caddy neu zu starten. Nach einem fehlgeschlagenen Produktionsversuch ist ein neuer Produktionsversuch erst nach 60 Minuten zugelassen (Datei `/var/lib/checkit-https/production-failed-at`). |
| Ein Zertifikat je Name | Kein gemeinsames Zertifikat mehrerer Namen; Nebennamen leiten nur um. Bei einem Domainwechsel entstehen so keine doppelten Bestellungen. |

**Domainwechsel / neue Domain (z. B. `checkit-professional.de`):**

1. Beim Domain-Anbieter einen **A-Eintrag** auf `85.214.149.200` anlegen. **Keinen AAAA-Eintrag**, solange die Anwendung nicht über IPv6 geprüft ist (der Server hat zwar eine globale IPv6, sie ist aber nicht veröffentlicht; Let's Encrypt würde bei einem AAAA-Eintrag über IPv6 prüfen).
2. Prüfen (Arbeitsplatz): `nslookup -type=A checkit-professional.de` bzw. auf dem Server `dig +short A checkit-professional.de` (genau `85.214.149.200`) und `dig +short AAAA checkit-professional.de` (leer).
3. `.\scripts\deploy\server-https.ps1 -Mode staging -Check`, dann `-Mode staging`, dann `-Mode production`. Das bestehende Produktionszertifikat des Strato-Namens bleibt dabei unangetastet; die Domain wird primär, der Strato-Name leitet um. Danach `deploy.ps1 -PublicUrl https://checkit-professional.de/` für die Erfolgsmeldung.

**Startpasswort des Administrators:** erst nach `-Mode production` wechseln (vorher laufen Anmeldedaten über HTTP oder ein nicht vertrauenswürdiges Staging-Zertifikat); danach `/etc/checkit/initial-admin-password` löschen.

**Prüfen (auf dem Server oder vom Arbeitsplatz):**

```
curl -I https://<host>/                                                       # Antwort 200, Header
curl -I http://<host>/                                                        # Umleitung 308 auf https://
echo | openssl s_client -connect <host>:443 -servername <host> 2>/dev/null | openssl x509 -noout -issuer -enddate
sudo systemctl status caddy
sudo journalctl -u caddy -n 100 --no-pager                                    # Zugriffe und ACME-Meldungen
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

**Erneuerung:** automatisch durch Caddy (Erneuerung rund 30 Tage vor Ablauf), kein Cron nötig. **Geheimnisse:** Das ACME-Konto und die Zertifikatsschlüssel liegen unter `/var/lib/caddy` (Benutzer `caddy`). Dieses Verzeichnis **nie löschen** und nie weitergeben: ein Verlust führt zu neuen Bestellungen (Limits) und neuen Schlüsseln. Die Caddyfile selbst enthält keine Geheimnisse.

**Ausweichziele bei einem Fehler:** Schlägt das Umstellen der Anwendung fehl, spielt das Skript `checkit.env.bak` und die alte Unit zurück (die Anwendung läuft dann wieder auf Port 80). Nach einem Fehler bei Caddy (nicht beim Zertifikat) bleibt die Anwendung auf `127.0.0.1:8080`: von außen nicht erreichbar, Ursache mit `journalctl -u caddy` klären; manuelles Zurück auf HTTP: `sudo cp -p /etc/checkit/checkit.env.bak /etc/checkit/checkit.env`, `sudo cp -p /etc/checkit/checkit.service.bak /etc/systemd/system/checkit.service`, `sudo systemctl daemon-reload`, `sudo systemctl stop caddy`, `sudo systemctl restart checkit`.

**Hinweis Caddy-Quelle und Ausstellerwechsel:** Das Skript nimmt das offizielle Caddy-Repository (`dl.cloudsmith.io`), bei einem Fehler das Paket aus dem Ubuntu-Archiv. Caddy bestellt in der Standardkonfiguration bei einem Fehler von Let's Encrypt automatisch bei ZeroSSL (die Prüfung im Skript akzeptiert beide Aussteller). Soll nur Let's Encrypt verwendet werden, in den globalen Optionen der Caddyfile `cert_issuer acme` ergänzen (nicht automatisch enthalten; Syntax vor dem Einsatz mit `caddy validate` prüfen).

## Bekannte Grenzen

- **Anmeldung über HTTP (Risiko, bis `server-https.ps1 -Mode production` gelaufen ist):** Bis ein vertrauenswürdiges Zertifikat steht, laufen Passwörter und Sitzungscookie unverschlüsselt (`CHECKIT_COOKIE_SECURE=false`). Empfehlung: das Startpasswort erst nach `-Mode production` ändern und bis dahin nur Testdaten verwenden.
- **Firewall nur auf Anweisung:** `server-firewall.ps1` richtet UFW ein (eingehend nur SSH, 80/tcp, 443/tcp); solange es nicht gelaufen ist, ist aus dem Internet alles erreichbar, was lauscht (SSH, Caddy; die Anwendung und PostgreSQL lauschen nur auf `127.0.0.1`). Port 443/udp (HTTP/3) ist nicht freigegeben: Browser nutzen dann HTTP/2 über TCP.
- **Keine Datenbanksicherung:** Empfehlung: täglicher Cron-Job als Benutzer `postgres` mit `pg_dump -Fc checkit`, Ablage außerhalb des Servers, Wiederherstellung regelmäßig üben.
- **Kein HSTS:** Die Caddyfile setzt noch keinen `Strict-Transport-Security`-Header (erst sinnvoll, wenn die Produktion stabil läuft; zuerst mit kleinem `max-age`).
- **Eine Instanz, kein Hochverfügbarkeitskonzept:** Ein Neustart unterbricht den Betrieb für die Startzeit der Anwendung (einige Sekunden bis zur Gesundheitsmeldung).
