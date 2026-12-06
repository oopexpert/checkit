# US-1.6: Benutzer löschen

- **Status:** Done
- **Etappe:** E1 Login & Benutzerverwaltung
- **Priorität:** Should
- **Abhängigkeiten:** US-1.5 (Detailansicht), US-1.4

## Story

Als Administrator möchte ich einen nicht mehr benötigten Benutzer löschen, damit ausgeschiedene Personen keinen Zugang behalten und die Benutzerliste aktuell bleibt.

## INVEST-Begründung

Eigenständige destruktive Aktion mit eigener Bestätigung und Schutzregeln; klein und einzeln prüfbar.

## Scope

- IN: Aktion „Benutzer löschen" in der Detailansicht mit gezielter Bestätigung; Folgen für Sitzungen und Anmeldung; Schutz des eigenen Kontos und des letzten Administrators.
- OUT: Papierkorb/Rückgängig, Archivierung, Löschen mit Mandanten-/Rechte-Abhängigkeiten (kommt erst mit E2/E6: Verhalten dann klären, Referenzintegrität), Sammellöschen.

## Akzeptanzkriterien

- **AC1 – Bestätigung benennt Gegenstand und Folge:** Given die Detailansicht eines anderen Benutzers, When „Benutzer löschen" betätigt wird, Then erscheint eine Bestätigung: Überschrift „Benutzer „anna" löschen?" (Anmeldename), Text „Das Konto wird endgültig entfernt, der Benutzer kann sich nicht mehr anmelden. Das lässt sich nicht rückgängig machen.", Aktionen „Benutzer löschen" (Hauptaktion, benennt das Ergebnis) und „Abbrechen".
- **AC2 – Sichere Voreinstellung/Fokus:** Given die Bestätigung, Then liegt der Fokus zuerst auf „Abbrechen", der Fokus ist gefangen, Escape bricht ab, nach dem Schließen kehrt der Fokus zum Auslöser zurück; kein generisches „Sind Sie sicher?".
- **AC3 – Abbrechen:** Given die Bestätigung, When „Abbrechen" betätigt wird, Then bleibt der Benutzer unverändert.
- **AC4 – Löschen:** Given die Bestätigung, When „Benutzer löschen" betätigt wird, Then kehrt der Administrator zur Benutzerliste zurück, der Eintrag fehlt, die Zählung („n Benutzer") ist aktualisiert, und der Fokus liegt auf der Hauptüberschrift; es erscheint keine zusätzliche Erfolgsmeldung (der Eintrag ist verschwunden, die Liste zeigt es). *(Integration)*
- **AC5 – Folgen für den gelöschten Benutzer:** Given der gelöschte Benutzer hatte eine Sitzung bzw. versucht sich anzumelden, When er danach eine Anfrage sendet/sich anmeldet, Then wird die Anfrage abgewiesen („nicht angemeldet") bzw. erscheint die generische Meldung „Anmeldename oder Passwort ist falsch." (US-1.1 AC6). Der Anmeldename kann danach neu vergeben werden (Annahme, Bibliotheksverhalten bestätigen).
- **AC6 – Kein Löschen des eigenen Kontos:** Given der Administrator öffnet sein eigenes Konto, When er die Aktionen sucht, Then wird „Benutzer löschen" nicht angeboten (sichtbare Erklärung, wie US-1.5 AC5); das Backend lehnt den direkten Aufruf zum Löschen des eigenen Kontos ab.
- **AC7 – Letzter Administrator:** Given der Benutzer ist der letzte Administrator, When gelöscht werden soll, Then lehnt das Backend (Bibliotheksverhalten) ab, die Oberfläche zeigt „Der letzte Administrator kann nicht gelöscht werden." in der Bestätigung/nahe der Aktion, und der Zustand ist unverändert. *(Test auf Bibliotheksebene mit zusätzlichem Test-Administrator)*
- **AC8 – Berechtigung:** Given ein Benutzer ohne Administratorrecht oder anonym, When die Löschfunktion aufgerufen wird, Then → „verboten" bzw. „nicht angemeldet" ohne Datenpreisgabe; es wird nichts gelöscht.
- **AC9 – Bereits gelöscht:** Given der Benutzer wurde zwischenzeitlich gelöscht, When bestätigt wird, Then erscheint „Dieser Benutzer existiert nicht mehr."; die Liste wird aktualisiert, es entsteht kein Fehler.
- **AC10 – Fehler/CSRF/Doppelklick:** Given Serverfehler, ungültiger CSRF-Nachweis oder doppelte Betätigung, Then gilt US-1.2 AC5/AC8; es wird höchstens einmal gelöscht; der Dialog bleibt bei Fehlern offen mit Meldung nahe der Aktion.

## Verifikation (Backend)

- Implementiert: DELETE-Endpunkt mit SESSION_REQUIRED und CSRF-Prüfung, Berechtigungs- und Selbstschutzreihenfolge, Bibliotheksfehlercodes sowie Löschfolgen für Sitzungen und Wiedervergabe des Anmeldenamens.
- Tests: `UserAdministrationServiceTest`, `UserApiIT`, `SecurityExceptionTranslatorTest` und AC7-Schutztest über die oopsecurity-In-Memory-API.
- Schnelle und Integrationstests: 2026-12-06 erfolgreich (gezielte Tests: 25; ohne Integrationsgruppe: 83; ArchitectureTest: 13).
- Voller Docker-Testlauf: `mvn test` zweimal hintereinander erfolgreich, jeweils 100 Tests, 0 Fehler/Fehlschläge/Übersprungene.

## UX-Kriterien

- **UX1 – Platzierung:** „Benutzer löschen" ist eine bewusst abgesetzte Aktion im Detail (nicht als Zeilenaktion der Liste, nicht neben Alltagsaktionen wie „Passwort zurücksetzen" (US-1.5; später „Benutzer sperren/entsperren", US-1.7)), aber in der Arbeitsansicht „Benutzer" (nicht in Systemeinstellungen), da Benutzerpflege häufige Administration ist; Bestätigung bleibt erhalten.
- **UX2 – Wahrnehmbarkeit/A11y:** Dialog mit Rolle und Namen (Überschrift), Fokus gefangen und zurückgesetzt, Aktionsnamen zugänglich eindeutig; Kontraste; destruktive Aktion nicht nur farblich erkennbar.
- **UX3 – Responsiv:** Dialog und Detailansicht von 320 px bis Desktop vollständig bedienbar; 200 % Zoom ohne Funktionsverlust.
- **UX4 – Sprache:** Texte über i18n; Aktion heißt in Auslöser, Bestätigung und Ergebnis „Benutzer löschen" (eine Namensgebung); Anführungszeichen typografisch („…").
- **UX5 – Robustheit:** Lange Anmeldenamen (200 Zeichen) brechen im Dialogtitel um, ohne zu überlaufen.

## Annahmen / Notizen

- Löschen ist endgültig; Rückgängig-Fenster ist nicht möglich bzw. nicht vorgesehen (Bibliothek löscht das Konto).
- Zu klären (Architekt): Was löscht oopsecurity mit (Sitzungen, Berechtigungen, Gruppenmitgliedschaften), Auditverhalten (läuft in der Bibliothek, keine UI in E1).
- Später: Sobald Benutzer Mandanten-/Rollenzuordnungen haben (E6), Löschverhalten und Referenzintegrität erneut prüfen.

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
| 2026-12-05 | Ready | Querverweise nach Neuschnitt von US-1.5 aktualisiert (Selbstschutz jetzt „US-1.5 AC5"; UX1 ohne Sperraktionen). Inhalt unverändert. |
| 2026-12-05 | In Progress | Backend-Löschpfad, Schutz-/Fehlercodes und Tests ergänzt; gezielte, ausgeschlossene und volle Docker-Testläufe erfolgreich. |
| 2026-12-05 | Done | Frontend (abgesetzter Bereich „Benutzerkonto“, Bestätigungsdialog, Fehlerzustände) umgesetzt; Browser-Rauchtest bestanden. Im Browser gefundener Mangel behoben: destruktive Buttons waren blau statt rot (CSS-Reihenfolge); Selektor `.button.button--danger` plus Test. Siehe Abschnitt „Verifikation (Frontend und Browser)“. |

## Verifikation (Frontend und Browser)

Stand 2026-12-05: Backend `mvn test` 100 Tests (2 volle Läufe nacheinander grün, danach nach einem Rechnerneustart `-DexcludedGroups=integration` 83 Tests grün); Frontend `typecheck`, `npm test` 144 Tests (3x ohne Fehlschlag), `build` grün. Browser-Rauchtest in Chrome headless gegen frischen Compose-Stack mit zwei Browserkontexten und echten Mausklicks (CDP). Testpasswörter zufällig, nie ausgegeben. Skripte und Ergebnisse liegen außerhalb des Repositorys.

| Kriterium | Prüfung / Stand |
|---|---|
| AC1 | Browser: abgesetzter Bereich „Benutzerkonto“ nach dem Passwort-Bereich; Dialog „Benutzer „anna“ löschen?“ mit Folgetext, modal, `aria-labelledby`/`aria-describedby`. |
| AC2 | Browser: Fokus zuerst auf „Abbrechen“; Tab und Shift+Tab bleiben im Dialog. |
| AC3 | Browser: Escape und Klick auf „Abbrechen“ schließen den Dialog, Fokus kehrt zum Auslöser zurück, Benutzer besteht weiter (kein `DELETE`). |
| AC4 | Browser: genau ein `DELETE`, Rückkehr zur Liste, Eintrag fehlt, Zählung aktualisiert, Fokus auf `h1` „Benutzer“, keine Erfolgsmeldung. |
| AC5 | Browser: Sitzung des gelöschten Benutzers endet (Reload führt zu `/login` mit Ablaufhinweis), Anmeldung scheitert mit der Standardmeldung, der Name ist neu vergebbar und der neue Benutzer kann sich anmelden. Backend: `UserApiIT`. |
| AC6 | Browser: eigenes Konto zeigt „Das eigene Konto kann nicht gelöscht werden.“ statt der Aktion; direkter Aufruf liefert 409 `OWN_ACCOUNT_PROTECTED`, Sitzung bleibt gültig. |
| AC7 | Nur auf Bibliotheksebene belegt (zweiter Administrator über `SecurityUseCase.grantPermission`, `LastAdminDeleteException`, Zustand unverändert) sowie Übersetzer-Test `LAST_ADMINISTRATOR`. Über HTTP/Oberfläche in E1 nicht auslösbar (nur ein Administrator, eigenes Konto durch `OWN_ACCOUNT_PROTECTED` geschützt); Text und Übersetzung sind vorhanden. Gleiches gilt für `SYSTEM_USER_PROTECTED`. |
| AC8 | Browser: Nicht-Administrator sieht „Keine Berechtigung“; `DELETE` 403 `FORBIDDEN` (auch für nicht existierende Benutzer, kein Informationsleck), ohne CSRF 403 `CSRF_INVALID`, anonym 401; der Benutzer bleibt bestehen. |
| AC9 | Browser: in einem zweiten Kontext zwischenzeitlich gelöschter Benutzer – Bestätigen zeigt „Dieser Benutzer existiert nicht mehr.“ mit Link zur Liste; Link führt zur aktualisierten Liste, Fokus auf `h1`. |
| AC10 | Browser: Doppelklick löst genau ein `DELETE` aus. Bei 404 und bei erzwungenem Netzwerkfehler bleibt der Dialog offen, die Meldung (`role=alert`) steht im Dialog, der Fokus bleibt auf „Benutzer löschen“ (nie `BODY`); erneuter Versuch gelingt. CSRF-Ablehnung im Browser nicht ausgelöst (Backend-/Komponententests). |
| UX | Browser: 320 px ohne horizontalen Scroll auf Detailseite, Dialog und 404-Seite, auch mit 30-Zeichen-Name (Titel bricht um); Passwörter nirgends in URL, DOM, Storage, 139 Antworten und Backend-Logs; `axe` ohne Verstöße im Test. |

Gefundener und behobener Mangel: „Benutzer löschen“ (Auslöser und Bestätigen) war blau statt rot, weil `.button--danger` in `base.css` vor `.button` stand und bei gleicher Spezifität unterlag. Behoben mit `.button.button--danger` (höhere Spezifität, unabhängig von der Reihenfolge); Test in `styles.test.ts` sichert Selektor und Kontrast (weiß auf `#b3261e`). Die Farbe wurde nach der Korrektur nicht erneut im Browser betrachtet; die Wirkung folgt aus der Spezifität, eine Sichtprüfung durch den Auftraggeber ist sinnvoll.

Beobachtung: Eine In-App-Navigation des gelöschten Benutzers (z. B. „Mein Konto“) löst nur das öffentliche `GET /api/policies` aus und zeigt deshalb noch nicht sofort die Anmeldeseite; erst Reload oder ein authentifizierter Aufruf führt zu `/login` mit dem Ablaufhinweis. Das entspricht „nächster Seitenaufruf“ und wurde so belassen.

Nicht prüfbar bzw. durch den Auftraggeber zu bestätigen: AC7 über die Oberfläche, 200 %-Zoom, 200 Zeichen lange Namen (nur 30 Zeichen geprüft, längere lehnt das Backend ab), Screenreader-Ausgabe, Firefox/Safari, echte Mobilgeräte, Sichtprüfung der roten Schaltfläche.