# Altsystem-Recherche zu Prüfungen und Bewertungen (E4)

Status: Recherche und Vorschläge, nicht entschieden. Stand 2026-12-09. Ergänzt `docs/workflow/E3-pruefprofile/altsystem-profil-modell.md` (dort Abschnitt 3: notwendige Bewertungen) und `docs/workflow/E2-mandanten-schema/altsystem-schema-modell.md`. Nur gelesen: Altsystem `C:\Daten\Ablage\checkit` (Bare-Repo, nur `git show`/`git grep`/`git ls-tree`, nichts ausgecheckt oder geschrieben).

Gelesene Stände:

| Branch | Commit (`git rev-parse`) | Datum des Commits |
|---|---|---|
| `master` | `2fd2d9af5b979332d4b3884ba5604deb12fa6d48` | 2019-12-22 |
| `develop` | `ad4cb30cbf09038b5c7f87b60b3ea3e0ed8a0958` | 2022-09-21 |

Bereits entschieden (Auftraggeber, `roadmap.md` "Vorgaben für E4", `strategy.md` O2/O5/O6) und hier nicht erneut zur Wahl gestellt: Bewertung immer "x von y" mit der Menge einmal je (Prüfobjekt, Prüfmerkmal) und Prüfung; "0 von 3" gültig, "0 von 0" ohne Eintrag; ohne Eingabe "nicht bewertet"; Dezimalwerte; Prüfer ergänzt keine Prüfmerkmale; Prüfung offen oder abgeschlossen (Manager kann wieder öffnen); Offline vertagt; mehrere Schemata je Mandant vertagt. Wo das Altsystem davon abweicht, steht es in Abschnitt 3.6.

## 0. Lesehinweise und Quellen

Der **Fachkern** (Modell, DAO, Tests) ist auf `develop` und `master` fachlich gleich: Der Diff von `JpaCheck`, `JpaRating`, `CheckImpl`, `DaoJPACheck` und `init.sql` besteht nur aus Umbenennungen (`git diff master develop`, gelesen für diese Dateien). Die **Oberflächen** (`checkit-web` Struts/JSP, `checkit-web-vaadin`), die **REST-Schicht** (`checkit-rs-provider`, `checkit-rs-model`) und die **Android-App** (`checkit-mobile-android`) gibt es nur auf `master` (Dateiliste `git ls-tree`). Nur `AbstractPersistentObject` wurde auf `develop` gelesen, weil `master` die Basisklasse aus einer fremden Bibliothek (`de.oopexpert.dao.jpa.entity`) einbindet (`DI:impl/entity/JpaCheck:19`). Pfadkürzel (relativ zum Repo-Wurzelverzeichnis, `master`, wenn nicht anders genannt):

| Kürzel | Pfad |
|---|---|
| `MI` | `checkit-business-model-impl/src/main/java/de/oopexpert/checkit/model/impl/` |
| `PX` | `checkit-business-model-impl/src/main/java/de/oopexpert/checkit/model/proxy/` |
| `MA` | `checkit-business-model-api/src/main/java/de/oopexpert/checkit/model/api/` |
| `DI` | `checkit-business-dao-impl/src/main/java/de/oopexpert/checkit/dao/` (darunter `jpa/`, `impl/entity/`) |
| `SQL` | `checkit-business-dao-impl/skripte/` (`init.sql`, `migrate.sql`) |
| `TST` | `checkit-business-test/src/test/java/de/oopexpert/checkit/test/TestCheckItSystem.java` |
| `RP` | `checkit-business-reporting/src/main/java/de/oopexpert/checkit/VerboseReport.java` |
| `ST` | `checkit-web/src/main/java/de/oopexpert/checkit/struts/` |
| `JSP` | `checkit-web/src/main/webapp/jsp/` |
| `STX` | `checkit-web/src/main/webapp/WEB-INF/classes/struts.xml` |
| `RS` | `checkit-rs-provider/src/main/java/de/oopexpert/checkit/rs/` (`Provider.java`, `ReSTServiceCall.java`) |
| `XSD` | `checkit-rs-model/src/main/resources/checkit-rs-model.xsd` |
| `AN` | `checkit-mobile-android/src/de/oopexpert/checkit/` (`activity/`, `model/persistence/`, `communication/`) |
| `ANR` | `checkit-mobile-android/res/layout/` |

Belege: `Kürzel:Datei:Zeile` oder `Kürzel:Datei:Zeile-Zeile`. **Annahme** bedeutet: aus dem Quelltext geschlossen, aber nicht ausgeführt oder nicht belegt; Abschnitt 12 sammelt, was nicht gelesen wurde. Code-Bezeichner nach Glossar (`strategy.md`, Abschnitt 11), Altname in Klammern.

**Wichtiger Vorbehalt zur Struts-Oberfläche:** Die JSP auf `master` verwendet Eigenschaftsnamen, die es im Modell nicht mehr gibt (`pruefprofil`, `pruefungDatum`, `pMerkmaltyp`, `kategorie`, `pruefobjekt` in `JSP:pruefungenEdit.jsp:61`, `JSP:bewertungenEdit.jsp:129,181,337` gegenüber `MA:Check:17,19`, `MA:Rating:13,15`; Suche nach `pruefungDatum` über `master` findet nur die JSP und eine Android-View-ID). Die Aktionsklassen sind dagegen auf die englischen Namen umgestellt. Ob die Struts-Oberfläche in diesem Stand lief, wurde nicht geprüft (Annahme: Umbenennungsrefactoring ohne Nachzug der JSP). Die Beschreibung der Web-Bedienung in den Abschnitten 2, 3 und 5 gibt deshalb den **beabsichtigten Ablauf** aus Aktionsklassen und JSP wieder. Android und REST sind gegeneinander konsistent und stützen den Ablauf.

## 1. Modell der Prüfung (Frage 1)

### 1.1 Struktur

```
Client (1) -- Check (n) -- n:1 -- CheckProfile (Pflicht) -- n:1 -- CheckSchema   (mittelbar, Schema gehört dem Profil)
Check (1) -- Rating (n);  Rating -- n:1 -- UnitUnderTest, CheckElementType, QualityElement (alle Pflicht)
```

| Befund | Beleg |
|---|---|
| Tabelle `pruefung`: `pfg_id` (Primärschlüssel), `pfg_prf_id` (Profil, Pflicht), `pfg_mdt_id` (Mandant, Pflicht), `pfg_mod_date`, `pfg_bew_mod_date`, `pfg_bew_list_id`; Fremdschlüssel auf Mandant und Profil. **Keine** Spalte für Datum, Prüfer, Status, Name; **kein** Unique-Index | `SQL:init.sql:99-108` |
| Tabelle `bewertung`: `bew_pmt_id`, `bew_pro_id`, `bew_qmk_id`, `bew_pfg_id` (alle Pflicht, mit Fremdschlüsseln), `bew_maxwert bigint`, `bew_wert bigint` (beide Pflicht). **Kein** Unique-Index auf (Prüfung, Prüfobjekt, Prüfmerkmaltyp, Qualitätsmerkmal) | `SQL:init.sql:157-170` |
| `init.sql` ist ein älterer MySQL-Stand (`use checkittest;`, Zeile 1). Die JPA-Klassen verwenden `version`, `mod_date`, `created_date`; `migrate.sql` fügt diese Spalten hinzu und überträgt `pfg_mod_date` nach `created_date` und `mod_date` und entfernt `pfg_mod_date`, `pfg_bew_mod_date`, `pfg_bew_list_id` | `SQL:migrate.sql:131-141,232-239`, `checkit-business-dao-impl/src/main/resources/META-INF/persistence.xml:16-22` (MySQL-Treiber und -Dialekt) |
| Ob ein Fremdschlüssel in einer echten Datenbank besteht, ist **Annahme** (DDL-Stand `init.sql`, kein Beleg für eine gelaufene Datenbank) | - |
| `JpaCheck`: Mandant (`pfg_mdt_id`), Profil (`pfg_prf_id`, `@OneToOne`, aber ohne Unique-Index in der DDL, also fachlich n:1), Bewertungen (`@OneToMany`, `mappedBy`) | `DI:impl/entity/JpaCheck:33-44` |
| `JpaRating`: Prüfung, Prüfmerkmaltyp, Prüfobjekt, Qualitätsmerkmal, `maxWert` und `wert` als **`int`** | `DI:impl/entity/JpaRating:28-53` |
| Fachliche Felder der Prüfung im Modell: nur Mandant, Profil, "Prüfdatum" (`getCheckDate`), Bewertungen. Es gibt **keine** Setter oder Update-Methode für `Check` (`MA:Check:11-23`, `MA:Client` enthält `updateCheckSchema`/`updateCheckProfile` (`:50-53`), aber kein `updateCheck`) | `MA:Check:9-25` |

### 1.2 Datum

- Das "Prüfdatum" ist **kein gespeichertes Feld**, sondern der Änderungsstempel: `getCheckDate()` liefert `new java.sql.Date(getModificationTS())` (`MI:CheckImpl:108-111`); `DaoJPACheck.transfer` setzt den Stempel aus `getLastModified()` (`DI:jpa/DaoJPACheck:99-105`).
- Gesetzt wird der Stempel von `AbstractPersistentObject.initMetaData()` bei `@PrePersist` und `@PreUpdate` als `new Date().getTime()` (Epoche in Millisekunden), `created` einmalig, `lastModified` bei jeder Speicherung (`develop:DI:impl/entity/AbstractPersistentObject:64-74`). Der Test `anlegenPruefung` belegt nur, dass der Stempel nach dem Anlegen größer als ein vorher genommener Zeitpunkt ist (`TST:450-465`).
- **Annahme:** Weil Bewertungen eigene Entitäten sind und die Prüfung nur über die Gegenseite (`mappedBy`) verweist, ändert sich der Stempel der Prüfung beim Bewerten nicht; das Datum bliebe dann der Anlagezeitpunkt. Nicht ausgeführt, die Basisklasse von `master` liegt nicht im Repository. Die Dateinamen der Excel-Ausgabe verwenden denselben Stempel (`ST:BewertungenEdit:453-466`, Format `yyyyMMdd`).
- **Nur Tag oder Zeit?** Der Stempel hat Uhrzeit (Millisekunden). Die Web-Liste formatiert ihn mit `dd.MM.yyyy HH:mm:ss` in der Standardzeitzone der Server-JVM (`ST:model/component/DateUtil:8-11`), also ohne eigene Zeitzonenbehandlung; Zeitzone und Sommerzeit hängen am Server. Der Benutzer **gibt kein Datum ein**; Datum nachträglich zu ändern ist nicht möglich (siehe 1.1, kein Update).
- **Android:** Die App schreibt beim Anlegen `new Date()` formatiert als Text `dd.MM.yyyy hh:mm:ss` in ihre lokale Tabelle (`AN:activity/PruefungActivity:247-251`). `hh` ist das 12-Stunden-Format ohne AM/PM (14:30 und 02:30 sehen gleich aus; Annahme zum Java-Verhalten von `SimpleDateFormat`). Beim Senden wird **kein Datum** übertragen (`XSD:20-28` `RemoteGesamtpruefungType` enthält nur `mandantId`, `pruefprofilId` und die Elemente; `AN:communication/SendRemotePruefungRequest:43-62`). Der Server legt die Prüfung beim Empfang an (`RS:Provider:351`); das Datum der Prüfung auf dem Server ist daher der **Sendezeitpunkt**, nicht der Zeitpunkt der Prüfung.

### 1.3 Eindeutigkeit

Das Altsystem prüft **keine** Eindeutigkeit der Prüfung: Weder Index (`SQL:init.sql:99-108`) noch Anwendungsprüfung (`MI:ClientImpl:127-129` ruft nur den DAO; `DI:jpa/DaoJPAClient:78-92`). Mehrere Prüfungen je Profil und Datum, auch in derselben Sekunde, sind möglich. `createCheck` prüft außerdem nicht, dass das Profil zum Mandanten gehört (kein `checkContext`, anders als bei Bewertungen und `deleteCheckRecursivly`; Annahme: Web und REST beziehen das Profil über den Mandanten, `RS:Provider:348`).

## 2. Ablauf "Prüfung anlegen" (Frage 2)

### 2.1 Web (Struts, Aktion `pruefungenEdit`)

1. Hauptmenü: zwei Schaltflächen "Stammdaten" und "Prüfung"; **keine** Rollenbedingung in der JSP (`JSP:mainMenu.jsp:6,22`).
2. Seite "Prüfungen": links die Liste der Prüfungen des Mandanten, rechts die Liste der Prüfprofile, dazwischen Schaltflächen zum Anlegen und Löschen, darunter die Schaltfläche "Bewertungen" (`JSP:pruefungenEdit.jsp:45-125`). Die Listen sind einfache Auswahlfelder (`size=2`, `:59`); Doppelklick auf eine Prüfung öffnet die Bewertungen (`:64`).
3. Die Prüfungsliste zeigt je Eintrag "Profilname ( Datum )" (`JSP:pruefungenEdit.jsp:61`, Eigenschaftsnamen siehe Vorbehalt in Abschnitt 0). Alle Prüfungen des Mandanten, **ohne Sortierung, Filter oder Suche** (`ST:PruefungenEdit:41-51` füllt die Liste aus `mandant.getChecks()`; `JpaClient` hat kein `@OrderBy`, Suche in der Datei ohne Treffer).
4. Anlegen: Profil in der rechten Liste wählen, Plus drücken. Ohne Profil: "Bitte selektieren Sie zum Anlegen einer Prüfung ein Prüfprofil." (`ST:PruefungenEditAction:42-51`). Mit Profil entsteht **sofort** eine leere Prüfung ohne Datumseingabe, sie wird als ausgewählt gesetzt (`:53-59`). Eine Schaltfläche neben der Profilliste springt zur Profilverwaltung (`JSP:pruefungenEdit.jsp:88-93`, `ST:PruefungenEditAction:87-99`).
5. Die Profilliste ist durch den `ClientProxy` gefiltert: sichtbar sind Profile, auf denen der Benutzer Manager oder Prüfer ist, oder alle, wenn er Administrator des Systems ist (`PX:ClientProxy:43-73`).
6. Der Schutz gegen doppeltes Absenden ist der Struts-Interceptor `tokenSession` (ausgenommen `init`, `download`; `STX:24-34`).

### 2.2 Android

Navigation: Anmelden, Mandant wählen, Prüfprofil wählen (Schaltfläche "Synchronisieren" nur online aktiv, `AN:activity/PruefprofilSelectionActivity:242-246`), danach die Liste der **lokal gespeicherten** Prüfungen dieses Profils mit der Schaltfläche "Neue Prüfung" (`ANR:activity_pruefung_selection.xml:39-46`, `AN:activity/PruefungSelectionActivity:225-233`). Ein Tipp auf eine Prüfung der Liste nimmt sie wieder auf (`:55-77`), ein langer Druck fragt "Möchten Sie die Prüfung wirklich von Ihrem Gerät entfernen?" mit Ja/Nein (`:80-134`). Die Liste zeigt nur das Datum (Text) und einen Senden-Knopf (`ANR:view_db_gesamtpruefung.xml:14-35`) und ist unsortiert (Abfrage ohne `ORDER BY`, `AN:activity/PruefungSelectionActivity:151`).

"Neue Prüfung" startet `PruefungActivity` ohne Prüfungs-ID; dort wird die lokale Prüfung **sofort** in SQLite angelegt (Profil-ID, Datum; `:216-228,241-258`). Hat das Profil keine Prüfobjekte, schließt sich die Aktivität kommentarlos (`:178-194`), die gerade angelegte leere Prüfung bleibt in der lokalen Datenbank zurück (Reihenfolge: Anlegen in `:224`, Prüfung der Prüfobjekte in `:178`; Beobachtung am Code, nicht ausgeführt).

Eine Android-Prüfung wird erst durch "Senden" zu einer Server-Prüfung (2.3). Es gibt keine Vorabprüfung, außer dass das Profil lokal vorhanden sein muss ("Das ausgewählte Prüfprofil existiert noch nicht auf ihrem Gerät. Bitte synchronisieren Sie es.", `AN:activity/PruefprofilSelectionActivity:426-459`).

### 2.3 REST

`POST mandant/{mandantId}/pruefung` mit `viewRemoteGesamtpruefung` (XML): `mandantId`, `pruefprofilId`, je Bewertung `pruefobjektId`, `pMerkmaltypId`, `qualitaetsmerkmalId`, `wert` (double), `maxwert` (double) (`XSD:20-39`). Der Server legt **eine neue Prüfung** an und je Element `createRating` (`RS:Provider:335-370`); Prüfobjekt, Prüfmerkmaltyp und Qualitätsmerkmal werden über Schema und Profil aufgelöst (`:357-359`). Es gibt **keine Prüfungs-ID oder Idempotenzkennung** im Auftrag, keine Antwort mit Inhalt (`return null`, `:365`), keine eigene Transaktionssteuerung in der Aufrufhülle (`RS:ReSTServiceCall:17-41`), und jeder Fehler außer `SecurityException` wird zu "500" ohne Meldung (`:29-35`). Wiederholtes Senden erzeugt eine zweite Prüfung.

Weitere REST-Endpunkte für die App: Mandantenliste (`GET mandanten`, `RS:Provider:219-250`), Profilliste (`GET mandant/{id}/pruefprofile`, `:181-216`), ein Profil mit allen notwendigen Bewertungen samt Standardwert des Prüfmerkmals (`GET mandant/{id}/pruefprofil/{id}`, `:65-178`, Standardwert `:120-130,153-159`).

### 2.4 Wer darf anlegen

Siehe Abschnitt 9: Im Modell gibt es **keine** Rechteprüfung für das Anlegen. Faktisch gilt: Wer den Mandanten und ein Profil sieht, kann eine Prüfung anlegen.

## 3. Ablauf "Bewertung erfassen" (Frage 3)

### 3.1 Web (Aktion `bewertungenEdit`, Zustandsautomat mit drei Zuständen)

Die Seite hat drei Zustände (`ST:BewertungenEdit:28-30`), die Aktion hält sie in der Sitzung (`ST:BewertungenEditAction:30-34,383-392`):

1. **Prüfobjekt wählen** (`selectPruefobjekt`): Liste aller Prüfobjekte des **Schemas** (nicht nur derer, die das Profil verlangt: `ST:BewertungenEdit:85`) mit Suchfeld. Die Suche zerlegt den Text an Leerzeichen, vergleicht **ohne Groß-/Kleinschreibung** und trifft, wenn **irgendein** Teil im Prüfobjektnamen oder im Kategorienamen vorkommt (`ST:BewertungenEdit:197-273`); das erste Ergebnis wird vorgewählt und fokussiert, bei keinem Treffer: "Keine Prüfobjekte entsprechen dem Suchkriterium." (`ST:BewertungenEditAction:110-127`). Tastatur: Enter im Suchfeld sucht, Enter in der Liste wählt, Esc springt ins Suchfeld (`JSP:bewertungenEdit.jsp:6-22`).
2. **Qualitätsmerkmal wählen** (`selectQualitaetsmerkmal`): Liste "Prüfmerkmaltyp - QM-Typ" (`JSP:bewertungenEdit.jsp:181`), eingeschränkt auf Qualitätsmerkmale der **Kategorie des Prüfobjekts** (`ST:BewertungenEdit:181-191`) und **ohne die für dieses Prüfobjekt schon bewerteten** (`:174-177`). Das erste wird vorgewählt (`ST:BewertungenEditAction:143-149`). Ohne Prüfobjekt: "Bitte selektieren Sie ein Prüfobjekt." (`:133-136`).
3. **Bewerten** (`qualitaetBewertung`): zwei Textfelder "Akt. Wert" und "Max. Wert" mit der Einheit des Prüfmerkmaltyps dahinter (`ST:BewertungenEdit:64-65`, `JSP:bewertungenEdit.jsp:285-305`). Enter im ersten Feld springt ins zweite, Enter im zweiten speichert, Esc geht einen Schritt zurück (`:32-46`). **Vorbelegung:** "Max. Wert" nur aus dem vorhandenen Prüfmerkmal (`ST:BewertungenEdit:136-147`), "Akt. Wert" leer.

Nach dem Speichern geht die Seite zurück zur Qualitätsmerkmal-Liste desselben Prüfobjekts (`ST:BewertungenEditAction:351`, `:162-180`). Unter den Eingaben steht die Liste der Bewertungen (während der Auswahl des Qualitätsmerkmals nur die des gewählten Prüfobjekts, `ST:BewertungenEdit:94-96,151-165`) mit der Zeile "Prüfobjekt - Prüfmerkmaltyp - QM-Typ Wert/Max Einheit ( Anteil % )" (`JSP:bewertungenEdit.jsp:333-339`, Formatierung `#.##` in `ST:BewertungenEditAction:458-460`).

**Validierung im Web** (`ST:BewertungenEditAction:318-338,408-432`):

| Eingabe | Verhalten |
|---|---|
| Wert und Max | nur `Double.parseDouble`; Fehler bei Nicht-Zahl (z. B. Komma als Dezimaltrenner: "1,5" scheitert) |
| negativ, `NaN`, `Infinity`, `1e3`, Wert größer als Max, Max gleich 0 | **nicht geprüft** (Java akzeptiert diese Eingaben, keine weitere Prüfung im Web und im Modell) |
| leer | `NumberFormatException`, also dieselbe Meldung wie bei Unsinn |
| Meldungen | "Bitte geben geben Sie einen korrekten aktuellen Wert ein." und "... einen korrekten maximalen Wert ein." (`:322,332`, mit Tippfehler) |
| Dezimalwerte | werden angenommen, aber beim Speichern abgeschnitten (3.4) |

### 3.2 Android (`PruefungActivity`)

Ein Bildschirm zeigt: Mandant, Schema, Profil (`ANR:activity_pruefung.xml:32-56`), das **Prüfobjekt** (groß, antippbar, mit Zähler "(i/n)", `:64-88`, `AN:activity/PruefungActivity:737-742`), eine **Zeile mit dem Eingabefeld für die Menge**, der Einheit, dem Namen des Prüfmerkmaltyps und dem Zähler "(i/n)" der Prüfmerkmale (`ANR:activity_pruefung.xml:91-139`, `AN:activity/PruefungActivity:729-735`) und darunter die **Liste der Qualitätsmerkmaltypen** dieses Prüfmerkmals mit je einem Wert (`ANR:activity_pruefung.xml:146-158`, `ANR:view_einzelpruefung.xml:9-35`).

- **Reihenfolge:** Prüfobjekt (Dialog "Prüfobjekt auswählen ...", Liste nach Namen, `AN:activity/PruefungActivity:814-840`) -> Prüfmerkmal (**Wischen** nach links oder rechts mit Schwelle 50, zyklisch, `:85-103,658-697,935-950`) -> Menge einmal oben, dann je Qualitätsmerkmal ein Wert. Beim Öffnen steht die App immer auf dem ersten Prüfobjekt und ersten Prüfmerkmal (`:231-233,302-304`), auch bei Wiederaufnahme.
- **Eingabe:** Die Menge ist ein Feld mit `inputType=numberDecimal` und `selectAllOnFocus` (`ANR:activity_pruefung.xml:99-105`). Ein Wert wird **nicht in der Liste** getippt: Tipp auf die Zeile öffnet einen Dialog "Einzelprüfung" mit einem Zahlenfeld (50 dp breit, `numberDecimal`), "Übernehmen" und "Abbrechen" (`ANR:view_einzelpruefung_dialog.xml:17-60`, `AN:activity/PruefungActivity:116-168`). Je Wert also: Zeile tippen, Zahl tippen, "Übernehmen" tippen. Ein leeres Feld ergibt "kein Wert" (`:155-159`).
- **Menge, Reihenfolge und Standard:** Die Menge wird aus dem Standardwert des Prüfmerkmals vorbelegt, sofern der Server einen mitgab (`:387-391`, `:747-755`, Format `0.##`). Das Altsystem erzwingt **zuerst die Menge**: Ohne Menge darf kein Wert gespeichert werden ("Es wurde keine Grundgesamtheit angegeben.", `:643-651`).
- **Validierung (nur in der App, vor dem Speichern beim Weiterwischen oder Objektwechsel; `:615-655`):** kein Wert unter 0 ("Als Prüfungsergebnis sind keine negativen Werte erlaubt.", `:629-631`); kein Wert über der Menge ("Mindestens ein Prüfungsergebis übersteigt die Anzahl der Grundgesamtheit.", `:635-641`, Tippfehler); Wert 0 und Menge 0 sind zulässig (keine Prüfung dagegen). Ein auskommentierter Block hätte verlangt, dass **alle** Werte eines Prüfmerkmals gefüllt sind ("Mindestens eine Prüfung wurde nicht ausgeführt.", `:619-625`); er ist abgeschaltet, unvollständige Eingabe ist also gewollt. Bei Verstoß erscheint ein Dialog "Die Prüfungen sind inkonsistent. ..." (nicht abbrechbar durch Zurück, nur "Ok", `:911-932`), die Navigation findet nicht statt.
- **Speichern:** automatisch bei jedem Wischen, Prüfobjektwechsel und in `onDestroy` (`:581-612,658-697,872-889,802-811`); es gibt keine Schaltfläche "Speichern". Ein leerer Wert **löscht** den lokalen Eintrag (`:470-474`), ein gefüllter legt ihn an oder aktualisiert ihn (`:457-488`). Die Menge wird dabei als Spalte der heruntergeladenen Profildaten gespeichert (`:597`, siehe L10).
- **Tippaufwand** (Rechnung aus dem Layout, nicht gemessen): je Prüfmerkmal mit m Qualitätsmerkmalen 1 Zahl (Menge, falls ohne Standard) plus m mal drei Interaktionen (Zeile, Ziffern, "Übernehmen") plus 1 Wischen.

### 3.3 REST und Modell: erneutes Bewerten

`Check.createRating(qualityElement, checkElementType, unitUnderTest, value, adHocMaxValue)` (`MI:CheckImpl:33-56`):

1. Kontextprüfung: Qualitätsmerkmal gehört zum Profil der Prüfung (`:43`, `:60-66`), Kategorie des Prüfobjekts passt zur Zuordnung des Qualitätsmerkmals (`:44`, `:69-75`), Prüfobjekt gehört zum Schema (`:45`, `:78-84`); sonst `WrongContextException` (Tests `TST:621,655,689`).
2. Existiert schon eine Bewertung für **(Prüfung, Qualitätsmerkmal, Prüfmerkmaltyp, Prüfobjekt)** (`DI:jpa/DaoJPACheck:59-96`), wird sie **gelöscht und neu angelegt** (`MI:CheckImpl:47-53`); die Bewertung bekommt eine neue ID (Test `ueberschreibenBewertung`: `assertFalse(bewertung1.equals(bewertung2))`, `TST:595-617`). Es gibt keine Historie.
3. **Pflichtfelder:** Wert und Max als `Double`, die DAO-Schnittstelle nimmt `double` (`DI:jpa/DaoJPACheck:36-37`): ein `null` würde beim Auspacken eine Ausnahme auslösen (Annahme aus den Typen). Das Modell prüft weder Vorzeichen noch Wert gegen Max (der Test legt Wert 20 bei Max 2 an, `TST:585`).
4. Im Web ist erneutes Bewerten nur über **Löschen und Neuanlegen** erreichbar, weil bereits bewertete Qualitätsmerkmale aus der Auswahl verschwinden (`ST:BewertungenEdit:174-177`); in REST und Modell überschreibt `createRating` selbst.

### 3.4 Dezimalwerte im Altsystem

Die Schnittstellen rechnen mit `double` (`MA:Check:11`, `MA:Rating:7,17`, `XSD:36-37`), die **Speicherung aber ganzzahlig**: `DaoJPACheck.createRating` schneidet mit `(int) maxValue` und `(int) value` ab (`DI:jpa/DaoJPACheck:47,50`), `JpaRating` hält `int` (`DI:impl/entity/JpaRating:48-53`), die Spalten sind `bigint` (`SQL:init.sql:162-163`). Auch der Standardwert des Prüfmerkmals ist `long` (`DI:impl/entity/JpaCheckElement:33-34`, `SQL:init.sql:136`). Eine Eingabe "2.5" wird still zu 2. Die Entscheidung "Werte sind Dezimalzahlen" ist also ein **Neubau**, kein Erbe (ergänzt die Annahme in `roadmap.md`, das Altsystem "rechne mit double": im Modell ja, in der Datenhaltung nein).

### 3.5 Menge je Bewertung im Altsystem

Das Altsystem speichert die Menge **je Bewertung** (`bew_maxwert`, `SQL:init.sql:162`). Auf dem Weg dorthin gibt es zwei verschiedene Abläufe: im Web wird die Menge **bei jeder Bewertung neu getippt** (`JSP:bewertungenEdit.jsp:285-305`, ein Prüfmerkmal mit drei Qualitätsmerkmalen verlangt also dreimal dieselbe Zahl); in Android wird sie **einmal je Prüfmerkmal** eingegeben und beim Senden an jede Bewertung kopiert (`AN:communication/SendRemotePruefungRequest:77-81`).

### 3.6 Abgleich mit den bereits getroffenen Entscheidungen

| Entscheidung (Auftraggeber) | Altsystem |
|---|---|
| Bewertung immer "x von y" | Web: Wert und Max frei je Bewertung (`JSP:bewertungenEdit.jsp:285-305`), keine Pflichtbeziehung; Android: y vor x erzwungen (`AN:activity/PruefungActivity:643-651`) |
| y einmal je (Prüfobjekt, Prüfmerkmal) und Prüfung | Android lokal ja (aber im Profil-Cache, L10), Server nein (`bew_maxwert` je Bewertung) |
| "0 von 3" gültig | Web und Android erlauben 0 (kein Verbot). Android: ein **leeres** Feld löscht, 0 speichert (`:470-474`) |
| "0 von 0" ohne Eintrag | Altsystem **erzeugt** den Eintrag (Android lässt Wert 0 bei Menge 0 zu, `:629-641`); Folge im Bericht: Anteil 0/0 ergibt `NaN` (`RP:403`), im Q-Index zählt der Eintrag als volle Gewichtung (`RP:277-281` greift bei `0 < 0` nicht, also Zweig `else`) |
| ohne Eingabe "nicht bewertet" | ja: kein Eintrag (Web) bzw. gelöschter Eintrag (Android, `:470-474`) |
| Dezimalwerte | Schnittstelle ja, Speicherung ganzzahlig (3.4) |
| Prüfer ergänzt keine Prüfmerkmale | Web **ergänzt** implizit (`ST:BewertungenEditAction:343-349`, der eingegebene Max wird Standard), Android und REST nie (`RS:Provider:353-363` ruft nur `createRating`) |
| Prüfung offen/abgeschlossen | **kein Status** (`SQL:init.sql:99-108`, `MA:Check:9-25`) |
| Standard vorbelegt, Prüfer überschreibt oder zählt | Web und Android belegen aus dem Standard vor (`ST:BewertungenEdit:136-147`, `AN:activity/PruefungActivity:387-391`); fehlt er, bleibt das Feld leer |
| mehrere Schemata (Prüfung hält mittelbar sein Schema) | Prüfung -> Profil Pflicht (`SQL:init.sql:101,107`), Profil -> Schema Pflicht (E3); fehlende Bewertungen werden live über `check.getCheckProfile().getCheckSchema()` berechnet (`MA:help/MissingRatingsCollector:30-32`), nichts wird an der Prüfung festgehalten |

## 4. Fehlende Bewertungen (Frage 4)

### 4.1 Berechnung

`MissingRatingsCollector(Check)` rechnet alle notwendigen Bewertungen des Profils aus (Vorschrift in E3, Abschnitt 3.1: `MA:help/MissingRatingsCollector:105-132`) und zieht die erfassten Bewertungen ab (`:61-80`). Der Abzug vergleicht **nur (Prüfmerkmaltyp, Qualitätsmerkmal)**, **nicht das Prüfobjekt**, und entfernt je erfasster Bewertung den **ersten** passenden Eintrag (`:71-74`, danach `break`): Wurde "WC 2 / Sauberkeit / sichtbar sauber" bewertet, verschwindet in der Liste der Eintrag für "WC 1" mit denselben Typen (Annahme zur Reihenfolge: erste passende Position), obwohl WC 1 noch fehlt. Die **Anzahl** stimmt, die **Zuordnung** nicht.

`MissingRating.equals` vergleicht die drei IDs korrekt (`MA:help/MissingRating:43-60`); `hashCode` bildet das **Produkt** der drei IDs (`:64-74`), das kollidiert (2*3*1 = 1*6*1). Eine Verwendung in Hash-Strukturen wurde nicht gesucht. Das Altsystem nutzt `Check.getMissingRatings()` **nirgends in Web oder App**: Aufrufer sind nur der Test (`TST:1763`), die Profilvariante für REST (`MI:CheckProfileImpl:195-196`, `RS:Provider:89`) und die Definition (`MI:CheckImpl:141-144`). Die Web-Aktion verwendet den Collector nur, um `getExistingRatings()` zu bekommen (`ST:BewertungenEdit:75-77`).

### 4.2 Darstellung

- **Web:** Es gibt **keine Liste fehlender Bewertungen**. Die einzige Annäherung ist die Qualitätsmerkmal-Liste je Prüfobjekt, aus der schon bewertete verschwinden (3.1, Schritt 2): "noch offen" ist implizit, ein Fortschritt oder eine Summe wird nicht angezeigt. Die Auswahl des nächsten Prüfobjekts bleibt manuell (Liste mit Suche); es gibt keinen Sprung zum "nächsten Fehlenden".
- **Android:** Auch hier keine Liste fehlender Bewertungen. Die Prüfobjekte kommen aus den notwendigen Bewertungen (`AN:activity/PruefungActivity:317-347`, also **nur Prüfobjekte, die das Profil verlangt**, nach Namen sortiert), je Prüfobjekt die Prüfmerkmale (`:350-372`). Zeile für Zeile bleibt ein leerer Wert sichtbar leer; es gibt nur die Zähler "(i/n)" (`:729-743`), aber keine Kennzeichnung "vollständig" oder "offen".
- Beide Oberflächen blenden also die Eigenschaft "Prüfung vollständig" nicht ein; das Altsystem hatte dafür **keinen Mechanismus**, obwohl die Nutzenhypothese in `strategy.md` (Abschnitt 3) genau das verspricht.

### 4.3 Schemaänderung nach Prüfungsbeginn

| Änderung | Wirkung im Altsystem | Beleg |
|---|---|---|
| neues Prüfobjekt im Schema | erscheint sofort in der Web-Prüfobjektliste und in der Berechnung fehlender Bewertungen (live) | `ST:BewertungenEdit:85`, `MA:help/MissingRatingsCollector:107` |
| Prüfobjekt löschen | **keine fachliche Prüfung** auf Bewertungen: `deleteUnitUnderTestRecursively` löscht Prüfmerkmale und das Objekt (`MI:CheckSchemaImpl:136-150`), Referenzprüfung nur für Kategorien und Prüfmerkmaltypen (`:163-217`); bleibt höchstens der Fremdschlüssel `fk_bew_pro` (`SQL:init.sql:167`, Annahme zum Datenbankstand) | - |
| Qualitätsmerkmal ("Haken") aus dem Profil entfernen | **blockiert**, sobald eine Bewertung darauf zeigt (`DeleteReferenceIntegrityException`) | `MI:CheckProfileImpl:155-176`, `DI:jpa/DaoJPACheckProfile:114-140` |
| Profil löschen | blockiert durch Prüfungen | `MI:ClientImpl:312` |
| Android nach erneuter Profil-Synchronisierung | die lokalen Zeilen "notwendige Prüfungen" werden **gelöscht und mit neuen `_id` eingefügt** (`AN:activity/PruefprofilSelectionActivity:344-356`); lokale Werte verweisen über `notwendige_pruefung_id` auf die alten `_id` (`AN:activity/PruefungActivity:437-439,459`, Spalte `_id` mit `autoincrement`: `AN:model/persistence/CheckItMobileDatabaseUtil:85`): bereits eingegebene Werte werden danach nicht mehr gefunden (Annahme aus dem Code, nicht ausgeführt) | - |

## 5. Löschen, Ändern, Listen und Filter (Frage 5)

- **Prüfung löschen:** `Client.deleteCheckRecursivly(check)` prüft nur den Mandantenkontext, löscht jede Bewertung einzeln und dann die Prüfung (`MI:ClientImpl:330-341`, `MA:Client:40`). Es gibt **keine Rechteprüfung** und keine Referenzprüfung (Abschnitt 9). Web: Papierkorb-Schaltfläche **ohne Bestätigung** (kein Bestätigungsdialog in den JSP; Suche nach `confirm` in `JSP/*.jsp` ohne Treffer; `JSP:pruefungenEdit.jsp:100-105`, `JSP:applicationBase.jsp:28-31` reicht direkt ab); ohne Auswahl: "Bitte selektieren Sie die zu löschende Prüfung." (`ST:PruefungenEditAction:26-39`). Der Test `loeschePruefungRekursiv` hat **keine Assertion** (`TST:1615-1641`).
- **Bewertung löschen:** `Check.deleteRating` prüft den Kontext und löscht (`MI:CheckImpl:116-123`, `DI:jpa/generated/DaoBaseJPACheck:70-83`). Web: Papierkorb neben der Bewertungsliste, ohne Bestätigung (`ST:BewertungenEditAction:56-69`, `JSP:bewertungenEdit.jsp:342-348`). Android: ein leeres Wertfeld entfernt die lokale Bewertung (`AN:activity/PruefungActivity:470-474`).
- **Lokal löschen (Android):** langer Druck mit Bestätigung, entfernt Prüfung und Werte vom Gerät (`AN:activity/PruefungSelectionActivity:80-134`); eine bereits gesendete Prüfung auf dem Server bleibt.
- **Nachträglich ändern:** Datum und Profil einer Prüfung sind **nicht änderbar** (kein Update-Pfad, 1.1). Bewertungen sind jederzeit änderbar (Überschreiben, 3.3). Eine Sperre für "alte" oder "abgeschlossene" Prüfungen gibt es nicht.
- **Listen und Filter:** Prüfungen je Mandant in einer Liste ohne Sortierung, Suche, Filter, Zeitraum (4.2 zu `ST:PruefungenEdit:41-51`). Prüfobjekte in der Bewertungsseite: Textsuche (3.1). Android: Prüfungen je Profil, nur lokal.

## 6. Anzeige und Auswertung während der Erfassung (Frage 6)

- **Zahlen während der Erfassung:** Web zeigt je erfasster Bewertung "Wert/Max Einheit ( Anteil % )" (`JSP:bewertungenEdit.jsp:337`, Anteil = `RatingImpl.getAnteilRealRelativ()` = Wert/Max, `MI:RatingImpl:69-77`; bei Max 0 ergibt die Division `NaN` oder unendlich, die Anzeige wurde nicht geprüft). **Keine** Gesamtsumme, **kein** Fortschritt, **kein** Q-Index. Android zeigt die Zähler "(i/n)" für Prüfobjekt und Prüfmerkmal und die Menge/Werte des aktuellen Bildschirms, sonst nichts.
- **Excel-Ausgabe aus der Bewertungsseite:** Link "Download" erzeugt den ausführlichen Bericht (`JSP:bewertungenEdit.jsp:350`, `ST:BewertungenEdit:470-487`, `RP:49-53`), Tabelle je Prüfobjekt mit den Spalten Prüfmerkmaltyp, Einheit, Qualitätsmerkmaltyp, **Anzahl** (= Max), **nicht ok** (= Max minus Wert), **Prozent** (`RP:314-326,387-406`). Gehört fachlich zu E5.
- **Ergebnisformel grob (E5/O6, nicht Gegenstand von E4):** Je Prüfobjekt Q-Index = Summe(Gewichtung * Anteil) / Summe(Gewichtung) über alle notwendigen Bewertungen (`RP:260-296`): Anteil = Wert/Max, bei Wert größer oder gleich Max volle Gewichtung (`:277-281`, Übererfüllung wird gedeckelt). **Eine fehlende Bewertung zählt als vollständig erfüllt**: Zweig `else` addiert die volle Gewichtung zu den erreichten Punkten (`RP:282-284`). Weitere Besonderheit: Ist für eine Zuordnung kein Qualitätsmerkmal angelegt, bricht die Schleife mit `break` ab, statt mit der nächsten Zuordnung fortzufahren (`RP:267-268`, Kommentar des Autors "TODO: null??????"); die Summe der möglichen Punkte 0 ergäbe `NaN` (`:296`).

## 7. Mobile Besonderheiten (Frage 7)

| Thema | Befund | Beleg |
|---|---|---|
| Plattform | native Android-App, `minSdkVersion` 8, `targetSdkVersion` 17 | `AN:AndroidManifest.xml:8-9` |
| Ausrichtung | Hochformat fest | `AN:activity/PruefungActivity:73` |
| Eingabeelemente | Menge: Zahlenfeld; Werte: Dialog mit Zahlenfeld, "Übernehmen"/"Abbrechen"; Prüfobjektwahl: Dialog mit Liste; Prüfmerkmalwechsel: Wischgeste mit Flip-Animation | `ANR:activity_pruefung.xml:99-105`, `ANR:view_einzelpruefung_dialog.xml:17-60`, `AN:activity/PruefungActivity:814-840,935-950` |
| Tastatur | `numberDecimal` für Menge und Wert (Dezimaltrenner je nach Gerätesprache; nicht geprüft) | `ANR:activity_pruefung.xml:104`, `ANR:view_einzelpruefung_dialog.xml:23` |
| Navigation | Mandant -> Profil -> Prüfungsliste -> Prüfung; Zurück über Systemtaste; Wischen zyklisch (vom letzten zum ersten Prüfmerkmal) | `AN:activity/PruefungActivity:667-669,688-690` |
| Wiederaufnahme | lokale Prüfung antippen; **Position wird nicht gemerkt** (immer erstes Prüfobjekt, erstes Prüfmerkmal) | `AN:activity/PruefungSelectionActivity:55-77`, `AN:activity/PruefungActivity:231-233,302-304` |
| Zwischenspeicher | **ja**: lokale SQLite-Datenbank `checkit` (Version 1, `onUpgrade` leer) mit den Tabellen `login`, `pruefprofil`, `notwendigePruefung`, `gesamtpruefung`, `pruefung`; automatisches Speichern bei jedem Wechsel und beim Beenden | `AN:model/persistence/CheckItMobileDatabaseUtil:12-29,36-105`, `AN:activity/PruefungActivity:581-612,802-811` |
| Offline | Prüfen ohne Netz möglich, wenn das Profil vorher synchronisiert wurde; Synchronisieren nur online (Knopf deaktiviert); Anmeldung offline über lokal gespeicherte Zugangsdaten (Klartext) | `AN:activity/PruefprofilSelectionActivity:242-246`, `AN:activity/LoginActivity:70-89,158-167,210-214` |
| Senden | manuell je Prüfung, nur Einträge mit Wert, als XML-POST; Antwort wird **nicht ausgewertet**, `IOException` nur auf der Konsole ausgegeben, `gesamtpruefung_server_id` wird nirgends geschrieben (nur gelesen), eine gesendete Prüfung sieht aus wie eine ungesendete | `AN:communication/SendRemotePruefungRequest:39-65`, `AN:activity/PruefungSelectionActivity:246-285` (Zeile 283: Antwortvariable ungenutzt; `:265-268`), Suche nach `gesamtpruefung_server_id` |
| Mobile Web-Seiten | keine eigenen: Struts und Vaadin sind Desktop-Oberflächen mit Auswahllisten, Tastatursteuerung (Enter/Esc) und kleinen Piktogramm-Schaltflächen (`JSP:bewertungenEdit.jsp:6-46`); Vaadin hat keine Dateien für Prüfungen oder Bewertungen (Dateiliste `git ls-tree`) | - |

**Nachweislich umständlich** (aus dem Code, keine Nutzerrückmeldung gefunden): (1) drei Interaktionen je Wert (Zeile, Ziffern, "Übernehmen"); (2) die Menge muss vor jedem Wert stehen, sonst Fehlerdialog, der sich nur mit "Ok" schließen lässt (`:643-651,911-932`); (3) kein Fortschritt, keine Sicht auf fehlende Werte, immer Start bei Prüfobjekt 1; (4) der Autor hat die Prüfobjektwechsel per Wischen auskommentiert und durch einen Auswahldialog ersetzt (`:501-578`, Annahme: weil Wischen in zwei Dimensionen unbequem war); (5) die Pflicht "alle Werte eines Prüfmerkmals ausfüllen" wurde wieder entfernt (`:619-625`). Viele `TODO Auto-generated`-Marker in den Android-Klassen zeigen unfertigen Code (`AN:activity/PruefungSelectionActivity:266`, `AN:model/persistence/DBPruefprofil:38,51,58,71,78,91`, `AN:communication/Request:62,65`).

## 8. Altlasten und Fehler (Frage 8)

Empfehlung "nicht übernehmen" gilt, wenn nicht anders vermerkt.

| Nr. | Befund | Beleg | Neuaufbau |
|---|---|---|---|
| L1 | Keine serverseitige Wertprüfung: negativ, Wert größer Max, Max 0, `NaN` und `Infinity` gehen durch; Android prüft nur in der App | `MI:CheckImpl:33-56`, `ST:BewertungenEditAction:408-432`, `TST:585` | Server prüft 0 <= x <= y, endlich, Menge >= 0; Feldfehler mit Code (T1/T2) |
| L2 | Dezimalwerte werden still abgeschnitten (`(int)`-Cast, `int`/`bigint`), obwohl `double` übertragen wird | `DI:jpa/DaoJPACheck:47,50`, `DI:impl/entity/JpaRating:48-53`, `SQL:init.sql:162-163` | `numeric` mit fester Skala; Migration von `integer` ist in E3 (US-3.11) für den Standard schon geschnitten |
| L3 | y je Bewertung (`bew_maxwert`) | `SQL:init.sql:162` | Menge einmal je (Prüfobjekt, Prüfmerkmal) und Prüfung (entschieden) |
| L4 | Abzug fehlender Bewertungen ohne Prüfobjekt, erster Treffer; Produkt-`hashCode` | `MA:help/MissingRatingsCollector:71-74`, `MA:help/MissingRating:64-74` | vollständiger Schlüssel (Prüfobjekt, Typ, Qualitätsmerkmal); Differenz als Mengen |
| L5 | Prüfdatum ist der Änderungsstempel, nicht eingebbar; Web-Anzeige in Serverzeitzone; Android: Text im 12-Stunden-Format ohne AM/PM, Datum wird nicht gesendet | `MI:CheckImpl:108-111`, `ST:model/component/DateUtil:8-11`, `AN:activity/PruefungActivity:247`, `XSD:20-28` | eigenes Feld `date` (Datum), getrennt vom Anlage-/Änderungsstempel; F-E4-1 |
| L6 | Kein Schutz gegen doppeltes Senden: REST legt bei jedem Aufruf eine neue Prüfung an, keine Prüfungs-ID, kein Rückgabewert, Fehler als "500" ohne Text; App wertet die Antwort nicht aus und markiert nichts als gesendet | `RS:Provider:335-370`, `RS:ReSTServiceCall:29-35`, `AN:activity/PruefungSelectionActivity:265-268,283` | eindeutig erkennbare, wiederholbare Schreibvorgänge (Vorgabe O2); Fehlerform mit Code |
| L7 | Keine Rechteprüfung für Prüfung und Bewertung; Mandantenzugehörigkeit des Profils wird bei `createCheck` nicht geprüft | `MI:ClientImpl:127-129`, Abschnitt 9 | Mandantenfilter und Rechte zentral (S-AUTH), Profil-Mandant-Prüfung im Dienst |
| L8 | Löschen ohne Bestätigung und ohne Eigentümer; Löschtest ohne Assertion | `JSP:pruefungenEdit.jsp:100-105`, `TST:1615-1641` | Bestätigungsdialog mit Anzahl der Bewertungen; Regeln nach F-E4-4 bis -6 |
| L9 | Prüfer ergänzt Prüfmerkmal implizit beim Bewerten | `ST:BewertungenEditAction:343-349` | entschieden: nicht übernehmen |
| L10 | Android: Die Menge steht in der Profil-Kopie (`notwendigePruefung.pruefmerkmal_maxwert`), nicht in der Prüfung: eine Änderung wirkt auf **alle** lokalen Prüfungen desselben Profils und wird bei jeder neuen Prüfung als Vorbelegung übernommen; Profil-Synchronisierung löscht und fügt neu ein, lokale Werte verlieren den Bezug | `AN:activity/PruefungActivity:597`, `AN:activity/PruefprofilSelectionActivity:344-356` | Menge gehört zur Prüfung (entschieden); lokaler Entwurf hält Standard und Eingabe getrennt |
| L11 | Android: `onDestroy` speichert ohne die Inkonsistenzausnahme zu fangen (Absturz beim Verlassen mit ungültiger Eingabe, Eingaben des Bildschirms gehen verloren); leere Prüfung bleibt zurück, wenn das Profil keine Prüfobjekte hat | `AN:activity/PruefungActivity:802-811,581-583,178-194,216-224` | Fehler nie beim Verlassen schlucken oder werfen; ungültige Eingaben bleiben im Entwurf mit Feldfehler |
| L12 | Zugangsdaten im Klartext in der lokalen Datenbank, SQL per String-Verkettung (Einschleusung möglich); REST: `GET login` meldet mit fest verdrahtetem `admin`/`admin` an | `AN:activity/LoginActivity:158-167,210-214`, `AN:model/persistence/CheckItMobileDatabaseUtil:40-43`, `RS:Provider:253-286` | HttpOnly-Cookie und CSRF (Architekturregel); keine Zugangsdaten im Browser |
| L13 | Fehlertexte: Tippfehler ("geben geben", "Prüfungsergebis"), eine Meldung für leere und falsche Eingabe | `ST:BewertungenEditAction:322,332`, `AN:activity/PruefungActivity:638` | i18n-Texte mit konkretem Anlass (leer, keine Zahl, zu groß) |
| L14 | Excel-Bericht: `break` statt `continue`, `NaN` bei Summe 0, fehlend zählt als erfüllt, Übererfüllung gedeckelt | `RP:267-268,277-284,296` | Formel erst in E5 (O6); hier nur zur Kenntnis |
| L15 | `CheckItSystemProxy.getClients` ruft `iterator.next()` einmal vor der Schleife und in der Schleife nie: für Nicht-Administratoren mit mehreren Mandanten würde der erste Mandant dauernd geprüft (Endlosschleife oder `IllegalStateException` beim zweiten `remove`); mit genau einem Mandanten bleibt die Liste ungefiltert (Beobachtung am Code, nicht ausgeführt) | `PX:CheckItSystemProxy:33-48` | Mandantenzugriff über die Sicherheitsbibliothek (E2) |
| L16 | Listen ohne Sortierung und Filter (Prüfungen je Mandant) | `ST:PruefungenEdit:41-51` | sortiert nach Datum absteigend, Filter nach Profil und Status |
| L17 | Web hält Auswahl und Bearbeitungszustand in der Sitzung (`currentEditState`, ausgewählte Prüfung): zwei Browser-Tabs derselben Sitzung kollidieren (Annahme) | `ST:BewertungenEditAction:30-34,222-266` | Adressen tragen die Prüfung; kein Server-Zustand für Auswahl |
| L18 | Prüfung hält keine Prüfer-Angabe (keine Spalte, kein Feld) | `SQL:init.sql:99-108`, `MA:Check:9-25` | je nach F-E4-3: Ersteller speichern |

## 9. Rollen und Rechte (Frage 9)

**Rollen:** Es gibt drei Rollen `CheckIt Manager`, `CheckIt Administrator`, `CheckIt Prüfer` (`MA:CheckItRoles:5-7`, angelegt in `MI:CheckItSystemImpl:226-228`). Gesichert sind nur `CheckItSystem`, `Client` und `CheckProfile` (`MA:CheckItSystem:12`, `MA:Client:17`, `MA:CheckProfile:14` erben `SecuredObject`); **`Check` und `Rating` nicht** (`MA:Check:9`, `MA:Rating:5`).

**Wo geprüft wird** (Suche nach `hasPermission` über `master`: nur diese Stellen):

| Stelle | Regel | Beleg |
|---|---|---|
| Mandantenliste | Administrator des Systems sieht alle, sonst nur Mandanten mit Rolle Manager oder Prüfer (siehe Fehler L15) | `PX:CheckItSystemProxy:33-48` |
| Profil anlegen | Manager auf dem Mandanten oder Administrator des Systems | `PX:ClientProxy:34-37` |
| Profilliste | sichtbar bei Manager **auf dem Profil**, Administrator des Systems oder Prüfer **auf dem Profil** | `PX:ClientProxy:64-68` |
| Anmeldung | Administrator -> Admin-Menü; sonst bei genau einem Mandanten mit Managerrecht direkt in dessen Hauptmenü, sonst Mandantenauswahl | `ST:CheckItLoginAction:87-110` |

Prüfer sind im Altsystem je **Profil** zugeordnet (`ST:PruefermengeEditAction`, E3-Dokument Abschnitt 2); im Neuaufbau gilt "Prüfer je Mandant" (E2).

**Prüfung und Bewertung: keine Prüfung.** `createCheck` (`MI:ClientImpl:127-129`), `getChecks` (`:133-135`), `deleteCheckRecursivly` (`:330-341`), `createRating` und `deleteRating` (`MI:CheckImpl:33-56,116-123`) enthalten keine Rechteabfrage, und `CheckProxy`, `RatingProxy`, `CheckProfileProxy` sind leere Unterklassen (`PX:CheckProxy:5-7`, `PX:RatingProxy:5-7`, `PX:CheckProfileProxy:5-6`). Das Hauptmenü zeigt allen Benutzern beide Punkte (`JSP:mainMenu.jsp:6,22`). Die Prüfungsliste ist **nicht** nach Profilrechten gefiltert (`ST:PruefungenEdit:41-51`). Wer einen Mandanten öffnen kann, sieht alle Prüfungen und kann alle Prüfungen und Bewertungen löschen. Die REST-Methode `registerRemotePruefung` prüft ebenfalls nur über den Mandantenzugang (`RS:Provider:335-370`).

**Antwort zur offenen Frage O5 (Altsystem):** Löschen und Ändern durfte **jeder**, der den Mandanten sehen konnte, ohne Eigentümerbezug (die Prüfung kennt ihren Prüfer nicht, L18), ohne Bestätigung im Web. Ein Abschluss oder eine Sperre existierte nicht. Das ist kein Vorbild; die Regeln müssen fachlich neu entschieden werden (F-E4-3 bis F-E4-6).

## 10. Glossar-Vorschläge (Frage 10)

Bestehende Begriffe bleiben (`strategy.md`, Abschnitt 11): Prüfung `Check`, Prüfdatum `date`, Bewertung `Rating`, Bewertungswert `value`, Ad-hoc-Maximalwert `adHocMaxValue`, Fehlende Bewertung `MissingRating`, Notwendige Bewertung `RequiredRating`, Maximalwert `maxValue`, Prüfer `Inspector`, Manager `Manager`. Vorschläge für **neue** Begriffe der Etappe (keine Abweichung von bestehenden; zur Entscheidung durch den Orchestrator oder Auftraggeber):

| DE (UI) | EN (Code) | Bedeutung | Altname / Hinweis |
|---|---|---|---|
| Menge (der Prüfung) | `CheckQuantity` / Feld `quantity` | Anzahl der Gegenstände eines Prüfmerkmals in dieser Prüfung (das "y"), einmal je (Prüfung, Prüfobjekt, Prüfmerkmal) | ersetzt `adHocMaxValue` und `bew_maxwert`; Android-Meldung: "Grundgesamtheit" (`AN:activity/PruefungActivity:638,648`). Der Begriff "Ad-hoc-Maximalwert" entfällt mit der Entscheidung, die Menge nur einmal zu speichern (Änderung eines Glossareintrags: F-E4-10) |
| Standardmenge | `defaultQuantity` | optionale Vorgabe der Menge am Prüfmerkmal (bisher "Maximalwert") | Umbenennung von `maxValue` laut `roadmap.md` bei der Planung von E4 zu entscheiden, betrifft Texte aus E2 (F-E4-10) |
| erfüllte Menge | `value` (bestehend: Bewertungswert) | das "x" einer Bewertung; UI-Vorschlag "2 von 3 erfüllt" | Altsystem: "Akt. Wert" (`ST:BewertungenEdit:64`) |
| offen / abgeschlossen | `CheckState.OPEN` / `CheckState.COMPLETED`, Aktionen `complete`, `reopen` | Zustand der Prüfung; abgeschlossen = nur lesbar | Altsystem: kein Zustand |
| Prüfung abschließen / Prüfung wieder öffnen | `complete` / `reopen` | Zustandsübergänge (Wiederöffnen nur durch den Manager) | - |
| nicht bewertet | `unrated` (Zustand), `MissingRating` (Eintrag) | Qualitätsmerkmal ohne Eingabe oder bei Menge 0 | Altsystem: fehlender Eintrag |
| Fortschritt | `progress` | Anzahl erfasster oder entfallener Bewertungen im Verhältnis zu den notwendigen | Altsystem: nicht vorhanden |
| lokal gespeichert | `locallySaved` (kein "Entwurf") | Eingaben, die nur im Browser liegen und noch nicht gesendet sind (O5: nicht "Entwurf" nennen, weil das mit "offen" verwechselt wird) | Altsystem: lokale SQLite-Tabellen (`gesamtpruefung`, `pruefung`) |
| Ersteller der Prüfung | `createdBy` (Benutzer) | Benutzer, der die Prüfung angelegt hat; nur nötig, wenn F-E4-3 so entschieden wird | Altsystem: nicht gespeichert |

Schlüssel einer Bewertung (Vorschlag, aus dem Altsystem übernommen): (Prüfung, Prüfobjekt, Prüfmerkmaltyp, Qualitätsmerkmal) wie die Excel-Zuordnung (`RP:414-421`) und die Suche in `DI:jpa/DaoJPACheck:59-96`; ein Unique-Index fehlte dort (`SQL:init.sql:157-170`). Die Menge hängt an (Prüfung, Prüfobjekt, Prüfmerkmaltyp) und damit an keinem Qualitätsmerkmal.

## 11. Fragen an den Auftraggeber

Nur Punkte, die nicht schon in `roadmap.md` und `strategy.md` entschieden sind. Jede Frage nennt, was das Altsystem tat, und eine Empfehlung.

**F-E4-1: Was ist das "Prüfdatum": nur der Tag oder auch die Uhrzeit, und darf der Prüfer es ändern?**
Altsystem: Die Prüfung bekommt automatisch den Zeitpunkt, an dem sie angelegt wurde (mit Uhrzeit, nicht eingebbar, nicht änderbar); die Handy-App schickte ihr eigenes Datum nie mit, deshalb galt der Zeitpunkt des Sendens (1.2). Empfehlung: **Das Prüfdatum ist ein Tag**, vorbelegt mit heute, vom Prüfer änderbar, solange die Prüfung offen ist (z. B. wenn er abends nachträgt). Zusätzlich speichert das System unsichtbar, wann die Prüfung angelegt wurde. Auswirkung: Auswertungen nach Zeitraum (E5) arbeiten mit einem Kalendertag, nicht mit einer Zeitzone.

**F-E4-2: Darf es für dasselbe Prüfprofil am selben Tag mehrere Prüfungen geben?**
Altsystem: Ja, beliebig viele, nichts wurde geprüft (1.3). Empfehlung: **Ja, erlaubt.** Die Liste unterscheidet sie durch Profil, Datum, Fortschritt und (falls F-E4-3 "ja") den Prüfer. Auswirkung: keine Fehlermeldung "gibt es schon"; zwei Prüfer können parallel Teile derselben Anlage prüfen.

**F-E4-3: Soll jede Prüfung wissen, wer sie durchführt, und wer darf eine fremde offene Prüfung bearbeiten?**
Altsystem: Die Prüfung kennt keinen Prüfer; jeder, der den Mandanten öffnen konnte, sah und änderte alle Prüfungen (Abschnitt 9). Empfehlung: **Ja, den Ersteller speichern.** Ein Prüfer sieht und bearbeitet nur seine **eigenen offenen** Prüfungen und kann abgeschlossene eigene lesen; der Manager sieht und bearbeitet alle im Mandanten. Auswirkung: Prüfer sehen keine Prüfungen von Kollegen; ein Kollege kann eine angefangene Prüfung nicht übernehmen (das macht dann der Manager). Gegenvorschlag, falls das zu streng ist: alle Prüfer eines Mandanten sehen und bearbeiten alle offenen Prüfungen; dann entfällt die Speicherung des Erstellers nicht, wird aber nur angezeigt.

**F-E4-4 (Rest von O5): Darf ein Prüfer eine noch offene Prüfung löschen?**
Altsystem: Ja, jeder, ohne Rückfrage, einschließlich aller Bewertungen. Empfehlung: **Ja, nur die eigene offene Prüfung**, mit einer Rückfrage ("Prüfung mit n erfassten Bewertungen endgültig löschen?"). Der Manager darf jede offene Prüfung löschen. Auswirkung: versehentlich angelegte oder abgebrochene Prüfungen sind selbst aufräumbar.

**F-E4-5 (Rest von O5): Darf ein Prüfer einzelne Bewertungen zurücknehmen?**
Altsystem: Ja, jederzeit (Löschen in der Bewertungsliste, oder Wertfeld leeren in der App). Empfehlung: **Ja, solange die Prüfung offen ist**: Leeren der Eingabe heißt "nicht bewertet" (stimmt mit der Vorgabe "ohne Eingabe nicht bewertet" überein), ohne eigenen Löschknopf. Auswirkung: keine zusätzliche Rückfrage nötig; abgeschlossene Prüfungen bleiben davon unberührt.

**F-E4-6 (Rest von O5): Wer darf eine abgeschlossene Prüfung löschen?**
Altsystem: kein Abschluss, also jeder. Empfehlung: **Nur der Manager**, mit Rückfrage und Anzahl der Bewertungen. Der Prüfer kann sie nicht löschen (und nicht wieder öffnen; das kann der Manager laut Vorgabe). Auswirkung: abgeschlossene Prüfungen sind als Nachweis geschützt. Falls ein Manager nie löschen soll, sondern nur wieder öffnen: entscheiden.

**F-E4-7: Welche Werte sind für "x von y" erlaubt, und was passiert, wenn die Menge nachträglich kleiner wird als schon erfasste Werte?**
Altsystem: Web prüft nichts (auch "5 von 3" oder "-2 von 3" gehen durch); Android lehnt negative Werte und Werte über der Menge ab und verlangt zuerst eine Menge (3.2). Der Excel-Bericht deckelt Werte über der Menge auf 100 % (6). Empfehlung: **x muss zwischen 0 und y liegen**; eine Eingabe über der Menge wird mit einer Meldung abgelehnt ("2 von 3 möglich: die Menge ist 3"); eine Menge, die kleiner als ein schon erfasstes x wird, wird ebenfalls abgelehnt, bis das x korrigiert ist. Menge 0 (mit x gleich 0) erzeugt keinen Eintrag (entschieden). Auswirkung: keine Übererfüllung; falls der Kunde "mehr als vorgesehen" vorfindet, erhöht der Prüfer die Menge.

**F-E4-8: Darf eine Prüfung mit fehlenden Bewertungen abgeschlossen werden (Bestätigung des Standards)?**
Altsystem: kein Abschluss; die Auswertung zählt Fehlendes als erfüllt (Abschnitt 6). Empfehlung: **Ja**, mit Anzeige der fehlenden Bewertungen und ausdrücklicher Bestätigung (so steht es als Standard des Orchestrators in O5; vom Auftraggeber nicht ausdrücklich bestätigt). Auswirkung: sonst blockiert eine vergessene Zeile den Abschluss; wie "fehlend" in E5 zählt (erfüllt oder nicht), ist dort zu entscheiden (O6).

**F-E4-9: Was gilt für offene Prüfungen, wenn der Manager danach die Vorgaben ändert?**
Altsystem: Die Vorgaben werden bei jedem Aufruf neu gelesen (neue Prüfobjekte erscheinen sofort); ein Haken im Profil lässt sich nicht entfernen, solange eine Bewertung darauf existiert; ein Prüfobjekt lässt sich löschen, ohne auf Bewertungen zu achten (4.3). Empfehlung: **Offene Prüfungen zeigen immer den aktuellen Stand der Vorgaben**; Löschen von Prüfobjekt, Prüfmerkmal oder Haken wird **blockiert**, sobald eine Bewertung oder Menge darauf existiert (Meldung nennt die Prüfungen nach Profil und Datum). Eine Zusammenfassung "was war beim Abschluss verlangt" (Schnappschuss) kommt erst mit mehreren Schemata (E6), weil dann das Schema die Version der Struktur trägt. Auswirkung: Manager müssen zuerst Prüfungen löschen oder die Änderung auf ein neues Schema legen.

**F-E4-10: Wie heißen "Menge", "Standard" und "x" in der Oberfläche?**
Altsystem: Web "Akt. Wert" und "Max. Wert", Android-Meldungen "Grundgesamtheit" und "Prüfungsergebnis". Empfehlung: **"Menge"** für das y (Feld des Prüfers in der Prüfung), **"Standardmenge"** statt "Maximalwert" am Prüfmerkmal (Umbenennung von Texten aus E2/E3, Code `defaultQuantity`, siehe `roadmap.md`), und **"erfüllt"** für das x ("2 von 3 erfüllt"). Der Glossareintrag "Ad-hoc-Maximalwert" entfällt dabei. Auswirkung: Texte in rund 40 Dateien (Zahl aus `roadmap.md`, nicht gezählt); die Umbenennung kann in einem Schritt mit US-3.11 geschehen.

**F-E4-11: Bestätigung des Bedienmusters auf dem Handy.**
Altsystem: Web "erst Prüfobjekt, dann ein Qualitätsmerkmal, dann Wert und Max" in drei Schritten; Android "ein Prüfobjekt, je Prüfmerkmal ein Bildschirm: oben die Menge, darunter alle Qualitätsmerkmale untereinander, Wischen zum nächsten" (Abschnitt 3). Empfehlung: **Android-Muster** (zur Entscheidung "Menge einmal" passend), ergänzt um das, was im Altsystem fehlte: Fortschritt je Prüfobjekt, Sprung zum "nächsten Fehlenden", Wert direkt im Feld statt im Dialog. Auswirkung: legt die Seitenstruktur von E4 fest.

**F-E4-12: Darf eine leere Prüfung am Server existieren?**
Altsystem: Ja, sowohl Web (sofort beim Anlegen) als auch App (lokal sofort, 2.1/2.2). Empfehlung: **Ja**, sie ist "offen" und kann vom Prüfer oder Manager gelöscht werden; sie entsteht beim Tippen auf "Prüfung beginnen". Auswirkung: Eine Sitzung, die nur das Profil wählt und abbricht, hinterlässt eine leere Prüfung; Alternative wäre, die Prüfung erst beim ersten gespeicherten Wert anzulegen (komplizierter mit dem lokalen Browserspeicher aus O2).

## 12. Nicht geprüft

- **Laufzeitverhalten:** Nichts wurde ausgeführt (Altsystem nicht gebaut, keine Datenbank); alle Aussagen stammen aus dem Quelltext und sind als "Annahme" markiert, wo sie von der Laufzeit abhängen (Stempel der Prüfung beim Bewerten, Fremdschlüssel in einer echten Datenbank, Eigenschaftsnamen der Struts-Oberfläche).
- **Basisklasse auf `master`:** `de.oopexpert.dao.jpa.entity.AbstractPersistentObject` liegt nur als Bibliothek vor; die Stempel-Logik wurde ersatzweise auf `develop` gelesen.
- **Struts-Mechanik:** Die Basisklassen `BusinessAction`, `WorkflowBusinessAction`, `MandantBusinessModel`, `TitledObjectList`, Interceptoren `EntityManagerProviderInterceptor`, `UserProviderInterceptor`, `ConnectionFilter` (Transaktions- und Benutzerbindung) wurden nicht gelesen; ob das Senden der REST-Prüfung (`registerRemotePruefung`) in **einer** Transaktion läuft, ist daher offen. Ebenso offen: wie `ThreadContextHandler.get(LOGIN_KEY)` im REST-Aufruf gebunden wird.
- **Rechte:** `SecuredObject` und die Bibliothek `de.oopexpert.security` wurden nur über die Verwendungsstellen gelesen (Suche `hasPermission`), nicht die Vererbung der Rechte von Mandant auf Profil. Die Aussage "Manager auf dem Profil" in `ClientProxy:64` ist deshalb nur wörtlich wiedergegeben. `PruefermengeEditAction` und `VerwaltermengeEditAction` wurden nicht gelesen, nur die Rollenkonstanten und die E3-Recherche herangezogen.
- **Vaadin-Oberfläche:** Dateiliste geprüft (keine Dateien für Prüfungen oder Bewertungen), Inhalte nicht gelesen.
- **Android:** Gelesen wurden `PruefungActivity`, `PruefungSelectionActivity` (Zeilen 40-400 von etwa 390), `PruefprofilSelectionActivity` (Schlüsselstellen), `LoginActivity` (Schlüsselstellen), Datenbank-Hilfsklasse, Sende-Anfrage, die Layouts `activity_pruefung`, `view_einzelpruefung`, `view_einzelpruefung_dialog`, `view_db_gesamtpruefung`, `activity_pruefung_selection`. Nicht gelesen: `MandantSelectionActivity`, `CheckItMobileActivity`, `DB*`-Klassen außer `DBPruefmerkmal` und `DBGesamtpruefung` (Dateiliste), `SimpleHttpClient`, `Request`, JSON-Klassen, `strings.xml`, Menü- und Anmelde-Layouts. Wie die App auf einem Gerät aussah und bedient wurde, ist nicht geprüft; "umständlich" beruht auf Code und Layout, nicht auf Nutzerrückmeldungen (keine gefunden).
- **Reporting:** `VerboseReport` nur im Hinblick auf die Berechnung gelesen; `QMerkmalReport`, `Report` und die Excel-Vorlagen nicht.
- **Tests:** Nur die Tests zu Prüfung, Bewertung, Löschen und fehlenden Bewertungen (`TestCheckItSystem`, ausgewählte Zeilen); `IsolatedTestCheckItSystem`, `TestCheckItSystemCached` nicht.
- **Quellen außerhalb von `master`/`develop`:** keine weiteren Branches oder Tags, keine Tickets, keine Benutzerdokumentation gesucht.
