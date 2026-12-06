# US-2.9: Mandant anlegen und auflisten (Muster Pflegeseite)

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – ohne Mandanten gibt es weder Manager-Zuordnung noch Schema; erste Pflegeseite von E2 und Muster für alle weiteren.
- **Abhängigkeiten:** US-2.2, US-2.5, US-2.7 (Hinweis: Fehlerformat und JSON-Lesen aus US-2.4 werden vorausgesetzt)
- **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Parallelisierbar mit:** US-2.10 (Migration `V4__client` fest vergeben; Konfliktstellen: Sprachdatei, Routen, `ExceptionMapper`)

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
- **AC5 – Erfolg:** Given ein gültiger Name, When „Mandant anlegen“ betätigt wird, Then kehrt der Administrator zur Liste zurück, der Mandant steht an seiner alphabetischen Position mit Textzusatz „Neu angelegt“ (nicht nur farblich, vorübergehend, bei reduzierter Bewegung bis zur nächsten Aktion; Zugriffsname enthält ihn), die Zählung ist aktuell, der Fokus liegt auf dem neuen Eintrag, es gibt keine Erfolgsmeldung. Bewusste Abweichung von `S-FOKUS-SEITENWECHSEL` (Fokus auf `h1`), wie US-1.4 AC6. Fehlt der neue Eintrag in der geladenen Liste oder schlägt das Laden fehl, liegt der Fokus auf der `h1`.
- **AC6 – Namensregeln:** Given leerer, zu langer (über 100 Zeichen, nach Trimmen) oder unzulässiger Name (`/`, `\`, Steuerzeichen), When gesendet wird, Then erscheint am Feld „Namen eingeben.“ (`NAME_REQUIRED`), „Der Name darf höchstens 100 Zeichen lang sein.“ (`NAME_TOO_LONG`) bzw. „Der Name darf weder „/“ noch „\“ noch Steuerzeichen enthalten.“ (`NAME_INVALID`); die Eingabe bleibt, nichts wird angelegt; Einfügen langer Texte wird nicht blockiert.
- **AC7 – Gleicher Name:** Given „Acme“ existiert, When „acme“, „ACME“ oder „ Acme “ angelegt wird, Then gelten sie als gleich (getrimmt, Unicode-normalisiert, ohne Groß-/Kleinschreibung): 409 `CLIENT_ALREADY_EXISTS` mit `NAME_TAKEN`; bei zwei gleichzeitigen Anfragen entsteht genau ein Mandant, die zweite erhält denselben Fehler.
- **AC8 – Adressfähiger Name:** Given ein Name mit Umlauten, Leerzeichen oder `&`, When er angelegt wird, Then erscheint er unverändert in der Liste; kein Mandant entsteht, der unter seiner späteren Adresse nicht erreichbar wäre (Kollision mit festen Adresswörtern wie „new“ und den Punktnamen „.“ und „..“: `NAME_RESERVED`).
- **AC9 – Abbrechen:** Given eingegebene Werte, When „Abbrechen“ oder eine Navigation betätigt wird, Then fragt „Eingaben verwerfen?“ („Die Angaben für den neuen Mandanten gehen verloren.“, sichere Voreinstellung „Weiter bearbeiten“, Escape = weiter bearbeiten); ohne Eingaben keine Rückfrage, kein Speichern.

- **AC10 – Mandant gesichert und Schema:** Given ein Mandant wird angelegt, When er gespeichert ist, Then ist er als gesichertes Objekt registriert (Recht „Mandant prüfen/pflegen“ später zuordenbar), ihm gehört genau ein Prüfschema (kein Name in E2), beides in einer Transaktion; Ersteller und Zeitpunkt stehen im Datensatz (Anmeldename als Text); keine Antwort enthält die technische ID.
- **AC11 – Reihenfolge und Kompensation:** Given die Rechte-Einrichtung (US-2.7) ist unvollständig oder nicht möglich, When angelegt wird, Then 503 `RIGHTS_SETUP_UNAVAILABLE`, kein Mandant entsteht, die Oberfläche zeigt „Die Rechteverwaltung ist vorübergehend nicht verfügbar. Versuchen Sie es später erneut.“ als Banner bei „Mandant anlegen“ (Eingabe bleibt, Fokus auf dem Auslöser); scheitert die Registrierung nach dem Speichern, werden Mandant und Schema wieder entfernt und die Liste zeigt ihn nicht.
- **AC12 – Struktur und Layout:** Given Navigation, Seite und Liste, Then wiederholen weder Eyebrow, Beschreibung noch Tabellenüberschrift den Begriff „Mandanten“ (Spalte heißt „Name“, Zeilen ohne Präfix „Mandant:“); „Mandant anlegen“ steht an gleicher Stelle über der Liste, unabhängig von der Listenlänge; Tabellensemantik, auf 320 px bleibt jede Information und Funktion erreichbar (Tabelle darf scrollen, Seite nicht); ein Name mit 100 Zeichen bricht kein Layout; Überschrift und Tabelle haben angemessenen Abstand.
- **AC13 – Formularbausteine:** Given das Anlegeformular, When es Felder, Hilfetext, Fehler, Banner und Fehlerfokus zeigt, Then nutzt es ausschließlich die Bausteine aus US-2.2 (Fehlerabbildung über die zentrale Zuordnung Code → Text; ein unbekannter Feldfehler erscheint als Banner).

## Prüfung

Backend 181 Tests (1 begründeter Skip), Frontend 242 Tests in 23 Dateien, Browser-Rauchtest 23/23 auf frischem Stack (Abschnitt „US-2.9“ in `scripts/smoke/smoke.mjs`).

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | `ClientServiceTest.checksPermissionBeforeNameValidation`; `ClientApiIT.enforcesAccessCsrfBootstrapsAndReturnsSortedIdFreeClientList` (401/403; Nicht-Admin mit `USER_READ` erhält `manageClients=false` und 403, Gegenprobe Namensprüfung entfernt: rot); Frontend `zeigt bei direktem Aufruf von %s ohne manageClients die Forbidden-Seite an derselben Adresse`, Router-Test `zeigt fuer %s ohne manageClients die Forbidden-Seite an derselben Adresse` (Gegenprobe Schutz entfernt: rot) | grün |
| S-CSRF | `ClientApiIT.enforcesAccessCsrfBootstrapsAndReturnsSortedIdFreeClientList` (fehlend/falsch 403; Origin-Guard aus US-2.1) | grün |
| S-DOPPELKLICK | `ClientCreatePage > verhindert Doppelsendungen und hält Eingabe aktiv`; Rauchtest „Doppelklick legt genau einen Mandanten an“ | grün |
| S-FEHLER-SERVER | `ClientCreatePage > zeigt 503 als Banner, behält den Namen und fokussiert den Auslöser`; Fehlerzustand `ClientsPage > sagt Laden, Fehler, Wiederholen und Leerzustand an` | grün |
| S-FOKUS-SEITENWECHSEL | `ClientsPage > setzt Titel und Fokus auf die Überschrift beim normalen Seitenwechsel`; Rauchtest „Navigation, leerer Zustand und h1-Fokus“ | grün |
| S-FOKUS-FEHLER | `ClientCreatePage > validiert lokal nur das Pflichtfeld …`; Rauchtest „Leerer Name -> Feldfehler und Fokus“ | grün |
| S-DOPPELTER-NAME | `ClientServiceTest.validatesNameRulesAndNormalizedDuplicateKey`; `ClientRepositoryIT.uniqueIndexMapsConflictAndConcurrentRaceToDomainConflict`; `ClientApiIT`; `ClientCreatePage > zeigt 409 CLIENT_ALREADY_EXISTS mit NAME_TAKEN am Feld und erhält den Namen`; Rauchtest „Duplikat ACME gegen Acme“ | grün |
| S-I18N | alle Texte über Schlüssel `clients.*` in `de.json`; `i18n.test.ts` | grün |
| S-A11Y | axe-Prüfungen in `ClientsPage.test.tsx` und `ClientCreatePage.test.tsx`; Zugriffsname „Neu angelegt“ | grün (Screenreader, Zoom, Kontrast: Auftraggeber, einmal je Etappe) |
| S-SITZUNGSABLAUF | gemeinsamer `api/client` (Test `client.test.ts`), unverändertes Muster der Benutzerverwaltung | grün (kein eigener Rauchtestschritt) |
| AC1 | `ClientServiceTest.checksPermissionBeforeNameValidation`; `ClientApiIT`; `AppFrame > zeigt Mandanten-Navigation nur mit manageClients und markiert den aktuellen Bereich` | grün; Rauchtest mit Manager/Prüfer entfällt (Rollenzuordnung erst US-2.12) |
| AC2 | `ClientServiceTest.sortsWithGermanCollator`; `ClientApiIT`; `ClientsPage > zeigt Tabelle mit Zählung, Name-Spalte, ohne IDs und stabiler Aktion`; ID-Formprüfung in Text, `href`, `title` | grün |
| AC3 | `ClientsPage > sagt Laden, Fehler, Wiederholen und Leerzustand an`; Rauchtest „Navigation, leerer Zustand“ | grün |
| AC4, AC9 | `ClientCreatePage > fragt beim Abbrechen sicher nach, Escape bearbeitet weiter, Bestätigung navigiert`; `… fragt ohne Eingabe nicht nach und kann abbrechen`; Rauchtest „Abbrechen: sicherer Dialogfokus“ | grün |
| AC5 | `ClientsPage > markiert Neuanlage mit zugänglichem Text, fokussiert die Zelle und setzt den Titel`; `… fokussiert die Überschrift, wenn der neue Eintrag fehlt bzw. das Laden scheitert` (Gegenprobe Fallback entfernt: rot); `ClientCreatePage > kehrt nach Erfolg zurück …`; Rauchtest „Umlaut und & anlegen -> markierter, fokussierter Eintrag“ (Gegenprobe Fokus entfernt: rot) | grün |
| AC6 | `ClientNameTest.rejectsRequiredTooLongInvalidAndReservedNames` (inkl. genau 100 Zeichen, Codepoints); `ClientApiIT` (Feldfehlerform); `ClientCreatePage > mappt reales 422-Feldformat für %s zentral inline`; Rauchtest „Schraegstrich -> Feldfehler“ | grün |
| AC7 | `ClientServiceTest.validatesNameRulesAndNormalizedDuplicateKey` (inkl. NFC/NFD); `ClientRepositoryIT.uniqueIndexMapsConflictAndConcurrentRaceToDomainConflict`; `ClientApiIT.simultaneousCreatesProduceOneClientAndOneConflict` | grün |
| AC8 | `ClientApiIT`; `ClientNameTest` („.“, „..“, „new“, „meine“ als `NAME_RESERVED`); Rauchtest mit Umlaut und `&` | grün |
| AC10 | `ClientRepositoryIT.writesClientAndSchemaStampsInOneTransactionAndDeletesBoth`; `ClientResolverPostgresIT.resolverSupportsPermissionChecksAndDoesNotResolveMissingTenants`; `ClientApiIT` (Registrierung nach POST über öffentliche Bibliotheks-API sichtbar, keine ID); `MigrationRulesTest`; `FlywayMigrationsIT` | grün |
| AC11 | `ClientServiceTest.refusesCreationWhenRightsSetupIsUnavailable`, `…compensatesIfSecuredObjectRegistrationFailsInUnregisterThenDeleteOrder` (Gegenprobe unregister entfernt: rot); `ClientApiIT.incompleteRightsBootstrapReturns503BeforeWritingClient`, `…firstClientRequestRepairsUninitializedAuthorityConfiguration`; Frontend `zeigt 503 als Banner, behält den Namen und fokussiert den Auslöser` | grün |
| AC12 | `ClientsPage > bricht einen langen Mandantennamen in der Zelle um`; Rauchtest „320 px ohne Seitenscroll, auch mit 100-Zeichen-Name“ | grün |
| AC13 | Pflichtfeldmeldung über `fieldErrorMessage('NAME_REQUIRED', …)`; Feldfehler-Mapping `mappt reales 422-Feldformat …` | grün |

## Annahmen und offene Fragen

- Annahme: Die Navigation „Mandanten“ gehört dem Administrator; Manager und Prüfer sehen später „Meine Mandanten“ (US-2.14), beide nie zugleich (Namensunterscheidung nach Aufgabe).
- Annahme: Die Liste bleibt alphabetisch (wie US-1.4), neue Einträge werden per Text markiert statt oben eingefügt.
- Annahmen/Entscheidungen für die Umsetzung: Anlegen ist die eigene Adresse `/clients/new`; `new`, `meine`, `.` und `..` sind reserviert (`NAME_RESERVED`). „Mandanten verwalten“ ist dem Bibliotheks-Administrator `security_admin` zugeordnet (Regel zentral in `AuthenticationPort.SYSTEM_ADMIN_USERNAME`, Session-Flag `manageClients`). Eine unvollständige Rechte-Einrichtung liefert 503 `RIGHTS_SETUP_UNAVAILABLE`; schlägt die Registrierung fehl, werden Registrierung (best effort) sowie Mandant und Prüfschema kompensiert; eine fehlgeschlagene Kompensation wird mit Klassennamen protokolliert. Resolver nutzt einen separaten Pool mit maximal zwei Verbindungen. Unicode wird vor Speicherung auf NFC normalisiert; `name_key` ist NFC + `toLowerCase(Locale.ROOT)`. Namensvalidierung läuft nach der Rechteprüfung und vor der Rechte-Einrichtung; gespeicherte Namen werden beim Lesen nicht erneut validiert (`ClientName.rehydrate`).
- HTTP-Vertrag: `GET /api/clients` liefert `{ "clients": [{"name":"…"}] }`; `POST /api/clients` erwartet `{ "name":"…" }`, liefert 201 mit `Location: /api/clients/{URL-kodierter Name}` und `{ "name":"…" }`. Antworten geben keine technische ID aus. Das Session-Flag ist `user.permissions.manageClients`; Nicht-Administratoren erhalten `false`. Validierung ist 422 `VALIDATION_FAILED` mit `fieldErrors[{field:"name",code,params}]`; Duplikat 409 `CLIENT_ALREADY_EXISTS`/`NAME_TAKEN`; Rechtefehler 403 `FORBIDDEN`, Bootstrap 503 `RIGHTS_SETUP_UNAVAILABLE`. Die Konfliktabbildung des `ExceptionMapper` gilt für Codes mit Suffix `_ALREADY_EXISTS`.
- Review-Ergebnis (unabhängig, vor Commit): ein hoher Befund (Admin-Abgrenzung ungetestet), sechs mittlere (u. a. Registrierung/Kompensation ohne Adapter-Beleg, Punktnamen, Fokusverlust, Bootstrap vor Validierung), mehrere niedrige; alle beauftragten behoben, mit Gegenproben. Nicht beauftragt (offen, niedrig): Fehlercode 23505 in `findAll`/`delete` (L4), Name `JdbcBusinessObjectResolver` und fehlender fail-closed-Test für `exists` (L6), `NotFoundException` der Bibliothek bei der Registrierung wird 404 `CLIENT_NOT_FOUND` (L9), `V3` ist für US-2.10 reserviert, `V4` vergeben (Flyway lehnt nachgereichtes `V3` auf bereits migrierter Datenbank ab; Entwicklungsvolumes mit `down -v`).
- Offen (Bootstrap): Er läuft bei jedem `POST` vollständig und seriell (globales Lock); eine Abkürzung über `isComplete` wurde bewusst nicht gebaut, weil sie die fortbestehende Korrektheit der Rollen und Obergrenzen nicht beweist.
- Offen: Datenschutz „Manager sehen alle Anmeldenamen“ (Leserolle, vom Auftraggeber zu bestätigen); Rauchtest mit Manager/Prüfer erst mit US-2.12; Screenreader, 200 %-Zoom und Kontrast durch den Auftraggeber (einmal je Etappe); Reload im echten Browser für das Entfernen des „Neu angelegt“-Zustands nur per Komponententest belegt.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:30 | Aus Story-Schnitt und `design.md`; erste Story je Muster (ausführlich) |
| In Arbeit | 2026-12-06 18:45 | Beginn nach Abschluss Welle 3 (Wellenende laut Etappenprotokoll); Backend bis 19:30, Sitzung unterbrochen, Wiederaufnahme 19:32 |
| Done | siehe `git log` | Commit `US-2.9: Mandant anlegen und auflisten` (Hash im Etappenprotokoll) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | siehe Etappenprotokoll (Unterbrechung der Sitzung enthalten) |
| Zeilen der Story-Datei | ca. 100 |
| Eigene AC | 13 |
| Standardkriterien | 10 |
| Agentenübergaben | 8 (Backend, Frontend, Rauchtest, Review, Backend-Nachbesserung, Frontend-Nachbesserung, dazu ein Auftrag, der durch ein Nutzungslimit scheiterte und wiederholt wurde, sowie ein abgebrochener Frontend-Auftrag vor der Unterbrechung) |
| Im Browser gefundene Mängel | 0 im abschließenden Lauf (die erste Rauchtest-Fassung lief auf grünem Stand; der Review fand die Fokus-Lücke M5 vorab per Lesen) |
