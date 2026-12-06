# US-2.19: Prüfmerkmaltypen anlegen und auflisten

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – Prüfmerkmaltypen (z. B. „Fenster“ in Stück) sind Voraussetzung für Zuordnung und Gewichtung (2.23).
- **Abhängigkeiten:** US-2.17 (Muster), Migration `V7__check_element_type`
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.16, US-2.18 (Konfliktstellen: Sprachdatei, Routen, Mandantennavigation)

## Story

Als Manager möchte ich Prüfmerkmaltypen mit optionaler Einheit anlegen und auflisten, damit ich festlegen kann, was an Prüfobjekten gemessen oder gezählt wird.

## Scope

- IN: Bereich „Prüfmerkmaltypen“ im Mandantenkontext (nur Manager), Liste (Name, Einheit), Anlegen (Name, Einheit optional), Namenseindeutigkeit je Mandant ohne Beachtung der Groß-/Kleinschreibung.
- OUT: Ändern (2.20), Zuordnung zu Kategorien (2.23), Löschen (2.28). Aufbau und Regeln wie US-2.17 (Rechte, Zustände, Fokus, Struktur).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-2.17 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`CHECK_ELEMENT_TYPE_ALREADY_EXISTS`, `NAME_TAKEN`)

## Eigene Akzeptanzkriterien

- **AC1 – Liste:** Given Typen, When „Prüfmerkmaltypen“ geöffnet wird, Then Tabelle mit „Name“ und „Einheit“, deutsch sortiert ohne Beachtung der Groß-/Kleinschreibung, „2 Prüfmerkmaltypen“ („1 Prüfmerkmaltyp“) daneben, Überschrift nicht wiederholt; Zustände laden/leer/Fehler wie US-2.17 AC4; ohne Einheit zeigt die Zelle „–“ mit zugänglichem Text „ohne Einheit“.
- **AC2 – Anlegen:** Given „Prüfmerkmaltyp anlegen“ (fester Platz über der Liste), When Name und optional Einheit („Optional, zum Beispiel Stück, höchstens 20 Zeichen“, vor dem Fehler) gesendet werden, Then Rückkehr zur Liste, Eintrag „Neu angelegt“ markiert, Fokus darauf, keine Erfolgsmeldung; Abbrechen mit Rückfrage bei Eingabe wie US-2.17 AC9.
- **AC3 – Namensregeln:** Given Namensregeln wie US-2.17 AC7 (`NAME_REQUIRED`, `NAME_TOO_LONG`, `NAME_INVALID`), When verletzt, Then Meldung am Feld, Eingabe bleibt, Fokus im Feld. Namensraum ist eigen: „Büro“ als Typ ist neben Kategorie „Büro“ zulässig.
- **AC4 – Einheit:** Given eine Einheit, When sie leer oder nur Leerzeichen ist, Then wird der Typ ohne Einheit gespeichert; When sie getrimmt länger als 20 Zeichen ist, Then 422 `UNIT_TOO_LONG` (max 20), am Feld „Die Einheit darf höchstens 20 Zeichen lang sein“, Fokus im Feld, nichts angelegt. Die Einheit hat keine Eindeutigkeit.
- **AC5 – Persistenz:** Given `V7__check_element_type`, When Constraints (`UNIQUE (check_schema_id, name_key)`, Einheit 1 bis 20 oder `NULL`) einzeln provoziert werden, Then Fachfehler statt 500; Antwort enthält Name, Einheit, `version`, keine `id`.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF, S-SITZUNGSABLAUF | `CheckElementTypeApiIT.createRequiresManagerCsrfAndSession`; Rauchtest: Prüfer ohne Punkt | |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | `CheckElementTypeCreateForm.test › eine Anfrage, Banner bei 503, Fokus nach Fehler`; Rauchtest | |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | `CheckElementTypeListPage.test › Fokus auf h1, axe`; `i18n.test`; Rauchtest: Tastatur, 320 px | |
| S-DOPPELTER-NAME | `CheckElementTypeServiceTest.translatesDuplicateToConflictFieldError`; `CheckElementTypeCreateForm.test › Duplikatfehler am Feld` | |
| AC1, AC2 | `CheckElementTypeListPage.test › Tabelle, Zählung, Markierung`; Rauchtest: Anlegen | |
| AC3, AC4 | `CheckElementTypeServiceTest.validatesNameAndUnit`; `CheckElementTypeCreateForm.test › Meldung je Code` | |
| AC5 | `CheckElementTypeRepositoryIT.constraintsMapToDomainErrors`; `MigrationRulesTest` | |

## Annahmen und offene Fragen

- Annahme: Einheit ist Freitext; geprüft wird nur die Länge (design kennt keinen Code für Zeichenregeln). Frage `@architect`: Reicht das, oder soll `UNIT_INVALID` ergänzt werden?

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit / Zeilen / Eigene AC / Standardkriterien | – |
| Agentenübergaben / im Browser gefundene Mängel | – |
