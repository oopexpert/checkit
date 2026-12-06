# US-2.6: `SessionToken` als Wertobjekt mit maskiertem `toString` (T-B3)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema (Enabler, verhaltensneutral; berührt den Sicherheitskontext)
- **Priorität:** Should – bevor viele neue Backend-Stories Sitzungscode berühren, soll das Token nicht mehr versehentlich in Logs gelangen.
- **Abhängigkeiten:** US-2.1 (`SecurityContextWrapper`), US-2.4 (`AuthController`-Handler); **US-2.8 startet erst nach dem Commit dieser Story** (beide ändern Benutzer-/Auth-Controller und Ports)
- **Größe:** klein (Backend), Review durch `@architect` Pflicht
- **Parallelisierbar mit:** US-2.7 (Rechte-Bootstrap; vorher prüfen, ob beide `LibraryAuthentication` anfassen)

## Story

Als Entwicklerteam möchten wir das Sitzungstoken als Wertobjekt führen, das seinen Wert nie über `toString` preisgibt, damit es weder durch Logausgabe noch durch Ausnahmetexte versehentlich offengelegt wird.

## Scope

- IN: Anlass: das Token wandert als rohe `String` durch `SessionCookies`, `SecurityContextWrapper`, `AuthController`, `SessionContext`, `AuthService`, `AuthenticationPort`, `CsrfProtection` (Hash für die Bindung) bis `LibraryAuthentication` (Bibliothek erwartet `String`); `currentToken()` hat in `main` keinen Aufrufer außerhalb der Durchreichkette (prüfen, ob es entfallen kann).
- OUT: Token-Format, Laufzeit, Cookie-Attribute, CSRF-Verfahren, Passwortwechsel-Flag, Benutzerverzeichnis (US-2.8).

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
| S-SITZUNGSABLAUF | bleibt grün: `SecurityContextWrapperTest.requiredRouteWithRevokedCookieRejectsAsExpiredAndUnbinds`, `AuthApiIT.expiredSessionReturnsCsrfTokenValidWithoutTheExpiredSessionCookie` | |
| AC1 | neu `SessionTokenTest.toStringNeverContainsTheValue` (inkl. Verkettung, `String.format`, Logger-Platzhalter) | |
| AC2 | neu `ArchitectureTest`-Regel „Rohwert nur über `value()` an den Grenzklassen; keine `String`-Token in Ports und Diensten“; `AuthServiceTest.logoutRevokesProvidedTokenAndLogsOutEvenWithoutToken` angepasst | |
| AC3 | neu `AuthApiIT.tokenValueNeverAppearsInLogsOrResponses` (mit `LogCapture`; Anmeldung, Abmeldung, abgelaufen, widerrufen) | |
| AC4 | `AuthApiIT` (alle), `UserApiIT`, `SecurityContextIsolationIT.fourHundredConcurrentAuthenticatedAndAnonymousRequestsNeverShareIdentity`, `CsrfProtectionTest.tokenIsBoundToBrowserCookieAndValidated`, `ArchitectureTest` grün | |
| AC5 | Architekt-Freigabe im Verlauf vermerkt | |

## Annahmen und offene Fragen

- Fragen an `@architect`: Ort des Wertobjekts (Domäne oder Anwendung), Umgang mit `equals`/`hashCode` (Standard von Records würde den Wert in `toString` ausgeben, also bewusst überschreiben), Umbau der Testdoubles (`FakeAuthentication`, `RecordingAuthentication`).
- Konflikt mit US-2.8 (Benutzerverzeichnis) ist durch die Reihenfolge gelöst; Parallelarbeit an `AuthController`/Ports vermeiden.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeit T-B3 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | n. p. (Backend) |
