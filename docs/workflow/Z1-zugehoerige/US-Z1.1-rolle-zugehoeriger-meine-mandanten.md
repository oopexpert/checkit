# US-Z1.1: Rolle „Zugehöriger“ einrichten, „Meine Mandanten“ zeigt Zugehörige

- **Status:** Done
- **Etappe:** Z1 Zugehörige je Mandant
- **Priorität:** Must – ohne die Rolle und ihr Recht lässt sich kein Benutzer einem Mandanten zuordnen (Z1.3), und die Rollenkomposition Manager enthält Zugehöriger muss vor allen weiteren Stories stehen. Enabler wie US-2.7: das Ergebnis ist erst mit Z1.3 im Browser ausprobierbar, vorher durch Vertragstest und Slice-Test belegt.
- **Abhängigkeiten:** keine (setzt US-2.7, US-2.14 voraus, beide Done)
- **Größe:** groß (Backend in zwei Teilen: Einrichtung/Vertrag, HTTP/Lesepfad; Frontend klein; Review Pflicht, weil neues Recht und neue Rolle im Rechte-Bootstrap; Rauchtest in Z1.7)
- **Parallelisierbar mit:** keine (Rechte-Bootstrap ist Grundlage aller Folgestories; Konfliktstellen: Bootstrap, Sprachdatei)

## Story

Als Administrator möchte ich, dass es je Mandant eine Rolle „Zugehöriger“ gibt, die nur das Recht hat, den Mandanten zu sehen, und dass jeder Manager automatisch dazugehört, damit sich Benutzer einem Mandanten zuordnen lassen, ohne ihnen Fachrechte zu geben.

## Scope

- IN: Rolle „Zugehöriger“ (`ClientAssociate`) mit genau einem Recht „Mandant sehen“ im Rechte-Bootstrap (idempotent, vor jeder Vergabe vollständig); Rollenkomposition „Manager enthält Zugehöriger“ (zusätzlich zu „Manager enthält Prüfer“); Rolle als erlaubte Rolle am Mandanten; Vergabeobergrenze des Managers bleibt exakt „Prüfer“; „Meine Mandanten“ zeigt die Rolle „Zugehöriger“; Mandantenübersicht für Zugehörige (Hinweis, keine Bereiche); Leerzustand von „Meine Mandanten“ ohne den Manager als Zuordnenden; Zugehörige auf Bereichsadressen abgewiesen.
- OUT: Zuordnen und Entziehen (Z1.3, Z1.4); Bestandsmigration der Prüfer und Prüfer-Lesepfad „Prüfrecht UND Sicht-Recht“ (Z1.2); Rückbau der Wurzelrolle (Z1.6); Rauchtest und Daten (Z1.7).

## Gilt

`S-AUTH` (Recht: Mandant sehen; Abweichung: fremder Mandant 404 `CLIENT_NOT_FOUND`, Bereichsadresse für Zugehörige 403 `FORBIDDEN`, siehe AC3), `S-CSRF` (n. p., nur Lesen), `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `CLIENT_NOT_FOUND`, Rückweg „Meine Mandanten“)

## Eigene Akzeptanzkriterien

- **AC1 – Rolle und Recht im Bootstrap:** Given die Rechte-Grundausstattung, When sie hergestellt wird (Bootstrap im Administratorkontext: Anmeldung des Administrators, Mandanten- oder Zuordnungsaktion), Then gibt es die Rolle „Zugehöriger“ mit genau dem Recht „Mandant sehen“ und keinem Recht, Benutzer, Zuordnungen oder Fachdaten des Mandanten zu lesen; sie ist als Rolle am Mandanten erlaubt; die Rolle „Manager“ enthält „Zugehöriger“ und „Prüfer“; die Obergrenze des Managers bleibt exakt {Prüfer}; die Reihenfolge ist Rolle, erlaubte Rolle, Komposition, dann erst Vergabe möglich (nie Vergabe vor Abschluss); mehrfaches Herstellen verdoppelt nichts.
- **AC2 – Manager ohne Migration:** Given ein bestehender Manager (Altzustand ohne Komposition), When die Grundausstattung hergestellt ist, Then sieht er seinen Mandanten weiterhin, „Meine Mandanten“ zeigt ihn als „Manager“, und er hat keine ausdrücklich zugewiesene Rolle „Zugehöriger“.
- **AC3 – Zugehöriger sieht nur den Mandanten:** Given ein Benutzer mit der Rolle „Zugehöriger“ an Mandant A, When er sich anmeldet, Then listet „Meine Mandanten“ A mit der Rolle „Zugehöriger“ und die Mandantenübersicht von A ist erreichbar; Then ergeben Bereichsadressen von A (Prüfer, Kategorien, Prüfmerkmaltypen, Prüfobjekte, Prüfprofile, Prüfungen) 403 `FORBIDDEN` („Keine Berechtigung“) ohne Daten; Then kann er weder Benutzer noch Zuordnungen des Mandanten lesen noch Rollen vergeben (Zugriff verweigert); Then ergibt Mandant B, dem er nicht angehört, dieselbe 404-Antwort `CLIENT_NOT_FOUND` wie ein nie angelegter Mandant.
- **AC4 – Rangfolge der Rolle:** Given ein Benutzer ist Manager von A, Prüfer von B und Zugehöriger von C, When er „Meine Mandanten“ öffnet, Then steht je Mandant genau eine Rolle als Text, die höchste („Manager“, „Prüfer“, „Zugehöriger“); die Zahl trägt ihr Bezugswort („3 Mandanten“); `h1` ist fokussiert; keine Kennungen.
- **AC5 – Übersicht für Zugehörige:** Given ein Zugehöriger öffnet C, Then zeigt die Übersicht die `h1` mit dem Mandantennamen und den Hinweis „Für Zugehörige gibt es hier keine Bereiche.“ (nicht nur farbig, Muster Prüfer-Hinweis), keine Bereichslinks, den Rücklink zu „Meine Mandanten“; kein Eyebrow mit dem Rollenwort.
- **AC6 – Leerzustand:** Given ein Benutzer ohne Zuordnung, When er „Meine Mandanten“ öffnet, Then steht dort „Ihnen ist noch kein Mandant zugeordnet. Der Administrator ordnet Sie zu.“ (ersetzt „Administrator oder ein Manager“ aus US-2.14 AC1: der Manager ordnet keine Benutzer zu).
- **AC7 – Unvollständige Grundausstattung (fail-closed):** Given die Grundausstattung fehlt oder ist unvollständig (weder Zustand der Vorversion noch der neue Zustand ist vollständig; im Übergangsmodus der Vorversion, Z1.2 AC3, arbeiten Manager und Prüfer unverändert), When „Meine Mandanten“ geöffnet wird, Then leere Liste statt Fehler und kein Zugriff auf Mandanten (wie US-2.14 AC5); es wird nichts freigegeben.
- **AC8 – Darstellung:** Given „Meine Mandanten“ und die Übersicht auf 320 px, Then bleiben Inhalte, Rolle als Text und Hinweis erhalten (nur Umbruch); die Rolle wird nie nur farbig vermittelt; es erscheint kein Hinweis auf Rollen, Rechte oder Kennungen.

## Prüfung

> Testnamen sind Vorschläge; der Entwickler trägt die realen Namen beim Abschluss nach. T3 nur für die neue Art der Bibliotheksnutzung (Rolle-in-Rolle-Komposition und Recht „Mandant sehen“ gegen den echten Store): eine Methode in `LibraryClientAccessContractTest` (beide Stores), keine neue IT-Klasse. Statuscodes und Rechteablehnung nie per IT.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T2, T1 (Frontend) | `MyClientsHttpSliceTest` (Zugehöriger: Kontext 200, Bereichsadresse 403, fremder Mandant == fehlender 404); `RouteInventoryTest`; `router.test › Zugehöriger sieht Meine Mandanten, keine Bereichsnavigation` | ✖ |
| S-FEHLER-SERVER, S-FOKUS-SEITENWECHSEL, S-I18N, S-A11Y | T1 (Frontend) | `MyClientsPage.test`, `ClientOverviewPage.test` (axe, `h1`-Fokus, kein hartkodierter Text) | ✖ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `MyClientsHttpSliceTest.foreignAndMissingClientAreIndistinguishable` (erweitert um Rolle Zugehöriger) | ✖ |
| AC1 | T3, T1 | `LibraryClientAccessContractTest.associateRoleHasOnlyViewRightAndManagerContainsIt` (beide Stores; Recht, Komposition, Allowlist, Obergrenze exakt {Prüfer}, zweimal herstellen = unverändert); `ClientAccessBootstrapTest` (Reihenfolge per Rekorder-Fake: Rolle vor Komposition vor Vergabe) | ✖ |
| AC2 | T3 | dieselbe Methode (Altzustand: Manager ohne Komposition, danach Herstellen: Mandant sichtbar, `getPermission(Manager, Zugehöriger)` leer) | ✖ |
| AC3 | T2, T3 | `MyClientsHttpSliceTest` (Rolle Zugehöriger); Lesen von Zuordnungen verweigert: dieselbe T3-Methode (Gegenprobe Recht „Zuordnungen lesen“ in die Rolle gelegt: rot) | ✖ |
| AC4, AC6 | T1, T1 (Frontend) | `MyClientsServiceTest.listsHighestRolePerClient`; `MyClientsPage.test › zeigt höchste Rolle als Text und den neuen Leerzustand` | ✖ |
| AC5 | T1 (Frontend) | `ClientOverviewPage.test › zeigt für Zugehörige Hinweis ohne Bereiche` | ✖ |
| AC7 | T2 | `MyClientsHttpSliceTest.missingPermissionReferencesFailClosedToEmptyListAnd404` (erweitert) | ✖ |
| AC8 | T4 | Rauchtest `US-Z1.3`-Abschnitt (Zugehöriger sieht Meine Mandanten, 320 px), Lauf in Z1.7 | ✖ |

## Annahmen und offene Fragen

- Annahme (Z3, A5): Das Recht „Mandant sehen“ heißt im Code `CHECKIT_CLIENT_VIEW`; ob ein bestehendes Recht wiederverwendet wird, entscheidet `@architect`. Die Bibliothek verlangt für die Benutzerabfrage am Mandanten ein weiteres Leserecht (Spike S3); die Rolle „Zugehöriger“ enthält es bewusst nicht (Datenschutz: Zugehörige sehen einander nicht).
- Frage `@architect`: Reihenfolge und Idempotenz im Bootstrap, wenn Mandanten bereits registriert sind (Allowlist je Mandant), Kennung der Rolle in den Referenzeinträgen.
- Hinweis Strategie: Glossar um „Zugehöriger / `ClientAssociate`“ ergänzen (Mandantenrolle: sieht den Mandanten, sonst nichts); Eintrag macht der Orchestrator oder `@strategist`, nicht diese Story.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-19 | Product Owner, Muster Rollen-Bootstrap |
| In Progress (**Beginn**) | 2026-12-19 14:59 | Backend Teil A |
| Done (**Commit**) | siehe git log | Review mit 1 hohem und 3 mittleren Befunden, alle behoben |

## Umsetzungsabweichungen und reale Tests (beim Abschluss)

- **AC1, Reihenfolge:** Im Code steht die Komposition vor der Freigabe in der Allowlist (sicherer: eine Vergabe vor Abschluss ist ausgeschlossen); die Reihenfolge ist durch `abortAtEachBootstrapCheckpointFailsClosedAndRetryCompletes` (Abbruch nach jedem Checkpoint, Referenzen erst am Ende) belegt. Ein eigener `ClientAccessBootstrapTest` mit Rekorder-Fake entfiel.
- **AC1 bis AC3, Vertrag (T3, beide Stores):** `LibraryClientAccessContractTest.managerHasViewThroughCompositionAndBootstrapCreatesRightsRolesAllowanceAndCeiling`, `managerCannotGrantAssociate`, `repeatedRunChangesNothing`, `removesOfManagerCeilingAndClientAllowanceAreRepairedDespiteCompleteReferences` (u. a. verschmutzte Obergrenze `{Inspector, Associate}` wird auf `{Inspector}` repariert); AC4: `myClientRolesUseManageAndInspectRightsAndFailClosedWithoutReferences` (Rangfolge inkl. Benutzer mit Prüfer- und Zugehörigen-Recht).
- **Schutz Zugehöriger ist kein Prüfer (neu, nicht in der Story):** `ClientContextResolver.forInspector`; Tests `ClientContextResolverTest.inspectorContextAllowsManagerAndInspectorButRejectsAssociateBeforeProtectedWork`, je Dienst `…associateIsRejectedBefore…RepositoryAccess` (`CheckServiceTest`, `CheckLifecycleServiceTest`, `CheckEntryServiceTest`, `CheckProfileServiceTest`), `MyClientsHttpSliceTest.associateCanSeeClientButIsForbiddenFromCheckArea`.
- **AC5, Darstellung:** Für Zugehörige keine Rollenzeile, nur der Hinweis; Manager und Prüfer behalten die bisherige Zeile (Klasse `client-overview-role`).
- **AC8 (320 px):** Rauchtest entfällt hier, gehört zu Z1.3/Z1.7.
- **Backlog aus dem Review (nicht umgesetzt):** AC3-Verhaltenstest „Zugehöriger kann Benutzer und Zuordnungen nicht lesen“ nur als Rolleninhalt belegt; Dienst-Tests für ASSOCIATE nicht für `CheckLifecycleService.complete` und `CheckService.list`; Inspector-Rolle wird bei Abweichung (VIEW enthalten) nicht repariert (Entscheidung in Z1.2).

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | siehe `orchestration-summary.md` (Beginn 14:59) |
| Zeilen der Story-Datei | ca. 90 |
| Eigene AC | 8 |
| Standardkriterien | 8 |
| Agentenübergaben | 7 (Backend A, Backend B, Frontend, Review, Nachbesserung Backend, Nachbesserung Frontend, IT-Lauf Orchestrator) |
| Im Browser gefundene Mängel | 0 (kein Rauchtest in dieser Story) |
| In Komponententests gefundene Mängel | 0; Review-Befunde: Obergrenze fail-open-Fenster (clear+set), Rangfolge ungetestet, Rollenzeile |
| Laufzahlen | Backend-Unit-Suite 521/0 Fehler (Abschluss), `LibraryClientAccessPostgresContractIT` 18/0 (Orchestrator `z1-1-it-orch.log`), Frontend 948/948 (`VERIFY: GRUEN`); Server-Testläufe der Entwickler: 2 |
