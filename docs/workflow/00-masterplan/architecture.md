# Architektur CheckIt (Neuaufbau)

Status: Entwurf des Architekten, Grundlage für E0 und E1 (`docs/workflow/E0-fundament/design.md`, `docs/workflow/E1-login-benutzer/design.md`).
Geltungsbereich: Gesamtsystem. Später auftretende, dauerhaft relevante Erkenntnisse werden hier fortgeschrieben; Etappen-Details stehen in den `design.md` der Etappen.

## 0. Verifikationsstand

Alle Aussagen mit „(verifiziert)“ wurden vor dem Schreiben in zwei Wegwerf-Spikes (außerhalb des Repositories, `%TEMP%\opencode\spike-arch` und `spike-fe`; nicht Teil des Repos) auf diesem Rechner nachgewiesen (JDK 21.0.5, Maven 3.9.15, Node 24.15.0, Docker 29.4.1):

- Java: `oopdi-core:2.1.0` (seit 2026-12-21, vorher 2.0.0), `security:1.1.0`, Javalin 7.3.0, HikariCP 7.1.0, Flyway 13.13.0, PostgreSQL-JDBC 42.7.15, Testcontainers 2.0.5, ArchUnit 1.5.1, JUnit 6.1.3 lösen sich gemeinsam auf (`mvn dependency:tree`) und laufen zusammen in einem Testlauf (10 Tests grün).
- Frontend: React 19.3.1, react-router 8.5.3, i18next 27.2.11 / react-i18next 18.0.3, Vite 8.4.1, Vitest 5.1.2, TypeScript 7.0.2, Testing Library, axe-core: `npm install`, `tsc --noEmit`, `vitest run`, `vite build` laufen grün.
- Nicht verifiziert: Verhalten unter Last, Browser-/Gerätetests auf echten Geräten. Die Docker-Builds beider Images und der Gesamtstart sind seit US-0.4 verifiziert (Backend-Image 328 MB, Frontend-Image 102 MB; Dockerfiles im Repo).

## 1. Leitplanken und Überblick

Vorgaben des Auftraggebers (`AGENTS.md`) sind bindend: React/TypeScript, Java 21 + Javalin + oopdi, oopsecurity, PostgreSQL, Docker Compose, Ports and Adapters, keine eigene Rechtelogik neben oopsecurity.

```
Browser ──HTTP──> frontend (nginx, statische React-App)
                     │  /api/*  (gleicher Ursprung, nginx proxy_pass; im Dev: Vite-Proxy)
                     ▼
                  backend (Java 21, Javalin 7, oopdi)  ──JDBC (HikariCP)──>  db (PostgreSQL 18)
                     │                                                         ├─ app-Tabellen (Flyway)
                     └─ oopsecurity (Bibliothek, im Prozess) ──────────────────┴─ sec_*-Tabellen (Bibliothek)
```

Es gibt genau **eine** Backend-Instanz, **eine** Datenbank und **einen** Ursprung für den Browser (kein CORS).

## 2. Repository-Struktur (Monorepo)

```
checkitnew/
├─ AGENTS.md
├─ README.md                    (US-0.4)
├─ docker-compose.yml           (Projektname checkit; Dienste db, backend, frontend)
├─ .env.example                 (nur Dummy-Werte)
├─ .gitignore
├─ backend/
│  ├─ pom.xml                   (ein Maven-Modul)
│  ├─ Dockerfile
│  ├─ libs-repo/                (eingecheckte Maven-Dateirepository, siehe ADR-11)
│  └─ src/{main,test}/{java,resources}
├─ frontend/
│  ├─ package.json, package-lock.json, tsconfig.json, vite.config.ts, index.html
│  ├─ Dockerfile, nginx.conf
│  └─ src/
└─ docs/{workflow,stories}/
```

Befehle: Backend `cd backend` → `mvn test`; Frontend `cd frontend` → `npm ci`, `npm run typecheck`, `npm test`, `npm run build`; Gesamtsystem `docker compose up --build` im Repo-Wurzelverzeichnis. Kein Wurzel-`pom.xml`, kein Workspace-Manager (YAGNI).

## 3. Backend

### 3.1 Maven-Modul und Build

Ein Modul `de.oopexpert.checkit:checkit-backend:0.1.0-SNAPSHOT`, Packaging `jar`, `maven.compiler.release=21`. Begründung: Der Schichtenschnitt wird zuverlässig per ArchUnit-Test erzwungen; ein Mehr-Modul-Schnitt würde hier nur Bauaufwand erzeugen (siehe ADR-01).

Abhängigkeiten (Versionen verifiziert, siehe Abschnitt 8): `oopdi-core`, `security`, `javalin`, `jackson-databind` (für Javalins JSON-Mapper, in Javalin nur optional), `slf4j-api`, `slf4j-simple`, `slf4j-jdk-platform-logging`, `postgresql`, `HikariCP`, `flyway-core`, `flyway-database-postgresql`. Test: `junit-jupiter`, `archunit-junit5`, `testcontainers-postgresql`, `testcontainers-junit-jupiter`.

Packaging für den Betrieb: **kein Shade-Jar**, sondern `target/checkit-backend.jar` plus `target/lib/*.jar` (`maven-dependency-plugin:copy-dependencies`), Start mit `java -cp "app.jar:lib/*" de.oopexpert.checkit.bootstrap.Main`. Begründung: Flyway und Jetty nutzen `META-INF/services`; Shade bräuchte Transformer und ist fehleranfällig; oopdi scannt die Einträge von `java.class.path` (verifiziert für Verzeichnisse und Jars im Surefire-Lauf). Dass der Java-Launcher das `lib/*`-Wildcard vor dem Scan in Einzeleinträge expandiert, ist im Docker-Build (US-0.4) **bestätigt (verifiziert)**: Der ENTRYPOINT `java -cp /app/checkit-backend.jar:/app/lib/* …Main` (Exec-Form, ohne Shell) unter `eclipse-temurin:21-jre-alpine` findet alle oopdi-Beans; eine explizit aufgezählte Klassenpfadliste ist nicht nötig.

`maven-enforcer-plugin`: JDK ≥ 21 und Maven ≥ 3.9 erzwingen. Surefire: `argLine -Dfile.encoding=UTF-8`, Umgebungsvariablen für Tests über `environmentVariables`.

### 3.2 Packages und Schichten

Basis-Package `de.oopexpert.checkit`. Abhängigkeiten zeigen nur nach innen (Verschärfung der `AGENTS.md`-Regel um die oopdi-bedingte Port-Ebene):

| Package | Inhalt | darf abhängen von |
|---|---|---|
| `de.oopexpert.checkit` (Wurzel, **exakt**) | **Ports** (ausgehende Schnittstellen der Anwendung, siehe 3.3) | `domain` |
| `…domain` | Wertobjekte, Fachregeln, Fehlermodell (`FieldError`, `ValidationException`, …); reines Java, keine Frameworks | – |
| `…application` | Anwendungsfälle (verwaltete Klassen, zustandslos); orchestrieren Ports; **kein** `io.javalin`, `javax.sql`, Flyway, Hikari, JDBC, `de.oopexpert.security` | `domain`, Ports |
| `…adapters.inbound.http` | Javalin-Routen, Controller, Cookies/CSRF, Fehlerabbildung, JSON (Unterpakete siehe unten) | `application`, `domain`, Ports |
| `…adapters.outbound.persistence` | Hikari, JDBC, Flyway | Ports, `domain` |
| `…adapters.outbound.security` | **einziger** Ort, der `de.oopexpert.security.*` importiert | Ports, `domain` |
| `…adapters.shared` | adapterübergreifende Konfiguration (`Settings`) | – |
| `…bootstrap` | `Main`, `ApplicationRoot` (Composition Root, Startsequenz) | alles |

Weitere Regeln: Adapter hängen nie von anderen Adaptern ab (nur über Ports oder `adapters.shared`); `bootstrap` wird von niemandem verwendet; `io.javalin` nur in `adapters.inbound.http`; JDBC/Hikari/Flyway nur in `adapters.outbound.persistence`.

Innerhalb von `adapters.inbound.http` gilt: Wurzel `http` enthält `HttpServer`, `StaticFrontend` und `ExceptionMapper`; Infrastruktur-Unterpakete sind `routing` (`ApiAccess`, `RouteRole`, `PathParams`), `security` (`SecurityContextWrapper`, `OriginGuard`, `CsrfProtection`, `SessionCookies`), `json` (`JsonSupport`, `BoundedJsonRequest`) und `problem` (`HttpProblemException`, `ProblemResponse`); die Fachpakete `identity`, `client`, `schema`, `profile`, `check`, `system` enthalten die Controller ihres Bereichs. Infrastrukturpakete hängen nicht von Fachpaketen oder der Wurzel ab, Fachpakete nicht voneinander; `ArchitectureTest` erzwingt Zyklenfreiheit und die Entkopplung der Fachpakete.

**Erzwingung:** `ArchitectureTest` (ArchUnit 1.5.1, `DoNotIncludeTests`). Verifiziert wurden die Schichtregel (`layeredArchitecture().consideringOnlyDependenciesInLayers()` mit der Ports-Schicht = Wurzelpackage exakt), die oopdi-Regeln (nicht `final`, genau ein Konstruktor, Scope `GLOBAL`) und die Regel „kein `new` auf verwaltete Klassen“. Letztere muss `super()`-Aufrufe ausnehmen (`!call.getOriginOwner().isAssignableTo(call.getTargetOwner().getName())`), sonst verletzt jeder Adapter sie durch den impliziten Aufruf des Port-Konstruktors. Ausnahme: Tests dürfen einzelne Klassen mit Fakes selbst konstruieren (Unit-Tests von Anwendungsfällen).

### 3.3 oopdi-Konventionen (Ergebnis zu Risiko R2/R3, verifiziert)

Verifizierte Eigenschaften von `oopdi-core:2.0.0` (gelten unveraendert fuer 2.1.0, das nur den Klassenpfad-Scan verbessert: Paket-Cache, Jar-Index, Scope `oopdi.scan.packages`), die die Architektur bestimmen:

1. **Injizierbar ist nur eine konkrete `@Injectable`-Klasse.** Der angeforderte Typ wird auf `@Injectable` und „nicht abstrakt“ geprüft; Interfaces und abstrakte Klassen scheitern mit `NotInjectableBean`. Ersatzklassen werden über Unterklassen mit Profilen gefunden.
2. **Der Klassenpfad-Scan sucht Unterklassen nur im Package des angeforderten Typs und darunter.** Ein Port in `…application.port` findet Adapter in `…adapters` nicht.
3. **Konstruktor-Abhängigkeiten sind echte Objekte, Feld-Abhängigkeiten (`@InjectInstance`) sind Proxys.** Nur der Typ, den man über `OOPDI.getInstance` holt, ist ein Proxy.
4. **Ausnahmen aus Proxy-Aufrufen kommen als `InvocationTargetException` (bei Feld-Proxys verschachtelt) an**; `catch (IllegalArgumentException e)` innerhalb einer Bean greift bei Feld-injizierten Proxys nicht.
5. Profile: Eine Klasse ohne Profil ist immer aktiv; zwei aktive Kandidaten → `MultipleClassesLeftAfterFiltering`, keiner → `NoClassesLeftAfterFiltering`. `OOPDI.validate()` meldet fehlende Verdrahtung und fehlende `@InjectVariable`-Werte gesammelt vor dem ersten Zugriff.
6. `REQUEST`/`THREAD`/`LOCAL` sind nicht an HTTP gebunden („Request“ = äußerster Proxy-Aufruf). Zusammen mit 3 würde eine Konstruktor-injizierte REQUEST-Bean nie neu erzeugt.

Daraus folgen **verbindliche Konventionen**:

- **K1 – Nur Konstruktorinjektion, nur Scope `GLOBAL`, zustandslos.** Kein `@InjectInstance`, kein `REQUEST`/`THREAD`/`LOCAL`. Anfrage-bezogener Zustand wird nie in Beans gehalten (er liegt im Sicherheitskontext der Bibliothek bzw. wird als Parameter übergeben). Folge: Im Betrieb existieren praktisch keine Proxys; Controller-Handler laufen direkt, Ausnahmen kommen unverpackt an.
- **K2 – Ports sind konkrete Vertragsklassen im Wurzelpackage.** Beispiel (verifiziert):
  ```java
  package de.oopexpert.checkit;                       // Wurzelpackage = Port-Package
  @Injectable(profiles = "port")                      // Vertragsklasse, in keinem Betriebsprofil aktiv
  public class DatabaseProbePort { public DatabaseProbePort() {} public DatabaseState check() { throw new UnsupportedOperationException(); } }

  package de.oopexpert.checkit.adapters.outbound.persistence;
  @Injectable(profiles = "prod")                      // Produktionsadapter
  public class JdbcDatabaseProbe extends DatabaseProbePort { … }

  // src/test/java/…  (Testdouble, beliebiges Package unter de.oopexpert.checkit)
  @Injectable(profiles = "test")
  public class FakeDatabaseProbe extends DatabaseProbePort { public void setUp(boolean up) {…} }
  ```
  Ein Adapter ohne Testersatz braucht kein Profil (aktiv in `prod` und `test`; die Port-Klasse bleibt über `port` inaktiv). Das Wurzelpackage enthält **nur** Port-Klassen (ArchUnit prüft: jede Klasse dort ist `@Injectable(profiles="port")` und hat keine Abhängigkeit zu `application`/`adapters`). Wertobjekte, die in Port-Signaturen vorkommen, liegen in `domain`.
- **K3 – Profile:** `Main` startet `prod`; Integrations-/Verdrahtungstests starten `test`. Es ist immer genau ein Profil aktiv.
- **K4 – Eine Wurzel-Bean.** `bootstrap.ApplicationRoot` bekommt alles per Konstruktor und wird einmal per `getInstance` geholt; `startup()` und `validate()` laufen beim Start, Fehler führen zum Abbruch mit verständlicher Meldung. Beachten (verifiziert in US-0.2/0.4): `getInstance` liefert einen Proxy; Konfigurations- und Verdrahtungsfehler der Bean zeigen sich erst beim ersten Aufruf (`root.start()`), nicht beim `getInstance` – `Main` fängt daher alles ab dem Containerstart bis `start()` in einem gemeinsamen `try`.
- **K5 – Falls doch ein Proxy-Aufruf entsteht** (z. B. Zugriff aus Tests über `getInstance`), entpackt der zentrale Fehlerabbildner `InvocationTargetException`-Ketten bis zur eigentlichen Ursache.
- **K6 – Konfiguration:** nur über `Settings` (3.8), nicht über `@InjectVariable`, weil Systemeigenschaften und Umgebung in Tests pro Testklasse unterschiedlich sein müssen.
- **K7 – Externe, nicht verwaltete Objekte** (`HikariDataSource`, `SecurityAssembly`, `Javalin`) werden in einer verwalteten Hüllklasse im `@PostConstruct` bzw. in einer expliziten `start()`-Methode gebaut und über Methoden herausgegeben; Aufräumen in `@PreDestroy`.

### 3.4 Composition Root, Startsequenz und Javalin-Anbindung (Ergebnis zu R3, verifiziert)

Javalin 7 verlangt, dass **alle Routen, Exception-Handler und Wrapper im `Javalin.create(config -> …)`-Block** registriert werden. Daher werden die Controller vor `create` aus dem Container geholt:

```java
// bootstrap.Main
OOPDI<ApplicationRoot> di = new OOPDI<>(ApplicationRoot.class, "prod");
di.startup(); di.validate();                       // fail fast, ohne Instanzen zu bauen
ApplicationRoot root = di.getInstance(ApplicationRoot.class);
Runtime.getRuntime().addShutdownHook(new Thread(() -> { root.stop(); di.shutdown(); }));
root.start();                                      // blockiert bis bereit oder bricht ab (Exit-Code 1)
```

`ApplicationRoot.start()` – feste Reihenfolge, jeder Schritt bricht bei Fehler ab (kein halb migrierter Zustand):

1. `Settings` prüfen (alle Pflichtwerte vorhanden und plausibel; Meldung nennt nur Namen, nie Werte).
2. **Datenbank abwarten**: Verbindung alle 2 s versuchen, höchstens `CHECKIT_DB_STARTUP_TIMEOUT_SECONDS` (Standard 60); je Versuch eine Logzeile ohne URL/Zugangsdaten; danach Exit-Code 1. Compose startet das Backend mit `restart: on-failure` neu.
3. **Flyway migrieren** (`FlywayMigrations`).
4. **Sicherheit initialisieren** (ab E1, `LibrarySecurity`): `SecurityAssembly.create(...)` legt `sec_*` an bzw. prüft/migriert es und legt den Seed-Administrator an.
5. **HTTP starten** (`HttpServer.start()`): `Javalin.create(config -> { Wrapper, Fehlerabbildung, Routen }).start()`. Erst jetzt hört der Port; solange das Backend nicht bereit ist, erhält der Browser vom Frontend-Proxy 502 („Backend nicht erreichbar“), nie einen falschen „ok“-Status.

Javalin-Einstellungen: `jetty.host=0.0.0.0` (im Container), `jetty.port=8080`, Jetty-Threadpool 16 (Plattform-Threads, **keine** virtuellen Threads: die Bibliothek bindet ihren Kontext per `ThreadLocal`), `http.maxRequestSize=32 KiB`, `http.strictContentTypes=true`, Banner aus.

**Sicherheitskontext je Anfrage (Risiko R1):** `config.router.handlerWrapper(endpoint -> …)` umschließt jeden HTTP-Endpunkt (verifiziert, auch `ctx.routeRoles()` ist im Wrapper sichtbar). Der Wrapper bindet vor dem Handler den Sicherheitskontext und löst ihn **immer in `finally`** (`SessionContext.unbind()` → `useCase.logout()` (löscht nur den Thread-Kontext, widerruft nichts) und `tokens.authenticate(null)`). Zugriffsstufen als `RouteRole`: `PUBLIC` (nie binden: `/api/health`, `/api/policies`), `SESSION_OPTIONAL` (binden, falls Cookie vorhanden: Sitzung, Anmelden, Abmelden), `SESSION_REQUIRED` (Standard ohne Angabe = sicher by default: binden, sonst 401). Verifiziert: 400 gemischte parallele Anfragen (angemeldet/anonym/mit Ausnahme) auf wiederverwendeten Threads, 0 Verwechslungen.

**Fehlerabbildung:** `config.routes.exception(Exception.class, …)` bildet jede Ausnahme auf die einheitliche Fehlerantwort ab (3.7). `ctx.cookie(new Cookie(name, value, "/", maxAge, secure, httpOnly, null, SameSite.STRICT))` liefert `HttpOnly; SameSite=Strict` (verifiziert).

### 3.5 Persistenz und Koexistenz mit `sec_*` (Entscheidung zu O-Frage 2)

- **Pool:** ein `HikariDataSource` (`maximumPoolSize=10`, `connectionTimeout=2000`, `initializationFailTimeout=-1`, JDBC-Parameter `connectTimeout=2&socketTimeout=30&ApplicationName=checkit-backend`) für Flyway, App-Zugriffe, Statusprüfung **und** die Sicherheitsbibliothek. Regel: Anwendungscode hält nie eine Verbindung, während er `SecurityUseCase` aufruft (jeder Bibliotheksaufruf holt/gibt selbst eine Verbindung); Jetty-Threads (16) und Pool (10) sind dadurch ohne Deadlock-Gefahr kombinierbar.
- **Wer legt was an:** Die Bibliothek verwaltet `sec_*` (und die Sequenz `security_login_attempt_id_seq`) vollständig selbst: Anlage bei leerer Datenbank, transaktionale Migration alter Versionen (aktuell Schema-Version 5), Validierung beim Start, Ablehnung unbekannter `sec_*`-Bestände, Advisory-Lock gegen parallele Starter. **Flyway verwaltet alles andere.** Kein Flyway-Skript referenziert oder verändert `sec_*` oder `security_*`; keine Anwendungstabelle beginnt mit `sec_`, `security_` oder `flyway_`.
- **Reihenfolge: Flyway zuerst, dann Bibliothek (verifiziert).** Umgekehrt scheitert Flyway mit „Found non-empty schema(s) "public" but no schema history table“; `baselineOnMigrate` wird bewusst **nicht** verwendet. Beim zweiten Start laufen beide idempotent (Admin wird nicht erneut angelegt, kein zweiter Flyway-Lauf).
- **Ein Schema (`public`)**, ein Datenbankbenutzer (Eigentümer der Datenbank). Begründung: Die Bibliothek arbeitet mit `current_schema()` und unqualifizierten Namen; ein Zweitschema brächte einen zweiten Pool ohne Nutzen. Ein dedizierter, nicht-superuser Datenbankrolle gehört nach E7.
- **Migrationen:** `backend/src/main/resources/db/migration/V<n>__<beschreibung>.sql`, Flyway-Standardnamen, `validateOnMigrate=true`, `cleanDisabled=true`. E0 liefert genau `V1__app_metadata.sql`. Ein Test stellt sicher, dass keine Migration `sec_`/`security_` enthält.
- **Transaktionen der Anwendung** (ab E2): kommen als Port `UnitOfWorkPort` in `application`; E0/E1 haben keine Anwendungstabellen außer `app_metadata`. Eine Transaktion über Bibliothek **und** Anwendungstabellen gibt es nicht (die Bibliothek verwaltet ihre Transaktion pro Aufruf selbst); abgeleitete Konsistenz wird in der Anwendungsschicht über Reihenfolge und Kompensation gelöst (siehe `createUser` in E1).
- **Leistungshinweis (Risiko R10):** `PostgresSecurityStore` lädt bei jedem Repository-Aufruf den gesamten `sec_*`-Graphen (kein Cache). Für E1 (wenige Benutzer) unkritisch; vor E6 (Berechtigungen je Mandant) messen.

### 3.6 Sicherheitsanbindung

**Eingesetzte API:** Fachentscheidungen ausschließlich über `SecurityUseCase` mit Commands/Views. Für die Sitzungsmechanik wird zusätzlich `SecurityAssembly.sessionTokens()` (`SessionTokenPort`, öffentlich über die Assembly, wie in der Vorlage `web-admin`) genutzt: `issueToken`, `authenticate`, `revoke`. Die Tabelle heißt `sec_cli_sessions`, ist aber die vorgesehene Token-Schnittstelle (SHA-256-Hash gespeichert, Token nie im Klartext in der DB). Nur `adapters.outbound.security` importiert Bibliothekstypen; Application/Controller sehen eigene Typen (`User`, `AuthenticatedUser`, `FieldError`, …).

**Was die Bibliothek (1.0.0, wie lokal installiert) kann – verifiziert**

| Bedarf | Bibliotheksverhalten | Konsequenz |
|---|---|---|
| Seed-Administrator | Anmeldename fest `security_admin` (`SecurityDefaults.ADMIN_USERNAME`); Initialpasswort aus `SecurityConfig.withInitialAdminPassword(String)` (nur nichtleer geprüft, nur beim ersten Anlegen wirksam, danach ignoriert), sonst Zufall (20 Zeichen) über `assembly.initialAdminPassword()`; Konto ist als „Passwortwechsel erforderlich“ markiert und nicht löschbar/umbenennbar (`SystemObjectProtectedException`). Die Variable `SECURITY_ADMIN_PASSWORD` liest **nicht** die Bibliothek, sondern nur ihre CLI. | Die Anwendung liest `SECURITY_ADMIN_PASSWORD` selbst und übergibt sie per Config. Pflichtwert (kein Zufallsfall: ein Zufallspasswort erreicht niemanden, weil es nie geloggt werden darf). |
| Passwortwechsel-Zwang | Bis zum Wechsel lehnt **jede** Use-Case-Methode außer `login`/`logout`/`currentLogin`/`changeOwnPassword` mit `PasswordChangeRequiredException` ab. `changeOwnPassword`/`updateUser` auf das eigene Konto heben den Zwang auf. | Kein eigener Zwang im HTTP-Layer nötig; Abbildung auf `403 PASSWORD_CHANGE_REQUIRED`. Den Zustand des angemeldeten Benutzers liefert keine View (`LoginSessionView` hat kein Flag): Probe `getUser(eigeneId)` – wirft `PasswordChangeRequiredException` ⇒ Wechsel steht aus. |
| Neuer Benutzer = Initialpasswort | `createUser` setzt **kein** Wechsel-Flag. `updateUser` mit `newPassword` für einen **anderen** Benutzer setzt das Flag. | Workaround in der Anwendung: `createUser`, dann `updateUser(gleicher Name, gleiches Passwort)`; schlägt der zweite Schritt fehl, `deleteUser` als Kompensation. Änderungswunsch an die Bibliothek: `CreateUserCommand` mit Wechsel-Flag (optional, benötigt ausdrückliche Anweisung). |
| Passwort zurücksetzen | `updateUser(userId, name, newPassword)` durch Administrator: sofort gültig, Flag gesetzt. Bestehende Sitzungen bleiben gültig. | Danach `revokeUserCliSessions(userId)` (nur Administrator): beendet alle Tokens des Benutzers. |
| Sperren/Entsperren | **Nicht vorhanden.** Es gibt nur die automatische Anmeldesperre (s. u.). `UserView` hat keinen Sperrstatus. | Siehe Neuschnitt US-1.5 (E1-Design). |
| Brute-Force-Schutz | Standard: 5 Fehlversuche in 15 min ⇒ Konto 15 min gesperrt (konfigurierbar `withLoginFailureThreshold/Window/LockoutDuration`), je Konto, nicht je IP; Zustand in `sec_login_*`. Unbekannter Name, falsches Passwort und gesperrtes Konto liefern dieselbe `LoginException` (Dummy-Hash gegen Zeitunterschiede). | Beim Anmelden ist ein „gesperrt“ nicht von „falsch“ unterscheidbar (gewollt). Werte bleiben Standard. |
| Passwortrichtlinie | ≥ 8 Zeichen, nicht nur Leerraum, keine Obergrenze; nur Mindestlänge. `changeOwnPassword`: altes Passwort muss stimmen, neues ≠ altes. Fehlermeldungen der Bibliothek sind deutscher Freitext mit deutschen Feldschlüsseln (`benutzername`, `passwort`, `altesPasswort`). | Die Anwendung prüft **vorab** mit eigenen Fehlercodes (Mindestlänge 8 als Konstante, Obergrenze 128 zusätzlich); ein Vertragstest pinnt die Annahme (7 Zeichen ⇒ Bibliothek lehnt ab, 8 ⇒ ok). Bibliotheks-`ValidationException` wird nur als Rückfallebene über den Feldschlüssel abgebildet; Bibliothekstexte erreichen nie den Client. |
| Anmeldename-Regeln | Nicht leer, getrimmt, höchstens 30 Zeichen; **Groß-/Kleinschreibung unterscheidend** (`Anna` und `anna` können nebeneinander existieren), beliebige Zeichen (auch Leerzeichen, Umlaute). | Eigene Regel an der Anwendungsgrenze (ADR-15): normalisiert auf Kleinbuchstaben, `[a-z0-9][a-z0-9._-]{2,29}`, `new` reserviert. Sie schränkt nur ein, ersetzt keine Bibliotheksprüfung. |
| Löschen | `deleteUser`: entfernt Konto, Gruppenmitgliedschaften und Berechtigungen; Seed-Administrator `SystemObjectProtectedException`; letzter Administrator `LastAdminDeleteException`. Eigenes Konto zu löschen verhindert die Bibliothek nicht (außer die beiden Fälle). Tokens bleiben als verwaiste Zeilen, werden aber beim nächsten `authenticate` verworfen (Benutzer existiert nicht mehr ⇒ ungültig). Anmeldename danach neu vergebbar (neue ID). | Selbstschutz („eigenes Konto“) ist eine zusätzliche Anwendungsregel, keine Rechteentscheidung. Kein vorheriges Widerrufen nötig. |
| Letzter Administrator | In E1 gibt es nur den Seed-Administrator (geschützt); `LastAdminDeleteException` ist ohne Hilfsaufbau nicht erreichbar, und ein **anderer** Administrator kann den letzten nie löschen (er wäre dann selbst noch Administrator). Über HTTP ist der Fall in E1 nicht erreichbar (Selbstschutz `OWN_ACCOUNT_PROTECTED` greift vorher). | Test auf Bibliotheksebene (verifiziert): zweiten Administrator per `grantPermission` (Rolle „Security Administrator“) anlegen, Berechtigung des Seed-Admins entziehen (erlaubt, solange ein Administrator bleibt), als verbleibender Administrator anmelden und das eigene Konto löschen ⇒ `LastAdminDeleteException`. Die Übersetzung `LAST_ADMINISTRATOR` wird per Übersetzer-Test abgesichert. |
| Rechte-Entscheidung „darf Benutzer verwalten“ | `createUser`/`updateUser`/`deleteUser` werfen `AccessDeniedException`. `getUsers`/`getUser` sind **gefiltert** (Nicht-Administrator sieht nur das eigene Konto, kein Fehler). | Für Liste/Detail entscheidet die Bibliothek per `hasPermission(self, USER_READ-Recht, rootTarget)` (Recht über `getRights()` gefunden; fehlt es in der gefilterten Sicht, gilt „nein“). Daraus entsteht das UI-Merkmal `manageUsers`. Autoritativ bleibt jeder einzelne Bibliotheksaufruf. |
| Sitzung | Kontext je Thread (`ThreadLocal`); Tokens (`issueToken(Duration)`) mit **absolutem** Ablauf, keine automatische Verlängerung; Token wird nach `changeOwnPassword` nicht rotiert; andere Sitzungen des Benutzers enden dort nicht. | 8 h absolut (ADR-06). Wechsel des eigenen Passworts beendet andere Geräte nicht (Bibliotheksgrenze; Änderungswunsch möglich). |
| Passwort-Hashing | PBKDF2-HMAC-SHA256, 600 000 Iterationen (≈ 0,2–0,5 s je Anmeldung); `PasswordHasherPort` per `SecurityConfig.withPasswordHasher` austauschbar | Tests nutzen einen schnellen Test-Hasher (nur in Testquellen). |

**Java 17 in Java 21 (Risiko R4, bewertet: unkritisch, verifiziert):** Bibliothek (Release 17, keine Laufzeitabhängigkeiten) lädt und arbeitet unter JDK 21.0.5 im In-Memory-Modus und gegen PostgreSQL 18 über Hikari 7.1/JDBC 42.7.15. Der JDBC-Treiber und die `DataSource` stellt der Konsument (wir) bereit.

**Cookie, Sitzung, CSRF (ADR-06)**

- Sitzungs-Cookie `checkit_session` = undurchsichtiges Bibliothekstoken: `HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`, `Secure` wenn `CHECKIT_COOKIE_SECURE=true` (ab HTTPS, E7). Das Token steht nie in Antwortkörper, Adresse, Log oder `localStorage`.
- Sitzungsdauer **8 Stunden absolut** (`issueToken(Duration.ofHours(8))`), keine Verlängerung in E1. Beim Anmelden wird ein vorhandenes altes Token widerrufen (Session-Fixation).
- CSRF: **zustandsloser, gebundener Token.** Cookie `checkit_csrf` (zufällig, `HttpOnly; SameSite=Strict; Path=/`, Sitzungscookie) wird bei Bedarf von `GET /api/auth/session` gesetzt. Der Antwortkörper liefert `csrfToken = base64url(HMAC-SHA256(csrfKey, "v1|" + csrfCookie + "|" + sha256hex(sessionToken oder "")))`. Jede Änderungsanfrage (alle Methoden außer GET/HEAD/OPTIONS, inkl. Anmelden/Abmelden) muss `X-CSRF-Token` mit dem passend berechneten Wert senden (konstante Zeit verglichen), sonst `403 CSRF_INVALID`. Das Token ist an die Browser-Instanz **und** (nach Anmeldung) an die Sitzung gebunden; Anmelden/Abmelden rotieren Cookie und Token, der neue Wert steht in der Antwort. `csrfKey` = `CHECKIT_CSRF_SECRET` oder zufällig je Prozessstart (nach Neustart ist das Token ungültig ⇒ das Frontend holt es neu). Das Frontend hält das Token nur im Arbeitsspeicher.
- Zusätzlich (Defense in Depth): Ist der `Origin`-Header einer Änderungsanfrage vorhanden, muss er in `CHECKIT_ALLOWED_ORIGINS` stehen, sonst `403 CSRF_INVALID`.
- „Sitzung abgelaufen“ vs. „nie angemeldet“: Cookie vorhanden, aber `authenticate` schlägt fehl ⇒ `401 SESSION_EXPIRED` (Cookie wird gelöscht); kein Cookie ⇒ `401 NOT_AUTHENTICATED`.

### 3.7 HTTP-API-Konventionen und Fehlermodell (neue Umsetzung von „FieldError/Validierung“)

- Basis `/api`, JSON (`application/json; charset=utf-8`), Anfrage-DTOs als Java-Records mit **strikter** Deserialisierung (`FAIL_ON_UNKNOWN_PROPERTIES`), alle Antworten `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`. Zeitangaben wären ISO-8601-Strings (in E0/E1 keine).
- Ressourcen werden über fachliche Schlüssel angesprochen (`/api/users/{username}`), nie über technische IDs; die Bibliotheks-IDs verlassen den Adapter nicht.
- **Fehlerantwort** (`application/problem+json`, angelehnt an RFC 9457, ohne anzeigbare Texte):
  ```json
  { "type": "about:blank", "status": 422, "code": "VALIDATION_FAILED",
    "fieldErrors": [ { "field": "username", "code": "USERNAME_TOO_SHORT", "params": { "min": 3 } } ],
    "requestId": "9f1c0a2e" }
  ```
  `code` ist ein stabiler Großbuchstaben-Schlüssel; `fieldErrors` ist nur bei Feldfehlern vorhanden; `params` dient der Interpolation im Frontend. Das Backend sendet **keine** deutschen Texte, keine Stacktraces, kein SQL, keine IDs. Das Frontend bildet `errors.<code>` und `fieldErrors.<field>.<code>` (bzw. `fieldErrors.<code>`) auf i18n-Schlüssel ab; unbekannte Codes → allgemeine Meldung.
- **Domäne:** `FieldError(field, code, params)` (Record) und `ValidationException(List<FieldError>)` liegen in `domain`; Wertobjekte (`Username`, `Password`-Regeln) prüfen sich selbst, ein `Validation`-Sammler sammelt mehrere Feldfehler, bevor geworfen wird. Weitere Ausnahmen mit stabilem Code: `NotFoundException`, `AlreadyExistsException`, `AccessDeniedException`, `NotAuthenticatedException`, … (später `DeleteReferenceIntegrityException`). Der HTTP-Adapter ordnet Ausnahmeklassen genau einmal einem Status zu (`ExceptionMapper`), unwrapped `InvocationTargetException` (K5) und bildet unbekannte Ausnahmen auf `500 INTERNAL_ERROR` ab; die Ursache wird mit `requestId` ohne Nutzdaten geloggt.
- Statuscodes: 400 `BAD_REQUEST`, 401 (`NOT_AUTHENTICATED`, `SESSION_EXPIRED`, `LOGIN_FAILED`), 403 (`FORBIDDEN`, `CSRF_INVALID`, `PASSWORD_CHANGE_REQUIRED`), 404 (`NOT_FOUND`, `USER_NOT_FOUND`), 409 (Konflikte), 413, 415, 422 (`VALIDATION_FAILED`), 500, 503 (`SERVICE_UNAVAILABLE`, Datenbank nicht erreichbar). Der Statusendpunkt ist die einzige Ausnahme vom Problem-Format (siehe E0).

### 3.8 Konfiguration

`adapters.shared.Settings` (verwaltet): `get(key)` liest zuerst die Systemeigenschaft, dann die Umgebungsvariable; `requireAll()` prüft beim Start alle Pflichtwerte und meldet fehlende Namen gesammelt (nie Werte). Geheimnisse stehen nur in `.env` (nicht versioniert) bzw. im Container-Environment.

| Variable | Pflicht | Standard | Zweck |
|---|---|---|---|
| `CHECKIT_DB_URL` | ja | – | JDBC-URL (ohne Zugangsdaten) |
| `CHECKIT_DB_USER`, `CHECKIT_DB_PASSWORD` | ja | – | Datenbankzugang |
| `CHECKIT_DB_STARTUP_TIMEOUT_SECONDS` | nein | 60 | Wartezeit auf die Datenbank beim Start |
| `CHECKIT_HTTP_HOST`, `CHECKIT_HTTP_PORT` | nein | `0.0.0.0`, `8080` | Bindeadresse/Port des HTTP-Servers (Tests: Port 0) |
| `SECURITY_ADMIN_PASSWORD` (E1) | ja | – | Initialpasswort Seed-Administrator, ≥ 12 Zeichen (nur beim ersten Anlegen wirksam) |
| `CHECKIT_ALLOWED_ORIGINS` (E1) | nein | `http://localhost:18081,http://127.0.0.1:18081,http://localhost:5173,http://127.0.0.1:5173` | erlaubte `Origin`-Werte für Änderungen |
| `CHECKIT_COOKIE_SECURE` (E1) | nein | `false` | `Secure`-Attribut der Cookies |
| `CHECKIT_CSRF_SECRET` (E1) | nein | zufällig je Start | HMAC-Schlüssel für CSRF |

### 3.9 Logging

`slf4j-simple` (Konfiguration über `simplelogger.properties` im Jar: Level `info`, `org.eclipse.jetty` und `org.flywaydb` `warn`, `com.zaxxer.hikari` **`error`** – Hikari meldet Verbindungsfehler als WARN mit Stacktrace und Host/Port, die eigenen Logzeilen (Klassenname + `SQLState`) genügen –, Zeitstempel), `slf4j-jdk-platform-logging` leitet die `System.Logger`-Audit-Ausgabe der Bibliothek (`de.oopexpert.security.audit`: Logins, Zugriffsentscheidungen, nie Passwörter) in dieselbe Senke. Regeln: nie Passwörter, Token, JDBC-URL, Cookie- oder Header-Werte loggen; Datenbankfehler nur als Klassenname + `SQLState`; Fehlerantworten tragen eine `requestId`, die auch in der Logzeile steht. Zugriffsprotokoll ohne Query-String.

## 4. Frontend

**Stack (verifiziert, Abschnitt 8):** React 19 + TypeScript 7 (strict) + Vite 8; `react-router` 8 im **Daten-Router-Modus** (`createBrowserRouter`, `RouterProvider` aus `react-router/dom`; nötig für `useBlocker` bei „ungespeicherte Änderungen“ und für Router-Tests mit `createMemoryRouter`); `i18next` 27 + `react-i18next` 18; `i18next-browser-languagedetector` (nur Browser-Sprache, kein IP-Bezug); Tests mit Vitest 5, jsdom, Testing Library (`react`, `user-event`, `jest-dom`) und `axe-core` für automatische Zugänglichkeitsprüfungen (ohne Kontrastregel – jsdom kann keine Farben berechnen; Kontrast wird je Story manuell dokumentiert). CSS: handgeschriebenes CSS mit semantischen Tokens (Custom Properties), mobile-first, keine UI-Bibliothek (UI-Standards: Tokens statt Rohwerte, 16 px Basis, Ziele ≥ 24 px, kein horizontaler Scroll).

```
frontend/src/
  main.tsx                  Einstieg (Provider: I18nextProvider, AuthProvider, RouterProvider)
  router.tsx                Routen (siehe E0/E1-Design)
  i18n/{index.ts, resources.ts, locales/de.json}   (typisierte Schlüssel über CustomTypeOptions)
  api/{client.ts, errors.ts, types.ts, health.ts, auth.ts, users.ts, policies.ts}
  auth/{AuthProvider.tsx, guards.tsx}               (ab E1)
  components/{AppFrame, SkipLink, PageHeading, FormField, Alert, Announcer, ConfirmDialog, …}
  features/{status, auth, account, users}/…         je Seite Komponente + Test
  styles/{tokens.css, base.css}
  test/{setup.ts, render.tsx, axe.ts, fakes.ts}
```

- **i18n:** Standard- und Rückfallsprache `de`; Texte ausschließlich über Schlüssel (`t('status.title')`), Ressourcen werden gebündelt (keine Nachlade-Requests), eine Datei je Sprache (`locales/de.json`; Aufteilung in Namespaces, sobald > 300 Schlüssel). `supportedLngs` sind die vorhandenen Sprachdateien; eine zweite Sprache entsteht durch eine weitere Datei ohne Komponentenänderung (Test mit einer Testsprache `xx`, verifiziert). `document.documentElement.lang` folgt der aktiven Sprache; Dokumenttitel pro Seite über Schlüssel. Zahlen/Datum über `Intl` mit der Browser-Locale (`navigator.language`), nie feste Muster. Fehlercodes des Backends: `errors.<CODE>`, Feldfehler `fieldErrors.<FIELD_CODE>` mit Parameter-Interpolation.
- **API-Client** (`api/client.ts`): `fetch` mit `credentials:'same-origin'`, `Accept: application/json`, Zeitlimit per `AbortSignal.timeout`; hält das CSRF-Token im Arbeitsspeicher und sendet es bei allen Nicht-GET-Anfragen; liefert `ApiError { status, code, fieldErrors, requestId }`; Netzwerkfehler und nicht-JSON-Antworten (nginx-502/504) werden zu `code: 'BACKEND_UNREACHABLE'`; `SESSION_EXPIRED`/`NOT_AUTHENTICATED` melden an den `AuthProvider`; `CSRF_INVALID` holt das Token neu und meldet den Fehler an den Aufrufer (kein automatisches Wiederholen).
- **Aufruf Backend:** immer relativ `/api/...` (gleicher Ursprung). Dev: Vite-Proxy `/api → http://127.0.0.1:18080` (überschreibbar über `CHECKIT_API_TARGET`, `changeOrigin` aus, damit `Origin` unverändert bleibt). Compose: nginx `location /api/ { proxy_pass … }`. Kein CORS-Sonderweg.
- **Formulare/Zugänglichkeit** als wiederverwendbare Bausteine (UI-Standards): `FormField` (sichtbares Label, Hilfetext vor Fehler, `aria-describedby`/`aria-invalid`), Fokus auf erstes fehlerhaftes Feld, `Announcer` (polite Live-Region), `PageHeading` (genau ein `h1`, Fokus nach Seitenwechsel), `ConfirmDialog` auf Basis des nativen `<dialog>` (`showModal`; jsdom braucht ggf. einen Shim in `test/setup.ts`), Skip-Link, `useBlocker` für „Eingaben verwerfen?“.
- **Build:** `tsc --noEmit && vite build`; `engines.node` = `^22.22.2 || ^24.15.0 || >=26` (tatsächliche Mindestversion der gewählten Pakete; `AGENTS.md` nennt „≥ 22.12“ – bei Etappenende angleichen). Skripte: `dev`, `typecheck`, `test` (`vitest run`), `build`.

## 5. Teststrategie

| Ebene | Werkzeug | Inhalt |
|---|---|---|
| Unit | JUnit 6 (Jupiter) | Domäne, Anwendungsfälle mit Fakes, Fehlerabbildung, Cookie/CSRF-Logik, Wrapper-`finally` |
| Architektur | ArchUnit | Schichten, oopdi-Konventionen, Bibliotheks-Kapselung, Wurzelpackage = nur Ports |
| Verdrahtung | JUnit + oopdi | `new OOPDI<>(ApplicationRoot.class, "test")` + `validate()`; Produktionsgraph mit `"prod"` nur `validate()` (ohne Zugriff auf externe Systeme) |
| Integration (`@Tag("integration")`) | JUnit + **Testcontainers 2.0.5** (`postgres:18-alpine`) | Flyway, Statusprüfung gegen echte DB, Sicherheitsbibliothek gegen PostgreSQL, HTTP-Ende-zu-Ende (`java.net.http.HttpClient` gegen Javalin auf Port 0) |
| Frontend | Vitest + Testing Library + axe | je Seite Zustände, Formularverhalten, i18n (Testsprache), Router-Verhalten |
| End-to-End | – | In E0/E1 nicht gefordert; manuelle Demo laut Roadmap |

**Entscheidung Testcontainers statt Compose-Test-Datenbank (ADR-09):** verifiziert funktionsfähig mit Docker 29.4.1; zufällige Host-Ports (keine Kollision mit 5432/55433/3306, keine Berührung fremder Container, Aufräumen durch Ryuk), jede Testklasse bekommt eine **eigene frische Datenbank** in einem pro JVM geteilten Container (`SharedPostgres`, `CREATE DATABASE test_<zufall>`), dadurch Isolation ohne Neustartkosten (je Containerstart ≈ 5–7 s). Nachteil: Docker muss laufen. `mvn test` führt **alle** Tests aus (Voraussetzung der Stories); schnell nur Unit/Arch: `mvn test "-DexcludedGroups=integration"`. „DB ausgefallen/Selbstheilung“ wird mit einem kleinen TCP-Relay im Test (Verbindung kappen und denselben Port wieder öffnen) geprüft, nicht durch Stoppen des Containers (der Host-Port würde sich ändern).

Weitere feste Regeln: Passwort-Hash in Tests über einen schnellen Test-Hasher (`PasswordHasherPort`, nur in `src/test`); Surefire setzt Umgebungsvariablen für `Settings`; Testklassen spiegeln die Package-Struktur; jede Story liefert die in ihrem Design genannten Tests.

## 6. Docker-Compose-Layout

Projektname `checkit` (`name: checkit`), Netz und Volumes automatisch mit Präfix. Host-Ports nur an `${CHECKIT_BIND_ADDRESS:-127.0.0.1}` (für Geräte-Tests im LAN auf `0.0.0.0` stellen).

| Dienst | Image | Host-Port (Standard) | Container-Port | Healthcheck | Abhängigkeit |
|---|---|---|---|---|---|
| `db` | `postgres:18-alpine` (18.6) | 55440 (`CHECKIT_DB_PORT`) | 5432 | `pg_isready -U $POSTGRES_USER -d $POSTGRES_DB`, 5 s, 12 Versuche, `start_period` 10 s | – |
| `backend` | Build `backend/Dockerfile` (`maven:3.9-eclipse-temurin-21` → `eclipse-temurin:21-jre-alpine`) | 18080 (`CHECKIT_BACKEND_PORT`) | 8080 | `wget -qO- http://127.0.0.1:8080/api/health`, `start_period` 40 s | `db` healthy |
| `frontend` | Build `frontend/Dockerfile` (`node:24-slim` → `nginx:1.30-alpine`, läuft als Benutzer `nginx`) | 18081 (`CHECKIT_FRONTEND_PORT`) | 8080 (Nicht-Root, kein Port 80) | `wget -qO- http://127.0.0.1:8080/` | `backend` healthy |

- Volume `db-data` auf **`/var/lib/postgresql`** (PostgreSQL 18 legt Daten unter `/var/lib/postgresql/18/docker` ab; ein Mount auf den alten Pfad `/var/lib/postgresql/data` würde nicht persistieren; Image geprüft).
- Pflichtwerte ohne Standard: `${POSTGRES_PASSWORD:?…Hinweis…}`, `${SECURITY_ADMIN_PASSWORD:?…}` – Compose bricht mit der Meldung ab, wenn `.env` fehlt oder der Wert leer ist. Nicht geheime Werte haben Standardwerte.
- Der Backend-Dienst bekommt `CHECKIT_DB_URL=jdbc:postgresql://db:5432/${POSTGRES_DB}?connectTimeout=2&socketTimeout=30&ApplicationName=checkit-backend`, `restart: on-failure`, läuft als Nicht-Root-Benutzer, `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75`.
- nginx: `try_files $uri /index.html` (SPA), `location /api/ { set $up http://backend:8080; resolver 127.0.0.11 valid=10s; proxy_pass $up; … }` (Laufzeit-Namensauflösung, damit ein neu gestartetes Backend gefunden wird), `X-Forwarded-*`/`Host` durchreichen, `Origin` nicht verändern, `client_max_body_size 64k`; Sicherheitsheader am Frontend: `Content-Security-Policy: default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
- `.env.example` (nur Dummy-Werte): `CHECKIT_BIND_ADDRESS=127.0.0.1`, `CHECKIT_DB_PORT=55440`, `CHECKIT_BACKEND_PORT=18080`, `CHECKIT_FRONTEND_PORT=18081`, `POSTGRES_DB=checkit`, `POSTGRES_USER=checkit`, `POSTGRES_PASSWORD=dummy-db-passwort-aendern`, `SECURITY_ADMIN_PASSWORD=dummy-admin-passwort-aendern`, `CHECKIT_ALLOWED_ORIGINS=…`, `CHECKIT_COOKIE_SECURE=false`.
- Die gewählten Host-Ports 55440/18080/18081 waren beim Entwurf frei und vermeiden 5432, 55433, 3306 sowie 8080/8081/5175 (Demos der Bibliothek) und 5173 (Vite-Dev).

## 7. Risiken

| # | Risiko | Bewertung / Gegenmaßnahme |
|---|---|---|
| R1 | Sicherheitskontext je Anfrage | Entwurf verifiziert (Wrapper + `finally`, 400 parallele Anfragen ohne Verwechslung); in US-1.1 als Integrationstest dauerhaft absichern. Virtuelle Threads bleiben ausgeschlossen. |
| R2 | oopdi-Proxy-Regeln | **Bewertet:** durch K1–K7 weitgehend entschärft (keine Proxys im Betrieb); ArchUnit erzwingt die Regeln. Offene Grenze: interface-basierte Injektion existiert nicht → Port-Klassen im Wurzelpackage (K2). |
| R3 | Javalin + oopdi | **Bewertet:** funktioniert (Controller per Konstruktor in einer Wurzel-Bean, Routen im `create`-Block, Wrapper für Kontext). |
| R4 | Java 17-Bibliothek unter Java 21 | **Bewertet:** unkritisch (verifiziert, siehe 3.6). |
| R8 | Bibliothekslücken (Sperren, Wechsel-Flag bei `createUser`, andere Sitzungen beim Passwortwechsel) | Workarounds über öffentliche API wo möglich; sonst Neuschnitt der Story. Änderungswünsche an die Bibliothek benötigen eine ausdrückliche Anweisung des Auftraggebers (neue Version). |
| R9 | **Version „1.0.0“ ist mehrdeutig:** das lokal installierte `security:1.0.0` ist ein Build nach dem Release-Tag `security-v1.0.0` (Schema-Version 5, enthält `setAllowedAuthorities`; der Tag hat Schema-Version 4). Ein Build gegen den veröffentlichten Stand (GitHub Packages) lieferte ein anderes Artefakt; eine mit der lokalen Version angelegte Datenbank wäre für den veröffentlichten Stand „unsupported schema version 5“. | ADR-11: exakt die getesteten Jars mit Prüfsumme einchecken (Freigabe des Auftraggebers nötig) oder eine neue Bibliotheksversion veröffentlichen lassen. |
| R10 | Bibliothek lädt je Aufruf den ganzen `sec_*`-Graphen; globale Lese-/Schreibsperre im Prozess | Für E1 unkritisch; messen vor E4/E6; ggf. Änderungswunsch (Cache/gezielte Abfragen). |
| R11 | Zugriff auf Maven-Artefakte: `oopdi-core` stammt aus GitHub Packages (kein anonymer Lesezugriff); Maven prüft, dass die Repository-ID zur Herkunft passt (ohne passendes `<repository id="github">` meldet Maven „POM is missing“, verifiziert) | Gelöst durch ADR-11 (Dateirepository im Repo). |
| R12 | Toolchain-Mindestversionen: `react-router` 8 verlangt Node ≥ 22.22, `jsdom` 31 ≥ 22.22.2/24.15; `AGENTS.md` sagt ≥ 22.12. TypeScript 7 (native Implementierung) ist neu | `engines` anpassen; bei Problemen TypeScript 6.0.3 als geprüfter Rückfall (Metadaten vorhanden, nicht ausgeführt). |
| R13 | Lizenzen: Bibliotheken MIT (eigene), Javalin/HikariCP/ByteBuddy/ArchUnit Apache-2.0, Jetty EPL-2.0/Apache-2.0, PostgreSQL-JDBC BSD-2, JUnit EPL-2.0, Testcontainers MIT, React/Router/i18next/Vite/Vitest MIT, TypeScript Apache-2.0, `axe-core` MPL-2.0 (nur Test), nginx BSD-2, PostgreSQL-Lizenz. **Flyway:** Redgate-Open-Core, das Artefakt enthält `LICENSE.txt` ohne POM-Lizenzangabe; vor Release gegen die Community-Bedingungen prüfen (Alternative Liquibase, ADR-05). Passwort-Hash und Sicherheit liegen vollständig in der eigenen Bibliothek. | – |
| R14 | `AGENTS.md`-Hinweis „keine `new`-Konstruktion verwalteter Klassen“ gilt für Produktionscode; Tests konstruieren Einzelklassen selbst | In `AGENTS.md` bei Etappenende präzisieren. |

## 8. Versionen (festgelegt, verifiziert aufgelöst am 05.12.2026)

Backend: Java 21 (`release 21`), `oopdi-core` 2.1.0 (seit 2026-12-21, vorher 2.0.0; zieht `byte-buddy` 1.18.12), `security` 1.1.0 (lokaler Build, R9; seit 2026-12-06, ersetzt 1.0.0), `io.javalin:javalin` 7.3.0 (Jetty 12.1.15, Kotlin-Stdlib 2.2.20 transitiv), `jackson-databind` 2.23.0, `slf4j-api`/`slf4j-simple`/`slf4j-jdk-platform-logging` 2.0.20, `org.postgresql:postgresql` 42.7.15, `HikariCP` 7.1.0, `flyway-core`/`flyway-database-postgresql` 13.13.0. Test: `junit-jupiter` 6.1.3, `archunit-junit5` 1.5.1, `testcontainers-postgresql` und `testcontainers-junit-jupiter` 2.0.5 (2.x-Artefaktnamen, Paket `org.testcontainers.postgresql`). Maven-Plugins: compiler 3.16.0 und surefire 3.6.1 (ausgeführt), jar 3.5.1, dependency 3.11.0, enforcer 3.7.0 (nur Metadaten).

Frontend (exakte Versionen in `package.json` fixieren, `package-lock.json` versionieren): `react`/`react-dom` 19.3.1, `react-router` 8.5.3, `i18next` 27.2.11, `react-i18next` 18.0.3, `i18next-browser-languagedetector` 8.3.1, `vite` 8.4.1, `@vitejs/plugin-react` 6.3.1, `typescript` 7.0.2, `vitest` 5.1.2, `jsdom` 31.0.1, `@testing-library/react` 16.3.3, `@testing-library/dom` 10.4.2, `@testing-library/user-event` 14.6.14, `@testing-library/jest-dom` 8.0.0, `axe-core` 4.14.1, `@types/react` 19.3.3, `@types/react-dom` 19.3.0, `@types/node` 24.19.4.

Images: `postgres:18-alpine`, `maven:3.9-eclipse-temurin-21`, `eclipse-temurin:21-jre-alpine`, `node:24-slim`, `nginx:1.30-alpine` (Tags auf Docker Hub vorhanden; `postgres:18-alpine` und `node:24-slim` liegen lokal, die übrigen werden beim ersten Build geladen).

## 9. Entscheidungen (ADR-Liste)

Format: Entscheidung – Begründung – Verworfen.

- **ADR-01 Ein Backend-Modul, Schichten als Packages, ArchUnit.** Einfachster Schnitt; Regeln testbar. *Verworfen:* Maven-Mehrmodul (domain/application/adapters) – Bauaufwand ohne Mehrwert für ein Team von einem Repository.
- **ADR-02 Ports als konkrete Vertragsklassen im Wurzelpackage mit Profil `port` (K2).** Einziger Weg, Ports-and-Adapters mit oopdi-Scan (Package des angeforderten Typs) und „nur konkrete Typen injizierbar“ zu verbinden; Testdoubles per Profil. *Verworfen:* Interfaces in `application.port` (nicht auflösbar, verifiziert); Anwendungsdienste außerhalb des Containers manuell verdrahten (oopdi nur Alibi); `@InjectSet` mit Hinweistyp (Typ-Auswahl per Hand, Proxys).
- **ADR-03 oopdi nur als Verdrahtung: GLOBAL, Konstruktorinjektion, eine Wurzel-Bean (K1, K4).** Vermeidet Proxy-Ausnahmeverpackung und Scope-Fehler. *Verworfen:* REQUEST-Scope für Anfragekontext (nicht HTTP-gebunden, mit Konstruktorinjektion wirkungslos).
- **ADR-04 Javalin 7 mit Wrapper, Rollen und zentralem Fehlerabbildner.** Kontext-Bindung mit `finally` an genau einer Stelle; „sicher by default“. *Verworfen:* `before`/`after`-Handler für Bindung (laufen auch für unpassende Anfragen, schwächere Garantie); Javalin 6 (nicht mehr aktuell).
- **ADR-05 Flyway für Anwendungsschema, Bibliothek für `sec_*`, Flyway zuerst, ein Schema.** Verifiziert, kollisionsfrei, keine Doppelverantwortung. *Verworfen:* `sec_*` per Flyway-Skript nachbauen (verletzt die fail-closed-Prüfung/Versionierung der Bibliothek); Bibliothek zuerst + `baselineOnMigrate` (maskiert Fehler); getrenntes Schema/zweiter Pool; Liquibase (kein Vorteil, Wechsel jederzeit möglich).
- **ADR-06 Sitzung: undurchsichtiges Bibliothekstoken im HttpOnly-Strict-Cookie, 8 h absolut; CSRF zustandslos per HMAC, gebunden an Browser-Cookie und Sitzung.** Keine Server-Zustandsverwaltung, überlebt Anfragen auf beliebigen Threads, Neustart-sicher für Sitzungen. *Verworfen:* serverseitiger CSRF-Speicher wie in `web-admin` (Kapazitäts-/Aufräumlogik); JWT (kein Widerruf); `SameSite=Lax` (kein Nutzen für eine reine SPA); gleitende Verlängerung (Bibliothek bietet sie nicht).
- **ADR-07 Fehlermodell: Problem-JSON mit stabilen Codes und Feldfehlern, Texte nur im Frontend.** i18n von Anfang an; Bibliothekstexte (deutscher Freitext) erreichen den Client nicht. *Verworfen:* Backend liefert lokalisierte Texte (`Accept-Language`).
- **ADR-08 Frontend: Vite + React + TS, Daten-Router, react-i18next, handgeschriebenes CSS mit Tokens, Vitest/Testing Library/axe.** Passt zur Vorlage `web-admin`; ohne UI-Bibliothek volle Kontrolle über die UI-Standards. *Verworfen:* Next.js/SSR (nicht benötigt), UI-Frameworks (Standards-Konflikte, Gewicht), Redux (kein globaler Zustand außer Auth).
- **ADR-09 Testcontainers 2.0.5 mit geteiltem Container und DB je Testklasse.** Siehe Abschnitt 5. *Verworfen:* feste Compose-Test-DB (Portkonflikte, Zustand zwischen Läufen); H2 o. ä. (nicht PostgreSQL).
- **ADR-10 Compose: drei Dienste, nur Loopback-Ports, Pflichtwerte per `:?`, nginx als Same-Origin-Proxy.** Kein CORS, einfache Cookie-Regeln. *Verworfen:* Frontend aus dem Backend ausliefern (anderer Dev-Ablauf, vermischte Verantwortung); CORS.
- **ADR-11 Bibliotheken als eingechecktes Maven-Dateirepository `backend/libs-repo` (Jars + POMs + Prüfsummen + Herkunftsvermerk).** Macht Host- und Docker-Build ohne GitHub-Zugangsdaten reproduzierbar und löst R9/R11. **Freigabe durch den Auftraggeber erforderlich** (Binärdateien im Repository, ≈ 380 KB, beide MIT-lizenziert, eigene Bibliotheken). *Rückfall:* `<repository id="github">` im POM (läuft lokal offline aus `~/.m2`) und Docker-Build mit BuildKit-Secret (`settings.xml`); beides benötigt Netz/PAT und bildet R9 nicht ab.
- **ADR-12 Versionen fest gepinnt (Abschnitt 8).** Reproduzierbarkeit; Updates nur bewusst.
- **ADR-13 Logging über slf4j-simple + Plattform-Logging-Bridge.** Klein, ausreichend; Wechsel auf Logback später ohne Codeänderung. *Verworfen:* Logback jetzt (zusätzliche Konfiguration ohne Bedarf).
- **ADR-14 Start: Backend wartet bis 60 s auf die Datenbank, dann Exit 1; HTTP erst nach Migration und Sicherheitsinit.** Verhindert halb migrierten Zustand und falsche „ok“-Anzeigen. *Verworfen:* sofort starten und Migration im Hintergrund.
- **ADR-15 Anmelde- und Passwortregeln an der Anwendungsgrenze:** Name `[a-z0-9][a-z0-9._-]{2,29}`, auf Kleinbuchstaben normalisiert (Anlegen und Anmelden), `new` reserviert; Passwort 8–128 Zeichen. Die Bibliothek unterscheidet Groß-/Kleinschreibung und erlaubt alles bis 30 Zeichen – ohne Normalisierung wären „Anna“ und „anna“ zwei Konten, und die Detailadresse `/users/<name>` wäre nicht eindeutig lesbar. Die Regeln werden über `GET /api/policies` dem Frontend bereitgestellt (eine Quelle für Hilfetexte).
- **ADR-16 Adressen ohne technische IDs:** Benutzerdetail `/users/<anmeldename>`, Anlegen als **eigene Seite** `/users/new` (Aufgabe mit eigener Adresse, `useBlocker` für „Eingaben verwerfen?“); Dialoge nur für Bestätigungen.
