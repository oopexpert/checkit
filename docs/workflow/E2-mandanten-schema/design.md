# E2 Design (Architekt)

Stand: 2026-12-06. Status: Entwurf zur Abnahme durch Product Owner und Agile Manager. Grundlage: `story-schnitt.md`, `altsystem-schema-modell.md` (Abschnitt 3, übernommen; hier nur Abweichungen begründet), `spike-rollenvergabe.md` (Abschnitt 8, **Variante C**, `security:1.1.0`), `MigrationRulesTest`, `ExceptionMapper`. Bezeichner nach Glossar (`strategy.md`).

## 1. Flyway-Reservierung

Aktuell vorhanden: `V1__app_metadata`. Nummern sind **fest je Story vergeben** (Antwort auf Frage 2 des Story-Schnitts); keine Story nimmt eine andere Nummer.

| Story | Migration | Tabellen | Abhängigkeit im Schema |
|---|---|---|---|
| 2.7 | `V2__authority_ref` | `authority_ref` | – |
| 2.8 | `V3__user_directory` | `user_directory` | – |
| 2.9 | `V4__client` | `client`, `check_schema` | – |
| 2.10 | `V5__assignment_log` | `assignment_log` | keine FK auf `client` (Schnappschuss) |
| 2.17 | `V6__category` | `category` | `check_schema` (V4) |
| 2.19 | `V7__check_element_type` | `check_element_type` | `check_schema` (V4) |
| 2.21 | `V8__unit_under_test` | `unit_under_test` | `category` (V6) |
| 2.23 | `V9__categorized_check_element_type` | `categorized_check_element_type` | V6, V7 |
| 2.24 | `V10__check_element` | `check_element` | V8, V9 |
| alle übrigen | keine | Umbenennen, Ändern, Löschen, Zuordnen nutzen vorhandene Tabellen | – |

Regeln: (1) Reserve `V11`–`V19` für Nachträge; vergibt nur der Architekt durch Eintrag in dieser Tabelle. (2) Eine angewendete Migration wird nie geändert; Korrektur = neue Nummer. (3) Lücken sind erlaubt, doppelte Nummern verbietet `MigrationRulesTest`; er verbietet auch jeden Text `sec_`, `security_`, `flyway_` in einer SQL-Datei, auch in Kommentaren und Namen (z. B. kein Spaltenname mit Endung `sec_`). (4) Flyway läuft ohne `outOfOrder`; ein lokales Compose-Volume mit späterer Nummer vor einer früheren (parallele Stories) meldet einen Validierungsfehler: `docker compose down -v` (Greenfield, Testcontainers immer frisch). (5) Eine Story liefert Migration und Repository-Test (Constraints einzeln provoziert, SQLSTATE `23505`/`23503`/`23514` auf Fachfehler abgebildet) gemeinsam. (6) Dateiname `V<n>__<slug>.sql`, nur Kleinbuchstaben, Ziffern, Unterstrich.

## 2. Datenmodell

### 2.1 Gemeinsame Regeln

- Fachtabellen (`client`, `check_schema`, `category`, `check_element_type`, `unit_under_test`, `categorized_check_element_type`, `check_element`): `id bigint generated always as identity` (nie in Oberfläche oder Adresse), `created_at`, `updated_at timestamptz not null default now()`, `created_by`, `updated_by varchar(30) not null` (Anmeldename als Text, **kein** FK, Benutzer sind löschbar), `version bigint not null default 0` (Optimistic Locking; Umbenennen/Ändern sendet die `version`).
- Namen: `name varchar(100) not null` (getrimmt, 1 bis 100, kein `/`, `\`, Steuerzeichen) und `name_key varchar(200) not null`. **Abweichung** von `lower(name)`-Index (Altsystem-Vorschlag 3.3): Die Anwendung bildet `name_key` (trim, NFC, `toLowerCase(Locale.ROOT)`, wie `Username.normalize`) und prüft vorab genau damit; Unique-Index auf `name_key` fängt nur den Wettlauf. So stimmen Vorabprüfung und Index immer überein (Java und PostgreSQL kleinschreiben Sonderfälle verschieden).
- Alle Fremdschlüssel `ON DELETE RESTRICT`, jede FK-Spalte indiziert. Kaskaden sind benannte Fachoperationen in einer Transaktion (`UnitOfWorkPort`).
- Listen sortiert **in der Anwendung** mit `Collator` für Deutsch, Nachrang `name` (unabhängig von der Datenbank-Kollation des Images).

### 2.2 Tabellen

| Tabelle | Fachliche Spalten | Constraints |
|---|---|---|
| `client` | `name`, `name_key` | `UNIQUE (name_key)` (global) |
| `check_schema` | `client_id` | `UNIQUE (client_id)`, FK `client`; **kein Name in E2** (**Abweichung**: ein Prüfschema je Mandant laut Roadmap; Spalte `name` und Wegfall der Eindeutigkeit kommen mit E6). Entsteht **mit dem Mandanten** in derselben Transaktion (Antwort auf Frage 1: bei 2.9, nicht erst 2.17) |
| `category` | `check_schema_id`, `name`, `name_key` | `UNIQUE (check_schema_id, name_key)`, `UNIQUE (id, check_schema_id)` |
| `check_element_type` | `check_schema_id`, `name`, `name_key`, `unit varchar(20) null` | `UNIQUE (check_schema_id, name_key)`, `UNIQUE (id, check_schema_id)`, `CHECK (unit IS NULL OR char_length(unit) BETWEEN 1 AND 20)` |
| `unit_under_test` | `check_schema_id`, `category_id`, `name`, `name_key` | `UNIQUE (check_schema_id, name_key)` (je Schema, nicht je Kategorie), `UNIQUE (id, category_id)`, FK `(category_id, check_schema_id)` → `category(id, check_schema_id)`; Kategorie unveränderlich (Anwendungsregel A5, kein Update-Pfad) |
| `categorized_check_element_type` | `check_schema_id`, `category_id`, `check_element_type_id`, `importance smallint not null` | `UNIQUE (category_id, check_element_type_id)`, `UNIQUE (id, category_id)`, `CHECK (importance BETWEEN 1 AND 10)`, FK `(category_id, check_schema_id)` und `(check_element_type_id, check_schema_id)` (gleiches Schema) |
| `check_element` | `unit_under_test_id`, `categorized_check_element_type_id`, `category_id`, `max_value integer null` | `UNIQUE (unit_under_test_id, categorized_check_element_type_id)`, `CHECK (max_value IS NULL OR max_value BETWEEN 1 AND 1000000)`, FK `(unit_under_test_id, category_id)` → `unit_under_test(id, category_id)` und `(categorized_check_element_type_id, category_id)` → `categorized_check_element_type(id, category_id)` (Prüfmerkmal passt zur Kategorie des Prüfobjekts). **Abweichungen:** kein `check_schema_id` (folgt über `category_id`, weniger Redundanz); `max_value` **nullable** (Roadmap: optionaler Maximalwert; Altsystem-Vorschlag 3.1 war Pflicht) |
| `authority_ref` | `symbolic_name varchar(32) PK` (`RIGHT_INSPECT`, `RIGHT_MANAGE`, `ROLE_INSPECTOR`, `ROLE_MANAGER`), `authority_type varchar(8)` (`RIGHT`/`ROLE`), `authority_id bigint`, `updated_at` | `CHECK (authority_type IN ('RIGHT','ROLE'))`; Ids sind für Normalbenutzer in der Bibliothek nicht lesbar |
| `user_directory` | `username varchar(30) UNIQUE`, `user_id bigint UNIQUE`, `technical boolean not null default false`, `updated_at` | Verzeichnis für Auswahl und Auflösung Anmeldename → `UserId` (`getUsers()` liefert Nicht-Administratoren nur das eigene Konto); enthält **keine** Rechte oder Passwörter. `technical = true` (Seed-Administrator) erscheint in keiner Auswahl |
| `assignment_log` | `occurred_at timestamptz`, `actor_username varchar(30)`, `client_id bigint null` (**ohne FK**), `client_name varchar(100)`, `target_username varchar(30)`, `role` (`MANAGER`/`INSPECTOR`), `action` (`ASSIGN`/`REVOKE`), `outcome` (`SUCCESS`/`DENIED`/`FAILED`), `reason varchar(64) null` (Fehlercode) | nur Einfügen, kein Update/Löschen, keine Einsicht in E2; Schnappschuss, überlebt Mandant und Benutzer; `CHECK` auf die drei Aufzählungen; Index `(client_id, occurred_at)` |

`user_directory`-Pflege (Frage 5): **Anlegen** in `createUser`-Ablauf nach der Bibliothek, bei Fehler Kompensation `deleteUser` (wie die bestehende Kompensation); **Löschen** nach der Bibliothek, bleibt die Zeile stehen, heilt der Abgleich; **Bestand** (und `security_admin`) kommt per **Abgleich in der Administratorsitzung** (Benutzerliste und vor Manager-Auswahl: fehlende ergänzen, verschwundene löschen); kein Start-Seeding (der Start-Administrator darf vor dem Passwortwechsel nichts). 2.8 ändert nur die Dienste hinter `UserController`, 2.6 nur Token/Kontext: 2.6 steht strikt davor (Frage 5, wie geplant).

### 2.3 Löschregeln (Datenbank immer `RESTRICT`)

| Löschen von | Anwendung (Transaktion) | Fehlercode bei Blockade |
|---|---|---|
| Prüfmerkmal | frei | – |
| Prüfobjekt | löscht seine Prüfmerkmale mit (Fachkaskade, Bestätigung) | – |
| Zuordnung Typ–Kategorie | blockiert durch Prüfmerkmale; Namen der Prüfobjekte | `CATEGORY_TYPE_IN_USE` |
| Prüfmerkmaltyp | blockiert durch Zuordnungen; Namen der Kategorien | `CHECK_ELEMENT_TYPE_IN_USE` |
| Kategorie | blockiert durch Prüfobjekte; löscht ihre Zuordnungen mit | `CATEGORY_IN_USE` |
| Mandant | nur ohne Kategorien, Typen, Prüfobjekte (Frage 4: Bibliothek: erst `unregisterSecuredObject`, dann Zeile + `check_schema` löschen); Manager/Prüfer-Zuordnungen blockieren nicht; `assignment_log` bleibt | `CLIENT_NOT_EMPTY` |

Teilausfall Mandant löschen: schlägt das Löschen der Zeile nach `unregisterSecuredObject` fehl, existiert der Mandant ohne Zuordnungen; `assignManager` stellt die Registrierung idempotent wieder her (`ensureRegistered`). Ids werden nie wiederverwendet, Waisen können daher keinen neuen Mandanten erben. Wettlauf: die `RESTRICT`-Verletzung (`23503`) wird in denselben `*_IN_USE`-Fehler übersetzt.

### 2.4 Adressierung (Frage 3, technisch entschieden, UI-Einzelheiten beim Product Owner)

- Mandanten und Schema-Objekte werden **über ihren Namen** adressiert, wie Benutzer über den Anmeldenamen (E1): `/api/clients/{client}/categories/{category}`; Treffer über `name_key`, Pfadsegment URL-kodiert. Deshalb sind `/` und `\` im Namen verboten (Jetty weist `%2F` ab). Umbenennen ändert die Adresse; die Oberfläche navigiert danach auf die neue Adresse, eine alte Adresse ergibt `*_NOT_FOUND`.
- Die Oberfläche zeigt **nie** `id`; Antworten tragen `name`, `version` (versteckt für den Rückversand), keine `id`. Auswahlen (Kategorie beim Prüfobjekt, Typ bei Zuordnung) senden den Namen.
- Navigation in zwei Ebenen ist technisch möglich: Ebene 1 Mandantenübersicht (Manager, Prüfer, Kategorien, Prüfmerkmaltypen, Prüfobjekte als Bereiche), Ebene 2 Bereichsseite mit Liste und Detail/Dialog. Gewichtung und Prüfmerkmale sind Inhalt der Bereichsseiten (Kategorie bzw. Prüfobjekt), keine dritte Ebene.
- Sichtbarkeit: Nicht-Administrator ohne Recht auf den Mandanten erhält 404 `CLIENT_NOT_FOUND` (Existenz verborgen); Prüfer auf Manager-Routen und Administrator auf Schema-Routen erhalten 403 `FORBIDDEN` (beide kennen den Mandanten).

## 3. Rechte-Bootstrap (Variante C, Story 2.7)

### 3.1 Namen

| Art | Name | Inhalt |
|---|---|---|
| Gesichertes Objekt | Adapterklasse `ClientSecuredObject` (`adapters.outbound.security`); Typ-ID = deren Klassenname, dieselbe Klasse für `getPermittedSecuredObjects`; `getId()` = `client.id` | Resolver fragt `client` über eigenen kleinen Pool (Spike 4.5) |
| Recht | `CHECKIT_CLIENT_INSPECT`, `CHECKIT_CLIENT_MANAGE` | prüfen bzw. Fachdaten pflegen |
| Rolle | `CheckIt Inspector` | `{CHECKIT_CLIENT_INSPECT}` |
| Rolle | `CheckIt Manager` | `{CHECKIT_CLIENT_MANAGE, Rolle CheckIt Inspector, SECURITY_PERMISSION_GRANT, _REVOKE, _READ}` (Systemrechte nur am Mandanten wirksam; kein `GROUP_MEMBER_*`, kein `ROLE_*`, kein `USER_READ`) |
| Freigabe | `setAllowedAuthorities(Client-Typ, {Manager, Inspector})` | Administrator vergibt nur diese zwei |
| **Obergrenze** | `grantable(Manager, Client-Typ) = {Inspector}` | Manager darf nur Prüfer vergeben/entziehen; `Inspector` delegiert nicht, braucht keine Konfiguration (Vertragstest pinnt) |

Genaue Aufrufe (Signaturen, `SecurityAction.<NAME>.rightName()`) entnimmt 2.7 der Bibliothek `1.1.0`; sie belegt jede Annahme dieses Abschnitts im Vertragstest (InMemory **und** PostgreSQL).

### 3.2 Wer, wann, in welcher Reihenfolge

`ClientAccessPort.ensureAuthorities()` läuft **nur in der Administratorsitzung** (Rechte, Rollen, Freigaben, Obergrenze verlangen Administratorrechte) und **nie beim Start**: Der Start-Administrator darf vor dem erzwungenen Passwortwechsel nichts (`PasswordChangeRequiredException`), das bestehende Guard-Reihenfolge-Verhalten lässt zuvor keinen Aufruf durch. Aufrufer: 2.9 (Mandant anlegen, **vor** dem Schreiben der Zeile) und 2.12 (Manager zuordnen). Schritte (jeder idempotent): (1) JVM-Lock; (2) Rechte anlegen falls fehlend; (3) Rollen anlegen, Inhalt ergänzen (vorher prüfen); (4) Freigabe `Client`-Typ setzen; (5) **Obergrenze** setzen; (6) Ids in `authority_ref` speichern (Upsert; Quelle: Lesen der Bibliothek per Name). **Schritt 6 ist die Fertigmeldung:** Fast-Path nur, wenn alle vier Zeilen vorhanden sind. Nicht-Administratoren lesen `authority_ref` für `hasPermission`/`getPermittedSecuredObjects`; fehlt eine Zeile, antworten `canManage`/`canInspect` mit **nein** und `myClients()` leer (fail-closed).

### 3.3 Idempotenz und Teilausfall

| Abbruch/Störung | Zustand | Folge |
|---|---|---|
| nach Rechten/Rollen | Rolle evtl. ohne Inhalt | nächster Lauf ergänzt; Anwendungsfall liefert 503 `RIGHTS_SETUP_UNAVAILABLE` |
| nach Freigabe, **vor Obergrenze** | fail-open-Fenster der Bibliothek (Manager ohne Obergrenze unbeschränkt) | harmlos, weil `authority_ref` unvollständig: `assignManager` ruft `ensureAuthorities()` zuerst, bricht bei Fehler ab, **vergibt nie vor Schritt 5**; Vertragstest „Manager vergibt `Manager@eigener Mandant` ⇒ verweigert“ nach vollständigem Lauf |
| nach Obergrenze, vor Ids | vollständig bis auf Ids | nächster Lauf liest Ids per Name und schreibt sie |
| doppelter Name (Wettlauf, zweite Instanz) | – | als „vorhanden“ werten und lesen; ein JVM-Lock genügt in E2 (eine Instanz) |
| Bibliothek/DB nicht erreichbar | – | 503 `SERVICE_UNAVAILABLE` (bestehend), Anwendungszeile nicht geschrieben |
| Mandant angelegt, `registerSecuredObject` fehlgeschlagen | Zeile ohne Registrierung | 2.9 kompensiert (Zeile + `check_schema` löschen); gelingt auch das nicht, heilt `ensureRegistered` bei der Manager-Zuordnung |

Reihenfolge Mandant anlegen: `ensureAuthorities` → Transaktion (`client` + `check_schema`) → `registerSecuredObject` → bei Fehler Kompensation. Pflichttests 2.7: Obergrenze (Manager vergibt Prüfer ok, Manager nicht, fremder Mandant nicht, Prüfer vergibt nichts), Administrator ohne Fachrecht, Normalbenutzer lesen keine Ids, Wiederholung ändert nichts, Abbruch nach jedem Schritt (Fake wirft) und Neustart-Lauf.

## 4. Fehlercodes (neu; Format Problem-JSON wie E1, Texte nur im Frontend)

Feldcodes für Namen sind **gemeinsam** (`field = name`): `NAME_REQUIRED`, `NAME_TOO_LONG` (`max`), `NAME_INVALID` (verbotene Zeichen), `NAME_TAKEN`. Weitere Feldcodes: `UNIT_TOO_LONG`, `IMPORTANCE_REQUIRED`, `IMPORTANCE_OUT_OF_RANGE` (`min`, `max`), `MAX_VALUE_OUT_OF_RANGE`, `CATEGORY_REQUIRED`, `CATEGORY_UNKNOWN`, `CHECK_ELEMENT_TYPE_UNKNOWN`, `USERNAME_UNKNOWN` (alle 422, Feld nennt der Test).

| Code | HTTP | Wann | Meldung nennt (nie IDs) |
|---|---|---|---|
| `CLIENT_NOT_FOUND` | 404 | Mandant fehlt oder Benutzer ohne Recht (Nicht-Administrator) | „Dieser Mandant existiert nicht mehr.“ mit Rückweg |
| `CATEGORY_NOT_FOUND`, `CHECK_ELEMENT_TYPE_NOT_FOUND`, `UNIT_UNDER_TEST_NOT_FOUND`, `CATEGORY_TYPE_NOT_FOUND`, `CHECK_ELEMENT_NOT_FOUND` | 404 | Objekt in der Adresse fehlt (nach Rechteprüfung) | Gegenstand in Fachsprache |
| `CLIENT_ALREADY_EXISTS`, `CATEGORY_ALREADY_EXISTS`, `CHECK_ELEMENT_TYPE_ALREADY_EXISTS`, `UNIT_UNDER_TEST_ALREADY_EXISTS` | 409 | Name vergeben (auch beim Umbenennen, ohne den Datensatz selbst); Feldfehler `NAME_TAKEN` | Feld „Name“ |
| `CATEGORY_TYPE_ALREADY_EXISTS`, `CHECK_ELEMENT_ALREADY_EXISTS` | 409 | Zuordnung bzw. Prüfmerkmal besteht (Gewichtung/Maximalwert ändert ein eigener Aufruf) | Kategorie, Typ bzw. Prüfobjekt |
| `VERSION_CONFLICT` | 409 | Umbenennen/Ändern mit veralteter `version` (Frage 7) | „Zwischenzeitlich geändert, bitte neu laden.“ |
| `CATEGORY_IN_USE`, `CHECK_ELEMENT_TYPE_IN_USE`, `CATEGORY_TYPE_IN_USE`, `CLIENT_NOT_EMPTY` | 409 | Löschen blockiert; Antwort trägt `references` (`kind`, `name`; höchstens 10, dazu `total`); Dialog bleibt offen | Gegenstand + benannte Abhängigkeiten |
| `ASSIGNMENT_ALREADY_EXISTS` | 409 | Manager/Prüfer bereits zugeordnet | Benutzer, Mandant |
| `ASSIGNMENT_NOT_FOUND` | 404 | Entzug einer nicht (mehr) bestehenden Zuordnung | Benutzer, Mandant |
| `ADMINISTRATOR_CANNOT_MANAGE` | 409 | Fachregel: Administrator nicht als Manager | Benutzer |
| `INSPECTOR_VIA_MANAGER` | 409 | Prüferzuordnung/-entzug für einen Manager (Prüfrecht geerbt) | Benutzer („über Rolle Manager“) |
| `USER_NOT_FOUND` | 404 | (bestehend) auch für nicht im Verzeichnis geführte oder technische Konten | Anmeldename |
| `RIGHTS_SETUP_UNAVAILABLE` | 503 | Bootstrap (3.2) unvollständig oder Bibliotheksfehler; Detail nur im Log | allgemeine Störungsmeldung |
| `FORBIDDEN` | 403 | (bestehend) Prüfer auf Manager-Route, Administrator auf Schema-Route | – |

Umsetzungshinweis (verifiziert in `ExceptionMapper`): Konflikt wird dort für `ValidationException` nur bei `USER_ALREADY_EXISTS` zu 409; 2.9 verallgemeinert auf Endung `_ALREADY_EXISTS`. Die Konfliktantwort mit `references` (`ReferenceConflictException`, eigene Problem-Form) führt die erste Blockade-Story **2.25** ein.

## 5. Änderungen am Story-Schnitt

- **2.26** ist kein Beleg für S-LOESCHEN-REFERENZ (Fachkaskade ohne Blockade); der **erste Beleg** ist **2.25**; Vermerk in Story-Schnitt und `standard-kriterien.md` anpassen.
- 2.9 liefert zusätzlich `check_schema` je Mandant und ruft `ensureAuthorities()` auf; 2.12 ruft zusätzlich `ensureRegistered`.
- 2.8 enthält den Verzeichnisabgleich (2.2) und die Kompensation; Reihenfolge 2.6 → 2.8 bleibt.
- Alle Umbenennen/Ändern-Stories senden und prüfen `version` (`VERSION_CONFLICT`); Aufnahme als Kriterium in die jeweilige Story.
