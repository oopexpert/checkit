# US-4.3: Mandant (Administrator) und Prüfprofil löschen, auch mit Versionen

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 1 Versionierung
- **Priorität:** Must – ohne Aufräumen der Versionen bleiben nach „Prüfprofil löschen“ eingefrorene Reste zurück, und „Mandant löschen“ scheitert wieder ohne verständliche Meldung (E3-Befund B3); V-E4-1.
- **Abhängigkeiten:** US-4.1 (Versionen und Schema-Stände existieren); Muster US-3.9 (Prüfprofil löschen, `deleteWithQualityData`) und US-2.29 (Mandant löschen, `deleteWithSchema`). Empfehlung: unmittelbar nach US-4.1 oder US-4.2 (siehe Risiko in US-4.1)
- **Größe:** mittel (Backend und Frontend je ein Auftrag, Frontend nur Dialogtext und Zahl; kein Review: Muster-Wiederholung der Kaskade, kein neues Recht; ein neues Integrationsrisiko, der Wettlauf Freigabe gegen Löschen, ist als eigene T3-Methode belegt)
- **Parallelisierbar mit:** keine (gleiche Dateien: `CheckProfileRepositoryPort`/-Adapter, `ClientRepositoryPort`/-Adapter, `ProfileDetailPage`, `de.json`, `smoke.mjs`)

## Story

Als Manager möchte ich ein Prüfprofil samt seinen Versionen löschen können, und als Administrator möchte ich einen Mandanten löschen können, auch wenn Versionen bestanden haben, damit keine eingefrorenen Reste zurückbleiben und nicht mehr benötigte Prüfprofile und Mandanten verschwinden können.

## Scope

- IN:
  - Prüfprofil löschen (Manager): die Versionen des Prüfprofils werden mitgelöscht, ebenso die Schema-Stände, die danach von keiner Version mehr gebraucht werden (ein von einer Version eines anderen Prüfprofils noch verwendeter Schema-Stand bleibt); der Bestätigungsdialog nennt die Zahl der Versionen.
  - Mandant löschen (Administrator): Versionen und Schema-Stände des Mandanten werden mitgelöscht, Versionen allein machen den Mandanten nicht „nicht leer“; die Blockade `CLIENT_NOT_EMPTY` aus US-2.29 und ihre Zähler bleiben unverändert.
  - Wettlauf zwischen Freigabe und Löschen des Prüfprofils.
- OUT:
  - Löschen **einzelner** Versionen, Zurückziehen einer Version (V-E4-6).
  - Regel „Prüfprofil mit Prüfungen löschen“ (Versionen bleiben, solange eine Prüfung sie braucht, Zähler `inspections`): wird vor Teil 2 mit dem Auftraggeber geklärt; in Teil 1 gibt es keine Prüfungen.
  - Neue Rechte oder neue Routen; Mandant löschen bleibt reine Administratoraktion, Prüfprofil löschen reine Manageraktion (wie US-2.29 und US-3.9).

## Gilt

`S-LOESCHEN-DIALOG` (Dialog benennt Gegenstand und Folge, Fokus zuerst „Abbrechen“, Escape, Fokusrückgabe; nur der Text ändert sich), `S-I18N`, `S-A11Y`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-FOKUS-SEITENWECHSEL` (Rückkehr zur Liste: Fokus auf `h1`, wie US-3.9 AC2), `S-NICHT-MEHR-VORHANDEN` (`PROFILE_NOT_FOUND`, `CLIENT_NOT_FOUND` unverändert). `S-AUTH` und `S-CSRF` gelten unverändert für die bestehenden Löschrouten (keine neue Route, keine neue Routenzeile): Die Tests aus US-3.9 und US-2.29 bleiben grün, hier kommt nur der Zusatz „Versionen vorhanden“ in die bestehenden Fälle.

## Eigene Akzeptanzkriterien (nur Abweichungen und Fachverhalten)

- **AC1 – Dialog nennt die Versionen:** Given „Standard“ mit 12 Qualitätsmerkmalen, 3 Qualitätsmerkmaltypen und 2 Versionen (Anzeigestand der Detailseite: aktuelle Version 2), When „Prüfprofil löschen“ betätigt wird, Then erscheint „Prüfprofil ‚Standard‘ löschen?“ mit „Das Prüfprofil, seine 12 Qualitätsmerkmale, seine 3 Qualitätsmerkmaltypen und seine 2 Versionen werden endgültig entfernt. Die Kategorien, Prüfmerkmaltypen und Prüfobjekte des Prüfschemas bleiben erhalten. Das lässt sich nicht rückgängig machen.“ (Einzahl bei „seine Version“; ohne Version entfällt der Teil und der Text entspricht US-3.9 AC1).
- **AC2 – Löschen entfernt die Versionen:** Given die Bestätigung, When bestätigt wird, Then entsteht genau eine Anfrage (wie US-3.9 AC2, 204), die Liste „Prüfprofile“ zeigt den Eintrag nicht mehr (Fokus auf deren `h1`, keine Erfolgsmeldung); von dem Prüfprofil bleiben weder eine Version noch ein Qualitätsmerkmal oder Typ; der Name ist wieder vergebbar, ein neues Prüfprofil gleichen Namens zeigt „Noch nicht freigegeben“, und seine erste Freigabe wird wieder **Version 1** (die Nummerierung des gelöschten Prüfprofils wird nicht fortgesetzt).
- **AC3 – Gemeinsame Schema-Stände bleiben:** Given zwei Prüfprofile des Mandanten, deren Versionen sich einen unveränderten Schema-Stand teilen, When eines gelöscht wird, Then bleibt der Schema-Stand erhalten und die Versionen des anderen Prüfprofils sind unverändert und vollständig lesbar; When das zweite ebenfalls gelöscht wird, Then verschwindet der nicht mehr gebrauchte Schema-Stand mit allen seinen Kopien (Kategorien, Prüfmerkmaltypen, Zuordnungen, Prüfobjekte, Prüfmerkmale).
- **AC4 – Kaskade vollständig, atomar, jede Anweisung einzeln geschützt:** Given ein Prüfprofil mit Versionen, Qualitätsmerkmalen und Typen, When es gelöscht wird, Then geschieht alles in einer Transaktion (scheitert ein Teil, bleiben Prüfprofil, Typen, Qualitätsmerkmale, Versionen und Schema-Stände unverändert); jede einzelne Löschanweisung der Kaskade (Versionen mit ihren Qualitätsmerkmal-Kopien, danach nicht mehr gebrauchte Schema-Stände mit Kopien, danach die bisherige Kaskade aus US-3.9) ist einzeln aufrufbar und mit einem fremden Mandanten bei aktueller Kennung wirkungslos; Daten anderer Prüfprofile und anderer Mandanten bleiben unverändert.
- **AC5 – Wettlauf Freigabe gegen Löschen:** Given ein Manager gibt das Prüfprofil frei, während ein anderer es löscht, Then ist das Ergebnis eindeutig: entweder gewinnt das Löschen (die Freigabe endet mit 404 `PROFILE_NOT_FOUND` oder 409 `RELEASE_CONFLICT`, keine Version bleibt zurück), oder die Freigabe wird vor dem Löschen vollständig festgehalten und vom Löschen mitentfernt; es bleibt nie eine Version ohne Prüfprofil oder ein halb gelöschtes Prüfprofil.
- **AC6 – Mandant löschen entfernt Versionen:** Given ein Mandant, dessen Entwurf leer ist (kein Prüfprofil, keine Kategorie, kein Prüfmerkmaltyp, kein Prüfobjekt), zu dem aber noch Versionen und Schema-Stände gehören, When der Administrator den Mandanten löscht, Then gelingt das (204 wie US-2.29 AC2), alle Versionen und Schema-Stände des Mandanten sind entfernt, und die Zuordnungen werden wie in US-2.29 aufgeräumt; Versionen werden dabei **nicht** als Inhalt gezählt (die Blockade nennt sie nie, kein neues Feld in den Zählern).
- **AC7 – Ende-zu-Ende aus Sicht der Nutzer:** Given ein Mandant mit freigegebenem Prüfprofil „Standard“ (Version 2), When der Manager „Standard“ löscht (AC2) und danach Prüfobjekte, Zuordnungen, Kategorien und Typen aufgeräumt sind, Then kann der Administrator den Mandanten löschen (US-2.29 AC1 und AC2 unverändert); solange noch Entwurf vorhanden ist, bleibt `CLIENT_NOT_EMPTY` mit Zählern wie bisher (Prüfprofile eingeschlossen).
- **AC8 – Mandant löschen atomar mit Versionen:** Given ein Mandant mit Resten an Versionen, When das Löschen von Zeile und Prüfschema in einer späteren Anweisung scheitert, Then bleiben auch die Versionen und Schema-Stände erhalten (Rollback der ganzen Transaktion); die Wiederholung gelingt, und der Schritt „Versionen löschen“ ist einzeln aufrufbar und mit einem fremden Mandanten wirkungslos.

## Prüfung

Ebenen nach `AGENTS.md`. **T3: höchstens drei neue Methoden in bereits bestehenden Klassen, keine neue Klasse** (bewusste Abweichung von „höchstens eine erweiterte Klasse“, weil zwei verschiedene Löschwege, Prüfprofil und Mandant, mit je eigener Kaskade und ein Wettlauf betroffen sind; je Methode höchstens 15 s): `CheckProfileRepositoryIT.profileDeletionRemovesVersionsAndUnusedSchemaReleases` (AC2 bis AC4: Rollback über echtes `23001` in einer späteren Anweisung, jede Anweisung einzeln mit fremdem Mandanten, gemeinsam genutzter Schema-Stand bleibt, andere Prüfprofile bleiben), `CheckProfileRepositoryIT.profileDeletionWaitsForConcurrentRelease` (AC5, offene Transaktion mit Freigabe hält die Zeile, Löschen wartet oder die Freigabe scheitert), `ClientRepositoryIT.clientDeletionRemovesRemainingReleasesAndRollsBack` (AC6 und AC8). Alles andere T1/T2 (Statuscodes, Dialogtexte, Zähler, Rechte, Reihenfolge). **Kein Review.** Gegenproben höchstens zwei, an der erwarteten Assertion rot: (a) die Verwendungsprüfung der Schema-Stände entfernen (löscht auch einen noch gebrauchten Schema-Stand) → `profileDeletionRemovesVersionsAndUnusedSchemaReleases` rot an „Versionen des anderen Prüfprofils bleiben vollständig lesbar“; (b) den Mandantenfilter in der Versionslöschung entfernen → dieselbe Methode rot an „fremder Mandant: Versionen unverändert“. Rauchtest: Abschnitt „US-4.3 …“ (Happy Path: Prüfprofil mit Versionen löschen, danach Mandant löschen durch Administrator; Fehlerpfad: `CLIENT_NOT_EMPTY` bei vorhandenem Entwurf, Dialog bleibt offen), Teillauf gegen den Abzug; Startup-Tests nicht nötig (keine Änderung an `bootstrap/`, Verdrahtung oder Konfiguration; sonst Nachweis im Bericht).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-LOESCHEN-DIALOG | T1 (Frontend), T4 | `ProfileDetailPage.test › Löschdialog nennt Versionen, Einzahl und ohne Version`; `DeleteEntityAction.test` (bestehend); Rauchtest „US-4.3 Prüfprofil mit Versionen löschen“ (Abbrechen und Escape) | ✔ grün |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers profile deletion dialog with versions with axe`; Rauchtest „US-4.3 Dialog bei 320 px“ | ✔ grün |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `ProfileDetailPage.test` (bestehende Tests aus US-3.9 bleiben grün: genau ein `DELETE`, 503 hält Dialog offen, Navigation ersetzend, Fokus auf `h1`); Rauchtest „US-4.3 Prüfprofil mit Versionen löschen“ | ✔ grün |
| S-NICHT-MEHR-VORHANDEN | T2 | `CheckProfileHttpSliceTest.deleteRequiresManagerBeforeAnyEffectsAndCsrf` und `ClientHttpSliceTest` (bestehend, 404 bleibt) | ✔ grün |
| S-AUTH, S-CSRF | T2 | bestehende Zeilen `CheckProfileHttpSliceTest.deleteRequiresManagerBeforeAnyEffectsAndCsrf`, `ClientHttpSliceTest.deleteRequiresAdministratorBeforeAnyEffects` (Fake mit Versionen: bei Verweigerung bleibt alles); `RouteInventoryTest` unverändert | ✔ grün |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| AC1 | T1 (Frontend) | `ProfileDetailPage.test › Löschdialog nennt Versionen, Einzahl und ohne Version` | ✔ grün |
| AC2 | T1, T2, T4 | `CheckProfileServiceTest.deletionAlsoRemovesVersionsExactlyOnce` (Rekorder: Kaskade einmal, Reihenfolge Versionen vor Prüfprofil); `CheckProfileHttpSliceTest.deleteRemovesVersionsAndNewProfileStartsAtVersionOne` (Fake); Rauchtest „US-4.3 Prüfprofil mit Versionen löschen“ (neues „Standard“ zeigt „Noch nicht freigegeben“) | ✔ grün |
| AC3, AC4 | T1, T3 | `CheckProfileServiceTest.sharedSchemaReleaseIsKeptForOtherProfile` (Fake); `CheckProfileRepositoryIT.profileDeletionRemovesVersionsAndUnusedSchemaReleases` | ✔ grün |
| AC5 | T3 | `CheckProfileRepositoryIT.profileDeletionWaitsForConcurrentRelease` | ✔ grün |
| AC6, AC8 | T1, T2, T3 | `ClientDeletionServiceTest.remainingReleasesDoNotBlockAndAreRemovedWithClient`; `ClientHttpSliceTest.administratorDeletesClientWithRemainingReleases` (204, `CLIENT_NOT_EMPTY` ohne Versionszähler, exakte Schlüssel wie US-2.29); `ClientRepositoryIT.clientDeletionRemovesRemainingReleasesAndRollsBack` | ✔ grün |
| AC7 | T4 | Rauchtest „US-4.3 Mandant löschen nach Prüfprofil mit Versionen“ (Aufräumen wie US-3.10, danach Mandant löschen), „US-4.3 Mandant löschen blockiert“ (Zähler wie bisher) | ✔ grün |

## Annahmen und offene Fragen

- **Annahme des Orchestrators (V-E4-1, vom Auftraggeber nicht bestätigt):** Ein Prüfprofil darf gelöscht werden; seine Versionen werden mitgelöscht, solange keine Prüfung darauf existiert. Die Regel mit Prüfungen wird **vor Teil 2** geklärt (Frage an den Auftraggeber, `@strategist`).
- **Entscheidung des Auftraggebers (V-E4-1):** Der Administrator darf einen Mandanten löschen, auch wenn Versionen bestehen; die Versionen werden mit dem Mandanten gelöscht.
- **Annahme:** Mit der Regel „Löschen des Prüfprofils räumt Versionen auf“ ist ein Mandant mit **leerem** Entwurf in Teil 1 normalerweise ohne Versionen; AC6 sichert deshalb Reste ab (z. B. aus dem Zwischenstand nach US-4.1) und die Zusage der Entscheidung. Versionen blockieren nie; ein Zähler `releases` in `CLIENT_NOT_EMPTY` entsteht nicht (Entwurf Abschnitt 5).
- **Annahme:** Die Zahl der Versionen im Dialog ist die aktuelle Versionsnummer (es werden in Teil 1 keine einzelnen Versionen gelöscht, die Nummern sind lückenlos); aus dem Anzeigestand der Detailseite (aktuelle Version aus US-4.1), kein zusätzlicher Aufruf. Gelöscht wird stets der aktuelle Bestand, kein Fehler bei Abweichung (wie US-3.9). Frage `@architect`: bestätigen oder die Zahl serverseitig liefern.
- **Frage `@architect`:** Mechanismus für AC5 (die Freigabe sperrt die Zeile des Prüfprofils, wie US-3.9 AC5 für die Qualitätsmerkmale) ist in US-4.1 mitzubauen, der Beleg steht erst hier; bitte im Design von US-4.1 festhalten, damit keine Nachbesserung am Kopierweg nötig wird.
- **Hinweis Sicherheit/Reihenfolge:** Rechtefrage unverändert (Manager für Prüfprofil, Administrator für Mandant); die Rechteprüfung steht vor der Suche; alle drei Kaskadenanweisungen für Versionen sind mandantengebunden (Mandantenfilter, E2-Lehre 2: jede Anweisung einzeln aufrufbar und einzeln gegengeprüft).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-09 22:14 | Aus Story-Schnitt E4 Teil 1 (Entscheidungen des Auftraggebers 2026-12-09) |
| In Progress (**Beginn**) | 2026-12-10 07:16 | Reihenfolge: vor US-4.2 (Orchestrator, Risiko aus US-4.1) |
| Done (**Commit**) | 2026-12-10 08:31 | Kein Review (Regel); Volllauf Rauchtest 188/188 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | ca. 1 h 10 (Beginn 2026-12-10 07:16, Commit 2026-12-10 08:31) |
| Zeilen der Story-Datei | |
| Eigene AC | 8 |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben | 3 (Backend, Frontend, Rauchtest) |
| Im Browser gefundene Mängel | 0 (ein Skriptfehler: Wartebedingung auf Tabelle statt Leerzustand) |
| Laufzahlen (Maven, npm, Rauchtest, Gegenproben, Server-Testläufe) | ITs 17/17 (3 Klassen), Unit+Server 418, Frontend 656; Server-Laeufe 2; Gegenproben 2: (a) rot an "Versionen des anderen Pruefprofils bleiben vollstaendig lesbar", (b) rot an der Zeile "fremder Mandant loescht keine Versionen" (Orchestrator an Ausgabedatei geprueft; erste Backend-Meldung war unzureichend, Gegenprobe (b) ohne eigene Meldung, ansonsten belegt); Rauchtest Volllauf 188/188 (252 s) |
