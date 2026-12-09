# US-3.3: Qualitätsmerkmaltypen eines Prüfprofils anlegen und auflisten (Detailseite des Prüfprofils)

- **Status:** Done
- **Etappe:** E3 Prüfprofile und Qualitätsmerkmale
- **Priorität:** Must – ohne Qualitätsmerkmaltypen („krümelfrei“, „sichtbar sauber“) gibt es keine Qualitätsmerkmale (3.5); die Detailseite ist der Container für Typen, Merkmale und Vorschau.
- **Abhängigkeiten:** US-3.1 (und 3.2 für den Umbenennen-Link in der Liste); neue Migration (Arbeitsstand `V12__quality_element_type`); Fachgrundlage: [altsystem-profil-modell.md](altsystem-profil-modell.md) (F-E3-1, 1.5)
- **Größe:** groß (Backend 1 und 2, Frontend mit neuer Detailseite, Browser-Rauchtest getrennt; kein Review: Migration derselben SQL-Art wie 3.1, kein neues Recht; bei Befunden im ersten Backend-Lauf entscheidet der Orchestrator)
- **Parallelisierbar mit:** US-3.2 nur im Backend-Anteil; sonst keine (gemeinsame Dateien: `ProfilesPage`, Router, Sprachdatei, `HttpServer`, `ProfileRepositoryPort`)

## Story

Als Manager eines Mandanten möchte ich in einem Prüfprofil Qualitätsmerkmaltypen anlegen und auflisten, damit ich festlege, in welchen Richtungen dieses Prüfprofil Qualität bewertet (zum Beispiel „krümelfrei“).

## Scope

- IN: Neue Detailseite des Prüfprofils (Link vom Namen in der Liste) mit dem Abschnitt „Qualitätsmerkmaltypen (n)“: Liste, Anlegen (Name); ein Qualitätsmerkmaltyp gehört genau **einem** Prüfprofil (nicht dem Schema oder Mandanten), frei benannt; Namenseindeutigkeit je Prüfprofil ohne Beachtung der Groß-/Kleinschreibung; Tabelle `quality_element_type` mit Änderungsstempel und `version`; Zustände.
- OUT: Umbenennen (3.4); Löschen (3.8); Qualitätsmerkmale (3.5); Vorschau (3.7); Übernehmen von Typen aus einem anderen Prüfprofil (Backlog, F-E3-1); Vorlagen oder feste Typlisten; Tab-Leiste (entsteht mit der zweiten Facette in 3.5).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-3.1 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL` (Öffnen der Detailseite, Rückweg), `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`QUALITY_ELEMENT_TYPE_ALREADY_EXISTS`, `NAME_TAKEN`; Fachtext AC5), `S-NICHT-MEHR-VORHANDEN` (`PROFILE_NOT_FOUND`: „Dieses Prüfprofil existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Detailseite:** Given die Prüfprofilliste, When der Name eines Prüfprofils betätigt wird, Then öffnet die Detailseite (Adresse mit URL-kodiertem Namen, keine ID) mit `h1` „Prüfprofil ‚Standard‘“, Link „Umbenennen“ (Seite aus 3.2) und Rückweg „Zurück zu den Prüfprofilen“; der Fokus liegt auf der `h1`; ist das Prüfprofil nicht (mehr) vorhanden, steht dort „Dieses Prüfprofil existiert nicht mehr.“ mit Link zur Liste, Fokus auf der `h1`; die Adresse zum Anlegen eines Prüfprofils (`…/new`) öffnet weiter das Anlegen; Marker und Umbenennen-Auslöser der Liste bleiben.
- **AC2 – Struktur:** Given die Detailseite, Then ist sie ein Ort mit eigener Adresse (Tiefe Mandant → Prüfprofile → Prüfprofil, wie die Kategorie-Detailseite) und enthält unter der `h1` den Abschnitt „Qualitätsmerkmaltypen (2)“ mit Zähler samt Bezugswort; der Begriff „Prüfprofil“ wiederkehrt nicht als Überschrift oder Eyebrow in der Ebene darunter; ein Qualitätsmerkmaltyp ist weder Navigationspunkt noch Tab. Der Abschnitt wird mit 3.5 zum ersten Tab, ohne seine Funktionen zu ändern.
- **AC3 – Liste:** Given Qualitätsmerkmaltypen, When die Detailseite geöffnet wird, Then stehen sie alphabetisch (deutsche Sortierung ohne Beachtung der Groß-/Kleinschreibung) mit ihrem Namen in der Liste; ohne Typen steht dort „Dieses Prüfprofil hat noch keinen Qualitätsmerkmaltyp.“ mit einem sichtbaren Satz, was ein Qualitätsmerkmaltyp ist („Eine Richtung, in der Qualität bewertet wird, zum Beispiel ‚krümelfrei‘.“); Laden und Fehler wie US-3.1 AC4 (bezogen auf den Abschnitt, „Erneut versuchen“); keine technischen IDs.
- **AC4 – Anlegen:** Given das Formular „Qualitätsmerkmaltyp anlegen“ (fester Platz über der Liste) mit dem Feld „Name“ (Hilfetext vor dem Fehler: „Höchstens 100 Zeichen, ohne / und \. Der Name gilt nur in diesem Prüfprofil.“), When „Qualitätsmerkmaltyp anlegen“ betätigt wird, Then erscheint der Eintrag an seiner Sortierposition mit „Neu angelegt“ (bis zur nächsten Aktion; Assistenztext bleibt), der Zähler steigt, das Formular ist leer und der Fokus liegt im Feld „Name“ (weitere Typen lassen sich hintereinander anlegen); keine Erfolgsmeldung. Die Aktion hat eine eindeutige Speichergrenze; ein eingegebener, nicht gesendeter Name löst beim Verlassen der Seite die Rückfrage „Eingaben verwerfen?“ aus.
- **AC5 – Namensregeln und Name vergeben:** Given Namensregeln wie US-3.1 AC8 (`NAME_REQUIRED`, `NAME_TOO_LONG`, `NAME_INVALID`), When verletzt, Then Meldung am Feld, Eingabe bleibt, Fokus im Feld, nichts angelegt. Given in diesem Prüfprofil existiert „krümelfrei“, When „KRÜMELFREI“ oder „ krümelfrei “ angelegt wird, Then 409 `QUALITY_ELEMENT_TYPE_ALREADY_EXISTS` mit `NAME_TAKEN`, am Feld „Dieser Name ist bereits vergeben.“; in einem **anderen** Prüfprofil (auch desselben Mandanten), oder als Name einer Kategorie, eines Prüfmerkmaltyps oder des Prüfprofils selbst, ist „krümelfrei“ zulässig.
- **AC6 – Zugehörigkeit zu einem Prüfprofil:** Given ein Qualitätsmerkmaltyp „krümelfrei“ in Prüfprofil A, When Prüfprofil B oder ein Prüfprofil eines anderen Mandanten seine Typen zeigt, Then fehlt er dort; ein Typ lässt sich nicht aus einem anderen Prüfprofil „übernehmen“ (in E3 nicht vorgesehen: gleiche Namen werden je Prüfprofil neu angelegt; die Oberfläche bietet keine Auswahl fremder Typen).
- **AC7 – Fehler der Gegenstelle:** Given das Prüfprofil wurde zwischenzeitlich gelöscht (anderes Fenster, Löschen kommt mit 3.9), When ein Typ angelegt wird, Then 404 `PROFILE_NOT_FOUND`, Meldung „Dieses Prüfprofil existiert nicht mehr.“ mit Rückweg zur Liste, nichts angelegt.
- **AC8 – Persistenz und Wettlauf:** Given die neue Migration und zwei gleichzeitige Anlegeversuche desselben Namens im selben Prüfprofil, Then entsteht genau ein Typ, der zweite erhält `QUALITY_ELEMENT_TYPE_ALREADY_EXISTS` (nie 500); `UNIQUE (check_profile_id, name_key)` und der zusammengesetzte Fremdschlüssel auf (Prüfprofil, Prüfschema) sind einzeln provoziert (SQLSTATE `23505`/`23503`); der Schlüssel, den 3.5 braucht (Typ gehört zu genau diesem Prüfprofil), ist vorhanden; Stempel und `version` sind gesetzt, die Antwort enthält Name und `version`, keine `id`; der Mandantenfilter der Lese-SQL ist mit fremdem Mandanten belegt.
- **AC9 – Robustheit:** Given 0, 1 und 200 Qualitätsmerkmaltypen, ein Name mit 100 Zeichen, 320 px Breite, When die Detailseite angezeigt wird, Then kein horizontales Scrollen, alle Inhalte, Funktionen und Hinweise bleiben erreichbar; Inhalte und Funktionen sind in jedem Viewport dieselben (nur Anordnung, Umbruch oder Scrollen wechseln).

## Prüfung

Ebenen nach `AGENTS.md`. Größe `groß`: B1 (Persistenz, Migration, Dienst), B2 (HTTP), F (Frontend, Sandbox, Rauchtest-Abschnitt). **T3:** keine neue Klasse: dieselbe SQL-Art wie 3.1 (Unique je Elternobjekt, zusammengesetzter Schlüssel, Wettlauf `23505`), daher höchstens EINE neue Methode `ProfileRepositoryIT.qualityElementTypesEnforceProfileUniquenessAndClientScopedReads` (nur das Neue: Unique je Prüfprofil, gleicher Name in anderem Prüfprofil, Schlüssel für 3.5, Mandantenfilter). Seite zuerst in der Sandbox (Regel (d)); Verdrahtungstest mit Router-State.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2, T1 (Frontend) | `QualityElementTypeHttpSliceTest.requiresManagerHidesForeignClientAndChecksPermissionBeforeBodyAndRequiresCsrf` (GET/POST: 401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, fremder und fehlender Mandant 404, Rechte vor Body und Suche, CSRF); `RouteInventoryTest`; `ProfileDetailPage.test › verweigert Prüfern …`; `router.test.tsx › verweigert Administratoren ohne Mandantenrecht den direkten Prüfprofilaufruf` | T2 ✔; Frontend ✔ |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `QualityElementTypesSection.test.tsx › blockiert Doppelklick während des laufenden POST`, `› zeigt Ladefehler mit erneut versuchen und erhält die Eingabe`, `› zeigt bei 503 beim Anlegen ein Banner, erhält Eingabe und Fokus`, `› zeigt 409 NAME_TAKEN am Feld, erhält Eingabe und fokussiert das Feld` | ✔ |
| S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `ProfileDetailPage.test.tsx › lädt mit Router-State, zeigt h1, Umbenennen-Link, Rückweg und fokussiert die h1`; Rauchtest: „US-3.3 Detailseite über Namenslink“ | T1 ✔; T4 ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test.ts`; axe in `sandbox/registry.test.tsx › covers profile detail scenarios with axe and exact quality-type error shape`; Rauchtest: „US-3.3 Detailseite bei 320 px“ | T1 ✔; T4 ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELTER-NAME | T1, T2, T3, T1 (Frontend), T4 | `QualityElementTypeServiceTest.validatesThenFindsDuplicateThenWritesAndScopesNamesToProfile`; `QualityElementTypeHttpSliceTest.createsValidatesMapsDuplicateAndListsScopedGermanSortedTypes` (409 `QUALITY_ELEMENT_TYPE_ALREADY_EXISTS`/`NAME_TAKEN`, abweichende Schreibweise; gleicher Name in anderem Prüfprofil); `CheckProfileRepositoryIT.qualityElementTypesEnforceProfileUniquenessAndClientScopedReads`; `QualityElementTypesSection.test.tsx › zeigt 409 NAME_TAKEN am Feld, erhält Eingabe und fokussiert das Feld`; Rauchtest: „US-3.3 Doppelter Name“ | B1: Diensttest grün; T3: IT grün; T2 ✔; Frontend/T4 ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `QualityElementTypeHttpSliceTest.requiresManagerHidesForeignClientAndChecksPermissionBeforeBodyAndRequiresCsrf` (404 `PROFILE_NOT_FOUND` bei Liste und Anlegen); `ProfileDetailPage.test.tsx › zeigt Fokus und Rückweg bei fehlendem Prüfprofil`, `QualityElementTypesSection.test.tsx › meldet ein gelöschtes Profil beim Anlegen an die Detailseite` | T2 ✔; Frontend ✔ |
| AC1, AC2 | T1 (Frontend), T4 | `ProfileDetailPage.test.tsx › lädt mit Router-State, zeigt h1, Umbenennen-Link, Rückweg und fokussiert die h1`; `router.test.tsx › reserviert profiles/new vor der Detailroute`; `ProfilesPage.test.tsx › markiert umbenanntes Prüfprofil mit Text und fokussiert den Eintrag (Marker bleibt nach Löschen des Router-State)`; Rauchtest: „US-3.3 Detailseite über Namenslink“ | T1 ✔; T4 ✔ |
| AC3, AC4 | T1, T1 (Frontend), T4 | `QualityElementTypeServiceTest.listsTypesGermanSortedWithoutIds`; `QualityElementTypeHttpSliceTest.createsValidatesMapsDuplicateAndListsScopedGermanSortedTypes` (Liste mit Profilname, Name/Version, Sortierung, keine IDs; 201 mit Name/Version, keine IDs); `QualityElementTypesSection.test.tsx › zeigt Namen sortiert, den Bezugswort-Zähler und die erklärten Leerzustände`, `› legt an, fokussiert das leere Feld und markiert den Eintrag bis zur Folgeaktion`, `› fragt beim Verlassen mit nicht gesendeter Eingabe nach`; Rauchtest: „US-3.3 Qualitätsmerkmaltyp anlegen“ | B1: Diensttest grün; T2 ✔; Frontend/T4 ✔ |
| AC5 | T1, T2, T1 (Frontend), T4 | `QualityElementTypeServiceTest.validatesNameCodes`; `QualityElementTypeHttpSliceTest.createsValidatesMapsDuplicateAndListsScopedGermanSortedTypes` (422-Form je Code, gleicher Name in anderem Prüfprofil zulässig); `QualityElementTypesSection.test.tsx › zeigt NAME_REQUIRED/NAME_TOO_LONG/NAME_INVALID als verständlichen Feldfehler`; Rauchtest: „US-3.3 leerer Name“ | B1: `QualityElementTypeNameTest.appliesSchemaNameRules`, `QualityElementTypeServiceTest.validatesNameCodes`; T2 ✔; Frontend/T4 ✔ |
| AC6 | T1, T2 | `QualityElementTypeServiceTest.typesBelongToExactlyOneProfile`; `QualityElementTypeHttpSliceTest.createsValidatesMapsDuplicateAndListsScopedGermanSortedTypes` (Typ aus Profil A fehlt in Profil B und bei fremdem Mandanten) | B1: Diensttest grün; T2 ✔ |
| AC7 | T2, T1 (Frontend) | `QualityElementTypeHttpSliceTest.requiresManagerHidesForeignClientAndChecksPermissionBeforeBodyAndRequiresCsrf` (404 bei Liste und Anlegen); `QualityElementTypesSection.test.tsx › meldet ein gelöschtes Profil beim Anlegen an die Detailseite` | T2 ✔; Frontend ✔ |
| AC8 | T3 | `CheckProfileRepositoryIT.qualityElementTypesEnforceProfileUniquenessAndClientScopedReads` (Constraints einzeln, Wettlauf, Stempel, Mandantenfilter); `MigrationRulesTest`; `FlywayMigrationsIT` | B1 grün: IT (3 Methoden gesamt), MigrationRulesTest, FlywayMigrationsIT; B2-Antwortform: `QualityElementTypeHttpSliceTest.createsValidatesMapsDuplicateAndListsScopedGermanSortedTypes` ✔ |
| AC9 | T1 (Frontend), T4 | `QualityElementTypesSection.test.tsx › bricht 200 Einträge und sehr lange Namen um`; Rauchtest: „US-3.3 Detailseite bei 320 px“ | T1 ✔; T4 ✔ |

## Annahmen und offene Fragen

- Annahme (Entscheidung Auftraggeber, F-E3-1): Qualitätsmerkmaltypen je Prüfprofil. Folge: Bei vielen Prüfprofilen entsteht Aufwand für gleiche Namen; „Typen aus anderem Prüfprofil übernehmen“ steht im Backlog, nicht in E3.
- Der Abschnitt wird in 3.5 zum ersten Tab; die Umbaukosten (Frontend, Testanpassung der Überschrift) sind dort eingeplant. Mit nur einer Facette wäre eine Tab-Leiste mit einem Eintrag irreführend.
- Vorschlag Adressen (Architekt entscheidet): Detail `/my-clients/:client/profiles/:profile`, API `GET/POST /api/clients/{client}/profiles/{profile}/quality-element-types`.
- Hinweis UX: Der Erklärungssatz im Leerzustand ist sichtbarer Text, kein Tooltip; „Qualitätsmerkmaltyp“ ist ein neuer Fachbegriff.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 |
| In Progress (**Beginn**) | 2026-12-09 01:45:11 | Backend B1 gestartet |
| Done (**Commit**) | 2026-12-09 (Zeit laut `git log`) | Backend `45cf9dc`, Frontend und Rauchtest im Story-Commit; Volllauf 153/153 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | Beginn 01:45; Agentenzeiten: B1 13 Minuten (01:45 bis 01:58), B2 nicht messbar (zweimal abgebrochen, Rest im Arbeitsbaum geprüft), Frontend 16 Minuten (02:57 bis 03:13); dazu Orchestrator-Prüfung, Volllauf (ca. 3 Minuten je Lauf, zwei Läufe) und Nacharbeit; Wandzeit durch Testlaufzeit-Aufgaben (Container, Sandbox) unterbrochen, daher keine Gesamtzahl |
| Zeilen der Story-Datei | 80 |
| Eigene AC | 9 |
| Standardkriterien (Kennungen unter „Gilt“) | 11 |
| Agentenübergaben | 4 Aufträge (B1, B2 zweimal abgebrochen, Frontend) |
| Im Browser gefundene Mängel | 1 Skriptfehler (Vorbereitungsschritt im Volllauf: 409, weil US-3.1 das Profil schon angelegt hat); 1 Mangel aus US-3.2 (`ProfileRenamePage` tauschte die `h1` beim Laden aus, sporadisch rot in `router.test`, behoben) |
