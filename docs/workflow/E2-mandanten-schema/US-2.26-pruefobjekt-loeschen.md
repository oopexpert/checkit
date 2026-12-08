# US-2.26: Prüfobjekt löschen (Fachkaskade auf seine Prüfmerkmale)

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Aufräumen und Neuanlegen (Kategorie eines Prüfobjekts ist unveränderlich) braucht das Löschen.
- **Abhängigkeiten:** US-2.24; Design: [design-loeschen-kaskade.md](design-loeschen-kaskade.md) (gilt bei Abweichungen vor `design.md`)
- **Größe:** mittel (Backend und Frontend mit Rauchtest-Abschnitt getrennt; Review nach Backend: erste Transaktion, neue SQL-Art, Zeilensperre)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `HttpServer`, Sprachdatei, Rauchtest-Skript, `UnitUnderTestRepositoryPort`)

## Story

Als Manager eines Mandanten möchte ich ein nicht mehr benötigtes Prüfobjekt samt seinen Prüfmerkmalen löschen, damit die Prüfobjektliste aktuell bleibt.

## Scope

- IN: Aktion „Prüfobjekt löschen“ in der Detailansicht (abgesetzt von „Umbenennen“ und den Prüfmerkmalen) mit Bestätigung; Löschen der Prüfmerkmale des Objekts in derselben Transaktion; wiederverwendbare Komponente `DeleteEntityAction` (Auslöser, Dialog, Fokus, Blockadehinweis) für US-2.27 und US-2.28; Transaktionshilfe `Transactions` im Persistenz-Adapter.
- OUT: Blockade durch Bewertungen (E4); Kategorie ändern; Sammellöschen, Rückgängig. Kein Beleg für `S-LOESCHEN-REFERENZ` (keine Blockade, Design Abschnitt 5).

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“; Prüfer und Administrator 403, fremder Mandant 404 `CLIENT_NOT_FOUND`), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`UNIT_UNDER_TEST_NOT_FOUND`: „Dieses Prüfobjekt existiert nicht mehr.“, Dialog bleibt offen), `S-LOESCHEN-DIALOG` (Dialog benennt Gegenstand und Folge, Fokus zuerst „Abbrechen“, Escape, Fokusrückgabe, kein generisches „Sind Sie sicher?“).

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given die Detailansicht von „WC“ mit 3 Prüfmerkmalen, When „Prüfobjekt löschen“ betätigt wird (abgesetzt von Umbenennen und den Prüfmerkmalen), Then erscheint „Prüfobjekt ‚WC‘ löschen?“ mit „Das Prüfobjekt und seine 3 Prüfmerkmale werden endgültig entfernt. Das lässt sich nicht rückgängig machen.“ (ohne Prüfmerkmale: ohne den Zusatz; Zahl aus dem Anzeigestand der Seite), Aktionen „Prüfobjekt löschen“ und „Abbrechen“.
- **AC2 – Löschen:** Given die Bestätigung, When „Prüfobjekt löschen“ betätigt wird, Then entsteht genau eine Anfrage (`DELETE`, 204, ohne `version`), die Oberfläche wechselt (ersetzend, ohne Router-State) zur Liste „Prüfobjekte (n)“ ohne den Eintrag, der Fokus liegt auf deren `h1`, und es erscheint keine Erfolgsmeldung.
- **AC3 – Kaskade vollständig und atomar:** Given Prüfmerkmale des Objekts, When es gelöscht wird, Then verschwinden sie mit; scheitert ein Teil, bleiben Objekt und alle Prüfmerkmale unverändert (eine Transaktion im Persistenz-Adapter, echter Rollback belegt). Prüfmerkmale anderer Prüfobjekte, Typen, Zuordnungen und die Kategorie bleiben unverändert.
- **AC4 – Name wieder frei:** Given „WC“ wurde gelöscht, When ein Prüfobjekt „wc“ angelegt wird, Then gelingt das ohne Namenskonflikt, ohne alte Prüfmerkmale.
- **AC5 – Ablehnung ohne Rest:** Given Prüfer, Administrator oder Fremder, Then 403 bzw. 404 `CLIENT_NOT_FOUND`; es wird nichts gelöscht; die Rechteprüfung steht vor der Suche.
- **AC6 – Wettlauf ohne halbes Ergebnis:** Given ein Prüfmerkmal wird gleichzeitig zum Löschen angelegt, Then sperrt das Löschen die Zeile des Prüfobjekts; das parallel angelegte Prüfmerkmal wird mitgelöscht oder sein Anlegen scheitert (`UNIT_UNDER_TEST_NOT_FOUND`); es bleibt nie ein Prüfmerkmal ohne Prüfobjekt oder ein halb gelöschtes Objekt.
- **AC7 – Nicht mehr vorhanden im Dialog:** Given das Prüfobjekt wurde inzwischen gelöscht (anderes Fenster), When bestätigt wird, Then 404 `UNIT_UNDER_TEST_NOT_FOUND`, der Dialog bleibt mit „Dieses Prüfobjekt existiert nicht mehr.“ offen und beim Schließen wird die Seite neu geladen (zeigt den Zustand „nicht mehr vorhanden“).

## Prüfung

Ebenen nach `AGENTS.md`. Größe `mittel`: Backend in einem Auftrag (höchstens 3 Maven-Läufe), danach Review, danach Frontend mit Rauchtest-Abschnitt. **T3:** zwei neue Methoden in der vorhandenen `CheckElementRepositoryIT` (dort bereits 3 Methoden; Grenze „drei Methoden je Story“ gilt für neue/erweiterte Klassen je Story: hier zwei neue Methoden, Begründung: Transaktion und Sperre sind zwei verschiedene Integrationsrisiken), keine `*ApiIT`. Der Mandantenfilter wird mit der AKTUELLEN Id und unverändertem Zustand belegt (Lehre H1/M1).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `UnitUnderTestHttpSliceTest` (DELETE: 401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, 404 fremd == unbekannter Mandant, CSRF fehlt/falsch: nichts gelöscht, Rechte vor Suche per `calls()` mit vorhandenem Prüfobjekt); `RouteInventoryTest` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend), T4 | `DeleteEntityAction.test › rapid confirmation calls remove once`, `› 503 keeps dialog open and focuses confirmation action`; Rauchtest „Prüfobjekt löschen“ | ✔ |
| S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `UnitUnderTestDetailPage.test › Löschen navigiert ersetzend zur Liste ohne State`; `UnitsUnderTestPage.test` (Fokus auf `h1` ohne Marker, bestehend); Rauchtest „Prüfobjekt löschen“ (Fokus auf `h1` der Liste) | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; `DeleteEntityAction.test › passes axe for the open confirmation dialog`; axe in `sandbox/registry.test` (Szenarien Dialog, 404, 503, pending); Rauchtest 320 px | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `UnitUnderTestHttpSliceTest` (404, zweites Löschen); `DeleteEntityAction.test › 404 stays open, can be retried, and calls onGone when closed` | ✔ |
| S-LOESCHEN-DIALOG | T1 (Frontend), T4 | `DeleteEntityAction.test › dialog names object and consequence, focuses cancel, supports Escape and restores trigger focus`; Rauchtest „Prüfobjekt löschen: Abbrechen/Escape“ | ✔ |
| AC1, AC2 | T1 (Frontend), T4 | `UnitUnderTestDetailPage.test › zeigt die Prüfmerkmalzahl im Löschdialog und lässt sie bei null weg`, `› Löschen navigiert ersetzend zur Liste ohne State`; Rauchtest „Prüfobjekt löschen“ | ✔ |
| AC3 | T1, T3 | `TransactionsTest` (Commit, Rollback bei SQL- und RuntimeException, `close`, Autocommit zurück, Rollback-Fehler unterdrückt); `UnitUnderTestServiceTest` (Dienst ruft `deleteWithCheckElements` genau einmal, nicht gefunden: kein Delete); `CheckElementRepositoryIT.unitDeletionIsAtomicAndClientScoped` (echtes `23001` im zweiten Statement über Hilfstabelle, danach Prüfmerkmale und Prüfobjekt unverändert; fremder Mandant mit aktueller Id: NotFound, nichts verändert; Prüfmerkmale anderer Prüfobjekte bleiben) | ✔ |
| AC4 | T2 | `UnitUnderTestHttpSliceTest` (204, danach Anlegen desselben Namens in anderer Schreibweise gelingt, Liste ohne alte Prüfmerkmale) | ✔ |
| AC5 | T2 | `UnitUnderTestHttpSliceTest` (siehe S-AUTH) | ✔ |
| AC6 | T3 | `CheckElementRepositoryIT.unitDeletionWaitsForConcurrentCheckElementInsert` (offene Transaktion mit Insert hält die Zeile, Löschthread blockiert bis Commit, danach Prüfobjekt und neues Prüfmerkmal weg); Gegenprobe (höchstens eine, Einzeltestlauf in Kopie): Zeilensperre `FOR UPDATE` entfernen, Methode wird rot | ✔ |
| AC7 | T1 (Frontend) | `DeleteEntityAction.test › 404 stays open, can be retried, and calls onGone when closed` | ✔ |

## Annahmen und offene Fragen

- Annahme: Die Anzahl im Dialog stammt vom Anzeigestand; gelöscht werden stets alle aktuellen Prüfmerkmale (kein Fehler bei Abweichung).
- Entscheidung Architekt: Kein Wiederholungsversuch (Zeilensperre statt Retry); ein unerwartetes `RESTRICT` im Prüfobjekt-`DELETE` (künftig Bewertungen, E4) rollt zurück und wird wie jede unerwartete SQL-Ursache gemeldet (nichts verändert).
- Hinweis `@architect`: Ab E4 blockieren Bewertungen das Löschen eines Prüfobjekts; Fehlercode und Story dann neu.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt und Design Abschnitt 2.3 und 5 |
| In Progress (**Beginn**) | 2026-12-08 08:49 | Gemeinsames Design für 2.26 bis 2.28 durch Architekt; Story auf Ebenen und Vorlage umgestellt, Größe mittel |
| Done (**Commit**) | siehe `git log` | Review nach Backend (0 kritisch, 1 hoch behoben); Rauchtest 95/95 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 08:49, Commit siehe `git log`; Orchestrator-Läufe: Backend-Suite 124 s (mit ITs), Frontend 38 s, Rauchtest 62 s |
| Zeilen der Story-Datei | ca. 85 |
| Eigene AC | 7 |
| Standardkriterien | 10 (+ `S-LOESCHEN-DIALOG`) |
| Agentenübergaben | 6 Aufträge (Architekt für 2.26 bis 2.28, Backend, Review, Frontend, Backend-Nachbesserung) |
| Im Browser gefundene Mängel | 0 (95/95 im ersten Lauf des Orchestrators; der Entwickler meldete ebenfalls 95/95) |
| Laufzahlen | Backend Maven 4 (Grenze 4) + 3 (Nachbesserung, Grenze 3), Frontend npm 3 (Grenze 3, davon letzter Lauf mit 1 roter Sandbox-Assertion, danach korrigiert und vom Orchestrator grün bestätigt), Rauchtest des Entwicklers 1 |

## Prüfergebnis

Backend-Unit-Suite inklusive Server-Tests 301 Tests, 0 Fehler, 1 begründeter Skip; `CheckElementRepositoryIT`, `CategoryTypeRepositoryIT`, `CategoryRepositoryIT` 14/14 (Docker); Frontend Typecheck, 443 Tests in 51 Dateien und Build grün; Rauchtest 95/95 gegen frischen Stack. Keine Gegenprobe im Rauchtest (neues Muster „Navigation und Fokus nach Löschen“ nur über Komponententests und einen Rauchtest-Schritt belegt). Backend-Gegenprobe zur Sperre (`FOR UPDATE` entfernt) wurde rot; zweite Gegenprobe zu H1 (Mandantenfilter nur im Kaskaden-`DELETE` entfernt) wurde rot.

## Review-Ergebnis und Backlog

- **H1 (hoch, „Schutz ohne Test“, behoben):** Der Fremdmandanten-Aufruf scheiterte schon an der gefilterten Sperre, die beiden `DELETE`-Filter waren nie einzeln belegt; die drei Anweisungen sind jetzt package-private Methoden, die die IT einzeln mit fremdem Mandanten und aktueller Id aufruft.
- **Offen (niedrig):** (N1) Design nannte 500 für ein unerwartetes `RESTRICT`, tatsächlich 503 über die vorhandene Abbildung (nicht eigens getestet; Design/Annahme sind auf 503 zu lesen); (N3) `inserted.await` in der Wartetest-IT ist trivial; (N4) `Transactions.removalFailure` hat in 2.26 keinen eigenen Aufrufer (für 2.27 vorbereitet); (N5) `FakeCheckElementRepository.deleteForUnit` schreibt einen zusätzlichen Eintrag in `calls()`.
- **Lehre:** Bei Kaskaden mit mehreren Anweisungen belegt der Fremdmandanten-Aufruf nur die erste Anweisung, solange sie scheitert; jede Anweisung muss einzeln aufrufbar und einzeln gegengeprobt sein. Rauchtest-Abschnitte stehen hinter bestehenden Abschnitten, nie dazwischen.