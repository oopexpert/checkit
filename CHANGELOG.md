# Changelog

## 0.10.0 (2026-12-23)

- feat: Kommentar je Bewertung, Ebene am Pruefmerkmaltyp (Abfragereihenfolge), Standardmenge aus der Pruefung nachfuehren
- US-F1.3: Standardmenge wird aus der Pruefung nachgefuehrt (nicht versionsrelevant)
- US-F1.2: Ebene am kategorisierten Pruefmerkmaltyp (Reihenfolge der Abfrage, versionsrelevant)
- US-F1.1: Kommentar je Zeile (Bewertung), optional bei bewertet, Pflicht bei nicht bewertet

## 0.9.0 (2026-12-21)

- feat: Online-Doku auf Englisch, Fussbereich-Link sprachabhaengig

## 0.8.1 (2026-12-21)

- fix: Anmelden-Button auf der Anmeldeseite zentriert
- fix: Layout der Pruefobjekt-Seite bleibt stabil, wenn Typen spaet eintreffen; Rauchtest stabil mit 4 Workern, --cpu-throttle
- fix: Fokus nach dem Loeschen eines Qualitaetsmerkmaltyps wird nach dem Entfernen des Dialogs gesetzt (kein Rennen mit dem Frame)
- US-K1.1: Von Mein Konto zur vorigen Seite zurueckkehren (Zurueck bzw. Zur Startseite)

## 0.8.0 (2026-12-20)

- US-I1.1: Sprache auf der Seite Mein Konto waehlen (Deutsch/English, sofort, im Browser gespeichert)
- feat: Englisch als zweite UI-Sprache (Browsersprache), Rauchtest-Browser fest Deutsch

## 0.7.0 (2026-12-20)

- feat: Zugehoerige je Mandant - Manager sieht nur noch Benutzer seiner Mandanten (Etappe Z1)
- US-Z1.7: Rauchtest, Datenbasis und Demo fuer Zugehoerige je Mandant (Seed, Abschnitte, Altabschnitte)
- US-Z1.6: Manager-Zuordnung und -Entzug ohne Leserolle, Rueckbau der Wurzelrolle im Bootstrap; Rauchtest in Z1.7
- US-Z1.5: Manager vergibt die Pruefer-Rolle nur an Zugehoerige seines Mandanten; Rauchtest und Seed in Z1.7
- US-Z1.4: Administrator entzieht Zugehoerige (Kaskade Pruefer, dann Zugehoeriger); Rauchtest in Z1.7
- US-Z1.3: Administrator ordnet Zugehoerige einem Mandanten zu (Liste, Kandidaten, Zuordnen, V24); Rauchtest in Z1.7
- US-Z1.2: Bestandsmigration der Pruefer, Uebergangsmodus, strenger Lesepfad (Pruefrecht und Sicht-Recht)
- US-Z1.1: Rolle Zugehoeriger mit Recht Mandant sehen; Zugehoeriger ist kein Pruefer (forInspector)

## 0.6.0 (2026-12-19)

- feat: intelligente Speicher-Warteschlange der Erfassung; Widerspruch zwischen Menge und Bewertung rot markiert
- fix: Fehlermeldung einer Bewertungszeile verbreitert die Zeile nicht mehr
- fix: Abmelden gibt der Anmeldeseite kein Rueckkehrziel mit (anderes Konto landet nicht auf der Seite des vorigen)

## 0.5.4 (2026-12-17)

- fix: Erfassungsseite flackert beim Weiterschalten nicht mehr; Fokus nach Freigabe zuverlaessig; Rauchtest-Wartebedingungen

## 0.5.3 (2026-12-17)

- fix: Pflegeseiten (Pruefobjekt, Kategorie, Pruefprofil, Pruefer) mit einheitlichem Zeilenmuster

## 0.5.2 (2026-12-16)

- fix: Ansicht abgeschlossener Pruefungen schlanker, Abstaende bei Fehlermeldungen

## 0.5.1 (2026-12-16)

- US-C1.2: Vom Impressum zurueckkehren (Zurueck bzw. Zur Startseite)
- fix: Erfassung zeigt beim Sammelklick die Zahlen sofort in den Feldern

## 0.5.0 (2026-12-16)

- feat: Online-Doku zu den Fachobjekten, verlinkt im Fussbereich neben dem Impressum

## 0.4.0 (2026-12-16)

- feat: Pruefungsuebersicht und -liste ueberarbeitet (Statussymbole, Standardfilter Offen, Auswahl mit Symbolen, Fortschrittsbalken mit begruendet nicht bewertet, gelbe Karte fuer nicht bewertete Pruefobjekte)

## 0.3.2 (2026-12-16)

- fix: Erfassungsseite stabiles Layout, Alles ok zuerst, Weiter wartet auf laufende Speicherung

## 0.3.1 (2026-12-16)

- fix: Anmeldebereich senkrecht zentrieren
- fix: Ablaufhinweis auf der Anmeldeseite nicht nach Neuladen erneut anzeigen
- fix: Fokus auf dem umbenannten Qualitaetsmerkmaltyp bleibt auch nach einer Zwischenantwort ohne den Typ erhalten
- fix: Pruefprofil-Anlegeformular fokussiert nach Direktaufruf das Namensfeld statt der Ueberschrift
- fix: Fokus auf dem umbenannten Qualitaetsmerkmaltyp bleibt beim erneuten Laden der Profildetailseite erhalten

## 0.3.0 (2026-12-14)

- style: Pruefungsuebersicht abgeschlossen, Pruefmerkmal als Link in den Lesemodus statt Aufklappen; Rauchtest umgestellt
- style: Lesemodus der Erfassung zeigt Begruendungen, Menge 0 und fehlende Zeilen vollstaendig; Rauchtest misst es
- fix: Rauchtest US-4.17 Kopf der abgeschlossenen Uebersicht auch fuer Pruefer (ohne Wieder-oeffnen-Knopf)
- style: Erfassung, Rueckfrage beim Verlassen mit unvollstaendigen Angaben (Uebersicht, Menue, Browser-Zurueck); Rauchtest misst es
- style: Zurueck-Links oben links ueber der Ueberschrift (Teil 2); Rauchtest misst es
- style: Zurueck-Links oben links ueber der Ueberschrift (Teil 1: Stammdaten); Rauchtest misst es
- style: Fortschrittstext der Erfassungsseite wie Uebersicht ('x von y Bewertungen')
- style: Knoepfe aus Links ohne Unterstreichung; Rauchtest misst es
- style: Pruefungsuebersicht, Zelle fuer 'Abgeschlossen am' bleibt frei, Abschliessen-Knopf eine Zeile tiefer; Rauchtest misst es
- style: Pruefungsuebersicht, offene Pruefung mit Spalte 'Abgeschlossen am' ohne Datum und Knopf 'Pruefung abschliessen' darunter; Rauchtest misst es
- fix: Rauchtest, Wartebedingungen mit fetch warteten nicht (Promise ist immer wahr) und US-4.31 Rest erfuellt begruendet die richtige Zeile
- fix: US-4.31 Rauchmessung der begruendeten Zeile stabilisieren
- style: Dialog-Rauchmessung unabhängig von Erfassungsfeldern machen
- style: Dialog komplett nicht bewerten, kleinere Ueberschrift, Textfeld wie andere Textfelder und hoeher; Rauchtest misst es
- style: Zurueck-Link der Pruefungsuebersicht und Zusammenfassung heisst 'Zu den Pruefungen'; Rauchtest angepasst
- fix: Erfassung, Sammelknopf 'Rest erfuellt' ohne Zaehlung und ohne nicht bewertete Zeilen; Rauchtest misst es
- style: Pruefungsuebersicht, ausgeschlossenes Pruefobjekt mit Hinweisdreieck an der Ueberschrift, Pruefmerkmale nicht navigierbar; Rauchtest misst es
- style: i18n-Tests pruefen vier Spalten und Hinweisbegriffe der Pruefungsuebersicht
- style: Pruefungsuebersicht, Hinweisdreieck bei begruendet nicht bewerteten Zeilen mit Text fuer Screenreader, Zusammenfassungszeile entfaellt; Rauchtest misst es
- style: Pruefungsuebersicht, Pruefmerkmale als Tabelle mit Spalten Pruefmerkmal, Menge, Hinweis, Zustand; Rauchtest misst es
- style: Pruefungsuebersicht, Zurueck-Link oben links ueber der Ueberschrift; Rauchtest misst es
- style: Pruefungsuebersicht, Breitenmessung stabil und Loeschaktion gezielt; Rauchtest
- style: Pruefungsuebersicht, Knopfbreiten und Metadatenlayout; Rauchtest misst es
- style: Dialog komplett nicht bewerten, Feld unter Beschriftung und groessere Ueberschrift; Rauchtest misst es
- style: Pruefungsuebersicht, Kopf in einer Zeile (Erstellt von, Angelegt am, Abgeschlossen am mit Wieder-oeffnen-Knopf), ohne Zaehl-, Zustands- und Keine-Fehlenden-Zeile; offene Pruefung ohne dritte Spalte; Rauchtest misst den Kopf
- style: Erfassung, am letzten Pruefmerkmal oben rechts 'Zur Zusammenfassung' als Link; bei aktivem 'Pruefmerkmal nicht bewerten' entfaellt der Link unter den Bewertungen; Rauchtest belegt es
- style: Erfassung, am letzten Pruefmerkmal Sammelaktion als Link 'Alle x erfuellt, weiter zur Zusammenfassung' (Uebrige/Weiter-Varianten); Rauchtests angepasst
- fix: Hauptaktion der Erfassung als Link in voller Breite mit Abstand und ohne Unterstreichung (klebte an den Bewertungen); Rauchtest misst es
- style: Erfassung, oben links 'Zurueck: ...' (nur mit vorherigem Pruefmerkmal), 'Uebersicht' in der Mitte, Zurueck-Knopf unten entfaellt; Rauchtest misst es
- style: Erfassungsseite ohne 'Pruefobjekt komplett nicht bewerten' (Funktion steht in der Pruefungsuebersicht); Rauchtests US-4.30c auf die Uebersicht umgestellt
- feat: Pruefobjekt in der Pruefungsuebersicht komplett nicht bewerten (Dialog mit Pflichtbegruendung); Rauchtest US-4.30d
- style: Erfassung, Mengenfeld rechts auf Hoehe der Ueberschrift mit der Einheit daneben (Beschriftung nur fuer Screenreader); Rauchtest misst es
- style: Erfassung, bei aktivem 'Pruefmerkmal nicht bewerten' kein Sammel- und kein Weiter-Knopf mehr (Weg weiter: Link 'Als Naechstes')
- style: Erfassung, erledigte Bewertungen gruen gerahmt (Feld bzw. Zeile), Text 'Bewertet' fuer Screenreader; Rauchtest belegt es
- style: Erfassung, 'Als Naechstes' als Navigationslink rechts neben 'Uebersicht', grauer Weiter-Knopf entfaellt; Rauchtest misst die Zeile
- style: Erfassung ohne Knopf 'Naechste offene Bewertung' (Hinweis 'Alles bewertet' bleibt)
- style: Bewertungszeile 'nicht bewertet' zeigt die Begruendung nur einmal (Beschriftung 'Begruendung', kein Zusatztext)
- style: Erfassung, Bereich 'Bewertungen' ausgeblendet solange 'Pruefmerkmal nicht bewerten' aktiv ist; Rauchtest belegt es
- style: Umschalter 'Pruefmerkmal nicht bewerten' zentriert und im aktiven Zustand hervorgehoben
- style: Erfassung, Bewertungszeilen kompakter (kein reservierter Platz unter jeder Zeile ohne Fehlermeldung); Rauchtest misst den Platz
- style: Erfassung, mehr Abstand zwischen 'Pruefmerkmal nicht bewerten' und den Bewertungen
- style: Begruendungsfeld des Pruefmerkmals nur nach Aktivieren sichtbar (hidden wurde von display: grid ueberschrieben); Rauchtest-Schritt belegt es
- style: Erfassung ohne Kontextzeile 'Kategorie, Pruefobjekt x von y, Pruefmerkmal x von y'
- style: Erfassung, Eingabefeld schmaler (6rem), Feld und Knoepfe einer Bewertung in einer Zeile, Fehlermeldung direkt darunter; Rauchtest misst die Zeile
- style: Erfassung, 'Alle x erfuellt, weiter' unter den Bewertungen, Pruefmerkmal-nicht-bewerten mit Begruendungsfeld darueber
- style: Eingabefelder der Erfassung schmaler (8rem), damit die Knoepfe nicht umbrechen
- style: Erfassung, Fehlermeldung der Bewertung unter dem Feld, Beschriftung direkt am Feld
- style: Ueberschrift der Bewertungsfelder in der Erfassung 'Bewertungen' statt 'erfuellt'
- style: Erfassung zeigt 'x von y bewertet' zentriert unter dem Fortschrittsbalken
- style: Erfassung ohne Text 'Standardmenge x, hier y' am Mengenfeld
- style: Erfassung ohne Text 'x von y erfuellt' an den Bewertungszeilen
- style: Erfassung zentriert den Bildschirmausschnitt nicht mehr beim Fokussieren eines Feldes
- style: Mengenfeld der Erfassung wie die anderen Felder (Schriftgroesse), Beschriftung direkt am Feld, Fehlertext unter dem Feld
- style: Beschriftungen der Pruefungsuebersicht (Angelegt am, Zustand, Erstellt von, Pruefobjekt suchen) fett
- style: Pruefungsuebersicht umgebaut (Suche ueber der Liste, Loeschen neben der Ueberschrift, nur noch 'x von y Bewertungen' unter dem Balken, Pruefobjekt-Karten als kompakte Tabelle mit Statussymbolen)

## 0.2.0 (2026-12-13)

- feat: Impressum und Fussbereich auf jeder Seite; Mandant bearbeiten statt umbenennen (US-C1.1)

## 0.1.1 (2026-12-13)

- US-4.34: Logo ersetzt Markentext und Start, schlanke Anmeldeseite
- fix: Staging-Zertifikate vor der Produktionsbestellung entfernen und Caddy einmal neu starten; Stand HTTPS

## 0.1.0 (2026-12-13)

- fix: Frontend-Tests laufen in fester Zeitzone Europe/Berlin (schlugen auf UTC-Runnern fehl)
- feat: Javalin liefert das gebaute Frontend aus (Statik, SPA-Rueckfall, Sicherheitsheader)
- US-4.30c: Pruefobjekt komplett nicht bewertet (V22, Route, Dialog, Uebersicht, Zusammenfassung, Rauchtest-Abschnitt)
- US-4.30b: Pruefmerkmal-Ebene nicht bewertet (V21, ITEM_NOT_RATED, Schaltflaeche, Rauchtest-Abschnitt, Altabschnitte angepasst)
- US-4.30a: Zeilenebene nicht bewertet (V20, Route, Zeile mit Umschaltern und Alles ok, Rauchtest-Abschnitt)
- US-4.33: Rauchtest-Abschnitt (Regression), Story Done mit Einschraenkung; Design US-4.30
- US-4.33 Teil 1: automatisches Senden nach Rueckkehr des Netzes (Hook, Komponententests); Browserbeleg offen
- US-4.31, US-4.32: Zeilenlayout (Name oben), Toast beim Speichern, Fehlermeldung Menge zu klein
- feat: start.ps1 spielt den Abzug basis automatisch ein (-Leer, -Snapshot)
- US-4.29: Story abgeschlossen (smoke.mjs 5940 -> 81 Zeilen, Volllauf 255/255), Lehren Skript-Zerlegung
- US-4.29 Stufe C: UI, Anmeldung, Schritte und Daten in lib/ui, auth, step, data; smoke.mjs auf 81 Zeilen (Volllauf 255/255)
- US-4.29 Stufe B: Konfiguration und Browser-Funktionen in lib/config.mjs und lib/browser.mjs (Regression 69/69)
- US-4.29 Stufe A: veraenderlicher Zustand als Objekt in lib/state.mjs (symbolgenau umgestellt, Regression 69/69)
- US-4.29 Teil 1: smoke.mjs in 12 Abschnittsdateien geschnitten (sections/), Volllauf 255/255 mit identischer Schrittliste
- US-4.28: Volllauf Welle 2 (255/255, 366 s statt 507 s), Plan/Protokoll, Lehren Altlauf-Umbau
- US-4.28 Teil 3: US-4.4 datenbasiert (Freigabe Profile/Fremd), alter Altlauf-Block entfernt
- US-4.28 Teil 2: US-4.2 datenbasiert (Freigabe Aendern, Kollegin cora), alter Altlauf-Block entfernt
- US-4.28 Teil 1: US-4.3 datenbasiert (Freigabe Loeschen), alter Altlauf-Block entfernt
- US-4.27: US-4.6, US-4.5, US-4.1 datenbasiert (Modul freigabe, sechs Mandanten), alte Altlauf-Bloecke entfernt
- US-4.26: Volllauf Welle 1 des Altlauf-Umbaus (254/254, 390 s statt 507 s)
- US-4.25: US-4.15 und US-4.16 datenbasiert, alte Einrichtungshilfen entfernt
- US-4.24: US-4.12 bis US-4.14 datenbasiert (Mandant Erfassung)
- US-4.23: US-4.9 und US-4.10 datenbasiert; Dev-Skripte starten ohne sichtbares Fenster (run-detached.ps1)
- US-4.22: Datenbasis modular (dataset/), Konto cora, vier Pruefungsmandanten, group-Vorbereitung; US-4.8 und US-4.11 datenbasiert; Skriptfehler (Vorbereitung je Schritt, Endlosschleife, verify-Limit)
- US-4.21: Gesamtlauf 262/262, Phasen-Klammer, Altlauf-Abschnitte 4.14-4.16 und 4.20 angepasst, Abnahme E4 Teil 2
- fix: online-Wiederholung des lokalen Sendens wird nicht mehr verschluckt (Folgedurchlauf nach Netzfehler)
- US-4.20: Lokaler Speicher, wiederholbares Senden, Sitzungsablauf ohne Datenverlust
- US-4.19: Pruefung loeschen (Dialog mit Zahl, Kaskade in einer Transaktion, Rauchtest gegen Datenbasis)
- US-4.18: Manager oeffnet abgeschlossene Pruefung wieder
- US-4.17: Pruefung abschliessen (Zusammenfassung, Zeilensperre, Ansicht abgeschlossen, Rauchtest gegen Datenbasis)
- E4 Teil 2 Welle 2: Rauchtest-Abschnitte US-4.12 bis US-4.16 (Gesamtlauf 232/232), Laufzeitanalyse
- fix: natuerliche Reihenfolge in der Pruefungsantwort (Regression aus US-4.12), Struktur einmal laden, Smoke firstUnit
- US-4.16: Fortschrittsbalken, Naechste offene Bewertung, Fortsetzen
- US-4.14, US-4.15: Sammelklick, Nicht bewertet mit Begruendung, Menge 0
- US-4.13: Erfassungsbildschirm je Pruefobjekt und Pruefmerkmal (Autospeichern, Zustandsanzeige)
- US-4.12: Menge und Bewertung speichern (V19, Regeln, Sperre, idempotente PUTs)
- E4 Teil 2 Welle 1: Rauchtest-Abschnitte US-4.8 bis US-4.11 (Gesamtlauf 216/216)
- US-4.11: Uebersicht der Pruefung (Struktur aus der Version, natuerliche Reihenfolge)
- US-4.10: Mandant loeschen entfernt auch die Pruefungen (Kaskade, Zaehler, Waechter-Test)
- US-4.9: Pruefung anlegen und Pruefungsliste (V18, idempotentes PUT, Eigentumsregel)
- US-4.8: Pruefer sieht die freigegebenen Pruefprofile (Bereich Pruefungen, Neue Pruefung)
- US-4.7: Standardmenge statt Maximalwert (V17, Backend, Frontend, Rauchtest, Doku; Welle 205/205)
- US-4.6: Mandant loeschen loescht alles (Administrator), Dialog mit Zahlen, Rauchtest
- US-4.5: Pruefprofil nach der Freigabe nicht mehr loeschbar (Manager)
- Revert "docs: Prozessregel Fragen einzeln stellen"
- US-4.4: Rauchtest und Demo-Anleitung Versionierung (Welle E4 Teil 1, 195/195)
- US-4.2: Aenderungen erkennen und erneut freigeben (changeToken, Version 2 ff., Rauchtest)
- US-4.3: Mandant und Pruefprofil loeschen mit Versionen (Kaskade, Dialog, Rauchtest)
- US-4.1: Pruefprofil erstmals freigeben (V15/V16, Version 1, Freigabe-Abschnitt, Rauchtest)
- US-3.11: Maximalwert als Dezimalzahl (V14, Backend, Frontend, Rauchtest-Abschnitt), Vorarbeit vor E4
- US-3.10: Rauchtest und Demo-Anleitung fuer E3 (Demo-Reise, README, Gegenproben), Retrospektive R4, AGENTS.md nach E3
- US-3.9: Pruefprofil loeschen (Kaskade in einer Transaktion, Backend, Frontend, Rauchtest-Abschnitt), Transactions rollt bei Error zurueck
- US-3.8: Qualitaetsmerkmaltyp loeschen (Backend, Frontend, Rauchtest-Abschnitt), Lehre Zeitstempel nach Gegenprobe
- US-3.7: Vorschau der notwendigen Bewertungen (Backend, Frontend, Rauchtest-Abschnitt)
- US-3.6: Loeschblockaden um Pruefprofile und Qualitaetsmerkmale ergaenzt (Backend, Frontend, Rauchtest-Abschnitt)
- US-3.5: Qualitaetsmerkmale-Matrix (V13, Backend, Frontend, Rauchtest-Abschnitt), Rueckfalltext fuer leere Referenzlisten
- US-3.4: Qualitaetsmerkmaltyp umbenennen (Backend, Frontend, Rauchtest-Abschnitt)
- US-3.3: Qualitaetsmerkmaltypen je Pruefprofil (Detailseite, Frontend, Rauchtest-Abschnitt), ProfileRenamePage mit einer h1
- US-3.3 (Backend): Qualitaetsmerkmaltypen je Pruefprofil (V12, HTTP), gemeinsamer Slice-Container, Health-Test umgestellt
- US-3.2: Pruefprofil umbenennen (Backend, Frontend, Rauchtest-Abschnitt)
- US-3.1: Pruefprofil anlegen und auflisten (V11, Backend, Frontend, Rauchtest, Arbeitsweise Abzug)
- feat: Rauchtest-Abzug (Datenbank-Dump), Wiederherstellung und Teilausfuehrung (--only)
- US-2.32: Zuletzt bearbeitet auf der Startseite (Frontend), Hilfsskript run-isolated.ps1, Lehren Welle 23
- US-2.34: Kopfzeile mit Navigationssymbolen und Kontomenue, Rauchtest-Haertung (Schnellabbruch, Trefferpruefung, Netzwerkruhe)
- US-2.31: Willkommensseite mit Erklaerung und Grafik statt leerer Startseite
- US-2.33, US-2.35: Knoepfe und Links (Hover, Unterstreichung), Layout-Feinschliff
- US-2.32 (Backend): Abruf zuletzt bearbeiteter Objekte mit Mandantengrenze
- feat: Startskript start.cmd (saubere Umgebung, zufaelliges Initialpasswort in der Ausgabe)
- US-2.30: Demo-Reise E2 im Rauchtest, README-Demo, Gegenproben
- US-2.29: Mandant loeschen (nur wenn leer, Zuordnungen und Leserolle aufgeraeumt)
- US-2.28: Pruefmerkmaltyp loeschen (blockiert durch Zuordnungen)
- US-2.27: Kategorie loeschen (blockiert durch Pruefobjekte, Zuordnungen mitgeloescht)
- US-2.26: Pruefobjekt loeschen (Kaskade auf Pruefmerkmale)
- US-2.25: Zuordnung Pruefmerkmaltyp-Kategorie entfernen (Loeschmuster mit Blockade)
- US-2.24: Pruefmerkmale eines Pruefobjekts anlegen, Maximalwert aendern, entfernen
- US-2.23: Pruefmerkmaltyp einer Kategorie zuordnen, Gewichtung 1 bis 10
- US-2.22: Pruefobjekt umbenennen
- US-2.21: Pruefobjekte anlegen und auflisten
- fix: Frontend-Korrekturen (toter Code Pruefer-Zuordnung) und Fokus-Assertions in Tests stabilisiert
- feat: Manager als ausdrueckliche Pruefer zuordnen und entziehen (Aenderung US-2.15/2.16)
- US-2.20: Pruefmerkmaltyp aendern (Name und Einheit)
- US-2.19: Pruefmerkmaltypen anlegen und auflisten
- US-2.18: Kategorie umbenennen
- US-2.17: Kategorien anlegen und auflisten (inkl. Sandbox und deps-Muster)
- US-2.16: Pruefer entziehen
- US-2.15: Pruefer zuordnen, Liste der Pruefer
- US-2.13, US-2.14: Manager entziehen, Meine Mandanten und Mandantenkontext
- US-2.12: Manager einem Mandanten zuordnen, Liste der Manager
- US-2.11: Mandant umbenennen (inkl. HTTP-Slice-Testebene ohne Docker)
- fix: Leserolle darf keine Benutzerverwaltung freischalten (USER_CREATE zusaetzlich), 409/503-Codes, lookupKey
- US-2.10: Vergabe-Protokoll (Einfuegen, keine Einsicht)
- US-2.9: Mandant anlegen und auflisten
- US-2.7: Rollen Pruefer, Manager und Leserolle einrichten, Obergrenze absichern
- US-2.6: SessionToken als Wertobjekt mit maskiertem toString
- US-2.5: Layout-Routen (angemeldet, Benutzerverwaltung)
- US-2.4: JSON-Lesen zentral und streng, Feldmapping im Uebersetzer
- US-2.2, US-2.3: Formularbausteine und strengeres Rueckkehrziel
- US-2.1: Typisierte Routenrollen, sichere Vorgabe, zentrale CSRF-Pruefung
- feat: wiederholbarer Browser-Rauchtest scripts/smoke (R1 A3)
- US-1.6: Benutzer loeschen
- US-1.5: Benutzer-Passwort zuruecksetzen mit Benutzerdetail
- US-1.4: Benutzerliste und Benutzer anlegen
- US-1.3: Passwort aendern mit Erstlogin-Zwang und Mein Konto
- US-1.2: Abmelden, Anwendungsrahmen und Sitzungs-/Fehlerverhalten
- US-1.1: Anmelden mit dem Start-Administrator
- US-0.4: Gesamtstart, Testbefehle und README mit Demo-Anleitung
- US-0.3: Statusseite im Frontend mit i18n
- US-0.2: Backend mit Statusabfrage und Migrationen
- US-0.1: Lokale Datenbank per Docker Compose

