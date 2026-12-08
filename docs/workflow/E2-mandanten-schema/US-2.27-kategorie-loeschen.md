# US-2.27: Kategorie löschen (blockiert durch Prüfobjekte, Zuordnungen werden mitgelöscht)

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Kategorien müssen sich aufräumen lassen; Prüfobjekte schützen vor Datenverlust.
- **Abhängigkeiten:** US-2.25 (Muster Blockade), US-2.26 (`Transactions`, `DeleteEntityAction`); Design: [design-loeschen-kaskade.md](design-loeschen-kaskade.md)
- **Größe:** mittel (Backend und Frontend mit Rauchtest-Abschnitt getrennt; kein Review: zweite Anwendung von `Transactions`, kein neues Recht)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `HttpServer`, Sprachdatei, Rauchtest-Skript, `CategoryRepositoryPort`, `ReferenceConflicts`)

## Story

Als Manager eines Mandanten möchte ich eine Kategorie löschen, sobald sie keine Prüfobjekte mehr hat, und sonst erfahren, welche Prüfobjekte sie noch verwenden, damit ich aufräumen kann, ohne Prüfobjekte zu verlieren.

## Scope

- IN: Aktion „Kategorie löschen“ in der Detailansicht (abgesetzt von „Umbenennen“); Bestätigung über `DeleteEntityAction`; Mitlöschen der Zuordnungen in einer Transaktion; Blockade `CATEGORY_IN_USE` nach dem Muster von US-2.25 (`kind` = `UNIT_UNDER_TEST`); Heraufziehen der Wiederholungsschleife aus `CategoryTypeService.remove` nach `ReferenceConflicts.deleteOrConflict` (verhaltensgleich, von allen Löschdiensten genutzt).
- OUT: Verschieben von Prüfobjekten in eine andere Kategorie (nicht vorgesehen); Prüfobjekte mitlöschen; Sammellöschen.

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“; Prüfer und Administrator 403, fremder Mandant 404 `CLIENT_NOT_FOUND`), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`CATEGORY_NOT_FOUND`: „Diese Kategorie existiert nicht mehr.“), `S-LOESCHEN-REFERENZ` (Code `CATEGORY_IN_USE`, Blockade-Dialog und Antwortform wie US-2.25 AC5 bis AC10, Art der Nennung: Prüfobjekte), `S-LOESCHEN-DIALOG`.

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given die Detailansicht von „Sanitär“ mit 2 zugeordneten Prüfmerkmaltypen, When „Kategorie löschen“ betätigt wird (abgesetzt von Umbenennen), Then erscheint „Kategorie ‚Sanitär‘ löschen?“ mit „Die Kategorie und die Zuordnung ihrer 2 Prüfmerkmaltypen werden endgültig entfernt. Die Prüfmerkmaltypen selbst bleiben erhalten. Das lässt sich nicht rückgängig machen.“ (ohne Zuordnungen ohne den mittleren Satz; Zahl aus dem Anzeigestand), Aktionen „Kategorie löschen“ und „Abbrechen“.
- **AC2 – Löschen:** Given keine Prüfobjekte in der Kategorie, When bestätigt wird, Then entsteht genau eine Anfrage (`DELETE`, 204, ohne `version`), Kategorie und ihre Zuordnungen sind gelöscht, die Oberfläche wechselt ersetzend (ohne Router-State) zur Liste „Kategorien (n)“ ohne den Eintrag, Fokus auf deren `h1`, keine Erfolgsmeldung; die Typen bestehen in „Prüfmerkmaltypen“ weiter; der Name ist wieder vergebbar.
- **AC3 – Blockade:** Given die Prüfobjekte „WC“ und „Waschbecken“ gehören zur Kategorie, When bestätigt wird, Then 409 `CATEGORY_IN_USE` mit den Namen der Prüfobjekte (`kind` `UNIT_UNDER_TEST`, deutsch sortiert, höchstens 10, `total`); nichts wird verändert, auch die Zuordnungen bleiben (Rollback); der Dialog bleibt offen mit „Die Kategorie kann nicht gelöscht werden, weil ihr noch Prüfobjekte zugeordnet sind. Betroffene Prüfobjekte (2):“, der Namensliste und „Löschen Sie zuerst diese Prüfobjekte.“; Fokus auf der Hauptaktion im Dialog; nach Auflösung gelingt die Wiederholung.
- **AC4 – Zuordnungen blockieren nie:** Given die Kategorie hat Zuordnungen, aber kein Prüfobjekt, Then ist sie löschbar (Prüfmerkmale setzen Prüfobjekte voraus); Kategorie und Zuordnungen verschwinden in einer Transaktion, bei Fehler bleibt alles bestehen.
- **AC5 – Wettlauf:** Given ein Prüfobjekt entsteht zwischen Suche und Löschen, Then verweigert die Datenbank das Löschen (SQLSTATE `23001` bei `RESTRICT`, daneben `23503` als Auffangfall), die Transaktion wird zurückgerollt (Zuordnungen bleiben) und die Antwort ist dieselbe `CATEGORY_IN_USE` mit frisch ermittelten Namen; ein parallel zugeordneter Typ wird mitgelöscht (Zeilensperre auf der Kategorie); kein halbes Ergebnis.
- **AC6 – Nicht mehr vorhanden im Dialog:** Given die Kategorie wurde inzwischen gelöscht (anderes Fenster), When bestätigt wird, Then 404 `CATEGORY_NOT_FOUND`, der Dialog bleibt mit „Diese Kategorie existiert nicht mehr.“ offen und beim Schließen wird die Seite neu geladen.
- **AC7 – Namen nur für Berechtigte:** Given Prüfer, Administrator oder Fremder, Then 403 bzw. 404 ohne `references`; Rechteprüfung vor Suche und Namensabfrage.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `mittel`: Backend in einem Auftrag (höchstens 4 Maven-Läufe), danach Frontend mit Rauchtest-Abschnitt. **T3:** eine neue Methode `categoryDeletionRollsBackAssignmentsWhenBlocked` in der vorhandenen `CategoryRepositoryIT`; kein `CategoryApiIT`. Jede Anweisung der Kaskade (Sperre, Zuordnungs-`DELETE`, Kategorie-`DELETE`, Namensabfrage) ist einzeln aufrufbar und wird einzeln mit fremdem Mandanten und aktueller Id belegt (Lehre H1 aus US-2.26).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `CategoryHttpSliceTest` (DELETE: 401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, 404 fremd == unbekannter Mandant, CSRF fehlt/falsch: nichts gelöscht; bei Verweigerung existiert eine blockierte Kategorie, `calls()` ohne `delete`/Namensabfrage, Antwort ohne `references`); `RouteInventoryTest` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-LOESCHEN-DIALOG | T1 (Frontend), T4 | `DeleteEntityAction.test` (bestehend, Wiederverwendung); `CategoryDetailPage.test › Löschdialog nennt Kategorie und Zuordnungen`; Rauchtest „Kategorie löschen“ | ✔ |
| S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `CategoryDetailPage.test › Löschen navigiert ersetzend zur Liste ohne State und fokussiert die h1`; Rauchtest „Kategorie löschen“ | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `sandbox/registry.test` (Szenarien Kategorie-Löschen); Rauchtest 320 px | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `CategoryHttpSliceTest` (404, zweites Löschen); `CategoryDetailPage.test › 404 im Löschdialog hält ihn offen und lädt beim Schließen neu` | ✔ |
| S-LOESCHEN-REFERENZ | T1, T2, T3, T1 (Frontend), T4 | `CategoryServiceTest` (Namen sortiert vor Kürzung, 10 + `total` 12, Retry einmal, Reihenfolge `delete` vor Namen per `calls()`); `ReferenceConflictsTest.deleteOrConflict`; `CategoryHttpSliceTest` (409 `CATEGORY_IN_USE`, `kind`, kein `id`, Zuordnungen weiter in der Liste); `CategoryRepositoryIT.categoryDeletionRollsBackAssignmentsWhenBlocked`; `CategoryDetailPage.test › Blockade nennt Prüfobjekte und erlaubt Wiederholung`; Rauchtest „Kategorie löschen: blockiert“ | ✔ |
| AC1, AC2 | T1 (Frontend), T2, T4 | `CategoryDetailPage.test › Löschdialog nennt Kategorie und Zuordnungen`, `› Löschen navigiert ersetzend zur Liste ohne State …`; `CategoryHttpSliceTest` (204, Name wieder vergebbar, Typen bleiben); Rauchtest „Kategorie löschen“ | ✔ |
| AC3 | T1 (Frontend), T4 | `DeleteEntityAction.test › displays 10 references …` (bestehend); `CategoryDetailPage.test › Blockade nennt Prüfobjekte und erlaubt Wiederholung`; Rauchtest „Kategorie löschen: blockiert“ | ✔ |
| AC4, AC5 | T1, T3 | `JdbcCategoryTypeRepositoryTest` (`removalFailure` über `Transactions`: 23001 und 23503 -> Marker, anderes -> `IllegalStateException`); `CategoryRepositoryIT.categoryDeletionRollsBackAssignmentsWhenBlocked` (Prüfobjekt ohne Prüfmerkmal: Zuordnungs-`DELETE` gelingt, Kategorie-`DELETE` `23001` -> Rollback, Zuordnungen weiter da; Prüfobjekt mit Prüfmerkmal: `23001` schon im Zuordnungs-`DELETE`; ohne Prüfobjekte löscht der eigene Mandant Kategorie samt Zuordnungen, Typen bleiben; Mandantenfilter jeder Anweisung einzeln mit fremdem Mandanten und aktueller Id) | ✔ |
| AC6 | T1 (Frontend) | `DeleteEntityAction.test › 404 stays open, can be retried, and calls onGone when closed` (bestehend); `CategoryDetailPage.test › 404 im Löschdialog hält ihn offen und lädt beim Schließen neu` | ✔ |
| AC7 | T2 | `CategoryHttpSliceTest` (siehe S-AUTH) | ✔ |

## Annahmen und offene Fragen

- Annahme: Da Kategorien unveränderlich an Prüfobjekten hängen (US-2.21), ist der Hinweis „Löschen Sie zuerst diese Prüfobjekte“ der einzige Weg; Neuanlegen unter anderer Kategorie ist Sache des Managers.
- Frage Auftraggeber: Reicht das, oder wird später „Prüfobjekt verschieben“ gewünscht (eigene Story, würde Prüfmerkmale ungültig machen)?

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt und Design Abschnitt 2.3 (Muster US-2.25) |
| In Progress (**Beginn**) | 2026-12-08 09:25 | Gemeinsames Design (design-loeschen-kaskade.md); Story auf Ebenen und Vorlage umgestellt, Größe mittel |
| Done (**Commit**) | siehe `git log` | kein Review (zweite Anwendung von `Transactions`, kein neues Recht); Rauchtest 101/101 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 09:25, Commit siehe `git log`; Orchestrator-Läufe: Backend-Suite 132 s (mit ITs), Frontend 37 s, Rauchtest 67 s |
| Zeilen der Story-Datei | ca. 80 |
| Eigene AC | 7 |
| Standardkriterien | 11 |
| Agentenübergaben | 2 Aufträge (Backend, Frontend) |
| Im Browser gefundene Mängel | 0 Anwendungsmängel; 1 Skript-Assertion (falsche Pluralform im Dialogtext-Wait) vom Entwickler behoben |
| Laufzahlen | Backend Maven 4 (Grenze 4, 1 Server-Testlauf); Frontend npm 10 (Grenze 3 überschritten: neun gezielte Läufe, dann der finale), Rauchtest des Entwicklers 2 (Grenze 3) |

## Prüfergebnis

Backend-Unit-Suite inklusive Server-Tests 315 Tests, 0 Fehler, 1 begründeter Skip; `CategoryRepositoryIT`, `CheckElementRepositoryIT`, `CategoryTypeRepositoryIT` 15/15 (Docker); Frontend Typecheck, 449 Tests in 51 Dateien und Build grün; Rauchtest 101/101 gegen frischen Stack. Keine Gegenprobe im Rauchtest. Backend-Gegenprobe (Mandantenfilter nur im Zuordnungs-`DELETE` entfernt) wurde rot. Die Lehre aus US-2.26 (jede Anweisung der Kaskade einzeln belegen; Slice-Beleg nur mit vorhandenem, blockiertem Objekt) wurde im Erstauftrag umgesetzt und vom Orchestrator gegengelesen.

## Backlog

- Frontend-Entwickler überschritt die Grenze von drei npm-Läufen erneut (zehn Läufe), ohne Ursache zu nennen; keine Folgen für das Ergebnis.
- `Transactions.removalFailure` hat jetzt zwei Aufrufer (2.25 über Delegation, 2.27 direkt).