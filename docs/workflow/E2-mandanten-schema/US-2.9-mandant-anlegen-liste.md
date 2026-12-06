# US-2.9: Mandant anlegen und auflisten (Muster Pflegeseite)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – ohne Mandanten gibt es weder Manager-Zuordnung noch Schema; erste Pflegeseite von E2 und Muster für alle weiteren.
- **Abhängigkeiten:** US-2.2, US-2.5, US-2.7 (Hinweis: Fehlerformat und JSON-Lesen aus US-2.4 werden vorausgesetzt)
- **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Parallelisierbar mit:** US-2.8, US-2.10 (Migration `V4__client` fest vergeben; Konfliktstellen: Sprachdatei, Routen, `ExceptionMapper`)

## Story

Als Administrator möchte ich Mandanten anlegen und in einer Liste sehen, damit Kundenbereiche getrennt geführt und später Managern zugeordnet werden können.

## Scope

- IN: Navigationspunkt „Mandanten“ (nur Administrator), Mandantenliste, Aufgabe „Mandant anlegen“ (Feld „Name“), Mandant als gesichertes Objekt und das Prüfschema des Mandanten (entsteht mit ihm), Aufruf der Rechte-Einrichtung vor dem Anlegen (US-2.7), `V4__client` (`client`, `check_schema`), Verallgemeinerung der Konfliktabbildung auf `*_ALREADY_EXISTS`.
- OUT: Umbenennen (US-2.11), Löschen (US-2.29), Manager-Zuordnung (US-2.12), Detailseite und „Meine Mandanten“ (US-2.14), Suche und Filter (Annahme: wenige Mandanten), Kategorien und übrige Schema-Inhalte (US-2.17 ff.).

## Gilt

`S-AUTH` (Recht: Mandanten verwalten, nur Administrator), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-DOPPELTER-NAME` (Fachtext „Dieser Mandantenname ist bereits vergeben.“, Code `CLIENT_ALREADY_EXISTS` mit Feld `NAME_TAKEN`), `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`. Nicht: `S-LOESCHEN-REFERENZ`, `S-NICHT-MEHR-VORHANDEN` (kein Detail, kein Löschen).

## Eigene Akzeptanzkriterien

- **AC1 – Nur Administrator:** Given ein Manager oder Prüfer, When er die Mandanten-Adresse direkt aufruft oder die Schnittstelle nutzt, Then fehlt der Navigationspunkt „Mandanten“, die Seite zeigt „Keine Berechtigung“, die Schnittstelle liefert 403 `FORBIDDEN` ohne Daten und legt nichts an.
- **AC2 – Liste:** Given Mandanten existieren, When der Administrator „Mandanten“ öffnet, Then erscheint eine Tabelle mit Spalte „Name“, deutsch sortiert (ohne Beachtung der Groß-/Kleinschreibung, Umlaute eingeordnet), davor die Angabe „3 Mandanten“ („1 Mandant“); keine technische ID in Text, Adresse, Tooltip.
- **AC3 – Zustände:** Given die Liste lädt, ist leer oder nicht ladbar, When die Seite angezeigt wird, Then erscheint „Mandanten werden geladen…“ mit reserviertem Platz, der Leerzustand „Noch keine Mandanten. Legen Sie den ersten Mandanten an.“ mit der Aktion „Mandant anlegen“, bzw. eine verständliche Fehlermeldung mit „Erneut versuchen“; jeder Zustand wird angesagt.

- **AC4 – Aufgabe:** Given die Liste, When „Mandant anlegen“ betätigt wird, Then erscheint eine Aufgabe (Dialog oder eigene Adresse, Entscheidung beim Architekten) mit Feld „Name“, Hilfetext „1 bis 100 Zeichen, ohne „/“ und „\“.“ vor einem möglichen Fehler, Hauptaktion „Mandant anlegen“ und Nebenaktion „Abbrechen“; der Fokus liegt auf der Überschrift bzw. dem Feld.
- **AC5 – Erfolg:** Given ein gültiger Name, When „Mandant anlegen“ betätigt wird, Then kehrt der Administrator zur Liste zurück, der Mandant steht an seiner alphabetischen Position mit Textzusatz „Neu angelegt“ (nicht nur farblich, vorübergehend, bei reduzierter Bewegung bis zur nächsten Aktion; Zugriffsname enthält ihn), die Zählung ist aktuell, der Fokus liegt auf dem neuen Eintrag, es gibt keine Erfolgsmeldung. Bewusste Abweichung von `S-FOKUS-SEITENWECHSEL` (Fokus auf `h1`), wie US-1.4 AC6.
- **AC6 – Namensregeln:** Given leerer, zu langer (über 100 Zeichen, nach Trimmen) oder unzulässiger Name (`/`, `\`, Steuerzeichen), When gesendet wird, Then erscheint am Feld „Namen eingeben.“ (`NAME_REQUIRED`), „Der Name darf höchstens 100 Zeichen lang sein.“ (`NAME_TOO_LONG`) bzw. „Der Name darf weder „/“ noch „\“ noch Steuerzeichen enthalten.“ (`NAME_INVALID`); die Eingabe bleibt, nichts wird angelegt; Einfügen langer Texte wird nicht blockiert.
- **AC7 – Gleicher Name:** Given „Acme“ existiert, When „acme“, „ACME“ oder „ Acme “ angelegt wird, Then gelten sie als gleich (getrimmt, Unicode-normalisiert, ohne Groß-/Kleinschreibung): 409 `CLIENT_ALREADY_EXISTS` mit `NAME_TAKEN`; bei zwei gleichzeitigen Anfragen entsteht genau ein Mandant, die zweite erhält denselben Fehler.
- **AC8 – Adressfähiger Name:** Given ein Name mit Umlauten, Leerzeichen oder `&`, When er angelegt wird, Then erscheint er unverändert in der Liste; kein Mandant entsteht, der unter seiner späteren Adresse nicht erreichbar wäre (Kollision mit festen Adresswörtern wie „new“ klärt der Architekt, siehe Fragen).
- **AC9 – Abbrechen:** Given eingegebene Werte, When „Abbrechen“ oder eine Navigation betätigt wird, Then fragt „Eingaben verwerfen?“ („Die Angaben für den neuen Mandanten gehen verloren.“, sichere Voreinstellung „Weiter bearbeiten“, Escape = weiter bearbeiten); ohne Eingaben keine Rückfrage, kein Speichern.

- **AC10 – Mandant gesichert und Schema:** Given ein Mandant wird angelegt, When er gespeichert ist, Then ist er als gesichertes Objekt registriert (Recht „Mandant prüfen/pflegen“ später zuordenbar), ihm gehört genau ein Prüfschema (kein Name in E2), beides in einer Transaktion; Ersteller und Zeitpunkt stehen im Datensatz (Anmeldename als Text); keine Antwort enthält die technische ID.
- **AC11 – Reihenfolge und Kompensation:** Given die Rechte-Einrichtung (US-2.7) ist unvollständig oder nicht möglich, When angelegt wird, Then 503 `RIGHTS_SETUP_UNAVAILABLE`, kein Mandant entsteht, die Oberfläche zeigt „Die Rechteverwaltung ist vorübergehend nicht verfügbar. Versuchen Sie es später erneut.“ als Banner bei „Mandant anlegen“ (Eingabe bleibt, Fokus auf dem Auslöser); scheitert die Registrierung nach dem Speichern, werden Mandant und Schema wieder entfernt und die Liste zeigt ihn nicht.
- **AC12 – Struktur und Layout:** Given Navigation, Seite und Liste, Then wiederholen weder Eyebrow, Beschreibung noch Tabellenüberschrift den Begriff „Mandanten“ (Spalte heißt „Name“, Zeilen ohne Präfix „Mandant:“); „Mandant anlegen“ steht an gleicher Stelle über der Liste, unabhängig von der Listenlänge; Tabellensemantik, auf 320 px bleibt jede Information und Funktion erreichbar (Tabelle darf scrollen, Seite nicht); ein Name mit 100 Zeichen bricht kein Layout; Überschrift und Tabelle haben angemessenen Abstand.
- **AC13 – Formularbausteine:** Given das Anlegeformular, When es Felder, Hilfetext, Fehler, Banner und Fehlerfokus zeigt, Then nutzt es ausschließlich die Bausteine aus US-2.2 (Fehlerabbildung über die zentrale Zuordnung Code → Text; ein unbekannter Feldfehler erscheint als Banner).

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | `ClientApiIT.nonAdministratorsGetForbiddenAnonymousUnauthorized`; `ClientServiceTest.checksPermissionBeforeNameValidation`; `AppFrame.test › zeigt Mandanten-Navigation nur für Administratoren`; Rauchtest: „Prüfer sieht keinen Punkt, Direktaufruf: Keine Berechtigung“ | |
| S-CSRF | `ClientApiIT.createWithoutOrFalseCsrfProofIsForbidden` (Beleg fremder Origin liefert US-2.1) | |
| S-DOPPELKLICK | `ClientCreatePage.test › sendet bei Doppelklick genau eine Anfrage`; Rauchtest: „Doppelklick Mandant anlegen → ein POST, ein Mandant“ | |
| S-FEHLER-SERVER | `ClientCreatePage.test › zeigt bei 503 und BACKEND_UNREACHABLE ein Banner und behält den Namen`; Rauchtest: erzwungener Verbindungsfehler (Banner, Fokus) – Browserbeleg fehlt in E1 (Katalog Auffälligkeit 3), hier zu schließen | |
| S-FOKUS-SEITENWECHSEL | `ClientsPage.test › fokussiert nach Navigation die h1 und setzt den Dokumenttitel „Mandanten“`; Beleg Dokumenttitel fehlt in E1, Test hier ergänzen; Rauchtest: Fokus auf `h1` | |
| S-FOKUS-FEHLER | `ClientCreatePage.test › fokussiert das erste Fehlerfeld, sonst den Auslöser`; Rauchtest: leerer Name, Fokus nach Antwort; Gegenprobe | |
| S-DOPPELTER-NAME | `ClientServiceTest.translatesDuplicateToConflictFieldError`; `ClientApiIT.rejectsDuplicateInOtherCaseWithNameTaken`; `ClientCreatePage.test › zeigt NAME_TAKEN am Feld`; Rauchtest: „ACME“ bei „Acme“ | |
| S-I18N | `i18n.test` (3 Tests) bleibt grün, neue Schlüssel unter `clients.*` | |
| S-A11Y | `ClientsPage.test`, `ClientCreatePage.test › besteht axe in Standard-, Fehler-, Lade-, Leer- und Dialogzustand`; Rauchtest: Tastaturbedienung, 320 px | |
| S-SITZUNGSABLAUF | `ClientCreatePage.test › leitet bei SESSION_EXPIRED zur Anmeldung`; Rauchtest: widerrufene Sitzung beim Anlegen | |
| AC1 | `ClientApiIT.nonAdministratorsGetForbiddenAnonymousUnauthorized`; `guards`-Test für `/clients` | |
| AC2 | `ClientServiceTest.sortsWithGermanCollator`; `ClientsPage.test › zeigt Tabelle, Zählung und keine ID` | |
| AC3 | `ClientsPage.test › zeigt Lade-, Leer- und Fehlerzustand` | |
| AC4, AC9 | `ClientCreatePage.test › zeigt Aufgabe mit Hilfetext` , `… › fragt beim Verwerfen und stellt den Fokus zurück` | |
| AC5 | `ClientCreatePage.test › kehrt zur Liste zurück, markiert Neu angelegt, fokussiert den Eintrag`; Rauchtest: Anlegen | |
| AC6 | `ClientServiceTest.validatesNameRules`; `ClientCreatePage.test › zeigt NAME_REQUIRED, NAME_TOO_LONG, NAME_INVALID (API-Fehlerform)` | |
| AC7 | `ClientServiceTest.comparesByNormalizedKey`; `ClientRepositoryIT.uniqueIndexCatchesRaceAs23505`; `ClientApiIT.concurrentCreateYieldsOneClient` | |
| AC8 | `ClientApiIT.createsNameWithUmlautsSpacesAndAmpersand` | |
| AC10 | `ClientServiceTest.createsClientWithSchemaInOneTransaction`; `ClientRepositoryIT.writesStampsAndNoIdInResponse`; `MigrationRulesTest` | |
| AC11 | `ClientServiceTest.failsWithRightsSetupUnavailableAndWritesNothing`, `…compensatesWhenRegistrationFails`; `ClientCreatePage.test › zeigt die Störungsmeldung bei RIGHTS_SETUP_UNAVAILABLE` | |
| AC12 | `ClientsPage.test › keine Wiederholung des Begriffs, feste Position der Aktion`; Rauchtest: 320 px, 100-Zeichen-Name | |
| AC13 | `ClientCreatePage.test › nutzt FormField und zeigt unbekannten Feldfehler als Banner` | |

## Annahmen und offene Fragen

- Annahme: Die Navigation „Mandanten“ gehört dem Administrator; Manager und Prüfer sehen später „Meine Mandanten“ (US-2.14), beide nie zugleich (Namensunterscheidung nach Aufgabe).
- Annahme: Die Liste bleibt alphabetisch (wie US-1.4), neue Einträge werden per Text markiert statt oben eingefügt.
- Fragen an `@architect`: (1) Anlegen als Dialog oder eigene Adresse; ein Mandant namens „new“ darf unter einer eigenen Adresse (`/clients/new`) nicht kollidieren (reservieren oder Dialog). (2) Welches Recht (Bibliothek) trägt „Mandanten verwalten“ und wie meldet es die Oberfläche (Benutzerrecht-Hinweis wie `manageUsers`)? (3) Fehlerform bei fehlgeschlagener Registrierung: `RIGHTS_SETUP_UNAVAILABLE` oder `SERVICE_UNAVAILABLE`? (4) US-2.4 fehlt in den Abhängigkeiten des Schnitts, wird aber für JSON-Lesen und `NAME_*`-Feldmapping gebraucht.
- Rauchtest: Gegenprobe mit eingebautem Fehler vor Abschluss; Screenreader, 200 %-Zoom und Kontrast durch den Auftraggeber (einmal je Etappe).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:30 | Aus Story-Schnitt und `design.md`; erste Story je Muster (ausführlich) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
