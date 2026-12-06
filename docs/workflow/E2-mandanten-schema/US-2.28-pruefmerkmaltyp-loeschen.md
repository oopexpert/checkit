# US-2.28: Prüfmerkmaltyp löschen (blockiert durch Zuordnungen)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Typen müssen sich aufräumen lassen; Zuordnungen schützen vor Datenverlust.
- **Abhängigkeiten:** US-2.25 (Muster Blockade)
- **Größe:** klein (Backend und Frontend in einem Auftrag)
- **Parallelisierbar mit:** US-2.27 (Konfliktstellen: Sprachdatei, Rauchtest-Skript)

## Story

Als Manager eines Mandanten möchte ich einen Prüfmerkmaltyp löschen, sobald keine Kategorie ihn mehr verwendet, und sonst erfahren, welche Kategorien ihn noch verwenden, damit ich gezielt aufräumen kann.

## Scope

- IN: Aktion „Prüfmerkmaltyp löschen“ in der Pflegeansicht des Typs (Ort wie „Umbenennen“, US-2.20, abgesetzt davon); Bestätigung; Blockade `CHECK_ELEMENT_TYPE_IN_USE` nach dem Muster von US-2.25.
- OUT: Zuordnungen automatisch entfernen (bewusst nicht: erst US-2.25 je Kategorie); Sammellöschen; Rückgängig.

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`CHECK_ELEMENT_TYPE_NOT_FOUND`: „Dieser Prüfmerkmaltyp existiert nicht mehr.“), `S-LOESCHEN-REFERENZ` (Code `CHECK_ELEMENT_TYPE_IN_USE`, Dialog und Antwortform wie US-2.25 AC5 bis AC10, Art der Nennung: Kategorien). Dialogverhalten wie US-2.25 AC3.

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given der Typ „Sauberkeit (Stück)“ ohne Zuordnung, When „Prüfmerkmaltyp löschen“ betätigt wird, Then erscheint „Prüfmerkmaltyp ‚Sauberkeit‘ löschen?“ mit „Der Prüfmerkmaltyp wird endgültig entfernt. Das lässt sich nicht rückgängig machen.“, Aktionen „Prüfmerkmaltyp löschen“ und „Abbrechen“.
- **AC2 – Löschen:** Given keine Zuordnung, When bestätigt wird, Then genau eine Anfrage, Wechsel zur Liste „Prüfmerkmaltypen (n)“ ohne den Eintrag, Fokus auf deren `h1`, keine Erfolgsmeldung; der Name ist wieder vergebbar.
- **AC3 – Blockade:** Given „Sanitär“ und „Küche“ haben den Typ zugeordnet, When bestätigt wird, Then 409 `CHECK_ELEMENT_TYPE_IN_USE` mit den Kategorienamen (höchstens 10, `total`); nichts wird verändert; der Dialog bleibt offen mit „Der Prüfmerkmaltyp kann nicht gelöscht werden, weil Kategorien ihn noch verwenden. Betroffene Kategorien (2):“, der Namensliste (alphabetisch) und „Entfernen Sie zuerst die Zuordnung in diesen Kategorien.“; Fokus auf der Hauptaktion; nach Auflösung gelingt die Wiederholung.
- **AC4 – Wettlauf:** Given eine Zuordnung entsteht zwischen Prüfung und Löschen, Then liefert die Datenbank-Sperre (`23503`) dieselbe Antwort `CHECK_ELEMENT_TYPE_IN_USE`.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF | `CheckElementTypeApiIT.deletionRequiresManageRightAndCsrfAndHidesForeignClient` | |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | `CheckElementTypePage.test.tsx › Doppelklick genau eine Anfrage`, `› sichere Meldung, Fokus auf Hauptaktion`; Rauchtest: „Prüfmerkmaltyp löschen: Doppelklick, Fokus nach Blockade“ | |
| S-I18N, S-A11Y, S-FOKUS-SEITENWECHSEL, S-SITZUNGSABLAUF | `i18n.test.ts`; `CheckElementTypePage.test.tsx › Dialog besteht axe`, `› Rückkehr fokussiert h1`; `AuthProvider.test.tsx` | |
| S-NICHT-MEHR-VORHANDEN | `CheckElementTypeApiIT.deletionOfMissingTypeReturns404`; `CheckElementTypePage.test.tsx › 404 im offenen Dialog` | |
| S-LOESCHEN-REFERENZ | `CheckElementTypeApiIT.deletionBlockedByAssignmentsNamesCategoriesAndChangesNothing`; `CheckElementTypePage.test.tsx › hält den Dialog bei CHECK_ELEMENT_TYPE_IN_USE offen und nennt Kategorien`; Rauchtest: „Prüfmerkmaltyp löschen: blockiert“ | |
| AC1, AC2 | `CheckElementTypePage.test.tsx › Dialog nennt den Typ, Rückkehr zur Liste`; Rauchtest: „Prüfmerkmaltyp löschen“ | |
| AC3 | wie S-LOESCHEN-REFERENZ; `CheckElementTypePage.test.tsx › erlaubt Wiederholung nach aufgelöster Blockade` | |
| AC4 | `CheckElementTypeRepositoryIT.restrictViolationMapsToInUse` | |

## Annahmen und offene Fragen

- Annahme: Ein Typ ohne Zuordnung hat keine Prüfmerkmale (diese setzen eine Zuordnung voraus); eine zweite Blockade ist nicht nötig.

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
