# US-2.7: Rollen Prüfer und Manager einrichten, Obergrenze absichern (Rechte-Bootstrap)

- **Status:** Done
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
| S-AUTH | `ClientAccessBootstrapTest.refusesNonAdministratorsAndStartupNeverRuns`; `SecurityContextWrapperTest.requiredRouteWithoutCookieRejectsAndUnbinds` | Dienst-Guard grün; HTTP-Nachweis nicht Teil A (keine Route gemäß design.md 3.2) |
| AC1 | `LibraryClientAccessContractTest.createsRightsRolesAllowanceAndCeiling`, `LibraryClientAccessContractTest.createsUserDirectoryReaderRoleWithRootAllowance` (InMemory und PostgreSQL) | beide Adapter grün |
| AC2 | `LibraryClientAccessContractTest.managerCannotGrantOrRevokeManager`, `…managerCannotGrantInspectorOnForeignClientAndInspectorGrantsNothing`, `…managerCannotGrantUnapprovedRoleOnClient`, `…managerGrantWithoutCeilingIsFailOpenButBootstrapCeilingDenies` (InMemory und PostgreSQL) | beide Adapter grün; Gegenprobe ohne Obergrenze grün |
| AC3 | `LibraryClientAccessContractTest.administratorHasNoClientRight` | beide Adapter grün |
| AC4 | `LibraryClientAccessContractTest.abortAtEachBootstrapCheckpointFailsClosedAndRetryCompletes` (InMemory und PostgreSQL), `LibraryClientAccessContractTest.removesOfManagerCeilingAndClientAllowanceAreRepairedDespiteCompleteReferences` | beide Adapter grün; Wiederanlauf nach jedem Checkpoint und Fail-closed gegen ClientAccessService |
| AC5 | `LibraryClientAccessContractTest.repeatedRunChangesNothing`, `LibraryClientAccessContractTest.restartRunReusesExisting` | Wiederholung InMemory/PostgreSQL grün; Assembly-Neustart PostgreSQL grün (InMemory übersprungen) |
| AC6 | `ClientAccessBootstrapTest.refusesNonAdministratorsAndStartupNeverRuns`, `ClientAccessBootstrapTest.pendingPasswordChangePrecedesAdministratorPermissionCheck` | Unit grün; kein HTTP-Einstieg in 2.7 |
| AC7 | `AuthorityRefRepositoryIT.holdsOnlyTheFiveReferences`, `LibraryClientAccessContractTest.normalUserReadsNoIdsFromLibrary` | PostgreSQL-Repository und beide Bibliotheksadapter grün; Referenzen aus `authority_ref` (PostgreSQL) bzw. Fixture-Store (InMemory) |
| AC8 | `ClientAccessBootstrapTest.mapsLibraryFailureToRightsSetupUnavailable`, `ExceptionMapperTest.mapsRightsSetupFailureWithoutExposingTechnicalDetails` | Unit grün |
| AC9 | `AuthorityRefRepositoryIT.rejectsUnknownAuthorityType`, `MigrationRulesTest` | grün im Volltestlauf |
| AC10 | `LibraryClientAccessContractTest.readerReadsAllUsersButCannotManageUsersAuthoritiesOrClientRights`, `LibraryClientAccessContractTest.managerCannotGrantOrRevokeReaderAndReaderDoesNotChangeTheCeiling` (InMemory und PostgreSQL) | beide Adapter grün |

## Umsetzung Teil A/B – Abgrenzung

- Dienst-Einstieg `ClientAccessService.ensureAuthorities()` statt HTTP-Route; design.md 3.2 sieht den Aufruf aus US-2.9/2.12 vor. Beim Start wird er nicht aufgerufen; Admin-Loginname stammt aus `AuthenticationPort.SYSTEM_ADMIN_USERNAME`.
- Bibliotheks-Vertragstests rufen `LibraryClientAccess.ensureAuthorities()` gegen `SecurityAssembly` und echtes `authority_ref`-Repository (PostgreSQL) bzw. AuthorityRef-Testport (InMemory) auf. Eine geschützte Schritt-Checkpoint-Methode erlaubt Test-Fehlerinjektion ohne Bibliotheksfake.
- Jeder Aufruf repariert Obergrenze, additive Rollenrechte sowie Client- und Root-Freigaben erneut; Obergrenze folgt unmittelbar auf Manager-Rollenerstellung. `authority_ref` wird nur als persistierte Fertigmeldung verwendet, nicht als Konfigurationscache.
- InMemory-Neustart ist nicht unterstützt und wird in `restartRunReusesExisting` bewusst angenommen/übersprungen; PostgreSQL-Neustart erzeugt eine zweite Assembly auf derselben Datenbank und löscht vorher die `authority_ref`-Zeilen zur Prüfung des Wiederanlaufs.

## Annahmen und offene Fragen

- Der Vertragstest pinnt das heutige Bibliotheksverhalten (fail-open ohne Obergrenze); ändert eine spätere Bibliotheksversion es, soll er bewusst rot werden.
- Frage an `@architect`: AC6 verlangt einen Dienst-Einstieg für die Einrichtung ohne eigene Route; ist eine HTTP-Route erst mit US-2.9 gewollt (dann S-AUTH dort)?
- Namen der Rechte, Rollen und Aufrufe: `design.md` Abschnitt 3.1 (Ergänzung der Leserolle durch `@architect`); Signaturen entnimmt die Umsetzung der Bibliothek `1.1.0`.
- Annahme: Der Administrator darf die Leserolle an der Wurzel vergeben (Freigabe am SecuritySystem); `@architect` bestätigt gegen den Seeder (`spike-rollenvergabe.md` Abschnitt 4.2 und 8).
- Frage `@architect`: Liefert `getUsers` für einen Benutzer mit nur diesem Recht tatsächlich alle Benutzer, einschließlich technischer Konten (die Anwendung blendet sie aus)? Der Vertragstest AC10 pinnt das.
- Verifiziert in beiden Adaptern: `getGroups()` wird für Reader leer gefiltert, nicht mit Ausnahme abgelehnt; Gruppenänderungen werden verweigert. Zielbezogenes `getPermissions(fremder Benutzer)` kann für einen Manager fachbezogene Zuordnungen seines Mandanten liefern, ist also nicht pauschal verweigert; der Reader ohne Managerrecht erhält die im Vertragstest gepinnte Verweigerung.
- Entscheidung AC8: Story `RIGHTS_SETUP_UNAVAILABLE` gilt; design.md 3.3 ist entsprechend angepasst. `ClientSecuredObject` hat bis US-2.9 keinen Produktions-Resolver; `hasPermission` kann für solche Objekte daher bis zur Resolver-Story `false` liefern.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:30 | Aus Story-Schnitt und `design.md` Abschnitt 3 |
| Draft (geändert) | 2026-12-06 | Auftraggeberentscheidung K13: Leserolle „User Directory Reader“ ergänzt (AC1, AC10), ersetzt US-2.8 (entfallen) |
| In Progress (**Beginn**) | 2026-12-06 17:35 | Welle 3, nach US-2.6 (gleicher Backend-Ordner) |
| Done (**Commit**) | 2026-12-06 18:45 | Zeit laut `git log`; Review mit Nachbesserung vor dem Commit |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | ca. 70 Minuten (Teil A, Teil B Vertragstests, Review, Nachbesserung, Volltest, Rauchtest) |
| Zeilen der Story-Datei | 91 |
| Eigene AC | 10 |
| Standardkriterien (Kennungen unter Gilt) | 1 |
| Agentenuebergaben (Auftraege) | 4 (Teil A, Teil B, Review, Nachbesserung) |
| Im Browser gefundene Maengel | n. p. (Backend; Rauchtest 15/15 am Wellenende) |
