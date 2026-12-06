# US-2.7: Rollen Prüfer und Manager einrichten, Obergrenze absichern (Rechte-Bootstrap)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – ohne eingerichtete Rollen und Obergrenze kann kein Mandant gesichert und kein Manager zugeordnet werden; die Obergrenze schließt die fail-open-Lücke der Bibliothek.
- **Abhängigkeiten:** US-2.1
- **Größe:** groß (Backend; Vertragstests gegen InMemory und PostgreSQL)
- **Parallelisierbar mit:** US-2.6 (keine gemeinsamen Dateien); Migration `V2__authority_ref` ist fest vergeben (design.md Abschnitt 1)

## Story

Als Administrator möchte ich, dass die Anwendung die Rollen „Prüfer“ und „Manager“ sowie die schmale Leserolle „User Directory Reader“ mit ihren Rechten selbst einrichtet und so absichert, dass ein Manager nur Prüfer vergeben und entziehen kann und die Leserolle nichts außer dem Lesen der Benutzer erlaubt, damit die Hierarchie Administrator → Manager → Prüfer gilt und Manager Benutzer für die Prüfer-Zuordnung auswählen können, ohne dass ich Rechte von Hand pflege.

## Scope

- IN: Rechte „Mandant prüfen“ und „Mandant pflegen“, Rollen Prüfer und Manager (Manager enthält Prüfer und die Vergaberechte nur am Mandanten), **Rolle „User Directory Reader“ (nur Recht `SECURITY_USER_READ`) mit Typfreigabe am SecuritySystem (Wurzel)**, Freigabe „Administrator vergibt nur Manager und Prüfer am Mandanten und die Leserolle an der Wurzel“, **Obergrenze „Manager vergibt nur Prüfer“**, Ablage der Kennungen (`authority_ref`, `V2`), Aufruf nur in der Administratorsitzung, Vertragstest gegen die Bibliothek `security:1.1.0`.
- OUT: Mandant selbst und Registrierung als gesichertes Objekt (US-2.9), Zuordnung und Entzug (US-2.12 ff.; dort wird die Leserolle zusammen mit der Manager-Berechtigung vergeben und entzogen), Protokoll (US-2.10), Oberfläche. Der Fachbegriff „User Directory Reader“ erscheint nie in der Oberfläche.

## Gilt

`S-AUTH` (Abweichung: keine eigene Route; der Nachweis läuft über den Dienst, siehe AC6 und AC7)

## Eigene Akzeptanzkriterien

- **AC1 – Einrichtung:** Given eine Bibliothek ohne CheckIt-Rechte, When die Einrichtung in der Administratorsitzung läuft, Then existieren die zwei Rechte, die Rollen Prüfer (Recht Prüfen) und Manager (Recht Pflegen, Rolle Prüfer, Vergabe-, Entzugs- und Leserechte nur am Mandanten, **keine** Gruppen- oder Rollenverwaltung, **kein** Benutzerlesen), die Rolle „User Directory Reader“ (**ausschließlich** das Recht `SECURITY_USER_READ`, freigegeben für den Typ SecuritySystem), die Freigabe `{Manager, Prüfer}` am Mandanten und `{User Directory Reader}` an der Wurzel, die Obergrenze `{Prüfer}` für Manager und fünf Kennungs-Zeilen (`RIGHT_INSPECT`, `RIGHT_MANAGE`, `ROLE_INSPECTOR`, `ROLE_MANAGER`, `ROLE_USER_DIRECTORY_READER`; Benennung `@architect`).
- **AC2 – Obergrenze (Vertragstest):** Given ein Manager von Mandant A, When er Prüfer@A vergibt oder entzieht, Then gelingt es; When er Manager@A vergibt oder entzieht, Prüfer@B (fremder Mandant) vergibt oder irgendeine Rolle ohne Mandantenbezug vergibt, Then wird es von der Bibliothek verweigert und der Bestand bleibt unverändert; ein Prüfer vergibt nichts.
- **AC3 – Administrator ohne Fachrecht:** Given der Administrator, When Prüfen/Pflegen auf einem Mandanten abgefragt wird, Then „nein“; er darf nur Manager und Prüfer vergeben.
- **AC4 – Nie vergeben vor Obergrenze:** Given ein Abbruch nach jedem der Schritte Rechte, Rollen (einschließlich Leserolle), Freigaben (einschließlich Wurzel), Obergrenze, Kennungen, When die Einrichtung erneut läuft, Then wird sie vervollständigt; solange die Kennungen unvollständig sind, melden „darf pflegen/prüfen“ **nein** und „meine Mandanten“ leer (fail-closed), und eine Vergabe wird nicht ausgeführt.
- **AC5 – Wiederholbar:** Given eine vollständige Einrichtung, When sie erneut oder nach Neustart läuft, Then ändert sich nichts (keine Dopplungen, Rolleninhalt ergänzt statt ersetzt); ein doppelter Name im Wettlauf gilt als „vorhanden“.
- **AC6 – Nur Administratorsitzung, nie beim Start:** Given der Anwendungsstart und ein Nicht-Administrator, When die Einrichtung ausgelöst wird, Then geschieht es nie beim Start und ein Nicht-Administrator wird abgewiesen (`FORBIDDEN`); ein Administrator vor dem Passwortwechsel erreicht sie nicht (`PASSWORD_CHANGE_REQUIRED`).
- **AC7 – Kennungen nur lesbar über die Anwendung:** Given ein Nicht-Administrator, When er Rechte prüft, Then kommen die Kennungen aus `authority_ref`, nicht aus einer Bibliotheksabfrage; die Tabelle enthält nur die fünf Zeilen und keine Benutzerdaten.
- **AC8 – Störung:** Given die Bibliothek oder Datenbank ist nicht erreichbar oder ein Schritt schlägt fehl, When die Einrichtung läuft, Then 503 `RIGHTS_SETUP_UNAVAILABLE` (Detail nur im Betriebslog), und die Fertigmeldung (Kennungen) wird nicht geschrieben.
- **AC9 – Migration:** Given `V2__authority_ref`, When sie läuft, Then gilt `CHECK (authority_type IN ('RIGHT','ROLE'))`, `symbolic_name` ist eindeutig, und `MigrationRulesTest` bleibt grün (kein `sec_`, `security_`, `flyway_`).
- **AC10 – Leserolle begrenzt (Vertragstest):** Given ein Benutzer, der nur die Rolle „User Directory Reader“ an der Wurzel hält, When er Benutzer abfragt (alle, einzeln), Then erhält er alle Benutzer; When er Rollen oder Rechte vergeben oder entziehen, fremde Zuordnungen (Benutzer mit Recht, Rechte anderer Benutzer) lesen, Benutzer anlegen, ändern oder löschen, Gruppen verwalten oder auf einem Mandanten Fachrechte nutzen will, Then wird es von der Bibliothek verweigert und der Bestand bleibt unverändert. Given ein Manager, When er die Leserolle vergeben oder entziehen will (auch bei sich selbst), Then wird es verweigert (Obergrenze `{Prüfer}` und Vergaberechte nur am Mandanten); Given die Leserolle wird zusammen mit der Rolle Manager vergeben, Then ändert sie die Obergrenze des Managers nicht.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | `ClientAccessBootstrapTest.refusesNonAdministratorsAndStartupNeverRuns`; bleibt grün: `SecurityContextWrapperTest.requiredRouteWithoutCookieRejectsAndUnbinds` | |
| AC1 | `LibraryClientAccessContractTest.createsRightsRolesAllowanceAndCeiling`, `…createsUserDirectoryReaderRoleWithRootAllowance` (InMemory **und** PostgreSQL) | |
| AC2 | `LibraryClientAccessContractTest.managerCannotGrantOrRevokeManager`, `…managerCannotGrantInspectorOnForeignClient`, `…inspectorGrantsNothing` (beide Adapter) | |
| AC3 | `LibraryClientAccessContractTest.administratorHasNoClientRight` | |
| AC4 | `ClientAccessBootstrapTest.completesAfterAbortAtEveryStep` (Fake wirft je Schritt), `…failsClosedWhileReferencesIncomplete` | |
| AC5 | `ClientAccessBootstrapTest.repeatedRunChangesNothing`, `…restartRunReusesExisting` | |
| AC6 | `ClientAccessBootstrapTest.refusesNonAdministratorsAndStartupNeverRuns`; `…inbound/http/ClientRightsIT.administratorWithPendingPasswordChangeIsRefused` | |
| AC7 | `LibraryClientAccessContractTest.normalUserReadsNoIdsFromLibrary`; `AuthorityRefRepositoryIT.holdsOnlyTheFiveReferences` | |
| AC8 | `ClientAccessBootstrapTest.mapsLibraryFailureToRightsSetupUnavailable`, `…writesNoCompletionOnFailure` | |
| AC9 | `AuthorityRefRepositoryIT.rejectsUnknownAuthorityType`; `MigrationRulesTest` (bestehend) | |
| AC10 | `LibraryClientAccessContractTest.readerReadsAllUsersButCannotGrantReadForeignAssignmentsOrCreateUsers`, `…managerCannotGrantOrRevokeReaderRole` (beide Adapter) | |

## Annahmen und offene Fragen

- Der Vertragstest pinnt das heutige Bibliotheksverhalten (fail-open ohne Obergrenze); ändert eine spätere Bibliotheksversion es, soll er bewusst rot werden.
- Frage an `@architect`: AC6 verlangt einen Dienst-Einstieg für die Einrichtung ohne eigene Route; ist eine HTTP-Route erst mit US-2.9 gewollt (dann S-AUTH dort)?
- Namen der Rechte, Rollen und Aufrufe: `design.md` Abschnitt 3.1 (Ergänzung der Leserolle durch `@architect`); Signaturen entnimmt die Umsetzung der Bibliothek `1.1.0`.
- Annahme: Der Administrator darf die Leserolle an der Wurzel vergeben (Freigabe am SecuritySystem); `@architect` bestätigt gegen den Seeder (`spike-rollenvergabe.md` Abschnitt 4.2 und 8).
- Frage `@architect`: Liefert `getUsers` für einen Benutzer mit nur diesem Recht tatsächlich alle Benutzer, einschließlich technischer Konten (die Anwendung blendet sie aus)? Der Vertragstest AC10 pinnt das.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:30 | Aus Story-Schnitt und `design.md` Abschnitt 3 |
| Draft (geändert) | 2026-12-06 | Auftraggeberentscheidung K13: Leserolle „User Directory Reader“ ergänzt (AC1, AC10), ersetzt US-2.8 (entfallen) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | n. p. (Backend) |
