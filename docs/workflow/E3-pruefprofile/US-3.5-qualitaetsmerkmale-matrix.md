# US-3.5: Qualitätsmerkmale setzen und entfernen (Matrix je Kategorie)

- **Status:** Ready
- **Etappe:** E3 Prüfprofile und Qualitätsmerkmale
- **Priorität:** Must – das Qualitätsmerkmal („Teppichboden in Sanitär ist krümelfrei zu bewerten“) ist der Kern des Prüfprofils; ohne es gibt es keine notwendigen Bewertungen (3.7).
- **Abhängigkeiten:** US-3.3 (Qualitätsmerkmaltypen, Detailseite), US-2.23 (Zuordnungen Kategorie × Prüfmerkmaltyp); neue Migration (Arbeitsstand `V13__quality_element`); Fachgrundlage: [altsystem-profil-modell.md](altsystem-profil-modell.md) (1.1, 1.3, 3.4, Altlast L1, L5, L7, L10; F-E3-7, F-E3-10, F-E3-11)
- **Größe:** groß (Backend 1 und 2, Review nach Backend 2, Frontend mit Rauchtest-Abschnitt; neue Interaktion „Matrix mit Sofort-Speichern je Zelle“)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `ProfileDetailPage`, Sprachdatei, Routen, `HttpServer`, `RouteInventoryTest`, Rauchtest-Skript)

## Story

Als Manager eines Mandanten möchte ich in einem Prüfprofil je Kategorie in einer Matrix festlegen, welche Prüfmerkmaltypen unter welchem Qualitätsmerkmaltyp bewertet werden, damit das Prüfprofil verlangt, was bei Prüfungen bewertet werden muss.

## Scope

- IN: Zweite Facette der Detailseite: Tab „Qualitätsmerkmale (m)“ neben „Qualitätsmerkmaltypen (n)“; Matrix je Kategorie des Prüfschemas (Zeilen = zugeordnete Prüfmerkmaltypen der Kategorie, Spalten = Qualitätsmerkmaltypen des Prüfprofils, Zelle = Kontrollkästchen); zustandslos, **eine Zelle ein oder aus** mit sofortigem Speichern; doppelt setzen ist ein Konflikt; Kontextzwang (Zuordnung und Typ gehören zum selben Prüfschema und Prüfprofil); Tabelle `quality_element` mit Änderungsstempel; Umbau des Abschnitts „Qualitätsmerkmaltypen“ aus 3.3 zum ersten Tab ohne Funktionsänderung.
- OUT: Eigene Felder des Qualitätsmerkmals (z. B. „Kritischer Wert“, Altlast L4: nicht übernehmen); Drei-Schritt-Assistent und Kreuzprodukt-Anlage (Altlast L10); Sammelauswahl „ganze Spalte/Zeile setzen“ (Backlog); Vorschau (3.7); Blockade durch Bewertungen (E4); Excel-Erfassungsblatt (E5).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-3.1 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK` (Zelle, AC4), `S-FEHLER-SERVER`, `S-FOKUS-FEHLER` (Fokus bleibt auf dem Kontrollkästchen), `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`PROFILE_NOT_FOUND`: „Dieses Prüfprofil existiert nicht mehr.“; `QUALITY_ELEMENT_NOT_FOUND`: AC8). `S-FOKUS-SEITENWECHSEL` entfällt: Der Tabwechsel ist keine Navigation; der Rückweg bei „nicht mehr vorhanden“ ist durch US-3.3 belegt.

## Eigene Akzeptanzkriterien

- **AC1 – Facetten als Tabs:** Given die Detailseite eines Prüfprofils, When sie geöffnet wird, Then zeigt sie unter der `h1` die Tabs „Qualitätsmerkmaltypen (2)“ und „Qualitätsmerkmale (12)“ (Zähler tragen ihr Bezugswort; „Qualitätsmerkmale (m)“ zählt die gesetzten Zellen) als Facetten desselben Prüfprofils am selben Ort; jedes Tab-Panel erhält seinen Namen vom Tab und wiederholt ihn nicht als Überschrift; die Tab-Wahl bleibt beim Neuladen und bei „Zurück“ erhalten; die Bedienung der Tabs per Tastatur folgt dem üblichen Tab-Muster (Pfeiltasten, ein Tab im Fokusweg); alle Funktionen aus 3.3 (Liste, Anlegen, Umbenennen-Auslöser) bleiben unverändert im ersten Tab. Der erste Tab ist die Voreinstellung.
- **AC2 – Matrix:** Given ein Prüfschema mit Kategorien „Flur“ und „Sanitär“ (Zuordnungen Sauberkeit und Geruch) und ein Prüfprofil mit den Typen „geruchsfrei“ und „sichtbar sauber“, When der Tab „Qualitätsmerkmale“ geöffnet wird, Then erscheint je Kategorie (alphabetisch) ein Block mit dem Kategorienamen als Überschrift, darunter eine Matrix: Zeilen = zugeordnete Prüfmerkmaltypen als „Sauberkeit (Stück)“ (alphabetisch), Spalten = Qualitätsmerkmaltypen des Prüfprofils (alphabetisch), Zelle = Kontrollkästchen (gesetzt = Qualitätsmerkmal vorhanden); der zugängliche Name jedes Kästchens nennt Kategorie, Prüfmerkmaltyp und Qualitätsmerkmaltyp („Sanitär, Sauberkeit, sichtbar sauber“); es gibt keine technischen IDs; die Gewichtung wird hier nicht gezeigt.
- **AC3 – Leerzustände:** Given eine Kategorie ohne zugeordnete Prüfmerkmaltypen, Then steht im Block „Dieser Kategorie ist noch kein Prüfmerkmaltyp zugeordnet.“ mit Link zur Kategorie-Detailseite; Given ein Prüfprofil ohne Qualitätsmerkmaltypen, Then statt der Matrix „Legen Sie zuerst Qualitätsmerkmaltypen an.“ mit einer Aktion, die zum Tab „Qualitätsmerkmaltypen“ wechselt (Fokus auf den Tab); Given ein Prüfschema ohne Kategorien, Then „Das Prüfschema hat noch keine Kategorien.“; Laden und Fehler mit „Erneut versuchen“ wie US-3.1 AC4.
- **AC4 – Setzen:** Given eine leere Zelle, When das Kontrollkästchen aktiviert wird (Maus oder Leertaste), Then geht genau **eine** Anfrage hinaus; solange sie läuft, zeigt die Zelle einen Wartezustand mit Text („wird gespeichert…“, als Assistenztext, nicht nur grafisch), das Kästchen bleibt fokussiert und nicht deaktiviert, ein weiterer Klick auf dieselbe Zelle löst keine zweite Anfrage aus und keine Fehlermeldung; danach zeigt das Kästchen den gesetzten Zustand (erst nach der Antwort, kein vorweggenommener Zustand), kurz einen sichtbaren Bestätigungsmarker am Kästchen (bei reduzierter Bewegung bleibt er bis zur nächsten Aktion) und einen dauerhaft erreichbaren Assistenztext („Gesetzt“); der Zähler im Tab steigt; es erscheint keine Erfolgsmeldung; nichts in der Matrix verschiebt sich (Layoutstabilität).
- **AC5 – Entfernen:** Given eine gesetzte Zelle, When das Kontrollkästchen abgewählt wird, Then wird das Qualitätsmerkmal ohne Bestätigungsdialog entfernt (es hat keine eigenen Daten und ist durch erneutes Setzen jederzeit wiederherstellbar), mit Wartezustand, Fokus, Zählerkorrektur und Assistenztext „Nicht gesetzt“ wie AC4.
- **AC6 – Zustandslos und ohne eigene Felder:** Given die Matrix, Then betrifft jede Betätigung genau eine Zelle (kein Assistent, kein Kreuzprodukt, kein gemeinsames Speichern); Neuladen zeigt exakt den gespeicherten Stand; ein Qualitätsmerkmal hat keine eigenen Felder (kein „Kritischer Wert“); die Schnittstellenantworten enthalten Namen und Stempeldaten, keine IDs.
- **AC7 – Doppelt gesetzt:** Given dieselbe Zelle wurde zwischenzeitlich (anderes Fenster) gesetzt, When sie gesetzt wird, Then 409 `QUALITY_ELEMENT_ALREADY_EXISTS` (kein stilles Gelingen, Altlast L7), die Matrix lädt neu und zeigt die Zelle gesetzt, nahe der Matrix erscheint „Dieses Qualitätsmerkmal war bereits gesetzt. Die Matrix wurde aktualisiert.“ (`role=alert`), der Fokus bleibt auf dem Kästchen, nichts wird doppelt angelegt.
- **AC8 – Schon entfernt:** Given die Zelle wurde zwischenzeitlich entfernt, When sie abgewählt wird, Then 404 `QUALITY_ELEMENT_NOT_FOUND`, Matrix lädt neu, die Zelle ist leer, nahe der Matrix „Dieses Qualitätsmerkmal existiert nicht mehr. Die Matrix wurde aktualisiert.“; der Fokus bleibt auf dem Kästchen.
- **AC9 – Kontext wird erzwungen (Altfehler L1 nicht übernehmen):** Given eine Zuordnung, die nicht zum Prüfschema dieses Prüfprofils gehört (anderer Mandant, anderes Schema, nicht vorhanden), oder ein Qualitätsmerkmaltyp, der nicht zu diesem Prüfprofil gehört (anderes Prüfprofil, anderer Mandant, nicht vorhanden), When ein Qualitätsmerkmal gesetzt wird (auch direkt über die Schnittstelle), Then 422 `CATEGORY_TYPE_UNKNOWN` bzw. `QUALITY_ELEMENT_TYPE_UNKNOWN` (Arbeitsstand; Feldbezug auf die Zuordnung bzw. den Typ), nichts entsteht, und die Antwort verrät nicht, ob das fremde Objekt existiert; die Prüfung der Rechte kommt vor der Suche. Die Datenbank erzwingt dasselbe unabhängig von der Anwendung (AC12).
- **AC10 – Matrix hat sich geändert:** Given zwischen Laden und Betätigen wurde eine Zuordnung entfernt oder ein Qualitätsmerkmaltyp gelöscht, When die Zelle betätigt wird, Then 422 `CATEGORY_TYPE_UNKNOWN` bzw. `QUALITY_ELEMENT_TYPE_UNKNOWN`, die Matrix lädt neu, nahe der Matrix „Die Matrix hat sich geändert und wurde aktualisiert.“; kein Qualitätsmerkmal entsteht.
- **AC11 – Mobil und Layout:** Given 320 px Breite, Then erscheinen die Zeilen einer Matrix als Gruppen mit je einem sichtbar beschrifteten Kontrollkästchen je Qualitätsmerkmaltyp (Gruppenbezeichnung „Sauberkeit (Stück)“ steht sichtbar näher an ihren eigenen Kästchen als am Block davor, auch nach Umbruch); Inhalte, Funktionen und Hinweise sind in jedem Viewport dieselben (nur Anordnung, Umbruch oder Scrollen wechseln); kein horizontales Scrollen der Seite; die Kästchen sind per Tab und Leertaste in Lesereihenfolge bedienbar, der Fokus geht nie verloren (nie auf `BODY`, auch nicht nach Fehler oder Neuladen der Matrix).
- **AC12 – Persistenz und Wettlauf:** Given die neue Migration, Then sind Eindeutigkeit (Prüfprofil, Zuordnung, Qualitätsmerkmaltyp), gleiches Prüfschema (Zuordnung und Prüfprofil) und gleiches Prüfprofil (Typ und Qualitätsmerkmal) je einzeln durch zusammengesetzte Fremdschlüssel provoziert und auf `QUALITY_ELEMENT_ALREADY_EXISTS` bzw. die Fachfehler aus AC9 abgebildet (SQLSTATE `23505`/`23503`); zwei gleichzeitige Setzversuche derselben Zelle ergeben genau ein Qualitätsmerkmal und einmal `QUALITY_ELEMENT_ALREADY_EXISTS` (nie 500); `DELETE` einer Zuordnung, eines Qualitätsmerkmaltyps oder eines Prüfprofils mit Qualitätsmerkmal scheitert (`RESTRICT`, SQLSTATE `23001`); Stempel und Mandantenfilter der Lese-SQL (fremder Mandant) sind belegt; es gibt keine redundante Kategorie-Spalte (Altlast L5: die Kategorie folgt aus der Zuordnung).
- **AC13 – Robustheit:** Given 0, 1 und viele Zellen (10 Kategorien mit je 10 Prüfmerkmaltypen und 8 Qualitätsmerkmaltypen), Namen mit 100 Zeichen, 320 px, When die Matrix angezeigt wird, Then bleiben alle Inhalte und Funktionen erreichbar; kein Überlauf der Seite.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `groß`: B1 (Persistenz, Migration, Matrix-Lesen), B2 (Dienst, HTTP), Review nach B2 (neue Migration mit zusammengesetzten Fremdschlüsseln, Kontextzwang, Wettlauf), F (Frontend, Sandbox, Rauchtest-Abschnitt). **T3:** eine neue Klasse `QualityElementRepositoryIT` mit höchstens drei Methoden (neue SQL-Art: zusammengesetzte Fremdschlüssel über drei Tabellen; Fakes können sie nicht belegen): (1) Constraints einzeln (Unique, falsches Schema, falsches Prüfprofil), (2) Wettlauf zweier Threads, (3) `RESTRICT` bei Zuordnung/Typ/Prüfprofil, Stempel, Mandantenfilter. Gegenproben (höchstens zwei, an der erwarteten Assertion rot): (a) Kontextprüfung der Anwendung entfernen (Slice-Test AC9 rot), (b) einen der zusammengesetzten Fremdschlüssel entfernen (IT-Methode 1 rot); Rauchtest-Gegenprobe (neues Interaktionsmuster): Kontrollkästchen während der Anfrage deaktivieren, der Fokusschritt wird rot.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2, T1 (Frontend) | `QualityElementHttpSliceTest.requiresManagerHidesForeignClientAndChecksPermissionBeforeBodyOrLookup` (GET/POST/DELETE: 401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, fremd == fehlend, Rechte vor Body und Suche per Rekorder, CSRF; bei Verweigerung existiert ein vorhandenes Qualitätsmerkmal und `calls()` zeigt keinen Schreibaufruf); `RouteInventoryTest`; `QualityElementMatrix.test › Prüfer und Administrator sehen Forbidden` | ✖ offen |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend), T4 | `QualityElementMatrix.test › Doppelklick sendet höchstens eine Anfrage je Zelle`, `› Banner bei 503, Zustand unverändert`, `› Fokus bleibt nach Antwort und nach Fehler auf dem Kästchen (simulierter Fokusverlust)`; Rauchtest: „US-3.5 Qualitätsmerkmal setzen: Fokus“ | ✖ offen |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `QualityElementMatrix.test` und `sandbox/registry.test` (Zustände: Matrix, Wartezustand, Konflikt, leer); Rauchtest: „US-3.5 Matrix bei 320 px“ | ✖ offen |
| S-SITZUNGSABLAUF | – | zentral (`api/client`) | n. p. (zentral) |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `QualityElementHttpSliceTest` (404 `PROFILE_NOT_FOUND`, `QUALITY_ELEMENT_NOT_FOUND`, zweites Löschen); `ProfileDetailPage.test › Prüfprofil nicht mehr vorhanden im Tab`; `QualityElementMatrix.test › 404 lädt die Matrix neu` | ✖ offen |
| AC1 | T1 (Frontend), T4 | `ProfileDetailPage.test › zeigt Tabs mit Zählern, Panel ohne Wiederholung, Tab-Wahl bleibt beim Neuladen`, `› Tastaturmuster der Tabs`; `QualityElementTypesSection.test` (unverändert grün); Rauchtest: „US-3.5 Tabs“ | ✖ offen |
| AC2, AC3 | T1, T1 (Frontend), T4 | `QualityElementServiceTest.buildsMatrixPerCategoryGermanSortedWithoutIds`; `QualityElementMatrix.test › Zeilen, Spalten, zugängliche Namen`, `› Leerzustände ohne Zuordnung, ohne Typen, ohne Kategorien`; Rauchtest: „US-3.5 Matrix“ | ✖ offen |
| AC4, AC5 | T1, T2, T1 (Frontend), T4 | `QualityElementServiceTest.setsAndRemovesSingleCell`; `QualityElementHttpSliceTest.setsAndRemovesCellsWithContracts` (201/204, Antwort ohne `id`); `QualityElementMatrix.test › Wartezustand mit Text, Marker, Assistenztext, Zähler, keine Erfolgsmeldung`, `› Abwählen ohne Dialog`; Rauchtest: „US-3.5 Qualitätsmerkmal setzen“, „US-3.5 Qualitätsmerkmal entfernen“, „US-3.5 persistiert nach Neuladen“ | ✖ offen |
| AC6 | T1, T2 | `QualityElementServiceTest.hasNoOwnFieldsAndReloadsStoredState`; `QualityElementHttpSliceTest` (Antwortform: Namen und Stempel, keine IDs) | ✖ offen |
| AC7, AC8 | T1, T2, T1 (Frontend) | `QualityElementServiceTest.rejectsDuplicateInsteadOfIdempotentReturn`; `QualityElementHttpSliceTest` (409 `QUALITY_ELEMENT_ALREADY_EXISTS`, 404 `QUALITY_ELEMENT_NOT_FOUND`); `QualityElementMatrix.test › Konflikt lädt neu mit Hinweis und Fokus auf dem Kästchen` | ✖ offen |
| AC9 | T1, T2, T3 | `QualityElementServiceTest.enforcesSchemaAndProfileContextBeforeWriting` (Rekorder-Fake: Rechte vor Suche, Kontextprüfung vor Schreiben); `QualityElementHttpSliceTest` (422 für fremde Zuordnung und fremden Typ, nichts angelegt, Antwort ohne Existenzhinweis); `QualityElementRepositoryIT.compositeKeysEnforceSchemaAndProfileContext` | ✖ offen |
| AC10 | T1 (Frontend) | `QualityElementMatrix.test › 422 UNKNOWN lädt die Matrix neu mit Hinweis` | ✖ offen |
| AC11, AC13 | T1 (Frontend), T4 | `QualityElementMatrix.test › Gruppen-Darstellung mit sichtbaren Labels und gleichen Inhalten`, `› Fokus nach Neuladen`, `› 0/1/viele Zellen, lange Namen`; Rauchtest: „US-3.5 Matrix bei 320 px“, „US-3.5 Tastatur Leertaste“ | ✖ offen |
| AC12 | T3 | `QualityElementRepositoryIT` (3 Methoden: `compositeKeysEnforceSchemaAndProfileContext`, `concurrentSameCellCreatesExactlyOneQualityElement`, `restrictBlocksAssignmentTypeAndProfileDeletionAndScopesReadsToClient`; Methode 3 ruft die ECHTEN E2-Adapter `JdbcCategoryTypeRepository.delete` und `JdbcCategoryRepository.deleteWithAssignments` bei vorhandenem Qualitätsmerkmal auf und erwartet `ReferenceRestrictedException` (echtes `23001`) mit unveränderten Zeilen, siehe `design.md` E9); `MigrationRulesTest`; `FlywayMigrationsIT` | ✖ offen |
| Rückfall bis US-3.6 | T1 (Frontend) | `DeleteEntityAction.test › 409 mit leeren Referenzen und total 0 zeigt den allgemeinen Rückfalltext statt „Betroffene Prüfobjekte (0)“` (Schlüssel `references.unknown.intro`/`.hint`: „Es bestehen noch Abhängigkeiten, zum Beispiel aus Prüfprofilen.“ / „Entfernen Sie zuerst die Qualitätsmerkmale in den Prüfprofilen.“) | ✖ offen |

## Annahmen und offene Fragen

- Entscheidung Auftraggeber (F-E3-7, F-E3-11): Matrix statt Drei-Schritt-Assistent; doppelt setzen ist ein Konflikt, kein stilles Gelingen.
- Entscheidung Architekt (`design.md` E9, am Code belegt): Zwischen US-3.5 und US-3.6 gibt es keinen 500: Zuordnung entfernen und Kategorie löschen liefern bei vorhandenem Qualitätsmerkmal 409 mit leerer Liste (`references: []`, `total: 0`, fail-closed, nichts gelöscht), Mandant löschen 409 `CLIENT_NOT_EMPTY` mit Zählern 0. Deshalb keine Minimal-Blockade in dieser Story, nur der IT-Beleg (Methode 3) und der zentrale Rückfalltext in `DeleteEntityAction`.
- Die Adressen stehen in `design.md` E4 (Wurzel `/api/clients/{client}/profiles`, Matrix `GET .../quality-elements`, setzen `POST`, entfernen `DELETE .../quality-elements/{category}/{checkElementType}/{qualityElementType}`); Arbeitsstände der Story weichen zugunsten des Designs.
- UX-Entscheidung (PO): Sofort-Speichern je Zelle mit Wartezustand und ohne Dialog beim Entfernen, weil das Qualitätsmerkmal keine eigenen Daten trägt und umkehrbar ist. Ab E4 blockieren Bewertungen das Entfernen (eigene Story dann; hier nicht vorweggenommen).
- Die Tab-Wahl bleibt über die Adresse erhalten (Annahme zur Beobachtbarkeit „Neuladen“); weicht der Architekt ab, ist das ein dokumentierter Konflikt mit dieser Story.
- Frage `@architect`: Zellidentität in der Schnittstelle ohne technische IDs (Namen von Kategorie, Prüfmerkmaltyp und Qualitätsmerkmaltyp in Pfad oder Körper); Fehlercodes `CATEGORY_TYPE_UNKNOWN` und `QUALITY_ELEMENT_TYPE_UNKNOWN` sind Arbeitsstand, abweichende Namen aus `design.md` gelten.
- Frage `@architect`: Lesemodell der Matrix (eine Anfrage je Prüfprofil) und Obergrenzen; ein Nachladen je Zelle ist nicht vorgesehen.
- Hinweis UX: Die Gruppen-Darstellung auf kleinen Bildschirmen zeigt dieselben Informationen; Abstand zwischen Überschrift und Folgeelement angemessen, keine negativen Ränder.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 und Fachrecherche |
| In Progress (**Beginn**) | | |
| Done (**Commit**) | | Zeit laut `git log`; Messung unten ausgefüllt |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | |
| Zeilen der Story-Datei | |
| Eigene AC | 13 |
| Standardkriterien (Kennungen unter „Gilt“) | 9 |
| Agentenübergaben | |
| Im Browser gefundene Mängel | |
