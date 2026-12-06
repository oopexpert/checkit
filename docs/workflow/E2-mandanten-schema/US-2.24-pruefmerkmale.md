# US-2.24: Prüfmerkmale eines Prüfobjekts anlegen, Maximalwert ändern, entfernen

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – das Prüfmerkmal (Prüfobjekt × Typ) ist der Gegenstand der späteren Bewertung.
- **Abhängigkeiten:** US-2.21 (Prüfobjekte), US-2.23 (Zuordnung); Migration `V10__check_element`
- **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Parallelisierbar mit:** US-2.22 (Konfliktstellen: Sprachdatei, Routen)

## Story

Als Manager eines Mandanten möchte ich einem Prüfobjekt Prüfmerkmale aus den Typen seiner Kategorie geben, optional mit Maximalwert, und sie ändern oder entfernen, damit festliegt, was am Prüfobjekt geprüft wird.

## Scope

- IN: Abschnitt „Prüfmerkmale (n)“ in der Detailansicht des Prüfobjekts: Liste, Anlegen, Maximalwert ändern oder leeren, Entfernen mit Bestätigung.
- OUT: Zuordnung entfernen (US-2.25); Prüfobjekt löschen mit Kaskade (US-2.26); Bedeutung des Maximalwerts in Bewertungen (E4); Kategoriewechsel des Prüfobjekts (nicht vorgesehen).

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`UNIT_UNDER_TEST_NOT_FOUND`, `CHECK_ELEMENT_NOT_FOUND`: „Dieses Prüfmerkmal existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Liste:** Given ein Prüfobjekt, When der Manager es öffnet, Then zeigt „Prüfmerkmale (3)“ die Einträge alphabetisch als „Sauberkeit (Stück) – Maximalwert 12“ bzw. „… – ohne Maximalwert“; ohne Einträge: „Dieses Prüfobjekt hat noch kein Prüfmerkmal.“; hat die Kategorie keine zugeordneten Typen, weist der Hinweis mit Link auf deren Zuordnung (Ortswechsel, Fokus auf `h1`).
- **AC2 – Anlegen:** Given das Formular „Prüfmerkmal anlegen“ mit „Prüfmerkmaltyp“ (Auswahl „Name (Einheit)“, nur Typen der Kategorie des Prüfobjekts, die es noch nicht hat) und „Maximalwert (optional)“ (Hilfetext: „Ganze Zahl ab 1, zum Beispiel die Anzahl der Fenster im Raum. Leer lassen, wenn es keinen Höchstwert gibt.“), When „Prüfmerkmal anlegen“ betätigt wird, Then erscheint der Eintrag mit „Neu angelegt“ bis zur nächsten Aktion, das Formular ist leer, der Fokus liegt im Feld „Prüfmerkmaltyp“, keine Erfolgsmeldung; ohne Maximalwert ist der Eintrag gültig.
- **AC3 – Maximalwert prüfen:** Given 0, −3, 2,5, Text oder mehr als 1.000.000, Then Feldfehler „Der Maximalwert muss eine ganze Zahl von 1 bis 1.000.000 sein.“ (`MAX_VALUE_OUT_OF_RANGE`), Fokus auf dem Feld, Eingabe bleibt; ohne Typ: „Wählen Sie einen Prüfmerkmaltyp.“
- **AC4 – Bereits vorhanden:** Given das Prüfobjekt hat den Typ schon (zweites Fenster), Then 409 `CHECK_ELEMENT_ALREADY_EXISTS`, Meldung am Feld „‚WC‘ hat das Prüfmerkmal ‚Sauberkeit‘ bereits.“, Bestand unverändert.
- **AC5 – Typ passt nicht:** Given der Typ ist der Kategorie des Prüfobjekts nicht (mehr) zugeordnet oder fremd, Then 422 `CHECK_ELEMENT_TYPE_UNKNOWN`, Feldmeldung „Dieser Prüfmerkmaltyp gehört nicht mehr zur Kategorie ‚Sanitär‘.“, Auswahl neu geladen; kein Prüfmerkmal entsteht.
- **AC6 – Maximalwert ändern:** Given ein Prüfmerkmal, When „Maximalwert von ‚Sauberkeit‘ ändern“ betätigt wird, Then Zahlenfeld mit „Maximalwert speichern“/„Abbrechen“ (Escape bricht ab); Speichern mit leerem Feld setzt „ohne Maximalwert“; danach Fokus auf dem Auslöser; Prüfung wie AC3; veraltete Version: 409 `VERSION_CONFLICT`, „Zwischenzeitlich geändert, bitte neu laden.“
- **AC7 – Entfernen:** Given „Prüfmerkmal ‚Sauberkeit‘ entfernen“, When betätigt, Then Bestätigung nach US-1.6 (AC1/AC2): „Prüfmerkmal ‚Sauberkeit‘ von ‚WC‘ entfernen?“, Text „Das Prüfmerkmal und sein Maximalwert werden endgültig entfernt. Der Prüfmerkmaltyp bleibt der Kategorie zugeordnet.“, Aktionen „Prüfmerkmal entfernen“/„Abbrechen“, Fokus zuerst „Abbrechen“; nach Bestätigung fehlt der Eintrag, Zähler aktuell, Fokus auf der Abschnittsüberschrift, keine Erfolgsmeldung; es gibt keine Blockade.
- **AC8 – Absicherung in der Datenbank:** Given `V10`, Then Eindeutigkeit (Prüfobjekt, Zuordnung), Bereich 1 bis 1.000.000 und Passung zur Kategorie (zusammengesetzte Fremdschlüssel) sind je einzeln provoziert und auf Fachfehler abgebildet (`23505`/`23514`/`23503`).

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF | `CheckElementApiIT.requiresManageRightAndCsrfAndHidesForeignClient` (401/403/404, ohne CSRF 403) | |
| S-DOPPELKLICK, S-FOKUS-FEHLER, S-FEHLER-SERVER | `CheckElementsSection.test.tsx › Doppelklick, erstes Fehlerfeld, sichere Meldung`; Rauchtest: „Prüfmerkmal: Fehleingabe und Doppelklick“ | |
| S-I18N, S-A11Y, S-FOKUS-SEITENWECHSEL, S-SITZUNGSABLAUF | `i18n.test.ts`; `CheckElementsSection.test.tsx › besteht axe`, `› Link zur Zuordnung fokussiert h1`; `AuthProvider.test.tsx`; Rauchtest: 320 px | |
| S-NICHT-MEHR-VORHANDEN | `CheckElementApiIT.reportsMissingUnitAndCheckElement`; `CheckElementsSection.test.tsx › 404 mit Rückweg` | |
| AC1, AC2, AC3 | `CheckElementServiceTest.createsWithOptionalMaxValueAndValidatesRange`; `CheckElementsSection.test.tsx › zeigt Liste, legt an, validiert inline`; Rauchtest: „Prüfmerkmal anlegen“ | |
| AC4, AC5 | `CheckElementApiIT.conflictsAndRejectsTypeOutsideCategory` | |
| AC6 | `CheckElementServiceTest.changesAndClearsMaxValueWithVersion`; `CheckElementsSection.test.tsx › ändert, leert, bricht ab` | |
| AC7 | `CheckElementApiIT.removesCheckElementOnly`; `CheckElementsSection.test.tsx › bestätigt mit Fokus auf Abbrechen und fokussiert die Überschrift`; Rauchtest: „Prüfmerkmal entfernen“ | |
| AC8 | `CheckElementRepositoryIT.constraintsMapToDomainErrors`; `MigrationRulesTest` | |

## Annahmen und offene Fragen

- Ergänzung zur Vorgabe „Maximalwert ganzzahlig ≥ 1“: Obergrenze 1.000.000 laut Design (`CHECK`); nicht ganzzahlige Eingaben ergeben `MAX_VALUE_OUT_OF_RANGE` (Frage `@architect`, Design kennt keinen eigenen Code).
- Frage `@architect`: Code, wenn der Typ der Kategorie nicht zugeordnet ist (`CHECK_ELEMENT_TYPE_UNKNOWN` angenommen).
- Frage Auftraggeber: Der Maximalwert wird im Altsystem nur gespeichert; Hilfetext nennt nur das Beispiel, die Verwendung (Vorgabe für die Prüfung) klärt E4.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt, Design (V10) und Altsystem-Modell Abschnitt 3 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
