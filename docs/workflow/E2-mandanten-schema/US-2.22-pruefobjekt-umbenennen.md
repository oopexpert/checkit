# US-2.22: Prüfobjekt umbenennen

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Namen korrigieren, ohne Prüfmerkmale und Kategorie zu verlieren.
- **Abhängigkeiten:** US-2.21
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.24 (Konfliktstellen: Sprachdatei, Routen)

## Story

Als Manager möchte ich ein Prüfobjekt umbenennen, damit ich Namen berichtigen kann, ohne es neu anzulegen; die Kategorie bleibt.

## Scope

- IN: Aufgabe „Prüfobjekt umbenennen“ aus der Liste (nur Name, ein Speichern); `version` wird gesendet und geprüft; keine neue Migration.
- OUT: Kategoriewechsel (nie, Annahme A5), Prüfmerkmale (2.24), Löschen (2.26).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-2.17 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`UNIT_UNDER_TEST_ALREADY_EXISTS`, `NAME_TAKEN`), `S-NICHT-MEHR-VORHANDEN` (`UNIT_UNDER_TEST_NOT_FOUND`, „Dieses Prüfobjekt existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Umbenennen:** Given ein Prüfobjekt, When „Prüfobjekt umbenennen“ (zugänglicher Name nennt es) betätigt, „Name“ (vorbelegt) geändert und „Umbenennen“ gesendet wird, Then steht der neue Name an seiner Sortierposition, Fokus auf dem Eintrag, keine Erfolgsmeldung; „Abbrechen“ ändert nichts (Rückfrage bei geänderter Eingabe).
- **AC2 – Kategorie bleibt:** Given die Aufgabe, Then zeigt sie die Kategorie nur lesbar mit Hinweis „Die Kategorie lässt sich nicht ändern. Zum Wechseln Prüfobjekt löschen und neu anlegen.“; nach dem Umbenennen ist die Kategorie in Liste und Antwort unverändert (Prüfmerkmale: Test mit 2.24).
- **AC3 – Name ohne Selbstkollision:** Given Namensregeln wie US-2.17 AC7, When nur die Schreibweise geändert wird, Then gelingt es; When auf den Namen eines anderen Prüfobjekts des Mandanten (auch einer anderen Kategorie), Then 409 mit `NAME_TAKEN` am Feld.
- **AC4 – Veraltete Version:** Given zwischenzeitliche Änderung, When mit alter `version` gesendet wird, Then 409 `VERSION_CONFLICT` und „Zwischenzeitlich geändert, bitte neu laden.“ wie US-2.18 AC3.
- **AC5 – Adresse:** Given der Name ändert sich, When das Prüfobjekt unter eigener Adresse offen ist, Then folgt die Oberfläche der neuen Adresse (Fokus auf `h1`); die alte ergibt `UNIT_UNDER_TEST_NOT_FOUND`.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF, S-SITZUNGSABLAUF | `UnitUnderTestApiIT.renameRequiresManagerCsrfAndSession`; Rauchtest | |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | `UnitUnderTestRenameDialog.test › eine Anfrage, Banner bei 503, Fokus nach Fehler`; Rauchtest | |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | `UnitUnderTestRenameDialog.test › Fokus auf Eintrag, axe`; `i18n.test`; Rauchtest: Tastatur | |
| S-DOPPELTER-NAME | `UnitUnderTestServiceTest.renameConflictsOnlyWithOtherUnit`; `UnitUnderTestRenameDialog.test › Duplikatfehler` | |
| S-NICHT-MEHR-VORHANDEN | `UnitUnderTestApiIT.renameMissingUnitReturns404`; `UnitUnderTestRenameDialog.test › Dialog bleibt offen mit Meldung` | |
| AC1, AC3 | `UnitUnderTestServiceTest.renamesAndNormalizes`; `UnitUnderTestRenameDialog.test › Umbenennen, Abbrechen, Rückfrage` | |
| AC2 | `UnitUnderTestApiIT.renameKeepsCategory`; `UnitUnderTestRenameDialog.test › Kategorie nur lesbar mit Hinweis` | |
| AC4, AC5 | `UnitUnderTestServiceTest.staleVersionIsRejected`; `UnitUnderTestPage.test › Versionskonflikt, neue Adresse` | |

## Annahmen und offene Fragen

- Annahme: Speichern ohne Änderung ist kein Fehler und schreibt nichts. Der Hinweistext in AC2 nennt „löschen“ erst wirksam ab 2.26; bis dahin nur als Information.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit / Zeilen / Eigene AC / Standardkriterien | – |
| Agentenübergaben / im Browser gefundene Mängel | – |
