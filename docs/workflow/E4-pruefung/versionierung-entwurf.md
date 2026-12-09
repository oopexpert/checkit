# E4 Teil 1: Entwurf Versionierung durch Freigabe des Prüfprofils

Stand: 2026-12-09. Verfasser: Orchestrator (zwei Architekten-Aufträge sind ohne Ergebnis abgebrochen, siehe `orchestration-summary.md` E4). **Entwurf zur Prüfung durch den Architekten; die Fragen aus Abschnitt 9 sind am 2026-12-09 beantwortet, die Entscheidungen stehen in „Entscheidungen des Auftraggebers“ direkt unter diesem Absatz und gehen im Zweifel dem übrigen Text vor.** Grundlage: Vorgaben in `../00-masterplan/roadmap.md` (Absatz „Versionierung durch Freigabe des Prüfprofils“), [entscheidungen.md](entscheidungen.md) (F-E4-9, Reihenfolge), Migrationen V4 bis V14 und `../E3-pruefprofile/design.md` (am Code und an den Migrationsdateien gelesen, nicht am Laufzeitverhalten geprüft).

## Entscheidungen des Auftraggebers (2026-12-09, Antworten auf die Fragen 1 bis 9)

| Nr. | Antwort des Auftraggebers | Festlegung für den Entwurf |
|---|---|---|
| 1 | „Mandant ja, als Admin.“ | Der **Administrator darf einen Mandanten löschen, auch wenn Versionen bestehen**; die Versionen werden mit dem Mandanten gelöscht (neuer Schritt in `deleteWithSchema`; Versionen allein machen den Mandanten nicht „nicht leer“). Zum Profil gab es keine Antwort: **Annahme des Orchestrators:** Ein Prüfprofil darf gelöscht werden; seine Versionen werden mitgelöscht, solange keine Prüfung darauf existiert (in Teil 1 gibt es keine; die Regel mit Prüfungen wird vor Teil 2 geklärt). |
| 2 | ja | Jeder Manager des Mandanten darf freigeben. |
| 3 | „weiss nicht, was du meinst“, nach Erklärung: „nicht umsetzen“ | Die **Liste der Unterschiede** (was genau wurde geändert) wird **nicht** gebaut (auch nicht als Backlog-Story geplant). Die Ja/Nein-Erkennung „geändert“, getrennt nach Prüfschema und Prüfprofil, bleibt (Annahme des Orchestrators: sie ist Voraussetzung für „Freigabe nur bei Änderung“, siehe roadmap.md; nicht ausdrücklich bestätigt). |
| 4 | nein | **Keine Bemerkung** zur Freigabe (Spalte `note`, Dialogfeld und API-Feld entfallen). |
| 5 | „wir sind noch im POC, keine aktive Anwendung, es existieren noch keine Daten“ | Keine Datenmigration und keine Rücksicht auf vorhandene Daten; Profile beginnen ohne Version. |
| 6 | ja, nur ersetzen | Keine Sperre oder Rücknahme einer Version; Korrektur durch neue Version. |
| 7 | nein, nicht umsetzen | Kein Zurücksetzen des Entwurfs auf eine Version (auch nicht als Backlog-Story geplant). |
| 8 | „Naja. Wenn eine Prüfung auf einem alten Profil basiert, ja.“ | **Alte Versionen sind nur relevant, wo eine Prüfung darauf basiert** (Teil 2). In Teil 1 **entfällt die Versionsübersicht** (US-4.3); die Oberfläche zeigt nur die aktuelle Version. Nach der Antwort „erst einmal keine spezielle Ansicht“ (2026-12-09) **entfällt auch US-4.4** („Version ansehen“): keine eigene Ansicht einer Version in Teil 1; das Ansehen älterer Versionen kommt, falls nötig, mit Teil 2 aus der Prüfung heraus. Die Vollständigkeit der Kopie belegt stattdessen der T3-Test von US-4.1 („Kopie = Entwurf“). |
| 9 | „weiss nicht, was du meinst“ | **Entscheidung des Orchestrators:** Die Kopie nutzt `max_value` wie der Entwurf; die Umbenennung „Maximalwert“ zu „Standardmenge“ (F-E4-10) erfolgt später für Entwurf und Kopie gemeinsam per Migration. Die Frage blockiert nicht mehr. |

Folgen: Fragenliste in Abschnitt 9 ist erledigt (nur noch zur Nachvollziehbarkeit). **Story-Schnitt Teil 1 (maßgeblich, löst Abschnitt 7 ab):** US-4.1 Prüfprofil erstmals freigeben; US-4.2 Änderungen erkennen und erneut freigeben; US-4.3 Mandant (Administrator) und Profil löschen mit Versionen; US-4.4 Rauchtest und Demo-Anleitung für Teil 1. Die Zeilen „US-4.3 Versionsübersicht“, „US-4.4 Version ansehen“, „US-4.5“ und „US-4.6“ in Abschnitt 7 sind überholt (in dieser Reihenfolge: entfallen, entfallen, jetzt US-4.3, jetzt US-4.4). Ebenso entfallen die API-Zeilen `GET /releases`, `GET /releases/{n}` und `.../required-ratings` aus Abschnitt 4 sowie die Erweiterung `RequiredRatingSourcePort` aus der Struktur.

## 0. Ausgangslage und Begriffe

Heute gibt es genau einen Arbeitsstand („Entwurf“) je Mandant: Schema (`check_schema`, ein Schema je Mandant) mit Kategorie, Prüfmerkmaltyp, Zuordnung (`categorized_check_element_type`, mit Gewichtung), Prüfobjekt, Prüfmerkmal (`check_element`, Standardmenge `max_value`) und je Prüfprofil Qualitätsmerkmaltypen und Qualitätsmerkmale. Alle Fremdschlüssel sind `ON DELETE RESTRICT`; die Pflegeseiten bearbeiten diesen Stand.

**Namensentscheidung (Kollision vermeiden):** `version` ist in jeder Tabelle und in jeder API-Antwort bereits der Zähler der optimistischen Sperre. Die neue Fachlichkeit heißt deshalb im Code **`Release`** (`ProfileRelease`, `SchemaRelease`, Fehlercodes `RELEASE_*`, Feld `releaseNumber`), in der Oberfläche **„Version“** und **„Prüfprofil freigeben“**. Glossar-Ergänzung beim PO: Version = `ProfileRelease`, Entwurf = heutiger Stand der Tabellen aus V6 bis V13.

## 1. Datenmodell der Version

### Optionen

| Option | Beschreibung | Für | Gegen |
|---|---|---|---|
| A | **Relationale eingefrorene Kopie** (eigene Tabellen je Entität, nur lesend nach dem Einfügen) | Fremdschlüssel aus Prüfung und Bewertung (Teil 2) möglich; Auswertung (E5) mit SQL; Regel `RequiredRatings.compute` bleibt unverändert nutzbar | 9 neue Tabellen; Kopierlogik je Tabelle |
| B | Ein JSON-Dokument je Version (`jsonb`) | eine Tabelle, trivial unveränderlich | keine Fremdschlüssel auf Einzelbewertungen, Auswertung über JSON-Pfade, Teil 2 bräuchte Schlüssel im Dokument |
| C | Zeitliche Zeilen (`valid_from`/`valid_to` in den heutigen Tabellen) | keine Kopie | alle E2/E3-Abfragen und Eindeutigkeiten müssten umgebaut werden, hohes Regressionsrisiko; Widerspruch zu „Pflegeseiten bleiben im Kern unverändert“ |
| D | Entwurf-Flag und Kopie-beim-Schreiben | kein Kopieren bei Freigabe | jede Schreibstelle wird komplizierter, gleiche Gegenargumente wie C |

**Empfehlung A.** Die Pflegeseiten und alle E2/E3-Tabellen bleiben unverändert (keine Änderung an V6 bis V14). Teil 2 kann Prüfung, Menge und Bewertung mit Fremdschlüsseln an die eingefrorenen Zeilen binden; die Auswertung (E5) findet die eingefrorenen Strukturen mit SQL.

### Zwei Ebenen: Schema-Stand und Profil-Version

Eine Freigabe friert immer den Schema-Stand **und** das Profil ein. Weil mehrere Profile desselben Mandanten denselben Schema-Stand haben können, wird der Schema-Stand getrennt und **wiederverwendet**, wenn er sich nicht geändert hat (so die Vorgabe „unveränderter Stand wird wiederverwendet“):

- `schema_release`: ein eingefrorener Schema-Stand, eindeutig je Mandant-Schema und Inhaltsprüfsumme.
- `profile_release`: eine Version eines Profils, verweist auf genau einen `schema_release`.

```sql
-- V15 (Skizze; Namen, Typen und Stempelspalten nach dem Muster V6 bis V13)
CREATE TABLE schema_release (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  check_schema_id bigint NOT NULL REFERENCES check_schema(id) ON DELETE RESTRICT,
  content_digest char(64) NOT NULL,            -- SHA-256 des kanonischen Inhalts
  created_at timestamptz NOT NULL DEFAULT now(), created_by varchar(30) NOT NULL,
  CONSTRAINT uq_schema_release_digest UNIQUE (check_schema_id, content_digest),
  CONSTRAINT uq_schema_release_id_schema UNIQUE (id, check_schema_id));

-- Kopien (je Zeile origin_id = Id der Entwurfszeile OHNE Fremdschlüssel; trägt die Identität über Versionen hinweg)
CREATE TABLE release_category        (id ..., schema_release_id ..., origin_id bigint NOT NULL, name varchar(100) NOT NULL, ...);
CREATE TABLE release_check_element_type (..., origin_id, name, unit varchar(20) NULL);
CREATE TABLE release_categorized_check_element_type (..., origin_id, category_id -> release_category, check_element_type_id -> release_check_element_type, importance smallint NOT NULL);
CREATE TABLE release_unit_under_test (..., origin_id, category_id -> release_category, name);
CREATE TABLE release_check_element   (..., origin_id, unit_under_test_id -> release_unit_under_test, categorized_check_element_type_id -> release_categorized_..., max_value numeric NULL);
-- Alle Kopien: UNIQUE (id, schema_release_id) und zusammengesetzte FK (Eltern.id, schema_release_id), damit eine Zeile nie auf einen anderen Schema-Stand zeigt (wie L1 in E3).

-- V16
CREATE TABLE profile_release (
  id ..., check_schema_id bigint NOT NULL, schema_release_id bigint NOT NULL,
  origin_profile_id bigint NOT NULL,           -- Entwurfsprofil, OHNE FK (Version überlebt das Löschen des Profils, siehe Abschnitt 5 und Frage 1)
  release_number integer NOT NULL, name varchar(100) NOT NULL, content_digest char(64) NOT NULL,
  released_at timestamptz NOT NULL DEFAULT now(), released_by varchar(30) NOT NULL,
  CONSTRAINT uq_profile_release_number UNIQUE (origin_profile_id, release_number),
  CONSTRAINT fk_profile_release_schema FOREIGN KEY (schema_release_id, check_schema_id) REFERENCES schema_release (id, check_schema_id) ON DELETE RESTRICT);
CREATE TABLE release_quality_element_type (..., profile_release_id, origin_id, name);
CREATE TABLE release_quality_element (..., profile_release_id, quality_element_type_id -> release_quality_element_type, categorized_check_element_type_id -> release_categorized_...);
```

Regeln:

- **Unveränderlich:** nach dem Einfügen gibt es nur SELECT. Kein Repository bekommt UPDATE oder DELETE auf `release_*`, außer dem Löschweg aus Abschnitt 5. Ein T3-Beleg: Entwurf ändern, Version lesen, unverändert.
- **`origin_id` ohne Fremdschlüssel** ist bewusst: Der Entwurf darf weiter gelöscht werden (keine Löschblockade durch Versionen), die Identität („WC 1 in Version 1 ist dasselbe Prüfobjekt wie in Version 2“) bleibt für E5 erhalten. Neu angelegte Entwurfszeilen bekommen neue Ids (Identity-Spalten werden nie wiederverwendet), eine gelöschte und gleichnamig neu angelegte Kategorie ist also ein anderes Objekt.
- **Nummer:** `release_number` zählt je Profil ab 1 (UI „Version 3“). Die aktuelle Version ist die höchste Nummer. Die API nennt Versionen über die Nummer, nie über die Id.
- **Migration:** V15 und V16 legen nur Tabellen an, **keine Datenmigration**. Die heutigen Profile (Entwicklungs- und Rauchtestdaten, Greenfield) bleiben **Entwurf ohne Version** (Frage 5). Ein Profil ohne Freigabe hat keine aktuelle Version; Prüfungen (Teil 2) sind dafür nicht möglich.
- **Stempel:** `profile_release` und `schema_release` tragen nur `created_*`/`released_*` (unveränderlich, keine `updated_*`, keine `version`), wie `quality_element` in E3.

### Auswirkung auf die Löschblockaden

- Die Blockaden aus US-2.25 bis 2.29 und US-3.6/3.8/3.9 betreffen **Verweise innerhalb des Entwurfs** (Prüfobjekt blockiert Kategorie, Qualitätsmerkmal blockiert Zuordnung) und bleiben unverändert. Weil `release_*` keine Fremdschlüssel auf Entwurfszeilen hat, **entsteht keine neue Blockade durch Versionen**; die für Teil 2 vorgesehene Blockade `PROFILE_IN_USE` durch Prüfungen wird nicht gebaut (F-E4-9).
- **Einzige Berührung:** `check_schema` wird von `schema_release` per `RESTRICT` referenziert. Das betrifft „Mandant löschen (nur wenn leer)“ (`countContent`, `JdbcClientRepository.deleteWithSchema`, ohne Zähler gäbe es wieder 409 mit leeren Zählern, E3-Befund B3) und „Profil löschen“ (Abschnitt 5). Entscheidung nötig (Frage 1), eigene Story US-4.5.

## 2. Änderungen seit der letzten Freigabe, Freigabe nur bei Änderung

**Empfehlung: Inhaltsprüfsumme statt Änderungszähler.** Der Dienst liest den Entwurf in einer Lesetransaktion (`REPEATABLE READ`, `Transactions.runReadOnly` aus US-3.7), baut daraus ein Wertobjekt `SchemaContent` und `ProfileContent` (Domäne, ohne Framework) und bildet über eine kanonische, sortierte Textform (nach `origin_id`, fester Feldreihenfolge, ohne Zeitstempel und ohne `version`) je einen SHA-256. Das Profil-Digest umfasst den Schema-Digest.

| Frage | Option Zähler (`draft_revision` an jeder Schreibstelle) | Option Prüfsumme (empfohlen) |
|---|---|---|
| Schreibstellen | ca. 15 Repositories müssten zählen; vergessene Stelle = stille Lücke („Schutz ohne Test“) | keine Änderung an den Schreibstellen, richtig per Konstruktion |
| Kosten | O(1) | O(Größe des Mandantenstands), Datenmenge je Mandant klein (E3 R5); gemessen werden beim Etappenende |
| Test | je Schreibstelle ein Beleg | T1: Reihenfolge-Unabhängigkeit, Empfindlichkeit je Feld; ein T3 |

- **Freigabe nur bei Änderung:** Unterscheidet sich das berechnete Profil-Digest nicht vom `content_digest` der aktuellen Version, antwortet die Freigabe mit `409 NOTHING_TO_RELEASE` (keine neue Nummer, keine Kopie). Die Oberfläche zeigt dann „Keine Änderungen seit Version n“ und bietet die Aktion nicht an.
- **Zwei Hinweise statt einem:** Weil Schema- und Profil-Digest getrennt vorliegen, zeigt der Status „Prüfschema geändert“ und/oder „Prüfprofil geändert“ (billiger Zusatznutzen, hilft dem Manager zu verstehen, warum auch ein unberührtes Profil „Änderungen“ hat, wenn das Schema angepasst wurde; Frage 3).
- **Entwurf nach der Freigabe:** Der Entwurf bleibt unverändert bestehen und ist der Arbeitsstand für die nächste Freigabe. Es gibt keine Kopie zurück in den Entwurf (Wiederherstellen einer alten Version: Backlog, Frage 7).
- **Wiederverwendung:** Beim Freigeben wird der Schema-Digest in `schema_release` gesucht (`INSERT ... ON CONFLICT (check_schema_id, content_digest) DO NOTHING`, danach SELECT der Id). Gleicher Stand (auch A, B, A) = dieselbe Zeile; die 5 Kopier-Tabellen werden nur bei neuem Stand gefüllt.

### Nebenläufigkeit und Transaktion

- Die Freigabe ist **eine** Transaktion mit `REPEATABLE READ` (schreibend; neu in `Transactions`, Muster `runReadOnly`): lesen des Entwurfs, Digest, (nur bei neuem Schema-Stand) Kopie des Schema-Stands, Kopie des Profils, Einfügen von `profile_release` mit `release_number = max + 1`. Der Snapshot sorgt für einen **in sich stimmigen** Stand, auch wenn ein anderer Manager gleichzeitig am Entwurf arbeitet (seine Änderung gehört dann zur nächsten Version).
- **Zwei gleichzeitige Freigaben:** beide berechnen dieselbe Nummer; der Unique-Constraint `uq_profile_release_number` lässt eine gewinnen, die andere bekommt `23505` oder `40001` (Serialisierungsfehler) und wird zu `409 RELEASE_CONFLICT` („Das Prüfprofil wurde gerade freigegeben, bitte neu laden“). Keine Sperre, kein Retry, fail-closed. Der Beleg ist ein T3-Test mit zwei Verbindungen (neue Art von SQL: schreibende `REPEATABLE READ`-Transaktion).
- **„Was der Manager sah, wird freigegeben“:** Die Oberfläche schickt das zuletzt angezeigte Profil-Digest als undurchsichtigen `changeToken` mit. Weicht es vom jetzt berechneten ab (jemand hat inzwischen geändert), antwortet der Server `409 DRAFT_CHANGED`, die Oberfläche lädt den Status neu und fragt erneut. Ohne diesen Schutz könnte eine unbeabsichtigte Änderung eines Kollegen mit freigegeben werden. Der Token enthält keine fachlichen Daten und keine Ids.
- Anzeige des Status auf der Profil-**Liste**: nur „Version n“ bzw. „nicht freigegeben“ (eine zusätzliche Abfrage, `max(release_number)` je Profil); „Änderungen seit …“ nur auf der Detailseite und im Freigabedialog, weil dort der Entwurf ohnehin geladen wird.

## 3. Rechte

- **Freigeben und Versionen sehen: Manager des Mandanten** (`contexts.forManager(client)` als erste Anweisung, Prüfer 403, Administrator ohne Mandantenbezug 403/404 wie in E2/E3, fremder Mandant 404). Keine neue Rolle und keine neue Rechtekategorie, kein neuer `SecurityUseCase`-Aufruf (E3-Risiko R10 bleibt: Rechte unberührt). Teil 2 lockert das **Lesen der aktuellen Version** und der Profilliste für Prüfer auf `forMember` (E3 R9), nicht in Teil 1.
- `released_by` ist der Anmeldename (Text wie `created_by`).
- Frage 2 bestätigt „nur Manager“ (kein Vier-Augen-Prinzip).

## 4. API (JSON ohne Ids; Fehlerform wie bisher)

Wurzel `/api/clients/{client}/profiles/{profile}`:

| Route | Methode | Antwort |
|---|---|---|
| `/release` | GET 200 | `{currentRelease: {releaseNumber, releasedAt, releasedBy}\|null, schemaChanged, profileChanged, changeToken}` (`changeToken` nur wenn es etwas freizugeben gibt) |
| `/releases` | POST 201 | Body `{changeToken}` -> `{releaseNumber, releasedAt, releasedBy}`; 409 `NOTHING_TO_RELEASE`, `DRAFT_CHANGED`, `RELEASE_CONFLICT`; 422 `CHANGE_TOKEN_REQUIRED` (Feldfehler `changeToken`); `Location` auf die Version |
| `/releases` | GET 200 | Liste `[ {releaseNumber, releasedAt, releasedBy, counts:{unitsUnderTest, qualityElementTypes, qualityElements}} ]` absteigend (**entfällt in Teil 1**, siehe Entscheidung 8; kommt mit Teil 2) |
| `/releases/{releaseNumber}` | GET 200 | Kopfdaten der Version (404 `RELEASE_NOT_FOUND`) |
| `/releases/{releaseNumber}/required-ratings` | GET 200 | gleiche Form wie die Vorschau des Entwurfs (E7 aus E3), berechnet aus den eingefrorenen Tabellen |

Die Profilliste (`GET /profiles`) bekommt je Profil `currentReleaseNumber` (`null` wenn nie freigegeben). Die Zahl `releaseNumber` ist keine technische Id, sondern eine Fachnummer („Version 3“) und darf in Pfaden und Oberfläche stehen.

**Struktur (Ports and Adapters, Muster E3):** Domäne `SchemaContent`, `ProfileContent`, `ContentDigest` (reine Funktionen, T1); Ports `ReleaseSourcePort` (liest Entwurf in einer Snapshot-Transaktion), `ReleaseRepositoryPort` (`findLatest`, `freeze`, `findAll`, `findByNumber`), Erweiterung `RequiredRatingSourcePort` um eine Quelle aus den eingefrorenen Tabellen (`loadRelease`); Dienst `ProfileReleaseService`; Controller `ProfileReleaseController`, Registrierung in `registerProfileRoutes`. Fakes im Profil `test` mit `reset()` und Aufnahme in `TestApplication.resetFakes()`.

## 5. Profil und Mandant löschen (Folge, Frage 1)

- Weil `origin_profile_id` keinen Fremdschlüssel hat, blockiert eine Freigabe das Löschen des **Entwurfsprofils** nicht. Offen ist, **was mit den Versionen passiert** (siehe Frage 1; Empfehlung: ohne Prüfungen löschen sie mit; mit Prüfungen bleiben sie bestehen, solange eine Prüfung sie braucht).
- `deleteWithQualityData` (E3 E8) bekommt, wenn die Empfehlung gilt, einen fünften Schritt „Versionen des Profils und nicht mehr gebrauchte Schema-Stände löschen“ (jede Anweisung einzeln aufrufbar und einzeln gegengeprüft, E2-Lehre 2).
- `countContent` des Mandanten bekommt in diesem Fall kein neues Feld, wenn Versionen ohne Prüfungen mitgelöscht werden; sonst `releases`. Beides nach Frage 1.

## 6. Oberfläche (Skizze, ohne Wireframe)

Detailseite des Prüfprofils (`/my-clients/:client/profiles/:profile`), neuer Abschnitt **„Freigabe“** oberhalb der Qualitätsmerkmaltypen (`h2`):

- Status in Worten (nicht nur Farbe): „Noch nicht freigegeben“ / „Aktuell freigegeben: Version 3 (am 09.12.2026, von anna)“ / zusätzlich „Seit Version 3 geändert: Prüfschema, Prüfprofil“ bzw. „Keine Änderungen seit Version 3“.
- Aktion **„Prüfprofil freigeben“** (Schaltfläche nur, wenn es etwas freizugeben gibt; sonst Hinweistext statt deaktivierter Schaltfläche, wegen Fokusverlust deaktivierter Elemente im Browser) öffnet einen Dialog mit Rückfrage: „Der aktuelle Stand des Prüfschemas und dieses Prüfprofils wird als Version n festgehalten. Neue Prüfungen entstehen auf dieser Version, bestehende Prüfungen bleiben auf ihrer Version.“ Ein Feld „Bemerkung“ gibt es nicht (Entscheidung 4). Bestätigen/Abbrechen nach den UI-Standards (Fokus, Esc, kein Verlust ohne Bestätigung); Ergebnis per `Announcer`.
- Keine eigene Ansicht einer Version in Teil 1 (Entscheidung 8, auch nicht „Notwendige Bewertungen der Version“); die Oberfläche zeigt Nummer, Zeitpunkt und Freigeber der aktuellen Version.
- Profilliste: Spalte/Hinweis „Version n“ bzw. „nicht freigegeben“.
- i18n-Schlüssel (Ideen, je Bereich ein Top-Level-Block `releases.*`): `releases.status.notReleased`, `releases.status.current`, `releases.status.changed.schema/profile`, `releases.status.unchanged`, `releases.action.release`, `releases.dialog.*`, `releases.list.*`, `releases.errors.DRAFT_CHANGED/RELEASE_CONFLICT/NOTHING_TO_RELEASE`. Fehlercodes im Frontend exakt wie im Backend (E1-Lehre).

## 7. Story-Schnitt Teil 1 (Vorschlag, nach den Regeln „Teststrategie und Tore“)

Nummerierung `US-4.n` (Teil 2, Prüfung, danach). Tests je Story nach Ebene; **T3 nur dort, wo ein Fake nichts belegt**.

| Story | Inhalt | Größe | Hängt ab von | T1 | T2 | T3 | T4 |
|---|---|---|---|---|---|---|---|
| US-4.1 | **Prüfprofil erstmals freigeben:** V15/V16, `Release`-Kopie des Entwurfs, Nummer 1, `POST /releases`, `GET /release`, Abschnitt „Freigabe“ mit Dialog, Profilliste mit „Version n“ | gross (B1 Persistenz/Domäne, B2 Dienst/HTTP, F Frontend) | – (Frage 9 und 5 vorher entschieden) | `ContentDigest`/Wertobjekte, Dienst mit Rekorder („Recht vor Suche“, Digest vor Insert) | Rechtematrix, Fehlerform, Antwort ohne Ids, Routenzeilen | **neue Klasse `ProfileReleaseRepositoryIT`, 3 Methoden:** (1) Kopie = Entwurf und Unveränderlichkeit (Entwurf ändern, Version gleich); (2) Mandantenfilter in Lesen und Schreiben mit fremdem Mandanten und aktueller Id; (3) zwei gleichzeitige Freigaben, genau eine gewinnt (neue SQL-Art: schreibende `REPEATABLE READ`-Transaktion) | Abschnitt „Freigabe“: Happy Path, Fehlerpfad `DRAFT_CHANGED` |
| US-4.2 | **Änderungen erkennen, erneut freigeben:** `schemaChanged`/`profileChanged`, `NOTHING_TO_RELEASE`, `changeToken`, Version 2, Wiederverwendung des Schema-Stands bei zweitem Profil | mittel (B+F) | 4.1 | Empfindlichkeit je Feld, Reihenfolge-Unabhängigkeit | Fehlercodes 409 | **1 Methode** in derselben Klasse: Schema-Stand wird bei gleichem Digest wiederverwendet (Zeilenzahl `schema_release` bleibt 1) | Abschnitt: ändern, „Änderungen seit Version 1“, Version 2 |
| US-4.3 | ~~Versionsübersicht je Profil~~ **entfällt in Teil 1** (Entscheidung 8; kommt mit Teil 2 aus der Prüfung heraus) | – | – | – | – | – | – |
| US-4.4 | **Aktuelle Version ansehen** (zu bestätigen): notwendige Bewertungen aus dem eingefrorenen Stand, `RequiredRatings.compute` unverändert, neue Quelle | mittel bis gross (B1, B2, F) | 4.1 | Berechnung auf Fake-Quelle | Slice (Form der Antwort) | **1 Methode** `ReleaseRequiredRatingSourceIT` bzw. in 4.1-Klasse: Quelle aus eingefrorenen Tabellen liefert dieselbe Liste wie die Entwurfsquelle zum Freigabezeitpunkt und bleibt nach Entwurfsänderung gleich | Abschnitt: Entwurf ändern, Vorschau Entwurf 7, Version zeigt weiter 5 |
| US-4.5 | **Mandant (Administrator) und Profil löschen mit Versionen** (Entscheidung 1; Mandant: Versionen werden mitgelöscht, Versionen allein blockieren nicht) | mittel | 4.1 | Dienst, Mapper | Slice | **je betroffener Anweisung ein Beleg** (Kaskade, E2-Lehre 2): Methoden in `ProfileReleaseRepositoryIT`/`CheckProfileRepositoryIT`/`ClientRepositoryIT` erweitern, keine neue Klasse | Erweiterung „Aufräumen und Mandant löschen“ |
| US-4.6 | **Rauchtest und Demo-Anleitung für Teil 1** | gross (nicht klein, mindestens vier Gesamtläufe) | 4.1 bis 4.5 | – | – | – | Gesamtlauf, README |

Reihenfolge und Parallelität: 4.1 B1, 4.1 B2, danach 4.1 F und 4.2 B (kein gemeinsamer Frontend-Pfad, aber beide ändern `ProfileReleaseService`; also nacheinander, nicht parallel), 4.3, 4.4, 4.5, 4.6. **Review** (unabhängig, nur lesend, eine Runde) für **US-4.1** (neue SQL-Art: schreibende Snapshot-Transaktion, Unveränderlichkeit, Mandantenfilter) und **US-4.4** schlank; 4.2, 4.3, 4.5, 4.6 nein. **Konfliktstellen** (nie parallel ändern): Migrationsliste und `MigrationRulesTest`, `HttpServer`/`registerProfileRoutes`, `RouteInventoryTest`, `ExceptionMapper`, `router.tsx`, `de.json`, `sandbox/registry.tsx`, `smoke.mjs`, `docs/stories/INDEX.md`.

Startup-Tests (Tag `startup`): laufen nur, wenn `bootstrap/`, Konfiguration, `pom.xml` oder eine neue Port/Prod/Test-Klasse im Diff sind; neue verwaltete Klassen sind in 4.1 dabei, dann einmal gezielt. Gegenproben höchstens zwei je Story: 4.1: (a) die Kopie einer Tabelle weglassen oder die Kopie nicht im selben Snapshot lesen, (b) Mandantenfilter im Freigabe-Lesen entfernen; je mit Nennung der erwarteten Assertion.

## 8. Risiken

| Nr. | Risiko | Gegenmaßnahme |
|---|---|---|
| R1 | Kopie vergisst ein Feld (neues Feld in E2/E3 später, z. B. Umbenennung „Standardmenge“) und die Version ist unvollständig | Digest und Kopie laufen über **dasselbe** Wertobjekt (`SchemaContent`/`ProfileContent`); T1-Test „jedes Feld des Wertobjekts ändert den Digest“; T3 „Kopie = Entwurf“ vergleicht den ganzen Inhalt |
| R2 | Schreibende `REPEATABLE READ`-Transaktion: Serialisierungsfehler `40001` oder unerwartete Wartezeiten | Beides auf `409 RELEASE_CONFLICT` abbilden, kein Retry; T3-Test mit zwei Verbindungen; Beleg der Transaktionsart im Javadoc von `Transactions` |
| R3 | Größe: Kopie des gesamten Schemas bei jeder neuen Version | Wiederverwendung gleicher Stände (Abschnitt 2); Datenmenge je Mandant klein; Messung zum Etappenende (E3 R5) |
| R4 | Schema ändert sich und alle Profile zeigen „geändert“ | zwei getrennte Hinweise (Schema/Profil), erklärender Text; Frage 3 |
| R5 | Teil 2 braucht die Versionen vollständig (Prüfmerkmal, Qualitätsmerkmal, Gewichtung) | Wertobjekt enthält schon heute alles aus V6 bis V13; US-4.4 belegt Vollständigkeit durch eine echte Verwendung (notwendige Bewertungen) vor Teil 2 |
| R6 | Begriffsumbenennung „Maximalwert/Standardmenge“ (F-E4-10) nach V15 zwingt zu Umbenennung von `release_check_element.max_value` | Frage 9: entscheiden vor US-4.1; sonst Spalte später per Migration umbenennen (kleine Folgestory) |
| R7 | Migrationsliste: `MigrationRulesTest` vergleicht die vollständige Dateiliste (E3 B4); V15 und V16 getrennte Migrationen je Story | V15 in US-4.1 (Schema-Stand) und V16 (Profil-Version) gemeinsam, da beide gebraucht werden; Test in derselben Story anpassen |
| R8 | Teil 2 braucht Bewertungen an eingefrorenen Zeilen und Löschen alter Versionen | bereits durch `origin_id` ohne FK vorbereitet; Entscheidung zu Frage 1 vor US-4.5 |

## 9. Fachliche Fragen an den Auftraggeber (nur, was der Architekt nicht selbst entscheiden kann)

Die technischen Entscheidungen (Prüfsumme, Zwei-Ebenen-Modell, Snapshot-Transaktion, Namen `Release`, `origin_id`) sind in den Abschnitten 1 bis 5 mit Begründung getroffen und gelten, bis der Architekt oder der Auftraggeber widerspricht.

| Nr. | Frage | Empfehlung | Auswirkung |
|---|---|---|---|
| 1 | **Darf ein Prüfprofil gelöscht werden, das freigegebene Versionen hat, und ein Mandant, dessen Profile freigegeben waren?** | Profil: ja. Hat es **keine Prüfungen**, werden seine Versionen mitgelöscht (Rückfrage nennt die Zahl der Versionen). Hat es Prüfungen (ab Teil 2), bleibt die Version bestehen und das Profil verschwindet nur aus dem Entwurf („Prüfungen laufen weiter“, neue Prüfungen darauf nicht mehr). Mandant löschen: weiter nur, wenn nichts mehr im Entwurf ist; Versionen ohne Prüfungen werden mitgelöscht, Prüfungen blockieren (Zähler `inspections`). | Umfang von US-4.5; `countContent`, `deleteWithQualityData` |
| 2 | **Wer darf freigeben?** | Jeder Manager des Mandanten, kein Vier-Augen-Prinzip. | Rechte (Abschnitt 3) |
| 3 | **Genügt für „Änderungen seit der letzten Freigabe“ ein Ja/Nein, getrennt nach Prüfschema und Prüfprofil?** Oder soll die Liste der konkreten Unterschiede („Prüfobjekt WC 3 neu, Gewichtung geändert“) angezeigt werden? | Ja/Nein, getrennt; Liste der Unterschiede später als eigene Story (Backlog), da ein Vergleich Entwurf gegen Version nötig ist und ein eigenes Datenmodell der Unterschiede braucht. | Umfang 4.2 |
| 4 | **Bemerkung zur Freigabe** (optionaler Kurztext, z. B. „Raum 2.14 neu“, höchstens 200 Zeichen, in der Versionsübersicht)? | Ja, weil ohne Unterschiedsliste der einzige Hinweis, was sich geändert hat; klein, ein Feld. | Spalte `note`, ein Feld im Dialog |
| 5 | **Bestehende Profile (Entwicklungs-, Demo- und Rauchtestdaten)** werden nicht automatisch Version 1, sondern bleiben Entwurf ohne Version. | Ja (Greenfield, keine produktiven Altdaten, keine Datenmigration). Konsequenz: Ein Profil ist erst nach der ersten Freigabe prüfbar. | Migration V15/V16 nur Tabellen |
| 6 | **Eine fehlerhafte Version zurückziehen?** | Nein: Korrektur über eine neue Version; keine Sperre alter Versionen. Prüfungen auf der fehlerhaften Version laufen weiter (Vorgabe „ändern sich nie“). | Kein Zustand „zurückgezogen“ |
| 7 | **Entwurf auf eine alte Version zurücksetzen** („Version 2 wiederherstellen“)? | Nicht in Teil 1, Backlog (Bedarf zeigt sich im Betrieb; verwandt mit „Schema kopieren“, E6). | Umfang |
| 8 | **Dürfen Manager alte Versionen ansehen** (nur lesend, notwendige Bewertungen)? | Ja (US-4.4); es beweist außerdem vor Teil 2, dass die Version vollständig ist. | US-4.4 |
| 9 | **Reihenfolge F-E4-10 (Begriff „Standardmenge“)**: vor US-4.1 entscheiden oder `max_value` übernehmen und später umbenennen? | Vor US-4.1 entscheiden (die Spalte der Kopie `release_check_element` trägt den Namen sofort). Betrifft Oberfläche, Glossar und Texte aus E2. | R6 |

## 10. Nächste Schritte

1. Architekt prüft diesen Entwurf (Datenmodell, Transaktion, Stories); Ergebnis als Anmerkungen in dieser Datei.
2. Auftraggeber beantwortet die Fragen 1 bis 9 (Eintrag in `entscheidungen.md` als „V-E4-1 …“).
3. Product Owner schreibt die Stories US-4.1 bis 4.6 nach `docs/stories/_vorlage.md` (Standardkriterien nur über Kennungen), danach Detaildesign der ersten Story (Architekt) und Umsetzung.
