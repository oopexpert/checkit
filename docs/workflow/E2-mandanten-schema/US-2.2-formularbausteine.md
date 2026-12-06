# US-2.2: Formularbausteine (Feld, Fokus auf ersten Fehler, Meldungsabbildung) (T-F1)

- **Status:** Done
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
| S-FOKUS-FEHLER | bleibt grün: `ChangePasswordForm › validiert Pflichtfelder und Wiederholung ohne Anfrage und fokussiert das erste Fehlerfeld`, `UserDetailPage › stellt nach echtem Browser-Fokusverlust bei %s den Fokus wieder her`; neu `useFocusFirstError › fokussiert erstes Fehlerfeld in Feldreihenfolge, sonst den Auslöser`, `useFocusFirstError › stellt den Fokus nach dem Rendern des deaktivierten Wartetriggers wieder her`; Browser: Rauchtest durch Orchestrator | Unit-Tests grün (Gesamtlauf 20 Dateien/191 Tests); Browser offen |
| S-I18N | `i18n › jeder Schluessel der deutschen Sprachdatei wird im Code verwendet` (inkl. restlicher i18n-Tests) | 3 i18n-Tests grün in vollständigem Lauf |
| S-A11Y | je Seite `besteht axe` (Login, ChangePasswordForm, UserCreatePage, UserDetailPage); `FormField › verbindet Label, Hilfetext und Fehler und besteht axe`; Browser: Rauchtest durch Orchestrator (Tastatur/320 px) | gezielte Axe-Tests grün; Gesamt-Unitlauf ebenfalls grün; Browser offen |
| AC1/AC2 | `LoginPage`, `ChangePasswordForm`, `UserCreatePage`, `UserDetailPage` und `ErrorPages`-Tests | letzte gezielte Fehlerform-Suite: 5 Dateien/58 Tests grün; Gesamt: 20 Dateien/191 Tests grün |
| AC3 | `FormField › deaktiviert kein Feld bei pending`; `LoginPage › UX3/AC14`, `ChangePasswordForm › verhindert Doppelsendungen …`, `UserCreatePage › verhindert Doppelsendungen`, `UserDetailPage › meldet CSRF-Fehler …` prüfen, dass Felder bedienbar bleiben; `useSubmit` unverändert | gezielte und vollständige Frontend-Tests grün; Rauchtest durch Orchestrator |
| AC4 / Fehlerformen | `UserCreatePage › zeigt den Konflikt USER_ALREADY_EXISTS am Anmeldenamen und fokussiert das Feld` bildet die reale 409-Antwort ab; `LoginPage › zeigt Feldfehler unabhängig von Antwortstatus und Top-Level-Code`; `formMessages › ordnet bekannte Felder unabhängig von Status und Top-Level-Code zu`; weitere 409-Feldfehler in ChangePasswordForm, UserCreatePage und UserDetailPage. Unbekannte Felder und 422 in allen Formularen bleiben getestet. | Regression behoben; Rauchtest war zuvor ROT: „Doppelter Name -> verstaendliche Meldung“, Zeitlimit wegen fehlender Meldung. Zieltests 58/58 grün; Browser-Retest durch Orchestrator |
| AC5 | `ChangePasswordForm › zeigt Serverfehler am Feld, leert Passwörter und sendet nur zwei Werte`; `ChangePasswordForm › behält Passwörter bei %s und fokussiert den Auslöser`; entsprechende UserCreatePage-/UserDetailPage-Tests für 503, CSRF und Passwortfeldfehler 409 | Gesamt-Unitlauf grün; Abweichung zur US-1.3 AC13 siehe Annahmen |
| AC6 | `LoginPage › AC12: erneuert nach CSRF-Fehler den Nachweis und erlaubt einen erfolgreichen erneuten Versuch`; `Fehlerseiten › zeigt eine sichere Aktionsmeldung fuer %s`; `UserDetailPage › meldet CSRF-Fehler ohne Backend-Details und verhindert Doppelsendungen`; `formMessages › bildet jeden Code über die Fallback-Kette ab` | Gesamt-Unitlauf grün; einzelner Schlüssel `errors.action.CSRF_INVALID` zentral |
| Browser | Erweitertes Skript: Login-Fehler bei verzögertem Request prüft, dass Felder bedienbar bleiben, Fehlermeldung/Fokus sowie geleertes Passwort nach fachlicher Ablehnung | Hauptlauf auf frischem Stack 15/15 grün; Gegenprobe A rot am pending-Feldschritt, unveränderte Kopie 15/15 grün. Unbekannte Feldfehler sowie 5xx-/Verbindungs-/CSRF-Fehler sind nicht gezielt im Browser auslösbar; nicht abgedeckt. |

## Annahmen und offene Fragen

- Frage Auftraggeber: AC5 (Passwort bleibt bei Nicht-Passwortfehlern) und ein einheitlicher CSRF-Text auch für die Anmeldung ändern sichtbares Verhalten; sonst Status quo festschreiben.
- **Annahme/Abweichung:** AC5 wird wie in der Story umgesetzt: Passwortfelder werden bei fachlichen Passwortfehlern geleert; bei 5xx, Verbindungs-, CSRF- und unbekannten Feldfehlern bleiben sie erhalten. Das weicht von US-1.3 AC13 („nach jedem Serverfehler leeren“) ab; Bestätigung durch Auftraggeber bleibt offen.
- **Annahme:** Die zentrale CSRF-Abbildung nutzt den Aktionsschlüssel auch bei Anmeldung. Damit ändert sich der bisherige sichtbare Anmeldungstext auf den fachlich einheitlichen CSRF-Text.
- **Auffälligkeit/Befund:** Der Orchestrator-Rauchtest fand, dass `409 USER_ALREADY_EXISTS` mit `fieldErrors[{field: username, code: USERNAME_TAKEN}]` von der bisherigen Seitenauswertung verworfen wurde, weil sie `VALIDATION_FAILED` voraussetzte. Die gemeinsame Funktion `mapApiFieldErrors` wertet Feldfehler nun unabhängig von HTTP-Status und Top-Level-Code aus. Regressionstest ergänzt; Browser-Retest nicht durch Frontend ausgeführt.
- Browserlauf und Gegenproben: siehe Prüfungstabelle; nicht gezielt auslösbare Fehlerformen bleiben im Browser ungeprüft.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeit T-F1 |
| In Progress (**Beginn**) | 2026-12-06 14:30 | Welle 1, parallel mit den Nachbarstories |
| Done (**Commit**) | 2026-12-06 15:28 | Zeit laut `git log`; Zusammenfassung im Etappenprotokoll |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | ca. 58 Minuten Wellenzeit (3 Stories parallel, inkl. Review/Nachbesserung und Rauchtest-Erweiterung; nicht je Story trennbar) |
| Zeilen der Story-Datei | 70 |
| Eigene AC | 6 |
| Standardkriterien (Kennungen unter Gilt) | 3 |
| Agentenuebergaben (Auftraege) | 3 |
| Im Browser gefundene Maengel | 1 (409 USER_ALREADY_EXISTS ohne Meldung, vom Rauchtest gefunden, behoben) |
