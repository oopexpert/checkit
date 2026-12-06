# US-2.27: Kategorie löschen (blockiert durch Prüfobjekte, Zuordnungen werden mitgelöscht)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Kategorien müssen sich aufräumen lassen; Prüfobjekte schützen vor Datenverlust.
- **Abhängigkeiten:** US-2.25 (Muster Blockade), US-2.26
- **Größe:** klein (Backend und Frontend in einem Auftrag)
- **Parallelisierbar mit:** US-2.28 (Konfliktstellen: Sprachdatei, Rauchtest-Skript)

## Story

Als Manager eines Mandanten möchte ich eine Kategorie löschen, sobald sie keine Prüfobjekte mehr hat, und sonst erfahren, welche Prüfobjekte sie noch verwenden, damit ich aufräumen kann, ohne Prüfobjekte zu verlieren.

## Scope

- IN: Aktion „Kategorie löschen“ in der Detailansicht; Bestätigung; Mitlöschen der Zuordnungen in einer Transaktion; Blockade `CATEGORY_IN_USE` nach dem Muster von US-2.25.
- OUT: Verschieben von Prüfobjekten in eine andere Kategorie (nicht vorgesehen); Prüfobjekte mitlöschen; Sammellöschen.

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`CATEGORY_NOT_FOUND`: „Diese Kategorie existiert nicht mehr.“), `S-LOESCHEN-REFERENZ` (Code `CATEGORY_IN_USE`, Blockade-Dialog und Antwortform wie US-2.25 AC5 bis AC10, Art der Nennung: Prüfobjekte). Dialogverhalten wie US-2.25 AC3.

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given die Detailansicht von „Sanitär“ mit 2 zugeordneten Prüfmerkmaltypen, When „Kategorie löschen“ betätigt wird (abgesetzt von Umbenennen), Then erscheint „Kategorie ‚Sanitär‘ löschen?“ mit „Die Kategorie und die Zuordnung ihrer 2 Prüfmerkmaltypen werden endgültig entfernt. Die Prüfmerkmaltypen selbst bleiben erhalten. Das lässt sich nicht rückgängig machen.“ (ohne Zuordnungen ohne den mittleren Satz), Aktionen „Kategorie löschen“ und „Abbrechen“.
- **AC2 – Löschen:** Given keine Prüfobjekte in der Kategorie, When bestätigt wird, Then entsteht genau eine Anfrage, Kategorie und ihre Zuordnungen sind gelöscht, die Oberfläche wechselt zur Liste „Kategorien (n)“ ohne den Eintrag, Fokus auf deren `h1`, keine Erfolgsmeldung; die Typen bestehen in „Prüfmerkmaltypen“ weiter; der Name ist wieder vergebbar.
- **AC3 – Blockade:** Given die Prüfobjekte „WC“ und „Waschbecken“ gehören zur Kategorie, When bestätigt wird, Then 409 `CATEGORY_IN_USE` mit den Namen der Prüfobjekte (höchstens 10, `total`); nichts wird verändert, auch die Zuordnungen bleiben; der Dialog bleibt offen mit „Die Kategorie kann nicht gelöscht werden, weil ihr noch Prüfobjekte zugeordnet sind. Betroffene Prüfobjekte (2):“, der Namensliste und „Löschen Sie zuerst diese Prüfobjekte.“; Fokus auf der Hauptaktion; nach Auflösung gelingt die Wiederholung.
- **AC4 – Zuordnungen blockieren nie:** Given die Kategorie hat Zuordnungen, aber kein Prüfobjekt, Then ist sie löschbar (Prüfmerkmale setzen Prüfobjekte voraus); Kategorie und Zuordnungen verschwinden in einer Transaktion, bei Fehler bleibt alles bestehen.
- **AC5 – Wettlauf:** Given ein Prüfobjekt entsteht zwischen Prüfung und Löschen, Then liefert die Datenbank-Sperre (`23503`) dieselbe Antwort `CATEGORY_IN_USE`; kein halbes Ergebnis.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF | `CategoryApiIT.deletionRequiresManageRightAndCsrfAndHidesForeignClient` | |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | `CategoryPage.test.tsx › Doppelklick genau eine Anfrage`, `› sichere Meldung, Fokus auf Hauptaktion`; Rauchtest: „Kategorie löschen: Doppelklick, Fokus nach Blockade“ | |
| S-I18N, S-A11Y, S-FOKUS-SEITENWECHSEL, S-SITZUNGSABLAUF | `i18n.test.ts`; `CategoryPage.test.tsx › Dialog besteht axe`, `› Rückkehr fokussiert h1`; `AuthProvider.test.tsx` | |
| S-NICHT-MEHR-VORHANDEN | `CategoryApiIT.deletionOfMissingCategoryReturns404`; `CategoryPage.test.tsx › 404 im offenen Dialog` | |
| S-LOESCHEN-REFERENZ | `CategoryApiIT.deletionBlockedByUnitsUnderTestNamesThemAndChangesNothing`; `CategoryPage.test.tsx › hält den Dialog bei CATEGORY_IN_USE offen und nennt Prüfobjekte`; Rauchtest: „Kategorie löschen: blockiert“ | |
| AC1, AC2 | `CategoryPage.test.tsx › Dialog nennt Kategorie und Anzahl der Zuordnungen`; Rauchtest: „Kategorie löschen“ | |
| AC3 | wie S-LOESCHEN-REFERENZ; `CategoryPage.test.tsx › erlaubt Wiederholung nach aufgelöster Blockade` | |
| AC4, AC5 | `CategoryServiceTest.deletesAssignmentsWithCategoryInOneTransaction`; `CategoryRepositoryIT.restrictViolationMapsToInUse` | |

## Annahmen und offene Fragen

- Annahme: Da Kategorien unveränderlich an Prüfobjekten hängen (US-2.21), ist der Hinweis „Löschen Sie zuerst diese Prüfobjekte“ der einzige Weg; Neuanlegen unter anderer Kategorie ist Sache des Managers.
- Frage Auftraggeber: Reicht das, oder wird später „Prüfobjekt verschieben“ gewünscht (eigene Story, würde Prüfmerkmale ungültig machen)?

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt und Design Abschnitt 2.3 (Muster US-2.25) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
