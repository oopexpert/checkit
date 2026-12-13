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
