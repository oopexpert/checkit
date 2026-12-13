# D1: Erste Version deployen (Release-Workflow, ein Artefakt, Server)

Anlass (Auftraggeber, 2026-12-13): Die erste Version soll auf den Strato-Server. Gewuenscht: GitHub-Release-Workflow wie in `oopexpert/oopdi`, im Sinne eines Monorepos genau EIN Deployment-Artefakt fuer Frontend und Backend (Vorbild: `oopexpert/mixer`), **Javalin liefert das Frontend aus**. HTTPS/Serverzertifikat folgt danach.

## Vorlagen (gelesen)

- `oopdi/.github/workflows/release-version.yml`: manueller Start (`workflow_dispatch`), Version aus Conventional Commits seit dem letzten Tag `v*` (`!:`/`BREAKING CHANGE:` = major, `feat:` = minor, `fix:` = patch, sonst kein Release), hebt die Version in der pom und `CHANGELOG.md`, Commit `chore(release): vX.Y.Z`, Tag, Push auf `main`, `gh release create` mit Artefakt. `build.yml`: Build bei Push und Pull Request auf `main`.
- `oopexpert/mixer`: Wurzel-`pom.xml` (Aggregator, einzige Versionsquelle), Modul `frontend` (frontend-maven-plugin laedt Node selbst, `npm run build`), Modul `backend` kopiert `frontend/dist` nach `classes/static`; Maven-Wrapper (`mvnw`); Release baut die Verteilung und haengt sie als Datei an das Release.

## Entscheidungen (Orchestrator, Annahmen nennen, korrigierbar)

1. **Ein Artefakt:** eine ausfuehrbare Datei `checkit-<version>.jar` (alle Abhaengigkeiten und das gebaute Frontend darin; Start `java -jar`). Faellt das Zusammenfuehren zu einem Jar an oopdi-Klassenpfad-Scan, Flyway oder Sicherheitsbibliothek (Zusammenfuehren der `META-INF/services`), ist die Rueckfalloption ein einziges `checkit-<version>.tar.gz` mit Jar und `lib/` (immer noch genau EIN Artefakt); die Wahl begruendet der Auftrag mit einem Start gegen eine echte Datenbank.
2. **Javalin liefert das Frontend:** statische Dateien aus dem Klassenpfad, SPA-Rueckfall (unbekannte GET-Adressen ausser `/api/` liefern `index.html`), dieselben Sicherheitsheader wie bisher in `frontend/nginx.conf` (CSP, nosniff, Referrer-Policy), Caching (`/assets/` ein Jahr, `index.html` nie). `docker-compose.yml`/`frontend/Dockerfile` (nginx) bleiben fuer die lokale Entwicklung und den Rauchtest unveraendert bestehen.
3. **Versionsquelle:** Wurzel-pom, Startwert `0.0.0` (ohne SNAPSHOT wie bei oopdi); das erste Release mit `feat:`-Commits ergibt `0.1.0`.
4. **Server (Ubuntu 26.04, leer: kein Java, keine Datenbank, kein Webserver):** `openjdk-21-jre-headless`, `postgresql` (18), Benutzer `checkit` (kein sudo) betreibt per systemd den Dienst, Konfiguration ausschliesslich als Umgebungsdatei `/etc/checkit/checkit.env` (nur `root`/`checkit` lesbar, Geheimnisse zufaellig auf dem Server erzeugt, nie im Repository oder in Protokollen). Bis zum Zertifikat lauscht Javalin ohne Proxy auf Port 80 (`CAP_NET_BIND_SERVICE`), `CHECKIT_COOKIE_SECURE=false`; **Risiko:** Anmeldung ueber HTTP bis zum Zertifikat (Empfehlung: Erst-Passwort des Administrators erst nach Einrichten von HTTPS wechseln und bis dahin nur Testdaten). Firewall (UFW) bleibt unveraendert (nicht beauftragt), Empfehlung steht in `SECURITY.md` des Serververzeichnisses.
5. **Auslieferung:** lokales Skript `scripts/deploy/deploy.ps1` laedt das Release-Artefakt mit `gh` und spielt es per SSH/SFTP (Key aus dem Serververzeichnis, Posh-SSH) ein: neue Version nach `/opt/checkit/releases/`, Symlink `current`, `systemctl restart checkit`, Health-Pruefung; Rueckfall auf die vorige Version. Spaeter optional aus dem Workflow.
6. **GitHub:** das Repository `oopexpert/checkit` existiert noch nicht (kein Remote). Anlegen und der erste Push brauchen die ausdrueckliche Freigabe des Auftraggebers (Sichtbarkeit privat/oeffentlich offen); bis dahin wird alles lokal vorbereitet und geprueft.

## Pakete

| Paket | Inhalt | Rolle |
|---|---|---|
| P1 | Javalin liefert das Frontend (Statik, SPA-Rueckfall, Header, Caching, Tests) | backend-developer |
| P2 | Wurzel-pom, Module, Maven-Wrapper, ein Jar, `build.yml`, `release-version.yml`, README | cicd-specialist |
| P3 | Server einrichten (Pakete, Datenbank, systemd, Umgebungsdatei) und `deploy.ps1` | cicd-specialist, danach Orchestrator fuehrt aus |
| P4 | Ende-zu-Ende: Release-Artefakt lokal gegen echte Datenbank starten, dann Server | Orchestrator |

## Verlauf

| Zeit | Ereignis |
|---|---|
| 2026-12-13 09:43 | Quellen gelesen (oopdi, mixer, Serververzeichnis), Server nur lesend geprueft (Ubuntu 26.04, leer), Entscheidungen festgelegt. Auftraggeber: Javalin liefert das Frontend aus (kein nginx) |
| 2026-12-13 09:50 bis 10:50 | P1 (Javalin-Statik, 509 Backend-Tests gruen, 2 Gegenproben) und P2 (Wurzel-pom mit `${revision}`, Module `frontend`, `backend`, `deployment`, ein zusammengefuehrtes Jar per shade, `build.yml`, `release-version.yml`) parallel; P3 (Server-Einrichtung, `deploy.ps1`) danach |
| 2026-12-13 | Orchestrator-Pruefung: Release-Workflow auf EINEN Job umgebaut (bauen und testen, dann erst Commit und Tag pushen und Release anlegen; sonst bleibt bei fehlgeschlagenem Build ein Tag ohne Release und ein neuer Lauf findet keine neuen Commits). Skripte vor der ersten Ausfuehrung gelesen |
| 2026-12-13 | Commits: `506af6d` feat Statik, `706a9dc` chore Monorepo, `264c922` ci Workflows, `55c59b8` chore Server/Skripte |
| 2026-12-13 | Jar aus dem committeten Stand gebaut (`-Drevision=0.0.0-local`, 66 s ohne Tests, 17,1 MB) und lokal gegen die Datenbank gestartet: Health ok, `/` mit Headern, Asset mit langem Cache, SPA-Rueckfall, unbekannte API-Route 404 |
| 2026-12-13 | Server eingerichtet (`server-setup.ps1`: openjdk-21-jre-headless 21.0.13, PostgreSQL 18.7, Rolle und Datenbank `checkit`, `/etc/checkit/checkit.env` 0640 root:checkit, Startpasswort-Datei 0600 root, systemd-Unit aktiviert) |
| 2026-12-13 | Erste Auslieferung (`deploy.ps1 -JarPath`, Version `0.0.0-local`): Dienst aktiv, Port 80, von aussen erreichbar: `http://h2738179.stratoserver.net/` (Seite, SPA-Rueckfall, `/api/health` ok) |
| 2026-12-13 09:25 | Repository `oopexpert/checkit` oeffentlich angelegt und `main` gepusht (vorher die gesamte Historie auf Geheimnisse geprueft: keine Schluessel, keine Tokens; Treffer nur die bekannten Dummy-Werte aus `.env.example` und `architecture.md`). `.opencode/`, `.env`, `.dev/` sind nicht versioniert |
| 2026-12-13 09:26 | Erster Build-Lauf auf GitHub rot: fuenf Frontend-Tests (`CheckOverview`, `registry`) schlugen auf dem UTC-Runner fehl, weil sie Datum und Uhrzeit in deutscher Ortszeit pruefen (lokal gruen, Rechner in Europe/Berlin). Mit `TZ=UTC` lokal reproduziert, Behebung `frontend/src/test/globalSetup.ts` (feste Zeitzone), danach auch unter `TZ=UTC` 819/819 |
| 2026-12-13 09:35 | Build-Lauf (Commit `c84d59d`) gruen: Frontend 819 Tests, Backend inklusive Docker-Integrationstests |
| 2026-12-13 09:38 | Release-Workflow erstmals gestartet: **`v0.1.0`** (Version aus den `feat:`/`fix:`-Commits), `CHANGELOG.md`, Commit `a8343a6`, Tag, GitHub-Release mit genau einem Artefakt `checkit-0.1.0.jar` (17,1 MB) |
| 2026-12-13 09:44 | Auslieferung `v0.1.0` per `deploy.ps1 -Version 0.1.0` (Download aus dem Release, Pruefung, Umschalten, Health): Dienst aktiv, von aussen erreichbar, Rollback-Ziel `0.0.0-local` liegt auf dem Server |
| 2026-12-13 10:10 | HTTPS vorbereitet (cicd-specialist): `server-https.sh` (Caddy, Schutz vor den Limits von Let's Encrypt: Staging zuerst und Produktion nur mit Staging-Beleg, DNS-Vorpruefung je Hostname (A genau die Server-IP, AAAA leer oder lokal), Anwendung muss gesund sein, `caddy validate`, nur Reload, hoechstens 120 s warten, 60 Minuten Pause nach fehlgeschlagener Produktion), `server-firewall.sh` (UFW 22/80/443, noch NICHT eingeschaltet), Wrapper `server-https.ps1`, `server-firewall.ps1` mit `-DryRun` und `-Check`. Skripte vom Orchestrator vor der Ausfuehrung gelesen |
| 2026-12-13 10:15 | Serverseitiger Trockenlauf (`-Check`): `checkit-professional.de` wird mangels A-Eintrag uebersprungen, nur der Strato-Name wird aufgenommen |
| 2026-12-13 10:19 | Staging ausgefuehrt: Caddy 2.11.9 (offizielles Repository), Anwendung auf `127.0.0.1:8080`, `CHECKIT_COOKIE_SECURE=true`, Origins nur `https://`; Staging-Zertifikat ausgestellt |
| 2026-12-13 10:20 | Produktion: Skript lief in den Timeout, weil Caddy nach einem Reload das noch gueltige Staging-Zertifikat im Arbeitsspeicher behielt (kein Kontakt zur Produktion, im Journal belegt, kein Limit beruehrt). Behebung von Hand (Sperre entfernt, `systemctl restart caddy`): Produktionszertifikat von Let's Encrypt (YE2, gueltig bis 2027-03-13) beim ERSTEN Versuch, genau eine Bestellung. Skript angepasst: nach dem Entfernen der Staging-Zertifikate ein einmaliger Neustart (`NEED_CADDY_RESTART`) |
| 2026-12-13 10:25 | Von aussen geprueft (echte Zertifikatspruefung): `https://h2738179.stratoserver.net/` 200, `/api/health` ok, TLS 1.3, Port 8080 von aussen geschlossen |
## Offen

1. **Domain `checkit-professional.de`:** A-Eintrag auf `85.214.149.200` anlegen (KEIN AAAA-Eintrag), dann `dig +short A checkit-professional.de`, danach `scripts\deploy\server-https.ps1 -Mode staging` und `-Mode production`. Das Skript nimmt die Domain erst auf, wenn das DNS stimmt; der Strato-Name leitet dann auf die Domain um und behaelt sein Zertifikat.
2. **Firewall (UFW 22/80/443):** `scripts\deploy\server-firewall.ps1 -Check` zeigt den Plan; Einschalten erst nach Freigabe des Auftraggebers (Aussperr-Risiko, zweite SSH-Sitzung offen halten).
3. **Startpasswort des Administrators jetzt aendern** (HTTPS steht).
4. Keine Datenbank-Sicherungen (`pg_dump`-Cron), kein HSTS (erst nach stabilem Betrieb, zuerst kleines `max-age`).
5. Release-Branch-Schutz auf `main` ist nicht aktiv; der Workflow pusht mit dem Standard-Token direkt auf `main`.
6. Der naechste Release testet `deploy.ps1` mit dem neuen Standard `-HealthPort 8080` (Anwendung hinter Caddy).
7. Caddy bestellt bei Misserfolg von Let's Encrypt automatisch bei ZeroSSL (Standard, gewollt: der Strato-Name teilt sich mit anderen Strato-Kunden das Wochenlimit pro Domain `stratoserver.net`).