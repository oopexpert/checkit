# US-4.9: Prüfung anlegen und Prüfungsliste (Ersteller, Version, Anlegezeitpunkt, offen)

> Erste Story des Musters „Prüfung“: ausführlich. Sie legt die Eigentumsregel (Prüfer sieht nur eigene Prüfungen) und die wiederholbare Anlage fest, auf die Folgestories verweisen.

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – die Prüfung ist der Kern der Anwendung; ohne Anlegen gibt es nichts zu erfassen (F-E4-1 bis 4, F-E4-12).
- **Abhängigkeiten:** US-4.8; [story-schnitt-teil2.md](story-schnitt-teil2.md)
- **Größe:** groß (B1 Migration, Persistenz, Dienst; B2 HTTP; Frontend; Rauchtest; Review Pflicht: erste Eigentumsregel, Migration, Mandantengrenze)
- **Parallelisierbar mit:** keine (Konfliktstellen: Migrationsliste und `MigrationRulesTest`, Routen, `RouteInventoryTest`, `router.tsx`, `de.json`, `sandbox/registry.tsx`, `smoke.mjs`, `INDEX.md`)

## Story

Als Prüfer möchte ich mit einem freigegebenen Prüfprofil sofort eine neue Prüfung beginnen und meine Prüfungen in einer Liste wiederfinden, damit ich ohne Vorarbeit mit dem Prüfen starten und später weitermachen kann; als Manager möchte ich dasselbe für alle Prüfungen des Mandanten sehen.

## Scope

- IN: Schaltfläche „Mit <Profil> beginnen“ an jeder Karte der Seite „Neue Prüfung“; Anlegen legt sofort eine leere offene Prüfung an (F-E4-12) mit Ersteller, Anlegezeitpunkt (genauer Moment, vom System gesetzt, F-E4-1) und der **aktuellen Version** des Prüfprofils; mehrere Prüfungen je Prüfprofil und Tag erlaubt (F-E4-2, keine Eindeutigkeit); wiederholbare Anlage über eine vom Browser mitgegebene Kennung je Anlegevorgang (kein doppeltes Anlegen); Prüfungsliste mit Filter; Rumpf der Übersicht `/checks/:check` (Kopf: Prüfprofil, Version, Datum und Uhrzeit, Ersteller, „Offen“; die Inhalte folgen US-4.11); Migration der Prüfungstabelle.
- OUT: Struktur und Inhalte der Prüfung (US-4.11); Menge und Bewertungen (US-4.12 ff.); Löschen (US-4.19); Abschließen (US-4.17); Kaskade beim Mandanten (US-4.10, unmittelbar danach); Seitenaufteilung der Liste (Annahme 6).

## Gilt

`S-AUTH` (Recht „Prüfungen durchführen“), `S-CSRF` (Anlegen; belegt zugleich den fremden Origin, Beleg fehlt bisher: diese Story ergänzt ihn), `S-DOPPELKLICK` (genau eine Anlegeanfrage), `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-FOKUS-SEITENWECHSEL`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`PROFILE_NOT_FOUND`, `CHECK_NOT_FOUND`: „Diese Prüfung existiert nicht mehr.“ mit Link zur Liste). Nicht anwendbar: `S-DOPPELTER-NAME`, `S-LOESCHEN-*`.

## Eigene Akzeptanzkriterien

**Anlegen**

- **AC1 – Beginnen mit zwei Klicks:** Given ein Prüfer auf „Neue Prüfung“ mit der Karte „Standard (Version 3)“, When er „Mit Standard beginnen“ betätigt, Then entsteht genau eine Anfrage (201) und genau eine Prüfung, der Browser öffnet die Übersicht dieser Prüfung (Fokus auf deren Hauptüberschrift, **keine** Erfolgsmeldung), und die Prüfung hat Zustand „Offen“, den Ersteller (Anmeldename), den Anlegezeitpunkt und „Version 3“ als Version des Prüfprofils zum Zeitpunkt des Anlegens; sie bleibt auf dieser Version, auch wenn danach Version 4 freigegeben wird (Beleg in AC6).
- **AC2 – Karte trägt Name und Wirkung:** Given die Karten, Then trägt jede Schaltfläche den Profilnamen („Mit Standard beginnen“, nicht nur „Beginnen“), ist während der Anfrage mit „Prüfung wird angelegt …“ beschriftet und bleibt bedienbar (Fokus bleibt, Fokusverlust deaktivierter Buttons vermieden).
- **AC3 – Leere Prüfung zulässig:** Given eine neue Prüfung ohne jede Bewertung, Then existiert sie in der Liste und in der Übersicht; das Verlassen ohne Eingabe legt nichts weiter an und ist ohne Rückfrage möglich.
- **AC4 – Wiederholbar:** Given dieselbe Anlegeanfrage (gleiche Kennung) wird wiederholt (Netzwiederholung, zweiter Klick, zweites Fenster mit gleicher Kennung), Then bleibt es bei genau einer Prüfung, die Antwort ist wieder die Prüfung (kein Fehler); eine neue Kennung (bewusst ein zweites Mal „Mit Standard beginnen“) legt eine zweite Prüfung an (F-E4-2, keine Meldung „gibt es schon“). Die Kennung erscheint in keiner Oberfläche.
- **AC5 – Nicht prüfbar:** Given ein Prüfprofil ohne Version (oder zwischenzeitlich nicht mehr vorhanden), When die Anlage angefragt wird (veraltete Seite), Then 409 `PROFILE_NOT_RELEASED` bzw. 404 `PROFILE_NOT_FOUND` ohne Wirkung; die Oberfläche meldet „Dieses Prüfprofil ist nicht freigegeben.“ bzw. „… existiert nicht mehr.“ an der Karte und lädt die Karten neu. Given die Version verlangt keine Bewertungen, Then 422 `NO_REQUIRED_RATINGS`, Meldung „Dieses Prüfprofil verlangt keine Bewertungen. Eine Prüfung ist nicht möglich.“ an der Karte.
- **AC6 – Version eingefroren:** Given eine Prüfung auf Version 3, When der Manager Version 4 freigibt oder den Entwurf ändert, Then zeigt die Prüfung weiterhin „Version 3“; eine danach neu begonnene Prüfung trägt „Version 4“.
- **AC7 – Fremdes Profil:** Given eine Profilangabe aus einem anderen Mandanten, When die Anlage angefragt wird, Then 404 `PROFILE_NOT_FOUND` (kein Hinweis auf Existenz), es entsteht nichts.

**Liste**

- **AC8 – Inhalt und Sortierung:** Given Prüfungen, When `/checks` geöffnet wird, Then stehen sie nach Anlegezeitpunkt absteigend; je Zeile: Profilname mit „Version 3“, Datum und Uhrzeit (deutsch, Zeitzone des Geräts), Zustand als Wort („Offen“, später „Abgeschlossen“, nie nur Farbe) und, nur für den Manager, der Ersteller; der Zähler trägt sein Bezugswort („12 Prüfungen“); jede Zeile ist ein Link zur Übersicht der Prüfung (Link-Name: Profil und Datum, eindeutig).
- **AC9 – Eigentum (Prüfer):** Given Prüfer Anna hat zwei, Prüfer Ben eine Prüfung im selben Mandanten, When Anna die Liste öffnet, Then sieht sie genau ihre zwei (Spalte „Ersteller“ entfällt); der Manager sieht alle drei mit Ersteller. Given Anna ruft die Adresse von Bens Prüfung auf (Übersicht, Erfassung, Abschluss), Then antwortet das Backend 404 `CHECK_NOT_FOUND` und die Oberfläche zeigt „Diese Prüfung existiert nicht mehr.“ (kein Hinweis, dass sie einem anderen gehört); die Rechte- und Eigentumsprüfung steht vor jeder Objektsuche.
- **AC10 – Filter:** Given Prüfungen verschiedener Zustände und Profile, When der Filter „Status“ (Alle, Offen, Abgeschlossen, als sichtbare Wertauswahl in derselben Aufgabe, kein Tab und kein Select-Umschalter) oder „Prüfprofil“ gesetzt wird, Then zeigt die Liste nur Treffer; der Zähler folgt („3 von 12 Prüfungen“); der Filterzustand steht in der Adresse (Zurück-Taste, Lesezeichen); ohne Treffer: „Keine Prüfung entspricht dem Filter.“ mit „Filter zurücksetzen“.
- **AC11 – Leerzustand und Ladezustand:** Given keine Prüfung, Then „Noch keine Prüfungen.“ mit Aktion „Neue Prüfung“ (Prüfer und Manager); Laden zeigt reservierten Platz, Fehler eine verständliche Meldung mit „Erneut versuchen“; auf 320 px bleiben alle Angaben und Funktionen erhalten (Zeilen brechen um).

**Fachverhalten und Rechte**

- **AC12 – Mandantengrenze:** Given zwei Mandanten, Then enthält die Liste nur Prüfungen des eigenen Mandanten; jede Lese- und Schreibanweisung ist mit einem fremden Mandanten bei aktueller Kennung wirkungslos.
- **AC13 – Antwortform:** Given die Antworten, Then enthalten sie Profilname, `releaseNumber`, `createdAt`, `createdBy`, Zustand, Zähler; keine Datenbank-Ids als anzeigbare Werte, keine Anlegekennung in der Liste; Frontend-Codes exakt wie Backend.
- **AC14 – Migration:** Given eine frische oder vorhandene Datenbank, When die Migration läuft, Then entsteht nur die neue Prüfungstabelle (Mandant, Prüfprofil, Version, Ersteller, Anlegezeitpunkt, Zustand, Anlegekennung eindeutig je Ersteller), vorhandene Tabellen und Daten bleiben unverändert.

## Prüfung

Ebenen nach `AGENTS.md`. **T3: genau eine neue Klasse `CheckRepositoryIT` mit höchstens zwei Methoden unter 15 s** (Integrationsrisiko: Eindeutigkeit der Anlegekennung unter Wettlauf `23505`, Mandantenfilter je Anweisung); Eigentum, Statuscodes, Rechte, Sortierung, Filter, Antwortform sind T1/T2. Startup-Tests einmal gezielt (neue verwaltete Klassen Port/Adapter/Fake). Gegenproben (höchstens zwei, an erwarteter Assertion rot): (a) Eigentumsfilter des Prüfers in der Liste entfernen → `ownershipHttp…` rot an „Anna sieht Bens Prüfung nicht“; (b) Mandantenfilter einer Anweisung entfernen → `CheckRepositoryIT.statementsAreClientScoped` rot.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CheckServiceTest.checksPermissionBeforeProfileLookup` (Rekorder-Fake); `CheckHttpSliceTest.createAndListRequireMembershipBeforeAnyEffectsAndCsrf` (401, 403 Administrator, 404 Fremder, CSRF fehlt/falsch/**fremder Origin**: keine Prüfung); Routenzeilen in `RouteInventoryTest` | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend), T4 | `NewCheckPage.test › sendet bei Doppelklick genau eine Anlegeanfrage`, `› 503 hält Karte bedienbar, Fokus bleibt`; Rauchtest „US-4.9 Doppelklick ergibt eine Prüfung“ | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| S-FOKUS-SEITENWECHSEL, S-NICHT-MEHR-VORHANDEN | T1 (Frontend), T4 | `CheckOverviewPage.test › Fokus auf h1`, `› 404 CHECK_NOT_FOUND mit Link zur Liste`; Rauchtest „US-4.9 Beginnen öffnet Übersicht mit Fokus“ | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers check list and new check states`; Rauchtest „US-4.9 320 px“ | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| AC1, AC3 | T1, T2, T4 | `CheckServiceTest.createsOpenCheckOnCurrentRelease`; `CheckHttpSliceTest.createReturns201WithCreatorTimestampAndVersion`; Rauchtest „US-4.9 Prüfung beginnen“ | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC2 | T1 (Frontend) | `NewCheckPage.test › Schaltfläche nennt Profil und Wartezustand` | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC4 | T1, T2, T3 | `CheckServiceTest.sameRequestKeyReturnsExistingCheck`; `CheckHttpSliceTest.repeatedCreateKeepsOneCheck`; `CheckRepositoryIT.concurrentCreatesWithSameKeyYieldOneCheck` (`23505`, neue SQL-Art) | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC5, AC7 | T1, T2, T1 (Frontend) | `CheckServiceTest.refusesUnreleasedMissingAndEmptyProfiles`; `CheckHttpSliceTest.createErrorsMapToCodes`; `NewCheckPage.test › Meldungen an der Karte und Neuladen` | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC6 | T1 | `CheckServiceTest.checkStaysOnItsReleaseAfterNewRelease` (Fake-Version 3 und 4) | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC8, AC10, AC11 | T1, T2, T1 (Frontend), T4 | `CheckServiceTest.listsNewestFirstAndFilters`; `CheckHttpSliceTest.listFiltersByStateAndProfile`; `ChecksPage.test › Spalten, Zähler, Filter in der Adresse, Leer, Laden, Fehler`; Rauchtest „US-4.9 Liste und Filter“ | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC9 | T1, T2, T1 (Frontend), T4 | `CheckServiceTest.inspectorSeesOnlyOwnChecks`; `CheckHttpSliceTest.foreignCheckIsNotFoundForInspector` (alle Routen, 404 vor Objektsuche); `CheckOverviewPage.test › fremde Prüfung wie nicht vorhanden`; Rauchtest „US-4.9 Eigentum: zweiter Prüfer sieht nichts“ | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC12 | T3 | `CheckRepositoryIT.statementsAreClientScoped` | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC13 | T2, T1 (Frontend) | `CheckHttpSliceTest.responsesContainOnlyBusinessValues`; `checks.test.ts › exakte Backend-Codes und Fehlerform` | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC14 | T1, T3 | `MigrationRulesTest` (Dateiliste, nur neue Tabelle); `FlywayMigrationsIT` (bestehend, einmal gezielt) | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |

## Annahmen und offene Fragen

- Schnitt: Annahmen 4, 6, 8, 9. Erster Beleg für den Kandidaten `S-PRUEFER-EIGENTUM` (AC9).
- Frage `@architect`: Form der Anlegekennung (vom Browser erzeugt, je Ersteller eindeutig, nie angezeigt); gleiche Technik trägt später die Wiederholbarkeit aus US-4.20.
- UX: Die Karten der Seite „Neue Prüfung“ sind der einzige Ort zum Beginnen (zwei Klicks, UX-Entwurf Abschnitt 1); der Filter „Status“ ist eine Wertauswahl in derselben Liste, kein Ansichtsumschalter (Prinzip 3).
- Review (eine Runde): Eigentumsregel, Mandantenfilter, Migration; der Review meldet jede Trivial-IT.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | |

## Backlog aus dem Review

- Pruefung hasRequiredRatings ausserhalb der Transaktion (kleines Fenster, folgenlos solange es keinen Weg zurueck gibt): in die Transaktion ziehen oder als Annahme im Design.
- Sortierung (created_at DESC) in einer IT belegen; Trivialassertion im MigrationRulesTest.
