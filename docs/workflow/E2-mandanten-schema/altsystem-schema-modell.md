# Altsystem-Recherche zum Prüfschema (O6) und Vorschlag für das E2-Datenmodell

Status: Recherche und Entwurf, nicht entschieden. Quelle: Altsystem `..\checkit` (Bare-Repo), Branch `develop`, Stand `ad4cb30` ("add as module"), nur gelesen.
Zweck: Grundlage für die Detailplanung E2 und die Klärung von O6 (vor E4/E5) mit dem Auftraggeber.

## 0. Lesehinweise

Abkürzungen für Pfade im Altsystem (alle relativ zum Repo-Wurzelverzeichnis):

| Kürzel | Pfad |
|---|---|
| `MI` | `checkit-business-model-impl/src/main/java/de/oopexpert/checkit/model/impl/` |
| `MA` | `checkit-business-model-api/src/main/java/de/oopexpert/checkit/model/api/` |
| `DI` | `checkit-business-dao-impl/src/main/java/de/oopexpert/checkit/dao/` |
| `RP` | `checkit-business-reporting/src/main/java/de/oopexpert/checkit/` |
| `SQL` | `checkit-business-dao-impl/skripte/init.sql` |
| `TST` | `checkit-business-test/src/test/java/de/oopexpert/checkit/test/TestCheckItSystem.java` |

Belege stehen als `Datei:Zeile` bzw. `Datei:Zeilen`. Das Altsystem benennt vieles deutsch (`wichtigkeit`, `maxWert`, `Pruefobjekt`); hier gelten die Code-Bezeichner aus dem Glossar (`strategy.md`, Abschnitt 11). Altsystem-Name steht in Klammern, wo er zum Auffinden hilft.

Als **ungeprüft** ist gekennzeichnet, was ich nicht belegen konnte (Abschnitt 6 sammelt alles).

## 1. Fachmodell des Altsystems

### 1.1 Struktur und Kardinalitäten

```
System (1) ── Client (n) ── CheckSchema (n) ─┬─ Category (n)
                │                            ├─ CheckElementType (n)          (mit unit)
                │                            └─ UnitUnderTest (n) ── n:1 ── Category
                ├─ CheckProfile (n) ── n:1 ── CheckSchema          (E3)
                └─ Check (n) ── n:1 ── CheckProfile                (E4)

Category (n) ── m:n ── CheckElementType   über CategorizedCheckElementType (importance)
UnitUnderTest (n) ── m:n ── CategorizedCheckElementType   über CheckElement (maxValue)
```

| Beziehung | Kardinalität | Beleg |
|---|---|---|
| Client → CheckSchema | 1:n, Pflicht | `SQL:37-49` (`sch_mdt_id not null`), `JpaCheckSchema` Klasse `extends AbstractPersistentObject<JpaClient>` |
| CheckSchema → Category | 1:n, Pflicht | `SQL:51-59` (`kat_sch_id not null`) |
| CheckSchema → CheckElementType | 1:n, Pflicht | `SQL:111-118` (`pmt_sch_id not null`) |
| CheckSchema → UnitUnderTest | 1:n, Pflicht | `SQL:61-72` (`pro_sch_id not null`) |
| UnitUnderTest → Category | n:1, **genau eine**, Pflicht | `SQL:65` (`pro_kat_id not null`), `MA:create/ProposalCreateUnitUnderTest:20-23` (Kategorie wird beim Anlegen mitgegeben). Es gibt im Altsystem keine Methode, die die Kategorie eines Prüfobjekts nachträglich ändert (`MA:UnitUnderTest:9-25`). |
| Category ↔ CheckElementType | m:n über `CategorizedCheckElementType` (Tabelle `katpmerkmaltyp`), Paar (Kategorie, Typ) **einmalig**, Gewichtung am Paar | `SQL:120-128`; Einmaligkeit nur im Code: `MI:CategoryImpl:65-74`. Zweiter Aufruf liefert die vorhandene Zuordnung zurück und **ignoriert die neue Gewichtung** (Test `TST:309-323`). Beide müssen im selben Schema liegen: `MI:CategoryImpl:78-84` (`WrongContextException`). |
| UnitUnderTest ↔ CategorizedCheckElementType | über `CheckElement` (Tabelle `pmerkmal`), trägt `maxValue` | `SQL:131-139`; `MI:UnitUnderTestImpl:38-55`. Der Code prüft **nicht**, dass die Zuordnung zur Kategorie des Prüfobjekts gehört (TODO im Quelltext `MI:UnitUnderTestImpl:47-50`) und prüft keine Einmaligkeit je (Prüfobjekt, Zuordnung). |

Die JPA-Abbildung `@OneToOne` für `pmt_id` in `katpmerkmaltyp` (`DI:impl/entity/JpaCategorizedCheckElementType:31-33`) ist ein Abbildungsfehler: In der Datenbank gibt es keine Eindeutigkeit (`SQL:126-127`). Dies ist ein Altlast-Detail ohne fachliche Bedeutung.

Mandant (`Client`) hängt an einem Singleton-Objekt `CheckItSystem` (`SQL:23-35`, `mdt_sys_id`). Im Neuaufbau entfällt dieses Objekt (nur ein System), Eindeutigkeit der Mandantennamen gilt dann global.

### 1.2 Felder, Datentypen, Pflicht

| Entität | Feld | Typ Java / DB | Pflicht / Constraint | Beleg |
|---|---|---|---|---|
| Client | `name` | `String` / `text` | in DB nullable, kein Unique-Index | `SQL:23-35` (Zeile 25), `DI:impl/entity/JpaClient:34-35` |
| CheckSchema | `name` | `String` / `text` | in DB nullable, kein Unique-Index | `SQL:37-49` (Zeile 39) |
| Category | `name` | `String` / `text` | in DB nullable, kein Unique-Index | `SQL:51-59` (Zeile 53) |
| CheckElementType | `name`, `unit` (`einheit`) | `String` / `text`, `text` | beide nullable; `unit` ist Freitext, ohne Validierung | `SQL:111-118`, `MI:CheckElementTypeImpl:13-14` |
| UnitUnderTest | `name`, `category` | `String` / `text`, FK | `category` Pflicht | `SQL:61-72` |
| CategorizedCheckElementType | `importance` (`wichtigkeit`) | `int` / `bigint not null` | **keine** Bereichsprüfung (weder min noch max) | `MA:CategorizedCheckElementType:9`, `SQL:125`, `DI:impl/entity/JpaCategorizedCheckElementType:36-37` |
| CheckElement | `maxValue` (`maxWert`) | API `double`, JPA `long`, DB `bigint not null` | **keine** Bereichsprüfung. Im DAO wird hart auf ganze Zahl abgeschnitten, mit TODO "was soll das mit dem double???": `DI:jpa/DaoJPAUnitUnderTest:30-31`, `DI:jpa/DaoJPACheckElement:20`. Effektiv also **ganzzahlig**. | `MA:CheckElement:7`, `SQL:136`, `DI:impl/entity/JpaCheckElement:31-32` |
| Rating (E4) | `value`, `adHocMaxValue` | API `double`, JPA `int`, DB `bigint not null` | beide auf `int` abgeschnitten: `DI:jpa/DaoJPACheck:48,51` | `SQL:162-163`, `MI:RatingImpl:15-16` |

Alle Entitäten erben `version` (Optimistic Locking, `@Version`), `created_date`, `mod_date` (Millisekunden) aus `AbstractPersistentObject` (`DI:impl/entity/AbstractPersistentObject:17-26,64-74`). Das entspricht dem Glossarbegriff `ChangeStamp`; wer geändert hat, wird **nicht** gespeichert.

### 1.3 Validierung (Länge, Pflicht)

| Objekt | Validierung beim Anlegen/Ändern | Beleg |
|---|---|---|
| Client | Name: Maximallänge **30**, Minimallänge **0** | `MA:create/ProposalCreateClient:53,62`; Änderung identisch `MA:update/ProposalUpdateClient:49,57` |
| CheckSchema | Anlegen: **keine** Prüfung (leere Methode mit TODO). Ändern (Umbenennen): Name max **30**, min **0**. | Anlegen `MA:create/ProposalCreateCheckSchema:25-29`; Ändern `MA:update/ProposalUpdateCheckSchema:48,56` |
| Category | **keine** (leere `collectFieldErrors`) | `MA:create/ProposalCreateCategory:29-32` |
| CheckElementType | **keine** (Name und Einheit) | `MA:create/ProposalCreateCheckElementType:31-34` |
| UnitUnderTest | **keine** (TODO) | `MA:create/ProposalCreateUnitUnderTest:36-40` |
| `importance`, `maxValue` | **keine** (kein Bereich, kein Pflichtfeld in der API; nur `not null` in der DB) | siehe 1.2 |

Was "Minimallänge 0" bedeutet (leerer Name erlaubt oder nicht), steht in der Bibliothek `general` (`de.oopexpert.app.CheckMinLength`), die nicht im Repo liegt: **ungeprüft**. Fehlertexte kommen als `FieldError(FIELDNAME_NAME, CAPTION_NAME, check)` (`MA:Client:19-20`, `MA:CheckSchema:18-19`).

### 1.4 Eindeutigkeit der Namen

| Objekt | Eindeutig je | Verhalten | Beleg |
|---|---|---|---|
| Client | gesamtes System | Fehler `ClientAlreadyExistsException(name)` | `MI:CheckItSystemImpl:66-72` (Anlegen), `:266-272` (Ändern); Abfrage in `DI:jpa/DaoJPACheckItSystem:47` (Rumpf nicht gelesen, Kontext = System **ungeprüft**) |
| CheckSchema | Client | `CheckSchemaAlreadyExistsException` | `MI:ClientImpl:69-81`, `DI:jpa/DaoJPAClient:34-42` |
| Category | CheckSchema | `CategoryAlreadyExistsException` | `MI:CheckSchemaImpl:59-67`, `DI:jpa/DaoJPACheckSchema:47-58` |
| UnitUnderTest | **CheckSchema** (nicht je Kategorie) | `UnitUnderTestAlreadyExistsException` | `MI:CheckSchemaImpl:79-87`, `DI:jpa/DaoJPACheckSchema:63-74` |
| CheckElementType | CheckSchema | `CheckElementTypeAlreadyExistsException` | `MI:CheckSchemaImpl:99-107`, `DI:jpa/DaoJPACheckSchema:101-109` |

Eigenschaften der Prüfung (`DI:jpa/AbstractDaoJPA:62-89`): Vergleich ist ein exakter `equal` auf den Namen (also **Groß-/Kleinschreibung unterscheidend**, Leerzeichen zählen mit; das Verhalten hängt bei PostgreSQL von der Standardkollation ab, bei MySQL anders, beides ungeprüft), und `return resultList.size() == 1` (bei bereits zwei Duplikaten wäre das Ergebnis `false`). Es gibt **keinen** Unique-Index in der Datenbank (`SQL:23-155`), die Eindeutigkeit ist nur eine Anwendungsprüfung (Race Condition möglich).

Beim Umbenennen eines Mandanten/Schemas schlägt die Prüfung auch an, wenn der Name unverändert bleibt (`MI:ClientImpl:528-539`, Zeile 534; `MI:CheckItSystemImpl:266-272`): der Datensatz kollidiert mit sich selbst. Umbenennen von Kategorie, Prüfmerkmaltyp und Prüfobjekt gibt es im Altsystem **nicht** (`MA:CheckSchema:16-53` hat keine Update-Methode). Die Einheit eines Prüfmerkmaltyps soll änderbar sein (`MA:CheckElementType:14`), der DAO-Rumpf ist aber **leer** (`DI:jpa/DaoJPACheckElementType:13-17`): die Änderung bleibt wirkungslos (Fehler im Altsystem).

### 1.5 Löschregeln (Referenzintegrität)

| Löschen von | Regel | Beleg |
|---|---|---|
| CheckElementType | **blockiert**, solange eine `CategorizedCheckElementType`-Zuordnung darauf zeigt | `MI:CheckSchemaImpl:200-219` |
| CategorizedCheckElementType (Typ aus Kategorie entfernen) | **blockiert**, solange ein `CheckElement` (Prüfmerkmal) oder ein `QualityElement` (Qualitätsmerkmal, E3) darauf zeigt | `MI:CategoryImpl:101-118` |
| Category | **blockiert**, solange ein `UnitUnderTest` darauf zeigt; sonst werden die Zuordnungen der Kategorie mitgelöscht (wobei Qualitätsmerkmale sie blockieren können) | `MI:CheckSchemaImpl:162-187` |
| UnitUnderTest | Methode heißt "Recursively": löscht zuerst alle `CheckElement` des Objekts, dann das Objekt. Es gibt **keine** Prüfung auf vorhandene Bewertungen (FK `bew_pro_id`, `SQL:167`); Verhalten dann **ungeprüft** (vermutlich DB-Fehler). | `MI:CheckSchemaImpl:135-149` |
| CheckElement | frei löschbar | `MI:UnitUnderTestImpl:96-105` |
| CheckSchema | **blockiert**, solange ein Prüfprofil (E3) darauf zeigt; sonst werden Prüfobjekte, Kategorien, Prüfmerkmaltypen mitgelöscht (kaskadierend) | `MI:ClientImpl:353-381` |
| Client | **kaskadierend** ohne Blockade: löscht Prüfungen, Prüfprofile, Schemata und die Manager-Berechtigungen | `MI:CheckItSystemImpl:105-122` |

Die Löschprüfung läuft im Fachobjekt (Abfrage der Verweise, Fehler `DeleteReferenceIntegrityException(referenzen)`) und liefert die blockierenden Objekte mit. Der Test `loeschePMerkmaltypMitReferenzen` prüft nur, dass der Fehler fliegt, den Inhalt der Referenzliste nicht (`TST:1640-1660`, auskommentierte Assertions).

### 1.6 Reihenfolge / Sortierung

Es gibt **keine** Reihenfolge: weder eine Sortierspalte (`SQL:23-155`) noch `@OrderBy`/`ORDER BY`/`Comparator` (Suche über alle `*.java`/`*.sql` ohne Treffer). Listen (`@OneToMany` ohne Sortierung, `DI:impl/entity/JpaCheckSchema:39-48`; `getKategorien` usw. in `DI:jpa/generated/DaoBaseJPACheckSchema:105-167`) kommen in Datenbankreihenfolge. Die Excel-Berichte folgen derselben unsortierten Reihenfolge (`RP:QMerkmalReport:48-104`, `RP:VerboseReport:230,260`).

### 1.7 Kopieren und Abgleichen (zur Vollständigkeit, E6)

- Kopieren: legt Schema neu an und kopiert Typen (Name, Einheit), Kategorien samt Gewichtung, Prüfobjekte samt Prüfmerkmalen mit `maxValue`, jeweils über Namensabgleich: `MI:ClientImpl:148-157` und Hilfsmethoden `:160-275`.
- Einseitiges Abgleichen: ergänzt Fehlendes nach Namen, löscht nichts (`MI:CheckSchemaImpl:242-372`, `MI:ClientImpl:394-501`). Fehler im Altsystem: bei gleichnamigen Typen wird die Gewichtung **nicht** übernommen (`MI:CheckSchemaImpl:272-275`, "nothing to do"); bei gleichnamigen Prüfmerkmalen wird `b.updateMaxValue(b.getMaxWert())` aufgerufen (setzt den eigenen Wert, statt `a.getMaxWert()`, `MI:CheckSchemaImpl:363-369`); die Einheitsänderung läuft ins Leere (siehe 1.4).

## 2. Berechnungsvorschrift

### 2.1 Bedeutung der Begriffe (so verwendet das Altsystem sie)

| Begriff | Bedeutung im Altsystem | Beleg |
|---|---|---|
| `importance` (Gewichtung) | Ganzzahl am Paar (Kategorie, Prüfmerkmaltyp). Bei der Auswertung wird sie als Punktzahl je Bewertung verwendet: Das Gewicht ist die **Zahl der möglichen Punkte**, die eine Bewertung dieses Typs bringt. | `RP:VerboseReport:262,272,278,280,283` |
| `value` (Bewertungswert) | Erfasster Wert einer Bewertung (ganzzahlig im Speicher). In den Excel-Spalten ergibt "Anzahl" = `adHocMaxValue`, "nicht ok" = `adHocMaxValue - value`: der Wert ist die **Zahl der in Ordnung befundenen Einheiten** von `adHocMaxValue` geprüften Einheiten (z. B. 18 von 20 Fenstern). Diese Lesart folgt aus den Spaltenüberschriften, nicht aus einer Doku (daher: mit hoher Wahrscheinlichkeit richtig, aber **ungeprüft**). | `RP:VerboseReport:314-326`, `:387-406` |
| `adHocMaxValue` (Ad-hoc-Maximalwert) | Nenner der Bewertung; wird pro Bewertung beim Erfassen **vom Aufrufer** mitgegeben, nicht aus dem Prüfmerkmal abgeleitet. | `MA:Check:11`, `MI:CheckImpl:32-57` |
| `maxValue` (Maximalwert am Prüfmerkmal) | Wird **nirgends** in Auswertung, Berichten, Fehlende-Bewertungen-Berechnung oder Bewertungsprüfung gelesen. Er wird nur gespeichert, kopiert (`MI:ClientImpl:249`) und abgeglichen (`MI:CheckSchemaImpl:355,366`). Ob die (nicht im Repo liegende) App oder eine Oberfläche ihn als Vorbelegung für `adHocMaxValue` benutzte, ist **ungeprüft**. Die Tests setzen Prüfmerkmal-Maximum und Ad-hoc-Maximum unabhängig voneinander (`TST:574,584`: 30 vs. 2; `TST:604,610`: 30 vs. 50). | Suche `getMaxWert|getAdHocMaxValue` über das ganze Repo |

### 2.2 Ergebnisformel (Q-Index je Prüfobjekt)

Einzige Auswertungslogik im Repo: `RP:VerboseReport.printAllPruefobjekte` (`:224-302`), ausführlicher Excel-Bericht. Je **Prüfobjekt** des Schemas:

```
possible = 0 ; achieved = 0
für jede CategorizedCheckElementType z der Kategorie des Prüfobjekts:      (:260)
    w = z.importance                                                       (:262)
    für jedes QualityElement q des Profils mit q.categorizedType == z:     (:265, :270)
        possible += w                                                      (:272)
        r = Bewertung(Prüfobjekt, z.checkElementType, q)  oder null        (:274)
        wenn r != null und r.value < r.adHocMaxValue:
            achieved += w * r.value / r.adHocMaxValue                      (:277-278)
        sonst:                                       // r == null ODER value >= adHocMax
            achieved += w                                                  (:279-284)
Q-Index(Prüfobjekt) = achieved / possible,  Format "0.00%"                 (:296-297, :110-112)
```

Eigenschaften (alle aus dem Quelltext):

1. Die Rechengröße ist **je Qualitätsmerkmal** (nicht je Prüfmerkmal): ein Prüfobjekt × Typ mit zwei Qualitätsmerkmalen im Profil ergibt zwei Bewertungen und zählt `2 · w` Punkte.
2. Eine **fehlende** Bewertung zählt als **voll erreicht** (`:282-284`). Das heißt: unvollständig erfasste Prüfungen werden besser bewertet, nicht schlechter.
3. `value >= adHocMaxValue` zählt als voll erreicht, ein Überschreiten wird **gekappt** (`:279-281`). In den Spaltenwerten (Prozent = `value/adHocMax`, `:403`) wird dagegen nicht gekappt.
4. Divisionen durch 0: `adHocMaxValue = 0` mit `value < 0` ist nicht abgefangen; `possible = 0` (keine Qualitätsmerkmale) ergibt `NaN` (`:296`). Keine Validierung von `value`, `adHocMaxValue` (`MI:CheckImpl:32-57` prüft nur Kontexte).
5. Wahrscheinlicher Fehler: Ist für einen Typ der Kategorie **kein** Qualitätsmerkmal im Profil, bricht die Schleife mit `break` ab (`:268`, Kommentar "TODO: null??????") und die restlichen Typen der Kategorie werden für diesen Q-Index **nicht** mehr berücksichtigt. `continue` wäre fachlich passend. Gehört nicht in den Neuaufbau übernommen.
6. Eine Gesamtzahl über mehrere Prüfobjekte, je Kategorie oder je Prüfung gibt es nicht; der Bericht gibt je Prüfobjekt ein Blatt aus und startet danach neu (`:232-233`, `:299`).
7. Die Gewichtung wirkt **nur** als Punktzahl in dieser einen Formel; der Wert hat sonst keine Funktion.

Zeilenwerte im Bericht je Bewertung (`RP:VerboseReport:314-326`, `:387-406`): Prüfmerkmaltyp, Einheit, Qualitätsmerkmaltyp, Anzahl (`adHocMaxValue`), nicht ok (`adHocMaxValue - value`), Prozent (`value / adHocMaxValue`). Leere Zellen bei fehlender Bewertung.

### 2.3 Weiterer Excel-Bericht (Qualitätsmerkmale)

`RP:QMerkmalReport` (`:38-108`): je Prüfobjekt eine Matrix. Zeilen sind die Prüfmerkmaltypen der Kategorie des Objekts, Spalten die Qualitätsmerkmaltypen des Profils, die Zellen bleiben leer (nur Schachbrettmuster, `:111-141`). Es wird **keine** Rechnung durchgeführt, keine Gewichtung und kein Maximalwert verwendet; es ist ein Erfassungsblatt zum Ausdrucken. Die Berichte sind `.xls` (Apache POI HSSF) auf Vorlagen `qmerkmale_template.xls` und `verbose_report_template.xls` (`RP:Report:25`); die Vorlagen selbst (binär) habe ich nicht gelesen: **ungeprüft**. Der Berichtsumfang für den Neuaufbau (O1) bleibt Entscheidung des Auftraggebers.

### 2.4 Berechnung der fehlenden Bewertungen (E3/E4)

`MI:CheckImpl:142-145` und `MA:help/MissingRatingsCollector:105-132`: für jedes Prüfobjekt des Schemas, jede `CategorizedCheckElementType` der **Kategorie** des Objekts und jedes Qualitätsmerkmal des Profils, das auf diese Zuordnung zeigt, entsteht eine erwartete Bewertung (Prüfobjekt, Typ, Qualitätsmerkmal); bereits erfasste werden abgezogen. Wichtig:

- Die **Prüfmerkmale** (`CheckElement`, mit `maxValue`) gehen in diese Berechnung **nicht** ein. Sie bestimmen nicht, welche Bewertungen nötig sind; das tut allein die Kategorie des Objekts.
- Beim Abziehen wird nur nach (Typ, Qualitätsmerkmal) verglichen, **nicht** nach Prüfobjekt (`MA:help/MissingRatingsCollector:71`). Bei mehreren Prüfobjekten derselben Kategorie stimmt dadurch die Anzahl, aber die Zuordnung der verbleibenden Einträge kann falsch sein. Altlast; im Neuaufbau über den vollständigen Schlüssel (Prüfobjekt, Typ, Qualitätsmerkmal) lösen.
- Eine Bewertung ist je (Prüfung, Qualitätsmerkmal, Typ, Prüfobjekt) einmalig; Neuerfassung überschreibt (löschen und neu anlegen): `MI:CheckImpl:48-54`, Test `TST:594-615`.

### 2.5 Was gehört in welche Etappe?

| Gegenstand | E2 (nur Stammdaten) | E3 | E4 | E5 |
|---|---|---|---|---|
| `importance` am Paar Kategorie×Typ | pflegen, speichern, validieren | wird mit Qualitätsmerkmal verbunden (Qualitätsmerkmal zeigt auf Zuordnung) | unverändert | geht in Q-Index ein |
| `maxValue` am Prüfmerkmal | pflegen, speichern | – | evtl. Vorbelegung `adHocMaxValue` (**Entscheidung nötig, O6**) | nur wenn die Entscheidung es verlangt |
| `unit` am Typ | pflegen | Anzeige in Vorschau | Anzeige bei Erfassung | Spalte im Bericht |
| `adHocMaxValue`, `value` | – | – | erfassen, validieren | Rechenbasis |
| Q-Index (Formel 2.2) | – | – | optional Zwischenstand | Auswertung/Excel |
| Fehlende Bewertungen | – | Vorschau (aus Schema × Profil) | Anzeige in der Prüfung | – |
| Reihenfolge/Sortierung | in E2 festlegen (Abschnitt 3.5) | übernimmt | übernimmt | Berichtsreihenfolge |

## 3. Vorschlag: Schema-Datenmodell E2 (ohne Altlasten)

Grundsätze: Fachmodell des Altsystems behalten (Kardinalitäten aus Abschnitt 1.1), aber durch Datenbank-Constraints absichern statt nur durch Anwendungsprüfung; Fachregeln und Validierung weiterhin im Domain-/Application-Code (`FieldError`, `AlreadyExists`, `DeleteReferenceIntegrityException`), Datenbank als zweite Absicherung. Tabellen über Flyway-Migration (`V2__...`), nie mit `sec_`/`security_`-Präfix (`architecture.md`, Abschnitt Migrationen).

### 3.1 Entitäten und Felder

Alle Tabellen: technischer Schlüssel `id` (Typ nach Architektenentscheidung, Vorschlag `bigint generated always as identity`, nie in der Oberfläche), Änderungsstempel `created_at`, `created_by`, `updated_at`, `updated_by` (Glossar `ChangeStamp`, im Altsystem fehlt "wer"), `version bigint not null` für Optimistic Locking.

| Tabelle (Entität) | Fachliche Felder | Hinweise |
|---|---|---|
| `client` (`Client`) | `name` | global eindeutig |
| `check_schema` (`CheckSchema`) | `client_id` FK Pflicht, `name` | |
| `category` (`Category`) | `check_schema_id` FK Pflicht, `name` | |
| `check_element_type` (`CheckElementType`) | `check_schema_id` FK Pflicht, `name`, `unit` (optional) | |
| `unit_under_test` (`UnitUnderTest`) | `check_schema_id` FK Pflicht, `category_id` FK Pflicht, `name` | |
| `categorized_check_element_type` (`CategorizedCheckElementType`) | `check_schema_id`, `category_id`, `check_element_type_id` je FK Pflicht, `importance` | Zuordnung Kategorie ↔ Typ |
| `check_element` (`CheckElement`) | `check_schema_id`, `unit_under_test_id`, `categorized_check_element_type_id` je FK Pflicht, `max_value` | Prüfmerkmal |

`check_schema_id` wird in den abhängigen Tabellen (`unit_under_test`, `categorized_check_element_type`, `check_element`) bewusst **mitgeführt** (Denormalisierung), damit Datenbank-Constraints die Regel "alles im selben Schema" erzwingen können (siehe 3.3).

### 3.2 Wertebereiche und Validierung

| Feld | Vorschlag | Begründung |
|---|---|---|
| Namen (`client`, `check_schema`, `category`, `check_element_type`, `unit_under_test`) | getrimmt, **1 bis 100 Zeichen**, Pflicht; Fehlercodes `REQUIRED`, `TOO_LONG` (exakt wie bestehende Codes in E1 abgleichen) | Altsystem: nur Mandant/Schema max 30, sonst keine Prüfung (1.3); 30 ist für Raum-/Objektnamen knapp, eine einheitliche Regel ist einfacher zu bedienen. **Annahme A1.** |
| `unit` | optional (leer = ohne Einheit), getrimmt, 1 bis 20 Zeichen wenn gesetzt | Altsystem: Freitext ohne Prüfung. Beispiel in Tests: "Stück" (`TST:224`). **Annahme A2.** |
| `importance` | ganze Zahl, Pflicht, Bereich Vorschlag **1 bis 10** (Frage F2) | Altsystem unbegrenzt (1.2); Testwert 5 (`TST:278`); 0 hieße "zählt nicht" (dann Zuordnung weglassen), negativ ist fachlich sinnlos. |
| `max_value` | ganze Zahl, Pflicht, `>= 1` (Frage F1) | Im Altsystem faktisch ganzzahlig (1.2). Obergrenze (Vorschlag 1 000 000) nur als Plausibilitätsgrenze. |

### 3.3 Constraints (Datenbank)

- Eindeutigkeit der Namen **je Elternobjekt**, ohne Groß-/Kleinschreibung (Annahme A3, Unique-Index auf `lower(name)`): `client(lower(name))`, `check_schema(client_id, lower(name))`, `category(check_schema_id, lower(name))`, `check_element_type(check_schema_id, lower(name))`, `unit_under_test(check_schema_id, lower(name))` (je Schema, **nicht** je Kategorie, wie im Altsystem, 1.4). Die Anwendung prüft zusätzlich vorab und liefert `AlreadyExists` mit Feldbezug; der Unique-Index fängt Wettlauf ab (Fehler dann auf `AlreadyExists` abbilden).
- Eindeutig: `categorized_check_element_type(category_id, check_element_type_id)`; `check_element(unit_under_test_id, categorized_check_element_type_id)`.
- Gleiches Schema erzwingen per zusammengesetztem Fremdschlüssel: `category`, `check_element_type`, `unit_under_test` und `categorized_check_element_type` bekommen `UNIQUE (id, check_schema_id)`; Kind-Tabellen verweisen mit `(parent_id, check_schema_id)`. Das ersetzt `WrongContextException` der Altsystem-Anwendungsprüfung auch in der Datenbank.
- Prüfmerkmal passt zur Kategorie des Prüfobjekts: `check_element` führt zusätzlich `category_id` mit; zusammengesetzte Fremdschlüssel `(unit_under_test_id, category_id)` auf `unit_under_test` (mit `UNIQUE (id, category_id)`) und `(categorized_check_element_type_id, category_id)` auf `categorized_check_element_type` (mit `UNIQUE (id, category_id)`). Damit ist die im Altsystem offene Invariante (TODO `MI:UnitUnderTestImpl:47-50`) abgesichert.
- `CHECK (importance BETWEEN 1 AND 10)` (nach F2), `CHECK (max_value >= 1)` (nach F1).
- Alle Fremdschlüssel `ON DELETE RESTRICT` (siehe 3.4: Kaskaden entscheidet die Anwendung explizit, nicht die Datenbank).

### 3.4 Löschregeln (Vorschlag)

Prinzip: Die Anwendung prüft vorab und liefert `DeleteReferenceIntegrityException` mit den **Namen** der blockierenden Objekte (nicht IDs); Kaskaden sind benannte Fachoperationen in einer Transaktion, die Datenbank bleibt `RESTRICT`.

| Löschen von | E2 | Ab E3/E4 |
|---|---|---|
| Prüfmerkmal (`CheckElement`) | frei | frei |
| Prüfobjekt | löscht seine Prüfmerkmale mit (Fachkaskade), sonst frei | blockiert durch Bewertungen (E4), im Altsystem ungeprüft (1.5) |
| Zuordnung Kategorie↔Typ | blockiert durch Prüfmerkmale (Fehlerliste: Prüfobjektnamen) | zusätzlich blockiert durch Qualitätsmerkmale |
| Prüfmerkmaltyp | blockiert durch Zuordnungen (Fehlerliste: Kategorienamen) | unverändert |
| Kategorie | blockiert durch Prüfobjekte; ihre Zuordnungen werden mitgelöscht, sofern nicht durch Prüfmerkmale/Qualitätsmerkmale blockiert | zusätzlich Qualitätsmerkmale |
| Schema | Altsystem-Verhalten: Struktur (Prüfobjekte, Kategorien, Typen) wird mit gelöscht, mit Bestätigungsdialog | blockiert durch Prüfprofile (wie Altsystem) |
| Mandant | **Vorschlag abweichend vom Altsystem:** nur löschbar, wenn er keine Schemata/Profile/Prüfungen hat (Frage F3) | unverändert |

### 3.5 Reihenfolge

Keine gespeicherte Reihenfolge in E2. Alle Listen werden **alphabetisch nach Name** (ohne Beachtung von Groß-/Kleinschreibung, deutsche Kollation, Datenbank sortiert) ausgegeben; Excel (E5) nutzt dieselbe Sortierung. Eine manuelle Sortierung wäre eine eigene Story, wenn der Auftraggeber sie will (Annahme A4). Verhält sich damit gegenüber dem Altsystem (unsortiert) bewusst besser und deterministisch.

### 3.6 Bedienung (Hinweis für die Story-Planung, keine UI-Entscheidung)

Das Datenmodell trennt zwei Dinge, die in der Oberfläche zusammengehören sollten, damit "Gewichtung" und "Maximalwert" kein Fachchinesisch werden: (1) Kategorie mit zugeordneten Prüfmerkmaltypen und deren Gewichtung (Matrix je Kategorie), (2) Prüfobjekt mit der Kategorie und, je Typ der Kategorie, optional dem Maximalwert. Ohne explizites Anlegen von Prüfmerkmalen: Die Oberfläche zeigt alle Typen der Kategorie eines Prüfobjekts; ein Maximalwert ist optional (Frage F1/F5).

## 4. Annahmen und Fragen an den Auftraggeber

### 4.1 Annahmen (ohne Rückfrage getroffen, später korrigierbar)

| Nr. | Annahme | Quelle der Annahme |
|---|---|---|
| A1 | Einheitliche Namensregel: 1 bis 100 Zeichen, getrimmt, Pflicht | Altsystem inkonsistent (1.3) |
| A2 | Einheit optional, höchstens 20 Zeichen, Freitext | Altsystem ohne Regel (1.2) |
| A3 | Namenseindeutigkeit ohne Beachtung von Groß-/Kleinschreibung (besser als exaktes `equal`); die Anwendung normalisiert nur für den Vergleich, Anzeige behält die Schreibweise | Altsystem: exakt (1.4) |
| A4 | Alphabetische Sortierung statt Datenbankreihenfolge; keine manuelle Sortierung in E2 | Altsystem: keine (1.6) |
| A5 | Die Kategorie eines Prüfobjekts ist nach dem Anlegen **nicht änderbar** (wie Altsystem); Wechsel = Prüfobjekt neu anlegen. Hintergrund: Prüfmerkmale hängen an Zuordnungen der Kategorie. | Altsystem 1.1 |
| A6 | Umbenennen von Kategorie, Prüfmerkmaltyp, Prüfobjekt ist in E2 erlaubt (Altsystem: nicht vorhanden); Prüfung der Eindeutigkeit **ohne** den Datensatz selbst | Altsystem 1.4 (Selbstkollision vermeiden) |
| A7 | Der Administrator pflegt keine Schemata (Rollenmodell, `strategy.md`); alle Schema-Operationen laufen als Manager des Mandanten, Berechtigungsprüfung ausschließlich über oopsecurity | `strategy.md`, Rollenmodell |
| A8 | Altlasten werden nicht übernommen: `break` in der Q-Index-Schleife, Abgleich-Fehler (1.7), leerer `updateEinheit`, `WrongContextException` ohne Datenbankschutz, Typ `double` für ganzzahlige Werte | Abschnitte 1.4 bis 1.7, 2.2 |

### 4.2 Fragen, die nur der Auftraggeber beantworten kann (höchstens 5)

**F1 (blockiert E2-Schnitt): Was ist der Maximalwert eines Prüfmerkmals, und ganzzahlig oder dezimal?**
Befund: Im Altsystem wird `maxValue` nur gespeichert, nie berechnet (2.1), und faktisch auf ganze Zahlen abgeschnitten. Der Ad-hoc-Maximalwert (Nenner der Bewertung) wird je Bewertung frei mitgegeben.
Empfehlung: `maxValue` ist der **Standardwert (Vorbelegung) des Ad-hoc-Maximalwerts** für Prüfobjekt × Typ (z. B. "in diesem Raum gibt es 12 Fenster"), beim Erfassen überschreibbar; ganzzahlig, `>= 1`, optional. Ohne Maximalwert muss der Prüfer den Nenner selbst eingeben.

**F2: Gewichtung: Wertebereich?**
Befund: Im Altsystem ohne Grenzen; Testdaten verwenden 5. Die Gewichtung geht als Punktzahl in den Q-Index ein (2.2).
Empfehlung: ganze Zahl **1 bis 10** (Auswahl statt freie Zahl); 0 und negativ nicht zulassen.

**F3: Löschen von Schema und Mandant: kaskadierend wie früher oder nur wenn leer?**
Befund: Altsystem löscht Schemata samt Struktur und Mandanten samt allen Daten ohne Blockade (1.5). Der Administrator darf nach dem neuen Rollenmodell keine Fachdaten sehen, würde sie aber beim Mandantenlöschen vernichten.
Empfehlung: Schema: Struktur mit Bestätigung kaskadierend löschen, aber blockiert durch Prüfprofile (E3). Mandant: nur löschbar, wenn er **keine** Schemata, Profile und Prüfungen hat; vorher räumt der Manager auf.

**F4 (vor E4/E5, nicht E2): Ergebnisformel: Altverhalten übernehmen oder ändern?**
Befund: Q-Index je Prüfobjekt = Summe (Gewicht × Wert/Ad-hoc-Max, gekappt auf 1) geteilt durch Summe der Gewichte, je Qualitätsmerkmal; **fehlende Bewertung zählt als voll erreicht** (2.2). Es gibt keine Gesamtzahl je Prüfung/Kategorie.
Empfehlung: Formel (gewichteter Mittelwert, Kappung bei 100 %) übernehmen; aber **fehlende Bewertungen nicht als erfüllt zählen**: Q-Index nur über erfasste Bewertungen und daneben die Vollständigkeit ("12 von 15 Bewertungen erfasst") ausweisen. Zusätzlich je Prüfung ein gewichteter Gesamtwert über alle Prüfobjekte; Details mit O1 (Berichtsumfang).

**F5: Muss ein Prüfobjekt einzelne Prüfmerkmaltypen seiner Kategorie ausnehmen können?**
Befund: Im Altsystem gelten für **jedes** Prüfobjekt **alle** Typen seiner Kategorie (Bewertungsbedarf kommt aus der Kategorie, nicht aus den Prüfmerkmalen, 2.4). Das Prüfmerkmal trägt nur `maxValue`.
Empfehlung: Nein. Alle Typen der Kategorie gelten für alle Prüfobjekte der Kategorie; wer eine Abweichung braucht, legt eine eigene Kategorie an. Das Prüfmerkmal bleibt eine optionale Maximalwert-Angabe je Prüfobjekt und Typ (vereinfacht die E2-Oberfläche stark).

## 5. Auswirkungen auf E3 bis E5 (und E6)

- **E3 Prüfprofile:** Ein Qualitätsmerkmal verweist auf eine `categorized_check_element_type`-Zuordnung (Altsystem: `JpaQualityElement` zeigt auf Kategorie, Zuordnung und Qualitätsmerkmaltyp, `DI:impl/entity/JpaQualityElement:26-43`; zusätzlich `qmk_critical` in `SQL:150`, im Java-Code ungenutzt: Bedeutung ungeprüft). E2 muss daher stabile, referenzierbare Zuordnungen liefern und das Löschen der Zuordnung auf Qualitätsmerkmale erweitern lassen (3.4). Die Vorschau "notwendige Bewertungen" folgt 2.4 und leitet sich aus **Kategorie** und Zuordnungen ab, nicht aus Prüfmerkmalen; eindeutiger Schlüssel (Prüfobjekt, Typ, Qualitätsmerkmal).
- **E4 Prüfung:** Bewertung = (Prüfung, Prüfobjekt, Typ, Qualitätsmerkmal, `value`, `adHocMaxValue`). Validierung neu entwerfen: `adHocMaxValue >= 1`, `0 <= value <= adHocMaxValue` (Altsystem: keine, 2.2 Punkt 4). Vorbelegung des Nenners aus `max_value` je Antwort auf F1. Einheit aus dem Typ anzeigen. Typen ganzzahlig. Neuerfassung überschreibt wie im Altsystem (2.4). Löschen von Prüfobjekten blockieren, sobald Bewertungen existieren (Altsystem ungeprüft).
- **E5 Auswertung/Excel:** Formel nach F4; Q-Index-Nenner-Spezialfälle (`possible = 0`) fachlich festlegen (z. B. "nicht berechenbar", nicht `NaN`); Prozentwerte je Zeile gekappt oder nicht (Altsystem inkonsistent, 2.2 Punkt 3); Berichtsreihenfolge aus 3.5; ob der `.xls`-Bericht als `.xlsx` neu entsteht (O1). Der "Qualitätsmerkmale"-Bericht ist ein leeres Erfassungsblatt (2.3) und braucht keine Berechnung.
- **E6 Schema kopieren/abgleichen:** Vergleich über Namen (je Elternobjekt eindeutig) weiterhin tragfähig, wenn die Namenseindeutigkeit aus 3.3 gilt. Altfehler 1.7 nicht übernehmen; ob der Abgleich auch bestehende Gewichtungen/Maximalwerte überschreiben soll, ist Teil von O9. Prüfprofile hängen an der Schemastruktur (Löschregeln, 3.4).

## 6. Ungeprüft / nicht belegt

- Bedeutung von `CheckMinLength(0, ...)` und weiterer Prüfklassen aus der Bibliothek `general` (`de.oopexpert.app`), nicht im Repo.
- Ob und wie `maxValue` in der Android-App/einer Oberfläche als Vorbelegung genutzt wurde (App und REST-Schicht liegen nicht in diesem Repo; `checkit-rest` enthält nur einen Test-Controller, `checkit-rest/.../Controller.java:15-26`).
- Rumpf von `DaoJPACheckItSystem.existsClientByName` (`DI:jpa/DaoJPACheckItSystem:47`): Kontext der Mandanteneindeutigkeit.
- Groß-/Kleinschreibung beim Vergleich in der Datenbank (Kollation von PostgreSQL bzw. MySQL, je nach Betrieb des Altsystems).
- Verhalten beim Löschen eines Prüfobjekts, das Bewertungen besitzt (`SQL:167`, kein Code-Pfad dafür).
- Bedeutung von `qmk_critical` (`SQL:150`): im Java-Code nicht verwendet (Suche ohne Treffer).
- Inhalt der binären Excel-Vorlagen `qmerkmale_template.xls`, `verbose_report_template.xls`.
- Leseweise "value = Zahl der in Ordnung befundenen Einheiten" (2.1): aus Spaltenüberschriften "Anzahl/nicht ok/Prozent" abgeleitet, nicht dokumentiert.
- Ordner `dao/jpa/generated/associations` und `.../model` sowie `CheckProfileImpl` nur oberflächlich gelesen (für E3 nachlesen).
- Alle Aussagen betreffen Branch `develop` (`ad4cb30`); ältere/andere Branches wurden nicht betrachtet.
