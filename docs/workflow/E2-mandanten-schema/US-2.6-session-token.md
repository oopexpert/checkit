# US-2.6: `SessionToken` als Wertobjekt mit maskiertem `toString` (T-B3)

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema (Enabler, verhaltensneutral; berührt den Sicherheitskontext)
- **Priorität:** Should – bevor viele neue Backend-Stories Sitzungscode berühren, soll das Token nicht mehr versehentlich in Logs gelangen.
- **Abhängigkeiten:** US-2.1 (`SecurityContextWrapper`), US-2.4 (`AuthController`-Handler); (US-2.8 ist entfallen; keine Folgestory ändert Benutzer-/Auth-Controller gleichzeitig)
- **Größe:** klein (Backend), Review durch `@architect` Pflicht
- **Parallelisierbar mit:** US-2.7 (Rechte-Bootstrap; vorher prüfen, ob beide `LibraryAuthentication` anfassen)

## Story

Als Entwicklerteam möchten wir das Sitzungstoken als Wertobjekt führen, das seinen Wert nie über `toString` preisgibt, damit es weder durch Logausgabe noch durch Ausnahmetexte versehentlich offengelegt wird.

## Scope

- IN: Anlass: das Token wandert als rohe `String` durch `SessionCookies`, `SecurityContextWrapper`, `AuthController`, `SessionContext`, `AuthService`, `AuthenticationPort`, `CsrfProtection` (Hash für die Bindung) bis `LibraryAuthentication` (Bibliothek erwartet `String`); `currentToken()` hat in `main` keinen Aufrufer außerhalb der Durchreichkette (prüfen, ob es entfallen kann).
- OUT: Token-Format, Laufzeit, Cookie-Attribute, CSRF-Verfahren, Passwortwechsel-Flag.

## Gilt

`S-SITZUNGSABLAUF`

## Eigene Akzeptanzkriterien

- **AC1 – Maskiert:** Given ein Token-Objekt mit beliebigem Wert, When `toString()` oder eine Zeichenketten-Verkettung/Logformatierung es ausgibt, Then enthält die Ausgabe nie den Wert (auch nicht Teile), nur eine feste Markierung.
- **AC2 – Nur als Wertobjekt:** Given Adapter- und Anwendungsschicht, When Token weitergereicht werden, Then geschieht das nur als Wertobjekt; der Rohwert wird ausschließlich an den drei Grenzen gelesen: Cookie schreiben/lesen, Bibliotheksaufruf, Bindung des CSRF-Nachweises.
- **AC3 – Kein Austritt in Log und Ausnahme:** Given Anmeldung, Abmeldung, abgelaufene und widerrufene Sitzung sowie ein Bindungsfehler, When Logausgabe und Fehlerantworten geprüft werden, Then erscheint der Tokenwert dort nirgends.
- **AC4 – Verhalten unverändert:** Given alle bestehenden Abläufe, When sie laufen, Then bleiben Cookie-Wert, 401 `SESSION_EXPIRED`/`NOT_AUTHENTICATED`, CSRF-Bindung und Widerruf gleich.
- **AC5 – Review:** Given die Umsetzung, When sie fertig ist, Then hat `@architect` Kontextbindung (`bind`/`unbind` in `finally`) und Grenzen geprüft; ohne Freigabe gilt die Story nicht als Done.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-SITZUNGSABLAUF | `SecurityContextWrapperTest.requiredRouteWithRevokedCookieRejectsAsExpiredAndUnbinds`, `AuthApiIT.expiredSessionReturnsCsrfTokenValidWithoutTheExpiredSessionCookie` | Volltest nach Review-Fixes: bestanden (126 Tests, 0 Fehler) |
| AC1 | `SessionTokenTest.toStringNeverContainsTheValue` (Verkettung, `String.format`, Logger-Platzhalter) | Schnell- und Volltest: bestanden; Maskierungs-Gegenprobe rot wie erwartet |
| AC2 | `ArchitectureTest.sessionTokenValueIsReadOnlyAtSecurityBoundaries`, `ArchitectureTest.sessionTokenContractsAreNotStrings`; `AuthServiceTest.logoutRevokesProvidedTokenAndLogsOutEvenWithoutToken`, `AuthServiceTest.revokeIgnoresMissingToken`; `SessionCookiesTest.sessionCookieHasHttpOnlyStrictSecureAndEightHours` | Schnell- und Volltest: bestanden; Cookie-Wert unverändert |
| AC3 | `AuthApiIT.tokenValueNeverAppearsInLogsOrResponses` (nichtleerer LogCapture); `SecurityContextWrapperTest.bindingFailureDoesNotExposeTokenInLogsOrError` (LogCapture, Bindungsfehler) | Volltest: bestanden |
| AC4 | `AuthApiIT` (alle 7; Sitzung/Login-Antworten enthalten CSRF-Feld, aber keine SessionToken-Serialisierung), `UserApiIT.administersUsersAndEnforcesManagerPermissionAndInitialChangeOverHttp`, `SecurityContextIsolationIT.fourHundredConcurrentAuthenticatedAndAnonymousRequestsNeverShareIdentity`, `CsrfProtectionTest.tokenIsBoundToBrowserCookieAndValidated`, `ArchitectureTest` (20) | Schnelltest: 106, Volltest: 126; jeweils 0 Fehler |
| AC5 | Architekt-Review 2026-12-06: Freigabe bedingt, keine blockierenden Befunde; fuenf niedrige Befunde (Log-Test ohne Nachweis, Methodenreferenzen, Heuristik, DTO-Regel, Null-Schutz) umgesetzt, Gegenprobe Maskierung rot | Offen; Freigabe holt der Orchestrator |

## Annahmen und offene Fragen

- Fragen an `@architect`: Ort des Wertobjekts (Domäne oder Anwendung), Umgang mit `equals`/`hashCode` (Standard von Records würde den Wert in `toString` ausgeben, also bewusst überschreiben), Umbau der Testdoubles (`FakeAuthentication`, `RecordingAuthentication`).
- Umsetzung: `SessionToken` liegt in `domain`; das Record überschreibt `toString()` mit einer festen Markierung. Record-`equals`/`hashCode` bleiben wertbasiert. `currentToken()` entfällt: Suchlauf vor der Änderung fand nur den internen Durchreichpfad, aber keinen Aufrufer, der den gebundenen Token abfragt.
- Die Klartextzugriffe sind auf `SessionCookies`, `CsrfProtection` und `LibraryAuthentication` beschränkt; alle drei liegen an den vertraglich benannten Grenzen. Kontext-Bindung und `finally`-Unbind wurden nicht geändert.
- Review-Fixes: ArchUnit deckt `SessionToken.value`-Methodenreferenzen und SessionToken HTTP-Felder/-Signaturen ab. Die String-Signaturregel prueft bekannte Tokenoperationen in Ports, Anwendung sowie HTTP-/Security-Adaptern; ihre Methodennamen-Heuristik ist absichtlich eng, und nur die drei Klartext-Grenzen sind ausgenommen. `AuthService.revoke(null)` ist als No-op festgelegt.
- Maskierungs-Gegenprobe am 2026-12-06: `SessionToken.toString()` voruebergehend auf den Klartextwert gestellt; `SessionTokenTest.toStringNeverContainsTheValue` schlug mit erwartetem AssertionError fehl. Maskierung unmittelbar danach wiederhergestellt.
- Der frühere Konflikt mit US-2.8 ist gegenstandslos (US-2.8 entfallen, K13); Parallelarbeit an `AuthController`/Ports trotzdem vermeiden.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeit T-B3 |
| In Progress (**Beginn**) | 2026-12-06 17:18 | Welle 3, vor US-2.7 (gleicher Backend-Ordner) |
| Done (**Commit**) | 2026-12-06 17:33 | Zeit laut `git log`; Architekt-Freigabe (AC5) erteilt |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | ca. 15 Minuten (Umsetzung, Architekten-Review, Nachbesserung, Volltest) |
| Zeilen der Story-Datei | 72 |
| Eigene AC | 5 |
| Standardkriterien (Kennungen unter Gilt) | 1 |
| Agentenuebergaben (Auftraege) | 3 (Umsetzung, Architekten-Review, Nachbesserung) |
| Im Browser gefundene Maengel | n. p. (Backend, kein Browserlauf; Rauchtest am Wellenende) |
