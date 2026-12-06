# US-2.20: Prüfmerkmaltyp ändern (Name und Einheit)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Korrektur von Name und Einheit ohne Löschen und neu Zuordnen.
- **Abhängigkeiten:** US-2.19
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.21, US-2.23 (Konfliktstellen: Sprachdatei, Routen)

## Story

Als Manager möchte ich Name und Einheit eines Prüfmerkmaltyps ändern, damit ich Fehler berichtigen kann, ohne bestehende Zuordnungen zu verlieren.

## Scope

- IN: Aufgabe „Prüfmerkmaltyp ändern“ aus der Liste (Name und Einheit, ein Speichern); `version` wird gesendet und geprüft; keine neue Migration.
- OUT: Zuordnung/Gewichtung (2.23), Löschen (2.28).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-2.17 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`CHECK_ELEMENT_TYPE_ALREADY_EXISTS`, `NAME_TAKEN`), `S-NICHT-MEHR-VORHANDEN` (`CHECK_ELEMENT_TYPE_NOT_FOUND`, „Dieser Prüfmerkmaltyp existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Ändern:** Given ein Typ, When „Prüfmerkmaltyp ändern“ (zugänglicher Name nennt den Typ) betätigt, Name und/oder Einheit (vorbelegt) geändert und „Änderungen speichern“ gesendet werden, Then zeigt die Liste die neuen Werte an der Sortierposition, Fokus auf dem Eintrag, keine Erfolgsmeldung; „Abbrechen“ ändert nichts (Rückfrage bei geänderter Eingabe).
- **AC2 – Einheitsänderung wirkt (Altfehler nicht übernehmen):** Given ein Typ mit Einheit „Stück“, When sie auf „m²“ geändert wird, Then liefern Liste und ein erneuter Abruf nach Neuladen „m²“ und `version` ist erhöht; When die Einheit geleert wird, Then ist der Typ danach ohne Einheit („–“); eine Änderung nur der Einheit (Name unverändert) kollidiert nicht mit dem eigenen Namen. Einheitsregeln wie US-2.19 AC4 (`UNIT_TOO_LONG`).
- **AC3 – Name ohne Selbstkollision:** Given Namensregeln wie US-2.17 AC7, When nur die Schreibweise („büro“ zu „Büro“) geändert wird, Then gelingt es; When auf den Namen eines anderen Typs des Mandanten, Then 409 mit `NAME_TAKEN` am Feld.
- **AC4 – Veraltete Version:** Given zwischenzeitliche Änderung, When mit alter `version` gesendet wird, Then 409 `VERSION_CONFLICT` und „Zwischenzeitlich geändert, bitte neu laden.“ wie US-2.18 AC3; nichts wird überschrieben.
- **AC5 – Adresse:** Given der Name ändert sich, When der Typ unter eigener Adresse offen ist, Then folgt die Oberfläche der neuen Adresse (Fokus auf `h1`); die alte Adresse ergibt `CHECK_ELEMENT_TYPE_NOT_FOUND`.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF, S-SITZUNGSABLAUF | `CheckElementTypeApiIT.updateRequiresManagerCsrfAndSession`; Rauchtest | |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | `CheckElementTypeEditDialog.test › eine Anfrage, Banner bei 503, Fokus nach Fehler`; Rauchtest | |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | `CheckElementTypeEditDialog.test › Fokus auf Eintrag, axe`; `i18n.test`; Rauchtest: Tastatur | |
| S-DOPPELTER-NAME | `CheckElementTypeServiceTest.renameConflictsOnlyWithOtherType`; `CheckElementTypeEditDialog.test › Duplikatfehler` | |
| S-NICHT-MEHR-VORHANDEN | `CheckElementTypeApiIT.updateMissingTypeReturns404`; `CheckElementTypeEditDialog.test › Dialog bleibt offen mit Meldung` | |
| AC1, AC3 | `CheckElementTypeServiceTest.updatesNameAndUnit`; `CheckElementTypeEditDialog.test › Ändern, Abbrechen, Rückfrage` | |
| AC2 | `CheckElementTypeApiIT.unitChangeIsPersistedAndReturnedAfterReload` (ändern, leeren, neu lesen); Rauchtest: Einheit ändern, Seite neu laden | |
| AC4, AC5 | `CheckElementTypeServiceTest.staleVersionIsRejected`; `CheckElementTypePage.test › Versionskonflikt, neue Adresse` | |

## Annahmen und offene Fragen

- Altsystem: Ein leerer `updateEinheit` blieb wirkungslos; das Verhalten wird bewusst nicht übernommen, AC2 ist der Gegentest.
- Annahme: Speichern ohne Änderung ist kein Fehler und schreibt nichts.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit / Zeilen / Eigene AC / Standardkriterien | – |
| Agentenübergaben / im Browser gefundene Mängel | – |
