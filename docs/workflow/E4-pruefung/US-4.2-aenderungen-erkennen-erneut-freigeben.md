# US-4.2: Änderungen erkennen und erneut freigeben (Version 2 und folgende)

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 1 Versionierung
- **Priorität:** Must – ohne Erkennung von Änderungen und erneute Freigabe wäre Version 1 endgültig; Änderungen am Entwurf wirken erst mit der nächsten Freigabe (Roadmap).
- **Abhängigkeiten:** US-4.1 (Freigabe, Tabellen, Abschnitt „Freigabe“, Dialog). Fachgrundlage: [versionierung-entwurf.md](versionierung-entwurf.md) Abschnitte 2 und 4, V-E4-3 (nur Ja/Nein, keine Liste der Unterschiede)
- **Größe:** mittel (Backend und Frontend je ein Auftrag; kein Review: keine neue SQL-Art, kein neues Recht)
- **Parallelisierbar mit:** keine (gleiche Dateien wie US-4.1: `ProfileReleaseService`, Abschnitt „Freigabe“, `de.json`, `registry.tsx`, `smoke.mjs`)

## Story

Als Manager eines Mandanten möchte ich sehen, ob sich Prüfschema oder Prüfprofil seit der letzten Freigabe geändert haben, und nur dann eine neue Version freigeben können, damit Versionen nur bei tatsächlichen Änderungen entstehen und ich weiß, was die nächste Freigabe festhält.

## Scope

- IN: Ja/Nein „geändert“, getrennt nach Prüfschema und Prüfprofil, im Status; „Keine Änderungen seit Version n“ ohne Aktion; Freigabe nur bei Änderung (409 `NOTHING_TO_RELEASE` aus echtem Vergleich statt der Übergangsregel aus US-4.1 AC9); Schutz „freigegeben wird, was der Manager sah“ (`changeToken`, 409 `DRAFT_CHANGED`, 422 `CHANGE_TOKEN_REQUIRED`); Version 2 und folgende (Nummer je Prüfprofil); Wiederverwendung eines unveränderten Schema-Stands bei weiteren Freigaben und beim zweiten Prüfprofil.
- OUT: Liste oder Aufschlüsselung der konkreten Unterschiede („Prüfobjekt WC 3 neu“): nicht umsetzen (V-E4-3), auch nicht als Backlog; Versionsübersicht, Ansicht älterer Versionen, Zurücksetzen auf eine Version (V-E4-7, V-E4-8); Änderungshinweise in der Prüfprofil-Liste (die Liste zeigt weiterhin nur „Version n“).

## Gilt

Wie US-4.1: `S-AUTH` (Manager; Routenzeile unverändert), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`PROFILE_NOT_FOUND`); der Bestätigungsdialog folgt **AC2 aus US-4.1** (Fokus zuerst „Abbrechen“, Escape, Fokusrückgabe, kein Eingabefeld), nur der Text nennt die nächste Versionsnummer.

## Eigene Akzeptanzkriterien (nur Abweichungen und Fachverhalten)

- **AC1 – Status mit Änderungen:** Given „Standard“ ist als Version 1 freigegeben und danach wurde im Entwurf etwas am Prüfschema geändert (z. B. neues Prüfobjekt „WC 3“), When der Abschnitt „Freigabe“ geladen wird, Then zeigt er „Aktuell freigegeben: Version 1 (am …, von …)“ und „Seit Version 1 geändert: Prüfschema“, dazu den Hinweis „Das Prüfschema gilt für alle Prüfprofile dieses Mandanten.“ (Erklärung, warum auch unberührte Prüfprofile Änderungen zeigen) und die Schaltfläche „Prüfprofil freigeben“; bei Änderung nur im Prüfprofil (Haken, Qualitätsmerkmaltyp, Name) „Seit Version 1 geändert: Prüfprofil“, bei beidem „Seit Version 1 geändert: Prüfschema, Prüfprofil“ (Zustand in Worten, nicht nur farblich).
- **AC2 – Keine Änderungen:** Given nach Version 1 wurde nichts geändert (oder Änderungen wurden rückgängig gemacht, auch umbenennen und zurück), When der Abschnitt geladen wird, Then zeigt er „Keine Änderungen seit Version 1“ als Text **statt** der Schaltfläche (keine deaktivierte Schaltfläche); zählt der Inhalt, nicht die Zahl der Schreibvorgänge: Zeitstempel und der Zähler der optimistischen Sperre allein sind keine Änderung, die Reihenfolge der Einträge ebenfalls nicht.
- **AC3 – Zwei getrennte Hinweise:** Given eine Änderung nur an Kategorie, Prüfmerkmaltyp, Zuordnung, Gewichtung, Prüfobjekt, Prüfmerkmal (auch Maximalwert und Einheit), Then zeigt der Status „Prüfschema“ (und nicht „Prüfprofil“); Given eine Änderung nur an Qualitätsmerkmaltyp, Qualitätsmerkmal oder Name des Prüfprofils, Then „Prüfprofil“ (und nicht „Prüfschema“) (Annahme: der Name des Prüfprofils gehört zum Prüfprofil, siehe unten).
- **AC4 – Erneut freigeben:** Given es gibt Änderungen, When „Prüfprofil freigeben“ betätigt und im Dialog („… wird als Version 2 festgehalten …“) bestätigt wird, Then entsteht genau eine Anfrage (201), der Abschnitt zeigt „Aktuell freigegeben: Version 2 (am …, von …)“ und „Keine Änderungen seit Version 2“, der Fokus liegt auf der Überschrift „Freigabe“ (Auslöser entfällt), keine zusätzliche Erfolgsmeldung, die Prüfprofil-Liste zeigt „Version 2“; **Version 1 bleibt unverändert** (Inhalt und Nummer), die höchste Nummer ist die aktuelle Version.
- **AC5 – Freigabe nur bei Änderung (Server):** Given keine Änderung seit der aktuellen Version, When eine Freigabe angefragt wird (zweites Fenster, veralteter Dialog), Then 409 `NOTHING_TO_RELEASE` ohne Wirkung (keine neue Nummer, keine Kopie); die Oberfläche zeigt im Dialog „Seit Version n gibt es keine Änderungen.“ (Dialog bleibt offen, Fokus auf der Hauptaktion nach S-FOKUS-FEHLER), beim Schließen lädt der Abschnitt neu und zeigt „Keine Änderungen seit Version n“.
- **AC6 – Freigegeben wird, was der Manager sah:** Given der Manager sah den Stand mit Änderungen, und ein Kollege ändert den Entwurf, bevor der Manager bestätigt, When bestätigt wird, Then 409 `DRAFT_CHANGED` ohne Wirkung (die Änderung des Kollegen wird nicht unbemerkt mitfreigegeben); die Oberfläche zeigt im Dialog „Das Prüfprofil wurde inzwischen geändert. Prüfen Sie den aktuellen Stand und bestätigen Sie erneut.“, lädt den Status neu (Hinweise und Versionsnummer im Dialog aktuell), der Dialog bleibt offen, und die erneute Bestätigung gibt den neuen Stand frei. Der Nachweis des gesehenen Stands (`changeToken`) enthält keine fachlichen Daten und keine Ids und ist für Benutzer unsichtbar.
- **AC7 – Nachweis erforderlich:** Given eine Freigabeanfrage ohne `changeToken`, Then 422 `VALIDATION_FAILED` mit Feldfehler `CHANGE_TOKEN_REQUIRED` (Feld `changeToken`); es wird nichts freigegeben. Das gilt auch für die Erstfreigabe aus US-4.1 (Änderung des Vertrags; die Oberfläche aus US-4.1 sendet ab jetzt den Nachweis); das Status-Lesen liefert den Nachweis nur, wenn es etwas freizugeben gibt (ohne Version immer, bei „Keine Änderungen“ nicht).
- **AC8 – Gleichzeitige Freigabe der nächsten Version:** Given zwei Manager geben gleichzeitig die nächste Version frei, Then entsteht genau eine (z. B. Version 2), die andere endet mit 409 `RELEASE_CONFLICT` (Meldung und Neuladen wie US-4.1 AC8); keine doppelte Nummer.
- **AC9 – Schema-Stand wird wiederverwendet:** Given ein unveränderter Prüfschema-Stand (zweites Prüfprofil desselben Mandanten bei gleichem Stand; Stand A, dann B, dann wieder A), When die Freigabe erfolgt, Then wird kein zweiter Schema-Stand angelegt (die Zahl der eingefrorenen Schema-Stände je Mandant und Inhalt bleibt 1), beide Prüfprofil-Versionen verweisen auf denselben Stand, und jede Version zeigt weiter ihren vollständigen Inhalt; ein veränderter Stand legt einen neuen Schema-Stand an.
- **AC10 – Änderung an einem anderen Prüfprofil wirkt auf den Hinweis „Prüfschema“:** Given zwei Prüfprofile des Mandanten, beide freigegeben, und eine Änderung am Prüfschema, Then zeigen **beide** „Seit Version n geändert: Prüfschema“; eine Änderung an den Qualitätsmerkmalen des einen zeigt „Prüfprofil“ nur bei diesem.
- **AC11 – Nummern je Prüfprofil:** Given zwei Prüfprofile, Then zählen ihre Versionen unabhängig (jedes beginnt bei 1); die Nummer ist eine Fachnummer ohne technische Id.

## Prüfung

Ebenen nach `AGENTS.md`. **T3: genau eine neue Methode** in der Klasse `ProfileReleaseRepositoryIT` aus US-4.1 (`schemaReleaseIsReusedForUnchangedStateAndNotForChangedState`, Zeilenzahl der Schema-Stände bleibt 1; zweites Prüfprofil und A-B-A; Javadoc der Klasse bleibt gültig). Alles andere (Erkennung, Codes, Token, Texte) T1/T2. **Kein Review** (keine neue SQL-Art; Wettlauf und Sperren sind in US-4.1 geprüft). Gegenproben höchstens zwei, an der erwarteten Assertion rot: (a) Token-Vergleich im Dienst entfernen → `ProfileReleaseServiceTest.changedDraftSinceViewIsRefusedWithDraftChanged` rot („nichts freigegeben, `DRAFT_CHANGED`“); (b) Digest-Vergleich für `NOTHING_TO_RELEASE` entfernen → `ProfileReleaseHttpSliceTest.releaseWithoutChangeIsRefused` rot („keine zweite Version“). Rauchtest: Abschnitt „US-4.2 …“ (Happy Path: ändern, „Seit Version 1 geändert“, Version 2; Fehlerpfad: zweites Fenster ändert, `DRAFT_CHANGED` im Dialog), Teillauf gegen den Abzug.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `ProfileReleaseHttpSliceTest.releaseRoutesRequireManagerBeforeAnyEffectsAndCsrf` (aus US-4.1, jetzt mit Token im Körper); `RouteInventoryTest` unverändert | ✔ grün |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend), T4 | `ProfileReleaseSection.test › sendet bei Doppelklick genau eine Freigabe-Anfrage mit Nachweis` (erweitert); Rauchtest „US-4.2 Version 2 freigeben“ | ✔ grün |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers release section with changes, without changes, conflict and draft-changed with axe`; Rauchtest „US-4.2 Abschnitt bei 320 px“ | ✔ grün |
| S-NICHT-MEHR-VORHANDEN | T2 | `ProfileReleaseHttpSliceTest` (404 `PROFILE_NOT_FOUND` bei Status und Freigabe, bestehend aus US-4.1, bleibt grün) | ✔ grün |
| AC1, AC2, AC3 | T1, T1 (Frontend), T2, T4 | `ProfileContentTest.everyFieldChangesDigest` und `.orderOfRowsDoesNotChangeDigest` (Empfindlichkeit je Feld des Wertobjekts, Reihenfolge-Unabhängigkeit, Zeitstempel und `version` ohne Einfluss); `ProfileReleaseServiceTest.reportsSchemaAndProfileChangesSeparately`, `.revertedChangeCountsAsUnchanged`; `ProfileReleaseHttpSliceTest.statusShowsSeparateChangeFlagsAndToken`; `ProfileReleaseSection.test › zeigt Hinweise Prüfschema und/oder Prüfprofil und die Aktion`, `› zeigt Keine Änderungen statt Schaltfläche`; Rauchtest „US-4.2 Änderung erkennen“ | ✔ grün |
| AC4, AC11 | T1, T2, T1 (Frontend), T4 | `ProfileReleaseServiceTest.nextReleaseGetsNextNumberAndKeepsPreviousUntouched`; `ProfileReleaseHttpSliceTest.secondReleaseReturnsNumberTwoAndListShowsIt`, `.numbersCountPerProfile`; `ProfileReleaseSection.test › nach erneuter Freigabe Version 2, Fokus auf Überschrift, keine Erfolgsmeldung`; Rauchtest „US-4.2 Version 2 freigeben“ | ✔ grün |
| AC5 | T1, T2, T1 (Frontend) | `ProfileReleaseServiceTest.releaseWithoutChangeIsRefusedBeforeAnyWrite`; `ProfileReleaseHttpSliceTest.releaseWithoutChangeIsRefused` (409 `NOTHING_TO_RELEASE`, keine zweite Version); `ProfileReleaseSection.test › NOTHING_TO_RELEASE nennt die Version und lädt beim Schließen neu` | ✔ grün |
| AC6 | T1, T2, T1 (Frontend), T4 | `ProfileReleaseServiceTest.changedDraftSinceViewIsRefusedWithDraftChanged`; `ProfileReleaseHttpSliceTest.staleTokenReturnsDraftChangedWithoutEffect`; `ProfileReleaseSection.test › DRAFT_CHANGED lädt den Status neu, hält den Dialog offen und erlaubt erneute Bestätigung`; Rauchtest „US-4.2 Freigabe nach Änderung eines Kollegen“ (zweites Fenster) | ✔ grün |
| AC7 | T1, T2 | `ProfileReleaseServiceTest.missingTokenIsRejectedAsFieldError`; `ProfileReleaseHttpSliceTest.missingChangeTokenReturns422` (Feldfehler `CHANGE_TOKEN_REQUIRED`); `profileReleases.test.ts › sendet den Nachweis aus dem Status und nutzt die exakten Backend-Codes` | ✔ grün |
| AC8 | T1, T2 | `ProfileReleaseServiceTest.conflictOnNextReleaseIsReportedAsReleaseConflict`; `ProfileReleaseHttpSliceTest.releaseConflictReturns409` (Beleg der gleichzeitigen Ausführung gegen die Datenbank: US-4.1 `concurrentFirstReleasesLetExactlyOneWin`, gleicher Mechanismus; keine zusätzliche IT) | ✔ grün |
| AC10 | T1, T2 | `ProfileReleaseServiceTest.schemaChangeShowsForEveryProfileOfClientButProfileChangeOnlyForItsOwn`; `ProfileReleaseHttpSliceTest.statusOfTwoProfilesReflectsSharedSchema` | ✔ grün |
| AC9 | T1, T3 | `ProfileReleaseServiceTest.unchangedSchemaStateIsReusedForSecondProfile`; `ProfileReleaseRepositoryIT.schemaReleaseIsReusedForUnchangedStateAndNotForChangedState` (A, B, A und zweites Prüfprofil: Zeilenzahl `schema_release` bleibt 1; veränderter Stand legt neuen an; beide Versionen lesen ihren vollständigen Inhalt) | ✔ grün |

## Annahmen und offene Fragen

- **Annahme (Orchestrator, V-E4-3):** Die Ja/Nein-Erkennung getrennt nach Prüfschema und Prüfprofil ist Voraussetzung für „Freigabe nur bei Änderung“; vom Auftraggeber nicht ausdrücklich bestätigt, die Liste der Unterschiede ist ausdrücklich abgelehnt.
- **Annahme:** „Prüfschema geändert“ bezieht sich auf alles, was in den Schema-Stand eingeht (Kategorien, Prüfmerkmaltypen mit Einheit, Zuordnungen mit Gewichtung, Prüfobjekte, Prüfmerkmale mit Maximalwert); „Prüfprofil geändert“ auf Qualitätsmerkmaltypen, Qualitätsmerkmale und den Namen des Prüfprofils (der Name ist Teil der Version, `profile_release.name`). Der Name gehört damit zu AC3 „Prüfprofil“; bitte `@architect` bestätigen, ob der Name in den Digest eingeht (alternativ: Umbenennen ist keine Änderung; dann entfällt das Name-Beispiel in AC1 und AC3).
- **Annahme:** Die Umbenennung „Maximalwert“ zu „Standardmenge“ (F-E4-10) betrifft später Entwurf und Kopie gemeinsam und ändert Digest und Kopie in einem Schritt; hier gilt die Bezeichnung `max_value`.
- **Annahme:** `DRAFT_CHANGED` hält den Dialog offen (Meldung, Status und Nummer im Dialog aktualisiert) statt ihn zu schließen; der Entwurf sagt „lädt den Status neu und fragt erneut“. Alternative (Dialog schließt, Fokus auf den Auslöser) ist gleichwertig, falls UX es vorzieht.
- **Annahme:** `changeToken` ist ein undurchsichtiger Wert, der sich aus dem Digest ableitet (Entwurf Abschnitt 2); Vertragsänderung gegenüber US-4.1 (Erstfreigabe mit Nachweis, AC7) ist bewusst; die Alternative, den Nachweis bereits in US-4.1 zu bauen, steht dort als Frage an `@architect`.
- **Hinweis Kosten:** Der Status berechnet den Digest bei jedem Laden aus dem ganzen Stand des Mandanten (Entwurf Abschnitt 2: Datenmenge klein, Messung zum Etappenende); die Prüfprofil-Liste zeigt deshalb nur die Nummer, keine Änderungshinweise.
- **Hinweis UX:** Der Hinweis „Das Prüfschema gilt für alle Prüfprofile dieses Mandanten.“ steht nur, wenn „Prüfschema“ unter den Änderungen genannt wird; die Hinweiszeile wiederholt weder die Abschnittsüberschrift noch den Namen des Prüfprofils.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-09 22:14 | Aus Story-Schnitt E4 Teil 1 (Entscheidungen des Auftraggebers 2026-12-09) |
| In Progress (**Beginn**) | 2026-12-10 08:34 | Orchestrator-Entscheidung: Name des Pruefprofils zaehlt als Aenderung des Pruefprofils; Vergleich des Namens zusaetzlich zum Digest (Digest-Format aus US-4.1 unveraendert) |
| Done (**Commit**) | 2026-12-10 09:31 | Kein Review (Regel); Volllauf Rauchtest 189/189 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | ca. 1 h 05 (Beginn 2026-12-10 08:34, Commit 2026-12-10 09:31) |
| Zeilen der Story-Datei | |
| Eigene AC | 11 |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben | 5 (Backend mit zwei Fortsetzungen, Frontend, Rauchtest) |
| Im Browser gefundene Mängel | 0 echte; 1 Skriptanpassung (US-4.1-Konfliktpfad: 415/NOTHING_TO_RELEASE durch neuen Vertrag mit Nachweis) |
| Laufzahlen (Maven, npm, Rauchtest, Gegenproben, Server-Testläufe) | IT 4/4, Unit+Server 432, Frontend 661; Server-Laeufe 3 (zwei gezielte wegen korrigierter Testannahme, final); Gegenproben 2: (a) rot an "Expected DraftChangedException to be thrown", (b) zunaechst NICHT rot (Fake bildete den Schutz ab = Schutz ohne Test), behoben durch IT-Assertion gegen den Adapter, dann rot an "unveraenderter Stand wird unter der Profilsperre abgelehnt"; Rauchtest Teillaeufe 7, Volllauf 189/189 (265 s) |

## Hinweis aus der Umsetzung

Der Backend-Entwickler meldete nach der Gegenprobe (b) einen gruenen IT-Lauf, obwohl der Adapter noch im Probezustand war (Vergleich entfernt); der Orchestrator fand das in der Ausgabedatei (Failures: 1) und liess den Zustand wiederherstellen. Lehre: Berichte zu Gegenproben immer an den Ausgabedateien und am Code nachpruefen (Vergleich im Adapter per Grep).
