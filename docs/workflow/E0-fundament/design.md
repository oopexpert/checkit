# E0 Fundament – Technisches Design

Status: Entwurf des Architekten. Grundlage: `docs/workflow/00-masterplan/architecture.md` (Entscheidungen, Konventionen K1–K7, ADRs) und die Stories `US-0.1` bis `US-0.4`. Die Stories bleiben unverändert (kein Kriterium ist technisch unmöglich).

## 1. Reihenfolge und Zuschnitt

```
US-0.1 DB per Compose ──> US-0.2 Backend ──┬─> US-0.4 Gesamtstart + README + Abschluss
                                           └─> US-0.3 Frontend (parallel möglich, sobald Abschnitt 3.2 „Statusvertrag“ steht)
```

Empfohlene Abfolge: 0.1 → 0.2 → 0.3 → 0.4. US-0.3 kann parallel zu US-0.2 gebaut werden (Vitest ersetzt den Abruf); die Integration prüft US-0.4.
**Vor Start von US-0.2** muss der Auftraggeber ADR-11 freigeben (Bibliotheken als eingechecktes Dateirepository) – sonst gilt der Rückfall (`<repository id="github">` im POM; läuft lokal offline aus `~/.m2`, Docker-Build in US-0.4 dann mit BuildKit-Secret).

Zuständigkeit: Compose/Docker/README – DevOps-/Allrounder-Rolle; Backend – Java-Entwickler; Frontend – Frontend-Entwickler. Reviewer prüft jede Story gegen die Architekturregeln (ArchUnit-Test muss grün sein).

## 2. Festlegungen (Antworten auf offene Fragen der Stories)

| Frage | Festlegung |
|---|---|
| Ports (US-0.1 AC2) | Host-Ports (an `127.0.0.1`, per `.env` änderbar): DB **55440**, Backend **18080**, Frontend **18081**; nicht 5432/55433/3306, nicht 8080/8081/5175/5173. |
| Image, Volume, Namen (US-0.1) | `postgres:18-alpine`; Projektname `checkit` (`name: checkit` im Compose-File); Volume `db-data` (Mount **`/var/lib/postgresql`**, nicht `/data`, PostgreSQL 18); Datenbank/Benutzer `checkit`. Der Datenbankbenutzer ist Eigentümer der Datenbank und darf `sec_*` und Flyway-Objekte anlegen (Hinweis der Story erfüllt; getrennte Rolle erst E7). |
| Statusendpunkt (US-0.2) | `GET /api/health`, anonym, JSON, `Cache-Control: no-store`; **200** bei Gesamtstatus ok, **503** wenn die Datenbank nicht erreichbar ist (Antwortkörper in beiden Fällen gleich aufgebaut, siehe 3.2). Kein Problem-JSON, keine Versions-/Hostinformationen. |
| DB-Prüfzeitlimit (US-0.2 AC2) | **3 s** insgesamt (Pool-`connectionTimeout` 2 s + `isValid(1)`); JDBC `connectTimeout=2`. |
| Startverhalten ohne Datenbank (US-0.2 AC7) | Backend **wartet kontrolliert** bis 60 s (alle 2 s ein Versuch, eine Logzeile je Versuch ohne URL/Zugangsdaten), danach Exit-Code 1; Compose: `depends_on: db: service_healthy` und `restart: on-failure`. HTTP startet erst nach erfolgreicher Migration (kein halb migrierter Zustand, kein falscher „ok“-Status). |
| Frontend → Backend (US-0.3, US-0.4) | Immer relative Adresse `/api/…`. Compose: nginx im Frontend-Container leitet `/api/` an `backend:8080` weiter. Dev (`npm run dev`, Port 5173): Vite-Proxy `/api` → `http://127.0.0.1:18080` (`CHECKIT_API_TARGET` überschreibbar). Kein CORS. |
| Frontend-Adressen | `/` leitet auf `/status` weiter; Statusseite `/status`; unbekannte Adressen leiten in E0 auf `/status` (die Seite „Seite nicht gefunden“ liefert US-1.2). |
| i18n-Bibliothek, Ordner | `frontend/` im Repo-Wurzelverzeichnis; `i18next` + `react-i18next`; `src/i18n/locales/de.json`. |
| Sammelskript für Tests | Nicht erforderlich; je Teil ein Befehl bzw. eine kurze Befehlsfolge in der README. |

## 3. US-0.1 – Lokale Datenbank per Docker Compose

### 3.1 Arbeitspakete

1. `docker-compose.yml` (Repo-Wurzel): `name: checkit`; Dienst `db` (Image, `restart: unless-stopped`, Umgebung `POSTGRES_DB/USER` mit Standard `checkit`, `POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?…}`, `ports: ["${CHECKIT_BIND_ADDRESS:-127.0.0.1}:${CHECKIT_DB_PORT:-55440}:5432"]`, `volumes: [db-data:/var/lib/postgresql]`, Healthcheck `pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB`, Intervall 5 s, Timeout 3 s, 12 Versuche, `start_period` 10 s); Top-Level `volumes: db-data:`.
2. `.env.example` mit allen Variablen aus Architektur Abschnitt 6 (nur Dummy-Werte; die für spätere Stories nötigen Einträge dürfen schon enthalten sein, z. B. `SECURITY_ADMIN_PASSWORD`). Die Fehlermeldung des `:?` nennt Variable **und** Abhilfe („`.env` aus `.env.example` anlegen“).
3. `.gitignore` enthält `.env` bereits; ergänzen: nichts weiter erforderlich (`.env.example` bleibt versioniert).

### 3.2 Prüfung (Test-Ansatz: kein Anwendungscode, kein JUnit)

Verifikation per Befehlsfolge, in der Story-Datei zu dokumentieren: `docker compose config` (Ports/Namen), `docker compose up -d db` + `docker compose ps` (healthy, AC1), `docker ps` vor/nach (fremde Container `aitest-*` unverändert, AC3), Testtabelle anlegen → `down` → `up` → Tabelle vorhanden (AC4), `docker compose down` ohne `-v`; AC5: Suche nach Passwörtern im Repo (`git grep -n -i passw` zeigt nur `.env.example`/Dokumentation); AC6: `.env` umbenennen bzw. Passwort leer → Abbruchmeldung; AC7: Port künstlich belegen (z. B. `CHECKIT_DB_PORT` auf einen belegten Port setzen) → Meldung nennt den Port, Änderung in `.env` behebt.

## 4. US-0.2 – Backend mit Statusabfrage und Migrationen

### 4.1 Arbeitspakete (in dieser Reihenfolge)

1. **Projektgerüst:** `backend/pom.xml` (Koordinaten, Abhängigkeiten und Plugin-Versionen laut Architektur Abschnitt 8; Enforcer; Surefire `excludedGroups` nutzbar; `copy-dependencies` nach `target/lib`); `backend/libs-repo/` mit den beiden Jars/POMs und `README.md` (Herkunft, SHA-256: `security-1.0.0.jar` `DBA91BF0…77BC34`, `oopdi-core-2.0.0.jar` `E01BFEC4…AD96F`, Hinweis „lokaler Build nach Tag `security-v1.0.0`, Schema-Version 5“); `<repositories>` mit `file://${project.basedir}/libs-repo`.
2. **Konfiguration:** `adapters/shared/Settings.java` (verwaltet; `get`, `require`, `requireAll`-Prüfung der Pflichtwerte `CHECKIT_DB_URL/USER/PASSWORD`; Systemeigenschaft vor Umgebung).
3. **Domäne/Port/Anwendung:**
   - `domain/DatabaseState.java` (`UP`, `UNREACHABLE`), `domain/StatusReport.java` (Record: `overall`, `backend`, `database`; Zustände als Enum `ComponentState { OK, UNREACHABLE }`, `Overall { OK, ERROR }`).
   - `DatabaseProbePort.java` (Wurzelpackage, Profil `port`, `DatabaseState check()`).
   - `application/HealthService.java`: `StatusReport check()` – Backend ist `OK`, solange der Code läuft; Datenbank aus dem Port; `overall = ERROR`, wenn irgendeine Komponente nicht `OK` ist.
4. **Persistenz-Adapter:** `HikariDatabaseAccess` (verwaltet; `@PostConstruct` baut den Pool nach Architektur 3.5 ohne Verbindungsversuch; `awaitReady(Duration)`; `dataSource()`; `@PreDestroy` schließt), `JdbcDatabaseProbe extends DatabaseProbePort` (Profil `prod`; `getConnection()` + `isValid(1)`; Fehler → `UNREACHABLE`, Log nur Klassenname + `SQLState`), `FlywayMigrations` (Standardkonfiguration laut Architektur; `migrate()`; Logzeile mit Anzahl angewandter Migrationen).
5. **HTTP-Adapter:** `HttpServer` (baut Javalin nach Architektur 3.4; Controller per Konstruktor; Header-`before`-Handler; `error(404)` und `exception(Exception.class)` über `ExceptionMapper`), `HealthController`, `ProblemResponse`/`ExceptionMapper` (Problem-JSON laut Architektur 3.7, inkl. Entpacken von `InvocationTargetException`; unbekannt → `500 INTERNAL_ERROR`), `JsonSupport` (Jackson, strikt).
6. **Bootstrap:** `ApplicationRoot` (Konstruktor: `HikariDatabaseAccess`, `FlywayMigrations`, `HttpServer`; `start()`: Settings prüfen → `awaitReady` → `migrate` → HTTP starten; `stop()`), `Main` (nach Architektur 3.4; jeder Startfehler → verständliche Meldung auf stderr ohne Zugangsdaten, Exit-Code 1).
7. **Migration:** `src/main/resources/db/migration/V1__app_metadata.sql`:
   ```sql
   CREATE TABLE app_metadata (
       key        VARCHAR(64)  PRIMARY KEY,
       value      VARCHAR(256) NOT NULL,
       created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
   );
   INSERT INTO app_metadata (key, value) VALUES ('schema.origin', 'checkit');
   ```
8. **Logging:** `src/main/resources/simplelogger.properties` (Level, Zeitformat).

### 4.2 Schnittstelle: `GET /api/health`

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: no-store

{ "status": "ok", "components": { "backend": "ok", "database": "ok" } }
```
```http
HTTP/1.1 503 Service Unavailable
Content-Type: application/json; charset=utf-8
Cache-Control: no-store

{ "status": "error", "components": { "backend": "ok", "database": "unreachable" } }
```
Verbindlich für das Frontend: Statuswerte `ok|error`, Komponentenwerte `ok|unreachable`; keine weiteren Felder (Meldungen, Hosts, Versionen) – US-0.2 AC4/AC5. Antwortzeit höchstens ≈ 3,5 s.

### 4.3 Test-Ansatz je Kriterium

| AC | Test (Klasse, Tag) |
|---|---|
| AC1, AC5 | `HealthEndpointIT` (integration): Container, `ApplicationRoot`-Verdrahtung Profil `prod`-nah mit Testcontainers-DB, `HttpClient` auf Port 0: 200, Körper ok, ohne Anmeldenachweis. |
| AC2 | `JdbcDatabaseProbeIT`: (a) Pool auf geschlossenen lokalen Port → `UNREACHABLE` in < 3,5 s; (b) `HealthControllerTest` (mit `FakeDatabaseProbe` aus der Verdrahtung `test`): 503, Körper `database: unreachable`. |
| AC3 | `DatabaseSelfHealingIT`: TCP-Relay (Testhilfsklasse) zwischen Pool und Container; Relay schließen → `UNREACHABLE`; denselben Port wieder öffnen → `UP` ohne Neustart. |
| AC4 | Test prüft Antwortkörper (nur die zwei Felder) und, über einen `System.Logger`-/slf4j-Capture, dass Logzeilen weder Passwort noch JDBC-URL noch Stacktrace enthalten; Fehlerbild mit falschem Passwort (Container-Passwort abweichend). |
| AC6 | `FlywayMigrationsIT`: leere DB → `flyway_schema_history` enthält `V1`, Tabelle `app_metadata` mit Zeile; zweiter Lauf wendet nichts an; Zusatztest `MigrationRulesTest` (Dateisystem): kein Skript erwähnt `sec_` oder `security_`. |
| AC7 | `ApplicationRootStartupTest`: `awaitReady` gegen geschlossenen Port mit Zeitlimit 3 s → bricht ab (Exception mit Meldung ohne Zugangsdaten); kein HTTP-Port geöffnet. Compose-Seite in US-0.4. |
| AC8 | `HealthServiceTest` (Unit, Fakes ok/ausgefallen) und `ApplicationWiringTest`: Container Profil `test`, `validate()` grün, `getInstance(FakeDatabaseProbe.class).setUp(false)` ändert das Ergebnis des Dienstes; Profil `prod`: `validate()` grün (ohne Zugriff). `ArchitectureTest` weist die oopdi-Regeln nach. |
| AC9 | `SecurityLibraryCompatibilityTest`: `SecurityAssembly.create(SecurityConfig.defaults().withInitialAdminPassword(…).withPasswordHasher(<Test-Hasher>))` unter JDK 21, Anmeldung als `security_admin` + `changeOwnPassword` (In-Memory); Ergebnis in `architecture.md` bereits festgehalten (R4). |
| AC10 | `mvn test` (alle Tests, benötigt Docker) grün; schnelle Variante `mvn test "-DexcludedGroups=integration"`. |

Fakes/Hilfen in `src/test/java/…/support`: `FakeDatabaseProbe` (Profil `test`, Subklasse von `DatabaseProbePort`), `SharedPostgres` (JVM-weiter Container + `newDatabase()`), `TcpRelay`, `TestPasswordHasher`.

### 4.4 Hinweise für den Entwickler

- Zuerst `ArchitectureTest` mit den Regeln aus Architektur 3.2/3.3 anlegen (Schicht-, Konstruktor-, Scope-, `new`-Regel inkl. `super()`-Ausnahme, Wurzelpackage nur Ports) – er schützt alle folgenden Stories.
- Keine `@InjectInstance`-Felder, keine Scopes außer `GLOBAL`.
- PowerShell: Quelldateien mit dem Schreibwerkzeug anlegen, nicht mit `Set-Content -Encoding UTF8` (Windows PowerShell 5.1 schreibt eine BOM, `javac` meldet „Unzulässiges Zeichen \ufeff“).

## 5. US-0.3 – Statusseite im Frontend

### 5.1 Arbeitspakete

1. **Gerüst:** `frontend/` mit `package.json` (exakte Versionen laut Architektur Abschnitt 8, `engines`, Skripte `dev`, `typecheck`, `test`, `build`), `tsconfig.json` (`strict`, `noUnused*`, Typen `vitest/globals`, `@testing-library/jest-dom`, `vite/client`), `vite.config.ts` (React-Plugin, Proxy `/api`, Vitest `jsdom` + `setupFiles`), `index.html` (`lang="de"`, viewport, Titel später per Code), `package-lock.json` (`npm install` einmalig, danach `npm ci`).
2. **i18n:** `src/i18n/index.ts` (Instanz-Factory `createI18n(extraResources?)` für Tests, Standard-Instanz mit Browser-Erkennung, `supportedLngs` = vorhandene Dateien, `fallbackLng: 'de'`, `lang`-Attribut-Pflege), `src/i18n/resources.ts` (Typ-Erweiterung `CustomTypeOptions` für typisierte Schlüssel; falls TS 7 damit Probleme macht, zunächst ungetypt), `src/i18n/locales/de.json`.
3. **Statusvertrag und Abruf:** `src/api/health.ts` – `getHealth(signal): Promise<HealthView>` mit `HealthView = { kind: 'reachable'; overall: 'ok'|'error'; backend: 'ok'|'unreachable'; database: 'ok'|'unreachable' } | { kind: 'unreachable' }`. Regeln: Netzwerkfehler, Zeitüberschreitung (`AbortSignal.timeout(8000)`) und jede Antwort, deren Körper nicht dem Statusformat entspricht (nginx-502/504, HTML, leere Antwort), ergeben `{kind:'unreachable'}`; Status 200 **und** 503 mit gültigem Körper ergeben `reachable`.
4. **Seite:** `src/features/status/StatusPage.tsx` + `useHealth` (Zustände `loading | loaded | failed`), `StatusRow`, Symbolkomponenten (`aria-hidden`, Text trägt die Bedeutung: ✓/✗/? als SVG, Zusatz zur Farbe), `src/components/PageHeading.tsx`, `Announcer` (Live-Region `role="status"`, `aria-live="polite"`), `src/styles/tokens.css` + `base.css` (semantische Tokens, 16 px Basis, Kontraste ≥ 4,5:1 / 3:1, Fokusring `:focus-visible`, Ziele ≥ 44 px Höhe für den Button, kein horizontaler Scroll, reservierter Platz der drei Zeilen).
5. **Router/Start:** `src/router.tsx` (`createBrowserRouter`: `/` → Redirect `/status`; `/status`; `*` → Redirect `/status`), `src/main.tsx`.
6. **Tests** (`src/features/status/StatusPage.test.tsx`, `src/api/health.test.ts`, `src/test/{setup,render,axe}.ts`): siehe 5.3.

### 5.2 Seitenverhalten (Zuordnung zu den Kriterien)

- Überschrift `h1` „Systemstatus“ (Schlüssel `status.heading`), Dokumenttitel per Schlüssel `status.documentTitle`; „Status aktualisieren“ (Button) **vor** den Ergebnissen und an gleicher Stelle in allen Zuständen; der Button bleibt im DOM (Fokus bleibt), ist während der Abfrage `disabled` (`aria-disabled` genügt nicht, Doppelauslösung verhindern).
- Zeilen: `status.backend` = „Backend: {{state}}“, `status.database` = „Datenbank: {{state}}“ mit `state` aus `status.state.ok|unreachable|unknown` („ok“, „nicht erreichbar“, „unbekannt“); Symbol je Zustand.
- Laden: Text „Status wird geladen…“ (`status.loading`), die Zeilenhöhen sind reserviert (feste `min-height`), Ergebnis wird über die Live-Region angesagt.
- Backend nicht erreichbar: „Backend: nicht erreichbar“, „Datenbank: unbekannt“; keine Rohmeldungen.
- Statuswechsel nach DB-Neustart: jede Aktualisierung ruft neu ab; keine Zustandsspeicherung zwischen Aufrufen.
- Zeitangaben („Zuletzt geprüft“) sind optional; falls gezeigt: `Intl.DateTimeFormat(navigator.language, …)`.

### 5.3 Test-Ansatz

Vitest + Testing Library + `axe-core`; `fetch` wird per `vi.stubGlobal` ersetzt.

| AC | Test |
|---|---|
| AC1 | Antwort 200 ok → `h1` „Systemstatus“, Texte „Backend: ok“, „Datenbank: ok“. |
| AC2 | Antwort 503 mit `database: unreachable` → „Datenbank: nicht erreichbar“, Symbol vorhanden (Rolle/Text), keine Fehlerdetails. |
| AC3 | `fetch` lehnt ab / 502 mit HTML-Körper / Zeitüberschreitung (Fake-Timer) → „Backend: nicht erreichbar“, „Datenbank: unbekannt“. |
| AC4 | Während ausstehendem Abruf: „Status wird geladen…“, Zeilencontainer vorhanden (Mindesthöhe per Klassen-/Stilprüfung), Live-Region meldet das Ergebnis nach Eintreffen. |
| AC5 | Klick löst genau einen Abruf aus, Button währenddessen `disabled`, `document.activeElement` bleibt der Button; Folgeabruf error → ok ohne Neuladen sichtbar. |
| AC6 | Test mit zusätzlich registrierter Testsprache `xx` (nur Ressourcen, keine Komponentenänderung); Prüfung `lang` und `document.title`; Standardsprache `de` und Rückfall. |
| AC7/AC8 | Automatisch: genau eine `h1`, Rollen/Namen, Tastaturfolge (`userEvent.tab`), `axe` ohne Verstöße (Kontrastregel aus, siehe Architektur 4). **Manuell zu dokumentieren** (Story-Datei): 320 px/200 % Zoom ohne horizontalen Scroll, Kontrastwerte, Fokussichtbarkeit. |
| AC9 | Test: „Systemstatus“ kommt genau einmal vor; jede Statuszeile enthält ihr Bezugswort. |
| AC10 | `npm ci`, `npm run typecheck`, `npm test`, `npm run build` grün. |
| AC11 | Falls Zeit angezeigt wird: Test mit gesetzter Locale (`navigator.language` gestubbt). |

Nicht automatisch belegbar (ehrlich dokumentieren): Bildschirmleser-Ausgabe, echte Gerätedarstellung, Kontrastmessung.

## 6. US-0.4 – Gesamtstart, Testbefehle, README

### 6.1 Arbeitspakete

1. **`backend/Dockerfile`** (Entwurf): Stufe `build` (`maven:3.9-eclipse-temurin-21`): `COPY backend/pom.xml` + `libs-repo`, `mvn -B -ntp dependency:go-offline`, `COPY backend/src`, `mvn -B -ntp package -DskipTests`; Stufe `runtime` (`eclipse-temurin:21-jre-alpine`): Benutzer `checkit` (Nicht-Root), `COPY --from=build target/checkit-backend.jar target/lib /app/`, `EXPOSE 8080`, `HEALTHCHECK`, Systemeigenschaften für `slf4j-simple`, `ENTRYPOINT ["java","-cp","/app/checkit-backend.jar:/app/lib/*","de.oopexpert.checkit.bootstrap.Main"]`. Build-Kontext: Repo-Wurzel (`context: .`, `dockerfile: backend/Dockerfile`). **Prüfen:** dass oopdi im Container die Beans findet (Wildcard-Expansion im Klassenpfad, siehe Architektur 3.1) – Start des Containers zeigt „Backend ok“.
2. **`frontend/Dockerfile`:** Stufe `build` (`node:24-slim`): `npm ci`, `npm run build`; Stufe `runtime` (`nginx:1.30-alpine`): `dist` nach `/usr/share/nginx/html`, `nginx.conf` (SPA-Fallback, `/api/`-Proxy mit Laufzeit-Namensauflösung, Header laut Architektur 6, `client_max_body_size 64k`, Gzip für statische Dateien, Cache nur für Hash-Dateien).
3. **`docker-compose.yml` vervollständigen:** Dienste `backend` und `frontend` laut Architektur Abschnitt 6 (Healthchecks, `depends_on`, `restart: on-failure`, Ports, Umgebung `CHECKIT_DB_URL/USER/PASSWORD`, `CHECKIT_ALLOWED_ORIGINS`, `CHECKIT_COOKIE_SECURE`; `SECURITY_ADMIN_PASSWORD` erst mit E1).
4. **`README.md`:** Voraussetzungen (Docker, JDK 21, Maven 3.9, Node ≥ 22.22.2), Konfiguration (`.env` aus `.env.example`), URLs und Ports, Start (`docker compose up --build`), **Demo-Anleitung** (ok → DB stoppen → Aktualisieren → „nicht erreichbar“ → starten → ok), Testbefehle (Backend `cd backend` → `mvn test`; Hinweis Docker-Pflicht und `-DexcludedGroups=integration`; Frontend `cd frontend` → `npm ci`, `npm run typecheck`, `npm test`, `npm run build`), Stoppen (`docker compose down`), Zurücksetzen (`down -v`, **löscht Daten**), Fehlerbehebung (Portkonflikt, fehlende `.env`/leere Pflichtwerte, Backend startet neu weil DB noch nicht bereit).
5. **`architecture.md` (AC8):** liegt vor; am Ende der Etappe gegen Erkenntnisse aus Docker-Build (Wildcard-Klassenpfad, Image-Größen) nachziehen.
6. **Abschluss der Etappe:** `orchestration-summary.md` mit Demo-Anleitung; `AGENTS.md`-Prüfung (Skill `session-reflection-agents-md`). Kandidaten für dauerhafte Regeln: Port-Klassen im Wurzelpackage + Profile (K2/K3), Flyway-vor-Bibliothek, `mvn test` braucht Docker, Mindestversionen Node, `libs-repo`, BOM-Falle bei `Set-Content`, Präzisierung der `new`-Regel für Tests.

### 6.2 Test-/Prüfansatz

| AC | Prüfung |
|---|---|
| AC1 | Frischer Klon bzw. sauberes Verzeichnis, `.env` aus Beispiel, `docker compose up --build`: Frontend-URL zeigt „Backend: ok“, „Datenbank: ok“. |
| AC2 | `docker compose up` mit gleichzeitigem Start: Backend-Log zeigt Wartezeilen, danach läuft es; zwischenzeitlich zeigt die Seite „Backend: nicht erreichbar“ (nie „ok“ ohne Datenbank). |
| AC3 | `docker compose stop db` → „Status aktualisieren“ → „Datenbank: nicht erreichbar“; `docker compose start db` → „ok“; Backend/Frontend nicht neu gestartet (`docker compose ps` Startzeiten). |
| AC4 | `docker ps`/`docker compose ls` vor und nach `up/down/restart`: fremde Container unverändert; Listener-Prüfung (`Get-NetTCPConnection`) belegt nur 55440/18080/18081. |
| AC5 | Alle Testbefehle laufen grün (Ergebnis in der Story dokumentieren). |
| AC6 | Zweite Person bzw. neuer Agent folgt der README ohne Vorwissen (Trockenlauf-Vermerk). |
| AC7 | `git grep` auf Passwörter, `docker compose logs` durchsuchen; `.gitignore` deckt `.env`, `node_modules/`, `target/`, `dist/` ab. |
| AC8 | `architecture.md` enthält die geforderten Abschnitte (3.2, 3.3, 3.4, 3.5, 3.6). |

## 7. Risiken der Etappe

- ADR-11 nicht freigegeben → Rückfallpfad (Docker-Build braucht GitHub-Zugang); Entscheidung vor US-0.2.
- Klassenpfad-Wildcard im Container (oopdi-Scan) ungeprüft – früh in US-0.4 testen, sonst Klassenpfad explizit aufzählen.
- TypeScript 7 / neue Toolchain: bei Auffälligkeiten TypeScript 6.0.3 als Rückfall (Architektur R12).
- Testcontainers braucht laufendes Docker: `mvn test` ist ohne Docker nicht vollständig.
