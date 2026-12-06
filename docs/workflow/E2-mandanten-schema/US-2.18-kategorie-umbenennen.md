# US-2.18: Kategorie umbenennen

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Tippfehler und Umbenennungen ohne Löschen und Neuanlegen (Altsystem kannte das nicht, Annahme A6).
- **Abhängigkeiten:** US-2.17
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.16, US-2.19 (Konfliktstellen: Sprachdatei, Routen)

## Story

Als Manager möchte ich eine Kategorie umbenennen, damit ich Namen korrigieren kann, ohne ihre Zuordnungen und Prüfobjekte zu verlieren.

## Scope

- IN: Aufgabe „Kategorie umbenennen“ aus der Liste (Name, ein Speichern); `version` wird gesendet und geprüft; keine neue Migration.
- OUT: Weitere Felder, Zuordnungen (2.23), Löschen (2.27).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-2.17 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`CATEGORY_ALREADY_EXISTS`, `NAME_TAKEN`), `S-NICHT-MEHR-VORHANDEN` (`CATEGORY_NOT_FOUND`, „Diese Kategorie existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Umbenennen:** Given eine Kategorie „Büro“, When „Kategorie umbenennen“ (zugänglicher Name nennt die Kategorie) betätigt, das Feld „Name“ (vorbelegt) geändert und „Umbenennen“ gesendet wird, Then steht der neue Name an seiner Sortierposition, Fokus auf dem Eintrag, ohne Erfolgsmeldung; „Abbrechen“ ändert nichts, bei geänderter Eingabe mit Rückfrage „Eingaben verwerfen?“.
- **AC2 – Namensregeln ohne Selbstkollision:** Given Namensregeln wie US-2.17 AC7, When auf „BÜRO“ (nur Schreibweise) umbenannt wird, Then gelingt es; When auf den Namen einer anderen Kategorie des Mandanten, Then 409 mit `NAME_TAKEN` am Feld, Eingabe bleibt.
- **AC3 – Veraltete Version:** Given die Kategorie wurde zwischenzeitlich geändert, When mit alter `version` gesendet wird, Then 409 `VERSION_CONFLICT`, Meldung „Zwischenzeitlich geändert, bitte neu laden.“ nahe der Aktion, Eingabe bleibt, nichts überschrieben; „Neu laden“ übernimmt den aktuellen Stand.
- **AC4 – Adresse:** Given der Name ändert sich, When die Kategorie unter eigener Adresse offen ist, Then führt die Oberfläche zur neuen Adresse (Fokus auf `h1`); die alte Adresse ergibt `CATEGORY_NOT_FOUND`.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF, S-SITZUNGSABLAUF | `CategoryApiIT.renameRequiresManagerCsrfAndSession`; Rauchtest: Prüfer ohne Aktion | |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | `CategoryRenameDialog.test › eine Anfrage, Banner bei 503, Fokus nach Fehler`; Rauchtest: Doppelklick | |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | `CategoryRenameDialog.test › Fokus auf Eintrag, axe`; `i18n.test`; Rauchtest: Tastatur | |
| S-DOPPELTER-NAME | `CategoryServiceTest.renameConflictsOnlyWithOtherCategory`; `CategoryRenameDialog.test › Duplikatfehler am Feld` | |
| S-NICHT-MEHR-VORHANDEN | `CategoryApiIT.renameMissingCategoryReturns404`; `CategoryRenameDialog.test › Dialog bleibt offen mit Meldung`; Rauchtest: zwei Kontexte | |
| AC1, AC2 | `CategoryServiceTest.renamesAndNormalizes`; `CategoryRenameDialog.test › Umbenennen, Abbrechen, Rückfrage` | |
| AC3 | `CategoryServiceTest.staleVersionIsRejected`; `CategoryRenameDialog.test › zeigt Versionskonflikt` | |
| AC4 | `CategoryApiIT.oldAddressAfterRenameIsNotFound`; `CategoryPage.test › folgt der neuen Adresse` | |

## Annahmen und offene Fragen

- Annahme: Unveränderter Name ist kein Fehler und schreibt nichts. Das Muster `VERSION_CONFLICT` (AC3) gehört in den Katalog, sobald 2.11 und dieser Test vorliegen (Kennung für zwei Stories).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit / Zeilen / Eigene AC / Standardkriterien | – |
| Agentenübergaben / im Browser gefundene Mängel | – |
