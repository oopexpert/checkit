# E3 Design (Architekt): Prüfprofile, Qualitätsmerkmaltypen, Qualitätsmerkmale, notwendige Bewertungen

Stand: 2026-12-08. Grundlage: `altsystem-profil-modell.md` (alle Empfehlungen F-E3-1 bis F-E3-13 sind Auftraggeberentscheidung), E2-Designs (`design.md`, `design-loeschen-blockade.md`, `design-loeschen-kaskade.md`, `design-mandant-loeschen.md`), Migrationen V4 bis V10 und der Code (alle Belege am Code geprüft). Story-Schnitt: US-3.1 Profil anlegen/auflisten (gross), 3.2 Profil umbenennen (klein), 3.3 QM-Typen (gross, Detailseite), 3.4 QM-Typ umbenennen (klein), 3.5 Qualitätsmerkmale/Matrix (gross), 3.6 Löschblockaden erweitern (mittel), 3.7 Vorschau (gross), 3.8 QM-Typ löschen (klein), 3.9 Profil löschen (mittel), 3.10 Rauchtest/Demo. Keine neue Rechte, keine Bibliotheksänderung: alle Routen `SESSION_REQUIRED` mit `contexts.forManager(client)` als erster Anweisung (Manager; Prüfer und Administrator 403, fremder Mandant 404, wie E2).

## 0. Befunde am Code (maßgeblich für E9)

| Nr. | Befund | Beleg |
|---|---|---|
| B1 | `ON DELETE RESTRICT` meldet beim DELETE `23001`, `Transactions.removalFailure` bildet `23001` und `23503` auf `ReferenceRestrictedException` ab | `Transactions.java:39-44`, `design-loeschen-blockade.md` Kopf |
| B2 | **Die Annahme "E2-Löschvorgänge scheitern nach der QM-Migration mit 500" stimmt nicht.** Mit der neuen FK `quality_element` -> `categorized_check_element_type` ergibt Zuordnung entfernen (`JdbcCategoryTypeRepository.delete`) und Kategorie löschen (`deleteAssignments`, Schritt 2 der Transaktion) `23001` -> `ReferenceRestrictedException` -> `ReferenceConflicts.deleteOrConflict`: Namensabfrage nennt nur Prüfobjekte, ist leer, ein Wiederholversuch, dann **409 `CATEGORY_TYPE_IN_USE`/`CATEGORY_IN_USE` mit `references: []`, `total: 0`**. Fail-closed, nichts gelöscht, aber der Dialog sagt "Betroffene Prüfobjekte (0)" | `ReferenceConflicts.java:21-31`, `JdbcCategoryRepository.java:97-108`, `de.json:318-344` |
| B3 | Mandant löschen: ein Profil (ab V11) verletzt `DELETE check_schema` mit `23001`; `JdbcClientRepository.deleteWithSchema` fängt es als `ClientNotEmptyException` mit Neuzählung: **409 `CLIENT_NOT_EMPTY` mit allen Zählern 0** (Text `clients.delete.inUse.introUnknown`, vorhanden). Auch hier kein 500 | `JdbcClientRepository.java:192-197`, `de.json:214` |
| B4 | `MigrationRulesTest` vergleicht die **vollständige** Dateiliste; jede Migrationsstory ergänzt dort ihre Datei | `MigrationRulesTest` (`migrationFileNames`) |
| B5 | `HttpServer` bekommt jeden Controller per Konstruktor (bereits 20 Parameter) und registriert Routen im `configure`-Block; der 404-Handler unterscheidet nur Pfade bestehender Bereiche, unbekannte Pfade fallen auf generisches `NOT_FOUND` | `HttpServer.java:47-55, 191-218` |
| B6 | `JdbcRecentChangesRepository` führt nur Kategorien, Prüfmerkmaltypen, Prüfobjekte; Profile erscheinen nicht in "Zuletzt bearbeitet" (nicht im E3-Schnitt, Backlog, R9) | `JdbcRecentChangesRepository.java:15-28` |

## E1 Migrationen (Reservierung nach `design.md` E2 Abschnitt 1, Regel 1)

| Story | Datei | Inhalt |
|---|---|---|
| 3.1 | `V11__check_profile.sql` | `check_profile` |
| 3.3 | `V12__quality_element_type.sql` | `quality_element_type` |
| 3.5 | `V13__quality_element.sql` | `quality_element` und `ALTER TABLE categorized_check_element_type ADD CONSTRAINT uq_cct_id_schema UNIQUE (id, check_schema_id)` (Ziel für die zusammengesetzte FK; additiv, ändert keine angewendete Migration) |
| übrige | keine | `V14` bis `V19` bleiben Reserve (E4 braucht `check`, `rating`) |

Jede Migrationsstory liefert die Datei, die Ergänzung in `MigrationRulesTest` und den IT-Test gemeinsam. Nur Kleinbuchstaben, kein Text `sec_`/`security_`/`flyway_`.

## E2 Fachmodell (Flyway-Tabellen)

Gemeinsam wie V6 bis V10: `id bigint GENERATED ALWAYS AS IDENTITY` (nie in API/Oberfläche), `check_schema_id bigint NOT NULL` (Mandantenbindung über `check_schema.client_id`, ein Schema je Mandant bis E6), `created_at/updated_at timestamptz NOT NULL DEFAULT now()`, `created_by/updated_by varchar(30) NOT NULL` (Text, kein FK), `version bigint NOT NULL DEFAULT 0`, Namen `name varchar(100)` und `name_key varchar(200)` (Anwendung bildet `name_key`, Index fängt nur den Wettlauf). Alle FKs `ON DELETE RESTRICT`, jede FK-Spalte indiziert.

| Tabelle | Fachliche Spalten | Constraints |
|---|---|---|
| `check_profile` | `check_schema_id`, `name`, `name_key` | FK `check_schema(id)`; `uq_check_profile_schema_name UNIQUE (check_schema_id, name_key)` (F-E3-2); `uq_check_profile_id_schema UNIQUE (id, check_schema_id)` |
| `quality_element_type` | `check_schema_id`, `check_profile_id`, `name`, `name_key` | `fk_quality_element_type_profile_schema FOREIGN KEY (check_profile_id, check_schema_id) REFERENCES check_profile (id, check_schema_id)` (Typ liegt im Schema seines Profils); `uq_quality_element_type_profile_name UNIQUE (check_profile_id, name_key)` (F-E3-1); `uq_quality_element_type_id_profile UNIQUE (id, check_profile_id)` |
| `quality_element` | `check_schema_id`, `check_profile_id`, `quality_element_type_id`, `categorized_check_element_type_id`, `created_at`, `created_by` | `uq_quality_element_cell UNIQUE (check_profile_id, quality_element_type_id, categorized_check_element_type_id)`; drei zusammengesetzte FKs unten; **keine** Spalten `updated_*`/`version` (Qualitätsmerkmal hat keine änderbaren Felder, Recherche 1.2; eine spätere Änderung käme per neuer Migration) und **keine** Kategoriespalte (L5, Kategorie per Join über die Zuordnung); `qmk_critical` entfällt (F-E3-10) |

```sql
-- V13 (Kern): L1 der Recherche, "ein Qualitätsmerkmal liegt in EINEM Schema"
ALTER TABLE categorized_check_element_type ADD CONSTRAINT uq_cct_id_schema UNIQUE (id, check_schema_id);
CREATE TABLE quality_element ( ... ,
  CONSTRAINT fk_quality_element_profile_schema FOREIGN KEY (check_profile_id, check_schema_id)
    REFERENCES check_profile (id, check_schema_id) ON DELETE RESTRICT,
  CONSTRAINT fk_quality_element_type_profile FOREIGN KEY (quality_element_type_id, check_profile_id)
    REFERENCES quality_element_type (id, check_profile_id) ON DELETE RESTRICT,
  CONSTRAINT fk_quality_element_cct_schema FOREIGN KEY (categorized_check_element_type_id, check_schema_id)
    REFERENCES categorized_check_element_type (id, check_schema_id) ON DELETE RESTRICT);
```

Warum das L1 erzwingt: Profil und Zuordnung tragen dasselbe `check_schema_id` wie die Zeile; der QM-Typ trägt dasselbe Profil wie die Zeile, und sein Profil liegt (V12) im selben Schema. Ein Qualitätsmerkmal mit Zuordnung oder Typ eines anderen Schemas oder Profils kann nicht eingefügt werden (`23503`, Constraint-Name unterscheidet die Ursache).

**SQLSTATE:** INSERT/UPDATE verletzt FK `23503` (Zuordnung nach Constraint-Name wie `JdbcCategoryTypeRepository.mapConstraintFailure`), Unique `23505` (Name vergeben bzw. Zelle schon gesetzt), DELETE verletzt RESTRICT **`23001`** (beide als Blockade behandeln). Mandantenfilter steht in **jedem** SELECT/UPDATE/DELETE über `JOIN check_schema s ... WHERE s.client_id = ?` bzw. im `INSERT ... SELECT ... FROM check_schema WHERE client_id = ?` (E2-Lehre "Schutz ohne Test": je Anweisung ein Test mit fremdem Mandanten und der **aktuellen** Id, siehe E12).

## E3 Domäne und Namen

- Klassen (Glossar): `CheckProfile` (Code durchgängig `CheckProfile*`, nie nacktes `Profile`: oopdi kennt "Profile" `port/prod/test`, R3), `QualityElementType`, `QualityElement`; Namensobjekte `CheckProfileName` (reserviert `new`, Route `/profiles/new`) und `QualityElementTypeName` nach dem Muster `CategoryName` (`SchemaNameRules.validate/lookupKey`, 1 bis 100 Zeichen, getrimmt, NFC, kein `/`, `\`, Steuerzeichen; Feldcodes `NAME_REQUIRED`, `NAME_TOO_LONG(max)`, `NAME_INVALID`, `NAME_RESERVED`). Kein neues allgemeines `NameKey`: das Muster "ein Namensrecord je Entität" bleibt (ArchUnit-neutral, Reservierungen unterscheiden sich).
- Ausnahmen: `CheckProfileAlreadyExistsException` und `QualityElementTypeAlreadyExistsException extends FieldConflictException` (Feldfehler `name`/`NAME_TAKEN`); `QualityElementAlreadyExistsException extends AlreadyExistsException` (ohne Feldfehler, Zelle statt Name).
- Wertobjekte der Matrix und Vorschau (nur Namen, keine Ids im Schnitt Anwendung/Domäne außer `CheckProfile.id()` und dem Mandanten): siehe E7.

## E4 API (alle `SESSION_REQUIRED`, Manager des Mandanten; JSON ohne Ids; Fehler `{type,status,code,requestId}` + `fieldErrors`)

Wurzel `/api/clients/{client}/profiles`; Segmente URL-kodierte Namen (`{profile}`, `{qualityElementType}`, `{category}`, `{checkElementType}`). Konstanten `CheckProfileController.PATH` usw.

| Route | Methode, Erfolg | Body / Antwort |
|---|---|---|
| `/profiles` | GET 200 | `{client:{name}, profiles:[{name,version}]}` deutsch sortiert (`GermanOrder`) |
| `/profiles` | POST 201 + `Location` | `{name}` -> `{name,version}`; 422 Namensfehler; 409 `PROFILE_ALREADY_EXISTS` (`fieldErrors name/NAME_TAKEN`) |
| `/profiles/{profile}` | GET 200 | `{name, version, client:{name}}` (Hinweis "Prüfschema von {client}", F-E3-3; kein Schema-Feld) |
| `/profiles/{profile}` | PUT 200 | `{name, version}`; `VERSION_CONFLICT`, gleiche Schreibweise = unverändert (wie `CategoryService.rename`) |
| `/profiles/{profile}` | DELETE 204 | ohne Body (E8); in E3 nie blockiert |
| `/profiles/{profile}/quality-element-types` | GET 200 / POST 201 | `{profile:{name}, qualityElementTypes:[{name,version}]}` / `{name}` -> `{name,version}` |
| `.../quality-element-types/{qualityElementType}` | GET 200 / PUT 200 / DELETE 204 | `{name,version}` / `{name,version}` / 409 `QUALITY_ELEMENT_TYPE_IN_USE` (E9) |
| `/profiles/{profile}/quality-elements` | GET 200 | **ganze Matrix** (alle Kategorien): `{profile:{name}, qualityElementTypes:["geruchsfrei","sichtbar sauber"], categories:[{name, rows:[{checkElementType, unit, selected:["geruchsfrei"]}]}]}`; Kategorien/Zeilen/Typen deutsch sortiert, Kategorie ohne Zuordnung mit leeren `rows` |
| `/profiles/{profile}/quality-elements` | POST 201 | `{category, checkElementType, qualityElementType}` -> dieselben drei Namen; Setzen einer Zelle |
| `/profiles/{profile}/quality-elements/{category}/{checkElementType}/{qualityElementType}` | DELETE 204 | Entfernen einer Zelle |
| `/profiles/{profile}/required-ratings` | GET 200 | siehe E7 |

Entscheidungen: (a) Matrix **ganz** statt je Kategorie lesen: ein Lesevorgang, dasselbe Dokument nach 409/404 (Neuladen), kein Zustand im Server (L10); Auswahl der angezeigten Kategorie ist Frontend (E11). (b) Zelle setzen ist **POST** (kein PUT), weil Doppelsetzen ein Konflikt sein soll (F-E3-11); Namen im Body wie bei `assign` der Zuordnung, Entfernen mit Namen im Pfad (kein DELETE mit Body); kein `version` (keine änderbaren Felder). (c) Antworten nie mit Ids; `unit` ist die Einheit des Prüfmerkmaltyps (`null` möglich).
**Reihenfolge je Dienst:** Recht (Controller) -> Profil suchen (404) -> Validierung/Auflösung -> Wirkung. Namen/Fehlercodes erst nach Rechteprüfung.

## E5 Fehlercodes (endgültig)

| Code | HTTP | Wann / Form |
|---|---|---|
| `PROFILE_NOT_FOUND` | 404 | Profil im Pfad fehlt (nach Rechten) |
| `PROFILE_ALREADY_EXISTS` | 409 | Name vergeben (auch Umbenennen ohne den eigenen Datensatz, auch Race `23505`); `fieldErrors: name/NAME_TAKEN` |
| `QUALITY_ELEMENT_TYPE_NOT_FOUND` | 404 | QM-Typ im Pfad fehlt |
| `QUALITY_ELEMENT_TYPE_ALREADY_EXISTS` | 409 | Name im Profil vergeben; `name/NAME_TAKEN` |
| `QUALITY_ELEMENT_ALREADY_EXISTS` | 409 | Zelle schon gesetzt (auch Race `23505`); ohne `fieldErrors` |
| `QUALITY_ELEMENT_NOT_FOUND` | 404 | DELETE: Zelle fehlt **oder** Kategorie/Typ/Zuordnung/QM-Typ im Pfad nicht mehr auflösbar (ein Code, das Frontend lädt nur neu); Profil fehlt: `PROFILE_NOT_FOUND` |
| `QUALITY_ELEMENT_TYPE_IN_USE` | 409 | QM-Typ löschen blockiert; `references` Art `QUALITY_ELEMENT`, `name` = `"<Kategorie> / <Prüfmerkmaltyp>"` (`/` ist in Namen verboten, also eindeutig) |
| `CATEGORY_TYPE_IN_USE`, `CATEGORY_IN_USE` | 409 | (vorhanden) neu: zusätzlich `references` Art `PROFILE`, `totals` (E9) |
| `CLIENT_NOT_EMPTY` | 409 | (vorhanden) `counts` bekommt `profiles` |
| `VERSION_CONFLICT`, `VALIDATION_FAILED` | 409/422 | wie E2; neue Feldcodes (422, bei POST der Zelle): `CATEGORY_REQUIRED`/`CATEGORY_UNKNOWN` (Feld `category`), `CHECK_ELEMENT_TYPE_REQUIRED`/`CHECK_ELEMENT_TYPE_UNKNOWN` (Feld `checkElementType`), `CATEGORY_TYPE_UNKNOWN` (Feld `checkElementType`: Typ in dieser Kategorie nicht zugeordnet), `QUALITY_ELEMENT_TYPE_REQUIRED`/`QUALITY_ELEMENT_TYPE_UNKNOWN` (Feld `qualityElementType`) |
| `PROFILE_IN_USE` | – | **reserviert für E4** (Prüfungen blockieren das Löschen, Referenzart `CHECK`); in E3 nicht ausgelöst |

Das Code-Präfix ist `PROFILE_` (Arbeitsstand der Stories, kürzer), die Referenzart `PROFILE`; die Klasse heißt trotzdem `CheckProfile` (Glossar). Unbekannte Unterpfade: generisches `NOT_FOUND`, **kein** neuer Zweig im 404-Handler (B5).

## E6 Backend-Struktur (Ports and Adapters, oopdi-Regeln)

| Schicht | Neu |
|---|---|
| Ports (Wurzelpackage, `@Injectable(profiles="port")`, ein Konstruktor, Methoden werfen `UnsupportedOperationException`) | `CheckProfileRepositoryPort` (`findAllByClient`, `findByNameKey`, `create`, `rename`, `deleteWithQualityData`, E8), `QualityElementTypeRepositoryPort` (`findAllByProfile`, `findByNameKey`, `create`, `rename`, `delete`, `findQualityElementLabelsUsing`), `QualityElementRepositoryPort` (`findAllByProfile`, `create`, `delete`), `RequiredRatingSourcePort` (`load(clientId, profileId)`); Erweiterung `CategoryTypeRepositoryPort.findAllByClient(clientId)` (alle Zuordnungen mit Kategorie-/Typname, Einheit; eine Abfrage statt Zugriff je Kategorie) |
| Adapter (`prod`) | `JdbcCheckProfileRepository`, `JdbcQualityElementTypeRepository`, `JdbcQualityElementRepository`, `JdbcRequiredRatingSource` (Muster: `JdbcCategoryRepository`, Mandantenfilter über `check_schema`, `INSERT ... SELECT` aus `check_schema`, Rename `UPDATE ... WHERE version`, 404-vs-409-Unterscheidung wie `rename`) |
| Dienste (`application`, `@Injectable`, Konstruktorinjektion) | `CheckProfileService`, `QualityElementTypeService`, `QualityElementService` (Matrix lesen, Zelle setzen/entfernen; nutzt `CategoryRepositoryPort`, `CategoryTypeRepositoryPort`, `CheckElementTypeRepositoryPort` nur lesend), `RequiredRatingService` (Sortierung) |
| HTTP (`adapters.inbound.http`) | `CheckProfileController`, `QualityElementTypeController`, `QualityElementController`, `RequiredRatingController` (je `PATH`-Konstante, `forManager` zuerst); Registrierung in `HttpServer` über **eine** private Methode `registerProfileRoutes(config.routes)` (begrenzt das Wachstum von `configure`); vier neue Konstruktorparameter, kein Wrapper-Sonderfall |
| Tests (Profil `test`, `src/test`) | `FakeCheckProfileRepository`, `FakeQualityElementTypeRepository`, `FakeQualityElementRepository`, `FakeRequiredRatingSource`; Fakes bilden **nur durch Slice-Tests belegte** Formen ab und die Unique-/Nichtvorhanden-Regeln der Ports (Rekorder `calls()` wie `FakeCategoryRepository`) |

Wiederverwendung: `ClientContextResolver.forManager`, `GermanOrder`, `Validation`/`FieldConflictException`, `VersionConflictException`, `ReferenceConflicts.deleteOrConflict`, `ExceptionMapper` (Konfliktzweige vorhanden), `Transactions` (package-private im Persistence-Adapter). ArchitectureTest bleibt grün: keine JDBC-Typen außerhalb `adapters.outbound.persistence`, Domäne ohne Frameworks. Datenkonsistenz der Matrix-Komposition: der Dienst liest Kategorien, Zuordnungen und gesetzte Zellen in drei Port-Aufrufen (Anzeigestand); Schreiben prüft die Wahrheit in der DB (FKs, E2), nie die gelesene Matrix.

## E7 Vorschau der notwendigen Bewertungen (US-3.7)

**Regel** (Recherche 3.1): für jedes Prüfobjekt u, für jede Zuordnung z der Kategorie von u, für jedes Qualitätsmerkmal q des Profils mit Zuordnung z: Eintrag (u, Typ von z, QM-Typ von q). Prüfmerkmale gehen nur über den Maximalwert ein.

- **Daten laden: nein zu "eine Abfrage", ja zu "vier einfache Abfragen in EINER Lesetransaktion".** `JdbcRequiredRatingSource.load(clientId, profileId)` führt in `Transactions.runReadOnly` (neu: `READ ONLY`, `REPEATABLE READ`, im `finally` zurückgesetzt; ein Snapshot für alle vier) aus: (1) Prüfobjekte (Name, Kategoriename), (2) Zuordnungen (Kategoriename, Typname, Einheit), (3) Qualitätsmerkmale **des Profils** (Kategoriename, Typname, QM-Typname), (4) Maximalwerte der Prüfmerkmale (Prüfobjekt, Typname, `max_value`, nur nicht `NULL`). Jede mit `JOIN check_schema s ... WHERE s.client_id = ?` (und `check_profile_id = ?` bei 3). Gründe: die Regel bleibt in Java lesbar und T1-testbar (ein Join in SQL wäre die Regel selbst, nur per IT prüfbar), "nicht abgedeckt" ergibt sich ohne LEFT-JOIN-Sonderfall, Snapshot verhindert Mischzustände bei gleichzeitigen Änderungen. Datenmenge je Mandant klein (R5).
- **Berechnung:** reine Funktion `domain/RequiredRatings.compute(RequiredRatingSource)` (kein Port, kein Framework) liefert `RequiredRatings(List<RequiredRating> ratings, List<UncoveredUnit> uncovered)`; `RequiredRating(unitUnderTest, category, checkElementType, unit, qualityElementType, Integer maxValue)` ist ein `record` mit Wertgleichheit über alle Felder (L6: kein Produkt-`hashCode`, Menge statt Zähler); Schlüssel (Prüfobjekt, Typ, QM-Typ) ist eindeutig, weil Namen je Schema/Profil eindeutig sind (`name_key`). Index der Qualitätsmerkmale nach (Kategorie, Typ) macht die Regel O(Objekte × Zuordnungen).
- **Sortierung** im `RequiredRatingService` mit `GermanOrder` (Domäne hängt nicht von `application` ab): Gruppen nach Prüfobjektname, Einträge nach Typname, dann QM-Typname; nicht abgedeckte nach Name.
- **Antwort:** `{profile:{name}, total, groups:[{unitUnderTest, category, ratings:[{checkElementType, unit, qualityElementType, maxValue}]}], uncoveredUnitsUnderTest:[{name, category}]}`; `total` = Zahl der Einträge, `unit`/`maxValue` `null` wenn fehlend; keine Begrenzung/Paginierung in E3.
- **Nicht abgedeckt:** Prüfobjekte ohne Eintrag (Kategorie ohne Zuordnung, Zuordnung ohne Qualitätsmerkmal, Kategorie ohne Qualitätsmerkmal des Profils).
- **T1-Beispiel** (Recherche 3.2): Sanitär {Sauberkeit 5, Geruch 3}, Flur {Sauberkeit 5}; WC 1, WC 2, Flur EG; QM (Sanitär/Sauberkeit/sichtbar sauber), (Sanitär/Geruch/geruchsfrei), (Flur/Sauberkeit/sichtbar sauber) ergibt **5**; plus "WC 3" **7**; neue Zuordnung "Fenster" ohne QM **7**; plus QM (Sanitär/Fenster/geruchsfrei) **10**; Kategorie ohne QM: alle ihre Objekte nicht abgedeckt; Maximalwert nur wo Prüfmerkmal vorhanden; zwei QM-Typen zu einer Zuordnung ergeben zwei Zeilen.

## E8 Profil löschen (US-3.9): Kaskade in einer Transaktion

`CheckProfileRepositoryPort.deleteWithQualityData(clientId, profileId)` -> `Transactions.run`, vier **einzeln aufrufbare** package-private statische Methoden (Muster `JdbcCategoryRepository.lockCategory/deleteAssignments/deleteCategory`), jede mit Mandantenfilter:

| Schritt | Anweisung | 0 Zeilen |
|---|---|---|
| 1 `lockProfile` | `SELECT p.id FROM check_profile p JOIN check_schema s ON s.id=p.check_schema_id WHERE s.client_id=? AND p.id=? FOR UPDATE OF p` | `NotFoundException PROFILE_NOT_FOUND` |
| 2 `deleteQualityElements` | `DELETE FROM quality_element q USING check_schema s WHERE q.check_schema_id=s.id AND s.client_id=? AND q.check_profile_id=?` | erlaubt (Profil ohne Zellen) |
| 3 `deleteQualityElementTypes` | analog `quality_element_type` | erlaubt |
| 4 `deleteProfile` | `DELETE FROM check_profile p USING check_schema s WHERE p.check_schema_id=s.id AND s.client_id=? AND p.id=?` | `NotFoundException` |

**Wettlauf: Zeilensperre statt Retry** (wie 2.26): Schritt 1 sperrt die Profilzeile; ein paralleles Setzen einer Zelle oder Anlegen eines QM-Typs hält `FOR KEY SHARE` auf der Profilzeile, der Löschvorgang wartet bis zum Commit und löscht das Neue mit (Statement-Snapshot nach der Sperre); ein später beginnender INSERT scheitert an der FK (`23503`, wird `PROFILE_NOT_FOUND`/`QUALITY_ELEMENT_TYPE_NOT_FOUND` bzw. `…_UNKNOWN`). Kein halbes Ergebnis, kein 503. Jeder `23001`/`23503` in einem Schritt ist in E3 **unerwartet** (künftige FK, E4: Bewertungen auf Qualitätsmerkmalen, Prüfungen auf Profilen): Rollback, `500 INTERNAL_ERROR`, nichts verändert (wie 2.26); E4 wandelt Schritt 2/4 in `PROFILE_IN_USE`. Javadoc am Port nennt das. Der Dialog nennt die Anzahlen **aus dem Anzeigestand der Detailseite** (QM-Typen aus der Liste, Zellen aus der Matrix, beide dort geladen), kein neuer Endpunkt und keine Zähler in Antworten; der Zähler ist Hinweis, gelöscht wird, was zum Profil gehört (E2-Regel).

## E9 Nachträgliche Änderungen am E2-Verhalten (US-3.6) und Antwort zu US-3.5

**Antwort auf "braucht US-3.5 eine Minimal-Blockade?": nein.** B2/B3 belegen: nach V13 gibt es keinen unbehandelten Fehler, sondern 409 mit leerer Liste (fail-closed, kein Datenverlust, kein 500); `Transactions` rollt die Kaskade bei `23001` im Schritt 2 vollständig zurück (E2-Test `categoryDeletionRollsBackAssignmentsWhenBlocked` belegt das für Prüfobjekte). Eine vorgezogene Namensabfrage wäre die halbe Story 3.6 (neue Port-Methoden, Fakes, Mapper). **Kleinste saubere Lösung, in US-3.5 enthalten:**
1. **Test:** in `QualityElementRepositoryIT` (Methode 3, E12) die **echten** E2-Adapter aufrufen (`JdbcCategoryTypeRepository.delete`, `JdbcCategoryRepository.deleteWithAssignments`) bei vorhandenem Qualitätsmerkmal: erwartet `ReferenceRestrictedException` (echtes `23001`), Zeilen unverändert. Das pinnt das Verhalten bis 3.6, ohne neue IT-Methode je Adapter.
2. **Frontend, zentral:** `DeleteEntityAction` zeigt bei `409` mit `references: []` und `total: 0` einen allgemeinen Rückfalltext (`references.unknown.intro`: "Es bestehen noch Abhängigkeiten, zum Beispiel aus Prüfprofilen.", `references.unknown.hint`: "Entfernen Sie zuerst die Qualitätsmerkmale in den Prüfprofilen.") statt "Betroffene Prüfobjekte (0)". Ein Bedingungszweig, zwei Schlüssel, ein Test in `DeleteEntityAction.test.tsx`; der Text bleibt dauerhaft Rückfall für `total 0` (Wettlauf, künftige FKs). Dazwischen (V11 bis 3.6) gilt für den Mandanten B3 (vorhandener Text `introUnknown`).

**Änderungen in US-3.6 (Dateien am Code geprüft):**

| Bereich | Änderung |
|---|---|
| `ClientContentCounts` | viertes Feld `profiles` (Konstruktor, `isEmpty`, Validierung); alle Aufrufstellen in Main und Tests (`FakeClientRepository`, `ClientDeletionServiceTest`, `ExceptionMapperTest`, `ClientHttpSliceTest`) |
| `JdbcClientRepository.countContent` | vierter Teilselect `count(*) FROM check_profile t JOIN check_schema s ... WHERE s.client_id=?` (vier Parameter); `deleteWithSchema` unverändert (Neuzählung enthält jetzt Profile, `23001`-Rückhalt bleibt) |
| `ExceptionMapper.ClientCounts` | Feld `profiles`; `CLIENT_NOT_EMPTY` trägt `counts:{categories,checkElementTypes,unitsUnderTest,profiles}` (T2 prüft die **exakte** Schlüsselmenge neu) |
| `CategoryRepositoryPort` + `JdbcCategoryRepository` + `FakeCategoryRepository` | `findProfileNamesUsing(clientId, categoryId)`: `SELECT DISTINCT p.name FROM quality_element q JOIN categorized_check_element_type a ON a.id=q.categorized_check_element_type_id JOIN check_profile p ON p.id=q.check_profile_id JOIN check_schema s ON s.id=p.check_schema_id WHERE s.client_id=? AND a.category_id=?` |
| `CategoryTypeRepositoryPort` + `JdbcCategoryTypeRepository` + Fake | `findProfileNamesUsing(clientId, assignmentId)` (wie oben mit `q.categorized_check_element_type_id=?`) |
| `ReferenceConflicts` | neu `deleteOrConflictByKind(Runnable delete, Supplier<Map<String,List<String>>> namesByKind, String code)` (Reihenfolge der Arten = Einfügereihenfolge, je Art deutsch sortiert und höchstens 10, Wiederholversuch wenn **alle** Listen leer); `deleteOrConflict` bleibt für Einzelart (2.28, E2-Tests grün) |
| `ReferenceConflictException` + `ExceptionMapper.ReferenceProblem` | optionales `totals` (Art -> Anzahl; `null` bei Einzelart, dann nicht serialisiert); `total` = Summe |
| `CategoryService.delete`, `CategoryTypeService.remove` | Aufruf `deleteOrConflictByKind` mit `UNIT_UNDER_TEST` (zuerst) und `PROFILE` |
| `CategoryTypeRepositoryPort.findUnitNamesUsing`, `…findCategoryNamesUsing` (Javadoc-Hinweis "neue FKs nachziehen") | Hinweis aktualisieren; `CheckElementTypeService` unverändert (QM hängt nicht an `check_element_type`, blockiert wird zuerst durch die Zuordnung) |
| Frontend | `api/client.ts` (`totals` defensiv parsen, `ApiReferenceConflict.totals?`), `ReferenceConflictNotice` (gruppiert nach `kind`, Einleitung je Art, "und n weitere" aus `totals[kind]`), `DeleteEntityAction` (neue Prop `inUseByKind: Record<kind,{intro}>` neben `inUse`), `CategoryTypesSection` (eigener Entfernen-Dialog nutzt `ReferenceConflictNotice`), `CategoryDetailPage`, `ClientRenamePage.clientCountConflictIntro` (Plural `clients.delete.counts.profiles_one/_other`), Schlüssel `categories.types.remove.inUse.profiles.*`, `categories.delete.inUse.profiles.*` |

Keine Datenbankänderung, keine Migration. QM-Typ-Löschen (3.8) nutzt `deleteOrConflict` mit Art `QUALITY_ELEMENT`.

## E10 Frontend-Struktur

Routen (`router.tsx`, Layout `ClientMemberLayout`, Manager): `/my-clients/:client/profiles` (Liste), `.../profiles/new`, `.../profiles/:profile` (Detailseite = Container), `.../profiles/:profile/rename`, `.../profiles/:profile/quality-element-types/:qualityElementType/rename`. Bereichslink `{ key:'profiles', path:'profiles', roles:['MANAGER'], titleKey:'profiles.areaTitle' }` in `clientAreas.ts` (Text "Prüfprofile"; Bereichslinks sind bisher Textlinks ohne Symbol, Konsistenz vor Lucide; die Kopfzeile bleibt unverändert). Nach Umbenennen wechselt die Adresse (Name im Pfad), wie bei Kategorien.

| Datei (`features/profiles/`) | Inhalt |
|---|---|
| `ProfilesPage.tsx`, `ProfileCreatePage.tsx`, `ProfileRenamePage.tsx` | Muster `CategoriesPage`/`CategoryCreatePage`/`CategoryRenamePage` (`deps`, Leave-Guard, `FormField`, `useSubmit`, `PageHeading`, `ErrorNotice`, Hinweis "Prüfschema von {{client}}") |
| `ProfileDetailPage.tsx` | Container: lädt Profil, QM-Typen, Matrix (parallel), hält den geteilten Zustand; Abschnitte als `h2`; Profil löschen (`DeleteEntityAction`, abgesetzt, außerhalb von Formularen) |
| `QualityElementTypesSection.tsx` | Liste, Inline-Anlegen (Name), Umbenennen-Link, Löschen je Zeile mit `DeleteEntityAction` (neue Prop `compact` für Zeilenaktion statt `danger-zone`) und Blockadeliste (`ReferenceConflictNotice`, Art `QUALITY_ELEMENT`) |
| `QualityMatrixSection.tsx`, `useIsNarrow.ts` | Matrix (E11) |
| `RequiredRatingsSection.tsx` | Vorschau: Gesamtzahl, Gruppen je Prüfobjekt (`h3`), Einträge "Typ (Einheit, max. n) · QM-Typ", Abschnitt "Nicht abgedeckte Prüfobjekte" mit Erklärung; lädt neu über `refreshKey`, den die Matrix bei jeder Änderung erhöht; Ergebnis per `Announcer` |
| `api/profiles.ts`, `qualityElementTypes.ts`, `qualityElements.ts`, `requiredRatings.ts` | dünne Funktionen über `getJson/postJson/putJson/deleteJson` und `clientPath` |

`deps`-Muster und Sandbox nach Regel (d): zuerst `sandbox/fakeProfileBackend.ts` + Einträge in `registry.tsx` (Szenarien Leer, 3 Einträge, viele, Konflikt, 404, 503, pending), dann Komponententests derselben Szenarien, dann 1 bis 2 Verdrahtungstests mit fetch-Mock, zuletzt Rauchtest. Fakes nur mit durch Slice-Tests belegten Formen (E1-Lehre). Fehlercodes im Frontend exakt wie E5.

**i18n** (`de.json`, je Bereich ein eigener Top-Level-Block, damit Stories nicht dieselben Zeilen ändern): `profiles.*` (`areaTitle`, `heading`, `documentTitle`, `empty`, `create.*`, `rename.*`, `detail.*`, `schemaHint`, `delete.*` mit `descriptionWithCount_one/_other`, `errors.*`), `qualityElementTypes.*` (Abschnitt, Anlegen, Umbenennen, `delete.*`, `delete.inUse.*`), `qualityElements.*` (Matrix, `category`-Auswahl, Hilfetext, `announce.set/removed`, `reloaded`, `empty.*`), `requiredRatings.*` (`title`, `count_one/_other`, `group`, `entry`, `uncovered.*`, `empty`), gemeinsam `references.unknown.*`. Ein `S-I18N`-Scan prüft jeden Schlüssel auf Nutzung.

**Glossar-Ergänzung (strategy.md Abschnitt 11, durch Orchestrator/PO einzutragen):**

| DE (UI) | EN (Code) | Bedeutung |
|---|---|---|
| Notwendige Bewertung | `RequiredRating` | Aus Prüfschema × Prüfprofil berechnete Bewertung (Prüfobjekt, Prüfmerkmaltyp, Qualitätsmerkmaltyp), die eine Prüfung verlangt; nur Vorschau, nie gespeichert. "Fehlende Bewertung" (`MissingRating`, E4) = notwendige minus erfasste |
| Nicht abgedecktes Prüfobjekt | `UncoveredUnit` | Prüfobjekt, für das das Prüfprofil keine notwendige Bewertung ergibt |

## E11 Matrix: Bedienung und Zugänglichkeit (US-3.5)

- **Auswahl der Kategorie:** natives `<select>` (Beschriftung "Kategorie", Optionen nur Namen), erste Kategorie vorgewählt, Wert in der Adresse (`?category=<Name>`, `replace`), damit Neuladen und Zurück die Ansicht behalten.
- **Desktop:** `<table>` mit `<caption>` (Kategorie + Hinweis), `<th scope="col">` je QM-Typ, `<th scope="row">` je Prüfmerkmaltyp (Einheit im Text), Zelle = natives `<input type="checkbox">`, zugänglicher Name über `aria-labelledby` auf Zeilen- und Spaltenkopf ("Sauberkeit sichtbar sauber"). Kein `role="grid"` (kein Roving-Fokus): Tab durch die Kontrollkästchen, Leertaste setzt/entfernt. Zielgröße: die Zelle ist ein `<label>` über die gesamte Zelle, Mindestfläche 44 × 44 px (Standard verlangt ≥ 24). Breite Tabellen scrollen nicht seitlich.
- **Mobil** (`useIsNarrow()` über `matchMedia('(max-width: 40rem)')`, jsdom-Shim im Test): je Prüfmerkmaltyp ein `<fieldset>` mit `<legend>` und einem Kontrollkästchen je QM-Typ (Beschriftung = QM-Typname). Immer genau **eine** DOM-Form (kein doppeltes Rendern), dieselbe `MatrixCell`-Komponente.
- **Speichern:** jede Änderung sofort (ein POST/DELETE je Zelle, kein Speichern-Knopf, zustandslos). Die Anzeige ändert sich erst nach der Antwort (kontrolliert, nicht optimistisch, damit sie nie lügt). **Das Kontrollkästchen wird nie `disabled`** (E1-Lehre: deaktivierte Elemente verlieren im echten Browser den Fokus); stattdessen `aria-busy` an der Zelle und ein Wächter, der weitere Eingaben für diese Zelle ignoriert (Doppelklick = eine Anfrage). Ergebnis über `Announcer` (polite): "Sauberkeit für sichtbar sauber gesetzt / entfernt".
- **Konflikt/Fehler:** `409 QUALITY_ELEMENT_ALREADY_EXISTS`, `404 QUALITY_ELEMENT_NOT_FOUND`, 422 `*_UNKNOWN`: Matrix neu laden, Hinweis "Die Auswahl wurde zwischenzeitlich geändert und neu geladen" (Statusmeldung), Fokus bleibt auf der Zelle; `PROFILE_NOT_FOUND`/`CLIENT_NOT_FOUND`: Seite neu laden (vorhandener Not-found-Zweig); sonst `ErrorNotice` oberhalb der Matrix. Leerzustände: keine QM-Typen ("Legen Sie zuerst Qualitätsmerkmaltypen an", Sprung zum Abschnitt), Kategorie ohne Zuordnung.
- Kontrast und Zielgröße manuell dokumentieren (jsdom rechnet keine Farben); axe-Test je Darstellungsform.

## E12 Teststrategie je Story-Gruppe (Regeln: AGENTS "Teststrategie und Tore")

| Story | T1 (Unit) | T2 (`@Tag("server")` Slice) | T3 (IT, nur Integrationsrisiko) | T4 |
|---|---|---|---|---|
| 3.1 | `CheckProfileNameTest`, `CheckProfileServiceTest` (Recht vor Suche per Rekorder, Namensregeln, Duplikat), Frontend `ProfilesPage`/`ProfileCreatePage`/Guard/`i18n.test` | `CheckProfileHttpSliceTest` (Rechtematrix 401/403/404, 201 mit `Location`, 409 mit `NAME_TAKEN`, kein `id`), Zeilen in `RouteInventoryTest` | **neue Klasse `CheckProfileRepositoryIT`, 2 Methoden:** `concurrentSameNameCreatesExactlyOneProfile` (Race `23505`), `constraintsStampsAndClientScopedReads` (Unique je Schema, Stempel, fremder Mandant mit aktueller Id sieht nichts) | Abschnitt "Profil anlegen" |
| 3.2 | Dienst: Version, Gleichname, Konflikt ohne eigenen Datensatz | Slice: PUT 200/409 | **1 Methode** in derselben Klasse `renameIsVersionedAtomicAndClientScoped` (Mandantenfilter im UPDATE; gleichzeitige Umbenennung mit gleicher `version`: genau eine gewinnt) | im Abschnitt 3.10 |
| 3.3 | Dienst QM-Typ, Frontend `ProfileDetailPage` und Abschnitt | Slice QM-Typen | **1 Methode** `qualityElementTypeBelongsToProfileSchemaAndIsUniquePerProfile` (FK `fk_quality_element_type_profile_schema` mit fremdem Schema `23503`, Unique je Profil, gleicher Name in anderem Profil erlaubt, Mandantenfilter) | Abschnitt "QM-Typen" |
| 3.4 | Dienst | Slice PUT | **1 Methode** Mandantenfilter/Version im UPDATE von `quality_element_type` (neue Tabelle, "Schutz ohne Test") | 3.10 |
| 3.5 | Dienst Matrix (Komposition, Sortierung, Kategorie ohne Zuordnung), Setzen: Reihenfolge der Auflösung per Rekorder, `*_UNKNOWN`, Doppelt; Frontend Matrix (Szenarien, Tastatur, `aria-busy`, mobil, axe, 409-Neuladen), `DeleteEntityAction`-Rückfalltext | Slice: GET Matrix, POST 201/409/422, DELETE 204/404, Rechte, CSRF-Zeile | **neue Klasse `QualityElementRepositoryIT`, 3 Methoden:** (1) `compositeKeysEnforceSingleSchemaAndProfile` (L1: Zuordnung, QM-Typ und Profil aus anderem Schema/Profil je `23503` mit erwartetem Constraint-Namen, Doppelzelle `23505`, Race zweier Setzer), (2) `matrixReadAndDeleteAreClientScoped` (fremder Mandant mit aktuellen Ids: lesen leer, setzen/entfernen wirkungslos), (3) `existingDeletionsAreRestrictedByQualityElements` (E9, echtes `23001` an Zuordnung/Kategorie) | Abschnitt "Matrix" |
| 3.6 | Mapper (`ExceptionMapperTest`: `totals`, `counts.profiles`, Einzelart ohne `totals`), `ReferenceConflictsTest.deleteOrConflictByKind` (Reihenfolge Arten, je Art 10, `total` Summe, Retry nur wenn alle leer), `CategoryServiceTest`/`CategoryTypeServiceTest` (Delete vor Namen per `calls()`), Frontend `ReferenceConflictNotice`/`DeleteEntityAction`/`ClientRenamePage` | Slice `CategoryHttpSliceTest`, `CategoryTypeHttpSliceTest`, `ClientHttpSliceTest` (409 mit beiden Arten, exakte Schlüssel, keine Ids) | **keine neue Methode:** bestehende Methoden erweitern: `CategoryRepositoryIT.categoryDeletionRollsBackAssignmentsWhenBlocked`, `CategoryTypeRepositoryIT` (Methode 2), `ClientRepositoryIT` (Zählung mit Profil), jeweils `findProfileNamesUsing` mit fremdem Mandanten leer | Fehlerpfade in Abschnitt "Löschen mit Abhängigkeit" erweitern |
| 3.7 | **`RequiredRatingsTest` (Beispiel 5/7/7/10, Randfälle E7)**, `RequiredRatingServiceTest` (Sortierung, Umlaute, Gruppen), Frontend `RequiredRatingsSection` (Leer, viele Gruppen, Aktualisierung, axe) | Slice: Form der Antwort (Schlüssel exakt, keine Ids), 404/Rechte | **neue Klasse `RequiredRatingSourceIT`, 1 Methode** `sourceIsClientAndProfileScopedAndMaxValuesJoined` (jede der vier Listen einzeln mit fremdem Mandanten leer; QM eines anderen Profils fehlt; Maximalwert nur bei vorhandenem Prüfmerkmal) | Abschnitt "Vorschau" |
| 3.8 | Dienst (Blockade `QUALITY_ELEMENT`, Namensform "Kategorie / Typ", 10 + `total`, Retry) | Slice DELETE 204/404/409 | **1 Methode** in `QualityElementRepositoryIT`: `qualityElementTypeDeletionIsRestrictedAndClientScoped` | 3.10 |
| 3.9 | Dienst (ruft `deleteWithQualityData` einmal, 404), Frontend `DeleteEntityAction` mit Zählern (QM-Typen, Zellen) | Slice DELETE 204/404, Rechte, CSRF | **`CheckProfileRepositoryIT`, 3 Methoden:** (1) `profileDeletionRollsBackWhenAnyStatementFails` (Hilfstabellen `it_ref_<n>` mit FK auf `quality_element`, `quality_element_type`, `check_profile` provozieren `23001` je in Schritt 2, 3, 4; danach alles unverändert), (2) `profileDeletionIsClientScopedAndComplete` (Schritte einzeln mit fremdem Mandanten und aktueller Id: 0 Zeilen; eigener Mandant löscht nur dieses Profil, andere Profile samt Zellen bleiben), (3) `profileDeletionWaitsForConcurrentQualityElementInsert` (Muster `pg_stat_activity` aus `CheckElementRepositoryIT`) | Abschnitt "Profil löschen" |
| 3.10 | – | – | keine neue IT | Gesamtlauf, Demo |

**Gegenproben** (höchstens zwei je Story, im Einzellauf in einer Kopie, erwartete Assertion nennen, Meldung lesen, nur Schutz-Treffer zählt): 3.5: (a) Constraint `fk_quality_element_cct_schema` in einer Kopie der Migration weglassen -> Methode 1 rot an der Zuordnung-aus-fremdem-Schema-Zeile (nicht an der Parameterbindung); (b) `s.client_id=?` aus dem Matrix-SELECT entfernen -> Methode 2 rot an "fremder Mandant liest leer". 3.7: Mandantenfilter in Abfrage 3 (Qualitätsmerkmale) entfernen -> rot an der Liste 3; Profilfilter dort entfernen -> rot an "QM anderes Profil fehlt". 3.9: `FOR UPDATE OF p` entfernen -> Methode 3 rot an der Wartebehauptung; Mandantenfilter nur in `deleteQualityElements` entfernen -> Methode 2 rot an "Zellen des fremden Mandanten unverändert" (nicht `setAutoCommit`/Pool-Rollback gegenprüfen: redundant, E2-Lehre 1). Kaskade: jede Anweisung hat einen eigenen Aufruf und einen eigenen Beleg (E2-Lehre 2); Rechte-Belege im Slice nur mit vorhandenem Profil.

**Nie per IT:** Statuscodes/Fehlerform, Rechtematrix, CSRF (zentral, nur Routenzeile), Namensregeln, URL-Kodierung, Sortierung, Vorschau-Regel, Erfolgsfall mit Body.

**Rauchtest** (`scripts/smoke/smoke.mjs`, Läufe nur über `run-isolated.ps1` im Hintergrund, Abfrage ≤ 100 s, nach 6 Minuten abbrechen; Abschnitte HINTER dem Abschnitt "Löschen mit Abhängigkeit" und VOR "Prüfer ohne Pflegefunktionen": dort endet der Skriptstand (am Skript geprüft) mit Manager `anna` angemeldet auf der Detailseite der Demo-Kategorie, Prüfobjekt WC vorhanden, die Demo-Zuordnung entfernt; die E3-Abschnitte legen ihre Daten selbst an (Zuordnung, Typen, Profil); Zustand am Abschnittsende im Kommentar nennen; nach `navigateDirect` auf das konkrete Element warten): Abschnitte "Profil anlegen" (3.1, Fehlerpfad doppelter Name), "QM-Typen" (3.3), "Matrix" (3.5: Zelle setzen/entfernen mit echter Maus und Leertaste, Fokus bleibt, Fehlerpfad Neuladen bei Konflikt, 320 px als Gruppen), "Vorschau" (3.7: Zahlen 5 -> 7 nach neuem Prüfobjekt, nicht abgedecktes Objekt), "Profil löschen" (3.9, Anzahlen im Dialog, Fokus `h1`) und Erweiterungen der Abschnitte "Löschen mit Abhängigkeit" (Profilnamen in der Blockade, 3.6), "Mandant löschen blockiert" (Zähler Profile) und "Aufräumen und Mandant löschen" (Profil zuerst löschen, sonst bleibt der Mandant blockiert; **Endzustand der E3-Abschnitte: Manager angemeldet auf der Mandantenübersicht, ein Profil bleibt bis zum Aufräumen bestehen**). Kleine Stories (3.2, 3.4, 3.8) erhalten keinen eigenen Lauf, ihre Schritte entstehen in 3.10. 3.10 plant mindestens vier Gesamtläufe und ist nicht `klein`. Gegenprobe des Rauchtests nur für das neue Interaktionsmuster Matrix (sofortiges Speichern ohne `disabled`): Kopie, die das Kontrollkästchen während `pending` deaktiviert -> Fokusprüfung muss rot werden.

**Review** (unabhängig, nur lesend, eine Runde, Nachbesserung nur kritisch/hoch und "Schutz ohne Test"): **3.5 ja** (erste zusammengesetzte FK über drei Eltern, Eingriff in eine E2-Tabelle per `ALTER`, Nebenläufigkeit Zellen, Mandantenfilter); **3.7 ja, schlank** (vier neue Mandanten-SELECTs, neue Lesetransaktion `runReadOnly`, Regel); **3.1/3.3 nein** (Musterwiederholung von Kategorie/Prüfmerkmaltyp, Migration nach dem Muster V6/V7, kein neues Recht); **3.9 nein** (zweite Anwendung von `Transactions` plus Zeilensperre, Gegenproben je Anweisung); **3.6 nein** (additiv; Pflicht: exakte Schlüsselmenge im Slice); 3.2/3.4/3.8/3.10 nein.

## E13 Arbeitspakete (je höchstens ca. 25 Minuten; "entscheide selbst und implementiere"; Reihenfolge Implementierung -> Tests -> Läufe; Läufe: gezielt, Korrektur, Suite; Berichte nennen Zahl der Läufe, der Server-Läufe und das Gegenprobenkontingent)

| Story | B1 (Persistenz) | B2 (Dienst/HTTP) | F (Frontend, startet erst bei grünem Slice-Test) |
|---|---|---|---|
| 3.1 | V11, `MigrationRulesTest`, Domäne, Port, `JdbcCheckProfileRepository`, Fake, IT (2) | Service, Controller (Liste, Anlegen, Einzelabruf), `registerProfileRoutes`, Slice, T1 | Sandbox-Backend, `api/profiles.ts`, Liste/Anlegen, Router, `clientAreas`, `de.json` `profiles.*`, Tests, Rauchtest-Abschnitt |
| 3.2 | ein Auftrag B+F (klein, Budget 30 Minuten, Dienst rename, PUT, `ProfileRenamePage`, 1 IT-Methode) | | |
| 3.3 | V12, QM-Typ-Port/Adapter/Fake, IT (1 Methode) | Service/Controller/Routen/Slice | `ProfileDetailPage` (Container), `QualityElementTypesSection`, Keys, Rauchtest |
| 3.4 | ein Auftrag B+F (klein, 1 IT-Methode, Rename-Seite) | | |
| 3.5 | V13 (inkl. `ALTER`), `QualityElementRepositoryPort`, `CategoryTypeRepositoryPort.findAllByClient`, Adapter, Fakes, IT (3), E9-Test | Matrix-Service, Controller, Routen, Slice | Sandbox zuerst, `QualityMatrixSection`, `useIsNarrow`, `DeleteEntityAction`-Rückfall, Rauchtest; danach **Review B** |
| 3.6 | Auftrag B (Ports, Adapter, Fakes, `ReferenceConflicts`, Mapper, `ClientContentCounts`, Dienste, Tests) | | Auftrag F (`client.ts`, Notice, `DeleteEntityAction`, Seiten, Keys, Tests) |
| 3.7 | Domäne `RequiredRatings` + T1 zuerst, `RequiredRatingSourcePort`, `JdbcRequiredRatingSource`, `Transactions.runReadOnly`, IT | Service, Controller, Route, Slice; danach **Review** | `RequiredRatingsSection`, Aktualisierung über `refreshKey`, Rauchtest |
| 3.8 | ein Auftrag B+F (klein, `delete`/Namen im QM-Typ-Port, Zeilenaktion mit `compact`) | | |
| 3.9 | `deleteWithQualityData` (4 Methoden), IT (3) | Service, Controller DELETE, Slice | `DeleteEntityAction` auf der Detailseite mit Zählern, Rauchtest-Abschnitt |
| 3.10 | | | Rauchtest-Erweiterungen, README/Demo-Anleitung, Etappenprotokoll (mindestens vier Gesamtläufe) |

**Abhängigkeiten und Parallelität:** Backend-Aufträge laufen nacheinander (ein `target`); F(n) darf parallel zu B(n+1) laufen, wenn B(n+1) keine Frontend-Dateien anfasst (gross/mittel, getrennte Pakete). Klein-Stories (3.2, 3.4, 3.8) sind ein Auftrag B+F und warten daher auf freie Frontend- und Maven-Kapazität. Ablauf: 3.1 B1, B2, 3.1 F; 3.2; 3.3 B1, B2; 3.3 F parallel zu 3.5 B1/B2 (3.5 braucht nur V12); 3.4; 3.5 F; Review 3.5; 3.6 B; 3.7 B parallel zu 3.6 F (3.6 und 3.7 sind inhaltlich unabhängig und austauschbar); 3.7 F; Review 3.7; 3.8; 3.9; 3.10. **Konfliktstellen** (nie parallel ändern): Migrationsliste und `MigrationRulesTest`, `HttpServer` (`registerProfileRoutes`), `RouteInventoryTest`, `ExceptionMapper`, `ReferenceConflicts`, `router.tsx`, `clientAreas.ts`, `de.json`, `sandbox/registry.tsx`, `smoke.mjs`, `docs/stories/INDEX.md`.

## E14 Risiken

| Nr. | Risiko | Gegenmaßnahme |
|---|---|---|
| R1 | **Wettlauf zweier Manager:** Zelle gleichzeitig setzen (zweiter bekommt 409, Matrix lädt neu); Profil löschen gegen Zelle setzen; QM-Typ löschen gegen Zelle setzen; Zuordnung entfernen gegen Zelle setzen | FKs `RESTRICT` + `23505`-Abbildung; Profilsperre `FOR UPDATE` (E8); QM-Typ-/Zuordnungslöschen: `23001` nach Warten auf `KEY SHARE`, `deleteOrConflict` mit Wiederholversuch; je ein Test (E12) |
| R2 | **Spätere Mehrschema-Fähigkeit (E6):** Eindeutigkeit je Schema (F-E3-2), Pfad `/clients/{client}/profiles` und `WHERE s.client_id=?` setzen genau ein Schema je Mandant voraus; `check_schema_id` steht in jeder Tabelle und in jedem FK | E6 wählt zwischen Eindeutigkeit je Mandant (zusätzliche Spalte `client_id`) und Pfad mit Schema; alle E3-Abfragen laufen über `check_schema`, nicht über eine Annahme "erstes Schema" |
| R3 | **Namenskollisionen:** "Profil" ist auch oopdi-Profil (`port/prod/test`) und "Prüfer" liegt sprachlich nahe an "Prüfprofil/Prüfobjekt/Prüfmerkmaltyp" (vier Bereiche "Prüf…" in der Navigation); Pfad `/profiles` kollidiert nicht mit `/inspectors` (eigene Segmente), `new` ist als Profilname reserviert; Prüfer je Mandant bleibt (F-E3-9), Prüfer-Einschränkung je Profil ist Backlog nach E4 | Code immer `CheckProfile*`, UI "Prüfprofile"; Reservierung `new`; Glossar ergänzen (E10); Navigationstexte beim Product Owner prüfen |
| R4 | Neue FKs (E4: Prüfung -> Profil, Bewertung -> Qualitätsmerkmal) machen die Namensabfragen der E2-Löschflüsse und `countContent` erneut unvollständig | Javadoc-Hinweise an allen Ports ("neue FKs nachziehen"); Rückfalltext `total 0` (E9); `PROFILE_IN_USE` reserviert |
| R5 | Vorschau-Größe (Prüfobjekte × Zuordnungen × Qualitätsmerkmale) und Matrix-Größe (Kategorien × Typen × QM-Typen) | Mandantendaten klein; Snapshot-Lesetransaktion; Frontend zeigt Gruppen einklappbar (`details`) und Matrix je Kategorie; Messen im Etappenende, Paginierung erst bei Bedarf |
| R6 | Sofortiges Speichern in der Matrix: Fokusverlust, Doppelklick, Screenreader-Ansage, Tabellenbreite | E11 (nie `disabled`, `aria-busy`, Wächter, `Announcer`, Gruppen mobil), Rauchtest mit echten Mausereignissen und Gegenprobe |
| R7 | Zeitbudget: 3.5 und 3.7 sind groß, 3.5 greift in eine E2-Tabelle (`ALTER`) | B1/B2 getrennt, Review nur 3.5/3.7, T3 hart begrenzt (E12), Abbruchregel aus AGENTS |
| R8 | Migrationsreihenfolge: lokales Volume mit V13 vor V12 (parallele Arbeit) meldet Validierungsfehler | Backend strikt nacheinander; bei Fehler `docker compose down -v` (Greenfield) |
| R9 | "Zuletzt bearbeitet" (Startseite) kennt Profile nicht (B6); Prüfer sollen in E4 Profile lesen (jetzt nur Manager) | Backlog: Folge-Story `UNION ALL` mit Art `PROFILE` (Frontend-Zuordnung auf Detailadresse); E4 lockert GET Profile/Vorschau auf `forMember` |
| R10 | Bibliothek/Rechte: keine Berührung (kein `SecurityUseCase`-Aufruf neu, keine neue Rolle, keine neue Freigabe) | AGENTS-Regeln unverändert; `ArchitectureTest` prüft die Schichten |

## E15 Abweichungen von der Recherche (`altsystem-profil-modell.md`)

1. **Keine Abweichung bei F-E3-1 bis F-E3-13**; Konkretisierungen: F-E3-5 "Mandant: Zähler Profile" als viertes Feld `counts.profiles` (QM-Typen und Qualitätsmerkmale hängen am Profil und werden nicht einzeln gezählt); F-E3-6 `name` = "Kategorie / Prüfmerkmaltyp" (Art `QUALITY_ELEMENT`); F-E3-8 "nicht abgedeckte Prüfobjekte" mit Kategorie.
2. Qualitätsmerkmal ohne `updated_*`/`version` (Recherche-Entwurf der Stempel "wie dort"): keine änderbaren Felder; spart eine tote Versionsprüfung.
3. Matrix wird **vollständig** gelesen (alle Kategorien), nicht je Kategorie; die Kategorie-Auswahl ist Frontend.
4. Zusätzliche Mehrfachart-Blockade (`totals`, Art `PROFILE` neben `UNIT_UNDER_TEST`) in 3.6, weil Zuordnung/Kategorie gleichzeitig durch Prüfmerkmale und Profile blockiert sein können; Einzelart-Antwort bleibt unverändert (E2-Tests).
5. Die Annahme der Auftragsstellung "ohne Anpassung 500" ist durch den Code widerlegt (B2/B3): 409 mit leerer Liste bzw. Zählern 0; daher keine Minimal-Blockade in 3.5, nur Test und zentraler Rückfalltext (E9).
6. Code-Präfix `PROFILE_` statt `CHECK_PROFILE_` (Stories, kürzer); Klassen bleiben `CheckProfile*`.
