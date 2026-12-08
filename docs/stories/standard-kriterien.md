# Standardkriterien-Katalog

Stand: 2026-12-06 (Ergebnis A1 der Retrospektive R1; Belege aus E0/E1, Stand nach US-1.6). Zugehörig: [`_vorlage.md`](_vorlage.md).

## Zweck und Regel

Wiederkehrende Akzeptanzkriterien stehen hier **einmal** mit fester Kennung (`S-…`), Given/When/Then, zuständigem Testtyp und einem vorhandenen Beispieltest. Stories wiederholen sie nicht.

- Eine Story nennt unter „Gilt:“ **nur die Kennungen, die für sie gelten**, plus **Abweichungen als eigene Kriterien**. Standardkriterien gelten nur, wo die Story sie ausdrücklich nennt.
- Die Prüftabelle der Story führt jede genannte Kennung als eigene Zeile mit dem konkreten Test (Name), nicht nur den Verweis auf den Katalog.
- Eine neue Kennung entsteht erst, wenn mindestens zwei Stories dasselbe Kriterium brauchen und ein Beispieltest existiert. Änderungen am Katalog erhalten eine Zeile in der Änderungshistorie am Ende.
- Beispiele mit **„Beleg fehlt“** sind ausdrücklich ohne E1-Test; sie sind Aufträge für die erste Story, die die Kennung nennt.
- Keine rückwirkende Eintragung in E0/E1-Stories (Story-Dateien werden fortgeschrieben, nie umgeschrieben).

**Testebenen (seit R2, normativ: `docs/workflow/R2-tempo-und-teststrategie/analyse.md`):** *T1 Unit* (Backend `…Test`, Frontend `*.test.ts(x)`; Fachregeln, Reihenfolge der Prüfungen per Rekorder-Fake, Fehlerabbildung), *T2 HTTP-Slice* (echter Javalin-Server mit Fakes, kein Docker; Statuscode, Fehlerform, Pfadkodierung), *T3 Integration* (Backend `…IT` mit echter Datenbank/Sicherheitsbibliothek, Tag `integration`; **nur bei Integrationsrisiko**, nie für Trivialitäten), *T4 Browser* (Rauchtest in echtem Chrome mit echten Mausereignissen, Nachweis: wiederholbares Skript `scripts/smoke/`, je Story ein Zusatzabschnitt). Wo unten „Integration (HTTP)“ steht, gilt ab R2: **T2 und zentral**, nicht eine IT je Story; die Beispiele aus E1 sind historische Belege.

**Referenzformat der Fehlerantwort** (Backend `ProblemResponse`, `ExceptionMapper`): `{type, status, code, requestId}`, bei Validierung zusätzlich `fieldErrors: [{field, code, params}]`. Frontend-Tests bilden genau diese Form nach (Lehre US-1.5: `TOO_SHORT` statt `PASSWORD_TOO_SHORT` blieb im Test unbemerkt). Codes (aus dem Quellcode):

| Zweck | Status und Code | Quelle |
|---|---|---|
| nicht angemeldet / Sitzung ungültig | 401 `NOT_AUTHENTICATED` / 401 `SESSION_EXPIRED` | `SecurityContextWrapper` |
| Anmeldung falsch (auch bei Sperre, gleichlautend) | 401 `LOGIN_FAILED` | `ExceptionMapper` |
| ohne Recht / Erstlogin-Zwang | 403 `FORBIDDEN` / 403 `PASSWORD_CHANGE_REQUIRED` | `ExceptionMapper` |
| CSRF-Nachweis oder Origin falsch | 403 `CSRF_INVALID` | `CsrfProtection`, `OriginGuard`, `AuthController` |
| Objekt fehlt | 404 `USER_NOT_FOUND` (objektspezifisch) | `ExceptionMapper` |
| Konflikt | 409 `USER_ALREADY_EXISTS` (Feld `USERNAME_TAKEN`), `OWN_ACCOUNT_PROTECTED`, `SYSTEM_USER_PROTECTED`, `LAST_ADMINISTRATOR` | `ExceptionMapper`, `UserAdministrationService` |
| Validierung | 422 `VALIDATION_FAILED` mit Feldcodes `USERNAME_REQUIRED/_TOO_SHORT/_TOO_LONG/_INVALID_CHARS/_RESERVED`, `PASSWORD_REQUIRED/_TOO_SHORT(min)/_TOO_LONG(max)/_UNCHANGED`, `CURRENT_PASSWORD_REQUIRED/_WRONG` | `Username`, `PasswordPolicy`, `AuthService`, `SecurityExceptionTranslator` |
| Datenbank/Dienst nicht verfügbar / unerwartet | 503 `SERVICE_UNAVAILABLE` / 500 `INTERNAL_ERROR` | `ExceptionMapper` |
| Frontend: Antwort nicht lesbar oder Netzwerkfehler | Clientcode `BACKEND_UNREACHABLE` | `client.ts` |

---

## S-AUTH – Zugriffsschutz (anonym, ohne Recht, Erstlogin)

- **Given** eine geschützte Funktion (Adresse oder Aktion), **When** sie anonym aufgerufen wird, **Then** antwortet das Backend 401 `NOT_AUTHENTICATED`, die Oberfläche leitet zur Anmeldung (mit Rückkehradresse).
- **Given** ein angemeldeter Benutzer ohne das benötigte Recht, **When** er die Adresse oder Schnittstelle aufruft, **Then** antwortet das Backend 403 `FORBIDDEN` **ohne Daten und ohne Hinweis, ob das Objekt existiert** (Rechteprüfung vor Objektsuche, auch bei nicht vorhandenen Objekten); die Oberfläche zeigt „Keine Berechtigung“ unter derselben Adresse und blendet Navigationspunkt und Aktion aus.
- **Given** ein Benutzer mit ausstehendem Passwortwechsel, **When** er eine geschützte Funktion außer Passwortwechsel und Abmelden aufruft, **Then** 403 `PASSWORD_CHANGE_REQUIRED` (Oberfläche: Weiterleitung zum Passwortwechsel).
- **Ab E2 (Klärung K1):** Bei mandantengebundenen Routen antwortet das Backend ohne Recht mit 404 `CLIENT_NOT_FOUND` (kein Hinweis, ob der Mandant existiert); die 403-Regel oben gilt für reine Administrator-Routen.
- Rechtefrage entscheidet ausschließlich die Sicherheitsbibliothek (keine eigene Rechtelogik); die Story nennt das Recht in Fachsprache.
- Prüfhinweis: Eine anonyme **Änderungsanfrage** braucht für den 401-Test ein gültiges CSRF-Paar (`anonymousSession`), sonst antwortet bereits 403 `CSRF_INVALID` (Reihenfolge, kein Informationsverlust).
- **Testtyp:** Integration (HTTP), Unit (Anwendungsdienst: Recht vor Suche), Unit (Frontend: Guard/Navigation), Browser (Nicht-Administrator sieht keinen Navigationspunkt, Direktaufruf zeigt „Keine Berechtigung“).
- **Beispiele E1:**
  - `backend/src/test/java/de/oopexpert/checkit/adapters/inbound/http/UserApiIT.java` › `administersUsersAndEnforcesManagerPermissionAndInitialChangeOverHttp` (anonym 401 Liste/Detail/Anlegen; Benutzer ohne Recht 403; `PASSWORD_CHANGE_REQUIRED`).
  - `…/inbound/http/ExceptionMapperTest.java` › `accessDeniedReturnsForbiddenWithoutExceptionDetails`.
  - `…/application/UserAdministrationServiceTest.java` › `refusesNonManagersBeforeRepositoryOrInputValidation`, `checksPermissionBeforeUserLookupOrPasswordValidation`.
  - `frontend/src/auth/guards.test.tsx` › `zeigt bei direktem Aufruf ohne manageUsers die Forbidden-Seite an derselben Adresse`; `frontend/src/components/AppFrame.test.tsx` › `zeigt Benutzer-Navigation nur mit manageUsers`.
  - Browser: Story-Nachweis US-1.4 (Tabelle „Verifikation“, AC1).

## S-CSRF – Schutz von Änderungsaktionen

- **Given** eine Änderungsanfrage (POST/DELETE), **When** der CSRF-Nachweis fehlt, falsch ist oder der Origin nicht erlaubt ist, **Then** 403 `CSRF_INVALID`, die Anfrage hat **keine Wirkung** und die Sitzung bleibt gültig; lesende Anfragen ändern nie Zustand.
- **Given** die Oberfläche erhält `CSRF_INVALID`, **When** die Aktion ausgelöst wurde, **Then** erscheint „Die Aktion konnte nicht ausgeführt werden. Laden Sie die Seite neu und versuchen Sie es erneut.“ nahe der Aktion (Meldungsregeln S-FEHLER-SERVER); der Nachweis wird neu geholt, die Aktion wird **nicht automatisch wiederholt**.
- **Testtyp:** Integration (HTTP: fehlend/falsch), Unit (Backend-Schutz; Frontend-Client und Meldung), Browser (Erst-Anmeldung nach Sitzungsablauf; CSRF-Ablehnung selbst im Browser in E1 nicht ausgelöst).
- **Beispiele E1:**
  - `…/inbound/http/AuthApiIT.java` › `policiesAndAnonymousSessionArePublicAndLoginRequiresCsrf`, `logoutWithoutSessionCookieSucceedsAndCsrfFailuresPreserveSession` (fehlend/falsch, Sitzung bleibt).
  - `…/inbound/http/CsrfProtectionTest.java` › `tokenIsBoundToBrowserCookieAndValidated`.
  - `UserApiIT` (siehe S-AUTH): DELETE mit ungültigem Token → 403.
  - `frontend/src/api/client.test.ts` › `holt ein Token nach CSRF_INVALID neu, sendet die Mutation aber nicht automatisch erneut`; `frontend/src/features/auth/LoginPage.test.tsx` › `AC12: erneuert nach CSRF-Fehler den Nachweis und erlaubt einen erfolgreichen erneuten Versuch`; `frontend/src/features/users/UserDetailPage.test.tsx` › `meldet CSRF-Fehler ohne Backend-Details und verhindert Doppelsendungen`.
- **Beleg fehlt:** *Fremder Origin* (`OriginGuard`, 403 `CSRF_INVALID`): kein Test im Repository (Tests senden nur den erlaubten Origin). Die erste Story, die S-CSRF nennt, ergänzt ihn.

## S-DOPPELKLICK – keine doppelte Ausführung

- **Given** eine laufende Aktion (Anmelden, Abmelden, Speichern, Löschen, Zurücksetzen), **When** der Auslöser erneut betätigt wird (auch per Doppelklick oder Enter), **Then** entsteht genau **eine** Anfrage, der Auslöser zeigt den Wartezustand mit Text („… läuft…“), und es erscheint **keine** Fehlermeldung.
- Server-seitig besteht in E1 **kein** Doppelsendungsschutz (US-1.3 AC15). Verlangt eine Story ihn (nicht idempotente Aktion), steht er als eigenes Kriterium.
- **Testtyp:** Unit (Frontend: Anzahl Anfragen), Browser (echte Mausereignisse, Anzahl `POST`/`DELETE` zählen).
- **Beispiele E1:** `frontend/src/components/AppFrame.test.tsx` › `meldet ab, fokussiert die Folgeseite und blockiert Doppelklick-Anfragen`; `LoginPage.test.tsx` › `UX3/AC14: zeigt Ladezustand, verhindert doppelte Anfragen und sendet mit Enter`; `UserDetailPage.test.tsx` › `sendet bei wiederholtem Klick höchstens eine Löschanfrage`. Browser: Story-Nachweis US-1.2 AC10, US-1.5 AC8.

## S-FEHLER-SERVER – Server- und Verbindungsfehler

- **Given** das Backend antwortet unerwartet (500 `INTERNAL_ERROR`, 503 `SERVICE_UNAVAILABLE`) oder ist nicht erreichbar bzw. liefert eine nicht lesbare Antwort (`BACKEND_UNREACHABLE`), **When** die Antwort eintrifft, **Then** erscheint **nahe der Aktion** ein Fehler-Banner (`role=alert`, nicht nur farblich) in Fachsprache („Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.“); weder Stacktrace, SQL, Codes noch `requestId` sind sichtbar, das Backend liefert dazu nur den Code.
- Eingegebene Werte **bleiben erhalten**; **Ausnahme Passwortfelder**: nur wo die Story das ausdrücklich verlangt, werden sie geleert (siehe Auffälligkeit unten). Der Fokus bleibt beim Auslöser (S-FOKUS-FEHLER).
- **Testtyp:** Unit (Backend: Abbildung ohne Details; Frontend: Meldung, Eingaben), Browser (erzwungener Netzwerkfehler).
- **Beispiele E1:**
  - `…/inbound/http/HealthControllerTest.java` › `unexpectedFailureYieldsGenericProblemWithoutDetails`; `…/outbound/security/SecurityExceptionTranslatorTest.java` › `mapsDatabaseFailuresWithoutReturningTechnicalMessage`.
  - `frontend/src/api/client.test.ts` › `ordnet nicht lesbare Antworten und Netzwerkfehler auf einen sicheren Code ab`; `LoginPage.test.tsx` › `AC8: zeigt bei einem %s eine sichere Meldung und behaelt beide Eingaben`; `frontend/src/features/auth/ErrorPages.test.tsx` › `zeigt eine sichere Aktionsmeldung fuer %s`.
  - Browser: Story-Nachweis US-1.6 AC10 (erzwungener Netzwerkfehler, Dialog bleibt offen, Fokus bleibt auf „Benutzer löschen“). Sonst in E1 Server-/CSRF-Banner nicht im Browser ausgelöst.

## S-FOKUS-SEITENWECHSEL – Fokus und Titel nach Ortswechsel

- **Given** ein Ortswechsel (Anmeldung, Abmeldung, Rückkehr zur Liste, Link auf eine andere Seite), **When** die neue Seite erscheint, **Then** liegt der Fokus auf der **einzigen Hauptüberschrift (`h1`)** der neuen Seite (nicht auf `BODY`), der Dokumenttitel nennt die neue Seite, und es erscheint **keine** Erfolgsmeldung für den Kontextwechsel selbst.
- **Testtyp:** Unit (Frontend: `toHaveFocus` auf `h1`), Browser (Fokus tatsächlich auf `h1`; in E1 war er nach Seitenwechsel zunächst auf `BODY`).
- **Beispiele E1:** `LoginPage.test.tsx` › `AC4/AC11: nach Login Start, Fokus auf h1, keine Erfolgsmeldung; bestaetigt angemeldete Adresse`; `AppFrame.test.tsx` › `meldet ab, fokussiert die Folgeseite und blockiert Doppelklick-Anfragen`; `UserDetailPage.test.tsx` › `kehrt nach erfolgreichem Löschen zur Liste zurück und fokussiert deren Überschrift`. Browser: Story-Nachweis US-1.5 (Mangel „Fokus lag auf BODY“, behoben).
- **Beleg fehlt (Titel):** Der Dokumenttitel ist nur für die Statusseite getestet (`frontend/src/features/status/StatusPage.test.tsx` › `Deutsch ist Standard: Dokumenttitel und lang sind gesetzt`); für Anmeldung, Start, Konto, Passwort und Benutzerseiten setzt `useDocumentTitle` ihn ohne eigenen Test.

## S-FOKUS-FEHLER – Fokus bei Fehlern

- **Given** ein Absenden scheitert (Feldfehler, Server-, CSRF- oder Verbindungsfehler), **When** die Antwort eintrifft, **Then** liegt der Fokus **beim ersten fehlerhaften Feld**, bei einem Fehler ohne Feldbezug wieder auf dem **Auslöser** (bzw. dem Fehlerfeld im Dialog); er geht nie verloren (`BODY`).
- Hintergrund: Ein während der Anfrage deaktivierter Button verliert im echten Browser den Fokus (jsdom zeigt das nicht). Die Rückgabe geschieht zentral im Hook `useSubmit`; Stories mit Absenden nennen diese Kennung.
- **Testtyp:** Unit (Frontend inkl. simuliertem Fokusverlust), **Browser zwingend** (echter Mausklick, Fokus nach Antwort prüfen; Gegenprobe mit absichtlichem Fehler: `scripts/smoke/README.md`, Abschnitt Gegenprobe; Schritte „Fehlgeschlagene Anmeldung ...“ und „Passwort-Reset ...“).
- **Beispiele E1:** `UserDetailPage.test.tsx` › `stellt nach echtem Browser-Fokusverlust bei %s den Fokus wieder her`, `ueberschreibt nach simuliertem Fokusverlust nicht den Fokus auf einem serverseitigen Fehlerfeld`; `frontend/src/features/status/StatusPage.test.tsx` › `gibt den Fokus an den Button zurueck, wenn der Browser ihn beim Sperren verliert`; `frontend/src/features/auth/ChangePasswordForm.test.tsx` › `validiert Pflichtfelder und Wiederholung ohne Anfrage und fokussiert das erste Fehlerfeld`. Browser: Story-Nachweis US-1.5 (Mangel „Fokusverlust nach Absenden“, behoben), US-1.6 AC10.

## S-DOPPELTER-NAME – Eindeutigkeit des Namens

- **Given** ein Objekt gleichen Namens existiert (Vergleich ohne Beachtung der Groß-/Kleinschreibung, nach Normalisierung), **When** ein weiteres angelegt (oder umbenannt) wird, **Then** 409 `USER_ALREADY_EXISTS` mit Feldfehler `USERNAME_TAKEN` (Muster: objektspezifischer Konflikt-Code plus Feldcode), die Oberfläche zeigt am Feld „Dieser … ist bereits vergeben.“ (Fachsprache der Story), der Fokus liegt auf dem Feld, der Name bleibt erhalten, **nichts wird angelegt**.
- **Testtyp:** Unit (Dienst, Frontend), Integration (HTTP, inkl. abweichende Schreibweise), Browser.
- **Beispiele E1:** `UserApiIT` (Anlegen `ANNA` bei vorhandenem `anna`: 409, `USER_ALREADY_EXISTS`, `USERNAME_TAKEN`); `…/application/UserAdministrationServiceTest.java` › `translatesDuplicateToConflictFieldError`; `…/outbound/security/SecurityExceptionTranslatorTest.java` › `mapsLibraryUserConflictsToAStableConflictCode`; `frontend/src/features/users/UserCreatePage.test.tsx` › `erhält Anmeldename bei Feldfehler, leert Passwort und zeigt Duplikatfehler inline`. Browser: Story-Nachweis US-1.4 AC8.

## S-LOESCHEN-REFERENZ – Löschen mit Abhängigkeit (ab E2)

- **Given** ein Objekt wird noch von anderen Objekten verwendet (z. B. Prüfmerkmaltyp von Prüfmerkmalen), **When** das Löschen bestätigt wird, **Then** antwortet das Backend 409 mit dem fachlichen Konflikt-Code der Story und – wo der API-Vertrag Referenzen vorsieht – den menschenlesbaren Namen der betroffenen Objekte; nichts wird gelöscht oder verändert, der Bestätigungsdialog bleibt offen, und die Meldung nennt Gegenstand und Abhängigkeit in Fachsprache (nie technische IDs); der Fokus bleibt im Dialog, die Aktion bleibt wiederholbar.
- Die Bestätigung selbst (benennt Gegenstand und Folge, Fokus zuerst auf „Abbrechen“, Escape bricht ab) ist Bestandteil jeder Löschstory (US-1.6), nicht dieser Kennung.
- **Testtyp:** T1/T2/T3 je nach Integrationsrisiko (Backend: Abhängigkeit, Ablehnung, Zustand unverändert), T1 (Frontend: Dialog bleibt offen, Meldung), T4.
- **Beleg US-2.25:** `CategoryTypeHttpSliceTest.removesAndReportsNotFoundAndBlockWithNamesAndLimit`; `CategoryTypesSection.test.tsx` › `hält den Dialog bei CATEGORY_TYPE_IN_USE offen und nennt Prüfobjekte`; Browser: „US-2.25 Zuordnung entfernen: blockiert“.
- **Beleg US-2.27:** `CategoryHttpSliceTest.blockedDeleteReturnsReferenceConflictAndDoesNotRemoveAssignments`; `CategoryDetailPage.test.tsx` › `Blockade nennt Prüfobjekte und erlaubt Wiederholung`; Browser: „US-2.27 Kategorie löschen: blockiert“.
- **Beleg US-2.28:** `CheckElementTypeHttpSliceTest.deletesTypeAfterAuthorizationAndReportsCategoryConflict`; `CheckElementTypeEdit.test.tsx` › `Blockade nennt Kategorien, fokussiert Dialogaktion, lässt Wiederholung zu und löscht nach Auflösung`; Browser: „US-2.28 Blockade“.
- **Beleg US-2.29:** `ClientHttpSliceTest` (409 `CLIENT_NOT_EMPTY`, Anzahlen ohne Namen, vor Bibliothekswirkung); `DeleteEntityAction.test` › counts; Browser: „US-2.29 Blockade“.
- **Hinweis US-2.29:** `CLIENT_NOT_EMPTY` liefert Anzahlen statt Namen, weil der Administrator kein Fachrecht für die Schema-Inhalte hat.

## S-LOESCHEN-DIALOG – gezielte Löschbestätigung

- **Given** eine fachliche Zuordnung soll entfernt werden, **When** die Entfernung ausgelöst wird, **Then** benennt der modale Dialog Gegenstand und Folge, fokussiert zuerst „Abbrechen“, unterstützt Escape und gibt beim Schließen den Fokus an den Auslöser zurück; nach erfolgreichem Löschen, wenn der Auslöser entfällt, liegt der Fokus auf der Abschnittsüberschrift. Erfolg wird nicht zusätzlich gemeldet.
- **Testtyp:** T1 (Frontend: Dialogtexte und Fokus), T4 (echte Tastatur-/Mausereignisse und Fokus).
- **Belege:** US-2.24 `CheckElementsSection.test.tsx` › `starts on the safe action, supports Escape, restores trigger focus and keeps focus within the modal`; US-2.25 `CategoryTypesSection.test.tsx` › `Dialog benennt Gegenstand und Folge, Fokus auf Abbrechen, Escape, Fokusrückgabe` und `entfernt, aktualisiert Zähler, Fokus auf Überschrift`; US-2.26 `DeleteEntityAction.test.tsx` > `dialog names object and consequence, focuses cancel, supports Escape and restores trigger focus` (wiederverwendbare Komponente, ab US-2.26 Beleg für US-2.27 und US-2.28); US-2.29 `DeleteEntityAction.test` › counts.

## S-I18N – keine hartkodierten Texte

- **Given** Benutzertexte (Beschriftungen, Meldungen, Hilfetexte, `aria-label`, Dokumenttitel), **When** sie in der Oberfläche vorkommen, **Then** stammen sie aus der Sprachdatei über Schlüssel; kein Text steht im JSX oder in Textattributen; kein Schlüssel der Sprachdatei bleibt ungenutzt; das Backend liefert nur Codes, keine anzeigbaren Texte; Aktionsnamen sind im ganzen Ablauf gleich.
- **Testtyp:** Unit (statischer Scan über die Quelldateien; läuft in jedem `npm test`).
- **Beispiele E1:** `frontend/src/i18n/i18n.test.ts` › `JSX enthaelt keinen Textinhalt ausser Ausdruecken ueber t(...)`, `Textattribute (aria-label, title, alt, placeholder) sind keine festen Zeichenketten`, `jeder Schluessel der deutschen Sprachdatei wird im Code verwendet`; `StatusPage.test.tsx` › `eine zusaetzliche Testsprache wirkt ohne Aenderung der Komponenten`.

## S-A11Y – Zugänglichkeit

- **Given** eine neue oder geänderte Seite bzw. ein Dialog, **When** sie in allen relevanten Zuständen (Standard, Fehler, Laden, Dialog) geprüft wird, **Then** meldet `axe` keine Verstöße; jedes Feld hat ein sichtbares Label und passendes `autocomplete`; Hilfetext steht vor dem Fehler; Feldfehler sind programmatisch dem Feld zugeordnet (`aria-describedby`, `aria-invalid`); die Seite hat genau eine `h1` und Landmarken; Dialoge haben Rolle und Namen, fangen den Fokus und geben ihn zurück; Tastaturbedienung ohne Fokusverlust; auf 320 px ohne horizontales Scrollen der Seite, alle Inhalte und Funktionen erreichbar.
- **Testtyp:** Unit (axe, Rollen, Beschreibung), Browser (Tastatur, 320 px). Nicht automatisierbar und je Story vom Auftraggeber zu bestätigen: Screenreader, 200 %-Zoom, Kontrast am Bildschirm; diese Punkte nicht in jeder Story neu auflisten, sondern einmal je Etappe.
- **Beispiele E1:** `frontend/src/features/auth/LoginPage.test.tsx` › `zeigt Labels, Autocomplete, statischen Sperrhinweis, Skip-Link und besteht axe`; `frontend/src/features/users/UserCreatePage.test.tsx` › `lädt Regeln, zeigt Folgehinweis, fokussiert erstes Fehlerfeld und besteht axe` (prüft `aria-describedby` `username-hint username-error`); `frontend/src/features/status/StatusPage.test.tsx` › `hat genau eine h1 und Landmarken, und axe findet keine Verstoesse in allen Zustaenden`; `frontend/src/components/ConfirmDialog.test.tsx` › `starts on the safe action, supports Escape, restores trigger focus and keeps focus within the modal`; `frontend/src/features/auth/ErrorPages.test.tsx` › `zeigt die Seite %s barrierearm`. Browser: Story-Nachweis US-1.4 (UX1–UX7: 320 px ohne horizontalen Scroll).

---

## Weitere Kennungen (in E1 mehrfach belegt)

### S-SITZUNGSABLAUF – ungültig gewordene Sitzung

- **Given** eine ungültig gewordene Sitzung (abgelaufen oder serverseitig beendet, Cookie vorhanden), **When** der Benutzer eine geschützte Aktion oder Seite aufruft, **Then** antwortet das Backend 401 `SESSION_EXPIRED` (ohne Cookie: `NOT_AUTHENTICATED`), die Oberfläche leitet zur Anmeldung mit „Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an.“ (`role=status`, Fokus auf `h1`), die **erste Anmeldung danach gelingt** (frisches CSRF-Paar), und danach wird die zuletzt geöffnete Seite angezeigt; der Hinweis erscheint nur, wenn vorher eine Sitzung bestand.
- **Testtyp:** Unit (Backend, Frontend), Integration (HTTP), Browser (ungültiges Cookie, serverseitig widerrufene Sitzung).
- **Beispiele E1:** `…/inbound/http/SecurityContextWrapperTest.java` › `requiredRouteWithRevokedCookieRejectsAsExpiredAndUnbinds` (401, `SESSION_EXPIRED`); `AuthApiIT` › `expiredSessionReturnsCsrfTokenValidWithoutTheExpiredSessionCookie` (Regression des im Browser gefundenen Fehlers CSRF nach Ablauf); `LoginPage.test.tsx` › `zeigt den Ablaufhinweis bei einer abgelaufenen Sitzung`; `frontend/src/auth/AuthProvider.test.tsx` › `zeigt einen Ablaufstatus nur, wenn zuvor eine Sitzung bestand`. Browser: Story-Nachweis US-1.2 AC4, US-1.4 (nachgeholt mit echter geschützter Aktion).

### S-PASSWORT-GEHEIM – Passwörter nie in URL, Antwort oder Log

- **Given** eine Aktion mit Passwort (Anmelden, Ändern, Anlegen, Zurücksetzen), **When** Adresse, Antworten, Logausgabe (Backend und Frontend-Container), DOM, Storage und Verlauf geprüft werden, **Then** erscheint **kein** Passwort außer im Eingabefeld des Handelnden; Passwörter gehen nur im Anfragekörper (POST), nie in der URL; eine Ablehnung nennt das eingegebene Passwort nicht.
- **Testtyp:** Integration (HTTP mit Log-Capture), Browser (URLs, DOM, Storage, Antworten und `docker compose logs`).
- **Beispiele E1:** `AuthApiIT` › `initialPasswordChangeIsAllowedAndKeepsTheCurrentSession` (Passwörter nicht in Log), `policiesAndAnonymousSessionArePublicAndLoginRequiresCsrf` (falsches Passwort nicht in der Antwort); `UserApiIT` › `administersUsersAndEnforcesManagerPermissionAndInitialChangeOverHttp` (Initial- und Reset-Passwort nicht in Antwort, Liste, Log). Browser: Story-Nachweis US-1.3 AC14, US-1.4 AC14, US-1.5 (UX), US-1.6 (UX).

### S-NICHT-MEHR-VORHANDEN – Objekt nicht (mehr) vorhanden

- **Given** ein Objekt wurde zwischenzeitlich gelöscht oder nie angelegt, **When** seine Detailseite aufgerufen oder eine Aktion darauf ausgelöst wird, **Then** antwortet das Backend 404 mit dem Objektcode (z. B. `USER_NOT_FOUND`); die Oberfläche zeigt „Dieser … existiert nicht mehr.“ mit **Link zurück zur Liste** (kein technischer Fehler), die Liste ist aktuell, und ein offener Bestätigungsdialog bleibt mit Meldung offen.
- Reihenfolge: Rechteprüfung kommt vor Objektsuche (S-AUTH), sonst gibt 404 die Existenz preis.
- **Testtyp:** Integration, Unit (Dienst, Frontend), Browser (zwei Browserkontexte).
- **Beispiele E1:** `UserApiIT` (Detail und Löschen eines fehlenden Benutzers: 404 `USER_NOT_FOUND`); `UserAdministrationServiceTest` › `reportsMissingUserBeforeValidatingPassword`; `UserDetailPage.test.tsx` › `zeigt für nicht mehr vorhandene Konten den vorgesehenen Zustand mit Rückweg`, `zeigt bei zwischenzeitlichem Löschen 404 mit Listenlink, ohne den Dialog zu schließen`. Browser: Story-Nachweis US-1.5 AC7, US-1.6 AC9.

**Bewusst nicht aufgenommen** (nur Einzelbeleg oder nur Browser-Nachweis): Rückfrage beim Verwerfen von Eingaben (nur US-1.4), Lade-/Leerzustand von Listen (nur US-1.4), Responsive 320 px als eigene Kennung (steckt in S-A11Y), Bestätigungsdialog für Löschen (US-1.6, Muster für Löschstories).

## Auffälligkeiten aus E1 (zur Entscheidung, nicht in Stories rückwirkend geändert)

1. **Passwortfelder nach Fehlern uneinheitlich:** US-1.2 AC8 verlangt „Eingaben bleiben erhalten“; `ChangePasswordForm` leert sie nach **jedem** Serverfehler (auch 5xx/CSRF, US-1.3 AC13); `LoginPage` behält sie bei Netzwerk-/503-Fehlern, leert sie nur nach `LOGIN_FAILED`. S-FEHLER-SERVER verlangt deshalb: Passwort geleert nur laut Story, sonst erhalten.
2. **CSRF-Meldung mehrfach abgebildet:** `ErrorNotice`, `LoginPage`, `UserDetailPage` und `ChangePasswordForm` bilden `CSRF_INVALID` je selbst auf Text ab. Kandidat für Zentralisierung (Vorarbeit T-F1).
3. **Server-/CSRF-Banner und CSRF-Ablehnung wurden im Browser in E1 fast nie ausgelöst** (nur Komponenten- und Backend-Tests; Ausnahme erzwungener Netzwerkfehler US-1.6): der Rauchtest `scripts/smoke/` löst sie noch nicht aus (Ergänzung bei der ersten Story, die ein Banner ändert).
4. **Fehlende Belege:** fremder Origin (S-CSRF), Dokumenttitel der E1-Seiten (S-FOKUS-SEITENWECHSEL), Referenz-Löschen (S-LOESCHEN-REFERENZ).
5. **Fokus bei Fehlern in jsdom nur simuliert:** echter Beleg nur im Browser-Nachweis der Story (US-1.5), seit `scripts/smoke/` wiederholbar (Gegenprobe rot bei eingebautem Fehler).

## Änderungshistorie

| Datum | Änderung |
|---|---|
| 2026-12-06 | Erstfassung: 10 Pflichtkennungen, 3 weitere aus E1 (S-SITZUNGSABLAUF, S-PASSWORT-GEHEIM, S-NICHT-MEHR-VORHANDEN). |
| 2026-12-06 | Browser-Verweise auf scripts/smoke/ (A3) aktualisiert. |
| 2026-12-06 | S-AUTH: Für mandantengebundene Routen gilt 404 ohne Existenzhinweis, für reine Administrator-Routen 403 (E2, Klärung K1). |
| 2026-12-06 | R2: Testebenen T1 bis T4 statt „Integration (HTTP)“ je Story. S-AUTH, S-CSRF, S-SITZUNGSABLAUF sind zentral getestet (Routentabelle, Rekorder-Fake); eine Story ergänzt nur ihre Routenzeile, den Dienst-Test (Recht vor Suche) und den Frontend-Guard-Test. S-DOPPELTER-NAME, S-NICHT-MEHR-VORHANDEN und `VERSION_CONFLICT` prüft die Story auf T1/T2; Unique-Index/Race und `UPDATE … WHERE version` einmal je SQL-Art als T3. |
| 2026-12-08 | S-LOESCHEN-REFERENZ: erster Referenzbeleg US-2.25; neue Kennung S-LOESCHEN-DIALOG für die in US-2.24 und US-2.25 belegte gezielte Dialog-/Fokusmechanik. |
| 2026-12-08 | S-LOESCHEN-REFERENZ und S-LOESCHEN-DIALOG um Belege US-2.29 ergänzt; Hinweis zu Anzahlen statt Namen bei `CLIENT_NOT_EMPTY`. |
