# US-Z1.2: Bestandsmigration der Prüfer und Prüfer-Lesepfad „Prüfrecht UND Sicht-Recht“

- **Status:** Done
- **Etappe:** Z1 Zugehörige je Mandant
- **Priorität:** Must – ohne Migration wären alle bestehenden Prüfer nach der Verschärfung ausgesperrt; ohne die Verschärfung könnte ein Prüfer ohne Zugehörigkeit weiterarbeiten.
- **Abhängigkeiten:** US-Z1.1 (Rolle und Recht); Reihenfolge in sich: erst Migration, dann Scharfschalten der strengen Lesepfad-Regel (letzter Schritt des Bootstraps)
- **Größe:** groß (nur Backend, zwei Aufträge: Migration im Bootstrap, Lesepfad; Review Pflicht, weil Bootstrap/Migration und fail-closed-Zugriff; kein Frontend, Rauchtest-Nachweis in Z1.7)
- **Parallelisierbar mit:** keine (Backend-Stories laufen nacheinander; Konfliktstellen: Bootstrap, Mandantenkontext)

> **Abgleich mit `design.md` (2026-12-19):** Rechte und Berechtigungen lassen sich nur in einer Administratorsitzung vergeben (es gibt beim Start keinen Systemkontext). Die Migration läuft deshalb im Bootstrap der Administratorsitzung (ausgelöst durch Administratoranmeldung oder Mandanten-/Zuordnungsaktion), nicht „vor Freigabe des Servers“. Bis zum Abschluss gilt ein **Übergangsmodus**, der sich exakt wie die Vorversion verhält (kein Ausfallfenster für Prüfer und Manager). Die Kriterien AC1 bis AC8 sind entsprechend gefasst; das frühere „Start bricht ab“ entfällt (Annahme P7 neu).

## Story

Als Administrator möchte ich, dass jeder bereits eingetragene Prüfer beim Update automatisch auch Zugehöriger seines Mandanten wird und dass ein Prüfer ohne Zugehörigkeit nie Zugriff hat, damit nach der Einführung der Rolle weder jemand ausgesperrt wird noch ein Prüfer ohne Zugehörigkeit weiterarbeitet.

## Scope

- IN: idempotente Bestandsmigration im Bootstrap (jeder ausdrücklich zugeordnete Prüfer erhält die Rolle „Zugehöriger“ am selben Mandanten); Übergangsmodus bis zum Abschluss; Auslöser Administratoranmeldung und Passwortwechsel des Administrators; Verhalten bei Fehler und Wiederholung; Ausnahmen (Manager, Administratoren); Lesepfad: Prüfer-Zugriff verlangt Prüfrecht UND Sicht-Recht (fail-closed, nur im strengen Modus).
- OUT: Zuordnen und Entziehen durch Administrator oder Manager (Z1.3 bis Z1.5); Migration der Manager (keine, Rollenkomposition aus Z1.1); Rückbau der Wurzelrolle (Z1.6, nutzt denselben Bootstrap); Rauchtest und Daten (Z1.7).

## Gilt

`S-AUTH` (Abweichung AC6: Prüfer ohne Zugehörigkeit erhält 404 `CLIENT_NOT_FOUND`, kein Existenzhinweis, K1), `S-FEHLER-SERVER` (Bootstrapfehler erscheinen nur im Betriebslog, nie in Antworten; ausgenommen 503 `RIGHTS_SETUP_UNAVAILABLE` bei Mandanten-/Zuordnungsaktionen des Administrators)

## Eigene Akzeptanzkriterien

- **AC1 – Bestand wird zugehörig:** Given der Altzustand: Prüfer „dora“ ist ausdrücklich Prüfer von Mandant A und B ohne Zugehörigkeit, Manager „anna“ ist Manager von A und zusätzlich ausdrücklich Prüfer von A (Altfall „Prüfer und Manager“), When der Bootstrap im Administratorkontext durchläuft (Anmeldung des Administrators nach dem Update), Then ist „dora“ ausdrücklich Zugehörige von A und B, „anna“ hat keine ausdrücklich zugewiesene Zugehörigkeit (Manager sind über die Rolle zugehörig, A1), und die Prüferrollen aller sind unverändert.
- **AC2 – Nichts geht verloren:** Given dieselbe Ausgangslage, When der Bootstrap abgeschlossen ist, Then sieht „dora“ A und B unter „Meine Mandanten“ als „Prüfer“ und kann dort wie zuvor arbeiten; „anna“ sieht A als „Manager“.
- **AC3 – Übergangsmodus ohne Ausfall:** Given das Update ist eingespielt und der Bootstrap ist noch nicht abgeschlossen (vor der ersten Administratoranmeldung), When Prüfer oder Manager arbeiten, Then verhält sich die Anwendung wie die Vorversion (Prüfer sehen ihre Mandanten und prüfen, Manager pflegen; niemand ist ausgesperrt); die strenge Regel „Prüfrecht UND Sicht-Recht“ (AC6) gilt erst, nachdem die Migration (und der Rückbau aus Z1.6) vollständig durchgelaufen sind; sie wird als letzter Schritt des Bootstraps scharf. Der Betriebslog nennt die Zahl der ergänzten Zugehörigkeiten und die Dauer (ohne Anmeldenamen).
- **AC4 – Idempotent:** Given die Migration lief, When der Bootstrap erneut läuft (nächste Administratoranmeldung, Neustart), Then ergänzt er nichts, wirft keinen Fehler, verdoppelt keine Rolle und erzeugt keinen Eintrag im Vergabe-Protokoll (kein Handeln einer Person; US-2.10 bleibt unberührt).
- **AC5 – Ausnahmen:** Given ein Prüfer, der Manager desselben Mandanten ist, oder ein Administrator mit Prüferrolle, When migriert wird, Then erhält der Manager keine ausdrückliche Zugehörigkeit; der Administrator erhält keine (P1), der Betriebslog meldet übersprungene Administratoren als Hinweis (nur Zahl); der Bootstrap gelingt.
- **AC6 – Lesepfad fail-closed (strenger Modus):** Given der Bootstrap ist abgeschlossen und ein Prüfer hat keine Zugehörigkeit am Mandanten (Teilausfall, Direktzugriff über die Bibliothek), When er „Meine Mandanten“, die Mandantenadresse oder eine Prüfer-Bereichsadresse (Prüfungen, Prüfprofile lesen) aufruft, Then fehlt der Mandant in der Liste und die Antwort ist 404 `CLIENT_NOT_FOUND`, identisch zu einem nie angelegten Mandanten, ohne Daten; Given ein Prüfer mit Prüfrecht und Sicht-Recht, Then arbeitet er unverändert; Given ein Manager, Then bleibt alles unverändert (Rolle enthält beide Rechte); Given ein Zugehöriger ohne Prüfrecht, Then 403 `FORBIDDEN` auf Prüfer-Bereichsadressen (Z1.1 AC3).
- **AC7 – Fehler im Bootstrap:** Given die Migration scheitert bei der Vergabe an den zweiten von drei Prüfern, When der Bootstrap im Administratorkontext läuft, Then bleibt der Übergangsmodus bestehen (kein Prüfer ist ausgesperrt, die strenge Regel ist nicht scharf); eine Mandanten- oder Zuordnungsaktion des Administrators antwortet 503 `RIGHTS_SETUP_UNAVAILABLE` (nichts angelegt), die Anmeldung des Administrators gelingt trotzdem (der Fehler erscheint nur im Betriebslog mit Schritt und Fehlerart, ohne Namen); die bereits ergänzte Zugehörigkeit bleibt bestehen; When der Bootstrap erneut läuft, Then ergänzt er nur die fehlenden und schaltet die strenge Regel scharf.
- **AC8 – Reihenfolge-Schutz:** Given das Scharfschalten der strengen Regel, Then liegt sie nach der Migration: Ein Ablauf mit Altzustand lässt Prüfer nach dem Bootstrap arbeiten (AC2); ein Test, der die Migration auslässt, ist rot an „Prüfer ausgesperrt“.

## Prüfung

> Testnamen sind Vorschläge. T3 nur wegen Persistenz und Bibliothek: **eine** Methode, die den Altzustand in einer echten Datenbank herstellt und den Bootstrap zweimal ausführt (in der vorhandenen Vertragsklasse, keine neue IT-Klasse). Alles andere T1/T2 (Reihenfolge per Rekorder-Fake, Fehlerinjektion mit Fake, Statuscode des Lesepfads).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T2 | `InspectorAccessHttpSliceTest.inspectorWithoutAssociationGets404LikeMissingClient` (Gegenprobe Sicht-Recht aus der Prüfung entfernt: rot an „404 erwartet“) | ✖ |
| S-FEHLER-SERVER | T1 | `AssociateMigrationTest.bootstrapFailureLogsStepWithoutUsernamesAndKeepsLoginWorking` | ✖ |
| AC1, AC5 | T1 | `AssociateMigrationTest.addsAssociationForExplicitInspectorsExceptManagersAndAdministrators` (Rekorder-Fake der Vergabe) | ✖ |
| AC2, AC4 | T3 | `LibraryClientAccessContractTest.associateMigrationFromLegacyStateIsIdempotent` (Altzustand, Bootstrap zweimal, Zugehörigkeit je Prüfer genau einmal, Prüfer sieht Mandant, kein Protokolleintrag; beide Stores) | ✖ |
| AC3 | T1 | `LibraryClientAccessTest.legacyModeBehavesLikePreviousVersionUntilReferencesAreComplete` (Gegenprobe: strenge Regel vor Abschluss scharf: rot an „Prüfer ausgesperrt“); `AuthServiceTest.administratorLoginTriggersBootstrapWithoutFailingLogin` | ✖ |
| AC6 | T2, T1 | `InspectorAccessHttpSliceTest` (Prüfer mit Prüfrecht ohne Sicht-Recht: Liste ohne Mandant, 404); `MyClientsServiceTest.inspectorNeedsInspectAndViewRights` | ✖ |
| AC7 | T1 | `AssociateMigrationTest.failureMidwayKeepsProgressLegacyModeAndRetryCompletes` (Fehlerinjektion bei der zweiten Vergabe; Übergangsmodus bleibt; Wiederholung ergänzt nur den Rest und setzt die Referenzen als letzten Schritt) | ✖ |
| AC8 | T1 | `AssociateMigrationTest.legacyInspectorKeepsAccessAfterBootstrap` (Gegenprobe Migration ausgelassen: rot an „Prüfer sieht Mandant“) | ✖ |

## Annahmen und offene Fragen

- Annahme P7 (neu, korrigierbar): Ein Fehler in der Bestandsmigration lässt die Anwendung im Übergangsmodus (Verhalten der Vorversion); niemand wird ausgesperrt, die Wiederholung ist idempotent. Das „Start bricht ab“ der ersten Fassung entfällt (technisch nicht umsetzbar, `design.md` Abschnitt 0 und 1 Nr. 5 bis 7).
- Annahme P1: Administratoren erhalten keine Zugehörigkeit; ein Administrator mit Prüferrolle ist ein theoretischer Altfall und bleibt im strengen Modus ohne Zugriff (fail-closed).
- Hinweis Betrieb: Das Fenster zwischen Deployment und erster Administratoranmeldung läuft im Übergangsmodus; die Prüfer-Auswahl des Managers ist dort leer (Kandidaten sind Zugehörige), Anmeldung und Bearbeitung laufen weiter. Die Demo-Anleitung (Z1.7) nennt die Logzeile.
- Frage `@architect`: Laufzeit der Migration mit PostgreSQL bei vielen Mandanten (Spike S6 nur InMemory, R10).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-19 | Product Owner |
| Draft (geändert) | 2026-12-19 | Abgleich mit `design.md`: Bootstrap in der Administratorsitzung mit Übergangsmodus statt „vor Freigabe des Servers“ (AC1, AC3, AC4, AC7, AC8, Prüfung) |
| In Progress (**Beginn**) | 2026-12-19 16:03 | Backend Teil A |
| Done (**Commit**) | siehe git log | Review mit 1 hohen und 2 mittleren Befunden, behoben bzw. belegt; Rest ins Backlog |

## Umsetzungsabweichungen und reale Tests (beim Abschluss)

- **Reale Tests statt der Vorschlagsnamen (T1/T3):** Die Prüftabelle nennt `AssociateMigrationTest`, `LibraryClientAccessTest`, `InspectorAccessHttpSliceTest`. Umgesetzt sind: `LibraryClientAccessContractTest.associateMigrationFromLegacyStateIsIdempotentAndKeepsLegacyAccess` (beide Stores; echter Altzustand: 6 Referenzen, Manager ohne Zugehörigen-Komposition, Mandanten-Allowlist ohne Zugehörigen; Prüfer ohne Zugehörigkeit sehen ihre Mandanten im Übergangsmodus, nach dem Bootstrap explizite Zugehörigkeit, Manager und Administratoren ohne, zweiter Lauf ändert nichts, Fehlerinjektion bei der zweiten Vergabe lässt die Referenzen im Altzustand und die Wiederholung ergänzt nur den Rest); `…inspectorNeedsInspectAndViewWhileManagerAndAssociateRolesRemainDistinct` (strenger Modus, Schnittmenge, `canInspect`, Rangfolge); `…bootstrapRemovesViewFromDirtyInspectorRole`; `AuthServiceTest.administratorLoginAndPasswordChangeTriggerBootstrapButFailuresDoNotChangeAuthenticationResult`; `ClientResolverPostgresIT` (`allIds` des JDBC-Adapters).
- **AC6, HTTP:** Der 404 für Prüfer ohne Zugehörigkeit folgt aus der Rollenkarte des Adapters; ein Slice-Test mit `FakeClientAccess` wäre eine Trivialität und entfällt (Vertragstest ist die richtige Ebene).
- **AC4, Protokoll:** „Kein Eintrag im Vergabe-Protokoll“ ist strukturell gesichert (der Adapter kennt `assignment_log` nicht); die nie fehlschlagende Test-Assertion wurde entfernt.
- **Gegenproben (Orchestrator, Wrapper mit Hash-Wiederherstellung, je rot an der erwarteten Assertion):** G1 Migration entfernt („Prüfer hat explizite Zugehörigkeit“), G2 Legacy-Zweig entfernt („Prüfer sieht Mandant … im unveränderten Legacy-Modus“), G3 Migration vor die Manager-Komposition („Manager erhält keine ausdrückliche Zugehörigkeit“), G4 Migration vor die Allowlist („Bestandsmigration muss nach der Client-Allowlist laufen…“), G5 Schnittmenge entfernt, G6 `canInspect` ohne Sicht-Recht.
- **Sporadischer Server-Slice-Fehler (vorbestehend):** In der vollen Suite scheitert gelegentlich genau ein `*HttpSliceTest` mit `IOException: HTTP/1.1 header parser received no bytes` (Windows: Verbindung softwaregesteuert abgebrochen). Basisvergleich auf einer Kopie von HEAD 8a4e0db: dasselbe in 2 von 3 Läufen (`CheckElementHttpSliceTest`, `CheckEntryHttpSliceTest`); die betroffene Klasse einzeln 3 von 3 grün. Nicht durch Z1.2 verursacht; Backlog.
- **Backlog aus dem Review:** M3 Laufzeit der Migration bei vielen Mandanten (2N+1 Graphladungen, Messung gegen PostgreSQL), N1 zwei Vertragsmethoden laufen auch als T3, N3 Logzeilen ohne Test, N5 Zeitfenster Prüfer-Vergabe während der Migration, N6 `LibraryClientAccess` 426 Zeilen (Auslagerung `AssociateMigration`).

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | siehe `orchestration-summary.md` (Beginn 16:03; ca. 2,5 h verloren durch Handarbeit des Entwicklers an Gegenproben) |
| Zeilen der Story-Datei | ca. 100 |
| Eigene AC | 8 |
| Standardkriterien | 2 |
| Agentenübergaben | 8 (Backend A (abgebrochen), Orchestrator-Gegenproben, Backend B, Suite-Reparatur, Review, Nachbesserung, Orchestrator-Läufe) |
| Im Browser gefundene Mängel | n. p. (kein Frontend) |
| Laufzahlen | siehe Etappenprotokoll |
