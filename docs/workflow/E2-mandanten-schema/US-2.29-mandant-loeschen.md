# US-2.29: Mandant löschen (nur wenn leer, Zuordnungen werden aufgeräumt)

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Should – Fehlanlagen und Testmandanten müssen verschwinden können, ohne Fachdaten zu gefährden.
- **Abhängigkeiten:** US-2.7 (Leserolle), US-2.13, US-2.16 (Entziehen), US-2.27, US-2.28 (Muster Blockade); Design: [design-mandant-loeschen.md](design-mandant-loeschen.md) (ersetzt `design-zuordnung.md` Abschnitt 10; beantwortet K11)
- **Größe:** mittel (Backend B1 und B2, Review Pflicht, Frontend F1 und Rauchtest F2; Review, weil erste Berührung von `unregisterSecuredObject` und Leserolle-Entzug)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `HttpServer`, `ExceptionMapper`, `ClientRepositoryPort`, Sprachdatei, `DeleteEntityAction`, Rauchtest-Skript)

## Story

Als Administrator möchte ich einen leeren Mandanten löschen, damit nicht mehr benötigte Mandanten samt ihrer Manager- und Prüfer-Zuordnungen aus dem System verschwinden, ohne dass Fachdaten verloren gehen.

## Scope

- IN: Aktion „Mandant löschen“ in der Pflegeansicht des Mandanten (Umbenennen-Seite, außerhalb des Formulars, abgesetzt von Umbenennen und Manager-Zuordnung); Bestätigung über `DeleteEntityAction` (erweitert um eine Anzahlen-Blockade, `CountConflictNotice`); Blockade `CLIENT_NOT_EMPTY` mit Anzahlen je Art; Aufräumen der Zuordnungen **und der Leserolle „User Directory Reader“ der Manager, die nur diesen Mandanten verwalteten**; Verhalten bei Teilausfall; neue Adapter-Aufrufe `ensureUnregistered` und `releaseReaders`.
- OUT: Mandant mit Inhalten löschen; Löschen von Benutzern (bleiben bestehen); Einsicht in das Zuordnungsprotokoll.

## Gilt

`S-AUTH` (Recht „Mandanten verwalten“ nur Administrator; Manager und Prüfer 403 `FORBIDDEN`), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`CLIENT_NOT_FOUND`: „Dieser Mandant existiert nicht mehr.“ mit Rückweg), `S-LOESCHEN-REFERENZ` (Code `CLIENT_NOT_EMPTY`, Dialog wie US-2.25; Abweichung in AC3: Anzahlen statt Namen), `S-LOESCHEN-DIALOG`.

## Eigene Akzeptanzkriterien

- **AC1 – Bestätigung:** Given ein leerer Mandant „Klinik Nord“ mit Manager „anna“, When „Mandant löschen“ betätigt wird, Then erscheint „Mandant ‚Klinik Nord‘ löschen?“ mit „Der Mandant wird endgültig entfernt. Seine zugeordneten Manager und Prüfer verlieren den Zugriff. Das lässt sich nicht rückgängig machen.“, Aktionen „Mandant löschen“ und „Abbrechen“.
- **AC2 – Löschen und Aufräumen:** Given die Bestätigung, When „Mandant löschen“ betätigt wird, Then genau eine Anfrage (`DELETE`, 204), Wechsel ersetzend (ohne Router-State) zur Liste „Mandanten (n)“ ohne den Eintrag, Fokus auf deren `h1`, keine Erfolgsmeldung; „anna“ besteht als Benutzer weiter, sieht den Mandanten aber nicht mehr unter „Meine Mandanten“; ein Direktaufruf der alten Adresse ergibt „Dieser Mandant existiert nicht mehr.“; der Name ist wieder vergebbar, ein neuer Mandant gleichen Namens hat weder Manager noch Prüfer; das Zuordnungsprotokoll bleibt erhalten (kein Fremdschlüssel, keine neue Zeile).
- **AC3 – Nur wenn leer:** Given der Mandant hat 2 Kategorien, 1 Prüfmerkmaltyp, 5 Prüfobjekte, When bestätigt wird, Then 409 `CLIENT_NOT_EMPTY` mit `counts` (`categories`, `checkElementTypes`, `unitsUnderTest`) und genau den Schlüsseln `type`, `status`, `code`, `counts`, `requestId` (nie Namen, Ids, `references`); die Prüfung geschieht VOR jeder Wirkung auf die Sicherheitsbibliothek, nichts wird verändert (Manager und Prüfer behalten ihren Zugriff); der Dialog bleibt offen mit „Der Mandant kann nicht gelöscht werden, weil er noch Inhalte hat: 2 Kategorien, 1 Prüfmerkmaltyp, 5 Prüfobjekte. Ein Manager des Mandanten muss sie zuerst löschen.“ (Arten mit Zahl 0 entfallen im Text) und Fokus auf der Hauptaktion im Dialog. **Abweichung von US-2.25:** nur Anzahlen je Art, keine Namen, weil der Administrator keine Schema-Daten sieht; nach dem Leeren gelingt die Wiederholung.
- **AC4 – Zuordnungen blockieren nicht:** Given ein leerer Mandant mit Managern und Prüfern, Then ist er löschbar; der Administrator sperrt sich nicht aus.
- **AC5 – Reihenfolge und Fehler vor der Wirkung:** Given das Löschen, Then gilt: (0) Recht, Mandant suchen, Leerprüfung; (1) Rechte-Einrichtung sicherstellen und Manager ermitteln; (2) je Manager die Leserolle entziehen, wenn dieser Mandant sein einziges Manager-Mandat ist (Zählung der Mandate OHNE den zu löschenden Mandanten); (3) Registrierung des gesicherten Objekts samt Zuordnungen aufheben (nicht idempotent in der Bibliothek, daher `ensureUnregistered`, das genau „nicht gefunden“ schluckt); (4) Zeile und Prüfschema in einer Datenbanktransaktion löschen. Schlägt Schritt 1 bis 3 fehl, bleibt der Mandant mit allen Zuordnungen bestehen, entzogene Leserollen werden zurückgegeben (Kompensation, Fehler dabei nur geloggt), und die Wiederholung gelingt (S-FEHLER-SERVER).
- **AC6 – Teilausfall:** Given die Registrierung ist aufgehoben, das Löschen der Zeile scheitert, Then zeigt die Oberfläche die allgemeine Fehlermeldung, der Mandant bleibt in der Liste (ohne Zuordnungen, fail-closed: nie mehr Rechte als Soll), erneutes Löschen gelingt (Schritte 1 bis 3 sind dann wirkungslos), und alternativ stellt die Manager-Zuordnung (US-2.12) ihn wieder her.
- **AC7 – Wettlauf:** Given ein Manager legt zwischen Prüfung und Löschen eine Kategorie an, Then sperrt Schritt 4 Mandant und Prüfschema (`FOR UPDATE`) und zählt unter der Sperre neu; Ergebnis 409 `CLIENT_NOT_EMPTY` (`23001`/`23503` nur als Rückhalt, dann mit Zählung auf neuer Verbindung); der Zustand entspricht AC6 (Zugriff entzogen, Mandant bleibt) und ist durch erneutes Zuordnen heilbar. Das Restfenster (Dauer der Bibliotheksaufrufe) ist benannt und akzeptiert.
- **AC8 – Leserolle der Manager:** Given ein leerer Mandant mit den Managern „anna“ (nur dieser Mandant) und „bob“ (zusätzlich Manager eines anderen Mandanten), When er gelöscht wird, Then verliert „anna“ die Leserolle und kann keine Benutzer mehr abfragen, „bob“ behält sie und seine Auswahl für den anderen Mandanten funktioniert weiter (gezählt werden die Mandate des Benutzers ohne den zu löschenden Mandanten, Prüfer-Zuordnungen zählen nicht); Prüfer verlieren nichts außer dem Mandanten; die Leserolle erscheint nirgends in Dialog oder Meldungen. Given die Bereinigung der Leserolle eines Managers scheitert, When gelöscht wird, Then erscheint die allgemeine Fehlermeldung, der Mandant bleibt mit allen seinen Zuordnungen bestehen (kein Manager verliert den Zugriff), und die Wiederholung gelingt auch bei teilweise bereinigten Managern (idempotent).
- **AC9 – Nicht mehr vorhanden im Dialog:** Given der Mandant wurde inzwischen gelöscht (anderes Fenster), When bestätigt wird, Then 404 `CLIENT_NOT_FOUND`, der Dialog schließt, die Seite zeigt „Dieser Mandant existiert nicht mehr.“ mit Rückweg zur Liste.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `mittel`: B1 (Persistenz, Adapter, Verträge), B2 (Dienst, HTTP), Review (Pflicht), F1 (Frontend), F2 (Rauchtest). **T3:** zwei IT-Klassen (bewusste Abweichung von „höchstens eine“, begründet im Design: DB-Sperre und Bibliotheks-Unregister gegen den echten Store sind zwei verschiedene Integrationsrisiken), je höchstens 2 neue Methoden; höchstens zwei Gegenproben, jede mit Nennung der erwarteten Assertion. `ClientApiIT` entfällt (Statuscodes, Rechte, Fehlerform nie per IT).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `ClientHttpSliceTest.deleteRequiresAdministratorBeforeAnyEffects` und `…deleteCsrfAndNonEmptyConflictDoNotChangeClientOrAssignments` (DELETE: anonym 401, Manager/Prüfer 403, Passwortwechsel-Administrator 403, 404 unbekannt; bei Verweigerung existiert ein LÖSCHBARER Mandant und Fake-`calls()` zeigt keinen Löschaufruf; CSRF fehlt/falsch: nichts gelöscht); `RouteInventoryTest`; `ClientDeletionServiceTest.adminOnlyBeforeLookup` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-LOESCHEN-DIALOG | T1 (Frontend), T4 | `ClientRenamePage.test › löscht trotz geänderter Eingabe ersetzend ohne Router-State und fokussiert die Mandantenliste`; Rauchtest „Mandant löschen“ | ✔ |
| S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `ClientRenamePage.test › löscht trotz geänderter Eingabe ersetzend ohne Router-State und fokussiert die Mandantenliste`; Rauchtest | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `sandbox/registry.test` (Szenarien Mandant-Löschen); Rauchtest 320 px | ✔ |
| S-NICHT-MEHR-VORHANDEN, AC9 | T1, T2, T1 (Frontend) | `ClientDeletionServiceTest.unknownClient404`; `ClientHttpSliceTest` (404, zweites Löschen); `ClientRenamePage.test › zeigt den Anzahlkonflikt fokussiert im Dialog und nach 404 den Nicht-mehr-vorhanden-Zustand` | ✔ |
| S-LOESCHEN-REFERENZ, AC3 | T1, T2, T1 (Frontend), T4 | `ClientDeletionServiceTest.nonEmptyClientIsRejectedBeforeAnyLibraryEffect`; `ExceptionMapperTest` (Form und genaue Feldnamen von `CLIENT_NOT_EMPTY`); `ClientHttpSliceTest` (409 mit exakt `type,status,code,counts,requestId`, kein Name, Mandant bleibt in der Liste, keine Bibliotheksaufrufe); `DeleteEntityAction.test › displays count conflict without a reference list, omits zero kinds, focuses confirm and retries after resolution`, `› uses the unknown-count intro when every returned count is zero`; ; Rauchtest „Mandant löschen: blockiert“ | ✔ |
| AC1, AC2 | T1, T2, T1 (Frontend), T4 | `ClientDeletionServiceTest.deletesEmptyClientReleasingReadersThenUnregisteringThenRow`; `ClientHttpSliceTest.administratorDeletesClientAndCanReuseNameWhileUsersRemain` (204, Name wieder vergebbar, Benutzer bleiben); `ClientRenamePage.test › löscht trotz geänderter Eingabe ersetzend ohne Router-State und fokussiert die Mandantenliste` | ✔ |
| AC4, AC5 | T1 | `ClientDeletionServiceTest.failureAtEachStepBeforeRowDeletionRestoresReadersAndKeepsClient` (Injektion bei `ensureAuthorities`, `managers`, `releaseReaders`, `ensureUnregistered`; Kompensationsfehler maskiert das Original nicht) | ✔ |
| AC6 | T1, T3 | `ClientDeletionServiceTest.rowDeletionFailureLeavesClientUnassignedAndRetryCompletes`; `LibraryClientAssignmentContractTest.removalUnregistersAllAssignmentsAndReleasesOnlyOrphanedReaders` (Wiederholung wirkungslos, `ensureRegistered` + `assignManager` heilt; InMemory und PostgreSQL) | ✔ |
| AC7 | T1, T3 | `ClientDeletionServiceTest.raceNotEmptyAfterUnregisterIsReportedWithoutCompensation`; `ClientRepositoryIT.deletionWaitsForConcurrentCategoryInsertAndRecounts` (Sperre belegt) und `…contentCountsAndDeletionRollBackOnRestrictAndKeepLog` (echtes `23001`, Rollback, `assignment_log` bleibt) | ✔ |
| AC8 | T1, T3 | `ClientDeletionServiceTest` (Manager mit weiterem Mandat behält die Leserolle); `LibraryClientAssignmentContractTest.removalUnregistersAllAssignmentsAndReleasesOnlyOrphanedReaders` und `…failureBeforeUnregisterRestoresReadersAndRetryCompletes` (Produktionsadapter, beide Stores) | ✔ |

## Annahmen und offene Fragen

- Beantwortet (`design-mandant-loeschen.md`): K11 (Reihenfolge, Teilausfall, Wettlauf), Idempotenz des Aufhebens (nein, Bibliothek wirft `NotFoundException`), Form der Blockade (Anzahlen), Zählung der Mandate (ohne den zu löschenden Mandanten).
- Annahme: Aufräumen schreibt keine Protokollzeilen (`assignment_log` hat keinen Fremdschlüssel auf `client`, der Schnappschuss bleibt); keine Namenseingabe zur Bestätigung (nur leere Mandanten, Schaden begrenzt).
- Hinweis: Künftige Fremdschlüssel auf `check_schema`/`client` (Bewertungen, E4) müssen `countContent` erweitern; bis dahin liefert der `23001`-Rückhalt 409 mit Nullzählern (Frontend: Text ohne Liste).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt und Design Abschnitt 2.3 (Reihenfolge, Teilausfall) |
| Draft (geändert) | 2026-12-06 | K13: Leserolle der Manager aufräumen (AC8), AC5 angepasst |
| In Progress (**Beginn**) | 2026-12-08 11:10 | Design durch Architekt (K11); Story auf Ebenen und Vorlage umgestellt, Größe mittel |
| Done (**Commit**) | siehe `git log` | Review nach Backend (0 kritisch, 0 hoch, 1 mittel im Backlog, 1 niedrig als Schutz ohne Test behoben); Rauchtest 111/111 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 11:10, Commit siehe `git log`; Orchestrator-Läufe: Backend-Suite 226 s (mit ITs), Frontend 40 s, Rauchtest 95 s |
| Zeilen der Story-Datei | ca. 85 |
| Eigene AC | 9 |
| Standardkriterien | 11 |
| Agentenübergaben | 8 Aufträge (Architekt, B1, B1-Fortsetzung, B2, Review, F1, Backend-Handgriff, F2) |
| Im Browser gefundene Mängel | 0 Anwendungsmängel; Skriptfehler: Anmeldung/Sitzungswechsel (zwei Läufe des Entwicklers), `querySelector('a[href="/clients"]')` traf den Navigationslink statt des Rückwegs (Orchestrator behoben: `.some(...)`) |
| Laufzahlen | B1 Maven 7 (Grenze 5) + 4 (Fortsetzung, Grenze 4), B2 Maven 4 (Grenze 4, letzter Lauf am Werkzeug-Timeout abgebrochen und vom Orchestrator wiederholt), Backend-Handgriff 3, Frontend F1 npm 7 (Grenze 3 überschritten), F2 Rauchtest 3 (Grenze 3) |

## Prüfergebnis

Backend-Unit-Suite inklusive Server-Tests 334 Tests, 0 Fehler, 1 begründeter Skip; `ClientRepositoryIT`, `LibraryClientAssignmentPostgresContractIT`, `LibraryClientAccessPostgresContractIT` 32/32 (Docker); Frontend Typecheck, 462 Tests in 51 Dateien und Build grün; Rauchtest 111/111 gegen frischen Stack. Keine Gegenprobe im Rauchtest. Backend-Gegenproben: (1) `FOR UPDATE` entfernt: rot an „DELETE muss nachweislich auf den Client/Schema-Lock warten“; (2) Ausschluss des Mandanten in `releaseReaders` entfernt (zweiter Versuch nach Testkorrektur): rot an „anna verliert die Leserolle bereits vor dem Unregister“; (3) `setAutoCommit(false)` in `Transactions.run` entfernt (Orchestrator): rot an `ClientRepositoryIT` Zeile 195 (`schemaExists`: Schema bleibt nach dem Fehlschlag erhalten, nur mit Rollback wahr).

## Review-Ergebnis und Backlog

- **N1 (niedrig, „Schutz ohne Test“, behoben):** Die Hilfstabelle verwies auf `check_schema`, dadurch scheiterte schon das erste `DELETE` und der Rollback war nicht belegt; jetzt FK auf `client(id)`, zweites Statement scheitert, Gegenprobe rot.
- **Lehre zu Gegenproben:** Das Entfernen von `rollback()` allein macht den Test nicht rot, weil der Verbindungspool eine nicht committete Verbindung bei der Rückgabe zurückrollt; der echte Schutz ist „kein Autocommit“. Die Gegenprobe muss den Schutzmechanismus treffen, nicht eine redundante Absicherung. Ebenso: Die erste Fassung des Vertragstests prüfte die Leserolle erst NACH `ensureUnregistered`, das Aufheben verdeckte den fehlenden Ausschluss (Gegenprobe 2 blieb zunächst grün).
- **M1 (mittel, Backlog, bewusst akzeptiert):** Wettlauf zweier gleichzeitiger Administratoren zwischen `releaseReaders` und `ensureUnregistered` (z. B. `revokeManager` eines Managers mit zweitem Mandat in diesem Fenster) kann eine Leserolle ohne Mandat zurücklassen (liest nur Anmeldenamen, mehr als Soll); im Design als Restfenster benannt (eine JVM, `ASSIGNMENT_LOCK` endet vor Schritt 3), Heilung durch die nächste Zuordnung oder den nächsten Entzug des Benutzers (US-2.12 AC12, US-2.13 AC6). Korrektur bei Bedarf: Schritte 2 und 3 unter derselben Sperre (eigene Port-Methode).
- **M2 (mittel, Backlog):** `LibraryClientAssignmentPostgresContractIT` führt durch Vererbung jetzt 9 Methoden aus (davon 5 neu aus dem Vertrag, einige Trivialfälle auch gegen PostgreSQL); Vorschlag: die zwei neuen Vertragsmethoden in eine eigene abstrakte Klasse, damit das IT nur sie erbt (Laufzeit nicht gemessen).
- **Niedrig (Backlog):** Neuzählung unter Sperre ist durch die Fremdschlüssel gedeckt und nicht einzeln belegt (der `23001`-Rückhalt maskiert sie); CSRF-Test in `ClientHttpSliceTest` doppelt (Zentralprüfung existiert); `FakeClientAccess`/`FakeClientRepository` protokollieren in unsynchronisierten Listen.