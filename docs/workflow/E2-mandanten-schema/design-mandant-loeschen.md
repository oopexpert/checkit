# Design US-2.29: Mandant löschen (nur wenn leer), Zuordnungen und Leserolle aufräumen, K11

Stand: 2026-12-08. Autor: Architekt. Bezug: `US-2.29`, `design-zuordnung.md` §5/§10, `design.md` 2.3/3.4/4, `design-loeschen-kaskade.md` (Transactions, Sperre, `DeleteEntityAction`), `spike-rollenvergabe.md` 8. **Ersetzt `design-zuordnung.md` §10** (dort: Transaktion über Bibliotheksaufrufe, Reader erst nach Commit, nur loggen). Keine Migration. Code geprüft: `LibraryClientAccess`, `LibraryClientAssignment`, `JdbcClientRepository`, `Transactions`, `ExceptionMapper`, `DeleteEntityAction`, V4 bis V10.

## 1. Bibliotheksbefunde (Quelle: `oopsecurity` `main` = 1.1.0, `security/src/main/java/de/oopexpert/security/application/PermissionAndSecuredObjectHandler.java`, gelesen 2026-12-08 über `raw.githubusercontent.com`)

| Nr. | Befund (Methode, Fundstelle im Quelltext) | Folge |
|---|---|---|
| L1 | `unregisterSecuredObject`: `resolve(id).orElseThrow(NotFoundException)`, dann **löscht es alle Berechtigungen mit `target == id`** (Schleife über `permissionRepository.findAll()`), dann `resolver.unregister` | entfernt Manager, Prüfer, Dienstbenutzer in einem Aufruf; kein Einzelentzug nötig |
| L2 | **Nicht idempotent:** zweiter Aufruf, oder Zeile schon gelöscht, ist `NotFoundException` (`resolve` = registriert **und** Zeile lebt) | neuer Adapter-Aufruf `ensureUnregistered` schluckt genau diese Ausnahme; „Zeile zuerst“ hinterließe unlöschbare Berechtigungen (Waisen) |
| L3 | `getPermittedSecuredObjects` filtert über `resolve` (registriert + lebend); `getUsersWithAuthority` liest nur Berechtigungen | nach dem Aufheben sind die Ex-Manager **nicht mehr ermittelbar** (Wiederholung sieht leere Liste); vorher ermitteln, vor dem Aufheben die Mandatszahl **ohne** diesen Mandanten zählen |
| L4 | `assertAdministratorRemains` betrifft nur Wurzelrechte | Administrator sperrt sich nicht aus (AC4) |

Wirkung von L1 ist nur durch Quelltext belegt; die Verträge (3.1) pinnen sie gegen InMemory **und** PostgreSQL. Atomarität eines Bibliotheksaufrufs: Annahme aus dem Spike; bei Teilwirkung bleibt der Mandant registriert, die Wiederholung (gleiche Aufrufe) heilt.

## 2. Entscheidung K11: Reihenfolge, Teilausfall, Wettlauf (verbindlich)

Variante **A** (Story-Annahme bestätigt), jeder Fehler endet in einem Zustand mit **weniger oder gleich viel** Rechten als Soll, nie mehr:

| Schritt | Aufruf | Scheitert der Schritt |
|---|---|---|
| 0 | Recht (nur Administrator) → Mandant per `lookupKey` suchen (404) → `countContent` > 0 ⇒ 409 `CLIENT_NOT_EMPTY` **vor jeder Bibliothekswirkung** | nichts geändert |
| 1 | `access.ensureAuthorities()` (503 `RIGHTS_SETUP_UNAVAILABLE`), `managers = assignments.managers(id)` | nichts geändert |
| 2 | `assignments.releaseReaders(id, managers)`: je Manager unter `ASSIGNMENT_LOCK` Mandate **ohne** `id` zählen; 0 und Leserolle da ⇒ entziehen | Kompensation (unten), Mandant intakt, Wiederholung gelingt |
| 3 | `access.ensureUnregistered(id)` (L1/L2) | Kompensation, Mandant intakt |
| 4 | `clients.deleteWithSchema(id)` (Transaktion, 3) | **keine Kompensation:** Mandant lebt ohne Zuordnungen (fail-closed, AC6/AC7); Wiederholung: Schritt 1 leer, 2 nichts, 3 schluckt L2, 4 löscht; alternativ stellt `ensureRegistered` + Manager-Zuordnung (2.12) her |

- **Kompensation (Schritt 2/3):** `assignments.reconcileReaders(managers)` best effort (Fehler nur loggen, `addSuppressed` am Originalfehler). Der Mandant ist noch registriert und zählt, also vergibt die vorhandene `reconcile` die entzogene Leserolle zurück: kein Manager bleibt halb bereinigt (AC8). Misslingt auch das, ist der Manager weniger berechtigt als Soll (fail-closed); heilt durch Wiederholung des Löschens oder die nächste Zuordnung (US-2.12 AC12).
- **Warum A, nicht „Zeile zuerst“ und nicht „Reader nach dem Aufheben“:** Zeile zuerst ⇒ L2 ⇒ Waisen für immer. Reader nach dem Aufheben (alter §10) ⇒ Fehler dort lässt eine überzählige Leserolle (liest alle Anmeldenamen, **mehr** als Soll), die die Wiederholung nicht mehr findet (L3). A fehlt nie in diese Richtung. Ids sind `GENERATED ALWAYS AS IDENTITY`, nie wiederverwendet: Waisen können keinen neuen Mandanten erben.
- **Wettlauf Kategorie anlegen:** keine DB-Transaktion über Bibliotheksaufrufe (Regel „Anwendungscode hält keine Verbindung während `SecurityUseCase`“, Spike „Resolver während Schreibzugriffen“; Ports kennen keine Transaktionsgrenze über Aufrufe). Schutz in zwei Stufen: (a) Schritt 0 zählt unmittelbar vor der Wirkung; (b) Schritt 4 sperrt und **zählt unter der Sperre neu**. Ein Manager mit schon bestandenem Recht, der zwischen Schritt 0 und 4 eine Kategorie anlegt, ergibt 409 `CLIENT_NOT_EMPTY` mit Zustand wie AC6 (Zuordnungen weg, Mandant bleibt, heilbar). Fenster = Dauer der Bibliotheksaufrufe, danach 404 für jeden Manager; akzeptiert, nicht zurückgerollt (zweite Fehlerquelle, wie E7). Nur eine JVM (A6).
- Race zweier Administratoren: Schritt 4 findet die Zeile nicht ⇒ 404 `CLIENT_NOT_FOUND`; Schritte 2/3 sind idempotent.

## 3. Ports, Adapter, Dienst (Schichten nach innen, oopdi-Regeln eingehalten)

| Teil | Änderung |
|---|---|
| Domäne | `ClientContentCounts(int categories, int checkElementTypes, int unitsUnderTest)` mit `isEmpty()`; `ClientNotEmptyException(ClientContentCounts)` (nicht von `ReferenceConflictException` abgeleitet) |
| `ClientRepositoryPort` | `ClientContentCounts countContent(long clientId)`, `void deleteWithSchema(long clientId)`; `delete` bleibt nur für die Kompensation der Anlage. Javadoc: neue FKs auf `check_schema` müssen in `countContent` nachgezogen werden |
| `JdbcClientRepository` | `countContent`: **eine** Abfrage, drei Teilselects `count(*)` je Tabelle über `JOIN check_schema s ON s.id=<t>.check_schema_id WHERE s.client_id=?` (Mandant ist Wurzel, Filter ist die Wurzel selbst; Prüfmerkmale/Zuordnungen hängen RESTRICT an Kategorie/Typ/Prüfobjekt, brauchen keine Zählung). `deleteWithSchema` in `Transactions.run`: (1) `SELECT s.id FROM check_schema s JOIN client c ON c.id=s.client_id WHERE c.id=? FOR UPDATE OF c, s` (0 Zeilen ⇒ `NotFoundException CLIENT_NOT_FOUND`); (2) Neuzählung auf derselben Verbindung, > 0 ⇒ `ClientNotEmptyException`, Rollback; (3) `DELETE check_schema`, `DELETE client`; `23001`/`23503` als Rückhalt (unbekannte künftige FK, z. B. Bewertungen) ⇒ Neuzählung auf neuer Verbindung ⇒ `ClientNotEmptyException` (auch mit Nullzählern; Frontend hat dafür den Text ohne Liste). Parallele Anlage hält `FOR KEY SHARE` auf `check_schema`: wartet auf uns, scheitert danach an `23503` bzw. gewinnt vorher und wird gezählt |
| `ClientAccessPort` | `ensureUnregistered(long clientId)`: `unregisterSecuredObject`, nur `de.oopexpert.security…NotFoundException` schlucken, sonst `translator.translate(…, CLIENT_OBJECT)`; `unregisterClient` unverändert (Anlage-Kompensation). Gegenstück zu `ensureRegistered` |
| `ClientAssignmentPort` | `releaseReaders(long clientId, Collection<String> usernames)`: unter `ASSIGNMENT_LOCK`, `reconcile(user, op, excludedClientId)` (bestehende Zählung `getPermittedSecuredObjects(RIGHT_MANAGE)` mit Parameter „diese Id nicht mitzählen“), Hook `assignmentStepCompleted("release_before_reader_revoke")` für Fehlerinjektion; `reconcileReaders` bleibt Kompensation. Manager-Ermittlung: vorhandenes `managers(id)` (Administrator ist nie Treffer, `administratorHasNoClientRight`) |
| Fakes | `FakeClientRepository/FakeClientAccess/FakeClientAssignment` erweitern: Rekorder `calls()`, Fehlerinjektion je Aufruf (+ `FakeClientAssignmentTest`) |
| Dienst | **Neu** `ClientDeletionService` (`@Injectable`, ein Konstruktor: `ClientContextResolver`, `ClientRepositoryPort`, `ClientAccessPort`, `ClientAssignmentPort`), `delete(String pathName)` nach Abschnitt 2; `ClientService` bleibt klein. Kein Protokolleintrag: `assignment_log` hat **keinen FK** auf `client` (V5), der Schnappschuss bleibt; Löschen ist keine Zuordnungsaktion (Annahme der Story bestätigt) |
| HTTP | `ClientController.delete` (`DELETE /api/clients/{name}`, `RouteRole.SESSION_REQUIRED`, 204 ohne Body); Route in `HttpServer` und `RouteInventoryTest` |
| Fehlerform | **409 `CLIENT_NOT_EMPTY`**: `{"type":"about:blank","status":409,"code":"CLIENT_NOT_EMPTY","counts":{"categories":n,"checkElementTypes":n,"unitsUnderTest":n},"requestId":"…"}`. Nie Namen, Ids, `references`, `total`. `ExceptionMapper`: eigener Zweig mit Record `ClientNotEmptyProblem`, additiv, getrennt von `ReferenceConflictException`. Bibliotheks-/SQL-Fehler wie bisher (`SERVICE_UNAVAILABLE` 503, sonst 500); kein neuer Fehlercode |

## 4. Tests (Ebene nach Teststrategie)

| Ebene | Test | Belegt |
|---|---|---|
| T1 | `ClientDeletionServiceTest` (Rekorder): `deletesEmptyClientReleasingReadersThenUnregisteringThenRow` (Aufrufreihenfolge 0 bis 4), `nonEmptyClientIsRejectedBeforeAnyLibraryEffect`, `adminOnlyBeforeLookup`, `unknownClient404`, `failureAtEachStepBeforeRowDeletionRestoresReadersAndKeepsClient` (Injektion bei `ensureAuthorities`, `managers`, `releaseReaders`, `ensureUnregistered`; Wiederholung gelingt; Kompensationsfehler maskiert den Originalfehler nicht), `rowDeletionFailureLeavesClientUnassignedAndRetryCompletes`, `raceNotEmptyAfterUnregisterIsReportedWithoutCompensation` | AC1 bis AC8 Ablauf, K11 |
| T1 | `ExceptionMapperTest` (Form und genaue Feldnamen von `CLIENT_NOT_EMPTY`) | Vertrag |
| T2 `@Tag("server")` | `ClientHttpSliceTest`: 204; zweites DELETE 404; Manager/Prüfer/anonym/Passwortwechsel-Administrator abgelehnt, Fake-`calls()` ohne Löschaufruf; 409 mit **exakt** den Schlüsseln `type,status,code,counts,requestId`, kein Name; nach 409 Mandant noch in der Liste, keine Bibliotheksaufrufe. CSRF nur zentral | S-AUTH, S-CSRF (Routenzeile), AC3 |
| T3 | `LibraryClientAssignmentContractTest` (abstrakt, läuft InMemory ohne Docker **und** PostgreSQL-IT), 2 Methoden: `removalUnregistersAllAssignmentsAndReleasesOnlyOrphanedReaders` (anna nur A, bob A und B, carol Prüferin A, Wiederholung von `releaseReaders`/`ensureUnregistered` ohne Wirkung, A in `getPermittedSecuredObjects` und `getUsersWithAuthority` leer, B und bobs Leserolle intakt, `ensureRegistered` + `assignManager` heilt) und `failureBeforeUnregisterRestoresReadersAndRetryCompletes` (Hook-Injektion). **Produktionsadapter**, keine Nachbildung | AC2, AC5, AC8, L1/L2 |
| T3 | `ClientRepositoryIT` (+2 Methoden, Javadoc nennt Sperre/Rollback): `contentCountsAndDeletionRollBackOnRestrictAndKeepLog` (Zählung je Art; Hilfstabelle `it_ref_<n>` mit FK RESTRICT auf `check_schema` ⇒ echtes `23001` ⇒ `ClientNotEmptyException`, beide Zeilen unverändert; leer ⇒ beide Zeilen weg, `assignment_log`-Zeile bleibt, Name wieder anlegbar) und `deletionWaitsForConcurrentCategoryInsertAndRecounts` (offene Transaktion mit Insert, Löschthread blockiert, Muster `pg_stat_activity` aus `CheckElementRepositoryIT`; nach Commit `ClientNotEmptyException` mit 1) | AC6, AC7 |
| T4 | Rauchtest (Abschnitt 6) | AC1/AC2/AC3 im Browser |

Zwei IT-Klassen (DB-Sperre, Bibliotheks-Unregister auf echtem Store) sind zwei verschiedene Integrationsrisiken; bewusste Abweichung von „höchstens eine IT-Klasse je Story“, je höchstens 2 neue Methoden. **Gegenproben (max. 2, Einzellauf in Kopie, erwartete Assertion nennen):** (1) `FOR UPDATE` entfernen ⇒ `deletionWaitsForConcurrentCategoryInsertAndRecounts` rot an der Wartebehauptung; (2) Ausschluss `id != clientId` in `reconcile` entfernen ⇒ `removalUnregisters…` rot an „anna verliert Leserolle“. `ClientApiIT.*` aus der Story entfällt (Statuscodes, Rechte, Fehlerform, Erfolg mit Body nie per IT).

## 5. Frontend

- **Ort:** `ClientRenamePage` (Pflegeansicht, Route `clients/:client/rename`), unterhalb des Formulars, **außerhalb von `<form>`**, im `danger-zone` der Komponente; abgesetzt von Umbenennen und der Manager-Seite. Vor `navigate` `allowNavigation.current = true` (Leave-Guard). Löschen ist erst nach geladenem Mandanten sichtbar.
- **Wiederverwendung:** `DeleteEntityAction` wird **erweitert**, kein Fork: `blockedCode='CLIENT_NOT_EMPTY'` und neue optionale Prop `countConflict?: { intro(counts): string; hint: string }`. Blockade-Bedingung `409 ∧ code ∧ (conflict ∨ counts)`; Anzeige durch neue kleine `CountConflictNotice` (`role=alert`, Intro + Hinweis, **keine Liste**; `ReferenceConflictNotice` unverändert). Fokus-/Doppelklick-/404-Verhalten bleibt (`useSubmit`; `CLIENT_NOT_FOUND` ⇒ `onGone()` ⇒ Seite zeigt „Dieser Mandant existiert nicht mehr.“ mit Rückweg).
- **`api/client.ts`:** `ApiError.counts?: Record<string, number>` (nur endliche, nicht negative ganze Zahlen, sonst `undefined`, wie `parseReferenceConflict`); `client.test.ts` mit realer Form. `api/clients.ts`: `deleteClient(name)` über `deleteJson(clientPath(name))`.
- **Texte (`de.json`, `clients.delete.*`):** `action`/`confirm` „Mandant löschen“, `accessible` „Mandant ‚{{name}}‘ löschen“, `title` „Mandant ‚{{name}}‘ löschen?“, `description` (AC1), `cancel`, `pending`, `notFound`, `inUse.intro` „Der Mandant kann nicht gelöscht werden, weil er noch Inhalte hat: {{list}}.“, `inUse.introUnknown` (Nullzähler), `inUse.hint` „Ein Manager des Mandanten muss sie zuerst löschen.“, `counts.categories_one/_other`, `counts.checkElementTypes_one/_other`, `counts.unitsUnderTest_one/_other` („{{count}} Kategorie/Kategorien …“), `counts.separator` „, “. Hilfsfunktion lässt Nullwerte aus. Keine Ids, keine Rollen-/Leserollentexte; `S-I18N`-Scan: jeder Schlüssel genutzt.
- **Erfolg:** `navigate('/clients', { replace: true })` ohne State (kein `renamed`-Marker ⇒ `h1` der Liste fokussiert), keine Erfolgsmeldung.
- **Sandbox (`npm run sandbox`) zuerst:** Szenarien ok, Zähler blockiert (2/1/5), nur eine Art (Nullen ausgelassen), Nullzähler, 404, 503, langsam/pending; Fakes nur mit der Form aus 3 (Slice-Test). Danach `DeleteEntityAction.test.tsx` (um counts erweitert, axe), `ClientRenamePage.test.tsx` 1 bis 2 Verdrahtungstests (fetch-Mock, Leave-Guard nicht blockierend), `i18n.test.ts`.
- **Rauchtest-Abschnitt „Mandant löschen“:** Happy Path (Mandant anlegen, Manager zuordnen, löschen, Fokus `h1`, Liste ohne Eintrag, Name wieder anlegbar ohne Manager) und Fehlerpfad „blockiert“ (Mandant mit Kategorie: Anzahlen im Dialog, Fokus auf Hauptaktion). Neues Interaktionsmuster nur der Anzahlentext ⇒ keine eigene Gegenprobe über 4.

## 6. Arbeitspakete (Größe jetzt `mittel`, B und F getrennt, Review Pflicht: erste Berührung von `unregister`/Leserolle-Entzug)

| AP | Inhalt | Läufe (Hinweise) |
|---|---|---|
| **B1** (≤25 Min) | Domäne, Port-Methoden, `JdbcClientRepository`, `LibraryClientAccess.ensureUnregistered`, `LibraryClientAssignment.releaseReaders`, Fakes + `FakeClientAssignmentTest`, 2 Vertragsmethoden, 2 IT-Methoden. Reihenfolge Implementierung → Tests → Läufe | (1) `mvn test "-DexcludedGroups=integration,server" "-Dtest=FakeClientAssignmentTest,LibraryClientAccessInMemoryContractTest,LibraryClientAssignmentInMemoryContractTest"`; (2) `"-Dgroups=integration" "-Dtest=ClientRepositoryIT,LibraryClientAssignmentPostgresContractIT"` (Docker); (3) Unit-Suite ohne `integration,server` |
| **B2** (≤25 Min, nach B1; Maven nie parallel) | `ClientDeletionService`, `ClientController.delete`, Route, `ExceptionMapper`-Zweig, `ClientDeletionServiceTest`, `ExceptionMapperTest`, `ClientHttpSliceTest`, `RouteInventoryTest` | (1) Service-/Mapper-Test; (2) **ein** Serverlauf `"-Dgroups=server" "-DexcludedGroups=integration" "-Dtest=ClientHttpSliceTest,RouteInventoryTest"`; (3) finale Unit-Suite inkl. Server (zweiter und letzter Serverlauf, `ArchitectureTest` grün) |
| **Review** (nur lesend, eine Runde) | Diff B1+B2: Reihenfolge und Kompensation, Zählung ohne `id`, Sperre, `ensureUnregistered` schluckt nur L2, kein Namensleck, Tests, die nie rot werden könnten; Gegenproben (4) prüfen; Nachbesserung nur kritisch/hoch und „Schutz ohne Test“ | – |
| **F1** | Sandbox → `api/client.ts`, `DeleteEntityAction`, `CountConflictNotice`, `ClientRenamePage`, `de.json`, Tests; startet erst, wenn die Slice-Form (3) steht | typecheck, `npm test -- <Dateien>` gezielt, am Ende `npm test` und `build` (jeder Aufruf zählt, höchstens 3 Läufe) |
| **F2** | Rauchtest-Abschnitt schreiben **und selbst ausführen** (frischer Stack `down -v`, `up -d --build`; Korrekturen am laufenden Stack; bei Mangel/Skriptfehler zuerst Browserbeleg, dann Nachbesserung; Warten auf Elemente statt Pfad, boolesche Bedingungen, Klick nach Viewport-Wechsel neu messen) | ein frischer Gesamtlauf je Welle |

Gemeinsame Dateien nicht parallel (`HttpServer`, `ExceptionMapper`, `de.json`, `client.ts`, `smoke.mjs`). Jeder Auftrag nennt „entscheide selbst und implementiere“, die Regeln (a2)/(b)/(c)/(d) aus `AGENTS.md`, die Zahl der Läufe im Bericht und das Gegenprobenkontingent.

## 7. Invarianten und Risiken

1. Kein Zustand mit mehr Rechten als Soll: Leserolle vor Aufheben, Kompensation nur in Richtung „zurück auf den noch bestehenden Mandanten“.
2. „Mandant ohne Zuordnungen“ ist gültig und heilbar (Wiederholung, `ensureRegistered` + Zuordnung). Keine Waisen: Berechtigung nie ohne lebende Zeile verbleibend, außer durch Teilwirkung innerhalb eines Bibliotheksaufrufs (Wiederholung findet den Mandanten noch registriert).
3. Leerprüfung **vor** jeder Bibliothekswirkung und **unter Sperre** vor dem Löschen; `CLIENT_NOT_EMPTY` nur Anzahlen (Namensleck an den Administrator ausgeschlossen, T2 prüft die Schlüsselmenge).
4. Administrator sperrt sich nicht aus (L4); `security_admin` nie in `managers`.
5. Mandantenname wieder vergebbar (Zeile weg, `uq_client_name_key`); neuer Mandant erbt nichts (neue Id).
6. `assignment_log` bleibt (kein FK, Schnappschuss `client_name`); keine neue Protokollzeile.
7. Fenster Wettlauf (2) bleibt; Last: `getPermittedSecuredObjects` lädt alle Berechtigungen je Manager (E2 akzeptiert, `design-zuordnung.md` Risiko 9).
8. Künftige FKs auf `check_schema`/`client` (Bewertungen, E4) müssen `countContent` erweitern; bis dahin liefert der `23001`-Rückhalt 409 mit Nullzählern.

## 8. Folgen für die Story-Datei (Product Owner)

- Neues Format (`_vorlage.md`, Spalte „Ebene“), Größe `klein` ⇒ `mittel`. K11 und die Fragen am Ende sind beantwortet (Abschnitt 2, L2: Aufheben ist **nicht** idempotent, daher `ensureUnregistered`).
- AC5: Reihenfolge bestätigt, ergänzt um Leerprüfung und `ensureAuthorities` **vor** Wirkung sowie Kompensation durch `reconcileReaders`. AC7: „verhindert die Datenbank (`23503`)“ ⇒ „Neuzählung unter Sperre, `23001`/`23503` als Rückhalt“. AC8: gezählt werden Mandate **ohne den zu löschenden Mandanten**, Zählung nicht „vor dem Entziehen“.
- AC3/Fehlerform: `counts:{categories,checkElementTypes,unitsUnderTest}`, kein `references`; `design.md` Abschnitt 4 (Zeile `CLIENT_NOT_EMPTY`) und `S-LOESCHEN-REFERENZ` tragen diese Abweichung nach.
- Tests: `ClientApiIT.*` entfällt ⇒ `ClientDeletionServiceTest`, `ClientHttpSliceTest`, `LibraryClientAssignmentContractTest.*` (beide Stores), `ClientRepositoryIT.*`, `ExceptionMapperTest`; Frontend `DeleteEntityAction.test.tsx`, `ClientRenamePage.test.tsx` statt `ClientPage.test.tsx`; Ort der Aktion: Pflegeansicht (Umbenennen-Seite).
