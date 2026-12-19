# Z1 Security-Spike: Zugehoerige je Mandant

## Nicht geprueft / offen

- PostgreSQL-Vertrag und Laufzeit wurden nicht ausgefuehrt. Das Experiment nutzte absichtlich ausschliesslich den InMemory-Store; es beweist keine Persistenz-/Neustartsemantik.
- S5-Reihenfolge ist nicht gegen PostgreSQL verifiziert. Berechtigungen bei einem geloeschten Rollenobjekt koennen als verwaiste Daten bestehen bleiben; daraus keine Bereinigung durch die Bibliothek ableiten.
- S6 ist ein einzelner grober InMemory-Messpunkt, kein Lasttest und keine Aussage fuer mehrere Backend-Prozesse oder PostgreSQL.
- Der Versuch prueft die Security-1.1.0-API isoliert, nicht die Anwendungsmigration/Bestandsdaten oder HTTP-Oberflaeche.

## Versuch und Rahmen

Quelltext (`Z1Spike.java`) und Klassen lagen nur unter `C:\Users\arnel\AppData\Local\Temp\opencode\spike-z1`; kompiliert und ausgefuehrt mit `javac`/`java` gegen `backend/libs-repo/.../security/1.1.0/security-1.1.0.jar`. Kein Produktcode, keine Maven-Aenderung, kein Commit. InMemory-SecurityAssembly mit Manager, Zugehoerigem und Pruefer; Mandantenobjekte, erlaubte Rollen und Manager-Vergabegrenze wurden ueber die oeffentliche Use-Case-API eingerichtet. Der Versuch enthielt bewusst eine Rolle-zu-Rolle-Komposition Manager -> Zugehoeriger sowie einen gesonderten Pruefer ohne Zugehoerigkeitskomposition. Fuer einen positiven `getUsersWithAuthority(VIEW, ...)`-Lauf hatte der Pruefer im Experiment `VIEW` direkt; das bildet nicht die geplante produktive Rollenkomposition ab.

Messwert: 20 Mandanten x 10 eigens angelegte Testbenutzer/Mandant, insgesamt 200 Testbenutzer (zuzueglich Fixture-Konten); 20 Aufrufe je Methode. Letzter Lauf: `getUsersWithAuthority` **78 ms**, `getPermission` **2 ms** insgesamt (InMemory, Setup nicht in den Zeiten). Grobe Ordnung nur. Letzter kompletter `javac`- und Java-Lauf dauerte **105,63 Sekunden**, Ende per `Get-Date`: **2026-12-19 14:43:32.517 +01:00**. Der Arbeitsbeginn wurde nicht zeitlich protokolliert; damit ist das keine Gesamtdauer vom Auftragsstart.

## Ergebnisse

**Upstream-Quellen:** Security `main` (= `security:1.1.0` laut Vorgabe). [PermissionAndSecuredObjectHandler](https://github.com/oopexpert/oopsecurity/blob/main/security/src/main/java/de/oopexpert/security/application/PermissionAndSecuredObjectHandler.java), [UserGroupHandler](https://github.com/oopexpert/oopsecurity/blob/main/security/src/main/java/de/oopexpert/security/application/UserGroupHandler.java), [SecurityAccessPolicy](https://github.com/oopexpert/oopsecurity/blob/main/security/src/main/java/de/oopexpert/security/domain/service/SecurityAccessPolicy.java), [AuthorizationPolicy](https://github.com/oopexpert/oopsecurity/blob/main/security/src/main/java/de/oopexpert/security/domain/service/AuthorizationPolicy.java), [RightHierarchyResolver](https://github.com/oopexpert/oopsecurity/blob/main/security/src/main/java/de/oopexpert/security/domain/service/RightHierarchyResolver.java), [SubjectHierarchyResolver](https://github.com/oopexpert/oopsecurity/blob/main/security/src/main/java/de/oopexpert/security/domain/service/SubjectHierarchyResolver.java), [RightAndRoleHandler](https://github.com/oopexpert/oopsecurity/blob/main/security/src/main/java/de/oopexpert/security/application/RightAndRoleHandler.java), [UserView](https://github.com/oopexpert/oopsecurity/blob/main/security/src/main/java/de/oopexpert/security/ports/inbound/view/UserView.java), [SecurityAction](https://github.com/oopexpert/oopsecurity/blob/main/security/src/main/java/de/oopexpert/security/domain/model/SecurityAction.java). Die Quellen wurden vor dem Versuch per `raw.githubusercontent.com` gelesen; die direkten GitHub-Links zeigen dieselben Quelldateien.

### S1 — Benutzerliste auf Mandant ohne Wurzel-Reader

**Antwort: Ja, zielbezogen; Wurzel-`getUsers()` bleibt gefiltert und wirft nicht.** `getUsersWithAuthority(ASSOCIATE, mandant)` lieferte `manager_a:UserId[value=2]` und `assoc_a:UserId[value=3]`; `getUsers()` lieferte nur `[manager_a]`. Die Views enthalten Namen und `id`/`subjectId`.

**Quellbeleg:** `PermissionAndSecuredObjectHandler.getUsersWithAuthority` authentifiziert und prueft `PERMISSION_READ` exakt am Ziel, bevor die Benutzer durchsucht werden; `AccessGuard.requireOnTarget` ist der Guard. Das gefilterte Verhalten von `getUsers()` steht in `UserGroupHandler.getUsers`: ohne `USER_READ` auf der Wurzel wird nur der Principal zurueckgegeben. `UserView` enthaelt `id`, `name`, `subjectId` (Pfad `security/src/main/java/de/oopexpert/security/ports/inbound/view/UserView.java`).

**Versuchsausgabe:** `S1 associate users=[manager_a:UserId[value=2], assoc_a:UserId[value=3]]`; `S1 getUsers=[manager_a]`.

**Designfolge:** Manager benoetigt `PERMISSION_READ` (konkret `SECURITY_PERMISSION_READ`) auf dem Mandanten und das Mandantenrecht auf die gewuenschte Zielrolle; kein Recht auf der Wurzel und keine Reader-Rolle fuer diese Liste. `getUsers()` nicht als Mandantenliste verwenden.

### S2 — Berechtigungsabfrage, Vergabe und Entzug durch Manager

**Antwort: Ja.** `getPermission(subjectId, role, target)`, `grantPermission` und `revokePermission` gingen ohne Wurzelrecht. `getUsersWithAuthority` aus S1 liefert `UserView` samt stabiler `id`/`subjectId`; alternativ kann die Berechtigung am Ziel mit `getPermission` gelesen werden, deren `PermissionView.id` zum Entzug dient.

**Quellbeleg:** `PermissionAndSecuredObjectHandler.getPermission` ruft `requirePermissionReadScope` auf: fremdes Subjekt erfordert `PERMISSION_READ` auf dem angegebenen Ziel. `grantPermission` und `revokePermission` pruefen nach Authentifizierung die zielbezogenen `PERMISSION_GRANT`-/`PERMISSION_REVOKE`-Rechte; danach greifen Escalation- und Grant-Ceiling-Pruefungen. Signaturen/View-Formen in `SecurityUseCase`, `GrantPermissionCommand`, `PermissionView`.

**Versuchsausgabe:** S2 `getPermission` gab die Associate-Permission zurueck; `S2 permission grant inspector = OK`, `S2 permission read new = OK`, `S2 revoke inspector = OK`.

**Designfolge:** Subject-ID aus der mandantengefilterten View verwenden und nur mandantenzielbezogene Permissions lesen/schreiben. Entzug erfordert Permission-ID, die der Manager nach erfolgreicher zielbezogener Leseberechtigung ermitteln kann. Im Produkt darf kein API-Schritt Wurzel-`getUsers()` benoetigen.

### S3 — Rollenkomposition, Views und Ableitbarkeit

**Antwort: Eingeschraenkt; Rechte werden transitiv abgeleitet, explizite Rollenzuweisung nicht.** Der Manager erhielt den Mandanten via `getPermittedSecuredObjects(manager, VIEW, Client.class)` und `getUsersWithAuthority(VIEW, target)` lieferte Manager und Zugehoerigen (im Versuch zusaetzlich den direkt mit VIEW versehenen Pruefer). Der Zugehoerige erhielt den Mandanten ueber `getPermittedSecuredObjects`. Seine `getUsersWithAuthority(VIEW, target)`-Abfrage scheiterte zuerst mit `AccessDeniedException`, weil er nicht `PERMISSION_READ` auf dem Ziel besass. Nach dem Hinzufuegen dieses Rechtes lieferte der Aufruf `[manager_a, assoc_a]`. Der Manager hatte keine explizite Zugehoeriger-Permission: `getPermission(manager, ASSOCIATE, target) = Optional.empty`.

**Quellbeleg:** `AuthorizationPolicy.isPermitted` verwendet `RightHierarchyResolver.effectiveRights` und `SubjectHierarchyResolver.effectiveSubjects`; beide traversieren transitiv. `PermissionAndSecuredObjectHandler.getPermittedSecuredObjects` / `getUsersWithAuthority` nutzen diese effektive Autorisierung. `getPermission` sucht dagegen exakt das Permission-Tripel.

**Versuchsausgabe:** `S3 manager VIEW objects=[...#1]`, `S3 manager VIEW users=[manager_a, assoc_a, inspector_a]`, `S3 manager explicit associate=Optional.empty`; Zugehoeriger-Objektabfrage erfolgreich; Listenabfrage ohne `PERMISSION_READ` AccessDenied; mit Leserecht erfolgreich.

**Designfolge:** Mandanten-Ansicht und Auflistung sind zwei verschiedene Befugnisse: `VIEW` verleiht Mandantenzugriff, `PERMISSION_READ` autorisiert das Ermitteln von Benutzern/Permissions. In der produktiven Rolle Zugehoeriger muss `PERMISSION_READ` enthalten sein, wenn sie selbst Benutzerlisten abfragen soll; andernfalls nur per Manager lesen lassen. Rollenkomposition ist fuer abgeleitete Rechte geeignet, aber nicht als Nachweis expliziter Rollenzuweisung.

### S4 — Vergabeobergrenze und Administrator-Entzug

**Antwort: Ja, mit expliziter Obergrenze.** Manager konnte `ClientAssociate` trotz Besitz der Managerrolle nicht vergeben; die Bibliothek warf `PrivilegeEscalationException` wegen der konfigurierten Obergrenze `{Inspector}`. Administrator konnte die Zugehoerigerrolle vergeben. Administratorisches Entziehen einer Pruefer-Permission war erfolgreich; danach war deren VIEW-Berechtigung falsch.

**Quellbeleg:** `SecurityAccessPolicy.assertWithinGrantCeiling` verlangt, dass Zielautoritaet in allen konfigurierten Halterrollen-Grenzen erlaubt ist; `PrivilegeEscalationException` sonst. `PermissionAndSecuredObjectHandler.grantPermission` / `revokePermission` lassen Administrator bzw. Wurzelrechtinhaber aus der zielbezogenen Obergrenze aus. `setAllowedAuthorities` validiert, dass Autoritaeten existieren; die Rolle muss daher als Mandantenautoritaet erlaubt sein, damit eine Permission auf Mandantenobjekt erteilt werden kann. Die Vergabegrenze ersetzt diese Allowlist nicht.

**Versuchsausgabe:** `S4 manager grant associate denied = PrivilegeEscalationException: ... ausserhalb der konfigurierten Vergabegrenze`; `S4 admin grant associate = OK`; `S4 admin revoke associate = OK`; `S4 manager still has VIEW via client 2 after explicit associate revocation=false`; `S4 admin revoke inspector = OK`; `S4 inspector effective VIEW after revoke=false`.

**Designfolge:** Mandantentyp-Allowlist enthaelt `ClientAssociate`; Manager-Ceiling bleibt exakt `{Inspector}` und wird fail-closed repariert/gesetzt. Administratorentzug einer einzelnen Rolle entfernt deren effektive Rechte; falls Pruefer fachlich Zugehoeriger bleiben muss, muss die Anwendung dies separat erhalten (explizite Associate-Zuweisung), nicht aus der Rollenhierarchie folgern.

### S5 — Rueckbau des User Directory Reader

**Antwort: (a) Ja; (b) Ja; (c) Ja, aber ohne Kaskadenbereinigung.** Der Versuch setzte Reader-Recht in die Wurzel-Allowlist, vergab es an Manager und komponierte es in Manager. Allowlist-Entfernung liess vorhandene Permission bestehen (`old permission still=true`). Ein separater Versuch loeschte die Rolle trotz verbliebener Permission und Manager-Komposition erfolgreich; die Rolle wurde inaktiv und aus aktiven Views ausgeblendet. Im anschliessenden sauberen Rueckbau wurden Permission widerrufen, Rolle aus Manager entfernt, aus Wurzel-Allowlist entfernt und zuletzt geloescht; alle Schritte gelangen. Die Ziel-Allowlist der Mandanten betrifft diese Wurzelrolle nicht; der Reader war in dieser Probe nur der Wurzel-Allowlist zugeordnet.

**Quellbeleg:** `PermissionAndSecuredObjectHandler.setAllowedAuthorities` ersetzt nur die Allowlist. `RightAndRoleHandler.deleteRole` markiert die Rolle geloescht und speichert sie, ohne Permissions oder Kompositionskanten separat zu loeschen. `RightHierarchyResolver.collect` ignoriert geloeschte Rechte/Rollen; `RightAndRoleHandler.activeRoleView` blendet geloeschte enthaltene Rollen aus. `Role.addRight` erlaubt Komposition; geloeschte Rolle ist kein aktives Recht.

**Versuchsausgabe:** `S5 precondition assignable and permission exists=true`; `S5 removed from allowance; old permission still=true`; `S5 delete succeeded while permission/composition remained; active role=false`; im sauberen Rueckbau `S5 revoked direct permission and removed role composition before allowance cleanup`; `S5 delete after cleanup succeeded; active role=false`.

**Designfolge / sichere Reihenfolge:** (1) Reader aus allen Benutzer-/Rollen-Kompositionen entfernen; (2) direkte Reader-Permissions an allen Betroffenen widerrufen; (3) Reader aus Wurzel-Allowlist entfernen; (4) Rolle loeschen; (5) Referenz-/Migrationseintraege entfernen. Die Reihenfolge vermeidet verwaiste Permissions und verlaesst sich nicht auf Kaskaden. Die Bibliothek erlaubt zwar eine Tombstone-Deletion trotz Beziehungen, doch Produktcode sollte nicht auf die verbleibenden nichtaktiven Eintraege setzen. Versuch: InMemory, nicht PostgreSQL. Bestandsermittlung nur unter Administratorzugriff.

### S6 — Leistung (Risiko R10)

**Antwort: Groessenordnung im InMemory-Versuch: zweistellige Millisekunden pro 20 Leseaufrufe bzw. unter 5 ms je Aufruf.** Messungen: 20 `getUsersWithAuthority` = 78 ms, 20 `getPermission` = 2 ms. Setup erzeugte 20 Mandanten und je 10 Testbenutzer; Datenbasis enthielt zusaetzlich Fixture-Benutzer und Security-System-Rollen.

**Quellbeleg:** `PermissionAndSecuredObjectHandler.getUsersWithAuthority` laeuft ueber `userRepository.findAllUsers()` und prueft pro Benutzer effektive Autorisierung; `getPermission` liest das einzelne Tripel (`permissionRepository.findByTriple`). `docs/workflow/00-masterplan/architecture.md`, Abschnitt 3.5 / R10 (Zeilen 153, 285) benennt Vollgraph-Laden je PostgreSQL-Repository-Aufruf.

**Versuchsausgabe:** `S6 20 clients x 10 users: 20 getUsersWithAuthority=78ms; 20 getPermission=2ms (InMemory)` (letzter Lauf).

**Designfolge:** InMemory zeigt fuer diese kleine synthetische Groesse keine Sorge, aber widerlegt R10 fuer PostgreSQL nicht. Vor grosser Mandantenzahl/PostgreSQL-Last die Messung mit bestehendem `SharedPostgres`-Muster und realistischer Benutzerzahl wiederholen; keine InMemory-Zahl als Betriebs-SLA nehmen.

## Grenzen und Workarounds

- Der zentrale Workaround bei S1/S2 waere nur noetig, falls Produktcode einen Scope nicht liefern kann: eine geschuetzte Namensaufloesung im Dienstkontext ueber `getUsersWithAuthority` auf Mandant und daraus `UserView.id`, danach zielbezogen `getPermission`. Das Experiment zeigt, dass diese Aufloesung mit `PERMISSION_READ` auf dem Mandanten bereits Bibliotheksvertrag ist; keine eigene Datenhaltung oder Namenssuche ueber `getUsers()` einfuehren.
- `getUsersWithAuthority` verlangt auch beim Zugehoerigen `PERMISSION_READ` auf dem Mandanten. `VIEW` allein reicht fuer `getPermittedSecuredObjects`, aber nicht fuer diese Liste. Das Recht `PERMISSION_READ` erweitert die Moeglichkeit, Berechtigungsinhaber und Zuordnungen dieses Mandanten einzusehen; Produktrolle und UI-Umfang daher eng pruefen.
- `getPermission` fuer einen Manager auf einen anderen Subject braucht `PERMISSION_READ` auf dem Ziel. Eigene Berechtigungen liest das SecurityUseCase ebenfalls mit Ziel-Scope, solange der Benutzer auf dem Ziel die passende Leseberechtigung besitzt.
- Keine vollstaendige PostgreSQL-Vertragsaussage; InMemory-Testverfahren belegt Bibliotheksregeln/Views nur. PostgreSQL-IT bleibt fuer Persistenz, Re-Start, Tombstones und Vererbung mit dem echten Store erforderlich, falls die Produktentscheidung auf diesen Verhalten aufbaut.
