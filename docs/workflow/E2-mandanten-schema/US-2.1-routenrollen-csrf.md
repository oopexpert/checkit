# US-2.1: Typisierte Routenrollen, sicher per Vorgabe, zentrale CSRF-Prüfung (T-B1)

- **Status:** Done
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
| S-AUTH | `UserApiIT.administersUsersAndEnforcesManagerPermissionAndInitialChangeOverHttp`, `SecurityContextWrapperTest.requiredRouteWithoutCookieRejectsAndUnbinds` | Schnelllauf 95/95; Volltest 112/112 grün |
| S-CSRF | `AuthApiIT.policiesAndAnonymousSessionArePublicAndLoginRequiresCsrf`, `AuthApiIT.logoutWithoutSessionCookieSucceedsAndCsrfFailuresPreserveSession`, `CsrfProtectionTest.tokenIsBoundToBrowserCookieAndValidated`, `OriginGuardTest.rejectsForeignOriginWithCsrfInvalid` | Schnelllauf 95/95; Volltest 112/112 grün |
| Regression | `AuthApiIT`, `UserApiIT`, `SecurityContextIsolationIT.fourHundredConcurrentAuthenticatedAndAnonymousRequestsNeverShareIdentity`, `ArchitectureTest` | Schnelllauf 95/95; Volltest 112/112 grün |
| AC1 | `SecurityContextWrapperTest.usesDeclaredRoleOfEndpoint`, `RouteProtectionIT.javalinPopulatesEndpointRolesMetadataSeenByHandlerWrapper` | Rollenmetadaten werden vom echten Javalin-Endpoint gelesen; Experimenttest grün |
| AC2 | `SecurityContextWrapperTest.endpointWithoutRoleRequiresSession`; `RouteProtectionIT.routeWithoutRoleRequiresSession`; `SecurityContextWrapperTest.publicRouteDoesNotBindOrUnbind` | Default ohne Rollenangabe ist `SESSION_REQUIRED`; Schnelllauf grün |
| AC3 | `OriginGuardTest.everyMutatingMethodNeedsProof` (POST/PUT/PATCH/DELETE), `OriginGuardTest.safeMethodsPassWithoutProof`; `RouteProtectionIT.newMutatingRouteWithoutHandlerCheckRespondsForbidden` prüft fremden Origin mit gültigem Nachweis und PUT/PATCH per HTTP | Schnelllauf und Volltest grün; unbekannte Mutation liefert 403 vor 404 |
| AC4 | `RouteProtectionIT.newMutatingRouteWithoutHandlerCheckRespondsForbidden`; `ArchitectureTest.onlyOriginGuardChecksCsrf`, `ArchitectureTest.onlyApiAccessRegistersHttpRoutes` | Neue Route ohne Handler-CSRF ergibt 403; Schnelllauf und Volltest grün |
| AC5 | `AuthApiIT.policiesAndAnonymousSessionArePublicAndLoginRequiresCsrf` (ohne Nachweis → 403; mit Nachweis/fehlenden Feldern → 422); `ArchitectureTest.routeProtectionDoesNotComparePaths`; `SecurityContextWrapperTest.loginNoBindDoesNotBindSessionAndClearsCookie` | Schnelllauf und Volltest grün |

## Annahmen und offene Fragen

- **Annahme (AC5):** Login wird zentral vor dem Handler validiert. Ohne gültigen CSRF-Nachweis kommt daher auch bei leeren Pflichtfeldern 403 `CSRF_INVALID` statt 422 `VALIDATION_FAILED`, entsprechend der ausdrücklichen AC5-Vorgabe „wie bisher“.
- **Annahme (Rollenexperiment):** `RouteProtectionIT.javalinPopulatesEndpointRolesMetadataSeenByHandlerWrapper` hat per echtem HTTP-Aufruf bestätigt, dass `endpoint.metadata(Roles.class)` für deklarierte Rollen befüllt ist. Der globale Wrapper verwendet diese Metadaten; `ApiAccess` ist per ArchitectureTest der einzige Ort für HTTP-Route-Registrierung.
- **Abweichung (AC3):** Der Origin-Guard gilt unabhängig vom `/api/`-Präfix; unbekannte Änderungsadressen liefern 403 `CSRF_INVALID` statt 404. Der Integrationstest sichert dies ab.
- **Gegenprobe Origin:** Bei testweise deaktivierter Origin-Auswertung ging der Request mit fremdem Origin und gültigem CSRF-Token mit 204 durch; der Test erwartete 403 und wurde rot. Die Auswertung wurde danach wiederhergestellt.
- Sicherheit: Review durch Architekt, da Rollenermittlung und CSRF betroffen sind.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeit T-B1 (Abnahme: `vorarbeiten-aus-vergleich.md`) |
| In Progress (**Beginn**) | 2026-12-06 14:30 | Welle 1, parallel mit den Nachbarstories |
| Done (**Commit**) | 2026-12-06 15:28 | Zeit laut `git log`; Zusammenfassung im Etappenprotokoll |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | ca. 58 Minuten Wellenzeit (3 Stories parallel, inkl. Review/Nachbesserung und Rauchtest-Erweiterung; nicht je Story trennbar) |
| Zeilen der Story-Datei | 68 |
| Eigene AC | 5 |
| Standardkriterien (Kennungen unter Gilt) | 2 |
| Agentenuebergaben (Auftraege) | 3 |
| Im Browser gefundene Maengel | 0 (Backend; Review fand 2 nicht fehlschlagbare Tests und eine Konventionsluecke, vor Commit behoben) |
