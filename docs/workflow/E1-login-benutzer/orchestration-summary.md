# E1 Login und Benutzerverwaltung – Orchestrierungszusammenfassung

Stand: 2026-12-06.

## Auftrag

Etappe E1 liefert ein sichtbares, ausprobierbares Ergebnis: Anmeldung am System über oopsecurity, Pflicht zum Passwortwechsel beim Erstlogin, Abmelden und Anwendungsrahmen, Benutzerverwaltung durch den Administrator (Liste, Anlegen, Passwort zurücksetzen, Löschen). Grundlage: `docs/workflow/00-masterplan/` und `docs/workflow/E1-login-benutzer/design.md`.

## Phasen

1. **Planung** (vor E0, Commit `95b5973`): Stories, Design, Neuschnitt von US-1.1/US-1.5 nach Prüfung der Bibliotheksgrenzen (Auftraggeber akzeptiert).
2. **Umsetzung je Story**, je Story in kleinen Aufträgen: Backend, Frontend, Browser-Rauchtest, Nacharbeit bei Befunden, Dokumentation, genau ein Commit.
3. **Etappenabschluss:** README mit Demo-Anleitung, `AGENTS.md`-Prüfung (Skill `session-reflection-agents-md`).

## Stories

| Story | Titel | Status | Commit |
|---|---|---|---|
| US-1.1 | Anmelden mit dem Start-Administrator | Done | `15466bd` |
| US-1.2 | Abmelden, Anwendungsrahmen und Sitzungs-/Fehlerverhalten | Done | `4d0f32e` |
| US-1.3 | Passwort ändern (Erstlogin-Zwang, „Mein Konto“) | Done | `61c4ca4` |
| US-1.4 | Benutzerliste und Benutzer anlegen | Done | `5d3fb16` |
| US-1.5 | Benutzer-Passwort zurücksetzen (mit Benutzerdetail) | Done | `163e3b0` |
| US-1.6 | Benutzer löschen | Done | `ddb99ad` |
| US-1.7 | Benutzer sperren und entsperren | Draft (Backlog, braucht Erweiterung von oopsecurity) | – |

## Entscheidungen des Auftraggebers

- US-1.1 AC7 ersetzt (gleiche Meldung auch bei Anmeldesperre, statischer Hinweis); US-1.5 geteilt, „Sperren/Entsperren“ als Backlog-Story US-1.7.
- Bibliotheks-JARs als Dateirepository eingecheckt (ADR-11), später Umstellung auf Repository mit Zugangsdaten.
- Modellvorgabe: Agenten `backend-developer` und `frontend-developer` laufen mit `github-copilot/gpt-6-luna`; dafür wurde die Zeile `temperature` aus den lokalen Agentendateien entfernt (`.opencode/` ist nicht versioniert).

## Tatsächlich ausgeführte Checks (Endstand)

- Backend: `mvn test` 100 Tests grün (mehrfach hintereinander); nach dem Rechnerneustart `-DexcludedGroups=integration` 83 Tests grün.
- Frontend: `typecheck`, `npm test` 144 Tests (mehrfach hintereinander ohne Fehlschlag), `build` grün.
- Browser-Rauchtests (Chrome headless, DevTools-Protokoll, echte Mausklicks, frischer Stack) je Story, mit Nachtests nach jedem behobenen Befund.
- Passwörter: in keinem Lauf in URLs, DOM, Storage, API-Antworten oder Backend-Logs gefunden.

## Im Browser gefundene Mängel (Unit-Tests sahen sie nicht)

| Story | Befund | Behebung |
|---|---|---|
| US-1.1 | Seitentitel „Seite nicht gefunden“ trug den Titel der Startseite | eigener i18n-Schlüssel |
| US-1.2 | Erster Login nach „Sitzung abgelaufen“ lieferte 403 `CSRF_INVALID` (Token an alte Sitzung/Cookie gebunden) | `AuthController` gibt CSRF-Cookie und ungebundenes Token gemeinsam frisch aus; Regressionstest |
| US-1.4 | Name `Erna` wird als `erna` gespeichert, Markierung/Fokus nutzten den getippten Namen; Escape schloss den Verwerfen-Dialog nicht; Markierung „Neu angelegt“ klebte am Namen | Servername verwenden, Escape-Abbruch, getrennter Zugriffsname |
| US-1.5 | Detailseite mappte `TOO_SHORT` statt `PASSWORD_TOO_SHORT` (Test mit demselben falschen Code); Fokus nach Seitenwechsel auf `BODY`; deaktivierter Button verlor den Fokus | echte Codes, Fokus auf `h1`, zentral im Hook `useSubmit` |
| US-1.6 | „Benutzer löschen“ war blau statt rot (CSS-Reihenfolge) | Selektor `.button.button--danger`, Test |

Außerdem fand die Prüfung in US-1.4 eine Produktionsschwäche: Nach einem Datenbank-Neustart konnte `JdbcDatabaseProbe` mit einer abgerissenen Pool-Verbindung sporadisch erneut „nicht erreichbar“ melden; die Probe verwirft nun ungültige Verbindungen und prüft einmal neu.

## Demo-Anleitung E1

Siehe `README.md`, Abschnitt „Demo: Anmeldung und Benutzerverwaltung (Etappe E1)“.

## Offene Punkte und Erkenntnisse

- **Nicht automatisch prüfbar, durch den Auftraggeber zu bestätigen:** Screenreader-Ausgabe, 200 %-Zoom, reduzierte Bewegung, Firefox/Safari, echte Mobilgeräte, Sichtprüfung der roten Löschen-Schaltfläche (nach der Korrektur nicht erneut im Browser betrachtet).
- **Nicht über die Oberfläche auslösbar:** „Letzter Administrator“ und `SYSTEM_USER_PROTECTED` (nur Bibliotheksebene und Übersetzer-Test), Serverfehler-/CSRF-Banner nur per Komponenten- und Backend-Test.
- **Verhalten bei gelöschtem Benutzer:** Eine In-App-Navigation, die nur öffentliche Endpunkte aufruft, zeigt die Anmeldeseite erst nach Reload oder einem authentifizierten Aufruf (bewusst belassen).
- **Textverbesserungen (Kandidaten):** Pflichtmeldung beim leeren Wiederholungsfeld des Passworts lautet wie das Label; `innerText` der Markierung „Neu angelegt“ ohne Leerzeichen (Zugriffsname ist korrekt).
- **Backlog:** US-1.7 (administrative Sperre, benötigt Bibliothekserweiterung), Frage zur Meldung bei administrativer Sperre ist vor „Ready“ zu klären.
- **Prozess:** Zwischenstände von Subagenten sind für den Orchestrator nicht sichtbar. Aufträge wurden deshalb auf Backend, Frontend und Browsertest je Story geschnitten. Mehrere Agentenläufe wurden vom Auftraggeber abgebrochen; Ergebnisse wurden danach am Repo-Stand und durch eigene Testläufe neu verifiziert. Ein Lauf scheiterte am Nutzungslimit des Modellanbieters und wurde nach einem Rechnerneustart (Windows-Update) wiederholt; Docker Desktop musste dafür neu gestartet werden.
