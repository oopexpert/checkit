# Design E4 Teil 2: Prüfungen und Bewertungen (US-4.8 bis 4.21)

Stand: 2026-12-10, Architekt. Grundlagen: `story-schnitt-teil2.md`, `entscheidungen.md`, `design-US-4.1.md` (Kopie/Version, Muster V15/V16), `Transactions`, `ClientContextResolver`, `RequiredRatings`. Kein Code; Paket `de.oopexpert.checkit` kurz `…`. Die Code-Namen unten sind **verbindlich** (Backend = Frontend).

## 1. Kernentscheidungen

| Thema | Entscheidung | Begründung |
|---|---|---|
| Kennung der Prüfung | **UUID v4**, vom Browser je Anlegevorgang erzeugt; Spalte `public_id uuid`, global eindeutig; in der Oberfläche nur als Adressteil (`/checks/:check`), nie angezeigt | nicht ratbar (122 Bit), keine Zähler-Sperre je Mandant, dient zugleich als Idempotenz-Schlüssel; keine DB-Id nach außen |
| Idempotenz Anlegen | `PUT /api/clients/{client}/checks/{check}` mit Body `{profile}`: 201 neu, 200 Wiederholung (gleicher Ersteller, gleiches Profil, gleiche Antwort); anderer Ersteller oder anderes Profil: 409 `CHECK_ID_IN_USE` | eine Entscheidung für Wiederholung (US-4.9 AC4) und Adresse; keine Schlüsseltabelle |
| Idempotenz Schreiben | **Natürlich**: jeder Schreibvorgang ist `PUT` auf den Zielzustand (Menge, Wert, Begründung; Leeren = `null`); kein Schlüssel je Schreibvorgang | Wiederholung ändert nichts (US-4.12 AC2, US-4.20 AC4); „letzter Stand gewinnt“ |
| Abschließen/Wieder-Öffnen/Löschen | `POST /completion`, `DELETE /completion`, `DELETE /checks/{check}`; Wiederholung ergibt 409 `CHECK_COMPLETED` / `CHECK_NOT_COMPLETED` / 404 (laut Story, nicht idempotent) | Story-AC5 verlangt den Fehler |
| Tabellenname | `check_record` (`check` ist in SQL reserviert); Klasse `Check` | Glossar bleibt |
| Sperre | **eine Zeile `check_record … FOR UPDATE` als erste Anweisung jeder Schreib- und Zustandsoperation**; READ COMMITTED (`Transactions.run`) | serialisiert Menge/Wert/Begründung/Abschluss/Löschen je Prüfung; nach der Sperre sieht jede Anweisung den festgeschriebenen Stand |
| Lesen | Struktur + Werte in **einer** `runReadOnly`-Transaktion (REPEATABLE READ) | konsistente Ansicht ohne Sperre; `runSnapshot` wird nicht gebraucht |
| Ersteller | `created_by varchar(30)` = Anmeldename (wie `released_by`) | Ersteller bleibt lesbar, auch wenn der Benutzer verschwindet |
| Eigentum | Typ `CheckScope(clientId, ownerOrNull)` ist **erster Parameter aller Port-Methoden**; Prüfer: `owner = Anmeldename`, Manager: `null`; ein SQL-Fragment `OWNER_FILTER` im Adapter | Eigentum kann nicht vergessen werden (Typ), steht an einer Stelle |
| Notwendige Bewertungen | Quelle `RequiredRatingSource` aus den **`release_*`-Tabellen der Version** der Prüfung (Namen, ohne Ids) -> `RequiredRatings.compute`; zusätzlich **natürliche Sortierung** (`NaturalNameOrder`, Domäne) statt `germanOrder` | eine Berechnung für Entwurf und Version; `compute` bleibt unverändert, Sortierung der Prüfung setzt neu |
| Adressen innerhalb der Prüfung | Prüfobjekt-, Prüfmerkmaltyp- und Qualitätsmerkmaltypname (URL-kodiert); Namen sind je Entwurf eindeutig (V6 bis V13, Beleg im B-Paket prüfen) und daher je Version | keine Ids im Pfad |

## 2. Datenmodell, Migrationen (nur neue Tabellen; Muster V15/V16: Kinder tragen die Versions-Ids, zusammengesetzte FK, `ON DELETE RESTRICT`)

**V18 (US-4.9)** `check_record`: `id bigint identity PK`; `client_id bigint NOT NULL REFERENCES client(id)`; `public_id uuid NOT NULL UNIQUE`; `profile_release_id`, `schema_release_id` NOT NULL mit FK `(profile_release_id, schema_release_id) -> profile_release(id, schema_release_id)` (vorhanden); `created_by varchar(30) NOT NULL`; `created_at timestamptz NOT NULL DEFAULT now()`; `state varchar(9) NOT NULL DEFAULT 'OPEN' CHECK (state IN ('OPEN','COMPLETED'))`; `completed_at timestamptz NULL`, `CHECK ((state='COMPLETED') = (completed_at IS NOT NULL))`; `UNIQUE (id, profile_release_id, schema_release_id)`; Indizes `(client_id, created_at DESC)`, `(profile_release_id)`. Der Mandant der Version ist per DB nicht erzwingbar (`profile_release` hat kein `client_id`): der `INSERT … SELECT` filtert über `profile_release -> check_schema.client_id=?` (Mandantenfilter, T3-Beleg).

**V19 (US-4.12)**
- `check_item` (je Prüfmerkmal = Prüfobjekt × Zuordnung): `check_id`, `profile_release_id`, `schema_release_id`, `unit_id`, `categorized_check_element_type_id`, `quantity numeric NULL`, `reason varchar(500) NULL`; PK `(check_id, unit_id, categorized_check_element_type_id)`; `CHECK (quantity IS NULL OR (quantity >= 0 AND quantity <= 1000000 AND scale(quantity) <= 6))`; `CHECK (reason IS NULL OR length(btrim(reason)) BETWEEN 1 AND 500)`. FK: `(check_id, profile_release_id, schema_release_id) -> check_record(id, …)`; `(unit_id, schema_release_id) -> release_unit_under_test(id, schema_release_id)`; `(categorized_check_element_type_id, schema_release_id) -> release_categorized_check_element_type(id, schema_release_id)`. Zeile entsteht beim ersten Setzen von Menge oder Begründung, wird nie einzeln gelöscht (Menge bleibt stehen, F-E4-5).
- `check_rating` (x): `check_id`, `profile_release_id`, `schema_release_id`, `unit_id`, `categorized_check_element_type_id`, `quality_element_type_id`, `value numeric NOT NULL CHECK (value >= 0 AND scale(value) <= 6)`; PK `(check_id, unit_id, categorized_check_element_type_id, quality_element_type_id)`; FK `(check_id, profile_release_id, schema_release_id) -> check_record(id, …)` (Version), `(check_id, unit_id, categorized_check_element_type_id) -> check_item` (eine Bewertung braucht die Zeile des Prüfmerkmals) und `(quality_element_type_id, profile_release_id) -> release_quality_element_type(id, profile_release_id)`. **Kein `ALTER` an V16** (Verzicht auf `release_quality_element`-FK, weil dort kein `UNIQUE (id, profile_release_id)` besteht). Zeile = Bewertung erfasst; Leeren löscht die Zeile.
- **Nicht per DB möglich:** `value <= quantity` (zeilenübergreifend; Dienst unter der Sperre) sowie „Prüfobjekt und Zuordnung haben dieselbe Kategorie“ und „Zuordnung × Qualitätsmerkmaltyp ist eine notwendige Bewertung“ (Zeile in `release_quality_element`): beides prüft der `INSERT … SELECT` selbst per Join (0 Zeilen = `CHECK_ITEM_NOT_FOUND`, auch für Fremdes/Entwurf). Die Version ist per FK erzwungen: nichts kann auf Zeilen einer anderen Version zeigen (T3-Beleg). `MigrationRulesTest`: Dateiliste um V18/V19, Regel wie V15/V16 (nur `create table`/Index, benannte Constraints, jede FK-Spalte indiziert) auf beide anwenden.
- **Kaskade:** Mandant löschen (US-4.10/`deleteWithSchema`): nach `lockClientAndSchemas` neu `lockClientChecks` (`SELECT … FROM check_record WHERE client_id=? FOR UPDATE`, wartet auf laufende Schreiber), dann `deleteClientCheckRatings`, `deleteClientCheckItems`, `deleteClientChecks` **vor** `deleteClientReleaseQualityElements`; jede Anweisung einzeln aufrufbar, über `check_record.client_id` gefiltert; `countContent` ergänzt Prüfungen und erfasste Bewertungen. Prüfung löschen (US-4.19): dieselben drei Anweisungen mit `check_id`. Lockreihenfolge überall Mandant -> Prüfung.

## 3. API (unter `/api/clients/{client}`; Fehlerform wie bisher; Zahlen als String mit Punkt)

| Route | Recht | Antwort |
|---|---|---|
| GET `/checkable-profiles` (US-4.8, **neue** Route statt Lockerung von `/profiles`) | `forMember` | `[{name, releaseNumber, releasedAt, hasRequiredRatings}]`, nur freigegebene Profile; `/profiles` und Vorschau bleiben `forManager` |
| GET `/checks` (Filter `?state=OPEN\|COMPLETED&profile=<Name>`) | `forMember` + Eigentum | `{checks:[{check, profile, releaseNumber, createdAt, createdBy, state, completedAt}]}` absteigend nach `createdAt`; `createdBy` nur für Manager |
| PUT `/checks/{check}` Body `{profile}` | `forMember` | 201/200 wie oben |
| GET `/checks/{check}` | `forMember` + Eigentum | Kopf + `units[{name, category, items[{checkElementType, unit, defaultQuantity, quantity, reason, ratings[{qualityElementType, value, state}]}]}]` + `summary{total, rated, missing, reasonedItems, zeroQuantityItems}`; `state` je Bewertung: `RATED`, `REASONED`, `QUANTITY_ZERO`, `MISSING` |
| PUT `/checks/{check}/units/{unit}/items/{item}/quantity` Body `{quantity}` | wie oben | 200 + `item`-Ausschnitt (neuer Stand) |
| PUT `…/items/{item}/ratings/{quality}` Body `{value}` (`null` = zurücknehmen) | | 200 + `item` |
| PUT `…/items/{item}/ratings` Body `{values:{<quality>:<value|null>}}` (Sammelklick, **eine** Transaktion, alles oder nichts) | | 200 + `item` |
| PUT `…/items/{item}/reason` Body `{reason}` (`null` = löschen) | | 200 + `item` |
| POST `/checks/{check}/completion`; DELETE `/checks/{check}/completion` (nur `forManager`-Rolle); DELETE `/checks/{check}` | | 200 + Kopf/`summary`; 204 |

Fehler (verbindlich, exakt so im Frontend): 401/403/404 `CLIENT_NOT_FOUND` zentral; 403 `FORBIDDEN` (Administrator; Prüfer löscht Abgeschlossene; Prüfer öffnet wieder); 404 `CHECK_NOT_FOUND` (fremde, fehlende, **nicht als UUID lesbare** Kennung im Pfad), `CHECK_ITEM_NOT_FOUND`, `PROFILE_NOT_FOUND`; 409 `CHECK_COMPLETED`, `CHECK_NOT_COMPLETED`, `PROFILE_NOT_RELEASED`, **`CHECK_ID_IN_USE`** (neu); 422 `NO_REQUIRED_RATINGS`; 422 `VALIDATION_FAILED` Feld `quantity`/`value`/`reason`/`profile`/`check` (nicht-UUID im PUT-Pfad: Feld `check`, Code `INVALID_ID`) mit den Codes der Story (`VALUE_ABOVE_QUANTITY` Parameter `quantity`; `QUANTITY_BELOW_VALUES` Parameter `minimum`, `qualityElementType`). Verletzung `23505` (Wettlauf `public_id`) wird im Adapter zu Wiederholungs-/`CHECK_ID_IN_USE`-Logik, `23503` zu `PROFILE_NOT_FOUND` (Mandant im Zug gelöscht); alles Übrige 500 ohne Wirkung. Sitzungsablauf: unverändert zentral (401 `SESSION_EXPIRED`, CSRF-Nachweis je Mutation frisch holbar); keine Anlegekennung in Listen.

## 4. Rechte und Eigentum

`ClientContextResolver.forMember` (Administrator 403, Nichtmitglied 404 `CLIENT_NOT_FOUND`) steht **vor** jeder Suche (Rekorder-Fake, T1). Neu `CheckAccess` (application, `@Injectable`): `scope(ClientRef, currentUser)` -> `CheckScope`; `requireManager(ref)` für Wieder-Öffnen. Der Adapter hängt `OWNER_FILTER` (`AND (?::varchar IS NULL OR created_by = ?)`) an jede Anweisung, die eine Prüfung per `public_id` sucht; ein Treffer von 0 Zeilen heißt immer `CHECK_NOT_FOUND` (kein Hinweis auf fremde). Löschen durch Prüfer: `delete(scope, check, mayDeleteCompleted)` lockt, liest den Zustand, wirft `AccessDeniedException` bei Abgeschlossen und `!mayDeleteCompleted` (atomar).

## 5. Nebenläufigkeit (alle Operationen: Sperre der Prüfungszeile zuerst, danach Zustand prüfen)

| Wettlauf | Ablauf |
|---|---|
| Menge ändern gegen Bewerten (F-E4-7) | beide sperren dieselbe Zeile: seriell; die zweite sieht den festgeschriebenen Stand: `QUANTITY_BELOW_VALUES` bzw. `VALUE_ABOVE_QUANTITY` |
| Abschließen gegen Schreiben | Schreiber erst: Abschluss zählt ihn mit; Abschluss erst: Schreiber findet `COMPLETED` -> 409 `CHECK_COMPLETED` ohne Wirkung (US-4.17 AC4) |
| Wieder-Öffnen/Löschen gegen Schreiben | gleiche Sperre; Löschen zuerst: Schreiber findet 0 Zeilen -> 404 |
| Anlegen gegen Anlegen (gleiche UUID) | `INSERT … ON CONFLICT (public_id) DO NOTHING`; Verlierer liest die Zeile und antwortet Wiederholung (200) oder `CHECK_ID_IN_USE` |
| Anlegen gegen Mandant löschen | Mandantenlöschung sperrt `client` zuerst; Anlegen schlägt mit 0 Zeilen/`23503` fehl: `PROFILE_NOT_FOUND` |
| Mandant löschen gegen Schreiber | `lockClientChecks` wartet auf Schreiber; danach Löschkette (Reihenfolge Abschnitt 2) |

Rechenregeln in der Domäne (T1, keine DB): `CheckItemRules.setQuantity(state, newQuantity)` (Grenzen 0 bis 1.000.000, 6 Nachkommastellen, `QUANTITY_BELOW_VALUES` bei kleiner als größtes x, Menge 0 löscht x=0-Zeilen) und `setValue(state, name, value|null)`/`setValues(...)` (`QUANTITY_REQUIRED`, `VALUE_ABOVE_QUANTITY`, Menge 0 und x=0: kein Eintrag). Der Adapter ruft sie **innerhalb** der gesperrten Transaktion über `CheckRepositoryPort.mutate(scope, check, ItemKey, ItemMutation)` (`ItemMutation` = Domänen-Funktion `ItemState -> ItemChange`); Fake und Adapter nutzen dieselbe Funktion.

## 6. Domäne (rein, T1)

`CheckSheet.of(head, RequiredRatings, entries)` baut die sortierte Struktur (`NaturalNameOrder`: Ziffernfolgen numerisch, ohne Groß-/Kleinschreibung: „WC 2“ vor „WC 10“, innere Ebenen ebenso), `RatingState` je Bewertung (`RATED` > `QUANTITY_ZERO` (Menge 0) > `REASONED` (Begründung am Prüfmerkmal) > `MISSING`), `CheckSummary` (`total`, `rated`, `missing`, `reasonedItems` = Prüfmerkmale mit Begründung und mindestens einer Bewertung `REASONED`, `zeroQuantityItems`), Fortschritt „erledigt“ = nicht `MISSING`. Abschlusshinweis = `CheckSummary` (kein zweiter Rechenweg).

## 7. Paketschnitt und Arbeitspakete

| Schicht | Neu (alle Pakete unter `…`) |
|---|---|
| Domäne `domain` | `Check` (Kopf-Record), `CheckState`, `CheckScope`, `CheckSheet`, `CheckSummary`, `RatingState`, `NaturalNameOrder`, `CheckItemRules`, `ItemState`/`ItemChange`/`ItemKey`; Ausnahmen `CheckCompletedException`, `CheckNotCompletedException`, `ProfileNotReleasedException`, `NoRequiredRatingsException`, `CheckIdInUseException` |
| Port (Wurzel, Profil `port`) | `CheckRepositoryPort`: `create`, `list`, `loadSheet`, `mutate`, `complete`, `reopen`, `delete`; `ProfileReleaseRepositoryPort.findCheckable(clientId)` (SQL `EXISTS` für `hasRequiredRatings`) |
| Adapter `adapters.outbound.persistence` | `JdbcCheckRepository` (jede Anweisung package-private statisch, einzeln aufrufbar; `delete*`-Anweisungen werden von `JdbcClientRepository` wiederverwendet, eine Quelle) |
| Dienst `application` | `CheckAccess`, `CheckService` (anlegen, Liste, Ansicht, löschen), `CheckEntryService` (Menge/Wert/Begründung/Sammelwerte), `CheckLifecycleService` (abschließen, wieder öffnen) |
| HTTP | `CheckableProfilesController`, `CheckController`, `CheckEntryController`; `HttpServer.registerCheckRoutes`; `ExceptionMapper` (fünf Ausnahmen) |
| Test | `FakeCheckRepository` (Rekorder, `reset()`, in `TestApplication.resetFakes()`; **ruft dieselben Domänenfunktionen** wie der Adapter, bildet Sperre nicht nach); Erweiterung `FakeProfileReleaseRepository` |

Konfliktstellen (nie parallel): Migrationsliste/`MigrationRulesTest`, `HttpServer`, `ExceptionMapper`, `RouteInventoryTest`, `TestApplication`, `JdbcClientRepository`, `JdbcCheckRepository`, `router.tsx`, `de.json`, `sandbox/registry.tsx`, `smoke.mjs`, `INDEX.md`. Backend nacheinander, Frontend darf parallel zu fremdem Backend.

| Story | Backend | Frontend | T3 (nur Integrationsrisiko, Javadoc nennt es) | Review |
|---|---|---|---|---|
| 4.8 klein | `findCheckable`, Controller, Route, Fake | Seite „Neue Prüfung“, Rauchtest (ein Auftrag) | keine eigene; ein Assert der Profilliste in `CheckRepositoryIT` (4.9) belegt das `EXISTS`-SQL | nein |
| 4.9 groß | **B1** V18, Domäne (`Check`, `CheckScope`), Port `create/list`, Adapter, Fake, `CheckAccess`, `CheckService`; **B2** Controller, `ExceptionMapper`, Routen, Slice-Tests, IT, `startup` einmal (neue Port-/Adapter-/Fake-Klassen) | Liste, Anlegen (UUID im Browser), Übersichtsrumpf | `CheckRepositoryIT` (neu, 2 Methoden): (1) `createIsIdempotentUnderRace` (zwei Verbindungen, gleiche `public_id`: eine Zeile, Verlierer erhält Wiederholung bzw. `CHECK_ID_IN_USE`), (2) `statementsAreClientScoped` (jede Anweisung mit fremdem Mandanten und aktueller Kennung wirkungslos; Prüfer-Eigentum je Anweisung; `findCheckable`) | **ja** (Eigentum, Migration) |
| 4.10 klein | `lockClientChecks`, Löschanweisungen, `countContent` | Zählertext im Dialog | 1 Methode in `ClientRepositoryIT`: Löschkette mit Prüfung, Items, Bewertungen; Rollback bei Fehler in der letzten Anweisung | nein |
| 4.11 mittel | `loadSheet` (4 Leseanweisungen auf `release_*` in `runReadOnly`), `CheckSheet`, `NaturalNameOrder`, `GET /checks/{check}` | Übersicht (Struktur) | keine (Join-SQL: Assert in 4.12-IT) | nein |
| 4.12 groß | **B1** V19, `CheckItemRules`, `mutate` (Sperre, `INSERT … SELECT … ON CONFLICT DO UPDATE`), Fake; **B2** `CheckEntryService/Controller`, Routen, Slice-Tests; T1 vollständig für alle AC-Fälle | – | `CheckRepositoryIT` +2: (a) `mutateSerializesWithQuantityChange` (Verbindung hält die Sperre, zweite blockiert, danach `QUANTITY_BELOW_VALUES`), (b) `foreignVersionRowsAreRejected` (`23503` bei Zeile einer anderen Version/Kategorie-Join 0 Zeilen) | **ja** (Nebenläufigkeit, Migration) |
| 4.13 bis 4.16 | Sammel-PUT in 4.14 (Teil von 4.12-Vertrag; Slice-Test), `reasonedItems`-Zählung in 4.15 (T1) | Erfassungsbildschirm und Folgen | keine | nein |
| 4.17 groß | `complete` (Sperre, Zählung mit `CheckSummary`, Zustandswechsel), `CheckLifecycleService` | Zusammenfassung, Ansicht | `CheckRepositoryIT` +1: `completeExcludesConcurrentWrite` (Schreiber hält Sperre, Abschluss wartet, danach genau eines von beiden) | **ja** |
| 4.18 klein | `reopen` (Manager, `CHECK_NOT_COMPLETED`) | Knopf | keine (Sperre schon belegt) | nein |
| 4.19 mittel | `delete` (Sperre, drei Anweisungen, `mayDeleteCompleted`) | Dialog mit Zahl | 1 Methode: Löschen mit Rollback bei Fehler der letzten Anweisung (neuer Rollback-Pfad, schmal) | nein |
| 4.20 groß | nur Slice-Test „Wiederholung ändert nichts“ (PUT zweimal) | IndexedDB-Schicht, Sendewarteschlange | keine | nein |

Gegenproben (je Story höchstens zwei, Schutzmechanismen): 4.9 `OWNER_FILTER` entfernen (Slice) und Mandantenfilter einer Anweisung (IT); 4.12 Sperre entfernen (IT (a)) und `QUANTITY_BELOW_VALUES`-Prüfung entfernen (T1); 4.17 Zustandsprüfung nach der Sperre entfernen (IT).

## 8. Frontend-Hinweise

- **IndexedDB nativ, dünn** (`pendingStore.ts`, ca. 80 Zeilen, Promise-Wrapper) hinter einer Schnittstelle `PendingStore` (`put`, `list(check)`, `remove`, `clearUser`); Test in jsdom mit `fake-indexeddb` (nur devDependency, `import 'fake-indexeddb/auto'`); Sandbox und Seitentests nutzen eine In-Memory-Implementierung. Keine Bibliothek (`idb`/Dexie): Bedarf ist ein Store mit vier Operationen. Schlüssel `client|user|check|field`, Eintrag `{op, value, seq, savedAt}` (letzter Stand je Feld gewinnt, `seq` ordnet Menge vor Werten); nie Token, Nachweis oder Passwort.
- **Zustand des Erfassungsbildschirms:** Reducer je Feld `idle | local | sending | saved | rejected(code)`; Hook `useCheckAutosave(check, deps)`: Blur/Enter schreiben zuerst in `PendingStore`, dann sendet eine **serielle** Warteschlange je Prüfung (Menge vor Werten, ein Vorgang je Feld in Flug). Statuszeile `role="status"` aggregiert (`Wird gespeichert`, `Gespeichert`, `Nur auf diesem Gerät gespeichert`, `Sitzung abgelaufen`). Antwort `item` ersetzt den Feldstand (Server ist Quelle für `state`). Fehlerklassen: Netz/`BACKEND_UNREACHABLE`/`SESSION_EXPIRED` -> lokal behalten, später senden; `VALIDATION_FAILED`, `CHECK_COMPLETED`, 404 -> verwerfen und anzeigen (nicht endlos wiederholen). Vor US-4.20 (US-4.13) ohne Speicher, aber mit derselben Warteschlange, damit 4.20 nur den Speicher einhängt.
- **Neue Prüfung:** UUID per `crypto.randomUUID()` beim Öffnen der Karte erzeugt, bei Wiederholung (Doppelklick, Netz) wiederverwendet; neue Kennung erst nach Erfolg/bewusstem zweiten Klick. **Sandbox:** `fakeCheckBackend.ts` (nur belegte Formen, Fehlercodes exakt wie Abschnitt 3), Szenarien: Liste leer/gefüllt, Übersicht offen/abgeschlossen, Erfassung (leer, teilbewertet, Menge 0, Begründung, `VALUE_ABOVE_QUANTITY`, Netz fehlt, Sitzung abgelaufen), Zusammenfassung mit/ohne Lücken; axe in `registry.test.tsx`.

## 9. Risiken

(1) Namen in Pfadsegmenten (Leerzeichen, `/`, `%`): Slice-Test mit `WC 1`, `Müll/Eimer`-artigem Namen (Javalin und `encodeURIComponent`); falls Javalin `%2F` ablehnt, Namensregeln prüfen statt Ids einzuführen. (2) `scale()` in `CHECK` braucht PostgreSQL 13+ (Image prüfen). (3) Zeilensperre je Prüfung serialisiert auch lesende Mutationsfolgen eines Prüfers: bei Autospeichern einzelner Felder mehrere kurze Transaktionen, unkritisch. (4) Fake ohne Sperre belegt Nebenläufigkeit nicht: nur die IT-Methoden oben. (5) `RequiredRatings` sortiert `germanOrder`; die Prüfung sortiert selbst natürlich (zwei Ordnungen im Code, bewusst, gekennzeichnet). (6) Anmeldename als Eigentum: Umbenennung von Benutzern gibt es nicht (Annahme, vor 4.9 gegen `UserAdministration` prüfen).

## 10. Offene fachliche Fragen (einzeln zu stellen)

1. **Zählung „begründet nicht bewertet“:** Ein Prüfmerkmal zählt (m), wenn es eine Begründung hat und mindestens eine seiner Bewertungen dadurch nicht fehlt. Empfehlung: ja (sonst würden vollständig bewertete Prüfmerkmale mit alter Begründung mitgezählt).
2. **Abschließer festhalten:** Soll die Prüfung speichern, WER sie abgeschlossen hat (nicht nur wann), und bleibt dies nach Wieder-Öffnen als Spur? Empfehlung: nein, nur Abschlusszeitpunkt (nicht verlangt; Nachrüsten per Migration möglich); Wieder-Öffnen löscht den Zeitpunkt.
3. **Begründung bei vollständig bewerteten Prüfmerkmalen:** Bleibt eine einmal erfasste Begründung gespeichert, wenn später alle Bewertungen erfasst werden? Empfehlung: ja, bleibt gespeichert, wird aber nirgends als „begründet nicht bewertet“ gezählt.

## 11. Abweichungen von den Story-Annahmen

Neue Route `/checkable-profiles` statt Lockerung von `/profiles` (Annahme 1 sagt „Mitglieder lesen die Profilliste“: Profilliste und Vorschau bleiben Manager-only, kleinere Angriffsfläche); Anlegekennung ist die Adresse der Prüfung (global eindeutig, nicht „je Ersteller“; US-4.9 AC14) und Anlegen ist `PUT`; keine Prüfungsnummer; Sammelklick als ein Sammel-PUT mit expliziten Werten (Browser berechnet die leeren Felder); neue Codes `CHECK_ID_IN_USE`, `INVALID_ID`; nicht lesbare UUID im Pfad = 404 `CHECK_NOT_FOUND`; Tabelle `check_record`.