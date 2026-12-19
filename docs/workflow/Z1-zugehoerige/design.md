# Z1 Technisches Design: Zugehörige je Mandant (`ClientAssociate`)

Stand: 2026-12-19. Autor: Architekt. Status: Entwurf zur Umsetzung. Grundlage: `orchestration-summary.md` (Z1 bis Z8, A1 bis A5, verbindlich), `spike.md` (Bibliotheksgrenzen, `security:1.1.0`), `E2-mandanten-schema/design.md`, `spike-rollenvergabe.md` (Abschnitt 4.1/4.2 und 8), Code-Stand `main`.

## 0. Nicht erledigt / offen

- **Abweichung zu US-Z1.2 (AC3, AC7, AC8: "Migration beim Start, Server nimmt erst danach Anfragen an, Start bricht ab") ist technisch nicht umsetzbar:** Rechte, Rollen und Berechtigungen anlegen verlangt eine Administratorsitzung; beim Start gibt es keinen Systemkontext (`security_admin` muss sein Initialpasswort sofort ändern, `spike-rollenvergabe.md` 4.1). Das Design ersetzt "beim Start" durch "im Bootstrap in der Administratorsitzung" plus Legacy-Modus (2.2, 2.5); Vorschlag für die Neufassung der ACs in Abschnitt 11. Der Product Owner muss Z1.2 und Z1.1 (AC1 "Start oder erste Zuordnung") entsprechend anpassen.
- Weitere Abweichungen (Fehlercodes/Schnitt) und Zusatzbedarf aus den Stories Z1.1 bis Z1.5: Abschnitt 11. `story-schnitt.md`, Z1.6 und Z1.7 lagen beim Abgleich noch nicht vor.
- Die Aussagen zu PostgreSQL (Tombstone-Löschung der Reader-Rolle, `getUsersWithAuthority(VIEW)` als Manager, Rolle-in-Rolle) sind nur über InMemory belegt (Spike). Die T3-Belege in Abschnitt 8 sind deshalb Pflicht, nicht Kür.
- Nicht gemessen: Laufzeit der Bestandsmigration und der zusätzlichen `getPermittedSecuredObjects`-Aufrufe gegen PostgreSQL mit realistischer Mandanten-/Benutzerzahl (R10).
- Keine ADR geschrieben (Entscheidungen stehen hier; Übernahme in `architecture.md` Abschnitt 9 durch den Orchestrator, siehe Abschnitt 10).
- Annahmen dieses Designs (zusätzlich zu A1 bis A5): **D1** Einzelinstanz-Betrieb (Docker Compose, ein Backend-Prozess; der Prozess-Lock `BOOTSTRAP_LOCK` genügt, Idempotenz deckt Doppelanläufe trotzdem ab). **D2** Technische Konten sind nur `security_admin` (bestehender Filter); weitere Administratoren werden wie bei Managern über `administrators()` ausgeschlossen. **D3** Beförderung eines Zugehörigen zum Manager: erst Manager vergeben, dann ausdrückliche Zugehörigkeit entziehen (so US-Z1.6 AC1; mein ursprünglicher Entwurf "bleibt bestehen" ist überholt; Details 3.3). **D4** `ClientExistencePort` darf um `allIds()` erweitert werden. **D5** Vor dem Deployment wird ein Datenbankabzug gezogen (Betriebsregel; sonst Teil des Deployment-Pakets).

## 1. Kernentscheidungen (Kurzfassung)

1. Neues Recht `CHECKIT_CLIENT_VIEW`, neue Rolle `CheckIt Client Associate` (enthält nur VIEW, **kein** `PERMISSION_READ`). Manager enthält zusätzlich Associate. Manager-Obergrenze bleibt exakt `{Inspector}`; Associate wird nur vom Administrator vergeben.
2. Rollenableitung je Mandant: **Manager** = MANAGE; **Prüfer** = INSPECT **und** VIEW; **Zugehöriger** = VIEW. Höchste Rolle gewinnt. `canInspect` = INSPECT und VIEW (fail-closed). Die Menge entsteht aus drei `getPermittedSecuredObjects`-Aufrufen und Mengenoperation, nicht aus `hasPermission` je Mandant.
3. **Sicherheitslücke vermeiden:** alle heutigen Aufrufer von `ClientContextResolver.forMember`, die "alles außer Manager" als Prüfer behandeln (CheckService, CheckLifecycleService, CheckEntryService, CheckProfileService), wechseln auf neues `forInspector` (Manager oder Prüfer, sonst 403). Sonst könnte ein Zugehöriger Prüfungen anlegen.
4. Listen ohne Wurzelrecht: Zugehörige = `getUsersWithAuthority(VIEW, Mandant)` minus `getUsersWithAuthority(MANAGE, Mandant)` (zwei Aufrufe, keine `getPermission`-Schleife). Der Manager braucht dafür nur das bereits vorhandene `PERMISSION_READ` am Mandanten.
5. Bootstrap bleibt **lazy im Sicherheitskontext des Administrators** (es gibt keinen Systemkontext, Spike 4.1). Es gibt zwei Zustände der `authority_ref`-Tabelle: *Alt* (6 Referenzen inkl. Reader) und *Neu* (7 Referenzen). Solange *Alt* gilt, verhält sich die Anwendung exakt wie bisher (kein Ausfallfenster für Manager/Prüfer nach dem Deployment); erst der letzte Schritt des Bootstraps (`references.complete`) schaltet die strenge Regel scharf.
6. Reihenfolge im Bootstrap: Rechte/Rollen/Kompositionen/Freigaben → **Prüfer-Bestandsmigration** (Zugehörigkeit explizit vergeben) → **Reader-Rückbau** (Berechtigungen widerrufen, Freigabe entfernen, Rolle löschen; Spike S5) → Referenzen auf *Neu* setzen. Jeder Schritt idempotent, Wiederanlauf ohne gespeicherten Fortschritt.
7. Auslöser des Bootstraps zusätzlich beim **Login und Passwortwechsel des Administrators** (bisher nur bei Mandanten-/Managerzuordnung): verkürzt das *Alt*-Fenster auf den ersten Administratorlogin nach dem Deployment.
8. Entzug eines Zugehörigen = Kaskade: erst explizite Prüfer-Zuweisung, dann Zugehörigkeit (jede Anweisung einzeln aufrufbar, einzeln gegenprüfbar). Entzug der Managerrolle ist vollständig (A2): explizite Prüfer- und Zugehörigen-Zuweisung des Benutzers auf diesem Mandanten werden vorher mit entfernt.
9. Wegfall: `reconcileReaders`, `releaseReaders`, `reconcile*`, Reader-Rolle/-Referenz/-Fakes und die Kompensation in `ClientDeletionService`. Behalten: `AssignmentIncompleteException` (für Teilausfall der neuen Kaskade).
10. Eine Flyway-Migration `V24` erweitert nur das CHECK `ck_assignment_log_role` (`ASSOCIATE`); sonst keine Schemaänderung. Rollback der Anwendung allein ist nach dem Bootstrap nicht sauber (Abschnitt 9): Abzug zurückspielen oder vorwärts reparieren.

## 2. Bibliotheksmodell und Bootstrap (`LibraryClientAccess`)

### 2.1 Zielmodell in `security:1.1.0`

| Objekt | Name | Inhalt / Konfiguration |
|---|---|---|
| Recht (neu) | `CHECKIT_CLIENT_VIEW` | per `ensureRight` |
| Rolle (neu) | `CheckIt Client Associate` | enthält VIEW; sonst nichts |
| Rolle | `CheckIt Inspector` | enthält INSPECT (unverändert, **kein** VIEW, Z4) |
| Rolle | `CheckIt Manager` | enthält MANAGE, Inspector, **Associate (neu)**, `PERMISSION_GRANT/REVOKE/READ` |
| Allowlist `ClientSecuredObject` | | lesen, ergänzen um Associate (nie überschreiben): Manager, Inspector, Associate |
| Obergrenze Manager/Mandant | `setGrantableAuthorities` | unverändert exakt `{Inspector}` (jeden Bootstrap neu gesetzt = Reparatur; Associate nie aufnehmen, sonst vergibt der Manager Zugehörige, Z1) |
| Reader | `CheckIt User Directory Reader` | wird nicht mehr angelegt; zurückgebaut (2.4) |

Zugehörige haben absichtlich kein `PERMISSION_READ` (Spike S3: sonst könnten sie Berechtigungsinhaber des Mandanten auflisten).

### 2.2 Referenzen (`authority_ref`)

- `REQUIRED_REFERENCES` wird zu zwei Konstanten:
  - `LEGACY_REFERENCES` = bisherige 6: `RIGHT_INSPECT`, `RIGHT_MANAGE`, `ROLE_INSPECTOR`, `ROLE_MANAGER`, `ROLE_USER_DIRECTORY_READER`, `RIGHT_USER_READ`.
  - `CURRENT_REFERENCES` = 7: `RIGHT_INSPECT`, `RIGHT_MANAGE`, `RIGHT_VIEW`, `ROLE_INSPECTOR`, `ROLE_MANAGER`, `ROLE_ASSOCIATE`, `RIGHT_USER_READ`. (`RIGHT_USER_READ` bleibt: wird von `LibraryAuthentication.hasUserReadPermission` genutzt; kein Eingriff dort.)
- `isComplete(current)` prüft `CURRENT_REFERENCES` (Typ je Eintrag und exakte Anzahl, wie heute); neu `isLegacyComplete(current)` prüft `LEGACY_REFERENCES` mit denselben Regeln. Weder noch (leere Tabelle, Teilzustand) bleibt fail-closed (`Map.of()` / `false`), wie heute.
- `AuthorityRefPort` bleibt unverändert (`complete` ersetzt die ganze Tabelle atomar in einer Transaktion: `DELETE` + Upsert, siehe `JdbcAuthorityRefRepository`). `symbolic_name varchar(32)` genügt (`ROLE_ASSOCIATE` = 14 Zeichen).
- **Strenger Modus** (nur bei `isComplete`): Rollenableitung nach 3.1. **Legacy-Modus** (`isLegacyComplete`): bisherige Logik unverändert (Manager = MANAGE, Prüfer = INSPECT, keine Zugehörigen). Der Legacy-Modus ist Übergang und wird im Folgerelease gelöscht (Backlog-Eintrag, Abschnitt 10).
- Begründung: Ohne diese Trennung wären nach dem Deployment bis zum ersten Administratorlogin alle Manager/Prüfer ausgesperrt (`isComplete` falsch, `myClientRoles` leer). Der Legacy-Modus ist kein Fail-open gegenüber dem Vorzustand: er liefert exakt das Verhalten des Vorgängerreleases und endet, sobald der Bootstrap fertig ist.

### 2.3 Ablauf `ensureAuthoritiesInLibrary` (neu; Checkpoint-Namen für `bootstrapStepCompleted`)

Läuft unverändert im Kontext der Administrator-Sitzung (Aufrufer `ClientAccessService.ensureAuthorities`, `ClientService.create`, `ClientDeletionService`, `ManagerAssignmentService`; neu AuthService, 2.5) unter `BOOTSTRAP_LOCK`; Fehler werden zu `RightsSetupUnavailableException` (503 `RIGHTS_SETUP_UNAVAILABLE`).

1. `rights`: `ensureRight` für INSPECT, MANAGE, **VIEW**.
2. `roles`: `ensureRole` Inspector, Manager, **Associate**.
3. `manager_ceiling_ready`: `setGrantableAuthorities(Manager, Mandanttyp, {Inspector})` (unverändert).
4. `role_contents`: `addIfMissing` Associate∋VIEW, Inspector∋INSPECT, Manager∋MANAGE, Inspector, **Associate**, `PERMISSION_GRANT`, `PERMISSION_REVOKE`, `PERMISSION_READ` (die heutigen Doppelaufrufe der Manager-Systemrechte in `manager_system_rights` entfallen).
5. `client_allowance`: Allowlist Mandanttyp lesen + Manager, Inspector, **Associate** ergänzen + setzen.
6. **nur wenn nicht `isComplete`:** `associate_migration` (2.4a), danach `reader_retirement_*` (2.4b).
7. `before_references`: `references.complete(CURRENT_REFERENCES)` (der strenge Modus gilt ab hier).

Alle fachlichen Lesungen laufen als Administrator; die Reihenfolge 4 vor 6 ist zwingend (die Migration verlässt sich darauf, dass Manager über die Komposition VIEW besitzen).

Hilfsklassen (kein `@Injectable`, kein oopdi-Konflikt): `AssociateMigration` und `ReaderRetirement` als paketprivate Klassen in `adapters/outbound/security/`, in `LibraryClientAccess` mit `new` erzeugt (bekommen `security`, `clients`/`ClientExistencePort`, einen Checkpoint-Callback). Zweck: `LibraryClientAccess` wächst sonst über 400 Zeilen. Wenn `ArchitectureTest` das beanstandet (nicht erwartet: es sind keine verwalteten Klassen), Klassen stattdessen als private Methoden belassen.

### 2.4 Bestandsmigration und Reader-Rückbau

**a) Prüfer-Bestandsmigration (Z5).** Für jede Mandanten-ID (`ClientExistencePort.allIds()`, neu, D4; Adapter: `SELECT id FROM client`; `FakeClientExistence` und Test-Fixtures nachziehen):

```
inspectHolders = getUsersWithAuthority(RIGHT_INSPECT, Mandant)   // Administrator hat PERMISSION_READ über die Wurzel
viewHolders    = getUsersWithAuthority(RIGHT_VIEW, Mandant)      // Manager sind hier enthalten (Komposition, Schritt 4)
Zu migrieren  = inspectHolders minus viewHolders                  // nur explizite Prüfer ohne Zugehörigkeit
für jeden: grantPermission(user, ROLE_ASSOCIATE, Mandant)        // vorher getPermission als Guard; Duplikat-Ausnahme fangen und per getPermission verifizieren
```

- Idempotent: ein zweiter Lauf findet nichts (`viewHolders` enthält die Migrierten). Wiederanlauf nach Abbruch ohne Fortschrittsspeicher; auch Mehr-Prozess-Start ist unkritisch (Duplikat wird als "vorhanden" behandelt, wie bei `ensureRight`).
- Manager, die zusätzlich explizit Prüfer sind, fallen heraus (haben VIEW über Manager). Benutzer, die zugleich Manager sind, bekommen keine explizite Zugehörigkeit (A1). **Administratoren** (`administrators()` bzw. `security_admin`) werden ebenfalls übersprungen (US-Z1.2 AC5); je übersprungenem Administrator ein Hinweis im Betriebslog ohne Namen (nur Zahl).
- Kosten: 2 Listenaufrufe je Mandant + 1 Vergabe je migriertem Prüfer (statt je Prüfer `getPermission` ×2). R10: jeder Aufruf lädt gegen PostgreSQL den ganzen `sec_*`-Graphen; die Messung (T3-Beleg) nennt die Gesamtdauer im Test-Log; einen Grenzwert gibt es nicht (Hinweis, kein Gate).
- Während der Migration gilt der Legacy-Modus (Zugehörigkeit wirkt dort nicht), also kein Fenster mit gesperrten Prüfern.
- Protokoll: kein Eintrag in `assignment_log` (Systemvorgang, kein Akteur im Sinne der Vergabe); ein INFO-Log "Zugehörigkeit migriert: Mandanten=n, Prüfer=m, Dauer=ms" ohne Namen.

**b) Reader-Rückbau (Z7, Spike S5, sichere Reihenfolge).** Nur wenn die Rolle `CheckIt User Directory Reader` (per Name) noch aktiv existiert; fehlt sie, ist der Schritt erledigt (Wiederanlauf-Kriterium; kein eigenes Flag):

1. `reader_permissions_revoked`: Reader steckt in keiner Rollenkomposition (Produktion vergibt ihn nur als direkte Permission auf der Wurzel; Test: `Role.containedRights` aller Rollen enthält ihn nicht, sonst zuerst `removeRightFromRole`). Bestandsermittlung: `getUsers()` im Administratorkontext, je Benutzer `getPermission(subject, Reader, Wurzel)`, vorhanden → `revokePermission(id)`. Kosten einmalig O(Benutzer); Administrator selbst überspringen.
2. `reader_allowance_removed`: Wurzel-Allowlist lesen, Reader entfernen, setzen (nur wenn enthalten; der Seeder setzt sie bei jedem Start ohnehin zurück).
3. `reader_role_deleted`: `deleteRole`.
4. (Schritt 7 oben) neue Referenztabelle ohne `ROLE_USER_DIRECTORY_READER`.

Teilausfall: jeder Schritt lässt einen konsistenten Zustand zurück (zuerst Rechte entziehen = nur weniger Rechte). Bleibt die Rolle nach 3 gelöscht, aber 7 nicht erreicht, ist der Legacy-Modus weiter gültig; `isLegacyComplete` prüft nur die Referenztabelle, nicht die Existenz des Readers, und `ensureRole(Reader)` wird **nie mehr** aufgerufen (sonst würde der Rückbau rückgängig gemacht). Im Legacy-Modus bleibt der Reader für nichts mehr nötig, weil kein neuer Code ihn nutzt.

Offene Nebenwirkung im Legacy-Fenster: Die Prüfer-Auswahl des Managers (Kandidaten = Zugehörige) ist vor der Migration leer; die Anmeldung und das Bearbeiten laufen weiter. Das Fenster endet mit dem ersten Administratorlogin (2.5).

### 2.5 Auslöser: Administratorlogin

`AuthService.login` und `AuthService.changePassword`: nach Erfolg, wenn `currentUser().canManageClients()` (und kein Passwortwechsel offen), ruft der Dienst `access.ensureAuthorities()` auf; `RuntimeException` wird geloggt (Typ, kein Text) und **nicht** an den Login weitergegeben (Login darf nie an Bootstrap scheitern; die nächste Administratoraktion wiederholt ihn). Dauer wird geloggt. Test T1 (Rekorder-Fake): Aufruf nur für Administrator, nicht bei Passwortwechselpflicht, Fehler geschluckt, Login-Ergebnis unverändert.

## 3. Ports, Adapter, Fachdienste

### 3.1 `ClientRole`, `ClientAccessPort`, `LibraryClientAccess`

- `ClientRole`: `MANAGER, INSPECTOR, ASSOCIATE` (Reihenfolge = absteigende Stärke, kein Vergleich über `ordinal`).
- `ClientAccessPort` bleibt syntaktisch unverändert (`myClientRoles`, `canManage`, `canInspect`). Semantik:
  - `myClientRoles()` strikt: `managers = permitted(MANAGE)`, `inspectors = permitted(INSPECT)`, `viewers = permitted(VIEW)`; Rolle: in `managers` → MANAGER; sonst in `inspectors ∩ viewers` → INSPECTOR; sonst in `viewers` → ASSOCIATE. Legacy: wie heute. Fehler/unvollständige Referenzen → `Map.of()` (fail-closed, wie heute).
  - `canInspect(id)` strikt: `hasPermission(INSPECT)` und, nur wenn wahr, `hasPermission(VIEW)` (Kurzschluss spart die zweite Abfrage; beide fail-closed). `canManage` unverändert. Heute ruft produktiver Code `canInspect/canManage` nicht auf (nur `ClientAccessService`, selbst ungenutzt); maßgeblich ist `myClientRoles`. Beide Wege bekommen Tests, damit sie nicht auseinanderlaufen.
  - Doppelte Last: `myClientRoles` wird je Anfrage von `forMember` aufgerufen und kostet jetzt 3 statt 2 Graphladungen. Kein Cache in Z1; Messung im Querschnitts-IT (Abschnitt 8), Backlog "Rollenkarte pro Anfrage zwischenspeichern" falls spürbar.
- `FakeClientAccess` (Profil `test`): `canInspect` bleibt `false` (heute); `setClientRoles` akzeptiert ASSOCIATE; keine weitere Änderung nötig.

### 3.2 `ClientContextResolver`: Rollenschutz (kritisch)

- Neu `forInspector(rawName)`: `forMember`, danach Rolle MANAGER oder INSPECTOR, sonst `AccessDeniedException` (403, wie `forManager`; kein Orakel, weil Mitgliedschaft schon feststeht).
- `forMember` bleibt für Lesezugriffe, die jede Rolle dürfen: `MyClientsService.find`, `list`. Umzustellen auf `forInspector`: `CheckService` (Zeilen 38, 43, 74), `CheckLifecycleService` (29, 46), `CheckEntryService` (234), `CheckProfileService` (35). Beleg-Suche vor dem Commit: `grep forMember` darf nur noch `MyClientsService` und `forManager`/`forInspector` selbst treffen.
- Bei `CheckScope` und `client.role() == MANAGER ? null : username`: ASSOCIATE erreicht diese Stellen nicht mehr (403 vorher); T1-Test je Dienst "ASSOCIATE → AccessDeniedException vor Repository-Zugriff" (Rekorder-Fake: kein Repository-Aufruf).
- `RecentChangesService` filtert auf MANAGER: unverändert.

### 3.3 `ClientAssignmentPort` / `LibraryClientAssignment`

Neu im Port (konkrete Vertragsklasse, `UnsupportedOperationException`-Standard):

| Methode | Bedeutung | Adapter |
|---|---|---|
| `List<String> viewRightHolders(long clientId)` | alle mit VIEW (inkl. Manager) | `usersWithRight(clientId, "RIGHT_VIEW")` |
| `List<String> associates(long clientId)` | explizite Zugehörige = `viewRightHolders` minus `managers` | 2 Listenaufrufe, keine `getPermission`-Schleife |
| `AssignmentChange assignAssociate(long clientId, String username)` | Benutzer über `listVisibleUsers` (Administratorkontext) auflösen; `getPermission(Associate)` vorhanden → `UNCHANGED`; sonst `grantPermission` | wie `assignInspector` heute |
| `AssociateRevocation revokeAssociate(long clientId, String username)` | siehe unten; Rückgabe (Record in `domain/assignment`: `associateRevoked`, `inspectorRevoked`) erlaubt dem Dienst je entzogener Rolle einen Protokolleintrag (US-Z1.4 AC6); "nichts vorhanden" = beide `false` → 404 | |

`revokeAssociate` (Kaskade, Reihenfolge verbindlich, jede Anweisung einzeln aufrufbar über `assignmentStepCompleted(step)`-Checkpoints `revoke_associate_before_inspector_revoke` / `..._before_associate_revoke`):
1. Benutzer in `viewRightHolders` suchen; nicht vorhanden → `UNCHANGED` (Dienst: 404 `ASSIGNMENT_NOT_FOUND`).
2. Ist er in `managers` → `FieldConflictException("ASSOCIATE_VIA_MANAGER")` (kein Entzug).
3. Explizite Prüfer-Permission (`getPermission(Inspector)`) vorhanden → `revokePermission` (**zuerst**: bricht es ab, bleibt der Benutzer Prüfer mit Zugehörigkeit = gültiger Zustand).
4. Explizite Associate-Permission `revokePermission`. Bricht das hier ab, ist der Benutzer Zugehöriger ohne Prüferrecht = gültiger Zustand. Ein Fehler nach Schritt 3 wird als `AssignmentIncompleteException` (503 `ASSIGNMENT_INCOMPLETE`) gemeldet; Wiederholung heilt.
5. Umgekehrte Reihenfolge wäre ebenfalls fail-closed (INSPECT ohne VIEW wird im strikten Modus verweigert), hinterließe aber einen toten Prüfereintrag; deshalb die genannte Reihenfolge.

Geänderte Methoden:
- `assignInspector(clientId, username)`: Voraussetzung explizite Zugehörigkeit, Prüfung und Vergabe **unter `ASSIGNMENT_LOCK`** (derselbe Lock wie `assignAssociate`/`revokeAssociate`/`revokeManager`; US-Z1.5 AC8, heute läuft `assignInspector` ohne Lock). Ablauf: Kandidaten = `associates(clientId)` (Managerkontext, nur PERMISSION_READ am Mandanten); Benutzername nicht darin → Fachfehler `ASSOCIATE_REQUIRED` (409, US-Z1.5 AC3; kein Orakel: Manager erfährt nicht, ob ein Benutzer im System existiert, "existiert außerhalb" und "existiert nicht" sind identisch). Ist er Manager → `INSPECTOR_VIA_MANAGER` (409, US-Z1.5 AC4; vorher `managers(clientId)` prüfen, weil Manager über Komposition VIEW haben, aber hier ausgeschlossen sind). Subjekt-Id kommt aus der View von `getUsersWithAuthority(VIEW)`; danach `getPermission(Inspector)`/`grantPermission` unverändert. Kein Zugriff mehr auf `getUsers()` im Managerkontext.
- `userExists(username)`: nur noch Administratorkontext (Manager-Zweig `containsUsername(listUsernames())` entfällt). `listUsernames()` nur noch im Administratorkontext (Plausibilitätsprüfung `security_admin` bleibt).
- `inspectors(clientId)` unverändert (Prüfer mit expliziter Permission). `inspectRightHolders` bleibt; der Dienst schneidet im strikten Modus mit `viewRightHolders` (ein INSPECT-Halter ohne VIEW ist wirkungslos und erscheint nicht in der Prüferliste).
- `revokeAssociate` und `assignAssociate` laufen ebenfalls unter `ASSIGNMENT_LOCK`. Bei Teilausfall (Prüfer entzogen, Zugehörigkeit scheitert) wirft der Adapter `AssignmentIncompleteException`; der Dienst schreibt dann **einen** `FAILED`-Eintrag (Rolle Zugehöriger) und nennt den bereits entzogenen Prüfer nicht gesondert (offene Klärung mit PO, Abschnitt 11). Wiederholung: bereits entzogene Prüferrolle ist kein Fehler (US-Z1.4 AC4).
- `revokeManager`: vor dem Entzug explizite Prüfer-Permission und explizite Associate-Permission des Benutzers auf diesem Mandanten entfernen (je `getPermission` + `revokePermission`; A2 "vollständig"; D3 Rest), zuletzt Manager (so bleibt bei Abbruch ein gültiger Zustand: Manager mit weniger redundanten Rechten). Checkpoints je Anweisung.
- `assignManager` (Z1.6): Manager-Permission vergeben (Reader-Schritt `reconcileAfterMainStep` entfällt, Löschung in Z1.6), **danach** die ausdrückliche Zugehörigkeit des Benutzers an diesem Mandanten entziehen, falls vorhanden (US-Z1.6 AC1, P4: Mandant bleibt zu jedem Zeitpunkt sichtbar; ausdrückliche Prüferrolle bleibt "Prüfer und Manager"). Scheitert der zweite Schritt, ist der Benutzer Manager mit redundanter Zugehörigkeit (harmlos, `associates` subtrahiert Manager); Wiederholung (`ASSIGNMENT_ALREADY_EXISTS`-Pfad) räumt auf, Fehler `AssignmentIncompleteException`.
- Löschen: `reconcileReaders`, `releaseReaders`, `reconcileAfterMainStep`, `reconcile(...)` (3 Überladungen), `READER_REFERENCE`, `MANAGE_RIGHT_REFERENCE` (Duplikat), den Import `Collection`; `assignmentStepCompleted(String)` bleibt als Test-Haken für die neue Kaskade.

Folgen für Tests/Fakes (alle betroffen, nicht optional):
- `FakeClientAssignment`: `reconcileReaders`/`releaseReaders`/`readerUsers`/`setReader`/`hasReader` entfernen; neu `associates`-Zustand (`assignedAssociatesByClient`, `setAssociates`), `viewRightHolders`, `assignAssociate`, `revokeAssociate` (mit Kaskade und `ASSOCIATE_VIA_MANAGER`), `assignInspector` verlangt Zugehörigkeit (sonst `NotFoundException`), `reset()` und `TestApplication.resetFakes()` ergänzen (Regel "neuer Zustand bekommt `reset()`").
- `FakeClientAssignmentTest` (Zeilen ~41, 76 bis 83 Reader-Tests löschen, Associate-Tests neu).
- `ClientDeletionServiceTest` (Zeilen 34/35, 62 bis 104: Reader-Kompensationstests löschen; Reihenfolge-Test auf `ensureAuthorities, ensureUnregistered, deleteWithSchema` kürzen), `ManagerAssignmentServiceTest` (Zeilen 97, 197 `AssignmentIncompleteException` aus Reconcile: auf "Hauptschritt teilweise" prüfen oder löschen), `InspectorAssignmentServiceTest`, `ManagerHttpSliceTest`, `InspectorHttpSliceTest`, `MyClientsHttpSliceTest`.
- `LibraryClientAssignmentFixture`, `LibraryClientAssignmentContractTest`, `LibraryClientAssignmentInMemoryContractTest`, `LibraryClientAssignmentPostgresContractIT` (Zeilen 117/127 Reader-Teilausfälle), `LibraryClientAccessContractTest` (Reader-Bootstrap-Checkpoints, Zeile ~101/457 "Abbruch nach jedem Schritt": Checkpointliste neu).

### 3.4 Fachdienste (Schicht `application`)

**`AssociateAssignmentService` (neu, Administrator)**, Muster `ManagerAssignmentService`:
- `list(ref)` = `GermanOrder.sort(assignments.associates(ref.id()))`.
- `candidates(ref)` = `listUsernames()` minus `managers` minus `associates` (technische Konten und `security_admin` sind durch den Adapter gefiltert; weitere Administratoren: Filter über `administrators()`).
- `assign(ref, rawUsername)`: Reihenfolge wie Managerdienst: Normalisieren → leer → `USERNAME_REQUIRED` (422) → `ensureAuthorities` → `ensureRegistered` → `userExists` sonst `USERNAME_UNKNOWN` (422) → Administrator → Konflikt `ADMINISTRATOR_CANNOT_ASSOCIATE` (409, US-Z1.3 AC5) → `username ∈ managers` → Konflikt `ASSOCIATE_VIA_MANAGER` (409, AC6; A1) → `listUsernames` enthält ihn sonst `USERNAME_UNKNOWN` → `assignAssociate` → `UNCHANGED` → `ASSIGNMENT_ALREADY_EXISTS` (409). Protokoll je Ausgang (`SUCCESS`; `DENIED` mit den Gründen `ADMINISTRATOR_CANNOT_ASSOCIATE`/`ASSOCIATE_VIA_MANAGER`; `FAILED` + `AssignmentFailureReason`; AC4/AC7-Fälle ohne Eintrag).
- `revokeAssociate(ref, rawUsername)`: `ensureAuthorities` → `revokeAssociate` → `UNCHANGED` → `NotFoundException("ASSIGNMENT_NOT_FOUND")` (404); `ASSOCIATE_VIA_MANAGER` als `DENIED` protokollieren und weiterreichen (409); Rest wie `InspectorAssignmentService.revokeInspector`.
- Prüfreihenfolge "Recht vor Suche": `contexts.forAdministrator` (Controller) geschieht **vor** jeder Port-Suche; T1-Rekorder-Fake belegt das.
- Protokoll: `AssignmentLogEntry.Role` bekommt `ASSOCIATE`; **DB-Constraint** `ck_assignment_log_role CHECK (role IN ('MANAGER','INSPECTOR'))` (V5) lehnt sonst die Zeile ab → Migration V24 (Abschnitt 4). Reasons sind frei (kein CHECK auf Werten, nur "SUCCESS ⇒ reason null"), neue Codes brauchen keine Migration.

**`InspectorAssignmentService` (Manager)**:
- `candidates(ref)` = `associates` minus explizite Prüfer (`inspectors`); Manager erscheinen nie (A3). Kein `listUsernames` mehr.
- `assign`: `userExists`-Prüfung entfällt; stattdessen Adapter-Prüfung (3.3): Nicht-Zugehöriger → 409 `ASSOCIATE_REQUIRED`, Manager → 409 `INSPECTOR_VIA_MANAGER`, bereits ausdrücklich Prüfer → 409 `ASSIGNMENT_ALREADY_EXISTS`. Dienst protokolliert `DENIED` mit `ASSOCIATE_REQUIRED`/`INSPECTOR_VIA_MANAGER` (US-Z1.5 AC9). Der Dienst fragt vorab `associates` (Rekorder-Fake belegt "Recht vor Suche": `forManager` zuerst); der Adapter bleibt zweite Verteidigungslinie unter Lock (Benutzer wurde zwischenzeitlich entzogen, AC8).
- `list`: Schnitt mit `viewRightHolders` (2.4 / 3.3); `manager`-Flag unverändert.
- Vergabeprotokoll Rolle `INSPECTOR` unverändert.

**`ManagerAssignmentService`**: unverändert bis auf Wegfall der Reader-Fehlerpfade; `revokeManager` nutzt die Adapter-Kaskade (3.3).

**`ClientDeletionService`**: Ablauf wird `requireAdministrator` → `find` → `ensureAuthorities` → `ensureUnregistered` → `deleteWithSchema`. `managers`/`releaseReaders`/`compensateReaders`/LOG entfallen, Abhängigkeit `ClientAssignmentPort` aus dem Konstruktor entfernen (Aufrufer: `TestApplication`/Tests prüfen). Persistierte Berechtigungen an einem gelöschten Mandanten entfernt `unregisterSecuredObject` (bestehendes Verhalten, im `ClientDeletion`-Vertrag belegt; Annahme, im Review prüfen).

**Benutzer löschen** (`UserAdministrationService.delete` → `LibraryUserAdministration`): kein Hook nötig; `deleteUser` der Bibliothek entfernt die Berechtigungen des Benutzers (E2 design 3.3: "Benutzer löschen entfernt die Berechtigung"). Ein T2-Test belegt: nach dem Löschen taucht der Benutzer in `associates`/`managers`-Listen nicht mehr auf (InMemory-Contract genügt, kein neuer IT).

## 4. Migration `V24__assignment_log_role_associate.sql`

```sql
ALTER TABLE assignment_log DROP CONSTRAINT ck_assignment_log_role;
ALTER TABLE assignment_log ADD CONSTRAINT ck_assignment_log_role CHECK (role IN ('MANAGER', 'INSPECTOR', 'ASSOCIATE'));
```

- `role varchar(16)` genügt. V3 bleibt unbelegt (Lücke, `MigrationRulesTest`), nächste freie Nummer ist **V24**.
- `MigrationRulesTest`: Regel für V24 ergänzen (nur `ALTER TABLE assignment_log`, benannte Constraints `ck_...`, kein `UPDATE`); die bestehende Schleife über V15/V16/V18/V19 bleibt unverändert.
- `FlywayMigrationsIT`: erwartete Zahl/letzte Version nachziehen; **eine** zusätzliche Methode: `ASSOCIATE` wird akzeptiert, ein unbekannter Wert verletzt `ck_assignment_log_role` (Javadoc-Risiko: Constraint-Wirkung auf realer PostgreSQL, ein Fake bildet das nicht ab).
- Rückwärtskompatibel: alte Anwendung schreibt nur `MANAGER`/`INSPECTOR`, liest das Protokoll nicht (`JdbcAssignmentLogRepository` hat nur INSERT).

## 5. HTTP

Alle Routen `RouteRole.SESSION_REQUIRED` (Rechteprüfung im Dienst/Resolver, wie Managerrouten); CSRF/Sitzung zentral (S-AUTH, S-CSRF, S-SITZUNGSABLAUF): je Route nur eine Zeile in der zentralen Routentabelle mit Rolle Administrator.

| Methode / Pfad | Kontext | Erfolg | Fehler |
|---|---|---|---|
| `GET /api/clients/{client}/associates` | `forAdministrator` | 200 `{client:{name}, associates:[{username}]}` | 401/403/404 `CLIENT_NOT_FOUND`/503 |
| `GET /api/clients/{client}/associate-candidates` | `forAdministrator` | 200 `{users:[{username}]}` | wie oben, 503 `USER_SELECTION_UNAVAILABLE` |
| `POST /api/clients/{client}/associates` Body `{username}` | `forAdministrator` | 201 `{username}` | 422 `USERNAME_REQUIRED`, `USERNAME_UNKNOWN` (Feld `username`); 409 `ASSIGNMENT_ALREADY_EXISTS`, `ADMINISTRATOR_CANNOT_ASSOCIATE`, `ASSOCIATE_VIA_MANAGER`; 503 `RIGHTS_SETUP_UNAVAILABLE`, `ASSIGNMENT_INCOMPLETE` |
| `DELETE /api/clients/{client}/associates/{username}` | `forAdministrator` | 204 | 404 `ASSIGNMENT_NOT_FOUND`; 409 `ASSOCIATE_VIA_MANAGER`; 503 `ASSIGNMENT_INCOMPLETE`, `RIGHTS_SETUP_UNAVAILABLE` |

- Neue Klasse `AssociateAssignmentController` (`PATH = "/api/clients/{client}/associates"`, Muster `ManagerAssignmentController`; Antworten nur Anmeldenamen, keine IDs). `HttpServer`: Konstruktor + 4 Routen; im 404-Handler `isClientDetailPath` um `associates`/`associate-candidates` und eine Methode `isAssociateRevokePath` (DELETE, 6 Segmente, `segments[4].equals("associates")`) ergänzen (sonst 404 ohne Fachcode). `ExceptionMapper`: `FieldConflictException` → 409 und `ValidationException` → 422 sind generisch; die Codes `ASSIGNMENT_ALREADY_EXISTS`/`ASSIGNMENT_NOT_FOUND` laufen über die bestehenden Pfade (Zeile 111 bis 118, 148); neue Codes brauchen nur dann Einträge, wenn dort eine Whitelist steht (beim Bauen prüfen, Slice-Test belegt Statuscode und Fehlerform).
- Bestehende Routen: Pfade/Antwortform von `inspectors`, `inspector-candidates` bleiben; geändert ist nur der Inhalt von `inspector-candidates` (jetzt nur Zugehörige) und `POST inspectors` (409 `ASSOCIATE_REQUIRED` für Nicht-Zugehörige und Unbekannte, 409 `INSPECTOR_VIA_MANAGER` für Manager). `GET /api/my-clients` und `/{client}` liefern zusätzlich `role: "ASSOCIATE"` (Enum-Name, kein Codeumbau im Controller).
- Zugehörige auf Prüfungs-/Schemaroutes: 403 (3.2). Zugehörige auf `GET /api/my-clients/{client}`: 200 mit Rolle.
- `RouteInventoryTest`: vier neue `assertTrue(routes.contains(...))`-Zeilen. `ApplicationWiringTest`/`ApplicationRootStartupTest`: wegen `HttpServer`-Konstruktor und neuer verwalteter Klassen einmal gezielt (Tag `startup`; Nachweis: `HttpServer.java` im Diff).

## 6. Frontend

Backend-Vertrag zuerst (Slice-Test), dann in einem Auftrag Frontend je Teil. Die Texte der Hinweise ("Für Zugehörige gibt es hier keine Bereiche.", Leerzustand "Ihnen ist noch kein Mandant zugeordnet. Der Administrator ordnet Sie zu.", Pflichttexte der Fehlerfelder) kommen aus den Stories (Z1.1 AC5/AC6, Z1.3, Z1.5 AC3/AC5), nicht aus den Beispielschlüsseln unten.

- `api/myClients.ts`: `ClientRole = 'MANAGER' | 'INSPECTOR' | 'ASSOCIATE'`. `api/assignments.ts`: `fetchAssociates`, `fetchAssociateCandidates`, `assignAssociate`, `revokeAssociate` (Muster `fetchManagers`...; Fehlercodes exakt wie Backend, Tests bilden die reale Form nach: `{ code: 'ASSOCIATE_VIA_MANAGER' }` usw.).
- `features/assignments/AssociatesPage.tsx` (+ `useAssociateAssignmentData` analog `useAssignmentData`; Wiederverwendung `AssignmentPanel` wie `ManagersPage`; Fehlerzuordnung der neuen Codes in i18n) und Route `clients/:client/associates` in `router.tsx` (neben Zeile 98, Verhalten ohne `manageClients` = Forbidden-Seite, `router.test.tsx` Listen Zeilen 67/97/171 anpassen). Einstieg: in `ClientsPage.tsx` (Zeile ~72, dort der Link "Manager von ‚…‘") ein zweiter Link "Zugehörige von ‚…‘".
- Anzeige der Rolle: `MyClientsPage.tsx` (Zeile 36) und `ClientOverviewPage.tsx` (Zeile 46) von der Zweifach-Ternäre auf eine Schlüsselabbildung (`myClients.manager|inspector|associate`) umstellen.
- `clientAreas.ts`: Zugehörige erhalten **keine** Bereiche (`areasForRole(..., 'ASSOCIATE') = []`, keine Änderung der Bereichstabelle nötig); `ClientOverviewPage`: leerer Zustand mit Hinweis `clientOverview.noAssociateAreas` (statt der Ternäre `noInspectorAreas`/`noAreas` drei Fälle).
- Kein Bereichslink, kein Aufruf von Prüfungsseiten für ASSOCIATE; Seiten, die `useMemberClient`-Rolle auswerten (`checks/*`, Typen `'MANAGER'|'INSPECTOR'`), bekommen für ASSOCIATE einen Guard (Weiterleitung auf `/my-clients/:client`); der Compiler zeigt die Stellen (`useMemberClient.ts` liefert `ClientRole`).
- Sitzungsrechte: **keine Änderung**. `myClients` wird serverseitig als `!user.canManageClients()` berechnet (`AuthController.java:112`), schließt also Zugehörige bereits ein; "Meine Mandanten" erscheint für jeden Nicht-Administrator.
- Prüferseite des Managers (`InspectorsPage.tsx`): leere Kandidatenliste zeigt Hinweis `inspectors.noCandidatesHint` ("Es gibt keine Zugehörigen ohne Prüferrecht. Benutzer ordnet der Administrator dem Mandanten zu."); die bisherige "alle Benutzer"-Formulierung prüfen und anpassen; Fehlercode `USERNAME_UNKNOWN` bleibt.
- Szenarien/Fakes (`frontend/src/sandbox/registry.tsx`, `fake*Backend.ts`): Szenarien `associates-empty`, `associates-list`, `associates-assign-error`, `associates-revoke-manager-conflict`, `my-clients-associate`, `inspectors-no-candidates`; jeder Eintrag einer Gruppe in `registryTestUtils.tsx` zuordnen (Abdeckungswächter `registry.test.tsx`), Fake bildet nur die im Slice-Test belegten Formen ab. i18n-Schlüssel (`de.json`): `associates.*` (Titel, Liste, leer, Zuordnen, Entziehen, Bestätigungsdialog, Zähler), `errors.ASSOCIATE_VIA_MANAGER`, `errors.ASSOCIATE_REQUIRED`, `errors.ADMINISTRATOR_CANNOT_ASSOCIATE` (Fehlercodes im Feldfehler/Errors-Mapping wie `ADMINISTRATOR_CANNOT_MANAGE`; `INSPECTOR_VIA_MANAGER` existiert), Text des Löschdialogs für Mandanten (US-Z1.3 AC11, bestehender Dialog in `ClientsPage.tsx`/Löschaktion: "Seine zugeordneten Manager, Prüfer und Zugehörigen verlieren den Zugriff."), `myClients.associate`, `clientOverview.noAssociateAreas`, `inspectors.noCandidatesHint`, Seitentitel für `document.title` im Router.
- UI-Standards: `ui-ux-interaction-standards` (Fokus nach Zuordnen/Entziehen, Bestätigungsdialog beim Entzug mit Hinweis "entzieht auch das Prüferrecht", keine IDs in Optionen).

## 7. Rauchtest und Datenbasis

- **Vortest:** `smoke-scope.ps1` ergibt `full` (Regel 4: `backend/`, Regel 10: Feature-Ordner); im Zweifel ohnehin `full`. Etappenende/Release immer `full`.
- **Datenbasis:** Jeder bisherige Prüfer im Seed braucht vorher die Zugehörigkeit. `scripts/smoke/seed.mjs`/`dataset.mjs`: nach der Managerzuordnung je Mandant zuerst `POST /associates` (Administrator) für alle `associates` und alle `inspectors` aus den Mandantendefinitionen, dann `POST /inspectors` als Manager. Neues Feld `associates` in den `dataset/*.mjs`-Definitionen (zusätzlich zu `managers`/`inspectors`); Verifikation `verify-dataset.mjs` um Zugehörige ergänzen.
- Neue Daten in `scripts/smoke/dataset/z1zugehoerige.mjs` mit Namenskonstanten in `dataset/schema.mjs`: Mandanten `Zugehoerige Ansicht` (anna Manager, ben und cora Zugehörige), `Zugehoerige Zuordnen` (dora Kandidat), `Zugehoerige Entziehen` (emil Zugehöriger und Prüfer: prüft Kaskade), `Zugehoerige Manager` (Fall `ASSOCIATE_VIA_MANAGER` beim Zuordnen). Konten anna/ben: **unverändert** (`seed-accounts.json` bleibt; ben bleibt Prüfer, ist nun zusätzlich explizit Zugehöriger; ein reiner Zugehöriger ohne Prüferrecht ist `cora` auf `Zugehoerige Ansicht`; neues Konto nur nötig, wenn cora/zoe/lena bereits belegt sind: dann `seed-accounts.json` erweitern).
- Abschnitt `sections/z1-zugehoerige.mjs` mit Präfix aus `DATA_SECTIONS` (`lib/config.mjs`): `Z1 admin US-Z1.x ` (Admin: Liste, Zuordnen, Doppelklick/Duplikat, Entziehen mit Dialog, Manager-Konflikt, 320 px) und `Z1 ben US-Z1.y ` bzw. `Z1 cora ...` (Zugehöriger sieht "Meine Mandanten" mit Rolle "Zugehöriger", Mandantenseite mit Hinweis ohne Bereiche, Direktaufruf einer Prüfungsseite → Forbidden). Pflicht: `node scripts/smoke/tools/check-prefixes.mjs` und TS-Check laut `AGENTS.md`. Manager-Prüferseite: leerer Kandidatenzustand in einem vorhandenen E2-Prüfer-Schritt (`sections/e2-pruefer.mjs`: "Pruefer Entziehen" erwartet dora wieder als Kandidatin: dora braucht dort Zugehörigkeit im Seed, sonst bricht der bestehende Schritt; Texte aus der echten Oberfläche übernehmen).
- **Altzustand-Beleg (guter Prüffall):** Vor dem Neuerzeugen der Datenbasis `scripts\smoke\snapshots\basis.dump` kopieren (z. B. `basis-vor-z1.dump`; nicht committen, falls `snapshots` ignoriert wird). Prüfskript `scripts/smoke/verify-z1-migration.mjs` (lokal, kein Docker-Build): alten Abzug einspielen (`db-up.ps1 -Fresh`), neues Backend starten, **vor** Administratorlogin: `ben` meldet sich an, `GET /api/my-clients` zeigt seine alte Rolle (Legacy-Modus, kein Ausfall); danach Administratorlogin, dann `ben`: weiter Prüfer, `GET /associates` des Mandanten enthält ben, Reader-Vergaben weg (`anna` sieht in `inspector-candidates` nur Zugehörige). Zweiter Administratorlogin ändert nichts.
- Frischer Stack/Volllauf nur durch den Orchestrator (`run-isolated.ps1 -Scope full`), ein Volllauf je Welle; Abzug neu erzeugen, `verify-dataset.mjs` grün (Regel "Dataset geändert ⇒ Abzug neu").

## 8. Arbeitspakete (Reihenfolge, Dateien, Prüfungen)

### 8.0 Zuordnung zu den Stories (Stand: Z1.1 bis Z1.5 liegen vor; Z1.6 Rückbau Wurzelrolle und Z1.7 Rauchtest/Demo nach Titeln in den Stories)

| Story | Pakete | Inhalt aus diesem Design |
|---|---|---|
| Z1.1 Rolle und "Meine Mandanten" | B1a, B1b (Backend, 2 Teile), F2 (klein) | Recht/Rolle/Komposition/Allowlist/Ceiling (2.1, 2.3 Schritte 1 bis 5), `CURRENT_REFERENCES`, `ClientRole.ASSOCIATE`, `myClientRoles` (ASSOCIATE), `forInspector` und Umstellung der vier Dienste (3.2), Rollenanzeige/Übersichtshinweis (6) |
| Z1.2 Bestandsmigration und Lesepfad | B2a (Migration + Legacy-Modus + Auslöser), B2b (Lesepfad INSPECT ∧ VIEW) | 2.2 Legacy, 2.4a, 2.5, `canInspect`/`myClientRoles` strikt; Reihenfolge: erst Migration, dann strenge Regel (Test "Migration ausgelassen ⇒ Prüfer ausgesperrt" = AC8) |
| Z1.3 Zugehörige zuordnen | B3 (Adapter + Dienst + `V24` + HTTP), F1, R-Teil | `associates`, `assignAssociate`, `AssociateAssignmentService.assign/list/candidates`, Controller, Löschdialog-Text |
| Z1.4 Zugehörige entziehen | B4a (klein, Backend+Frontend in einem Auftrag) | `revokeAssociate` (Kaskade, Checkpoints), Dienst, Route, T3-Methode "Benutzer löschen" |
| Z1.5 Prüfer nur aus Zugehörigen | B5 (Adapter + Dienst + Slice), F3 (Hinweis/Fehler), R-Teil | 3.3 `assignInspector`, `InspectorAssignmentService.candidates/assign/list`, Codes `ASSOCIATE_REQUIRED`/`INSPECTOR_VIA_MANAGER` |
| Z1.6 Rückbau Wurzelrolle | B6 | 2.4b (Reader-Rückbau im Bootstrap, `CURRENT_REFERENCES` von 8 auf 7), Löschungen und Fake-/Testanpassungen aus 3.3, `ClientDeletionService`, `revokeManager` vollständig, Manager-Zuordnung bei vorhandener Zugehörigkeit (D3) |
| Z1.7 Rauchtest/Demo | R1 | Abschnitt 7 |

Staffelung bis zum Release: Bis einschließlich Z1.5 bleiben Reader-Rolle, `reconcile*`/`releaseReaders` und deren Referenz **unverändert bestehen** (`CURRENT_REFERENCES` = 8 Einträge: 6 alte + `RIGHT_VIEW` + `ROLE_ASSOCIATE`); die 8er-Menge wird nie ausgeliefert, nur Z1.6 liefert den Endzustand (7 Referenzen). So bleibt jede Story klein und der Reader-Rückbau hat genau einen Ort. Ausgeliefert wird erst nach Z1.7 (Z8).

**Lesehilfe für die Tabelle unten:** Sie beschreibt den Detailschnitt nach Schicht (Nummern B1a, B1b, B2, B3, B4, F1, F2, R1). Je Story gilt: *B2 (Zuweisungsadapter)* wird auf Z1.3 (`associates`, `assignAssociate`), Z1.4 (`revokeAssociate`), Z1.5 (`assignInspector`) und Z1.6 (alle Löschungen/Reader, `revokeManager`) verteilt; *B3 (Fachdienste)* auf die Dienste der jeweiligen Story (`ClientDeletionService`-Vereinfachung und Reader-Fehlerpfade erst Z1.6; Administrator-Auslöser in `AuthService` gehört zu Z1.2); *B4 (HTTP)* auf Controller/Routen der Stories Z1.3 und Z1.4 (Z1.5 ändert nur Inhalt bestehender Routen). Der Product Owner schneidet endgültig im `story-schnitt.md`; die Reihenfolge der Backend-Stories (Z1.1 → Z1.2 → Z1.3 → Z1.4 → Z1.5 → Z1.6) ist maßgeblich, nie parallel (gemeinsames `target`, gemeinsame Dateien).

Backend-Frontend-Reihenfolge je Story: erst Backend-Vertrag per Slice-Test, dann Frontend (kleine Stories wie Z1.4 in einem Auftrag). Schätzung je Paket ≤ 25 Minuten Agentenzeit; B1a und die Z1.3-Teile sind die größten: bei Überschreitung beim Zuschnitt nachschneiden, nicht erweitern.

| Nr | Paket | Inhalt / Dateien | Tests (Ebene) | Abhängigkeit |
|---|---|---|---|---|
| **B0** | Vorbereitung (Orchestrator) | Abzug `basis.dump` sichern (7); Annahmen D1 bis D5 bestätigen; Stories gegen Abschnitt 11 abgleichen | – | – |
| **B1a** | Bootstrap + Migration (**aufgeteilt:** Z1.1 = Recht/Rolle/Komposition/Allowlist/`CURRENT_REFERENCES`/`ClientRole.ASSOCIATE`/`FakeClientAccess`; Z1.2 = `isLegacyComplete`, `AssociateMigration`, `ClientExistencePort.allIds()` + Adapter + `FakeClientExistence`; Z1.3 = `AssignmentLogEntry.Role.ASSOCIATE`, `V24`, `MigrationRulesTest`, `FlywayMigrationsIT`-Methode; Z1.6 = `ReaderRetirement`) | `LibraryClientAccess` (Konstanten, Ablauf 2.3), Hilfsklassen, Port-/Enum-Änderungen wie links | T1/InMemory: `LibraryClientAccessContractTest` (Checkpoint-Abbruch nach jedem neuen Schritt, Wiederanlauf; Migration Altzustand ×2 idempotent; Reader weg (Z1.6); Manager-Obergrenze exakt `{Inspector}`; Referenzzustände Alt/Neu/leer/teil); T3: `LibraryClientAccessPostgresContractIT` +1 Methode in Z1.2 (Altzustand, zweimal, Dauer im Log; in Z1.6 ergänzt um Tombstone-Reader), `FlywayMigrationsIT` +1 Methode in Z1.3 (V24-CHECK) | B0 |
| **B1b** | Rollenableitung + Schutz | `LibraryClientAccess.myClientRoles/canInspect` (strikt/Legacy), `ClientContextResolver.forInspector` + Umstellung der vier Dienste, `MyClientsService` | T1: Resolver (ASSOCIATE→403 vor Repo, Rekorder), vier Dienste, `MyClientsServiceTest`, `ClientContextResolverTest`; InMemory-Contract: Rollenableitung 3 Fälle, `canInspect` INSPECT∧VIEW, Prüfer ohne VIEW = kein Zugriff | B1a (gleiche Datei) |
| **B2** | Zuweisungsadapter | `ClientAssignmentPort`, `LibraryClientAssignment` (3.3, Löschungen), `FakeClientAssignment`, `FakeClientAssignmentTest`, `TestApplication.resetFakes`, Fixture/Contract-Tests | T1/InMemory: Kaskade je Anweisung, `assignInspector` ohne Zugehörigkeit abgelehnt, Manager-Entzug vollständig, Manager-Listen ohne Wurzelrecht; T3: `LibraryClientAssignmentPostgresContractIT` +1 Methode (Zugehöriger→Prüfer→Entzug mit Manager-Kontext, `getUsersWithAuthority(VIEW)` ohne Wurzelrecht, Rolle-in-Rolle) | B1b |
| **B3** | Fachdienste | `AssociateAssignmentService` (neu), `InspectorAssignmentService`, `ManagerAssignmentService`, `ClientDeletionService`, `AuthService` (Administrator-Auslöser), `AssignmentFailureReason` | T1 (Rekorder-Fakes: Recht vor Suche, Fehlercodes, Protokoll je Ausgang), kein IT | B2 |
| **B4** | HTTP | `AssociateAssignmentController`, `HttpServer` (Routen, 404-Pfade), ggf. `ExceptionMapper`, `RouteInventoryTest`, zentrale Routentabelle, Slice-Tests `AssociateHttpSliceTest` (neu), `InspectorHttpSliceTest`, `ManagerHttpSliceTest`, `MyClientsHttpSliceTest` | T2: Slice (401/403/404/409/422, Fehlerform, nur Anmeldenamen, ASSOCIATE-403 auf Prüfungsroute und Rolle in `my-clients`); Tag `server` gezielt + final je einmal; Tag `startup` einmal (Nachweis `HttpServer.java` im Diff) | B3 |
| **REV** | Review (Orchestrator) | unabhängig, nur lesend, Diff B1a bis B4 (Rechte, Migration, Sicherheitsadapter): eine Runde; Prüfpunkte: Rekorder "Recht vor Suche", jede `forMember`-Stelle, fail-closed bei Referenzzuständen, Trivial-ITs, Reader nie wieder angelegt | – | B4 |
| **F1** | Frontend Administratorseite | `api/assignments.ts` (+Test), `AssociatesPage`, `useAssociateAssignmentData`, Route/`router.test.tsx`, `ClientsPage`-Link, i18n, Szenarien + `registry`-Gruppen | T1 jsdom + axe, Fehlercodes exakt wie Backend | B4 |
| **F2** | Frontend Rollenanzeige/Prüferseite | `api/myClients.ts`, `MyClientsPage`, `ClientOverviewPage`, `clientAreas`, `useMemberClient`-Guards, `InspectorsPage` Hinweis, i18n, Szenarien | T1 jsdom, `ClientOverviewPage.test`, `MyClientsPage.test`, `InspectorsPage.test`; `verify-story.ps1` | F1 (gemeinsam `de.json`, `registry.tsx`) |
| **R1** | Rauchtest/Datenbasis | `dataset/*.mjs`, `dataset/z1zugehoerige.mjs`, `schema.mjs`, `seed.mjs`, `verify-dataset.mjs`, `sections/z1-zugehoerige.mjs`, `lib/config.mjs` (`DATA_SECTIONS`), `verify-z1-migration.mjs`, ggf. `seed-accounts.json` | T4: Teillauf `--only "Z1 "`; Gegenprobe nur bei neuem Interaktionsmuster; Volllauf einmal durch den Orchestrator am Wellenende; Altzustandsprüfung (7) | F2 |

Konfliktstellen: `LibraryClientAccess` (B1a/B1b nacheinander, nie parallel), `LibraryClientAssignment`+Fakes (B2), `HttpServer`/`RouteInventoryTest` (B4), `de.json`/`registry.tsx` (F1 vor F2), `scripts/smoke/dataset/*` (R1). Backend und Frontend dürfen erst parallel laufen, wenn B4 fertig ist (Vertrag per Slice-Test); F1 und F2 nicht gleichzeitig.

Gegenproben (je Story höchstens zwei, Einzeltestlauf, Meldung an der erwarteten Assertion lesen, danach Wiederherstellung mit Hash und `LastWriteTime`):
- B1b: strenge Regel auf "nur INSPECT" zurücksetzen → Test "Prüfer ohne Zugehörigkeit erhält keinen Zugriff" muss rot werden. Zweite: `forInspector` in einem Prüfungsdienst durch `forMember` ersetzen → "ASSOCIATE → 403" rot.
- B2: Kaskade ohne den Prüfer-Entzug (Anweisung 3 entfernen) → "nach Entzug keine INSPECT-Permission" rot; `assignInspector` ohne Zugehörigkeitsprüfung → "Nicht-Zugehöriger abgelehnt" rot.
- B1a: Bootstrap ohne Schritt 4 "Manager∋Associate" → Migration vergibt Manager eine Zugehörigkeit (Test "Manager erhalten keine explizite Zugehörigkeit") rot.

`ArchitectureTest`: neue Klassen im richtigen Paket (`application` ohne `java.sql`, Controller in `adapters.inbound.http`, Port-Methoden nur in Vertragsklassen im Wurzelpackage, Hilfsklassen paketprivat und nicht verwaltet). Je Paket läuft: gezielt, einmal Unit-Suite (`-DexcludedGroups=integration,server`), nur neue/geänderte ITs; Docker-Gesamtlauf aller ITs einmal am Etappenende (Migrationen, Sicherheitsadapter betroffen); Startup-Tag nur B4 + Etappenende; Servertag B4 zweimal.

## 9. Risiken, Rollback, Folgen

| Nr | Risiko | Gegenmaßnahme |
|---|---|---|
| Z-R1 | Zugehöriger gilt als Prüfer (heutiges `forMember`-Muster) | 3.2, T1 je Dienst, Gegenprobe, Review-Punkt |
| Z-R2 | Aussperrung nach Deployment bis zum Bootstrap | Legacy-Modus (2.2) + Auslöser Administratorlogin (2.5); Verfahren: nach Deployment einmal als Administrator anmelden (Teil der Demo/Deploy-Doku) |
| Z-R3 | Bootstrap scheitert mitten in der Migration | Idempotenz ohne Fortschrittsspeicher, Legacy-Modus bleibt gültig, 503 `RIGHTS_SETUP_UNAVAILABLE` an Administratoraktionen, Checkpoint-Tests |
| Z-R4 | Reader zu früh gelöscht, Referenz noch *Alt* | Reihenfolge 2.4; Legacy-Modus braucht Reader für nichts mehr (neuer Code nutzt ihn nicht); `ensureRole(Reader)` nie wieder |
| Z-R5 | PostgreSQL verhält sich anders als InMemory (Tombstone, Rolle-in-Rolle, `getUsersWithAuthority` als Manager) | T3-Methoden B1a/B2; Review |
| Z-R6 | R10: 3 statt 2 Graphladungen je Anfrage, Migration O(Mandanten) | messen im IT-Log; Backlog "Rollenkarte je Anfrage zwischenspeichern" |
| Z-R7 | Manager sieht alle Benutzer weiter (Reste) | Kein Pfad nutzt mehr Wurzel-`getUsers()` im Managerkontext (Grep-Nachweis im Review); `userExists`/`listUsernames` nur Administrator |
| Z-R8 | Zugehörige haben `PERMISSION_READ` nicht: Listen nur für Administrator/Manager | Absicht; Test "Zugehöriger kann Listen nicht abrufen" (Slice 403) |
| Z-R9 | Inkonsistenz Manager + explizite Zuweisung (D3) | vollständiger Entzug (3.3); Listenlogik subtrahiert Manager; offen für PO-Abgleich |
| Z-R10 | Zugehörigkeit entzogen, Kaskade bricht ab | Reihenfolge Prüfer→Zugehörig liefert gültige Zwischenzustände, 503 `ASSIGNMENT_INCOMPLETE`, Wiederholung heilt |

**Rollback (Deployment ist live).** Vor Start der neuen Version Datenbankabzug (D5). Nach Start der Migration (also erstem Bootstrap) gilt:
- *Daten bleiben lesbar:* V24 weitet nur einen CHECK; die alte Anwendung schreibt nur `MANAGER`/`INSPECTOR` und liest das Protokoll nicht; zusätzliche Bibliotheks-Rollen/-Rechte/-Berechtigungen ignoriert sie (Allowlist ergänzt sie nur additiv, Ceiling unverändert).
- *Zugriff nicht automatisch:* Die alte Version erwartet genau 6 Referenzen inkl. Reader; die Tabelle hat danach 7 andere. Folge: `isComplete` falsch, alle Manager/Prüfer sehen keine Mandanten, bis ein Administrator eine Aktion mit `ensureAuthorities` ausführt (alte Version legt dann den Reader neu an, aber Manager verlieren die Reader-Vergabe; ohne `reconcile` ist die Prüfer-Auswahl bis zur nächsten Manageraktion unbrauchbar).
- **Empfehlung:** Rollback = Wiederherstellen des Abzugs (D5) samt alter Version; sonst vorwärts reparieren (Fix-Release). Wer schonenderen Rollback will, braucht Phasentrennung (neue Referenzen in eigener Tabelle, Reader erst im Folgerelease zurückbauen); das widerspricht Z7 für dieses Release und ist bewusst **nicht** vorgesehen (Entscheidung an Auftraggeber, falls gewünscht).
- Vor Release dokumentieren: Deploy-Doku `deployment/server/README.md` um "nach Deployment einmal als Administrator anmelden" und "Abzug vor Deploy" ergänzen.

## 10. Auswirkungen auf Projektdokumente (der Orchestrator zieht nach)

- `docs/workflow/00-masterplan/strategy.md`: Rollenmodell Abschnitt (Zeilen ~188 bis 211: Tabelle um "Zugehöriger" ergänzen; Komposition Manager enthält Prüfer **und** Zugehörigen; O10 "Manager weist Prüfer zu" bleibt, aber "nur an Zugehörige"; Zeile ~208 "Manager sieht alle Benutzer des Systems" wird **überholt**: nur Zugehörige seines Mandanten); Glossar um `Zugehöriger`/`ClientAssociate`; Entscheidungstabelle O-Fragen um Z1 bis Z8.
- `docs/workflow/00-masterplan/roadmap.md`: Zeilen 26/30 (Kette Administrator → Manager → Prüfer) um "Administrator ordnet Zugehörige zu" ergänzen; Etappe Z1 eintragen.
- `docs/workflow/00-masterplan/architecture.md`: 3.6 Sicherheitsanbindung (Reader entfällt, Rolle Associate, zwei Referenzzustände, Auslöser Administratorlogin); Abschnitt 9 ADR-Liste: ADR "Zugehörigkeit als explizite Rolle, Prüfer nur an Zugehörige, Reader entfällt"; R10-Hinweis (3 Graphladungen).
- `docs/workflow/E2-mandanten-schema/design.md`: Tabelle (Zeile 12 `V3` unverändert), `authority_ref`-Zeile 44 (Referenzen), Abschnitt 3.3/3.4 (Reader, `reconcile`) und die Teilausfalltabelle Zeilen 111 bis 113 mit Verweis "überholt durch Z1 (Reader entfällt)", Hinweis "US-2.8 entfällt" bleibt, Ergänzung: "Reader-Konzept (Spike 8.1, K13) ist mit Z1/Z7 beendet". `spike-rollenvergabe.md` Abschnitt 8.1: Kopfzeile "überholt durch Z1".
- `AGENTS.md`: Rollenzeile "Seit 1.1.0 vergibt der Manager Pruefer zielbezogen (Obergrenze ...)" um Associate ergänzen (Obergrenze bleibt exakt `{Inspector}`; Associate nur Administrator); Lehre "Bootstrap läuft lazy im Administratorkontext, Referenzzustand Alt/Neu"; nach der Etappe prüfen (Skill `session-reflection-agents-md`).
- `docs/stories/INDEX.md`, `docs/lehren/INDEX.md` nach Etappenende.
- Backlog: Legacy-Modus im Folgerelease löschen (`isLegacyComplete`, Alt-Pfad in `myClientRoles`/`hasClientRight`); "Rollenkarte je Anfrage zwischenspeichern" (R10); `RIGHT_USER_READ`-Referenz prüfen (nur Fast-Path in `LibraryAuthentication`).

## 11. Abgleich mit den Stories des Product Owners

Stand 2026-12-19 14:56: gelesen wurden `story-schnitt.md`, US-Z1.1 bis US-Z1.7 (Stories nicht bearbeitet). Der Schnitt (Reihenfolge Z1.1 → Z1.2 → Z1.3 → Z1.4 → Z1.5 → Z1.6 → Z1.7, Reader-Rückbau erst nach Z1.5, Release nur gemeinsam) ist mit dem Design vereinbar (8.0). Übernommen: alle Fehlercodes und Routenentscheidungen der Stories (`ADMINISTRATOR_CANNOT_ASSOCIATE`, `ASSOCIATE_VIA_MANAGER` beim Zuordnen und Entziehen, `ASSOCIATE_REQUIRED`, `INSPECTOR_VIA_MANAGER`, `USERNAME_UNKNOWN`/`USERNAME_REQUIRED` nur im Administratorkontext, `ASSIGNMENT_INCOMPLETE`, `RIGHTS_SETUP_UNAVAILABLE`), Beförderung (Z1.6 AC1, D3), Sperre (Z1.5 AC8, `ASSIGNMENT_LOCK`), Rollenwert "Zugehöriger" im Protokoll. Die Routen `/associates` und `/associate-candidates` nennen die Stories nicht; sie sind hier festgelegt (5) und von den Stories zu übernehmen.

### 11.1 Abweichungen und Änderungswünsche an die Stories (der Product Owner entscheidet; hier nur technischer Befund)

| Nr | Story / Stelle | Befund | Vorschlag |
|---|---|---|---|
| A | Z1.2 AC3, AC7, AC8; Z1.6 AC5, AC6; P7; Betriebshinweis "beim ersten Start ohne manuellen Schritt"; Z1.1 AC1 "Start"; Test-Vorschläge `ApplicationStartupOrderTest.decommissionRunsBeforeServerAcceptsRequests`, `ReaderDecommissionTest`, `AssociateBackfillTest` (Start) | Migration und Rückbau können **nicht beim Start** laufen: Rechte, Rollen, Berechtigungen anlegen verlangt eine Administratorsitzung, es gibt keinen Systemkontext (`spike-rollenvergabe.md` 4.1; `security_admin` hat sofort Passwortwechselpflicht). "Start bricht ab, Server nimmt keine Anfrage an" ist deshalb nicht erfüllbar. | Neufassung: Migration/Rückbau laufen im **Bootstrap in der Administratorsitzung** (bei jeder Administratoraktion mit `ensureAuthorities` und **neu beim Login/Passwortwechsel des Administrators**). Bis dahin gilt der Legacy-Modus (altes Verhalten, kein Ausfall; 2.2). AC3 neu: "Die strenge Lesepfad-Regel ist erst scharf, wenn die Migration vollständig durchgelaufen ist; bis dahin arbeiten Prüfer wie zuvor." AC7 neu: "Scheitert die Migration, bleibt der Legacy-Modus gültig, der Administratoraufruf meldet 503 `RIGHTS_SETUP_UNAVAILABLE`, der Betriebslog nennt Schritt und Fehlerart ohne Namen; die nächste Administratoranmeldung/-aktion setzt fort." Startabbruch entfällt; Tests nach 8 (Checkpoint-Abbruch, Wiederanlauf per zweitem `ensureAuthorities`). Demo-/Betriebsanleitung: nach dem Deployment einmal als Administrator anmelden. |
| B | Z1.2 AC1/AC5 | Algorithmus ist mit AC1/AC5 vereinbar (Manager mit ausdrücklicher Prüferrolle fällt über die Manager-Komposition heraus, Administratoren werden übersprungen); Hinweiszeile im Betriebslog nur als Zahl. | keine Änderung. |
| C | Z1.2 AC6 | "404 `CLIENT_NOT_FOUND`" für Prüfer ohne Zugehörigkeit folgt automatisch daraus, dass der Mandant nicht in `myClientRoles` steht (`forMember`). | keine Änderung. |
| D | Z1.4 AC6 | Protokoll "je entzogener Rolle ein Eintrag" braucht ein Rückgabeobjekt der Kaskade (`AssociateRevocation`, 3.3). Bei Teilausfall (Prüfer entzogen, Zugehörigkeit scheitert) erzeugt der Dienst nur einen `FAILED`-Eintrag für die Zugehörigkeit. | AC6 klarstellen: bei Teilausfall genügt ein `FAILED`-Eintrag (Rolle Zugehöriger) oder zusätzlich ein `SUCCESS`-Eintrag Prüfer (Aufwand: Rückgabe über die Exception; Empfehlung: ein Eintrag). |
| E | Z1.6 AC5 Schritt (1) "Rolle aus der Komposition Manager entfernt" | Im Produktivcode ist der Reader **nicht** in "Manager" komponiert (nur direkte Permission auf der Wurzel); Schritt (1) ist in Produktion ein No-op und wird nur defensiv geprüft (kein Test darf die Komposition voraussetzen). | AC5 abschwächen: "(1) falls vorhanden". |
| F | Schnitt "entfällt `USER_SELECTION_UNAVAILABLE`" | Der Fehlerpfad bleibt im Administratorkontext bestehen (`listUsernames` prüft Plausibilität über `security_admin`); entfällt nur auf Managerrouten. | Hinweis in Z1.5 AC6 genügt. |
| G | Z1.3 Frontend-Abschnitt "Link neben Manager" | Link sitzt in `ClientsPage.tsx` (Manager-Link Zeile ~72); `router.test.tsx` kennt die Routenliste (Zeilen 67/97/171) und muss mit angepasst werden. | Konfliktstelle im Frontend-Auftrag benennen. |
| H | Z1.1 Größe/Schnitt | B1a/B1b enthalten bei Z1.1 neben Backend die Resolver-Umstellung (kritischer Schutz gegen "Zugehöriger = Prüfer", 3.2) und zwei Dienste; die Story nennt den Schutz nicht ausdrücklich. | Z1.1 AC3 um "Zugehöriger erhält auf Prüfungs-, Prüfprofil- und Schemaadressen 403 `FORBIDDEN`" ergänzen (laut Story-Text bereits Bereichsadresse 403); T1-Test je Dienst. |
| I | Z1.7 AC1 Konto "emil" | Konten bleiben aus `seed-accounts.json`; neue Konten nur nötig, wenn cora/zoe/lena belegt sind (7). | keine Änderung. |
| J | Z1.3 AC11 / P2 | Zugehörige blockieren das Löschen nicht; Berechtigungen am gelöschten Mandanten räumt `unregisterSecuredObject` auf (Annahme, im Review und per bestehendem Löschvertragstest zu prüfen). | Beleg im Review. |

Offen für den Orchestrator: Annahmen D1 bis D5 (Abschnitt 0) bestätigen; Entscheidung, ob der Auftraggeber die Wartezeit "bis zum ersten Administratorlogin nach dem Deployment" (Legacy-Modus, Prüferauswahl leer) akzeptiert. Alternative ohne Legacy-Modus (einfacher, aber Ausfall bis zum ersten Administratorlogin): Abschnitt 2.2, Absatz "Begründung".

