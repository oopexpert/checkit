# US-2.4: JSON-Lesen zentral und streng, Feldmapping im Übersetzer (T-B2 + T-B4)

- **Status:** Done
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
| S-FEHLER-SERVER | bleibt grün: `HealthControllerTest.unexpectedFailureYieldsGenericProblemWithoutDetails`, `ExceptionMapperTest.mapsStatusToStableCodes`, `SecurityExceptionTranslatorTest.mapsDatabaseFailuresWithoutReturningTechnicalMessage`; Regression `AuthApiIT`, `UserApiIT`, `SecurityContextIsolationIT`, `ArchitectureTest` | Schnelllauf: 100 Tests; Volltest: 119 Tests, jeweils 0 Fehler/Errors, Build SUCCESS |
| AC1 | `ArchitectureTest.requestBodiesAreReadOnlyByJsonSupport` (kein `body`, `bodyAsBytes`, `bodyStreamAsClass`, `bodyInputStream` oder `bodyAsClass` außerhalb JsonSupport) | Schnelllauf und Volltest grün; `RequestBodyIT.mapsWrongContentTypeMalformedJsonAndOversizedJsonToStableProblemResponses`: grün |
| AC2 | `RequestBodyIT.mapsWrongContentTypeMalformedJsonAndOversizedJsonToStableProblemResponses` (alle vier Handler, einschließlich fehlendem Content-Type) | 415 `UNSUPPORTED_MEDIA_TYPE`, exakt `{type,status,code,requestId}`; bestätigt |
| AC3 | `RequestBodyIT.mapsWrongContentTypeMalformedJsonAndOversizedJsonToStableProblemResponses` (kaputt, unbekanntes Feld, Restzeichen, leer, JSON-null) | alle 422 `VALIDATION_FAILED`, exakt Katalogform ohne Parserdetails; bestätigt |
| AC4 | `RequestBodyIT.mapsWrongContentTypeMalformedJsonAndOversizedJsonToStableProblemResponses`, `ExceptionMapperTest.mapsJavalinPayloadTooLargeResponseToStableProblem`, `mapsCentralJsonReaderPayloadLimitToStableProblem` | 413 mit Content-Length und chunked ohne Content-Length; Mapperpfade beide separat belegt; chunked-Anlegen wird abgelehnt, danach erfolgreicher Anlagenaufruf beweist keine Wirkung |
| AC5 | `RequestBodyIT.mapsWrongContentTypeMalformedJsonAndOversizedJsonToStableProblemResponses` | keine Exception-/Parsertexte oder Körperteile in Antworten; bestätigt |
| AC6 | `SecurityExceptionTranslatorTest.mapsGermanLibraryFieldKeysWithoutExposingMessages`, `mapsIncorrectCurrentPasswordToStableFieldError`, `mapsPasswordKeyToTheFieldOfEachOperation`, `doesNotForwardUnknownLibraryKeysAsFieldNames` | alle grün (8 Tests in Klasse); HTTP-Echtpfad fuer Passwortänderung deckt Bibliotheksfehler `altesPasswort` mit stabilem Feldcode ab (`AuthApiIT.initialPasswordChangeIsAllowedAndKeepsTheCurrentSession`); Bibliotheksvalidierung Anlegen/Reset via HTTP bleibt durch Anwendungsvalidierung vor Bibliotheksaufruf unerreichbar |

## Annahmen und offene Fragen

- Tatsächlicher Charakterisierungslauf vor Änderung (in `RequestBodyIT`, anschließend zum finalen Vertragstest erweitert): falscher Content-Type 400 `BAD_REQUEST`; kaputtes JSON 500 `INTERNAL_ERROR` (Log enthielt nur den Jackson-Klassennamen, nicht Exception-Text); zu großer Körper 400 `BAD_REQUEST`. Die Annahme, Javalin bereits liefere 413/415, war falsch. Der Anwendungsleser erzwingt nun strikt 32 KiB inklusive chunked Requests; Javalins 413-Exception wird im Mapper sicher auf `PAYLOAD_TOO_LARGE` abgebildet.
- Javalin 7.3.0 `strictContentTypes=true` lehnt Content-Type vor dem Wrapper/Handler ab; daher bleibt es `false`, damit Sitzung, Erstwechsel/Recht und Origin/CSRF Vorrang behalten. `JsonSupport` prüft MIME erst nach diesen Guards. Der Charset fehlt erlaubt und bedeutet UTF-8; nur ein einzelner UTF-8-Parameter ist erlaubt, jeder andere/doppelte/fehlerhafte Parameter ergibt 415.
- Ungültige UTF-8-Bytefolgen werden strikt abgelehnt als 422. Test prüft ungültige Sequenz im Passwort-JSON und danach sowohl erfolgreiches Anmelden mit altem Passwort als auch Ablehnung des möglichen Ersatzzeichen-Passworts.
- Auth-Reihenfolge via `RequestBodyIT.authenticationAndAuthorizationPrecedeBodyValidation`: anonym (401) auf Anlegen/Reset/Passwortänderung mit falschem Typ, kaputtem und übergroßem Body; Benutzer mit erforderlichem Erstwechsel bzw. ohne Verwaltungsrecht (403) bei Anlegen/Reset. Passwortänderung benötigt kein Manager-Recht: mit gültiger Sitzung liefert kaputtes JSON 422 statt 403, falscher Content-Type 415.
- Umsetzung entscheidet 422 `VALIDATION_FAILED` für ungültiges JSON und erlaubt `fieldErrors` leer; Fehlerantwort enthält dann nur `{type,status,code,requestId}`. Vorgangskontext wird durch `SecurityExceptionTranslator.Operation` übergeben.
- **Frontend-US-2.2 muss** Codes `UNSUPPORTED_MEDIA_TYPE` (415) und `PAYLOAD_TOO_LARGE` (413) sicher abbilden; `VALIDATION_FAILED` ohne `fieldErrors` ebenfalls berücksichtigen. Keine Frontend-Dateien in diesem Auftrag geändert.
- Katalogergänzung 413/415 und Änderungshistorie bleibt beim Orchestrator gemäß Story-Auftrag; bestehender 400 `BAD_REQUEST` wird nicht entfernt, da er andere HTTP-Fehler weiterhin abdeckt.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeiten T-B2 und T-B4 |
| In Progress (**Beginn**) | 2026-12-06 16:05 | Welle 2, parallel zur Nachbarstory |
| Done (**Commit**) | 2026-12-06 17:20 | Zeit laut `git log`; Zusammenfassung im Etappenprotokoll |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | ca. 75 Minuten Wellenzeit (2 Stories parallel, inkl. Review und Nachbesserung bei 2.4) |
| Zeilen der Story-Datei | 75 |
| Eigene AC | 6 |
| Standardkriterien (Kennungen unter Gilt) | 1 |
| Agentenuebergaben (Auftraege) | 3 |
| Im Browser gefundene Maengel | 0 (Backend; Review fand UTF-8-Ersetzung und Testluecken, vor Commit behoben) |
