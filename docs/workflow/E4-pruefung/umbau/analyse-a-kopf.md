# Analyse A: Kopfbereich von `scripts/smoke/smoke.mjs` (Zeilen 1 bis 900)

Rein lesende Analyse, Stand der Datei: 6274 Zeilen. "Rest" = Zahl der Zeilen ab Zeile 901 mit Treffer des Namens (per Textsuche gezaehlt, grobe Groessenordnung, keine Aufrufanalyse). Konkrete Abschnittsnamen sind aus dem Kopfbereich nicht erkennbar, nur ab Zeile 782 (`try`-Block) beginnt die Schrittfolge.

Aufbau: 1-13 Imports; 14-60 Argumente/Konfiguration; 62-86 Chrome-Suche; 88-149 Browser-/Zustandsvariablen; 151-602 CDP-/Klick-/Warte-Helfer und `step`; 604-664 Browser-Start, Docker, Abzug, Teil-Login; 666-773 `attemptCleanup`; 775-900 Beginn des `try`-Blocks mit lokalen Konstanten und den ersten Schritten (Login, Passwortwechsel, Startseite).

## 1. Argumente und Konfiguration (Modulebene)

| Name | Zeile | Zweck | Nutzung ausserhalb Kopf (Rest) |
|---|---|---|---|
| `args`, `argument()` | 14-18 | Kommandozeile lesen | nur Kopf |
| `snapshotDir`, `snapshotName`, `composeProject` | 26-28 | Abzug-Optionen (`--snapshot-dir`, `--snapshot-name`, `--compose-project`) | `snapshotDir` 1 (Abzugsschritt vor Aufraeumen); Rest nur in `createSnapshot` |
| `onlyPrefix` | 29 | Teilausfuehrung `--only`; steuert `step`, Cleanup, Passwortpflicht | 29 (Abschnitte, die sich bei Teillauf anders verhalten) |
| `loginAs` | 30 | `--login` fuer Teillauf | nur Kopf (Zeile 53, 790) |
| `seedMode` | 31 | Seed-Passwoerter aktiv (`--seed`, Abzug oder `--only`) | nur Kopf (Zeile 34) |
| `positional`, `baseUrl` | 32-33 | Basis-URL (Standard `http://127.0.0.1:18081`) | `baseUrl` ca. 308 Zeilen (alle Navigationen, API-Aufrufe) |
| `seed` | 34 | Inhalt `seed-accounts.json` (admin/anna/ben) oder `undefined` | 28 (Passwoerter, Teillauf-Login) |
| `startPassword` | 35 | Start-Passwort Admin aus `SMOKE_ADMIN_START_PASSWORD` | 0 (nur erster Passwortwechsel, Z. 836-874) |
| `newPassword` | 36 | Admin-Passwort nach Wechsel (Seed oder Zufall) | 32 (Admin-Anmeldungen, `ensureAdministrator`, Cleanup) |
| `managerInitialPassword`, `managerNewPassword` | 37-38 | Zufallspasswoerter zweiter Manager | 8 / 6 |
| `deletionManagerInitialPassword`, `deletionManagerNewPassword` | 39-40 | Manager "anna" des Loeschabschnitts (Neu = Seed-Passwort) | 3 / 21 (Neu wird sehr breit genutzt: anna-Anmeldungen) |
| `deletionOtherManagerInitialPassword`, `deletionOtherManagerNewPassword` | 41-42 | Zufallspasswoerter fuer fremden Manager | je 3 |
| `demoClientName` = 'Klinik Nord' | 43 | Demo-Mandant | 19 (und `createSnapshot`) |
| `demoManagerName` = 'anna' | 44 | Demo-Manager | 27 |
| `demoInspectorName` = 'ben' | 45 | Demo-Pruefer | 15 |
| `demoCategoryName` = 'Sanitär' | 46 | Demo-Kategorie | 28 |
| `demoTypeName` = 'Sauberkeit' | 47 | Demo-Pruefmerkmaltyp | 20 |
| `demoUnitName` = 'WC' | 48 | Demo-Pruefobjekt | 5 |
| `demoBenInitialPassword`, `demoBenNewPassword` | 49-50 | ben Start-/Endpasswort (Neu = Seed) | je 3 |
| `timeoutMs` | 51 | Standardzeitlimit (`SMOKE_TIMEOUT_MS`, 10 s) | 4 (Abschnitte mit eigenen Limits) |
| `chromePath`, `findChrome()` | 62-86 | Browser suchen (Windows/Linux), Abbruch ohne Fund | nur Kopf (`startBrowser`) |
| `ApiClient` (Import) | 11 | API-Client fuer Datenvorbereitung (`lib/api.mjs`) | 15 |
| `accounts`, `CHECK_IDS` (Import) | 12 | Datenbasis aus `dataset.mjs` (ab US-4.17) | `accounts` 21, `CHECK_IDS` 24 |
| Konfigurationspruefungen | 53-60 | `--login` gueltig; `SMOKE_ADMIN_START_PASSWORD` Pflicht ausser bei `--only` | - |

## 2. Zustand des Browsers und der Netzwerkaufzeichnung (veraenderlich)

| Name | Zeile | Zweck | Rest |
|---|---|---|---|
| `port` | 88 | zufaelliger Debug-Port | nur Kopf |
| `profile`, `chrome`, `socket`, `nextId`, `pending`, `pageTargetId` | 89-93, 149 | Chrome-Prozess, temp. Profil, WebSocket, CDP-Anfragen | nur Kopf (`pageTargetId` Zeilen 205-207, 363, 616) |
| `maxConsecutiveCdpTimeouts`, `consecutiveCdpTimeouts`, `browserDead`, `BrowserDeadError` | 154-159 | Schnellabbruch nach 3 CDP-Zeitueberschreitungen | nur Kopf |
| `inflightRequests`, `lastNetworkActivity` | 96-97 | Netzwerkruhe fuer `settle()`; offene Anfragen werden nicht ausgewertet | nur Kopf (`settle`, `targetRect`) |
| `completed` | 98 | Ergebnisliste der Schritte (`{name, ok, ms, reason}`) | 8 (Auswertung am Ende) |
| `recentBrowserErrors`, `recentResponses` | 99-100 | gepufferte Browserfehler/letzte HTTP-Antworten fuer Diagnose (max. 12) | 0 / 1 |

## 3. Aufzeichnung von Requests (Arrays, gefuellt im Netzwerk-Listener Z. 214-349)

Alle sind `const ... = []`, werden im `message`-Handler per URL-Regex befuellt und von Abschnitten als Beleg ausgewertet (Pfad bzw. `{path, requestId, status}`; Status kommt per `Network.responseReceived`, Z. 314-331). Kopfbereich-Hinweis: Das Muster ist 16-fach kopiert; Zeilen 108-109 sind falsch eingerueckt.

| Name | Zeile | Erfasst | Rest |
|---|---|---|---|
| `categoryTypeDeleteRequests` | 101 | DELETE `/categories/:id/check-element-types/:id` | 9 |
| `unitUnderTestDeleteRequests` | 102 | DELETE `/units-under-test/:id` | 5 |
| `categoryDeleteRequests` | 103 | DELETE `/categories/:id` | 9 |
| `checkElementTypeDeleteRequests` | 104 | DELETE `/api/clients/:id/check-element-types/:id` | 7 |
| `checkElementCreateRequests` | 105 | POST `/units-under-test/:id/check-elements` (mit `postData`) | 5 |
| `clientDeleteRequests` | 106 | DELETE `/api/clients/:id` (mit Status) | 15 |
| `profileDeleteRequests` | 107 | DELETE `/api/clients/:id/profiles/:id` (mit Status) | 12 |
| `profileCreateRequests` | 108 | POST `/api/clients/:id/profiles` | 2 |
| `profileRenameRequests` | 109 | PUT `/api/clients/:id/profiles/:id` | 2 |
| `profileReleaseRequests`, `profileReleaseResponses` | 110-111 | POST `.../profiles/:id/releases` (Pfad bzw. mit Status) | 10 / 6 |
| `qualityElementTypeCreateRequests` | 112 | POST `.../quality-element-types` | 2 |
| `qualityElementTypeRenameRequests` | 113 | PUT `.../quality-element-types/:id` | 2 |
| `qualityElementCreateRequests` | 114 | POST `.../quality-elements` | 2 |
| `qualityElementDeleteRequests` | 115 | DELETE `.../quality-elements/:a/:b/:c` | 0 (nur Aufzeichnung, nirgends ausgewertet) |
| `checkCreateRequests` | 116 | PUT `/api/clients/:id/checks/:uuid` (mit Status) | 4 |
| `checkCompletionRequests` | 117 | POST `.../checks/:uuid/completion` (mit Status) | 5 |
| `checkReopenRequests` | 118 | DELETE `.../checks/:uuid/completion` (mit Status) | 5 |
| `checkDeleteRequests` | 119 | DELETE `/api/clients/:id/checks/:uuid` (mit Status) | 6 |
| `checkEntryWriteRequests` | 120 | PUT `.../units/:id/items/:id/(quantity\|ratings\|reason)` (mit Status) | 10 |

## 4. Zustand der Anmeldung und angelegter Testdaten (veraenderlich, fuer Cleanup)

| Name | Zeile | Zweck | Rest |
|---|---|---|---|
| `loggedIn` | 122 | Merker, ob eine Sitzung offen ist (steuert `ensureAdministrator`, Cleanup) | 133 |
| `userName` / `userCreated` | 121 / 123 | Hauptbenutzer "rauchtest-..." (gesetzt Z. 776) | 253 / 2 |
| `secondManagerName` / `secondManagerCreated` | 148 / 124 | zweiter Manager (Z. 786) | 19 / 1 |
| `deletionManagerName` ('anna') / `deletionManagerCreated` | 126 / 125 | Manager im Loeschabschnitt | 10 / 0 (Created nur Kopf) |
| `deletionOtherManagerName` / `deletionOtherManagerCreated` | 128 / 127 | fremder Manager | 11 / 0 |
| `us43ManagerName` / `us43ManagerCreated` | 130 / 129 | Manager US-4.3 | 10 / 0 |
| `us44ManagerName`, `us44InspectorName` / `...Created` | 132, 134 / 131, 133 | Manager/Pruefer US-4.4 | 9 / 0 |
| `us45ManagerName` / `us45ManagerCreated` | 136 / 135 | Manager US-4.5 | 10 / 0 |
| `us45ClientName` / `us45ClientCreated` | 138 / 137 | Mandant US-4.5 (Cleanup Z. 729-741) | 6 / 0 |
| `us46ClientName` / `us46ClientCreated` | 140 / 139 | Mandant US-4.6 | 8 / 0 |
| `waveCheckUsers` | 141 | Liste weiterer anzulegender/zu loeschender Benutzer | 2 |
| `demoClientCreated` | 142 | Demo-Mandant "Klinik Nord" angelegt? | 2 |
| `profileHelperClientCreated` | 143 | Hilfsmandant fuer Pruefprofile angelegt? | 2 |
| `demoBenCreated` | 144 | "ben" angelegt? | 2 |
| `matrixCategoryName`, `matrixCheckTypeName`, `matrixQualityTypeName` | 145-147 | Namen fuer die Matrix-Abschnitte | 4 / 4 / 3 |

Die `...Created`-Flags und Namen werden in `attemptCleanup` (Z. 742-769) zu einer Loeschliste zusammengefasst (zum Teil nur Kopf-Nutzung, weil die Schritte sie nach Z. 900 nur setzen bzw. ueber den Namen steuern).

## 5. Lokale Konstanten im `try`-Block (Z. 776-788)

| Name | Zeile | Zweck | Hinweis |
|---|---|---|---|
| `clientSuffix` | 777 | Zufallssuffix (Zeit + Hex) fuer Mandantennamen | Rest 38 |
| `validClientName`, `doubleClickClientName`, `longClientName`, `managerClientName`, `foreignClientName` | 778-782 | Namen der Mandanten-Abschnitte | Nutzung nach Z. 900 |
| `profileHelperClientName` (`let`) | 783 | Name des Hilfsmandanten (Rest 59) | **`let` im `try`-Block, aber `attemptCleanup` (Z. 715) liest ihn ausserhalb: ReferenceError, vom inneren `try/catch` (Z. 717) verschluckt. Hilfsmandant wird so nie bereinigt.** |
| `profileSuffix`, `profileName` | 784-785 | Name des Pruefprofils | - |
| Zuweisungen Z. 786-788 | 786-788 | `secondManagerName`, `deletionManagerName='anna'`, `deletionOtherManagerName` | - |

## 6. Hilfsfunktionen

Gruppiert nach Aufgabe. "Rest" wie oben.

### 6.1 Grundlagen DevTools-Protokoll und Warten

| Name | Zeile | Zweck | Rest |
|---|---|---|---|
| `pause(ms)` | 151 | Schlaf | 4 |
| `send(method, params)` | 160 | CDP-Befehl mit 10-s-Timeout und Zaehler fuer tote Browser | 80 |
| `evaluate(expression)` | 174 | `Runtime.evaluate` mit Wert zurueck, Fehler bei Ausnahme | 408 |
| `until(test, description, ms)` | 179 | Polling (100 ms) bis Bedingung wahr, sonst `Zeitlimit: ...` | 11 |
| `waitExpression(expr, description, ms)` | 187 | `until` auf Browser-Ausdruck | 1082 (am meisten genutzt) |
| `settle(quietMs, maxMs)` | 193 | wartet auf Netzwerkruhe | 2 (Aufruf in `targetRect` und ein weiterer) |
| `restoreWindowViewport()` | 197 | Ende der 320-px-Emulation, wartet auf Breite > 320 | 41 (alle 320-px-Schritte, in `finally`) |
| `connectToPage()` | 201 | WebSocket zur Seite, Listener (Dialog, Netzwerk, Fehler, Request-Arrays), `*.enable` | nur Kopf |
| `navigateDirect(url)` | 355 | `Page.navigate` ohne Warten auf Ladeereignis, dann Seitenwechsel abwarten | 297 |
| `startBrowser()` | 604 | Chrome starten (headless, 1100x900), DevTools bereit, verbinden | nur Kopf (Aufruf Z. 789) |

### 6.2 Zeigerbedienung und Tasten

| Name | Zeile | Zweck | Rest |
|---|---|---|---|
| `targetRect(expr, label)` | 375 | scrollt Ziel in Sicht, wartet auf stabile Box (bis 120 Frames), liefert Mitte | 0 |
| `click(expr, label)` | 404 | echter Mausklick, bis zu 3 Messungen mit Treffertest (`elementFromPoint`), HINWEIS-Zeilen | 405 |
| `hover` | 421 | Mausbewegung | 12 |
| `clickFirstLine` | 427 | Klick auf erste Textzeile (umbrechende Inline-Links) | 3 |
| `doubleClick` | 434 | Doppelklick | 12 |
| `clickText(selector, text, label)` | 442 | sichtbares Element mit Text finden und klicken | 133 |
| `fill(selector, value)` | 484 | klicken, selektieren, `Input.insertText` | 294 |
| `pressEscape`, `pressEnter`, `pressKey` | 564, 568, 572 | Tastenereignisse | 21 / 1 / 44 |

### 6.3 Anmeldung, Mandant und Aufraeumen

| Name | Zeile | Zweck | Rest |
|---|---|---|---|
| `logout(label)` | 445 | Kontomenue oeffnen und Abmelden, bis zu 3 Versuche (Fokusverlust-Rennen) | 75 |
| `ensureAdministrator(label)` | 460 | meldet als `security_admin` mit `newPassword` an (Abmelden falls anderer Benutzer) | 11 |
| `deleteClientAsAdministrator(name, label)` | 475 | DELETE Mandant per `fetch` im Browser mit CSRF-Token, erwartet 204/404 | 4 (+ Cleanup) |
| `leaveUnsavedCreateForm()` | 368 | verlaesst `/users/new` ueber Bestaetigungsdialog | 1 (+ Cleanup) |
| `loginForPartialRun(account)` | 655 | Login mit Seed-Konto bei `--only` | 0 (Aufruf Z. 790) |
| `attemptCleanup()` | 666 | Bereinigung (Demo-Mandant, Hilfsmandant, US-4.5/4.6-Mandanten, Testbenutzer); bei `--only` Rueckkehr ohne Wirkung | Aufruf am Skriptende (nicht im Kopf) |
| `verifyManagerLoginOverApi(user, pw)` | 518 | Login per `fetch` ohne Browser (Session + CSRF), liefert Status/Rechte | 1 |

### 6.4 Pruefen, Diagnose, Ausgabe

| Name | Zeile | Zweck | Rest |
|---|---|---|---|
| `require(condition, reason)` | 531 | Assertion (wirft `Error`); `async`, aber ohne `await`-Inhalt | 481 |
| `focusDescription()` | 489 | Fokuselement als Text (`body`, `input#id[type=..]`) | 19 |
| `pageState()` | 492 | Pfad, h1, Titel, Fokus als Textzeile (haeufiger Rueckgabewert von Schritten) | 7 |
| `safeDiagnosticText(value, limit)` | 495 | entfernt Passwoerter/Tokens/URL-Parameter, kuerzt | 0 (nur Kopf: `step`, `click`, Dialog) |
| `failureDiagnostic()` | 503 | Seitenzustand + letzte Browserfehler/HTTP-Antworten bei Schrittfehler | 0 (nur `step`) |
| `clientContentCountPhrase(count, singular, plural)` | 534 | "n Prüfprofil(e)" | 0 (nur `assertClientDeleteCounts`) |
| `assertClientDeleteCounts(text, counts, description)` | 537 | prueft Inhaltszaehler im Mandanten-Loeschdialog | 2 |
| `readDemoClientContentCountsAsAdministrator(name)` | 560 | liest `counts` des Mandanten per API im Browser | 2 |

### 6.5 Schrittrahmen, Docker, Abzug

| Name | Zeile | Zweck | Rest |
|---|---|---|---|
| `step(name, action)` | 576 | Schrittrahmen: Filter `--only`, **hartkodierter Ausschluss `US-4.17 ` bis `US-4.20 ` im Volllauf (Z. 579)**, Messung, OK/FAIL, schliesst offene `dialog[open]`, Diagnose, `BrowserDeadError` | 256 Schritte |
| `docker(...args)` | 620 | `docker` per `execFileSync` | 0 |
| `createSnapshot()` | 626 | `pg_dump` + `docker cp` + Metadaten-JSON (`vor-aufraeumen`) | 1 (Aufruf mit `snapshotDir`) |

## 7. Schritte im Kopfbereich (Z. 792-900)

`step`-Namen: Geschuetzte Seite ohne Anmeldung; Anmeldefehler (Netzwerk gedrosselt, `Network.emulateNetworkConditions`); Administrator anmelden -> Passwortwechsel (`startPassword`); US-2.34 Kontomenue beim Pflichtwechsel; `/users` waehrend Pflichtwechsel gesperrt; zu kurzes Passwort; Passwort aendern -> Startseite (setzt `loggedIn=true`); US-2.31 Startseite Text/Grafik/320 px (beginnt Z. 883, laeuft ueber Z. 900 hinaus). Ab Z. 834 ist der Admin angemeldet; ab Z. 873 auf `/` mit `newPassword`.

## 8. Auffaelligkeiten fuer den Umbau

1. **Verdecktes Fehlverhalten:** `profileHelperClientName` ist im `try`-Block deklariert (Z. 783), wird in `attemptCleanup` (Z. 715, ausserhalb) gelesen; ReferenceError wird verschluckt, der Hilfsmandant bleibt nach Fehlern liegen.
2. **Doppelter Block:** Zeilen 673-686 und 687-700 sind identisch (Admin-Anmeldung fuer Bereinigung).
3. **Listener-Duplikat:** 16 fast gleiche `if`-Bloecke in `connectToPage` (Z. 237-331); alle `*Requests`-Arrays koennten ueber eine Tabelle `{methode, regex, array, mitStatus}` erzeugt werden. `qualityElementDeleteRequests` wird nirgends gelesen, `*Created`-Flags und `profileCreate/RenameRequests`, `qualityElementType*Requests`, `qualityElementCreateRequests` nur je 2 Treffer im Rest.
4. **Globaler Zustand:** Namen/Flags der Testdaten (Abschnitt 4) sind Modulevariablen und koppeln Abschnitte ueber `loggedIn`, `userName` (ca. 253 Zeilen) und `newPassword`; Teilausfuehrung (`--only`) und Volllauf unterscheiden sich nur ueber `onlyPrefix`, `seed` (Z. 34-40) und die Namenspruefung in `step` (Z. 577-579).
5. **Nach Moduluebergang trennbare Bausteine:** (a) CDP-Verbindung/Browser (`send`, `evaluate`, `until`, `waitExpression`, `settle`, `connectToPage`, `startBrowser`, `navigateDirect`), (b) Eingaben (`click*`, `hover`, `fill`, `press*`, `targetRect`), (c) Anmeldung/Aufraeumen (`logout`, `ensureAdministrator`, `deleteClientAsAdministrator`, `attemptCleanup`, `loginForPartialRun`), (d) Diagnose/Assertion (`require`, `safeDiagnosticText`, `failureDiagnostic`, `pageState`, `focusDescription`), (e) Konfiguration/Abzug (Z. 14-60, `createSnapshot`, `docker`). Abhaengigkeiten: `click` -> `targetRect`, `settle`, `safeDiagnosticText`; `step` -> `failureDiagnostic`, `pressEscape`; `fill` -> `click`; `ensureAdministrator` -> `logout`, `navigateDirect`, `fill`, `click`, `newPassword`, `loggedIn`.
