# US-3.1: Prüfprofil anlegen und auflisten (Schema des Mandanten)

- **Status:** Done
- **Etappe:** E3 Prüfprofile und Qualitätsmerkmale
- **Priorität:** Must – ohne Prüfprofil gibt es weder Qualitätsmerkmaltypen noch Qualitätsmerkmale noch eine Vorschau; erste Profil-Pflegeseite, setzt das Muster für 3.2 bis 3.9.
- **Abhängigkeiten:** US-2.14 (Mandantenkontext), US-2.17 (Muster Schema-Pflege; Prüfschema je Mandant existiert seit US-2.9); neue Migration (Arbeitsstand `V11__check_profile`); Fachgrundlage: [altsystem-profil-modell.md](altsystem-profil-modell.md) (Entscheidungen F-E3-2, F-E3-3)
- **Größe:** groß (Backend 1, Backend 2, Review nach Backend 2 wegen neuer Migration und neuem Muster, Frontend, Browser-Rauchtest getrennt)
- **Parallelisierbar mit:** keine (erste Story der Etappe; Konfliktstellen: Sprachdatei, Routen, Migration, Mandantenübersicht)

## Story

Als Manager eines Mandanten möchte ich die Prüfprofile meines Mandanten sehen und neue anlegen, damit ich festlegen kann, was bei Prüfungen auf Basis meines Prüfschemas verlangt wird.

## Scope

- IN: Bereich „Prüfprofile“ im Mandantenkontext (nur Manager); Liste (Name); Anlegen (Name); das Prüfprofil gehört automatisch zum (einzigen) Prüfschema des Mandanten und ist darauf unveränderlich; Namenseindeutigkeit je Prüfschema ohne Beachtung der Groß-/Kleinschreibung (in E3 gleichbedeutend mit „je Mandant“); Feldfehler; Lade-/Leer-/Fehlerzustand; Tabelle `check_profile` mit Änderungsstempel und `version`; Adressierung über den Namen, keine ID sichtbar; neuer Bereichslink „Prüfprofile“ in der Mandantenübersicht.
- OUT: Umbenennen (3.2); Detailseite des Prüfprofils (3.3); Qualitätsmerkmaltypen und Qualitätsmerkmale (3.3 bis 3.5); Vorschau (3.7); Löschen (3.9); Wahl eines Prüfschemas (E6, mehrere Schemata); Lesezugriff für Prüfer (E4); Prüfer je Prüfprofil (F-E3-9: Prüfer bleiben je Mandant); Beschreibung oder weitere Felder.

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“ wie US-2.17; Abweichung: AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (Code `PROFILE_ALREADY_EXISTS`, Feldcode `NAME_TAKEN`; Fachtext AC9). Formularfeld, Fehlerfokus und Meldungsabbildung nutzen die Bausteine aus US-2.2.

## Eigene Akzeptanzkriterien (nur Abweichungen und Fachverhalten)

- **AC1 – Recht Manager:** Given ein Manager des Mandanten, When er den Mandanten öffnet, Then enthält dessen Navigation „Prüfprofile“. Given ein Prüfer oder der Administrator (kein Fachrecht auf Schema- und Profildaten), When er die Adresse der Prüfprofile aufruft, Then 403 `FORBIDDEN` ohne Daten, Navigationspunkt und „Prüfprofil anlegen“ fehlen, Direktaufruf zeigt „Keine Berechtigung“; nichts wird angelegt. Die Rechtefrage entscheidet die Sicherheitsbibliothek.
- **AC2 – Mandantengrenze:** Given ein Benutzer ohne Recht auf Mandant B (oder B existiert nicht oder wurde während der Ansicht gelöscht), When er Liste oder Anlegen für B aufruft, Then 404 `CLIENT_NOT_FOUND`, Oberfläche „Dieser Mandant existiert nicht mehr.“ mit Link zurück zu „Meine Mandanten“; die Antwort ist von der für einen nie vorhandenen Mandanten nicht unterscheidbar, es entsteht nichts (Klärung K1 aus E2).
- **AC3 – Liste:** Given Prüfprofile, When „Prüfprofile“ geöffnet wird, Then erscheint eine Tabelle mit Spalte „Name“, sortiert deutsch ohne Beachtung der Groß-/Kleinschreibung, daneben „3 Prüfprofile“ („1 Prüfprofil“); „Prüfprofile“ ist nur die Seitenüberschrift (kein Eyebrow, keine Listenüberschrift, kein Präfix an Einträgen, insbesondere nicht „Schema – Name“); der Mandantenname steht als Kontext; nirgends eine technische ID, auch nicht in Adresse oder Tooltip.
- **AC4 – Zustände:** Given Laden, Fehler oder keine Prüfprofile, When die Seite erscheint, Then „Prüfprofile werden geladen…“ mit reserviertem Platz, bzw. verständliche Meldung mit „Erneut versuchen“, bzw. „Noch keine Prüfprofile.“ mit Hinweis auf „Prüfprofil anlegen“ statt „0 Prüfprofile“; angesagt, nie Rohmeldung.
- **AC5 – Aufgabe Anlegen:** Given die Liste, When „Prüfprofil anlegen“ betätigt wird, Then erscheint das Formular (Dialog oder eigene Adresse, Architekt) mit einem Feld „Name“, Hilfetext vor dem Fehler („Höchstens 100 Zeichen, ohne / und \. Groß- und Kleinschreibung unterscheidet Prüfprofile nicht. Das Prüfprofil gehört zum Prüfschema von ‚Klinik Nord‘ und lässt sich später nicht einem anderen Prüfschema zuordnen.“), Hauptaktion „Prüfprofil anlegen“, Nebenaktion „Abbrechen“; Fokus im Feld. Es gibt **kein** Feld und keine Auswahl für das Prüfschema (UX-Entscheidung F-E3-3: nur der Hinweis). Der Auslöser steht stets an derselben Stelle oberhalb der Liste.
- **AC6 – Schema gehört automatisch dazu:** Given ein Mandant mit seinem Prüfschema, When ein Prüfprofil angelegt wird, Then gehört es zum Prüfschema dieses Mandanten und zu keinem anderen; die Schnittstelle nimmt keine Schemaangabe entgegen, die Antwort enthält Name und `version`, weder `id` noch Schema-Kennung; das Prüfprofil taucht bei keinem anderen Mandanten auf.
- **AC7 – Erfolg:** Given ein gültiger Name, When „Prüfprofil anlegen“ betätigt wird, Then Rückkehr zur Liste, der Eintrag steht an seiner Sortierposition (so gespeichert, d. h. getrimmt) mit Textzusatz „Neu angelegt“ (nicht nur farblich, vorübergehend, bei reduzierter Bewegung bis zur nächsten Aktion; Assistenztext bleibt), Fokus auf dem Eintrag, Zählung aktualisiert, keine Erfolgsmeldung.
- **AC8 – Namensregeln:** Given leerer oder nur aus Leerzeichen bestehender Name, Name über 100 Zeichen, Name mit `/`, `\` oder Steuerzeichen, der reservierte Name „new“ (gemeinsame Namensregeln wie US-2.17), When gesendet wird, Then 422 mit Feldcode `NAME_REQUIRED`, `NAME_TOO_LONG` (max 100), `NAME_INVALID` bzw. `NAME_RESERVED`; am Feld „Namen eingeben“, „Der Name darf höchstens 100 Zeichen lang sein“, „Der Name darf weder / noch \ noch Steuerzeichen enthalten“ bzw. die Meldung für reservierte Namen wie bei Kategorien; Eingabe bleibt, Fokus im Feld, nichts angelegt. (Das Altsystem prüfte beim Anlegen nichts und beim Umbenennen höchstens 30 Zeichen: nicht übernehmen.)
- **AC9 – Name vergeben:** Given im Prüfschema dieses Mandanten existiert „Standard“, When „STANDARD“ oder „ standard “ angelegt wird (Vergleich nach Trimmen, Unicode-Normalisierung, Kleinschreibung), Then 409 `PROFILE_ALREADY_EXISTS` mit `NAME_TAKEN`, am Feld „Dieser Name ist bereits vergeben.“; in einem anderen Mandanten, oder als Name einer Kategorie, eines Prüfmerkmaltyps oder eines Prüfobjekts, ist „Standard“ dagegen zulässig.
- **AC10 – Abbrechen:** Given ein Formular mit Eingabe, When „Abbrechen“ oder Navigation betätigt wird, Then Rückfrage „Eingaben verwerfen?“ („Die Angaben für das neue Prüfprofil gehen verloren.“) mit sicherer Voreinstellung „Weiter bearbeiten“; ohne Eingabe keine Rückfrage, nichts wird gespeichert.
- **AC11 – Struktur:** Given der Mandantenkontext, When die Navigation geprüft wird, Then ist „Prüfprofile“ ein Ort mit eigener Adresse (Tiefe: Mandant → Bereich, höchstens zwei Ebenen) neben „Kategorien“, „Prüfmerkmaltypen“, „Prüfobjekte“ und „Prüfer“; Bereichsnamen im Mandanten sind eindeutig („Prüfprofile“ ist nicht mit „Prüfer“ zu verwechseln); Anlegen ist eine Aufgabe mit eindeutiger Speicher-/Abbruchgrenze; einzelne Prüfprofile sind weder Navigationspunkt noch Tab.
- **AC12 – Persistenz und Wettlauf:** Given die neue Migration und zwei gleichzeitige Anlegeversuche desselben Namens, When beide eintreffen, Then entsteht genau ein Prüfprofil, der zweite erhält `PROFILE_ALREADY_EXISTS` (nie 500); `UNIQUE (check_schema_id, name_key)` und der zusammengesetzte Schlüssel auf Prüfschema (für die späteren Fremdschlüssel aus 3.3) sind einzeln provoziert (SQLSTATE `23505`/`23503`); Änderungsstempel (Anmeldename, Zeit) und `version` sind gesetzt; der Mandantenfilter der Lese-SQL ist mit einem fremden Mandanten belegt.
- **AC13 – Robustheit:** Given 0, 1 und 200 Prüfprofile, ein Name mit 100 Zeichen und 320 px Breite, When die Liste angezeigt wird, Then kein horizontales Scrollen der Seite, kein Überlauf, alle Inhalte, Funktionen und Hinweise bleiben erreichbar (nur Umbruch oder Tabellen-Scrollen).

## Prüfung

Ebenen nach `AGENTS.md`. Größe `groß`: B1 (Persistenz, Migration), B2 (Dienst, HTTP), Review nach B2 (erste Story des Musters „Profil“, neue Migration, Mandantenfilter), F (Frontend, Sandbox, Rauchtest-Abschnitt; Lauf gegen frischen Stack einmal je Welle). **T3:** eine neue Klasse `ProfileRepositoryIT` mit höchstens drei Methoden (neue Tabelle mit Unique je Schema, zusammengesetztem Schlüssel, Wettlauf und Mandantenfilter; Fakes können das nicht belegen). Statuscodes, Rechte, Namensregeln und Fehlerform nie per IT.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T2, T1 (Frontend) | `CheckProfileHttpSliceTest.accessIsCheckedBeforeProfileLookupAndForeignClientIsHidden` (401 anonym, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, fremd == fehlend, Rechte vor Body per Rekorder); `RouteInventoryTest`; `ProfilesPage.test › verweigert Prüfern die Seite bevor Prüfprofile geladen werden` | geprüft |
| S-CSRF | T2 | `CheckProfileHttpSliceTest.createRequiresValidCsrfToken` (POST ohne Nachweis 403, nichts angelegt) | geprüft |
| S-DOPPELKLICK, S-FEHLER-SERVER | T1 (Frontend) | `ProfileCreatePage.test › verhindert Doppelklick und kehrt nach Erfolg mit newlyCreated zurück`, `… zeigt 409-Duplikat am Feld und behandelt 503 als fokussiertes Banner` | geprüft |
| S-FOKUS-SEITENWECHSEL, S-FOKUS-FEHLER | T1 (Frontend), T4 | `ProfilesPage.test › markiert und fokussiert neu angelegte Prüfprofile; fokussiert h1 als Fallback`; `ProfileCreatePage.test › zeigt Feldhilfe, Pflichtfehler mit Fokus`; Rauchtest: „US-3.1 Prüfprofil anlegen“ | geprüft |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in den Seitentests und in `sandbox/registry.test` (jedes Szenario); Rauchtest: „US-3.1 Prüfprofile bei 320 px“ | geprüft |
| S-SITZUNGSABLAUF | – | zentral (`api/client`) | n. p. (zentral) |
| S-DOPPELTER-NAME | T1, T2, T3, T1 (Frontend), T4 | `CheckProfileServiceTest.validatesThenFindsDuplicateThenCreatesWithinClientWithActor`; `CheckProfileHttpSliceTest` (409 `PROFILE_ALREADY_EXISTS`/`NAME_TAKEN`, abweichende Schreibweise); `CheckProfileRepositoryIT.concurrentSameNameCreatesExactlyOneProfile`, `…listAndLookupAreClientScopedAndStampedFromTheSchema`; `ProfileCreatePage.test › behält die Eingabe bei Duplikatfehler`; Rauchtest: „US-3.1 Doppelter Name“ | geprüft |
| AC1, AC2 | T2, T1 (Frontend) | `CheckProfileHttpSliceTest.accessIsCheckedBeforeProfileLookupAndForeignClientIsHidden`; `ClientOverviewPage.test › zeigt Prüfprofile nur Managern`; `ProfilesPage.test › zeigt Ladenfehler mit Wiederholen und 404-Rückweg` | geprüft |
| AC3, AC4 | T1, T1 (Frontend), T4 | `CheckProfileServiceTest.listsUsingGermanOrderAndReturnsOnlyNameAndVersion`; `ProfilesPage.test › zeigt Laden, leeren Zustand und Aktion`, `… zeigt Tabelle und Singular-/Pluralzählung ohne IDs`; Rauchtest: „US-3.1 Leerzustand“ | geprüft |
| AC5, AC7, AC10 | T1 (Frontend), T4 | `ProfileCreatePage.test › zeigt Feldhilfe mit Schemahinweis ohne Schemafeld`, `… fragt bei Eingabe vor dem Verwerfen nach`; `ProfilesPage.test › markiert und fokussiert neu angelegte Prüfprofile …`; Rauchtest: „US-3.1 Prüfprofil anlegen“, „US-3.1 Abbrechen“ | geprüft |
| AC6 | T1, T2 | `CheckProfileServiceTest.validatesThenFindsDuplicateThenCreatesWithinClientWithActor`; `CheckProfileHttpSliceTest` (Antwort ohne `id` und Schema-Kennung; Profil erscheint nicht bei Mandant B) | geprüft |
| AC8 | T1, T2, T1 (Frontend) | `CheckProfileServiceTest.validatesNameCodesBeforeRepositoryAccess`; `CheckProfileHttpSliceTest.createsValidatesMapsDuplicateAndEncodesLocation` (422-Form je Code); `ProfileCreatePage.test › zeigt Pflichtfehler mit Fokus`; Rauchtest: „US-3.1 leerer Name“ | geprüft |
| AC9 | T1, T3 | `CheckProfileServiceTest.validatesThenFindsDuplicateThenCreatesWithinClientWithActor` (Name je Schema, nicht je Namensraum anderer Objekte); `CheckProfileRepositoryIT.listAndLookupAreClientScopedAndStampedFromTheSchema` (gleicher Name in anderem Mandanten, Mandantenfilter der Lese-SQL) | geprüft |
| AC11 | T1 (Frontend), T4 | `ClientOverviewPage.test › listet Bereiche mit eindeutigen Namen`; Rauchtest: „US-3.1 Bereich Prüfprofile“ | geprüft |
| AC12 | T3 | `CheckProfileRepositoryIT` (`concurrentSameNameCreatesExactlyOneProfile`, `listAndLookupAreClientScopedAndStampedFromTheSchema`: Constraints, zusammengesetzter Schlüssel/FK, Wettlauf, Stempel/`version`/Mandantenfilter); `MigrationRulesTest` | geprüft |
| AC13 | T1 (Frontend), T4 | `ProfilesPage.test › bricht lange Namen um`; Rauchtest: „US-3.1 Prüfprofile bei 320 px“ | geprüft |

## Annahmen und offene Fragen

- Annahme (Entscheidung Auftraggeber, F-E3-2/F-E3-3): Eindeutigkeit je Prüfschema; ab E6 (mehrere Schemata) muss entschieden werden, ob sie auf den Mandanten gehoben wird. Das Prüfschema hat keinen eigenen Namen; „Prüfschema von ‚Klinik Nord‘“ leitet sich vom Mandantennamen ab.
- UX-Entscheidung: Der Schemahinweis steht nur im Anlegen-Formular (dort erklärungsbedürftig, sichtbar, kein Tooltip), nicht in der Liste (kein Wiederholen des Mandantennamens).
- Vorschlag Adressen (Architekt entscheidet): Liste `/my-clients/:client/profiles`, Anlegen `/my-clients/:client/profiles/new`, API `GET/POST /api/clients/{client}/profiles`; `new` reserviert.
- Hinweis `@architect`: Der zusammengesetzte Schlüssel (Profil, Schema) wird von 3.3 und 3.5 gebraucht (Qualitätsmerkmaltyp und Qualitätsmerkmal müssen zum selben Schema gehören); Eindeutigkeitsschlüssel jetzt festlegen.
- Hinweis UX: Der Bereichslink in der Mandantenübersicht und in der Kopfzeilennavigation (US-2.34) braucht eine fachliche Beschriftung „Prüfprofile“ ohne Mechanismuswörter.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 und Fachrecherche (alle Empfehlungen F-E3-1 bis F-E3-13 übernommen) |
| In Progress (**Beginn**) | 2026-12-08 23:41 | Auftrag B1 (Persistenz); B2 23:50, Frontend (nach zwei Abbrüchen) 00:35 bis 00:52, Review-Nachbesserung bis 00:59 |
| Done (**Commit**) | siehe `git log` | Backend 352 Tests, ITs 3/3, Frontend 522 Tests; Volllauf Rauchtest 143/143 mit neuem Abzug (Flyway 11); Review: 0 kritisch, 1 hoch (Rechteprüfung list/create ohne Test), 2 mittel, alle behoben |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | Beginn 23:41, Commit siehe `git log` (rund 1,5 Stunden; zwei abgebrochene Frontend-Aufträge: ein Dauerprozess `npm run sandbox` im Vordergrund blockierte den Auftrag, Abbruch wegen fehlender Rückmeldung) |
| Zeilen der Story-Datei | ca. 90 |
| Eigene AC | 13 |
| Standardkriterien (Kennungen unter „Gilt“) | 10 |
| Agentenübergaben | 6 Aufträge (B1, B2, Review, Review-Nachbesserung, Frontend in zwei Versuchen) |
| Im Browser gefundene Mängel | 0 Anwendungsmängel. Gegenproben: Mandantenfilter im `INSERT … SELECT` (Orchestrator) rot an `expected: <1> but was: <0>`; Review-Gegenprobe `forManager` → `forMember` rot an `expected: <403> but was: <200>`. Laufzahlen: B1 Maven 9 (Grenze 5), B2 4, Nachbesserung 5, Frontend npm 5 (Grenze 4), Teilläufe 2, `-Build`-Wiederherstellung 1; Orchestrator: Backend 352 Tests, ITs 3/3, Frontend 522 Tests, Volllauf 143/143 |
