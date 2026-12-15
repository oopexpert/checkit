# Plan E2: Umbau des Selbstaufbau-Laufs (Phase 1, 133 Schritte) auf Datenabschnitte

Stand: 2026-12-15, rein lesende Analyse des AKTUELLEN Codes (`scripts/smoke`, Stand HEAD plus Arbeitsbaum). Grundlage: `analyse-a.md` (Datenmodell Abschnitt 3, Zeilennummern dort veraltet), `docs/workflow/R6-tempo-massnahmen/protokoll.md` Abschnitt 5a (Wellen 1 bis 5), AGENTS.md (Rauchtest-Abschnitte). Entscheidungen des Auftraggebers: F1 Administrator-Erstanmeldung bleibt im Vortest; F2 "Noch keine Mandanten."-Leerzustand wird weiterer Vortest-Schritt (nur Volllauf); F3 Konto mit offenem Initialpasswort (`neu1`) als eigener Seed-Typ, vom Abschnitt verbraucht; F4 Zaehler-Erwartungen auf die Datenbasis zuschneiden; F5 E2-Demo-Interaktionen bekommen eigene Mandanten, nicht Klinik Nord; F7 die leeren Mandanten `Umbenennen`/`Loeschen` nur nutzen, wenn gebraucht; F8 Browser-Objekte werden nicht aufgeraeumt, E1-Benutzerschritte brauchen eine Datenbasis-Fassung; Anmeldewechsel minimieren (`group`, `loginAs`).

Zielbild des Volllaufs danach: **Vortest** (leere Datenbank, Admin-Erstanmeldung, Leerzustand Mandanten) -> **Datenbasis** (Abzug einspielen bzw. Seed) -> **Datenabschnitte** (alles andere). Altlauf-Code, Abzug `vor-aufraeumen`, `attemptCleanup` entfallen.

Legende Ist-Tabelle: **Z.** = Zeile der Schrittdeklaration in der Datei. **Art** (Interaktion, die der Schritt prueft): A = Anlegen, Z = Zuordnen/Aendern, L = Loeschen, V = nur Anzeige/Fokus/Fehlerpfad/320 px, **D** = reine Datenvorbereitung im Browser (entfaellt, der Seed liefert die Daten). **Kopplung**: S = Seitenzustand des Vorgaengerschritts (kein eigenes `navigateDirect`), D = Datenobjekt des Vorgaengers, K = Variable aus einer frueheren Datei (`K.*`/`S.*`), L = Anmeldezustand, `-` = keine. Konto = wer angemeldet ist (`userName` = der im Lauf angelegte Benutzer `rauchtest-<Suffix>`, ab Schritt `US-2.12 Manageranmeldung` Manager; `anna` = `deletionManagerName`).

## 1. Ist-Tabelle der Selbstaufbau-Schritte (133)

Phasenzuordnung heute: `step()` (`lib/step.mjs:14`) behandelt jeden Schritt, dessen Name nicht mit einem Praefix aus `DATA_SECTIONS` (`lib/config.mjs:51`) beginnt, als Altlauf; `PRETEST_STEPS` (`lib/config.mjs:62-69`) sind die sechs Vortest-Namen. Alle 133 Schritte laufen auf der leeren Datenbank hintereinander; der Anmeldezustand wird von Datei zu Datei weitergereicht.

### 1.1 `sections/einleitung-e2-mandanten.mjs` (29 Schritte; Konto durchgehend `security_admin`)

Variablen am Dateianfang: `S.userName` (Z. 4), `K.clientSuffix` (6), `validClientName`/`doubleClickClientName`/`longClientName` ('L' x 100, FEST, Z. 12), `K.managerClientName` (14), `K.foreignClientName` (16), `S.secondManagerName` (18), `S.deletionManagerName='anna'` (20), `S.deletionOtherManagerName` (22); `startBrowser()` (24), Teillauf-Login (26), `S.inLoginPretest` (28).

| Nr | Z. | Schritt (gekuerzt) | Kopplung | Art | verbraucht / braucht |
|---|---|---|---|---|---|
| 1 | 31 | Geschuetzte Seite ohne Anmeldung -> Login (PRETEST) | - | V | Login-Seite |
| 2 | 37 | Anmeldefehler: Felder bedienbar, Fokus (PRETEST) | S (Login-Seite) | V | - |
| 3 | 75 | Administrator anmelden -> Passwortwechsel (PRETEST) | S | Z | verbraucht das Startpasswort (nur leere DB) |
| 4 | 89 | US-2.34 Passwortwechsel: Kontomenue nur mit Abmelden (**nicht** in `PRETEST_STEPS`!) | S | V | braucht den Pflichtwechsel-Zustand |
| 5 | 100 | /users waehrend Pflichtwechsel gesperrt (PRETEST) | S | V | Pflichtwechsel |
| 6 | 106 | Zu kurzes Passwort -> Feldfehler (PRETEST) | S | V | Pflichtwechsel |
| 7 | 118 | Passwort aendern -> Startseite (PRETEST, letzter) | S | Z | `newPassword` (= `seed.admin.password`) |
| 8 | 129 | US-2.31 Startseite: Text, Grafik, 320 px | S (Startseite) | V | - |
| 9 | 151 | US-2.32 Administrator sieht keine zuletzt bearbeiteten Objekte | S | V | - |
| 10 | 158 | US-2.34 Kopfzeile: Navigation und Symbole | S | V | Navigation `Benutzer`, `Mandanten` |
| 11 | 180 | US-2.34 Kontomenue: Oeffnen, Escape, Aussenklick, Mein Konto | S | V | endet auf `/` |
| 12 | 221 | US-2.34 Kopfzeile bei 320 px | S | V | - |
| 13 | 245 | US-2.9 Navigation, **Leerzustand "Noch keine Mandanten."**, h1-Fokus | S | V | braucht leere Mandantenliste (F2) |
| 14 | 257 | US-2.33 Hover sekundaerer Knopf (oeffnet Formular) | S | V | - |
| 15 | 267 | US-2.9 Leerer Name -> Feldfehler | S (Formular aus 14 wird neu geoeffnet) | V | - |
| 16 | 279 | US-2.9 Umlaut und & anlegen -> markierter Eintrag | S | A | legt `Ähre & Co <Suffix>` an |
| 17 | 291 | US-2.33 Link-Hover (`Bearbeiten`) | D (Zeile aus 16) | V | irgendein Mandant in der Liste |
| 18 | 303 | US-2.9 Duplikat ACME gegen Acme | - | A + V | **legt `Acme` an** (dann ACME -> Feldfehler); `Acme` wird in 25 wieder gebraucht |
| 19 | 320 | US-2.9 Schraegstrich -> Feldfehler | S (Formular aus 18) | V | - |
| 20 | 330 | US-2.9 Doppelklick legt genau einen Mandanten an | S (Formular aus 19) | A | `Doppelklick <Suffix>` |
| 21 | 357 | US-2.9 Abbrechen: Dialogfokus, Escape | - | V | - |
| 22 | 375 | US-2.9 320 px, auch mit 100-Zeichen-Name | - | A | `'L' x 100` (fester Name: zweiter Lauf ohne frische DB = 409) |
| 23 | 407 | US-2.11 Umbenennen oeffnen -> Vorbelegung, Fokus | - | A + V | legt `acme-<Suffix>` an (Datenvorbereitung) |
| 24 | 423 | US-2.11 Schreibweise aendern -> Marker, Fokus | D (23) | Z | `acme-<S>` -> `ACME-<S>` |
| 25 | 434 | US-2.11 vorhandenen Namen (`Acme`) verwenden | D (24), D (18) | V | braucht `Acme` aus 18 |
| 26 | 447 | US-2.11 Doppelklick auf Umbenennen | S + D (25) | Z | `ACME-<S>` -> `Umbenannt-<S>` |
| 27 | 475 | US-2.11 veralteter Stand -> VERSION_CONFLICT (zwei `fetch`-PUTs) | D (26) | Z | Version von `Umbenannt-<S>` steigt |
| 28 | 526 | US-2.11 alte Adresse -> nicht mehr vorhanden | D (24: Name `ACME-<S>` existiert nicht mehr) | V | fester nie vorhandener Pfad reicht |
| 29 | 534 | US-2.11 Umbenennen-Seite bei 320 px | D (26) | V | irgendein Mandant |

Ende: Administrator auf der Umbenennen-Seite bzw. Mandantenliste. Folge-Datei geht ueber den Menueeintrag `Benutzer`.

### 1.2 `sections/e2-benutzer-manager.mjs` (18 Schritte)

| Nr | Z. | Schritt | Konto | Kopplung | Art | verbraucht / braucht |
|---|---|---|---|---|---|---|
| 1 | 4 | Navigation zu Benutzer | admin | S | V | - |
| 2 | 11 | Zu kurzer Anmeldename -> Feldfehler | admin | S | V | - |
| 3 | 23 | Gueltigen Testbenutzer anlegen -> Liste | admin | S | A | legt `S.userName`; Folgenutzung: Manager (89), Pruefer (pruefer-demo 44), Login (211), US-2.32 (schema 335), Benutzer-Duplikat/Reset/Loeschen (aufraeumen 71/84/107), Rueckkehr (loeschen 785) |
| 4 | 32 | US-2.12 Mandant fuer Managerzuordnung anlegen | admin | - | D | `K.managerClientName` |
| 5 | 43 | US-2.14 fremden Mandanten fuer 404-Gegenprobe anlegen | admin | - | D | `K.foreignClientName` |
| 6 | 58 | US-2.12 Managerseite -> h1-Fokus, Leerzustand, Combobox | admin | D (4) | V | Mandant ohne Manager |
| 7 | 71 | US-2.35 Fokusrahmen der Ueberschrift | admin | S (6) | V | - |
| 8 | 79 | US-2.12 Leere Auswahl -> Feldfehler | admin | S | V | - |
| 9 | 89 | US-2.12 per Tastatur zuordnen -> Neu zugeordnet, Zaehler **1 Manager** | admin | D (3, 4), S | Z | `userName` wird Manager von `managerClientName` |
| 10 | 109 | US-2.35 Abstand Marke/Aktion (Desktop und 320 px) | admin | S + fluechtige Marke "Neu zugeordnet" aus 9 | V | Marke nur direkt nach 9 sichtbar |
| 11 | 129 | US-2.12 zweiten Managerbenutzer anlegen | admin | S | D | `S.secondManagerName` |
| 12 | 144 | US-2.12 Doppelklick auf Manager zuordnen -> **2 Manager** | admin | D (9, 11) | Z | zweiter Manager |
| 13 | 176 | US-2.12 Managerseite bei 320 px | admin | S | V | - |
| 14 | 188 | US-2.13 Entzug abbrechen | admin | D (12) | V | - |
| 15 | 197 | US-2.13 Entzug bestaetigen -> **1 Manager**, Fokus | admin | D (12) | L | zweiter Manager entzogen |
| 16 | 211 | US-2.12 Manageranmeldung (API + Browser, Pflichtwechsel) | admin -> userName | D (3, 9) | Z | verbraucht Initialpasswort von `userName`; ab hier Manager |
| 17 | 234 | US-2.14 Managerliste -> genau eigener Mandant und Rolle | userName | L | V | `managerClientName` sichtbar, `foreignClientName` nicht |
| 18 | 243 | US-2.14 Uebersicht -> kanonischer Name, Rolle, 320 px | userName | S | V | - |

Am Dateiende (kein Schritt): `K.categoriesPath`, `K.categoriesCreatePath`, `K.categoryName` ('Ähre & Öl <Suffix>', Z. 256-260).

### 1.3 `sections/e2-schema.mjs` (32 Schritte; Konto `userName`, Manager)

Lokale Variablen: `secondCategoryName` (79), `checkElementTypesPath`/`checkElementTypeName` ('Fenster <S>', 104-108), `unitsUnderTestPath`, `unitUnderTestName` ('Raum <S>', 227-231), `renamedUnitName`, `duplicateUnitName` (286-288), `removal*` (`K.removalCategoryName/TypeName/UnitName/Path`, 442-450; werden in e2-loeschen verbraucht).

| Nr | Z. | Schritt | Kopplung | Art | verbraucht / braucht |
|---|---|---|---|---|---|
| 1 | 4 | US-2.17 Kategorienbereich: Leerzustand, Aktion, h1-Fokus | K (Pfade) | V | 0 Kategorien |
| 2 | 15 | US-2.17 Umlaut und & anlegen, Zaehler **"1 Kategorie"** | S | A | `K.categoryName` |
| 3 | 29 | US-2.17 Duplikat (Grossschreibung) | D (2) | V | `categoryName.toUpperCase()` |
| 4 | 39 | US-2.17 leerer Name -> Pflichtfehler | S | V | - |
| 5 | 47 | US-2.17 Abbrechen mit Eingabe -> Dialog, Escape | S | V | - |
| 6 | 64 | US-2.18 Schreibweise aendern -> Marker, Fokus | D (2) | Z | `categoryName` -> GROSS |
| 7 | 81 | US-2.18 Duplikat -> Feldfehler, Abbrechen | D (6) | A (D) + V | legt `Andere <S>` an |
| 8 | 110 | US-2.19 Pruefmerkmaltypen: Leerzustand, feste Aktion | K | V | 0 Typen |
| 9 | 120 | US-2.19 mit Einheit anlegen -> markiert, Stueck | S | A | `Fenster <S>` |
| 10 | 133 | US-2.19 Duplikat, Einheit zu lang, Pflichtfeld | D (9), S | V | - |
| 11 | 149 | US-2.19 Eingaben abbrechen -> Verwerfungsdialog | S | V | - |
| 12 | 158 | US-2.19 ohne Einheit -> Strich, Beschriftung | - | A | `Fläche <S>` |
| 13 | 168 | US-2.19 320 px und Ruecklink | - | V | - |
| 14 | 181 | US-2.20 Einheit aendern -> m², Marker, Neuladen | D (9) | Z | `Fenster` Stueck -> m² |
| 15 | 201 | US-2.20 Einheit leeren; Duplikat (gegen `Fläche`), 21 Zeichen, Abbrechen | D (14), D (12) | Z + V | `Fenster` ohne Einheit |
| 16 | 233 | US-2.21 Pruefobjekte: Leerzustand | K | V | 0 Pruefobjekte |
| 17 | 241 | US-2.21 Kategorieauswahl per Tastatur, Umlaut, Fokusmarker | D (2) | A | `Raum <S>` in `K.categoryName` |
| 18 | 258 | US-2.21 Duplikat, Pflichtfehler, Verwerfen, 320 px, Ruecklink | D (17) | V | - |
| 19 | 292 | US-2.22 direkt oeffnen, Schreibweise aendern | D (17) | Z | `Raum` -> `RAUM` |
| 20 | 303 | US-2.22 Duplikatfehler und Abbrechen | D (19) | A (D) + V | legt `Zweitraum <S>` an |
| 21 | 326 | US-2.32 Startseite listet zuletzt bearbeitete Objekte (1 bis 5, `von <userName>`, erster = `Zweitraum`) | D (**alle** Bearbeitungen von `userName` aus 2-20), L | V | siehe 3.3: Reihenfolge-/Benutzerkopplung |
| 22 | 358 | US-2.23 Kategorie ueber Namenslink -> h1, Titel (legt Typ bedingt nach) | D (6 GROSS-Name, 9) | V + D | - |
| 23 | 380 | US-2.23 Typ zuordnen -> Neu-Marker, Zaehler **"Pruefmerkmaltypen (1)"** | S | Z | Typ->Kategorie, Gewichtung 5 |
| 24 | 395 | US-2.23 Gewichtung aendern -> 7 | D (23) | Z | - |
| 25 | 407 | US-2.23 Gewichtung 11 und leer -> Feldfehler | S (24) | V | - |
| 26 | 425 | US-2.23 Detailseite 320 px, Rueckweg | - | V | - |
| 27 | 452 | US-2.24 Pruefobjekt ueber Namenslink -> Detail (stellt Typzuordnung bedingt her) | D (19, 23) | V + D | - |
| 28 | 483 | US-2.24 Pruefmerkmal anlegen -> **"Pruefmerkmale (1)"**, letzter Typ, Standardmenge 12 | S | A | Pruefmerkmal an `RAUM` |
| 29 | 501 | US-2.24 Standardmenge aendern (24) und leeren | D (28) | Z | - |
| 30 | 519 | US-2.24 Pruefmerkmal entfernen -> "Pruefmerkmale (0)" | D (28) | L | - |
| 31 | 531 | US-2.24 Standardmenge 0 -> Feldfehler | D (30: Formular nach Entfernen wieder da) | V | - |
| 32 | 546 | US-2.24 Detailseite 320 px, Rueckweg | - | V | - |

### 1.4 `sections/e2-loeschen.mjs` (24 Schritte; US-2.25 bis 2.28 als `userName`, US-2.29 mit vielen Anmeldewechseln)

Variablen: `deleteCategoryName/TypeName/UnitName` (116-120), `cascade*` (230-238), `typeDelete*` (388-392), `deletableEmptyClientName` ('Leermandant <S>'), `deletableBlockedClientName` ('Inhaltsmandant <S>'), `deletableCategoryName`, `recreatedClientName` (519-531); Aufzeichnungs-Arrays `categoryTypeDeleteRequests`, `unitUnderTestDeleteRequests`, `categoryDeleteRequests`, `checkElementTypeDeleteRequests`, `clientDeleteRequests` (ueber `ctx`, Quelle `lib/browser.mjs`).

| Nr | Z. | Schritt | Konto | Kopplung | Art | verbraucht / braucht |
|---|---|---|---|---|---|---|
| 1 | 4 | US-2.25 eigene Zuordnung und Pruefobjekt vorbereiten (Kategorie, Typ, Zuordnung 5, Pruefobjekt ueber UI) | userName | K | D | `removal*` |
| 2 | 33 | US-2.25 direkte Detailnavigation abwarten | userName | D (1) | D (Wartestep) | - |
| 3 | 39 | US-2.25 Zuordnung ohne Abhaengigkeit -> Escape, Abbrechen, genau ein DELETE, "Pruefmerkmaltypen (0)" | userName | D (1) | L | Zuordnung `removalTypeName` |
| 4 | 63 | US-2.25 Blockade -> Pruefmerkmal erstellen, Namen/Fokus, 320 px, aufloesen, entfernen | userName | D (3: stellt Zuordnung neu her) | A (D) + V + L | Pruefmerkmal, Zuordnung |
| 5 | 126 | US-2.26 Kategorie, Typ, Zuordnung, Pruefobjekt, Pruefmerkmal anlegen | userName | K | D | `delete*` |
| 6 | 168 | US-2.26 Zaehler "sein 1 Pruefmerkmal", Abbrechen, Escape | userName | D (5) | V | - |
| 7 | 190 | US-2.26 320 px Dialog; bestaetigtes Loeschen -> ein DELETE ohne Version, h1-Fokus | userName | D (5) | V + L | Pruefobjekt `deleteUnitName` |
| 8 | 218 | US-2.26 geloeschten Namen in anderer Schreibweise erneut anlegen | userName | D (7) | A | `LÖSCHOBJEKT <S>` |
| 9 | 240 | US-2.27 Kategorie, Typ, Zuordnung, Pruefobjekt anlegen | userName | K | D | `cascade*` |
| 10 | 272 | US-2.27 Abbrechen/Escape -> Zuordnungszahl, Rueckfokus, kein DELETE | userName | D (9) | V | - |
| 11 | 290 | US-2.27 Blockade -> Pruefobjektname, Fokus, 320 px, Wiederholung | userName | D (9) | V | - |
| 12 | 316 | US-2.27 404 im Dialog bleibt offen (legt Kategorie an, loescht sie per `fetch` DELETE) | userName | K | A (D) + L (fetch) | `404-Kategorie <S>` |
| 13 | 339 | US-2.27 Pruefobjekt loeschen, Kategorie loeschen -> Liste, h1-Fokus, Typ bleibt, Name wieder vergebbar | userName | D (9) | L + A | `cascade*` |
| 14 | 371 | US-2.27 Loeschdialog bei 320 px | userName | D (13: neu angelegte Grosskategorie) | V | - |
| 15 | 394 | US-2.28 Kategorie, Typ, Zuordnung anlegen | userName | K | D | `typeDelete*` |
| 16 | 422 | US-2.28 Abbrechen/Escape -> Dialog nennt Typ | userName | D (15) | V | - |
| 17 | 438 | US-2.28 Blockade -> Kategorienamen, Fokus; Zuordnung aufloesen | userName | D (15) | V + L | Zuordnung entfernt |
| 18 | 465 | US-2.28 Typ loeschen -> ein DELETE; Name wieder vergebbar | userName | D (17) | L + A | Typ geloescht, GROSS-Typ neu |
| 19 | 488 | US-2.28 320 px: Dialog, Blockade, Namensliste | userName | D (18) | A (D) + V | ordnet GROSS-Typ neu zu |
| 20 | 535 | US-2.29 eigene Benutzer (`anna`, `rauchtest-inhalt-<hex>`) und zwei Mandanten anlegen; Managerzuordnung; 2 Erstanmeldungen (Passwortwechsel); Kategorie als Inhaltsmanager; Pruefung "anna sieht genau einen Mandanten" | userName -> admin -> anna -> Inhaltsmanager -> anna -> admin (6 Wechsel) | K | D | `Leermandant`, `Inhaltsmandant` (1 Kategorie), Benutzer `anna`, `rauchtest-inhalt-...` |
| 21 | 646 | US-2.29 Abbrechen und Escape (leerer Mandant) | admin | D (20) | V | - |
| 22 | 667 | US-2.29 Mandant mit Inhalt -> "Endgueltig entfernt werden: 1 Kategorie"; Zugriffspruefung als Inhaltsmanager; Aufraeumen der Zuordnung | admin -> Inhaltsmanager -> admin (2 Wechsel) | D (20) | V (+ D Aufraeumen) | - |
| 23 | 710 | US-2.29 leeren Mandanten loeschen -> ein DELETE 204; anna sieht ihn nicht mehr; alte Adresse; Name in GROSS neu anlegen | admin -> anna -> admin | D (20) | L + A | `Leermandant` geloescht |
| 24 | 765 | US-2.29 Loeschdialog 320 px; danach Rueckkehr als `userName` (Anmeldezustand fuer e2-pruefer-demo) | admin -> userName | D (20), L | V | - |

### 1.5 `sections/e2-pruefer-demo.mjs` (17 Schritte)

| Nr | Z. | Schritt | Konto | Kopplung | Art | verbraucht / braucht |
|---|---|---|---|---|---|---|
| 1 | 4 | US-2.17 Kategorienseite 320 px | userName | K (`K.categoriesPath`, `K.categoryName`) | V | mind. 1 Kategorie |
| 2 | 16 | US-2.17 Ruecklink zur Mandantenuebersicht (h1-Fokus) | userName | S | V | - |
| 3 | 25 | US-2.15 Pruefer: h1-Fokus, Managerrolle ("Pruefrecht ueber die Rolle Manager", keine Entziehaktion) | userName | K | V | Manager = einziger Pruefer |
| 4 | 37 | US-2.15 leere Auswahl -> Feldfehler | userName | S | V | - |
| 5 | 44 | US-2.15 Manager ordnet sich selbst zu, entzieht nur das ausdrueckliche Recht | userName | S | Z (netto neutral) | - |
| 6 | 62 | US-2.15 Tastaturzuordnung -> Neu zugeordnet, **"2 Personen mit Pruefrecht"** | userName | D (`S.secondManagerName`, K) | Z | zweiter Benutzer wird Pruefer |
| 7 | 78 | US-2.16 Pruefer entziehen -> Escape, bestaetigen, **"1 Person"**, Kandidat | userName | D (6) | L | - |
| 8 | 100 | US-2.15 Pruefer-Seite 320 px | userName | S | V | - |
| 9 | 109 | US-2.15 Ruecklink | userName | S | V | - |
| 10 | 116 | US-2.14 fremder Mandant -> "existiert nicht mehr" + Rueckweg | userName | K (`foreignClientName`) | V | - |
| 11 | 123 | US-2.14 Meine Mandanten 320 px | userName | - | V | - |
| 12 | 134 | US-2.12 Managerzugriff auf Zuordnungsseite -> "Keine Berechtigung" | userName | K (`managerPagePath`) | V | - |
| 13 | 142 | US-2.12 zurueck als Administrator -> Benutzerbereich (Abmelden, Anmelden) | userName -> admin | L | V (Zustandswechsel) | - |
| 14 | 173 | Mandant und Manager anlegen (E2-Demo: `Klinik Nord`, anna als Manager, "1 Manager") | admin | K, L | A + Z | `S.demoClientCreated`, `K.demo*` |
| 15 | 197 | Schema anlegen (anna: Sanitaer, Sauberkeit/Stueck, WC) | admin -> anna | D (14) | A | Demo-Schema |
| 16 | 227 | Gewichtung und Pruefmerkmal (Gewichtung 5, Standardmenge 3) | anna | D (15) | Z | - |
| 17 | 247 | Zuordnung entfernen: blockiert (CATEGORY_TYPE_IN_USE nennt WC, ein DELETE) | anna | D (16) | V | - |

### 1.6 `sections/e3-profile-1-5.mjs` (2), `e3-matrix-nachlauf.mjs` (2 + 1 optionaler), `aufraeumen-datenbasis.mjs` (9 Altlauf-Schritte)

| Datei | Z. | Schritt | Konto | Kopplung | Art | verbraucht / braucht |
|---|---|---|---|---|---|---|
| e3-profile-1-5 | 6 | Doppelter Name (Kategorie `sanitär` gegen `Sanitär`) | anna | K (`K.demoCategoriesPath`) | V | Demo-Kategorie |
| e3-profile-1-5 | 17 | Loeschen mit Abhaengigkeit (Pruefmerkmal weg, Zuordnung weg, Kategorie blockiert durch WC, Doppelklick = ein DELETE) | anna | D (E2-Demo), K | L | Demo-Pruefmerkmal, -Zuordnung |
| e3-matrix-nachlauf | 9 | Abzug erzeugen `vor-aufraeumen` (nur mit `--snapshot-dir`) | anna | - | - | `createSnapshot()` (`lib/data.mjs:40`) |
| e3-matrix-nachlauf | 14 | Mandant mit Inhalt -> Loeschfolgen sichtbar (Zaehlung Dialog = API-Zaehlung, Escape) | anna -> admin | K (`K.demoClientPath`, Klinik Nord aus E2-Demo) | V | - |
| aufraeumen | 4 | Aufraeumen und Mandant loeschen (Klinik Nord, Dialog = API-Zahlen, ein DELETE 204, h1-Fokus) | admin | K (`demoClientCreated`) | L | Klinik Nord (Altlauf) |
| aufraeumen | 22 | Mandantengrenze (anna oeffnet `foreignClientName`: "existiert nicht mehr") | admin -> anna | K | V | - |
| aufraeumen | 36 | Mandant nicht mehr vorhanden (anna, Klinik Nord weg) + `anna` per UI loeschen | anna -> admin | K | V + L | Benutzer `anna` (Altlauf) |
| aufraeumen | 68 | Doppelter Name -> verstaendliche Meldung (E1: Benutzer `S.userName` erneut anlegen) | admin | K (`S.userName`) | V | - |
| aufraeumen | 81 | Detail und Passwort-Reset -> Statusmeldung, Fokus (an `S.userName`) | admin | K | Z | Passwort von `userName` |
| aufraeumen | 95 | Loeschdialog: Anfangsfokus, Escape, Bestaetigung loescht (`S.userName`) | admin | D (81) | L | Benutzer `userName` |
| aufraeumen | 112 | Eigenes Konto kann nicht geloescht werden | admin | - | V | - |
| aufraeumen | 122 | Abmelden -> Login; direkter Aufruf /users bleibt geschuetzt | admin | - | V | - |
| aufraeumen | 131 | Anmeldung bewahrt Rueckkehrpfad mit Query und Fragment (README-Gegenprobe Variante B, `README.md:61`) | admin | - | V | - |

Phase 2 (Datenbasis) steht in derselben Datei: Zeilen 146-185 (zwei `Datenbasis`-Schritte), Zeilen 187-202 (`S.prepareDataSection`), 204-209 (Schleife ueber `deferredDataSteps`). Das bleibt als Logik erhalten (siehe Paket 8).

Summe: 29 + 18 + 32 + 24 + 17 + 2 + 2 + 9 = 133 (der optionale Abzug-Schritt `e3-matrix-nachlauf.mjs:9` zaehlt nur mit `--snapshot-dir`).

Art-Bilanz (nach Schritten, Mehrfachnennung bei gemischten Schritten): reine Datenvorbereitung **D: 9 Schritte** (e2-benutzer-manager 4/5/11, e2-loeschen 1/2/5/9/15/20; gemischte Schritte mit Datenanteil wie e2-schema 7/20/22/27 zaehlen nicht mit), Interaktionen A/Z/L, die erhalten bleiben muessen, ca. 45, Rest V.

## 2. Ziel-Datenmodell

### 2.1 Grundsaetze der Umstellung

1. **Schrittnamen und Praefixe.** Die Praefixe der alten Namen (`US-2.9 `, `US-2.12 `, ...) tragen keine Konto-Information; `DATA_SECTIONS` ordnet je Praefix GENAU ein Startkonto zu (`lib/step.mjs:27`, `lib/config.mjs:51`). Beispiel einer Kollision: `US-2.32 Administrator sieht ...` (admin) und `US-2.32 Startseite listet ...` (zoe), `US-2.12 Managerseite ...` (admin) und `US-2.12 Manageranmeldung ...` (neu1). Vorschlag nach Vorbild `Rollen anna `/`Rollen ben `/`Rollen admin ` (`config.mjs:51`): **neue Namen `E2 <konto> <Abschnitt> <alter Schrittname ohne Praefix>`**, z. B. `E2 admin US-2.9 Umlaut und & anlegen -> ...`; je Abschnitt ein `DATA_SECTIONS`-Eintrag (`prefix: 'E2 admin US-2.9 '`, `login: 'admin'`, `group: 'e2-admin'`). Gleiche `group` je Konto vermeidet den Anmeldewechsel zwischen Abschnitten (`step.mjs:31-35`). Zusatz: Der Vortest-Schritt `US-2.34 Passwortwechsel: Kontomenue ...` darf KEIN Praefix aus `DATA_SECTIONS` tragen (sonst wuerde `step()` ihn als Datenschritt zurueckstellen, `step.mjs:14`); er wird in `PRETEST_STEPS` aufgenommen.
2. **Objekte werden verbraucht**, wenn der Schritt sie aendert (Umbenennen, Zuordnen, Loeschen, Anlegen mit festem Namen). Vor einem zweiten Lauf gegen denselben Stand: frische Datenbasis (`db-up.ps1 -Fresh -Name basis`), wie bei E3/E4. Anlegen-Schritte (A) verwenden FESTE Namen aus `dataset/` (Konstanten), keine Zufallssuffixe mehr; der 100-Zeichen-Name wird zur Konstante.
3. **Je Interaktion ein eigenes Objekt**, ausser wenn die Schritte nur lesen (dann teilen sich mehrere ein Objekt). Gekoppelte Folgen (Anlegen, dann Wiederverwendbarkeit des Namens) bleiben Folgeschritte mit dokumentierter Reihenfolge (3.4).
4. **Seed-Konten nur, wo eine Eigenschaft des KONTOS gebraucht wird** (Erstanmeldung, "genau ein Mandant", Bearbeitungshistorie). Die uebrigen Rollen laufen ueber `anna`. `ben` und `cora` bekommen KEINE neue Rolle, weil `e3-rollen.mjs`, `e4-pruefung.mjs` (cora als fremde Pruefer) und `e4-versionierung.mjs:302` an deren Rollenbild haengen; deshalb das neue passive Konto `dora` fuer alle "zweite Person"-Schritte.
5. **Zaehler (F4)**: neue Erwartungen in 2.4.

### 2.2 Neue Konten (5; `seed-accounts.json`, `dataset/accounts.mjs`)

| Konto | Typ | Rolle in der Datenbasis | Nutzer (Schritt) |
|---|---|---|---|
| `zoe` | Manager, angemeldet (Passwort wie `anna`: Seed wechselt es) | genau ein Mandant `Zuletzt Mandant`, schreibt nur dort | `US-2.32 Startseite listet zuletzt bearbeitete Objekte` (Alt: schema 326) |
| `neu1` | Manager, **Initialpasswort offen** (Seed legt an, KEINE Anmeldung, kein Wechsel; F3). `seed-accounts.json` bekommt `initialPassword` (fest) und `password` (Wunschpasswort nach dem Wechsel) | genau ein Mandant `Manager Anmeldung` | `US-2.12 Manageranmeldung` (verbraucht das Konto) und alle Folgeschritte `US-2.14 ...` als neu1 |
| `lena` | Manager, angemeldet | genau ein Mandant `Loeschen Leer` | `US-2.29 leeren Mandanten loeschen`: "verliert Zugriff" |
| `dora` | passiv (angelegt, nie angemeldet, Initialpasswort zufaellig) | Kandidatin fuer Manager-/Pruefer-Zuordnungen | `US-2.12 per Tastatur zuordnen`, `Doppelklick`, `US-2.15 Tastaturzuordnung`, `US-2.16 entziehen`; vorbelegt in `Manager Entziehen`, `Pruefer Entziehen` |
| `emil` | passiv | Benutzer ohne Rolle | E1: `Detail und Passwort-Reset`, `Loeschdialog` (Passwort-Reset und Loeschen), Alt `aufraeumen:81/95` |

Seed-Kosten (aus `seed.mjs:55-67`): Konto mit Anmeldung 4 Aufrufe (zoe, lena), passiv/offen je 1 (dora, emil, neu1) = **11 Aufrufe**. `userKeys` (`accounts.mjs:14`) bleibt die Liste der ANGEMELDETEN Konten (`anna, ben, cora, zoe, lena`); neu: `passiveKeys = ['dora','emil']`, `initialKeys = ['neu1']`. `verify-dataset.mjs:15` meldet nur `userKeys` an.

Passwoerter: Wechselkonten (`zoe`, `lena`): `Dev-Seed-<Name>-2026!` im Muster der vorhandenen; `neu1`: `initialPassword` und `password` je ein fester Dummy-Wert (Kommentar der Datei `_hinweis` gilt unveraendert). `verifyManagerLoginOverApi` (`lib/auth.mjs:71`) und der Schritt `US-2.12 Manageranmeldung` lesen das Initialpasswort aus `seed.neu1.initialPassword` statt aus `managerInitialPassword` (Zufall, `config.mjs:81-91`, entfaellt).

### 2.3 Neue Mandanten (23) und Objekte, geordnet nach Modul

Konstanten stehen je Modul in einem Objekt `E2_...` (ASCII, Umlaute als `\u`-Escape, wie `schema.mjs`) und werden in `dataset.mjs` (Fassade, `dataset.mjs:27-30`) exportiert; die Rauchtest-Abschnitte verwenden nur diese Konstanten. `clients[]` je Modul wie `profilanlegen.mjs:20`; `dataset.mjs:43-54` um die Module erweitern. Die Seed-Schemaformen `structure.categories` (Typen, Kategorien mit `types`, `unitsUnderTest`, `profiles`) reichen aus (`seed.mjs:147-188`), siehe 3.

| Modul | Mandant | Manager / Pruefer | Inhalt | Verwendung (neuer Schritt; Alt-Zeile) | Verbrauch |
|---|---|---|---|---|---|
| `e2mandanten.mjs` (3) | `Umbenennen` (**vorhanden**, `basis.mjs:6`) | - | leer | `US-2.11` Umbenennen oeffnen/Vorbelegung (407), vorhandenen Namen verwenden: Duplikat gegen `Klinik Nord` (434), 320 px (534), alte Adresse mit konstantem nie vorhandenen Namen (526) | nichts (nur lesend) |
| | `Umbenennen Schreibweise` | - | leer | Schreibweise aendern (423) | Name -> GROSS |
| | `Umbenennen Doppelklick` | - | leer | Doppelklick (447) | Name -> `Umbenennen Doppelklick Neu` |
| | `Umbenennen Konflikt` | - | leer | VERSION_CONFLICT per `fetch` (475; Name danach unveraendert, nur Version steigt) | wiederholbar |
| - | (kein Mandant) | | | Anlegen (A): `E2_MANDANTEN.createUmlaut` ("Ähre & Co"), `createDoubleClick`, `createLong` ('L' x 100) werden im Schritt angelegt (16, 20, 22); Duplikat/Umbenennen-Konflikt nutzen `Klinik Nord` (kein `Acme`: `Acme` entfaellt) | 3 Mandanten je Lauf |
| `e2manager.mjs` (5) | `Manager Leer` | - | kein Manager | Managerseite: Leerzustand, h1-Fokus, leere Auswahl, Fokusrahmen (58, 71, 79), 320 px (176) | nur lesend |
| | `Manager Tastatur` | - | kein Manager | per Tastatur zuordnen (`dora`), Zaehler "1 Manager", fluechtige Marke + Abstand EINES Schritts (89, 109 werden EIN Schritt) | `dora` zugeordnet |
| | `Manager Doppelklick` | anna | - | Doppelklick `dora` -> "2 Manager" (144) | `dora` zugeordnet |
| | `Manager Entziehen` | anna, dora | - | Entzug abbrechen (188), bestaetigen -> "1 Manager", Fokus (197) | `dora` entzogen |
| | `Manager Anmeldung` | `neu1` | - | `US-2.12 Manageranmeldung` (211), Managerliste (234), Uebersicht (243) | `neu1` Passwort gewechselt |
| `e2zuletzt.mjs` (1) | `Zuletzt Mandant` | `zoe` | Typ `Zuletzt Typ` (Stueck), Kategorie `Zuletzt Kategorie` (Typ zugeordnet), Pruefobjekt `Zuletzt Objekt` (zuletzt angelegt) | `US-2.32 Startseite listet ...` (326) | nur lesend |
| `e2schema.mjs` (6) | `Schema Leer` | anna | nichts | Leerzustaende Kategorien (4), Typen (110), Objekte (233) | nur lesend |
| | `Kategorien Anlegen` | anna | Kategorie `Vorhanden K` | Anlegen `E2_SCHEMA.categoryUmlaut` ("Ähre & Öl"), Zaehler "2 Kategorien" (15), Duplikat `VORHANDEN K` (29), leer (39), Abbrechen (47), 320 px/Ruecklink (pruefer-demo 4, 16) | + 1 Kategorie |
| | `Typen Anlegen` | anna | Typ `Vorhanden T` (Stueck) | mit Einheit `Fenster` (120), Duplikat `VORHANDEN T`/21 Zeichen/Pflicht (133), Abbrechen (149), ohne Einheit `Fläche` (158), 320 px/Ruecklink (168) | + 2 Typen |
| | `Objekte Anlegen` | anna | Kategorie `Räume & Öl`, Pruefobjekt `Vorhanden O` | Tastatur-Kategorieauswahl, Umlaut, `Raum` anlegen (241), Duplikat `VORHANDEN O`/Pflicht/Verwerfen/320 px (258) | + 1 Objekt |
| | `Schema Aendern` | anna | Kategorien `kategorie schreibweise`, `Kategorie Quelle`, `Kategorie Ziel`, `Raum Aendern`; Typen `Einheit Aendern`, `Einheit Leeren` (je Stueck), `Typ Ziel` (ohne Einheit); Pruefobjekte `objekt schreibweise`, `Objekt Quelle`, `Objekt Ziel` (in `Raum Aendern`) | US-2.18 Schreibweise (64: `kategorie schreibweise`), Duplikat `Kategorie Quelle` -> `KATEGORIE ZIEL` (81); US-2.20 Einheit -> m² (181: `Einheit Aendern`), leeren + Duplikat gegen `Typ Ziel` + 21 Zeichen (201: `Einheit Leeren`); US-2.22 Schreibweise (292: `objekt schreibweise`), Duplikat `Objekt Quelle` -> `OBJEKT ZIEL` (303) | je 1 Objekt (Schreibweise x2, Einheit x2) |
| | `Schema Detail` | anna | Typen `Detail Typ A`, `B`, `C` (Stueck); Kategorie `Detail Zuordnen` (ohne Zuordnung), `Detail Gewichtung` (Typ B, 5), `Detail Einzeltyp` (Typ C, 5) mit Pruefobjekten `Detail Anlegen` (0 Pruefmerkmale), `Detail Menge` (C, Menge 12), `Detail Entfernen` (C, 2), `Detail Fehler` (0 Pruefmerkmale) | US-2.23: Namenslink auf `Detail Zuordnen` (358), Typ A zuordnen -> "Pruefmerkmaltypen (1)" (380), Gewichtung B 5 -> 7 (395), 11/leer (407), 320 px (425); US-2.24: Namenslink `Detail Fehler` (452), anlegen `Detail Anlegen` -> "(1)", "Alle ... verwendet" (483), Menge `Detail Menge` 24/leer (501), entfernen `Detail Entfernen` -> "(0)" (519), Menge 0 an `Detail Fehler` (531), 320 px `Detail Fehler` (546) | Zuordnung A, Gewichtung B, 3 Pruefobjekte |
| `e2loeschen.mjs` (3) | `Schema Loeschen` | anna | je Gruppe eigene Kategorie/Typ (Namen `LZ Frei`, `LZ Blockiert`, `LO Kategorie`, `LK Abbrechen`, `LK Blockiert`, `LK 404`, `LK Loeschen`, `LT Blockiert Kategorie`, Typen `LZ Frei Typ`, `LZ Blockiert Typ`, `LO Typ`, `LK Abbrechen Typ`, `LK Blockiert Typ`, `LK Loeschen Typ`, `LT Abbrechen`, `LT Blockiert`, `LT Loeschen`); Zuordnungen Gewichtung 5; Pruefobjekte `LZ Blockiert Objekt` (1 Pruefmerkmal), `LO Abbrechen`, `LO Loeschen` (je 1 Pruefmerkmal), `LK Blockiert Objekt`, `LK Loeschen Objekt` (je ohne Pruefmerkmal) | US-2.25: `LZ Frei` Escape/Abbrechen/ein DELETE (39), `LZ Blockiert` Blockade nennt Objekt, Fokus, 320 px (63, Teil 1), Aufloesen (Pruefmerkmal weg, Zuordnung weg; 63, Teil 2); US-2.26: `LO Abbrechen` Zaehler "sein 1 Pruefmerkmal", Escape (168), `LO Loeschen` 320 px + ein DELETE (190), Namen in anderer Schreibweise neu anlegen (218); US-2.27: `LK Abbrechen` Zaehler/Escape (272) + 320 px (371), `LK Blockiert` (290), `LK 404` (316, `fetch` loescht), `LK Loeschen` (339); US-2.28: `LT Abbrechen` (422), `LT Blockiert` Blockade/320 px/Aufloesen (438, 488), `LT Loeschen` ein DELETE, Name neu (465) | je Gruppe wie Spalte "Verwendung" |
| | `Loeschen Leer` | `lena` | leer | US-2.29 leeren Mandanten loeschen (710) | geloescht |
| | `Loeschen Inhalt` | anna | genau 1 Kategorie `Loeschinhalt` (kein Typ, kein Objekt) | "Endgueltig entfernt werden: 1 Kategorie" (667), 320 px (765); anna sieht ihn weiter (Zugriffspruefung 667) | nur lesend |
| | `Loeschen` (**vorhanden**, `basis.mjs:7`) | - | leer, kein Manager | US-2.29 Abbrechen und Escape (646) | nur lesend |
| `e2pruefer.mjs` (3) | `Pruefer Ansicht` | anna | - | US-2.15 h1-Fokus/Managerrolle (25), leere Auswahl (37), Selbstzuordnung + Entzug (44, netto neutral), 320 px/Ruecklink (100, 109) | nur lesend |
| | `Pruefer Zuordnen` | anna | - | Tastaturzuordnung `dora` -> "2 Personen mit Pruefrecht" (62) | `dora` Pruefer |
| | `Pruefer Entziehen` | anna; Pruefer `dora` | - | US-2.16 Escape, entziehen, "1 Person mit Pruefrecht", Kandidat (78) | `dora` entzogen |
| `e2demo.mjs` (2) | `Demo Leer` | (ohne; Schritt ordnet `anna` zu) | leer | Demo-Reise Teil 1: Manager zuordnen "1 Manager" (173), Schema anlegen `Sanitär`/`Sauberkeit`/`WC` (197), Gewichtung 5 und Pruefmerkmal Menge 3 (227): Kette | Mandant bekommt Manager und Schema |
| | `Demo Fertig` | anna | Typ `Sauberkeit` (Stueck), Kategorie `Sanitär` (Typ, 5), Pruefobjekt `WC` (Pruefmerkmal Menge 3) | Zuordnung entfernen: blockiert (247), Doppelter Name (`e3-profile-1-5:6`), Loeschen mit Abhaengigkeit (`e3-profile-1-5:17`; verbraucht Pruefmerkmal/Zuordnung) | Pruefmerkmal, Zuordnung |

Bestehendes bleibt unangetastet (`Klinik Nord` fuer Mandantenduplikate und `Mandant mit Inhalt`; `Freigabe Fremd` (cora) als fremder Mandant fuer neu1: `US-2.14 fremder Mandant`, kein neues Objekt).

**Minimale Objektzahl:** 23 Mandanten, 5 Konten (30 -> 53 Mandanten, 4 -> 9 Konten). Weitere Einsparung moeglich (siehe Verfeinerungen im Bericht): `Demo Fertig` und `Demo Leer` zu einem Mandanten falten (Reise-Kette, -7 Aufrufe), `Pruefer Ansicht` und `Manager Leer` brauchen nur lesend je einen Mandanten (nicht weiter reduzierbar), `lena` und `neu1` NICHT zusammenlegen (die Aussagen "genau ein Mandant" und "danach keiner" kollidieren).

### 2.4 Zaehlerwerte aus den Assertions (F4)

| Alt-Zeile | Assertion (Alt) | Neu (Objekt) | Aenderung |
|---|---|---|---|
| schema 24 | `1 Kategorie` nach Anlegen | `2 Kategorien` (`Kategorien Anlegen` hat `Vorhanden K`) | Zahl und Mehrzahl-Text |
| benutzer-manager 103/172/206 | `1 Manager` / `2 Manager` / `1 Manager` | gleich (`Manager Tastatur` 0 -> 1; `Manager Doppelklick` anna + dora = 2; `Manager Entziehen` 2 -> 1) | keine, Vorbelegung genau so |
| pruefer-demo 73/91 | `2 Personen mit Pruefrecht` / `1 Person mit Pruefrecht` | gleich (`Pruefer Zuordnen`: anna + dora; `Pruefer Entziehen`: anna + dora -> anna) | keine |
| schema 390 | `Pruefmerkmaltypen (1)` nach Zuordnung | gleich (`Detail Zuordnen` hat 0 Zuordnungen) | keine |
| schema 493/526/542 | `Pruefmerkmale (1)`/`(0)` | gleich (`Detail Anlegen` 0 -> 1 mit "Alle Pruefmerkmaltypen ... verwendet", `Detail Entfernen` 1 -> 0, `Detail Fehler` 0) | `Detail Einzeltyp` hat GENAU EINEN Typ |
| loeschen 59/112 | `Pruefmerkmaltypen (0)` nach Entfernen | gleich (`LZ Frei` 1 -> 0) | keine |
| loeschen 175/171 | "sein 1 Pruefmerkmal" / `Pruefmerkmale (1)` | gleich (`LO Abbrechen`, `LO Loeschen` je 1 Pruefmerkmal) | keine |
| loeschen 279/275/350 | "Zuordnung ihres 1 Pruefmerkmaltyps" / `Pruefmerkmaltypen (1)` | gleich (`LK Abbrechen`, `LK Loeschen` je 1 Zuordnung) | keine |
| loeschen 631/630/674/775 | `tbody tr .length === 1` (lena); "Endgueltig entfernt werden: 1 Kategorie" | `Loeschen Leer` ist lenas einziger Mandant; `Loeschen Inhalt` hat genau 1 Kategorie, nichts sonst | Kontrolle per `verify-dataset.mjs` |
| benutzer-manager 239 | Managerliste enthaelt eigenen Mandanten, nicht den fremden | neu1: `Manager Anmeldung` sichtbar, `Freigabe Fremd` nicht (cora) | `neu1` darf nur diesen einen Mandanten haben |
| schema 331/336 | 1 bis 5 Eintraege, alle `von userName`, erster = zuletzt angelegtes Pruefobjekt | zoe: genau 3 Eintraege (Typ, Kategorie, Objekt), erster `Zuletzt Objekt`, alle `von zoe` | Assertion auf `zoe` und `Zuletzt Objekt` |
| einleitung 249/251 | "Noch keine Mandanten." | bleibt, aber als Vortest-Schritt (F2) auf der leeren DB | siehe Paket 7 |

### 2.5 Aufteilung in `dataset/*.mjs`, Seed-Aufrufe

Module: `e2mandanten.mjs` (3 Mandanten, `E2_MANDANTEN`), `e2manager.mjs` (5, `E2_MANAGER`), `e2zuletzt.mjs` (1, `E2_ZULETZT`), `e2schema.mjs` (6, `E2_SCHEMA`), `e2loeschen.mjs` (3, `E2_LOESCHEN`), `e2pruefer.mjs` (3, `E2_PRUEFER`), `e2demo.mjs` (2, `E2_DEMO`); `accounts.mjs` um 5 Konten erweitert. Ein Modul je Thema mit eigener `clients`-Liste wie `profilanlegen.mjs`.

Geschaetzte zusaetzliche Seed-Aufrufe (heute **606**; Rechnung aus `seed.mjs`: 1 je POST/PUT/GET/Login):

| Posten | Aufrufe |
|---|---|
| 5 Konten (zoe 4, lena 4, dora 1, emil 1, neu1 1) | 11 |
| `e2mandanten` 3 Mandanten | 3 |
| `e2manager`: Leer 1, Tastatur 1, Doppelklick 2, Entziehen 3, Anmeldung 2 | 9 |
| `e2zuletzt`: Mandant, Manager, Typ, Kategorie, Zuordnung, Objekt | 6 |
| `e2schema`: Leer 2, Kategorien 3, Typen 3, Objekte 4, Aendern 12, Detail 16 | 40 |
| `e2loeschen`: `Schema Loeschen` 34, `Loeschen Leer` 2, `Loeschen Inhalt` 3 | 39 |
| `e2pruefer`: 2 + 2 + 3 | 7 |
| `e2demo`: 1 + 7 | 8 |
| **Summe** | **123** (Spanne 120 bis 135) -> ca. **730 Aufrufe** |

Seed-Dauer: 239 s fuer 606 Aufrufe im Dev-Stack unter Last (Protokoll 5a Welle 4, ca. 0,4 s/Aufruf) -> ca. +50 s (ca. 290 s); der Restore-Weg bleibt bei ca. 20 s. Seed-Fallback nur bei geaendertem `dataset*`/`seed*` (Hash).

## 3. Seed- und Verify-Erweiterungen

### 3.1 "Zuletzt bearbeitet" im Backend (geprueft)

Gelesen: `backend/.../application/RecentChangesService.java`, `adapters/outbound/persistence/JdbcRecentChangesRepository.java`.

- **Gefuehrt pro Benutzer UND ueber alle seine Mandanten, nicht pro Mandant und nicht nur eigene Aenderungen.** `RecentChangesService.list()` (Z. 36-53) nimmt die Mandanten, in denen der angemeldete Benutzer Rolle `MANAGER` hat (`access.myClientRoles()`, Filter `ClientRole.MANAGER`, Z. 41-45), laedt per SQL (`JdbcRecentChangesRepository.java:14-28`) Kategorien, Pruefmerkmaltypen und Pruefobjekte ALLER dieser Mandanten (`UNION ALL` ueber `category`, `check_element_type`, `unit_under_test`), sortiert `updated_at DESC, created_at DESC, kind, object_id`, `LIMIT 5`. `updatedBy` ist der letzte Bearbeiter des jeweiligen Objekts (Spalte `updated_by`), also unabhaengig vom Betrachter. Administrator: `AccessDeniedException` (`canManageClients`, Z. 39); Benutzer ohne Manager-Mandat: leere Liste.
- **Folge fuer die Datenbasis:** fuer `anna` (Managerin in fast allen 30 Mandanten der Datenbasis, in denen laufend Kategorien/Typen/Objekte geaendert werden) waere die Liste instabil: erster Eintrag und `von anna` haengen an der Reihenfolge der Datenabschnitte, Eintraege anderer Bearbeiter derselben Mandanten erscheinen mit. Daher das eigene Konto `zoe` mit GENAU EINEM Mandanten, in dem nur der Seed schreibt (als `zoe`), und kein Datenabschnitt aendert `Zuletzt Mandant`.
- **Seed-Reihenfolge:** `seedCategoriesStructure` (`seed.mjs:147-166`) legt Typen, dann je Kategorie Zuordnung, dann Pruefobjekte an; `manager = sessions[client.managers[0]]` (`seed.mjs:85`) ist `zoe`. Das Pruefobjekt entsteht damit zuletzt, also ist `Zuletzt Objekt` der erste Eintrag (`updated_at`), `updated_by = zoe`. Genau 3 Eintraege.
- Assertion neu (schema 326-351): `rows.length === 3`, alle `von zoe`, `rows[0].link === <Pfad von Zuletzt Objekt>`; 320 px und Klick auf den ersten Eintrag bleiben.

### 3.2 `seed.mjs`

| Stelle | Aenderung |
|---|---|
| `seed.mjs:10` (Import `accounts, clients, demoClientName, userKeys`) | zusaetzlich `passiveKeys`, `initialKeys` |
| `seed.mjs:55-67` (Konten-Schleife) | drei Typen: angemeldete Konten wie bisher (anlegen, Passwort wechseln, `sessions[key]`); `passiveKeys`: nur `POST /api/users` mit zufaelligem Initialpasswort; `initialKeys`: `POST /api/users` mit `accounts[key].initialPassword`, KEIN Login |
| `seed.mjs:76-92` `seedClient` | keine Aenderung noetig (`neu1` als Manager ohne Struktur und ohne Pruefer laeuft ueber den frueheren `return` bzw. `admin.post(managers)`); der Zugriff `sessions[client.managers[0]]` (Z. 85) wird nur bei `structure`/`inspectors` gebraucht; zur Sicherheit pruefen: nie `undefined`-Zugriff, wenn `managers[0] = 'neu1'` und `inspectors` leer |
| `seed.mjs:147-188` `seedCategoriesStructure` | genuegt; zu pruefen: Kategorie ohne `types`/`unitsUnderTest` (`Loeschinhalt`, `kategorie schreibweise`), Typ ohne Einheit (`Typ Ziel`, `unit` fehlt), Pruefobjekt ohne `elements`. Der Schluessel `structure.categories` MUSS gesetzt sein (auch als leeres Array bei `Typen Anlegen`), sonst nimmt `seedStructure` den Einzel-Kategorie-Zweig (`seed.mjs:100`) |
| `seed.mjs:241` (`zustand`-Text des Abzugs) | unveraendert, Mandantenliste kommt aus `clients` |

### 3.3 `verify-dataset.mjs` und Fassade

| Stelle | Aenderung |
|---|---|
| `dataset.mjs:27-30, 43-54` | Exporte `E2_*`, `clients` um die sieben Module |
| `verify-dataset.mjs:15-19` | `userKeys` (jetzt inkl. `zoe`, `lena`) melden sich an (`Anmeldung ...`); fuer `neu1` eine eigene Pruefung: Login mit `initialPassword` liefert `passwordChangeRequired === true` (Login verbraucht nichts); `dora`/`emil`: `GET /api/users` des Admins enthaelt sie |
| `verify-dataset.mjs:96-115ff` (Muster Profile Sperre/Kette) | je Modul datengetriebene Erwartungen am Eintrag (`expect: { managers: n, categories: n, types: n, units: n, assignments: n, elements: n, inspectors: n }`) statt je einer Sonderpruefung; Gegenprobe wie bei Welle 4 (`FAIL Mandant ...: 4 Profile ... (erwartet 3 ...)`) |
| neu: Rollen-Kontrollen | `Zuletzt Mandant`: `GET /api/my/recent-changes` als `zoe` -> genau 3 Eintraege, `[0].name === 'Zuletzt Objekt'`, alle `updatedBy === 'zoe'`; `lena`: `GET /api/my/clients` -> genau `Loeschen Leer`; `Manager *`: Zahl der Manager (0/0/1/2/1); `Pruefer *`: ausdrueckliche Pruefer (0/0/1); `Loeschen Inhalt`: genau eine Kategorie; `Schema Leer`: 0 Kategorien/Typen/Objekte |
| `lib/snapshot.mjs` (`datasetHash`) | haengt am Inhalt von `scripts/smoke/dataset/` und `seed.mjs` (README:573): Aenderung macht den alten Abzug UNGUELTIG -> Abzug einmalig neu erzeugen (Paket 1) |

### 3.4 Gekoppelte Folgen, die bleiben (Reihenfolge im Abschnitt festgeschrieben)

| Abschnitt | Folge | Grund |
|---|---|---|
| `US-2.26` | `LO Loeschen` loeschen (190) -> Name in anderer Schreibweise neu anlegen (218) | "Name wieder vergebbar" braucht den Loeschvorgang |
| `US-2.27` | `LK Loeschen` loeschen -> Name in GROSS neu anlegen (Teil von 339) | wie oben; ein Schritt |
| `US-2.28` | `LT Loeschen` (465) | wie oben; 320-px-Blockade (488) jetzt auf `LT Blockiert` VOR dessen Aufloesung (438); Reihenfolge `438a Blockade + 320 px`, `438b Aufloesen` |
| `US-2.29` | admin loescht `Loeschen Leer` -> admin alte Adresse/Neuanlage -> **lena** zuletzt ("verliert Zugriff", plus direkte Adresse "existiert nicht mehr") | `lena` liegt in der Gruppe `e2-lena` NACH der Admin-Gruppe |
| `E2-Demo` | `Demo Leer`: Manager zuordnen -> Schema -> Gewichtung/Pruefmerkmal | Reise-Kette (3 Schritte), eine Teilausfuehrung nur als Ganzes (`--only "E2 admin E2-Demo "`/`"E2 anna E2-Demo Reise "`) |
| `US-2.12 Managerseite` (`Manager Tastatur`) | Marke "Neu zugeordnet" und Abstandsmessung in EINEM Schritt (89 + 109) | die Marke ist fluechtig (`benutzer-manager.mjs:109`) |

## 4. Auftragsfolge

### 4.1 Reihenfolge und Begruendung

Die acht Altlauf-Dateien laufen als EINE Kette (Anmeldezustand, `K.*`/`S.*`, Seitenzustand). Damit der verbleibende Altlauf nach jedem Paket gruen bleibt, wird **vom Ende der Kette zum Anfang** umgestellt (der Schwanz haengt nicht vom Kopf-Rest ab, umgekehrt schon). Laufreihenfolge heute (`smoke.mjs:65-96`): `runA` (einleitung) -> `runB` (benutzer-manager) -> `runC` (schema) -> `runD` (loeschen) -> `runE` (pruefer-demo) -> `runF` (profile-1-5) -> `runG2` (matrix-nachlauf) -> Datenabschnitte -> `runK` (aufraeumen + Phase 2). Kettenglieder, die eine Umstellung in dieser Reihenfolge erzwingen:

- `benutzer-manager` Schritt 16 (`US-2.12 Manageranmeldung`, Z. 211) meldet `userName` an; ALLE folgenden Altlauf-Schritte (schema, loeschen bis US-2.28, pruefer-demo 1-12) setzen "angemeldet als userName" voraus. Er (und damit `neu1`) kann erst fallen, wenn deren Nachfolger umgestellt sind -> Paket 9 (davor Pakete 4 bis 8; `benutzer-manager` 1-15 folgen als Paket 10, weil sie VOR Schritt 16 laufen und nichts nachgelagert brauchen).
- `e2-schema` Schritt 21 (`US-2.32`, Z. 326) erwartet als ersten Eintrag `duplicateUnitName` aus US-2.22 -> muss VOR US-2.21/2.22 umgestellt werden (Paket 4 vor 6).
- `e2-schema` Z. 442-450 (`K.removal*`) wird von `e2-loeschen` verbraucht -> mit Paket 5 loeschen.
- `e2-loeschen` Z. 765-791 (letzter Schritt) meldet `userName` an; ohne US-2.29 endet die Kette nach US-2.28 ebenfalls als `userName` (US-2.25 bis 2.28 laufen als `userName`) -> kein Ersatz noetig.
- `e3-matrix-nachlauf.mjs:46-84` definiert `K.checkBase/checkUrl/completionPath/releaseProfile*/profileDeleteTrigger/inspectLogin/allDelete*` fuer `e4-abschluss`, `e4-versionierung`, `e4-pruefung` (siehe 5.1) -> Paket 2 lagert sie aus.
- Datenabschnitte werden bis zum Schlusspaket weiter ueber `deferredDataSteps` zurueckgestellt und laufen nach Phase 2 (`aufraeumen-datenbasis.mjs:204-209`); die neuen E2-Abschnitte duerfen deshalb an der Stelle des alten Codes stehen. Die endgueltige Reihenfolge je Konto (Anmeldewechsel minimieren) legt Paket 12 fest: `admin` (alle `E2 admin ...`, E1) -> `anna` -> `zoe` -> `lena` -> `neu1`; heute (Altlauf-Reihenfolge) waeren es ca. 14 Wechsel, danach 5.

Konvention (`group`): `e2-admin`, `e2-anna`, `e2-zoe`, `e2-lena`, `e2-neu1`. Namen `E2 <konto> <Abschnitt> <Schritt>` (2.1). Je Paket gilt Pflicht aus AGENTS.md: alten Block LOESCHEN, Grep auf 0 Treffer, `tsc --allowJs --checkJs` Filter `TS2304` 0 Treffer, Teillauf mit eingespielter frischer Datenbasis (`db-up.ps1 -Fresh -Name basis` + `backend-up.ps1`), Ergebniszeilen per `scripts\test-result.ps1`, hoechstens zwei Gegenproben (Sollwert, rot an der erwarteten Assertion), danach `Get-ChildItem scripts\smoke -Filter "_*"` leer. Volllauf (Orchestrator, `run-isolated.ps1`) nach Paket 5, 10, 11 und 12 = vier Gesamtlaeufe (Skript-Stories planen mindestens vier, AGENTS.md "Lehren E2").

### 4.2 Pakete

| Nr | Inhalt (alte Schritte -> neue Abschnitte) | Eingaben | Ergebnis | Pruefkriterien | min |
|---|---|---|---|---|---|
| **1** | **Alle Datenmodule, Seed, Verify, Abzug**: 7 Module (2.3/2.5), 5 Konten (`seed-accounts.json`, `accounts.mjs`), `seed.mjs` (3.2), `verify-dataset.mjs` (3.3), `dataset.mjs`-Fassade; Abzug einmalig neu (`scripts\smoke\seed.ps1`) | Abschnitte 2 und 3 dieses Plans; `profilanlegen.mjs`, `seed.mjs`, `verify-dataset.mjs`; Dev-Stack aus `scripts\dev` | `snapshots\basis.dump/json` neu, `verify-dataset.mjs` gruen mit den neuen Zeilen, KEINE Aenderung an `sections/` | Seed `Ergebnis: ok, <720..745> API-Aufrufe`; Verifier `Datenbasis in Ordnung` (Ausgabedatei); `Mandanten: 53`; Zoe-Liste genau 3; `lena` genau `Loeschen Leer`; Gegenprobe Verifier (ein Sollwert, z. B. `Loeschen Inhalt` 2 Kategorien -> `FAIL`, danach wiederhergestellt, Hash gleich); Stichprobe `--only "US-3.1 " --login anna` gruen; `git diff --name-only` nur `scripts/smoke/{dataset,seed*,verify-dataset,dataset.mjs}` | 25 (Seed ca. 5 min per `run-detached.ps1`; bei Ueberschreitung teilen: 1a Module + Seed, 1b Verify + Abzug) |
| **2** | **Schwanz Demo-Reise**: `pruefer-demo` 13-17 (Administratorwechsel, Demo), `e3-profile-1-5` (2), `e3-matrix-nachlauf` (`Mandant mit Inhalt`, Abzug-Schritt `:9`, Kopf-`K.*`), `aufraeumen` 1-3 (`Aufraeumen`, `Mandantengrenze`, `Mandant nicht mehr vorhanden`; Streichkandidaten 6.1) -> `E2 admin E2-Demo ` (Manager zuordnen `Demo Leer`), `E2 anna E2-Demo Reise ` (Schema, Gewichtung/Pruefmerkmal auf `Demo Leer`), `E2 anna E2-Demo Fertig ` (blockiert, Doppelter Name, Loeschen mit Abhaengigkeit auf `Demo Fertig`), `E2 admin Mandant mit Inhalt ` (Klinik Nord, Zaehlung = API, Escape) | `e2demo.mjs` aus Paket 1; `e2-pruefer-demo.mjs:155-259`, `e3-profile-1-5.mjs`, `e3-matrix-nachlauf.mjs`, `aufraeumen-datenbasis.mjs:4-66` | Neue Datei `sections/e2-demo.mjs`; `K.*`-Auslagerung nach `lib/paths.mjs` (Aufruf an der Stelle von `runG2`); `K.demo*`, `S.demoClientCreated`-Zweig in `attemptCleanup`, `demo*`-Konstanten aus `config.mjs:93-101` und `ctx` (`smoke.mjs:64`) entfernt (Grep 0); `e3-profilsperre.mjs:12` Kommentar angepasst | `--only "E2 anna E2-Demo "` 6/6 (frische Basis zweimal), Gruppen-Lauf; TS2304 0 Treffer ueber ALLE Dateien (e4-* nutzen die ausgelagerten `K.*`!); Volllauf-Teilbild: Altlauf endet ohne `aufraeumen` 1-3 gruen; Gegenprobe README (a) `CATEGORY_TYPE_IN_USE` (`CategoryTypesSection.tsx`, Kopie): `E2 anna E2-Demo Fertig Zuordnung entfernen` rot | 25 |
| **3** | **E1-Benutzer**: `aufraeumen` 4-9 (`Doppelter Name`, `Detail und Passwort-Reset`, `Loeschdialog`, `Eigenes Konto`, `Abmelden`, `Anmeldung bewahrt Rueckkehrpfad`) -> `E2 admin E1 ...` auf `anna` (Duplikat), `emil` (Reset + Loeschen) | `e2-benutzer-manager.mjs` (Z. 1-30 bleiben bis Paket 9), `aufraeumen-datenbasis.mjs:68-143` | `sections/e1-benutzer.mjs`; `aufraeumen-datenbasis.mjs` enthaelt nur noch Phase 2 (`:146-209`) -> Umbenennen in `datenbasis.mjs` | `--only "E2 admin E1 "` 6/6; `emil` verbraucht (frische Basis zweimal); letzte zwei Schritte (Abmelden, Rueckkehrpfad) liegen am Ende der `e2-admin`-Gruppe; README-Gegenprobe B (`README.md:61`, `safeReturnPath`) rot am neuen Namen (Kopie) | 20 |
| **4** | **US-2.29 und US-2.32**: `loeschen` 20-24 (Daten anlegen entfaellt) -> `E2 admin US-2.29 ` (Abbrechen/Escape auf `Loeschen`, Mandant mit Inhalt auf `Loeschen Inhalt`, leeren loeschen auf `Loeschen Leer`, 320 px), `E2 anna US-2.29 ` (anna sieht `Loeschen Inhalt` weiter, nicht `Loeschen Leer`), `E2 lena US-2.29 ` (verliert Zugriff, direkte Adresse); `schema` 21 -> `E2 zoe US-2.32 ` | `e2-loeschen.mjs:519-793`, `e2-schema.mjs:326-351`, `e2loeschen.mjs`, `e2zuletzt.mjs` | `sections/e2-mandant-loeschen.mjs`, `sections/e2-zuletzt.mjs` | Teillaeufe je Konto; `E2 admin US-2.29 ` zweimal nur mit frischer Basis; Zoe 3 Eintraege; Gegenprobe Zoe: `rows.length` Sollwert 4 -> rot an `Erwartet 3 Eintraege`; Seed-Schutz: Gegenprobe "Loeschen Inhalt hat 2 Kategorien" im Verifier (Paket 1) nicht wiederholen | 25 |
| **5** | **US-2.25 bis 2.28**: `loeschen` 1-19 -> `E2 anna US-2.25 ` bis `US-2.28 ` auf `Schema Loeschen` (3.4: Reihenfolge `LT Blockiert` Blockade/320 px vor Aufloesung); `schema:442-450` (`K.removal*`) entfernt | `e2-loeschen.mjs:1-518`, `e2loeschen.mjs` (Namen aus Paket 1) | `sections/e2-schema-loeschen.mjs` (14 Schritte), `e2-loeschen.mjs` ist leer -> Datei loeschen | Teillauf je US (frische Basis zwischen den Laeufen); Aufzeichnungs-Arrays (`categoryTypeDeleteRequests`, `unit...`, `categoryDeleteRequests`, `checkElementTypeDeleteRequests`) liefern im Datenlauf `+1`; Gegenproben (2): Sollwert `ein DELETE` -> `erhielt 1`; README-Gegenprobe (a) trifft jetzt `E2 anna US-2.25 Blockade`. **Orchestrator-Volllauf 1** (Altlauf ohne Loeschen/Demo/E1) | 25 |
| **6** | **Prueferbereich und US-2.21/2.22**: `pruefer-demo` 3-9 (US-2.15/2.16) -> `E2 anna US-2.15 ` auf `Pruefer Ansicht`/`Zuordnen`/`Entziehen`; `schema` 16-20 (US-2.21/2.22) -> `E2 anna US-2.21 `/`US-2.22 ` auf `Schema Leer`, `Objekte Anlegen`, `Schema Aendern` | `e2-pruefer-demo.mjs:23-114`, `e2-schema.mjs:227-324` | `sections/e2-pruefer.mjs`, `sections/e2-objekte.mjs` | `Zaehler 2 Personen`/`1 Person` exakt (2.4); `dora` Kandidat; `Pruefer Zuordnen` verbraucht (frische Basis); Altlauf danach ohne diese Schritte gruen (Volllauf-Teilbild) | 25 |
| **7** | **US-2.23/2.24**: `schema` 22-32 -> `E2 anna US-2.23 `/`US-2.24 ` auf `Schema Detail` | `e2-schema.mjs:354-557`, `Schema Detail` | `sections/e2-detail.mjs` (11 Schritte, aus 11 Altschritten ohne `D`: Schritt 27 und 31 werden entkoppelt) | `Detail Fehler` fuer 31 UND 32 lesend; `Pruefmerkmale (1)/(0)`; Gegenprobe: `Detail Einzeltyp` mit 2 Typen -> `Alle Pruefmerkmaltypen ... verwendet` rot (Sollwert des Seeds geaendert, nur in Kopie des Datenmoduls) | 25 |
| **8** | **US-2.17 bis 2.20**: `schema` 1-15 + `pruefer-demo` 1-2 -> `E2 anna US-2.17 `..`US-2.20 ` auf `Schema Leer`, `Kategorien Anlegen`, `Typen Anlegen`, `Schema Aendern`; `benutzer-manager:256-260` (`K.categoriesPath`, `K.categoriesCreatePath`, `K.categoryName`) und `K`-Eintraege entfernt | `e2-schema.mjs:1-224`, `e2-pruefer-demo.mjs:1-21` | `sections/e2-kategorien-typen.mjs` (ca. 17 Schritte; `e2-schema.mjs` und `e2-pruefer-demo.mjs` bis auf neu1-Schritte 10-12 leer) | Zaehler `2 Kategorien` (2.4); Duplikate gegen `Vorhanden K/T` und `Kategorie Ziel`/`Typ Ziel`; 21-Zeichen-Einheit; Fokus-Assertions unveraendert | 25 |
| **9** | **neu1 (Erstanmeldung als Manager)**: `benutzer-manager` 16-18 (`US-2.12 Manageranmeldung`, `US-2.14 Managerliste`, `US-2.14 Uebersicht`) + `pruefer-demo` 10-12 (`US-2.14 fremder Mandant`, `US-2.14 Meine Mandanten 320 px`, `US-2.12 Managerzugriff -> Keine Berechtigung`) -> `E2 neu1 US-2.12 `/`US-2.14 ` auf `Manager Anmeldung` (Erstanmeldung mit `seed.neu1.initialPassword`, fremder Mandant `Freigabe Fremd`) | `e2-benutzer-manager.mjs:211-261`, `e2-pruefer-demo.mjs:116-140`, `e2manager.mjs` | `sections/e2-neu1.mjs` (6 Schritte, Gruppe `e2-neu1`); nach diesem Paket ist `userName` nirgends mehr angemeldet (alle Folgeschritte der Kette sind umgestellt), `managerInitialPassword`/`managerNewPassword` und der `verifyManagerLoginOverApi`-Aufruf lesen `seed.neu1` | `neu1` wird verbraucht (frische Basis vor Wiederholung); Grep 0 fuer `managerInitialPassword`, `managerNewPassword`; `neu1` sieht in `Meine Mandanten` genau `Manager Anmeldung`, nicht `Freigabe Fremd`; Gegenprobe README (b) `ClientContextResolver.forMember` (Kopie): `E2 neu1 US-2.14 fremder Mandant` rot (zusammen mit `US-3.10 Mandantengrenze`) | 25 |
| **10** | **Manager-Zuordnung (admin)**: `benutzer-manager` 1-15 (E1 Navigation, kurzer Name, Testbenutzer anlegen; US-2.12/2.13/2.35; die `D`-Schritte 4, 5, 11 entfallen) -> `E2 admin E1 `, `E2 admin US-2.12 `, `US-2.13 `, `US-2.35 ` auf `Manager Leer/Tastatur/Doppelklick/Entziehen`; Testbenutzer `rauchtest-<Suffix>` bleibt liegen (F8) | `e2-benutzer-manager.mjs:1-209`, `e2manager.mjs` | `sections/e2-manager.mjs` (ca. 9 Schritte); `e2-benutzer-manager.mjs` und `e2-pruefer-demo.mjs` geloescht; `S.userName`, `S.secondManagerName`, `K.managerClientName`, `K.foreignClientName`, `K.managerPagePath` entfernt (Grep 0) | `dora` wird in `Tastatur`/`Doppelklick` verbraucht; `Marke + Abstand` EIN Schritt (3.4); Combobox-Optionstext `dora` exakt, `security_admin` nicht angeboten (Alt 94); **Orchestrator-Volllauf 2** (Altlauf nur noch `einleitung` 1-29; `userName`-Zweige in `attemptCleanup` pruefen) | 25 |
| **11** | **Einleitung/Mandanten (admin) und Vortest**: `einleitung` 8-12 (US-2.31, US-2.32 Administrator, US-2.34 Kopfzeile/Kontomenue/320 px), 14-22 (US-2.33 Hover, US-2.9 Pflicht, Umlaut anlegen, Schraegstrich, Doppelklick, Abbrechen, 320 px mit 100 Zeichen, US-2.33 Link-Hover, Duplikat gegen `Klinik Nord`), 23-29 (US-2.11 auf `Umbenennen`, `Umbenennen Schreibweise/Doppelklick/Konflikt`; die Anlage `acme-*` (D) und `Acme` entfallen); Vortest: `US-2.34 Passwortwechsel: Kontomenue ...` (Z. 89) in `PRETEST_STEPS` (Position 4), Schritt 13 (`US-2.9 Navigation, leerer Zustand und h1-Fokus`, Z. 245) wird zum LETZTEN Vortest-Schritt `US-2.9 Leerzustand "Noch keine Mandanten."` (F2; Navigation + Leerzustand + feste Aktion, nur der Teil, der die leere Liste braucht) | `einleitung-e2-mandanten.mjs:89-126, 129-545`, `e2mandanten.mjs`, `lib/config.mjs:62-69`, `lib/step.mjs:42` | `sections/vortest.mjs` (Z. 1-126 + F2-Schritt: 8 Schritte) und `sections/e2-mandanten.mjs` (ca. 19 Schritte); `einleitung-e2-mandanten.mjs` geloescht; `S.inLoginPretest=false` haengt am LETZTEN Eintrag von `PRETEST_STEPS` (`step.mjs:42`) | Vortest zeigt 8 statt 6 Schritte (nur Volllauf mit leerer DB, Teillauf per `--only` nicht pruefbar: Gegenprobe im Docker-Stack); Gruppe `e2-admin` ohne Zwischenwechsel; Duplikatmeldung `Dieser Mandantenname ist bereits vergeben.`; 100-Zeichen-Konstante; Gegenproben (2): Sollwert `Umbenannt`-Marker und `VERSION_CONFLICT`-Text (Teillauf); **Orchestrator-Volllauf 3** (Altlauf leer; Phasen `Vortest`, `Datenbasis`, `Datenabschnitte`) | 25 (Vortest-Teil ggf. eigener 10-Minuten-Auftrag) |
| **12** | **Schlusspaket: Altlauf-Code und Abzug entfernen** (4.3) | Stellenliste 4.3 | Volllauf = Vortest -> Datenbasis -> Datenabschnitte; `vor-aufraeumen`, `-Snapshot`, `restore-snapshot.ps1`, `attemptCleanup` weg; README/AGENTS aktualisiert; Reihenfolge je Konto (Gruppen) | **Orchestrator-Volllauf 4** im frischen Docker-Stack (`run-isolated.ps1 -Scope full`): `PHASE Vortest: 8/8`, `PHASE Datenbasis: 1/1`, `PHASE Datenabschnitte: n/n`, `Ergebnis: ... Schritte OK`; `smoke-scope.tests.ps1` gruen; Grep 0 Treffer (4.3); `counterproof-old-state.ps1` gegen `scope`-Aenderung geprueft | 25 |

Reihenfolge nicht parallel (alle Pakete ausser 1 aendern `smoke.mjs`/`config.mjs`/`lib/data.mjs`; ein Dev-Stack; Maven nicht beteiligt). Gesamt ca. 290 min Entwicklerzeit plus vier Volllaeufe (je ca. 5 bis 6 min). Die Abbruchregel (AGENTS.md, doppelte Zeitueberschreitung) gilt je Paket; ein Paket mit mehr als 50 min wird vor dem naechsten geteilt (Kandidaten: 1, 2, 11).

### 4.3 Schlusspaket: Stellen des Altlaufs (Grep-Stand 2026-12-15, `Datei:Zeile`)

| Datei:Zeile | Was | Aktion |
|---|---|---|
| `smoke.mjs:14-20, 21-24` | Importe `runA`..`runG2`, `runK` | durch neue Abschnittsimporte und `datenbasis`/`vortest` ersetzen |
| `smoke.mjs:53, 55-56` | Importe `createSnapshot`, `attemptCleanup`, `legacyOnly`, `snapshotDir`, `snapshotName`, `managerInitialPassword`, `deletion*Password`, `demo*` | entfernen (TS2304-Kontrolle) |
| `smoke.mjs:61` | `K = { clientSuffix, managerClientName, ..., demo*, checkBase, ... }` | alte Eintraege streichen; `checkBase`..`allDelete*` bleiben bis zur Auslagerung (Paket 2) |
| `smoke.mjs:64` | `ctx`-Aufzaehlung mit `legacyOnly`, `snapshotDir`, `snapshotName`, `demo*`, `deletion*`, `managerInitialPassword`, `deferredDataSteps` | bereinigen |
| `smoke.mjs:65-71, 96` | `await runA..runG2(ctx)`, `await runK(ctx)` | Aufrufreihenfolge neu: `vortest`, `datenbasis`, dann die Datenabschnitte nach Konto gruppiert |
| `smoke.mjs:103` | Meldung `Vortest Erstanmeldung fehlgeschlagen; Altlauf und Datenbasis wurden nicht ausgefuehrt` | "Altlauf" streichen |
| `smoke.mjs:109` | `await attemptCleanup()` | entfernen |
| `lib/step.mjs:14-23` | `dataStep`-Zweig, `legacyOnly`/`dataOnly`-Filter, Zurueckstellen in `deferredDataSteps` | vereinfachen: Phasen sind nacheinander, kein Zurueckstellen; `--data-only` bleibt als "ohne Vortest" |
| `lib/step.mjs:65-68` | `phaseOf` mit Zweig `'Altlauf'` und Label-Liste `['Vortest','Altlauf',...]` | Altlauf streichen |
| `lib/config.mjs:17-26` | Kommentar und `snapshotDir`/`snapshotName` (`vor-aufraeumen`) | entfernen (`composeProject`, `basisName` bleiben) |
| `lib/config.mjs:34, 36, 60` | `legacyOnly`, `deferredDataSteps` (`dataOnly` nur falls noch gebraucht) | entfernen |
| `lib/config.mjs:62-69` | `PRETEST_STEPS` | auf die Endfassung (8 Schritte, Paket 10) |
| `lib/config.mjs:81-91, 93-101` | `managerInitialPassword`, `managerNewPassword`, `deletion*Password`, `demo*` | entfernen |
| `lib/config.mjs:111` | Pruefung `startPassword`/`dataOnly && basisRestored` | auf Vortest-Bedingung anpassen |
| `lib/data.mjs:40-67` | `createSnapshot` (Metadatentext `zustand: Abzug unmittelbar vor "Aufräumen und Mandant löschen"`) | entfernen (`seed.mjs`/`lib/snapshot.mjs` haben eigene Fassung) |
| `lib/data.mjs:80-152` | `attemptCleanup` (Demo-Mandant, `cleanupUsers`) | entfernen; `loginForPartialRun` (69-78) bleibt |
| `lib/state.mjs` | `userName`, `secondManagerName`, `deletion*Name`, `*Created`, `demoClientCreated` | entfernen (Grep 0) |
| `sections/einleitung-e2-mandanten.mjs` | Kopf Z. 1-26, 129-545 | Z. 1-126 -> `vortest.mjs`, Rest siehe Pakete 10/11 |
| `sections/e2-benutzer-manager.mjs`, `e2-schema.mjs`, `e2-loeschen.mjs`, `e2-pruefer-demo.mjs`, `e3-profile-1-5.mjs`, `e3-matrix-nachlauf.mjs` | gesamte Dateien | geloescht (Pakete 2 bis 10) |
| `sections/aufraeumen-datenbasis.mjs:146-209` | Phase 2 (`Datenbasis`-Schritte, `S.prepareDataSection`, Zurueckstell-Schleife `:204-209`) | nach `sections/datenbasis.mjs`; Zurueckstell-Schleife entfaellt, `S.dataPhase` kann bleiben |
| `scripts/smoke/run-isolated.ps1:14, 38, 41-45, 88, 97` | Text "vier Phasen/Altlauf ca. 7 Minuten", Verweis `restore-snapshot.ps1`, `-Scope`-Beschreibung (`full`/`data`/`auto`), `-Snapshot` zwingt `full`, `--snapshot-dir/--snapshot-name` | Parameter `-Snapshot` entfernen; `-Scope`: `full` = mit Vortest, `data` = ohne Vortest (Vortest nur bei Aenderungen an Auth/Passwortseite noetig); Texte |
| `scripts/smoke/restore-snapshot.ps1` (ganze Datei; Standard `vor-aufraeumen` Z. 22/37/47) | Entwicklungsstack mit Abzug (Projekt `checkitdev`) | loeschen; Ersatz `scripts\dev\db-up.ps1 -Fresh -Name basis` |
| `scripts/dev/db-up.ps1:8, 13, 43, 64-70`; `scripts/smoke/seed.ps1:6` | Verweise auf `restore-snapshot.ps1` und `-Snapshot` | Texte anpassen (`checkitdev-backend/frontend`-Container entfaellt nur mit `restore-snapshot.ps1`) |
| `scripts/smoke/smoke-scope.ps1:3, 11, 25-29, 32, 68-73, 117`; `smoke-scope.tests.ps1:19, 24`; `README.md:584-606` | Tabelle "Wann Altlauf?" (Regel 8 `sections/ ausser e4-* = full`, Regel 10 `frontend/src/ sonst = full`) | Regeln neu schneiden: ohne Altlauf bleibt als Unterschied nur der Vortest (3 s); `smoke-scope` kann auf "Vortest ja/nein" (Pfad `frontend/src/auth/`, Passwortseite, Login) schrumpfen oder entfallen; Tests anpassen |
| `scripts/smoke/counterproof-old-state.ps1` | Bezug auf `-Scope`/Teillauf | auf neue Phasen pruefen |
| `scripts/smoke/README.md:3-11` (Skriptstruktur), `:55-65` (Gegenprobe, Schrittnamen), `:73-228` (E2-Abschnitte, "einmaliger frischer Wellenlauf"), `:214-227` (US-2.30), `:407` (`vor-aufraeumen enthaelt weiterhin Klinik Nord`), `:444-473` ("Entwicklung mit Abzug"), `:559-583` ("Volllauf in vier Phasen"), `:584-606`, `:606` | Altlauf-Texte, Abzug, Phasentabelle | neu schreiben: drei Phasen, E2-Abschnitte mit neuen Namen/Praefixen, "Datenbasis"-Weg einzig |
| `AGENTS.md:42-43, 45, 46-47, 50, 57` | "Zwei Wege" (Altlauf mit Abzug), "Aelterer Weg mit Abzug", "Lehren E4/Altlauf-Umbau", "Altlauf nur nach Pfadregel", Hash-Zeile erwaehnt Abzug | auf EINEN Weg kuerzen; Lehren nach `docs/lehren/` verschieben; Altlauf-Pfadregel ersatzlos |
| `docs/workflow/E4-pruefung/umbau/plan.md:16` | "E2 zurueckgestellt" | auf "umgesetzt" |
| `docs/workflow/R6-tempo-massnahmen/protokoll.md` 5a | Fortschreibung | Welle 6 mit den vier Volllaeufen |
| `sections/e3-profilsperre.mjs:12` | Kommentar verweist auf `aufraeumen-datenbasis.mjs` | auf `E2 admin Mandant mit Inhalt` |

Grep-Abnahme Paket 12 (alle 0 Treffer in `scripts/`, `README.md`, `AGENTS.md`): `Altlauf`, `vor-aufraeumen`, `attemptCleanup`, `createSnapshot` (ausser `seed`/`lib/snapshot.mjs`), `legacyOnly`, `deferredDataSteps`, `restore-snapshot`, `-Snapshot`, `snapshotDir`, `demoClient`, `managerInitialPassword`, `S.userName`, `K.clientSuffix`.

## 5. Risiken

### 5.1 Gemeinsame Variablen und ihre Nutzer in spaeteren Abschnitten (Grep ueber `scripts/smoke/sections` und `lib`, Stand 2026-12-15)

| Variable | Definition | Nutzer AUSSERHALB der acht Altlauf-Dateien | Massnahme |
|---|---|---|---|
| `K.clientSuffix` / `clientSuffix` | `einleitung:6` | **keine** (0 Treffer in den uebrigen `sections/*`, `lib/*`) | entfaellt mit den Zufallssuffixen (feste Konstanten, 2.1 Nr. 2) |
| `S.userName` / `userName` | `einleitung:4`, `lib/state.mjs` | `lib/data.mjs:128` (`attemptCleanup`) | Paket 10/12; E1-Schritte nutzen `anna`/`emil` |
| `S.secondManagerName`, `S.deletionManagerName` (`'anna'`), `S.deletionOtherManagerName` | `einleitung:18-22` | `lib/data.mjs:129-131`, `lib/state.mjs` | Paket 12 |
| `deletionManagerNewPassword` (= `seed.anna.password`, `config.mjs:87`) | `lib/config.mjs` | `e2-pruefer-demo` (Z. 201), `aufraeumen` (Z. 26, 40) | entfaellt (Konto `anna` ueber `loginAs`/`DATA_SECTIONS.login`) |
| `managerInitialPassword`, `managerNewPassword`, `deletionManagerInitialPassword`, `deletionOtherManager*Password` | `config.mjs:81-91` | nur die acht Dateien und `smoke.mjs:55,64` | Paket 9 (neu1) bzw. 12 |
| `demoClientName` (`'Klinik Nord'`) u. a. `demo*` | `config.mjs:93-101` | `lib/data.mjs:2, 63-64, 85, 115`, `lib/snapshot.mjs` (3 Treffer Metadaten), `lib/auth.mjs:114` (Parameter, harmlos) | Paket 2/12. **Falle:** `dataset.mjs:60` exportiert ein GLEICHNAMIGES `demoClientName` (ebenfalls `Klinik Nord`), das `seed.mjs:10, 60, 240` verwendet; beim Loeschen in `config.mjs` NICHT das Dataset-Export entfernen |
| `K.demo*` (`demoClientPath`, `demoCategoriesPath`, ...) | `e2-pruefer-demo:155-171` | `e3-matrix-nachlauf:26-28`, `e3-profile-1-5`, `aufraeumen` | Paket 2 (nur Altdateien) |
| **`K.checkBase`, `K.checkUrl`, `K.completionPath`, `K.releaseProfileListPath`, `K.releaseProfilePath`, `K.profileDeleteTrigger`, `K.inspectLogin`, `K.allDeleteName/ClientPath/Trigger`** | `e3-matrix-nachlauf.mjs:46-84` | `e4-abschluss.mjs` (`checkUrl` 66x, `K.inspectLogin` 11x, `completionPath` 5x, `K.checkBase` 6x), `e4-pruefung.mjs` (`checkUrl` 5x), `e4-versionierung.mjs` (`allDelete*` 19x, `releaseProfile*` 24x, `profileDeleteTrigger` 4x, `inspectLogin` 3x) | **HOCH-Risiko**: Paket 2 lagert sie in `lib/paths.mjs` aus (Aufruf an der Stelle von `runG2`); in Welle 4 fuehrte das Entfernen von Destrukturierungsnamen zu 289/313 (Protokoll 5a). Kontrolle `tsc --allowJs --checkJs`, Filter `TS2304`, ueber ALLE Dateien. `K.inspectLogin` ist faktisch ein zweites `loginAs` (`lib/auth.mjs:24`); Ersatz nur als eigene Story |
| `K.categoriesPath`, `K.categoryName`, `K.removal*`, `K.managerClientName`, ... | `benutzer-manager:256-260`, `schema:442-450` | keine; `e3-reise-lesen.mjs:17` und `e3-rollen.mjs:19` verwenden eine LOKALE `categoriesPath` (kein `K`), unkritisch | Pakete 5, 8, 10 |
| `S.demoClientCreated`, `S.userCreated`, `*Created` | `lib/state.mjs` | `lib/data.mjs:85, 116, 128-131` (`attemptCleanup`) | Paket 12 |
| Aufzeichnungs-Arrays (`categoryTypeDeleteRequests`, `unitUnderTestDeleteRequests`, `categoryDeleteRequests`, `checkElementTypeDeleteRequests`, `clientDeleteRequests`) | `lib/browser.mjs` | nur `e2-loeschen`, `e2-pruefer-demo`, `e3-profile-1-5`, `aufraeumen` | funktionieren im Teillauf (Beleg: `e3-profil-anlegen` "Doppelklick muss genau einen POST ergeben"); in den neuen Abschnitten weiter ueber `ctx` |
| `newPassword` (`config.mjs:79`, `seed.admin.password`) | `lib/config.mjs` | `lib/auth.mjs:45` (`ensureAdministrator`), `lib/api.mjs`, `lib/data.mjs` | bleibt (Vortest setzt das Seed-Passwort, F1) |
| `PRETEST_STEPS`, `S.inLoginPretest` | `config.mjs:62-69`, `einleitung:28` | `lib/step.mjs:42, 57`, `printResults` (`:65`) | Paket 11; Falle: `inLoginPretest=false` haengt am LETZTEN Eintrag |

### 5.2 Weitere Risiken

1. **Praefix-Kollisionen** (2.1): `US-2.34 Passwortwechsel` (Vortest) gegen ein Datenpraefix `US-2.34 ` -> Schritt wuerde zurueckgestellt; `US-2.32`/`US-2.12` mit zwei Konten. Loesung: Namensschema `E2 <konto> ...`.
2. **Abzug-Hash**: jede Aenderung unter `dataset/` oder an `seed.mjs` macht den Abzug ungueltig (`lib/snapshot.mjs`, README:573). Fehler im Datenmodell nach Paket 1 kosten einen Seed-Lauf (ca. 5 min) und einen neuen Abzug; Orchestrator vor jedem Volllauf `seed.ps1` laufen lassen, sonst Seed-Fallback im Stack (+70 s, mit ca. 730 Aufrufen eher +120 s).
3. **Verbrauchte Objekte**: Teillaeufe brauchen frische Basis (`db-up.ps1 -Fresh -Name basis` + `backend-up.ps1`); Anlegen mit FESTEN Namen (`Ähre & Co`, 100-Zeichen-Name, `Doppelklick`) laufen ein zweites Mal ins Duplikat. In jedem Abschnitt im Kopf "Folgezustand" festhalten (AGENTS.md Lehren E2/E4).
4. **Neue Managerrolle fuer `anna` in 14 weiteren Mandanten**: Datenabschnitte, die `anna`s `Meine Mandanten`-Zeilen zaehlen, gibt es laut Grep keine (`tbody tr`-Zaehler nur je Mandant in `e3-profil-anlegen:15`); `e3-rollen.mjs:28` prueft die Rolle je EIGENEM Mandanten. `ben`/`cora` bekommen keine neuen Rollen (2.1 Nr. 4). Stichprobe in Paket 1: `--only "Rollen anna "`, `--only "US-3.10 Mandantengrenze"`.
5. **Zaehler-Plural/Text**: `2 Kategorien` ist aus dem Frontend-Text abzuleiten (Meldung aus der echten Oberflaeche, AGENTS.md Lehren Altlauf-Umbau), nicht zu raten.
6. **Restore nach dem Vortest**: der Admin-Browser-Zustand ist danach ungueltig; `S.prepareDataSection` (`aufraeumen:187-202`) navigiert auf `/` und meldet je Abschnitt an (bestehender Mechanismus, bisher nach dem Altlauf identisch). Passwort des Administrators nach Restore = Seed-Passwort = das im Vortest gesetzte (`newPassword`).
7. **F1/Seed-Fallback**: bei ungueltigem Abzug fuehrt `aufraeumen:175` `seed.mjs --admin-changed` aus; Vortest hat das Admin-Passwort gewechselt -> kompatibel (heute dieselbe Lage).
8. **Fluechtige Marken** (`Neu zugeordnet`, `Neu angelegt`, `Umbenannt`): Schritte, die sie pruefen, bleiben Mutationsschritte; `Manager Tastatur` braucht Marke + Abstand in einem Schritt (3.4). Netzdrosselung (600/800 ms) bei Doppelklick-Schritten (`einleitung:330, 447`, `benutzer-manager:144`) ist zeitempfindlich; in Gruppenlaeufen unter Last zweimal laufen lassen, beide Ergebnisse nennen.
9. **Erstanmeldung `neu1`**: `verifyManagerLoginOverApi` (`lib/auth.mjs:71`) loggt per API ein und verbraucht nichts; der Browserschritt aendert das Passwort (verbraucht). Wegen des abgeschwaechten Hashes (`CHECKIT_PASSWORD_HASH_ITERATIONS=1000`, AGENTS.md) muss `neu1` im selben Dev-Backend angelegt worden sein wie getestet wird; ein Abzug mit starken Hashes macht Anmeldungen langsam (0,6 s).
10. **Reihenfolge der Gruppen** (5 statt ca. 14 Anmeldewechsel): Abschnitte derselben `group` muessen in `smoke.mjs` hintereinander stehen, sonst wechselt `step()` das Konto (`step.mjs:31-35`). Admin-Gruppe: `E2 admin E1 ...` mit den zwei letzten Schritten (Abmelden, Rueckkehrpfad) ganz am Ende; `lena` NACH allen `admin US-2.29`-Schritten; `E2 anna E2-Demo Reise` NACH `E2 admin E2-Demo`.
11. **Laufzeit**: Erwartung (Belege Protokoll 5a, Welle 3/4): kein Zeitgewinn, Nutzen ist Entkopplung und das Entfallen von Altlauf-Code/Abzug. Schaetzung Volllauf heute 311 s (Vortest 3, Altlauf 120, Datenbasis 7, Daten 181): neu Vortest ca. 6 s, Datenbasis 7 s, Daten ca. 181 + 110 s = ca. 300 s; der Seed im Fallback wird um ca. 50 s laenger, der Restore-Weg bleibt unveraendert.
12. **Gegenprobe-Anker der README** (konkret):
    - `README.md:60` (Variante A, Login-Felder bei `pending`): Schritt `Anmeldefehler: Eingabefelder bleiben bedienbar und Fokus bleibt im Formular` bleibt UNVERAENDERT im Vortest (Paket 11 darf Z. 37 nicht umbenennen).
    - `README.md:61` (Variante B, `safeReturnPath`): Schritt `Anmeldung bewahrt geschuetzten Rueckkehrpfad mit Query und Fragment` (`aufraeumen:131`) wird `E2 admin E1 Anmeldung bewahrt ...` (Paket 3); README-Text anpassen.
    - `README.md:224` (a, `CATEGORY_TYPE_IN_USE`, `CategoryTypesSection.tsx`): rot bisher an `Zuordnung entfernen: blockiert` und `US-2.25 Blockade -> ...`; neu `E2 anna E2-Demo Fertig Zuordnung entfernen: blockiert` und `E2 anna US-2.25 Blockade ...` (Pakete 2, 5).
    - `README.md:225` (b, `ClientContextResolver.forMember`, Mandantengrenze): rot bisher an `Mandantengrenze` (Altlauf `aufraeumen:22`, wird gestrichen, 6.1) und `US-2.14 fremder Mandant`; neu `E2 neu1 US-2.14 fremder Mandant ...` PLUS `US-3.10 Mandantengrenze ...` (`e3-mandantengrenze.mjs`, dort bereits als Backend-Gegenprobe 2 belegt, Protokoll 5a Nr. 1). Der Anker bleibt damit zweifach belegt. Gegenprobe in Paket 9 wiederholen (hoechstens zwei je Paket).
    - `counterproof-old-state.ps1` und `smoke-scope.ps1` bauen auf der Altlauf-Pfadregel (`sections/ ausser e4-*` = `full`); nach Paket 12 neu schneiden (4.3).

### 5.3 Echte Blocker (Stand der Pruefung)

Keine, die den Plan verhindern. Vorbedingungen, die vor Paket 1 zu bestaetigen sind: (a) `POST /api/users` mit festem Initialpasswort fuer `neu1` ohne anschliessenden Wechsel ist moeglich (der Seed tut es heute mit Zufallspasswort, `seed.mjs:58`; ob das Backend ein festes Initialpasswort mit Sonderzeichen/Mindestlaenge akzeptiert, ist nicht geprueft), (b) die Backend-Antwort von `/api/my/recent-changes` enthaelt `updatedBy` und `name` in der fuer die Verifikation benoetigten Form (`RecentChangesController.java:21`, nicht ausgelesen), (c) die Zaehlertexte `2 Kategorien` usw. (Frontend). Alle drei sind Pruefungen innerhalb von Paket 1, keine Planaenderung.

## 6. Streichkandidaten (nur mit Beleg, dass eine andere Stelle dieselbe Aussage prueft)

### 6.1 Streichen empfohlen (Beleg vorhanden)

| Schritt (Alt) | Aussage | Beleg: wo sie weiter geprueft wird |
|---|---|---|
| `Mandantengrenze` (`aufraeumen:22-33`) | Managerin sieht einen fremden Mandanten nicht ("Dieser Mandant existiert nicht mehr.") | `e3-mandantengrenze.mjs` (`US-3.10 Mandantengrenze ...`: Profil-Adresse des fremden Mandanten `Freigabe Fremd`, Backend-Gegenprobe 2 rot, Protokoll 5a Nr. 1) und `E2 neu1 US-2.14 fremder Mandant` (Mandantenuebersicht desselben Mandanten, gleicher Text) |
| `Mandant nicht mehr vorhanden`, Teil 1 (`aufraeumen:44-45`) | Managerin oeffnet die Adresse des geloeschten Mandanten -> "existiert nicht mehr" | neuer Zusatz im Schritt `E2 lena US-2.29 ...` (Managerin `lena`, direkte Adresse von `Loeschen Leer` nach dessen Loeschung) plus `US-2.29 alte Adresse` (admin, Alt Z. 745-747) |
| `Mandant nicht mehr vorhanden`, Teil 2 (`aufraeumen:46-65`, Benutzer `anna` per UI loeschen) | Benutzer loeschen | `E2 admin E1 Loeschdialog ...` (Benutzer `emil` loeschen: Dialogfokus, Escape, Bestaetigung); das Loeschen des Altlauf-Benutzers `anna` ist reines Aufraeumen (F8) |
| `Aufraeumen und Mandant loeschen` (`aufraeumen:4-20`; Klinik Nord wird geloescht) | Dialog nennt dieselben Zahlen wie die API; ein DELETE 204; h1-Fokus | Zahlenvergleich Dialog = API: `E2 admin Mandant mit Inhalt` (`e3-matrix-nachlauf:24-32` -> `assertClientDeleteCounts`, Klinik Nord, Escape; die Einzahl "ein Profil" haengt an der gelesenen Zahl, `e3-profilsperre.mjs:12`); ein DELETE 204 und Mandant weg: `e4-versionierung` `US-4.6` (`Alles Loeschen`) und `E2 admin US-2.29 leeren Mandanten loeschen` (Fokus auf h1). Klinik Nord darf NICHT geloescht werden (gebraucht von E3/E4 und `Mandant mit Inhalt`) |
| `US-2.25 direkte Detailnavigation auf eigene Kategorie abwarten` (`loeschen:33-37`) | Wartebedingung `.category-types__list li` | dieselbe Bedingung steht im Folgeschritt (`loeschen:41`); keine eigene Assertion |
| `US-2.12 zurueck als Administrator -> Benutzerbereich` (`pruefer-demo:142-153`) | Zustandswechsel userName -> admin, Benutzerliste sichtbar | Anmeldung und Navigation des Administrators: `Rollen admin ...`, `E2 admin E1 Navigation zu Benutzer` |
| Schritte der Art D (Datenvorbereitung): `US-2.12 Mandant fuer Managerzuordnung anlegen`, `US-2.14 fremden Mandanten ... anlegen`, `US-2.12 zweiten Managerbenutzer ... anlegen`, `US-2.25/2.26/2.27/2.28 ... anlegen bzw. vorbereiten` (4), `US-2.29 eigene Benutzer und zwei eigene Mandanten anlegen` | Anlegen von Mandant, Benutzer, Zuordnung, Kategorie, Typ, Objekt, Pruefmerkmal | die A/Z-Schritte der eigentlichen Abschnitte: Mandant `US-2.9`, Benutzer `E1 Gueltigen Testbenutzer anlegen`, Manager `US-2.12`, Kategorie/Typ/Objekt `US-2.17/2.19/2.21`, Zuordnung `US-2.23`, Pruefmerkmal `US-2.24`; die Zusatzassertion "anna sieht genau einen Mandanten" (Z. 630-631) lebt als Verifier-Pruefung und im `lena`-Schritt weiter |

Summe: ca. 13 Schritte entfallen (9 D-Schritte, 3 aus `aufraeumen`, 1 Zustandswechsel), 1 Schritt kommt dazu (`lena`), 2 verschmelzen (`Manager Tastatur` Marke + Abstand, `Manager` 89 + 109), 2 wandern in den Vortest (`US-2.34 Passwortwechsel`, Leerzustand). Datenabschnitte: ca. 173 -> ca. 290 Schritte; Vortest 6 -> 8.

### 6.2 Kandidaten, nur nach Entscheidung des Auftraggebers (F5 verlangt sie derzeit mit eigenen Mandanten; nicht gestrichen)

| Schritt | Beleg fuer Doppelung | Was NICHT gedeckt waere |
|---|---|---|
| `Schema anlegen`, `Gewichtung und Pruefmerkmal` (`pruefer-demo:197-245`) | Anlegen Kategorie `US-2.17`, Typ mit Einheit `US-2.19`, Objekt per Tastatur-Kategorie `US-2.21`, Zuordnung + Gewichtung `US-2.23`, Pruefmerkmal + Standardmenge `US-2.24` | das ZUSAMMENSPIEL als Reise; entfiele mit `Demo Leer` (-1 Mandant, -1 Seed-Aufruf) |
| `Zuordnung entfernen: blockiert` (`pruefer-demo:247-259`) | `E2 anna US-2.25 Blockade` (CATEGORY_TYPE_IN_USE nennt Objekt, Dialog bleibt, Fokus, ein DELETE, 320 px) | nichts Eigenes |
| `Doppelter Name` (`e3-profile-1-5:6-15`) | `US-2.17 Duplikat` (gleicher Text "Dieser Name ist bereits vergeben.", Eingabe und Fokus bleiben, Gross-/Kleinschreibung) | nichts Eigenes |
| `Loeschen mit Abhaengigkeit` (`e3-profile-1-5:17-45`) | `US-2.24` Pruefmerkmal entfernen, `US-2.25` ein DELETE, `US-2.27` Blockade nennt Objekt, ein DELETE | der DOPPELKLICK auf "Kategorie loeschen" = genau ein DELETE: dann in `E2 anna US-2.27 Blockade` auf `doubleClick` umstellen, bevor gestrichen wird |

Gewinn bei Streichung aller vier: ca. 6 Schritte (ca. 10 bis 15 s je Volllauf), `Demo Fertig` und `Demo Leer` (-8 Seed-Aufrufe, -2 Mandanten); Risiko: die einzige Abdeckung des Doppelklick-DELETE bei Kategorie-Loeschung.

### 6.3 Nicht streichen (Gegenbeleg)

`US-2.17 Ruecklink`/`US-2.15 Ruecklink` (Fokus auf h1 nach Rueckkehr: einzige Pruefstellen), `US-2.35` Fokusrahmen und Marke/Aktion-Abstand (Regressionsschutz, einzige Stellen), `US-2.12 Managerseite bei 320 px`, `US-2.34 Passwortwechsel: Kontomenue nur mit Abmelden` (Pflichtwechsel-Zustand existiert nur im Vortest), alle Vortest-Schritte, `US-2.11 VERSION_CONFLICT` (einziger Konfliktpfad im Browser).


