# US-3.4: Qualitätsmerkmaltyp umbenennen

- **Status:** Done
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
| S-AUTH, S-CSRF | T1, T2 | `QualityElementTypeHttpSliceTest.findsAndRenamesTypeWithAuthorizationValidationVersionAndNotFoundContracts`, `typePermissionAndForeignClientAreCheckedBeforeBodyOrLookup` (GET/PUT: 401, 403, fremd == fehlend, Rechte vor Body und Suche, CSRF); `RouteInventoryTest.managerRoutesAreRegisteredWithoutExposingAssignmentLog` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `QualityElementTypeRename.test.tsx › verhindert Doppelklick`, `kehrt bei unverändertem Namen ohne API-Aufruf zurück und meldet 503 mit Fokus`, `zeigt Duplikatfehler mit erhaltenem Wert und Eingabefokus` | ✔ |
| S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | T1 (Frontend), T4 | `QualityElementTypeRename.test.tsx › lädt vorbelegt, hat eine stabile h1 und meldet das Ergebnis zurück`; `QualityElementTypesSection.test.tsx › markiert den umbenannten Typ mit Text und fokussiert den Eintrag`; `registry.test.tsx › covers quality-element-type rename scenarios with axe and a single h1`; `i18n.test.ts`; Rauchtest: „US-3.4 Schreibweise ändern -> Marker und Fokus“ | ✔ |
| S-DOPPELTER-NAME | T1, T2, T1 (Frontend), T4 | `QualityElementTypeServiceTest.renamesWithinProfileAllowsCaseChangeNoOpAndRejectsOtherNameOrStaleVersion`; `QualityElementTypeHttpSliceTest.findsAndRenamesTypeWithAuthorizationValidationVersionAndNotFoundContracts` (409 `NAME_TAKEN`); `QualityElementTypeRename.test.tsx › zeigt Duplikatfehler mit erhaltenem Wert und Eingabefokus`; Rauchtest: „US-3.4 Duplikat“ | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `QualityElementTypeHttpSliceTest.findsAndRenamesTypeWithAuthorizationValidationVersionAndNotFoundContracts` (404 `QUALITY_ELEMENT_TYPE_NOT_FOUND`, `PROFILE_NOT_FOUND`, alte Adresse 404); `QualityElementTypeRename.test.tsx › zeigt Typ-404 mit Rückweg und einen Ladefehler mit stabiler Überschrift` | ✔ |
| AC1, AC2 | T1, T1 (Frontend), T4 | `QualityElementTypeServiceTest.renamesWithinProfileAllowsCaseChangeNoOpAndRejectsOtherNameOrStaleVersion`; `QualityElementTypeRename.test.tsx › lädt vorbelegt, hat eine stabile h1 und meldet das Ergebnis zurück`, `kehrt bei unverändertem Namen ohne API-Aufruf zurück und meldet 503 mit Fokus`; Rauchtest: „US-3.4 Schreibweise ändern -> Marker und Fokus“, „US-3.4 Abbrechen“ | ✔ |
| AC3 | T2, T3, T1 (Frontend) | `QualityElementTypeHttpSliceTest.findsAndRenamesTypeWithAuthorizationValidationVersionAndNotFoundContracts` (409 `VERSION_CONFLICT` ohne Feldfehler); `CheckProfileRepositoryIT.qualityElementTypesEnforceProfileUniquenessAndClientScopedReads` (erweitert: Race gleiche `version` und Mandantenfilter im UPDATE); `QualityElementTypeRename.test.tsx › zeigt Versionskonflikt und lädt den aktuellen Stand neu` | ✔ |
| AC4 | T1, T2 | `QualityElementTypeServiceTest.renamesWithinProfileAllowsCaseChangeNoOpAndRejectsOtherNameOrStaleVersion`; `QualityElementTypeHttpSliceTest.findsAndRenamesTypeWithAuthorizationValidationVersionAndNotFoundContracts` (Typ aus Profil A unter Adresse von Profil B und fremdem Mandanten: 404) | ✔ |
| AC5 | T2, T1 (Frontend) | `QualityElementTypeHttpSliceTest.findsAndRenamesTypeWithAuthorizationValidationVersionAndNotFoundContracts` (alte Adresse 404); `QualityElementTypesSection.test.tsx › markiert den umbenannten Typ mit Text und fokussiert den Eintrag` | ✔ |

## Annahmen und offene Fragen

- Annahme: Unveränderter Name ist kein Fehler und schreibt nichts. Qualitätsmerkmale verweisen auf den Typ (kein kopierter Name): Matrix (3.5) und Vorschau (3.7) zeigen nach dem Umbenennen den neuen Namen; das belegen die Tests dieser Stories (3.5 AC, 3.7 AC) und der Rauchtest in 3.10, nicht diese Story (Qualitätsmerkmale gibt es erst ab 3.5).
- Vorschlag Adressen (Architekt entscheidet): `/my-clients/:client/profiles/:profile/quality-element-types/:type/rename`, API `GET/PUT …/quality-element-types/{type}`.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 |
| In Progress (**Beginn**) | 2026-12-09 03:34 | Ein Auftrag Backend und Frontend |
| Done (**Commit**) | 2026-12-09 (Zeit laut `git log`) | Backend-Unit 363/0, `CheckProfileRepositoryIT` 3/3, Frontend 559, Teillauf 4/4; Gegenprobe UPDATE-Mandantenfilter durch den Orchestrator rot an `CheckProfileRepositoryIT:205` |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | ca. 30 Minuten Entwickler (03:34 bis ca. 03:58), ca. 5 Minuten Prüfung und Gegenprobe durch den Orchestrator |
| Zeilen der Story-Datei | 70 |
| Eigene AC | 5 |
| Standardkriterien (Kennungen unter „Gilt“) | 11 |
| Agentenübergaben | 1 (ein Auftrag Backend und Frontend); Gegenprobe vom Entwickler nicht ausgeführt, vom Orchestrator nachgeholt |
| Im Browser gefundene Mängel | 0 (Teillauf 4/4 grün) |
