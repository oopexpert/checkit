# US-2.8: Benutzerverzeichnis der Anwendung

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – Manager und Prüfer werden per Anmeldename ausgewählt; Nicht-Administratoren sehen in der Sicherheitsbibliothek nur ihr eigenes Konto.
- **Abhängigkeiten:** US-2.6 (strikt davor, gleiche Benutzer-Dienste)
- **Größe:** groß (Backend)
- **Parallelisierbar mit:** US-2.9, US-2.10 (Migration `V3__user_directory` fest vergeben; Konfliktstelle: Dienste hinter `UserController`)

## Story

Als Administrator möchte ich, dass die Anwendung ein Verzeichnis aller Benutzer (Anmeldename) führt, damit Manager und Prüfer später per Anmeldename zugeordnet werden können, ohne dass Normalbenutzer Benutzerdaten der Sicherheitsbibliothek lesen.

## Scope

- IN: Verzeichniseintrag beim Anlegen und Löschen eines Benutzers (mit Kompensation), Abgleich in der Administratorsitzung (Bestand, verschwundene), Kennzeichnung technischer Konten (Start-Administrator), Auflösung Anmeldename → Benutzerbezug, `V3__user_directory`.
- OUT: Auswahl-/Such-Schnittstelle für Manager und Prüfer (US-2.12, US-2.15), Rechte oder Passwörter im Verzeichnis, Änderung der E1-Benutzerliste, Start-Seeding.

## Gilt

`S-AUTH`, `S-CSRF` (nur Regression der bestehenden Anlege- und Löschrouten; keine neue Route)

## Eigene Akzeptanzkriterien

- **AC1 – Anlegen:** Given der Administrator legt einen Benutzer an, When es gelingt, Then steht der normalisierte Anmeldename (Kleinschreibung) im Verzeichnis; Antworten der Anlegeroute bleiben unverändert.
- **AC2 – Kompensation:** Given das Schreiben des Verzeichniseintrags scheitert nach dem Anlegen, When die Aktion endet, Then wird der Benutzer wieder gelöscht, die Antwort ist 503 `SERVICE_UNAVAILABLE`, die Benutzerliste enthält ihn nicht; scheitert auch das Löschen, ergänzt der nächste Abgleich den Eintrag.
- **AC3 – Löschen:** Given ein Benutzer wird gelöscht, When es gelingt, Then ist er im Verzeichnis nicht mehr auffindbar; bleibt die Zeile nach einem Fehler stehen, entfernt sie der nächste Abgleich.
- **AC4 – Abgleich:** Given Benutzer, die es schon vor dem Verzeichnis gab (auch der Start-Administrator), When ein Abgleich in der Administratorsitzung läuft (Benutzerliste, vor der Manager-Auswahl), Then sind fehlende ergänzt, verschwundene entfernt, der Start-Administrator als technisches Konto markiert; nach dem Start ohne Administratorsitzung ist das Verzeichnis leer (kein Seeding).
- **AC5 – Technische Konten:** Given ein technisches Konto oder ein unbekannter Anmeldename, When er aufgelöst oder zur Auswahl gelistet wird, Then 404 `USER_NOT_FOUND` bzw. nicht enthalten; die E1-Benutzerliste zeigt weiterhin, was sie in E1 zeigt.
- **AC6 – Auflösung:** Given „Anna“ und „anna“, When aufgelöst, Then derselbe Benutzer; jeder Anmeldename hat genau einen Eintrag und genau einen Benutzerbezug.
- **AC7 – Nur Administrator, keine Geheimnisse:** Given ein Nicht-Administrator, When er einen Abgleich auslösen will, Then 403 `FORBIDDEN`; das Verzeichnis enthält nur Anmeldename, Benutzerbezug, technisch-Kennzeichen, Zeitstempel.
- **AC8 – Migration:** Given `V3__user_directory`, When sie läuft, Then gelten `UNIQUE (username)` und `UNIQUE (user_id)`; `MigrationRulesTest` bleibt grün.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | bleibt grün: `UserApiIT.administersUsersAndEnforcesManagerPermissionAndInitialChangeOverHttp`; neu `UserDirectoryServiceTest.refusesNonAdministratorsBeforeReconcile` | |
| S-CSRF | bleibt grün: `UserApiIT` (DELETE mit ungültigem Token → 403) | |
| AC1 | `UserDirectoryServiceTest.storesNormalizedUsernameOnCreate`; `UserApiIT.createWritesDirectoryEntry` | |
| AC2 | `UserAdministrationServiceTest.compensatesWhenDirectoryWriteFails`, `…leavesHealingToReconcileWhenCompensationFails` | |
| AC3 | `UserDirectoryServiceTest.removesEntryOnDelete`, `…staleEntryIsRemovedByReconcile` | |
| AC4 | `UserDirectoryServiceTest.reconcileAddsMissingRemovesGoneAndMarksSeedAdministratorTechnical`, `…startupDoesNotSeed` | |
| AC5 | `UserDirectoryServiceTest.technicalAndUnknownAccountsYieldUserNotFound`, `…excludesTechnicalFromSelection` | |
| AC6 | `UserDirectoryRepositoryIT.resolvesCaseInsensitivelyOneEntryPerUser` | |
| AC7 | `UserApiIT.reconcileRefusedForNonAdministrator`; `UserDirectoryRepositoryIT.storesOnlyDirectoryColumns` | |
| AC8 | `UserDirectoryRepositoryIT.rejectsDuplicateUsernameAndUserId` (SQLSTATE `23505`); `MigrationRulesTest` | |

## Annahmen und offene Fragen

- Annahme: Ein Benutzer, den der Administrator vor dem ersten Abgleich anlegt, ist über AC1 sofort im Verzeichnis; der Bestand kommt beim ersten Abgleich (spätestens bei US-2.12).
- Frage an `@architect`: Wer löst den Abgleich vor der Prüfer-Auswahl durch einen Manager aus (der Manager darf es nicht)? Annahme: nicht nötig, weil die Zuordnung eines Managers (US-2.12) bereits abgleicht.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:30 | Aus Story-Schnitt, Entscheidung 2 der Zusammenfassung, `design.md` Abschnitt 2.2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | n. p. (Backend) |
