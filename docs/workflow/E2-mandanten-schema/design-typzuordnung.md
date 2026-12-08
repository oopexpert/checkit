# US-2.23 Design: Prüfmerkmaltyp einer Kategorie zuordnen (Gewichtung 1 bis 10)

Stand: 2026-12-08. Architekt. Ergänzt `design.md` (Tabelle Zeile 42, Abschnitt 4, 2.4) und beantwortet K8 für 2.23. Wo dieses Dokument abweicht, gilt es. Die Story-Datei bleibt unverändert; Folgen für sie stehen in Abschnitt 9.

## 1. Lücke Detailansicht (Entscheidung: neue schlanke Detailseite)

US-2.17 liefert nur Liste, Anlegen und Umbenennen. Diese Story liefert die Detailseite als Minimalausbau.
- **Route:** `/my-clients/:client/categories/:category` (im `ClientMemberLayout`, neben `…/rename`; `…/categories/new` gewinnt als statische Route, `new` ist als Kategoriename reserviert). Seite `CategoryDetailPage` (dünner Wrapper mit `useManagerClient`) und `CategoryDetail({deps})`.
- **Inhalt:** Kontextzeile Mandantenname, `h1` „Kategorie ‚{{category}}‘“, Link „Umbenennen“ (vorhandene Seite, unverändert), Abschnitt `h2` „Prüfmerkmaltypen (n)“ (`CategoryTypesSection`), Rückweg „Zurück zu den Kategorien“. Titel `categories.detailDocumentTitle` („Kategorie {{category}} – {{client}} – CheckIt“, in die Typliste von `useDocumentTitle` aufnehmen).
- **Fokus:** `PageHeading focusOnMount focusKey={category}` (S-FOKUS-SEITENWECHSEL). Nach `CATEGORY_NOT_FOUND` zeigt die Seite `h1` „Diese Kategorie existiert nicht mehr.“ (`categories.notFound`) mit Link zur Liste, Fokus auf `h1`; `CLIENT_NOT_FOUND` wie in der Liste (`ClientNotFound`).
- **Liste verweist so:** In `CategoriesPage` wird der Name in der Namenszelle zum `Link` auf `/my-clients/{client}/categories/{name}` (kodiert); die Zelle behält `ref`/`tabIndex`/`aria-label` des „Neu“-Markers, der Link „Umbenennen“ bleibt unverändert. Bestehende Tests der Liste prüfen, nur Zellen-Abfragen anpassen.
- **Ladeweg:** Die Seite lädt die Kategorie **nicht** per `GET …/categories/{category}`. Die Antwort der Zuordnungsliste (Abschnitt 2) trägt `category.name` und liefert bei fehlender Kategorie `CATEGORY_NOT_FOUND`; eine Anfrage weniger, kein Zwischenzustand. Parallel lädt die Seite die Typenliste (`GET …/check-element-types`, vorhanden) per `Promise.all`.

## 2. API-Vertrag (alle Routen `RouteRole.SESSION_REQUIRED`, im Controller als Erstes `contexts.forManager(client)`; Namen statt IDs, nie `id`)

Basis `CategoryTypeController.PATH = /api/clients/{client}/categories/{category}/check-element-types`.

| Route | Body | Erfolg | Fehler (Code) |
|---|---|---|---|
| `GET PATH` | – | 200 `{client:{name}, category:{name}, checkElementTypes:[{name, unit, importance, version}]}`, alphabetisch (`GermanOrder`) | 401, 403 `FORBIDDEN`/`PASSWORD_CHANGE_REQUIRED`, 404 `CLIENT_NOT_FOUND`, 404 `CATEGORY_NOT_FOUND`, 503 |
| `POST PATH` | `{checkElementType: "Sauberkeit", importance: 5}` | 201, `Location` = `PATH/{typname kodiert}`, Body = ein Eintrag (`name, unit, importance, version`) | 422 (Abschnitt 3), 404 `CATEGORY_NOT_FOUND`, 409 `CATEGORY_TYPE_ALREADY_EXISTS`, 403 `CSRF_INVALID` |
| `PUT PATH/{type}` (Segment = Typname, Treffer über `name_key`) | `{importance: 6, version: 0}` | 200, Eintrag mit neuer `version` | 422, 404 `CATEGORY_NOT_FOUND` / `CATEGORY_TYPE_NOT_FOUND`, 409 `VERSION_CONFLICT` |

- Rollen (K1): Manager des Mandanten; Prüfer und Administrator 403 `FORBIDDEN`, fremder Mandant für Nicht-Administratoren 404 `CLIENT_NOT_FOUND`. Rechte laufen vor Body-Lesen und vor jeder Suche (Rekorder-Test).
- **Auswahlquelle:** vorhandene `GET …/check-element-types` wiederverwenden, im Frontend nach Name gegen die Zuordnungsliste filtern (Namen sind je Mandant eindeutig, beide Listen stammen aus der DB, Gleichheit ohne Normalisierung). Begründung: keine neue Route, keine zusätzliche Rechtezeile, Typen je Mandant gering an Zahl. Die Wettlaufsicherheit liegt ohnehin im Server (409/422); nach 409/422 laden Seite und Auswahl neu.
- Kein `GET` für ein einzelnes Element (kein Bedarf; 2.25 ergänzt es bei Bedarf). `isCategoryPath` im 404-Fallback bleibt unverändert (Pfade mit 7 bis 8 Segmenten fallen auf generisches 404; Namenspfade treffen immer die Route).

## 3. Fehlercodes (verbindlich, K8; ergänzt `design.md` Abschnitt 4)

| Fall | HTTP | Code (Antwort) | Feldfehler `field` / `code` / `params` |
|---|---|---|---|
| Typ fehlt/leer (POST) | 422 | `VALIDATION_FAILED` | `checkElementType` / `CHECK_ELEMENT_TYPE_REQUIRED` (neu) |
| Typ unbekannt oder fremder Mandant (POST) | 422 | `VALIDATION_FAILED` | `checkElementType` / `CHECK_ELEMENT_TYPE_UNKNOWN` |
| Gewichtung fehlt oder `null` | 422 | `VALIDATION_FAILED` | `importance` / `IMPORTANCE_REQUIRED` |
| Gewichtung nicht ganzzahlig (2.5, 1e1), Text, Boolean, 0, 11, −1, größer als `int` | 422 | `VALIDATION_FAILED` | `importance` / `IMPORTANCE_OUT_OF_RANGE` / `{min:1,max:10}` |
| Typ schon zugeordnet | 409 | `CATEGORY_TYPE_ALREADY_EXISTS` | `checkElementType` / `CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED` (neu, Meldung nennt Typ und Kategorie im Frontend) |
| Kategorie fehlt (Pfad) | 404 | `CATEGORY_NOT_FOUND` | – |
| Typ in Pfad nicht zugeordnet (auch Typ gelöscht/fremd) | 404 | `CATEGORY_TYPE_NOT_FOUND` | – |
| veraltete `version` | 409 | `VERSION_CONFLICT` | – |

**Zahlen lesen (geprüft im Code):** `JsonSupport` setzt nur `FAIL_ON_UNKNOWN_PROPERTIES`, `FAIL_ON_TRAILING_TOKENS`, `FAIL_ON_NULL_FOR_PRIMITIVES`, nicht `ACCEPT_FLOAT_AS_INT`. Jackson 2.23 erlaubt diese Koerzion standardmäßig: ein `Integer`/`int`-Feld würde `2.5` still zu `2` kürzen und `"5"` annehmen (Quellenkenntnis, kein Experiment gelaufen; der Entwickler belegt es mit einem T1-Test auf `JsonSupport`, ändert den gemeinsamen Mapper aber **nicht**). Deshalb: Body-Feld `importance` hat den Typ **`JsonNode`**. Controller-Hilfe: `null`/`NullNode` → `null`; `node.isNumber()` → `node.numberValue()` (`Integer`/`Long`/`BigInteger` bei ganzen Zahlen, `Double`/`Decimal` sonst); alles andere → `Double.NaN`. `Importance.from(Number, Validation)` wertet: `null` = REQUIRED; ganzzahliger Typ innerhalb 1 bis 10 = gültig; sonst OUT_OF_RANGE. So entsteht nie ein generisches `VALIDATION_FAILED` ohne Feldfehler, und `1e999999999` kostet nichts (Double). `version` bleibt `long` wie bei Umbenennen. `ExceptionMapper` und `HttpServer`-Fehlerzweige bleiben unverändert (409 mit Feldfehlern über `FieldConflictException`).

## 4. Persistenz

**`V9__categorized_check_element_type.sql`** (Namen kurz mit Präfix `cct_`; kein `sec_`/`security_`/`flyway_`):
```sql
CREATE TABLE categorized_check_element_type (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  check_schema_id bigint NOT NULL, category_id bigint NOT NULL, check_element_type_id bigint NOT NULL,
  importance smallint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by varchar(30) NOT NULL, updated_by varchar(30) NOT NULL, version bigint NOT NULL DEFAULT 0,
  CONSTRAINT uq_cct_category_type UNIQUE (category_id, check_element_type_id),
  CONSTRAINT uq_cct_id_category UNIQUE (id, category_id),
  CONSTRAINT ck_cct_importance CHECK (importance BETWEEN 1 AND 10),
  CONSTRAINT fk_cct_category_schema FOREIGN KEY (category_id, check_schema_id) REFERENCES category (id, check_schema_id) ON DELETE RESTRICT,
  CONSTRAINT fk_cct_type_schema FOREIGN KEY (check_element_type_id, check_schema_id) REFERENCES check_element_type (id, check_schema_id) ON DELETE RESTRICT);
CREATE INDEX ix_cct_schema ON categorized_check_element_type (check_schema_id);
CREATE INDEX ix_cct_type ON categorized_check_element_type (check_element_type_id);
```
- `category_id` ist durch den Unique-Index (führende Spalte) indiziert. `RESTRICT` auf beiden FKs: Kategorie oder Typ mit Zuordnung ist nicht löschbar; 2.27 löscht die Zuordnungen der Kategorie vorher in einer Transaktion, 2.28 blockiert über `CHECK_ELEMENT_TYPE_IN_USE`, 2.25 löscht per eigener SQL (`23503` durch `check_element` → `CATEGORY_TYPE_IN_USE`). Beide Stories brauchen keine Schemaänderung. Die gekoppelten FKs erzwingen „Kategorie und Typ im selben Schema“ (die Einzel-FK auf `check_schema` ist dadurch überflüssig). `V10` hängt per `(id, category_id)` an.
- **Port** `CategoryTypeRepositoryPort` (Wurzelpackage `de.oopexpert.checkit`, `@Injectable(profiles="port")`, ein Konstruktor, Methoden werfen `UnsupportedOperationException`):
  `List<CategoryTypeAssignment> findAllByCategory(long clientId, long categoryId)`; `Optional<CategoryTypeAssignment> findByTypeNameKey(long clientId, long categoryId, String typeNameKey)`; `CategoryTypeAssignment create(long clientId, long categoryId, CheckElementType type, Importance importance, String actor)`; `CategoryTypeAssignment changeImportance(long clientId, CategoryTypeAssignment current, Importance importance, String actor, long expectedVersion)`.
  Domain: `CategoryTypeAssignment(long id, CheckElementTypeName typeName, String unit, Importance importance, long version)` (Ids nur intern), `Importance(int value)` mit `MIN=1`/`MAX=10`, `from(Number, Validation)` und `rehydrate(int)` (unvalidiert, wie bei Namen), `CategoryTypeAlreadyExistsException extends FieldConflictException`.
- **Adapter** `JdbcCategoryTypeRepository` (`adapters/outbound/persistence`, `profiles="prod"`, Unterklasse, `DataSourcePort` im Konstruktor). **Mandantenfilter in jeder SQL über `check_schema s … s.client_id = ?`:** Lesen: `a JOIN check_schema s ON s.id=a.check_schema_id JOIN category c … JOIN check_element_type t …` mit `s.client_id=? AND a.category_id=?`; Insert: `INSERT … SELECT s.id, ?, ?, ?, ?, ? FROM check_schema s WHERE s.client_id=? RETURNING id, version` (Schema stammt aus dem Mandanten, nie vom Aufrufer; die FKs fangen fremde Ids ab); Update: `UPDATE … a SET importance=?, updated_by=?, updated_at=now(), version=a.version+1 FROM check_schema s WHERE a.check_schema_id=s.id AND s.client_id=? AND a.id=? AND a.version=? RETURNING a.version`; bei 0 Zeilen Existenzprüfung (mandantengefiltert): fehlt → `NotFoundException("CATEGORY_TYPE_NOT_FOUND")`, sonst `VersionConflictException` (Muster `JdbcUnitUnderTestRepository.rename`).
- **Korrektur (Befund der IT, 2026-12-08):** `ON DELETE RESTRICT` meldet PostgreSQL beim `DELETE` als **`23001`** (`restrict_violation`), nicht als `23503`. `23503` gilt nur für `INSERT`/`UPDATE` mit fehlender Referenz. Die Löschstories 2.25 bis 2.29 müssen beim Abbilden der Blockade (`*_IN_USE`, `CLIENT_NOT_EMPTY`) **beide** Codes (`23001` und `23503`) behandeln; `design.md` Abschnitt 2.3 („`RESTRICT`-Verletzung (`23503`)“) ist entsprechend zu lesen.
- **SQLSTATE:** `23505` → `CategoryTypeAlreadyExistsException`; `23514` → `ValidationException(importance/IMPORTANCE_OUT_OF_RANGE, min/max)`; `23503` bei Insert nach Constraint-Name (`PSQLException.getServerErrorMessage().getConstraint()`): `fk_cct_type_schema` → `CHECK_ELEMENT_TYPE_UNKNOWN` (422), `fk_cct_category_schema` → `NotFoundException("CATEGORY_NOT_FOUND")`; anderes `SQLException` → `IllegalStateException` (wird 503 `SERVICE_UNAVAILABLE`).
- **Fake** `FakeCategoryTypeRepository` (`src/test/.../checkit`, `profiles="test"`, wie `FakeUnitUnderTestRepository`): `reset()`, `failNext(RuntimeException)`, `lastActor()`, `changeBetweenRequests(clientId, categoryId, typeName)` (erhöht `version`), **Rekorder** `calls()` (Liste der Methodennamen) für „Recht vor Suche“; Name und Einheit kommen aus dem übergebenen `CheckElementType`. Konstruktionsregeln: oopdi ein Konstruktor, Klassen nicht `final`, keine `new`-Erzeugung verwalteter Klassen; `ArchitectureTest` bleibt grün (Domain ohne Jackson/JDBC).

## 5. Anwendungsschicht

`CategoryTypeService` (`@Injectable`, Konstruktor: `CategoryTypeRepositoryPort`, `CategoryRepositoryPort`, `CheckElementTypeRepositoryPort`, `AuthenticationPort`). Rechte prüft der Controller **vor** dem Dienst (`forManager`), der Dienst enthält keine Rechte. Methoden `list(client, categoryPath)`, `assign(client, categoryPath, rawType, Number rawImportance)`, `changeImportance(client, categoryPath, typePath, Number rawImportance, long version)`; Views `CategoryTypeView(name, unit, importance, version)` und `CategoryTypesView(categoryName, items)`.
- **Reihenfolge POST** (Muster `CheckElementTypeService.update`: formal vor Suche): (1) Rechte+Mandant (Controller), (2) Body lesen, (3) formal ohne DB: Typ leer → `CHECK_ELEMENT_TYPE_REQUIRED`, Gewichtung → REQUIRED/OUT_OF_RANGE, **beide Feldfehler in einer Antwort** (Fokus auf das erste Feld im Frontend), (4) Kategorie per `name_key` → 404, (5) Typ per `name_key` im Mandanten → sonst 422 `CHECK_ELEMENT_TYPE_UNKNOWN`, (6) Zuordnung vorhanden → 409, (7) `create`.
- **Reihenfolge PUT:** (1)/(2) wie oben, (3) Gewichtung formal, (4) Kategorie 404, (5) Zuordnung per `findByTypeNameKey` → 404 `CATEGORY_TYPE_NOT_FOUND`, (6) gleicher Wert → aktuellen Stand zurück (AC6, wie `rename`: ohne Versionsprüfung und ohne Schreiben), (7) `version` ungleich → 409, (8) `changeImportance` (der Adapter sichert die Version atomar ab).
- Actor = `authentication.currentUser().username()`; Sortierung `GermanOrder` nach Typname.

## 6. Tests nach „Teststrategie und Tore“

| Ebene | Test | Belegt |
|---|---|---|
| T1 | `ImportanceTest` (null, 0, 1, 10, 11, −1, `2.5`, `Double.NaN`, `BigInteger`), `CategoryTypeServiceTest` (Reihenfolge per Rekorder: Typ-Pflicht+Gewichtung gemeinsam vor Suche, 404 Kategorie, 422 unbekannt/fremd, 409, unveränderter Wert, `VERSION_CONFLICT`, Actor, alphabetisch), JSON-Zahlenlesen (`2.5`, `"5"`, `1e1`, `true`, `null`, fehlend) an Controller-Helfer oder `JsonSupport` | AC2 bis AC7 Fachregeln |
| T2 (Tag `server`) | `CategoryTypeHttpSliceTest`: Rechtematrix je Route (anonym 401, Administrator/Prüfer 403, Passwortwechsel 403, fremder Mandant 404; bei Verbot Body `not-json` und `calls()` leer), CSRF einmal, Fehlerform je Abschnitt 3 mit `field`/`code`/`min`/`max`, Erfolg mit Body ohne `id`, `Location`, Mandantengrenze (Typ eines anderen Mandanten → 422) | S-AUTH, S-CSRF, AC1 bis AC7 |
| T2 | `RouteInventoryTest` um drei Zeilen ergänzen | Routen |
| T3 | **neu `CategoryTypeRepositoryIT`** (Javadoc: Integrationsrisiko = gekoppelte Schema-FKs, atomare Versionierung, SQLSTATE-Abbildung), **3 Methoden unter 15 s**: (1) `constraintsMapToDomainErrors`: doppelt zuordnen → AlreadyExists (`23505`); `Importance.rehydrate(11)` durch den Adapter → IMPORTANCE_OUT_OF_RANGE (`23514`); (2) `foreignSchemaReferencesMapToDomainErrors`: Kategorie von Mandant B mit Typ von Mandant A bzw. umgekehrt über den Adapter (`23503` → 404/422) und direktes `DELETE` von Kategorie/Typ mit Zuordnung scheitert mit `23503` (RESTRICT); (3) `versionedUpdateIsAtomicAndClientScoped`: zwei Threads gleiche `version` → einer gewinnt, einer `VERSION_CONFLICT`; `updated_by`/`updated_at`/`version`; fremder `clientId` liest leer und ändert nichts (`NotFound`) | AC8 |
| T3-Anpassung | `FlywayMigrationsIT` (Historie um V9, Tabellenliste um `categorized_check_element_type`), `MigrationRulesTest` (Dateiliste um V9). Keine neuen Methoden | Migration |
| **Keine IT** | Statuscodes/Fehlerform, Rechtematrix, CSRF, Erfolgsfall mit Body, Namens-/Zahlenregeln, Sortierung, URL-Kodierung (alles Fake/T2/T1); kein `CategoryTypeApiIT` (so in der Story vorgesehen, entfällt) | AGENTS „Nie per IT“ |
| Frontend | siehe Paket F | AC1 bis AC7 UI |

## 7. Arbeitspakete (Reihenfolge: B1 → B2 → F; F startet nach grünem Slice-Test B2; Backend-Pakete nacheinander)

| Paket | Inhalt und Dateien | Abgrenzung / Läufe |
|---|---|---|
| **B1** Persistenz | `V9__…sql`; `CategoryTypeRepositoryPort`, `JdbcCategoryTypeRepository`; Domain (`Importance`, `CategoryTypeAssignment`, `CategoryTypeAlreadyExistsException`); `FakeCategoryTypeRepository`; `TestApplication.categoryTypeRepository()`; `CategoryTypeRepositoryIT`, `FlywayMigrationsIT`, `MigrationRulesTest`, `ImportanceTest` | Kein Dienst, kein HTTP. Läufe: gezielt Unit (`ImportanceTest`, `MigrationRulesTest`, `ArchitectureTest`), IT-Klassen `CategoryTypeRepositoryIT` und `FlywayMigrationsIT` je einmal, am Ende Unit-Suite ohne `integration,server` |
| **B2** Dienst/HTTP | `CategoryTypeService`, `CategoryTypeController` (`PATH`, `list/create/changeImportance`, Zahlen-Helfer), `HttpServer` (Konstruktor + drei `apiAccess`-Zeilen), `CategoryTypeServiceTest`, `CategoryTypeHttpSliceTest`, `RouteInventoryTest` | Kein Docker. Server-Tests höchstens zweimal (gezielt, final); Bericht nennt die Zahl |
| **F** Frontend (ein Auftrag, nach (d) zuerst Sandbox) | `api/categoryTypes.ts`; `features/categories/CategoryDetailPage.tsx`, `CategoryTypesSection.tsx` (Liste, Inline-Ändern, Zuordnen-Formular mit `FilterCombobox` „Name (Einheit)“, `useSubmit`, `useFocusFirstError`, Overrides `categoryTypeFieldErrorOverrides`); Listenlink in `CategoriesPage`; Route in `router.tsx`; `sandbox/registry.tsx` + Fake (`FakeCategoryBackend` um Zuordnungen erweitern, nur belegte Formen), Szenarien: leer, zwei Zuordnungen, keine Typen im Mandanten, 409 vorhanden, 422 unbekannt, 422 Gewichtung, `VERSION_CONFLICT`, 404 Kategorie/Typ, 503; `de.json` (`categories.detail.*`, `categories.types.*`) und Titel-Schlüssel; Tests (`CategoryTypesSection.test.tsx`, `CategoryDetailPage.test.tsx` mit 1 bis 2 fetch-Mock-Verdrahtungstests, `i18n.test.ts`); Rauchtest-Abschnitt im Skript | Fehlercodes exakt aus Abschnitt 3. Rauchtest: Happy Path (Typ per Oberfläche anlegen, Kategorie über Link öffnen, zuordnen „Neu zugeordnet“, Gewichtung ändern, Fokus zurück), Fehlerpfad (Gewichtung 11 oder leer, Fokus ins Feld), 320 px; der Entwickler führt ihn selbst aus (Regel (c)); Gegenprobe nur für das neue Inline-Änderungsmuster (Kopie) |

Review (unabhängig, nur lesend, eine Runde) nach B2: erste Zuordnungsentität, neue Migration. Prüfpunkte: `client_id` in jeder SQL, Abbildung `23503/23514/23505`, Tests, die nie rot werden können (Schutz testweise entfernen), Rechte vor Suche.

## 8. Risiken und Invarianten

- **Mandantengrenze:** jede Lese-/Schreib-SQL über `check_schema.client_id`; Typ und Kategorie werden vor dem Insert über mandantengefilterte Suche gefunden, die gekoppelten FKs sind die zweite Sperre. Fremder Typ per Name = 422, nie Treffer (AC5).
- **version:** Antworten tragen `version`; `PUT` verlangt sie; Prüfung bei Gleichstand der Gewichtung entfällt bewusst (AC6), sonst immer atomar im `UPDATE … WHERE version`.
- **Fail-closed:** Rechte vor Body und Suche (Rekorder); `SQLException` → 503 ohne Details; keine Id in Pfad, Body, Antwort, Optionen oder Meldungen.
- **Sortierung** in der Anwendung (`GermanOrder`), nicht in SQL. Zähler „(n)“ = Länge der Antwortliste.
- **Route `…/categories/new`** vs. Detailroute: reservierter Name `new` schützt; Test, dass `/categories/new` weiter das Anlegen öffnet.
- **Offene Datenschutz-/Fachfrage nicht blockierend:** Bedeutung des Hilfetexts zur Gewichtung (Story, Frage Auftraggeber); die Texte bleiben i18n-Schlüssel und sind später änderbar.

## 9. Folgen für die Story (vom Product Owner nachzuziehen, nicht vom Architekten geändert)

Neues Format (`_vorlage.md`, Spalte „Ebene“); Annahme „Detailansicht aus US-2.17“ ersetzen durch „Detailseite dieser Story (Abschnitt 1)“, Größe `groß`; Prüftabelle: `CategoryTypeApiIT` → `CategoryTypeHttpSliceTest` (T2) und `CategoryTypeRepositoryIT` (T3, 3 Methoden); `CategorizedCheckElementTypeRepositoryIT` → `CategoryTypeRepositoryIT`; `CategoryTypeServiceTest` benennt Gewichtung zusätzlich `ImportanceTest`; `CategoryTypesSection.test.tsx › zeigt Zuordnen nur mit Pflegerecht` wird `CategoryDetailPage.test.tsx › Prüfer sieht Forbidden`; AC3 nennt zusätzlich `CHECK_ELEMENT_TYPE_REQUIRED`, AC4 `CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED` am Feld `checkElementType`; Feldnamen `checkElementType`, `importance`; Fragen an den Architekten sind hiermit beantwortet.
