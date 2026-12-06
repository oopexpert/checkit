# Spike Rollenvergabe (Administrator → Manager → Prüfer) gegen `security:1.0.0`

Status: Ergebnis des Architekten, Grundlage für die Stories von E2 (Mandanten, Manager-Zuordnung) und E6.
Geltungsbereich: Machbarkeit des Rollenmodells aus `strategy.md` (Abschnitt „Rollenmodell“, O10–O13) mit der öffentlichen API von `de.oopexpert.security:security:1.0.0` (lokal installierter Build, siehe `backend/libs-repo`).

## 0. Methode und Belegstand

- Quellen lagen nicht vor (nur das Jar). Die öffentliche API wurde per `javap` gelesen; die Entscheidungslogik (`AccessGuard`, `SecurityAccessPolicy`, `PermissionAndSecuredObjectHandler`, `SecuredObjectResolverRouter`, `SecuritySeeder`) wurde im Bytecode gelesen **und** durch ein Wegwerf-Experiment bestätigt.
- Experiment: eine Java-Klasse (außerhalb des Repos unter `%TEMP%\opencode\spike-roles`, nicht eingecheckt) gegen `SecurityAssembly` im **InMemory**-Modus und gegen **PostgreSQL 18** (eigener Wegwerf-Container `checkit-spike-pg`, nach dem Lauf entfernt; fremde und die Compose-Container wurden nicht berührt). Beide Modi lieferten dasselbe Ergebnis (Ausnahme: Fehlerklasse bei fehlendem Geschäftsobjekt, siehe 5).
- Versuchsaufbau: Benutzer `mgra`, `mgrb`, `mgrnodel`, `insp1`, `insp2`, `eve`, `userx`; Mandanten 1–3 als gesicherte Objekte; die Experimentkennungen (A…F, R, POOL) stehen in Klammern hinter den Aussagen.
- Nicht verifiziert: Verhalten unter paralleler Last (nur die Verbindungsnutzung des Resolvers wurde gemessen), Frontend, HTTP-Schicht.

## 1. Ergebnis in Kurzform

| # | Frage | Antwort |
|---|---|---|
| 1 | Mandant, Rollen, Rolle-aus-Rolle | Machbar. Mandant = `SecuredObject` (Typ-ID = Klassenname) mit `BusinessObjectResolverPort` auf die eigene Mandantentabelle **plus** `registerSecuredObject`. Manager/Prüfer = Rollen aus Rechten, `Manager` enthält `Inspector` als Rolle (Zyklen werden abgelehnt). Berechtigung = `grantPermission(Benutzer, Rolle, Mandant)`. |
| 2 | Manager vergibt Prüfer auf seinem Mandanten | **Nur mit zusätzlichem Systemrecht.** `grantPermission`/`revokePermission` verlangen `PERMISSION_GRANT`/`PERMISSION_REVOKE` **auf dem Wurzelobjekt (`SecuritySystem`)**, nicht auf dem Mandanten. Mit diesem Recht (als Rolle „Delegation“) kann der Manager nur vergeben, was er selbst auf dem Zielmandanten besitzt (`PrivilegeEscalationException`): fremde Mandanten und Administratorrechte sind unerreichbar. **Aber:** Er kann innerhalb seines Mandanten auch die Rolle Manager vergeben – das verhindert die Bibliothek nicht, nur der Zuschnitt unserer Anwendungs-API. |
| 3 | Administrator weist Manager zu, ohne Fachdatenrechte | **Ja.** Der Administrator umgeht die Eskalationsprüfung und braucht auf dem Mandanten nichts; `hasPermission(Administrator, …, Mandant)` ist `false`, weil die Bibliothek Rechte strikt je Zielobjekt prüft. Er könnte sich aber selbst zum Manager machen (`R10`), ein Bibliotheksverbot gibt es nicht. |
| 4 | Benutzerliste, Fach-Berechtigungsprüfung | Die Bibliothek liefert für Nicht-Administratoren nur das eigene Konto. Mit dem Systemrecht `USER_READ` (Teil der Delegationsrolle) liefert `getUsers()` alle Benutzer; die Anwendung gibt davon nur Anmeldename aus (schmales Antwortobjekt). Fachprüfung: `hasPermission(eigeneId, Recht, Mandant)` und `getPermittedSecuredObjects(eigeneId, Recht, Client.class)`, ohne Zusatzrecht. **Wichtig:** Rollen-/Rechte-Ids kann ein normaler Benutzer nicht lesen (`getRoles()`/`getRights()` liefern leer, ohne Fehler) – die Anwendung muss die Ids persistieren. |
| 5 | Löschen | `deleteUser` entfernt dessen Berechtigungen. `unregisterSecuredObject(Mandant)` entfernt alle Berechtigungen auf dem Mandanten – **nur solange die Mandantenzeile noch existiert** (Reihenfolge beachten). Rollen löschen ist ein stilles „Soft Delete“ und wird nicht verwendet. Es gibt keine Fremdschlüssel zwischen `sec_*` und Anwendungstabellen. |

**Das fachliche Ziel ist unverändert machbar**, mit drei Einschränkungen, die der Auftraggeber kennen und bestätigen soll (Abschnitt 6): (a) „Manager macht keine Manager“ wird durch den API-Zuschnitt der Anwendung gesichert, nicht durch die Bibliothek; (b) Manager brauchen ein systemweites Delegationsrecht, das Lesen fremder Zuordnungen auf Bibliotheksebene mit einschließt; (c) der Administrator kann sich selbst zum Manager machen.

## 2. Belege je Frage

### 2.1 Frage 1: Abbildung von Mandant und Rollen

**Mandant als gesichertes Objekt.** `SecuredObject` hat nur `long getId()` und `String getTypeId()`. Eigenschaften, die der Spike nachwies:

- `getPermittedSecuredObjects(subject, authority, Class)` vergleicht die Typ-ID mit `Class.getName()`. Die Typ-ID muss also der Klassenname der Klasse sein, die man übergibt (`A`, `E2`).
- `SecuredObjectResolverRouter.resolve` liefert für alles außer `SecuritySystem`/`Group` **nur dann ein Ergebnis, wenn das Objekt registriert ist UND der `BusinessObjectResolverPort` es auflöst.** Ohne Resolver scheitert schon `registerSecuredObject` (`NotFoundException`, InMemory) bzw. `IllegalArgumentException("Business object is not available")` (PostgreSQL) (`A0`). Der Resolver ist damit die Existenzprüfung der Bibliothek gegen **unsere** Mandantentabelle, `registerSecuredObject` der Merker „ist gesichert“.
- Der Resolver wird über `SecurityConfig.withBusinessObjectResolver(...)` (bzw. `withDataSource(ds, resolver)`) gesetzt. Er gehört in `adapters.outbound.security` und fragt die Mandantentabelle über einen Port im Wurzelpackage (nie über einen anderen Adapter).

**Rechte und Rollen.** `createRight(name)`, `createRole(name)`, `addRightToRole(roleId, AuthorityId)`; `AuthorityId` kann ein Recht **oder eine Rolle** sein, die Bibliothek löst transitiv auf (`RightHierarchyResolver`, `AuthorizationPolicy.effectiveRights`). Zyklen werden abgelehnt (`DomainInvariantException`, `A1b`). Nachgewiesen: Hat `Manager` die Rolle `Inspector` als Inhalt, ist ein Manager auch Prüfer (`E1`: `mgra` auf Mandant 1: Verwalten = true, Prüfen = true).

**Freigabe je Objekttyp (`AllowedAuthorities`).** `grantPermission` prüft vor allem anderen, ob die Autorität für den Typ des Zielobjekts freigegeben ist (`AuthorityNotAllowedForTypeException`, `A2a`); die Freigabe setzt `setAllowedAuthorities(typeId, Set<AuthorityId>)` (Administrator). Sie gilt für alle Vergebenden, der Administrator ist nicht ausgenommen.

**Berechtigungen sind strikt je Zielobjekt.** `SecurityAccessPolicy.isPermitted` berücksichtigt nur Berechtigungen, deren Ziel **gleich** dem angefragten Ziel ist. Es gibt keine Vererbung von der Wurzel auf Mandanten (Grundlage für Frage 3).

**Mehrere Mandanten, mehrere Manager.** Berechtigungen sind Tripel (Benutzer, Rolle, Mandant) ohne Ausschlüsse. Nachgewiesen: Ein Benutzer kann Manager von Mandant 1 und Prüfer von Mandant 2 sein (`E1/E2`: `userx`), ein Mandant mehrere Manager haben (`Q3e`: `mgra`, `mgrnodel`, `userx`). Doppeltes Vergeben desselben Tripels ist idempotent (Bytecode von `grantPermission`: vorhandenes Tripel ⇒ bestehende Sicht zurück).

### 2.2 Frage 2: Vergabe durch den Manager

Entscheidungslogik (Bytecode, im Experiment bestätigt):

1. `grantPermission` ⇒ `guard.require(PERMISSION_GRANT, rootTarget)`: Das Recht muss **auf dem Wurzelobjekt** gehalten werden. Ein Manager ohne Systemrecht scheitert mit `AccessDeniedException` (`B1`, `D18`), obwohl er Manager seines Mandanten ist.
2. Danach: Autorität für Typ freigegeben, dann `assertNoEscalation(akteur, autorität, ziel, wurzel, …)`: Ist der Akteur Administrator, entfällt die Prüfung; sonst muss er **alle atomaren Rechte** der vergebenen Rolle **auf demselben Zielobjekt** selbst besitzen (`PrivilegeEscalationException`).
3. `revokePermission` analog (`PERMISSION_REVOKE` auf der Wurzel, dieselbe Eskalationsprüfung auf Autorität/Ziel der Berechtigung).

Ergebnisse mit Delegationsrolle (Manager `mgra` von Mandant 1):

| Versuch | Ergebnis | ID |
|---|---|---|
| Prüfer auf Mandant 1 vergeben | erlaubt | `D1` |
| Prüfer auf Mandant 2 vergeben (fremd) | `PrivilegeEscalationException` | `D3` |
| Manager auf Mandant 2 an sich selbst | `PrivilegeEscalationException` | `D4` |
| Berechtigung auf Mandant 2 entziehen (fremd) | `PrivilegeEscalationException` | `D14` |
| Administratorrolle vergeben | `PrivilegeEscalationException` (Recht `SECURITY_ADMIN`) | `D7` |
| Benutzer anlegen / Rolle anlegen / Objekt registrieren | `AccessDeniedException` | `D8`, `D9`, `D9b` |
| Prüfer auf Mandant 1 wieder entziehen | erlaubt | `D15` |
| **Manager auf Mandant 1 an andere vergeben** | **erlaubt** | `D5` |
| **Manager auf Mandant 1 anderen Manager entziehen / sich selbst** | **erlaubt** | `D16`, `D19` |
| **Delegationsrolle auf der Wurzel an Dritte vergeben** | **erlaubt** | `D6` |
| Berechtigungen **anderer Mandanten** lesen (`getPermissions(mgrb)`) | **erlaubt** (nur Lesen) | `D13` |

Folgerungen:

- Die **Mandantengrenze** hält die Bibliothek ein (Mandant B nicht erreichbar, kein Aufstieg zum Administrator).
- Die **Hierarchie „nur Prüfer, nicht Manager“** hält die Bibliothek **nicht** ein: Wer Rolle R auf dem Mandanten besitzt, besitzt alle Rechte von R und darf R dort weitergeben, sobald er das Systemrecht hat. Das ist strukturell (die Eskalationsprüfung heißt „vergib nur, was du selbst hast“), keine Konfigurationslücke. Alle Gegenentwürfe, die der Spike gedanklich durchspielte (zweite Objekttypen je Mandant, Zusatzrecht-Marker, Gruppen), scheitern am selben Punkt: Der Inhaber einer Rolle erfüllt immer deren Eskalationsprüfung, und die Freigabe je Typ gilt für alle Vergebenden gleich.
- Gelöst wird das durch den **Zuschnitt der Anwendungs-API**: Der Endpunkt „Prüfer zuordnen/entziehen“ ruft ausschließlich `grantPermission`/`revokePermission` mit der Rolle `Inspector` und prüft, dass die entfernte Berechtigung die Prüferrolle ist. Es gibt keinen Manager-Endpunkt, der eine Rolle als Parameter nimmt. Benutzer erreichen die Bibliothek nur über unsere HTTP-API. Das ist keine eigene Rechtelogik (es wird nichts entschieden, was die Bibliothek entscheiden müsste), sondern die Wahl des Commands; trotzdem gehört ein Test dazu (siehe 4.4).

### 2.3 Frage 3: Administrator ohne Fachdatenrechte

- Der Administrator trägt die Rolle `Security Administrator` **auf der Wurzel**. `grantPermission` für Rollen auf einem Mandanten funktioniert ohne jedes Recht auf dem Mandanten, weil `assertNoEscalation` für Administratoren entfällt (`A3`: Manager auf Mandant 1 und 2 vergeben).
- Er hat keine Fachrechte: `hasPermission(Administrator, CLIENT_MANAGE, Mandant 1)`, `…(Manager)`, `…(CLIENT_INSPECT)` jeweils `false`; `getPermittedSecuredObjects(Administrator, Manager, Client)` leer (`Q3a–Q3d`).
- Der Administrator kann die Zuordnung lesen (`getUsersWithAuthority`, `getPermittedSecuredObjects(<Benutzer>, …)`, `R8`, `R9`), um Manager anzuzeigen.
- **Grenze:** Er kann sich selbst die Rolle Manager auf einem Mandanten geben (`R10`) und hätte damit Fachdatenzugriff. Die Bibliothek verbietet das nicht; es ist auditiert (`sec_audit_events`/Systemlogger, Aktion `PERMISSION_GRANT`). Die Anwendung kann es in der UI/API verweigern (Eigenes Konto), gegen einen zweiten Administrator hilft das nicht. Das ist eine Machtfrage („wer ist Administrator“), keine Rechtelogik, die wir bauen sollten.

### 2.4 Frage 4: Benutzerliste und Fachprüfung

**Benutzerliste.** `getUsers()` ist für Nicht-Administratoren auf das eigene Konto gefiltert, ohne Fehler (`B3`). Mit `USER_READ` auf der Wurzel liefert es alle (`D10`). Das Recht ist Teil der Delegationsrolle (2.2). Die Anwendung darf nicht an der Bibliothek vorbei in `sec_users` lesen (Architekturregel), es bleibt also nur dieser Weg. Die Anwendung gibt dem Frontend nur `username` aus (kein `passwordChangeRequired`, keine Ids). Mit `getUsersWithAuthority(Rolle, Mandant)` (braucht `PERMISSION_READ` auf der Wurzel, ebenfalls in der Delegationsrolle) bekommt der Manager seine Zuordnungsliste. **Beachten:** Das Ergebnis enthält auch Benutzer, die die Rolle nur **geerbt** haben (Manager erscheinen in der Prüferliste, `D11` gegen `D11b`). Die Anwendung bildet „Manager“ und „Prüfer (explizit)“ als `getUsersWithAuthority(Manager)` und `getUsersWithAuthority(Inspector) \ Manager`.

**Fachprüfung (jeder Benutzer, kein Zusatzrecht).** `hasPermission(SubjectId.of(eigeneUserId), AuthorityId, SecuredObjectId)` ist für das eigene Subjekt ohne Systemrecht erlaubt (`B5`, `E1`), für fremde Subjekte nicht (`E3`: `AccessDeniedException`). Anonym: `NotAuthenticatedException` (`E4`). `getPermittedSecuredObjects(eigeneId, Recht, Client.class)` liefert „meine Mandanten“ (`E2`: `userx`: Prüfen auf 1 und 2, Verwalten nur auf 1). Es empfiehlt sich, **atomare Rechte** statt Rollen zu prüfen (Rollen und Recht lieferten gleiche Ergebnisse, `E1`); Rollen bleiben dann frei erweiterbar.

Ausdruck der Fragen aus `strategy.md` 4.3:

| Fachfrage | Aufruf (Kontext: eigene Sitzung des Benutzers) |
|---|---|
| darf X auf Mandant M Schema pflegen? | `hasPermission(X, CHECKIT_CLIENT_MANAGE, M)` |
| darf X auf Mandant M prüfen? | `hasPermission(X, CHECKIT_CLIENT_INSPECT, M)` (auch wahr für Manager) |
| welche Mandanten sieht X? | `getPermittedSecuredObjects(X, CHECKIT_CLIENT_INSPECT, Client.class)` |
| Manager von M (Administrator) | `getUsersWithAuthority(Manager, M)` |

**Ids sind nicht lesbar.** `getRoles()`/`getRights()`/`getAllowedAuthorities()` sind für normale Benutzer leer bzw. `AccessDeniedException` (`E5`, `E5c`). `AuthorityId` (Typ, numerischer Wert) ist aber für jede Fachprüfung nötig. Die Anwendung **legt die Ids beim Anlegen persistent ab** (siehe 3.3), nicht in einem Prozess-Cache, den ein Benutzer ohne Leserecht nicht füllen könnte.

### 2.5 Frage 5: Löschen und Referenzintegrität

| Vorgang | Wirkung (InMemory und PostgreSQL gleich) | ID |
|---|---|---|
| `deleteUser(U)` (Administrator) | alle Berechtigungen von U (auch Delegation) verschwinden aus `sec_permissions`; U in keiner Zuordnungsliste mehr | `F1` |
| `unregisterSecuredObject(M)` (Administrator) | alle Berechtigungen auf M verschwinden; Manager sehen M nicht mehr | `F3`, `F3b` |
| `unregisterSecuredObject(M)` **nachdem** die Mandantenzeile gelöscht wurde | `NotFoundException`; die Berechtigungen auf M bleiben als Waisen | `F3c` |
| Mandantenzeile gelöscht, nie deregistriert | `getPermittedSecuredObjects` lässt M aus (Resolver findet nichts), `hasPermission` meldet aber weiter `true` | `F3e`, `F3f` |
| `deleteRole(R)` bei bestehenden Berechtigungen | wird **ohne Fehler** angenommen (Soft Delete), die Rolle verschwindet aus Inhalten anderer Rollen (`Manager` verlor `Inspector`) und die Berechtigungen werden wirkungslos | `F4` |

Es gibt keine Fremdschlüssel zwischen `sec_permissions.target_id/target_type` und Anwendungstabellen (Spalten `id, subject_*, authority_*, target_id, target_type`). Die Referenzintegrität auf Mandantenseite stellt die Anwendung über **Reihenfolge** her:

- **Mandant löschen:** Referenzintegrität der Fachdaten prüfen (`DeleteReferenceIntegrityException`, Anwendungsregel) → `unregisterSecuredObject` **zuerst** → Mandantenzeile löschen. Scheitert das Löschen der Zeile nach dem Deregistrieren, existiert der Mandant ohne Zuordnungen (der Administrator registriert und weist neu zu); der umgekehrte Fall (Waisen, nicht mehr löschbar) ist schlimmer. Ids sind `bigserial` und werden nie wiederverwendet, daher kann eine Waise keinen neuen Mandanten „erben“.
- **Mandant anlegen:** Zeile in der eigenen Datenbank festschreiben → `registerSecuredObject` (der Resolver sieht die Zeile über eine zweite Verbindung); bei Fehler die Zeile löschen (Kompensation).
- **Rollen:** nie löschen oder umbenennen. Systemrollen sind geschützt, eigene nicht.
- **Benutzer löschen:** keine Zusatzarbeit.

## 3. Empfohlenes Modell

### 3.1 Namen (Code Englisch, Glossar aus `strategy.md`)

| Art | Name | Inhalt / Bedeutung |
|---|---|---|
| Gesichertes Objekt | `Client` (Mandant), Typ-ID = Klassenname der Adapter-Klasse `ClientSecuredObject` | `getId()` = interne Mandanten-Id (nie in der UI) |
| Recht | `CHECKIT_CLIENT_INSPECT` | Prüfung durchführen (später ggf. feiner) |
| Recht | `CHECKIT_CLIENT_MANAGE` | Fachdaten des Mandanten pflegen, auswerten |
| Rolle | `CheckIt Inspector` (Prüfer) | `{CHECKIT_CLIENT_INSPECT}` |
| Rolle | `CheckIt Manager` (Manager) | `{CHECKIT_CLIENT_MANAGE, Rolle CheckIt Inspector}` (Rolle aus Rolle) |
| Rolle | `CheckIt Client Delegation` | `{SECURITY_PERMISSION_GRANT, SECURITY_PERMISSION_REVOKE, SECURITY_PERMISSION_READ, SECURITY_USER_READ}` – **Systemrecht**, wird auf der **Wurzel** vergeben |
| Freigabe `Client` | `setAllowedAuthorities(Client-Typ, {Manager, Inspector})` | |
| Freigabe Wurzel | `setAllowedAuthorities(SecuritySystem-Typ, {Security Administrator, Client Delegation})` | muss bei jeder Manager-Zuordnung neu gesetzt werden (siehe 4.2) |

Die genauen Systemrecht-Namen sind `SecurityAction.<NAME>.rightName()`; im Spike waren das `SECURITY_PERMISSION_GRANT`, `…_REVOKE`, `…_READ`, `SECURITY_USER_READ`. `AUTHORITY_READ` wird **nicht** vergeben (die Ids stehen in der Anwendungstabelle).

### 3.2 Wer ruft was auf (jeweils in der Sitzung des Handelnden)

| Handelnder | Anwendungsfall | Bibliotheksaufrufe |
|---|---|---|
| Administrator | Mandant anlegen | (1) Zeile `client` schreiben; (2) `ensureAuthorities()`; (3) `registerSecuredObject(ClientSecuredObject)` |
| Administrator | Manager einem Mandanten zuordnen | `ensureAuthorities()`; `grantPermission(User, Manager, Client)`; falls Benutzer noch kein `Client Delegation` hat: `grantPermission(User, Client Delegation, Wurzel)` |
| Administrator | Manager entziehen | `revokePermission(Manager@Client)`; hat der Benutzer danach auf keinem Mandanten mehr `CHECKIT_CLIENT_MANAGE` (`getPermittedSecuredObjects`), `revokePermission(Client Delegation@Wurzel)` |
| Administrator | Mandant löschen | Fachdatenprüfung; `unregisterSecuredObject(Client)`; Zeile löschen |
| Administrator | Benutzer löschen | `deleteUser` (E1) |
| Manager | Prüfer-Auswahlliste | `getUsers()` (ausgegeben: nur Anmeldename); `getUsersWithAuthority(Manager, Client)` und `getUsersWithAuthority(Inspector, Client)` |
| Manager | Prüfer zuordnen / entziehen | `grantPermission(User, Inspector, Client)` / `getPermission(User, Inspector, Client)` + `revokePermission(id)`; **nie** eine andere Rolle |
| Manager, Prüfer | Fachendpunkt | `hasPermission(self, CHECKIT_CLIENT_MANAGE bzw. _INSPECT, Client)`; Liste: `getPermittedSecuredObjects(self, …, Client.class)` |

Empfehlung für den Code: ein Port `ClientAccessPort` im Wurzelpackage (Adapter `LibraryClientAccess` in `adapters.outbound.security`, einziger Ort mit `de.oopexpert.security.*`), Methoden wie `assignManager`, `revokeManager`, `assignInspector`, `revokeInspector`, `listManagers`, `listInspectors`, `listAssignableUsers`, `canManage(clientKey)`, `canInspect(clientKey)`, `myClients()`. Controller prüfen am Anfang jeder Fachroute `canManage`/`canInspect` (Reihenfolge wie in E1: angemeldet → Passwortwechsel → Recht → Validierung → Fachprüfung). Fremde Mandanten sehen für Nicht-Berechtigte aus wie „nicht vorhanden“ (404), um die Existenz nicht zu verraten (Entscheidung zur UI/API-Konvention beim Story-Schnitt).

### 3.3 Anwendungsseitige Daten (neue Flyway-Migrationen, nie `sec_*` anfassen)

- Tabelle `client` (`id bigserial`, Name eindeutig, Änderungsstempel). Der Resolver liest daraus.
- Tabelle `security_authority_ref` (**Name nicht mit `sec_`/`security_` beginnen**, siehe Architektur 3.5, z. B. `authority_ref`): `symbolic_name` (z. B. `INSPECTOR`), `authority_type`, `authority_id`. Wird von `ensureAuthorities()` gefüllt und von allen Fachprüfungen gelesen; im Prozess zwischenspeicherbar, aber **persistiert**.

## 4. Grenzen von `security:1.0.0` und Gegenmaßnahmen

### 4.1 Bootstrap ohne Administratorsitzung ist nicht möglich

Rollen, Rechte und Freigaben anzulegen verlangt `ROLE_CREATE`/`RIGHT_CREATE`/`ALLOWED_AUTHORITIES_SET` (Administrator). Die Anwendung kann beim Start nicht als `security_admin` anmelden, weil dessen Initialpasswort sofort geändert werden muss und jede Aktion bei ausstehendem Wechsel mit `PasswordChangeRequiredException` abgelehnt wird (E1-Design). **Gegenmaßnahme:** `ensureAuthorities()` ist idempotent und läuft **in der Sitzung des Administrators** bei der ersten Mandanten- bzw. Manager-Aktion (davor gibt es nichts zu prüfen). Parallele Erstaufrufe: Eine Instanz, kurzer Prozess-Lock in der Anwendung; doppelter Name wird als bereits vorhanden behandelt.

### 4.2 `SecuritySeeder` setzt die Freigabe der Wurzel bei jedem Start zurück

Nach Neustart steht `allowedAuthorities(Wurzel)` wieder auf `{Security Administrator}`; bestehende Berechtigungen bleiben bestehen und wirken weiter (`R1`, `R4`), aber **neue** Delegationszuordnungen scheitern (`R6`: `AuthorityNotAllowedForTypeException`) bis die Freigabe erneut gesetzt ist (`R7`). **Gegenmaßnahme:** `ensureAuthorities()` setzt die Wurzelfreigabe bei jeder Manager-Zuordnung neu (Menge lesen, `Client Delegation` ergänzen, setzen). Die Freigabe für `Client` blieb erhalten (`R5`).

### 4.3 Systemweite Delegation (Preis der Manager-Vergabe)

Wer `Client Delegation` hat, kann **auf Bibliotheksebene**: alle Benutzer lesen, **Zuordnungen anderer Mandanten und Benutzer lesen** (`D13`), Delegation und (im eigenen Mandanten) Manager weiter vergeben (`D5`, `D6`). Nicht möglich: andere Mandanten verändern, Administrator werden, Benutzer/Rollen/Objekte anlegen. Da Benutzer nur unsere HTTP-API erreichen, wirkt das nur bei Fehlern in unserer Anwendung; es muss durch Tests abgesichert werden (4.4). Verringerung ohne Bibliotheksänderung ist nicht möglich: `PERMISSION_GRANT/READ` gibt es nur auf der Wurzel.

### 4.4 Pflichttests (Vertragstests auf Bibliotheksebene, InMemory **und** PostgreSQL)

Die Annahmen dieses Spikes dürfen nicht nur Prosa sein. Ein `LibraryClientAccessContractTest` pinnt: Eskalation gegen fremden Mandanten (`D3`, `D14`), kein Administratoraufstieg (`D7`), Manager ohne Delegation scheitert (`D18`), Administrator ohne Fachrecht (`Q3`), Rolle-aus-Rolle (`E1`), Löschen/Deregistrieren entfernt Berechtigungen (`F1`, `F3`), Wurzelfreigabe nach Neustart (`R6`/`R7`). Dazu ein **Anwendungstest**: „Manager-Endpunkt kann keine Manager-Berechtigung erzeugen/entziehen“ (Gegenstück zu `D5`/`D16`), und ein Test, der die Annahme „Bibliothek liefert für Normalbenutzer leere Rollenlisten“ pinnt (`E5`).

### 4.5 Weitere Grenzen

- **Resolver während Schreibzugriffen:** `grantPermission` und `unregisterSecuredObject` rufen den Resolver **innerhalb** der Bibliothekstransaktion auf; dann hält die Bibliothek bereits eine Verbindung (`POOL`: `openConnections=1`). Lesezugriffe halten keine (`POOL`: 0). Verwendet der Resolver denselben Pool, kann bei 16 Jetty-Threads und Pool 10 eine **Pool-Erschöpfung mit Deadlock** entstehen (alle Verbindungen gehalten, jeder wartet auf eine zweite). **Gegenmaßnahme:** der Resolver nutzt einen **eigenen kleinen Pool** (z. B. 2 Verbindungen, `SELECT 1 FROM client WHERE id = ?`, nie verschachtelt). Das ergänzt die Regel „Anwendungscode hält nie eine Verbindung, während er `SecurityUseCase` aufruft“ in der Architektur (3.5).
- **Resolver-Last:** `getPermittedSecuredObjects` ruft den Resolver mehrfach auf (im Spike 6 Aufrufe für denselben Mandanten bei wenigen Berechtigungszeilen; vermutlich je Berechtigungszeile, nicht weiter untersucht). Der Resolver muss billig sein; Ergebnis je Aufruf cachen, falls nötig. Vor E6 messen (Risiko R10 in `architecture.md`: je Aufruf wird der ganze `sec_*`-Graph geladen).
- **Fehlerklassen unterscheiden sich je Adapter** (fehlendes Geschäftsobjekt: InMemory `NotFoundException`, PostgreSQL `IllegalArgumentException`). `SecurityExceptionTranslator` muss beide in `CLIENT_NOT_FOUND` übersetzen; Vertragstest gegen beide Adapter.
- **Stille Filter:** Fehlendes Leserecht erzeugt leere Listen statt Fehler (`getUsers`, `getRoles`, `getRights`). Fehlkonfigurationen (z. B. Delegation fehlt) zeigen sich als „leere Benutzerliste“ des Managers; in der Fehlersuche daran denken. Eigene Anwendungsfehlercodes (`FORBIDDEN`) kommen aus der Prüfung `canManage`, nicht aus leeren Listen.
- **Stale Rechte bei gelöschter Mandantenzeile:** `hasPermission` meldet `true`, auch wenn die Zeile fehlt (`F3f`). Fachrouten laden den Mandanten ohnehin zuerst über die eigene Tabelle; „Mandant nicht gefunden“ hat Vorrang.
- **`deleteRole`:** schweigend wirksam (`F4`). Die Anwendung bietet es nicht an; eine Rollen-Verwaltungsoberfläche ist nicht vorgesehen.
- **Passwortwechsel-Zwang** gilt auch für Manager (`PasswordChangeRequiredException`), wie in E1.

## 5. Alternativen (nur der Vollständigkeit halber, nicht empfohlen)

Das fachliche Ziel ist machbar, deshalb keine Pflichtalternative. Falls der Auftraggeber (a) bis (c) aus Abschnitt 6 nicht akzeptiert:

| Alternative | Wirkung | Bewertung |
|---|---|---|
| Prüfer-Zuordnung nur durch den Administrator (O10 ändern) | Kein Manager-Systemrecht, kein Lesen fremder Zuordnungen, keine Manager-Selbstweitergabe; Administrator bekäme aber Wissen über Prüfer je Mandant | verfehlt die Hierarchie; nicht nötig |
| Bibliothekserweiterung (Vergeben je Zielobjekt prüfen, „vergibbare Autoritäten“ je Rolle) | Sauberste Lösung, Manager bräuchte kein Systemrecht | neue Bibliotheksversion nur auf ausdrückliche Anweisung (AGENTS.md); eine Erweiterung wäre klein (`require(PERMISSION_GRANT, Ziel)` statt `rootTarget`, zusätzlich eine Obergrenze je Rolle) |
| Technischer Dienstbenutzer führt die Zuordnung im Auftrag des Managers aus | Manager ohne Systemrecht | Verwirrter-Stellvertreter-Problem, Anwendung entscheidet Rechte selbst: verletzt „keine eigene Rechtelogik“; verworfen |
| Zuordnung in eigener Anwendungstabelle (Rollen je Mandant selbst speichern) | volle Kontrolle | verworfen (Projektregel) |

## 6. Entscheidungen, die der Auftraggeber treffen soll

1. **„Manager macht keine Manager“ nur durch API-Zuschnitt gesichert** (Bibliothek erzwingt nur die Mandantengrenze). Akzeptiert? *Empfehlung: ja, mit den Tests aus 4.4.*
2. **Systemweites Delegationsrecht für Manager** (Vergeben/Entziehen/Lesen von Zuordnungen und `USER_READ` auf der Wurzel). Folge: auf Bibliotheksebene könnten Manager fremde Zuordnungen lesen; über unsere API nicht. Datenschutz „Manager sehen alle Benutzer“ war bereits entschieden (O11/Folgen); neu ist nur das Lesen fremder Rollenzuordnungen auf Bibliotheksebene. *Empfehlung: ja.*
3. **Administrator kann sich selbst zum Manager machen** (nicht auf Bibliotheksebene verhinderbar, aber auditiert). Soll die Anwendung die Selbstzuweisung verbieten (UI/API), im Wissen, dass ein zweiter Administrator das umgehen könnte? *Empfehlung: ja, Selbstzuweisung durch die Anwendung verbieten und das dokumentieren.*
4. **Seed-Administrator in der Prüfer-Auswahl des Managers**: `getUsers()` liefert auch `security_admin`. Ausblenden? *Empfehlung: ausblenden (technisches Konto); Product Owner entscheidet.*
5. **Manager, der zugleich explizit Prüfer ist:** Die Anwendung verweigert die explizite Prüferzuordnung für Benutzer, die bereits (über Manager) Prüfrecht haben; ein später zum Manager Gemachter behält eine ggf. vorhandene Prüferzeile unsichtbar. *Empfehlung: Product Owner formuliert eine Akzeptanzregel (z. B. „bereits Prüfer“); technisch nur Randfall.*

## 7. Folgen für die Planung (Hinweise, keine Story-Umschreibung)

- **Zuschnitt E2/E6:** Mandant anlegen, Manager zuordnen/entziehen, Mandant löschen (mit Referenzintegrität) und die Fachprüfung `canManage` gehören zu E2 (Fachendpunkte brauchen sie); **Prüfer-Zuordnung durch den Manager** kann in E2 oder E6 liegen, braucht aber keine neue Bibliotheksfähigkeit.
- **Technische Arbeitspakete** (Reihenfolge, je klein genug für einen Agentenlauf):
  1. Migration `client` + `authority_ref`; Port `ClientRepositoryPort` + Resolver-Pool im Persistence-Adapter.
  2. `LibraryClientAccess` + `ClientSecuredObject` + `SecurityExceptionTranslator`-Erweiterung in `adapters.outbound.security`; **Vertragstests (4.4)** gegen InMemory und PostgreSQL.
  3. Anwendungsfälle `ClientAdministrationService` (Mandant anlegen/löschen, Manager zuordnen/entziehen) und `ClientAccessService` (`requireManager`, `requireInspector`, `myClients`).
  4. HTTP: `ClientController`, `ManagerAssignmentController` (Administrator), später `InspectorAssignmentController` (Manager).
  5. Frontend je Story laut UI-Standards (keine IDs; Mandant über Namen, Benutzer über Anmeldename).
- **`ArchitectureTest`:** `SecuredObject`/Resolver bleiben in `adapters.outbound.security`; der Resolver hängt über einen Port im Wurzelpackage vom Persistence-Adapter ab.
- **`architecture.md`:** Nach Freigabe aufnehmen: (a) Resolver-Pool-Regel (4.5), (b) Bootstrap-Regel (4.1), (c) Wurzelfreigabe-Reset (4.2), (d) Rollen-/Rechtenamen (3.1). `AGENTS.md`: bei Etappenende prüfen (Grenzen `security:1.0.0`: Seeder setzt Wurzelfreigabe zurück; Normalbenutzer lesen keine Rollen-Ids).
