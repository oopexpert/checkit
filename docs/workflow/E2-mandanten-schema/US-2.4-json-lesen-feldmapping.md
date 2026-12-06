# US-2.4: JSON-Lesen zentral und streng, Feldmapping im Übersetzer (T-B2 + T-B4)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema (Enabler; ändert nur Fehlerrandfälle)
- **Priorität:** Must – jede E2-Änderungsroute braucht dasselbe Lesen und dieselben Fehlercodes.
- **Abhängigkeiten:** US-2.1 (gleiche Handler in `UserController`/`AuthController`)
- **Größe:** klein (Backend)
- **Parallelisierbar mit:** US-2.5 (Frontend)

## Story

Als Entwicklerteam möchten wir, dass Anfragekörper an einer Stelle streng gelesen werden und Bibliotheksschlüssel kontextrichtig auf Feldnamen abgebildet werden, damit alle Routen gleiche, stabile Fehlercodes liefern und kein falsches Feld markiert wird.

## Scope

- IN: Anlass: vier Handler (`AuthController` Anmelden/Passwort ändern, `UserController` Anlegen/Zurücksetzen) fangen jede `RuntimeException` des Lesens selbst und antworten 400 `BAD_REQUEST` (kein Test, im Frontend unbekannt). Weil sie alles fangen, werden auch 413/415 aus Javalin voraussichtlich zu 400 – im Test zu belegen. `SecurityExceptionTranslator.field()` ordnet jeden unbekannten Bibliotheksschlüssel dem Feld `initialPassword` zu, `passwort` immer `newPassword` (richtig nur beim Ändern; Anlegen: `initialPassword`, Zurücksetzen: `newInitialPassword`), und `code()` liefert für alles außer `altesPasswort` `INVALID`.
- OUT: Frontend-Anzeige (US-2.2), Rollen/CSRF (US-2.1), neue fachliche Validierung.

## Gilt

`S-FEHLER-SERVER` (Backend: Abbildung ohne Details, Fehlerform `{type, status, code, requestId}`)

## Eigene Akzeptanzkriterien

- **AC1 – Ein Lesepfad:** Given eine Änderungsroute mit JSON-Körper, When er gelesen wird, Then geschieht das über eine zentrale Stelle; die vier Handler enthalten keinen eigenen `try/catch` und keine `null`-Prüfung mehr.
- **AC2 – Falscher Inhaltstyp:** Given ein Körper mit anderem oder fehlendem Content-Type, When er eintrifft, Then 415 `UNSUPPORTED_MEDIA_TYPE`, ohne Wirkung.
- **AC3 – Ungültiges JSON:** Given kaputtes JSON, unbekanntes Feld, Restzeichen, leerer oder `null`-Körper, When er eintrifft, Then 422 `VALIDATION_FAILED` ohne Feldfehler (statt 400 `BAD_REQUEST`; Status ist Annahme), ohne Wirkung.
- **AC4 – Zu groß:** Given ein Körper über der Größenbegrenzung, When er eintrifft, Then 413 `PAYLOAD_TOO_LARGE`, ohne Wirkung.
- **AC5 – Keine Details:** Given jede dieser Ablehnungen, When die Antwort geprüft wird, Then enthält sie weder Jackson-/Exception-Text noch Teile des Körpers, nur die Fehlerform des Katalogs.
- **AC6 – Kontext-Mapping:** Given ein Bibliotheks-Validierungsfehler beim Anlegen, Zurücksetzen oder Passwort ändern, When er übersetzt wird, Then steht das Passwortfeld des jeweiligen Vorgangs (`initialPassword`, `newInitialPassword`, `newPassword`); ein unbekannter Schlüssel wird nie als Feldname weitergereicht und keinem Passwortfeld zugeordnet (422 `VALIDATION_FAILED` ohne Feldfehler); bekannte Schlüssel behalten ihre stabilen Codes.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-FEHLER-SERVER | bleibt grün: `HealthControllerTest.unexpectedFailureYieldsGenericProblemWithoutDetails`, `ExceptionMapperTest.mapsStatusToStableCodes`, `SecurityExceptionTranslatorTest.mapsDatabaseFailuresWithoutReturningTechnicalMessage`; Regression `AuthApiIT`, `UserApiIT`, `SecurityContextIsolationIT`, `ArchitectureTest` | |
| AC1 | neu `ArchitectureTest`-Regel „Controller fangen Lesefehler nicht selbst“ (kein `bodyAsClass` außerhalb der Lesestelle) | |
| AC2 | neu `RequestBodyIT.rejectsWrongContentTypeWith415` (Anmelden, Anlegen, Zurücksetzen, Passwort ändern) | |
| AC3 | neu `RequestBodyIT.rejectsMalformedUnknownFieldTrailingAndEmptyBodyWith422` (Fehlerform exakt wie Katalog; das Frontend (US-2.2) bildet sie im Test nach) | |
| AC4 | neu `RequestBodyIT.rejectsOversizedBodyWith413` | |
| AC5 | neu `RequestBodyIT.errorResponsesContainNoParserDetails` | |
| AC6 | `SecurityExceptionTranslatorTest.mapsGermanLibraryFieldKeysWithoutExposingMessages`, `…mapsIncorrectCurrentPasswordToStableFieldError` bleiben (Ändern); neu `…mapsPasswordKeyToTheFieldOfEachOperation`, `…doesNotForwardUnknownLibraryKeysAsFieldNames` | |

## Annahmen und offene Fragen

- Fragen an `@architect`: Status für ungültiges JSON 400 oder 422 (Annahme 422, passend zu `VALIDATION_FAILED`); Signatur des Übersetzers mit Vorgangskontext; dürfen `fieldErrors` leer sein?
- Der Katalog `standard-kriterien.md` (Tabelle der Codes) wird bei Abschluss um 413/415 ergänzt und `BAD_REQUEST` gestrichen (Änderungshistorie).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeiten T-B2 und T-B4 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | n. p. (Backend) |
