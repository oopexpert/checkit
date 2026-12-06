# Anfrage an oopsecurity: Delegation je Zielobjekt

Absender: Projekt CheckIt (Greenfield-Neuaufbau, Qualitaetspruefung im Reinigungsgewerbe)
Adressat: Verantwortliche(r) fuer `de.oopexpert.security:security` (GitHub `oopexpert/oopsecurity`)
Bezug: CheckIt `docs/workflow/E2-mandanten-schema/spike-rollenvergabe.md` (Spike gegen `security:1.0.0`)
Status: **umgesetzt** in `security:1.1.0` (Release `security-v1.1.0`, 2026-12-06): Punkte 5.1 bis 5.4 geliefert, die schmale Benutzerabfrage nicht (Auswahlliste bleibt bei CheckIt). Details und Pflichten: `spike-rollenvergabe.md`, Abschnitt 8. CheckIt aendert die Bibliothek nicht selbst.

## 1. Kurzfassung

CheckIt braucht eine hierarchische Rechtevergabe je Mandant: Ein Administrator weist einem Benutzer die Rolle **Manager** auf einem Mandanten zu. Der **Manager** darf dann auf **seinem** Mandanten die Rolle **Inspector** (Pruefer) an andere Benutzer vergeben und entziehen, aber weder Manager ernennen noch andere Mandanten beeinflussen noch Administrator werden.

Mit `security:1.0.0` geht das nur ueber Umwege, weil das Recht zum Vergeben (`PERMISSION_GRANT`/`PERMISSION_REVOKE`) auf dem Wurzelobjekt `SecuritySystem` gehalten werden muss und nicht auf dem Zielobjekt. Wir bitten um Einschaetzung und, falls machbar, um eine kleine abwaertskompatible Erweiterung.

## 2. Fachlicher Anwendungsfall

| Rolle | Gilt | Soll duerfen |
|---|---|---|
| Administrator | systemweit | Benutzer anlegen, Mandanten registrieren, Manager einem Mandanten zuweisen/entziehen. Keine Fachdaten eines Mandanten. |
| Manager | je Mandant (`Client`) | Fachdaten seines Mandanten pflegen; auf seinem Mandanten **nur die Rolle Inspector** vergeben/entziehen; Zuordnungen **seines** Mandanten lesen; vorhandene Benutzer fuer die Auswahl sehen. |
| Inspector | je Mandant | Pruefungen durchfuehren (Rolle `Manager` enthaelt `Inspector`). |

Randbedingungen: Mehrere Manager je Mandant. Ein Benutzer kann bei Mandant A Manager und bei B Inspector sein (keine Ausschluesse). Die finale Rechtepruefung soll in oopsecurity bleiben; CheckIt baut kein zweites Autorisierungssystem daneben.

## 3. Beobachtetes Verhalten von `security:1.0.0`

Grundlage: zunächst `javap`/Bytecode-Lesen und Wegwerf-Experimente gegen InMemory und PostgreSQL 18; inzwischen **gegen die Quellen auf `main` abgeglichen** (öffentliches Repo `oopexpert/oopsecurity`, `security/`, Version 1.0.0 laut `.release-please-manifest.json`). Details und Zeilenbezug in Abschnitt 5a.

1. `grantPermission` ruft `guard.require(PERMISSION_GRANT, rootTarget)`. Ein Manager ohne Systemrecht scheitert mit `AccessDeniedException`, obwohl er Manager des Mandanten ist. `revokePermission` analog mit `PERMISSION_REVOKE`.
2. Danach prueft `assertNoEscalation(...)`: Der Akteur muss alle atomaren Rechte der vergebenen Rolle auf **demselben Zielobjekt** selbst besitzen (`PrivilegeEscalationException`). Administratoren sind ausgenommen. Das schuetzt die Mandantengrenze gut.
3. `SecurityAccessPolicy.isPermitted` wertet Berechtigungen strikt je Zielobjekt aus, es gibt keine Vererbung zwischen Wurzel und Mandant. Ein Recht, das am Mandanten gehalten wird, hilft bei der Wurzelpruefung in (1) nicht.
4. `getUsers()` liefert Nicht-Administratoren nur das eigene Konto (ohne Fehler); mehr nur mit `USER_READ` auf der Wurzel. `getPermission(...)`/`getUsersWithAuthority(Rolle, Ziel)` brauchen `PERMISSION_READ` auf der Wurzel.
5. Wer die Rolle R auf einem Ziel besitzt, darf R dort weitergeben, sobald er das Vergaberecht hat. Eine Beschraenkung wie "Manager darf nur Inspector vergeben" ist ueber die Eskalationspruefung strukturell nicht ausdrueckbar; die Freigabe je Typ (`setAllowedAuthorities`) gilt fuer alle Vergebenden gleich.
6. Das Audit-Protokoll bei Vergaben nennt Akteur, Aktion und **Wurzelobjekt** (`SecuritySystem#1`) als Ziel, nicht Benutzer, Rolle oder Mandant.

## 4. Heutige Umwege in CheckIt (zum Vergleich)

- **A: systemweite Delegationsrolle fuer jeden Manager** (vier Systemrechte auf der Wurzel). Mandantengrenze haelt die Bibliothek, aber Manager koennen auf Bibliotheksebene Manager im eigenen Mandanten vergeben und fremde Zuordnungen lesen.
- **B: technischer Dienstbenutzer** fuehrt die Vergabe aus, nachdem die Anwendung `hasPermission(Manager, MANAGE, Mandant)` geprueft hat. Dafuer braucht es ein zusaetzliches Konto samt Secret, `Inspector` auf jedem Mandanten, eine zweite `SecurityAssembly`, ein Anwendungs-Vergabeprotokoll und das Ausblenden technischer Konten. Die Mandantengrenze der Vergabe haengt dann an unserer Anwendung.

Beides funktioniert, ist aber Aufwand fuer eine Funktion, die die Bibliothek mit kleiner Aenderung selbst tragen koennte.

## 5. Aenderungsvorschlag

Alle Punkte abwaertskompatibel gedacht; bestehende Anwendungen mit Wurzelrechten sollen unveraendert funktionieren.

### 5.1 Zielobjektbezogenes Vergaberecht (Kern, notwendig)

`grantPermission(user, authority, target)` und `revokePermission(...)` sollen erlaubt sein, wenn der Akteur `PERMISSION_GRANT` bzw. `PERMISSION_REVOKE` entweder **auf dem Zielobjekt** oder (wie bisher) **auf der Wurzel** besitzt. Statt `require(PERMISSION_GRANT, rootTarget)` also `requireAny(PERMISSION_GRANT, target, rootTarget)`.

- Die bestehende Eskalationspruefung (`assertNoEscalation`) bleibt unveraendert und verhindert Vergaben auf fremden Zielobjekten.
- Reihenfolge/Verhalten fuer Administratoren bleibt.
- Ein Recht auf einem Zielobjekt wirkt nur fuer dieses Zielobjekt (keine neue Vererbung).

### 5.2 Obergrenze der vergebbaren Autoritaeten je Rolle (Kern, notwendig fuer "nur Inspector")

Ohne diesen Punkt kann ein Manager mit 5.1 auch `Manager` weitergeben (er besitzt alle Rechte der Rolle). Wir bitten um eine Moeglichkeit, je Rolle (oder je Rolle und Objekttyp) die Menge der Autoritaeten zu begrenzen, die ein Inhaber dieser Rolle vergeben/entziehen darf. Moegliche Form (Namen nur als Vorschlag):

```
setGrantableAuthorities(RoleId holderRole, TypeId targetType, Set<AuthorityId> grantable)
```

Beispiel: `grantable(Manager, Client) = {Inspector}`. `grantPermission`/`revokePermission` pruefen zusaetzlich zur Eskalationspruefung, ob die Autoritaet in der Menge mindestens einer Rolle des Akteurs auf dem Ziel liegt. Administratoren sind ausgenommen. Ist fuer eine Rolle nichts konfiguriert, gilt das heutige Verhalten.

Entziehen: Ein Akteur darf nur Berechtigungen entziehen, deren Autoritaet er vergeben duerfte (sonst koennte ein Manager andere Manager entziehen).

### 5.3 Lesen je Zielobjekt (wuenschenswert)

- `PERMISSION_READ` zielobjektbezogen (wie 5.1): `getUsersWithAuthority(role, target)` und `getPermission(...)` fuer Berechtigungen **auf diesem Ziel**, wenn der Akteur das Leserecht auf dem Ziel besitzt; Berechtigungen anderer Ziele bleiben verborgen.
- Fuer die Auswahl von Benutzern bei der Vergabe: eine schmale Abfrage ("Benutzer, denen ich auf Ziel T etwas vergeben darf", nur Anmeldename und Id), die kein globales `USER_READ` voraussetzt. Alternativ reicht uns, wenn CheckIt dafuer eine eigene Benutzerliste aus eigenen Daten bereitstellt; bitte Rueckmeldung, was ihr bevorzugt.

### 5.4 Audit (wuenschenswert)

Vergabe-/Entzugsereignisse sollen Benutzer, Autoritaet und Zielobjekt (nicht nur die Wurzel) enthalten. Fuer CheckIt ist das die fachliche Nachvollziehbarkeit "wer hat wem auf welchem Mandanten welche Rolle gegeben".

### 5.5 Zielzustand fuer CheckIt (zur Einordnung)

```
Right/Role:  CHECKIT_CLIENT_INSPECT  -> Role Inspector
             CHECKIT_CLIENT_MANAGE + Role Inspector + PERMISSION_GRANT/REVOKE/READ -> Role Manager
Freigabe Typ Client: {Inspector, Manager}
grantable(Manager, Client) = {Inspector}

Administrator:  grantPermission(user, Manager, client)
Manager:        grantPermission(user, Inspector, client)   // nur eigener Mandant, nur Inspector
```

Damit entfallen bei CheckIt Dienstbenutzer, zweite Assembly, Delegationsrolle auf der Wurzel und das Neusetzen der Wurzelfreigabe.

## 5a. Quellenabgleich und konkreter Umsetzungsvorschlag (Stand: Quellen auf `main`, Version 1.0.0)

Die Beobachtungen aus Abschnitt 3 sind gegen die Quellen bestaetigt (`security/src/main/java/de/oopexpert/security/...`):

| Beobachtung | Quelle |
|---|---|
| Vergeben/Entziehen verlangt das Recht auf der Wurzel | `application/PermissionAndSecuredObjectHandler.grantPermission`: `guard.require(SecurityAction.PERMISSION_GRANT, rootTarget)` als erste Anweisung; `revokePermission` analog mit `PERMISSION_REVOKE` |
| Lesen von Zuordnungen verlangt das Recht auf der Wurzel | `getUsersWithAuthority`: `guard.require(PERMISSION_READ, rootTarget)`; `requireReadAccessTo(subjectId)` fuer fremde Subjekte ebenso |
| Rechte gelten strikt je Zielobjekt | `domain/service/SecurityAccessPolicy.isPermitted`: `permission.getTarget().equals(target)` |
| Eskalationspruefung "vergib nur, was du selbst hast" | `SecurityAccessPolicy.assertNoEscalation`: Administratoren ausgenommen, sonst muss der Akteur jedes atomare Recht der Autoritaet auf dem **Ziel** besitzen |
| Audit nennt bei Vergaben nur die Wurzel | `AccessGuard.record(...)` schreibt `target.typeId() + "#" + target.id()` des **Guard-Ziels** (Wurzel); `grantPermission`/`revokePermission` rufen kein `auditMutation` auf |
| Idempotentes Vergeben | `grantPermission` gibt eine vorhandene Berechtigung zurueck, bevor die Eskalationspruefung laeuft |

Nach `security/AGENTS.md` braucht jede neue Use-Case-Methode eine `SecurityAction`, den Guard als erste Anweisung und einen Eintrag fuer `UseCaseProtectionTest`. Die unten vorgeschlagenen Aenderungen 1 und 2 kommen **ohne neue Use-Case-Methode, ohne neues Persistenz-Schema und ohne Migration** aus.

### Vorschlag 1: Vergaberecht am Ziel oder an der Wurzel (zu 5.1)

- In `AccessGuard` eine Methode ergaenzen, die erlaubt, wenn die Aktion auf dem Zielobjekt **oder** auf der Wurzel erlaubt ist (z. B. `requireOnTargetOrRoot(action, target, rootTarget)`). Sie nutzt `check(...)` zweimal und schreibt **einen** Audit-Eintrag; als Audit-Ziel waere das konkrete Zielobjekt hilfreich (zu 5.4).
- `grantPermission`: `Objects.requireNonNull(command.target())` vor den Guard ziehen, dann `guard.requireOnTargetOrRoot(PERMISSION_GRANT, command.target(), rootTarget)`.
- `revokePermission`: Die Berechtigung muss zuerst gelesen werden, weil das Ziel erst daraus folgt. Bei unbekannter Id oder fehlendem Recht soll dieselbe Ablehnung kommen (`AccessDeniedException`), damit Ids nicht abgetastet werden koennen.
- Wurzelinhaber (Administrator, Variante A) bleiben unveraendert, weil der Wurzelzweig erhalten bleibt.

### Vorschlag 2: Delegationsrechte sind fuer Nicht-Administratoren nicht weitergebbar (zu 5.2, ohne Persistenz)

Statt einer Obergrenze je Rolle mit neuer Tabelle genuegt eine Regel in `SecurityAccessPolicy.assertNoEscalation`: Ein **Nicht-Administrator** darf keine Autoritaet vergeben oder entziehen, deren wirksame Rechte `SECURITY_PERMISSION_GRANT` oder `SECURITY_PERMISSION_REVOKE` enthalten (neue Ausnahme oder bestehende `PrivilegeEscalationException`).

Wirkung fuer CheckIt:
- Rolle `Manager` = `{CHECKIT_CLIENT_MANAGE, Inspector, PERMISSION_GRANT, PERMISSION_REVOKE, PERMISSION_READ}`; Rolle `Inspector` = `{CHECKIT_CLIENT_INSPECT}`.
- Ein Manager darf `Inspector` auf seinem Mandanten vergeben und entziehen (kein Delegationsrecht enthalten, das Recht am Ziel genuegt aus Vorschlag 1).
- Ein Manager darf `Manager` weder vergeben noch entziehen (enthaelt Delegationsrechte). Das schliesst die Hierarchie in der Bibliothek.
- Als Nebenwirkung wird auch die heutige Weitergabe einer Delegationsrolle auf der Wurzel durch Nicht-Administratoren verhindert; das ist fachlich gewollt, aendert aber das 1.0.0-Verhalten. Bitte pruefen, ob bestehende Tests oder Verbraucher davon abhaengen.
- Der Preis gegenueber 5.2: Die Regel ist fest (Delegationsrechte nie weitergebbar) und nicht je Rolle konfigurierbar. Reicht uns; die konfigurierbare Obergrenze (5.2) bleibt als spaetere Option.

### Vorschlag 3: Lesen je Ziel (zu 5.3, optional)

- `getUsersWithAuthority(authority, target)`: erlaubt, wenn `PERMISSION_READ` auf dem Ziel oder auf der Wurzel gehalten wird (gleiche Guard-Methode wie Vorschlag 1).
- Fuer die Benutzerauswahl bei der Zuordnung ist `getUsers()` (liefert Nicht-Administratoren nur das eigene Konto) nicht ausreichend. Falls ihr dafuer eine neue Use-Case-Methode wuenscht (z. B. Benutzer, denen ich auf Ziel T etwas vergeben darf, nur Name und Id), brauchte sie eine eigene `SecurityAction` und einen Eintrag fuer `UseCaseProtectionTest`. CheckIt waere auch mit einer eigenen Benutzerliste der Anwendung zufrieden; bitte Praeferenz nennen.

### Einordnung

Aufwand nach unserer Einschaetzung gering (zwei Guard-/Policy-Aenderungen plus Tests in `AccessGuardTest`, `SecurityAccessPolicyTest`, `SecurityApplicationServiceAccessTest` und ein End-to-End-Fall in `SecurityIntegrationTest`: Manager vergibt `Inspector@1` erlaubt, `Inspector@2` abgelehnt, `Manager@1` abgelehnt, Entziehen eines Managers abgelehnt, Administrator unveraendert). Semver: neue Faehigkeit, daher Minor (`1.1.0`) ueber Release Please. CheckIt startet bis dahin mit Variante B hinter einem Port.

## 6. Weitere Beobachtungen (unabhaengig vom Vorschlag, zur Information)

- `SecuritySeeder` setzt `allowedAuthorities` der Wurzel bei jedem Start auf `{Security Administrator}` zurueck (andere Typen blieben erhalten). Angepasste Wurzelfreigaben gehen damit verloren. Ein Zusammenfuehren statt Ueberschreiben waere hilfreich.
- Fehlerklassen unterscheiden sich je Adapter: fehlendes Geschaeftsobjekt ist in InMemory `NotFoundException`, in PostgreSQL `IllegalArgumentException("Business object is not available")`.
- `getRoles()`/`getRights()` liefern Normalbenutzern still eine leere Liste statt eines Fehlers; das erschwert die Fehlersuche.
- Bereits aus E1 bekannt: `createUser` setzt das Passwortwechsel-Flag nicht, es gibt keine administrative Sperre, Anmeldenamen sind case-sensitiv.

## 7. Fragen an die Bibliothek

1. Ist 5.1 so machbar, ohne die Sicherheitsgarantien (Eskalationspruefung, Mandantengrenze) zu schwaechen? Gibt es Gruende, warum das Vergaberecht bewusst nur auf der Wurzel liegt?
2. Welche Form fuer 5.2 passt zum Modell der Bibliothek (Obergrenze je Rolle, je Rolle und Typ, oder anderer Mechanismus)? Braucht es Schema-Migrationen in `sec_*`, und wie werden diese mit bestehenden Datenbanken ausgeliefert?
3. Koennen 5.3 und 5.4 mit in dieselbe Version, oder getrennt?
4. Welche Versionsnummer und welcher Zeitrahmen sind realistisch? CheckIt startet bis dahin mit Variante B hinter einem Port (`ClientAccessPort`) und wuerde danach nur den Adapter austauschen.
5. Wuenscht ihr von CheckIt Vertragstests als Beitrag? Unser Spike hat Experimente zu Eskalation, Mandantengrenze, Rolle-aus-Rolle und Loeschverhalten, die wir zur Verfuegung stellen koennten.

## 8. Erwartete Tests (Vorschlag)

- Manager mit Vergaberecht auf Mandant 1 vergibt/entzieht `Inspector@1`: erlaubt.
- Derselbe Manager auf Mandant 2: `PrivilegeEscalationException`/`AccessDeniedException`.
- Derselbe Manager vergibt `Manager@1` oder entzieht einen Manager: verweigert (5.2).
- Manager vergibt Administratorrolle oder Rolle auf Wurzel: verweigert.
- Inhaber des Wurzelrechts (wie 1.0.0) verhaelt sich unveraendert; Administrator unveraendert.
- Lesen je Ziel (5.3): sieht nur Berechtigungen auf eigenem Ziel.
- Audit enthaelt Benutzer, Autoritaet, Ziel (5.4).
- Mandant oder Benutzer loeschen entfernt Berechtigungen weiterhin.
