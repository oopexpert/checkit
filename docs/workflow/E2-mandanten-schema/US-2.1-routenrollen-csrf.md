# US-2.1: Typisierte Routenrollen, sicher per Vorgabe, zentrale CSRF-Prüfung (T-B1)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema (Enabler, verhaltensneutral)
- **Priorität:** Must – E2 bringt viele neue Routen; eine vergessene Schutzangabe darf keine offene Route erzeugen.
- **Abhängigkeiten:** keine
- **Größe:** klein (Backend)
- **Parallelisierbar mit:** US-2.2, US-2.3 (Frontend, keine gemeinsamen Dateien)

## Story

Als Entwicklerteam möchten wir, dass jede Route ihre Zugriffsart typisiert trägt, eine Route ohne Angabe angemeldet-pflichtig ist und alle Änderungsanfragen zentral auf CSRF geprüft werden, damit neue E2-Routen nicht versehentlich offen oder ungeprüft sind.

## Scope

- IN: Anlass im Code (voraussichtlich `SecurityContextWrapper`, `OriginGuard`, `HttpServer`, `ApiAccess`, `UserController`, `AuthController`): `roleFor` ermittelt die Rolle über Pfad-Strings und ignoriert die in `HttpServer` deklarierte `RouteRole` (Zeile 57 ist ein toter Zweig); `OriginGuard` prüft schon alle Methoden außer GET/HEAD/OPTIONS, aber nur für `/api/` und mit Pfad-Sonderfall für Login; `UserController` (3×) und `AuthController` (Abmelden, Passwort ändern) prüfen CSRF zusätzlich im Handler; `ApiAccess` kennt nur GET/POST, DELETE wird direkt registriert.
- OUT: JSON-Lesen und Fehlercodes (US-2.4), `SessionToken` (US-2.6), Fachverhalten, Frontend.

## Gilt

`S-AUTH`, `S-CSRF` (Beleg „fremder Origin“ wird hier ergänzt)

## Eigene Akzeptanzkriterien

- **AC1 – Rolle aus der Route:** Given eine Route mit deklarierter Rolle (öffentlich, Sitzung optional, Sitzung erforderlich), When sie aufgerufen wird, Then gilt genau diese Rolle; es gibt keinen Vergleich gegen Pfad-Strings in der Rollenermittlung.
- **AC2 – Sicher per Vorgabe:** Given eine Route ohne Rollenangabe, When sie anonym aufgerufen wird, Then 401 `NOT_AUTHENTICATED`; „öffentlich“ muss ausdrücklich deklariert werden.
- **AC3 – Alle Änderungsmethoden:** Given eine Anfrage mit POST, PUT, PATCH, DELETE (jede Methode außer GET/HEAD/OPTIONS) ohne gültigen CSRF-Nachweis oder mit fremdem Origin, When sie eintrifft, Then 403 `CSRF_INVALID`, ohne Wirkung, Sitzung bleibt; GET/HEAD/OPTIONS brauchen keinen Nachweis.
- **AC4 – Prüfung nur zentral:** Given eine neue Änderungsroute, deren Handler keine CSRF-Prüfung enthält, When sie ohne Nachweis aufgerufen wird, Then 403; die bisherigen Handler-Aufrufe sind entfernt, die Antworten der bestehenden Routen bleiben gleich.
- **AC5 – Login ohne Pfadvergleich:** Given die Anmelderoute (Sitzung wird verworfen, keine Bindung), When ohne gültigen Nachweis angemeldet wird, Then 403 `CSRF_INVALID` wie bisher; die Sonderbehandlung hängt an der Routen-Deklaration, nicht an einem Pfad.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | bleibt grün: `UserApiIT.administersUsersAndEnforcesManagerPermissionAndInitialChangeOverHttp`, `SecurityContextWrapperTest.requiredRouteWithoutCookieRejectsAndUnbinds` | |
| S-CSRF | bleibt grün: `AuthApiIT.policiesAndAnonymousSessionArePublicAndLoginRequiresCsrf`, `…logoutWithoutSessionCookieSucceedsAndCsrfFailuresPreserveSession`, `CsrfProtectionTest.tokenIsBoundToBrowserCookieAndValidated`; neu: `OriginGuardTest.rejectsForeignOriginWithCsrfInvalid` | |
| Regression | `AuthApiIT`, `UserApiIT`, `SecurityContextIsolationIT.fourHundredConcurrentAuthenticatedAndAnonymousRequestsNeverShareIdentity`, `ArchitectureTest` | |
| AC1 | neu: `SecurityContextWrapperTest.usesDeclaredRoleOfEndpoint` (öffentlich/optional/erforderlich, Pfad beliebig) | |
| AC2 | neu: `SecurityContextWrapperTest.endpointWithoutRoleRequiresSession`; `publicRouteDoesNotBindOrUnbind` deklariert die Rolle jetzt ausdrücklich | |
| AC3 | neu: `OriginGuardTest.everyMutatingMethodNeedsProof` (POST, PUT, PATCH, DELETE), `safeMethodsPassWithoutProof` | |
| AC4 | neu: `RouteProtectionIT.newMutatingRouteWithoutHandlerCheckRespondsForbidden` (Testroute ohne Prüfung im Handler → 403); `ArchitectureTest`-Regel „Controller rufen `CsrfProtection` nicht auf“ | |
| AC5 | `AuthApiIT.policiesAndAnonymousSessionArePublicAndLoginRequiresCsrf`; neu: `ArchitectureTest`-Regel „kein Pfadvergleich in Wrapper und Guard“ | |

## Annahmen und offene Fragen

- Fragen an `@architect`: (1) Die Anmeldung prüft CSRF mit derselben Logik wie `requireValid`, aber erst nach der Pflichtfeldprüfung; zentral geprüft kommt bei leeren Feldern ohne Nachweis 403 statt 422 – Annahme: akzeptabel (sicherer). (2) Soll die Präfix-Ausnahme `/api/` im Guard entfallen (unbekannte Änderungsadresse dann 403 statt 404)? (3) Gilt der Wrapper auch für Nicht-`/api/`-Endpunkte (Zweig `*`)?
- Sicherheit: Review durch Architekt, da Rollenermittlung und CSRF betroffen sind.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeit T-B1 (Abnahme: `vorarbeiten-aus-vergleich.md`) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | n. p. (Backend) |
