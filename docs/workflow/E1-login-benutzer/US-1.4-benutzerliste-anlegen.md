# US-1.4: Benutzerliste und Benutzer anlegen

- **Status:** Done
- **Etappe:** E1 Login & Benutzerverwaltung
- **Priorität:** Must
- **Abhängigkeiten:** US-1.2 (Rahmen, Berechtigungsfehler), US-1.3 (Erstlogin-Zwang für neue Benutzer)

## Story

Als Administrator möchte ich die vorhandenen Benutzer sehen und neue Benutzer mit Initialpasswort anlegen, damit Kolleginnen und Kollegen sich anmelden können, ohne dass sie sich selbst registrieren.

## INVEST-Begründung

Liefert die Kernfunktion der Benutzerverwaltung (Liste + Anlegen) unabhängig von Ändern/Löschen. Wert: Demo-Schritt „Benutzer anlegen → als neuer Benutzer anmelden".

## Scope

- IN: Navigationspunkt „Benutzer" (nur Administrator); Benutzerliste (Anmeldename); Benutzer anlegen (Anmeldename + Initialpasswort); Berechtigungsschutz im Backend und in der Oberfläche; Lade-/Leer-/Fehlerzustand; neuer Benutzer muss beim ersten Login das Passwort ändern.
- OUT: Ändern/Zurücksetzen (US-1.5), Sperren/Entsperren (US-1.7, Backlog), Löschen (US-1.6), weitere Stammdaten wie Anzeigename/E-Mail (nur bei fachlichem Bedarf), Suche/Filter/Paginierung (Annahme: kleine Benutzerzahl), Gruppen-, Rollen-, Rechteverwaltung, Mandantenzuordnung (später: E2/E6; Manager/Prüfer je Mandant, Gruppen/Rollen/Rechte-Feinverwaltung).

## Akzeptanzkriterien

### Zugriff

- **AC1 – Nur Administrator:** Given ein Administrator, When er angemeldet ist, Then enthält die Navigation „Benutzer", und die Seite ist erreichbar. Given ein Benutzer ohne Administratorrecht, When er angemeldet ist, Then fehlt der Navigationspunkt; ruft er die Adresse direkt auf, erscheint „Keine Berechtigung" (US-1.2 AC6), und das Backend liefert weder Liste noch Details und legt nichts an (Aufruf der Listen- und Anlege-Schnittstelle → „verboten"). Anonym → „nicht angemeldet". *(Integration; Entscheidung über die Bibliothek, keine eigene Rechtelogik)*

### Liste

- **AC2 – Liste:** Given Benutzer existieren, When der Administrator „Benutzer" öffnet, Then erscheint eine Tabelle mit allen Benutzern, alphabetisch (ohne Beachtung der Groß-/Kleinschreibung) nach Anmeldename sortiert, mit Spaltenüberschrift „Anmeldename"; der eigene Eintrag ist als „(Sie)" gekennzeichnet; nirgends erscheint eine technische ID.
- **AC3 – Zählung mit Bezugswort:** Given die Liste, When sie angezeigt wird, Then steht neben ihr die Angabe „3 Benutzer" (Numeral + Bezugswort, Singular „1 Benutzer"), nicht als freistehende Zahl und nicht als Überschrift.
- **AC4 – Zustände:** Given die Liste wird geladen / ist nicht ladbar, When die Seite angezeigt wird, Then erscheint „Benutzer werden geladen…" mit reserviertem Platz bzw. eine verständliche Fehlermeldung mit „Erneut versuchen" (nie Rohmeldung); beides wird angesagt.

### Anlegen

- **AC5 – Aufruf der Aufgabe:** Given die Benutzerliste, When „Benutzer anlegen" betätigt wird, Then erscheint ein Formular mit „Anmeldename" und „Initialpasswort", Hauptaktion „Benutzer anlegen" und Nebenaktion „Abbrechen"; Fokus liegt auf der Überschrift/dem ersten Feld.
- **AC6 – Erfolg:** Given gültige Eingaben, When „Benutzer anlegen" betätigt wird, Then kehrt der Administrator zur Liste zurück, der neue Benutzer ist dort enthalten (Sortierung wie AC2), mit dem Textzusatz „Neu angelegt" markiert (nicht nur farblich), der Fokus liegt auf dem neuen Eintrag, die Zählung ist aktualisiert; die Markierung ist vorübergehend (nur in dieser Ansicht, bei reduzierter Bewegung bleibt sie bis zur nächsten Aktion), und es gibt keine zusätzliche Erfolgsmeldung (das Ergebnis ist in der Liste sichtbar).
- **AC7 – Anmeldename Pflicht/Form:** Given leerer, zu kurzer/langer oder unzulässiger Anmeldename, When gesendet wird, Then erscheint am Feld eine verständliche Meldung („Anmeldenamen eingeben" / „Der Anmeldename muss … Zeichen lang sein" / „… enthält unzulässige Zeichen"); Werte bleiben erhalten, Fokus auf dem ersten fehlerhaften Feld; Regeln vorab als Hilfetext sichtbar.
- **AC8 – Name bereits vergeben:** Given ein Benutzer mit gleichem Anmeldenamen existiert, When angelegt werden soll, Then erscheint am Feld „Dieser Anmeldename ist bereits vergeben."; nichts wird angelegt. (Groß-/Kleinschreibung gemäß Bibliotheksverhalten, siehe Notizen.)
- **AC9 – Passwortrichtlinie:** Given ein Initialpasswort verletzt die Richtlinie, When gesendet wird, Then erscheint am Feld die konkrete Regel (Hilfetext vorab); die Passwortfelder werden nach serverseitigem Fehler geleert, der Anmeldename bleibt.
- **AC10 – Hinweis zur Folge:** Given das Formular, Then steht als Hilfetext sichtbar: „Der Benutzer muss das Initialpasswort bei der ersten Anmeldung ändern." (Konsequenz vor der Aktion).
- **AC11 – Erstlogin des neuen Benutzers:** Given ein neu angelegter Benutzer, When er sich mit dem Initialpasswort anmeldet, Then gilt US-1.3 AC1–AC4; er sieht „Start" und „Mein Konto", aber nicht „Benutzer", und hat keinerlei weitere Rechte (Annahme, siehe Notizen). *(Demo-Schritt)*
- **AC12 – Abbrechen:** Given ein ausgefülltes Formular, When „Abbrechen" betätigt wird, Then kehrt der Administrator ohne Speichern zur Liste zurück; bei bereits eingegebenen Werten fragt eine gezielte Rückfrage „Eingaben verwerfen?" (Eingaben nennen: „Die Angaben für den neuen Benutzer gehen verloren.") mit sicherer Voreinstellung „Weiter bearbeiten"; ohne Eingaben keine Rückfrage. Das Verlassen per Navigation löst dieselbe Rückfrage aus.
- **AC13 – Doppelklick und Fehler:** Given ein laufender Anlegevorgang, When erneut betätigt wird, Then entsteht kein zweiter Benutzer; Serverfehler/CSRF folgen US-1.2 (AC5/AC8) und erhalten die Eingaben.
- **AC14 – Passwort nicht preisgeben:** Given das Anlegen, When Antworten, Logs und die Liste geprüft werden, Then erscheint das Initialpasswort nirgends außer im Eingabefeld des Administrators (kein Passwort in Antwort, Liste, Log, Adresse).

## UX-Kriterien

- **UX1 – Struktur:** Navigationspunkt „Benutzer" und Seitenüberschrift „Benutzer" werden nicht durch Eyebrow, Beschreibung oder weitere Listenüberschrift „Benutzer" wiederholt; Listeneinträge tragen kein Präfix „Benutzer:". Die Zählung „n Benutzer" steht am Listenanfang als Nebeninformation.
- **UX2 – Ebene:** Die Benutzerliste ist ein Ort mit eigener Adresse (Navigation); das Formular zum Anlegen ist eine Aufgabe mit eindeutiger Speicher-/Abbruchgrenze (eigene Adresse oder Dialog, Entscheidung beim Architekten); Instanzen (einzelne Benutzer) sind nicht Navigationspunkte oder Tabs.
- **UX3 – Layoutstabilität:** „Benutzer anlegen" steht an gleicher Stelle oberhalb der Liste; Änderung der Listenlänge verschiebt sie nicht.
- **UX4 – Tabelle/Responsiv:** Echte Tabellensemantik; auf schmalen Viewports bleibt jede Information und Funktion erreichbar (Umbruch/horizontales Scrollen der Tabelle erlaubt, Seite nicht); Aktionen haben eindeutige zugängliche Namen.
- **UX5 – Tastatur/A11y:** Alle Funktionen per Tastatur; Dialog (falls genutzt) fängt den Fokus, stellt ihn zurück; sichtbarer Fokus; Kontraste.
- **UX6 – Sprache:** Alle Texte über i18n; „Anmeldename" und „Benutzer" konsistent; keine technischen IDs, auch nicht in Adresse oder Tooltips, soweit sie sichtbar sind.
- **UX7 – Randfälle:** Anmeldenamen mit 200 Zeichen/ohne Zeichen führen nicht zu Überlauf oder Layoutbruch.

## Annahmen / Notizen

- **Annahme:** In E1 gibt es genau eine Administratorrolle; neue Benutzer sind einfache Benutzer ohne Verwaltungs- und Mandantenrechte. Rechte-/Rollen-/Gruppenzuordnung folgt später (E6), nicht in E1.
- **Annahme (O7):** Der Administrator vergibt das Initialpasswort selbst und teilt es außerhalb des Systems mit; kein E-Mail-Versand, keine Anzeige eines generierten Passworts.
- Zu klären (Architekt, Bibliotheksverhalten): Anmeldename-Regeln (Länge/Zeichen/Groß-Kleinschreibung); wie das Recht „Benutzer verwalten" in oopsecurity abgebildet wird; welche weiteren Benutzerattribute die Bibliothek kennt; Aussehen der Adresse einzelner Benutzer ohne technische ID (z. B. Anmeldename).
- Hinweis UX: Die Benutzerliste erfordert noch keine Suche; ab ca. 20 Benutzern neu bewerten.

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
| 2026-12-05 | Ready | Scope OUT nach Neuschnitt von US-1.5 angepasst (Zurücksetzen: US-1.5; Sperren/Entsperren: US-1.7, Backlog). Kriterien unverändert. |
| 2026-12-05 | In Progress | Backend für Benutzerliste, Detail und Anlegen umgesetzt; Unit- und HTTP-Integrationstests ergänzt. Frontend und Browserprüfung sind nicht Teil dieses Arbeitspakets. |
| 2026-12-05 | Done | Frontend (Benutzerliste, Anlegen-Seite, Rechteprüfung, Navigation) umgesetzt; Browser-Rauchtest bestanden. Im Browser gefundene Mängel behoben und nachgeprüft: Normalisierung des Namens (Markierung/Fokus nutzen den Servernamen), Escape im Verwerfen-Dialog, Trennung der Markierung für Hilfstechnologien. Siehe Abschnitt „Verifikation (Frontend und Browser)“. |

## Verifikation (Backend)

- Backend-Unit-/Architekturtests mit `mvn test "-DexcludedGroups=integration"`: 75 Tests, 0 Fehler.
- Vollständiger Lauf `mvn test` (Docker/Testcontainers erforderlich): 92 Tests, 0 Fehler.
- Abgedeckt: Zugriffskontrolle vor Fachzugriff, Sortierung und `self`, Eingabe-/Duplikatfehler, Kompensation nach Flag-Update-Fehler, HTTP-Listen/Detail/Anlegen, Berechtigungsfehler sowie Passwortwechsel-Zwang per HTTP. Frontend-Akzeptanzkriterien sind nicht verifiziert.

## Verifikation (Frontend und Browser)

Stand 2026-12-05: Backend `mvn test` 92 Tests (3 volle Läufe nacheinander grün; `-DexcludedGroups=integration` 75); Frontend `typecheck`, `npm test` 122 Tests (3x ohne Fehlschlag), `build` grün. Browser-Rauchtest in Chrome headless gegen frischen Compose-Stack (`down -v`, `up -d --build`), danach gezielter Nachtest der unten genannten Mängel. Testpasswörter zufällig, nie ausgegeben. Skripte und Ergebnisse liegen außerhalb des Repositorys.

| Kriterium | Prüfung / Stand |
|---|---|
| AC1 | Browser: Administrator sieht „Benutzer“ in der Navigation; Benutzer `anna` (kein Administrator) sieht keinen Navigationspunkt, `/users` und `/users/new` zeigen „Keine Berechtigung“ unter derselben Adresse; per fetch 403 (Liste, Anlegen), anonym 401. Ein von `anna` versuchtes Anlegen von `mallory` scheitert, `mallory` fehlt in der Liste. |
| AC2, AC3 | Browser: Tabelle mit Spalte „Anmeldename“, „(Sie)“ am eigenen Eintrag, Zählung mit Bezugswort („1 Benutzer“, „2 Benutzer“), keine technische ID, genau eine `h1`. |
| AC4 | Nur per Komponententest belegt (Laden/Fehler/Leer); im Browser nicht ausgelöst. |
| AC5, AC10 | Browser: Formular mit „Anmeldename“ und „Initialpasswort“; Hilfetexte inklusive Satz zur Folge vorab sichtbar. |
| AC6 | Browser: Rückkehr zur Liste mit Markierung „Neu angelegt“ und Fokus auf der Zeile; Markierung bleibt bis zur Navigation. Mangel beim Anlegen von `Erna` (Backend speichert `erna`, Markierung und Fokus fehlten) behoben und im Browser nachgeprüft. |
| AC7, AC9 | Browser: leer, zu kurz, unzulässige Zeichen, reserviert (`new`), Passwort mit 7 Zeichen – jeweils verständliche Feldmeldung, Fokus im ersten fehlerhaften Feld, Name bleibt, Passwort geleert. |
| AC8 | Browser: `Anna` bzw. `ANNA` bei vorhandenem `anna` – Feldfehler „Dieser Anmeldename ist bereits vergeben.“ am Namensfeld. |
| AC11 | Browser: `anna` wird mit dem Initialpasswort nach `/password` gezwungen. Zugleich HTTP-Nachweis zu US-1.3 AC2: `GET`/`POST /api/users` vor dem Wechsel 403 `PASSWORD_CHANGE_REQUIRED`, danach 403 `FORBIDDEN`. |
| AC12 | Browser: Rückfrage „Eingaben verwerfen?“ bei Abbrechen, Navigation und Browser-Zurück; Fokus auf „Weiter bearbeiten“; ohne Eingaben keine Rückfrage. Mangel: Escape schloss den Dialog nicht – behoben (Escape = „Weiter bearbeiten“, Eingaben bleiben, Fokus kehrt zum Auslöser zurück) und im Browser nachgeprüft. |
| AC13 | Browser: Doppelklick löst genau eine Anfrage aus, genau ein Benutzer entsteht. CSRF-Ablehnung beim Anlegen nur im Backend-Test (`UserApiIT`/`AuthApiIT`), nicht im Browser ausgelöst. |
| AC14 | Browser: Passwort des angelegten Benutzers erscheint nicht in URLs, DOM (inkl. Storage und `history.state`), 88 Antworten und den Logs von Backend und Frontend. Backend-Test mit Log-Capture. |
| UX1–UX7 | Tests und Browser: 320 px ohne horizontalen Scroll auf `/users` und `/users/new` (auch mit 200 Zeichen im Namensfeld, mit Fehlermeldungen und im Dialog); „Benutzer anlegen“ bleibt bei 1 bis 5 Benutzern an fester Position; Zugriffsname der Markierung `erna Neu angelegt` per `aria-label`; `axe` ohne Verstöße. |
| US-1.2 AC4 (nachgeholt) | Browser: mit serverseitig widerrufener Admin-Sitzung führt Absenden von „Benutzer anlegen“ (`POST /api/users`) und der Seitenwechsel nach „Benutzer“ (`GET /api/users`) zu `/login` mit „Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an.“. |

Beobachtungen: Ein Klick auf „Benutzer anlegen“ öffnet das Formular auch bei ungültiger Sitzung, weil `/api/policies` anonym erreichbar ist; erst das Absenden prüft die Sitzung (akzeptiert). `innerText` der Markierung lautet `ernaNeu angelegt` (nur `aria-label` und `textContent` sind getrennt); mögliche Textverbesserung. Beim Beheben eines instabilen E0-Tests wurde eine echte Produktionsschwäche gefunden: Nach einem Datenbank-Neustart konnte der Statusendpunkt mit einer abgerissenen Pool-Verbindung sporadisch erneut „nicht erreichbar“ melden; `JdbcDatabaseProbe` verwirft nun ungültige Verbindungen und prüft einmal neu.

Nicht prüfbar bzw. durch den Auftraggeber zu bestätigen: Lade-/Fehlerzustand der Liste im Browser, reduzierte Bewegung, Screenreader-Ausgabe, 200 %-Zoom, Firefox/Safari, echte Mobilgeräte.