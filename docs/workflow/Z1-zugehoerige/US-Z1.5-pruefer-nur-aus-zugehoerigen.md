# US-Z1.5: Manager vergibt die Prüferrolle nur an Zugehörige seines Mandanten

- **Status:** Done (Rauchtest und Seed in Z1.7)
- **Etappe:** Z1 Zugehörige je Mandant
- **Priorität:** Must – das ist der Zweck des Vorhabens: Der Manager sieht und wählt nur noch Benutzer seines Mandanten.
- **Abhängigkeiten:** US-Z1.3 (Zugehörige existieren), US-Z1.2 (Prüfer ohne Zugehörigkeit hat keinen Zugriff), US-2.15, US-2.16 (Seite „Prüfer“)
- **Größe:** groß (Backend, Frontend, Rauchtest getrennt; Review Pflicht, weil neue Quelle der Kandidaten über die Bibliothek (Datenschutz, neue Nutzungsart) und neue Fachregel; Seed-Anpassung nötig)
- **Parallelisierbar mit:** US-Z1.4 im Frontend (Backend-Aufträge nacheinander; Konfliktstellen: Sprachdatei, Routen, `dataset`/`seed`)

## Story

Als Manager möchte ich nur Zugehörige meines Mandanten als Prüfer eintragen können, damit ich keine Benutzer sehe oder auswähle, die nichts mit meinem Mandanten zu tun haben.

## Scope

- IN: Kandidaten der Auswahl auf der Seite „Prüfer“ (nur Zugehörige dieses Mandanten ohne ausdrückliche Prüferrolle, ohne Manager); Fachfehler „kein Zugehöriger“ und „Manager“; Hinweis, wenn der Mandant keine Zugehörigen hat; Fehlerzustand der Auswahl ohne Bezug zur Leserolle; Entzug der Prüferrolle lässt die Zugehörigkeit bestehen; Protokoll; Wettlauf mit dem Entzug der Zugehörigkeit; Seed-Anpassung und Rauchtest-Abschnitt.
- OUT: Zuordnung von Zugehörigen (Z1.3); Entzug der Zugehörigkeit (Z1.4); Rückbau der Wurzelrolle (Z1.6, erst danach ist die Leserolle weg); eine Zugehörigenliste für den Manager (nicht vorgesehen, P8).
- **Ersetzt** aus US-2.15: AC3 (Manager als Prüfer zuordenbar, A3), AC7 (Auswahl aus allen sichtbaren Benutzern), AC9 (Manager ohne Leserolle); aus US-2.16: AC1 Teilsatz „Mandant ist für ‚bob‘ nicht mehr sichtbar“ und AC5 Teilsatz zur Leserolle. Die E2-Stories bleiben unverändert (Fortschreibung statt Umschreiben).

## Gilt

`S-AUTH` (Recht: Mandant pflegen; fremder Mandant 404 `CLIENT_NOT_FOUND`, Prüfer, Zugehöriger und Administrator 403 `FORBIDDEN`), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `CLIENT_NOT_FOUND`), `S-LOESCHEN-DIALOG` (Entzugsdialog, geänderter Text AC8). Seitenaufbau, Neu-Kennzeichnung, Pflichtauswahl wie US-2.15.

## Eigene Akzeptanzkriterien

- **AC1 – Kandidaten nur Zugehörige:** Given ein Manager im Bereich „Prüfer“ von A, When er die Auswahl „Benutzer“ öffnet, Then bietet sie nur Anmeldenamen von Zugehörigen von A an, die nicht ausdrücklich Prüfer von A sind; nicht angeboten werden Manager (auch er selbst, A3), Benutzer ohne Zugehörigkeit zu A, Zugehörige anderer Mandanten und technische Konten; es erscheinen nur Anmeldenamen, keine Zahl oder Kennung, auch nicht in Antworten und Adressen; Benutzer, die zu keinem seiner Mandanten gehören, erscheinen nirgends.
- **AC2 – Zuordnen:** Given der Zugehörige „emil“, When der Manager ihn als Prüfer zuordnet, Then ist „emil“ Prüfer von A und bleibt Zugehöriger, steht mit Rolle „Prüfer“ in der Liste („Neu zugeordnet“, Feld geleert, Fokus wie US-2.15), kann Prüfungen von A beginnen und hat sonst kein Recht (Manager-Seiten 403 `FORBIDDEN`); mehrere Prüfer sind möglich.
- **AC3 – Kein Zugehöriger (ein Fehlerbild):** Given der Anmeldename gehört keinem Zugehörigen von A (Zugehörigkeit zwischenzeitlich entzogen, Benutzer außerhalb des Mandanten, nicht vorhandener Benutzer), When der Manager zuordnet, Then 409 `ASSOCIATE_REQUIRED`, am Feld „<Name> gehört nicht zu diesem Mandanten. Der Administrator ordnet Benutzer dem Mandanten zu.“, Fokus im Feld, Auswahl und Liste aktualisiert, nichts vergeben; die Antwort ist für „existiert außerhalb“ und „existiert nicht“ identisch (der Manager erfährt nicht, ob ein Anmeldename im System vorkommt, P9). Groß-/Kleinschreibung ergibt denselben Benutzer.
- **AC4 – Manager:** Given der Anmeldename gehört einem Manager von A (auch der eigene), When zugeordnet wird, Then 409 `INSPECTOR_VIA_MANAGER` („<Name> ist Manager und hat das Prüfrecht über diese Rolle.“), nichts vergeben, Protokolleintrag `DENIED`. Bereits ausdrücklich Prüfer: 409 `ASSIGNMENT_ALREADY_EXISTS`. Bestehende Prüferlisten-Einträge „Prüfer und Manager“ bleiben bestehen und entziehbar (US-2.16 AC2, P10).
- **AC5 – Hinweis ohne Zugehörige:** Given A hat keine Zugehörigen (nur Manager), When der Manager die Seite öffnet, Then steht vor dem Feld der Hinweis „Diesem Mandanten sind noch keine Zugehörigen zugeordnet. Der Administrator ordnet Benutzer zu; danach können Sie sie hier als Prüfer eintragen.“ (kein Fehler, nicht der Zustand „Kein passender Benutzer gefunden“); Given alle Zugehörigen sind schon Prüfer, Then steht dort „Alle Zugehörigen sind bereits Prüfer.“; Given ein Filtertext passt nicht, Then „Kein passender Benutzer gefunden“; die Prüferliste bleibt sichtbar, das Feld bleibt erreichbar, „Prüfer zuordnen“ bleibt bedienbar (ohne Wahl: Pflichtfehler wie US-2.12 AC5).
- **AC6 – Fehler beim Laden der Auswahl:** Given das Laden der Kandidaten scheitert, When die Auswahl bedient wird, Then erscheint am Feld „Die Benutzerauswahl konnte nicht geladen werden.“ mit „Erneut versuchen“ (ohne Verweis auf den Administrator); es wird nichts zugeordnet und keine Benutzerdaten werden offengelegt; die Prüferliste bleibt sichtbar. Der frühere Fehlerzustand `USER_SELECTION_UNAVAILABLE` entfällt.
- **AC7 – Prüfer entziehen lässt die Zugehörigkeit bestehen:** Given „bob“ ist Prüfer und Zugehöriger, When der Manager ihm die Prüferrolle entzieht (Dialog: „bob kann Klinik Nord nicht mehr prüfen. Der Zugriff als Zugehöriger bleibt bestehen.“), Then fehlt „bob“ in der Liste (Zahl aktualisiert), Fokus auf der Auswahl, „bob“ sieht den Mandanten weiter (jetzt als „Zugehöriger“, nicht 404), „bob“ steht wieder in der Auswahl; Prüfungen sind ihm nicht mehr möglich.
- **AC8 – Wettlauf mit dem Entzug der Zugehörigkeit:** Given der Manager ordnet „emil“ als Prüfer zu, während der Administrator „emil“ die Zugehörigkeit entzieht (Z1.4), When beide abgeschlossen sind, Then gilt entweder „weder Zugehöriger noch Prüfer“ oder „Zugehöriger und Prüfer“, nie „Prüfer ohne Zugehörigkeit“; Prüfung der Zugehörigkeit und Vergabe der Prüferrolle liegen unter derselben Sperre wie die Kaskade aus Z1.4 (eine Anwendungsinstanz, P13; das Restfenster mehrerer Instanzen ist benannt, der Lesepfad aus Z1.2 hält den Zugriff fail-closed).
- **AC9 – Protokoll:** Given Zuordnung oder Ablehnung, Then Eintrag Rolle Prüfer, Zuordnen, `SUCCESS`, Handelnder ist der Manager; bei AC3 und AC4 `DENIED` mit Grund (`ASSOCIATE_REQUIRED`, `INSPECTOR_VIA_MANAGER`), bei Störung `FAILED`; Pflichtauswahl erzeugt keinen Eintrag.
- **AC10 – Mandantengrenze und Rollen (API-Ebene):** Given ein Manager von A, When er Kandidaten oder Prüfer von Mandant B (existiert) oder eines nicht vorhandenen Mandanten liest oder zuordnet, Then identische 404-Antwort `CLIENT_NOT_FOUND`; Prüfer, Zugehöriger und Administrator erhalten 403 `FORBIDDEN`. Die Obergrenze bleibt: Der Manager kann über die Schnittstelle weder Manager noch Zugehörige vergeben (403 `FORBIDDEN`, nichts entsteht).
- **AC11 – Daten und Seed:** Given die Datenbasis des Rauchtests, When sie neu erzeugt wird, Then ordnet das Skript jedem Prüfer der Daten zuerst die Zugehörigkeit zu (über die Administrator-Schnittstelle) und danach die Prüferrolle (über den Manager); der Abzug wird neu erzeugt und `verify-dataset.mjs` ist grün.

## Prüfung

> Testnamen sind Vorschläge. T3 nur für die neue Bibliotheksnutzung „Benutzer mit Sicht-Recht am Mandanten abfragen (Manager-Kontext, ohne Wurzelrecht)“ gegen den echten Store (Spike S1 belegt nur InMemory): **eine** Methode `LibraryClientAccessContractTest.managerListsClientAssociatesWithoutRootRight` (beide Stores) in der vorhandenen Klasse. Keine neue IT-Klasse. Gegenproben (Restkontingent 2): (1) Zugehörigkeitsprüfung in der Zuordnung entfernt (AC3), (2) Sperre in AC8 entfernt (deterministisch über den Hook).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `ClientContextResolverTest.managerContextChecksRoleBeforeLookup…` (bestehend, erweitert um Zugehörigen und Prüfer); `InspectorHttpSliceTest.requiresManagerAndHidesForeignClientEquallyWithMissing` (Zugehöriger 403), `…authorizationAndCsrfPrecedeBodyParsing`; `RouteInventoryTest` | ✖ |
| S-DOPPELKLICK, S-FEHLER-SERVER | T1 (Frontend) | `InspectorsPage.test › verhindert Doppelklick und sendet nur einen Zuordnungsrequest` (bestehend), `› meldet Fehler am Auslöser` | ✖ |
| S-FOKUS-SEITENWECHSEL, S-FOKUS-FEHLER | T1 (Frontend), T4 | `InspectorsPage.test` (Fokus, Pflichtfehler, neue Feldfehler); Rauchtest `US-Z1.5` | ✖ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `InspectorsPage.test` (Hinweis, Fehlerzustand); Rauchtest 320 px | ✖ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `InspectorHttpSliceTest` (404 `CLIENT_NOT_FOUND`, `ASSIGNMENT_NOT_FOUND`); `InspectorsPage.test › zeigt bei 404 einen Rückweg` | ✖ |
| S-LOESCHEN-DIALOG | T1 (Frontend), T4 | `InspectorsPage.test › bestätigt den Prüferentzug mit neuem Text (Zugehörigkeit bleibt)`; Rauchtest „Prüfer entziehen“ | ✖ |
| AC1, AC10 | T3, T2, T1 (Frontend) | `LibraryClientAccessContractTest.managerListsClientAssociatesWithoutRootRight`; `InspectorHttpSliceTest.candidatesAreOnlyAssociatesWithoutManagersAndInspectors`, `…foreignClientEquallyWithMissing`; `InspectorAssignmentServiceTest` (Obergrenze); `InspectorsPage.test` | ✖ |
| AC2 | T2, T1 (Frontend), T4 | `InspectorHttpSliceTest` (Zuordnung eines Zugehörigen, danach Prüfungsroute 200, Manager-Route 403); Rauchtest „Zugehörigen als Prüfer zuordnen“ | ✖ |
| AC3, AC4, AC9 | T1, T2, T1 (Frontend) | `InspectorAssignmentServiceTest.nonAssociateIsRejectedWithIdenticalOutcomeForUnknownAndForeignUsers` (Gegenprobe 1), `…managerIsDeniedAndRecorded`, `…recordsSuccessDeniedAndFailed`; `InspectorHttpSliceTest` (409 `ASSOCIATE_REQUIRED`, 409 `INSPECTOR_VIA_MANAGER`, 409 `ASSIGNMENT_ALREADY_EXISTS`); `InspectorsPage.test` | ✖ |
| AC5, AC6 | T1 (Frontend), T4 | `InspectorsPage.test › zeigt den Hinweis ohne Zugehörige, den Zustand alle bereits Prüfer und den Ladefehler mit Erneut versuchen`; Rauchtest „Mandant ohne Zugehörige“ | ✖ |
| AC7 | T2, T1 (Frontend), T4 | `InspectorHttpSliceTest` (nach Entzug der Prüferrolle: Meine Mandanten des Benutzers zeigt „Zugehöriger“); `InspectorsPage.test`; Rauchtest | ✖ |
| AC8 | T1 | `InspectorAssignmentServiceTest.assignmentSerializesWithAssociateRevoke` (Hook, Gegenprobe 2) | ✖ |
| AC11 | T4 | `scripts\smoke\verify-dataset.mjs` (Zugehörigkeit je Prüfer), Seed-Lauf | ✖ |

## Annahmen und offene Fragen

- Annahme A3 (Orchestrator): Der Manager ist kein Kandidat (Z4/A3); US-2.15 AC3 wird dadurch ersetzt.
- Annahme P8: Der Manager sieht die Zugehörigen nur als Kandidaten der Prüfer-Auswahl; eine eigene Zugehörigenliste für den Manager gibt es nicht (Datenschutz minimal).
- Annahme P9: Ein Manager darf nicht erkennen, ob ein Anmeldename außerhalb seiner Mandanten existiert; AC3 liefert deshalb ein einheitliches Fehlerbild, `USERNAME_UNKNOWN` entfällt für den Manager-Kontext.
- Annahme P10: Bestehende ausdrückliche Prüfer-Manager-Einträge bleiben unverändert.
- Annahme P13: Eine Anwendungsinstanz genügt (Strategie A6); die Sperre gilt innerhalb der JVM.
- Frage `@architect`: Kandidatenabfrage mit „Sicht-Recht am Mandanten“ und das nötige Leserecht des Managers am Mandanten (Spike S1: `getUsersWithAuthority`); Laufzeit mit PostgreSQL (R10, Spike S6 nur InMemory).
- Hinweis Reihenfolge: Die Leserolle des Managers bleibt bis Z1.6 bestehen; diese Story nutzt sie nicht mehr.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-19 | Product Owner |
| In Progress (**Beginn**) | 2026-12-19 22:00 | Backend (erster Auftrag gab mit nicht kompilierendem Stand auf; zweiter Entwickler schloss ab) |
| Done (**Commit**) | siehe git log | Review mit 1 hohem (Fake-Fehler, rote Suite) und 2 mittleren Befunden, behoben; Rauchtest und Seed (AC11) in Z1.7 |

## Umsetzungsabweichungen und reale Tests (beim Abschluss)

- **Rauchtest und Seed (AC11, T4) in Z1.7:** Bis dahin bricht der Seed (Prüfer ohne Zugehörigkeit lassen sich nicht mehr zuordnen) und der Rauchtest-Abschnitt `e2-pruefer.mjs` (Zeilen 47, 77, 80: Rolle nach Entzug, Auswahlbezeichnung, dora als Kandidatin) erwartet das alte Verhalten. Beides wird in Z1.7 angepasst; vor Z1.7 kein Release.
- **Reale Tests:** `LibraryClientAssignmentContractTest` (beide Stores) mit `inspectorGrantRejectsNonAssociatesAndChecksManagerBeforeMembership` (unbekannt, fremd und Administrator ergeben dasselbe Fehlerbild; Manager-Vorprüfung), `inspectorGrantSerializesWithAssociateRevocationAndNeverLeavesInspectorAlone` (AC8, hängt an der gemeinsamen Sperre), Legacy-Test (in der InMemory-Klasse); `LibraryClientAccessContractTest.managerListsClientAssociatesWithoutRootRight` (T3: Manager ohne Leserolle und Wurzelrecht); `InspectorAssignmentServiceTest`, `InspectorHttpSliceTest`, `FakeClientAssignmentTest`.
- **Gegenproben (Orchestrator, rot an erwarteter Assertion, Hash gleich):** G2 gemeinsame Sperre entfernt („associate revoke must wait for the inspector grant at the shared lock“), G3 Manager-Vorprüfung entfernt („expected INSPECTOR_VIA_MANAGER but was ASSOCIATE_REQUIRED“), G1b Manager-Vorprüfung nach der Vereinfachung („Expected FieldConflictException … nothing was thrown“). **Nicht rot (kein Schutzwirkung, belegt):** G1 (Zugehörigkeitszeile, redundant zur VIEW-Abfrage) und G4 (Administrator-Filter): `security_admin` hält kein Sicht-Recht am Mandanten und erscheint nie in der VIEW-Halterliste; der Filter ist eine Vorsichtsmaßnahme ohne beobachtbare Wirkung; der Test belegt, dass der Administrator das Fehlerbild „kein Zugehöriger“ bekommt.
- **Fund im Test (PostgreSQL-IT):** Die vom ersten Entwickler angepasste IT bestätigte eine invertierte Assertion (Prüfer-Berechtigung nach Entzug); korrigiert, nicht abgeschwächt (`LibraryClientAssignmentPostgresContractIT`, Lauf grün).
- **Fund Fake:** `FakeClientAssignment.partialAssociateRevokes` ließ die Wiederholung eines DELETE nach Teilausfall 404 liefern; entfernt (Unit-Suite war rot, vom Orchestrator gefunden).
- **Backlog:** AC2-Slice „Prüfungsroute 200, Manager-Route 403“ nur mittelbar (Z1.1/Z1.2), AC7 im Adapter nur durch Konstruktion (kein Adapter-Test `associates` nach `revokeInspector`), `ClientContextResolverTest` für `forManager` mit Zugehörigem/Prüfer, Zugehöriger auf GET `inspector-candidates` nicht eigens getestet, mehrfache Graphladungen je Vergabe (R10).

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | siehe `orchestration-summary.md` (Beginn 22:00) |
| Zeilen der Story-Datei | ca. 100 |
| Eigene AC | 11 |
| Standardkriterien | 11 |
| Agentenübergaben | 8 (Backend 1 (abgebrochen), Backend 2, Frontend, Review, Backend-Nachbesserung, Orchestrator-Läufe) |
| Im Browser gefundene Mängel | n. p. (Rauchtest in Z1.7) |
| In Sandbox/Komponententests gefundene Mängel (auch 0) | 2 (Fake-Wiederholung nach Teilausfall, invertierte IT-Assertion) |
| Laufzahlen | Unit-Suite 552/0 (`z1-5b-unit.log`), ITs 32/0 (`z1-5b-it.log`), Frontend 979/979 (`VERIFY: GRUEN`) |
