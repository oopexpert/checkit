# E2 Design Zuordnung (US-2.12 bis US-2.16)

Stand: 2026-12-06. Autor: Architekt. Status: Entwurf zur Abnahme; **ergänzt** `design.md` (Abschnitte 3.4, 4 und Fehlercodes bleiben bestehen, die in Abschnitt 11 genannten Zeilen werden durch dieses Dokument präzisiert). Grundlage: `story-schnitt.md` (K1, K4, K5, K8, K13), `spike-rollenvergabe.md` Abschnitt 8/8.1, Stories 2.12 bis 2.16, bestehender Code (`ClientAccessPort`, `LibraryClientAccess`, `LibraryAuthentication`, `ClientService`, `ExceptionMapper`, `AssignmentLogService`) und **Quellen von `oopsecurity` `main` = 1.1.0** (`PermissionAndSecuredObjectHandler`, `AccessGuard`, `AuthorizationPolicy`, `SecuredObjectResolverRouter`; gelesen über `raw.githubusercontent.com`, Methodenliste per `javap` gegen `backend/libs-repo`).

## 1. Befunde (am Code/Quelltext belegt)

| Nr. | Befund | Folge |
|---|---|---|
| B1 | **Sicherheitslücke durch die Leserolle:** `LibraryAuthentication.currentUser()` setzt `canManageUsers = hasPermission(USER_READ, Wurzel)`. Die Leserolle vergibt genau `USER_READ` auf der Wurzel, also wird **jeder Manager** `manageUsers=true` (Session-Flag, Menüpunkt „Benutzer“, `GET /api/users` inkl. `passwordChangeRequired`/`self`, `GET /api/users/{name}`). Bisher unbemerkt, weil kein Benutzer die Rolle hält; `ClientApiIT` prüft nur `manageClients=false` | **Vorbedingung AP-0** vor 2.12 (Abschnitt 8) |
| B2 | `grantPermission` ist **idempotent** (liefert die vorhandene Berechtigung, Wurzel- und Zielbereich); sie sagt nicht, ob sie neu angelegt hat. Im Zielbereich (Manager) wird die Obergrenze **vor** der Existenzprüfung geprüft | „bereits zugeordnet“ muss die Anwendung vorher über `getPermission(...)` feststellen |
| B3 | `SecuredObjectResolverRouter.resolve` = *registriert* **und** *Geschäftsobjekt lebt* (`ClientExistencePort`). `registerSecuredObject` wirft `SecuredObjectAlreadyRegisteredException`, wenn bereits registriert; `unregisterSecuredObject` wirft `NotFoundException`, sobald die Mandantenzeile fehlt | `ensureRegistered` = register + Ausnahme „schon registriert“ schlucken; **Löschreihenfolge unregister vor Zeile ist zwingend** (K11) |
| B4 | `getUsersWithAuthority(authority, target)` und `getPermission(subject, authority, target)` sind für den Manager am **eigenen** Mandanten erlaubt (`requireOnTarget PERMISSION_READ`), für den Administrator über das Wurzelrecht; `getPermission` für einen gelöschten Benutzer liefert beim Manager **leer** (kein Fehler), beim Administrator `NotFoundException`. `getUsersWithAuthority` nutzt `AuthorizationPolicy.isPermitted` mit Rollenauflösung, also zählen Manager als Inhaber des Prüfrechts (`RIGHT_INSPECT`) | Prüferliste = Inhaber `RIGHT_INSPECT` (enthält Manager), Managerliste = Inhaber `RIGHT_MANAGE` (beides im Code für `canInspect`/`canManage` bereits so belegt). Als **Vertragstest zu pinnen**, nicht nur zu lesen |
| B5 | `getPermittedSecuredObjects` filtert über den Resolver (registriert + lebend); verwaiste Berechtigungen gelöschter Mandanten zählen nicht | Zählung der Mandate (Leserolle) ist robust gegen Waisen |
| B6 | `getUsers()` im Managerkontext ohne Leserolle liefert nur das eigene Konto; `security_admin` ist immer in der Vollliste (nicht löschbar) | Plausibilitätsprüfung = „`security_admin` fehlt ⇒ Leserolle fehlt“ (genauer als „höchstens eigenes Konto“) |
| B7 | Im Code hat `authority_ref` **sechs** Einträge (zusätzlich `RIGHT_USER_READ`); `design.md` 2.2/3.1 sagt fünf | nur Dokumentationskorrektur, Code ist maßgeblich |
| B8 | Widersprüche in den Stories (Abschnitt 11): AC6/AC7 in 2.12 (Administrator = technisches Konto), 2.13 AC7 gegen `design.md` 3.4 (404 nach Heilung) | hier entschieden (E4, E7, E8) |

## 2. Entscheidungen

| Nr. | Entscheidung | Begründung |
|---|---|---|
| E1 | **K8:** Anmeldename im **Body** (Zuordnen), der keinem sichtbaren Benutzer entspricht (unbekannt, technisch, formal ungültig): **422** `VALIDATION_FAILED`, Feldfehler `username` / `USERNAME_UNKNOWN`. Anmeldename im **Pfad** (Entzug), unbekannt oder nicht zugeordnet: **404 `ASSIGNMENT_NOT_FOUND`** (nicht `USER_NOT_FOUND`). Leer: 422 `USERNAME_REQUIRED` | Body-Wert ist Eingabe zu einem Formularfeld (Fokus, Feldmeldung); Pfad-Wert ist Adresse einer Zuordnung, die „nicht mehr vorhanden“ ist (S-NICHT-MEHR-VORHANDEN: ein Code, Liste neu laden, kein Orakel über Benutzer/Konten). `USER_NOT_FOUND` bleibt `/api/users/...` (E1) vorbehalten. Formal ungültige Namen als „unbekannt“ vermeidet ein weiteres Orakel |
| E2 | **Feldkonflikte** (`ASSIGNMENT_ALREADY_EXISTS`, `ADMINISTRATOR_CANNOT_MANAGE`, `INSPECTOR_VIA_MANAGER`) = **409**, Antwort `code` = Code **und** `fieldErrors:[{field:"username", code:<derselbe Code>}]`. Neue Domänenausnahme `FieldConflictException extends ValidationException` (Mapper: 409). Beim Entzug ohne Feld (`INSPECTOR_VIA_MANAGER`): gleiche Klasse mit leerer Feldliste | Bestehendes Muster `USER_ALREADY_EXISTS`; Frontend-Codes müssen exakt den Backend-Codes entsprechen (AGENTS.md); Mapper-Regel „Endung `_ALREADY_EXISTS`“ reicht für die anderen beiden Codes nicht |
| E3 | **K1:** Mandant in Adresse über Namen (`ClientName.lookupKey`, tolerant: strip, NFC, Kleinschreibung, nie `ValidationException`). Reine Administrator-Routen (Manager-Zuordnung): Nicht-Administrator **403 vor Mandantensuche** (auch fremder Mandant, bestätigt die Annahme in 2.12), Administrator + unbekannter Mandant 404 `CLIENT_NOT_FOUND`. Mandantengebundene Routen (Prüfer, „Meine Mandanten“): Administrator **403**; sonst ohne Prüf-/Pflegerecht oder unbekannt **404 `CLIENT_NOT_FOUND`** (identische Antwort); nur Prüfrecht auf Manager-Routen **403**. Rechtefrage ausschließlich über `ClientAccessPort.canManage/canInspect` (Bibliothek) | Katalog K1, 2.12/2.14/2.15/2.16 |
| E4 | **Administrator-Erkennung** (K5, weite Lesart): Benutzer hält `PERMISSION_GRANT` **auf der Wurzel** (`getUsersWithAuthority(<Recht PERMISSION_GRANT>, rootTarget)` im Administratorkontext, eine Abfrage für Liste und Einzelprüfung). Der Manager hat `PERMISSION_GRANT` nur am Mandanten, ist also nie Treffer. In E2 ist das genau `security_admin`: Reihenfolge der Prüfungen bei `POST /managers`: unbekannt (inkl. formal ungültig) → 422; Administrator (auch `security_admin`, auch das eigene Konto) → **409 `ADMINISTRATOR_CANNOT_MANAGE`**; sonstiges technisches Konto → 422 `USERNAME_UNKNOWN`. Im Managerkontext ist `security_admin` aus Liste und Auflösung ausgeblendet (422 `USERNAME_UNKNOWN`), der Manager kann Administratoren daher weder erkennen noch als Prüfer zuordnen | löst den Widerspruch AC6/AC7 in 2.12 (dort beides „technisches Konto“); ein späterer weiterer Administrator wäre für den Manager sichtbar (Frage F2) |
| E5 | **Eigener Port `ClientAssignmentPort`** (Wurzelpackage, Profil `port`; Adapter `LibraryClientAssignment`, Profil `prod`; Testdouble `FakeClientAssignment`), getrennt von `ClientAccessPort` („darf ich?“ gegen „wer hat was?“). Ports kennen nur Anmeldenamen und `clientId`; `UserId`/`AuthorityId` bleiben im Adapter | SRP, `ClientAccessPort` bleibt klein; keine Bibliothekstypen in Anwendung/Domäne |
| E6 | **Ergebnis statt Ausnahme für Fachlage:** `assign*/revoke*` liefern `AssignmentChange {CHANGED, UNCHANGED}`. `CHANGED` = Hauptschritt wirksam **oder** `reconcile` hat etwas repariert. Der Service macht daraus 201/204 bzw. 409 `ASSIGNMENT_ALREADY_EXISTS` / 404 `ASSIGNMENT_NOT_FOUND`. Ausnahmen bleiben technischen Fehlern vorbehalten | erfüllt 2.12 AC13/2.13 AC7 (Wiederholung nach Teilausfall gelingt, kein 409/404) **und** S-NICHT-MEHR-VORHANDEN (zweiter Administrator: 404): Unterscheidung allein am Wirkungsergebnis, ohne Zusatzzustand. Ersetzt die Zeilen „nach `reconcile` 409/404“ in `design.md` 3.4 |
| E7 | **Neuer Code `ASSIGNMENT_INCOMPLETE` (503)** für Teilausfall nach dem Hauptschritt (`reconcile`/Leserolle schlägt fehl). `RIGHTS_SETUP_UNAVAILABLE` bleibt für Bootstrap/Bibliothek **vor** dem Hauptschritt. Beide mit Detail nur im Betriebslog | Nutzersicht unterscheidet „nichts passiert“ von „halb passiert, bitte wiederholen“ (Meldungstexte 2.12 AC13/2.13 AC7 sind aktionsbezogen, nicht der Text aus US-2.9); getrennte Tests. **Kein** Zurückrollen des Hauptschritts (zweite Fehlerquelle; Wiederanlauf heilt, fail-closed). Beantwortet die offene Frage in 2.12 |
| E8 | **Neuer Code `USER_SELECTION_UNAVAILABLE` (503)** (2.15 AC9): Manager ohne Leserolle bei Kandidatenliste **und** beim Zuordnen eines Prüfers. Die Prüferliste (`GET /inspectors`) und der Entzug brauchen keine Benutzerabfrage und bleiben nutzbar (2.15 AC9, 2.16 AC5) | eigener Fehlerzustand statt leerer Liste |
| E9 | **Sperre:** ein JVM-weiter `ASSIGNMENT_LOCK` (statisch im Adapter, wie `BOOTSTRAP_LOCK`) umschließt **Hauptschritt + `reconcile`** jeder Manager-Zuordnung/-Entziehung (nicht nur `reconcile`) und `reconcileReaders` (Mandant löschen). Prüferoperationen brauchen ihn nicht (keine Leserolle) | verhindert „A zählt 0, B vergibt, A entzieht die Leserolle“ (hier fail-closed, aber unnötig); Bibliothek ist je Aufruf atomar, über Aufrufe nicht |
| E10 | **Protokoll** (Abschnitt 6) nur aus dem Anwendungsdienst, nie aus dem Adapter. Eintrag je Erfolg (inkl. Heilung), Fachablehnung (`DENIED`: `ADMINISTRATOR_CANNOT_MANAGE`, `INSPECTOR_VIA_MANAGER`) und technischem Fehler nach Beginn der Vergabe (`FAILED`) | K4; US-2.10 |
| E11 | **Keine neue Tabelle, keine Migration** für 2.12 bis 2.16; Zuordnungen liegen vollständig in `oopsecurity` (Abschnitt 7) | Auftraggeberentscheidung K13/Spike |
| E12 | **Geändert 2026-12-07 (Auftraggeber):** Ein Manager ist als für den Mandanten Zuständiger auch **ausdrücklich als Prüfer** zuordenbar, er selbst und andere Manager (kein `INSPECTOR_VIA_MANAGER` mehr beim Zuordnen). Die Liste führt je Eintrag `role` = `INSPECTOR` (ausdrückliches Prüferrecht, auch wenn zugleich Manager) bzw. `MANAGER` (Prüfrecht nur über die Rolle) und `manager` (ist Manager). Entzug: ausdrückliches Recht wird entzogen, auch bei einem Manager (er behält das Prüfrecht über die Rolle); ohne ausdrückliches Recht: Manager 409 `INSPECTOR_VIA_MANAGER`, sonst 404 `ASSIGNMENT_NOT_FOUND`. Ein ausdrückliches Prüferrecht bleibt beim Manager-Werden und -Entzug durch den Administrator erhalten (unverändert). Ersetzt die frühere Fassung (Manager nur über die Rolle, nicht zuordenbar) und beantwortet Frage F3 |
| E13 | Mandantenliste des Administrators (`/api/clients`) und „Meine Mandanten“ (`/api/my/clients`) sind **getrennte Ressourcen**; kein gemischtes Endpunktverhalten je Rolle | Rechteregeln je Pfad einfach prüfbar |

## 3. Anwendung und Ports

### 3.1 Neue/erweiterte Ports (Wurzelpackage `de.oopexpert.checkit`)

```
ClientAccessPort          + void ensureRegistered(long clientId)               // register, SecuredObjectAlreadyRegistered schlucken (B3)
                          + Map<Long, ClientRole> myClientRoles()              // Administratorfrei, fail-closed wie myClients(); MANAGER vor INSPECTOR
ClientRepositoryPort      + List<Client> findByIds(Collection<Long> ids)       // fuer "Meine Mandanten"; JDBC + FakeClientRepository
ClientAssignmentPort (neu)
    // Benutzer (Kontext des Akteurs; Namen normalisiert, ohne technische Konten ausser wo vermerkt)
    List<String> listUsernames()                    // Managerkontext: Plausibilitaet (B6) sonst UserSelectionUnavailableException
    boolean userExists(String username)             // gleiche Quelle, technische Konten eingeschlossen (fuer E4-Reihenfolge)
    Set<String> administrators()                    // nur Administratorkontext (E4)
    // Lesen am Mandanten
    List<String> managers(long clientId)            // Inhaber RIGHT_MANAGE
    List<String> inspectRightHolders(long clientId) // Inhaber RIGHT_INSPECT (enthaelt Manager)
    // Aendern
    AssignmentChange assignManager(long clientId, String username)    // Administrator; unter ASSIGNMENT_LOCK: getPermission, grant, reconcile
    AssignmentChange revokeManager(long clientId, String username)    // Administrator; getPermission, revoke, reconcile
    AssignmentChange assignInspector(long clientId, String username)  // Manager; kein Lock, keine Leserolle
    AssignmentChange revokeInspector(long clientId, String username)  // Manager; Aufloesung ueber inspectRightHolders (ohne Leserolle)
    void reconcileReaders(Collection<String> usernames)                // fuer US-2.29, best effort beim Aufrufer
```

Domäne neu: `ClientRole {MANAGER, INSPECTOR}`, `AssignmentChange`, `FieldConflictException`, `AssignmentIncompleteException`, `UserSelectionUnavailableException`; `ClientName.lookupKey(String)`.

### 3.2 Neue Anwendungsdienste (`@Injectable`, `application`)

- `ClientContextResolver`: setzt E3 um. `forAdministrator(rawName)`, `forManager(rawName)`, `forMember(rawName)` → `ClientRef(id, name, role)`. Prüft zuerst Anmeldung/Passwortwechsel (bestehende Logik aus `ClientService.requireAdministrator` dorthin ziehen, `ClientService` ruft sie), dann Rolle, dann Mandantensuche (`findByNameKey(lookupKey)`) und `canManage/canInspect`. Wird **vor** dem Lesen des Bodys aufgerufen (Rechteprüfung vor Validierung, S-AUTH).
- `ManagerAssignmentService`: `list(ref)`, `candidates(ref)`, `assign(ref, rawUsername)`, `revoke(ref, rawUsername)` (Letzteres mit 2.13).
- `InspectorAssignmentService`: dieselben vier für den Manager (`revoke` mit 2.16).
- `MyClientsService`: `list()`, `find(rawName)`.
- Gemeinsam: `GermanOrder` (Collator Deutsch, Stärke SECONDARY, Nachrang `String.CASE_INSENSITIVE_ORDER`, wie `ClientService.list`; dort mitziehen).

### 3.3 Ablauf Manager zuordnen (Administrator; `ManagerAssignmentService.assign`)

1. `ref = resolver.forAdministrator(clientName)` (403/404 nach E3), danach erst Body lesen.
2. `username = Username.normalize(raw)`; leer → 422 `USERNAME_REQUIRED` (kein Protokoll).
3. In einem `try` für technische Fehler (Ausnahme ⇒ Protokoll `FAILED`, Grund aus Ausnahmeklasse, dann weiterwerfen):
   `access.ensureAuthorities()` → `access.ensureRegistered(ref.id())` → `userExists(username)`? nein ⇒ 422 `USERNAME_UNKNOWN` (kein Protokoll) → `administrators().contains(username)` ⇒ **Protokoll `DENIED`** + 409 `ADMINISTRATOR_CANNOT_MANAGE` → technisches Konto ⇒ 422 → `change = assignments.assignManager(ref.id(), username)`.
4. `UNCHANGED` ⇒ 409 `ASSIGNMENT_ALREADY_EXISTS` (kein Protokoll); `CHANGED` ⇒ Protokoll `SUCCESS`, 201 `{username}`.

`LibraryClientAssignment.assignManager` (unter `ASSIGNMENT_LOCK`, Administratorsitzung): Benutzer-Id über `getUsers()` (normalisierter Name, exakt) → `permission = getPermission(user, ROLE_MANAGER, clientTarget)`; fehlt sie: `grantPermission(user, ROLE_MANAGER, clientTarget)` (`created=true`; Bibliotheks-`NotFoundException` des Ziels ⇒ `CLIENT_NOT_FOUND` über `Operation.CLIENT_OBJECT`) → `reconcile(user)` → `CHANGED`, wenn `created` oder `reconcile` geändert hat.
`reconcile(user)`: `n = getPermittedSecuredObjects(user, RIGHT_MANAGE, ClientSecuredObject.class).size()`; `hat = getPermission(user, ROLE_USER_DIRECTORY_READER, rootTarget).isPresent()`; `n>0 ∧ ¬hat` ⇒ `grantPermission(..)`; `n=0 ∧ hat` ⇒ `revokePermission(id)`; sonst nichts; Rückgabe „geändert“. Jeder Fehler **nach** dem Hauptschritt ⇒ `AssignmentIncompleteException` (503 `ASSIGNMENT_INCOMPLETE`), Hauptschritt bleibt bestehen.

Wiederanlauf-Tabelle (Zuordnen):

| Zustand vor dem Aufruf | `reconcile` | Ergebnis |
|---|---|---|
| keine Berechtigung | grant (und ggf. Leserolle) | 201 |
| Berechtigung da, Leserolle fehlt (Teilausfall) | vergibt Leserolle | **201** (Wiederholung gelingt; 2.12 AC13) |
| Berechtigung da, Leserolle da | nichts | 409 `ASSIGNMENT_ALREADY_EXISTS` |
| Leserolle-Vergabe wirft | – | 503 `ASSIGNMENT_INCOMPLETE`, Protokoll `FAILED`; nächster Versuch heilt |

### 3.4 Ablauf Manager entziehen (2.13)

`forAdministrator` → `ensureAuthorities` (Referenzen für Leserolle nötig; schlägt es fehl: 503, nichts geändert) → `revokeManager`: Benutzer-Id über `getUsers()`; unbekannt ⇒ `UNCHANGED`; `getPermission(user, ROLE_MANAGER, target)` vorhanden ⇒ `revokePermission(id)` (**zuerst Manager, dann zählen, dann Leserolle**, nie umgekehrt) ⇒ `reconcile`. `UNCHANGED` ⇒ 404 `ASSIGNMENT_NOT_FOUND`; Teilausfall: Berechtigung ist weg (fail-closed), Leserolle bleibt ⇒ 503 `ASSIGNMENT_INCOMPLETE`; Wiederholung: Berechtigung fehlt, `reconcile` entzieht die Leserolle ⇒ `CHANGED` ⇒ **204** (2.13 AC7). Zählt der Benutzer weiterhin ein Mandat (AC6), bleibt die Leserolle. Wettlauf: durch E9 serialisiert. Prüferzuordnungen des Benutzers zählen nie.

### 3.5 Prüfer (Manager; 2.15/2.16)

- `list(ref)`: `inspectRightHolders` (alle mit Prüfrecht) und `managers`; Rolle je Eintrag `MANAGER` wenn in `managers`, sonst `INSPECTOR`; sortiert `GermanOrder`. Funktioniert ohne Leserolle (Zielbereichslesen, B4).
- `candidates(ref)`: `listUsernames()` (Managerkontext, E8) minus `inspectRightHolders` (enthält den Manager selbst und alle Manager) minus technische Konten; nur `username`.
- `assign`: `forManager` → Name leer ⇒ 422 → Name ∈ `managers` ⇒ **`DENIED`** + 409 `INSPECTOR_VIA_MANAGER` (Protokoll) → `userExists` (löst Auflösung im Managerkontext aus; fehlende Leserolle ⇒ 503 `USER_SELECTION_UNAVAILABLE`, Protokoll `FAILED`) → unbekannt ⇒ 422 `USERNAME_UNKNOWN` → `assignInspector` (`getPermission(user, ROLE_INSPECTOR, target)` vorhanden ⇒ `UNCHANGED` ⇒ 409 `ASSIGNMENT_ALREADY_EXISTS`; sonst `grantPermission(user, ROLE_INSPECTOR, target)`; die Obergrenze verweigert jede andere Rolle in der Bibliothek).
- `revoke` (2.16): Name ∈ `managers` ⇒ `DENIED` + 409 `INSPECTOR_VIA_MANAGER`; Benutzer-Id aus `inspectRightHolders`-Treffer (UserView des Zielbereichslesens, **ohne** Leserolle, 2.16 AC5); kein Treffer ⇒ `UNCHANGED` ⇒ 404 `ASSIGNMENT_NOT_FOUND`; sonst `getPermission(user, ROLE_INSPECTOR, target)` ⇒ `revokePermission(id)`; fehlt die explizite Berechtigung, obwohl er Prüfrecht hat (nur Rolle Manager) ⇒ 409 `INSPECTOR_VIA_MANAGER` (Wettlauf zum Manager).
- Rechtekonfiguration unvollständig (Referenzen fehlen): `canManage` ist fail-closed ⇒ der Manager erhält schon in `forManager` 404 `CLIENT_NOT_FOUND`; der Fall „Manager-Aktion ohne Rechte-Einrichtung“ erreicht den Adapter nicht.
- Fremde Berechtigungsverweigerung mitten im Vorgang (Manager verliert Recht zwischen Prüfung und Aufruf): `AccessDeniedException` ⇒ 403, Protokoll `DENIED`/`FORBIDDEN`; akzeptiert (seltener Wettlauf).

### 3.6 „Meine Mandanten“ (2.14)

`MyClientsService.list()`: `resolver` prüft „kein Administrator“ (sonst 403); `access.myClientRoles()` → `clients.findByIds(ids)` → Rolle je Mandant (Manager vor Prüfer), sortiert `GermanOrder`. Referenzen unvollständig ⇒ leere Liste (fail-closed, 2.14 AC5). `find(rawName)`: `forMember` (E3) → `{name, role}`. Session-Flag `permissions.myClients = !canManageClients` im `AuthController` (nur Ableitung, keine Abfrage je Session) steuert Navigation und Route; die API prüft unabhängig davon selbst.

### 3.7 Protokoll (`AssignmentLogService.record(actor, clientId, clientName, target, Role, Action, Outcome, reason)`)

| Fall | Eintrag | `reason` |
|---|---|---|
| Aktion wirksam (auch Heilung durch Wiederholung) | `SUCCESS` | – |
| `ADMINISTRATOR_CANNOT_MANAGE`, `INSPECTOR_VIA_MANAGER` (Zuordnen **und** Entzug) | `DENIED` | Fehlercode |
| `RIGHTS_SETUP_UNAVAILABLE`, `ASSIGNMENT_INCOMPLETE`, `USER_SELECTION_UNAVAILABLE`, `SERVICE_UNAVAILABLE`, sonstige technische Ausnahme nach Auflösung des Mandanten | `FAILED` | Fehlercode (`INTERNAL_ERROR` bei unbekannter Ausnahme) |
| bibliotheksseitige `AccessDenied` nach bestandener Prüfung | `DENIED` | `FORBIDDEN` |
| **kein Eintrag:** 401/403 vor Mandantensuche, 404 `CLIENT_NOT_FOUND`, 422 (`USERNAME_REQUIRED/UNKNOWN`), 409 `ASSIGNMENT_ALREADY_EXISTS`, 404 `ASSIGNMENT_NOT_FOUND` | – | – |

Aufruf **nach** dem Ergebnis, nie vor der Aktion; `record` fängt Schreibfehler selbst (K4, `AssignmentLogService`). Handelnder = `authentication.currentUser().username()`, Mandant = `ref.id()`/`ref.name()` (Schnappschuss), Ziel = normalisierter Name. Fachablehnung wird als Rückgabewert modelliert, damit der `catch` für technische Fehler sie nicht als `FAILED` erfasst. Der Reader-Schritt erzeugt keinen eigenen Eintrag.

## 4. HTTP-Vertrag (alle: Sitzung nötig, CSRF zentral, Mandantenname URL-kodiert, keine technischen IDs)

| Methode, Pfad | Akteur | Erfolg | Fehler (zusätzlich zu 401/403 `PASSWORD_CHANGE_REQUIRED`/`CSRF_INVALID`) |
|---|---|---|---|
| `GET /api/clients/{client}/managers` | Administrator | 200 `{client:{name}, managers:[{username}]}` | 403 (Nicht-Administrator), 404 `CLIENT_NOT_FOUND` |
| `GET /api/clients/{client}/manager-candidates` | Administrator | 200 `{users:[{username}]}` | wie oben, 503 `RIGHTS_SETUP_UNAVAILABLE` |
| `POST /api/clients/{client}/managers` `{username}` | Administrator | 201 `{username}` (ohne `Location`, es gibt kein Einzel-GET) | 422 `USERNAME_REQUIRED`/`USERNAME_UNKNOWN`; 409 `ASSIGNMENT_ALREADY_EXISTS`, `ADMINISTRATOR_CANNOT_MANAGE`; 503 `RIGHTS_SETUP_UNAVAILABLE`, `ASSIGNMENT_INCOMPLETE` |
| `DELETE /api/clients/{client}/managers/{username}` | Administrator | 204 | 404 `ASSIGNMENT_NOT_FOUND`; 503 `RIGHTS_SETUP_UNAVAILABLE`, `ASSIGNMENT_INCOMPLETE` |
| `GET /api/clients/{client}/inspectors` | Manager des Mandanten | 200 `{client:{name}, inspectors:[{username, role:"INSPECTOR"\|"MANAGER"}]}` | 403 (Administrator, nur Prüfrecht), 404 `CLIENT_NOT_FOUND` |
| `GET /api/clients/{client}/inspector-candidates` | Manager | 200 `{users:[{username}]}` | 503 `USER_SELECTION_UNAVAILABLE` |
| `POST /api/clients/{client}/inspectors` `{username}` | Manager | 201 `{username}` (auch für Manager und den Akteur selbst) | 422; 409 `ASSIGNMENT_ALREADY_EXISTS`; 503 `USER_SELECTION_UNAVAILABLE` |
| `DELETE /api/clients/{client}/inspectors/{username}` | Manager | 204 | 404 `ASSIGNMENT_NOT_FOUND`; 409 `INSPECTOR_VIA_MANAGER` |
| `GET /api/my/clients` | angemeldet, kein Administrator | 200 `{clients:[{name, role:"MANAGER"\|"INSPECTOR"}]}` | 403 (Administrator) |
| `GET /api/my/clients/{client}` | Manager/Prüfer des Mandanten | 200 `{name, role}` | 403 (Administrator), 404 `CLIENT_NOT_FOUND` |

Fehlerform wie E1: `{type,status,code,requestId}`; Feldfehler `fieldErrors:[{field:"username",code,params?}]`. `POST` bei 409-Fachkonflikten: `code` und Feldcode identisch (E2). Bei 422 ist `code=VALIDATION_FAILED`. Die Aufrufe `POST/DELETE` laufen als ganze Operation in der Sitzung des Akteurs; Antworten enthalten nie Rollen-/Rechtenamen (auch nicht die Leserolle), `passwordChangeRequired` oder Kennungen. Die Bestandsroute `/api/clients` (Administrator, Liste/Anlegen) bleibt unverändert. Neue Controller: `ManagerAssignmentController`, `InspectorAssignmentController`, `MyClientsController`; `HttpServer` registriert sie; `ExceptionMapper` erhält `FieldConflictException` (409), `AssignmentIncompleteException` (503 `ASSIGNMENT_INCOMPLETE`), `UserSelectionUnavailableException` (503 `USER_SELECTION_UNAVAILABLE`), `SecurityExceptionTranslator` zusätzlich `PrivilegeEscalationException` → `AccessDeniedException` (heute 500 `INTERNAL_ERROR`). `RouteInventoryIT` führt die Pfade und ihre Rolle auf (Protokollroute weiterhin keine).

Neue Fehlercodes (Ergänzung zu `design.md` Abschnitt 4): `ASSIGNMENT_INCOMPLETE` 503, `USER_SELECTION_UNAVAILABLE` 503. Geändert gegenüber `design.md`: Entzug mit unbekanntem Benutzer = `ASSIGNMENT_NOT_FOUND`, nicht `USER_NOT_FOUND`; Teilausfall = `ASSIGNMENT_INCOMPLETE`, nicht `RIGHTS_SETUP_UNAVAILABLE`.

## 5. Bibliotheksaufrufe im Überblick (öffentliche `SecurityUseCase`, belegt)

| Zweck | Aufruf | Kontext | Beleg |
|---|---|---|---|
| Benutzer + Namen | `getUsers()` | Admin: alle; Manager mit Leserolle: alle; sonst eigenes Konto | Spike 8.1 a/b, B6 |
| Manager/Prüfrecht-Inhaber | `getUsersWithAuthority(AuthorityId(RIGHT, id), SecuredObjectId)` | Admin (Wurzelrecht), Manager (eigener Mandant) | `PermissionAndSecuredObjectHandler`, B4; Vertragstest zu ergänzen |
| Administratoren | `getUsersWithAuthority(<Recht PERMISSION_GRANT>, rootTarget)`; Recht per `getRights()` und `SecurityAction.PERMISSION_GRANT.rightName()` | Admin | Quelle; Vertragstest: nur `security_admin` |
| Bestehende Zuordnung | `getPermission(SubjectId, AuthorityId, SecuredObjectId)` | Admin, Manager (eigener Mandant; unbekannter Benutzer ⇒ leer) | B4 |
| Zuordnen | `grantPermission(GrantPermissionCommand(subject, authority, target))`, idempotent | Admin (Manager, Leserolle), Manager (nur Prüfer, Obergrenze) | B2, Spike 8 |
| Entziehen | `revokePermission(PermissionId)` | wie oben | Spike 8.1 e |
| Mandate zählen | `getPermittedSecuredObjects(subject, RIGHT_MANAGE, ClientSecuredObject.class)` | Admin | Spike 8.1 d, B5 |
| Registrierung | `registerSecuredObject`/`unregisterSecuredObject` | Admin | B3 |

Ids stammen aus `authority_ref` (nie aus `getRoles()` im Managerkontext, dort leer). Neue Vertragstests (InMemory **und** PostgreSQL, im bestehenden `LibraryClientAccessContractTest`-Muster): (a) Manager `getUsersWithAuthority(RIGHT_INSPECT, eigener Mandant)` enthält Manager und Prüfer; (b) Admin `getUsersWithAuthority(PERMISSION_GRANT, Wurzel)` = nur `security_admin`; (c) Manager `getPermission` für gelöschten/unbekannten Benutzer leer; (d) `grantPermission(Inspector)` doppelt = eine Zeile; (e) Reader-Zählung 2→1→0 über `assignManager`/`revokeManager` (Adapterebene, nicht nachgebaut); (f) Teilausfall durch Fehlerinjektion im Adapter (Hook wie `bootstrapStepCompleted`) beim Vergeben **und** Entziehen der Leserolle, danach Wiederholung = `CHANGED`.

## 6. Frontend-Struktur

- **Routen** (`router.tsx`): Administrator (unter `ClientManagementLayout`): `clients/:client/managers` → `ManagersPage`. Neues Layout `ClientMemberLayout` (`RequirePermission permission="myClients"`, Session-Flag `permissions.myClients`, `api/auth.ts` Typ erweitern): `my-clients` → `MyClientsPage`, `my-clients/:client` → `ClientOverviewPage`, `my-clients/:client/inspectors` → `InspectorsPage`; spätere Schema-Bereiche (`categories`, …) hängen unter `my-clients/:client/…`. `:client` wird über `useParams` dekodiert und mit `encodeURIComponent` in API-Pfade und Links gesetzt (ein Helfer `clientPath(name, …)` in `api/clients.ts`). Reservierte Namen (`new`, `meine`) bleiben reserviert, auch wenn `/my-clients` keine Kollision mehr hat.
- **Navigation** (`AppFrame.tsx`): Administrator „Mandanten“ (besteht), Nicht-Administrator „Meine Mandanten“ (`permissions.myClients`). Beide nie zugleich. `ClientsPage`: je Zeile Link „Manager“ (Zugriffsname nennt den Mandanten) zur Manager-Seite (2.12 AC1), im Rahmen der bestehenden Tabelle um eine Aktionsspalte erweitert (AC12 aus 2.9 gilt weiter).
- **Wiederverwendung aus US-2.9:** `PageHeading`, `useDocumentTitle`, `useSubmit`, `FormField`, `useFocusFirstError`, `ErrorNotice`, `ConfirmDialog` (Entzug, Fokus zuerst auf „Abbrechen“), CSS-Klassen der Mandantentabelle (`users-table`, `users-new`, `clients-count`). **Kein** Verwerfen-Dialog: die Zuordnung ist ein Inline-Formular ohne Seitenwechsel (kein Datenverlust beim Verlassen, nur ein Feld); `ClientCreatePage` bleibt unverändert.
- **Neu und geteilt** (in 2.12 als Muster, 2.13/2.15/2.16 verwenden es): `components/UserCombobox.tsx` (filterbare Auswahl nach WAI-ARIA-Combobox, Zustände Laden/leer/Fehler, nur Anmeldenamen), `components/ClientNotFound.tsx` (404 `CLIENT_NOT_FOUND` mit Rückweg als Prop), `features/assignments/AssignmentPanel.tsx` (Zählung mit Bezugswort, Liste, „Neu zugeordnet“ mit Statustext, Feld behält Fokus, Entzugsaktion optional je Eintrag über Prop), `features/assignments/useAssignmentData.ts` (Laden, Neuladen nach 404/409, Fehlerabbildung). `ManagersPage` und `InspectorsPage` sind dünne Seiten, die Texte, API-Funktionen und Entzugsregel übergeben. Neuer API-Code in `api/assignments.ts` (Typen exakt die Antwortformen aus Abschnitt 4, Fehlerfälle als `ApiError`-Codes) und `api/myClients.ts`.
- **Fehlertexte:** neue Codes in den zentralen Tabellen von `components/formMessages.ts` eintragen (Feldcodes `USERNAME_UNKNOWN`, `ASSIGNMENT_ALREADY_EXISTS`, `ADMINISTRATOR_CANNOT_MANAGE`, `INSPECTOR_VIA_MANAGER` mit `{{username}}`; Aktionscodes `ASSIGNMENT_INCOMPLETE`, `USER_SELECTION_UNAVAILABLE`, `CLIENT_NOT_FOUND`, `ASSIGNMENT_NOT_FOUND`); `RIGHTS_SETUP_UNAVAILABLE` hat dort bereits den Text aus 2.9; Aktionstexte der Zuordnungsseiten kommen über `overrides`. Tests bilden die reale Antwortform (E2/Abschnitt 4) nach.
- **Sprachdatei:** Namensräume `managers.*`, `inspectors.*`, `myClients.*`, `clientOverview.*`, `assignment.*` (gemeinsame Texte: Feld „Benutzer“, „Neu zugeordnet“, „Kein passender Benutzer gefunden“) und Fehlertexte unter `errors.*`/`managers.errors.*`; nie Rollennamen der Bibliothek oder „Leserolle“ in Texten.
- **Mandantenkontext:** `ClientOverviewPage` rendert Bereiche aus der Registry `features/clients/clientAreas.ts` (`key`, Pfad, Rollen, Titelschlüssel); 2.14 liefert die Registry mit Hinweistext für Prüfer („Für Prüfer gibt es hier noch keine Bereiche.“), **jede Bereichsstory trägt ihren Eintrag ein** (2.15 „Prüfer“, 2.17 „Kategorien“, 2.19, 2.21), damit kein toter Link entsteht. Jede Bereichsseite hat einen Rücklink zur Übersicht (`ClientAreaBackLink`). Wechsel des Mandanten nur über „Meine Mandanten“ (2.14 AC2).
- **Parallelität:** Dateien, die Stories gemeinsam anfassen und deshalb nicht parallel laufen dürfen: `router.tsx`, `AppFrame.tsx`, `de.json`, `formMessages.ts`, `api/auth.ts`, `HttpServer.java`, `ExceptionMapper.java`. Frontend-Aufträge dieser Stories laufen nacheinander (2.11 → 2.12 → 2.13/2.14 → 2.15 → 2.16); Backend ohnehin nacheinander.

## 7. Migrationen

Keine für 2.12 bis 2.16: Zuordnungen, Rollen und Leserolle liegen ausschließlich in `oopsecurity`; Protokolltabelle `V5` kommt mit 2.10; `findByIds` und die Dienste brauchen kein Schema. `V3` bleibt unbelegt, nächste freie Nummer `V6` (2.17) unverändert. Sollte ein Entwickler eine Tabelle für Zuordnungen vorschlagen: ablehnen (zweite Rechte-Datenhaltung, AGENTS.md).

## 8. Arbeitspakete (je ≤ 25 Minuten Entwickleraufwand, „entscheide selbst und implementiere“)

Reihenfolge Backend streng nacheinander (Maven im selben `backend`), Frontend parallel zum Backend sobald der Vertrag aus Abschnitt 4 steht (Tests mit nachgebildeter Antwortform). Voraussetzung: US-2.10 (Protokoll) committed.

| AP | Inhalt | Rolle | Abhängig von | Prüfung (Auswahl) |
|---|---|---|---|---|
| **AP-0** (`fix:`, eigener Commit) | `LibraryAuthentication.canManageUsers` verlangt `USER_READ` (wie bisher, Id aus `authority_ref`) **und** `USER_CREATE` auf der Wurzel (Id per `getRights()` nach Namen; ein Manager mit Leserolle sieht keine Rechte, die Prüfung ist für ihn also fail-closed; keine neue `authority_ref`-Zeile); `ExceptionMapper`: `FieldConflictException` 409, `ASSIGNMENT_INCOMPLETE`/`USER_SELECTION_UNAVAILABLE` 503; Translator `PrivilegeEscalation`→403; `ClientName.lookupKey` | B | 2.10 | `UserApiIT`/`ClientApiIT`: Nutzer mit Leserolle: `manageUsers=false`, `GET /api/users` 403 (Gegenprobe: Änderung zurücknehmen ⇒ rot); `ExceptionMapperTest` |
| 2.12-B1 | `ClientAccessPort.ensureRegistered`; `ClientAssignmentPort` (+Fake) mit `listUsernames`, `userExists`, `administrators`, `managers`, `inspectRightHolders`; Adapter (Auflösung, Plausibilität B6) | B | AP-0 | Vertragstests (a)(b)(c) beider Stores; Plausibilität (Reader entziehen ⇒ Ausnahme) |
| 2.12-B2 | `assignManager`/`reconcile`/`ASSIGNMENT_LOCK`, `AssignmentChange`, Teilausfall-Hook | B | B1 | Vertragstests (d)(e)(f), Wettlauftest (zwei Threads, gleicher Benutzer, zwei Mandate) |
| 2.12-B3 | `ClientContextResolver`, `ManagerAssignmentService` (`list`, `candidates`, `assign`), Protokollaufrufe, Domänenausnahmen | B | B2 | `ManagerAssignmentServiceTest` (Pflicht, Administrator, doppelt, unbekannt, Protokollmatrix aus 3.7, Teilausfall) |
| 2.12-B4 | `ManagerAssignmentController`, `HttpServer`, Mapper, `RouteInventoryIT`, `ManagerAssignmentApiIT` | B | B3 | 401/403/404-Matrix, CSRF, Wiederanlauf per HTTP |
| 2.12-F1 | `api/assignments.ts`, `formMessages.ts`-Einträge, `UserCombobox`, `ClientNotFound`, Sprachschlüssel, Tests | F | – (Vertrag) | Combobox-Tastaturtest, axe, i18n-Scan |
| 2.12-F2 | `AssignmentPanel`, `useAssignmentData`, `ManagersPage`, Route, Link in `ClientsPage`, Tests | F | F1 | Fokus, „Neu zugeordnet“, Feldfehler, Teilausfall |
| 2.12-R | Rauchtest-Abschnitt (Administrator ordnet zu, Doppelklick, Tastaturauswahl, Fehlzuordnung, 320 px, widerrufene Sitzung), Gegenprobe | R | B4, F2 | `scripts/smoke` |
| 2.13-B | `revoke` in Service/Controller (`revokeManager` aus B2), ITs inkl. Leserolle 2→1→0 | B | 2.12-B4 | `ManagerAssignmentApiIT.revoke*`, `…formerManagerCannotListUsers` |
| 2.13-F | Entzugsaktion mit `ConfirmDialog`, Fokus auf Auswahl, Teilausfall hält Dialog offen | F | 2.12-F2 | `ManagersPage.test` |
| 2.14-B | `myClientRoles`, `findByIds` (JDBC+Fake+IT), `MyClientsService`, `MyClientsController`, Session-Flag `myClients` | B | 2.12-B4 | `MyClientsApiIT` (fremd = fehlend identisch) |
| 2.14-F1 | `ClientMemberLayout`, Navigation, `MyClientsPage`, `api/myClients.ts` | F | 2.13-F | Router-/Seitentests |
| 2.14-F2 | `ClientOverviewPage`, `clientAreas`, Rücklink | F | F1 | `ClientOverviewPage.test` |
| 2.14-R | Rauchtest zwei Mandanten, zwei Benutzer (Manager, Prüfer) | R | 2.14-F2 | – |
| 2.15-B1 | `assignInspector`, Managerkontext-Kandidaten, Plausibilität (Reader entziehen), Vertragstests Obergrenze mit Adapter | B | 2.14-B | Vertrag beider Stores |
| 2.15-B2 | `InspectorAssignmentService`, Controller, `InspectorAssignmentApiIT` (AC1 bis AC9) | B | B1 | – |
| 2.15-F | `InspectorsPage` (nutzt `AssignmentPanel`), Bereich in Registry, Fehlerzustand AC9 | F | 2.14-F2 | – |
| 2.15-R | Rauchtest inkl. Manager ohne Leserolle (Vorbereitung entzieht die Rolle über die Bibliothek) | R | B2, F | – |
| 2.16-B | `revokeInspector`, Service/Controller/ITs | B | 2.15-B2 | – |
| 2.16-F | Entzug im Panel (Prop `canRevoke`: nicht bei Rolle `MANAGER`) | F | 2.15-F | – |

Je „klein“-Story (2.13, 2.16) ein Entwicklerauftrag für B und F nacheinander, wenn die Summe ≤ 25 Minuten bleibt, sonst zwei Aufträge. Commit je Story (nach Review und Rauchtest, nicht je AP).

## 9. Risiken und Prüfpunkte für den Review

1. **B1 (Leserolle ⇒ `manageUsers`)**: Review prüft AP-0 mit Gegenprobe, dass ein Manager mit Leserolle weder Menüpunkt „Benutzer“ noch `GET /api/users` erhält. Zusätzlich auf jedem Pfad, der `canManageUsers` auswertet.
2. **Reihenfolge Hauptschritt vor Leserolle**, nie umgekehrt; **kein Zurückrollen** des Hauptschritts; `reconcile` läuft auch bei „bereits vorhanden“; Sperre umschließt beide Schritte (Test mit zwei Threads).
3. **Vertragstests rufen den Produktionsadapter** (`LibraryClientAssignment`), bauen die Einrichtung nicht nach (Befund aus E2); Teilausfall per Fehlerinjektion im Adapter, nicht per Fake des Ports.
4. **Fail-open-Fenster:** `ensureAuthorities` vor jeder Vergabe (Administrator); der Manager vergibt nur über die Bibliothek mit Obergrenze; Gegenprobe Obergrenze entfernen ⇒ Test rot (besteht in `managerGrantWithoutCeilingIsFailOpen…`).
5. **Informationsabfluss:** Antworten ohne Rollennamen, `passwordChangeRequired`, Ids; 404 für fremde Mandanten byte-gleich (Status und Body) mit „nie angelegt“; Manager sieht `security_admin` nicht; Namen gelöschter Benutzer erscheinen nicht.
6. **Fehlercodes exakt** wie Abschnitt 4 in Frontend-Tests (Lehre E1: `TOO_SHORT`).
7. **Protokollmatrix** (3.7) vollständig getestet, besonders „kein Eintrag bei 409 `ASSIGNMENT_ALREADY_EXISTS` und 404“; Fachablehnung nicht als `FAILED`.
8. **Datenschutz:** Jeder Manager mit Leserolle sieht alle Anmeldenamen (offen beim Auftraggeber, siehe Frage F1).
9. **Performance (akzeptiert in E2):** `getUsersWithAuthority`/`getPermittedSecuredObjects` laden alle Berechtigungen; bei wenigen Mandanten/Benutzern unkritisch; Grenze benennen, nicht optimieren.
10. **Nur eine JVM** (A6): Sperre je JVM; zweite Instanz bräuchte eine Datenbanksperre (Advisory Lock) – nicht in E2.
11. **Parallele Stories**: gemeinsame Dateien (Abschnitt 6) nicht parallel anfassen.

## 10. K11: Mandant löschen (Wettlauf), Vorschlag für 2.29

> **Ersetzt (2026-12-08):** Dieser Abschnitt gilt nicht mehr. Maßgeblich für Mandant löschen (Reihenfolge, Teilausfall, Wettlauf, Leserolle) ist [design-mandant-loeschen.md](design-mandant-loeschen.md).

Eine Datenbanktransaktion `T` hält die Mandantenzeile gesperrt, die Bibliothek arbeitet über eigene Verbindungen:
1. `T`: `SELECT … FROM client c JOIN check_schema s … WHERE c.id = ? FOR UPDATE` (Mandant und Schema). Jede parallele Anlage eines Schema-Objekts nimmt über den Fremdschlüssel einen Share-Lock auf `check_schema` und wartet, bis `T` endet; danach scheitert sie an `23503` ⇒ `CLIENT_NOT_FOUND`.
2. `T`: Kinder zählen (Kategorien, Typen, Prüfobjekte); nicht leer ⇒ Rollback, 409 `CLIENT_NOT_EMPTY` (für den Administrator nur Anzahlen, K9).
3. Manager des Mandanten lesen (`managers(clientId)`), dann `unregisterSecuredObject` (löscht auch alle Berechtigungen am Ziel; die Resolver-Abfrage nutzt eine eigene Verbindung und liest die Zeile per MVCC ohne Blockade). **Muss vor dem Löschen der Zeile stehen (B3).**
4. `T`: `check_schema` und `client` löschen, Commit.
5. Nach dem Commit: `reconcileReaders(exManager)` unter `ASSIGNMENT_LOCK`, Fehler nur loggen (Heilung bei der nächsten Manager-Aktion).
Fehlerfälle: Schritt 3 scheitert ⇒ Rollback, nichts geändert; Commit scheitert nach Schritt 3 ⇒ Mandant ohne Registrierung und ohne Berechtigungen, `ensureRegistered` (bei 2.12) heilt, der Administrator ordnet neu zu; Zählung der Leserolle ignoriert nicht registrierte Mandanten (B5). Zu pinnen: Vertragstest „zwei Threads: Löschen gegen Anlage einer Kategorie ⇒ genau eines gelingt“.

## 11. Nachzuziehendes in den Stories (Product Owner; hier nur technisch benannt)

- **2.12 AC6/AC7:** „technisches Konto“ in AC7 gilt nur für Konten, die nicht Administrator sind; `security_admin` (auch als eigenes Konto) liefert AC6 (E4). **AC13:** Code ist `ASSIGNMENT_INCOMPLETE` (E7). **Fragen am Ende:** beantwortet (K8: 422 im Body; 403 für Nicht-Administratoren auch bei fremdem Mandanten; Wiederanlauf statt Rücknahme).
- **2.13 AC7:** Code `ASSIGNMENT_INCOMPLETE`; Wiederholung liefert 204 über das Ergebnis `CHANGED` (E6), nicht 404. Entzug mit unbekanntem Benutzer/Zuordnung: 404 `ASSIGNMENT_NOT_FOUND`.
- **2.14 AC2:** Bereiche erscheinen erst, wenn ihre Seiten existieren (Registry, Abschnitt 6); jede Bereichsstory ergänzt ein Kriterium „erscheint in der Übersicht“. **AC4:** Administrator auf `/api/my/clients*` ⇒ 403; Navigationspunkt nur für Nicht-Administratoren.
- **2.15 AC9:** Code `USER_SELECTION_UNAVAILABLE`; **AC8:** zusätzlich `FAILED` bei technischem Fehler; Frage „Administrator als Prüfer“: in E2 faktisch ausgeschlossen (E4), bleibt für spätere weitere Administratoren offen.
- **2.16 AC1:** unbekannter Benutzer im Pfad ⇒ 404 `ASSIGNMENT_NOT_FOUND`.
- **`design.md`:** Zeilen 111/112 (404/409 nach Heilung) und der Eintrag `USER_NOT_FOUND` im Pfad (Abschnitt 4) gelten durch dieses Dokument nicht mehr (Nachtrag steht in `design.md`, Abschnitt 6).

## 12. Offene Fragen (nur der Auftraggeber kann sie beantworten)

- **F1 Datenschutz (besteht):** Jeder Manager mit Leserolle sieht alle Anmeldenamen der Installation (auch anderer Mandanten). Bestätigung steht aus; Alternative wäre nur ein Benutzerverzeichnis je Mandant (verworfen, K13).
- **F2 Weitere Administratoren:** Heute ist nur `security_admin` Administrator und für Manager unsichtbar. Soll ein später angelegter weiterer Administrator ebenfalls weder Manager (durchgesetzt, E4) noch **Prüfer** werden dürfen? Im Managerkontext ist er nicht erkennbar; Durchsetzung bräuchte eine zusätzliche Anwendungsprüfung im Administratorkontext. Bis zur Antwort: nicht verhindert.
- **F3 (Hinweis, keine Blockade):** Ein ausdrücklich vorhandenes Prüferrecht bleibt beim Manager-Werden und -Entzug unverändert (E12). Wenn der Auftraggeber stattdessen will, dass „Manager werden“ ein altes Prüferrecht ersetzt, ändert sich E12 und 2.13.
