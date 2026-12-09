# US-3.8: Qualitätsmerkmaltyp löschen (blockiert durch Qualitätsmerkmale)

- **Status:** Done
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
| S-AUTH, S-CSRF | T2 | `QualityElementTypeHttpSliceTest.deletesTypeAfterAuthorizationAndReportsQualityElementConflict` (DELETE: 403 Administrator/Prüfer, Passwortwechsel-Pflicht, 404 Fremdmandant); `QualityElementTypeHttpSliceTest.requiresManagerHidesForeignClientAndChecksPermissionBeforeBodyAndRequiresCsrf` (DELETE ohne CSRF); `RouteInventoryTest.managerRoutesAreRegisteredWithoutExposingAssignmentLog` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-LOESCHEN-DIALOG | T1 (Frontend), T4 | `DeleteEntityAction.test` (bestehend, Wiederverwendung); `QualityElementTypesSection.test.tsx` › `löscht nach gezielter Bestätigung, aktualisiert den Zähler und fokussiert die h1`; Rauchtest: „US-3.8 Qualitätsmerkmaltyp löschen“ | ✔ |
| S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `QualityElementTypesSection.test.tsx` › `löscht nach gezielter Bestätigung, aktualisiert den Zähler und fokussiert die h1`; Rauchtest: „US-3.8 Qualitätsmerkmaltyp löschen“ | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test` › `jeder Schluessel der deutschen Sprachdatei wird im Code verwendet` und `enthält die verbindlichen Texte zum Löschen eines Qualitätsmerkmaltyps`; `registry.test` › `covers profile detail scenarios with axe and exact quality-type error shape`; Rauchtest: Blockadedialog bei 320 px | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `QualityElementTypeHttpSliceTest.deletesTypeAfterAuthorizationAndReportsQualityElementConflict` (zweites Löschen 404); `QualityElementTypesSection.test.tsx` › `hält QUALITY_ELEMENT_TYPE_NOT_FOUND im Dialog und lädt beim Schließen neu` | ✔ |
| S-LOESCHEN-REFERENZ | T1, T2, T3, T1 (Frontend), T4 | `QualityElementTypeServiceTest.blockedDeletionNamesCategoryAndTypeSortedBeforeLimitWithTotal` (deutsch sortiert, 10 + total, Löschung vor Namensabfrage); `QualityElementTypeHttpSliceTest.deletesTypeAfterAuthorizationAndReportsQualityElementConflict` (409 `QUALITY_ELEMENT_TYPE_IN_USE`, `kind`, keine Id); `QualityElementRepositoryIT.concurrentSameCellCreatesExactlyOneQualityElement` (erweitert: RESTRICT, Labels, Fremdmandant, unbenutztes Löschen); `QualityElementTypesSection.test.tsx` › `zeigt die Qualitätsmerkmal-Blockade sortiert mit Anzahl und lässt Wiederholung zu`; Rauchtest: Blockade im US-3.8-Schritt | ✔ |
| AC1, AC2 | T1 (Frontend), T2, T4 | `QualityElementTypesSection.test.tsx` › `löscht nach gezielter Bestätigung, aktualisiert den Zähler und fokussiert die h1`; `QualityElementTypeHttpSliceTest.deletesTypeAfterAuthorizationAndReportsQualityElementConflict` (204, zweites DELETE 404, Typ anderen Profils bleibt); Rauchtest: „US-3.8 Qualitätsmerkmaltyp löschen“ | ✔ |
| AC3 | T1 (Frontend), T4 | `DeleteEntityAction.test` (bestehend); `QualityElementTypesSection.test.tsx` › `zeigt die Qualitätsmerkmal-Blockade sortiert mit Anzahl und lässt Wiederholung zu`; Rauchtest: „US-3.8 Qualitätsmerkmaltyp löschen“ | ✔ |
| AC4 | T1, T3 | `TransactionsTest` (bestehende SQLSTATE-Abbildung `23001`/`23503`); `QualityElementRepositoryIT.concurrentSameCellCreatesExactlyOneQualityElement` (erweitert, echtes `23001`) | ✔ |
| AC5 | T1 (Frontend) | `DeleteEntityAction.test` (bestehend); `QualityElementTypesSection.test.tsx` › `hält QUALITY_ELEMENT_TYPE_NOT_FOUND im Dialog und lädt beim Schließen neu` | ✔ |
| AC6 | T2 | `QualityElementTypeHttpSliceTest.deletesTypeAfterAuthorizationAndReportsQualityElementConflict` (Recht vor Profilauflösung und blockiertem Typ); `QualityElementTypeHttpSliceTest.requiresManagerHidesForeignClientAndChecksPermissionBeforeBodyAndRequiresCsrf` | ✔ |

## Annahmen und offene Fragen

- Entscheidung Auftraggeber (F-E3-6): blockieren, mit „Kategorie / Prüfmerkmaltyp“ der betroffenen Qualitätsmerkmale; der Manager entfernt zuerst die Haken.
- Annahme: Die Namen im Dialog sind Text ohne Link (ein Link würde den Dialog verlassen). Das Namensformat „Kategorie / Prüfmerkmaltyp“ bildet das Backend (Referenzname); `kind` = `QUALITY_ELEMENT` ist Arbeitsstand.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 (Muster US-2.28) |
| In Progress (**Beginn**) | 2026-12-09 11:16 | Ein Auftrag Backend und Frontend |
| Done (**Commit**) | 2026-12-09 (Zeit laut `git log`) | Backend-Unit 387/0, `QualityElementRepositoryIT` 3/3, Frontend 603, Teillauf 1/1; beide Gegenproben vom Orchestrator rot an der erwarteten Assertion |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | Entwickler 11:16 bis ca. 11:36, Orchestrator-Prüfung mit zwei Gegenproben bis ca. 11:46 |
| Zeilen der Story-Datei | 73 |
| Eigene AC | 6 |
| Standardkriterien (Kennungen unter „Gilt“) | 12 |
| Agentenübergaben | 1 (ein Auftrag Backend und Frontend); Gegenproben vom Entwickler nicht ausgeführt, vom Orchestrator nachgeholt |
| Im Browser gefundene Mängel | 0 echte Mängel (Teillauf: zwei Skript-Assertions angepasst); Volllauf steht aus (Größe klein: einmal je Welle) |
