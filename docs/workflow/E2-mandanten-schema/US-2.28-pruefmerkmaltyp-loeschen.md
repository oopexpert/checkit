# US-2.28: Prüfmerkmaltyp löschen (blockiert durch Zuordnungen)

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Typen müssen sich aufräumen lassen; Zuordnungen schützen vor Datenverlust.
- **Abhängigkeiten:** US-2.25 (Muster Blockade), US-2.26 (`DeleteEntityAction`), US-2.27 (`ReferenceConflicts.deleteOrConflict`); Design: [design-loeschen-kaskade.md](design-loeschen-kaskade.md)
- **Größe:** klein (Musterwiederholung, eine einzelne Anweisung, kein Review; Backend und Frontend zur Zuverlässigkeit in zwei Aufträgen)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `HttpServer`, Sprachdatei, Rauchtest-Skript, `CheckElementTypeRepositoryPort`)

## Story

Als Manager eines Mandanten möchte ich einen Prüfmerkmaltyp löschen, sobald keine Kategorie ihn mehr verwendet, und sonst erfahren, welche Kategorien ihn noch verwenden, damit ich gezielt aufräumen kann.

## Scope

- IN: Aktion „Prüfmerkmaltyp löschen“ in der Pflegeansicht des Typs (`CheckElementTypeEdit`, Ort wie „Umbenennen“ US-2.20, abgesetzt davon, außerhalb des Formulars); Bestätigung über `DeleteEntityAction`; Blockade `CHECK_ELEMENT_TYPE_IN_USE` nach dem Muster von US-2.25 (`kind` = `CATEGORY`).
- OUT: Zuordnungen automatisch entfernen (bewusst nicht: erst US-2.25 je Kategorie); Sammellöschen; Rückgängig.

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“; Prüfer und Administrator 403, fremder Mandant 404 `CLIENT_NOT_FOUND`), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`CHECK_ELEMENT_TYPE_NOT_FOUND`: „Dieser Prüfmerkmaltyp existiert nicht mehr.“), `S-LOESCHEN-REFERENZ` (Code `CHECK_ELEMENT_TYPE_IN_USE`, Dialog und Antwortform wie US-2.25 AC5 bis AC10, Art der Nennung: Kategorien), `S-LOESCHEN-DIALOG`.

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given der Typ „Sauberkeit (Stück)“ ohne Zuordnung, When „Prüfmerkmaltyp löschen“ betätigt wird (abgesetzt von „Umbenennen“, außerhalb des Formulars, ohne Warnung vor ungespeicherten Änderungen beim Verlassen nach dem Löschen), Then erscheint „Prüfmerkmaltyp ‚Sauberkeit‘ löschen?“ mit „Der Prüfmerkmaltyp wird endgültig entfernt. Das lässt sich nicht rückgängig machen.“, Aktionen „Prüfmerkmaltyp löschen“ und „Abbrechen“.
- **AC2 – Löschen:** Given keine Zuordnung, When bestätigt wird, Then genau eine Anfrage (`DELETE`, 204, ohne `version`), Wechsel ersetzend (ohne Router-State) zur Liste „Prüfmerkmaltypen (n)“ ohne den Eintrag, Fokus auf deren `h1`, keine Erfolgsmeldung; der Name ist wieder vergebbar.
- **AC3 – Blockade:** Given „Sanitär“ und „Küche“ haben den Typ zugeordnet, When bestätigt wird, Then 409 `CHECK_ELEMENT_TYPE_IN_USE` mit den Kategorienamen (`kind` `CATEGORY`, deutsch sortiert, höchstens 10, `total`); nichts wird verändert; der Dialog bleibt offen mit „Der Prüfmerkmaltyp kann nicht gelöscht werden, weil Kategorien ihn noch verwenden. Betroffene Kategorien (2):“, der Namensliste und „Entfernen Sie zuerst die Zuordnung in diesen Kategorien.“; Fokus auf der Hauptaktion im Dialog; nach Auflösung gelingt die Wiederholung.
- **AC4 – Wettlauf:** Given eine Zuordnung entsteht zwischen Suche und Löschen, Then verweigert die Datenbank das Löschen (SQLSTATE `23001` bei `RESTRICT`, daneben `23503`) und die Antwort ist dieselbe `CHECK_ELEMENT_TYPE_IN_USE` mit frisch ermittelten Namen.
- **AC5 – Nicht mehr vorhanden im Dialog:** Given der Typ wurde inzwischen gelöscht (anderes Fenster), When bestätigt wird, Then 404 `CHECK_ELEMENT_TYPE_NOT_FOUND`, der Dialog bleibt mit „Dieser Prüfmerkmaltyp existiert nicht mehr.“ offen und beim Schließen wird die Seite neu geladen.
- **AC6 – Namen nur für Berechtigte:** Given Prüfer, Administrator oder Fremder, Then 403 bzw. 404 ohne `references`; Rechteprüfung vor Suche und Namensabfrage.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `klein`: kein Review; Backend (höchstens 3 Maven-Läufe) und Frontend mit Rauchtest-Abschnitt in getrennten Aufträgen. **T3:** keine neue Klasse, keine neue Methode: die vorhandene Methode zu den Prüfmerkmaltypen in `CategoryRepositoryIT` wird erweitert; kein `CheckElementTypeApiIT`.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `CheckElementTypeHttpSliceTest` (DELETE: 401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, 404 fremd == unbekannter Mandant, CSRF fehlt/falsch: nichts gelöscht; bei Verweigerung existiert ein BLOCKIERTER Typ, `calls()` ohne `delete`/Namensabfrage, Antwort ohne `references`/Namen); `RouteInventoryTest` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-LOESCHEN-DIALOG | T1 (Frontend), T4 | `DeleteEntityAction.test` (bestehend, Wiederverwendung); `CheckElementTypeEdit.test › dialog nennt den Typ und löscht genau einmal trotz geänderter Felder; Navigation ersetzt ohne State und fokussiert die Listen-h1`; Rauchtest „Prüfmerkmaltyp löschen“ | ✔ |
| S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `CheckElementTypeEdit.test › dialog nennt den Typ und löscht genau einmal trotz geänderter Felder; Navigation ersetzt ohne State und fokussiert die Listen-h1`; Rauchtest „Prüfmerkmaltyp löschen“ | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `sandbox/registry.test` (Szenarien Typ-Löschen); Rauchtest 320 px | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `CheckElementTypeHttpSliceTest` (404, zweites Löschen); `CheckElementTypeEdit.test › 404 bleibt im Dialog mit Meldung offen` | ✔ |
| S-LOESCHEN-REFERENZ | T1, T2, T3, T1 (Frontend), T4 | `CheckElementTypeServiceTest` (Namen sortiert vor Kürzung, 10 + `total`, Retry einmal, `delete` vor Namen per `calls()`); `CheckElementTypeHttpSliceTest` (409 `CHECK_ELEMENT_TYPE_IN_USE`, `kind` `CATEGORY`, kein `id`); `CategoryRepositoryIT` (erweiterte Methode: echtes `23001`, `findCategoryNamesUsing`, fremder Mandant mit aktueller Id: NotFound/leer, Löschen nach Entfernen der Zuordnung); `CheckElementTypeEdit.test › Blockade nennt Kategorien, fokussiert Dialogaktion, lässt Wiederholung zu und löscht nach Auflösung`; Rauchtest „Prüfmerkmaltyp löschen: blockiert“ | ✔ |
| AC1, AC2 | T1 (Frontend), T2, T4 | `CheckElementTypeEdit.test › dialog nennt den Typ und löscht genau einmal trotz geänderter Felder; Navigation ersetzt ohne State und fokussiert die Listen-h1`; `CheckElementTypeHttpSliceTest` (204, Name wieder vergebbar); Rauchtest „Prüfmerkmaltyp löschen“ | ✔ |
| AC3 | T1 (Frontend), T4 | `DeleteEntityAction.test` (bestehend); `CheckElementTypeEdit.test › Blockade nennt Kategorien, fokussiert Dialogaktion, lässt Wiederholung zu und löscht nach Auflösung`; Rauchtest „Prüfmerkmaltyp löschen: blockiert“ | ✔ |
| AC4 | T1, T3 | `JdbcCategoryTypeRepositoryTest` (`removalFailure`: 23001/23503 -> Marker); `CategoryRepositoryIT` (erweiterte Methode, echtes `23001`) | ✔ |
| AC5 | T1 (Frontend) | `DeleteEntityAction.test` (bestehend); `CheckElementTypeEdit.test › 404 bleibt im Dialog mit Meldung offen` | ✔ |
| AC6 | T2 | `CheckElementTypeHttpSliceTest` (siehe S-AUTH) | ✔ |

## Annahmen und offene Fragen

- Annahme: Ein Typ ohne Zuordnung hat keine Prüfmerkmale (diese setzen eine Zuordnung voraus); eine zweite Blockade ist nicht nötig.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt und Design Abschnitt 2.3 (Muster US-2.25) |
| In Progress (**Beginn**) | 2026-12-08 09:58 | Gemeinsames Design (design-loeschen-kaskade.md); Story auf Ebenen und Vorlage umgestellt |
| Done (**Commit**) | siehe `git log` | kein Review (Musterwiederholung, eine Anweisung); Rauchtest 106/106 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 09:58, Commit siehe `git log`; Orchestrator-Läufe: Backend-Suite 137 s (mit IT), Frontend 37 s, Rauchtest 75 s |
| Zeilen der Story-Datei | ca. 75 |
| Eigene AC | 6 |
| Standardkriterien | 11 |
| Agentenübergaben | 2 Aufträge (Backend, Frontend) |
| Im Browser gefundene Mängel | 0 (106/106 im ersten Lauf des Entwicklers und des Orchestrators) |
| Laufzahlen | Backend Maven 4 (Grenze 4), Frontend npm 3 (Grenze 3, erstmals mit „jeder Aufruf zählt“ gezählt und eingehalten), Rauchtest 1 |

## Prüfergebnis

Backend-Unit-Suite inklusive Server-Tests 318 Tests, 0 Fehler, 1 begründeter Skip; `CategoryRepositoryIT` 7/7 (Docker); Frontend Typecheck, 454 Tests in 51 Dateien und Build grün; Rauchtest 106/106 gegen frischen Stack. Keine Gegenprobe im Rauchtest. Backend-Gegenprobe (Mandantenfilter samt Parameterbindung aus dem `DELETE` entfernt, vom Orchestrator durchgeführt) wurde aus dem richtigen Grund rot: Der fremde Mandant erreichte die Zeile und scheiterte erst am `RESTRICT` statt mit `NotFound`.

## Backlog

- Die Gegenprobe des Backend-Entwicklers war wertlos (rot wegen nicht angepasster Parameterbindung nach dem Entfernen des Filters, `IllegalStateException`); der Orchestrator wiederholte sie korrekt. Lehre: Eine Gegenprobe ist nur belegt, wenn der Fehlschlag die erwartete Assertion trifft (Meldung prüfen), nicht irgendeine Ausnahme.
- Drei Backend-Rote am Ende des Entwicklerlaufs waren Testfehler (Rekorder zählte Hilfs- und Setup-Aufrufe mit; anonymer Client ohne `session()` ergab 403 statt 401), vom Orchestrator behoben.