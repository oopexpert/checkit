# US-2.23: Prüfmerkmaltyp einer Kategorie zuordnen, Gewichtung 1 bis 10 setzen und ändern

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – ohne Zuordnung gibt es keine Prüfmerkmale (US-2.24) und keine Gewichtung für die spätere Auswertung.
- **Abhängigkeiten:** US-2.17 (Kategorie), US-2.19 (Prüfmerkmaltypen); Migration `V9__categorized_check_element_type`; Design: [design-typzuordnung.md](design-typzuordnung.md) (gilt bei Abweichungen vor `design.md`)
- **Größe:** groß (Backend 1, Backend 2, Frontend mit Rauchtest-Abschnitt getrennt; Review nach Backend 2)
- **Parallelisierbar mit:** US-2.24 nicht (gemeinsame Tabelle); sonst keine (Konfliktstellen: Sprachdatei, Routen, `HttpServer`)

## Story

Als Manager eines Mandanten möchte ich einer Kategorie Prüfmerkmaltypen mit einer Gewichtung zuordnen und diese später ändern, damit festgelegt ist, welche Typen für Prüfobjekte der Kategorie gelten und wie stark sie zählen.

## Scope

- IN: Neue Detailseite der Kategorie (die frühere Annahme „Detailansicht aus US-2.17“ traf nicht zu: es gab nur Liste, Anlegen, Umbenennen) mit Abschnitt „Prüfmerkmaltypen (n)“: Liste, Zuordnen, Gewichtung ändern (jeweils Versionsprüfung); Link vom Kategorienamen in der Liste.
- OUT: Zuordnung entfernen (US-2.25); Typen anlegen/ändern (US-2.19/2.20); Prüfmerkmale (US-2.24); Auswertung mit der Gewichtung (E4/E5).

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“; Prüfer und Administrator 403 `FORBIDDEN`, fremder Mandant 404 `CLIENT_NOT_FOUND`), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL` (Rückweg nach „nicht mehr vorhanden“), `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`CATEGORY_NOT_FOUND`: „Diese Kategorie existiert nicht mehr.“; `CATEGORY_TYPE_NOT_FOUND`: „Diese Zuordnung existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Liste:** Given eine Kategorie mit zugeordneten Typen, When der Manager die Detailseite öffnet, Then zeigt der Abschnitt „Prüfmerkmaltypen (2)“ die Typen alphabetisch (deutsche Sortierung) als „Sauberkeit (Stück)“ mit „Gewichtung 5“; ohne Zuordnung steht dort „Dieser Kategorie ist noch kein Prüfmerkmaltyp zugeordnet.“ mit Weg zum Zuordnen; hat der Mandant keine Typen, verweist der Hinweis auf die Prüfmerkmaltypen; es erscheinen keine technischen IDs.
- **AC2 – Zuordnen:** Given das Formular „Prüfmerkmaltyp zuordnen“ mit den Feldern „Prüfmerkmaltyp“ (filterbare Auswahl „Name (Einheit)“, nur noch nicht zugeordnete Typen des Mandanten) und „Gewichtung“ (ganze Zahl, Hilfetext vor Fehler: „Ganze Zahl von 1 bis 10. Je höher, desto stärker zählt der Typ in der Auswertung.“, kein Vorgabewert), When „Prüfmerkmaltyp zuordnen“ betätigt wird, Then erscheint der Eintrag in der Liste mit dem Text „Neu zugeordnet“ bis zur nächsten Aktion, der Zähler steigt, das Formular ist leer und der Fokus liegt im Feld „Prüfmerkmaltyp“; keine Erfolgsmeldung. Die Schaltfläche bleibt bis zum Absenden bedienbar.
- **AC3 – Pflicht und Gewichtung prüfen:** Given Absenden ohne Typ oder ohne Gewichtung, Then Feldfehler „Wählen Sie einen Prüfmerkmaltyp.“ (`CHECK_ELEMENT_TYPE_REQUIRED` am Feld `checkElementType`) bzw. „Geben Sie eine Gewichtung an.“ (`IMPORTANCE_REQUIRED` am Feld `importance`); fehlen beide, kommen beide Fehler in einer Antwort; Given 0, 11, −1 oder 2,5, Then „Die Gewichtung muss eine ganze Zahl von 1 bis 10 sein.“ (`IMPORTANCE_OUT_OF_RANGE`, `min` 1, `max` 10); jeweils Fokus auf dem ersten fehlerhaften Feld, Eingaben bleiben, nichts wird gespeichert.
- **AC4 – Bereits zugeordnet:** Given der Typ wurde zwischenzeitlich (anderes Fenster) zugeordnet, When abgesendet wird, Then 409 `CATEGORY_TYPE_ALREADY_EXISTS` mit Feldcode `CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED` am Feld `checkElementType`, Meldung „‚Sauberkeit‘ ist der Kategorie ‚Sanitär‘ bereits zugeordnet. Ändern Sie dort die Gewichtung.“, die bestehende Gewichtung bleibt unverändert, die Liste ist aktuell.
- **AC5 – Typ weg oder fremd:** Given der Typ wurde gelöscht oder gehört zu einem anderen Mandanten, When abgesendet wird, Then 422 `CHECK_ELEMENT_TYPE_UNKNOWN` am Feld `checkElementType`, Meldung „Dieser Prüfmerkmaltyp existiert nicht mehr.“, Auswahl neu geladen; ein Typ eines anderen Mandanten ist weder wählbar noch über den Namen zuordenbar.
- **AC6 – Gewichtung ändern:** Given eine Zuordnung, When „Gewichtung von ‚Sauberkeit‘ ändern“ betätigt wird, Then ersetzt ein Zahlenfeld (vorbelegt, Fokus darin) die Anzeige mit „Gewichtung speichern“ und „Abbrechen“ (Escape bricht ab); nach dem Speichern zeigt die Zeile den neuen Wert, der Fokus liegt wieder auf dem Auslöser; Prüfung wie AC3; ein unveränderter Wert ist kein Fehler (kein Schreiben, keine Versionsprüfung).
- **AC7 – Gleichzeitige Änderung:** Given veraltete Version (zwischenzeitlich geändert), When gespeichert wird, Then 409 `VERSION_CONFLICT`, Meldung „Zwischenzeitlich geändert, bitte neu laden.“ in der Zeile, Eingabe bleibt, Liste nach „Neu laden“ aktuell.
- **AC8 – Absicherung in der Datenbank:** Given Migration `V9`, Then sind Eindeutigkeit (Kategorie, Typ), Bereich 1 bis 10 und gleiches Schema je einzeln provoziert und auf `CATEGORY_TYPE_ALREADY_EXISTS`, `IMPORTANCE_OUT_OF_RANGE` bzw. einen Fachfehler abgebildet (SQLSTATE `23505`/`23514`/`23503`); Löschen einer Kategorie oder eines Typs mit Zuordnung scheitert (`RESTRICT`).
- **AC9 – Detailseite:** Given die Kategorienliste, When der Kategoriename betätigt wird, Then öffnet die Detailseite `/my-clients/:client/categories/:category` mit `h1` „Kategorie ‚X‘“, Link „Umbenennen“ (vorhandene Seite) und Rückweg „Zurück zu den Kategorien“; Fokus auf der `h1`; ist die Kategorie nicht (mehr) vorhanden, steht dort „Diese Kategorie existiert nicht mehr.“ mit Link zur Liste, Fokus auf der `h1`; `/categories/new` öffnet weiter das Anlegen; Markierung „Neu“/„Umbenannt“ und Umbenennen-Link der Liste bleiben.
- **AC10 – Zahlenform der Gewichtung:** Given die Schnittstelle, When `importance` als `2.5`, `1e1`, `"5"`, `true` oder `null` gesendet wird, Then 422 mit Feldfehler `IMPORTANCE_OUT_OF_RANGE` (bzw. `IMPORTANCE_REQUIRED` bei fehlend/`null`), nie eine stille Kürzung zu `2`.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `groß`: B1 (Persistenz), B2 (Dienst, HTTP), F (Frontend, Sandbox, Rauchtest-Abschnitt), Review nach B2 (erste Zuordnungsentität, neue Migration). **T3:** nur `CategoryTypeRepositoryIT` mit höchstens 3 Methoden (kein `CategoryTypeApiIT`; Statuscodes, Rechte, Zahlenregeln nie per IT).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2, T1 (Frontend) | `CategoryTypeHttpSliceTest` (GET/POST/PUT: 401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, fremd == fehlend, Rechte vor Body und Suche per Rekorder, CSRF); `RouteInventoryTest`; `CategoryDetailPage.test › Prüfer und Administrator sehen Forbidden` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `CategoryTypesSection.test › Doppelklick höchstens eine Anfrage`, `› Fokus auf erstes Fehlerfeld`, `› Banner bei 503` | ✔ |
| S-I18N, S-A11Y, S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `i18n.test`; axe in `sandbox/registry.test` (alle Szenarien); `CategoryDetailPage.test › Rückweg fokussiert h1`; Rauchtest: Tastatur, 320 px | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `CategoryTypeHttpSliceTest` (404 `CATEGORY_NOT_FOUND`, `CATEGORY_TYPE_NOT_FOUND`); `CategoryDetailPage.test › Kategorie nicht mehr vorhanden`, `CategoryTypesSection.test › Zuordnung nicht mehr vorhanden` | ✔ |
| AC1 | T1 (Frontend), T4 | `CategoryTypesSection.test › Liste alphabetisch, Leerzustände`; Rauchtest „Typ zuordnen“ | ✔ |
| AC2, AC3 | T1, T2, T1 (Frontend), T4 | `CategoryTypeServiceTest` (formal vor Suche, beide Feldfehler gemeinsam); `ImportanceTest`; `CategoryTypeHttpSliceTest` (422-Fehlerform); `CategoryTypesSection.test › zuordnen, Neu-Marker, Fokus`, `› Fokus auf erstes Fehlerfeld` (Pflicht und Bereich); Rauchtest „Gewichtung 11 und leer“ | ✔ |
| AC4, AC5 | T1, T2, T1 (Frontend) | `CategoryTypeServiceTest` (409, 422 unbekannt/fremd); `CategoryTypeHttpSliceTest` (Mandantengrenze: Typ eines anderen Mandanten = 422); `CategoryTypesSection.test › Feldfehler für vorhanden/unbekannt` | ✔ |
| AC6, AC7 | T1, T2, T3, T1 (Frontend), T4 | `CategoryTypeServiceTest` (unveränderter Wert, `VERSION_CONFLICT`); `CategoryTypeHttpSliceTest`; `CategoryTypeRepositoryIT.versionedUpdateIsAtomicAndClientScoped` (Race, Stempel, Mandantenfilter); `CategoryTypesSection.test › ändert, bricht ab und fokussiert zurück`, `› Versionskonflikt`; Rauchtest „Gewichtung ändern“ | ✔ |
| AC8 | T3 | `CategoryTypeRepositoryIT.constraintsMapToDomainErrors`, `…foreignSchemaReferencesMapToDomainErrors`; `MigrationRulesTest`; `FlywayMigrationsIT` | ✔ |
| AC9 | T1 (Frontend), T4 | `CategoryDetailPage.test › lädt mit Router-State, zeigt Kategorie und erreicht Umbenennen`, `› Kategorie nicht mehr vorhanden`, `› Rückweg fokussiert h1`; `router.test › reserviert categories/new für das Anlegen vor der Kategorie-Detailroute`; `CategoriesPage.test › zeigt Tabelle und Singular-/Pluralzählung …` (Namens-Link); Rauchtest „Kategorie über Namenslink öffnen“, „Detailseite bei 320 px und Rückweg“ | ✔ |
| AC10 | T1, T2 | `ImportanceTest`; Zahlen-Helfer-Test (`2.5`, `1e1`, `"5"`, `true`, `null`, fehlend); `CategoryTypeHttpSliceTest` | ✔ |

## Annahmen und offene Fragen

- Annahme: Listen- und Hervorhebungsmuster (Sortierung, „Neu …“, Leerzustand) folgt US-2.17; Prüfer sehen das Schema in E2 nicht (Lesen für Prüfer erst mit E4).
- Entscheidung Architekt (K8): Codes und Feldnamen laut [design-typzuordnung.md](design-typzuordnung.md) Abschnitt 3; `importance` wird als JSON-Knoten gelesen, damit nicht ganzzahlige Werte nicht still gekürzt werden.
- Frage Auftraggeber (nicht blockierend): Hilfetext zur Gewichtung („zählt stärker in der Auswertung“) trifft die gewollte Bedeutung (Altsystem: Punktzahl im Q-Index)? Texte sind i18n-Schlüssel und später änderbar.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt, Design (V9) und Altsystem-Modell Abschnitt 3 |
| In Progress (**Beginn**) | 2026-12-08 00:21 | Design durch Architekt (Detailseite statt unterstellter Detailansicht, Codes K8); Story auf Ebenen und Vorlage umgestellt |
| Done (**Commit**) | siehe `git log` | Review nach Backend 2 (0 kritisch, 1 hoch behoben); Rauchtest 81/81 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 00:21, Commit siehe `git log`; Aufträge: Architekt, Backend 1, Backend 2 (je ca. 5 bis 20 Minuten, nicht einzeln gestoppt), Review und Frontend parallel, Frontend-Fortsetzung, Backend-Nachbesserung parallel, danach Orchestrator: Backend-Suite 121 s (mit IT), Frontend 45 s, Stack 16 s, Rauchtest 53 s |
| Zeilen der Story-Datei | ca. 85 |
| Eigene AC | 10 |
| Standardkriterien | 10 |
| Agentenübergaben | 7 Aufträge (Architekt, B1, B2, Review, Frontend, Frontend-Fortsetzung, Backend-Nachbesserung) |
| Im Browser gefundene Mängel | 0 Anwendungsmängel; 2 Skriptfehler (Einheit nach Typänderung, Aktionslabel nach Wiedereröffnen) vom Frontend-Entwickler selbst behoben |
| Laufzahlen | B1 Maven 3 (davon 2 wirkungslos: `+` statt Komma im `-Dtest`), B2 Maven 3, Backend-Nachbesserung 3, Frontend 3 + 2 npm (Grenze 3 bzw. 2), Rauchtest 3 (Grenze 2) |

## Prüfergebnis

Backend-Unit-Suite inklusive Server-Tests 270 Tests, 0 Fehler, 1 begründeter Skip (Lauf des Orchestrators, 2 Server-Testläufe im Auftrag B2); `CategoryTypeRepositoryIT` 3/3 (ca. 5 s, Docker) in der letzten Fassung; `FlywayMigrationsIT` 1/1; Frontend Typecheck, 397 Tests in 47 Dateien und Build grün; Rauchtest 81/81 gegen frischen Stack. Keine Gegenprobe im Rauchtest (neues Interaktionsmuster „Inline-Ändern mit Fokusrückgabe“ bleibt damit nur über Komponententests und einen Rauchtest-Schritt belegt). Gegenprobe Backend (Mandantenfilter im UPDATE entfernt) wurde rot.

## Review-Ergebnis und Backlog

- **H1 (hoch, behoben):** Der Mandantenfilter im UPDATE war im IT nicht unabhängig von der Version belegt; Test korrigiert, Gegenprobe in Kopie rot.
- **N1 (niedrig, offen):** `create` und `changeImportance` lesen nach dem Schreiben erneut per `findById` statt `RETURNING` (Antwort kann bei gleichzeitigem Fremdschreiber „zu neu“ sein; kein Lost-Update).
- **N3 (niedrig, offen):** `CategoryTypeJsonNumberTest` liest mit einem eigenen `ObjectMapper`, nicht dem von `JsonSupport`; der Produktionsweg ist per Slice-Test belegt.
- **Erkenntnis für 2.25 bis 2.29:** `ON DELETE RESTRICT` meldet PostgreSQL beim `DELETE` als `23001`, nicht `23503`; die Blockade-Abbildung muss beide Codes behandeln (Design-Korrektur in `design-typzuordnung.md` Abschnitt 4).
- Die Seiten Kategorien, Prüfmerkmaltypen, Prüfobjekte und die neue Detailseite bleiben ähnlich (gemeinsame Bausteine nicht extrahiert, weiter im Backlog).
