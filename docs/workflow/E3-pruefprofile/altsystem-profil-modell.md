# Altsystem-Recherche zu Prüfprofilen und Qualitätsmerkmalen (E3)

Status: Recherche und Vorschläge, nicht entschieden. Stand 2026-12-08. Ergänzt `docs/workflow/E2-mandanten-schema/altsystem-schema-modell.md` (dort Abschnitte 1.5, 2.4, 3.4, 5 zu E3). Nur gelesen: Altsystem `C:\Daten\Ablage\checkit` (Bare-Repo).

## 0. Lesehinweise und Quellen

Zwei Branches wurden gelesen. Der **Fachkern** (Modell, DAO, SQL, Tests) ist auf `develop` (`ad4cb30`) und `master` (`2fd2d9a`) fachlich gleich (Diff in `CheckProfileImpl`, `MissingRatingsCollector`, `init.sql` nur Umbenennungen). Die **Oberfläche** (`checkit-web-vaadin`, `checkit-web` Struts/JSP) und die REST-Schicht (`checkit-rs-provider`) fehlen auf `develop` und liegen nur auf `master`. Pfadkürzel (relativ zum Repo-Wurzelverzeichnis):

| Kürzel | Pfad |
|---|---|
| `MI`, `MA`, `DI`, `RP`, `SQL` | wie in E2 (`checkit-business-model-impl/.../model/impl/` usw.), Stand `develop` |
| `TST` | `checkit-business-test/src/test/java/de/oopexpert/checkit/test/TestCheckItSystem.java` (`master`) |
| `VA` | `checkit-web-vaadin/src/main/java/de/oopexpert/checkit/ui/component/verwaltung/` (`master`) |
| `ST` | `checkit-web/src/main/java/de/oopexpert/checkit/struts/` (`master`), JSP unter `checkit-web/src/main/webapp/jsp/` |
| `RS` | `checkit-rs-provider/src/main/java/de/oopexpert/checkit/rs/Provider.java` (`master`) |

Belege: `Datei:Zeile`. Code-Bezeichner nach Glossar (`strategy.md`, Abschnitt 11); Altname in Klammern. **Ungeprüft** ist gekennzeichnet; Abschnitt 6 sammelt alles.

## 1. Fachmodell des Altsystems

### 1.1 Struktur und Kardinalitäten

```
Client (1) ── CheckProfile (n) ── n:1 ── CheckSchema (Pflicht)
                 ├─ QualityElementType (n)        Namen je Profil, nur ein Name
                 └─ QualityElement (n) ── n:1 ── QualityElementType      (dasselbe Profil)
                                       ── n:1 ── CategorizedCheckElementType   (Zuordnung Kategorie × Prüfmerkmaltyp)
                                       ── n:1 ── Category          (redundant, folgt aus der Zuordnung)
Check (E4) ── n:1 ── CheckProfile;  Rating (E4) ── n:1 ── QualityElement
```

| Beziehung | Befund | Beleg |
|---|---|---|
| Profil → Mandant | n:1, Pflicht (`prf_mdt_id not null`) | `SQL:74-87`, `DI:impl/entity/JpaCheckProfile:35-37` |
| Profil → Schema | n:1, Pflicht, **bei Anlage gewählt, danach unveränderlich** (`ProposalUpdateCheckProfile` hat nur `name`; kein Setter im Modell) | `SQL:82,86`, `MA:create/ProposalCreateCheckProfile:20-33`, `MA:update/ProposalUpdateCheckProfile:15-26`, `DI:jpa/DaoJPAClient:68-75` |
| QM-Typ → Profil | n:1, Pflicht; **Typen gehören einem Profil**, nicht dem Schema oder Mandanten | `SQL:90-96`, `DI:impl/entity/JpaQualityElementType:29-31` |
| Qualitätsmerkmal → Profil, QM-Typ, Zuordnung, Kategorie | je n:1, alle `not null` | `SQL:141-155`, `DI:impl/entity/JpaQualityElement:26-43` |
| Qualitätsmerkmal → Zuordnung | Ein Qualitätsmerkmal meint **"Prüfmerkmaltyp X in Kategorie K, bewertet unter QM-Typ Q"**. Die Kategorie (`qmk_kat_id`) ist redundant zur Zuordnung (`qmk_kpm_id`), wird aber mitgespeichert und in der Oberfläche zum Filtern genutzt | `DI:jpa/DaoJPACheckProfile:41-54`, `ST:QualitaetsmerkmaleEditAction:424-439` |

**Wichtige Einordnung:** Ein QM-Typ ist eine Bewertungsrichtung (Beispiele der Tests: "krümelfrei", `TST:549`), ein Qualitätsmerkmal die Verbindung "Teppichboden × krümelfrei" in einer Kategorie. Die Vaadin-Liste zeigt es als Text "Prüfmerkmaltyp-Name + QM-Typ-Name" (`VA:qualitaetsmerkmale/QMerkmalverwaltungPanel:53-56`).

### 1.2 Felder und Pflicht

| Entität | Fachliche Felder | Pflicht / Constraint | Beleg |
|---|---|---|---|
| CheckProfile | `name` | in der DB `not null`, sonst keine Prüfung (kein Unique-Index) | `SQL:76`, `MI:CheckProfileImpl:29-41` |
| QualityElementType | `name` | DB **nullable**, kein Unique-Index | `SQL:92` |
| QualityElement | keine eigenen Felder (nur Verweise) | `qmk_critical bigint` nullable, **im Java-Code nirgends gelesen oder gesetzt** (Suche über das Repo ohne Treffer); in der Oberfläche steht ein Rest "Kritischer Wert" ohne Speicherung (`ST:QualitaetsmerkmaleEdit:43,58`, `ST:QualitaetsmerkmaleEditAction:335-361`) | `SQL:150` |

Alle Entitäten erben `version`, `created_date`, `mod_date` (E2, 1.2); "wer" wird nicht gespeichert.

### 1.3 Validierung

| Objekt | Prüfung | Beleg |
|---|---|---|
| Profil anlegen | **keine** (leere Methode mit TODO); die Struts-Oberfläche weist nur den leeren Namen ab | `MA:create/ProposalCreateCheckProfile:36-40`, `ST:PruefprofileEditAction:62-80` |
| Profil umbenennen | Name max **30**, min **0** (Bedeutung von `CheckMinLength(0)` ungeprüft, E2 1.3) | `MA:update/ProposalUpdateCheckProfile:28-59` |
| QM-Typ anlegen | **keine**; Struts weist nur den leeren Namen ab | `MA:create/ProposalCreateQMerkmaltyp:28-31`, `ST:QMerkmaltypenEditAction:56-71` |
| Qualitätsmerkmal anlegen | **keine** Kontextprüfung: Es wird nicht geprüft, dass Kategorie und Zuordnung im Schema des Profils liegen, dass der QM-Typ zum Profil gehört, oder dass die Zuordnung zur Kategorie passt | `MA:create/ProposalCreateQualitaetsmerkmal:34-36`, `MI:CheckProfileImpl:46-59`, Folgen siehe 3.4 |

### 1.4 Eindeutigkeit

| Objekt | Eindeutig je | Verhalten | Beleg |
|---|---|---|---|
| Profil | **Mandant** (nicht je Schema) | `CheckProfileAlreadyExistsException`; Prüfkontext ist der Mandant (`contextFieldName = "parent"`) | `MI:ClientImpl:106-122`, `DI:jpa/DaoJPAClient:102-110` |
| QM-Typ | **Profil** | `QualityElementTypeAlreadyExistsException` | `MI:CheckProfileImpl:90-107`, `DI:jpa/DaoJPACheckProfile:59-67` |
| Qualitätsmerkmal | (Profil, Kategorie, QM-Typ, Zuordnung) | **idempotent**: Existiert die Kombination, wird das vorhandene Objekt zurückgegeben (kein Fehler); nur Anwendungsprüfung, kein Unique-Index | `MI:CheckProfileImpl:52-58`, `DI:jpa/DaoJPACheckProfile:153-195` |

Wie in E2 (1.4): exakter `equal` auf den Namen, Prüfung `size() == 1` (`DI:jpa/AbstractDaoJPA:62-89`), kein Unique-Index in der DB. Beim **Umbenennen** kollidiert der Datensatz mit sich selbst, wenn der Name unverändert bleibt (`MI:ClientImpl:543-554`, Prüfung ohne Ausschluss des eigenen Datensatzes, Zeile 549).

### 1.5 Entstehung der Qualitätsmerkmaltypen

Qualitätsmerkmaltypen sind **frei benannte Freitexte je Profil**, vom Manager einzeln angelegt (`CheckProfile.anlegenQMerkmaltyp`, `MA:CheckProfile:29`); es gibt keine feste Liste, keine Vorlagen und keine Verwendung über Profile hinweg (derselbe Name muss in jedem Profil neu angelegt werden; `TST:549`, `TST:574`, `IsolatedTestCheckItSystem:119` legen sie je Profil an). Beim Löschen eines Profils werden sie mitgelöscht (1.6).

### 1.6 Löschregeln

| Löschen von | Regel | Beleg |
|---|---|---|
| Qualitätsmerkmal | **blockiert** nur durch Bewertungen (E4); sonst frei. Methode heißt "Rekursiv", löscht aber nur das Objekt | `MI:CheckProfileImpl:153-175`, `DI:jpa/DaoJPACheckProfile:121-149` |
| QM-Typ | **blockiert**, solange ein Qualitätsmerkmal darauf zeigt (Fehler mit der Liste der Qualitätsmerkmale) | `MI:CheckProfileImpl:118-139` |
| Profil | **kaskadierend** (erst alle Qualitätsmerkmale, dann alle QM-Typen, dann das Profil), **blockiert nur durch Prüfungen** (E4). Die Kaskade ist nicht atomar im Code sichtbar (**Transaktionsgrenze ungeprüft**) | `MI:ClientImpl:279-317`, `DI:jpa/DaoJPAClient:147-160`, `TST:1555-1611` |
| Schema | **blockiert** durch Profile (Liste der Profile) | `MI:ClientImpl:353-381` |
| Zuordnung (Typ aus Kategorie entfernen) | **blockiert** durch Prüfmerkmale **und Qualitätsmerkmale** | E2 1.5 (`MI:CategoryImpl:101-118`) |
| Kategorie | blockiert durch Prüfobjekte; ihre Zuordnungen werden mitgelöscht, sofern nicht durch Qualitätsmerkmale blockiert | E2 1.5 (`MI:CheckSchemaImpl:162-187`) |
| Mandant | kaskadierend inklusive Profile (E2 1.5) | `MI:CheckItSystemImpl:105-122` |

Der Test `loeschePruefprofilRekursivReferenzenVorhanden` belegt die Blockade durch eine Prüfung, mit genau einem Verweis (`TST:1582-1611`; der Test besteht auch, wenn gar keine Ausnahme fliegt, weil `fail()` fehlt).

## 2. Bedienung im Altsystem

**Vaadin** (`master`): Je Mandant ein Menübaum mit Einträgen "Prüfprofilverwaltung" und je Profil (Dateinamen `checkit-web-vaadin/.../menu/element/MenuElementPruefprofil*.java`; Aufbau des Baums ungeprüft) und eigene Verwaltungsseiten für Qualitätsmerkmaltypen und Qualitätsmerkmale. Profil anlegen: Dialog mit **Name und Schema-Auswahl** (Pflicht, sonst "nicht ausgewählt", `VA:pruefprofile/PruefprofilCreatePanel:48-59,88-103`). Die Tabelle zeigt nur den Namen (`VA:pruefprofile/PruefprofilverwaltungPanel:41-60`). **Umbenennen ist leer** (`VA:pruefprofile/PruefprofilVerwaltungModel:20-24`, TODO); die Qualitätsmerkmaltyp-Seite hat kein Löschmodell (`VA:qmerkmaltypen/QMerkmaltypenVerwaltungModel:26-30` liefert `null`).

**Qualitätsmerkmale wählen** ist ein **Drei-Schritt-Assistent**, in beiden Oberflächen gleich: (1) **eine Kategorie** wählen, (2) **mehrere Prüfmerkmaltypen** der Kategorie (Mehrfachauswahl), (3) **mehrere QM-Typen** des Profils; beim Speichern entsteht das **Kreuzprodukt** (Prüfmerkmaltypen × QM-Typen) für diese eine Kategorie (`VA:qualitaetsmerkmale/QualitaetsmerkmalCreatePanel:206-260`, `VA:.../QualitaetsmerkmalCreateModel:99-228`, Struts `ST:QualitaetsmerkmaleEditAction:95-151`). Bereits vorhandene Kombinationen werden still übergangen (1.4). Es gibt **keine Matrix-Ansicht**; die Liste der vorhandenen Qualitätsmerkmale steht daneben und wird nach der gewählten Kategorie gefiltert (`ST:QualitaetsmerkmaleEditAction:424-439`). Die Matrix gibt es nur als **Excel-Erfassungsblatt** (E2 2.3: Zeilen Prüfmerkmaltypen, Spalten QM-Typen, `RP:QMerkmalReport`).

**Struts/JSP** (`master`): Eine Seite "Prüfprofile" (`pruefprofileEdit.jsp`): links die Liste der Profile als "**Schema - Profilname**" (`:81-88`), Löschen-Schaltfläche (`:92-97`), rechts Schema-Auswahl, darunter die Schaltflächen **Qualitätsmerkmaltypen**, **Qualitätsmerkmale**, **Prüfer**; unten Name-Eingabe mit Hinzufügen (`ST:PruefprofileEditAction:54-87,156-200`). Reihenfolge der Schritte: Schema wählen → Profil benennen und anlegen → Qualitätsmerkmaltypen anlegen → Qualitätsmerkmale wählen (Assistent) → Prüfer zuordnen. Eine **Vorschau der notwendigen Bewertungen** gibt es in **keiner** Oberfläche; `getNotwendigeBewertungen()` wird nur von der REST-Schicht für die Android-App benutzt (`RS:65-135`).

**Prüfer je Profil:** Das Altsystem vergibt die Rolle "Prüfer" **auf dem Profil** (gesichertes Objekt `CheckProfile`): `ST:PruefermengeEditAction:42-45,70-74`. Im Neuaufbau gilt seit E2 "Prüfer je Mandant" (Auftraggeberentscheidung); Frage F-E3-9.

## 3. Berechnung der notwendigen Bewertungen (Vorschau)

### 3.1 Vorschrift

`MissingRatingsCollector(CheckProfile)` (`MA:help/MissingRatingsCollector:40-58,105-132`) mit dem Profil allein (ohne Prüfung):

```
für jedes Prüfobjekt u des Schemas des Profils:                          (:107)
  für jede Zuordnung z der KATEGORIE von u:                              (:109)
    für jedes Qualitätsmerkmal q des Profils mit q.Zuordnung == z:       (:122-124)
       → notwendige Bewertung (u, z.Prüfmerkmaltyp, q)                   (:126)
```

Eigenschaften: (1) **Prüfmerkmale** (`CheckElement`) und Gewichtung gehen **nicht** ein; allein Kategorie des Prüfobjekts × Qualitätsmerkmale des Profils. (2) Mit Prüfung (E4) werden vorhandene Bewertungen abgezogen (`:61-80`), im Altsystem **nur nach (Typ, Qualitätsmerkmal)**, nicht nach Prüfobjekt (`:71`; E2 2.4: Altlast, Neuaufbau nutzt den vollen Schlüssel). (3) `MissingRating.hashCode` bildet das **Produkt** der drei Ids (`MA:help/MissingRating:64-74`): Kollisionen möglich (2·3 = 1·6); nicht übernehmen. (4) Das **Mehrfach-Vorkommen** je Typ (zwei Qualitätsmerkmale zu einer Zuordnung) ergibt zwei Zeilen. (5) Die REST-Schicht reicht je Zeile **Prüfobjekt, Prüfmerkmaltyp (mit Einheit), Qualitätsmerkmal und den Maximalwert des Prüfmerkmals** (falls vorhanden) an die App (`RS:105-135`); dort ist `maxValue` also tatsächlich eine Vorbelegung (ergänzt E2 F1).

### 3.2 Beispiel (konstruiert, Regel aus 3.1)

Schema: Kategorie "Sanitär" mit Zuordnungen Sauberkeit (Gew. 5), Geruch (3); Kategorie "Flur" mit Sauberkeit (5). Prüfobjekte: "WC 1", "WC 2" (Sanitär), "Flur EG" (Flur). Profil "Standard": QM-Typen "sichtbar sauber", "geruchsfrei"; Qualitätsmerkmale (Sanitär/Sauberkeit/sichtbar sauber), (Sanitär/Geruch/geruchsfrei), (Flur/Sauberkeit/sichtbar sauber).

| Prüfobjekt | Prüfmerkmaltyp | QM-Typ |
|---|---|---|
| WC 1 | Sauberkeit | sichtbar sauber |
| WC 1 | Geruch | geruchsfrei |
| WC 2 | Sauberkeit | sichtbar sauber |
| WC 2 | Geruch | geruchsfrei |
| Flur EG | Sauberkeit | sichtbar sauber |

Ergebnis: **5** notwendige Bewertungen. Weiteres Prüfobjekt "WC 3" (Sanitär) → sofort **7**. Neue Zuordnung "Fenster" in Sanitär ohne Qualitätsmerkmal → unverändert 7 (Qualitätsmerkmale sind explizit). Qualitätsmerkmal (Sanitär/Fenster/geruchsfrei) → **10**.

### 3.3 Änderungen am Schema nach Profilanlage

Es wird nichts gespeichert; die Vorschau wird bei jedem Aufruf aus dem aktuellen Stand berechnet (`MA:help/MissingRatingsCollector:107-122`). Daraus folgt:

| Änderung im Schema | Wirkung auf bestehende Profile | Beleg |
|---|---|---|
| Neues Prüfobjekt in einer Kategorie | erscheint **sofort** für alle Profile mit Qualitätsmerkmalen in dieser Kategorie | `:107-109` |
| Prüfobjekt löschen | verschwindet; Prüfungen mit Bewertungen dazu: Verhalten ungeprüft (E2 1.5) | – |
| Neue Zuordnung Typ–Kategorie | **ohne Wirkung**, bis ein Qualitätsmerkmal darauf gesetzt wird (kein Automatismus) | `:122-124` |
| Zuordnung entfernen | **blockiert**, solange ein Qualitätsmerkmal darauf zeigt | E2 1.5 |
| Gewichtung/Maximalwert/Einheit ändern | keine Wirkung auf die Menge; Maximalwert/Einheit wirken nur auf die Anzeige | `:126` |
| Kategorie des Prüfobjekts ändern | im Altsystem nicht möglich (E2 1.1) | – |

### 3.4 Qualitätsmerkmal ohne Kontextprüfung (Fehlerbild)

Weil beim Anlegen nichts geprüft wird (1.3), kann ein Qualitätsmerkmal mit Kategorie/Zuordnung aus einem **anderen Schema** an ein Profil gehängt werden. Der Test `anlegenBewertungWrongContextSchema` zeigt es: Das Qualitätsmerkmal wird angelegt, erst die Bewertung scheitert mit `WrongContextException` (`IsolatedTestCheckItSystem:105-135`, Bewertungsprüfung `master:CheckImpl:43-45,60-85`). Die Vorschau würde so ein Merkmal still nie auflösen (keine Prüfobjekte im Schema des Profils).

## 4. Altlast und Fehler (nicht übernehmen)

| Nr. | Befund | Neuaufbau |
|---|---|---|
| L1 | Qualitätsmerkmal ohne Kontextprüfung (3.4) | Datenbank erzwingt gleiches Schema und gleiches Profil (zusammengesetzte Fremdschlüssel), Anwendung prüft vorab |
| L2 | Profilname-Prüfung kollidiert beim Umbenennen mit sich selbst (1.4); `size()==1` | Prüfung ohne den eigenen Datensatz, Unique-Index |
| L3 | Keine Namensvalidierung (1.3); Mandant/Schema 30, sonst 0 Zeichen | einheitliche Regel wie E2 (1 bis 100, getrimmt) |
| L4 | `qmk_critical` und "Kritischer Wert" ohne Funktion | nicht übernehmen (F-E3-10) |
| L5 | Redundantes `qmk_kat_id` | nur die Zuordnung speichern, Kategorie per Join |
| L6 | Produkt-`hashCode` der `MissingRating`; Abziehen ohne Prüfobjekt | vollständiger Schlüssel (Prüfobjekt, Typ, Qualitätsmerkmal) |
| L7 | Idempotentes Anlegen eines vorhandenen Qualitätsmerkmals ohne Rückmeldung | ausdrücklicher Konflikt `QUALITY_ELEMENT_ALREADY_EXISTS` (F-E3-11) |
| L8 | Profil-Kaskade mit unklarer Transaktion; Löschtest ohne `fail()` | eine Transaktion, Anweisungen einzeln gegengeprüft |
| L9 | Umbenennen des Profils: API vorhanden, Oberfläche leer; QM-Typ nicht umbenennbar | beides anbieten (F-E3-12) |
| L10 | Drei-Schritt-Assistent mit Sitzungszustand (State-Pattern, TODOs) | zustandslose Matrix (F-E3-7) |
| L11 | Profil kann in der Liste nur als "Schema - Name" gefunden werden; unsortierte Listen | alphabetisch nach Name (E2-Regel) |

## 5. Vorschläge und Fragen

### 5.1 Vorschläge (Standard, wenn der Auftraggeber nicht widerspricht)

1. Profil, QM-Typ und Qualitätsmerkmal als eigene Tabellen mit Mandantenbindung über `check_schema.client_id` (Entwurf: `design.md`).
2. Qualitätsmerkmal = (Profil, QM-Typ, Zuordnung); keine eigenen Felder.
3. Vorschau wird bei jedem Aufruf berechnet (reine Funktion, nie gespeichert), Reihenfolge alphabetisch.
4. Löschen: Profil kaskadierend mit Bestätigung; QM-Typ, Zuordnung, Kategorie und Mandant **blockiert** durch Qualitätsmerkmale bzw. Profile, mit Nennung der Gegenstände.

### 5.2 Fragen an den Auftraggeber (mit Empfehlung)

**F-E3-1: QM-Typen je Profil (Altsystem, Glossar) oder je Schema/Mandant geteilt?**
Empfehlung: **je Profil.** Auswirkung: gleiche Namen werden je Profil neu angelegt (Aufwand bei vielen Profilen). Komfort "Typen aus anderem Profil übernehmen" später (Backlog); ein Wechsel auf "je Schema" würde die Tabelle `quality_element_type` und das Löschverhalten ändern.

**F-E3-2: Profilname eindeutig je Mandant (Altsystem) oder je Schema?**
Empfehlung: **je Schema** (`check_schema_id, name_key`); in E3/E2 ist das identisch mit "je Mandant", weil es genau ein Schema je Mandant gibt. Auswirkung: E6 (mehrere Schemata) muss entscheiden, ob die Eindeutigkeit auf Mandant gehoben wird (dann zusätzliche Spalte `client_id`).

**F-E3-3: Schemaauswahl beim Anlegen des Profils?**
Empfehlung: **entfällt in E3.** Ein Schema je Mandant (E2); das Profil gehört automatisch zu diesem Schema und ist darauf unveränderlich (wie Altsystem). Die Demo "Profil zu Schema anlegen" zeigt das Schema als Hinweis ("Prüfschema von Klinik Nord"). Auswirkung: E6 ergänzt eine Auswahl; API und Tabelle sind vorbereitet (`check_schema_id`).

**F-E3-4: Profil löschen kaskadierend mit Bestätigung (Altsystem)?**
Empfehlung: **ja**, in einer Transaktion (Qualitätsmerkmale, QM-Typen, Profil); ab E4 blockiert durch Prüfungen. Auswirkung: Löschen vernichtet die Auswahl des Managers; Bestätigungsdialog mit Anzahlen.

**F-E3-5: Zuordnung entfernen, Kategorie löschen und Mandant löschen: durch Qualitätsmerkmale blockieren (Altsystem) oder mitlöschen?**
Empfehlung: **blockieren**, mit den Namen der betroffenen **Profile** (nicht der Merkmale); Mandant: Anzahl der Profile im Zählformat. Auswirkung: der Manager muss zuerst im Profil abwählen (konsistent mit E2, Referenzintegrität sichtbar).

**F-E3-6: QM-Typ löschen blockiert durch Qualitätsmerkmale (Altsystem)?**
Empfehlung: **blockieren**, mit "Kategorie / Prüfmerkmaltyp" der betroffenen Qualitätsmerkmale. Auswirkung: Manager entfernt zuerst die Haken in der Matrix.

**F-E3-7: Bedienung: Drei-Schritt-Assistent (Altsystem) oder Matrix je Kategorie?**
Empfehlung: **Matrix** (Zeilen: Prüfmerkmaltypen einer Kategorie, Spalten: QM-Typen des Profils, Zelle = Haken). Auswirkung: zustandslos, sieht den Gesamtzustand, Entfernen ohne Zusatzschritt; Mobil: Zeilen als Gruppen mit Kontrollkästchen. API und Tests einfacher (Einzelzelle ein/aus).

**F-E3-8: Vorschau zusätzlich mit "nicht abgedeckten Prüfobjekten"?**
Empfehlung: **ja** (Prüfobjekte, für die das Profil keine Bewertung verlangt; das Altsystem kennt das Gegenstück `getNotYetTestedUnitsUnderTest`, `MA:help/MissingRatingsCollector:140-160`) und mit dem Maximalwert des Prüfmerkmals (3.1 Punkt 5). Auswirkung: kleiner Mehraufwand, deutlich bessere Demo.

**F-E3-9: Prüfer je Profil (Altsystem) oder je Mandant (E2)?**
Empfehlung: **je Mandant wie E2**; ein Prüfer sieht in E4 alle Profile des Mandanten. Auswirkung: Einschränkung "Prüfer nur für bestimmte Profile" wäre eine eigene Story nach E4 (neues gesichertes Objekt, Bibliothekskonfiguration). Entscheidung vor E4.

**F-E3-10: `qmk_critical` / "Kritischer Wert" übernehmen?**
Empfehlung: **nein** (ungenutzt, Bedeutung unbekannt, 1.2). Auswirkung: keine; bei Bedarf eigene Story mit Fachbeschreibung.

**F-E3-11: Qualitätsmerkmal doppelt anlegen: Konflikt statt stiller Rückgabe?**
Empfehlung: **Konflikt 409** (`QUALITY_ELEMENT_ALREADY_EXISTS`); die Matrix lädt neu. Auswirkung: eindeutiges Verhalten bei Wettlauf zweier Manager.

**F-E3-12: Umbenennen von Profil und QM-Typ?**
Empfehlung: **ja** (wie E2-Stories 2.18/2.20), mit Versionsprüfung; Adressen enthalten den Namen, daher ändert sich die Adresse (E2 2.4). Auswirkung: zwei kleine Stories.

**F-E3-13: Begriff der Vorschau.** Das Glossar kennt "Fehlende Bewertung" (`MissingRating`, nach Abzug erfasster Bewertungen, E4). Ohne Prüfung gibt es noch nichts abzuziehen; Empfehlung: UI "**Notwendige Bewertung**" (Code `RequiredRating`, Altname `getNotwendigeBewertungen`) im Glossar ergänzen; "Fehlende Bewertung" bleibt E4 (Differenz zu den erfassten).

## 6. Ungeprüft / nicht belegt

- Transaktionsgrenze der Profil-Kaskade (`MI:ClientImpl:279-304`): im Code kein Hinweis; vermutlich eine Anwendungstransaktion je Aufruf (Interceptor `EntityManagerProviderInterceptor`, nicht gelesen).
- Bedeutung von `qmk_critical` (nur Spalte, kein Zugriff).
- Verhalten beim Löschen eines Qualitätsmerkmals, das Bewertungen hat: Prüfung vorhanden (`MI:CheckProfileImpl:165-175`), aber nur ein Test für Prüfungen am Profil, keiner für Bewertungen am Qualitätsmerkmal.
- Android-App-Nutzung der Vorschau (App liegt als `checkit-mobile-android` auf `master`, nur die REST-Zeilen wurden gelesen).
- Menübaum der Vaadin-Oberfläche (`menu/MenuTreeModel`): nur per Dateinamen belegt, nicht im Detail gelesen.
- Ordner `dao/jpa/generated/associations` und `.../model`, `CheckProfileProxy`/`QualityElementProxy` (nur Delegation vermutet).
- Alle Aussagen: Branch `develop` (Fachkern) bzw. `master` (Oberfläche), Stand wie in Abschnitt 0.
