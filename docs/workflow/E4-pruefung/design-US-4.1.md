# Design US-4.1: Prüfprofil erstmals freigeben

Stand: 2026-12-09, Architekt. Grundlage: Story US-4.1, `versionierung-entwurf.md` (Entscheidungen des Auftraggebers gehen vor), `Transactions`, `JdbcCheckProfileRepository`, E3-Design E6/E8. Paket `de.oopexpert.checkit` (kurz `…`). Kein Code, nur Vorgaben; Abweichungen des Entwicklers mit Begründung im Bericht.

## 1. Paketschnitt, Routen, Fehler

| Schicht | Neu / geändert |
|---|---|
| Domäne `…domain` | `SchemaContent`, `ProfileContent` (Records mit verschachtelten Zeilen-Records, ohne Framework), `ContentDigest` (reine Funktion `of(SchemaContent)`, `of(ProfileContent)`), `ProfileRelease` (Record `releaseNumber`, `releasedAt` als `Instant`, `releasedBy`), `NothingToReleaseException`, `ReleaseConflictException` |
| Port (Wurzelpackage, Profil `port`) | `ProfileReleaseRepositoryPort`: `freeze(clientId, profileId, actor)` -> `ProfileRelease`; `findCurrent(clientId, profileId)` -> `Optional<ProfileRelease>`; `findCurrentNumbers(clientId)` -> `Map<Long,Integer>` (Schlüssel = Profil-Id). Lesen des Entwurfs und Schreiben der Kopie müssen **eine** Transaktion sein; deshalb **kein** getrennter Quell-Port (weicht vom Entwurf Abschnitt 4 ab). Javadoc nennt die Würfe (`NotFoundException PROFILE_NOT_FOUND`, `NothingToReleaseException`, `ReleaseConflictException`) |
| Adapter `…adapters.outbound.persistence` (Profil `prod`) | `JdbcProfileReleaseRepository` (liest Entwurf in Wertobjekte, ruft `ContentDigest`, schreibt Kopie); `Transactions.runSnapshot` neu |
| Dienst `…application` | `ProfileReleaseService` (`current(client, profileName)`, `release(client, profileName)`); `CheckProfileService.list` ergänzt `currentReleaseNumber` über `findCurrentNumbers` (zwei Abfragen, `CheckProfile` bleibt unverändert; Anzeigestand) |
| HTTP `…adapters.inbound.http` | `ProfileReleaseController` (`forManager` zuerst), Registrierung in `registerProfileRoutes`; `ExceptionMapper`: zwei neue Zweige; `CheckProfileController` Listenantwort + `currentReleaseNumber` |
| Test (`src/test`, Profil `test`) | `FakeProfileReleaseRepository` (Rekorder `calls()`, `reset()`, Aufnahme in `TestApplication.resetFakes()`; bildet die Regel "hat Version -> `NothingToRelease`" und einstellbare Würfe ab) |

Routen (Wurzel `/api/clients/{client}/profiles/{profile}`, Profilname wie bei E3 per Pfad):

| Route | Antwort |
|---|---|
| GET `/release` | 200 `{currentRelease: {releaseNumber, releasedAt, releasedBy} \| null}` (Zeitstempel wie die vorhandenen Antworten, z. B. `RecentChange`) |
| POST `/releases` | 201 `{releaseNumber, releasedAt, releasedBy}`; **kein Body, kein `Location`** (bestätigt: es gibt keine Adresse einer Version); CSRF wie jede Mutation |
| GET `/profiles` | je Eintrag `currentReleaseNumber` (Zahl oder `null`) |

Fehler: 401/403/404 `CLIENT_NOT_FOUND` zentral (Recht vor Suche); 404 `PROFILE_NOT_FOUND` (vorhanden); **409 `NOTHING_TO_RELEASE`**, **409 `RELEASE_CONFLICT`** (neu); alles Übrige 500 `INTERNAL_ERROR` ohne Wirkung. Der Dienst löst den Profilnamen per `CheckProfileRepositoryPort.findByNameKey` in die Id auf (wie `delete`) und ruft dann den Port mit der Id (Umbenennen berührt die Version nicht, AC5).

## 2. Transaktion der Freigabe (`freeze`)

`Transactions.runSnapshot`: Kopie von `runReadOnly`, aber **schreibend**: `REPEATABLE READ`, `setAutoCommit(false)`, im `finally` Isolation auf `READ_COMMITTED` zurück (Pool!), Fehlerpfad wie `run`. Reihenfolge (jede Anweisung als package-private statische Methode, einzeln aufrufbar und einzeln mit fremdem Mandanten prüfbar, E2-Lehre 2):

| # | Anweisung | Mandantenfilter | Ergebnis |
|---|---|---|---|
| 1 | `lockProfile` (bestehend, `SELECT … FOR UPDATE OF p`, unverändert wiederverwendet) **als erste Anweisung** | `s.client_id=? AND p.id=?` | 0 Zeilen: `PROFILE_NOT_FOUND` |
| 2 | `SELECT max(release_number) FROM profile_release r JOIN check_schema s … WHERE s.client_id=? AND r.origin_profile_id=?` | ja | vorhanden: `NothingToReleaseException` (**einzige Stelle** der Übergangsregel AC9; US-4.2 ersetzt sie durch den Digest-Vergleich) |
| 3 | Entwurf Schema lesen (5 SELECT: Kategorie, Prüfmerkmaltyp, Zuordnung, Prüfobjekt, Prüfmerkmal) + Schema-Id | `JOIN check_schema s … s.client_id=?` | `SchemaContent` |
| 4 | Entwurf Profil lesen (2 SELECT: Qualitätsmerkmaltyp, Qualitätsmerkmal) | `client_id=? AND check_profile_id=?` | `ProfileContent` |
| 5 | `ContentDigest` beider Teile (Java) | – | zwei Hex-Strings |
| 6 | `SELECT id FROM schema_release … WHERE check_schema_id=? AND content_digest=?` (mandantengefiltert); fehlt er: `INSERT schema_release … SELECT … FROM check_schema WHERE client_id=? AND id=?` + 5 Kopieranweisungen | ja, je Anweisung | Id des Schema-Stands (Wiederverwendung bei gleichem Digest schon hier; fachliches Kriterium und T3-Beleg erst US-4.2) |
| 7 | `INSERT profile_release … SELECT … FROM check_schema WHERE client_id=? AND id=?` mit `release_number = max+1` (hier 1), `RETURNING` Nummer und `released_at` | ja | `ProfileRelease` |
| 8 | Kopie Qualitätsmerkmaltypen, dann Qualitätsmerkmale | ja (über `profile_release` -> `check_schema`) | – |

- **Kopie aus den Wertobjekten, nicht per `INSERT … SELECT` aus dem Entwurf:** Digest und Kopie laufen so über dieselben Werte (Risiko R1). Kinder verweisen per `SELECT … FROM release_<eltern> WHERE schema_release_id=? AND origin_id=?` auf den Elternzeilen-Id (kein `RETURNING` nötig, `addBatch` möglich); jede Kopieranweisung ist über `schema_release`/`profile_release` -> `check_schema` auf den Mandanten gefiltert (AC10: wirkungslos bei fremdem Mandanten).
- **Snapshot und Sperre:** Der Snapshot entsteht mit Anweisung 1; die Sperre gehört deshalb **davor** zu allen Lesezugriffen, und alles Gelesene ist ein Stand. Parallele Änderungen am Schema oder Profil gehören zur nächsten Version (AC7). `FOR UPDATE` auf der Profilzeile blockiert gleichzeitiges Setzen einer Zelle oder Anlegen eines Qualitätsmerkmaltyps (FK-Sperre `FOR KEY SHARE`) nur für die Dauer der Freigabe (kurz, Datenmenge klein).
- **Fehlerabbildung** (im Adapter nach Rollback, kein Retry, fail-closed): SQLState `23505` und `40001` -> `ReleaseConflictException` -> 409 `RELEASE_CONFLICT`.
- **Zwei Erstfreigaben:** B wartet an Anweisung 1 auf A; nach dem Commit von A sieht B (Snapshot) noch keine Version, rechnet Nummer 1 und scheitert an `uq_profile_release_number` mit `23505` -> `RELEASE_CONFLICT` (AC8). Eine spätere Anfrage sieht Anweisung 2 und endet mit `NOTHING_TO_RELEASE` (AC9). Gleichzeitige Erstfreigabe zweier Profile mit demselben neuen Schema-Stand: der zweite scheitert an `uq_schema_release_digest` (`23505`/`40001`) -> `RELEASE_CONFLICT`; erneutes Freigeben verwendet den Stand wieder (hinzunehmen, selten).
- **Wettlauf "Freigabe gegen Profil löschen"** (`deleteWithQualityData` sperrt dieselbe Zeile als erste Anweisung, E8): Löschen zuerst: die Freigabe wartet, bekommt nach dessen Commit `40001` (Zeile gelöscht, `REPEATABLE READ`) -> 409 `RELEASE_CONFLICT`, die Oberfläche lädt neu und zeigt 404 (Text des Konflikts bitte neutral, siehe Abschnitt 6). Freigabe zuerst: das Löschen wartet, danach löscht es das Profil; die Version bleibt, **bis US-4.3** ihre Versionen im Löschen mitentfernt (`DELETE` nach der Sperre sieht die committeten Versionen, READ COMMITTED). **US-4.1 baut die Sperre mit; die Version ohne Entwurfsprofil entsteht nie unbemerkt, sondern nur als dokumentierte Übergangslage.**
- Gleichzeitiges **Umbenennen** (UPDATE derselben Zeile) während der Freigabe: ebenfalls `40001` -> 409, harmlos.

## 3. Wertobjekte und Digest (Domäne)

- `SchemaContent`: Kategorien (Id, Name), Prüfmerkmaltypen (Id, Name, Einheit oder null), Zuordnungen (Id, Kategorie-Id, Typ-Id, Gewichtung), Prüfobjekte (Id, Kategorie-Id, Name), Prüfmerkmale/Haken (Id, Prüfobjekt-Id, Zuordnungs-Id, Maximalwert `BigDecimal` oder null). `ProfileContent`: Qualitätsmerkmaltypen (Id, Name), Qualitätsmerkmale (Id, Typ-Id, Zuordnungs-Id). Ids sind die Entwurfs-Ids und werden als `origin_id` gespeichert (nie in der API).
- **Nicht enthalten:** `name_key` (abgeleitet), `created_*`, `updated_*`, `version`, `check_schema_id`, Name des Prüfprofils (Umbenennen ist keine Inhaltsänderung; `profile_release.name` bleibt als Momentaufnahme, nicht im Digest; **offen für US-4.2**: soll Umbenennen "Prüfprofil geändert" melden?).
- **Kanonische Textform** (UTF-8): erste Zeile Formatversion `v1`; Abschnitte in fester Reihenfolge (Kategorien, Typen, Zuordnungen, Prüfobjekte, Prüfmerkmale; bzw. QM-Typen, QM), Zeilen je Abschnitt aufsteigend nach Id, Felder in fester Reihenfolge, Texte längenpräfigiert (`<Länge>:<Text>`, damit Trenner im Namen nichts verschieben), null als eigenes Zeichen (nicht leerer Text), Maximalwert als `stripTrailingZeros().toPlainString()` (2.50 und 2.5 gleich, E3 US-3.11). Digest = SHA-256, 64 Hexzeichen klein. **Profil-Digest umfasst nur den Profilteil** (weicht vom Entwurf ab, der Schema-Digest einschloss): so bleiben `schemaChanged` (gegen `schema_release.content_digest`) und `profileChanged` (gegen `profile_release.content_digest`) in US-4.2 getrennt ohne weitere Spalte.
- **Warum der Digest schon in US-4.1 gespeichert wird:** `schema_release` ist per `UNIQUE (check_schema_id, content_digest)` eindeutig und wird bei gleichem Stand wiederverwendet; beide Spalten nachträglich zu ergänzen wäre eine Migration mehr. US-4.2 braucht danach keine Migration.

## 4. Migrationen (nur neue Tabellen; V6 bis V14 unverändert)

`id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY` wie V6; alle FK `ON DELETE RESTRICT`; Kopien tragen **keine** Stempel/`version`.

```
-- V15__schema_release.sql
schema_release(id, check_schema_id NOT NULL REFERENCES check_schema(id) RESTRICT,
  content_digest char(64) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), created_by varchar(30) NOT NULL,
  UNIQUE uq_schema_release_digest (check_schema_id, content_digest), UNIQUE uq_schema_release_id_schema (id, check_schema_id))
release_category(id, schema_release_id NOT NULL REFERENCES schema_release(id), origin_id bigint NOT NULL, name varchar(100) NOT NULL,
  UNIQUE (schema_release_id, origin_id), UNIQUE (id, schema_release_id))
release_check_element_type(…, name varchar(100) NOT NULL, unit varchar(20) NULL, gleiche UNIQUE)
release_categorized_check_element_type(…, category_id, check_element_type_id, importance smallint NOT NULL,
  FK (category_id, schema_release_id) -> release_category(id, schema_release_id), FK (check_element_type_id, schema_release_id) -> release_check_element_type(…), gleiche UNIQUE)
release_unit_under_test(…, category_id, name varchar(100), FK (category_id, schema_release_id) -> release_category, gleiche UNIQUE)
release_check_element(…, unit_under_test_id, categorized_check_element_type_id, max_value numeric NULL,
  FK (unit_under_test_id, schema_release_id) -> release_unit_under_test, FK (categorized_check_element_type_id, schema_release_id) -> release_categorized_check_element_type, UNIQUE (schema_release_id, origin_id))
Index je FK-Spalte (ix_release_*), wie V9/V13.
-- V16__profile_release.sql
profile_release(id, check_schema_id NOT NULL, schema_release_id NOT NULL, origin_profile_id bigint NOT NULL /* OHNE FK */,
  release_number integer NOT NULL CHECK (release_number >= 1), name varchar(100) NOT NULL, content_digest char(64) NOT NULL,
  released_at timestamptz NOT NULL DEFAULT now(), released_by varchar(30) NOT NULL,
  UNIQUE uq_profile_release_number (origin_profile_id, release_number), UNIQUE (id, schema_release_id),
  FK (schema_release_id, check_schema_id) -> schema_release(id, check_schema_id) RESTRICT)
release_quality_element_type(id, profile_release_id NOT NULL REFERENCES profile_release(id), origin_id, name varchar(100), UNIQUE (profile_release_id, origin_id), UNIQUE (id, profile_release_id))
release_quality_element(id, profile_release_id, schema_release_id, origin_id, quality_element_type_id, categorized_check_element_type_id,
  FK (profile_release_id, schema_release_id) -> profile_release(id, schema_release_id), FK (quality_element_type_id, profile_release_id) -> release_quality_element_type,
  FK (categorized_check_element_type_id, schema_release_id) -> release_categorized_check_element_type, UNIQUE (profile_release_id, origin_id))
```

`origin_id`/`origin_profile_id` ohne FK (Entwurf bleibt frei löschbar, keine neue Blockade, AC6). Die einzige Berührung mit dem Entwurf ist `check_schema` per RESTRICT: **"Mandant löschen" scheitert nach einer Freigabe (409 ohne Zähler) bis US-4.3**. Bewusst weggelassen: CHECK-Kopien von `importance`/`max_value`/Einheit (Inhalt stammt aus dem geprüften Entwurf im selben Snapshot) und die `category_id`-Doppelung von V10. `MigrationRulesTest`: Dateiliste um V15/V16 erweitern (E3-Befund B4: vollständige Liste); die Regeln "nur neue Tabellen, kein ALTER/UPDATE auf V6 bis V14" gelten; der Entwickler prüft Namens-/Constraintregeln des Tests an den neuen Dateien. `FlywayMigrationsIT` bleibt (einmal gezielt, keine neue Methode); Startup-Tests starten keine Migration (AGENTS), kein Grund für `startup` allein aus den SQL-Dateien.

## 5. Arbeitspakete (je höchstens ca. 25 Minuten, Docker nur wo genannt)

| Paket | Inhalt / Dateien | Tests | Reihenfolge |
|---|---|---|---|
| **B1** Migrationen + Domäne | `V15`, `V16`, `MigrationRulesTest`; `SchemaContent`, `ProfileContent`, `ContentDigest`, `ProfileRelease`, zwei Exceptions | T1 `SchemaContentTest`/`ProfileContentTest.coverAllDraftFields` (jedes Feld ändert den Digest, Reihenfolge-Unabhängigkeit, `2.50`=`2.5`, null≠leer, 64 Hexzeichen), `ContentDigestTest`; `MigrationRulesTest`, `FlywayMigrationsIT` gezielt | 1 |
| **B2** Port + Adapter + IT | `ProfileReleaseRepositoryPort`, `JdbcProfileReleaseRepository` (Anweisungen 2 bis 8 einzeln aufrufbar), `Transactions.runSnapshot`, `ProfileReleaseRepositoryIT` | T3 siehe unten; Javadoc der IT nennt das Risiko | 2 (nach B1) |
| **B3** Fake + Dienst + HTTP | `FakeProfileReleaseRepository`, `TestApplication.resetFakes`, `ProfileReleaseService`, `CheckProfileService.list`, `ProfileReleaseController`, `ExceptionMapper`, `HttpServer.registerProfileRoutes`, `CheckProfileController` | T1 `ProfileReleaseServiceTest` (Recht vor Suche per Rekorder, `PROFILE_NOT_FOUND` vor Schreiben, Umbenennen, `NOTHING_TO_RELEASE`, Konflikt-Abbildung, Würfe ohne Wirkung); T2 `ProfileReleaseHttpSliceTest`, `CheckProfileHttpSliceTest.listShowsCurrentReleaseNumberOrNull`, `RouteInventoryTest`; `startup` **einmal gezielt** (neue verwaltete Klassen Port, Jdbc-Adapter, Fake, Service, Controller im Diff), Server-Tests höchstens zwei Läufe | 3 (nach B2; B2 und B3 nicht parallel wegen `target`) |
| **Review** | Pflicht, eine Runde: Diff, Mandantenfilter je Anweisung, Rollback-Pfad, Isolation im `finally`, Tests, die nie rot werden | – | nach B3 |
| **F** Frontend | `profileReleases.ts` (API, exakte Codes `RELEASE_CONFLICT`, `NOTHING_TO_RELEASE`, `PROFILE_NOT_FOUND`), `ProfileReleaseSection` (Status, Dialog, Statusbereich), Einbau in Detailseite, Liste, `de.json` `releases.*`, Sandbox-Fake und Szenarien, Rauchtest-Abschnitt "US-4.1" | siehe Story-Tabelle; erst nach Backend-Vertrag per Slice-Test | 4 |

Konfliktstellen (Datei nie parallel): Migrationsliste/`MigrationRulesTest` (B1), `HttpServer`, `ExceptionMapper`, `RouteInventoryTest`, `TestApplication` (B3), `router.tsx`, `de.json`, `sandbox/registry.tsx`, `smoke.mjs`, `INDEX.md` (F).

**`ProfileReleaseRepositoryIT` (höchstens drei Methoden, je unter 15 s, eine Datenbank, eindeutige Daten je Test):**
1. `releaseCopiesDraftCompletelyAndStaysImmutable`: Entwurf mit jeder Art (Dezimal- und `NULL`-Maximalwert, Einheit, Gewichtung, Haken, QM-Typ, QM); Kopie gleich Entwurf (alle 7 plus 2 Tabellen, Zeilenzahl und Werte); Rollback: nach absichtlich verletzter späterer Kopieranweisung (z. B. einzeln aufgerufene Methode mit fremder Schema-Release-Id) bleibt keine Zeile; Entwurf ändern und löschen, Version unverändert; zweites Profil mit gleichem Stand: `schema_release` bleibt eine Zeile (Beleg der Wiederverwendung, Fachkriterium erst US-4.2).
2. `releaseReadsAndWritesAreClientScoped`: Anweisungen 1 bis 8 einzeln mit fremdem Mandanten und aktuellen Ids: leer bzw. 0 Zeilen.
3. `concurrentReleasesAreSerialized`: (i) zwei Verbindungen geben dasselbe Profil frei: genau Version 1, der andere `ReleaseConflictException`; (ii) eine Verbindung hält `lockProfile` und löscht das Profil, die Freigabe startet (warten, bis sie blockiert, z. B. `pg_stat_activity`), Commit des Löschens: `ReleaseConflictException`, `profile_release` leer (Beleg der Sperre; ohne Sperre entstünde eine Version zu einem gelöschten Profil).

Gegenproben (Kontingent zwei, an der erwarteten Assertion rot, Meldung lesen): (a) Kopie einer Tabelle weglassen -> Methode 1 "Kopie gleich Entwurf"; (b) Mandantenfilter in einer Leseanweisung entfernen -> Methode 2. Eine dritte (Sperre entfernen -> Methode 3 Teil ii) gibt es nur, wenn der Orchestrator das Kontingent erhöht; sonst ist die Sperre durch Test belegt, aber ohne Gegenprobe (im Bericht nennen).

## 6. Antworten auf die Fragen, Risiken, offene Punkte

- **Vergleich schon in US-4.1? Nein.** Der Vergleich braucht die Lesepfade des Entwurfs im GET (Status), den `changeToken`/`DRAFT_CHANGED`-Schutz und die Zustände "geändert/unverändert" in der Oberfläche: das ist der Kern von US-4.2, nicht ein Zusatz bei gleichem Aufwand; US-4.1 ist bereits groß (Review Pflicht). Nichts wird weggeworfen: Digest, Spalten und `uq_schema_release_digest` stehen; US-4.2 ersetzt nur Anweisung 2. AC9 bleibt als vorläufig.
- **`Location` entfällt: ja** (keine Adresse einer Version, V-E4-8).
- **Wettlauf Freigabe/Profil löschen:** Sperre in der Freigabe (Abschnitt 2), Beleg in IT Methode 3 (ii); das Aufräumen der Versionen im Löschen und das Kriterium liegen in US-4.3.
- **R-A (Übergangslage):** bis US-4.3 bleiben Versionen nach "Profil löschen" zurück und "Mandant löschen" scheitert nach einer Freigabe; US-4.1 bis 4.3 ohne Demo-Zwischenstand (Story). Nicht beheben.
- **R-B:** Die Kopie läuft im Snapshot über wenige hundert Zeilen; Messung zum Etappenende (E3 R5). **R-C:** Pool-Verbindung behält `REPEATABLE READ`, wenn das Zurücksetzen fehlt: Rücksetzen im `finally` ist Pflicht und wird im Review geprüft.
- **Offen, fachlich (PO):** (1) Meldung bei `RELEASE_CONFLICT` nach gleichzeitigem Löschen oder Umbenennen ("wurde gerade freigegeben" wäre dann irreführend; neutraler Text oder Ausnahme?); (2) leere Freigabe erlaubt (Annahme der Story); (3) Namensänderung als "Prüfprofil geändert" in US-4.2.
- **Glossar:** Eintrag "Version"/"Entwurf" im Masterplan ist PO-Sache (Story).
