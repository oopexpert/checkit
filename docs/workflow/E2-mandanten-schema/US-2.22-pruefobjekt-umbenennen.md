# US-2.22: Prüfobjekt umbenennen

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Namen korrigieren, ohne Prüfmerkmale und Kategorie zu verlieren.
- **Abhängigkeiten:** US-2.21
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.24 (Konfliktstellen: Sprachdatei, Routen)

## Story

Als Manager möchte ich ein Prüfobjekt umbenennen, damit ich Namen berichtigen kann, ohne es neu anzulegen; die Kategorie bleibt.

## Scope

- IN: Aufgabe „Prüfobjekt umbenennen“ aus der Liste (nur Name, ein Speichern); `version` wird gesendet und geprüft; keine neue Migration.
- OUT: Kategoriewechsel (nie, Annahme A5), Prüfmerkmale (2.24), Löschen (2.26).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-2.17 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`UNIT_UNDER_TEST_ALREADY_EXISTS`, `NAME_TAKEN`), `S-NICHT-MEHR-VORHANDEN` (`UNIT_UNDER_TEST_NOT_FOUND`, „Dieses Prüfobjekt existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Umbenennen:** Given ein Prüfobjekt, When „Prüfobjekt umbenennen“ (zugänglicher Name nennt es) betätigt, „Name“ (vorbelegt) geändert und „Umbenennen“ gesendet wird, Then steht der neue Name an seiner Sortierposition, Fokus auf dem Eintrag, keine Erfolgsmeldung; „Abbrechen“ ändert nichts (Rückfrage bei geänderter Eingabe).
- **AC2 – Kategorie bleibt:** Given die Aufgabe, Then zeigt sie die Kategorie nur lesbar mit Hinweis „Die Kategorie lässt sich nicht ändern. Zum Wechseln Prüfobjekt löschen und neu anlegen.“; nach dem Umbenennen ist die Kategorie in Liste und Antwort unverändert (Prüfmerkmale: Test mit 2.24).
- **AC3 – Name ohne Selbstkollision:** Given Namensregeln wie US-2.17 AC7, When nur die Schreibweise geändert wird, Then gelingt es; When auf den Namen eines anderen Prüfobjekts des Mandanten (auch einer anderen Kategorie), Then 409 mit `NAME_TAKEN` am Feld.
- **AC4 – Veraltete Version:** Given zwischenzeitliche Änderung, When mit alter `version` gesendet wird, Then 409 `VERSION_CONFLICT` und „Zwischenzeitlich geändert, bitte neu laden.“ wie US-2.18 AC3.
- **AC5 – Adresse und Marker:** Given der Name ändert sich, When umbenannt wurde, Then steht in der Liste der Eintrag mit Marker „Umbenannt“ (bleibt nach dem Löschen des Router-States); die alte Adresse der Aufgabe ergibt `UNIT_UNDER_TEST_NOT_FOUND`.
- **AC6 – Kategorie nicht über die Schnittstelle änderbar (belegt zugleich US-2.21 AC6):** Given ein Prüfobjekt, When die Änderungsschnittstelle mit einem Feld `category` aufgerufen wird, Then bleibt die Kategorie unverändert (Feld wird nicht angenommen oder mit 422 abgelehnt; die Antwort zeigt die ursprüngliche Kategorie).

## Prüfung

Ebenen nach `AGENTS.md`. Größe `klein`: ein Entwicklerauftrag, kein Review (Musterwiederholung von US-2.18, kein neues Recht, keine neue SQL-Art). **T3:** `UPDATE ... WHERE version` für `unit_under_test` = höchstens EINE neue Methode in der vorhandenen `CategoryRepositoryIT`; keine neue Klasse; Statuscodes, Rechte, Namensregeln nie per IT. Adressen nach Vorbild US-2.18: `/my-clients/:client/units-under-test/:unit/rename`, API `GET/PUT /api/clients/{client}/units-under-test/{unit}`.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `UnitUnderTestHttpSliceTest` (GET/PUT der Einzelroute: 401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, fremd == fehlend, Rechte vor Body und Suche, CSRF); `RouteInventoryTest` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `UnitUnderTestRename.test` (eine Anfrage, Banner bei 503, Fokus nach Fehler) | ✔ |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | T1 (Frontend), T4 | `UnitUnderTestRename.test`; axe in `sandbox/registry.test`; `i18n.test`; Rauchtest: Tastatur | ✔ |
| S-DOPPELTER-NAME | T1, T2, T1 (Frontend), T4 | `UnitUnderTestServiceTest` (Konflikt nur mit anderem Prüfobjekt); `UnitUnderTestHttpSliceTest` (409 `NAME_TAKEN`); `UnitUnderTestRename.test`; Rauchtest „Duplikat“ | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `UnitUnderTestHttpSliceTest` (404 `UNIT_UNDER_TEST_NOT_FOUND`); `UnitUnderTestRename.test` | ✔ |
| AC1, AC3 | T1, T1 (Frontend), T4 | `UnitUnderTestServiceTest` (Umbenennen, Normalisierung, Schreibweise, No-Op); `UnitUnderTestRename.test` (Umbenennen, Abbrechen, Rückfrage); Rauchtest „Umbenennen -> Marker und Fokus“ | ✔ |
| AC2 | T1 (Frontend) | `UnitUnderTestRename.test › Kategorie nur lesbar mit Hinweis` | ✔ |
| AC4 | T1, T2, T3, T1 (Frontend) | `UnitUnderTestServiceTest`; `UnitUnderTestHttpSliceTest` (409 `VERSION_CONFLICT`); `CategoryRepositoryIT` (eine Methode: `UPDATE ... WHERE version`, Race, Stempel); `UnitUnderTestRename.test` | ✔ |
| AC5 | T2, T1 (Frontend) | `UnitUnderTestHttpSliceTest` (alte Adresse 404); `UnitsUnderTestPage.test › markiert umbenanntes Prüfobjekt …` (Verdrahtung mit Router-State) | ✔ |
| AC6 | T1, T2 | `UnitUnderTestServiceTest` (Kategorie unverändert); `UnitUnderTestHttpSliceTest` (PUT mit `category` ändert nichts) | ✔ |

Lauf des Orchestrators nach dem Entwicklerauftrag: Backend-Unit-Suite inklusive Server-Tests 254 Tests, 0 Fehler, 1 begründeter Skip (91 s); Frontend Typecheck, 382 Tests in 45 Dateien und Build grün (37 s); `CategoryRepositoryIT` 6/6 (Entwicklerlauf, Docker); Rauchtest 76/76 gegen frischen Stack im ersten Lauf (46 s). Kein Review (Größe `klein`), keine Gegenprobe. Entscheidung AC6: ein Feld `category` im PUT-Body wird von der strengen JSON-Verarbeitung mit 422 `VALIDATION_FAILED` abgelehnt, die Kategorie bleibt. Keine Migration geändert.

## Annahmen und offene Fragen

- Annahme: Speichern ohne Änderung ist kein Fehler und schreibt nichts. Der Hinweistext in AC2 nennt „löschen“ erst wirksam ab 2.26; bis dahin nur als Information.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 |
| In Progress (**Beginn**) | 2026-12-07 23:52 | Prüftabelle auf Ebenen (R2); Adressen und API wie US-2.18 |
| Done (**Commit**) | siehe `git log` | kein Review (klein); Rauchtest 76/76, kein Mangel im Browser |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 23:52; Entwicklerauftrag bis ca. 00:14 (rund 22 Minuten), danach Orchestrator: Backend-Suite 91 s, Frontend 37 s, frischer Stack 28 s, Rauchtest 50 s; Commit siehe `git log` |
| Zeilen der Story-Datei | ca. 70 |
| Eigene AC | 6 |
| Standardkriterien | 10 |
| Agentenübergaben | 1 (ein Auftrag) |
| Im Browser gefundene Mängel | 0 (76/76 im ersten Lauf) |
| Laufzahlen Entwickler | Maven 7 (Grenze 4, darunter ein irrtümlicher Vollaufruf mit Integrationstests, nach 120 s abgebrochen), npm 18 (Grenze 3), Rauchtest 0, Gegenproben 0 |

## Backlog

- AC6 von US-2.21 ist mit dieser Story belegt (422 bei Feld `category`).
- Die Laufgrenzen wurden trotz harter Vorgabe deutlich überschritten (npm 18 statt 3); Ursache nicht vom Entwickler benannt ausser „Fehlerdiagnose“. Für die nächste Story: Grenze im Auftrag mit Abbruchpflicht („nach dem dritten Lauf stoppen und berichten“).
