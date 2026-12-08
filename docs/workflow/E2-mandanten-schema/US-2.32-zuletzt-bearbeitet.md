# US-2.32: Zuletzt bearbeitete Objekte auf der Startseite

- **Status:** Ready
- **Etappe:** E2 Mandanten und Schema (Nachtrag aus der Abnahme)
- **Priorität:** Should – der Auftraggeber wünscht auf der Startseite die letzten fünf bearbeiteten Objekte als schnellen Einstieg (2026-12-08).
- **Abhängigkeiten:** US-2.31 (Startseite), US-2.14 (Mandantenkontext), US-2.17 bis US-2.22 (Objekte mit Änderungsstempel)
- **Größe:** groß (Backend neuer Abruf über mehrere Tabellen und Mandanten, Frontend, Rauchtest; Review wegen Mandantengrenze)
- **Parallelisierbar mit:** keine (Konfliktstellen: `StartPage`, Sprachdatei, Routentabelle, `smoke.mjs`)

## Story

Als Manager möchte ich auf der Startseite die zuletzt bearbeiteten Kategorien, Prüfmerkmaltypen und Prüfobjekte sehen und direkt öffnen, damit ich dort weiterarbeiten kann, wo ich oder ein Kollege aufgehört hat.

## Scope

- IN: Neuer Abruf „zuletzt bearbeitet“; Abschnitt „Zuletzt bearbeitet“ auf der Startseite mit bis zu fünf Einträgen; Fehler- und Ladezustand; Rauchtest-Abschnitt.
- OUT: Mandanten (für den Administrator), Zuordnungen, Gewichtungen und Prüfmerkmale als eigene Einträge (ihre Änderung zählt nicht als Bearbeitung ihrer Kategorie oder ihres Prüfobjekts); Verlauf oder Protokoll; Filter, „mehr anzeigen“; Anzeige für Prüfer (sie haben keine Pflegeseiten, siehe AC5).

## Gilt

`S-AUTH` (angemeldet, Passwortwechsel erledigt; Administrator erhält 403 `FORBIDDEN`, siehe AC5), `S-FEHLER-SERVER` (Ladefehler mit „Erneut versuchen“), `S-I18N`, `S-A11Y`.

## Eigene Akzeptanzkriterien

- **AC1 – Liste:** Given ein Manager mit mindestens einem Mandanten, in dem Kategorien, Prüfmerkmaltypen oder Prüfobjekte bearbeitet wurden, When die Startseite angezeigt wird, Then erscheint unter der Überschrift „Zuletzt bearbeitet“ eine Liste mit höchstens fünf Einträgen, der zuletzt bearbeitete zuerst (bei gleichem Zeitpunkt der zuletzt angelegte zuerst); jeder Eintrag zeigt den Namen als Link, die Art („Kategorie“, „Prüfmerkmaltyp“, „Prüfobjekt“), den Zeitpunkt und den Bearbeiter („von anna“).
- **AC2 – Was zählt:** Given ein Objekt wird angelegt oder seine Angaben werden geändert (Name bei allen drei, Einheit beim Prüfmerkmaltyp), When die Startseite neu geladen wird, Then steht es vorn; Given ein Objekt wird gelöscht, Then erscheint es nicht mehr (kein Platzhalter, die Liste füllt sich mit dem nächsten Eintrag).
- **AC3 – Mandanten:** Given ein Manager verwaltet mehrere Mandanten, When die Liste angezeigt wird, Then enthält sie Einträge aus allen seinen Mandanten gemeinsam und nennt bei jedem Eintrag den Mandanten; verwaltet er genau einen Mandanten, entfällt die Mandantenangabe.
- **AC4 – Mandantengrenze:** Given Objekte eines Mandanten, den der Benutzer nicht als Manager verwaltet (fremder Mandant oder nur Prüferrolle), When die Liste angefordert wird, Then erscheinen sie nie, auch nicht ohne Namen oder als Zähler; wird der Mandant gelöscht oder dem Manager entzogen, verschwinden seine Einträge sofort.
- **AC5 – Rollen:** Given ein Prüfer ohne Managerrolle, When er die Startseite öffnet, Then erscheint der Abschnitt nicht (die Antwort des Abrufs ist leer); Given der Administrator, Then erscheint der Abschnitt nicht und der Abruf wird gar nicht gestellt (Backend: 403 `FORBIDDEN`).
- **AC6 – Verlinkung:** Given ein Eintrag, When er angeklickt wird, Then öffnet er die Detail- bzw. Bearbeitungsseite des Objekts im richtigen Mandanten (Kategorie: Kategorieseite; Prüfmerkmaltyp: Bearbeiten; Prüfobjekt: Prüfobjektseite); Namen werden URL-kodiert, technische Kennungen erscheinen nirgends in Text oder Adresse.
- **AC7 – Leer, Laden, Fehler:** Given ein Manager ohne bearbeitete Objekte, When die Startseite erscheint, Then wird der Abschnitt nicht angezeigt (die Willkommensseite bleibt unverändert); Given die Liste lädt, Then erscheint „Zuletzt bearbeitet wird geladen.“; Given der Abruf schlägt fehl, Then erscheint im Abschnitt eine verständliche Meldung mit „Erneut versuchen“, die Willkommensseite bleibt benutzbar.
- **AC8 – Zeitangabe:** Given ein Eintrag, When er angezeigt wird, Then steht der Zeitpunkt als Datum und Uhrzeit in der deutschen Schreibweise (z. B. „08.12.2026, 13:40 Uhr“) in der Zeitzone des Browsers, als `<time>`-Element mit maschinenlesbarem Wert.

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1, AC2 | T1 | `RecentChangesServiceTest` (`sortsAcrossKindsByUpdateThenCreationAndLimitsToFive`, `usesCreationTimeAndStableKindAndIdForUpdateTiesAcrossManagedClients`) | Backend geprüft |
| AC3 | T1 | `RecentChangesServiceTest › restrictsRepositoryLookupToManagerClientIdsOnly` (mehrere Mandanten); Mandantenangabe nur bei mehreren Mandanten ist Sache des Frontends | Backend geprüft, Frontend offen |
| AC4 | T3 | `RecentChangesRepositoryIT › filtersEveryKindBySuppliedManagerClientIds` (Integrationsrisiko: Mandantenfilter in der Mehrtabellen-SQL). Gegenproben je Teil-SELECT einzeln (Orchestrator): Filter in Kategorie-, Prüfmerkmaltyp- und Prüfobjekt-SELECT je einzeln entfernt, jeweils rot an derselben Assertion („expected 3 but was 5“ bzw. 4, `RecentChangesRepositoryIT.java:90`) | geprüft |
| AC4, AC5 | T1/T2 | `RecentChangesServiceTest › inspectorOnlyGetsEmptyWithoutDatabaseLookup`, `administratorIsRejectedBeforeRoleAndObjectLookup` (Rekorder: Recht vor Suche); `RecentChangesHttpSliceTest › returnsItemsWithExactPublicFieldsAndNoIdentifiers`, `anonymousAdministratorPasswordChangeAndInspectorBoundaries` | geprüft |
| AC2 (Löschen) | T3 | `RecentChangesRepositoryIT › deletingAnObjectRemovesItAndFillsTheNextResult`; Reihenfolge und Limit: `ordersAllThreeTablesWithCreationTieBreakAndDatabaseLimit` | geprüft |
| AC6, AC7, AC8 | T1 | `RecentChanges.test` (Frontend: Links, Zustände, Zeit) | offen |
| AC1 bis AC8 (Browser) | T4 | Rauchtest: „US-2.32 Startseite listet zuletzt bearbeitete Objekte“ | offen |
| S-AUTH | T2 | Routentabelle (zentral, `RouteInventoryTest`) | geprüft |
| S-FEHLER-SERVER | T1 | Frontend-Test Fehlerzustand mit „Erneut versuchen“ | offen |

## Annahmen und offene Fragen

- Annahme: „Bearbeiten“ = angelegt oder Angaben geändert (`updated_at` der drei Tabellen `category`, `check_element_type`, `unit_under_test`; die Spalten `updated_at`/`updated_by` existieren seit V6 bis V8 und werden bei jeder Änderung gesetzt, belegt in den Repositories). Keine Migration nötig.
- Annahme: Es zählen alle Änderungen im Mandanten, nicht nur die eigenen (Manager eines Mandanten teilen Arbeit). Der Bearbeiter wird mit dem Anmeldenamen angezeigt; das folgt der offenen Frage F1 (Datenschutz Anmeldenamen), betrifft hier aber nur Manager desselben Mandanten.
- Entscheidung Entwickler: Abruf `GET /api/my/recent-changes` (Ergebnisform ohne technische Kennungen: Art, Name, Mandantenname, Zeitpunkt ISO-8601, Bearbeiter); Quelle der Mandanten ist die bestehende Rollenabfrage (`myClientRoles`), gefiltert auf Manager; Sortierung und Begrenzung in der Datenbank (je Tabelle höchstens fünf, dann zusammenführen).
- Review: unabhängig, nur lesend, wegen neuer Berührung der Mandantengrenze und einer neuen SQL-Art (Mehrtabellen-Abfrage).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 18:25 | Aus Auftraggeberwunsch („letzte 5 Objekte, die bearbeitet wurden“) |
| In Progress (**Beginn**) | 2026-12-08 18:53 | Backend-Auftrag; Backend-Teil fertig und committet (Review ohne kritisch/hoch), Frontend steht aus |

## Backend-Stand und Backlog (Review, unabhängig, nur lesend)

- Vertrag: `GET /api/my/recent-changes` → `{"items":[{"kind","name","clientName","updatedAt","updatedBy"}]}`; Reihenfolge `updated_at` ↓, `created_at` ↓, Art, Id; Grenze 5 in der Datenbank; Administrator 403 `FORBIDDEN`, ausstehender Passwortwechsel 403 `PASSWORD_CHANGE_REQUIRED`, Prüfer ohne Managerrolle 200 mit leerer Liste.
- Review: 0 kritisch, 0 hoch, 1 mittel (Gegenprobe belegte nur eine der drei Anweisungen: vom Orchestrator für alle drei einzeln nachgeholt, siehe Prüftabelle), 5 niedrig im Backlog: (1) Prüfung „Administrator/Passwortwechsel“ steht doppelt (`RecentChangesService` und `ClientContextResolver.requireNonAdministrator`), besser über den Resolver; (2) Pseudo-Assertion `allMatch(id -> id > 0)` im IT streichen; (3) Abfrage liest je Aufruf alle Objekte der Manager-Mandanten vor dem `LIMIT`, kein Index auf `updated_at`; bei großem Bestand je Teil-SELECT `ORDER BY … LIMIT 5` und Javadoc am Port „höchstens fünf, sortiert“; (4) Gleichstand `kind`/`id` nur im Dienst-Test belegt, nicht im IT; (5) Passwortwechsel-Fall im Dienst-Test ohne Rekorder-Beleg („weder Rollen- noch Suchaufruf“). Der anonyme 401-Fall im Slice-Test dupliziert die zentrale Routentabelle.
- Laufzahlen Backend-Entwickler: Maven 9 (Grenze 5 überschritten; Ursachen: zwei Gegenprobenläufe, ein Timeout, ein Architekturverstoß), Server-Tests 3 Läufe (Grenze 2).

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | – |
| Zeilen der Story-Datei | – |
| Eigene AC | 8 |
| Standardkriterien | 4 |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
