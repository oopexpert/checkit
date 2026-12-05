# US-0.2: Backend mit Statusabfrage (inkl. Datenbankstatus) und versionierten Migrationen

- **Status:** Done
- **Etappe:** E0 Fundament
- **Priorität:** Must
- **Abhängigkeiten:** US-0.1 (Datenbank läuft)

## Story

Als Entwickler möchte ich ein Backend, das beim Start die Datenbank per versionierter Migration auf den erwarteten Stand bringt und eine Statusabfrage mit Datenbankprüfung anbietet, damit ich sicher weiß, dass der technische Durchstich (Webserver, Dependency Injection, Datenbank) funktioniert, und spätere Stories darauf aufsetzen können.

## INVEST-Begründung

Baut nur auf der Datenbank auf; liefert ein einzeln prüfbares Ergebnis (Statusantwort, Migrationshistorie, grüner `mvn test`). Klein gehalten: eine technische Migration, ein Endpunkt. Wert: Absicherung der Risiken R2–R4 (oopdi-Regeln, Javalin+oopdi, Java 17/21).

## Scope

- IN: Webserver-Start; Statusendpunkt (anonym erreichbar) mit Gesamt-, Anwendungs- und Datenbankstatus; Datenbankprüfung mit Zeitbegrenzung; automatisches Einspielen versionierter Migrationen beim Start mit genau einer ersten technischen Migration; Aufbau der Fachlogik nach oopdi-Regeln (verwaltete Klassen, ein Konstruktor, nicht `final`, keine `new`-Konstruktion verwalteter Klassen); Schichtenstruktur `adapters`/`bootstrap` → `application` → `domain`; Beispieltests; Kompatibilitätsnachweis der Sicherheitsbibliothek unter Java 21.
- OUT: Anmeldung/Sicherheitsfunktionen (E1), Fachdaten, Docker-Image des Backends (US-0.4), weitere Migrationen, Observability über den Statusendpunkt hinaus.

## Akzeptanzkriterien

- **AC1 – Status ok:** Given Datenbank und Backend laufen, When der Statusendpunkt aufgerufen wird, Then antwortet er erfolgreich mit Gesamtstatus „ok" sowie getrennten Statuswerten für Backend und Datenbank („ok"). *(Integration)*
- **AC2 – Datenbank ausgefallen:** Given das Backend läuft, die Datenbank ist gestoppt, When der Statusendpunkt aufgerufen wird, Then antwortet er innerhalb einer begrenzten Zeit (Zeitlimit legt der Architekt fest, keine Endloswartezeit) mit einem Fehlerstatus: Backend „ok", Datenbank „nicht erreichbar", Gesamtstatus „Fehler" (nicht-erfolgreicher HTTP-Status). *(Integration)*
- **AC3 – Selbstheilung:** Given die Datenbank war ausgefallen und wird wieder gestartet, When der Statusendpunkt erneut aufgerufen wird, Then meldet er wieder „ok", ohne dass das Backend neu gestartet wurde.
- **AC4 – Keine Preisgabe interner Details:** Given ein Ausfall der Datenbank, When der Statusendpunkt antwortet, Then enthalten Antwort und Logzeile weder Zugangsdaten, Verbindungszeichenfolge noch Stacktrace in der Antwort an den Aufrufer.
- **AC5 – Anonym erreichbar:** Given kein Anmeldenachweis, When der Statusendpunkt aufgerufen wird, Then wird er beantwortet (er enthält nur Statuswerte, keine Fachdaten).
- **AC6 – Migration beim Start:** Given eine leere Datenbank, When das Backend startet, Then wird die erste versionierte Migration eingespielt und ist in der Migrationshistorie sichtbar; bei erneutem Start wird sie nicht wiederholt; das Schema wird ausschließlich über Migrationen verändert. *(Integration)*
- **AC7 – Start ohne Datenbank:** Given die Datenbank ist beim Start nicht erreichbar, When das Backend startet, Then startet es nicht in einem halb migrierten Zustand, sondern bricht mit einer verständlichen Logmeldung (ohne Zugangsdaten) ab oder wartet kontrolliert (Verhalten legt der Architekt fest, muss in US-0.4 zum Compose-Start passen).
- **AC8 – DI-Durchstich:** Given die Statusprüfung ist über Dependency Injection aufgebaut, When ein automatisierter Test die Prüfung mit einer austauschbaren Datenbankprüfung (ok/ausgefallen) ausführt, Then liefert sie je Fall das erwartete Ergebnis; die oopdi-Regeln sind durch Test oder dokumentierte Prüfung nachweisbar (Risiken R2, R3).
- **AC9 – Java-21-Kompatibilität der Sicherheitsbibliothek:** Given `security:1.0.0` (Java 17) ist als Abhängigkeit eingebunden, When `mvn test` unter JDK 21 läuft, Then belegt mindestens ein Test, dass die Bibliothek unter Java 21 geladen und grundlegend (z. B. In-Memory-Konfiguration) genutzt werden kann (Risiko R4; Umfang entscheidet der Architekt).
- **AC10 – Testbefehl:** Given der Umgebungs-Setup aus `AGENTS.md`, When `mvn test` ausgeführt wird, Then laufen alle Tests grün, mindestens je ein Test für AC1/AC2 (Status) und AC8.

## Annahmen / Notizen

- Keine UI; UX-Kriterien entfallen. Pfad und Antwortformat des Statusendpunkts legt der Architekt fest (Vorschlag: `/api/health`, JSON).
- **Für den Architekten – Koexistenz Migrationen und `sec_*`:** Die Bibliothek oopsecurity verwaltet ihr PostgreSQL-Schema (`sec_*`) selbst. Zu klären: Wer legt es an (Bibliothek beim Start oder durch Anwendungsmigration), wie vermeiden die eigenen versionierten Migrationen Konflikte, in welcher Reihenfolge wird gestartet, und wie wird dies getestet? Entscheidung in `architecture.md` festhalten (spätestens relevant für US-1.1).
- Die erste Migration ist bewusst rein technisch (z. B. Anwendungs-Metadaten); es gibt keine Fachtabellen.

## Umsetzung

Code in `backend/` (Maven, Java 21, Basis-Package `de.oopexpert.checkit`), Arbeitspakete 4.1 des Designs:

- `backend/pom.xml`, `backend/libs-repo/` (ADR-11, Jars + POMs + `.sha1` + `README.md` mit Herkunft und SHA-256).
- Port: `DatabaseProbePort` (Wurzelpackage, Profil `port`). Domäne: `DatabaseState`, `ComponentState`, `Overall`, `StatusReport`. Anwendung: `HealthService`.
- Adapter: `adapters.shared` (`Settings`, `StartupException`, `ConfigurationException`); `adapters.outbound.persistence` (`HikariDatabaseAccess`, `JdbcDatabaseProbe`, `FlywayMigrations`, `DatabaseNotReadyException`); `adapters.inbound.http` (`HttpServer`, `HealthController`, `ExceptionMapper`, `ProblemResponse`, `JsonSupport`).
- Bootstrap: `ApplicationRoot`, `Main`, `StartupFailureMessage`. Migration `V1__app_metadata.sql`, `simplelogger.properties`.
- Tests (53, davon 7 mit `@Tag("integration")`): `ArchitectureTest` (13 Regeln, zuerst angelegt), `HealthServiceTest`, `StatusReportTest`, `SettingsTest`, `ExceptionMapperTest`, `HealthControllerTest`, `ApplicationWiringTest`, `ApplicationRootStartupTest`, `StartupFailureMessageTest`, `MigrationRulesTest`, `LoggingConfigurationTest`, `SecurityLibraryCompatibilityTest`; Integration: `HealthEndpointIT`, `DatabaseSelfHealingIT`, `JdbcDatabaseProbeIT`, `FlywayMigrationsIT`, `MigrationFailureIT`. Hilfen in `src/test/.../support` (`FakeDatabaseProbe`, `SharedPostgres`, `TcpRelay`, `TestPasswordHasher`, `TestApplication`, `LogCapture`, `Http`, `TestDatabase`).

## Verifikation (2026-12-05, JDK 21.0.5, Maven 3.9.15, Docker 29.4.1, Testcontainers 2.0.5 mit `postgres:18-alpine`)

Testläufe: `mvn test` (alle, mit Docker): **53 Tests, 0 Fehler, 0 Fehlschläge, BUILD SUCCESS**; `mvn test "-DexcludedGroups=integration"`: **46 Tests, grün**. Nach den Läufen blieben keine Testcontainers-Container zurück (`docker ps -a`); fremde Container (`aitest-*`, `security-postgres-test*`) wurden nie angesprochen, ihr Status war nach allen Läufen unverändert (nur per Sichtprüfung von `docker ps -a`, keine gespeicherte Vorher/Nachher-Datei).

Manueller Rauchtest (Backend-Paket `java -cp "target\checkit-backend.jar;target\lib\*" de.oopexpert.checkit.bootstrap.Main`, Verbindung zur Compose-DB `127.0.0.1:55440`, HTTP `127.0.0.1:18080`, Zugangsdaten nur aus der lokalen `.env` per Umgebungsvariablen, nicht ausgegeben): siehe AC1/AC2/AC3/AC7. Danach `docker compose down` (ohne `-v`, Volume `checkit_db-data` bleibt) und Backend-Prozess beendet; `docker compose ps -a` leer.

| AC | Nachweis | Ergebnis |
|---|---|---|
| AC1 | `HealthEndpointIT` (volle Anwendung, Profil `prod`, Testcontainers-DB, HTTP auf Port 0): 200, Körper exakt `{"status":"ok","components":{"backend":"ok","database":"ok"}}`; ergänzend `HealthControllerTest.returns200…` (Header `Cache-Control: no-store`, `nosniff`). Rauchtest: `GET /api/health` → `200 {"status":"ok",…}` | **Erfüllt** |
| AC2 | `HealthControllerTest` (503, Körper `database: unreachable`, Backend `ok`); `JdbcDatabaseProbeIT.closedPortYieldsUnreachableWithinTheTimeLimit` (geschlossener Port → `UNREACHABLE` < 3,5 s); `DatabaseSelfHealingIT` (TCP-Relay geschlossen → 503 mit exaktem Körper, Antwortzeit < 3,5 s). Rauchtest: `docker compose stop db` → HTTP **503** nach **2073 ms**, Körper `{"status":"error","components":{"backend":"ok","database":"unreachable"}}`, `Cache-Control: no-store` | **Erfüllt** |
| AC3 | `DatabaseSelfHealingIT`: Relay wieder auf demselben Port geöffnet, ohne Neustart des Backends sofort 200/ok. Rauchtest: `docker compose start db` → nach ≤ 1 s wieder 200/ok, Backend-Prozess lief durchgehend | **Erfüllt** |
| AC4 | Antwortkörper hat nur die zwei Felder (Tests oben). Logzeilen: `DatabaseSelfHealingIT` und `JdbcDatabaseProbeIT.wrongPasswordYieldsUnreachableAndLogsNoSecrets` (falsches Passwort) prüfen per `LogCapture` (slf4j-Ausgabe) auf Passwort, JDBC-Adresse/-Präfix, `\tat `-Stacktrace und `Caused by`: keine Treffer; Log enthält nur `SQLTransientConnectionException SQLState=08001`. **Befund im Rauchtest:** Hikari loggt nach ca. 1 Minute Ausfall auf WARN (`PoolBase`) einen Stacktrace mit Host:Port (kein Passwort). Behoben durch Log-Level `error` für `com.zaxxer.hikari` in `simplelogger.properties`; abgesichert durch `LoggingConfigurationTest` (Kurzläufe können die 1-Minuten-Meldung nicht auslösen). Nach der Korrektur im zweiten Rauchtest (DB-Ausfall, Neustart, 503/200): 0 Treffer auf `jdbc:`/`password`/`\tat `/`Caused`/Host:Port im Log | **Erfüllt** |
| AC5 | Alle Aufrufe in den Tests und im Rauchtest ohne Anmeldenachweis (kein Header, kein Cookie); Körper nur Statuswerte; E0 enthält keinen Sicherheitscode | **Erfüllt** |
| AC6 | `FlywayMigrationsIT`: leere DB (keine Tabellen) → nach Start `flyway_schema_history` mit genau `V1 / app metadata / success`, `app_metadata` mit Zeile `schema.origin=checkit`; zweiter Start: weiterhin genau ein Historieneintrag, keine doppelte Zeile; Tabellen nur `app_metadata` und `flyway_schema_history`. `MigrationRulesTest`: Namensschema, eindeutige Versionen, kein Skript enthält `sec_`/`security_`/`flyway_`. `MigrationFailureIT`: scheitert die Migration (fremde Tabelle ohne Historie), bricht der Start ab (`Datenbankmigration fehlgeschlagen (FlywayException)`), HTTP-Port bleibt zu. Rauchtest: Das Backend öffnete HTTP erst nach erfolgreicher Migration gegen die Compose-DB (die Historie dort wurde nicht separat abgefragt) | **Erfüllt** |
| AC7 | Verhalten: wartet kontrolliert (alle 2 s ein Versuch, eine Logzeile je Versuch ohne URL/Zugangsdaten), nach `CHECKIT_DB_STARTUP_TIMEOUT_SECONDS` (Standard 60) Abbruch mit Meldung, HTTP startet erst nach Migration. `ApplicationRootStartupTest` (Timeout 3 s, geschlossener Port): Meldung `Start abgebrochen: Datenbank nach 3 s nicht erreichbar (…)`, Dauer 2,5–10 s, HTTP-Port nicht offen, Meldung und Log ohne Passwort/JDBC-Adresse/Stacktrace; zweiter Test: fehlende Pflichtwerte → nur Namen. Rauchtest 1 (DB gestoppt, Standard-Timeout): 16 Versuche, nach 60 s `Start abgebrochen: Datenbank nach 60 s nicht erreichbar (16 Versuche)`, Prozess beendet (der Exit-Code wurde im Rauchtest nicht erfasst; `Main` ruft `System.exit(1)`). Rauchtest 2 (Backend vor DB gestartet): 3 Wartezeilen im 2-s-Takt, kein HTTP-Listener; nach `docker compose up -d db` startete das Backend von selbst, `GET /api/health` → 200 nach ≤ 2 s. Compose-Seite (`depends_on`, `restart: on-failure`) gehört zu US-0.4 und ist hier nicht geprüft | **Erfüllt** (Compose-Anteil in US-0.4) |
| AC8 | `HealthServiceTest` (Fakes ok/ausgefallen, Ergebnis folgt dem Fake bei jedem Aufruf); `ApplicationWiringTest` (Container Profil `test`: `validate()` grün, `getInstance(FakeDatabaseProbe.class).setUp(false)` ändert das Ergebnis des Dienstes; Profil `prod`: `validate()` grün ohne externen Zugriff); `ArchitectureTest` (13 Regeln: Schichten inkl. Port-Ebene, Adapter-Isolation, Domäne reines Java, Anwendung ohne Frameworks, Javalin/JDBC/Hikari/Flyway/Sicherheitsbibliothek nur im jeweiligen Adapter, Wurzelpackage nur Ports, verwaltete Klassen nicht `final`/genau ein Konstruktor/nur `GLOBAL`, keine Feldinjektion, keine `new`-Konstruktion verwalteter Klassen mit `super()`-Ausnahme). Die Regeln wurden mit vorübergehenden Verstoß-Klassen gegengeprüft: 9 Regeln schlugen wie erwartet fehl, die Klassen wurden wieder entfernt | **Erfüllt** |
| AC9 | `SecurityLibraryCompatibilityTest`: Klassendatei von `SecurityAssembly` hat Major-Version 61 (Java 17), Testlauf unter JDK 21.0.5 (geprüft: `Runtime.version().feature() >= 21`); In-Memory-Assembly mit Test-Hasher: Anmeldung als `security_admin`, `changeOwnPassword`, erneute Anmeldung mit neuem Passwort, `getUsers()` = 1 | **Erfüllt** |
| AC10 | `mvn test` (53 Tests) und `mvn test "-DexcludedGroups=integration"` (46 Tests) grün; AC1/AC2: `HealthEndpointIT`, `HealthControllerTest`, `DatabaseSelfHealingIT`; AC8: s. o. `mvn test` läuft auch mit dem Standard-Maven-Repository (`~/.m2`): Maven meldet für `oopdi-core` nur einen INFO-Hinweis („cached from a remote repository ID that is unavailable“) und löst aus `libs-repo` auf | **Erfüllt** |

ADR-11 (Bibliotheken aus `libs-repo`): Mit frischem lokalen Repository (`-Dmaven.repo.local=…\m2-check`, kein `~/.m2`, keine `settings.xml` gelesen) löst `mvn dependency:resolve` `oopdi-core:2.0.0` und `security:1.0.0` aus `libs-repo` auf (`_remote.repositories` enthält `checkit-libs`); die übrigen Abhängigkeiten kamen von Maven Central. Ohne `.sha1`-Dateien warnte Maven („Could not validate integrity“); sie wurden ergänzt. `.gitignore` schließt Jars/`.sha1` nicht aus (`git check-ignore` ohne Treffer, `git add -n` listet sie).

Nicht prüfbar bzw. offen (ehrlich):
- Der Docker-Build des Backend-Images und der Klassenpfad-Wildcard unter Linux sind US-0.4 (hier nur belegt: der Start unter Windows mit `-cp "target\checkit-backend.jar;target\lib\*"` findet alle verwalteten Klassen, d. h. der oopdi-Scan arbeitet mit dem expandierten Wildcard).
- Exit-Code 1 beim Abbruch wurde nicht direkt gemessen (siehe AC7).
- Verhalten unter Last und die Hikari-1-Minuten-Meldung selbst (nur Konfiguration getestet) sind nicht automatisiert geprüft.

Abweichungen von `architecture.md`/`design.md`:
- Zusätzliche, in `Settings` aufgenommene Optionen `CHECKIT_HTTP_HOST` (Standard `0.0.0.0`) und `CHECKIT_HTTP_PORT` (Standard `8080`); nötig für Tests (Port 0) und den lokalen Rauchtest, Standardverhalten wie in der Architektur.
- `libs-repo` enthält zusätzlich `.sha1`-Dateien (siehe oben).
- Wiederholversuch beim Start wird ab Versuchsbeginn gemessen (Takt 2 s), nicht 2 s nach Versuchsende; ein Versuch gegen einen geschlossenen Port dauert wegen des Pool-Timeouts selbst ca. 2 s.
- Log-Level `error` für Hikari (statt `warn`, Architektur 3.9), siehe AC4.
- `Content-Type` von `/api/health` lautet auf dem Draht `application/json;charset=utf-8` (Jetty entfernt das Leerzeichen); semantisch identisch zum Vertrag `application/json; charset=utf-8`.
- Erkenntnis zu K4: `getInstance(ApplicationRoot.class)` liefert einen Proxy, der die Instanz (inkl. `@PostConstruct`, hier der Pool samt Konfigurationsprüfung) erst beim ersten Methodenaufruf (`start()`) erzeugt; Konfigurationsfehler erscheinen daher dort (als `InvocationTargetException`-Kette, von `StartupFailureMessage` entpackt). Folge: `Main` registriert den Shutdown-Hook erst nach erfolgreichem `start()` (sonst würde `stop()` im Hook die Instanziierung erneut versuchen); `TestApplication` verhält sich ebenso.
- `ApplicationRootStartupTest` und `ApplicationWiringTest` benötigen kein Docker und tragen daher nicht den Tag `integration` (laufen auch in der schnellen Variante).
- Surefire ist mit `includes` auf `*Test` und `*IT` konfiguriert (Standard würde `*IT` nicht ausführen).
- oopdi gibt beim Start ein ASCII-Banner auf stdout aus (Bibliotheksverhalten, nicht abschaltbar geprüft).

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
| 2026-12-05 | Done | Umgesetzt (Backend-Entwickler): `backend/` mit Statusendpunkt, Migration V1, `libs-repo` (ADR-11 freigegeben), ArchUnit-Test und weiteren Tests (insgesamt 53); AC1–AC10 verifiziert (siehe Verifikation, Abweichungen dort aufgeführt); Commit durch den Orchestrator |
