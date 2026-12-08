# US-3.8: Qualitätsmerkmaltyp löschen (blockiert durch Qualitätsmerkmale)

- **Status:** Ready
- **Etappe:** E3 Prüfprofile und Qualitätsmerkmale
- **Priorität:** Should – Typen müssen sich aufräumen lassen; Qualitätsmerkmale schützen vor Datenverlust (F-E3-6).
- **Abhängigkeiten:** US-3.4 (Pflegeansicht des Typs), US-3.5 (Qualitätsmerkmale erzeugen die Blockade), US-2.28 (Muster); `DeleteEntityAction`, `ReferenceConflicts.deleteOrConflict` aus E2
- **Größe:** klein (Musterwiederholung von US-2.28, eine einzelne Anweisung, kein Review; Budget 30 Minuten, Backend und Frontend nacheinander in einem Auftrag)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `HttpServer`, Sprachdatei, Rauchtest-Skript, `QualityElementTypeRepositoryPort`)

## Story

Als Manager eines Mandanten möchte ich einen Qualitätsmerkmaltyp löschen, sobald kein Qualitätsmerkmal ihn mehr verwendet, und sonst erfahren, welche Qualitätsmerkmale ihn noch verwenden, damit ich gezielt aufräumen kann.

## Scope

- IN: Aktion „Qualitätsmerkmaltyp löschen“ in der Pflegeansicht des Typs (Ort wie „Umbenennen“ aus 3.4, abgesetzt davon, außerhalb des Formulars); Bestätigung über `DeleteEntityAction`; Blockade `QUALITY_ELEMENT_TYPE_IN_USE` nach dem Muster von US-2.25 (`kind` = `QUALITY_ELEMENT`, Name im Format „Kategorie / Prüfmerkmaltyp“).
- OUT: Qualitätsmerkmale automatisch entfernen (bewusst nicht: erst die Haken in der Matrix); Sammellöschen; Rückgängig; Blockade durch Bewertungen (E4).

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“; Prüfer und Administrator 403, fremder Mandant 404 `CLIENT_NOT_FOUND`), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`QUALITY_ELEMENT_TYPE_NOT_FOUND`: „Dieser Qualitätsmerkmaltyp existiert nicht mehr.“), `S-LOESCHEN-REFERENZ` (Code `QUALITY_ELEMENT_TYPE_IN_USE`, Dialog und Antwortform wie US-2.25 AC5 bis AC10, Art der Nennung: Qualitätsmerkmale), `S-LOESCHEN-DIALOG`

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given der Typ „krümelfrei“ ohne Qualitätsmerkmale, When „Qualitätsmerkmaltyp löschen“ betätigt wird (abgesetzt von „Umbenennen“, außerhalb des Formulars, ohne Warnung vor ungespeicherten Änderungen beim Verlassen nach dem Löschen), Then erscheint „Qualitätsmerkmaltyp ‚krümelfrei‘ löschen?“ mit „Der Qualitätsmerkmaltyp wird endgültig entfernt. Das lässt sich nicht rückgängig machen.“, Aktionen „Qualitätsmerkmaltyp löschen“ und „Abbrechen“.
- **AC2 – Löschen:** Given keine Qualitätsmerkmale, When bestätigt wird, Then genau eine Anfrage (`DELETE`, 204, ohne `version`), Wechsel ersetzend (ohne Router-State) zur Detailseite des Prüfprofils mit dem Tab „Qualitätsmerkmaltypen (n)“ ohne den Eintrag und aktuellem Zähler, Fokus auf deren `h1`, keine Erfolgsmeldung; der Name ist im Prüfprofil wieder vergebbar; Qualitätsmerkmaltypen anderer Prüfprofile bleiben unberührt.
- **AC3 – Blockade:** Given der Typ ist in den Qualitätsmerkmalen „Sanitär / Sauberkeit“ und „Flur / Sauberkeit“ gesetzt, When bestätigt wird, Then 409 `QUALITY_ELEMENT_TYPE_IN_USE` mit `references` (je `kind` = `QUALITY_ELEMENT` und `name` im Format „Kategorie / Prüfmerkmaltyp“, deutsch sortiert vor der Kürzung, höchstens 10, `total`); nichts wird verändert; der Dialog bleibt offen mit „Der Qualitätsmerkmaltyp kann nicht gelöscht werden, weil Qualitätsmerkmale ihn noch verwenden. Betroffene Qualitätsmerkmale (2):“, der Namensliste und „Entfernen Sie zuerst diese Qualitätsmerkmale im Tab ‚Qualitätsmerkmale‘.“; Fokus auf der Hauptaktion im Dialog; nach Auflösung gelingt die Wiederholung; keine technischen IDs im Text.
- **AC4 – Wettlauf:** Given ein Qualitätsmerkmal entsteht zwischen Suche und Löschen, Then verweigert die Datenbank das Löschen (SQLSTATE `23001` bei `RESTRICT`, daneben `23503`) und die Antwort ist dieselbe `QUALITY_ELEMENT_TYPE_IN_USE` mit frisch ermittelten Namen.
- **AC5 – Nicht mehr vorhanden im Dialog:** Given der Typ wurde inzwischen gelöscht (anderes Fenster), When bestätigt wird, Then 404 `QUALITY_ELEMENT_TYPE_NOT_FOUND`, der Dialog bleibt mit „Dieser Qualitätsmerkmaltyp existiert nicht mehr.“ offen und beim Schließen wird die Detailseite neu geladen.
- **AC6 – Namen nur für Berechtigte:** Given Prüfer, Administrator oder Fremder, Then 403 bzw. 404 ohne `references`; Rechteprüfung vor Suche und Namensabfrage.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `klein`: kein Review; ein Entwicklerauftrag, Backend und Frontend nacheinander (Rauchtest-Abschnitt gehört dazu; Lauf einmal je Welle). **T3:** keine neue Klasse und keine neue Methode: die in 3.5 angelegte Methode `QualityElementRepositoryIT.restrictBlocksAssignmentTypeAndProfileDeletionAndScopesReadsToClient` wird erweitert (echtes `23001` beim Typ-`DELETE`, Namensabfrage „Kategorie / Prüfmerkmaltyp“, Mandantenfilter der Namensabfrage und des `DELETE` mit fremdem Mandanten und aktueller Id); kein `*ApiIT`. Gegenprobe höchstens eine (Mandantenfilter der Namensabfrage entfernen, an der erwarteten Assertion rot).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `QualityElementTypeHttpSliceTest.deletesTypeAfterAuthorizationAndReportsQualityElementConflict` (DELETE: 401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, 404 fremd == unbekannter Mandant, CSRF fehlt/falsch: nichts gelöscht; bei Verweigerung existiert ein BLOCKIERTER Typ, `calls()` ohne `delete`/Namensabfrage, Antwort ohne `references`); `RouteInventoryTest` | ✖ offen |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-LOESCHEN-DIALOG | T1 (Frontend), T4 | `DeleteEntityAction.test` (bestehend, Wiederverwendung); `QualityElementTypeRename.test › Dialog nennt den Typ und löscht genau einmal trotz geänderter Felder`; Rauchtest: „US-3.8 Qualitätsmerkmaltyp löschen“ | ✖ offen |
| S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `QualityElementTypeRename.test › Navigation ersetzt ohne State und fokussiert die h1 der Detailseite`; Rauchtest: „US-3.8 Qualitätsmerkmaltyp löschen“ | ✖ offen |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `sandbox/registry.test` (Szenarien Typ-Löschen); Rauchtest: „US-3.8 Dialog bei 320 px“ | ✖ offen |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `QualityElementTypeHttpSliceTest` (404, zweites Löschen); `QualityElementTypeRename.test › 404 bleibt im Dialog mit Meldung offen` | ✖ offen |
| S-LOESCHEN-REFERENZ | T1, T2, T3, T1 (Frontend), T4 | `QualityElementTypeServiceTest.blockedDeletionNamesCategoryAndTypeSortedBeforeLimitWithTotal` (Retry einmal, `delete` vor Namen per `calls()`); `QualityElementTypeHttpSliceTest` (409 `QUALITY_ELEMENT_TYPE_IN_USE`, `kind`, kein `id`); `QualityElementRepositoryIT.restrictBlocksAssignmentTypeAndProfileDeletionAndScopesReadsToClient` (erweitert); `QualityElementTypeRename.test › Blockade nennt Qualitätsmerkmale, fokussiert Dialogaktion, lässt Wiederholung zu und löscht nach Auflösung`; Rauchtest: „US-3.8 Qualitätsmerkmaltyp löschen: blockiert“ | ✖ offen |
| AC1, AC2 | T1 (Frontend), T2, T4 | `QualityElementTypeRename.test › Dialog nennt den Typ …`; `QualityElementTypeHttpSliceTest` (204, Name wieder vergebbar, Typ anderen Profils bleibt); Rauchtest: „US-3.8 Qualitätsmerkmaltyp löschen“ | ✖ offen |
| AC3 | T1 (Frontend), T4 | `DeleteEntityAction.test` (bestehend); `QualityElementTypeRename.test › Blockade nennt Qualitätsmerkmale …`; Rauchtest: „US-3.8 Qualitätsmerkmaltyp löschen: blockiert“ | ✖ offen |
| AC4 | T1, T3 | `JdbcQualityElementTypeRepositoryTest` (`removalFailure`: `23001`/`23503` auf Marker); `QualityElementRepositoryIT` (erweiterte Methode, echtes `23001`) | ✖ offen |
| AC5 | T1 (Frontend) | `DeleteEntityAction.test` (bestehend); `QualityElementTypeRename.test › 404 bleibt im Dialog mit Meldung offen` | ✖ offen |
| AC6 | T2 | `QualityElementTypeHttpSliceTest` (siehe S-AUTH) | ✖ offen |

## Annahmen und offene Fragen

- Entscheidung Auftraggeber (F-E3-6): blockieren, mit „Kategorie / Prüfmerkmaltyp“ der betroffenen Qualitätsmerkmale; der Manager entfernt zuerst die Haken.
- Annahme: Die Namen im Dialog sind Text ohne Link (ein Link würde den Dialog verlassen). Das Namensformat „Kategorie / Prüfmerkmaltyp“ bildet das Backend (Referenzname); `kind` = `QUALITY_ELEMENT` ist Arbeitsstand.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 (Muster US-2.28) |
| In Progress (**Beginn**) | | |
| Done (**Commit**) | | Zeit laut `git log`; Messung unten ausgefüllt |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | |
| Zeilen der Story-Datei | |
| Eigene AC | 6 |
| Standardkriterien (Kennungen unter „Gilt“) | 12 |
| Agentenübergaben | |
| Im Browser gefundene Mängel | |
