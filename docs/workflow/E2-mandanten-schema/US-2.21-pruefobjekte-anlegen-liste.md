# US-2.21: Prüfobjekte anlegen und auflisten

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – Prüfobjekte (z. B. „Raum 1.04“) sind das, was später geprüft wird.
- **Abhängigkeiten:** US-2.17, Migration `V8__unit_under_test`
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.20, US-2.23 (Konfliktstellen: Sprachdatei, Routen, Mandantennavigation)

## Story

Als Manager möchte ich Prüfobjekte anlegen, jeweils genau einer Kategorie zugeordnet, und auflisten, damit ich festlege, was geprüft wird und welche Prüfmerkmale gelten.

## Scope

- IN: Bereich „Prüfobjekte“ im Mandantenkontext (nur Manager), Liste (Name, Kategorie), Anlegen (Name, Kategorie), Namenseindeutigkeit je Mandant (nicht je Kategorie), Kategorie nach dem Anlegen nicht änderbar.
- OUT: Umbenennen (2.22), Prüfmerkmale (2.24), Löschen (2.26), Kategoriewechsel (Weg: löschen und neu anlegen). Rechte, Zustände, Fokus, Struktur wie US-2.17.

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-2.17 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`UNIT_UNDER_TEST_ALREADY_EXISTS`, `NAME_TAKEN`)

## Eigene Akzeptanzkriterien

- **AC1 – Liste:** Given Prüfobjekte, When „Prüfobjekte“ geöffnet wird, Then Tabelle mit „Name“ und „Kategorie“ (Kategoriename, nie eine ID), deutsch sortiert nach Name ohne Beachtung der Groß-/Kleinschreibung, „4 Prüfobjekte“ („1 Prüfobjekt“) daneben, Überschrift nicht wiederholt; Zustände wie US-2.17 AC4.
- **AC2 – Anlegen mit Kategorie:** Given Kategorien, When „Prüfobjekt anlegen“ (fester Platz über der Liste) betätigt, Name eingegeben und die Kategorie über ihren Namen gewählt wird (lesbare Auswahl, filterbar und per Tastatur bedienbar, ohne Vorbelegung), Then Rückkehr zur Liste, Eintrag „Neu angelegt“ markiert, Fokus darauf, keine Erfolgsmeldung; Abbrechen mit Rückfrage wie US-2.17 AC9.
- **AC3 – Keine Kategorie vorhanden:** Given der Mandant hat keine Kategorie, When das Formular geöffnet wird, Then ist nur die Kategorie-Auswahl nicht nutzbar, mit Hinweis „Legen Sie zuerst eine Kategorie an.“ und Link zu „Kategorien“; andere Felder bleiben bedienbar.
- **AC4 – Kategorie Pflicht und gültig:** Given keine oder eine nicht (mehr) vorhandene Kategorie, When gesendet wird, Then 422 `CATEGORY_REQUIRED` bzw. `CATEGORY_UNKNOWN`, am Feld „Kategorie auswählen“ bzw. „Diese Kategorie gibt es nicht mehr. Wählen Sie eine andere.“, Name bleibt, Fokus im Feld; eine Kategorie eines anderen Mandanten gilt als unbekannt.
- **AC5 – Name:** Given Namensregeln wie US-2.17 AC7, When verletzt, Then Meldung am Feld; Eindeutigkeit gilt mandantenweit: gleicher Name in einer anderen Kategorie ergibt `NAME_TAKEN`; Namensraum ist eigen (neben Kategorie „Büro“ ist Prüfobjekt „Büro“ zulässig).
- **AC6 – Kategorie unveränderlich:** Given ein Prüfobjekt, When die Schnittstelle zum Ändern mit einer Kategorie aufgerufen wird, Then wird diese abgelehnt und die Kategorie bleibt; die Oberfläche bietet keinen Weg, sie zu ändern.
- **AC7 – Persistenz:** Given `V8__unit_under_test`, When Constraints (`UNIQUE (check_schema_id, name_key)`, zusammengesetzter Schlüssel Kategorie/Schema) einzeln provoziert werden, Then Fachfehler statt 500; Antwort: Name, Kategoriename, `version`, keine `id`.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF, S-SITZUNGSABLAUF | `UnitUnderTestApiIT.createRequiresManagerCsrfAndSession`; Rauchtest | |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | `UnitUnderTestCreateForm.test › eine Anfrage, Banner bei 503, Fokus nach Fehler`; Rauchtest | |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | `UnitUnderTestListPage.test › Fokus auf h1, axe`; `i18n.test`; Rauchtest: Tastatur, 320 px | |
| S-DOPPELTER-NAME | `UnitUnderTestServiceTest.nameIsUniquePerSchemaAcrossCategories`; `UnitUnderTestCreateForm.test › Duplikatfehler` | |
| AC1, AC2 | `UnitUnderTestListPage.test › Tabelle, Zählung, Markierung`; `UnitUnderTestCreateForm.test › Auswahl nach Namen, ohne ID`; Rauchtest: Anlegen | |
| AC3, AC4 | `UnitUnderTestCreateForm.test › Hinweis ohne Kategorie, Meldung je Code`; `UnitUnderTestServiceTest.rejectsMissingOrForeignCategory` | |
| AC5, AC6, AC7 | `UnitUnderTestServiceTest.validatesName`; `UnitUnderTestApiIT.categoryCannotBeChanged`; `UnitUnderTestRepositoryIT.constraintsMapToDomainErrors`, `MigrationRulesTest` | |

## Annahmen und offene Fragen

- Annahme: Die Kategorie-Auswahl ist eine filterbare Namensauswahl (Anzahl unbegrenzt); die Bauform legt der Architekt fest.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit / Zeilen / Eigene AC / Standardkriterien | – |
| Agentenübergaben / im Browser gefundene Mängel | – |
