# US-2.12: Manager einem Mandanten zuordnen, Liste der Manager

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – der Administrator pflegt keine Fachdaten; erst ein zugeordneter Manager macht einen Mandanten nutzbar.
- **Abhängigkeiten:** US-2.7 (Rechte-Bootstrap inkl. Leserolle), US-2.9 (Mandantenliste als Einstieg), US-2.10 (Vergabe-Protokoll)
- **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Parallelisierbar mit:** US-2.11 (Konfliktstellen: Sprachdatei, Routen; Muster Zuordnung, danach US-2.13/2.15 schlank)

## Story

Als Administrator möchte ich einem Mandanten einen oder mehrere Benutzer als Manager zuordnen und die Manager des Mandanten sehen, damit jemand die Fachdaten des Mandanten pflegt, ohne dass ich selbst Fachdaten sehe.

## Scope

- IN: Seite „Manager“ je Mandant (Liste, Auswahl, Zuordnen); mehrere Manager je Mandant; Fachregel „Administrator nicht als Manager“; **Mitvergabe der schmalen Leserolle „User Directory Reader“ an der Wurzel bei jeder Zuordnung (idempotent) samt Verhalten bei Teilausfall**; Benutzerauswahl aus der Benutzerabfrage der Bibliothek im Kontext des Administrators; Protokolleinträge (Erfolg, Ablehnung); verweigerter Zugriff für alle Nicht-Administratoren.
- OUT: Entziehen (US-2.13); Prüfer (US-2.15); Einsicht in das Protokoll (später); Benutzerverwaltung (E1); Zusammenführung mit „Meine Mandanten“ (US-2.14).

## Gilt

`S-AUTH` (Recht: Manager zuordnen, nur Administrator), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER` (auch 503 `RIGHTS_SETUP_UNAVAILABLE`), `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `CLIENT_NOT_FOUND`, Rückweg zur Mandantenliste)

## Eigene Akzeptanzkriterien

- **AC1 – Seite und Struktur:** Given der Administrator in der Mandantenliste (US-2.9), When er „Manager“ eines Mandanten öffnet (Link mit eigener Adresse aus dem Mandantennamen, Linkname nennt den Mandanten), Then zeigt die Seite die `h1` „Manager von <Mandant>“ (Fokus darauf), die Zahl mit Bezugswort („2 Manager“) und die Manager als Anmeldenamen in deutscher Sortierung; kein Eyebrow, keine zweite Überschrift mit demselben Begriff; ohne Manager steht dort „Dieser Mandant hat noch keinen Manager.“ mit Hinweis auf die Auswahl darüber; es gibt keinen Link zu Prüfschema-Bereichen.
- **AC2 – Auswahl ohne Kennungen:** Given die Seite, When der Administrator das Feld „Benutzer“ bedient (filterbare Auswahl, per Tastatur, sichtbares Label, Hinweis vor Fehler), Then bietet es nur Anmeldenamen aus der Benutzerabfrage im Kontext des Administrators an, nicht technische Konten (z. B. das Startkonto des Systems) und nicht Benutzer, die schon Manager dieses Mandanten sind; es gibt Zustände Laden, „Kein passender Benutzer gefunden“ und Fehler; nirgends erscheint eine Zahl oder Kennung.
- **AC3 – Zuordnen:** Given ein gewählter Benutzer, When „Manager zuordnen“ ausgelöst wird, Then ist er sofort Manager (darf den Mandanten pflegen und prüfen), erscheint in der Liste mit dem Text „Neu zugeordnet“ (nicht nur farbig, vorübergehend; bei reduzierter Bewegung bleibt die Kennzeichnung bis zur nächsten Aktion), wird als Statustext für Hilfstechnik bereitgestellt, das Feld ist geleert und behält Fokus und Position (die Liste wächst darunter), und es erscheint keine Erfolgsmeldung zusätzlich.
- **AC4 – Mehrere Manager:** Given ein Mandant mit Manager „anna“, When „bob“ zugeordnet wird, Then sind beide Manager und „anna“ ist unverändert.
- **AC5 – Pflichtauswahl:** Given kein Benutzer gewählt, When „Manager zuordnen“ ausgelöst wird, Then steht am Feld „Wählen Sie einen Benutzer aus.“ (`USERNAME_REQUIRED`), der Fokus liegt im Feld, die Schaltfläche bleibt bedienbar, nichts wird zugeordnet.
- **AC6 – Administrator nicht Manager:** Given der gewählte Benutzer ist Administrator (auch das eigene Konto), When zugeordnet wird, Then 409 `ADMINISTRATOR_CANNOT_MANAGE`, am Feld „<Name> ist Administrator und kann nicht Manager eines Mandanten sein.“, Fokus im Feld, nichts verändert.
- **AC7 – Bereits zugeordnet, Benutzer weg:** Given zwischenzeitlich wurde der Benutzer zugeordnet oder gelöscht (der Anmeldename lässt sich nicht mehr einem Benutzer zuordnen), When zugeordnet wird, Then 409 `ASSIGNMENT_ALREADY_EXISTS` („<Name> ist bereits Manager dieses Mandanten.“) bzw. 422 `USERNAME_UNKNOWN` („Dieser Benutzer existiert nicht mehr.“) am Feld, Liste und Auswahl sind aktualisiert, nichts doppelt; ein technisches Konto, das nicht Administrator ist, als Anmeldename ergibt ebenfalls 422 `USERNAME_UNKNOWN` (`security_admin` selbst ist Administrator: AC6, Design E4). Groß-/Kleinschreibung des Anmeldenamens ergibt denselben Benutzer.
- **AC8 – Rechte-Grundausstattung:** Given die Grundausstattung der Rechte ist unvollständig oder der Mandant ist nicht registriert, When zugeordnet wird, Then wird sie vor der Zuordnung vollständig hergestellt und die Zuordnung gelingt; schlägt das fehl, 503 `RIGHTS_SETUP_UNAVAILABLE`, nichts zugeordnet, und es wird nie vor Abschluss der Obergrenze etwas vergeben.
- **AC9 – Nur Administrator (API-Ebene):** Given ein Manager des Mandanten, ein Manager eines anderen Mandanten und ein Prüfer, When sie die Manager-Zuordnung oder -Liste aufrufen, Then 403 `FORBIDDEN`, nichts zugeordnet, kein Manager ernannt; Navigation und Bereich sind für sie ausgeblendet.
- **AC10 – Administrator ohne Fachdaten:** Given der Administrator hat Manager zugeordnet, When er Prüfschema-Adressen des Mandanten aufruft, Then 403 `FORBIDDEN` ohne Fachdaten; Listen und Antworten der Manager-Seite enthalten nur Anmeldenamen, keine Kennungen, Rechte, Rollen (auch nicht die Leserolle) oder Passwörter.
- **AC11 – Protokoll:** Given Zuordnung oder Ablehnung, When sie abgeschlossen ist, Then steht je Zuordnung ein Eintrag (Handelnder, Benutzer, Mandantenname, Rolle Manager, Zuordnen, Ergebnis `SUCCESS`), bei AC6 ein Eintrag `DENIED` mit Grund `ADMINISTRATOR_CANNOT_MANAGE`, bei AC8-Störung und AC13-Teilausfall `FAILED`; AC5/AC7 erzeugen keinen Eintrag; die Einträge sind in der Oberfläche nicht einsehbar.
- **AC12 – Leserolle mitvergeben:** Given ein Benutzer ohne Manager-Berechtigung auf irgendeinem Mandanten, When er erstmals als Manager zugeordnet wird, Then erhält er zusätzlich die Leserolle „User Directory Reader“ an der Wurzel, sodass er später Benutzer für die Prüfer-Zuordnung (US-2.15) auswählen kann; Given er ist schon Manager eines anderen Mandanten oder die Rolle ist bereits vergeben, When er einem weiteren Mandanten zugeordnet wird, Then ist die Rolle danach genau einmal vorhanden (bei **jeder** Zuordnung wird sie sichergestellt, ohne Fehler und ohne Doppelung); die Leserolle erscheint nirgends in der Oberfläche (nicht in Liste, Meldungen oder Hinweisen).
- **AC13 – Teilausfall:** Given die Reihenfolge „erst Manager-Berechtigung, dann Leserolle“, When die Berechtigung vergeben ist und die Leserolle nicht vergeben werden kann, Then erscheint am Auslöser die allgemeine Fehlermeldung („Die Zuordnung konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.“, 503; Code bestätigt `@architect`), nicht „Neu zugeordnet“, und die Liste wird aktualisiert; When dieselbe Zuordnung erneut ausgelöst wird, Then gelingt sie (kein `ASSIGNMENT_ALREADY_EXISTS`, die fehlende Rolle wird ergänzt, nichts doppelt) und der Benutzer ist danach vollständig Manager; es bleibt kein Zustand zurück, den ein Nutzer als „fertig“ sehen könnte, ohne dass der Wiederanlauf ihn heilt.

## Prüfung

Backend 244 Tests (voller Lauf mit Docker, 251 s, 1 begründeter Skip), Frontend 288 Tests in 28 Dateien, Rauchtest 40/40 (zwei Läufe gegen jeweils frischen Stack). Ebenen nach `AGENTS.md` „Teststrategie und Tore“; T3 nur für die neue Art der Bibliotheksnutzung (Vergabe, Leserolle, Zählung, Teilausfall, Administrator-Erkennung), je Store höchstens drei Methoden.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T1, T2, T1 (Frontend) | `ClientContextResolverTest.checksAdministratorBeforeClientLookup` (Gegenprobe Prüfung entfernt: rot), `…passwordChangeIsCheckedBeforeRoleAndLookup`; `ManagerHttpSliceTest.allRoutesRequireSessionAndNonAdministratorsAreRejectedBeforeClientLookupOrBodyParsing` (401 anonym, 403 vor Mandantensuche und Body; Gegenprobe Body zuerst: rot; „Manager/Prüfer/fremder Manager“ sind im Slice dieselbe Nicht-Administrator-Identität, die echte Trennung über den Anmeldenamen belegt `ClientApiIT`); `router.test` und `guards.test` (Forbidden) | ✔ |
| S-CSRF | T2 | `ManagerHttpSliceTest.passwordChangeAndCsrfAreEnforced`; zentral `RouteProtectionTest`, `RouteInventoryTest` | ✔ |
| S-DOPPELKLICK | T1 (Frontend), T4 | `ManagersPage.test › verhindert eine doppelte Anfrage bei Doppelklick`; Rauchtest „Doppelklick auf Manager zuordnen -> genau ein Eintrag“ | ✔ |
| S-FEHLER-SERVER | T1 (Frontend) | `ManagersPage.test › behält Auswahl bei %s, meldet Fehler am Auslöser und erlaubt Wiederholung`; `ManagerHttpSliceTest.assignmentSetupFailuresUseStable503Errors` | ✔ |
| S-FOKUS-SEITENWECHSEL, S-FOKUS-FEHLER | T1 (Frontend), T4 | `ManagersPage.test › zeigt Fokus, Titel, Leerzustand, …`, `… zeigt clientseitig Pflichtfehler am Feld mit Fokus …`; Rauchtest „Managerseite öffnen“, „Leere Auswahl -> Feldfehler und Fokus“, „per Tastatur zuordnen“ (Gegenprobe Fokusrückgabe entfernt: rot) | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `ManagersPage.test` und `UserCombobox.test`; `UserCombobox.test › zeigt Laden und erlaubt den erneuten Aufruf per Tastatur auch bei geschlossenem Popup`; Rauchtest 320 px | ✔ |
| S-SITZUNGSABLAUF | – | unverändertes Muster über `api/client` (`client.test.ts`); kein eigener Test für diese Seite | n. p. (zentral) |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `ManagerHttpSliceTest.contextNameIsDecodedAndAuthorizationPrecedesBodyValidation` (Administrator + unbekannter Mandant 404); `ManagersPage.test › zeigt den Rückweg bei CLIENT_NOT_FOUND` | ✔ |
| AC1, AC2 | T2, T1 (Frontend), T4 | `ManagerHttpSliceTest.administratorRoutesReturnExpectedViewsAndAssignmentValidation` (Liste, Kandidaten ohne technische Konten und vorhandene Manager, ohne IDs); `ManagersPage.test › zeigt Fokus, Titel, Leerzustand, Auswahl …`, `… zeigt deutsche Managerliste mit singularer und pluraler Bezugswortzählung`; `UserCombobox.test`; Rauchtest | ✔ |
| AC3, AC4 | T2, T1 (Frontend), T4 | `ManagerHttpSliceTest.administratorRoutesReturnExpectedViewsAndAssignmentValidation` (zwei Manager); `ManagersPage.test › ordnet zu, kennzeichnet die neue Zeile, leert das Feld und behält dort den Fokus`; Rauchtest „per Tastatur zuordnen“ | ✔ |
| AC5 | T1 (Frontend), T4 | `ManagersPage.test › zeigt clientseitig Pflichtfehler …`; Rauchtest „Leere Auswahl“; Dienst: `ManagerAssignmentServiceTest.rejectsEmptyUsernameBeforeSecurityOperations` | ✔ |
| AC6, AC7 | T1, T1 (Frontend) | `ManagerAssignmentServiceTest.administratorIsDeniedAndRecordedWithoutFailedEntry`, `…unknownTechnicalAndDuplicateNamesHaveExpectedFieldCodesWithoutProtocol`, `…unchangedAssignmentConflictsWithoutProtocolEntry` (Gegenprobe Administrator-Ablehnung entfernt: rot); `ManagersPage` Feldfehler | ✔ |
| AC8 | T1, T3 | `ManagerAssignmentServiceTest.rightsSetupPrecedesAssignmentAndFailureLogsFailed`; `LibraryClientAccessContractTest` (`ensureRegistered` zweimal, nach Abmeldung wieder registriert; Gegenprobe Catch entfernt: rot) | ✔ |
| AC9 | T2 | `ManagerHttpSliceTest.allRoutesRequireSessionAndNonAdministratorsAreRejectedBeforeClientLookupOrBodyParsing` | ✔ |
| AC10 | T2, T4 | `ManagerHttpSliceTest.administratorRoutesReturnExpectedViewsAndAssignmentValidation` (Antworten nur Anmeldenamen); Rauchtest: der zugeordnete Manager sieht weder „Mandanten“ noch „Benutzer“ (Regression der Leserolle, AP-0) und erhält „Keine Berechtigung“ auf der Zuordnungsseite. Schema-Adressen existieren noch nicht (Prüfung mit E2-Schema-Stories) | ✔ (Teil) |
| AC11 | T1 | `ManagerAssignmentServiceTest.recordsSuccessDeniedAndFailedWithoutOthers`, `…logsFixedInternalErrorForUnknownFailure`, `…logsServiceUnavailableForSqlFailure`, `…logsLibraryAccessDeniedAsForbiddenDenial` | ✔ |
| AC12 | T3 | `LibraryClientAssignmentContractTest.readerRoleCountAcrossClientsIsReconciled` und `LibraryClientAssignmentPostgresContractIT.readerRoleCountAcrossClientsIsReconciled` (2→1→0, beide Stores); `LibraryClientAssignmentInMemoryContractTest.serializesReaderReconciliationAcrossConcurrentAssignments` (deterministisch über den Hook, Gegenprobe Sperre entfernt: rot); Administrator-Erkennung: `…administratorQueriesHideTechnicalAccountAndDetectAdministrators` (beide Stores) | ✔ |
| AC13 | T3, T1, T1 (Frontend) | `LibraryClientAssignmentContractTest.partialReaderGrantAndRevokeFailuresAreHealedByRetry` (Fehlerinjektion im Produktionsadapter, danach Wiederholung = `CHANGED`); `ManagerAssignmentServiceTest.incompleteAssignmentYields503AndLogsFailed`; `ManagersPage.test › behält nach ASSIGNMENT_INCOMPLETE die Auswahl trotz aktualisierter Kandidatenliste und wiederholt denselben Request` | ✔ (Grenze: Wiederanlauf nach Seitenwechsel, siehe Backlog) |
## Annahmen und offene Fragen

- Beantwortet (`design-zuordnung.md` E1 bis E4, E7): 422 `USERNAME_UNKNOWN` im Body, 403 für alle Nicht-Administratoren auch bei fremdem Mandanten, Administrator-Erkennung über `PERMISSION_GRANT` an der Wurzel, Teilausfall per Wiederanlauf ohne Rücknahme. Ursprüngliche Fragen: Ein Benutzer im Anfragekörper, der nicht existiert: 422 `USERNAME_UNKNOWN` am Feld (hier angenommen), `USER_NOT_FOUND` nur bei Benutzer in der Adresse (US-2.13). Bestätigen.
- Frage `@architect`: Nicht-Administratoren erhalten auf Manager-Zuordnung immer 403 (Funktion ist nicht objektbezogen; S-AUTH), auch bei fremdem Mandanten; das weicht von „fremder Mandant = 404“ (design.md 2.4) bewusst ab. Bestätigen.
- Frage Auftraggeber: Gilt „Administrator nicht Manager“ für jeden Administrator (Annahme, design.md) oder nur für das eigene Konto (Wortlaut der Entscheidung 4)? Ob die Benutzerabfrage Administratoren erkennbar macht, damit sie nicht angeboten werden, bestätigt `@architect`; sonst bleibt AC6 der Weg.
- Entscheidung Auftraggeber 2026-12-06 (K13): US-2.8 entfällt (keine eigene Benutzerdatenhaltung der Anwendung); Manager erhalten die Leserolle an der Wurzel. Frage `@architect`: Teilausfall AC13 per Wiederanlauf (angenommen) oder zusätzlich best-effort-Rücknahme der Berechtigung; die Oberfläche zeigt in beiden Fällen keinen Zwischenzustand als Erfolg.
- Welche Ablehnungen das Protokoll aufnimmt, legt US-2.10 fest; AC11 gleicht sich an.
- Annahme: Mandant ohne Manager ist erlaubt. Der Mandantenname in der Adresse ändert sich beim Umbenennen (US-2.11).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | Muster Zuordnung, ausführlich |
| Draft (geändert) | 2026-12-06 | K13: Leserolle statt US-2.8 (AC2, AC7, AC12, AC13); Abhängigkeit 2.8 durch 2.7 ersetzt |
| In Progress (**Beginn**) | 2026-12-06 23:27 | Prüftabelle auf Ebenen T1 bis T3 umgestellt (R2), Codes laut design-zuordnung.md |
| Done (**Commit**) | siehe git log | Review mit zwei hohen Befunden (Schutz ohne Test), beide behoben |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | siehe Etappenprotokoll (Beginn 23:27); davon rund 40 Minuten nach der Kürzung der Abläufe (Rauchtest-Diagnose 18 min, Nachbesserung 6 min, Wellenlauf 8 min) |
| Zeilen der Story-Datei | ca. 100 |
| Eigene AC | 13 |
| Standardkriterien | 10 |
| Agentenübergaben | 13 (Architekt vorab; B1, F1, B2, F2, B3, B4, Rauchtest, Review, Frontend-Nachbesserung, ein abgebrochener Backend-Nachbesserungsauftrag, Rauchtest-Diagnose, Backend-Nachbesserung) |
| Im Browser gefundene Mängel | 0 Anwendungsmängel; 1 Skriptfehler (Administrator landet nach dem Login auf /), 1 ungeklärter einmaliger Hänger beim Abmelden |

## Review-Befunde (Backlog, nicht blockierend)

- M3: Nach ASSIGNMENT_INCOMPLETE heilt die Wiederholung nur, solange die Auswahl im Feld steht. Nach Neuladen der Seite steht der Benutzer als Manager in der Liste, aber nicht mehr in den Kandidaten; erst US-2.13 (Entziehen und neu zuordnen) bietet den Umweg. Eine „Reparieren“-Aktion wäre eine eigene Story.
- Niedrig: econcileReaders ohne Aufrufer und ohne Test (kommt mit US-2.29); evokeManager-Zweige gehören zu US-2.13; esolveUser außerhalb des 	ry (Benutzer zwischen Prüfung und Zuordnung gelöscht: 500 statt 422, kleines Zeitfenster); getUsers() wird dreimal je Zuordnung geladen (akzeptiert in E2); ClientRef.role fest MANAGER; die Konsolenwarnung zu HTMLCanvasElement.getContext() stammt aus jsdom/axe.
- Offen: F1 Datenschutz (jeder Manager sieht alle Anmeldenamen), F2 weitere Administratoren; ein einmaliger, nicht reproduzierter Hänger beim Abmelden im Rauchtest (kein Logout-Request, keine Exception im Backendlog).