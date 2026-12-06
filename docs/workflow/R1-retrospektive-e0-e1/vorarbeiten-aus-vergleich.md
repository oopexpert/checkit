# Projekt-Vorarbeiten aus der Fallstudie (Ergebnis A4 der Retrospektive R1)

Stand: 2026-12-06. Status: Planung (Kandidaten, noch keine Stories). Gehört zu `retrospektive.md`, Ergebnis A4 (projektspezifisch, dieses Repo); die Befunde stehen in `fallstudie-fremdstand.md`. Ausgeführt werden die Vorarbeiten im Rahmen von E2; die Story-IDs (`US-2.x`) und die endgültige Reihenfolge legt der Product Owner im E2-Story-Schnitt fest.

## Anlass

Ein Dritter hat den Stand E0/E1 mit einem anderen Agenten-Setup unabhängig neu erzeugt (Quelle: `C:\Users\arnel\Downloads\CheckIt-E0-E1-Quellcode.md`, eine Markdown-Datei mit 129 Dateien; außerhalb des Repos, nicht versioniert). Die Datei wurde ausgepackt, gebaut, gestartet und im Browser durchlaufen. Zwei unabhängige Code-Reviews (Backend, Frontend) haben beide Stände verglichen. Ergebnis: funktional gleichwertig; Tests und Nachweise sind bei uns deutlich besser, in einigen Strukturfragen ist der Fremdstand sauberer.

Die Vorlagen werden **nicht kopiert**, sondern im Stil und mit den Tests dieses Projekts neu umgesetzt. Die Quelldatei wird **nicht aufbewahrt** (informelles Feedback, siehe `fallstudie-fremdstand.md`); die Nummern (`#n`) in der Spalte „Herkunft“ sind nur ein Nachweis, woher die Idee stammt. Maßgeblich für die Umsetzung sind **Anlass und Abnahme** in den Tabellen; keine Vorarbeit darf von der Quelldatei abhängen.

## Warum in E2

E2 bringt viele neue Routen und Formulare (Mandanten, Schema-Stammdaten, Zuordnung von Managern und Prüfern). Strukturelle Schwächen aus E1 würden sich dann vervielfachen. Die Vorarbeiten sind klein, laufen **vor** den fachlichen E2-Stories und sind jeweils durch bestehende Tests abgesichert (Regressionsschutz).

## Kandidaten

### Backend

| Nr. | Titel | Anlass in unserem Code | Herkunft (nur Nachweis) | Abnahme (Kern) |
|---|---|---|---|---|
| T-B1 | Typisierte Zugriffsrollen je Route, sicher by default | Rollenermittlung im `SecurityContextWrapper` per Pfad-Strings (`:51-57`, toter Zweig); die CSRF-Prüfung steht zusätzlich redundant in den Handlern (`UserController:37,52,59`, `AuthController:110,120`) obwohl `OriginGuard.before` sie zentral erzwingt | #15 `ApiAccess`, #26 `SecurityContextWrapper` | Eine Route ohne Angabe ist `SESSION_REQUIRED`; neue Änderungsroute ohne CSRF liefert 403, ohne dass der Handler prüft; keine Pfad-Strings mehr; Redundanzen entfernt; **alle** HTTP-Methoden außer GET/HEAD/OPTIONS laufen durch die Prüfung (Gegenstück zur Lücke im Fremdstand: dort Positivliste). `AuthApiIT`, `UserApiIT`, `SecurityContextIsolationIT`, `ArchitectureTest` grün |
| T-B2 | Zentrales strenges JSON-Lesen | try/catch-Duplikate in Controllern | #22 `JsonSupport.read` | Falscher Content-Type 415, ungültiges/zu großes JSON mit stabilen Fehlercodes `UNSUPPORTED_MEDIA_TYPE`/`VALIDATION_FAILED`/`PAYLOAD_TOO_LARGE`; Test mit realer Fehlerform der API (Frontend-Codes müssen exakt passen, siehe AGENTS.md) |
| T-B3 | `SessionToken` als Wertobjekt mit maskiertem `toString` | Sitzungstoken sind rohe `String` und könnten versehentlich in Logs gelangen | #59 `SessionToken` | `toString()` enthält nie den Wert; Token nur noch als Wertobjekt durch `adapters`/`application`; Test, dass kein Log und keine Ausnahme den Wert enthält; `SecurityContextIsolationIT` und `ArchitectureTest` grün (berührt Sicherheitskontext: Review durch Architekt) |
| T-B4 (niedrig) | Kontextabhängiges Feld-Mapping im Übersetzer | Schlüssel der Bibliothek erscheinen als Feldname (`passwordField`-Parameter im Fremdstand) | #35 `SecurityExceptionTranslator` | Unbekannte Bibliotheksschlüssel werden nicht als Feldname durchgereicht; `SecurityExceptionTranslatorTest` erweitert |

Reihenfolge Backend: T-B2 (unabhängig) und T-B1 vor T-B3. T-B3 berührt den Sicherheitskontext und wird zuletzt gemacht.

### Frontend

| Nr. | Titel | Anlass in unserem Code | Herkunft (nur Nachweis) | Abnahme (Kern) |
|---|---|---|---|---|
| T-F1 | Formularbausteine `FormField`, `useFocusFirstError`, Meldungsabbildung mit Fallback-Kette | Fehler-Markup und -Abbildung stehen je Seite inline (`LoginPage`, `ChangePasswordForm`, `UserCreatePage`, `UserDetailPage`); mit E2 kämen viele weitere Formulare | #100 `FormField`, #114 `useFocusFirstError`, #120 `messages.ts` | Seiten nutzen die Bausteine; Verhalten unverändert (bestehende Tests grün, axe auf allen Seiten); Fokus-Rauchtest (Anmeldung fehlgeschlagen, Passwort zurücksetzen) bleibt grün. **Nicht übernehmen** (Schwächen des Fremdstands): `disabled`-Felder bei `pending` (unser `useSubmit` mit `focusTarget` bleibt), stille Feldfehler. Neuer Test: `VALIDATION_FAILED` mit unbekanntem Feldnamen zeigt ein Banner und setzt den Fokus. Parameterwahl nicht über `code.startsWith('USERNAME')`, sondern explizit |
| T-F2 | Strengeres Rückkehrziel | `safeReturnPath` (`guards.tsx:7-12`) prüft Steuerzeichen, Schleifen auf `/login` und `location.hash` nicht | #95 `returnPath.ts` mit Test | Absolute/protokollrelative URLs, Backslash, Steuerzeichen und `/login`-Schleifen werden zu `/` verworfen; `hash` bleibt erhalten; Tests (Tabelle von Eingaben) |
| T-F3 | Seiten-Layout als verschachtelte Routen | Jede Route wickelt Guards einzeln (`router.tsx:15-20`), der Rahmen (AppFrame) wird je Seite eingebunden | #98 `AppFrame`, #122 `router.tsx` | Eine Layout-Route für „angemeldet und Passwort gesetzt“ und eine für „Benutzerverwaltung“; E1-Verhalten (Umleitungen, `/forbidden`, Fokus auf `h1`, Titel) unverändert; E2-Routen müssen nur noch einen Eintrag ergänzen |

**Nicht eingeplant:** `useBlocker`-Dialog bei ungespeicherten Eingaben. Ihn haben wir bereits (`UserCreatePage.tsx:47-63`, inklusive `beforeunload`); die Einschätzung des Reviewers war an dieser Stelle falsch.

Reihenfolge Frontend: T-F1 und T-F2 unabhängig, T-F3 danach (nutzt die gemeinsamen Guards).

## Zuschnitt und Prüfung (Vorschlag)

- Backend und Frontend getrennt schneiden, jeweils höchstens ca. 25 Minuten je Auftrag (AGENTS.md).
- Jede Vorarbeit ist verhaltensneutral: Maßstab sind die bestehenden Tests (Backend 100, Frontend 144) plus die genannten neuen Tests. Kein Fachverhalt ändert sich; Story-Dateien erhalten die Abnahme als Given/When/Then.
- UI-Vorarbeiten (T-F1 bis T-F3) brauchen den Browser-Rauchtest mit frischem Stack (`docker compose down -v`, `up -d --build`).
- Genau ein Commit je abgeschlossener Vorarbeit.

## Offene Punkte

- Ob die Vorarbeiten als eigene Stories oder als Enabler-Aufgaben innerhalb der ersten E2-Stories laufen, entscheidet der Product Owner beim Schnitt (Empfehlung: eigene, kleine Stories am Anfang von E2).
- Die Quelldatei aus der Fallstudie wird nicht aufbewahrt und steht für die Umsetzung nicht zur Verfügung. Ideen, deren Abnahme sich ohne sie nicht fassen lässt, sind vor der Umsetzung vom Product Owner oder Architekten zu präzisieren.
- Browser-Rauchtest: Es gibt noch kein eingechecktes, wiederholbares Skript. Beim Vergleich entstanden zwei Chrome-Skripte (DevTools-Protokoll, echte Mausklicks) unter `%TEMP%\opencode\friend`; sie könnten als Grundlage dienen. Das ist eine eigene Entscheidung und bisher nicht beauftragt.
