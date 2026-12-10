# US-4.5: Prüfprofil nach der Freigabe nicht mehr löschbar

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Vorarbeit für Teil 2
- **Priorität:** Must – Entscheidung V-E4-10: ein freigegebenes Prüfprofil ist Grundlage von Prüfungen und verschwindet nur mit dem Mandanten (Administrator).
- **Abhängigkeiten:** US-4.1 bis US-4.3 (Freigabe, Löschen mit Versionen); [entscheidungen.md](entscheidungen.md) V-E4-10
- **Größe:** klein (Backend und Frontend in einem Auftrag, Budget 30 Minuten; Rauchtest-Anpassung in einem zweiten Auftrag, weil sie bestehende Abschnitte US-4.3 und US-4.4 ändert)
- **Parallelisierbar mit:** keine (Dateien: `CheckProfileService`, `JdbcCheckProfileRepository`, `ProfileDetailPage`, `de.json`, `smoke.mjs`)

## Story

Als Manager möchte ich, dass ein freigegebenes Prüfprofil nicht versehentlich gelöscht werden kann, damit Versionen und (später) Prüfungen darauf erhalten bleiben.

## Scope

- IN: Löschen eines Prüfprofils ist für den Manager nur möglich, solange es nie freigegeben wurde; danach lehnt der Server ab und die Oberfläche bietet es nicht an. Die Versionskaskade im Löschen eines einzelnen Prüfprofils (US-4.3) entfällt (es gibt dort nie Versionen); Löschen des Mandanten bleibt zunächst unverändert (US-4.6).
- OUT: Löschen durch den Administrator über den Mandanten (US-4.6); Löschen einzelner Versionen (nicht gebaut).

## Gilt

`S-AUTH` (Manager; unverändert), `S-CSRF`, `S-LOESCHEN-DIALOG` (für nie freigegebene Profile unverändert wie US-3.9), `S-I18N`, `S-A11Y`, `S-NICHT-MEHR-VORHANDEN`.

## Eigene Akzeptanzkriterien

- **AC1 – Kein Löschen nach Freigabe (Oberfläche):** Given ein freigegebenes Prüfprofil, When der Manager die Detailseite öffnet, Then gibt es keine Aktion „Prüfprofil löschen“, stattdessen den Hinweis „Ein freigegebenes Prüfprofil kann nicht gelöscht werden. Es wird zusammen mit dem Mandanten vom Administrator entfernt.“; nach der ersten Freigabe auf derselben Seite erscheint der Hinweis ohne Neuladen und die Aktion verschwindet.
- **AC2 – Nie freigegeben:** Given ein nie freigegebenes Prüfprofil, Then bleibt das Löschen unverändert wie in US-3.9 (Dialog ohne Versionen, 204).
- **AC3 – Server lehnt ab:** Given ein freigegebenes Prüfprofil, When ein Löschen angefragt wird (veraltete Seite, direkter Aufruf), Then 409 `PROFILE_RELEASED` ohne Wirkung (Prüfprofil, Typen, Qualitätsmerkmale und Versionen unverändert); die Oberfläche zeigt im Dialog „Das Prüfprofil wurde inzwischen freigegeben und kann nicht gelöscht werden.“ (Dialog bleibt offen, Fokus nach S-FOKUS-FEHLER, beim Schließen lädt die Seite neu und zeigt den Hinweis aus AC1).
- **AC4 – Wettlauf Freigabe gegen Löschen:** Given eine Freigabe und ein Löschen laufen gleichzeitig, Then gewinnt genau eines: entweder das Prüfprofil ist gelöscht (die Freigabe endet mit 404 `PROFILE_NOT_FOUND` oder 409 `RELEASE_CONFLICT`) oder es ist freigegeben und das Löschen endet mit 409 `PROFILE_RELEASED`; nie bleibt eine Version ohne Prüfprofil.
- **AC5 – Mandant löschen unverändert:** Die Löschung des Mandanten räumt Versionen wie in US-4.3 mit ab (Änderung des Umfangs in US-4.6).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | bestehende Zeile `CheckProfileHttpSliceTest.deleteRequiresManagerBeforeAnyEffectsAndCsrf` | ✔ grün (Rauchtest-Beleg folgt in US-4.6) |
| AC1 | T1 (Frontend), T4 | `ProfileDetailPage.test › freigegebenes Profil zeigt Hinweis statt Löschen, auch nach Freigabe auf der Seite`; Rauchtest „US-4.5 Löschen nach Freigabe nicht möglich“ | ✔ grün (Rauchtest-Beleg folgt in US-4.6) |
| AC2 | T1, T2 | bestehende US-3.9-Tests bleiben grün | ✔ grün (Rauchtest-Beleg folgt in US-4.6) |
| AC3 | T1, T2, T1 (Frontend) | `CheckProfileServiceTest.deletionOfReleasedProfileIsRefusedBeforeAnyWrite`; `CheckProfileHttpSliceTest.deleteOfReleasedProfileReturns409`; `ProfileDetailPage.test › PROFILE_RELEASED im Dialog` | ✔ grün (Rauchtest-Beleg folgt in US-4.6) |
| AC4 | T3 | `CheckProfileRepositoryIT.profileDeletionWaitsForConcurrentRelease` (angepasst: Löschen nach Freigabe abgelehnt, nie Version ohne Profil); die Methode `profileDeletionRemovesVersionsAndUnusedSchemaReleases` entfällt, ihr Mandantenfilter-Beleg für den Mandanten-Löschweg gehört nach `ClientRepositoryIT` (US-4.6) | ✔ grün (Rauchtest-Beleg folgt in US-4.6) |
| AC5 | T3 | `ClientRepositoryIT.clientDeletionRemovesRemainingReleasesAndRollsBack` bleibt grün | ✔ grün (Rauchtest-Beleg folgt in US-4.6) |

## Annahmen und offene Fragen

- Rauchtest: Die Abschnitte `US-4.3` und `US-4.4` löschen heute freigegebene Prüfprofile als Manager; sie werden angepasst (der Mandant wird vom Administrator gelöscht, siehe US-4.6) und die README-Demo (Schritte „Aufräumen mit Versionen“) ebenfalls; das geschieht gemeinsam mit US-4.6, bis dahin nur Teilläufe.
- Gegenprobe (höchstens eine): Prüfung „hat Version“ im Adapter entfernen, dann muss die IT-Assertion rot werden.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus V-E4-10 |
| In Progress (**Beginn**) | 2026-12-10 10:45 | Backend und Frontend in einem Auftrag |
| Done (**Commit**) | 2026-12-10 10:57 | Rauchtest-Abschnitte (US-4.3/US-4.4 loeschen noch freigegebene Profile als Manager) werden in US-4.6 umgebaut; bis dahin sind sie im Gesamtlauf rot (nur Teillaeufe) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | 11 Minuten Entwicklung (10:45 bis 10:57), Commit 2026-12-10 10:57 |
| Zeilen der Story-Datei | |
| Eigene AC | 5 |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben | 1 |
| Im Browser gefundene Mängel | nicht geprüft (Rauchtest in US-4.6) |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (auch 0) | 0 berichtet |
| Zeit je Phase | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle) | Unit 9, Server-Läufe 2 (27 und Suite 432), IT 13 und 6, Frontend 663; Gegenprobe 1 (rot an `releaseAndDeletionExcludeEachOther:348`); Rauchtest 0 |
