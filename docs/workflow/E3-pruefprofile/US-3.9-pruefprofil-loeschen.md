# US-3.9: Prüfprofil löschen (Fachkaskade auf Qualitätsmerkmale und Qualitätsmerkmaltypen)

- **Status:** Done
- **Etappe:** E3 Prüfprofile und Qualitätsmerkmale
- **Priorität:** Should – Fehlanlagen und nicht mehr benötigte Prüfprofile müssen verschwinden können; das Altsystem löschte kaskadierend (F-E3-4).
- **Abhängigkeiten:** US-3.5 (Qualitätsmerkmale und Typen existieren), US-3.3; Muster US-2.26 (`Transactions`, `DeleteEntityAction`) und US-2.27 (Löschen in der Detailansicht); Fachgrundlage: [altsystem-profil-modell.md](altsystem-profil-modell.md) (1.6, Altlast L8)
- **Größe:** mittel (ein Backend-Auftrag, ein Frontend-Auftrag mit Rauchtest-Abschnitt; kein Review: zweite Anwendung von `Transactions` und Zeilensperre, kein neues Recht, keine Migration; jede Anweisung der Kaskade einzeln belegt)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `HttpServer`, Sprachdatei, Rauchtest-Skript, `ProfileRepositoryPort`, `ProfileDetailPage`)

## Story

Als Manager eines Mandanten möchte ich ein nicht mehr benötigtes Prüfprofil samt seinen Qualitätsmerkmalen und Qualitätsmerkmaltypen löschen, damit die Liste der Prüfprofile aktuell bleibt und ein leerer Mandant wieder gelöscht werden kann.

## Scope

- IN: Aktion „Prüfprofil löschen“ in der Detailseite des Prüfprofils (abgesetzt von „Umbenennen“, außerhalb der Tabs) mit Bestätigung, die die Anzahlen nennt; Löschen der Qualitätsmerkmale, dann der Qualitätsmerkmaltypen, dann des Prüfprofils in **einer** Transaktion; Wettlauf mit gleichzeitigem Anlegen.
- OUT: Blockade durch Prüfungen und Bewertungen (E4: ab dann wird das Löschen eines Prüfprofils mit Prüfungen blockiert, eigener Fehlercode, eigene Story); Sammellöschen; Rückgängig; Schema, Kategorien, Prüfmerkmaltypen, Prüfobjekte und Zuordnungen bleiben unberührt. Kein Beleg für `S-LOESCHEN-REFERENZ` (keine Blockade in E3).

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“; Prüfer und Administrator 403, fremder Mandant 404 `CLIENT_NOT_FOUND`), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`PROFILE_NOT_FOUND`: „Dieses Prüfprofil existiert nicht mehr.“, Dialog bleibt offen), `S-LOESCHEN-DIALOG` (Dialog benennt Gegenstand und Folge, Fokus zuerst „Abbrechen“, Escape, Fokusrückgabe, kein generisches „Sind Sie sicher?“)

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung mit Anzahlen:** Given die Detailseite von „Standard“ mit 12 Qualitätsmerkmalen und 3 Qualitätsmerkmaltypen, When „Prüfprofil löschen“ betätigt wird (abgesetzt von „Umbenennen“), Then erscheint „Prüfprofil ‚Standard‘ löschen?“ mit „Das Prüfprofil, seine 12 Qualitätsmerkmale und seine 3 Qualitätsmerkmaltypen werden endgültig entfernt. Die Kategorien, Prüfmerkmaltypen und Prüfobjekte des Prüfschemas bleiben erhalten. Das lässt sich nicht rückgängig machen.“ (Einzahl bei 1; ohne Qualitätsmerkmale oder Typen entfällt der jeweilige Teil, ganz ohne beides „Das Prüfprofil wird endgültig entfernt. …“; Zahlen aus dem Anzeigestand der Seite), Aktionen „Prüfprofil löschen“ und „Abbrechen“.
- **AC2 – Löschen:** Given die Bestätigung, When „Prüfprofil löschen“ betätigt wird, Then entsteht genau eine Anfrage (`DELETE`, 204, ohne `version`), die Oberfläche wechselt ersetzend (ohne Router-State) zur Liste „Prüfprofile“ ohne den Eintrag und mit aktueller Zählung, der Fokus liegt auf deren `h1`, und es erscheint keine Erfolgsmeldung; der Name ist wieder vergebbar, ein neues Prüfprofil gleichen Namens hat weder Qualitätsmerkmaltypen noch Qualitätsmerkmale.
- **AC3 – Kaskade vollständig und atomar (Altlast L8 nicht übernehmen):** Given Qualitätsmerkmale und Typen des Prüfprofils, When es gelöscht wird, Then verschwinden zuerst die Qualitätsmerkmale, dann die Typen, dann das Prüfprofil in einer Transaktion; scheitert ein Teil, bleiben Prüfprofil, Typen und Qualitätsmerkmale unverändert (echter Rollback belegt). Qualitätsmerkmale und Typen **anderer** Prüfprofile, Zuordnungen, Kategorien, Prüfmerkmaltypen, Prüfobjekte und Prüfmerkmale bleiben unverändert.
- **AC4 – Jede Anweisung einzeln geschützt:** Given die drei Anweisungen der Kaskade (Qualitätsmerkmale, Typen, Prüfprofil), Then ist jede einzeln aufrufbar und mit einem fremden Mandanten bei aktueller Kennung wirkungslos; die Sperre des Prüfprofils ist einzeln belegt.
- **AC5 – Wettlauf ohne halbes Ergebnis:** Given ein Manager setzt gleichzeitig ein Qualitätsmerkmal oder legt einen Qualitätsmerkmaltyp an, Then sperrt das Löschen die Zeile des Prüfprofils; das parallel Angelegte wird mitgelöscht oder sein Anlegen scheitert (`PROFILE_NOT_FOUND`); es bleibt nie ein Typ oder Qualitätsmerkmal ohne Prüfprofil oder ein halb gelöschtes Prüfprofil.
- **AC6 – Ablehnung ohne Rest:** Given Prüfer, Administrator oder Fremder, Then 403 bzw. 404 `CLIENT_NOT_FOUND`; es wird nichts gelöscht; die Rechteprüfung steht vor der Suche.
- **AC7 – Nicht mehr vorhanden im Dialog:** Given das Prüfprofil wurde inzwischen gelöscht (anderes Fenster), When bestätigt wird, Then 404 `PROFILE_NOT_FOUND`, der Dialog bleibt mit „Dieses Prüfprofil existiert nicht mehr.“ offen und beim Schließen wird die Seite neu geladen (zeigt den Zustand „nicht mehr vorhanden“ mit Rückweg).
- **AC8 – Mandant wieder löschbar:** Given ein Mandant, der nur wegen eines Prüfprofils nicht löschbar war (US-3.6 AC3), When das Prüfprofil gelöscht wurde, Then verschwindet `profiles` aus der Blockade und die Wiederholung des Mandantenlöschens gelingt (sofern sonst nichts blockiert).

## Prüfung

Ebenen nach `AGENTS.md`. Größe `mittel`: Backend in einem Auftrag (höchstens 4 Maven-Läufe), danach Frontend mit Rauchtest-Abschnitt. **T3:** zwei neue Methoden in der vorhandenen `CheckProfileRepositoryIT` (Begründung: Transaktion über drei Tabellen und Zeilensperre sind zwei verschiedene Integrationsrisiken; keine neue Klasse, kein `*ApiIT`): `profileDeletionIsAtomicAndClientScoped` (echtes `23001` in einer späteren Anweisung über eine Hilfstabelle, danach alles unverändert; jede der drei Anweisungen einzeln mit fremdem Mandanten und aktueller Kennung; Daten anderer Prüfprofile bleiben), `profileDeletionWaitsForConcurrentQualityElementInsert` (offene Transaktion mit Insert hält die Zeile, Löschthread blockiert bis Commit, danach alles weg). Gegenproben höchstens zwei, jede an der erwarteten Assertion rot (Meldung lesen): (a) Zeilensperre (`FOR UPDATE`) entfernen → Wettlaufmethode rot, (b) `setAutoCommit(false)` in `Transactions.run` entfernen (nicht nur `rollback()`) → `profileDeletionIsAtomicAndClientScoped` rot an der Assertion „Typen und Qualitätsmerkmale bleiben nach dem Fehlschlag erhalten“.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `CheckProfileHttpSliceTest.deleteRequiresManagerBeforeAnyEffectsAndCsrf` (DELETE: 401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, 404 fremd == unbekannter Mandant, CSRF fehlt/falsch: nichts gelöscht; bei Verweigerung existiert ein löschbares Prüfprofil mit Typen und Qualitätsmerkmalen, `calls()` ohne Löschaufruf); `RouteInventoryTest.managerRoutesAreRegisteredWithoutExposingAssignmentLog` | ✔ Backend |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend), T4 | `ProfileDetailPage.test › löscht trotz Tabwechsel genau einmal`, `› 503 hält den Dialog offen und fokussiert die Hauptaktion`; `DeleteEntityAction.test` (bestehend); Rauchtest: „US-3.9 Prüfprofil löschen“ (genau ein `DELETE` bei Doppelklick) | ✔ Frontend; ✔ T4 Doppelklick; 503 nur T1 |
| S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `ProfileDetailPage.test › Löschen navigiert ersetzend zur Liste ohne State und fokussiert die h1`; Rauchtest: „US-3.9 Prüfprofil löschen“ | ✔ Frontend; ✔ T4 |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers profile deletion count, empty, not-found and server-error dialogs with axe`; Rauchtest: „US-3.9 Dialog bei 320 px“ | ✔ Frontend; ✔ T4 Dialog/320 px |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `CheckProfileHttpSliceTest.deleteRequiresManagerBeforeAnyEffectsAndCsrf` (404 `PROFILE_NOT_FOUND`, zweites Löschen); `ProfileDetailPage.test › 404 im Dialog bleibt offen und lädt beim Schließen neu` | ✔ Backend; ✔ Frontend; ✔ T4 |
| S-LOESCHEN-DIALOG | T1 (Frontend), T4 | `DeleteEntityAction.test › dialog names object and consequence, focuses cancel, supports Escape and restores trigger focus` (bestehend); `ProfileDetailPage.test › zeigt die Anzahlen im Löschdialog, Einzahl und ohne Teile`; Rauchtest: „US-3.9 Prüfprofil löschen: Abbrechen/Escape“ | ✔ Frontend; ✔ T4 |
| AC1, AC2 | T1 (Frontend), T2, T4 | `ProfileDetailPage.test › zeigt die Anzahlen im Löschdialog, Einzahl und ohne Teile`, `› löscht trotz Tabwechsel genau einmal`; `profiles.test.ts › löscht ein Profil mit CSRF, ohne Body oder Version, am URL-kodierten Pfad`; `CheckProfileHttpSliceTest.deleteRequiresManagerBeforeAnyEffectsAndCsrf` (204, wiederholtes Löschen 404, Sonderzeichen/Umlautpfad, erneuter Name ohne alte Typen); Rauchtest: „US-3.9 Prüfprofil löschen“ | ✔ Frontend; ✔ T4 |
| AC3, AC4 | T1, T3 | `TransactionsTest` (bestehend); `CheckProfileServiceTest.deletionCallsCascadeExactlyOnceAndNotFoundDoesNotDelete`; `CheckProfileRepositoryIT.profileDeletionIsAtomicAndClientScoped` (Rollback, jede Anweisung einzeln mit fremdem Mandanten und aktueller Kennung, andere Profile und Schema-Daten bleiben) | ✔ Backend |
| AC5 | T3 | `CheckProfileRepositoryIT.profileDeletionWaitsForConcurrentQualityElementInsert` | ✔ Backend |
| AC6 | T2 | `CheckProfileHttpSliceTest.deleteRequiresManagerBeforeAnyEffectsAndCsrf` | ✔ Backend |
| AC7 | T1 (Frontend) | `DeleteEntityAction.test › 404 stays open, can be retried, and calls onGone when closed` (bestehend); `ProfileDetailPage.test › 404 im Dialog bleibt offen und lädt beim Schließen neu` | ✔ Frontend |
| AC8 | T2, T4 | `ClientHttpSliceTest.deletionIsPossibleAfterLastProfileIsRemoved` (Fake: `profiles` 1 → 409, nach Profillöschen 204); Rauchtest: „US-3.10 Aufräumen und Mandant löschen“ | ✔ T2 (Fake-Zähler); Produktionsadapter: `CheckProfileRepositoryIT.profileDeletionIsAtomicAndClientScoped` prüft `countContent.profiles` 2 → 1; T4: nach US-3.10 verschoben (Aufräumen/Mandant löschen gehört dorthin; im Volllauf läuft der bestehende Schritt 167/167 grün) |

## Annahmen und offene Fragen

- Entscheidung Auftraggeber (F-E3-4): kaskadierend mit Bestätigung, in einer Transaktion. Das Löschen vernichtet die Auswahl des Managers; deshalb nennt der Dialog die Anzahlen (aus dem Anzeigestand; gelöscht wird stets der aktuelle Bestand, kein Fehler bei Abweichung).
- Hinweis `@architect`: Ab E4 blockieren Prüfungen das Löschen eines Prüfprofils; Fehlercode und Story dann neu. Ein unerwartetes `RESTRICT` (künftig Bewertungen/Prüfungen) rollt zurück und wird wie jede unerwartete SQL-Ursache gemeldet (nichts verändert).
- Hinweis UX: „Prüfprofil löschen“ steht als seltene, weitreichende Aktion abgesetzt auf der Detailseite (wie „Kategorie löschen“ in US-2.27), nicht innerhalb eines Tabs und nicht neben den Haken der Matrix; ein Namenseingabe-Dialog ist nicht vorgesehen (Schaden begrenzt auf das Prüfprofil, Dialog nennt die Folgen).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 (Muster US-2.26 und US-2.27) |
| In Progress (**Beginn**) | 2026-12-09 11:43 | Backend-Auftrag gestartet |
| Done (**Commit**) | 2026-12-09 (Zeit laut `git log`) | Backend-Unit 392/0, `CheckProfileRepositoryIT` 5/5 (zusammen mit den Klassen auf `Transactions`: 23/23), Frontend 610, Volllauf 167/167 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | Backend 11:43 bis ca. 12:00, Review und Nachbesserung bis ca. 12:15 (Frontend parallel bis ca. 12:20), Orchestrator-Prüfung und Volllauf bis 12:31 |
| Zeilen der Story-Datei | 77 |
| Eigene AC | 8 |
| Standardkriterien (Kennungen unter „Gilt“) | 11 |
| Agentenübergaben | 4 Aufträge (Backend, Review, Nachbesserung, Frontend) |
| Im Browser gefundene Mängel | 1 Skriptfehler (Reihenfolge beim Prüfen des wiederverwendeten Namens); Volllauf 167/167 grün |

## Backlog aus dem Review (niedrig, nicht umgesetzt)

- Deadlock/Serialisierungsfehler (40P01/40001) nicht eigens behandelt (kein Zyklus erkennbar; Auslösereihenfolge der RI-Trigger implizit).
- `hasConstraint` dupliziert die Constraint-Extraktion aus `JdbcQualityElementRepository`.
- `deleteChildren` löscht auch das Profil (Benennung); Controller-Benennung `delete` vs. `remove`, `.result("")` bei 204 ungewöhnlich.
- `CheckProfileService.delete` sucht ohne exakten Namensabgleich (`rename` verlangt ihn); bei einer destruktiven Aktion wäre die strengere Variante naheliegend.
- Doku: Design nennt die `setAutoCommit`-Gegenprobe redundant, die Story verlangt sie; angleichen.
- Die Slice-Assertions zur Kaskade (Typen/Qualitätsmerkmale nach DELETE) beweisen nur die Fake-Simulation, die IT deckt das echt ab.
