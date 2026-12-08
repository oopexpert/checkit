# US-3.4: Qualitätsmerkmaltyp umbenennen

- **Status:** Ready
- **Etappe:** E3 Prüfprofile und Qualitätsmerkmale
- **Priorität:** Should – Korrektur von Namen ohne Löschen und Neuanlegen (im Altsystem nicht möglich; F-E3-12).
- **Abhängigkeiten:** US-3.3
- **Größe:** klein (Backend und Frontend gemeinsam, Budget 30 Minuten; Musterwiederholung von US-3.2 und US-2.20, kein Review)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `QualityElementTypesSection`, Sprachdatei, Routen, `HttpServer`)

## Story

Als Manager möchte ich einen Qualitätsmerkmaltyp umbenennen, damit ich Namen korrigieren kann, ohne seine Qualitätsmerkmale zu verlieren.

## Scope

- IN: Aufgabe „Qualitätsmerkmaltyp umbenennen“ aus der Liste der Detailseite (Name, ein Speichern); `version` wird gesendet und geprüft; keine neue Migration.
- OUT: Verschieben eines Typs in ein anderes Prüfprofil (nicht vorgesehen); Löschen (3.8); Qualitätsmerkmale (3.5).

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-3.1 AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (`QUALITY_ELEMENT_TYPE_ALREADY_EXISTS`, `NAME_TAKEN`), `S-NICHT-MEHR-VORHANDEN` (`QUALITY_ELEMENT_TYPE_NOT_FOUND`: „Dieser Qualitätsmerkmaltyp existiert nicht mehr.“; `PROFILE_NOT_FOUND`: „Dieses Prüfprofil existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Umbenennen:** Given ein Qualitätsmerkmaltyp „krümelfrei“ in der Liste der Detailseite, When „Qualitätsmerkmaltyp umbenennen“ (zugänglicher Name nennt den Typ, je Zeile eindeutig) betätigt, das Feld „Name“ (vorbelegt) geändert und „Umbenennen“ gesendet wird, Then kehrt die Oberfläche zur Detailseite zurück, der neue Name steht an seiner Sortierposition mit „Umbenannt“ (nicht nur farblich, bei reduzierter Bewegung bis zur nächsten Aktion), Fokus auf dem Eintrag, ohne Erfolgsmeldung; „Abbrechen“ ändert nichts, bei geänderter Eingabe mit Rückfrage „Eingaben verwerfen?“.
- **AC2 – Namensregeln ohne Selbstkollision:** Given Namensregeln wie US-3.1 AC8, When nur die Schreibweise geändert wird („krümelfrei“ zu „Krümelfrei“), Then gelingt es; When der Name unverändert bleibt, Then kein Fehler, nichts wird geschrieben; When auf den Namen eines anderen Typs **desselben Prüfprofils**, Then 409 `QUALITY_ELEMENT_TYPE_ALREADY_EXISTS` mit `NAME_TAKEN` am Feld, Eingabe bleibt; ein Name, den ein Typ **eines anderen Prüfprofils** trägt, ist zulässig.
- **AC3 – Veraltete Version:** Given der Typ wurde zwischenzeitlich geändert, When mit alter `version` gesendet wird, Then 409 `VERSION_CONFLICT` und „Zwischenzeitlich geändert, bitte neu laden.“ wie US-3.2 AC3; nichts wird überschrieben.
- **AC4 – Zugehörigkeit bleibt:** Given ein Typ in Prüfprofil A, When er umbenannt wird, Then bleibt er in Prüfprofil A; unter der Adresse von Prüfprofil B oder eines fremden Mandanten ist er nicht erreichbar (`QUALITY_ELEMENT_TYPE_NOT_FOUND` bzw. `PROFILE_NOT_FOUND`, ohne Hinweis auf Existenz bei fehlendem Recht gemäß S-AUTH).
- **AC5 – Adresse:** Given der Name ändert sich, When der Typ unter eigener Adresse offen ist, Then führt die Oberfläche zur Detailseite zurück (Fokus auf den Eintrag, siehe AC1); die alte Adresse ergibt `QUALITY_ELEMENT_TYPE_NOT_FOUND`.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `klein`: ein Entwicklerauftrag, kein Review (Musterwiederholung). **T3:** keine neue Methode; die in 3.3 angelegte Methode `ProfileRepositoryIT.qualityElementTypesEnforceProfileUniquenessAndClientScopedReads` wird um die `UPDATE … WHERE version`-Race für Typen erweitert (genau eine von zwei gleichzeitigen Umbenennungen mit gleicher `version` gewinnt; Mandantenfilter des UPDATE mit aktueller Version und fremdem Mandanten). Seite zuerst in der Sandbox (Regel (d)); Verdrahtungstest mit Router-State.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `QualityElementTypeHttpSliceTest.findsAndRenamesTypeWithAuthorizationValidationVersionAndNotFoundContracts`, `…typePermissionAndForeignClientAreCheckedBeforeBodyOrLookup` (GET/PUT: 401, 403, fremd == fehlend, Rechte vor Body und Suche, CSRF); `RouteInventoryTest` | ✖ offen |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `QualityElementTypeRename.test › verhindert Doppelklick`, `… kehrt bei unverändertem Namen ohne API-Aufruf zurück und behandelt 503 fokussiert`, `… zeigt Duplikatfehler mit erhaltenem Wert und Eingabefokus` | ✖ offen |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | T1 (Frontend), T4 | `QualityElementTypeRename.test › lädt vorbelegt und meldet den fokussierten Eintrag`; `QualityElementTypesSection.test › markiert umbenannten Typ mit Text und fokussiert den Eintrag (Marker bleibt nach Löschen des Router-State)`; axe in `sandbox/registry.test`; `i18n.test`; Rauchtest: „US-3.4 Qualitätsmerkmaltyp umbenennen“ | ✖ offen |
| S-DOPPELTER-NAME | T1, T2, T1 (Frontend), T4 | `QualityElementTypeServiceTest.renamesWithinProfileAllowsCaseChangeNoOpAndRejectsOtherNameOrStaleVersion`; `QualityElementTypeHttpSliceTest` (409 `NAME_TAKEN`); `QualityElementTypeRename.test › zeigt Duplikatfehler …`; Rauchtest: „US-3.4 Duplikat“ | ✖ offen |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `QualityElementTypeHttpSliceTest` (404 `QUALITY_ELEMENT_TYPE_NOT_FOUND`, `PROFILE_NOT_FOUND`, alte Adresse 404); `QualityElementTypeRename.test › zeigt Typ-404 mit Rückweg` | ✖ offen |
| AC1, AC2 | T1, T1 (Frontend), T4 | `QualityElementTypeServiceTest.renames…`; `QualityElementTypeRename.test › lädt vorbelegt, …`, `… kehrt bei unverändertem Namen …`; Rauchtest: „US-3.4 Schreibweise ändern -> Marker und Fokus“, „US-3.4 Abbrechen“ | ✖ offen |
| AC3 | T2, T3, T1 (Frontend) | `QualityElementTypeHttpSliceTest` (409 `VERSION_CONFLICT` ohne Feldfehler); `ProfileRepositoryIT.qualityElementTypesEnforceProfileUniquenessAndClientScopedReads` (erweitert: Race gleiche `version`); `QualityElementTypeRename.test › zeigt Versionskonflikt und lädt den aktuellen Stand neu` | ✖ offen |
| AC4 | T1, T2 | `QualityElementTypeServiceTest.typeStaysInItsProfile`; `QualityElementTypeHttpSliceTest` (Typ aus Profil A unter Adresse von Profil B und fremdem Mandanten: 404) | ✖ offen |
| AC5 | T2, T1 (Frontend) | `QualityElementTypeHttpSliceTest` (alte Adresse 404); `QualityElementTypesSection.test › markiert umbenannten Typ …` | ✖ offen |

## Annahmen und offene Fragen

- Annahme: Unveränderter Name ist kein Fehler und schreibt nichts. Qualitätsmerkmale verweisen auf den Typ (kein kopierter Name): Matrix (3.5) und Vorschau (3.7) zeigen nach dem Umbenennen den neuen Namen; das belegen die Tests dieser Stories (3.5 AC, 3.7 AC) und der Rauchtest in 3.10, nicht diese Story (Qualitätsmerkmale gibt es erst ab 3.5).
- Vorschlag Adressen (Architekt entscheidet): `/my-clients/:client/profiles/:profile/quality-element-types/:type/rename`, API `GET/PUT …/quality-element-types/{type}`.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 |
| In Progress (**Beginn**) | | |
| Done (**Commit**) | | Zeit laut `git log`; Messung unten ausgefüllt |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | |
| Zeilen der Story-Datei | |
| Eigene AC | 5 |
| Standardkriterien (Kennungen unter „Gilt“) | 11 |
| Agentenübergaben | |
| Im Browser gefundene Mängel | |
