# Server-Einrichtung und Auslieferung (Strato-Server)

Zweck: CheckIt läuft auf dem Server `h2738179.stratoserver.net` als systemd-Dienst `checkit` (Benutzer `checkit`, ohne sudo) hinter dem Reverse-Proxy Caddy (HTTPS). Dieses Verzeichnis enthält die einmalige Einrichtung; die laufende Auslieferung übernimmt `scripts\deploy\deploy.ps1`. Zugang, Schlüssel und Host-Fakten stehen im Serververzeichnis (`C:\Daten\Programmierung\server\h2738179.stratoserver.net`: `ACCESS.md`, `SECURITY.md`).

**Reihenfolge bei einer Neuanlage:** `server-setup.ps1` → `deploy.ps1` → `server-https.ps1 -Mode staging` → `server-https.ps1 -Mode production` (optional davor oder danach `server-firewall.ps1`). Die Anwendung lauscht nach `server-setup.sh` nur noch auf `127.0.0.1:8080`; **ohne Caddy (`server-https`) ist sie von außen nicht erreichbar.** Details: Abschnitt „HTTPS (Caddy)“.

| Datei | Inhalt |
|---|---|
| `server-setup.sh` | Einrichtung auf dem Server (bash, idempotent): Java 21, PostgreSQL und unzip per apt, Datenbankrolle und Datenbank `checkit`, `/opt/checkit/releases`, `/etc/checkit/checkit.env`, systemd-Unit, sudo-Regeln, Gate und Deploy-Schlüssel für die automatische Auslieferung aus GitHub Actions |
| `checkit-deploy-gate.sh` | Das „Gate“ (bash): einziges Programm, das der Deploy-Schlüssel ausführen darf (`status`, `upload`, `activate`); `server-setup.sh` installiert es als `/usr/local/sbin/checkit-deploy-gate` (`root:root`, 0755), siehe „Sicherheitsmodell des Deploy-Schlüssels“ |
| `checkit.service` | systemd-Unit (Port 8080 ohne Capability, gehärtet, Logs im Journal) |
| `server-https.sh` | HTTPS auf dem Server (bash, idempotent): Caddy installieren, DNS-Vorprüfung, Anwendung auf `127.0.0.1:8080` und Cookie `Secure` umstellen, Caddyfile erzeugen, Zertifikate (Staging oder Produktion) |
| `server-firewall.sh` | UFW (bash, idempotent): eingehend nur SSH-Port, 80 und 443 |
| `..\..\scripts\deploy\server-setup.ps1` | Arbeitsplatz-Hilfsskript: lädt `server-setup.sh`, `checkit.service` und `checkit-deploy-gate.sh` nach `/tmp` und führt `server-setup.sh` per `sudo bash` aus |
| `..\..\scripts\deploy\server-https.ps1` | wie oben für `server-https.sh` (`-Mode staging\|production`, `-Hosts`, `-DryRun`, `-Check`) |
| `..\..\scripts\deploy\server-firewall.ps1` | wie oben für `server-firewall.sh` (`-DryRun`, `-Check`) |
| `..\..\scripts\deploy\deploy.ps1` | Auslieferung einer Version von Hand (Windows, Benutzer `oopexpert` mit sudo; Download, Prüfung, Upload, Umschalten, Gesundheitsprüfung, Rollback); **nicht** vom Gate betroffen |
| `..\..\scripts\deploy\deploy-remote.sh` | Auslieferung vom Linux-Runner (bash, Anmeldung als `checkit` per Schlüssel; spricht nur die drei Gate-Befehle `status`, `upload`, `activate`, kein `scp`, keine freien Befehle); aufgerufen vom Workflow `.github/workflows/deploy.yml` |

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
- das **Gate** `/usr/local/sbin/checkit-deploy-gate` (aus `checkit-deploy-gate.sh`; Eigentümer `root:root`, Modus 0755, atomar per Temp-Datei und `mv`, vorher `bash -n`; unverändert, wenn der Inhalt schon stimmt; `checkit` kann es weder ändern noch ersetzen),
- den **öffentlichen** Deploy-Schlüssel `checkit-github-deploy` in `~checkit/.ssh/authorized_keys` mit den Optionen `restrict,command="/usr/local/sbin/checkit-deploy-gate"` (keine Shell, kein Terminal, keine Weiterleitungen, kein Agent, **kein `scp`/`sftp`**: sshd führt bei jeder Verbindung dieses Schlüssels nur das Gate aus). Verzeichnis 0700, Datei 0600, Eigentümer `checkit`; vorhandene andere Schlüssel bleiben. Die Zeile gilt nur als „schon eingerichtet“, wenn sie exakt so dasteht **und** der Schlüssel in keiner weiteren Zeile vorkommt; sonst werden alle Zeilen mit diesem Schlüssel durch die neue ersetzt (so verschwindet eine alte `restrict`-Zeile ohne Gate, und eine zweite, unbeschränkte Zeile kann das Gate nicht umgehen). Der **private** Teil liegt ausschließlich als GitHub-Secret `DEPLOY_SSH_KEY` (siehe „Automatische Auslieferung“),
- `unzip` per apt (das Gate prüft damit das hochgeladene Jar; fehlt es, nimmt das Gate `python3`).

Die Ausgabe enthält keine Geheimnisse.

## Auslieferung

Drei Wege, derselbe Ablauf (Artefakt prüfen, hochladen, Symlink umschalten, Neustart, Gesundheitsprüfung, Rollback):

| Weg | Wann | Aufruf |
|---|---|---|
| Automatisch | nach jedem erfolgreichen Release | Der Workflow `Release` (`release-version.yml`) startet nach dem Release den Workflow `Deploy` als eigenen Lauf (`workflow_dispatch`) und wartet auf ihn; kein Eingriff nötig. Hinweis: Als wiederverwendbarer Workflow (`uses:`) bekam der Deploy-Job das Environment-Secret nicht (Release v0.2.0, 2026-12-13), deshalb der eigene Lauf |
| Manuell per GitHub | Wiederholung nach einem Fehler, Zurückrollen auf eine ältere Version | `gh workflow run deploy.yml -f version=<X.Y.Z>` oder *Actions > Deploy > Run workflow* |
| Handweg | ohne GitHub-Lauf, lokal gebautes Jar (vor einem Release) | `scripts\deploy\deploy.ps1` (Windows, Benutzer `oopexpert` mit sudo), siehe unten |

Ein Fehler im Deployment macht das bereits erstellte Release **nicht** rückgängig (Release und Tag bleiben); das Deployment kann jederzeit wiederholt werden.

**Besonderheit Release mit Zugehörigen (Etappe Z1, ab v0.7.0):** Das Update migriert bestehende Prüfer zu Zugehörigen und baut die frühere Leserolle der Manager zurück. Beides läuft im Rechte-Bootstrap in der Sitzung des Administrators, **spätestens bei der ersten Anmeldung des Administrators nach dem Deployment** (bis dahin gilt das Verhalten der Vorversion, niemand wird ausgesperrt; die Prüferauswahl des Managers ist leer). Nach dem Deployment daher **einmal als Administrator anmelden**; im Betriebslog (`journalctl -u checkit`) stehen dann die Zeilen `Zugehoerigkeit migriert: …` und `Wurzel-Reader-Berechtigungen entfernt: …`. **Vor dem Deployment einen Datenbankabzug ziehen**: Der Rückbau ist nicht rückgängig; ein Zurückrollen auf die Vorversion braucht den Abzug (oder die erneute Zuordnung der Manager).

### Automatische Auslieferung (GitHub Actions)

`.github/workflows/deploy.yml` (Name `Deploy`, Trigger `workflow_dispatch` und `workflow_call`, Eingabe `version` im Format `X.Y.Z`) lädt das Jar `checkit-<version>.jar` aus dem GitHub-Release `v<version>` und ruft `scripts/deploy/deploy-remote.sh` auf. Der Job läuft in der Umgebung `production`, Nebenläufigkeit ist auf einen Lauf begrenzt (Gruppe `deploy`, kein Abbruch eines laufenden Laufs).

**Einmalige Einrichtung (Auftraggeber):**

1. Server: `scripts\deploy\server-setup.ps1` ausführen (sudo-Regeln, Gate und öffentlicher Schlüssel, siehe oben; idempotent; nach jeder Änderung am Gate erneut).
2. GitHub: *Repository Settings > Environments > New environment* `production` anlegen; optional dort *Required reviewers* (Freigabe vor jedem Deployment) und *Deployment branches: Selected branches* `main`.
3. GitHub: *Environments > production > Environment secrets > Add secret* `DEPLOY_SSH_KEY` mit dem **gesamten** privaten Schlüssel (Datei mit `-----BEGIN ... KEY-----` bis `-----END ... KEY-----`). Fehlt das Secret, bricht der Lauf mit einem Hinweis darauf ab.

**Sicherheit:** Der Deploy-Schlüssel ist ein eigener ED25519-Schlüssel (Kommentar `checkit-github-deploy`), nur für `checkit` (ohne sudo außer den zwei Regeln) und auf das Gate beschränkt (nächster Abschnitt). Der Workflow akzeptiert den Server nur, wenn sein ED25519-Host-Schlüssel den festen Fingerprint `SHA256:UEzWRNCdgeCYxl6NtH4mpYoRj98lya9A+vtkFvhysEQ` hat (sonst Abbruch); ändert sich der Host-Schlüssel (Neuinstallation des Servers), den Wert in `deploy.yml` (`EXPECTED_HOST_FINGERPRINT`) nach Prüfung auf dem Server nachziehen. Das Secret wird nie ausgegeben; die Schlüsseldatei liegt nur mit Modus 0600 in `$RUNNER_TEMP` und wird am Ende gelöscht. Eingaben gelangen nur über `env:` in die Skripte. Der Lauf startet nur von `main`.

**Ablauf von `deploy-remote.sh`:** Jar lokal prüfen (Name, Größe über 10 MB, `Main-Class`, `static/index.html`); dann nur noch drei `ssh -T`-Aufrufe (kein `scp`, keine freien Befehle, keine `bash -s`-Skripte), deren Ausgabe durchgereicht und deren Exit-Code übernommen wird: (1) `status`: Server-Einrichtung prüfen (Schreibrechte, Unit, beide sudo-Regeln) und bisheriges Ziel merken; ein Dienst, der vor der Auslieferung nicht gesund ist, ist nur ein Hinweis (so geht auch die Erstauslieferung und die Reparatur eines kaputten Stands); (2) `upload <version> <bytes>` mit dem Jar auf stdin (Datenstrom nach `/opt/checkit/releases/.checkit-<version>.jar.part`, Prüfung, atomares `mv`), entfällt, wenn die Version schon aktiv ist; (3) `activate <version>`: Symlink `/opt/checkit/current.jar` atomar umschalten (`ln -sfn` + `mv -T`, möglich, weil `checkit` das Verzeichnis `/opt/checkit` besitzt), `sudo systemctl restart checkit`, bis zu 90 Sekunden auf `http://127.0.0.1:8080/api/health` (`curl` auf dem Server) mit `"status":"ok"` warten. Bei einem Fehler: Journal (30 Zeilen, ab Stichwörtern wie password/secret/token maskiert), Rollback auf das vorige Ziel, Exit-Code 1. Nach Erfolg bleiben die letzten drei Releases (plus aktuelle und vorige Version). Ist die Version bereits aktiv, gibt es keinen Neustart (nur Gesundheitsprüfung). Lokaler Trockenlauf (keine Verbindung): `bash scripts/deploy/deploy-remote.sh --dry-run <version> <checkit-<version>.jar>`. `DEPLOY_HEALTH_PORT` und `DEPLOY_HEALTH_WAIT_SECONDS` werden nur noch akzeptiert und gemeldet: das Gate hat feste Werte (8080, 90 s).

### Sicherheitsmodell des Deploy-Schlüssels (Gate)

In `authorized_keys` steht für den Deploy-Schlüssel `restrict,command="/usr/local/sbin/checkit-deploy-gate"`. sshd startet dann bei jeder Verbindung mit diesem Schlüssel **nur** das Gate, egal was der Client verlangt; den angefragten Befehl bekommt das Gate in `SSH_ORIGINAL_COMMAND` und vergleicht ihn exakt (ohne `eval`, ohne Shell-Auswertung) mit drei Mustern. Alles andere: Meldung auf stderr, Exit-Code 2, nichts wird ausgeführt.

| Befehl | Wirkung |
|---|---|
| `status` | gibt `schlüssel=wert`-Zeilen aus: aktuelles Ziel von `current.jar`, Dienststatus, Gesundheit (`/api/health` auf `127.0.0.1:8080`), Verzeichnisse und beide sudo-Regeln (`sudo -n -l`); Exit 0 nur, wenn alles stimmt, sonst 1 mit Grund auf stderr |
| `upload <X.Y.Z> <bytes>` | liest genau `<bytes>` Bytes (mehr als 10 MB, höchstens 200 MB) von stdin nach `releases/.checkit-<X.Y.Z>.jar.part`, prüft Größe, Zip-Kennung `PK`, `Main-Class` und `static/index.html` (`unzip`, sonst `python3`) und benennt atomar nach `checkit-<X.Y.Z>.jar` um; bei jedem Fehler wird die `.part`-Datei gelöscht; das aktive Release wird nie überschrieben |
| `activate <X.Y.Z>` | wie oben im Ablauf beschrieben (Umschalten, Neustart, Gesundheit, Journal und Rollback bei Fehler, Aufräumen nach Erfolg; löscht nur Dateien `checkit-X.Y.Z.jar` in `releases/`) |

Version nur `^[0-9]+\.[0-9]+\.[0-9]+$`, Bytezahl nur `^[0-9]{1,12}$`; das Gate nutzt nur `PATH=/usr/bin:/bin` bzw. absolute Pfade, `umask 022`, eine Sperre (`flock` auf `/opt/checkit/.deploy.lock`) gegen gleichzeitige Läufe und gibt keine Geheimnisse aus. Eine Umgebungsvariable des Clients erreicht das Gate nicht (sshd gibt bei erzwungenem Befehl keine weiter); die Testvariablen (`CHECKIT_GATE_*`) wirken nur mit `CHECKIT_GATE_TEST=1`.

**Was der Schlüssel damit nicht mehr kann:** eine Shell öffnen, beliebige Befehle ausführen, Dateien per `scp`/`sftp` ablegen oder lesen, Port-Weiterleitungen aufbauen, sudo über die zwei Regeln hinaus nutzen. **Was er kann:** ein Jar mit passender `Main-Class` und Frontend ablegen, es aktivieren (der Dienst läuft dann mit diesem Jar) und den Zustand abfragen. Die Jar-Prüfung ist eine Plausibilitätsprüfung, keine Signatur: ein gestohlener Schlüssel erlaubt weiter, ein beliebiges Jar mit dieser `Main-Class` zu aktivieren; er bleibt deshalb ein Geheimnis (Environment-Secret, Freigabe in `production`). Grenzen: `~checkit/.ssh/authorized_keys` gehört `checkit`; wer bereits als `checkit` handelt (z. B. die laufende Anwendung nach einer Übernahme), könnte die Zeile ändern. Das Gate schützt vor einem gestohlenen Schlüssel, nicht vor einem schon übernommenen Benutzerkonto.

**Unterschied zu `deploy.ps1`:** Der Handweg meldet sich als `oopexpert` (volle Shell, sudo) mit einem anderen Schlüssel an und nutzt SFTP und eigene Befehle; das Gate betrifft ihn nicht. `oopexpert` bleibt der Weg für Wartung und Notfälle.

**Änderungen am Gate oder Umstellung:** Das Gate wird nur von `server-setup.ps1` neu installiert. Wirkt `deploy-remote.sh` (neu) gegen einen Server ohne Gate, bricht schon `status` mit einem Hinweis ab (nichts wird verändert); wirkt ein altes `deploy-remote.sh` (`scp`) gegen einen Server mit Gate, schlägt der Upload fehl. Deshalb `server-setup.ps1` ausführen, bevor der nächste Deploy-Lauf startet.

**Von Hand prüfen** (vom Arbeitsplatz mit dem Deploy-Schlüssel, ohne Inhalt auszugeben): `ssh -i <Schlüsseldatei> checkit@h2738179.stratoserver.net status` liefert die Statuszeilen; `ssh ... id` oder `ssh ... bash` liefern `Befehl abgelehnt` (Exit-Code 2).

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

1. Beim Domain-Anbieter einen **A-Eintrag** auf `85.214.149.200` anlegen. Am besten **keinen AAAA-Eintrag**, solange die Anwendung nicht über IPv6 geprüft ist (Let's Encrypt würde bei einem AAAA-Eintrag über IPv6 prüfen). Lässt der Anbieter keinen leeren AAAA-Eintrag zu (Strato: nur Standardadresse des Webhostings oder eigene Adresse), die globale IPv6 des Servers eintragen (auf dem Server `ip -6 -o addr show scope global`; 2026-12-13: `2a01:239:502:4000::1`, vom Anbieter als `dynamic` geführt, bei einer Änderung muss der Eintrag nachgezogen werden); `server-https.sh` akzeptiert sie, weil sie lokal vorhanden ist. Vorher von außen prüfen, dass Port 443 über diese IPv6 erreichbar ist. Mehrere Hostnamen übergibt `-Hosts` als EIN String mit Leerzeichen (`-Hosts 'a.de www.a.de h.net'`).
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
- **Firewall:** Seit 2026-12-13 aktiv (`server-firewall.ps1`: UFW, eingehend nur SSH, 80/tcp, 443/tcp, je IPv4 und IPv6). Neue Dienste mit Zugriff von außen müssen bewusst freigegeben werden (`sudo ufw allow <port>/tcp`). Die Anwendung und PostgreSQL lauschen zusätzlich nur auf `127.0.0.1`. Port 443/udp (HTTP/3) ist nicht freigegeben: Browser nutzen dann HTTP/2 über TCP.
- **Keine Datenbanksicherung:** Empfehlung: täglicher Cron-Job als Benutzer `postgres` mit `pg_dump -Fc checkit`, Ablage außerhalb des Servers, Wiederherstellung regelmäßig üben.
- **Kein HSTS:** Die Caddyfile setzt noch keinen `Strict-Transport-Security`-Header (erst sinnvoll, wenn die Produktion stabil läuft; zuerst mit kleinem `max-age`).
- **Eine Instanz, kein Hochverfügbarkeitskonzept:** Ein Neustart unterbricht den Betrieb für die Startzeit der Anwendung (einige Sekunden bis zur Gesundheitsmeldung).
