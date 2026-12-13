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
## Offen

1. **HTTPS** (Auftraggeber: folgt danach): Entscheidung offen (Reverse-Proxy oder Zertifikat im Dienst); danach `CHECKIT_COOKIE_SECURE=true` und die erlaubten Ursprungs-Adressen in `/etc/checkit/checkit.env` auf `https://` umstellen.
2. Bekannte Grenzen (siehe `deployment/server/README.md`): Anmeldung ueber HTTP bis zum Zertifikat (Startpasswort erst nach HTTPS aendern), keine Firewall (UFW 22/80/443), keine Datenbank-Sicherungen (`pg_dump`-Cron).
3. Release-Branch-Schutz auf `main` ist nicht aktiv; der Workflow pusht mit dem Standard-Token direkt auf `main`. Wird ein Schutz aktiviert, braucht der Release-Push eine Ausnahme.
4. Der alte lokale Test-Stand `0.0.0-local` liegt noch in `/opt/checkit/releases` (aeltere Versionen raeumt `deploy.ps1` ab der vierten auf).