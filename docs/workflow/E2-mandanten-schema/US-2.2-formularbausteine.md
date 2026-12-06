# US-2.2: Formularbausteine (Feld, Fokus auf ersten Fehler, Meldungsabbildung) (T-F1)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema (Enabler, verhaltensneutral bis auf AC6/AC7)
- **Priorität:** Must – E2 bringt viele Formulare; Fehler-Markup und -Abbildung würden sonst je Seite kopiert.
- **Abhängigkeiten:** keine
- **Größe:** klein (Frontend)
- **Parallelisierbar mit:** US-2.1; US-2.3 (Konfliktstelle `LoginPage.tsx`, sonst getrennt); keine anderen Sprachdatei-Änderungen gleichzeitig (`de.json`)

## Story

Als Entwicklerteam möchten wir gemeinsame Formularbausteine (Feldblock, Fokus auf das erste fehlerhafte Feld, zentrale Meldungsabbildung), damit alle heutigen und kommenden Formulare Fehler gleich zeigen, ohne Verhalten zu verschlechtern.

## Scope

- IN: Anlass: Fehler-Markup und -Abbildung stehen je Seite inline (voraussichtlich `LoginPage`, `ChangePasswordForm`, `UserCreatePage`, `UserDetailPage`, `ErrorNotice`, `de.json`). Befunde: (a) `UserCreatePage` zeigt bei Feldfehlern mit unbekanntem Feldnamen nichts, kein Banner und keinen Fokus; (b) `ChangePasswordForm` zeigt dann ein Banner, fokussiert aber ein Feld ohne Meldung; (c) `CSRF_INVALID` ist je Seite abgebildet, in `de.json` doppelt vorhanden (Block `errors`) und mit zwei Texten (Anmeldung/Aktion); (d) Passwortfelder werden uneinheitlich geleert (Katalog, Auffälligkeit 1).
- OUT: neue Funktionen, Backend-Codes (US-2.4), Layout-Routen (US-2.5), Wiederherstellen des `disabled`-Verbots für Felder des Fremdstands (Felder bleiben bei `pending` bedienbar wie heute).

## Gilt

`S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y` (Bausteine selbst und alle vier Formulare)

## Eigene Akzeptanzkriterien

- **AC1 – Gemeinsame Bausteine:** Given die Formulare Anmeldung, Passwort ändern, Benutzer anlegen, Passwort zurücksetzen, When sie Feld, Hilfetext, Feldfehler und Fehlerfokus darstellen, Then nutzen alle dieselben Bausteine; kein seitenlokales Fehler-Markup bleibt.
- **AC2 – Verhalten unverändert:** Given die bestehenden Seitentests und `axe` in allen Zuständen, When sie laufen, Then sind sie grün; Fokusziele, Texte und Reihenfolge Label → Hilfetext → Fehler bleiben.
- **AC3 – Wartezustand:** Given ein laufendes Absenden, When die Seite geprüft wird, Then ist kein Eingabefeld deaktiviert; der Auslöser behält Wartetext und Fokusrückgabe über `useSubmit` (kein Fokusverlust nach `BODY`).
- **AC4 – Unbekannter Feldname:** Given 422 `VALIDATION_FAILED` mit Feldfehlern ohne bekanntes Feld oder ohne Feldfehler, When die Antwort eintrifft, Then erscheint auf allen vier Seiten ein Banner (`role=alert`, Fachsprache) nahe der Aktion, der Fokus liegt auf dem Auslöser, Eingaben (außer Passwort, AC5) bleiben.
- **AC5 – Passwortfelder:** Given ein Fehler, When er das Passwort fachlich ablehnt (Feldfehler am Passwort, `LOGIN_FAILED`, `CURRENT_PASSWORD_WRONG`), Then wird geleert wie bisher; bei 5xx, Verbindungs-, CSRF- und unbekannten Feldfehlern bleiben Passwortfelder erhalten. Bewusste Abweichung von US-1.3 AC13 (leerte nach jedem Serverfehler), Bestätigung offen.
- **AC6 – CSRF zentral:** Given `CSRF_INVALID` auf einer der Seiten (auch Anmeldung), When die Meldung erscheint, Then stammt sie aus genau einer Abbildung Code → Sprachschlüssel mit der Fallback-Kette Feldcode → allgemein; kein doppelter Schlüssel in `de.json`; die Parameterwahl hängt nicht an Präfixen wie `code.startsWith('USERNAME')`.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-FOKUS-FEHLER | bleibt grün: `ChangePasswordForm.test › validiert Pflichtfelder und Wiederholung ohne Anfrage und fokussiert das erste Fehlerfeld`, `UserDetailPage.test › stellt nach echtem Browser-Fokusverlust bei %s den Fokus wieder her`; neu `useFocusFirstError.test › fokussiert erstes Fehlerfeld in Feldreihenfolge, sonst den Auslöser`; Rauchtest: „Fehlgeschlagene Anmeldung …“, „Zu kurzes Passwort …“, „Detail und Passwort-Reset …“ | |
| S-I18N | bleibt grün: `i18n.test › jeder Schluessel der deutschen Sprachdatei wird im Code verwendet` (3 Tests) | |
| S-A11Y | bleibt grün: je Seite `besteht axe` (Login, ChangePasswordForm, UserCreatePage, UserDetailPage); neu `FormField.test › verbindet Label, Hilfetext und Fehler und besteht axe` | |
| AC1/AC2 | alle `LoginPage.test`, `ChangePasswordForm.test`, `UserCreatePage.test`, `UserDetailPage.test` unverändert grün (Texte nur bei AC5/AC6 angepasst) | |
| AC3 | neu `FormField.test › deaktiviert kein Feld bei pending`; `LoginPage.test › UX3/AC14` bleibt grün; Rauchtest: Fokus nach Absenden | |
| AC4 | neu je Seite: `… › zeigt bei VALIDATION_FAILED mit unbekanntem Feld ein Banner und fokussiert den Auslöser` (Fehlerform `{status, code, fieldErrors:[{field,code,params}]}` wie die API); Rauchtest: Schritt „Verbindungsfehler bei Anmeldung → Banner, Eingaben erhalten, Fokus auf Auslöser“ (Harness-Erweiterung nötig, Katalog Auffälligkeit 3) | |
| AC5 | `ChangePasswordForm.test › zeigt Serverfehler am Feld, leert Passwörter …` bleibt; neu: `… › behält Passwörter bei 503 und CSRF` (Anmeldung, Passwort ändern, anlegen, zurücksetzen) | |
| AC6 | `LoginPage.test › AC12`, `ErrorPages.test › zeigt eine sichere Aktionsmeldung fuer %s`, `UserDetailPage.test › meldet CSRF-Fehler …` bleiben; neu `messages.test › bildet jeden Code über die Fallback-Kette ab` | |

## Annahmen und offene Fragen

- Frage Auftraggeber: AC5 (Passwort bleibt bei Nicht-Passwortfehlern) und ein einheitlicher CSRF-Text auch für die Anmeldung ändern sichtbares Verhalten; sonst Status quo festschreiben.
- Rauchtest: Gegenprobe mit eingebautem Fehler (README Gegenprobe) vor Abschluss.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeit T-F1 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
