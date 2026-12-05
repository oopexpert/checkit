# E1 Login & Benutzerverwaltung – Technisches Design

Status: Entwurf des Architekten. Grundlage: `docs/workflow/00-masterplan/architecture.md` (Konventionen K1–K7, Abschnitt 3.6 „Was die Bibliothek kann“, ADR-06/07/15/16), E0 abgeschlossen, Stories `US-1.1` bis `US-1.6`.
Die Bibliotheksfähigkeiten wurden gegen `security:1.0.0` (lokal installierter Build, Schema 5) **in einem Spike nachgewiesen**, nicht nur aus der Dokumentation gelesen.

## 1. Ergebnis in Kurzform

- **Erfüllbar wie geschrieben:** US-1.2, US-1.3, US-1.4, US-1.6 sowie US-1.1 bis auf AC7, US-1.5 bis auf „Sperren/Entsperren“.
- **Technisch nicht erfüllbar mit `security:1.0.0`:**
  1. **US-1.1 AC7** (eigene Meldung für „gesperrten Benutzer“): Die Bibliothek kennt **keine administrative Sperre**, nur die automatische Anmeldesperre (5 Fehlversuche in 15 min ⇒ 15 min Sperre je Konto), und liefert dabei absichtlich **dieselbe** `LoginException` wie bei falschem Passwort bzw. unbekanntem Namen (Schutz vor Benutzer-Erkennung). Eine eigene Meldung ist nicht herleitbar.
  2. **US-1.5 Sperren/Entsperren** (AC2, AC3, AC8, Status „Aktiv/Gesperrt“ in AC1, Sperraktion in AC7, Teile von AC9–AC11): Es gibt weder `lockUser/unlockUser` noch einen Sperrstatus in `UserView`. Eine Sperre in der Anwendung nachzubauen (eigene Tabelle + Prüfung bei der Anmeldung) wäre eine **eigene Zugriffslogik neben der Bibliothek** und ist ausgeschlossen. „Passwort zurücksetzen“ ist dagegen vollständig erfüllbar.
- Vermerk in den Story-Dateien (Verlauf) für US-1.1 und US-1.5 ist gesetzt; **Neuschnitt-Vorschläge** siehe Abschnitt 3. **Entscheidung (Product Owner, 2026-12-05, Auftraggeber akzeptiert):** Vorschläge umgesetzt – US-1.1 AC7/AC1 angepasst; US-1.5 ist jetzt „Benutzer-Passwort zurücksetzen" (Datei `US-1.5-passwort-zuruecksetzen.md`, neu nummerierte Kriterien AC1–AC8); Sperren/Entsperren als Backlog-Story `US-1.7` (Draft). Alle AC-Nummern in den Abschnitten 3 und 6 unten beziehen sich auf die **neue** Nummerierung (Zuordnung alt → neu im Verlauf von US-1.5).
- Zusatzarbeit gegenüber der Story-Annahme (kein Neuschnitt, nur Aufwand): `createUser` setzt das Passwortwechsel-Flag nicht ⇒ Workaround (Abschnitt 2, Frage 1/3).

## 2. Antworten auf die offenen Fragen des Product Owners

**(1) Initialpasswort des Seed-Administrators.** `SecurityConfig.withInitialAdminPassword(String)` nimmt ein vorgegebenes Passwort (nur „nicht leer“ geprüft). Es wirkt **nur beim ersten Anlegen**; bei jedem weiteren Start wird es ignoriert und ein geänderter Passwortzustand nie überschrieben (Idempotenz = US-1.1 AC3, verifiziert, auch gegen PostgreSQL). Ohne Vorgabe erzeugt die Bibliothek ein 20-stelliges Zufallspasswort, das sie nur über `assembly.initialAdminPassword()` herausgibt – es darf nie geloggt werden und erreicht im Container niemanden. Die Umgebungsvariable `SECURITY_ADMIN_PASSWORD` liest **nicht** die Bibliothek (nur ihre CLI); die Anwendung liest sie und übergibt sie. **Festlegung:** `SECURITY_ADMIN_PASSWORD` ist Pflicht (Compose bricht ohne Wert ab; `Settings.requireAll()` prüft zusätzlich ≥ 12 Zeichen, Meldung nennt nur den Variablennamen). Das Konto ist als „Passwortwechsel erforderlich“ markiert; Anmeldename ist **fest `security_admin`** (`SecurityDefaults.ADMIN_USERNAME`, nicht konfigurierbar, nicht umbenennbar, nicht löschbar). **Demo-Weg:** Betreiber legt `.env` aus `.env.example` an (Dummy-Wert dort sichtbar markiert), meldet sich mit `security_admin` + diesem Wert an, wird zum Wechsel gezwungen; nichts wird ausgegeben (kein Log, keine Antwort). Nach dem ersten Passwortwechsel darf der Wert in `.env` durch einen beliebigen Dummy ersetzt werden (muss nichtleer bleiben).

**(2) Migrationen vs. `sec_*`.** Entschieden und verifiziert (Architektur 3.5): Flyway zuerst (nur Anwendungstabellen), danach legt/prüft die Bibliothek `sec_*` selbst; ein Schema, ein Pool; kein Flyway-Skript berührt `sec_*`/`security_*`. Umgekehrte Reihenfolge scheitert in Flyway. Test: `StartupOrderIT` (neu in US-1.1: beide Reihenfolgen, zweiter Start idempotent; E0 prüft schon `FlywayMigrationsIT`).

**(3) Bibliotheksfähigkeiten für US-1.1 bis 1.6** (alle verifiziert; Detailtabelle in Architektur 3.6):

| Thema | Ergebnis |
|---|---|
| Passwortwechsel-Zwang | Bibliothek erzwingt ihn für alle Aktionen außer `login/logout/currentLogin/changeOwnPassword` (`PasswordChangeRequiredException`). Flag des eigenen Kontos ist nur per Probe `getUser(eigeneId)` erkennbar. Seed-Admin: Flag gesetzt. **Neue Benutzer: Flag nicht gesetzt** – Workaround `createUser` + `updateUser(Name, gleiches Passwort)` (setzt Flag, weil Ziel ≠ Akteur), bei Fehler im zweiten Schritt Kompensation `deleteUser`. |
| Sperren/Entsperren | nicht vorhanden (siehe Abschnitt 1). |
| Admin-Passwort-Reset | `updateUser(id, name, newPassword)` durch Administrator: sofort gültig, Flag gesetzt; danach **muss** `revokeUserCliSessions(id)` aufgerufen werden, sonst bleiben alte Sitzungen gültig. |
| Passwortrichtlinie | ≥ 8 Zeichen, nicht nur Leerraum, keine Obergrenze. Anwendung ergänzt: ≤ 128 Zeichen, eigene Fehlercodes (Architektur 3.6/ADR-15), Vertragstest pinnt die 8. |
| Anmeldename-Regeln | Bibliothek: nichtleer, ≤ 30 Zeichen, **Groß-/Kleinschreibung unterscheidend**, beliebige Zeichen. Anwendung: `[a-z0-9][a-z0-9._-]{2,29}`, Kleinschreibung erzwungen (Anlegen **und** Anmelden normalisieren), `new` reserviert. |
| Brute-Force-Schutz | Standard 5/15 min/15 min je Konto (nicht je IP), Zustand in der Datenbank; alle Fehlschläge gleiche Meldung. Konfiguration bleibt Standard. |
| Sitzungsverhalten | Sperre: n. a. Reset: nach `revokeUserCliSessions` ungültig (nächste Anfrage `401`). Löschen: Token wird beim nächsten `authenticate` verworfen (Benutzer existiert nicht mehr) ⇒ `401 SESSION_EXPIRED`. Eigenes Passwort ändern: andere Sitzungen desselben Benutzers **bleiben** gültig (Bibliotheksgrenze). |
| Löschen-Folgen | Konto, Mitgliedschaften, Berechtigungen entfernt; Name wieder vergebbar; Audit läuft in der Bibliothek (nur Log/`sec_audit_events`, keine UI). |
| Letzter-Admin-Schutz | Bibliothek: `LastAdminDeleteException`; Seed-Admin zusätzlich `SystemObjectProtectedException`. In E1 über HTTP **nicht erreichbar** (nur der Seed-Admin ist Administrator und geschützt; ein anderer Administrator kann den letzten nie löschen, nur dieser sich selbst, und das blockiert vorher `OWN_ACCOUNT_PROTECTED`). Absicherung auf Bibliotheksebene mit zweitem Administrator (Abschnitt 6, US-1.6). Selbstschutz „eigenes Konto“ ist eine Anwendungsregel (`OWN_ACCOUNT_PROTECTED`), keine Rechtelogik. |

**(4) Nicht erfüllbare Kriterien:** US-1.1 AC7 und US-1.5 (Sperren/Entsperren) – Neuschnitt-Vorschlag in Abschnitt 3. Alles andere ist erfüllbar; Abweichungen im Wortlaut (z. B. Anmeldename-Länge 3–30 statt „200 Zeichen“ in UX7 von US-1.4: das Feld bricht lange Eingaben ohne Layoutfehler um, die Obergrenze lehnt sie mit Feldfehler ab) sind keine Story-Änderung.

**(5) Sitzungsdauer, CSRF-Token.** Sitzung **8 h absolut** (keine Verlängerung, Bibliothek bietet sie nicht); nach Ablauf `401 SESSION_EXPIRED` ⇒ Hinweis „Ihre Sitzung ist abgelaufen …“ (US-1.2 AC4), nur wenn vorher ein Cookie vorhanden war. CSRF-Token wird auch **vor** der Anmeldung über `GET /api/auth/session` ausgeliefert (zustandsloser HMAC-Token an ein Browser-Cookie gebunden, nach Anmeldung zusätzlich an die Sitzung; Anmelden/Abmelden rotieren, Antwort enthält den neuen Wert); Details Architektur 3.6.

**(6) Technische Festlegungen:** Statusendpunkt `/api/health` bleibt anonym und unverändert (`PUBLIC`, nie Kontextbindung, funktioniert bei ausgefallener Datenbank). Ports/Zeitlimit/Start/Proxy unverändert aus E0. **Adresse der Benutzer-Detailansicht:** `/users/<anmeldename>` (Name ist durch die Regel URL-sicher und eindeutig, nie eine ID); API `/api/users/<anmeldename>`. **Anlegen als eigene Seite** `/users/new` (eigene Adresse, `useBlocker` für „Eingaben verwerfen?“; der Anmeldename `new` ist reserviert); Dialog nur für Bestätigungen (Löschen, Zurücksetzen-Bestätigung falls gewünscht).

## 3. Änderungen an Stories / Neuschnitt-Vorschläge

*Stand 2026-12-05: Alle Vorschläge dieses Abschnitts sind vom Auftraggeber akzeptiert und vom Product Owner in den Story-Dateien umgesetzt (US-1.1 AC1/AC7 geändert; US-1.5 geteilt, neu nummeriert; US-1.7 als Backlog-Story angelegt). Die Tabelle bleibt als Begründung erhalten.*

| Story | Befund | Vorschlag an den Product Owner |
|---|---|---|
| **US-1.1** | AC7 technisch nicht erfüllbar (siehe 1). AC1 „Anmeldename aus der Konfiguration“: Name ist fest `security_admin` (Bibliothek), nur das Passwort ist Konfiguration – inhaltlich kein Hindernis. | AC7 ersetzen durch: *Given ein Konto ist nach mehreren Fehlversuchen vorübergehend gesperrt, When der Benutzer korrekte Zugangsdaten eingibt, Then erscheint dieselbe Meldung wie bei falschen Zugangsdaten („Anmeldename oder Passwort ist falsch.“), es entsteht keine Sitzung; die Anmeldeseite nennt stets den Hinweis „Nach mehreren Fehlversuchen wird das Konto vorübergehend gesperrt.“* (Hinweis ist statischer Text, verrät keine Kontoexistenz). AC1: „Anmeldename `security_admin` (fest)“ statt „aus der Konfiguration“. |
| **US-1.5** | Sperren/Entsperren nicht erfüllbar (siehe 1). | **Teilen:** (a) **US-1.5 „Passwort zurücksetzen“** (bestehende Detailansicht unter `/users/<name>`: Anmeldename als Überschrift, Text „Passwortwechsel ausstehend“/„Passwort gesetzt“ statt „Aktiv/Gesperrt“, Aktion „Passwort zurücksetzen“ mit Bestätigungshinweis, Sitzungen enden, Selbstschutz, Berechtigungs-/Nicht-gefunden-/Fehler-Kriterien) – sofort umsetzbar; (b) **neue Story „Benutzer sperren/entsperren“** in den Backlog, Voraussetzung: Erweiterung der Bibliothek (Sperrstatus in `UserView`, `lockUser/unlockUser`, Sitzungen enden, Anmeldemeldung) durch den Auftraggeber (neue Bibliotheksversion nur auf ausdrückliche Anweisung). Nicht empfohlen: Sperre durch „Zufallspasswort setzen + Sitzungen beenden“ nachbilden (kein sichtbarer Sperrstatus, Entsperren = neues Passwort vergeben). |
| US-1.4 | AC11 (Erstlogin neuer Benutzer) nur per Workaround erfüllbar (kein Neuschnitt). AC7/AC8 durch Anwendungsregeln (ADR-15) erfüllbar. | keine Änderung |
| US-1.6 | AC5 „Name neu vergebbar“ bestätigt; AC7 nur auf Bibliotheksebene testbar (wie in der Story vorgesehen). | keine Änderung |
| US-1.2, US-1.3 | erfüllbar. US-1.3-Notiz beantwortet: Zwang ja (Bibliothek), andere Sitzungen enden **nicht**. | keine Änderung |
| INDEX | Titel/Status von US-1.5 nach Neuschnitt anpassen. | erledigt durch Product Owner (2026-12-05) |

## 4. Gemeinsame technische Bausteine (Neuanlagen in E1, vor allem in US-1.1)

**Backend (Packages laut Architektur 3.2)**

| Paket | Klassen (neu) |
|---|---|
| Wurzel (Ports) | `DataSourcePort` (`DataSource dataSource()`; `HikariDatabaseAccess` aus E0 erbt davon), `AuthenticationPort`, `UserAdministrationPort` |
| `domain` | `Username` (Wertobjekt: Normalisierung, Regel, reserviert `new`), `PasswordPolicy`, `AuthenticatedUser(username, passwordChangeRequired, canManageUsers)`, `User(username, passwordChangeRequired)`, `SessionToken` (Wrapper, `toString()` maskiert), `FieldError`, `Validation` (Sammler), Ausnahmen mit stabilem `code()`: `ValidationException`, `AuthenticationFailedException`, `NotAuthenticatedException`, `PasswordChangeRequiredException`, `AccessDeniedException`, `UserNotFoundException`, `AlreadyExistsException`, `OwnAccountProtectedException`, `SystemUserProtectedException`, `LastAdministratorException` |
| `application` | `SessionContext` (`bind(token)`, `unbind()`), `AuthService`, `UserAdministrationService`, `PolicyService` |
| `adapters.outbound.security` | `LibrarySecurity` (Profil `prod`; baut `SecurityAssembly`, hält `SecurityUseCase` und `SessionTokenPort`; Test-Subklasse mit schnellem Hasher), `LibraryAuthentication extends AuthenticationPort`, `LibraryUserAdministration extends UserAdministrationPort`, `SecurityExceptionTranslator` (Bibliotheksausnahme → Domänenausnahme, Feldschlüssel `benutzername→username`, `passwort→newPassword/initialPassword`, `altesPasswort→currentPassword`) |
| `adapters.inbound.http` | `ApiAccess` (`RouteRole`: `PUBLIC`, `SESSION_OPTIONAL`, `SESSION_REQUIRED`), `SecurityContextWrapper`, `SessionCookies`, `CsrfProtection`, `OriginGuard`, `AuthController`, `UserController`, `PolicyController`; `ExceptionMapper` aus E0 erweitert |
| `bootstrap` | `ApplicationRoot`: Schritt „Sicherheit initialisieren“ nach `migrate` und vor HTTP |

`SecurityContextWrapper` (Kernstück R1, in `HttpServer` über `config.router.handlerWrapper` eingehängt): Für `PUBLIC` nichts binden; sonst Token aus Cookie `checkit_session` lesen; `SESSION_REQUIRED` ohne gültige Bindung ⇒ `401` (`SESSION_EXPIRED` wenn Cookie vorhanden, sonst `NOT_AUTHENTICATED`; bei Ablauf Cookie löschen); `try { handler } finally { sessionContext.unbind(); }` – `unbind` löst Thread-Kontext (`useCase.logout()`) und `tokens.authenticate(null)`, **widerruft aber nie** (Widerruf geschieht nur explizit beim Abmelden).

**Frontend (neu, vor allem US-1.1/1.2):** `api/client.ts` (CSRF, Fehlerabbildung), `api/auth.ts`, `api/users.ts`, `api/policies.ts`; `auth/AuthProvider.tsx` (Zustand `loading | anonymous | authenticated`, `refresh()` über `GET /api/auth/session`, bei `pageshow` mit `persisted` neu laden), `auth/guards.tsx` (`RequireAuth`, `RequirePasswordChanged`, `RequirePermission`); Komponenten `AppFrame`, `SkipLink`, `FormField`, `ErrorNotice`, `ConfirmDialog`, `useSubmit` (verhindert Doppelsendung); `safeReturnPath(from)` (nur Pfade, die mit `/` beginnen, nicht mit `//` oder `/\`; sonst `/`).

**Routen**

| Adresse | Zugriff | Seite |
|---|---|---|
| `/status` | öffentlich | Statusseite (E0) |
| `/login` | öffentlich; angemeldet ⇒ `/` (bzw. `/password`) | Anmelden |
| `/password` | angemeldet, nur bei ausstehendem Wechsel (sonst `/`) | „Neues Passwort festlegen“ |
| `/` | angemeldet, Wechsel erledigt | Start |
| `/account` | angemeldet, Wechsel erledigt | Mein Konto |
| `/users`, `/users/new`, `/users/:username` | `manageUsers` | Benutzerliste, Anlegen, Detail |
| (jede andere) | – | „Seite nicht gefunden“ (US-1.2); fehlende Berechtigung: Seite „Keine Berechtigung“ unter derselben Adresse |

Ausstehender Passwortwechsel: alle geschützten Routen leiten auf `/password`; der Rahmen zeigt dort nur „Angemeldet als …“ und „Abmelden“.

## 5. API-Verträge (E1)

Alle Änderungsanfragen (POST/DELETE) senden `X-CSRF-Token`; Fehler im Problem-Format aus Architektur 3.7. Cookies: `checkit_session` (HttpOnly, SameSite=Strict, Max-Age 28800), `checkit_csrf` (HttpOnly, SameSite=Strict, Sitzungscookie).

| Methode, Pfad | Zugriff | Erfolg | Wichtige Fehler |
|---|---|---|---|
| `GET /api/health` | PUBLIC | 200/503 (E0) | – |
| `GET /api/policies` | PUBLIC | 200 | – |
| `GET /api/auth/session` | SESSION_OPTIONAL | 200 | – (setzt `checkit_csrf`, falls fehlend) |
| `POST /api/auth/login` | SESSION_OPTIONAL | 200 | 401 `LOGIN_FAILED`; 422 `USERNAME_REQUIRED`/`PASSWORD_REQUIRED`; 403 `CSRF_INVALID` |
| `POST /api/auth/logout` | SESSION_OPTIONAL | 200 (idempotent) | 403 `CSRF_INVALID` |
| `POST /api/auth/password` | SESSION_REQUIRED (auch bei ausstehendem Wechsel) | 204 | 422 (Feldfehler), 401 |
| `GET /api/users` | SESSION_REQUIRED + manageUsers | 200 | 401, 403 `PASSWORD_CHANGE_REQUIRED`/`FORBIDDEN` |
| `POST /api/users` | wie oben | 201 + `Location` | 422, 409 `USER_ALREADY_EXISTS` |
| `GET /api/users/{username}` | wie oben | 200 | 404 `USER_NOT_FOUND` |
| `POST /api/users/{username}/password-reset` | wie oben | 204 | 422, 404, 409 `OWN_ACCOUNT_PROTECTED` |
| `DELETE /api/users/{username}` | wie oben | 204 | 404, 409 `OWN_ACCOUNT_PROTECTED`/`SYSTEM_USER_PROTECTED`/`LAST_ADMINISTRATOR` |

Beispiele:

```http
GET /api/auth/session            (kein Cookie)
200 { "authenticated": false, "sessionExpired": false, "csrfToken": "k3Jx…" }

GET /api/auth/session            (Cookie vorhanden, aber Token abgelaufen)
200 { "authenticated": false, "sessionExpired": true,  "csrfToken": "…" }   + Set-Cookie: checkit_session=; Max-Age=0

POST /api/auth/login   X-CSRF-Token: k3Jx…   { "username": "security_admin", "password": "…" }
200 { "user": { "username": "security_admin", "passwordChangeRequired": true,
                 "permissions": { "manageUsers": false } }, "csrfToken": "p9Qa…" }
    Set-Cookie: checkit_session=<opak>; Path=/; Max-Age=28800; HttpOnly; SameSite=Strict

POST /api/auth/login   (falsches Passwort, unbekannter Name, gesperrtes Konto – nicht unterscheidbar)
401 { "type":"about:blank", "status":401, "code":"LOGIN_FAILED", "requestId":"…" }

POST /api/auth/password   { "currentPassword": "…", "newPassword": "kurz" }
422 { "status":422, "code":"VALIDATION_FAILED", "fieldErrors":[
       { "field":"newPassword", "code":"PASSWORD_TOO_SHORT", "params":{ "min":8 } } ] }

POST /api/users   { "username": "anna", "initialPassword": "…" }
201 Location: /api/users/anna   { "username": "anna", "passwordChangeRequired": true }
409 { "status":409, "code":"USER_ALREADY_EXISTS",
      "fieldErrors":[ { "field":"username", "code":"USERNAME_TAKEN" } ] }

GET /api/users
200 { "users": [ { "username": "anna", "passwordChangeRequired": true, "self": false },
                 { "username": "security_admin", "passwordChangeRequired": false, "self": true } ] }

GET /api/policies
200 { "username": { "minLength": 3, "maxLength": 30, "pattern": "[a-z0-9][a-z0-9._-]*" },
      "password": { "minLength": 8, "maxLength": 128 } }

403 { "status":403, "code":"CSRF_INVALID", … }          (Token fehlt/falsch/Origin unzulässig)
403 { "status":403, "code":"PASSWORD_CHANGE_REQUIRED", … }
```

**Fehlercodes (HTTP-Ebene):** `BAD_REQUEST` 400, `NOT_AUTHENTICATED` 401, `SESSION_EXPIRED` 401, `LOGIN_FAILED` 401, `FORBIDDEN` 403, `CSRF_INVALID` 403, `PASSWORD_CHANGE_REQUIRED` 403, `NOT_FOUND` 404, `USER_NOT_FOUND` 404, `USER_ALREADY_EXISTS` 409, `OWN_ACCOUNT_PROTECTED` 409, `SYSTEM_USER_PROTECTED` 409, `LAST_ADMINISTRATOR` 409, `PAYLOAD_TOO_LARGE` 413, `UNSUPPORTED_MEDIA_TYPE` 415, `VALIDATION_FAILED` 422, `INTERNAL_ERROR` 500, `SERVICE_UNAVAILABLE` 503 (Ursachenkette enthält `SQLException`).
**Feldfehlercodes:** `USERNAME_REQUIRED`, `USERNAME_TOO_SHORT{min}`, `USERNAME_TOO_LONG{max}`, `USERNAME_INVALID_CHARS`, `USERNAME_RESERVED`, `USERNAME_TAKEN`, `PASSWORD_REQUIRED`, `PASSWORD_TOO_SHORT{min}`, `PASSWORD_TOO_LONG{max}`, `CURRENT_PASSWORD_REQUIRED`, `CURRENT_PASSWORD_WRONG`, `PASSWORD_UNCHANGED`, Rückfall `INVALID`. Feldnamen: `username`, `password`, `currentPassword`, `newPassword`, `initialPassword`, `newInitialPassword`.
**Reihenfolge der Prüfungen bei Verwaltungsendpunkten:** angemeldet (401) → Passwortwechsel erledigt (403, durch die Bibliothek) → „darf Benutzer verwalten“ (403 `FORBIDDEN`, unabhängig von der Existenz der Ressource) → Eingabevalidierung (422) → Fachprüfungen (404/409). Anmeldung selbst wendet die Namensregel nicht an (nur trimmen, kleinschreiben, Länge ≤ 128), damit keine Regeln preisgegeben werden.

## 6. Arbeitspakete je Story

Reihenfolge: **US-1.1 → US-1.2 → US-1.3 → US-1.4 → US-1.5 (nach Neuschnitt) → US-1.6** (US-1.7 Sperren/Entsperren: Backlog, nicht Teil von E1). Jede Story endet mit grünem `mvn test` und `npm test`/`typecheck`/`build` und der Prüfung der Kriterien gegen die Story-Datei.

### US-1.1 Anmelden mit dem Start-Administrator (größte Story)

Arbeitspakete in dieser Reihenfolge:

1. **Fehlermodell:** `FieldError`, `Validation`, Domänenausnahmen mit `code()`, `ExceptionMapper`-Erweiterung (Statuszuordnung, `InvocationTargetException`-Entpacken, `SQLException` ⇒ 503), `Username`, `PasswordPolicy`, `GET /api/policies`. (Wird von allen folgenden Stories genutzt.)
2. **Konfiguration/Compose:** `Settings` um `SECURITY_ADMIN_PASSWORD`, `CHECKIT_ALLOWED_ORIGINS`, `CHECKIT_COOKIE_SECURE`, `CHECKIT_CSRF_SECRET` erweitern; `.env.example` und Compose-Umgebung ergänzen (`SECURITY_ADMIN_PASSWORD` Pflicht mit `:?`-Hinweis).
3. **Sicherheitsadapter:** `DataSourcePort`, `LibrarySecurity` (`SecurityConfig.defaults().withInitialAdminPassword(pw).withDataSource(ds)`; Standardwerte der Anmeldesperre; Ausgabe von `initialAdminPassword()` wird **nicht** verwendet/geloggt), `LibraryAuthentication` (`login`: `useCase.login` + `tokens.issueToken(8 h)`; `bind`: `tokens.authenticate`; `currentUser`: Probe `getUser(eigeneId)` + `canManageUsers`; `logout`: `tokens.revoke`), `SecurityExceptionTranslator`; `ApplicationRoot`-Schritt „Sicherheit initialisieren“.
4. **HTTP-Sicherheit:** `ApiAccess`, `SecurityContextWrapper`, `SessionCookies`, `CsrfProtection` + `OriginGuard` (`before`-Handler für Änderungsmethoden auf `/api/`), `AuthController`: `GET /api/auth/session`, `POST /api/auth/login`.
5. **Frontend:** `api/client.ts`, `auth/*`, `LoginPage` (Felder Anmeldename `autocomplete="username"`, Passwort `current-password`; Pflichtfeldprüfung ohne Anfrage; Fehlerzustände AC6/AC8/AC12; Ladezustand „Anmeldung läuft…“; Doppelsendung verhindert; Fokus auf Passwortfeld/erstes Fehlerfeld; Hinweistext zur Anmeldesperre), `StartPage` (minimal), Routen/Guards, `/login`-Weiterleitung bei bestehender Sitzung (AC11), i18n-Schlüsselgruppen `auth.*`, `errors.*`.
6. **Tests** (Backend): `UsernameTest`, `PasswordPolicyTest`; `AuthServiceTest` (Fakes); `SecurityExceptionTranslatorTest`; `LibrarySecurityContractTest` (In-Memory **und** PostgreSQL: Seed-Admin mit Flag, Idempotenz, 7/8 Zeichen, Groß-/Kleinschreibung, 5. Fehlversuch sperrt, `createUser` setzt kein Flag/`updateUser` setzt es, Token-Ablauf/-Widerruf, Löschen ⇒ `authenticate` false); `CsrfProtectionTest`, `SessionCookiesTest`, `SecurityContextWrapperTest` (Unit: `unbind` auch bei geworfener Ausnahme und bei 401); `SeedAdminIT` (AC1–AC3: Administrator existiert genau einmal, zweiter Start (neue Assembly auf derselben DB) ohne zweiten Admin und ohne Überschreiben; AC2: Passwort nicht in Log-Datei (`org.slf4j.simpleLogger.logFile`), nicht in Antworten inkl. `/api/health`); `AuthApiIT` (AC4–AC6, AC8, AC9, AC10, AC12, AC15 gegen echtes HTTP + PostgreSQL); **`SecurityContextIsolationIT` (AC13/R1):** zwei angemeldete Benutzer + anonym, ≥ 400 gemischte parallele Anfragen auf wiederverwendeten Threads (Muster im Spike verifiziert), darunter fehlschlagende (422/404/401) – jede Antwort zeigt genau die eigene Identität (`GET /api/auth/session`), eine anonyme Anfrage nach angemeldeten sieht keine Identität; ArchUnit-Ergänzung: nur `adapters.outbound.security` importiert `de.oopexpert.security..`, Wurzelpackage und `application` nie.
7. **Tests** (Frontend): `LoginPage.test.tsx` (AC4–AC9, AC14; axe; Tastatur: Enter sendet), `AuthProvider.test.tsx` (Zustandswechsel, Umleitungen AC10/AC11), `client.test.ts` (CSRF-Header, Fehlerabbildung).

Hinweise: Nach `login` wird das alte Token (falls Cookie vorhanden) widerrufen; Antwort enthält neues `csrfToken`. `StartPage` zeigt „Angemeldet als <name>“ (UX7). Anmeldung blockiert nie die Statusseite (AC15).

### US-1.2 Abmelden, Rahmen, Sitzungs-/Fehlerverhalten

1. **Backend:** `POST /api/auth/logout` (revokiert Token falls vorhanden, löscht beide Cookies/rotiert CSRF, `200 { csrfToken }`, idempotent); Tests: `AuthApiIT` (AC1/AC2 – altes Token danach `401 NOT_AUTHENTICATED`, AC5 – Abmelden ohne/mit falschem Token `403`, lesende Anfragen ändern nie Zustand), Unit für Cookie-Löschung.
2. **Frontend:** `AppFrame` (Kopf mit Anwendungsname, `<nav aria-label>` mit „Start“, „Angemeldet als …“, Schaltfläche „Abmelden“ (Button, nicht Link), Skip-Link, `<main id>`), `PageHeading` (Fokus nach Seitenwechsel), `NotFoundPage`, `ForbiddenPage` („Keine Berechtigung“, Link „Zur Startseite“), `ErrorNotice` (AC5/AC8 Texte), `useSubmit`; Rückkehradresse (`state.from`, `safeReturnPath`), Hinweis „Sitzung abgelaufen“ (`401 SESSION_EXPIRED` aus beliebiger Aktion ⇒ `AuthProvider` setzt `expired`, Weiterleitung nach `/login` mit `from`), `pageshow`-Neuladen gegen Zurück-Navigation (AC2), Doppelklick-Schutz (AC10).
3. **Tests:** `AppFrame.test.tsx`, `guards.test.tsx` (Umleitung mit Rückkehr, externe Ziele werden verworfen), `LoginPage.test.tsx` (Hinweis abgelaufen), `NotFoundPage`/`ForbiddenPage` (axe), `client.test.ts` (CSRF_INVALID-/5xx-Texte). Nicht automatisch belegbar: Screenreader, 200 %-Zoom, Kontrast – manuell dokumentieren.

### US-1.3 Passwort ändern (Erstlogin-Zwang, „Mein Konto“)

1. **Backend:** `POST /api/auth/password` (`SESSION_REQUIRED`, **auch** bei ausstehendem Wechsel – `changeOwnPassword` erlaubt die Bibliothek); `AuthService.changePassword`: Vorabprüfung (`currentPassword` nichtleer, neues Passwort Länge 8–128, neues ≠ altes) mit Feldfehlern, dann Bibliothek; Übersetzung `altesPasswort` ⇒ `CURRENT_PASSWORD_WRONG`. Tests: `AuthServiceTest`, `AuthApiIT` (AC1–AC4: Anmeldung mit Initialpasswort ⇒ jede andere geschützte Anfrage `403 PASSWORD_CHANGE_REQUIRED`, `GET /api/auth/session` und Abmelden erlaubt, nach Wechsel altes Passwort ⇒ `LOGIN_FAILED`, neues ok; AC9–AC12 Feldfehler; AC14 Passwort nie in Log/Antwort/Adresse).
2. **Frontend:** gemeinsame Komponente `ChangePasswordForm` (Felder „Aktuelles Passwort“, „Neues Passwort“, „Neues Passwort wiederholen“ (nur Client-Prüfung, nicht gesendet), Hilfetext aus `GET /api/policies` vor dem Fehler, Passwortfelder nach Serverfehler leeren, Erfolgstext nahe der Schaltfläche **nur** unter „Mein Konto“ und angesagt, bleibt bis zur nächsten Aktion); Seiten `/password` (Überschrift „Neues Passwort festlegen“, Hinweistext, kein Abbrechen, nach Erfolg `refresh()` und Weiterleitung auf `/`, Fokus auf `h1`) und `/account` („Mein Konto“, Anmeldename nur lesend, Navigationspunkt für jeden Angemeldeten); Guards (AC2/AC3), „Eingaben gehen ohne Rückfrage verloren“ (AC7: kein `useBlocker` hier).
3. **Tests:** `ChangePasswordForm.test.tsx` (AC8–AC13, AC15, axe, Fokus), `PasswordPages.test.tsx` (AC1–AC6 mit Router: Zwang, Umleitung, Abmelden bleibt möglich).

### US-1.4 Benutzerliste und Benutzer anlegen

1. **Backend:** `UserAdministrationPort`/`LibraryUserAdministration` (`list`, `find`, `create`), `UserAdministrationService` (`requireUserManager()` zuerst; Liste alphabetisch nach Anmeldename ohne Groß-/Kleinschreibung; `self` markiert), `UserController`: `GET /api/users`, `POST /api/users`, `GET /api/users/{username}`. `create`: Validierung (`Username`, `PasswordPolicy`, Fehler gesammelt) → `createUser` → `updateUser(gleiches Passwort)` (Flag) → bei Fehler Kompensation `deleteUser`; `UserAlreadyExistsException` ⇒ `409 USER_ALREADY_EXISTS` mit Feldfehler `USERNAME_TAKEN`. Tests: `UserAdministrationServiceTest` (Fakes: kein Recht ⇒ 403, Reihenfolge der Prüfungen, Kompensation), `UserApiIT` (AC1: Administrator 200, einfacher Benutzer `403` für Liste **und** Anlegen, anonym `401`; AC2 Sortierung; AC6 neuer Benutzer in Liste; AC7–AC9 Feldfehler; AC8 Duplikat inkl. Großschreibung („Anna“ ⇒ als `anna` normalisiert ⇒ 409); AC11 neuer Benutzer meldet sich mit Initialpasswort an ⇒ Zwang, danach nur „Start“/„Mein Konto“; AC14 Passwort nie in Antwort/Log/Liste).
2. **Frontend:** `UsersPage` (Tabelle mit echter Semantik, Spalte „Anmeldename“, „(Sie)“, Zählung „n Benutzer“ mit Bezugswort, Lade-/Fehler-/Leerzustand angesagt, Schaltfläche „Benutzer anlegen“ an fester Stelle über der Liste, Markierung „Neu angelegt“ nach Rückkehr (Router-State, kein Persistieren), Fokus auf neuem Eintrag), `UserCreatePage` auf `/users/new` (Felder „Anmeldename“, „Initialpasswort“, Hilfetexte aus `/api/policies` und fester Satz zur Folge (AC10), „Abbrechen“ + `useBlocker`-Rückfrage „Eingaben verwerfen?“ mit sicherer Voreinstellung „Weiter bearbeiten“, `beforeunload`), Navigationspunkt „Benutzer“ nur mit `manageUsers`, `ForbiddenPage` bei Direktaufruf.
3. **Tests:** `UsersPage.test.tsx` (AC2–AC4, UX1/UX3/UX4, 200-Zeichen-Eingabe ohne Layoutbruch), `UserCreatePage.test.tsx` (AC5–AC13, Rückfrage, Doppelsendung), Navigationstest für Nicht-Administrator (AC1).

### US-1.5 „Benutzer-Passwort zurücksetzen" (mit Benutzerdetail; AC-Nummern = neue Nummerierung)

Neuschnitt vom Product Owner entschieden (2026-12-05). Umsetzbar ohne Sperren:

1. **Backend:** `UserAdministrationService.resetPassword`: `requireUserManager()`; `OWN_ACCOUNT_PROTECTED` bei eigenem Konto (Vergleich mit angemeldetem Namen); Passwortregel; `updateUser(id, name, newPassword)` ⇒ Flag gesetzt; danach `revokeUserCliSessions(id)`; `404 USER_NOT_FOUND` bei zwischenzeitlich gelöschtem Benutzer (AC7). Endpunkt `POST /api/users/{username}/password-reset`. Tests: `UserAdministrationServiceTest`, `UserApiIT` (AC2: neues Passwort gilt, altes nicht, nächste Anmeldung erzwingt Wechsel, **bestehende Sitzung des Benutzers danach `401`**; AC3 Feldfehler; AC5 eigenes Konto ⇒ 409; AC6 Berechtigung; AC8).
2. **Frontend:** `UserDetailPage` unter `/users/:username` (Überschrift = Anmeldename, Link „Zur Benutzerliste“, Text zum Passwortzustand statt Sperrstatus, Abschnitt „Passwort“ mit Formular „Passwort zurücksetzen“ (Hilfetext zu Wechselpflicht und Sitzungsende **vor** der Aktion, Bestätigungstext nach Erfolg nahe der Aktion, angesagt, bleibt), eigenes Konto: Text „Ihr eigenes Passwort ändern Sie unter Mein Konto.“ mit Link statt Aktion); Nicht-gefunden-Zustand mit Link zur Liste.
3. **Tests:** `UserDetailPage.test.tsx` (AC1–AC5, AC7, UX), `UserApiIT`.
4. **Backlog:** Sperren/Entsperren siehe `US-1.7` (Voraussetzung: Bibliothekserweiterung).

### US-1.6 Benutzer löschen

1. **Backend:** `DELETE /api/users/{username}`; `OWN_ACCOUNT_PROTECTED` vor dem Bibliotheksaufruf; Übersetzung `SystemObjectProtectedException ⇒ SYSTEM_USER_PROTECTED`, `LastAdminDeleteException ⇒ LAST_ADMINISTRATOR`, `NotFoundException ⇒ USER_NOT_FOUND`; keine Vorab-Widerrufe nötig (Token verfällt, sobald der Benutzer fehlt). Tests: `UserApiIT` (AC4 Liste ohne Eintrag, AC5 gelöschter Benutzer: Anmeldung ⇒ `LOGIN_FAILED`, alte Sitzung ⇒ `401`, Name neu vergebbar; AC6 eigenes Konto ⇒ 409; AC8; AC9 zweiter Löschversuch ⇒ 404), `LibraryUserAdministrationIT` (**AC7 auf Bibliotheksebene:** zweiten Administrator über `SecurityUseCase.grantPermission` (Rolle „Security Administrator“, Ziel `rootTarget`) anlegen, Berechtigung des Seed-Admins entziehen, als verbleibender Administrator direkt gegen die Bibliothek anmelden und das eigene Konto löschen ⇒ `LastAdminDeleteException`, Zustand unverändert; plus Übersetzer-Test `LastAdminDeleteException ⇒ LAST_ADMINISTRATOR`; im Spike so nachgewiesen. Hinweis an den Product Owner: Die Oberflächenmeldung „Der letzte Administrator kann nicht gelöscht werden.“ ist in E1 über HTTP nicht auslösbar, bleibt aber als Übersetzung/Text vorhanden).
2. **Frontend:** Bereich „Benutzer löschen“ abgesetzt auf der Detailseite, `ConfirmDialog` auf Basis `<dialog>` (Überschrift „Benutzer „anna“ löschen?“, Text laut AC1, Fokus zuerst „Abbrechen“, Escape bricht ab, Fokus zurück zum Auslöser, Dialog bleibt bei Fehlern offen mit Meldung), nach Erfolg Rückkehr zur Liste, Fokus auf `h1`, keine Erfolgsmeldung; eigenes Konto: Erklärungstext statt Aktion; lange Namen brechen um (UX5).
3. **Tests:** `ConfirmDialog.test.tsx` (Fokusfalle/Escape/Rückkehr, `showModal`-Shim), `UserDetailPage.test.tsx` (AC1–AC4, AC6, AC9, AC10).

## 7. Risiken und offene Punkte der Etappe

- **R8/R9 (Bibliothek):** Lücken (Sperren, Flag bei `createUser`, Sitzungen beim eigenen Passwortwechsel) und die mehrdeutige Version „1.0.0“. Folgen: Neuschnitt US-1.5; ADR-11 (Dateirepository) vor Beginn von E0/US-0.2 freigeben.
- Neue Benutzer sind für eine kurze Zeitspanne (zwischen `createUser` und `updateUser`) ohne Wechselpflicht angelegt; Kompensation löscht sie bei Fehlern; bei hartem Prozessabbruch dazwischen bliebe ein Benutzer ohne Flag (Passwort kennt nur der Administrator) – akzeptiert, in der Liste nicht erkennbar; Änderungswunsch „Flag beim Anlegen“ an die Bibliothek vorgemerkt.
- `manageUsers` wird über `hasPermission` + gefundenes Recht `SECURITY_USER_READ` ermittelt; ein Benutzer mit Benutzerrecht, aber ohne `AUTHORITY_READ`, würde fälschlich „nein“ erhalten. In E1 gibt es nur Administratoren und einfache Benutzer ⇒ unkritisch; in E6 neu bewerten.
- PBKDF2 (600 000 Iterationen) macht Anmeldungen ≈ 0,3 s langsam; Tests verwenden den schnellen Test-Hasher, ein Rauchtest läuft mit echtem Hasher.
- Keine IP-bezogene Drosselung (Bibliothek zählt je Konto); Härtung in E7.
- Frontend: `<dialog>`/`showModal` in jsdom evtl. nur mit Shim testbar; echte Browserprüfung manuell dokumentieren.
- Während des Passwortwechsel-Zwangs kennt das Frontend `permissions.manageUsers = false`; nach dem Wechsel `refresh()`.
