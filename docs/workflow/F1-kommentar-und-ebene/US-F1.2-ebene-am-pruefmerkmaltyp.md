# US-F1.2: Ebene am kategorisierten Prüfmerkmaltyp (Reihenfolge der Abfrage in der Prüfung)

> Kundenfeedback 2 (2026-12-23). Entscheidungen F1-0, F1-3, F1-6, F1-7 und Annahme A1 in [entscheidungen.md](entscheidungen.md) sind vom Auftraggeber getroffen und werden hier nicht neu aufgeworfen. **Ebene und Gewichtung sind zwei verschiedene Dinge** (F1-0): Die Ebene legt die Reihenfolge der Abfrage in der Prüfung fest, die Gewichtung die Bedeutung in der Auswertung. Beide werden nie vermischt und die Ebene heißt nie „Priorität“. Erste Story, die ein neues Feld an der Zuordnung einführt und die eingefrorene Version berührt; deshalb ausführlich. Technisches Design: [design-f1.2-f1.3.md](design-f1.2-f1.3.md) (Architekt, 2026-12-23); wo Design und frühere Fassung dieser Story kollidieren, gilt das Design (siehe „Anpassung nach Design“ am Ende).

- **Status:** Ready
- **Etappe:** F1 Kundenfeedback Kommentar und Ebene
- **Priorität:** Must – Kundenwunsch; die Abfragereihenfolge im Raum (Boden vor Waschbecken vor Decke) soll sich aus dem Schema ergeben, nicht aus dem Alphabet.
- **Abhängigkeiten:** US-2.23 (Zuordnung und Gewichtung), US-2.24 (Prüfmerkmale), US-4.1/4.2 (Freigabe, Änderungen erkennen), US-4.11 (Struktur der Prüfung), US-4.16 (Nächste offene Bewertung, Fortsetzen). **Nach US-F1.1** (gleiche Dateien; Migration **V26** folgt auf V25 aus US-F1.1, `MigrationRulesTest`-Liste).
- **Größe:** groß (Migration an zwei Tabellen, Wertobjekt und Validierung, Pflegeseite, neuer Vergleichsmechanismus der Freigabe, Reihenfolge in der Prüfung, Rauchtest). Schnitt laut Design: **B1** Persistenz, Wertobjekt, Pflege-Dienst und Vergleichsmechanismus der Freigabe (V26, `Level`, `ContentDigest`, `JdbcProfileReleaseRepository`, T3 Methoden 1 und 2), **B2** Wirkung in der Prüfung (Ebene in der Quelle der notwendigen Bewertungen, `ItemOrder`, `CheckEntryService.unit`, HTTP-Tests, T3 Methode 3), **F** Frontend Pflegeseite, **S** Rauchtest samt Datenbasis. Backend nacheinander in zwei Aufträgen, Frontend erst nach dem Vertrag per Slice-Test. Review Pflicht (Migration an zwei Tabellen, neuer Vergleichsmechanismus mit Mandantenfilter, getrennte Digest-Formate).
- **Parallelisierbar mit:** keine (gleiche Dateien wie US-F1.1 und US-F1.3: `CheckEntryService`, `ContentDigest`, `JdbcProfileReleaseRepository`, `CategoryTypesSection`, Sprachdateien, `MigrationRulesTest`). Reihenfolge der Etappe: US-F1.1 → **US-F1.2** → US-F1.3.

## Story

Als Manager möchte ich je Prüfmerkmaltyp einer Kategorie festlegen, auf welcher Ebene er in der Prüfung abgefragt wird, damit die Prüfer die Merkmale eines Raums in einer sinnvollen Reihenfolge durchgehen (zum Beispiel Fußboden vor Waschbecken vor Decke), ohne dass sich die Gewichtung in der Auswertung ändert.

## Scope

- IN: Neues Feld „Ebene“ (ganze Zahl 1 bis 10, immer vorhanden, Startwert 5) an der Zuordnung Kategorie und Prüfmerkmaltyp, gepflegt dort, wo die Gewichtung gepflegt wird (Kategorie-Detailseite, Anlegen und Ändern der Zuordnung), mit Hilfetext zur Abgrenzung; Validierung mit Feldfehlern; Anzeige in der Zuordnungsliste; Migration **V26** (Entwurf und eingefrorene Kopie, Standardwert 5 dauerhaft, Bereichsregel in der Datenhaltung, Bestand erhält 5); Ebene gehört zur Version (Inhaltsvergleich, „Änderungen erkennen“, Freigabe-Kopie); **neuer Vergleichsmechanismus:** der Vergleichsstand der aktuellen Version wird aus der eingefrorenen Kopie neu berechnet statt aus der bei der Freigabe gespeicherten Prüfsumme gelesen, Formatversionen von Schema- und Profil-Prüfsumme getrennt (keine Datenmigration der Prüfsummen, auch nicht in US-F1.3); Reihenfolge in der Prüfung (Struktur/Übersicht, Erfassungsnavigation, „Nächste offene Bewertung“, Fortsetzen): innerhalb eines Prüfobjekts Prüfmerkmale nach Ebene aufsteigend, bei gleicher Ebene wie bisher nach Name des Prüfmerkmaltyps; Texte de und en; Rauchtest-Abschnitt samt Datenbasis und Anpassung betroffener Altschritte.
- OUT: Ebene über mehrere Prüfobjekte hinweg (F1-3: Reihenfolge der Prüfobjekte bleibt wie heute); Ebene am Prüfmerkmal oder Prüfobjekt statt am kategorisierten Prüfmerkmaltyp; Änderung oder Ersatz der Gewichtung (bleibt unverändert, wird nicht zur Sortierung benutzt); Reihenfolge der Qualitätsmerkmale innerhalb eines Prüfmerkmals (bleibt Name); Vorschau der notwendigen Bewertungen im Prüfprofil (E3, bleibt alphabetisch) und Reihenfolge der Zuordnungsliste auf der Pflegeseite (bleibt nach Name; Pflege, nicht Prüfung); Ebene in der Check-Schnittstelle (die Reihenfolge entsteht im Server, das Frontend sortiert nicht neu); Schema kopieren und abgleichen (E6, noch nicht gebaut; siehe AC14); Auswertung (E5).

## Gilt

`S-AUTH` (Pflege nur durch den Manager des Mandanten, wie die Gewichtung; Mandantenroute: 404 `CLIENT_NOT_FOUND` ohne Recht; nur Dienst-Test „Recht vor Suche“ und Routenzeile), `S-CSRF` (zentral), `S-SITZUNGSABLAUF` (zentral), `S-DOPPELKLICK` (Speichern der Zuordnung), `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-NICHT-MEHR-VORHANDEN` (Zuordnung inzwischen entfernt: 404 `CATEGORY_TYPE_NOT_FOUND` mit Rückweg wie US-2.23). Konflikt bei gleichzeitiger Änderung: 409 `VERSION_CONFLICT` wie bei der Gewichtung.

## Eigene Akzeptanzkriterien (nur Abweichungen und Fachverhalten)

**Pflege (Manager)**

- **AC1 – Eigenes Feld beim Zuordnen:** Given die Kategorie-Detailseite, When eine Zuordnung angelegt wird, Then stehen „Gewichtung“ und „Ebene“ als zwei getrennte Felder mit je eigenem sichtbarem Label und eigenem Hilfetext im selben Formular (ein Speichern-Vorgang); „Ebene“ ist mit 5 vorbelegt (Zahlenfeld, keine Auswahlliste); eine Zuordnung ohne Änderung der Vorbelegung erhält Ebene 5.
- **AC2 – Hilfetext grenzt ab:** Given das Feld „Ebene“, Then steht **vor** dem Feld ein Hilfetext, der sagt: Ganze Zahl von 1 bis 10; legt fest, in welcher Reihenfolge die Prüfmerkmale in der Prüfung abgefragt werden (niedrige Ebene zuerst, bei gleicher Ebene nach Name); hat keinen Einfluss auf die Gewichtung. Der Hilfetext der Gewichtung bleibt fachlich unverändert (Bedeutung in der Auswertung). In keiner Sprachdatei steht „Priorität“ für Ebene oder Gewichtung, und „Gewichtung“ steht nie für die Reihenfolge.
- **AC3 – Validierung inline (geändert: beide Felder Pflicht im Ändern):** Given Ebene leer, außerhalb 1 bis 10, nicht ganzzahlig oder keine Zahl, When gespeichert wird, Then erscheint am Feld „Geben Sie eine Ebene an.“ bzw. „Die Ebene muss eine ganze Zahl von 1 bis 10 sein.“, der Fokus liegt auf dem ersten fehlerhaften Feld, Eingaben bleiben erhalten, nichts wird gespeichert; Backend: 422 `VALIDATION_FAILED` mit Feld `level` und Code `LEVEL_REQUIRED` bzw. `LEVEL_OUT_OF_RANGE` (Parameter `min` 1, `max` 10), im Frontend 1:1 übernommen (Codes spiegeln `IMPORTANCE_*`). **Vertrag:** Das **Ändern** (PUT, Pfad unverändert, keine neue Route) verlangt `importance` **und** `level` zusammen mit `version`; ein fehlendes oder `null`-Feld ergibt `LEVEL_REQUIRED` bzw. `IMPORTANCE_REQUIRED` (kein „fehlt = unverändert“). Das **Anlegen** (POST) nimmt `level` optional an; fehlt es, gilt 5 (so legt auch die Rauchtest-Datenbasis weiter an).
- **AC4 – Ändern (geändert: ein Aufruf, kein Versionssprung ohne Änderung):** Given eine Zuordnung mit Gewichtung 7 und Ebene 5, When Ebene auf 2 gespeichert wird, Then ist sie gespeichert, die Gewichtung bleibt 7, und die Zuordnungsliste zeigt „Gewichtung 7“ und „Ebene 2“ (je mit Bezugswort); wird nichts geändert (beide Werte gleich), entsteht kein Schreibvorgang und keine neue Versionsnummer des Datensatzes (Prüfung vor dem Versionsvergleich); bei gleichzeitigem Ändern desselben Datensatzes scheitert der zweite Speicherversuch mit 409 `VERSION_CONFLICT` ohne Wirkung; die Änderung von Gewichtung **oder** Ebene erhöht dieselbe Versionsnummer.
- **AC5 – Entfernen-Dialog:** Given der Dialog zum Entfernen einer Zuordnung, Then nennt er Gewichtung und Ebene als Folge des Verlusts (Fachsprache, keine IDs); Fokus und Escape wie US-2.25.
- **AC6 – Bestand:** Given Zuordnungen und eingefrorene Kopien vor der Änderung, Then haben alle die Ebene 5, die Gewichtungen sind unverändert, und Prüfungen zeigen ihre Prüfmerkmale in unveränderter Reihenfolge (alle auf gleicher Ebene, also nach Name wie bisher). Die Datenhaltung weist Ebenen außerhalb 1 bis 10 in Entwurf und Kopie selbst zurück.

**Wirkung in der Prüfung**

- **AC7 – Reihenfolge nach Ebene:** Given das Prüfobjekt „WC 2“ mit den Prüfmerkmalen Decke (Ebene 9), Waschbecken (Ebene 3), Fußboden (Ebene 1) und Spiegel (Ebene 3), When die Prüfung geöffnet wird, Then stehen sie in Struktur/Übersicht und in der Erfassungsnavigation („Weiter“, „Zurück“, „Nächste offene Bewertung“, Fortsetzen an der letzten Position, Liste der fehlenden Bewertungen in der Zusammenfassung) in der Reihenfolge Fußboden, Spiegel, Waschbecken, Decke; bei gleicher Ebene gilt die bisherige natürliche Namensordnung („Fenster 2“ vor „Fenster 10“); die Reihenfolge der Prüfobjekte ist unverändert.
- **AC8 – Gewichtung ohne Einfluss:** Given zwei Prüfmerkmaltypen mit gleicher Ebene und verschiedener Gewichtung, Then entscheidet der Name, nicht die Gewichtung; Given eine geänderte Gewichtung, Then ändert sich die Reihenfolge nicht; Given eine geänderte Ebene, Then ändert sich die Gewichtung nicht.
- **AC9 – Lokaler Stand bleibt gültig:** Given eine laufende Prüfung mit lokal gesicherten Eingaben und Fortschritt, Then bleiben sie gültig (sie sind an Prüfobjekt und Prüfmerkmal nach Namen gebunden, nicht an die Position); die Ebene verschiebt nur die Reihenfolge.

**Version (die Ebene ist Teil der Prüfvorgabe, F1-7)**

- **AC10 – Versionsrelevant (Beleg geändert):** Given ein freigegebenes Prüfprofil und eine danach im Entwurf geänderte Ebene, When „Änderungen erkennen“ angezeigt wird, Then meldet es Änderungen am Prüfschema, und erneutes Freigeben erzeugt eine neue Version; wird die Ebene vor der Freigabe auf den freigegebenen Wert zurückgesetzt, meldet es keine Änderungen (Inhaltsvergleich). Belegt wird das mit `ContentDigestTest` (T1) und dem Vergleichstest im echten Store (T3); ein Fake-Repository rechnet keine Prüfsummen und belegt es nicht.
- **AC11 – Laufende Prüfungen behalten ihre Reihenfolge:** Given eine offene Prüfung auf Version 1 und eine Version 2 mit anderer Ebene, Then zeigt die Prüfung auf Version 1 weiter die alte Reihenfolge, eine danach begonnene Prüfung auf Version 2 die neue; die Ebene stammt immer aus dem eingefrorenen Stand der Prüfung, nie aus dem Entwurf.
- **AC12 – Freigaben vor dem Update bleiben „unverändert“ (Mechanismus geändert):** Given bereits freigegebene Versionen, deren Entwurf seit der Freigabe nicht verändert wurde, When nach der Umstellung „Änderungen erkennen“ aufgerufen wird, Then meldet es **keine** Änderungen allein wegen der Umstellung (wie US-4.7 AC3) und erneutes Freigeben ist nicht möglich („nichts freizugeben“). Der Vergleichsstand wird dazu aus der eingefrorenen Kopie im aktuellen Format neu berechnet; der bei der Freigabe gespeicherte Schema-Wert wird für den Vergleich **nicht** mehr gelesen (er dient nur noch als Wiederverwendungsschlüssel der Schema-Version).
- **AC13 – Freigabe-Kopie:** Given eine Freigabe, Then enthält der eingefrorene Stand die Ebene jeder Zuordnung, und die Prüfung liest sie dort.
- **AC14 – Schema kopieren und abgleichen (Vorgabe für E6):** Given die später gebauten Funktionen „Schema kopieren“ und „Schema abgleichen (einseitig)“, Then übernehmen sie die Ebene wie die Gewichtung. Heute nicht prüfbar (Funktionen noch nicht gebaut, keine Route im Backend): als Aufgabe in den Schnitt von E6 aufnehmen.

**Nebenwirkungen des Designs (neu)**

- **AC15 – Fehlerzuordnung der Datenhaltung:** Given die Datenhaltung weist einen Wert zurück (`23514`), Then wird nach Regel unterschieden: ein abgelehnter Ebenenwert meldet Feld `level` mit `LEVEL_OUT_OF_RANGE`, ein abgelehnter Gewichtungswert weiter Feld `importance` mit `IMPORTANCE_OUT_OF_RANGE` (nicht pauschal „Gewichtung“); der Dienst validiert zuerst, die Zuordnung ist ein Netz für den Ausnahmefall.
- **AC16 – Prüfsummen des Profils bleiben gültig:** Given bereits gespeicherte Profil-Prüfsummen, Then bleiben sie von der Umstellung unberührt (Formatversionen von Schema-Teil und Profil-Teil getrennt; der Profil-Teil bleibt auf seiner Fassung für immer); ein Profil, dessen Qualitätsmerkmale sich nicht geändert haben, meldet nach dem Update keine Profiländerung.
- **AC17 – Freigabe nach dem Update gelingt:** Given ein Altstand aus der Zeit vor der Umstellung und eine echte Änderung am Entwurf, When erneut freigegeben wird, Then entsteht die neue Version ohne Fehler (auch wenn dabei höchstens eine inhaltsgleiche zusätzliche Schema-Version angelegt wird, weil die Formatversion im Hash alte und neue Prüfsummen unterscheidet); kein Konflikt wegen der Eindeutigkeit der Schema-Prüfsumme.

## Prüfung

> Testnamen laut Design (`design-f1.2-f1.3.md`, Abschnitt 4.1); Abweichungen meldet der Entwickler im Bericht. T3: **genau eine** Klasse `ProfileReleaseRepositoryIT` mit **drei** neuen Methoden (Altzustand im echten Store, Bereichsregel/Standardwert in der Datenhaltung, Lesen aus der Kopie). Der Test „Fake-Repository mit Fake-Prüfsumme“ (`ProfileReleaseServiceTest.changedLevelIsDetectedAndReleasable`, `ProfileReleaseHttpSliceTest.checkKeepsOrderOfItsReleaseAfterNewRelease` der früheren Fassung) **entfällt**: `FakeProfileReleaseRepository` bekommt Prüfsummen als Eingabe und belegt weder AC10 noch AC11. Gegenproben (höchstens zwei, vom Orchestrator per Wrapper; Suchtext je genau 1 Treffer): **G-a** Vergleich wieder aus dem gespeicherten Wert statt aus der Kopie (`findCurrentState`; rot an `schemaChanged` im Altzustandstest), **G-b** Ebene aus `ContentDigest` entfernen (`ContentDigestTest.levelChangesSchemaDigest`); Reserve: Sortierung nach Ebene entfernen (`CheckEntryServiceTest.itemsOrderedByLevelThenNaturalName`). Tag `server`: `CategoryTypeHttpSliceTest`, `CheckEntryHttpSliceTest`, je Auftrag höchstens zweimal; Tag `startup` nicht (keine Verdrahtung); `RouteInventoryTest` unverändert (keine neue Route). Browser-Rauchtest: Abschnitt `US-F1.2` in `f1-ebene.mjs` (anna pflegt: Anlegen mit 5 vorbelegt, Fehlerpfad Ebene 11 mit Fokus, 320 px; ben sieht die Reihenfolge); Datenbasis `dataset/f1.mjs` (Mandant, Kategorie, Prüfobjekt „WC“ mit drei Zuordnungen auf Ebene 1, 3, 9 bei gleicher Gewichtung, freigegebenes Profil, noch nicht begonnene Prüfung; je Schritt eigenes Objekt), `seed.mjs` nennt `level` nur für die neuen Zeilen, Abzug neu, `verify-dataset.mjs`, `check-prefixes.mjs`; Volllauf einmal je Welle durch den Orchestrator (Scope `full`/Seed-Fallback).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CategoryTypeServiceTest.changeLevelChecksPermissionBeforeLookup` (Rekorder); `CategoryTypeHttpSliceTest.levelRoutesRequireManagerAndCsrf` (Routenzeile) | ✖ offen |
| S-SITZUNGSABLAUF, S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `CategoryTypeHttpSliceTest.levelOfRemovedAssignmentReturns404`; `CategoryTypesSection.test › Zuordnung inzwischen entfernt zeigt Rückweg` | ✖ offen |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend), T4 | `CategoryTypesSection.test › Ebene speichern sendet höchstens eine Anfrage, 503 behält Eingaben, Fokus auf erstem Fehlerfeld`; Rauchtest „US-F1.2 Fehlerpfad: Ebene 11“ | ✖ offen |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test` (kein „Priorität“ für Ebene/Gewichtung, „Gewichtung“ nicht als Reihenfolge); axe in `registry-categories.test.tsx › Ebene in allen Zuständen`; Rauchtest „US-F1.2 320 px“ | ✖ offen |
| AC1, AC2 | T1 (Frontend), T4 | `CategoryTypesSection.test › Ebene ist eigenes Feld mit Vorbelegung 5 und Hilfetext vor dem Feld`; Rauchtest „US-F1.2 Zuordnung mit Ebene anlegen“ | ✖ offen |
| AC3 | T1, T2, T1 (Frontend) | `LevelTest.acceptsOneToTenOnly` (inkl. NaN, Dezimal, Text, null); `CategoryTypeServiceTest.changeRequiresLevelAndImportance`, `.createWithoutLevelGivesFive`; `CategoryTypeHttpSliceTest.levelValidationUsesRealFieldErrorForm`; `CategoryTypesSection.test › Ebene-Fehler inline` | ✖ offen |
| AC4, AC5 | T1, T2, T1 (Frontend) | `CategoryTypeServiceTest.changesLevelKeepsImportanceAndSkipsNoOp`; `CategoryTypeHttpSliceTest.levelChangeConflictOnStaleVersion`; `CategoryTypesSection.test › Liste und Entfernen-Dialog nennen Ebene und Gewichtung` | ✖ offen |
| AC6 | T1, T3 | `MigrationRulesTest` (Dateiliste V26, Regel: beide Tabellen, Standardwert 5, Bereichsregel mit Constraint-Namen); `ProfileReleaseRepositoryIT.levelColumnDefaultsToFiveAndRejectsOutOfRangeInDraftAndCopy` | ✖ offen |
| AC7, AC8, AC9 | T1, T2, T4 | `ItemOrderTest`; `CheckEntryServiceTest.itemsOrderedByLevelThenNaturalName`, `.unitOrderUnchanged`, `.importanceDoesNotAffectOrder`; `CheckEntryHttpSliceTest.structureListsItemsByLevel`; Rauchtest „US-F1.2 Reihenfolge in der Prüfung“ | ✖ offen |
| AC10 | T1, T3 | `ContentDigestTest.levelChangesSchemaDigest`, `.revertedLevelYieldsSameDigest`; `ProfileReleaseRepositoryIT.releaseCopiesLevelAndLegacyStoredDigestDoesNotCauseChange` (Änderung erkannt, neue Version, Zurücksetzen = keine Änderung) | ✖ offen |
| AC11, AC13 | T2, T3 | `CheckEntryHttpSliceTest.twoChecksOnDifferentReleasesKeepTheirOwnOrder`; `ProfileReleaseRepositoryIT.checkSourceReadsFrozenLevelNotDraftLevel` | ✖ offen |
| AC12 | T3 | `ProfileReleaseRepositoryIT.releaseCopiesLevelAndLegacyStoredDigestDoesNotCauseChange` (Altzustand: gespeicherte Schema-Prüfsumme auf einen fremden Wert gesetzt, `schemaChanged=false`, Freigabe wirft „nichts freizugeben“) | ✖ offen |
| AC14 | – | n. p.: Funktionen noch nicht gebaut; Aufgabe für den Schnitt von E6 | n. p. |
| AC15 | T1 | `JdbcCategoryTypeRepositoryTest.levelConstraintViolationIsMappedToLevelNotImportance` (statische Abbildungsfunktion nach Constraint-Namen `ck_cct_importance`/`ck_cct_level`) | ✖ offen |
| AC16 | T1 | `ContentDigestTest.profileDigestOfFixedContentIsByteIdenticalToHead` (fester Hex-Wert aus HEAD), `.schemaAndProfileFormatVersionsAreSeparate` | ✖ offen |
| AC17 | T3 | `ProfileReleaseRepositoryIT.releaseCopiesLevelAndLegacyStoredDigestDoesNotCauseChange` (Teil: Freigabe nach Änderung erzeugt Version 2 mit neuer Schema-Version ohne Konflikt) | ✖ offen |

## Annahmen und offene Fragen

- **Entschieden vom Architekten (Design, 2026-12-23), vormals offen:**
  - **Prüfsummen der Bestandsfreigaben:** keine Datenmigration; der Vergleichsstand wird aus der eingefrorenen Kopie neu berechnet (`readFrozenSchemaContent`, fünf mandantengefilterte SELECTs, Verweise über die Herkunftskennung übersetzt). `ContentDigest` führt `SCHEMA_FORMAT` („v2“ mit Ebene) und `PROFILE_FORMAT` („v1“, unverändert) getrennt. US-F1.3 ändert den Schema-Teil erneut (nur im Digest, kein neuer Mechanismus).
  - **Pflegevertrag:** ein gemeinsames PUT auf den bestehenden Pfad mit `importance`, `level`, `version` (beide Pflicht); POST mit optionalem `level` (fehlt = 5). Die Dienst- und Controllermethoden `changeImportance` heißen künftig `change`.
  - **T3-Klasse:** `ProfileReleaseRepositoryIT` mit drei Methoden; kein Test über `FlywayMigrationsIT` (die Migration wird durch Standardwert und Bereichsregel direkt per SQL belegt).
- Ebene als Wertobjekt `Level` analog `Importance` (Spalte an `categorized_check_element_type` und `release_categorized_check_element_type`, `level smallint NOT NULL DEFAULT 5`, Constraints `ck_cct_level`/`ck_release_cct_level`, Standardwert bleibt dauerhaft); API-Name `level`.
- Reihenfolge entsteht ausschließlich in `CheckEntryService.unit` (Ebene aus der Quelle der notwendigen Bewertungen, dann `NaturalNameOrder`; Funktion `ItemOrder`); Prüfobjekt-Reihenfolge, Vorschau (E3) und Pflegeliste bleiben unverändert; das Frontend sortiert Prüfmerkmale nicht.
- **Bestehende Rauchtest-Abschnitte (Textsuche nach Umsetzung, Pflicht):** Zuordnungsformular mit Gewichtungsfeld in `e2-kategorien-typen.mjs`, `e2-detail.mjs`, `e2-demo.mjs`, `e2-schema-loeschen.mjs`, `e3-reise-erstanlage.mjs`, `e3-reise-lesen.mjs`, `e3-reise-abnahme.mjs`, `e3-profilsperre.mjs`; Reihenfolge/Navigation in `e4-pruefung.mjs` (Schritt „Prüfungsübersicht zeigt natürliche Reihenfolge“), `e4-zeilenbewertung.mjs`, `e4-erfassung-layout.mjs`, `e4-auto-senden.mjs`, `e4-abschluss.mjs`; Änderungserkennung in `e4-versionierung.mjs`. Der Auftrag nennt die Treffer der echten Suche, nicht diese Liste.
- **Reihenfolge und Konflikte:** Nach US-F1.1 (V25), vor US-F1.3 (gemeinsamer Vergleichsmechanismus, V27). Nicht parallel auf `CheckEntryService`, `ContentDigest`, `JdbcProfileReleaseRepository`, `CategoryTypesSection`, `de.json`/`en.json`, `MigrationRulesTest`.
- Orchestrator: Glossar in `strategy.md` um „Ebene“ (`level`) ergänzen: „Reihenfolge, in der ein kategorisierter Prüfmerkmaltyp innerhalb eines Prüfobjekts in der Prüfung abgefragt wird (ganze Zahl 1 bis 10, niedrige zuerst; gehört zur Version); nicht die Gewichtung“; Eintrag „Kategorisierter Prüfmerkmaltyp“ um „mit Gewichtung und Ebene“ ergänzen.
- UX: Beide Felder gehören zu einer gemeinsamen Aufgabe (Zuordnung pflegen, ein Submit); Zahlenfeld mit Hilfetext statt Auswahlliste; Fokus auf erstes fehlerhaftes Feld in Formularreihenfolge (Typ, Gewichtung, Ebene).

## Anpassung nach Design (2026-12-23)

Quelle: [design-f1.2-f1.3.md](design-f1.2-f1.3.md), Abschnitte 0, 1, 2, 4 und 6 (SA-4 bis SA-6); bei Kollision gilt das Design.

- **Geändert:** AC3 und AC4 (PUT verlangt beide Felder, POST `level` optional, Versionslogik), AC10 (Belegweg T1/T3 statt Fake), AC12 (Mechanismus: Neuberechnung aus der Kopie statt Lesen der gespeicherten Prüfsumme), AC6 (Datenhaltung weist Bereich zurück). AC1, AC2, AC5, AC7 bis AC9, AC11, AC13, AC14 inhaltlich unverändert (AC11/AC13 nur Testnamen).
- **Neu:** AC15 (Fehlerzuordnung nach Constraint-Namen), AC16 (Profil-Prüfsummen bleiben gültig, getrennte Formatversionen), AC17 (Freigabe nach dem Update gelingt).
- **Scope, Prüfung, Annahmen:** Migration V26 (Standardwert dauerhaft); T3-Klasse `ProfileReleaseRepositoryIT` mit drei Methoden statt der Platzhalter `<IT-Klasse>`; Fake-basierte Tests der früheren Fassung gestrichen (SA-5); Neuberechnung aus der Kopie beschlossen (SA-6); Pakete B1/B2/F/S; Rauchtest-Datenbasis `f1.mjs`; Frage nach Prüfsummen, Vertrag und T3-Klasse als entschieden markiert.
- Keine Entscheidung des Auftraggebers (F1-0, F1-3, F1-6, F1-7, A1) geändert.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-23 01:20 | Aus Entscheidungen F1-0, F1-3, F1-6, F1-7, A1 |
| Ready | 2026-12-23 09:35 | Nach Design (Architekt): V26, Neuberechnung aus der Kopie, AC15 bis AC17 |
| In Progress (**Beginn**) | | |
| Done (**Commit**) | | Zeit laut `git log`; Messung unten ausgefüllt |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl, je ein Stichwort; „0“ ausdrücklich nennen) | |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf; aus Zeitstempeln der Ausgabedateien, nie geschätzt) | |
| Laufzahlen: Rauchtest-Teilläufe (Zahl aus den Logdateien, nicht aus dem Bericht), Volllauf (Welle statt Story) | |
