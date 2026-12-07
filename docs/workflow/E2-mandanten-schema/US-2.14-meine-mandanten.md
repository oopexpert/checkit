# US-2.14: Meine Mandanten und Mandantenkontext

- **Status:** Done | **Etappe:** E2 Mandanten und Schema | **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Priorität:** Must – Zugangsweg zu allen Schema-Seiten und zur Prüfer-Zuordnung. **Abhängigkeiten:** US-2.5, US-2.12
- **Parallelisierbar mit:** US-2.13 (Konfliktstellen: Navigation, Routen, Sprachdatei)

## Story

Als Manager oder Prüfer möchte ich sehen, welchen Mandanten ich zugeordnet bin, und einen Mandanten als Arbeitskontext öffnen, damit ich nur dort arbeite, wo ich Rechte habe, und fremde Mandanten nicht wahrnehme.

## Scope

- IN: Navigationspunkt „Meine Mandanten“ (Manager, Prüfer), Liste mit Rolle je Mandant, Mandantenübersicht als Arbeitskontext mit Bereichen je Rolle; Verhalten bei fehlendem Recht. OUT: Inhalte der Bereiche (US-2.15, 2.17 ff.); Mandantenliste des Administrators (US-2.9); Prüfungen (spätere Etappen).

## Gilt

`S-AUTH` (Abweichung AC3), `S-CSRF` (n. p., nur Lesen), `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `CLIENT_NOT_FOUND`, Rückweg „Meine Mandanten“)

## Eigene Akzeptanzkriterien

- **AC1 – Liste:** Given ein Benutzer mit Zuordnungen, When er „Meine Mandanten“ öffnet, Then sieht er genau seine Mandanten alphabetisch mit Rolle als Text („Manager“ oder „Prüfer“; wer Manager ist, erscheint nur als „Manager“), die Zahl mit Bezugswort („3 Mandanten“), `h1` fokussiert, keine Kennungen; ohne Zuordnung: „Ihnen ist noch kein Mandant zugeordnet. Der Administrator oder ein Manager ordnet Sie zu.“
- **AC2 – Kontext:** Given die Liste, When ein Mandant gewählt wird (Link mit eigener Adresse aus dem Mandantennamen), Then zeigt die Übersicht `h1` mit dem Mandantennamen und für Manager die Bereiche „Prüfer“, „Kategorien“, „Prüfmerkmaltypen“, „Prüfobjekte“ (höchstens zwei Ebenen: Übersicht, Bereichsseite; Mandant ist kein Tab); jede Bereichsseite zeigt den Mandanten als Rücklink, der Wechsel zwischen Mandanten läuft über die Liste.
- **AC3 – Fremde Mandanten wirken nicht vorhanden:** Given ein Mandant existiert, der Benutzer ist nicht zugeordnet (oder wurde entzogen), When er dessen Adresse oder Bereichsadresse aufruft, Then ist die Antwort in Inhalt und Form dieselbe wie bei einem nie angelegten Mandanten (404 `CLIENT_NOT_FOUND`, „Dieser Mandant existiert nicht mehr.“ mit Rückweg); der Mandant fehlt in Liste, Auswahlen und Meldungen. Abweichung von S-AUTH: hier 404 statt 403, weil die Rechteprüfung am Mandanten hängt (design.md 2.4).
- **AC4 – Rolle begrenzt Bereiche:** Given ein Prüfer, When er die Übersicht öffnet, Then sieht er keine Manager-Bereiche, und die Bereichsadressen ergeben 403 `FORBIDDEN` („Keine Berechtigung“); der Administrator hat keinen Punkt „Meine Mandanten“ und sieht dort keine Fachdaten.
- **AC5 – Unvollständige Rechtegrundlage:** Given die Rechte-Grundausstattung fehlt, When „Meine Mandanten“ geöffnet wird, Then leere Liste statt Fehler und kein Zugriff auf Mandanten (nichts wird freigegeben).

## Prüfung

Zahlen wie US-2.13 (gemeinsamer Lauf). T3 nur: je eine neue Methode `LibraryClientAccessContractTest.myClientRolesUseManageAndInspectRightsAndFailClosedWithoutReferences` (beide Stores) und `ClientRepositoryIT.findByIdsReturnsOnlyMatchingClientsAndAcceptsEmptyInput`.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T1, T2, T1 (Frontend) | `MyClientsServiceTest.administratorIsRejectedBeforePermissionAndRepositoryReads`; `MyClientsHttpSliceTest.sessionAndAdministratorAndPasswordChangeBoundariesAreEnforced`, `…passwordChangeRequiredAdministratorHasConsistentLoginAndSessionPermissions`; `RouteInventoryTest`; `router.test › schützt Meine Mandanten ohne myClients und bietet die Navigation nur mit diesem Recht` | ✔ |
| S-CSRF | – | n. p. (nur Lesen) | n. p. |
| S-FEHLER-SERVER | T1 (Frontend) | `MyClientsPage.test › zeigt einen sicheren Fehler und lädt nach Erneut versuchen erneut` | ✔ |
| S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `MyClientsPage.test › zeigt Laden, Anzahl, Rollen als Text, keine IDs und ausschließlich Übersichtslinks mit h1-Fokus`; Rauchtest „Managerliste“, „Übersicht“ | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `MyClientsPage.test` und `ClientOverviewPage.test`; Rauchtest 320 px (Liste und Übersicht) | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend), T4 | `MyClientsHttpSliceTest.foreignAndMissingClientAreIndistinguishable`; `ClientOverviewPage.test › zeigt den Prüferhinweis und stellt bei 404 den Rückweg bereit`; Rauchtest „fremder Mandant“ | ✔ |
| AC1, AC2 | T1, T2, T1 (Frontend), T4 | `MyClientsServiceTest.listsOnlyAssignedClientsWithManagerPrecedenceAndGermanOrdering`, `…emptyAssignmentsProduceEmptyList`; `MyClientsHttpSliceTest.listsAssignedClientsAndReturnsMemberContextWithoutIds`; `MyClientsPage.test`; `ClientOverviewPage.test › zeigt den kanonischen Namen, Rolle, …`; Rauchtest | ✔ (Bereiche: siehe Abweichung) |
| AC3 | T2 | `MyClientsHttpSliceTest.foreignAndMissingClientAreIndistinguishable` (Status, Content-Type und Body ohne `requestId`; Gegenprobe fremder Mandant 403: rot) | ✔ |
| AC4 | T2, T1 (Frontend) | `MyClientsHttpSliceTest` (Administrator 403 auf beiden Routen); `ClientOverviewPage.test › filtert Registryeinträge nach Rolle`; `router.test › Administrator sieht Mandanten, nicht Meine Mandanten` | ✔ (Teil) |
| AC5 | T3, T2 | `LibraryClientAccessContractTest.myClientRolesUseManageAndInspectRightsAndFailClosedWithoutReferences` (Gegenprobe Fail-closed entfernt: rot); `MyClientsHttpSliceTest.missingPermissionReferencesFailClosedToEmptyListAnd404` | ✔ |
| Daten | T3 | `ClientRepositoryIT.findByIdsReturnsOnlyMatchingClientsAndAcceptsEmptyInput` | ✔ |

**Abweichung (bewusst):** AC2 und AC4 verlangen die Bereiche „Prüfer“, „Kategorien“, „Prüfmerkmaltypen“, „Prüfobjekte“ und 403 auf Bereichsadressen. Diese Seiten existieren erst mit US-2.15, 2.17 ff.; die Übersicht rendert die Bereiche aus der Registry `clientAreas.ts` (Rollenfilter getestet mit einem Testeintrag) und zeigt bis dahin „Hier gibt es noch keine Bereiche.“ bzw. für Prüfer den Hinweis. Jede Bereichsstory trägt ihren Eintrag ein und ergänzt das Kriterium „erscheint in der Übersicht“ (Design 6, Abschnitt Mandantenkontext).
## Annahmen und offene Fragen

- Frage Auftraggeber/`@architect`: Was sieht ein Prüfer in E2 im Mandanten (Prüfungen kommen später)? Annahme: nur den Hinweis „Für Prüfer gibt es hier noch keine Bereiche.“; kein Lesezugriff aufs Schema.
- Frage UX: „Meine Mandanten“ heißt auch beim Benutzer mit nur einem Mandanten so (kein Direktsprung). Annahme: ja.
- Hinweis (K13, 2026-12-06): Die Leserolle „User Directory Reader“ des Managers (US-2.12) hat keinen Einfluss auf Liste, Rolle oder Bereiche dieser Story und erscheint hier nirgends.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | schlank, Muster US-2.12 |
| In Progress (**Beginn**) | 2026-12-07 02:09 | Prüftabelle auf Ebenen (R2) |
| Done (**Commit**) | siehe git log | gemeinsamer Commit mit US-2.13; Review mit 0 kritischen/hohen, 3 mittleren Befunden (behoben) |

## Messung

| Zeit bis Commit | Zeilen | Eigene AC | Standardkriterien | Übergaben | Mängel im Browser |
|---|---|---|---|---|---|
| Aufträge: Backend 20:30 min, Frontend 3:44 min, Korrektur 2:57 min, Review-Handgriffe 4:19 min und 3:09 min, Skriptfehler 1:20 min; Wellenlauf 265 s Backend plus zwei Rauchtest-Läufe (je rund 1 min) | ca. 75 | 5 | 7 | 6 (Backend, Frontend, Korrektur, Review, zwei Nachbesserungen, Skript) | 0 Anwendungsmängel; 3 Skriptfehler (Wartebedingung Pfad statt Element, Boolesch, veraltete Klickposition nach Viewport-Wechsel) |

## Review-Befunde (gemeinsam mit US-2.13)

- Behoben: M1 (DELETE-404-Code, siehe US-2.13), M2 (AuthController: unnötige Änderung am Passwortwechsel-Zweig, /login und /session widersprachen sich; jetzt Test), M3 (myClientRoles: Ausnahme wird mit Klassenname als WARN geloggt, Verhalten fail-closed unverändert).
- Eigener Fund des Orchestrators: Eine feste equestId  0000000 für alle CLIENT_NOT_FOUND-Antworten (eingeführt, um Bodies „byte-gleich“ zu machen) nähme die Korrelation im Betriebslog; zurückgenommen, der Test normalisiert die equestId.
- Backlog: ClientAccessService.myClientRoles ohne Aufrufer in Produktion (kann entfallen); orMember wiederholt Prüfungen.