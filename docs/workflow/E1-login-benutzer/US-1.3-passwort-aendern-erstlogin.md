# US-1.3: Passwort ändern (Pflicht beim Erstlogin, freiwillig unter „Mein Konto")

- **Status:** Done
- **Etappe:** E1 Login & Benutzerverwaltung
- **Priorität:** Must (Erstlogin muss Passwortwechsel erzwingen, siehe Strategie Abschnitt 6)
- **Abhängigkeiten:** US-1.1, US-1.2

## Story

Als angemeldeter Benutzer möchte ich mein Passwort ändern können, und beim ersten Anmelden mit einem Initialpasswort dazu verpflichtet werden, damit nur ich mein Passwort kenne und ein weitergegebenes Initialpasswort nicht dauerhaft gilt.

## INVEST-Begründung

Baut auf Anmeldung/Rahmen auf; vorführbar mit dem Start-Administrator allein (Erstlogin), ohne Benutzerverwaltung. Klein: ein Formular, zwei Einstiege (Pflicht und freiwillig).

## Scope

- IN: Erzwungener Passwortwechsel nach Anmeldung mit Initialpasswort (Start-Administrator; später jeder neu angelegte oder zurückgesetzte Benutzer); freiwilliger Passwortwechsel auf der Seite „Mein Konto"; Passwortrichtlinie der Bibliothek mit verständlichen Feldfehlern.
- OUT: Passwort vergessen/E-Mail-Rücksetzung (O7), Passwort-Stärkeanzeige, Zurücksetzen durch Administrator (US-1.5), Passwort-Historie.

## Akzeptanzkriterien

### Erstlogin (Pflicht)

- **AC1 – Zwang nach Anmeldung:** Given ein Benutzer meldet sich mit einem Initialpasswort an, When die Anmeldung gelingt, Then erscheint statt der Startseite die Aufgabe „Neues Passwort festlegen" (eigene Adresse) mit dem Hinweis „Aus Sicherheitsgründen müssen Sie Ihr Initialpasswort ändern, bevor Sie fortfahren." und dem Fokus auf der Hauptüberschrift.
- **AC2 – Keine Umgehung:** Given der Passwortwechsel steht aus, When der Benutzer eine andere Adresse der Anwendung aufruft oder eine andere geschützte Backend-Anfrage sendet, Then wird er zum Passwortwechsel geleitet bzw. das Backend lehnt ab (nur Passwortwechsel und Abmelden sind erlaubt). *(Integration)*
- **AC3 – Abmelden bleibt möglich:** Given der Passwortwechsel steht aus, When „Abmelden" betätigt wird, Then wird der Benutzer abgemeldet; der Zwang besteht bei der nächsten Anmeldung weiter. Es gibt kein „Abbrechen", das zur Startseite führt.
- **AC4 – Erfolg im Erstlogin:** Given gültige Eingaben, When „Passwort ändern" betätigt wird, Then erscheint die Startseite (Fokus auf Hauptüberschrift, keine Erfolgsmeldung), der Zwang entfällt, eine spätere Anmeldung gelingt mit dem neuen Passwort, und das alte Passwort wird abgewiesen.

### Freiwillig unter „Mein Konto"

- **AC5 – Eigener Ort:** Given ein angemeldeter Benutzer ohne ausstehenden Zwang, When er in der Navigation „Mein Konto" öffnet, Then erscheint eine Seite (eigene Adresse) mit Überschrift „Mein Konto", dem Anmeldenamen (nur lesend) und dem Formular zum Ändern des Passworts. Der Navigationspunkt „Mein Konto" ist für jeden angemeldeten Benutzer vorhanden.
- **AC6 – Erfolg freiwillig:** Given gültige Eingaben, When „Passwort ändern" betätigt wird, Then erscheint nahe der Schaltfläche die Meldung „Passwort geändert" (die Wirkung wäre sonst unsichtbar), die Passwortfelder sind geleert, die Meldung wird angesagt und bleibt bis zur nächsten Aktion bestehen (auch bei reduzierter Bewegung; kein automatisches Ausblenden). Der Benutzer bleibt angemeldet.
- **AC7 – Abbrechen:** Given die Seite „Mein Konto" mit teilweise eingegebenen Werten, When der Benutzer zu einer anderen Seite navigiert, Then gehen die Eingaben ohne Rückfrage verloren (Passwortfelder, bewusste Entscheidung, siehe Notizen); es gibt keine Meldung.

### Validierung (beide Einstiege)

- **AC8 – Pflichtfelder:** Given ein leeres Feld, When „Passwort ändern" betätigt wird, Then erscheint am Feld eine Inline-Meldung („Aktuelles Passwort eingeben" usw.), der Fokus liegt auf dem ersten fehlerhaften Feld, es wird nichts gesendet.
- **AC9 – Aktuelles Passwort falsch:** Given ein falsches aktuelles Passwort, When gesendet wird, Then erscheint am Feld „Aktuelles Passwort" „Das aktuelle Passwort ist nicht korrekt."; das Passwort wird nicht geändert.
- **AC10 – Wiederholung ungleich:** Given „Neues Passwort" und „Neues Passwort wiederholen" unterscheiden sich, When gesendet wird, Then erscheint am Wiederholungsfeld „Die Passwörter stimmen nicht überein."; Prüfung kann schon vor dem Senden erfolgen.
- **AC11 – Neues gleich altes:** Given das neue Passwort ist gleich dem aktuellen, When gesendet wird, Then erscheint am Feld „Neues Passwort" „Das neue Passwort muss sich vom aktuellen unterscheiden."
- **AC12 – Passwortrichtlinie:** Given ein neues Passwort verletzt die Richtlinie (Länge/Komplexität laut Bibliothek/Architekt), When gesendet wird, Then nennt der Feldfehler die verletzte Regel konkret („Mindestens … Zeichen" o. ä.); die Regel steht bereits vorab als Hilfetext am Feld (Hilfetext vor dem Fehler).
- **AC13 – Fehlerverhalten:** Given Serverfehler oder abgelehnter CSRF-Nachweis, When gesendet wird, Then gilt das Verhalten aus US-1.2 AC5/AC8; Passwortfelder werden geleert, der Hinweis bleibt am Formular.
- **AC14 – Keine Preisgabe:** Given Passwortänderungen, When Adresse, Logs, Antworten und Browser-Verlauf geprüft werden, Then erscheint kein Passwort in URL, Logs oder Antworten.
- **AC15 – Doppelklick:** Given ein laufender Änderungsvorgang, When erneut betätigt wird, Then wird nicht doppelt gesendet.

## UX-Kriterien

- **UX1 – Aufgabe:** Das Formular (Felder „Aktuelles Passwort", „Neues Passwort", „Neues Passwort wiederholen"; Hauptaktion „Passwort ändern") steht unter „Mein Konto" unter einer Gruppenbeschriftung „Passwort ändern", die näher an den Feldern steht als am Anmeldenamen darüber (auch bei Umbruch). Auf der Pflicht-Seite heißt die Überschrift „Neues Passwort festlegen"; dort kein Eyebrow/keine Wiederholung.
- **UX2 – Felder:** Sichtbare Labels, Passwortfelder mit passendem `autocomplete` (aktuelles/neues Passwort), Einfügen nie blockiert; Hilfetext vor Fehler; Fehler am Feld, programmatisch verknüpft, Fokus auf erstem fehlerhaften Feld.
- **UX3 – Tastatur/A11y:** Reihenfolge logisch, Enter sendet, Fokus sichtbar; Pflichtseite zeigt „Abmelden" im Rahmen erreichbar.
- **UX4 – Responsiv:** Alle Felder, Hinweise und Aktionen bleiben von 320 px bis Desktop und bei 200 % Zoom vollständig erreichbar.
- **UX5 – Sprache:** Alle Texte als i18n-Schlüssel; „Passwort ändern" heißt Aktion und Gruppe gleich (eine Namensgebung).
- **UX6 – Rückmeldung:** Erfolg freiwillig als angesagter Text nahe der Schaltfläche; im Erstlogin nur Kontextwechsel.

## Annahmen / Notizen

- **Bewusste Abweichung:** Standard „eingegebene Werte bleiben nach Fehler erhalten" gilt für das Passwort nicht nach serverseitigen Fehlern (Sicherheit; Passwortfelder werden geleert). Clientseitige Fehler behalten die Werte.
- Zu klären (Architekt): Markiert die Bibliothek ein Initialpasswort als „Wechsel erforderlich" (Flag/Ablauf)? Falls nein, wie wird der Zwang gesichert (nur in Anwendungsschicht, nicht daneben eigene Rechtelogik)? Werden andere Sitzungen desselben Benutzers nach Passwortwechsel beendet? Passwortrichtlinie der Bibliothek.
- Wenn die Bibliothek den Zwang nicht kennt, bitte `@product-owner` rückfragen (Umfang der Story).

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
| 2026-12-05 | In Progress | Backend umgesetzt und gegen Unit-, Architektur- und HTTP/PostgreSQL-Integrationstests verifiziert; Frontend-Akzeptanzkriterien sind nicht Teil dieses Arbeitspakets. |
| 2026-12-05 | Done | Frontend umgesetzt (gemeinsames Formular, Zwangsseite `/password`, „Mein Konto“, Routenschutz); Browser-Rauchtest im echten Chrome gegen frischen Compose-Stack bestanden. Siehe Abschnitt „Verifikation (Frontend und Browser)“. |

## Verifikation (Backend)

- **AC1:** Die Login-Antwort meldet `passwordChangeRequired: true` fuer das Initialpasswort. Die Bibliothek verweigert geschuetzte Use-Case-Aufrufe bis zum Wechsel; der Vertragstest prueft dies fuer `getUsers`. Ein geschuetzter Daten-HTTP-Endpunkt existiert noch nicht, daher kein HTTP-Test fuer eine solche Route.
- **AC2:** Die Bibliothek erzwingt die Wechselpflicht fuer andere Use-Case-Aufrufe; `/api/auth/session`, `/api/auth/logout` und `/api/auth/password` sind fuer den ausstehenden Wechsel erreichbar. Kein Produktiv-Testendpunkt wurde nur fuer diesen Test angelegt.
- **AC3:** Abmelden bleibt moeglich; die Integration prueft danach, dass eine erneute Anmeldung mit dem Initialpasswort wieder `passwordChangeRequired: true` liefert.
- **AC4:** Nach erfolgreichem Wechsel meldet die Sitzung `passwordChangeRequired: false`; das neue Passwort funktioniert, das alte wird mit `LOGIN_FAILED` abgewiesen. Das bestehende Session-Cookie bleibt ohne Rotation gueltig.
- **AC8-AC12 (serverseitig):** Gesammelte/konkrete Feldfehler fuer fehlende Passwoerter, Laengenverletzungen, unveraendertes Passwort und falsches aktuelles Passwort. AC10 (Passwortwiederholung) ist ausschliesslich Client-Pruefung und hier nicht umgesetzt.
- **AC13:** CSRF-Schutz besteht fuer die Passwortmutation; bestehende CSRF-Tests decken den Ablehnungsfall ab. Leeren von Feldern und Formularhinweis sind Frontend-Verhalten und nicht verifiziert.
- **AC14:** Integrationstest prueft Passwortwerte in HTTP-Antworten und Logausgabe; sie werden nicht ausgegeben. Passwoerter stehen im POST-Body, nicht in der URL.
- **AC15:** Doppelsendung wird gemaess Vorgabe nicht serverseitig verhindert.
- **AC5-AC7 und UX-Kriterien:** nicht Teil dieser Backend-Verifikation.

## Verifikation (Frontend und Browser)

Stand 2026-12-05: Backend `mvn test` 85 Tests (`-DexcludedGroups=integration` 69); Frontend `typecheck`, `npm test` 109 Tests (in 8 Gesamtläufen ohne Fehlschlag), `build` grün. Browser-Rauchtest in Chrome headless gegen einen frisch aufgebauten Compose-Stack (`down -v`, `up -d --build`); Testpasswörter zufällig, nie ausgegeben. Skripte und Ergebnisse liegen außerhalb des Repositorys.

| Kriterium | Prüfung / Stand |
|---|---|
| AC1 | Browser: Login mit Initialpasswort führt nach `/password` (h1 „Neues Passwort festlegen“, Hinweistext, Fokus auf h1). |
| AC2 | Browser: Direktaufruf von `/` und `/account` leitet nach `/password`; `GET /api/auth/session` liefert `passwordChangeRequired=true`. **Einschränkung:** Ablehnung weiterer geschützter Backend-Anfragen (403 `PASSWORD_CHANGE_REQUIRED`) ist nur im Bibliotheks-Vertragstest belegt, nicht über HTTP, da noch kein geschützter Daten-Endpunkt existiert; Nachweis über HTTP folgt mit US-1.4. |
| AC3 | Browser: kein „Abbrechen“; Rahmen zeigt nur „Angemeldet als …“ und „Abmelden“; nach Abmelden und erneuter Anmeldung besteht der Zwang weiter. |
| AC4 | Browser: nach gültigem Wechsel Startseite mit Fokus auf h1 ohne Erfolgsmeldung; altes Passwort wird abgewiesen, neues führt ohne Zwang zur Startseite. |
| AC5 | Browser: „Mein Konto“ mit Anmeldename nur lesend und Gruppe „Passwort ändern“; Navigationspunkt vorhanden. |
| AC6 | Browser: „Passwort geändert“ im selben Container wie die Schaltfläche (`role=status`, `aria-live=polite`), Felder geleert, Meldung bleibt, Benutzer bleibt angemeldet. |
| AC7 | Komponententest (Eingaben gehen bei Seitenwechsel ohne Rückfrage verloren); im Browser nicht geprüft. |
| AC8–AC12 | Browser: Pflichtfelder (Inline, Fokus erstes Feld, 0 Anfragen), falsches aktuelles Passwort, Wiederholung ungleich (ohne Anfrage), neu gleich alt, 7 Zeichen mit „Mindestens 8 Zeichen“; Richtlinien-Hilfetext war vorab sichtbar. Backend: `AuthServiceTest`, `AuthApiIT`. |
| AC13 | Passwortfelder werden nach Serverfehler geleert (Browser, falsches Passwort). Serverfehler/CSRF-Ablehnung im Browser nicht ausgelöst; per Komponenten- und Backend-Test belegt. |
| AC14 | Browser: Passwort nie in einer URL; `docker compose logs backend` enthält weder Initial-, Neu- noch Falschpasswörter (0 Treffer). Backend-Test mit Log-Capture. |
| AC15 | Browser: Doppelklick löst genau eine Anfrage aus. |
| UX1–UX6 | Per Test und Browser: Labels, `autocomplete`, Hilfetext vor Fehler, Fehler am Feld, Fokus; 320 px ohne horizontalen Scroll auf `/password` und `/account` (auch mit Fehlermeldungen); Texte über i18n; `axe` ohne Verstöße. |

Beobachtung: Die Pflichtmeldung bei leerem Wiederholungsfeld lautet „Neues Passwort wiederholen“ und ist damit gleichlautend mit dem Feldlabel; vom Kriterium gedeckt („usw.“), aber wenig aussagekräftig – Kandidat zur Textverbesserung. Ein Frontend-Test (`PasswordPages`) schlug einmal im Gesamtlauf fehl, während parallel ein Docker-Build lief; nicht reproduzierbar (Datei allein 10/10, Gesamtlauf 8/8), vermutlich Zeitfenster unter hoher Last.

Nicht prüfbar bzw. durch den Auftraggeber zu bestätigen: Screenreader-Ausgabe, Tastaturreihenfolge im Browser, 200 %-Zoom, Firefox/Safari, echte Mobilgeräte, Kontrastmessung am Bildschirm.