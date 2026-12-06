# Spike Rollenvergabe (Administrator → Manager → Prüfer) gegen `security:1.0.0`

Status: Ergebnis des Architekten, Grundlage für die Stories von E2 (Mandanten, Manager-Zuordnung) und E6. **Überarbeitet nach Auftraggeberentscheidung (Veto zu Punkt 1 der ersten Fassung):** Die Regel „keine eigene Rechtelogik“ bedeutet nur, dass die finale Rechteprüfung in oopsecurity stattfindet und kein zweites Autorisierungssystem existiert. Fachregeln der Anwendung und ein technischer Dienstbenutzer sind erlaubt (AGENTS.md, „Harte Architekturregeln“). Die frühere Standardlösung (systemweite Rolle „Client Delegation“ für jeden Manager, jetzt **Variante A**) wird deshalb fair mit der **Dienstbenutzer-Variante B** verglichen (Abschnitte 2.2a und 5).
Geltungsbereich: Machbarkeit des Rollenmodells aus `strategy.md` (Abschnitt „Rollenmodell“, O10–O13) mit der öffentlichen API von `de.oopexpert.security:security:1.0.0` (lokal installierter Build, siehe `backend/libs-repo`).

## 0. Methode und Belegstand

- Nachtrag: Die Quellen von `security:1.0.0` sind auf GitHub (`oopexpert/oopsecurity`, `main`) öffentlich lesbar. Die Kernaussagen zu 2.2 (Wurzelprüfung in `grantPermission`/`revokePermission`/`getUsersWithAuthority`, strikt zielbezogenes `isPermitted`, `assertNoEscalation`, Audit-Ziel Wurzel) sind dort bestätigt; siehe `anfrage-oopsecurity-delegation.md`, Abschnitt 5a. Der Spike selbst stützte sich auf Folgendes:
- Quellen lagen nicht vor (nur das Jar). Die öffentliche API wurde per `javap` gelesen; die Entscheidungslogik (`AccessGuard`, `SecurityAccessPolicy`, `PermissionAndSecuredObjectHandler`, `SecuredObjectResolverRouter`, `SecuritySeeder`) wurde im Bytecode gelesen **und** durch ein Wegwerf-Experiment bestätigt.
- **Experiment 1** (Variante A, Fragen 1–5): eine Java-Klasse (außerhalb des Repos unter `%TEMP%\opencode\spike-roles`, nicht eingecheckt) gegen `SecurityAssembly` im **InMemory**-Modus und gegen **PostgreSQL 18** (Wegwerf-Container, nach dem Lauf entfernt). Versuchsaufbau: Benutzer `mgra`, `mgrb`, `mgrnodel`, `insp1`, `insp2`, `eve`, `userx`; Mandanten 1–3 als gesicherte Objekte; Kennungen (A…F, R, POOL) stehen in Klammern hinter den Aussagen.
- **Experiment 2** (Variante B, Dienstbenutzer): eine weitere Java-Klasse unter `%TEMP%\opencode\spike-service` (nicht eingecheckt), wieder InMemory **und** PostgreSQL (Wegwerf-Container `checkit-spike-pg`, Host-Port 55441, nach dem Lauf entfernt; fremde und die Compose-Container wurden nicht berührt). Beide Modi lieferten bis auf den PostgreSQL-only-Teil (zweite Assembly, Audit-Tabelle, Token-Tabelle) identische Ergebnisse. Kennungen mit Präfix `S-` (z. B. `S-A3`): `S-P` Einrichtung, `S-A` Rechte des Dienstbenutzers samt Ablation, `S-M` Manager ohne Systemrecht, `S-T` Kontextwechsel über Token, `S-U` zweite Assembly, `S-C` Audit, `S-D` Lebenszyklus, `S-R` Passwort/Wechselzwang/Sperre.
- Nicht verifiziert: Verhalten unter paralleler Last (nur die Verbindungsnutzung des Resolvers wurde gemessen), Frontend, HTTP-Schicht, Gesamtablauf der Passwort-Rotation des Dienstbenutzers (nur die Einzelschritte `S-R1`–`S-R6`).

## 1. Ergebnis in Kurzform

| # | Frage | Antwort |
|---|---|---|
| 1 | Mandant, Rollen, Rolle-aus-Rolle | Machbar. Mandant = `SecuredObject` (Typ-ID = Klassenname) mit `BusinessObjectResolverPort` auf die eigene Mandantentabelle **plus** `registerSecuredObject`. Manager/Prüfer = Rollen aus Rechten, `Manager` enthält `Inspector` als Rolle (Zyklen werden abgelehnt). Berechtigung = `grantPermission(Benutzer, Rolle, Mandant)`. |
| 2 | Manager vergibt Prüfer auf seinem Mandanten | **Machbar auf zwei Wegen**, beide mit der Bibliothek als finaler Rechteprüfung. `grantPermission`/`revokePermission` verlangen `PERMISSION_GRANT`/`PERMISSION_REVOKE` **auf dem Wurzelobjekt** und prüfen danach, dass der Handelnde die vergebene Rolle **auf demselben Zielobjekt** selbst besitzt (`PrivilegeEscalationException`). **A:** der Manager bekommt ein systemweites Delegationsrecht; die Bibliothek hält die Mandantengrenze, **aber nicht** „Manager macht keine Manager“ und gibt dem Manager Leserechte auf fremde Zuordnungen. **B:** die Anwendung prüft im Kontext des Managers `hasPermission(Manager, CHECKIT_CLIENT_MANAGE, Mandant)` und lässt nur bei Erfolg einen technischen Dienstbenutzer vergeben/entziehen; der Dienstbenutzer besitzt `Inspector`, aber nicht `Manager` ⇒ die Bibliothek **verweigert** Manager-/Administratorvergabe selbst (`S-A3`, `S-A4`), der Manager braucht kein Systemrecht. Empfehlung: **B** (Abschnitt 5). |
| 3 | Administrator weist Manager zu, ohne Fachdatenrechte | **Ja.** Der Administrator umgeht die Eskalationsprüfung und braucht auf dem Mandanten nichts; `hasPermission(Administrator, …, Mandant)` ist `false`, weil die Bibliothek Rechte strikt je Zielobjekt prüft. Er könnte sich aber selbst zum Manager machen (`R10`), ein Bibliotheksverbot gibt es nicht (Fachregel der Anwendung möglich, Abschnitt 6). |
| 4 | Benutzerliste, Fach-Berechtigungsprüfung | Die Bibliothek liefert für Nicht-Administratoren nur das eigene Konto (`B3`, `S-M2`). Variante A: `USER_READ`/`PERMISSION_READ` für jeden Manager. **Variante B: die Liste kommt über den Dienstbenutzer (nur Anmeldename ausgeben), Manager brauchen weder `USER_READ` noch `PERMISSION_READ` (`S-A8`, `S-M2`, `S-M3`).** Fachprüfung ohne Zusatzrecht: `hasPermission(eigeneId, Recht, Mandant)` und `getPermittedSecuredObjects(eigeneId, Recht, Client.class)`. **Wichtig:** Rollen-/Rechte-Ids kann ein normaler Benutzer nicht lesen (`getRoles()`/`getRights()` liefern leer, ohne Fehler) – die Anwendung muss die Ids persistieren. |
| 5 | Löschen | `deleteUser` entfernt dessen Berechtigungen. `unregisterSecuredObject(Mandant)` entfernt alle Berechtigungen auf dem Mandanten (auch die des Dienstbenutzers, `S-D3`) – **nur solange die Mandantenzeile noch existiert** (Reihenfolge beachten). Rollen löschen ist ein stilles „Soft Delete“ und wird nicht verwendet. Es gibt keine Fremdschlüssel zwischen `sec_*` und Anwendungstabellen. |

**Das fachliche Ziel ist machbar.** Offene Punkte für den Auftraggeber (Abschnitt 6): Wahl A/B (Empfehlung B), Anwendungsregel „Administrator nicht als eigener Manager“ (die Bibliothek erzwingt sie nicht), Umgang mit dem technischen Konto in Benutzerlisten, und Umfang der Vergabe-Protokollierung in der Anwendung. **Das Audit-Protokoll der Bibliothek nennt bei Vergaben nur Akteur, Aktion und Wurzelobjekt, nicht Benutzer, Rolle oder Mandant (`S-C2`)** – die fachliche Nachvollziehbarkeit braucht in beiden Varianten einen Anwendungs-Eintrag.

## 2. Belege je Frage

### 2.1 Frage 1: Abbildung von Mandant und Rollen

**Mandant als gesichertes Objekt.** `SecuredObject` hat nur `long getId()` und `String getTypeId()`. Eigenschaften, die der Spike nachwies:

- `getPermittedSecuredObjects(subject, authority, Class)` vergleicht die Typ-ID mit `Class.getName()`. Die Typ-ID muss also der Klassenname der Klasse sein, die man übergibt (`A`, `E2`).
- `SecuredObjectResolverRouter.resolve` liefert für alles außer `SecuritySystem`/`Group` **nur dann ein Ergebnis, wenn das Objekt registriert ist UND der `BusinessObjectResolverPort` es auflöst.** Ohne Resolver scheitert schon `registerSecuredObject` (`NotFoundException`, InMemory) bzw. `IllegalArgumentException("Business object is not available")` (PostgreSQL) (`A0`). Der Resolver ist damit die Existenzprüfung der Bibliothek gegen **unsere** Mandantentabelle, `registerSecuredObject` der Merker „ist gesichert“.
- Der Resolver wird über `SecurityConfig.withBusinessObjectResolver(...)` (bzw. `withDataSource(ds, resolver)`) gesetzt. Er gehört in `adapters.outbound.security` und fragt die Mandantentabelle über einen Port im Wurzelpackage (nie über einen anderen Adapter).

**Rechte und Rollen.** `createRight(name)`, `createRole(name)`, `addRightToRole(roleId, AuthorityId)`; `AuthorityId` kann ein Recht **oder eine Rolle** sein, die Bibliothek löst transitiv auf (`RightHierarchyResolver`, `AuthorizationPolicy.effectiveRights`). Zyklen werden abgelehnt (`DomainInvariantException`, `A1b`). Nachgewiesen: Hat `Manager` die Rolle `Inspector` als Inhalt, ist ein Manager auch Prüfer (`E1`: `mgra` auf Mandant 1: Verwalten = true, Prüfen = true).

**Freigabe je Objekttyp (`AllowedAuthorities`).** `grantPermission` prüft vor allem anderen, ob die Autorität für den Typ des Zielobjekts freigegeben ist (`AuthorityNotAllowedForTypeException`, `A2a`); die Freigabe setzt `setAllowedAuthorities(typeId, Set<AuthorityId>)` (Administrator). Sie gilt für alle Vergebenden, der Administrator ist nicht ausgenommen.

**Berechtigungen sind strikt je Zielobjekt.** `SecurityAccessPolicy.isPermitted` berücksichtigt nur Berechtigungen, deren Ziel **gleich** dem angefragten Ziel ist. Es gibt keine Vererbung von der Wurzel auf Mandanten (Grundlage für Frage 3; bestätigt auch für `Inspector` auf der Wurzel: reicht nicht, um `Inspector` auf einem Mandanten zu vergeben, `S-A`-Ablation `svcR`).

**Mehrere Mandanten, mehrere Manager.** Berechtigungen sind Tripel (Benutzer, Rolle, Mandant) ohne Ausschlüsse. Nachgewiesen: Ein Benutzer kann Manager von Mandant 1 und Prüfer von Mandant 2 sein (`E1/E2`: `userx`), ein Mandant mehrere Manager haben (`Q3e`: `mgra`, `mgrnodel`, `userx`). Doppeltes Vergeben desselben Tripels ist idempotent (Bytecode von `grantPermission`: vorhandenes Tripel ⇒ bestehende Sicht zurück; bestätigt `S-D5`).

### 2.2 Frage 2: Vergabe durch den Manager – Entscheidungslogik der Bibliothek (gilt für A und B)

Entscheidungslogik (Bytecode, im Experiment bestätigt):

1. `grantPermission` ⇒ `guard.require(PERMISSION_GRANT, rootTarget)`: Das Recht muss **auf dem Wurzelobjekt** gehalten werden. Ein Manager ohne Systemrecht scheitert mit `AccessDeniedException` (`B1`, `D18`, `S-M1`), obwohl er Manager seines Mandanten ist.
2. Danach: Autorität für Typ freigegeben, dann `assertNoEscalation(akteur, autorität, ziel, wurzel, …)`: Ist der Akteur Administrator, entfällt die Prüfung; sonst muss er **alle atomaren Rechte** der vergebenen Rolle **auf demselben Zielobjekt** selbst besitzen (`PrivilegeEscalationException`).
3. `revokePermission` analog (`PERMISSION_REVOKE` auf der Wurzel, dieselbe Eskalationsprüfung auf Autorität/Ziel der Berechtigung).

#### Variante A: Manager mit systemweitem Delegationsrecht (Experiment 1)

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

Folgerungen für A:

- Die **Mandantengrenze** hält die Bibliothek ein (Mandant B nicht erreichbar, kein Aufstieg zum Administrator).
- Die **Hierarchie „nur Prüfer, nicht Manager“** hält die Bibliothek bei A **nicht** ein: Wer Rolle R auf dem Mandanten besitzt, besitzt alle Rechte von R und darf R dort weitergeben, sobald er das Systemrecht hat. Das ist strukturell (die Eskalationsprüfung heißt „vergib nur, was du selbst hast“), keine Konfigurationslücke. Gegenentwürfe innerhalb von A (zweite Objekttypen je Mandant, Zusatzrecht-Marker, Gruppen) scheitern am selben Punkt: Der Inhaber einer Rolle erfüllt immer deren Eskalationsprüfung, und die Freigabe je Typ gilt für alle Vergebenden gleich.
- Bei A wird die Hierarchie durch eine **Fachregel der Anwendung** gesichert (Zuschnitt der API: nur Rolle `Inspector`, kein Manager-Endpunkt mit Rolle als Parameter). Das ist als Fachregel zulässig, aber ein reiner Anwendungsschutz: bei einem Fehler in unserer API ist die Bibliothek kein Netz.
- B schließt diese Lücke **in der Bibliothek** (Abschnitt 2.2a).

#### 2.2a Variante B: Dienstbenutzer führt die Vergabe aus (Experiment 2)

**Ablauf je Anfrage „Prüfer zuordnen/entziehen“:**

1. Im Kontext des angemeldeten Managers: `hasPermission(SubjectId(Manager), CHECKIT_CLIENT_MANAGE, Mandant)` ⇒ **die Bibliothek entscheidet**, ob der Handelnde Manager dieses Mandanten ist (eigenes Subjekt, ohne Systemrecht erlaubt, `S-M4`). Bei „nein“: `FORBIDDEN` bzw. 404, **kein** Aufruf des Dienstbenutzers; die Ablehnung wird im Anwendungs-Eintrag vermerkt (siehe c).
2. Nur bei „ja“: im Dienstkontext `grantPermission(Benutzer, Inspector, Mandant)` bzw. `getPermission` + `revokePermission` (die Rolle `Inspector` ist im Command fest verdrahtet; der Dienstbenutzer kann nichts anderes vergeben, siehe a).
3. Zurück in den Kontext des Managers (siehe b), Anwendungs-Eintrag schreiben (siehe c).

Der Schritt „darf dieser Manager dem Dienstbenutzer den Auftrag geben?“ ist eine Fachregel der Anwendung; die Rechteantwort selbst (Manager von M?) kommt aus oopsecurity.

**a) Minimale Rechte des Dienstbenutzers.** Ergebnis: **Rolle „Assignment Service“ mit den vier Systemrechten `PERMISSION_GRANT`, `PERMISSION_REVOKE`, `PERMISSION_READ`, `USER_READ` auf der Wurzel, plus die Rolle `Inspector` auf jedem Mandanten. Der Dienstbenutzer ist kein Administrator, und der Manager bekommt keine Delegationsrolle.**

| Konfiguration des Dienstbenutzers | Ergebnis (jeweils gegen Mandant 1/2, Zielbenutzer `eve`) | ID |
|---|---|---|
| nur `Inspector` auf Mandant 1, **kein** Systemrecht | `grantPermission` ⇒ `AccessDeniedException` (`PERMISSION_GRANT`); `getUsers()` liefert nur das eigene Konto | `svcN` |
| `PERMISSION_GRANT`+`REVOKE` + `Inspector@1` | Vergabe auf Mandant 1 ok, auf Mandant 2 `PrivilegeEscalation`; **`getPermission` (Id für Revoke) ⇒ `AccessDenied` (`PERMISSION_READ` fehlt)**; `getUsersWithAuthority` verweigert; `getUsers` nur eigenes Konto | `svcA` |
| zusätzlich `USER_READ` | `getUsers()` liefert alle, aber `getPermission`/`getUsersWithAuthority` weiter verweigert | `svcB` |
| vier Systemrechte + **`Inspector` nur auf der Wurzel** | Vergabe auf Mandant 1 ⇒ `PrivilegeEscalation` (keine Vererbung von der Wurzel) | `svcR` |
| vier Systemrechte + `Inspector@1` (= Zielmodell) | alles Benötigte funktioniert, nur Mandant 1 | `svc_c1` |
| **Security Administrator** (zum Vergleich) | **Manager auf Mandant 1 vergeben erlaubt**, überall alles | `svcAdm` (`Manager@1` erlaubt) |

Obergrenze des Zielmodells (Dienstbenutzer mit vier Systemrechten, `Inspector@1`, `@2`; Freigabe der Wurzel danach auf Seeder-Standard zurückgesetzt):

| Versuch des Dienstbenutzers | Ergebnis | ID |
|---|---|---|
| Prüfer auf Mandant 1/2 vergeben, Prüfer entziehen | erlaubt | `S-A1`, `S-A2`, `S-A7` |
| **Manager auf Mandant 1 vergeben** | `PrivilegeEscalationException` | `S-A3` |
| **Administratorrolle vergeben** | `PrivilegeEscalationException` | `S-A4` |
| **Manager-Berechtigung eines anderen entziehen** | `PrivilegeEscalationException` | `S-A6` |
| Delegationsrolle auf der Wurzel an Dritte vergeben | `AuthorityNotAllowedForTypeException` (Wurzelfreigabe auf Seeder-Standard) | `S-A5` |
| Prüfer auf einem Mandanten, auf dem er selbst `Inspector` nicht besitzt | `PrivilegeEscalationException` (Fehlerbild „Pflege vergessen“) | `S-A10` |
| Prüfer auf nicht vorhandenem Mandanten | `NotFoundException` | `S-A11` |
| Benutzer/Rollen/Objekte anlegen, Freigaben setzen, Benutzer löschen | `AccessDeniedException` | `S-A9`–`S-A9d`, `S-A13` |
| `getUsers()`, `getUsersWithAuthority(Inspector/Manager, Mandant)`, `hasPermission(fremd, …)` | liefert alle bzw. erlaubt | `S-A8`–`S-A8c`, `S-A12` |

Folgerungen:

- Der Dienstbenutzer muss **Inspector auf jedem Mandanten halten**: das ist die Eskalationsprüfung, nicht verhandelbar. Die Pflege ist klein: **ein** `grantPermission(Dienstbenutzer, Inspector, Mandant)` beim Anlegen des Mandanten (idempotent, `S-D5`); beim Löschen entfällt sie von selbst, weil `unregisterSecuredObject` auch seine Berechtigung auf dem Mandanten entfernt (`S-D1`–`S-D3`, 3 → 2). Selbstheilung: dieselbe idempotente Zusicherung wird bei jeder Manager-Zuordnung durch den Administrator wiederholt (ein Mandant ohne Manager braucht keine Prüfervergabe).
- Der Dienstbenutzer als **Security Administrator** wäre eine Vollmacht (kann Manager, Administratoren, Rollen und Freigaben ändern); das Experiment zeigt es, es kommt **nicht** infrage.
- **Alle vier Systemrechte** sind nötig, sobald Listen und Entziehen gebraucht werden: `USER_READ` (Anmeldename → `UserId`, es gibt keine Suche nach Name außer `getUsers()`), `PERMISSION_READ` (Id der Berechtigung für `revokePermission`, `getUsersWithAuthority`), `PERMISSION_GRANT`/`REVOKE`. Weniger geht nur, wenn die Anwendung Berechtigungs-Ids selbst speichert; das würde eine zweite Datenhaltung neben `sec_permissions` bedeuten und wird nicht empfohlen.
- **Der Dienstbenutzer ist kein Manager**: die Zusammensetzung `Manager ⊇ Inspector` hilft hier, weil er nur den kleineren Teil besitzt und die Bibliothek deshalb die Obergrenze erzwingt.
- Die **Freigabe der Wurzel** (`allowedAuthorities`) muss **nur beim Einrichten** des Dienstbenutzers vorübergehend um die Rolle „Assignment Service“ erweitert werden; danach entspricht sie wieder dem Seeder-Standard `{Security Administrator}`. Damit entfällt die „Zurücksetzen bei jedem Start“-Problematik von Variante A (`S-P2`, `S-U2`) und zugleich die Möglichkeit, die Delegationsrolle weiterzugeben (`S-A5`).

**b) Anmeldung und Kontextwechsel.**

- Der Dienstbenutzer ist ein gewöhnliches Bibliothekskonto, **kein** Administrator. `createUser` setzt das Passwortwechsel-Flag **nicht** (`S-P0`: `false`), ein frisch angelegter Dienstbenutzer kann also sofort arbeiten. **Achtung Rotation:** `updateUser` durch den Administrator setzt das Flag (`S-R1`), danach scheitert jede Aktion mit `PasswordChangeRequiredException` (`S-R2`, `S-R3`); `changeOwnPassword` verlangt ein **anderes** Passwort (`S-R4`) und hebt das Flag auf (`S-R5`, `S-R6`). Rotationsablauf also: Administrator setzt ein zufälliges Zwischenpasswort, der Dienstbenutzer meldet sich damit an und ändert es auf das konfigurierte Geheimnis. (Ob die Anwendung das bei Passwortabweichung selbst heilt, ist Umsetzungsdetail; die Einzelschritte sind verifiziert.)
- **Der Thread-Kontext ist ein `ThreadLocal` je `SecurityAssembly`-Instanz** (Bytecode `InMemorySession`). Daraus folgen zwei saubere Wege:
  1. **Zweite `SecurityAssembly` als Dienstkontext (empfohlen, nur PostgreSQL).** Eine zweite Assembly auf derselben Datenquelle und mit demselben Resolver hat einen **eigenen** Thread-Kontext: auf demselben Thread ist gleichzeitig `sa.currentLogin()` = Manager und `sa2.currentLogin()` = Dienstbenutzer (`S-U4`). Der Kontext des Managers wird **nie angefasst**, es gibt nichts wiederherzustellen; ein vergessenes `unbind` des Dienstkontexts bliebe auf den Dienstadapter beschränkt (kein Nutzerendpunkt benutzt die zweite Assembly). Ein Token, das in der ersten Assembly ausgestellt wurde, gilt auch in der zweiten (`S-U4`). Kosten: Erzeugen der Assembly ca. 0,5 s (`S-U1`, einmal beim Start); der **Seeder läuft erneut** und setzt die Wurzelfreigabe zurück (`S-U2`) – bei B harmlos (Zielzustand), aber die zweite Assembly muss **beim Start eager** erzeugt werden, nie lazy (sonst könnte sie die vorübergehend erweiterte Freigabe während des Einrichtens zurücksetzen). Nur der Dienstadapter (`LibraryServiceSecurity`, `adapters.outbound.security`) kennt sie.
  2. **Token-Wechsel in derselben Assembly** (funktioniert auch in InMemory): `prev = tokens.currentToken()`, `tokens.authenticate(serviceToken)`, Aufruf, `finally tokens.authenticate(prev)`. Verifiziert: Wechsel und Rückkehr (`S-T1`–`S-T3`), Ausnahme im Dienstkontext mit anschließender Wiederherstellung (`S-T4`); ein ungültiges oder abgelaufenes Token **löscht** den Kontext (`S-T5`, `S-T6`: danach anonym, also sicherer Standard). **Risiko:** vergisst eine Stelle die Wiederherstellung, bleibt der Dienstbenutzer auf dem Pool-Thread gebunden, und die nächste Anfrage auf diesem Thread sieht ihn (`S-T8`: „anonyme“ Folgeanfrage sieht `svc`); `PUBLIC`-Routen entbinden nicht (E1-Design). Schutz nur durch Disziplin plus Test.
- **Token des Dienstbenutzers:** einmal anmelden (`login` ≈ 0,6 s je Versuch im Experiment, PBKDF2) und `issueToken(Dauer)` ausstellen, im Prozess halten, bei `authenticate == false` erneut anmelden. Tokens liegen nur als Hash (64 Hex-Zeichen, Spalte `token_hash`) in `sec_cli_sessions`; wer nur die Datenbank liest, kann sich damit nicht als Dienstbenutzer anmelden.
- **Zugangsdaten:** Passwort **nur** aus der Konfiguration/dem Secret (wie `SECURITY_ADMIN_PASSWORD`: `.env`/Docker-Secret, in `.env.example` nur ein offensichtlicher Dummy, nie im Log, nie in Antworten; ≥ 24 zufällige Zeichen, Passwortrichtlinie 8–128). Kein Klartext im Repo; die Anwendung legt den Dienstbenutzer mit diesem Passwort in der Administratorsitzung an (Abschnitt 4.1).
- **Sperre/Anmeldung über HTTP:** Fünf Fehlversuche sperren das Konto, danach scheitert auch das richtige Passwort (`S-R7`, `S-R8`). Ein Angreifer könnte den Dienstbenutzer über `POST /api/auth/login` sperren (Denial of Service der Prüfervergabe). **Gegenmaßnahme (Anwendungsregel):** der Login-Endpunkt lehnt den reservierten Dienstnamen **vor** dem Bibliotheksaufruf mit der üblichen Meldung ab; ebenso darf der Name nicht über die Benutzerverwaltung angelegt, gelöscht oder zurückgesetzt werden (analog `SYSTEM_USER_PROTECTED` für `security_admin`) und erscheint in keiner Benutzerauswahl.

**c) Audit.** Die Bibliothek protokolliert in `sec_audit_events` (InMemory: Systemlogger) nur `occurred_at`, `principal`, `action`, `target`, `outcome`. Bei Vergaben ist `target` das **Wurzelobjekt** (`SecuritySystem#1`), **nicht** Benutzer, Rolle oder Mandant (`S-C2`). Konsequenzen:

- Bei B steht dort der **Dienstbenutzer** als Akteur (`svc PERMISSION_GRANT … ALLOWED`); der Manager erscheint nicht. Ein Manager, der direkt (an der Anwendung vorbei) die Bibliothek aufruft, erscheint als `mgra PERMISSION_GRANT … DENIED` (`S-C2`) – Vorfälle dieser Art bleiben also erkennbar.
- Bei A steht der Manager als Akteur, aber ebenfalls ohne Angabe, **wer** welche Rolle **auf welchem Mandanten** bekam. Die fachliche Nachvollziehbarkeit braucht in **beiden** Varianten einen Anwendungs-Eintrag; B verschlechtert hier nichts Wesentliches, wohl aber verschiebt es die Zuordnung „Akteur“ vom Bibliothekslog in den Anwendungs-Eintrag.
- **Empfehlung:** Tabelle `client_assignment_audit` (Migration: Zeitpunkt, Anmeldename des **Managers**, Aktion `ASSIGN_INSPECTOR`/`REVOKE_INSPECTOR`, Mandanten-Id (intern) und Mandantenname als Schnappschuss, Anmeldename des Zielbenutzers, Ergebnis `SUCCESS`/`DENIED`/`FAILED`) plus strukturierte Logzeile mit demselben Inhalt. Die Zeile entsteht **nach** dem Bibliotheksaufruf im selben Anwendungsfall, auch bei Ablehnung (`DENIED` bei Manager-Prüfung negativ – das ist sicherheitsrelevant). Der Zeitstempel erlaubt die Zuordnung zum Bibliothekseintrag des Dienstbenutzers. Zwei Datenspeicher ⇒ kein gemeinsames Commit; ein Absturz zwischen Bibliotheksaufruf und Eintrag verliert den Anwendungs-Eintrag, nicht den Bibliothekseintrag (akzeptiert; keine verteilte Transaktion).

**d) Benutzerliste für den Manager.** Ja, vollständig über den Dienstbenutzer. Manager ohne Systemrecht sehen über die Bibliothek nur sich selbst (`S-M2`), `getPermissions(fremd)` und `getUsersWithAuthority` sind ihnen verweigert (`S-M3`, `S-M3b`); ihr eigenes Recht und ihre Mandanten lesen sie weiter ohne Zusatzrecht (`S-M4`). Ablauf: Manager-Prüfung (a-Schritt 1), dann im Dienstkontext `getUsers()` (Ausgabe nur `username`, keine Ids, kein Flag) und `getUsersWithAuthority(Manager, Mandant)` / `getUsersWithAuthority(Inspector, Mandant)`. **Filter:** der Dienstbenutzer selbst, `security_admin` und weitere technische Konten werden aus Auswahl und Listen entfernt (der Dienstbenutzer hält `Inspector` und erscheint sonst als „Prüfer“, `S-A8b`). Die Liste „Prüfer (explizit)“ bleibt `getUsersWithAuthority(Inspector) \ getUsersWithAuthority(Manager)` (Vererbung, `D11`/`D11b`).

**e) Schließt B die Lücke „Manager vergibt Manager“?** **Ja, auf Bibliotheksebene.** Der Manager hat kein Vergaberecht mehr (`S-M1`: `PERMISSION_GRANT` fehlt), der Dienstbenutzer kann kein `Manager`, keinen Administrator und keine Delegationsrolle vergeben und keine Manager-Berechtigung entziehen (`S-A3`–`S-A6`). Auch ein Fehler in unserer API kann also keine Manager erzeugen. Ebenso entfällt das Lesen fremder Zuordnungen durch Manager auf Bibliotheksebene (`D13` ⇒ `S-M3` verweigert). **Rest-Angriffsraum:**

| Risiko | Auswirkung | Gegenmaßnahme |
|---|---|---|
| **Zugangsdaten des Dienstbenutzers abgegriffen** (Umgebung, Prozessspeicher, Log) | Der Angreifer kann auf **allen** Mandanten `Inspector` an beliebige Benutzer vergeben/entziehen, alle Benutzer und alle Berechtigungen lesen. Kein Manager, kein Administrator, keine Benutzer-/Rollenpflege. Mit einem eigenen Konto: Prüfzugriff auf alle Mandanten. | Secret nur in Umgebung/Docker-Secret, nie in Log/Antwort/Repo; zufällig und lang; Login über HTTP gesperrt; kein Fernzugang; Rotation (b). Blast-Radius: **alle Mandanten, nur Prüfer-Ebene**. Zum Vergleich A: ein abgegriffenes Managerkonto öffnet **einen** Mandanten voll (Manager vergeben) und liest global. |
| **Verwirrter Stellvertreter:** Anwendungsfehler führt Dienstbenutzer-Aufruf ohne oder mit falscher Manager-Prüfung aus | Die Bibliothek fängt es **nicht** auf der Mandantengrenze ab (der Dienstbenutzer hält `Inspector` überall); mandantenfremde Prüfervergabe wäre möglich. Manager-/Administratorvergabe bleibt unmöglich. | Ein **einziger Eintrittspunkt**: Port-Methode `assignInspector(Mandant, Anmeldename)` im Adapter führt die Manager-Prüfung **und** den Dienstaufruf im selben Methodenrumpf mit demselben Mandanten aus (die Prüfung kann nicht vergessen oder gegen einen anderen Mandanten geführt werden); **kein generischer „run as service“-Callback**, nur die geschlossene Menge {Prüfer vergeben, Prüfer entziehen, Benutzer/Zuordnung listen}; `ArchitectureTest`: nur dieser Adapter benutzt den Dienstkontext; Vertragstest: Nicht-Manager und fremder Mandant ⇒ Ablehnung, **kein** Dienstaufruf (Spion/Zähler). Hinweis: Alle Fachdaten-Endpunkte hängen ohnehin an der Anwendungsprüfung `canManage`/`canInspect` (die Fachdaten liegen in unserer Datenbank, nicht in der Bibliothek). B fügt dieser Klasse von Fehlern keine neue Art hinzu. |
| Zeitfenster Prüfung → Vergabe (Manager wird dazwischen entzogen) | Millisekunden; eine zuletzt gültige Vergabe | akzeptiert |
| Dienstbenutzer vom Administrator gelöscht/umbenannt/Passwort zurückgesetzt, Passwort in Konfiguration abweichend, `Inspector@Mandant` fehlt | Prüferzuordnung fällt **zentral und laut** aus (`PrivilegeEscalation`/`LoginException`/`PasswordChangeRequired`), nicht still | Übersetzung in einen Fehlercode `ASSIGNMENT_SERVICE_UNAVAILABLE` (500/503, ohne Details nach außen, Detail im Log); Schutz des Namens in der Benutzerverwaltung; Zusicherung beim Anlegen/Manager-Zuordnen (a) |
| Administrator macht sich selbst zum Manager | wie A (`R10`), nicht verhinderbar, auditiert | Fachregel der Anwendung (Abschnitt 6) |

### 2.3 Frage 3: Administrator ohne Fachdatenrechte

- Der Administrator trägt die Rolle `Security Administrator` **auf der Wurzel**. `grantPermission` für Rollen auf einem Mandanten funktioniert ohne jedes Recht auf dem Mandanten, weil `assertNoEscalation` für Administratoren entfällt (`A3`: Manager auf Mandant 1 und 2 vergeben).
- Er hat keine Fachrechte: `hasPermission(Administrator, CLIENT_MANAGE, Mandant 1)`, `…(Manager)`, `…(CLIENT_INSPECT)` jeweils `false`; `getPermittedSecuredObjects(Administrator, Manager, Client)` leer (`Q3a–Q3d`).
- Der Administrator kann die Zuordnung lesen (`getUsersWithAuthority`, `getPermittedSecuredObjects(<Benutzer>, …)`, `R8`, `R9`), um Manager anzuzeigen.
- **Grenze:** Er kann sich selbst die Rolle Manager auf einem Mandanten geben (`R10`) und hätte damit Fachdatenzugriff. Die Bibliothek verbietet das nicht; es ist als `PERMISSION_GRANT` des Administrators im Audit sichtbar (ohne Angabe von Benutzer/Mandant, `S-C2`). Die Anwendung **darf es als Fachregel verweigern** („Administrator nicht als eigener Manager“, erlaubt laut AGENTS.md): zuverlässig gegen versehentliche oder UI-getriebene Selbstzuweisung, nicht gegen einen zweiten Administrator oder einen direkten Bibliotheksaufruf (Machtfrage: „wer ist Administrator“).

### 2.4 Frage 4: Benutzerliste und Fachprüfung

**Benutzerliste.** `getUsers()` ist für Nicht-Administratoren auf das eigene Konto gefiltert, ohne Fehler (`B3`, `S-M2`). Mit `USER_READ` auf der Wurzel liefert es alle (`D10`, `S-A8`). Die Anwendung darf nicht an der Bibliothek vorbei in `sec_users` lesen (Architekturregel). Bei **Variante A** brauchen alle Manager `USER_READ` und `PERMISSION_READ` (Teil der Delegationsrolle); bei **Variante B** liefert der Dienstbenutzer die Liste (2.2a d), Manager brauchen kein Systemrecht. Die Anwendung gibt dem Frontend nur `username` aus (kein `passwordChangeRequired`, keine Ids). Mit `getUsersWithAuthority(Rolle, Mandant)` (braucht `PERMISSION_READ` auf der Wurzel) entsteht die Zuordnungsliste. **Beachten:** Das Ergebnis enthält auch Benutzer, die die Rolle nur **geerbt** haben (Manager erscheinen in der Prüferliste, `D11` gegen `D11b`). Die Anwendung bildet „Manager“ und „Prüfer (explizit)“ als `getUsersWithAuthority(Manager)` und `getUsersWithAuthority(Inspector) \ Manager`.

**Fachprüfung (jeder Benutzer, kein Zusatzrecht).** `hasPermission(SubjectId.of(eigeneUserId), AuthorityId, SecuredObjectId)` ist für das eigene Subjekt ohne Systemrecht erlaubt (`B5`, `E1`, `S-M4`), für fremde Subjekte nicht (`E3`: `AccessDeniedException`). Anonym: `NotAuthenticatedException` (`E4`). `getPermittedSecuredObjects(eigeneId, Recht, Client.class)` liefert „meine Mandanten“ (`E2`: `userx`: Prüfen auf 1 und 2, Verwalten nur auf 1). Es empfiehlt sich, **atomare Rechte** statt Rollen zu prüfen (Rollen und Recht lieferten gleiche Ergebnisse, `E1`); Rollen bleiben dann frei erweiterbar.

Ausdruck der Fragen aus `strategy.md` 4.3:

| Fachfrage | Aufruf (Kontext: eigene Sitzung des Benutzers) |
|---|---|
| darf X auf Mandant M Schema pflegen? | `hasPermission(X, CHECKIT_CLIENT_MANAGE, M)` |
| darf X auf Mandant M prüfen? | `hasPermission(X, CHECKIT_CLIENT_INSPECT, M)` (auch wahr für Manager) |
| welche Mandanten sieht X? | `getPermittedSecuredObjects(X, CHECKIT_CLIENT_INSPECT, Client.class)` |
| Manager von M (Administrator) | `getUsersWithAuthority(Manager, M)` |
| darf Manager X dem Dienst den Auftrag „Prüfer auf M zuordnen“ geben? (B) | `hasPermission(X, CHECKIT_CLIENT_MANAGE, M)` im Kontext von X |

**Ids sind nicht lesbar.** `getRoles()`/`getRights()`/`getAllowedAuthorities()` sind für normale Benutzer leer bzw. `AccessDeniedException` (`E5`, `E5c`). `AuthorityId` (Typ, numerischer Wert) ist aber für jede Fachprüfung nötig. Die Anwendung **legt die Ids beim Anlegen persistent ab** (siehe 3.3), nicht in einem Prozess-Cache, den ein Benutzer ohne Leserecht nicht füllen könnte.

### 2.5 Frage 5: Löschen und Referenzintegrität

| Vorgang | Wirkung (InMemory und PostgreSQL gleich) | ID |
|---|---|---|
| `deleteUser(U)` (Administrator) | alle Berechtigungen von U (auch Delegation) verschwinden aus `sec_permissions`; U in keiner Zuordnungsliste mehr | `F1` |
| `unregisterSecuredObject(M)` (Administrator) | alle Berechtigungen auf M verschwinden (auch die `Inspector`-Berechtigung des Dienstbenutzers); Manager sehen M nicht mehr | `F3`, `F3b`, `S-D3` |
| `unregisterSecuredObject(M)` **nachdem** die Mandantenzeile gelöscht wurde | `NotFoundException`; die Berechtigungen auf M bleiben als Waisen | `F3c` |
| Mandantenzeile gelöscht, nie deregistriert | `getPermittedSecuredObjects` lässt M aus (Resolver findet nichts), `hasPermission` meldet aber weiter `true` | `F3e`, `F3f` |
| `deleteRole(R)` bei bestehenden Berechtigungen | wird **ohne Fehler** angenommen (Soft Delete), die Rolle verschwindet aus Inhalten anderer Rollen (`Manager` verlor `Inspector`) und die Berechtigungen werden wirkungslos | `F4` |

Es gibt keine Fremdschlüssel zwischen `sec_permissions.target_id/target_type` und Anwendungstabellen (Spalten `id, subject_*, authority_*, target_id, target_type`). Die Referenzintegrität auf Mandantenseite stellt die Anwendung über **Reihenfolge** her:

- **Mandant löschen:** Referenzintegrität der Fachdaten prüfen (`DeleteReferenceIntegrityException`, Anwendungsregel) → `unregisterSecuredObject` **zuerst** → Mandantenzeile löschen. Scheitert das Löschen der Zeile nach dem Deregistrieren, existiert der Mandant ohne Zuordnungen (der Administrator registriert und weist neu zu); der umgekehrte Fall (Waisen, nicht mehr löschbar) ist schlimmer. Ids sind `bigserial` und werden nie wiederverwendet, daher kann eine Waise keinen neuen Mandanten „erben“. Bei B ist keine Dienstbenutzer-Aufräumarbeit nötig.
- **Mandant anlegen:** Zeile in der eigenen Datenbank festschreiben → `registerSecuredObject` (der Resolver sieht die Zeile über eine zweite Verbindung) → **bei B** `grantPermission(Dienstbenutzer, Inspector, Mandant)` (`S-D4`); bei Fehler eines Schritts die Zeile löschen bzw. deregistrieren (Kompensation).
- **Rollen:** nie löschen oder umbenennen. Systemrollen sind geschützt, eigene nicht.
- **Benutzer löschen:** keine Zusatzarbeit (außer: der Dienstbenutzer ist über die Benutzerverwaltung nicht löschbar, 2.2a b).

## 3. Empfohlenes Modell (Variante B; Abweichungen für A markiert)

### 3.1 Namen (Code Englisch, Glossar aus `strategy.md`)

| Art | Name | Inhalt / Bedeutung |
|---|---|---|
| Gesichertes Objekt | `Client` (Mandant), Typ-ID = Klassenname der Adapter-Klasse `ClientSecuredObject` | `getId()` = interne Mandanten-Id (nie in der UI) |
| Recht | `CHECKIT_CLIENT_INSPECT` | Prüfung durchführen (später ggf. feiner) |
| Recht | `CHECKIT_CLIENT_MANAGE` | Fachdaten des Mandanten pflegen, auswerten |
| Rolle | `CheckIt Inspector` (Prüfer) | `{CHECKIT_CLIENT_INSPECT}` |
| Rolle | `CheckIt Manager` (Manager) | `{CHECKIT_CLIENT_MANAGE, Rolle CheckIt Inspector}` (Rolle aus Rolle) |
| **B:** Rolle | `CheckIt Assignment Service` | `{SECURITY_PERMISSION_GRANT, SECURITY_PERMISSION_REVOKE, SECURITY_PERMISSION_READ, SECURITY_USER_READ}` – Systemrecht auf der **Wurzel**, **nur** für den Dienstbenutzer |
| **B:** Benutzer | Dienstbenutzer (z. B. `checkit_service`, reservierter Name, Passwort aus Konfiguration) | Rolle `Assignment Service` auf der Wurzel; `CheckIt Inspector` auf **jedem** Mandanten; kein Administrator, keine Manager-Rolle |
| **A:** Rolle | `CheckIt Client Delegation` | dieselben vier Systemrechte, wird **jedem Manager** auf der Wurzel vergeben |
| Freigabe `Client` | `setAllowedAuthorities(Client-Typ, {Manager, Inspector})` | |
| Freigabe Wurzel | **B:** Seeder-Standard `{Security Administrator}`; nur beim Einrichten des Dienstbenutzers vorübergehend `+ Assignment Service`. **A:** `{Security Administrator, Client Delegation}`, nach jedem Start neu zu setzen (4.2) | |

Die genauen Systemrecht-Namen sind `SecurityAction.<NAME>.rightName()`; im Spike waren das `SECURITY_PERMISSION_GRANT`, `…_REVOKE`, `…_READ`, `SECURITY_USER_READ`. `AUTHORITY_READ` wird **nicht** vergeben (die Ids stehen in der Anwendungstabelle).

### 3.2 Wer ruft was auf (Variante B; jeweils im genannten Kontext)

| Handelnder | Anwendungsfall | Bibliotheksaufrufe |
|---|---|---|
| Administrator | Mandant anlegen | (1) Zeile `client` schreiben; (2) `ensureAuthorities()` (idempotent, 4.1); (3) `registerSecuredObject(ClientSecuredObject)`; (4) `grantPermission(Dienstbenutzer, Inspector, Mandant)` |
| Administrator | Manager einem Mandanten zuordnen | `ensureAuthorities()`; Zusicherung `Inspector@Mandant` für den Dienstbenutzer (idempotent, Selbstheilung); `grantPermission(User, Manager, Client)`; **keine** Delegationsrolle |
| Administrator | Manager entziehen | `revokePermission(Manager@Client)`; **keine** Zusatzpflege |
| Administrator | Mandant löschen | Fachdatenprüfung; `unregisterSecuredObject(Client)`; Zeile löschen |
| Administrator | Benutzer löschen | `deleteUser` (E1); der Dienstbenutzer ist ausgenommen |
| Manager | Prüfer-Auswahlliste, Zuordnungslisten | Manager-Prüfung `hasPermission(self, MANAGE, Client)` im Kontext des Managers; dann **im Dienstkontext** `getUsers()` (nur Anmeldename, technische Konten gefiltert) und `getUsersWithAuthority(Manager/Inspector, Client)` |
| Manager | Prüfer zuordnen / entziehen | Manager-Prüfung wie oben; dann im Dienstkontext `grantPermission(User, Inspector, Client)` bzw. `getPermission` + `revokePermission(id)`; **nie** eine andere Rolle; danach Anwendungs-Eintrag (`client_assignment_audit`) |
| Manager, Prüfer | Fachendpunkt | `hasPermission(self, CHECKIT_CLIENT_MANAGE bzw. _INSPECT, Client)`; Liste: `getPermittedSecuredObjects(self, …, Client.class)` |

Variante A unterscheidet sich nur in den Zeilen Manager zuordnen/entziehen (Delegationsrolle auf der Wurzel pflegen: bei der ersten Manager-Zuordnung vergeben, beim letzten Entzug zurücknehmen, Wurzelfreigabe jedes Mal neu setzen) und Manager-Aktionen (im eigenen Kontext).

Empfehlung für den Code: ein Port `ClientAccessPort` im Wurzelpackage (Adapter `LibraryClientAccess` in `adapters.outbound.security`, einziger Ort mit `de.oopexpert.security.*`), Methoden wie `assignManager`, `revokeManager`, `assignInspector`, `revokeInspector`, `listManagers`, `listInspectors`, `listAssignableUsers`, `canManage(clientKey)`, `canInspect(clientKey)`, `myClients()`. **Bei B** halten `assignInspector`, `revokeInspector`, `listInspectors`, `listAssignableUsers` die Manager-Prüfung und den Dienstkontext im selben Methodenrumpf; Dienstkontext (zweite Assembly samt Token-Verwaltung) in einer eigenen Klasse `LibraryServiceSecurity` (nur dem Adapter zugänglich, paketprivat). Controller prüfen am Anfang jeder Fachroute `canManage`/`canInspect` (Reihenfolge wie in E1: angemeldet → Passwortwechsel → Recht → Validierung → Fachprüfung). Fremde Mandanten sehen für Nicht-Berechtigte aus wie „nicht vorhanden“ (404), um die Existenz nicht zu verraten (Entscheidung zur UI/API-Konvention beim Story-Schnitt).

### 3.3 Anwendungsseitige Daten (neue Flyway-Migrationen, nie `sec_*` anfassen)

- Tabelle `client` (`id bigserial`, Name eindeutig, Änderungsstempel). Der Resolver liest daraus.
- Tabelle `security_authority_ref` (**Name nicht mit `sec_`/`security_` beginnen**, siehe Architektur 3.5, z. B. `authority_ref`): `symbolic_name` (z. B. `INSPECTOR`), `authority_type`, `authority_id`. Wird von `ensureAuthorities()` gefüllt und von allen Fachprüfungen gelesen; im Prozess zwischenspeicherbar, aber **persistiert**.
- **Bei B (empfohlen):** Tabelle `client_assignment_audit` (2.2a c).

## 4. Grenzen von `security:1.0.0` und Gegenmaßnahmen

### 4.1 Bootstrap ohne Administratorsitzung ist nicht möglich

Rollen, Rechte und Freigaben anzulegen verlangt `ROLE_CREATE`/`RIGHT_CREATE`/`ALLOWED_AUTHORITIES_SET` (Administrator). Die Anwendung kann beim Start nicht als `security_admin` anmelden, weil dessen Initialpasswort sofort geändert werden muss und jede Aktion bei ausstehendem Wechsel mit `PasswordChangeRequiredException` abgelehnt wird (E1-Design). **Gegenmaßnahme:** `ensureAuthorities()` ist idempotent und läuft **in der Sitzung des Administrators** bei der ersten Mandanten- bzw. Manager-Aktion (davor gibt es nichts zu prüfen). Parallele Erstaufrufe: Eine Instanz, kurzer Prozess-Lock in der Anwendung; doppelter Name wird als bereits vorhanden behandelt.

**Bei B zusätzlich** (ebenfalls in der Administratorsitzung, idempotent, in dieser Reihenfolge): Rechte/Rollen anlegen (inkl. `Assignment Service`); Wurzelfreigabe um die Rolle erweitern; Dienstbenutzer mit dem konfigurierten Passwort anlegen (`createUser` setzt das Wechsel-Flag nicht, `S-P0`; sonst Workaround `updateUser` bzw. `changeOwnPassword` wie in 2.2a b); Rolle auf der Wurzel und `Inspector` auf allen vorhandenen Mandanten vergeben; **Wurzelfreigabe wieder auf den vorherigen Stand setzen** (sicher gegen Teilausfall: bei Abbruch dazwischen bleibt die Freigabe nur bis zum nächsten Start erweitert, dann setzt der Seeder sie zurück). Existiert der Dienstbenutzer bereits, aber die Anmeldung mit dem konfigurierten Passwort scheitert, meldet die Anwendung das als Betriebsfehler mit Hinweis auf die Rotation (2.2a b).

### 4.2 `SecuritySeeder` setzt die Freigabe der Wurzel bei jedem Start zurück

Nach Neustart steht `allowedAuthorities(Wurzel)` wieder auf `{Security Administrator}`; bestehende Berechtigungen bleiben bestehen und wirken weiter (`R1`, `R4`), aber **neue** Zuordnungen von Rollen auf der Wurzel scheitern (`R6`: `AuthorityNotAllowedForTypeException`) bis die Freigabe erneut gesetzt ist (`R7`). Die Freigabe für `Client` blieb erhalten (`R5`). **Variante A** muss die Freigabe deshalb bei jeder Manager-Zuordnung neu setzen. **Variante B** braucht sie nur beim Einrichten des Dienstbenutzers und gewinnt den Seeder-Standard als Zielzustand (`S-P2`, `S-A5`); jede **zweite Assembly** (B, empfohlener Weg) löst den Seeder erneut aus (`S-U2`) und muss deshalb beim Start erzeugt werden, nicht während des Einrichtens.

### 4.3 Rest-Angriffsraum der Varianten (Preis der Manager-Vergabe)

**A – systemweite Delegation:** Wer `Client Delegation` hat, kann **auf Bibliotheksebene**: alle Benutzer lesen, **Zuordnungen anderer Mandanten und Benutzer lesen** (`D13`), Delegation und (im eigenen Mandanten) Manager weiter vergeben (`D5`, `D6`). Nicht möglich: andere Mandanten verändern, Administrator werden, Benutzer/Rollen/Objekte anlegen. Die Bibliothek bildet damit ein Netz für die Mandantengrenze, nicht für die Hierarchie Manager → Prüfer. Ein kompromittiertes Managerkonto öffnet seinen Mandanten vollständig und liest global; die Auswirkung ist auf **einen** Mandanten (plus Leserechte) begrenzt. Verringerung ohne Bibliotheksänderung ist nicht möglich: `PERMISSION_GRANT/READ` gibt es nur auf der Wurzel.

**B – Dienstbenutzer:** Die Bibliothek bildet ein Netz für die Hierarchie (kein Manager/Administrator/Delegation durch Anwendungsfehler oder Dienstbenutzer-Kompromittierung) und entzieht Managern jedes Systemrecht und jedes Lesen fremder Zuordnungen. Die Mandantengrenze **der Prüfervergabe** hängt dagegen an der Anwendungsprüfung vor dem Dienstaufruf (verwirrter Stellvertreter); der Dienstbenutzer ist ein einzelnes Hochwertkonto mit Prüfer-Reichweite auf allen Mandanten. Tabelle der Risiken und Gegenmaßnahmen: 2.2a e. Härtungsoption **B2** (je Mandant ein eigener Dienstbenutzer mit `Inspector` nur auf diesem Mandanten) stellt die Mandantengrenze der Bibliothek wieder her (Experiment `svc_c1`: Mandant 1 ok, Mandant 2 und Manager `PrivilegeEscalation`), kostet aber Benutzer-Lebenszyklus je Mandant (anlegen/löschen), abgeleitete Passwörter und mehr technische Konten in Filtern; nicht empfohlen, solange kein Mandanten-Isolationsanspruch über die Fachdatenprüfung hinaus besteht.

In beiden Fällen gilt: Benutzer erreichen die Bibliothek nur über unsere HTTP-API; die Auswirkung entsteht nur bei Fehlern in unserer Anwendung bzw. Kompromittierung. Beide müssen durch Tests abgesichert werden (4.4).

### 4.4 Pflichttests (Vertragstests auf Bibliotheksebene, InMemory **und** PostgreSQL)

Die Annahmen dieses Spikes dürfen nicht nur Prosa sein. Ein `LibraryClientAccessContractTest` pinnt (gemeinsam): Rolle-aus-Rolle (`E1`), Administrator ohne Fachrecht (`Q3`), Löschen/Deregistrieren entfernt Berechtigungen (`F1`, `F3`), Manager ohne Systemrecht scheitert (`D18`, `S-M1`), Normalbenutzer lesen keine Rollen-Ids (`E5`), Audit zeigt bei Vergaben keinen Benutzer/Mandanten (`S-C2`, damit der Anwendungs-Eintrag nicht „aus Versehen überflüssig“ wird). Dazu je Variante:

- **B (empfohlen):** Vertragstest **Dienstbenutzer**: Obergrenze (`S-A3` Manager, `S-A4` Administrator, `S-A5` Delegationsrolle, `S-A6` Manager entziehen verweigert; `S-A1`/`S-A7` Prüfer vergeben/entziehen erlaubt), Mandant ohne `Inspector` des Dienstbenutzers ⇒ `PrivilegeEscalation` (`S-A10`), Löschen eines Mandanten entfernt seine Berechtigung (`S-D3`), Wurzelfreigabe nach dem Einrichten wieder Seeder-Standard (`S-P2`), Manager ohne Systemrecht sieht nur sich selbst (`S-M2`, `S-M3`); Kontexttest: Manager- und Dienstkontext gleichzeitig auf einem Thread getrennt (`S-U4`, nur PostgreSQL), `unbind` beider (`S-U6`). **Anwendungstests:** Nicht-Manager und fremder Mandant ⇒ abgelehnt, **kein** Dienstaufruf (Fake-Port zählt Aufrufe); Dienstname im Login-Endpunkt abgelehnt, ohne Bibliotheksaufruf; Dienstbenutzer nicht in Auswahl/Listen und nicht über die Benutzerverwaltung änderbar; Anwendungs-Eintrag bei Erfolg **und** Ablehnung; `ArchitectureTest`: nur der Adapter benutzt den Dienstkontext. Bei Token-Wechsel-Alternative zusätzlich: Wiederherstellung auch bei Ausnahme (`S-T4`) und Leck-Test (`S-T8` darf in Produktivcode nicht auftreten; Test auf `SecurityContextIsolationIT`-Niveau).
- **A:** Eskalation gegen fremden Mandanten (`D3`, `D14`), kein Administratoraufstieg (`D7`), Wurzelfreigabe nach Neustart (`R6`/`R7`); **Anwendungstest**: „Manager-Endpunkt kann keine Manager-Berechtigung erzeugen/entziehen“ (Gegenstück zu `D5`/`D16`).

### 4.5 Weitere Grenzen

- **Resolver während Schreibzugriffen:** `grantPermission` und `unregisterSecuredObject` rufen den Resolver **innerhalb** der Bibliothekstransaktion auf; dann hält die Bibliothek bereits eine Verbindung (`POOL`: `openConnections=1`). Lesezugriffe halten keine (`POOL`: 0). Verwendet der Resolver denselben Pool, kann bei 16 Jetty-Threads und Pool 10 eine **Pool-Erschöpfung mit Deadlock** entstehen (alle Verbindungen gehalten, jeder wartet auf eine zweite). **Gegenmaßnahme:** der Resolver nutzt einen **eigenen kleinen Pool** (z. B. 2 Verbindungen, `SELECT 1 FROM client WHERE id = ?`, nie verschachtelt). Das ergänzt die Regel „Anwendungscode hält nie eine Verbindung, während er `SecurityUseCase` aufruft“ in der Architektur (3.5). Bei einer zweiten Assembly (B) teilen sich beide Assemblies denselben Resolver und dieselben Poolregeln; es entsteht keine zusätzliche Verbindungsart.
- **Resolver-Last:** `getPermittedSecuredObjects` ruft den Resolver mehrfach auf (im Spike 6 Aufrufe für denselben Mandanten bei wenigen Berechtigungszeilen; vermutlich je Berechtigungszeile, nicht weiter untersucht). Der Resolver muss billig sein; Ergebnis je Aufruf cachen, falls nötig. Vor E6 messen (Risiko R10 in `architecture.md`: je Aufruf wird der ganze `sec_*`-Graph geladen).
- **Fehlerklassen unterscheiden sich je Adapter** (fehlendes Geschäftsobjekt: InMemory `NotFoundException`, PostgreSQL `IllegalArgumentException`). `SecurityExceptionTranslator` muss beide in `CLIENT_NOT_FOUND` übersetzen; Vertragstest gegen beide Adapter.
- **Stille Filter:** Fehlendes Leserecht erzeugt leere Listen statt Fehler (`getUsers`, `getRoles`, `getRights`; Dienstbenutzer ohne `USER_READ` sähe nur sich selbst, `svcN`/`svcA`). Fehlkonfigurationen zeigen sich so als „leere Benutzerliste“; bei B als „nur der Dienstbenutzer“ und gehört in den Fehlercode `ASSIGNMENT_SERVICE_UNAVAILABLE` (Liste mit weniger als dem Dienstbenutzer plus `security_admin` ist unplausibel). Eigene Anwendungsfehlercodes (`FORBIDDEN`) kommen aus der Prüfung `canManage`, nicht aus leeren Listen.
- **Stale Rechte bei gelöschter Mandantenzeile:** `hasPermission` meldet `true`, auch wenn die Zeile fehlt (`F3f`). Fachrouten laden den Mandanten ohnehin zuerst über die eigene Tabelle; „Mandant nicht gefunden“ hat Vorrang.
- **`deleteRole`:** schweigend wirksam (`F4`). Die Anwendung bietet es nicht an; eine Rollen-Verwaltungsoberfläche ist nicht vorgesehen.
- **Passwortwechsel-Zwang** gilt auch für Manager (`PasswordChangeRequiredException`), wie in E1; für den Dienstbenutzer nur nach `updateUser` durch den Administrator (2.2a b).

## 5. Variantenvergleich, Empfehlung und weitere Alternativen

### 5.1 Vergleich A (Delegation für Manager) und B (Dienstbenutzer)

| Kriterium | A: `Client Delegation` für jeden Manager | B: Dienstbenutzer führt aus |
|---|---|---|
| **Sicherheit: Mandantengrenze der Prüfervergabe** | **Bibliothek erzwingt** (`D3`, `D14`) | Anwendung erzwingt (Manager-Prüfung per `hasPermission`, ein Eintrittspunkt); Bibliothek kein Netz, Dienstbenutzer hält `Inspector` überall |
| **Sicherheit: Hierarchie „Manager macht keine Manager“** | Anwendung erzwingt (API-Zuschnitt); Bibliothek erlaubt `D5`, `D6`, `D16`, `D19` | **Bibliothek erzwingt** (`S-A3`–`S-A6`), Manager hat gar kein Vergaberecht |
| Leserechte der Manager auf Bibliotheksebene | `USER_READ`, `PERMISSION_READ` global; fremde Zuordnungen lesbar (`D13`) | keine (`S-M2`, `S-M3`) |
| Blast-Radius bei kompromittiertem Konto | ein Managerkonto: ein Mandant voll + globale Leserechte | Dienstbenutzer: alle Mandanten, aber nur Prüfer-Ebene + globale Leserechte; kein Manager/Administrator |
| Verwirrter Stellvertreter (Anwendungsfehler) | begrenzt auf den Mandanten des Managers (Bibliothek) | mandantenübergreifende Prüfervergabe möglich; Hierarchie bleibt unmöglich |
| Komplexität Laufzeit | gering: alles im Kontext des Managers, kein Kontextwechsel | höher: Dienstkonto, Secret, Token, zweite Assembly (oder Token-Wechsel mit Leckrisiko), Dienstadapter |
| Komplexität Pflege | Delegationsrolle je Manager zählen/vergeben/entziehen (`getPermittedSecuredObjects`), Wurzelfreigabe nach jedem Start neu setzen | **ein** `grantPermission(Dienst, Inspector, Mandant)` beim Anlegen/Manager-Zuordnen; Dienstkonto einmalig einrichten; Löschen automatisch (`S-D3`); Wurzelfreigabe nur beim Einrichten |
| Auditierbarkeit (Bibliothek) | Akteur = Manager, aber ohne Benutzer/Rolle/Mandant (`S-C2`) | Akteur = Dienstbenutzer, ohne Details; Manager-Missbrauchsversuche an der Anwendung vorbei als `mgra … DENIED` sichtbar |
| Auditierbarkeit (Anwendung) | Eintrag empfohlen | **Eintrag zwingend** (nur dort steht der Manager) |
| Fehlerbilder | still: fehlende Delegation ⇒ „leere Benutzerliste“ je Manager; veraltete Wurzelfreigabe ⇒ Vergabe scheitert erst bei neuem Manager | zentral und laut: Dienstkonto gelöscht/Passwort/`Inspector@Mandant` fehlt ⇒ alle Zuordnungen scheitern mit `ASSIGNMENT_SERVICE_UNAVAILABLE`; Sperre des Dienstkontos über Login (durch Anwendungsregel blockiert) |
| Betrieb/Secrets | keines zusätzlich | ein weiteres Secret (Passwort), Rotation mit Wechselzwang-Umweg |
| Testbarkeit | Vertragstests InMemory und PostgreSQL; Anwendungstest „keine Manager-Vergabe“ | Port-Fake für Anwendungstests (einfach); Vertragstests InMemory und PostgreSQL, zweite Assembly nur PostgreSQL (Testcontainers wie bisher); zusätzliche Tests für Login-Sperre, Filter, Schutz des Dienstnamens |
| Passung zu AGENTS.md | passt (finale Prüfung in oopsecurity; API-Zuschnitt = Fachregel) | passt (Manager-Prüfung und Vergabe in oopsecurity; Dienstbenutzer ausdrücklich erlaubt); kein zweites Rechtesystem, keine eigene Rechte-Datenhaltung (Anwendungs-Audit ist Protokoll, keine Rechte) |
| Nutzer-/Datenschutz | alle Manager sehen auf Bibliotheksebene alle Benutzer und fremde Zuordnungen | nur das Dienstkonto; Manager sehen nur die Auswahl (Anmeldenamen) über die Anwendung |

### 5.2 Empfehlung

**Variante B (Dienstbenutzer), mit einem einzigen Eintrittspunkt im Adapter und einem Anwendungs-Eintrag je Vergabe.** Begründung:

1. Sie macht das **fachlich Gewollte** zum Netz der Bibliothek: die Kette Administrator → Manager → Prüfer (O10) wird nicht nur durch unseren API-Zuschnitt, sondern von `PrivilegeEscalationException` gehalten; Manager erhalten **kein einziges Systemrecht** und lesen nichts Fremdes.
2. Die **Mandantengrenze** bleibt app-seitig, aber **sie ist es bei jedem Fachdaten-Endpunkt ohnehin** (die Fachdaten liegen in unserer Datenbank, `canManage`/`canInspect` sind die einzige Barriere); B fügt keine neue Fehlerklasse hinzu, wenn Prüfung und Dienstaufruf im selben Methodenrumpf sitzen und getestet sind.
3. **Wartung** ist kleiner als bei A (kein Zählen von Managermandaten, kein Neusetzen der Wurzelfreigabe nach jedem Start, Löschen von selbst).
4. Die Nachteile sind **bekannt und eingrenzbar**: ein Hochwertkonto (Secret, Login nach außen gesperrt, nur Prüfer-Ebene), mehr Betriebsaufwand (Rotation), zweiter Bibliothekskontext (zweite Assembly, eager beim Start).

A bleibt die zulässige, einfachere Rückfalllösung, wenn der Auftraggeber **kein weiteres Secret** wünscht oder die **Mandantengrenze der Vergabe in der Bibliothek** höher gewichtet als die Hierarchie; dann ist der Preis ein anwendungsgeschütztes „Manager macht keine Manager“ und globale Leserechte der Manager. B2 (Dienstbenutzer je Mandant) stellt beides her, ist aber teurer und nicht empfohlen.

### 5.3 Weitere Alternativen

| Alternative | Wirkung | Bewertung |
|---|---|---|
| Prüfer-Zuordnung nur durch den Administrator (O10 ändern) | Kein Manager-Systemrecht, kein Lesen fremder Zuordnungen, keine Manager-Selbstweitergabe; Administrator bekäme aber Wissen über Prüfer je Mandant | verfehlt die Hierarchie; nicht nötig |
| Bibliothekserweiterung (Vergeben je Zielobjekt prüfen, „vergibbare Autoritäten“ je Rolle) | Sauberste Lösung, Manager bräuchte kein Systemrecht und keinen Dienstbenutzer | neue Bibliotheksversion nur auf ausdrückliche Anweisung (AGENTS.md); eine Erweiterung wäre klein (`require(PERMISSION_GRANT, Ziel)` statt `rootTarget`, zusätzlich eine Obergrenze je Rolle); langfristig vorzuziehen, B ließe sich dann hinter dem unveränderten Port ersetzen |
| Zuordnung in eigener Anwendungstabelle (Rollen je Mandant selbst speichern) | volle Kontrolle | verworfen: zweite Rechte-Datenhaltung neben oopsecurity (Projektregel) |
| Dienstbenutzer als Security Administrator | keine Pflege je Mandant (umgeht die Eskalationsprüfung) | verworfen: Vollmacht (Manager, Administratoren, Rollen, Freigaben vergebbar, `svcAdm`); Auswirkung eines Fehlers oder Kontoverlusts nicht vertretbar |
| Dienstbenutzer ohne `Inspector` auf Mandanten | – | funktioniert nicht (`PrivilegeEscalation`, Ablation `svcA`/`svcR`) |

## 6. Entscheidungen, die der Auftraggeber treffen soll

1. **Variante A oder B für die Prüfervergabe durch Manager?** *Empfehlung: B* (Abschnitt 5.2). Folge bei B: ein technischer Dienstbenutzer mit Secret; Manager ohne Systemrecht; „Manager macht keine Manager“ von der Bibliothek erzwungen; Mandantengrenze der Vergabe an der Anwendungsprüfung (ein Eintrittspunkt, getestet). Folge bei A: systemweites Delegationsrecht je Manager, Hierarchie nur durch API-Zuschnitt, Leserechte auf fremde Zuordnungen auf Bibliotheksebene.
2. **Technisches Konto (nur bei B):** (a) Name festlegen bzw. dem Architekten überlassen (Vorschlag `checkit_service`, reserviert); (b) Konto in der Benutzerverwaltung **ausblenden** und gegen Löschen/Zurücksetzen/Login schützen (Empfehlung) oder als „Systemkonto“ sichtbar, aber geschützt (analog `security_admin`; Product Owner entscheidet über die Darstellung in E1-Benutzerliste/-Detail); (c) Rotation des Passworts als Betriebsablauf (Runbook) oder Selbstheilung beim Start des Administrators. *Empfehlung: ausblenden und schützen, Rotation als Runbook mit späterer Automatisierung.*
3. **Vergabe-Protokoll in der Anwendung** (`client_assignment_audit`: Manager, Ziel, Mandant, Ergebnis, auch Ablehnungen): *Empfehlung: ja, in beiden Varianten; bei B zwingend*, weil das Bibliotheksaudit den Manager nicht nennt. Aufbewahrungsdauer und Einsicht (nur Administrator? nur Lesen im Datenbestand?) offen für den Product Owner.
4. **Administrator kann sich selbst zum Manager machen** (nicht auf Bibliotheksebene verhinderbar; im Audit nur als `PERMISSION_GRANT` des Administrators sichtbar). Soll die Anwendung die Selbstzuweisung als **Fachregel** verbieten („Administrator nicht als eigener Manager“), im Wissen, dass ein zweiter Administrator oder ein direkter Bibliotheksaufruf das umgehen könnte? *Empfehlung: ja, als Anwendungsregel (erlaubt, AGENTS.md) und dokumentieren.*
5. **Seed-Administrator und Dienstbenutzer in der Prüfer-Auswahl des Managers**: `getUsers()` liefert auch `security_admin` und den Dienstbenutzer. Ausblenden? *Empfehlung: ausblenden (technische Konten); Product Owner entscheidet.*
6. **Manager, der zugleich explizit Prüfer ist:** Die Anwendung verweigert die explizite Prüferzuordnung für Benutzer, die bereits (über Manager) Prüfrecht haben; ein später zum Manager Gemachter behält eine ggf. vorhandene Prüferzeile unsichtbar. *Empfehlung: Product Owner formuliert eine Akzeptanzregel (z. B. „bereits Prüfer“); technisch nur Randfall.*
7. **Härtung später möglich, nicht jetzt zu entscheiden:** B2 (Dienstbenutzer je Mandant) oder Bibliothekserweiterung, falls ein Mandanten-Isolationsanspruch der Vergabe in der Bibliothek entsteht. Der Port bleibt gleich.

## 7. Folgen für die Planung (Hinweise, keine Story-Umschreibung)

- **Zuschnitt E2/E6:** Mandant anlegen, Manager zuordnen/entziehen, Mandant löschen (mit Referenzintegrität) und die Fachprüfung `canManage` gehören zu E2 (Fachendpunkte brauchen sie); **Prüfer-Zuordnung durch den Manager** kann in E2 oder E6 liegen. Bei B kommt vorher das Einrichten des Dienstbenutzers (4.1) und `client_assignment_audit` als Vorbedingung; es braucht keine neue Bibliotheksfähigkeit.
- **Technische Arbeitspakete** (Reihenfolge, je klein genug für einen Agentenlauf):
  1. Migration `client` + `authority_ref` (+ `client_assignment_audit`); Port `ClientRepositoryPort` + Resolver-Pool im Persistence-Adapter.
  2. `LibraryClientAccess` + `ClientSecuredObject` + `SecurityExceptionTranslator`-Erweiterung in `adapters.outbound.security`; **Vertragstests (4.4)** gegen InMemory und PostgreSQL. **Bei B:** `LibraryServiceSecurity` (zweite Assembly, Token, Wiederanmeldung), Konfiguration des Dienst-Passworts in `Settings` und `.env.example` (Dummy), Schutz des Dienstnamens (`Username`-Reservierung, Login-Ablehnung, Benutzerverwaltung).
  3. Anwendungsfälle `ClientAdministrationService` (Mandant anlegen/löschen, Manager zuordnen/entziehen) und `ClientAccessService` (`requireManager`, `requireInspector`, `myClients`).
  4. HTTP: `ClientController`, `ManagerAssignmentController` (Administrator), später `InspectorAssignmentController` (Manager).
  5. Frontend je Story laut UI-Standards (keine IDs; Mandant über Namen, Benutzer über Anmeldename).
- **`ArchitectureTest`:** `SecuredObject`/Resolver bleiben in `adapters.outbound.security`; der Resolver hängt über einen Port im Wurzelpackage vom Persistence-Adapter ab; bei B benutzt nur der Adapter `LibraryClientAccess` den Dienstkontext (`LibraryServiceSecurity` paketprivat).
- **`architecture.md`:** Nach Freigabe aufnehmen: (a) Resolver-Pool-Regel (4.5), (b) Bootstrap-Regel (4.1, bei B inkl. Dienstbenutzer), (c) Wurzelfreigabe-Reset (4.2), (d) Rollen-/Rechtenamen (3.1), (e) Regel „Dienstkontext getrennt, nie lazy, nur ein Eintrittspunkt“ (2.2a). `AGENTS.md`: bei Etappenende prüfen (Grenzen `security:1.0.0`: Seeder setzt Wurzelfreigabe zurück; Normalbenutzer lesen keine Rollen-Ids; Bibliotheksaudit nennt bei Vergaben nur Wurzelobjekt; `updateUser` setzt Wechsel-Flag, `createUser` nicht; fünf Fehlversuche sperren auch Dienstkonten).

## 8. Nachtrag: Variante C mit `security:1.1.0` (2026-12-06)

Die Anfrage `anfrage-oopsecurity-delegation.md` ist umgesetzt: Release `security-v1.1.0` (Release-Hinweise: `security/docs/workflow/target-scoped-delegation/release-notes.md` im Repository `oopexpert/oopsecurity`; Manifest auf `main` zeigt 1.1.0). Damit wird **Variante C** möglich und löst A und B ab:

- Ein Manager hält `PERMISSION_GRANT/REVOKE/READ` **auf seinem Mandanten** (in der Rolle Manager) und vergibt dort `Inspector`; kein Systemrecht, kein Dienstbenutzer, keine zweite Assembly.
- `setGrantableAuthorities(Manager, Client) = {Inspector}`: Die Bibliothek verweigert dem Manager Manager-Vergabe und -Entzug. Die Hierarchie Administrator → Manager → Prüfer liegt damit in der Bibliothek (Lücke aus A geschlossen).
- Zielbezogenes Lesen (`getUsersWithAuthority`, `getPermission(s)`) mit `PERMISSION_READ` am Mandanten; Audit enthält Subjekt und Autorität in `AuditEvent.details`, Ziel im `target`-Feld.
- Der Seeder führt die Wurzelfreigabe zusammen (Problem aus 4.2 entfällt); PostgreSQL wirft wie InMemory `NotFoundException`.

**Pflichten und Grenzen (aus den Release-Hinweisen):**
1. **Fail-open:** Eine Rolle mit Vergaberecht, die für den Typ nicht konfiguriert ist, bleibt unbeschränkt. Jede delegierende Rolle (Manager) und jeder Typ (Mandant) wird beim Bootstrap explizit konfiguriert; ein Vertragstest pinnt das (Manager vergibt `Manager@eigener Mandant` → verweigert). Eine leere Menge sperrt.
2. Delegierende Rollen enthalten kein `GROUP_MEMBER_*` und kein `ROLE_*`.
3. Verweigerungen (Eskalation, Obergrenze) werden von der Bibliothek nicht protokolliert; ein Anwendungs-Vergabeprotokoll bleibt für Ablehnungen und die fachliche Nachvollziehbarkeit sinnvoll (Umfang offen, keine Sicherheitsvoraussetzung mehr).
4. **Schema 5 → 6** wird beim Start automatisch migriert, kein Rückweg auf 1.0.0; vor dem Wechsel Backup (Greenfield: Volume neu, `down -v`).
5. Der Lock gilt je JVM (E2: eine Instanz, Annahme A6 der Strategie).
6. ~~**Keine schmale Benutzerabfrage**~~ **(korrigiert, siehe 8.1):** Die Aussage „`getUsers()` liefert Nicht-Administratoren nur das eigene Konto, die Auswahl muss aus Anwendungsdaten kommen“ war für Benutzer **ohne** `USER_READ` richtig, aber der Schluss „keine schmale Abfrage möglich“ war ein **Irrtum**: Ich hatte `USER_READ` als eigenständiges Systemrecht übersehen, das sich in eine **eigene schmale Rolle** legen lässt (die Spike-Ablation `svcB` in 2.2a a zeigte es bereits für den Dienstbenutzer). Ein Benutzerverzeichnis der Anwendung (Tabelle, Abgleich, Kompensation) ist deshalb **nicht nötig** und entfällt.
7. **Upgrade-Aufwand:** Version in `pom.xml` und eingechecktem `libs-repo` anheben (Dateien, SHA-256, README); erst auf ausdrückliche Anweisung. Unsere Annahmen werden als `LibraryClientAccessContractTest` gepinnt. Die Bibliothek nimmt unsere Vertragstests gern als Szenarien gegen `SecurityAssembly.create(...)` ohne CheckIt-Begriffe auf (optionaler Beitrag).

**Empfehlung:** Variante C. Der Port `ClientAccessPort` bleibt unverändert; Dienstbenutzer, zweite Assembly und Delegationsrolle entfallen. Die Benutzerauswahl löst die Rolle `CheckIt User Directory Reader` (8.1).

## 8.1 Korrektur zu 8 Punkt 6: schmale Rolle `CheckIt User Directory Reader` (2026-12-06)

**Entscheidung (Auftraggeber, vom Orchestrator bestätigt):** Statt eines Benutzerverzeichnisses (US-2.8, Tabelle `user_directory`) erhält **jeder Manager** auf der Wurzel (`SecuritySystem`) die Rolle `CheckIt User Directory Reader` mit **nur** dem Recht `SECURITY_USER_READ`.

**Quelle.** `UserGroupHandler.getUsers()` und `getUser(id)` (Repository `oopexpert/oopsecurity`, `main` = 1.1.0): Hat der Akteur `USER_READ` auf der Wurzel, liefern beide alle Benutzer, sonst nur das eigene Konto. Kein `PERMISSION_READ`/`GRANT` nötig. Ausgabe ist `UserView(id, name, passwordChangeRequired)`; es gibt keinen Hash und keine weiteren Felder (belegt per `getRecordComponents`).

**Versuch** (Wegwerf-Projekt außerhalb des Repos, `%TEMP%\opencode\userread`, nicht eingecheckt, `security:1.1.0`, SHA-256 gleich dem `libs-repo`): InMemory **und** PostgreSQL 18 (Wegwerf-Container `checkit-userread-pg`, Host-Port 55442, nach dem Lauf entfernt). InMemory 52 Prüfungen, PostgreSQL 54 (zusätzlich Neustart) jeweils ohne Abweichung von den Erwartungen unten. Aufbau: Rechte `CHECKIT_CLIENT_INSPECT/_MANAGE`, Rollen `CheckIt Inspector`, `CheckIt Manager` (`{MANAGE, Inspector, PERMISSION_GRANT/REVOKE/READ}`), Reader `{USER_READ}`, Typ `Client` mit Resolver, `grantable(Manager, Client) = {Inspector}`, Wurzelfreigabe um den Reader erweitert.

| ID | Frage | Ergebnis (InMemory = PostgreSQL) |
|---|---|---|
| a | Manager ohne Reader | `getUsers()` nur eigenes Konto; `getUser(fremd)` leer |
| b | Manager mit Reader | `getUsers()` alle (inkl. `security_admin`, Filter nötig); `getUser(fremd/security_admin)` vorhanden, unbekannte Id leer; Entzug wirkt **in laufender Sitzung sofort** (b6, zweiter Thread) |
| c | Grenzen | Reader kann nicht: Reader/Administrator auf der Wurzel vergeben (`AccessDenied`), `Manager` vergeben (`PrivilegeEscalation`, Obergrenze, c3), Rolle/Freigabe ändern, Benutzer anlegen/ändern/löschen, fremde Zuordnungen entziehen. Reiner Reader (ohne Mandat) scheitert zusätzlich an `getUsersWithAuthority`, `getPermission(s)`, `getPermittedSecuredObjects(fremd)`, `hasPermission(fremd)`, `getAllowedAuthorities`. Fremder Mandant: `AccessDenied` (nicht `PrivilegeEscalation`, weil `PERMISSION_GRANT` zielbezogen fehlt) |
| d | Zählung | `getPermittedSecuredObjects(user, CHECKIT_CLIENT_MANAGE, Client.class)`: 2 → 1 → **0** nach Entzug des letzten Manager-Rechts (Administrator liest fremdes Subjekt; Manager liest sein eigenes); reiner Prüfer: 0 |
| e | Vergabe/Entzug | `grantPermission(user, Reader, Wurzel)` durch Administrator, **idempotent** (nur eine Zeile); Entzug über `getPermission(...)` + `revokePermission(id)`; nicht vorhandene Berechtigung: `getPermission` leer; Wiedervergabe möglich |
| f | Benutzer löschen | Berechtigung verschwindet (PostgreSQL: 1 Zeile in `sec_permissions` vorher, 0 danach); `getPermissions(geloeschter Benutzer)` ⇒ `NotFoundException`; neuer Benutzer gleichen Namens hat neue Id und erbt nichts |
| g | Neustart (nur PostgreSQL) | zweite `SecurityAssembly` auf derselben Datenbank (Seeder läuft): Reader bleibt in der Wurzelfreigabe, `grantable`-Konfiguration bleibt, Reader-Berechtigung wirkt weiter |
| G0 | Negativprobe | Reader auf der Wurzel **ohne** Erweiterung der Typfreigabe: `AuthorityNotAllowedForTypeException` (Freigabe ist zwingend) |

**Abweichungen von der Annahme:**
1. Fremde Mandanten ergeben `AccessDeniedException`, nicht `PrivilegeEscalation` (zielbezogenes `PERMISSION_GRANT` fehlt dort; für die Anwendung gleichwertig verweigert).
2. **Der Manager liest `getPermissions(fremder Benutzer)` ohne Fehler**, sieht aber nur Einträge auf **seinem** Mandanten (zielbezogenes Lesen mit `PERMISSION_READ` am Mandanten, c5/c5b). Das ist das dokumentierte Verhalten von 1.1.0, kein Effekt des Readers; die Anwendung gibt solche Daten nicht aus.
3. `getUsers()` enthält `security_admin` und alle Benutzer anderer Mandanten: die Anwendung filtert technische Konten und gibt **nur den Anmeldenamen** aus. Datenschutzfolge: Jeder Manager kann alle Anmeldenamen der Installation sehen (das hätte das Verzeichnis ebenfalls ermöglicht).
4. Nicht belegt: Verhalten unter Parallelität, mehrere JVM-Instanzen (Lock je JVM, A6), HTTP-Schicht.

**Pflege-Ablauf (Invariante: ein Benutzer hält den Reader auf der Wurzel genau dann, wenn er mindestens ein Manager-Mandat hat).** Alle Schritte laufen in der **Administratorsitzung**; die Reader-Rolle ist nicht delegierend (kein `PERMISSION_GRANT`), braucht also **keine** `grantable`-Konfiguration; nur der Administrator kann sie vergeben (Eskalationsprüfung entfällt für ihn, ein Manager scheitert an c1).

1. **Bootstrap** (`ensureAuthorities()`, Design 3.2): Rolle anlegen (Recht `SECURITY_USER_READ` ist vom Seeder vorhanden, wird per Name gelesen), Wurzelfreigabe **lesen, ergänzen, setzen** (nie überschreiben: `Security Administrator` muss bleiben), Id in `authority_ref` speichern.
2. **Manager zuordnen** (US-2.12): `ensureAuthorities` → `ensureRegistered(Mandant)` → `grantPermission(User, Manager, Mandant)` → **`reconcile(User)`**. Die Manager-Berechtigung kommt zuerst, damit ein Abbruch nie einen Reader ohne Mandat erzeugt, sondern höchstens einen Manager ohne Reader (fail-closed: er sieht nur sich selbst).
3. **Manager entziehen** (US-2.13): `revokePermission(Manager@Mandant)` → **`reconcile(User)`**. Reihenfolge fest: erst Manager entziehen, dann zählen, dann Reader entziehen; nie zuerst den Reader.
4. **`reconcile(User)`** (idempotent, unter einem JVM-Lock je Anwendung, E2 eine Instanz): `n = getPermittedSecuredObjects(User, CHECKIT_CLIENT_MANAGE, Client.class).size()`; `hat = getPermission(User, Reader, Wurzel).isPresent()`; `n > 0 und nicht hat` ⇒ vergeben; `n = 0 und hat` ⇒ entziehen; sonst nichts. Ein bereits fehlender Eintrag beim Entziehen gilt als erledigt.
5. **Fehlerfall zwischen den Schritten:** Schlägt `reconcile` nach erfolgreichem Bibliotheksschritt fehl, ist der Manager-Schritt festgeschrieben und wird nicht zurückgerollt; die Anwendung antwortet 503 `RIGHTS_SETUP_UNAVAILABLE` (Detail im Log) und trägt den Fehler in das Vergabe-Protokoll (Ergebnis `FAILED`, Grund `RIGHTS_SETUP_UNAVAILABLE`). **Wiederanlauf:** Wiederholt der Administrator denselben Vorgang, läuft `reconcile` **auch dann**, wenn der Hauptschritt schon erledigt ist (Zuordnung: danach 409 `ASSIGNMENT_ALREADY_EXISTS`, Entzug: danach 404 `ASSIGNMENT_NOT_FOUND`); die Heilung steht vor der Fehlerantwort. Jede weitere Manager-Aktion für denselben Benutzer heilt ebenfalls.
6. **Mandant löschen** (US-2.29): `unregisterSecuredObject` entfernt Manager-Berechtigungen ohne `revoke` ⇒ vorher die Manager des Mandanten lesen (`getUsersWithAuthority(Manager, Mandant)`), nach dem Löschen `reconcile` je Ex-Manager (Fehler: loggen, Mandant-Löschen bleibt gelungen; ein Reader ohne Mandat ist harmlos, liest nur Anmeldenamen und wird bei der nächsten Manager-Aktion des Benutzers bereinigt).
7. **Benutzer löschen:** keine Zusatzarbeit (f). Der Administrator selbst erhält den Reader nie (er kann alle Benutzer ohnehin lesen; er darf kein Manager sein).
8. **Plausibilitätsprüfung der Manager-Auswahl** (stille Filter, 4.5): Liefert `getUsers()` im Kontext eines Managers höchstens das eigene Konto oder fehlt `security_admin` (immer vorhanden und nicht löschbar), fehlt der Reader ⇒ 503 `RIGHTS_SETUP_UNAVAILABLE` statt einer leeren Liste.

**Wegfall:** Tabelle `user_directory`, Migration `V3__user_directory`, Verzeichnisabgleich und seine Kompensation, Story US-2.8 (Design 1, 2.2, 5).