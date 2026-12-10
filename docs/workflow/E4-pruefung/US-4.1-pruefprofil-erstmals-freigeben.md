# US-4.1: Prüfprofil erstmals freigeben (eingefrorene Version 1 von Prüfschema und Prüfprofil)

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 1 Versionierung
- **Priorität:** Must – ohne freigegebene Version kann es in Teil 2 keine Prüfung geben; die Freigabe ist die Grundentscheidung der Versionierung (Roadmap, F-E4-9).
- **Abhängigkeiten:** keine neue Story; baut auf E2 (Prüfschema) und E3 (Prüfprofil, Qualitätsmerkmale, Vorschau). Fachgrundlage: [versionierung-entwurf.md](versionierung-entwurf.md) (Abschnitt „Entscheidungen des Auftraggebers“ geht dem übrigen Text vor; Abschnitte 1 bis 4 und 6), [entscheidungen.md](entscheidungen.md) (V-E4-1 bis V-E4-9)
- **Größe:** groß (Backend B1 Persistenz und Domäne, B2 Dienst und HTTP, Frontend F; Review Pflicht: erste schreibende `REPEATABLE READ`-Transaktion, neue SQL-Art)
- **Parallelisierbar mit:** keine (Konfliktstellen: Migrationsliste und `MigrationRulesTest`, `HttpServer`/`registerProfileRoutes`, `RouteInventoryTest`, `ExceptionMapper`, `router.tsx`, `de.json`, `sandbox/registry.tsx`, `smoke.mjs`, `docs/stories/INDEX.md`)

## Story

Als Manager eines Mandanten möchte ich ein Prüfprofil erstmals freigeben, damit der aktuelle Stand von Prüfschema und Prüfprofil als unveränderliche Version 1 festgehalten ist und spätere Änderungen am Arbeitsstand diese Version nicht verändern.

## Scope

- IN:
  - Begriffe: **Entwurf** = der heutige Arbeitsstand der Pflegeseiten aus E2 und E3 (immer vorhanden); **Version** = eingefrorene, unveränderliche Kopie von Prüfschema-Stand und Prüfprofil (Code: `ProfileRelease`/`SchemaRelease`, Feld `releaseNumber`, Fehlercodes `RELEASE_*`; Oberfläche „Version“ und „Prüfprofil freigeben“).
  - Abschnitt „Freigabe“ auf der Detailseite des Prüfprofils mit Status, Aktion „Prüfprofil freigeben“ und Bestätigungsdialog; Anzeige der aktuellen Version (Nummer, Datum, Anmeldename des Freigebenden).
  - Freigeben legt Version 1 an: vollständige Kopie des Prüfschema-Stands (Kategorien, Prüfmerkmaltypen, Zuordnungen mit Gewichtung, Prüfobjekte, Prüfmerkmale mit Maximalwert) und des Prüfprofils (Qualitätsmerkmaltypen, Qualitätsmerkmale), in **einer** Transaktion mit in sich stimmigem Stand.
  - Prüfprofil-Liste zeigt je Prüfprofil „Version n“ bzw. „Nicht freigegeben“.
  - Migrationen nur für neue Tabellen (V15 Schema-Stand, V16 Profil-Version), keine Datenmigration; bestehende Prüfprofile beginnen ohne Version.
- OUT:
  - Erkennen von Änderungen, getrennte Hinweise „Prüfschema/Prüfprofil geändert“, `changeToken`, zweite und weitere Version: US-4.2 (nur die Erstfreigabe hier).
  - Löschen von Prüfprofil oder Mandant mit Versionen, Aufräumen der Versionen: US-4.3 (bis dahin lässt „Prüfprofil löschen“ Versionen zurück, siehe Annahmen).
  - Bemerkung zur Freigabe (V-E4-4), Rücknahme oder Sperre einer Version (V-E4-6), Zurücksetzen des Entwurfs auf eine Version (V-E4-7), Liste der Unterschiede (V-E4-3), Versionsübersicht und eigene Ansicht einer Version (V-E4-8): nicht gebaut und nicht als Backlog geplant.
  - Lesen der aktuellen Version durch Prüfer, Prüfungen auf Versionen: E4 Teil 2.
  - Umbenennung „Maximalwert“ zu „Standardmenge“ (F-E4-10, V-E4-9): später für Entwurf und Kopie gemeinsam.
  - Rauchtest-Gesamtlauf und Demo-Anleitung: US-4.4 (hier nur der eigene Rauchtest-Abschnitt).

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“, also Manager des Mandanten; Prüfer und Administrator 403 `FORBIDDEN`, fremder oder unbekannter Mandant 404 `CLIENT_NOT_FOUND`, wie US-3.9), `S-CSRF` (Freigeben ist eine Änderungsanfrage), `S-DOPPELKLICK` (genau eine Freigabe-Anfrage; ein serverseitiger Doppelsendungsschutz folgt aus AC8), `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`PROFILE_NOT_FOUND`: „Dieses Prüfprofil existiert nicht mehr.“; AC11)

Nicht anwendbar: `S-FOKUS-SEITENWECHSEL` (kein Ortswechsel; Fokus nach der Freigabe: AC3), `S-LOESCHEN-REFERENZ`, `S-LOESCHEN-DIALOG` (keine Löschung; die Dialogmechanik ist in AC2 als eigenes Kriterium beschrieben), `S-DOPPELTER-NAME`.

## Eigene Akzeptanzkriterien

**Oberfläche**

- **AC1 – Status vor der Freigabe:** Given die Detailseite eines Prüfprofils ohne Version, When sie geöffnet wird, Then zeigt der Abschnitt mit der Überschrift „Freigabe“ (eigene Ebene `h2`, oberhalb der Qualitätsmerkmaltypen) den Status „Noch nicht freigegeben“ in Worten (nicht nur Farbe oder Symbol) und die Schaltfläche „Prüfprofil freigeben“ (nicht deaktiviert); der Abschnitt wiederholt weder den Namen des Prüfprofils noch „Freigabe“ als Unterüberschrift oder umschreibende Beschreibung.
- **AC2 – Bestätigung vor der Freigabe:** Given der Abschnitt „Freigabe“, When „Prüfprofil freigeben“ betätigt wird, Then öffnet sich ein modaler Dialog „Prüfprofil ‚Standard‘ freigeben?“ mit „Der aktuelle Stand des Prüfschemas und dieses Prüfprofils wird als Version 1 festgehalten. Neue Prüfungen entstehen auf dieser Version, bestehende Prüfungen bleiben auf ihrer Version. Eine Version lässt sich nicht zurücknehmen; Korrekturen erfolgen über eine neue Version.“, den Aktionen „Prüfprofil freigeben“ und „Abbrechen“ und **ohne** Eingabefeld (keine Bemerkung); der Fokus liegt zuerst auf „Abbrechen“ (die Freigabe ist nicht rücknehmbar), Escape bricht ab, beim Schließen ohne Freigabe kehrt der Fokus zur Schaltfläche „Prüfprofil freigeben“ zurück, und nichts wurde verändert (keine Anfrage, keine Version).
- **AC3 – Freigeben und Ergebnis:** Given der Dialog, When „Prüfprofil freigeben“ im Dialog betätigt wird, Then entsteht genau eine Anfrage (`POST`, 201), der Dialog schließt, der Abschnitt zeigt „Aktuell freigegeben: Version 1 (am 09.12.2026, von anna)“ (Datum deutsch formatiert, Anmeldename des Freigebenden; die Nummer trägt ihr Bezugswort „Version“), die Schaltfläche „Prüfprofil freigeben“ wird in diesem Abschnitt nicht mehr angeboten, der Fokus liegt auf der Überschrift „Freigabe“ (der Auslöser entfällt), es erscheint **keine** zusätzliche Erfolgsmeldung (die Folgeansicht zeigt das Ergebnis), und der neue Status ist für Hilfstechnik wahrnehmbar (Statusbereich, der die Änderung ansagt; bei reduzierter Bewegung unverändert, da ohne Animation).
- **AC4 – Prüfprofil-Liste:** Given die Liste der Prüfprofile, When sie angezeigt wird, Then zeigt jeder Eintrag seinen Freigabestand mit Bezugswort („Version 1“ bzw. „Nicht freigegeben“, Beschriftung nicht nur farblich); nach der Freigabe zeigt die Liste für dieses Prüfprofil „Version 1“; auf 320 px bleiben alle Einträge, Angaben und Funktionen erhalten (nur Anordnung, Umbruch oder Scrollen wechseln, kein horizontales Scrollen der Seite).
- **AC5 – Umbenennen berührt die Version nicht:** Given „Standard“ ist als Version 1 freigegeben, When das Prüfprofil in „Basis“ umbenannt wird, Then zeigen Detailseite und Liste „Basis“ weiterhin „Version 1“ als aktuelle Version (die Zuordnung der Version folgt dem Prüfprofil, nicht dem Namen).

**Fachverhalten der Freigabe**

- **AC6 – Version ist eine vollständige, unveränderliche Kopie:** Given ein Prüfprofil mit Kategorien, Prüfmerkmaltypen (Einheit), Zuordnungen mit Gewichtung, Prüfobjekten, Prüfmerkmalen (Maximalwert, auch Dezimalwert und „ohne“), Qualitätsmerkmaltypen und Qualitätsmerkmalen, When es freigegeben wird, Then enthält die Version genau diesen Stand, vollständig (jede dieser Arten ist belegt; kein Feld fehlt); When danach im Entwurf umbenannt, geändert, hinzugefügt oder gelöscht wird (Kategorie, Prüfobjekt, Haken, Gewichtung, Prüfmerkmaltyp, Qualitätsmerkmaltyp, Prüfprofil-Name), Then bleibt die Version unverändert, und Versionen erzeugen **keine neue Löschblockade**: das Löschen und Ändern im Entwurf verhält sich genau wie vor der Freigabe (Blockaden und Meldungen aus E2 und E3 unverändert).
- **AC7 – Alles oder nichts und stimmiger Stand:** Given die Freigabe, Then entsteht entweder die vollständige Version oder gar nichts (kein halber Schema-Stand, keine Version ohne Qualitätsmerkmale, wenn ein Teil der Kopie scheitert); Given ein anderer Manager ändert den Entwurf, während die Freigabe läuft, Then enthält die Version einen in sich stimmigen Stand (keine Mischung aus vorher und nachher innerhalb der Version), und die gleichzeitige Änderung gehört zur nächsten Version.
- **AC8 – Gleichzeitige Erstfreigabe:** Given zwei Manager geben dasselbe noch nicht freigegebene Prüfprofil gleichzeitig frei, Then entsteht genau eine Version 1; die zweite Anfrage endet mit 409 `RELEASE_CONFLICT`, die Oberfläche zeigt im Dialog „Dieses Prüfprofil wurde gerade freigegeben. Schließen Sie den Dialog, um den aktuellen Stand zu sehen.“ (Dialog bleibt offen, Fokus auf der Hauptaktion nach S-FOKUS-FEHLER), beim Schließen wird der Abschnitt neu geladen und zeigt „Aktuell freigegeben: Version 1 …“; es gibt weder eine zweite Nummer 1 noch eine automatische Wiederholung.
- **AC9 – Übergangsregel bis US-4.2:** Given das Prüfprofil hat bereits eine Version, When eine Freigabe angefragt wird (zweites Fenster, veralteter Dialog), Then antwortet das Backend 409 `NOTHING_TO_RELEASE` ohne Wirkung (keine zweite Version, keine Kopie); die Oberfläche behandelt den Code wie AC8 (Meldung im Dialog, Neuladen beim Schließen). *Vorläufig:* ab US-4.2 gilt stattdessen der Vergleich mit dem Stand der aktuellen Version, und eine zweite Version ist möglich (Annahme, siehe unten).
- **AC10 – Rechte und Mandantengrenze:** Given ein Prüfer, ein Administrator oder ein Manager eines anderen Mandanten, When er den Freigabestatus liest oder freigibt, Then 403 `FORBIDDEN` bzw. 404 `CLIENT_NOT_FOUND`, es entsteht keine Version und es werden keine Daten geliefert; die Rechteprüfung steht vor jeder Suche; ein Prüfer sieht den Abschnitt „Freigabe“ nicht (die Seite zeigt ihm unter derselben Adresse „Keine Berechtigung“ wie bisher). Auf Persistenzebene ist jede Lese- und Schreibanweisung der Freigabe mit einem fremden Mandanten bei aktueller Kennung des Prüfprofils wirkungslos.
- **AC11 – Prüfprofil nicht mehr vorhanden:** Given das Prüfprofil wurde inzwischen gelöscht (anderes Fenster), When der Status geladen oder die Freigabe bestätigt wird, Then 404 `PROFILE_NOT_FOUND`; die Seite zeigt „Dieses Prüfprofil existiert nicht mehr.“ mit Rückweg zur Liste; im Dialog bleibt dieser mit der Meldung offen und lädt beim Schließen neu (wie US-3.9 AC7).
- **AC12 – Antwortform ohne technische Ids:** Given die Antworten der Freigabe (Status und Freigeben), Then enthalten sie nur Fachwerte (`releaseNumber`, `releasedAt`, `releasedBy`; Status ohne Version: `currentRelease` leer), keine Datenbank-Ids und keine Ids aus Prüfschema oder Prüfprofil; die Versionsnummer ist eine Fachnummer („Version 3“), keine technische Kennung; Fehlercodes im Frontend entsprechen exakt denen des Backends (`RELEASE_CONFLICT`, `NOTHING_TO_RELEASE`, `PROFILE_NOT_FOUND`, `CLIENT_NOT_FOUND`).
- **AC13 – Server- und Verbindungsfehler ohne Wirkung:** Given ein unerwarteter Fehler bei der Freigabe (500/503), Then keine Version (AC7), der Dialog bleibt offen mit der allgemeinen Fehlermeldung nahe der Aktion (S-FEHLER-SERVER), und eine Wiederholung ist möglich.
- **AC14 – Neue Tabellen ohne Datenmigration:** Given eine frische Datenbank oder ein vorhandener Entwicklungsstand, When die Migrationen laufen, Then entstehen nur neue Tabellen (V15, V16), vorhandene Tabellen und Daten bleiben unverändert (keine Änderung an V6 bis V14), und bestehende Prüfprofile zeigen „Noch nicht freigegeben“.

## Prüfung

Ebenen nach `AGENTS.md`; die Testnamen sind Vorschläge, der Entwickler passt sie an. Größe `groß`: B1 (Migrationen, Wertobjekte, Digest, Persistenz), B2 (Dienst, Controller, Routen), Review (Pflicht, eine Runde), F (Frontend mit Rauchtest-Abschnitt). **T3: genau eine neue Klasse `ProfileReleaseRepositoryIT` mit höchstens drei Methoden unter 15 s** (Javadoc nennt das Integrationsrisiko: Kopie über viele Tabellen in einer schreibenden `REPEATABLE READ`-Transaktion, Unveränderlichkeit, Unique/Wettlauf `23505`/`40001`); sonst nichts per IT (Statuscodes, Rechte, Antwortform, Doppelklick, Texte sind T1/T2). Startup-Tests (`startup`) einmal gezielt, weil neue verwaltete Klassen (Port, Adapter, Fake) im Diff stehen. Gegenproben höchstens zwei, jede an der erwarteten Assertion rot (Meldung lesen): (a) die Kopie einer Tabelle weglassen oder die Kopie nicht im selben Snapshot lesen → `releaseCopiesDraftCompletelyAndStaysImmutable` rot an „Kopie gleich Entwurf“; (b) den Mandantenfilter im Freigabe-Lesen entfernen → `releaseReadsAndWritesAreClientScoped` rot an „fremder Mandant liest nichts“. Rauchtest: Abschnitt „US-4.1 …“ im Skript (Happy Path und ein Fehlerpfad), als **Teillauf** gegen den Abzug (`--only "US-4.1"`); ein Gesamtlauf mit Aufräumen ist erst mit US-4.3 möglich (Annahme unten).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `ProfileReleaseHttpSliceTest.releaseRoutesRequireManagerBeforeAnyEffectsAndCsrf` (GET und POST: 401, 403 Administrator und nur Prüfer, Passwortwechsel-Pflicht, 404 fremd gleich unbekannter Mandant, CSRF fehlt oder falsch: keine Version; bei Verweigerung existiert ein freigebbares Prüfprofil, `calls()` ohne Freigabeaufruf); `RouteInventoryTest.managerRoutesAreRegisteredWithoutExposingAssignmentLog` (Routenzeilen `GET …/release`, `POST …/releases`); `ProfileReleaseServiceTest.checksPermissionBeforeProfileLookup` (Rekorder-Fake: Recht vor Suche) | ✔ grün |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend), T4 | `ProfileReleaseSection.test › sendet bei Doppelklick genau eine Freigabe-Anfrage`, `› 503 hält den Dialog offen und fokussiert die Hauptaktion`; Rauchtest „US-4.1 Prüfprofil erstmals freigeben“ (genau ein `POST` bei Doppelklick) | ✔ grün |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers release section states and dialog with axe` (nicht freigegeben, freigegeben, Dialog, Konflikt, nicht vorhanden, Serverfehler); Rauchtest „US-4.1 Abschnitt Freigabe und Dialog bei 320 px“ | ✔ grün |
| S-NICHT-MEHR-VORHANDEN, AC11 | T1, T2, T1 (Frontend) | `ProfileReleaseServiceTest.unknownProfileIsReportedBeforeAnyWrite`; `ProfileReleaseHttpSliceTest` (404 `PROFILE_NOT_FOUND` bei GET und POST, nach Löschen des Prüfprofils); `ProfileReleaseSection.test › 404 im Dialog bleibt offen und lädt beim Schließen neu` | ✔ grün |
| AC1 | T1 (Frontend), T4 | `ProfileReleaseSection.test › zeigt Status in Worten und die Aktion, ohne Wiederholung der Überschrift`; Rauchtest „US-4.1 Prüfprofil erstmals freigeben“ | ✔ grün |
| AC2 | T1 (Frontend), T4 | `ProfileReleaseSection.test › Dialog benennt Gegenstand und Version, hat kein Eingabefeld, fokussiert Abbrechen, Escape, Fokusrückgabe, keine Anfrage bei Abbruch`; Rauchtest „US-4.1 Freigabe-Dialog: Abbrechen und Escape“ | ✔ grün |
| AC3 | T1 (Frontend), T2, T4 | `ProfileReleaseSection.test › zeigt nach der Freigabe Version, Datum und Anmeldename, entfernt die Aktion, fokussiert die Überschrift, keine Erfolgsmeldung, Statusbereich`; `ProfileReleaseHttpSliceTest.firstReleaseReturnsNumberOneAndStatusShowsIt` (201, Nummer 1, Anmeldename als `releasedBy`); Rauchtest „US-4.1 Prüfprofil erstmals freigeben“ (Fokus auf `h2`) | ✔ grün |
| AC4 | T1 (Frontend), T2, T4 | `ProfileListPage.test › zeigt je Prüfprofil Version oder Nicht freigegeben`; `CheckProfileHttpSliceTest.listShowsCurrentReleaseNumberOrNull`; Rauchtest „US-4.1 Prüfprofil-Liste zeigt Version 1“, „US-4.1 Abschnitt Freigabe und Dialog bei 320 px“ | ✔ grün |
| AC5 | T1, T2 | `ProfileReleaseServiceTest.releaseFollowsProfileNotName`; `ProfileReleaseHttpSliceTest.renameDoesNotChangeCurrentRelease` | ✔ grün |
| AC6 | T1, T3 | `ProfileContentTest`/`SchemaContentTest.coverAllDraftFields` und `ContentDigestTest.sameContentGivesSameStableDigest` (Wertobjekt bildet jede Art vollständig ab, Digest stabil, 64 Hexzeichen); `ProfileReleaseRepositoryIT.releaseCopiesDraftCompletelyAndStaysImmutable` (Kopie gleich Entwurf über alle Arten, danach Entwurf ändern und löschen: Version gleich; `CheckProfileRepositoryIT`/E2-Blockaden unverändert grün) | ✔ grün |
| AC7 | T1, T3 | `ProfileReleaseServiceTest.failureOfFreezeCreatesNothing` (Fake-Port wirft: keine Version); `ProfileReleaseRepositoryIT.releaseCopiesDraftCompletelyAndStaysImmutable` (Rollback über absichtlich verletzte Bedingung in einer späteren Kopieranweisung: keine Zeile bleibt; Beleg der Snapshot-Konsistenz bei gleichzeitiger Änderung, Aufbau entscheidet `@architect`) | ✔ grün |
| AC8 | T1, T2, T3 | `ProfileReleaseServiceTest.conflictFromStoreIsReportedAsReleaseConflict`; `ProfileReleaseHttpSliceTest.releaseConflictReturns409WithoutRetry`; `ProfileReleaseRepositoryIT.concurrentFirstReleasesLetExactlyOneWin` (zwei Verbindungen: genau eine Version 1, die andere `23505` oder `40001` als Konflikt; neue SQL-Art); Frontend `ProfileReleaseSection.test › RELEASE_CONFLICT hält den Dialog offen und lädt beim Schließen neu`; Rauchtest „US-4.1 Freigabe-Konflikt in zweitem Fenster“ | ✔ grün |
| AC9 | T1, T2, T1 (Frontend) | `ProfileReleaseServiceTest.secondReleaseOfReleasedProfileIsRefusedWithoutEffect`; `ProfileReleaseHttpSliceTest` (409 `NOTHING_TO_RELEASE`); `ProfileReleaseSection.test › NOTHING_TO_RELEASE verhält sich wie der Konflikt` | ✔ grün |
| AC10 | T1, T2, T3, T1 (Frontend) | `ProfileReleaseHttpSliceTest.releaseRoutesRequireManagerBeforeAnyEffectsAndCsrf` (siehe S-AUTH); `ProfileReleaseRepositoryIT.releaseReadsAndWritesAreClientScoped` (jede Anweisung einzeln mit fremdem Mandanten und aktueller Kennung wirkungslos); `ProfileDetailPage.test › Prüfer sieht den Abschnitt Freigabe nicht` (Guard bestehend) | ✔ grün |
| AC12 | T2, T1 (Frontend) | `ProfileReleaseHttpSliceTest.responsesContainOnlyBusinessValues` (exakte Schlüssel, keine Ids, Sonderzeichen-/Umlautpfad); `profileReleases.test.ts › nutzt die exakten Backend-Codes und die reale Fehlerform` | ✔ grün |
| AC13 | T1 (Frontend), T2 | `ProfileReleaseSection.test › 503 hält den Dialog offen und fokussiert die Hauptaktion`; `ExceptionMapperTest` (bestehend); `ProfileReleaseServiceTest.failureOfFreezeCreatesNothing` | ✔ grün |
| AC14 | T1, T3 | `MigrationRulesTest` (vollständige Dateiliste V15/V16, nur neue Tabellen, kein `UPDATE`/`ALTER` auf V6 bis V14); `FlywayMigrationsIT` (bestehend, einmal gezielt; keine neue Methode) | ✔ grün |

## Annahmen und offene Fragen

- **Annahme (Entwurf, Abschnitt 2):** Der Übergang in AC9 ist bewusst vorläufig: Die Prüfsumme des Stands wird in US-4.1 berechnet und mit der Version gespeichert (Spalte `content_digest`), der Vergleich mit dem Entwurf und die zweite Version folgen in US-4.2. Frage `@architect`: Ist der Vergleich bei gleichem Aufwand schon in US-4.1 sinnvoller (dann entfällt der Übergangsfehler, und US-4.2 beschränkt sich auf Hinweise, Token und Oberfläche)? Dann wäre AC9 anzupassen.
- **Annahme:** Die Wiederverwendung eines unveränderten Schema-Stands (ein zweites Prüfprofil desselben Mandanten mit gleichem Stand teilt sich den Schema-Stand) wird technisch schon in US-4.1 gebraucht, weil der Schema-Stand je Mandant und Prüfsumme eindeutig ist; das Fachkriterium und der T3-Beleg stehen in US-4.2.
- **Annahme:** Ein leeres Prüfprofil (keine Qualitätsmerkmale, leeres Prüfschema) ist freigebbar; Mindestinhalt wird nicht verlangt (nicht entschieden). Frage an den Auftraggeber, falls eine Freigabe ohne Qualitätsmerkmale unerwünscht ist.
- **Annahme:** Angezeigt wird nur das Datum der Freigabe („am 09.12.2026“, wie Entwurf Abschnitt 6); der Zeitpunkt wird als genauer Moment gespeichert (F-E4-1, Zeitzone des Anzeigegeräts).
- **Annahme:** Der Statusbereich des Abschnitts ist die Stelle, an der die Hilfstechnik die Änderung wahrnimmt („Announcer“ aus Entwurf Abschnitt 6); eine sichtbare Erfolgsmeldung entfällt, weil die Folgeansicht „Aktuell freigegeben“ zeigt.
- **Annahme:** `Location` im 201-Header entfällt, weil es in Teil 1 keine Adresse einer einzelnen Version gibt (V-E4-8; im Entwurf Abschnitt 4 noch vorgesehen). Frage `@architect`: bestätigen.
- **Hinweis UX:** Der Dialogtext aus dem Entwurf nennt „Neue Prüfungen entstehen auf dieser Version …“, obwohl es in Teil 1 noch keine Prüfungen gibt; er ist eine Vorausschau auf Teil 2 und kann dort unverändert bleiben. Bei Bedarf in der Abnahme kürzen.
- **Risiko (Reihenfolge):** Bis US-4.3 lässt „Prüfprofil löschen“ Versionen zurück (die Versionen verweisen nicht per Fremdschlüssel auf den Entwurf), und „Mandant löschen“ scheitert dann, weil das Prüfschema noch von einem Schema-Stand verwendet wird (409 ohne Zähler, E3-Befund B3). Deshalb sollen US-4.1 bis US-4.3 nacheinander ohne Betriebs- oder Demo-Zwischenstand laufen; der Rauchtest-Abschnitt von US-4.1 gibt nur im eigenen Teillauf frei und räumt nicht auf. Frage `@agile-manager`: US-4.3 vor US-4.2 ziehen, falls US-4.2 verschoben wird.
- **Frage `@architect`:** Wettlauf „Freigabe gegen Prüfprofil löschen“ (Freigabe liest den Entwurf, das Löschen gewinnt, eine Version ohne Entwurfsprofil bliebe zurück): das Kriterium und die Sperre gehören nach US-4.3 (AC dort), müssen aber in der Freigabe mitgebaut werden (Sperre der Zeile des Prüfprofils); bitte im Design von US-4.1 berücksichtigen.
- **Hinweis Sicherheit:** Keine neue Rolle, keine neue Rechtekategorie, kein neuer Aufruf der Sicherheitsbibliothek; `contexts.forManager(client)` ist die erste Anweisung. Das Lesen der aktuellen Version für Prüfer folgt in Teil 2. `released_by` ist der Anmeldename (Text wie `created_by`). Ein späterer Wunsch nach Vier-Augen-Freigabe ist ausdrücklich nicht gewollt (V-E4-2).
- **Hinweis Glossar (`@strategist`/PO):** Ergänzung im Glossar des Masterplans: „Version“ = `ProfileRelease`, „Entwurf“ = heutiger Stand der Tabellen aus V6 bis V13. Nicht Teil dieser Story-Datei.
- **Hinweis UX:** Eine Rückfrage vor der Freigabe ist nötig, weil die Aktion nicht rücknehmbar ist (V-E4-6); das Muster (Fokus auf „Abbrechen“, Escape, Fokusrückgabe) entspricht `S-LOESCHEN-DIALOG`. Kandidat für eine eigene Kennung `S-BESTAETIGUNG-DIALOG`, sobald eine zweite Story (hier: US-4.2) sie braucht und ein Beleg existiert; bis dahin verweist US-4.2 auf AC2 dieser Story.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-09 22:14 | Aus Story-Schnitt E4 Teil 1 (Entscheidungen des Auftraggebers 2026-12-09, `versionierung-entwurf.md`) |
| In Progress (**Beginn**) | 2026-12-09 22:22 | Design: [design-US-4.1.md](design-US-4.1.md); Orchestrator-Entscheidung: Meldung bei RELEASE_CONFLICT neutral (Konflikt kann auch durch Loeschen/Umbenennen entstehen) |
| Done (**Commit**) | 2026-12-10 07:14 | Backend-Review: kein kritisch/hoch; 2 Handgriffe umgesetzt (RETURNING, Digest-Test), Rest im Backlog unten; Volllauf Rauchtest 187/187 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | nicht aussagekraeftig: Beginn 2026-12-09 22:22, Pause durch Nutzungslimit (ca. 3 h), Commit 2026-12-10 07:14 |
| Zeilen der Story-Datei | |
| Eigene AC | 14 |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben | 10 (B1, B2 mit Fortsetzung, B3, Review, Nachbesserung, Frontend, Rauchtest, Diagnose; Design ein Auftrag) |
| Im Browser gefundene Mängel | 1 echter (Fokus nach Freigabe auf body statt h2, behoben); 2 Skriptfehler (Klick auf umbrochenen Namenslink; Einsortierung nach Aufraeumen) |
| Laufzahlen (Maven, npm, Rauchtest, Gegenproben, Server-Testläufe) | Backend Unit 317, IT 3/3, Frontend 652; Server-Laeufe 3 (B3, Ueberschreitung der Vorgabe 2 begruendet: erster Lauf rot); Startup 4/4 einmal; Gegenproben 3 (B2: 2, Nachbesserung: 1), alle an erwarteter Assertion rot; Rauchtest Volllauf 187/187 (zweiter, nach 181/187) |

## Backlog aus dem Review (mittel/niedrig, nicht umgesetzt)

- Kopieranweisungen pruefen die Zeilenzahl nicht gegen die Wertobjekte (inner JOINs koennten Zeilen still ueberspringen): count != size -> Rollback.
- ProfileReleaseService loest orManager ein zweites Mal auf (Controller macht es schon); Test checksPermissionBeforeProfileLookup belegt eine redundante Absicherung.
- Redundante EXISTS (... check_profile ...)-Klauseln, doppelte Konfliktabbildung in Lesemethoden, dritte Kopie von Transactions.run*.
- Rueckstellen der Isolation im inally von unSnapshot ungetestet (Pool setzt vermutlich zurueck); Sperre vor allen Lesezugriffen ohne eigene Gegenprobe (nur durch IT Methode 3 belegt).