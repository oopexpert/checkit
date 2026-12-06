# US-2.5: Layout-Routen (angemeldet, Benutzerverwaltung) (T-F3)

- **Status:** Done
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
| S-AUTH | `guards.test › zeigt bei direktem Aufruf ohne manageUsers die Forbidden-Seite an derselben Adresse`, `guards.test › leitet einen ausstehenden Passwortwechsel von /users nach /password um`, `AppFrame.test › zeigt Benutzer-Navigation nur mit manageUsers`; `router.test › zeigt fuer %s ohne manageUsers die Forbidden-Seite an derselben Adresse` (3 Fälle) und `router.test › leitet %s bei ausstehendem Passwortwechsel nach /password um` (5 Fälle) | Unit: grün |
| S-FOKUS-SEITENWECHSEL | `AppFrame.test › meldet ab, fokussiert die Folgeseite und blockiert Doppelklick-Anfragen`, `UserDetailPage.test › kehrt nach erfolgreichem Löschen zur Liste zurück und fokussiert deren Überschrift`, `router.test › haelt bei Navigation den Rahmen einmalig und fokussiert die neue h1`; Rauchtest: `Rauchtest durch Orchestrator` | Unit: grün; Browser: Rauchtest durch Orchestrator |
| AC1 | `router.test › Layout-Routen: Aufbau der produktiven Tabelle` (gegen `routes`; Produktionstabelle wird durch `createTestRouter` ausgeführt) | Unit: grün |
| AC2 | `router.test › leitet %s anonym mit Rueckkehrziel um` (5 Fälle), `router.test › leitet %s bei ausstehendem Passwortwechsel nach /password um` (5 Fälle), `router.test › zeigt fuer %s ohne manageUsers die Forbidden-Seite an derselben Adresse` (3 Fälle), `router.test › laesst Benutzer mit Recht die geschuetzten Seiten erreichen` | Unit: grün |
| AC3 | `router.test › Testroute unter der Benutzerverwaltung erbt Anmeldung, Passwortwechsel und Recht` (anonym, Passwortwechsel, ohne Recht, mit Recht) | Unit: grün |
| AC4 | `router.test › genau ein Rahmen, eine Hauptregion und eine h1 auf %s (axe)` (Start, Forbidden, 404); `ErrorPages.test › zeigt die Seite %s barrierearm`; Rauchtest: `Rauchtest durch Orchestrator` | Unit/axe: grün; Browser: Rauchtest durch Orchestrator |

## Annahmen und offene Fragen

- `ForbiddenPage` und `PublicNotFoundPage` binden `AppFrame` selbst ein; unter einer Layout-Route würde der Rahmen doppelt entstehen (AC4 prüft das); der Entwickler löst es, die Story legt nur das Ergebnis fest.
- Umsetzung/Annahme: Die zentrale Tabelle bleibt in `frontend/src/router.tsx`; geschützte Features bleiben Kinder der gemeinsamen Layouts, da alle in dieser Story genannten Seiten dieselbe Shell teilen. `createTestRouter` nimmt für AC3 optional eine zusätzliche Route als Kind des Benutzerverwaltungs-Layouts auf.
- Keine fachlichen Abweichungen; Passwortwechsel-, Login-, Status-, Forbidden- und 404-Routen bleiben außerhalb des geschützten Hauptlayouts.
- Rauchtest: Gegenprobe mit entferntem Guard vor Abschluss.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeit T-F3 |
| In Progress (**Beginn**) | 2026-12-06 16:05 | Welle 2, parallel zur Nachbarstory |
| Done (**Commit**) | 2026-12-06 17:20 | Zeit laut `git log`; Zusammenfassung im Etappenprotokoll |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | ca. 75 Minuten Wellenzeit (2 Stories parallel, inkl. Review und Nachbesserung bei 2.4) |
| Zeilen der Story-Datei | 69 |
| Eigene AC | 4 |
| Standardkriterien (Kennungen unter Gilt) | 2 |
| Agentenuebergaben (Auftraege) | 1 |
| Im Browser gefundene Maengel | 0 |
