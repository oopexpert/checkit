# US-2.26: Prüfobjekt löschen (Fachkaskade auf seine Prüfmerkmale)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Aufräumen und Neuanlegen (Kategorie eines Prüfobjekts ist unveränderlich) braucht das Löschen.
- **Abhängigkeiten:** US-2.24
- **Größe:** klein (Backend und Frontend in einem Auftrag)
- **Parallelisierbar mit:** US-2.25 (Konfliktstellen: Sprachdatei, Rauchtest-Skript)

## Story

Als Manager eines Mandanten möchte ich ein nicht mehr benötigtes Prüfobjekt samt seinen Prüfmerkmalen löschen, damit die Prüfobjektliste aktuell bleibt.

## Scope

- IN: Aktion „Prüfobjekt löschen“ in der Detailansicht mit Bestätigung; Löschen der Prüfmerkmale des Objekts in derselben Transaktion.
- OUT: Blockade durch Bewertungen (E4); Kategorie ändern; Sammellöschen, Rückgängig. Kein Beleg für `S-LOESCHEN-REFERENZ` (keine Blockade, Design Abschnitt 5).

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`UNIT_UNDER_TEST_NOT_FOUND`: „Dieses Prüfobjekt existiert nicht mehr.“, Dialog bleibt offen). Dialogverhalten (fokussiert zuerst „Abbrechen“, Escape, Fokusrückgabe, kein generisches „Sind Sie sicher?“) wie US-2.25 AC3.

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given die Detailansicht von „WC“ mit 3 Prüfmerkmalen, When „Prüfobjekt löschen“ betätigt wird (abgesetzt von Umbenennen und den Prüfmerkmalen), Then erscheint „Prüfobjekt ‚WC‘ löschen?“ mit „Das Prüfobjekt und seine 3 Prüfmerkmale werden endgültig entfernt. Das lässt sich nicht rückgängig machen.“ (ohne Prüfmerkmale: ohne den Zusatz), Aktionen „Prüfobjekt löschen“ und „Abbrechen“.
- **AC2 – Löschen:** Given die Bestätigung, When „Prüfobjekt löschen“ betätigt wird, Then entsteht genau eine Anfrage, die Oberfläche wechselt zur Liste „Prüfobjekte (n)“ ohne den Eintrag, der Fokus liegt auf deren `h1`, und es erscheint keine Erfolgsmeldung.
- **AC3 – Kaskade vollständig und atomar:** Given Prüfmerkmale des Objekts, When es gelöscht wird, Then verschwinden sie mit; scheitert ein Teil, bleiben Objekt und alle Prüfmerkmale unverändert (eine Transaktion). Prüfmerkmale anderer Prüfobjekte, Typen, Zuordnungen und die Kategorie bleiben unverändert.
- **AC4 – Name wieder frei:** Given „WC“ wurde gelöscht, When ein Prüfobjekt „wc“ angelegt wird, Then gelingt das ohne Namenskonflikt, ohne alte Prüfmerkmale.
- **AC5 – Ablehnung ohne Rest:** Given Prüfer, Administrator oder Fremder, Then 403 bzw. 404 `CLIENT_NOT_FOUND`; es wird nichts gelöscht.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF | `UnitUnderTestApiIT.deletionRequiresManageRightAndCsrfAndHidesForeignClient` | |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | `UnitUnderTestPage.test.tsx › Doppelklick genau eine Anfrage`, `› Dialog bleibt bei 503 offen, Fokus auf Hauptaktion`; Rauchtest: „Prüfobjekt löschen: Doppelklick“ | |
| S-I18N, S-A11Y, S-FOKUS-SEITENWECHSEL, S-SITZUNGSABLAUF | `i18n.test.ts`; `UnitUnderTestPage.test.tsx › Dialog besteht axe`, `› kehrt zur Liste zurück und fokussiert die Überschrift`; `AuthProvider.test.tsx` | |
| S-NICHT-MEHR-VORHANDEN | `UnitUnderTestApiIT.deletionOfMissingUnitReturns404`; `UnitUnderTestPage.test.tsx › 404 im offenen Dialog` | |
| AC1, AC2 | `UnitUnderTestPage.test.tsx › Dialog nennt Prüfobjekt und Anzahl der Prüfmerkmale`; Rauchtest: „Prüfobjekt löschen“ | |
| AC3 | `UnitUnderTestServiceTest.deletesCheckElementsInOneTransactionAndRollsBackOnFailure`; `UnitUnderTestApiIT.deletionKeepsOtherObjects` | |
| AC4, AC5 | `UnitUnderTestApiIT.nameIsFreeAgainAfterDeletion`, `deletionRequiresManageRight…` | |

## Annahmen und offene Fragen

- Annahme: Die Anzahl im Dialog stammt vom Anzeigestand; gelöscht werden stets alle aktuellen Prüfmerkmale (kein Fehler bei Abweichung).
- Hinweis `@architect`: Ab E4 blockieren Bewertungen das Löschen eines Prüfobjekts; Fehlercode und Story dann neu.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt und Design Abschnitt 2.3 und 5 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
