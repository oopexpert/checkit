# US-2.17: Kategorien anlegen und auflisten (Schema je Mandant)

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – ohne Kategorien gibt es weder Prüfobjekte noch Gewichtung; erste Schema-Pflegeseite, setzt das Muster für 2.18 bis 2.28.
- **Abhängigkeiten:** US-2.14 (Mandantenkontext; transitiv 2.2 Formularbausteine, 2.9 Mandant mit Prüfschema), Migration `V6__category`
- **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Parallelisierbar mit:** US-2.15 (Konfliktstellen: Sprachdatei, Routen, Navigation im Mandantenkontext)

## Story

Als Manager eines Mandanten möchte ich die Kategorien meines Mandanten sehen und neue anlegen, damit ich gleichartige Prüfobjekte (z. B. Räume gleicher Art) gemeinsam einordnen und später gewichten kann.

## Scope

- IN: Bereich „Kategorien“ im Mandantenkontext (nur Manager); Liste (Name); Anlegen (Name); Namenseindeutigkeit je Mandant ohne Beachtung der Groß-/Kleinschreibung; Feldfehler; Lade-/Leer-/Fehlerzustand; Tabelle `category` mit Änderungsstempel; Adressierung über den Namen (design 2.4), keine ID sichtbar.
- OUT: Umbenennen (2.18), Zuordnung Prüfmerkmaltypen und Gewichtung (2.23), Löschen (2.27), Lesezugriff für Prüfer (nicht in E2), Beschreibung/weitere Felder, manuelle Sortierung.

## Gilt

`S-AUTH` (Abweichung: AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (Code `CATEGORY_ALREADY_EXISTS`, Feldcode `NAME_TAKEN`; Fachtext AC8). Formularfeld, Fehlerfokus und Meldungsabbildung nutzen die Bausteine aus US-2.2.

## Eigene Akzeptanzkriterien

- **AC1 – Recht Manager:** Given ein Manager des Mandanten, When er den Mandanten öffnet, Then enthält dessen Navigation „Kategorien“. Given ein Prüfer oder der Administrator (kein Fachrecht auf Schema-Daten), When er die Kategorien-Adresse aufruft, Then 403 `FORBIDDEN` ohne Daten, Navigationspunkt und „Kategorie anlegen“ fehlen, Direktaufruf zeigt „Keine Berechtigung“; nichts wird angelegt. Die Rechtefrage entscheidet die Sicherheitsbibliothek.
- **AC2 – Mandantengrenze:** Given ein Benutzer ohne Recht auf Mandant B (oder B existiert nicht, auch nach Löschen während der Ansicht), When er Liste oder Anlegen für B aufruft, Then 404 `CLIENT_NOT_FOUND`, Oberfläche „Dieser Mandant existiert nicht mehr.“ mit Link zurück zu „Meine Mandanten“; die Antwort ist von der für einen nie vorhandenen Mandanten nicht unterscheidbar, es entsteht nichts. (Abweichung von S-AUTH: Existenzschutz hat hier Vorrang vor 403; design 2.4.)
- **AC3 – Liste:** Given Kategorien, When „Kategorien“ geöffnet wird, Then erscheint eine Tabelle mit Spalte „Name“, sortiert deutsch ohne Beachtung der Groß-/Kleinschreibung, daneben „3 Kategorien“ („1 Kategorie“); Seitenüberschrift „Kategorien“ ist die einzige Nennung (kein Eyebrow, keine Listenüberschrift, kein Präfix an Einträgen); der Mandantenname steht als Kontext; nirgends eine technische ID, auch nicht in Adresse oder Tooltip.
- **AC4 – Zustände:** Given Laden, Fehler oder keine Kategorien, When die Seite erscheint, Then „Kategorien werden geladen…“ mit reserviertem Platz, bzw. verständliche Meldung mit „Erneut versuchen“, bzw. „Noch keine Kategorien.“ mit Hinweis auf „Kategorie anlegen“ statt „0 Kategorien“; angesagt, nie Rohmeldung.
- **AC5 – Aufgabe Anlegen:** Given die Liste, When „Kategorie anlegen“ betätigt wird, Then erscheint das Formular (Dialog oder eigene Adresse, Architekt) mit Feld „Name“, Hilfetext vor dem Fehler („Höchstens 100 Zeichen, ohne / und \. Groß- und Kleinschreibung unterscheidet Kategorien nicht.“), Hauptaktion „Kategorie anlegen“, Nebenaktion „Abbrechen“; Fokus im Feld. Der Auslöser steht stets an derselben Stelle oberhalb der Liste, unabhängig von deren Länge.
- **AC6 – Erfolg:** Given ein gültiger Name, When „Kategorie anlegen“ betätigt wird, Then Rückkehr zur Liste, der Eintrag steht an seiner Sortierposition (so gespeichert, d. h. getrimmt) mit Textzusatz „Neu angelegt“ (nicht nur farblich, vorübergehend, bei reduzierter Bewegung bis zur nächsten Aktion; Assistenztext bleibt), Fokus auf dem Eintrag, Zählung aktualisiert, keine Erfolgsmeldung.
- **AC7 – Namensregeln:** Given leerer oder nur aus Leerzeichen bestehender Name, Name über 100 Zeichen, Name mit `/`, `\` oder Steuerzeichen, When gesendet wird, Then 422 mit Feldcode `NAME_REQUIRED`, `NAME_TOO_LONG` (max 100) bzw. `NAME_INVALID`; am Feld „Namen eingeben“, „Der Name darf höchstens 100 Zeichen lang sein“, „Der Name darf weder / noch \ noch Steuerzeichen enthalten“; Eingabe bleibt, Fokus im Feld, nichts angelegt.
- **AC8 – Name vergeben:** Given in diesem Mandanten existiert „Büro“, When „BÜRO“ oder „ büro “ angelegt wird (Vergleich nach Trimmen, Unicode-Normalisierung, Kleinschreibung), Then 409 `CATEGORY_ALREADY_EXISTS` mit `NAME_TAKEN`, am Feld „Dieser Name ist bereits vergeben.“; in einem anderen Mandanten, oder als Name eines Prüfmerkmaltyps oder Prüfobjekts, ist „Büro“ dagegen zulässig.
- **AC9 – Abbrechen:** Given ein Formular mit Eingabe, When „Abbrechen“ oder Navigation betätigt wird, Then Rückfrage „Eingaben verwerfen?“ („Die Angaben für die neue Kategorie gehen verloren.“) mit sicherer Voreinstellung „Weiter bearbeiten“; ohne Eingabe keine Rückfrage, nichts wird gespeichert.
- **AC10 – Struktur:** Given der Mandantenkontext, When die Navigation geprüft wird, Then ist „Kategorien“ ein Ort mit eigener Adresse (Tiefe: Mandant → Bereich, höchstens zwei Ebenen); Anlegen ist eine Aufgabe mit eindeutiger Speicher-/Abbruchgrenze; einzelne Kategorien sind weder Navigationspunkt noch Tab; Bereichsnamen im Mandanten sind eindeutig.
- **AC11 – Persistenz und Wettlauf:** Given Migration `V6__category` und zwei gleichzeitige Anlegeversuche desselben Namens, When beide eintreffen, Then entsteht genau eine Kategorie, der zweite erhält `CATEGORY_ALREADY_EXISTS` (nie 500); `UNIQUE (check_schema_id, name_key)` und `UNIQUE (id, check_schema_id)` sind einzeln provoziert (SQLSTATE `23505`/`23503`); Änderungsstempel (Anmeldename, Zeit) und `version` sind gesetzt, die Antwort enthält Name und `version`, keine `id`.
- **AC12 – Robustheit:** Given 0, 1 und 200 Kategorien, ein Name mit 100 Zeichen und 320 px Breite, When die Liste angezeigt wird, Then kein horizontales Scrollen der Seite, kein Überlauf, alle Inhalte, Funktionen und Hinweise bleiben erreichbar (nur Umbruch oder Tabellen-Scrollen).

## Prüfung

Backend Unit/Slice 231 Tests (1 begründeter Skip, voller Lauf ohne Docker, enthält die Server-Tests), `CategoryRepositoryIT` 3/3 (Docker, 7 s); Frontend 348 Tests in 36 Dateien (ein einmaliger roter Lauf, zwei Wiederholungen grün, siehe Backlog); Rauchtest 60/60 gegen frischen Stack (vor der Nachbesserung, die nur Tests änderte). Ebenen nach `AGENTS.md`. T3: eine neue Klasse `CategoryRepositoryIT` mit drei Methoden (neue SQL-Art: Unique je Schema, zusammengesetzter Fremdschlüssel, Wettlauf, Mandantenfilter). **Gegenprobe Rauchtest: nicht ausgeführt** (Auftraggeber: Docker-Probe-Stack unverhältnismäßig); eine Unique-Gegenprobe der Migration (Backend) wurde ausgeführt: Entfernen von `UNIQUE (check_schema_id, name_key)` machte Duplikat- und Wettlauftest rot.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T2, T1 (Frontend) | `CategoryHttpSliceTest.requiresManagerHidesForeignClientAndChecksPermissionBeforeBody` (401 anonym, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, fremd == fehlend, Rechte vor Body); `RouteInventoryTest`; `CategoriesPage.test › verweigert Prüfern die Seite bevor Kategorien geladen werden`; `CategoryCreatePage.test › zeigt bei einer Prüfer-Mitgliedschaft keine Berechtigung und kein Formular` | ✔ |
| S-CSRF | T2 | `CategoryHttpSliceTest.listsAndCreatesWithValidationDuplicateConflictAndCsrfProtection` (POST ohne/mit falschem Nachweis 403, nichts angelegt) | ✔ |
| S-DOPPELKLICK, S-FEHLER-SERVER | T1 (Frontend) | `CategoryCreatePage.test › verhindert Doppelklick und kehrt nach Erfolg mit newlyCreated zurück`, `… zeigt 409-Duplikat am Feld und behandelt 503 als fokussiertes Banner`; `CategoryCreate.test › reports server failure without losing typed value` | ✔ |
| S-FOKUS-SEITENWECHSEL, S-FOKUS-FEHLER | T1 (Frontend), T4 | `CategoriesPage.test › markiert und fokussiert neu angelegte Kategorien; fokussiert h1 als Fallback und entfernt State`; `CategoryCreatePage.test › zeigt Feldhilfe, Pflichtfehler mit Fokus …`; Rauchtest US-2.17 | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in den Seitentests und in `sandbox/registry.test` (jedes Szenario); Rauchtest 320 px | ✔ |
| S-SITZUNGSABLAUF | – | zentral (`api/client`) | n. p. (zentral) |
| S-DOPPELTER-NAME | T1, T2, T3, T1 (Frontend), T4 | `CategoryServiceTest.validatesThenFindsDuplicateThenWritesAndScopesNamesToClient`; `CategoryHttpSliceTest` (409 `CATEGORY_ALREADY_EXISTS`/`NAME_TAKEN`); `CategoryRepositoryIT.enforcesSchemaNameAndReferenceConstraints`, `…concurrentSameNameCreatesExactlyOneCategory`; `CategoryCreate.test › validates, preserves duplicate input, …`; Rauchtest | ✔ |
| AC1, AC2 | T2, T1 (Frontend) | `CategoryHttpSliceTest.requiresManagerHidesForeignClientAndChecksPermissionBeforeBody`; `CategoriesPage.test › zeigt Ladenfehler mit Wiederholen und 404-Rückweg`; `CategoryCreatePage.test › zeigt bei einem nicht mehr vorhandenen Mandanten die Meldung und den Rückweg`; `Categories.test › shows empty, retry, forbidden, and missing-client states`. Rauchtest „zwei Konten“ entfällt (siehe README) | ✔ (Teil) |
| AC3, AC4 | T1, T1 (Frontend), T4 | `CategoryServiceTest.listsCategoriesUsingGermanCaseInsensitiveOrderWithoutIds`; `CategoriesPage.test › zeigt Laden, leeren Zustand, Aktion, Mandantenkontext und Bereich-Rückweg`, `… zeigt Tabelle und Singular-/Pluralzählung ohne IDs …`; Rauchtest Leerzustand | ✔ |
| AC5, AC6 | T1 (Frontend), T4 | `CategoryCreatePage.test › zeigt Feldhilfe, …`; `CategoriesPage.test › markiert und fokussiert neu angelegte Kategorien …`; Rauchtest „Umlaut und & anlegen“ | ✔ |
| AC7 | T1, T2, T1 (Frontend) | `CategoryNameTest.rejectsEachNameErrorAndReservesNewAndDotSegments`, `…appliesSharedNameRulesAndUnicodeLookupKey`; `CategoryServiceTest.validatesNameCodes`; `CategoryHttpSliceTest` (422-Form je Code); Rauchtest „leerer Name“ | ✔ |
| AC8 | T1, T3 | `CategoryServiceTest.validatesThenFindsDuplicateThenWritesAndScopesNamesToClient` (Name je Mandant); `CategoryRepositoryIT.enforcesSchemaNameAndReferenceConstraints` (gleicher Name in anderem Mandanten, Mandantenfilter der Lese-SQLs) | ✔ |
| AC9, AC10 | T1 (Frontend), T4 | `CategoryCreatePage.test › fragt bei Eingabe vor dem Verwerfen nach, Escape bearbeitet weiter`; `ClientOverviewPage.test` (Bereich nur für Manager); Rauchtest „Abbrechen“, „Rücklink“ | ✔ |
| AC11 | T3 | `CategoryRepositoryIT` (3 Methoden: Constraints einzeln, Wettlauf zwei Threads, Stempel/`version`); `MigrationRulesTest` | ✔ |
| AC12 | T1 (Frontend), T4 | `CategoriesPage.test › zeigt Tabelle und Singular-/Pluralzählung ohne IDs und bricht lange Namen um`; Rauchtest 320 px | ✔ |
## Annahmen und offene Fragen

- Annahme: In E2 sieht nur der Manager Kategorien; Lesezugriff für Prüfer entscheidet E3. Entscheidung Orchestrator (Muster US-2.9): Anlegen ist eine eigene Adresse `/my-clients/:client/categories/new`, die Liste `/my-clients/:client/categories`; `new` ist als Kategoriename reserviert (`NAME_RESERVED`, gemeinsame Namensregeln mit dem Mandanten). API: `GET/POST /api/clients/{client}/categories`.
- Hinweis zum Katalog: Der Wortlaut von S-AUTH („403 ohne Hinweis auf Existenz“) ist für die Mandantengrenze durch AC2 (404) konkretisiert; Katalogtext bei Gelegenheit angleichen. Unbekannte Mandanten für den Administrator ergeben 403 (Rechteprüfung vor Suche).
- Rauchtest: Gegenprobe mit eingebautem Fehler vor Abschluss; Screenreader und 200-%-Zoom einmal je Etappe.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 und design.md |
| In Progress (**Beginn**) | 2026-12-07 19:50 | Prüftabelle auf Ebenen (R2); erstes Muster Schema-Pflege: Review, ein T3 |
| Done (**Commit**) | siehe git log | Review: 1 hoch (Schutz ohne Test: Mandantenfilter im SQL), behoben; Unterbrechungen durch Abbrüche des Auftraggebers, Sandbox eingeführt |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 19:50; Entwickleraufträge: Backend 1 4:18 min, Backend 2 4:40 min, Frontend 5:31 min (dann 4 npm-Läufe, Grenze überschritten), Sandbox- und deps-Auftrag ohne Bericht (abgebrochen, Ergebnis geprüft und grün), Review ca. 5 min, Nachbesserung 0:43 min Backend und 1:42 min Frontend; Wellenlauf 109 s, Rauchtest 68 s |
| Zeilen der Story-Datei | ca. 90 |
| Eigene AC | 12 |
| Standardkriterien | 10 |
| Agentenübergaben | 9 (Backend 1 und 2, Frontend, Frontend Rest/Sandbox (abgebrochen), Review, zwei Nachbesserungen, plus ein Orchestrator-Befund) |
| Im Browser gefundene Mängel | 0 Anwendungsmängel (60/60); 1 Defektrest einer Gegenprobe im Original (Fokus auf neuen Eintrag fehlte, CategoriesPage Zeile 57), vom Orchestrator beim Lesen gefunden und behoben |

## Review-Backlog (nicht blockierend)

- M1: ExceptionMapper Zweig für CategoryAlreadyExistsException redundant (erbt von FieldConflictException); Allowlist _ALREADY_EXISTS per Suffix statt expliziter Liste: zurücknehmen.
- M2: 404-Zweig isCategoryPath im HttpServer ungetestet; der Location-Header zeigt auf einen Pfad, der noch keine Route hat (kommt mit US-2.18): Zweig streichen oder Test.
- M5: Fehlerformen SERVICE_UNAVAILABLE mit 500/503 im Sandbox-Fake und in Frontend-Tests sind durch keinen Slice-Test belegt (Regel (d)); Szenarien auf belegte Formen beschränken oder Slice-Test mit ailNextCreate.
- M6: Rauchtest „zwei Konten“ (AC1/AC2) entfällt.
- Niedrig: redundanter Index in V6; CategoryName.lookupKey ungenutzt; Sandbox-Texte im Produktions-de.json; Sandbox-Dialog eigener div statt ConfirmDialog; ite.config ollupOptions.input wirkungslos; doppelte Sortierung im Frontend; Typ CategoryMembership dupliziert ManagerClientState; categoryFieldErrorOverrides in der geteilten ormMessages.ts (ein Muster je Entität wäre sauberer); insertDuplicateComposite im IT bricht, sobald eine Folgetabelle per FK auf category(id) zeigt (2.23).
- **Offen (Instabilität):** In einem von vier vollen Frontend-Läufen war CategoryCreatePage.test › zeigt Feldhilfe, Pflichtfehler mit Fokus … rot (einzeln und in zwei weiteren Läufen grün); Ursache nicht belegt, bei Wiederholung untersuchen (Zeitverhalten unter Last).