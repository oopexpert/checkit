# US-2.11: Mandant umbenennen

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Schreibfehler und Umfirmierungen sollen ohne Neuanlage korrigierbar sein.
- **Abhängigkeiten:** US-2.9
- **Größe:** klein (Backend und Frontend gemeinsam)
- **Parallelisierbar mit:** US-2.12 (Konfliktstellen: Sprachdatei `clients.*`, Routen, `ClientController`)

## Story

Als Administrator möchte ich einen Mandanten umbenennen, damit der Name stimmt, ohne dass Zuordnungen und Inhalte verloren gehen.

## Scope

- IN: Aktion „Umbenennen“ je Mandant in der Liste (Feld „Name“, vorbelegt), Prüfung mit Versionsstand, keine Migration.
- OUT: Löschen (US-2.29), Detailseite (US-2.14), Änderung anderer Eigenschaften (es gibt keine).

## Gilt

`S-AUTH` (nur Administrator, 403 vor Objektsuche), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-DOPPELTER-NAME` (`CLIENT_ALREADY_EXISTS`, Feld `NAME_TAKEN`; Namensregeln und Texte wie US-2.9 AC6), `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` („Dieser Mandant existiert nicht mehr.“, `CLIENT_NOT_FOUND`, Link zur Mandantenliste)

## Eigene Akzeptanzkriterien

- **AC1 – Aufruf:** Given die Mandantenliste, When „Umbenennen“ betätigt wird, Then erscheint eine Aufgabe mit „Name“ (vorbelegt), Hauptaktion „Umbenennen“, Nebenaktion „Abbrechen“; die Aktion trägt den Zugriffsnamen „Mandant ‚Acme‘ umbenennen“.
- **AC2 – Erfolg:** Given ein gültiger neuer Name, When „Umbenennen“ betätigt wird, Then kehrt der Administrator zur Liste zurück, der Eintrag steht unter dem neuen Namen an seiner alphabetischen Position mit Textzusatz „Umbenannt“ (vorübergehend, nicht nur farblich), Fokus auf dem Eintrag, keine Erfolgsmeldung, Zählung unverändert; Änderer und Zeitpunkt sind vermerkt.
- **AC3 – Schreibweise und Namensgleichheit:** Given „acme“, When es zu „ACME“ umbenannt wird, Then gelingt es (der Mandant kollidiert nicht mit sich selbst); When der neue Name einem **anderen** Mandanten gleicht, Then Feldfehler wie S-DOPPELTER-NAME.
- **AC4 – Unverändert:** Given der Name bleibt gleich, When „Umbenennen“ betätigt wird, Then kehrt die Oberfläche ohne Änderung und ohne Fehler zur Liste zurück (Annahme).
- **AC5 – Veralteter Stand:** Given der Mandant wurde zwischenzeitlich geändert (zweite Sitzung), When umbenannt wird, Then 409 `VERSION_CONFLICT`; es erscheint „Zwischenzeitlich geändert, bitte neu laden.“ mit Aktion „Neu laden“, die Eingabe bleibt, der Stand ist nie sichtbar.
- **AC6 – Alte Adresse:** Given ein umbenannter Mandant, When seine alte Adresse oder eine Aktion unter ihr aufgerufen wird, Then 404 `CLIENT_NOT_FOUND`, die Oberfläche zeigt die Meldung aus S-NICHT-MEHR-VORHANDEN.
- **AC7 – Rechte bleiben:** Given ein Mandant mit zugeordnetem Manager, When er umbenannt wird, Then bleiben Registrierung und Zuordnungen bestehen (der Name ist nicht die Rechtekennung).

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | `ClientApiIT.renameRefusedForNonAdministratorBeforeLookup` | |
| S-CSRF | `ClientApiIT.renameWithoutCsrfProofIsForbidden` | |
| S-DOPPELKLICK | `ClientRenamePage.test › sendet bei Doppelklick genau eine Anfrage`; Rauchtest: Doppelklick | |
| S-FEHLER-SERVER | `ClientRenamePage.test › zeigt Banner bei 503, behält den Namen` | |
| S-FOKUS-SEITENWECHSEL | `ClientRenamePage.test › kehrt zur Liste zurück und fokussiert den Eintrag`; Rauchtest: Fokus | |
| S-FOKUS-FEHLER | `ClientRenamePage.test › fokussiert Fehlerfeld, sonst Auslöser`; Rauchtest: Fokus nach Namenskonflikt | |
| S-DOPPELTER-NAME | `ClientServiceTest.renameConflictsOnlyWithOtherClients`; Rauchtest: Umbenennen auf vorhandenen Namen | |
| S-I18N, S-A11Y | `i18n.test`; `ClientRenamePage.test › besteht axe`; Rauchtest: Tastatur, 320 px | |
| S-SITZUNGSABLAUF | `ClientRenamePage.test › leitet bei SESSION_EXPIRED zur Anmeldung` | |
| S-NICHT-MEHR-VORHANDEN | `ClientApiIT.renameOfMissingClientYields404`; `ClientRenamePage.test › zeigt Meldung mit Listenlink`; Rauchtest: zwei Browserkontexte | |
| AC1, AC2 | `ClientRenamePage.test › zeigt Aufgabe und markiert Umbenannt`; Rauchtest: Umbenennen | |
| AC3, AC4 | `ClientServiceTest.allowsCaseChangeOfSameClient`, `…unchangedNameIsNoOp` | |
| AC5 | `ClientApiIT.staleVersionYieldsVersionConflict`; `ClientRenamePage.test › zeigt VERSION_CONFLICT mit Neu laden` | |
| AC6 | `ClientApiIT.oldAddressAfterRenameIsNotFound` | |
| AC7 | `LibraryClientAccessContractTest.managerRightSurvivesRename` | |

## Annahmen und offene Fragen

- Frage an `@architect`: Aufgabe als Dialog oder eigene Adresse (AC6 gilt für beide); Meldung bei Nicht-Administratoren auf Adminrouten: Annahme 403 für alle, nicht 404.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:30 | Aus Story-Schnitt; `version` laut `design.md` Abschnitt 5 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
