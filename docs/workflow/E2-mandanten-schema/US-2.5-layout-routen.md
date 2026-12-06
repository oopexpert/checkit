# US-2.5: Layout-Routen (angemeldet, Benutzerverwaltung) (T-F3)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema (Enabler, verhaltensneutral)
- **Priorität:** Must – jede E2-Seite soll nur noch einen Routeneintrag brauchen statt vier verschachtelter Guards.
- **Abhängigkeiten:** US-2.2, US-2.3 (nutzen dieselben Auth-Dateien und Fehlerseiten)
- **Größe:** klein (Frontend)
- **Parallelisierbar mit:** US-2.4 (Backend)

## Story

Als Entwicklerteam möchten wir geschützte Seiten über Layout-Routen gruppieren (angemeldet mit gesetztem Passwort; Benutzerverwaltung zusätzlich mit Recht), damit neue Seiten nur einen Eintrag ergänzen und den Schutz erben.

## Scope

- IN: Anlass: `router.tsx` wickelt jede Route einzeln in `RequireAuth`, `RequirePasswordChanged` und ggf. `RequirePermission` (Zeilen 15–20); der Rahmen `AppFrame` wird in jeder Seite selbst eingebunden (`StartPage`, `AccountPage`, `PasswordPage`, `UsersPage`, `UserCreatePage`, `UserDetailPage`) und von `ForbiddenPage`/`PublicNotFoundPage` abhängig vom Anmeldezustand. `guards.test.tsx` baut eine eigene Routentabelle und prüft die produktive nicht; nur `StatusPage.test` nutzt `createTestRouter`.
- OUT: neue Seiten, Navigation ändern (höchstens zwei Ebenen bleibt), Schutzregeln selbst (US-1.x), Mandantenseiten (US-2.9 ff.).

## Gilt

`S-AUTH`, `S-FOKUS-SEITENWECHSEL`

## Eigene Akzeptanzkriterien

- **AC1 – Zwei Layout-Routen:** Given die produktive Routentabelle, When sie geprüft wird, Then gibt es eine Layout-Route „angemeldet und Passwort gesetzt“ und darin eine für „Benutzerverwaltung“ (Recht Benutzer verwalten); `/`, `/account`, `/users`, `/users/new`, `/users/:username` tragen keine eigene Guard-Angabe mehr; `/password` (Pflichtwechsel), `/login`, `/status`, `/forbidden` und `*` bleiben außerhalb.
- **AC2 – Verhalten unverändert:** Given anonym, mit ausstehendem Passwortwechsel, ohne Recht, mit Recht, When `/`, `/account`, `/users`, `/users/new`, `/users/anna` aufgerufen werden, Then gelten dieselben Umleitungen (Anmeldung mit Rückkehradresse, `/password`), „Keine Berechtigung“ unter derselben Adresse und dieselben Dokumenttitel wie heute.
- **AC3 – Vererbung:** Given eine zusätzliche Testroute unter einer Layout-Route ohne eigene Schutzangabe, When sie anonym bzw. ohne Recht aufgerufen wird, Then greift derselbe Schutz.
- **AC4 – Ein Rahmen:** Given jede geschützte Seite inklusive „Keine Berechtigung“ und 404 im angemeldeten Zustand, When sie angezeigt wird, Then gibt es genau eine Kopfzeile, eine Hauptregion und eine `h1`, der Rahmen wird bei Navigation zwischen geschützten Seiten nicht doppelt gerendert, und der Fokus liegt nach jedem Ortswechsel auf der neuen `h1`.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | bleibt grün: `guards.test › zeigt bei direktem Aufruf ohne manageUsers die Forbidden-Seite an derselben Adresse`, `… › leitet einen ausstehenden Passwortwechsel von /users nach /password um`, `AppFrame.test › zeigt Benutzer-Navigation nur mit manageUsers` | |
| S-FOKUS-SEITENWECHSEL | bleibt grün: `AppFrame.test › meldet ab, fokussiert die Folgeseite …`, `UserDetailPage.test › kehrt nach erfolgreichem Löschen zur Liste zurück und fokussiert deren Überschrift`; Rauchtest: alle 14 bestehenden Schritte (Fokus auf `h1`, Titel) | |
| AC1 | neu `router.test › Layout-Routen: Aufbau der produktiven Tabelle` (über `routes`/`createTestRouter`) | |
| AC2 | neu `router.test › leitet für %s (anonym, Pflichtwechsel, ohne Recht, mit Recht) wie bisher um`; `guards.test` wechselt auf `createTestRouter`, die Fälle bleiben | |
| AC3 | neu `router.test › Testroute unter der Layout-Route erbt Anmeldung, Passwortwechsel und Recht` | |
| AC4 | neu `router.test › genau ein Rahmen, eine Hauptregion und eine h1 je Seite (axe)`; `ErrorPages.test › zeigt die Seite %s barrierearm` bleibt; Rauchtest: Schritt „Navigation zwischen Start, Konto und Benutzer → Fokus `h1`, ein `main`“ | |

## Annahmen und offene Fragen

- `ForbiddenPage` und `PublicNotFoundPage` binden `AppFrame` selbst ein; unter einer Layout-Route würde der Rahmen doppelt entstehen (AC4 prüft das); der Entwickler löst es, die Story legt nur das Ergebnis fest.
- Frage an `@architect`: Wo wohnt die Routentabelle für parallele E2-Frontends (eine Datei je Fachbereich, Frage 8 im Story-Schnitt)?
- Rauchtest: Gegenprobe mit entferntem Guard vor Abschluss.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeit T-F3 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
