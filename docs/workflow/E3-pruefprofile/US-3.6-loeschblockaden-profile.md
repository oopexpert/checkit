# US-3.6: Löschblockaden aus E2 um Prüfprofile und Qualitätsmerkmale ergänzen

- **Status:** Ready
- **Etappe:** E3 Prüfprofile und Qualitätsmerkmale
- **Priorität:** Must – ohne diese Ergänzung ließen sich Zuordnung, Kategorie oder Mandant löschen, obwohl Prüfprofile sie verwenden (die Datenbank verweigert es, die Oberfläche hätte keine verständliche Antwort).
- **Abhängigkeiten:** US-3.5 (Qualitätsmerkmale), US-2.25 (Zuordnung entfernen), US-2.27 (Kategorie löschen), US-2.29 (Mandant löschen); keine neue Migration (die `RESTRICT`-Fremdschlüssel entstehen in 3.1 und 3.5); Fachgrundlage: [altsystem-profil-modell.md](altsystem-profil-modell.md) (1.6; F-E3-5)
- **Größe:** mittel (ein Backend-Auftrag, ein Frontend-Auftrag mit Rauchtest-Abschnitt; kein Review: keine neue Berührung von Rechten, Migration oder Transaktion; ändert E2-Verhalten additiv)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `ReferenceConflicts`, `ExceptionMapper`, `CategoryTypeService`, `CategoryService`, `ClientDeletionService`, `ReferenceConflictNotice`, `DeleteEntityAction`, Sprachdatei, Rauchtest-Skript)

## Story

Als Manager (und als Administrator beim Mandanten) möchte ich beim Löschen von Zuordnungen, Kategorien und Mandanten erfahren, welche Prüfprofile sie noch verwenden, damit ich gezielt aufräumen kann, ohne Qualitätsmerkmale zu verlieren.

## Scope

- IN: Zuordnung Prüfmerkmaltyp–Kategorie entfernen (US-2.25) und Kategorie löschen (US-2.27) sind zusätzlich blockiert, solange Qualitätsmerkmale auf die betroffene(n) Zuordnung(en) zeigen; die Konfliktantwort nennt die **Namen der betroffenen Prüfprofile** (nicht der Merkmale); Mandant löschen (US-2.29) ist zusätzlich blockiert, solange Prüfprofile existieren; die Konfliktantwort nennt deren **Anzahl** im Format von `CLIENT_NOT_EMPTY`; Texte im Dialog; Nachweis, dass alle bestehenden Erfolgs- und Blockadefälle unverändert bleiben.
- OUT: Blockade durch Prüfungen und Bewertungen (E4); Qualitätsmerkmaltyp löschen (3.8); Prüfprofil löschen (3.9); automatisches Entfernen der Qualitätsmerkmale beim Löschen (bewusst nicht, F-E3-5); Links aus dem Dialog zu den Prüfprofilen.

## Gilt

`S-AUTH` (unverändert: Recht „Fachdaten des Mandanten pflegen“ bzw. „Mandanten verwalten“; die Blockade nennt Namen nur Berechtigten, AC6), `S-LOESCHEN-REFERENZ` (Codes `CATEGORY_TYPE_IN_USE`, `CATEGORY_IN_USE` mit `references` der Art `PROFILE`; `CLIENT_NOT_EMPTY` mit Zähler `profiles`), `S-LOESCHEN-DIALOG` (unverändert), `S-I18N`, `S-A11Y`

## Eigene Akzeptanzkriterien

- **AC1 – Zuordnung entfernen, Blockade durch Qualitätsmerkmale:** Given in den Prüfprofilen „Standard“ und „Intensiv“ ist je ein Qualitätsmerkmal auf die Zuordnung „Sauberkeit“ in „Sanitär“ gesetzt (in „Standard“ gleich zwei), kein Prüfmerkmal verwendet sie, When „Zuordnung entfernen“ im Dialog bestätigt wird, Then 409 `CATEGORY_TYPE_IN_USE` mit `references` (je `kind` = `PROFILE` und `name`), jedes Prüfprofil **einmal** genannt, deutsch sortiert vor der Kürzung, höchstens 10 Namen und `total`; nichts wird gelöscht oder verändert; der Dialog bleibt offen und zeigt als `role=alert` „Die Zuordnung kann nicht entfernt werden, weil Qualitätsmerkmale sie noch verwenden. Betroffene Prüfprofile (2):“, die Namen als Liste („… und 2 weitere“ ab 11) und „Entfernen Sie zuerst diese Qualitätsmerkmale in den Prüfprofilen.“; Fokus auf „Zuordnung entfernen“ im Dialog, die Aktion bleibt wiederholbar; nach dem Abwählen der Haken in den Prüfprofilen gelingt die Wiederholung wie in US-2.25 AC4.
- **AC2 – Kategorie löschen, Blockade durch Qualitätsmerkmale:** Given eine Kategorie ohne Prüfobjekte, deren Zuordnung von Qualitätsmerkmalen verwendet wird, When „Kategorie löschen“ bestätigt wird, Then 409 `CATEGORY_IN_USE` mit `references` der Art `PROFILE` (Regeln und Form wie AC1); es werden weder die Kategorie noch ihre Zuordnungen gelöscht (Rollback der Kaskade); der Dialog bleibt offen mit „Die Kategorie kann nicht gelöscht werden, weil Qualitätsmerkmale ihrer Zuordnungen noch verwendet werden. Betroffene Prüfprofile (2):“ und „Entfernen Sie zuerst diese Qualitätsmerkmale in den Prüfprofilen.“; Fokus auf der Hauptaktion; nach Auflösung gelingt die Wiederholung.
- **AC3 – Mandant löschen, Blockade durch Prüfprofile:** Given ein Mandant mit 1 Prüfprofil und sonst keinen Inhalten, When „Mandant löschen“ bestätigt wird, Then 409 `CLIENT_NOT_EMPTY` mit `counts` (`categories`, `checkElementTypes`, `unitsUnderTest`, **neu** `profiles`) und weiterhin genau den Schlüsseln `type`, `status`, `code`, `counts`, `requestId` (nie Namen, `references` oder IDs); die Prüfung geschieht vor jeder Wirkung auf die Sicherheitsbibliothek (nichts verändert, Manager und Prüfer behalten den Zugriff); der Dialog bleibt offen mit „Der Mandant kann nicht gelöscht werden, weil er noch Inhalte hat: 1 Prüfprofil. Ein Manager des Mandanten muss sie zuerst löschen.“ (Arten mit Zahl 0 entfallen; bei mehreren Arten „2 Kategorien, 1 Prüfmerkmaltyp, 5 Prüfobjekte, 1 Prüfprofil“; Einzahl/Mehrzahl); die Qualitätsmerkmaltypen und Qualitätsmerkmale eines Prüfprofils werden **nicht** gesondert gezählt (sie gehören zum Prüfprofil).
- **AC4 – Mehrere Blockaden in einer Antwort (Entscheidung Architekt, design.md E9):** Given eine Zuordnung wird von Prüfmerkmalen **und** Qualitätsmerkmalen verwendet (bzw. eine Kategorie von Prüfobjekten **und** Qualitätsmerkmalen), When bestätigt wird, Then enthält EINE Antwort beide Arten: `references` mit je `kind` (`UNIT_UNDER_TEST` zuerst, dann `PROFILE`), je Art deutsch sortiert und höchstens 10 Namen, dazu `totals` (Art zu Anzahl) und `total` als Summe; der Dialog gruppiert nach Art mit eigener Einleitung je Art und „und n weitere“ je Art. Antworten mit nur einer Art bleiben unverändert und tragen kein `totals` (Einzelart-Antwort byte-gleich zu E2). Nur wenn **alle** Namenslisten leer sind (Wettlauf), folgt der bekannte Wiederholversuch.
- **AC5 – E2-Verhalten bleibt:** Given Zuordnung, Kategorie und Mandant ohne Qualitätsmerkmale bzw. Prüfprofile, When sie wie in E2 gelöscht werden, Then verhalten sich Statuscodes, Antworten, Dialogtexte, Fokus und Wiederholbarkeit wie in US-2.25, US-2.27 und US-2.29; die bestehenden Blockaden durch Prüfmerkmale, Prüfobjekte und Inhalte liefern dieselben Antworten und Texte wie bisher. Die einzige geänderte Erwartung in bestehenden Tests ist der zusätzliche Schlüssel `profiles` in `counts`.
- **AC6 – Namen nur für Berechtigte:** Given Prüfer, Administrator oder Benutzer ohne Zugriff auf den Mandanten, When sie Entfernen oder Löschen aufrufen, Then 403 bzw. 404 `CLIENT_NOT_FOUND` ohne `references`; die Rechteprüfung steht vor Suche und Namensabfrage (sonst verriete die Blockade Prüfprofilnamen); der Administrator erhält bei `CLIENT_NOT_EMPTY` nur Anzahlen (Klärung K9).
- **AC7 – Wettlauf:** Given zwischen Prüfung und Löschen setzt ein Manager ein Qualitätsmerkmal bzw. legt ein Prüfprofil an, Then verweigert die Datenbank das Löschen (SQLSTATE `23001`, daneben `23503` als Auffangfall), die Transaktion wird zurückgerollt (Zuordnungen und Kategorie bleiben) und die Antwort ist dieselbe Blockade mit frisch ermittelten Namen bzw. Zählern; kein halbes Ergebnis.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `mittel`: ein Backend-Auftrag (höchstens 4 Maven-Läufe), danach Frontend mit Rauchtest-Abschnitt (einmal je Welle gegen frischen Stack). **T3:** keine neue Klasse; je eine **erweiterte** vorhandene Methode (höchstens drei): `CategoryTypeRepositoryIT` (echtes `23001` durch Qualitätsmerkmal, Profilnamen, Mandantenfilter der neuen Namensabfrage mit fremdem Mandanten und aktueller Id), `CategoryRepositoryIT.categoryDeletionRollsBackAssignmentsWhenBlocked` (Rollback bei Qualitätsmerkmal, jede Anweisung einzeln), `ClientRepositoryIT.contentCountsAndDeletionRollBackOnRestrictAndKeepLog` (Zähler `profiles`, `23001`). Die Namensabfrage und der Zähler sind einzeln aufrufbar und einzeln gegengeprüft (Lehre E2); Gegenproben höchstens zwei, an der erwarteten Assertion rot (z. B. Mandantenfilter der Namensabfrage entfernen).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T2 | `CategoryTypeHttpSliceTest`, `CategoryHttpSliceTest`, `ClientHttpSliceTest` (bestehende Rechtematrix unverändert grün; bei Verweigerung existiert eine durch Qualitätsmerkmal blockierte Zuordnung/Kategorie bzw. ein Mandant mit Prüfprofil, `calls()` ohne `delete`/Namensabfrage, Antwort ohne `references`); `RouteInventoryTest` (unverändert) | ✖ offen |
| S-LOESCHEN-REFERENZ | T1, T2, T3, T1 (Frontend), T4 | `CategoryTypeServiceTest.blockedByQualityElementsNamesProfilesOncePerProfileSortedBeforeLimit`; `CategoryServiceTest.blockedByQualityElementsNamesProfiles`; `ClientDeletionServiceTest.nonEmptyBecauseOfProfilesIsRejectedBeforeAnyLibraryEffect`; `CategoryTypeHttpSliceTest`, `CategoryHttpSliceTest` (409 mit `kind` `PROFILE`, 10 Namen, `total` 12, kein `id`); `ClientHttpSliceTest` (409 mit `profiles`); `ExceptionMapperTest.referenceConflictCarriesProfileKindWithoutIds`; `CategoryTypeRepositoryIT`, `CategoryRepositoryIT`, `ClientRepositoryIT` (erweiterte Methoden); `CategoryTypesSection.test › Blockade nennt Prüfprofile`; `CategoryDetailPage.test › Blockade nennt Prüfprofile`; `DeleteEntityAction.test › zeigt Prüfprofile in der Zählung`; Rauchtest: „US-3.6 Zuordnung entfernen: blockiert durch Prüfprofil“, „US-3.6 Kategorie löschen: blockiert durch Prüfprofil“, „US-3.6 Mandant löschen: blockiert durch Prüfprofil“ | ✖ offen |
| S-LOESCHEN-DIALOG | T1 (Frontend) | `DeleteEntityAction.test` (bestehend, unverändert grün); `CategoryTypesSection.test › Dialog benennt Gegenstand und Folge, Fokus auf Abbrechen` (bestehend) | ✖ offen |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `sandbox/registry.test` (Szenarien Blockade durch Prüfprofile); `ReferenceConflictNotice.test › Namen in API-Reihenfolge, weitere, Hinweis im Alert`; Rauchtest: „US-3.6 Dialog bei 320 px“ | ✖ offen |
| AC1, AC2 | T1, T2, T1 (Frontend), T4 | wie S-LOESCHEN-REFERENZ (Dienst-, Slice- und Seitentests); `CategoryTypesSection.test › erlaubt Wiederholung nach aufgelöster Blockade durch Prüfprofil`; Rauchtest: „US-3.6 Zuordnung entfernen: blockiert durch Prüfprofil“, „US-3.6 Kategorie löschen: blockiert durch Prüfprofil“ | ✖ offen |
| AC3 | T1, T2, T1 (Frontend), T4 | `ClientDeletionServiceTest.nonEmptyBecauseOfProfilesIsRejectedBeforeAnyLibraryEffect`; `ClientHttpSliceTest` (exakt `type,status,code,counts,requestId`, `profiles`); `ClientRenamePage.test › zeigt den Anzahlkonflikt mit Prüfprofilen`; `DeleteEntityAction.test › displays count conflict with profiles`; Rauchtest: „US-3.6 Mandant löschen: blockiert durch Prüfprofil“ | ✖ offen |
| AC4 | T1, T2 | `ReferenceConflictsTest.deleteOrConflictByKind` (Reihenfolge der Arten, je Art 10, `total` als Summe, Wiederholversuch nur wenn alle Listen leer); `CategoryTypeServiceTest.reportsCheckElementsAndProfilesInOneAnswer`; `CategoryServiceTest.reportsUnitsUnderTestAndProfilesInOneAnswer`; `ExceptionMapperTest` (`totals` nur bei mehreren Arten); `CategoryTypeHttpSliceTest` | ✖ offen |
| AC5 | T1, T2, T1 (Frontend) | Regressionslauf der bestehenden Klassen: `CategoryTypeHttpSliceTest.removesAndReportsNotFoundAndBlockWithNamesAndLimit`, `CategoryHttpSliceTest.blockedDeleteReturnsReferenceConflictAndDoesNotRemoveAssignments`, `ClientHttpSliceTest.administratorDeletesClientAndCanReuseNameWhileUsersRemain`, `CategoryTypesSection.test`, `CategoryDetailPage.test`, `ClientRenamePage.test`; Rauchtest-Schritte US-2.25/2.27/2.29 unverändert grün | ✖ offen |
| AC6 | T2 | `CategoryTypeHttpSliceTest`, `CategoryHttpSliceTest`, `ClientHttpSliceTest` (siehe S-AUTH: Rechte vor Referenz per `calls()`, Antwort ohne `references`; Administrator nur Anzahlen) | ✖ offen |
| AC7 | T1, T3 | `JdbcCategoryTypeRepositoryTest` (`23001`/`23503` auf Marker, bestehend, um Profile erweitert); `CategoryTypeRepositoryIT`, `CategoryRepositoryIT`, `ClientRepositoryIT` (erweiterte Methoden: echtes `23001`, Rollback, Namen bzw. Zähler frisch ermittelt) | ✖ offen |

## Annahmen und offene Fragen

- Entscheidung Auftraggeber (F-E3-5): blockieren statt mitlöschen; der Manager entfernt zuerst die Haken im Prüfprofil (Konsistenz mit E2).
- Entscheidung (Architekt, `design.md` E9, ersetzt den Arbeitsstand des PO): beide Arten in einer Antwort mit `totals`; die Einzelart-Antwort der E2-Stories bleibt unverändert.
- Frage `@architect`: Der Zähler `profiles` in `counts` ist additiv; `kind` = `PROFILE` ist neu (Arbeitsstand).
- Hinweis: `CLIENT_NOT_EMPTY` liefert weiterhin nur Anzahlen, weil der Administrator keine Fachrechte hat (K9).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 und Fachrecherche |
| In Progress (**Beginn**) | | |
| Done (**Commit**) | | Zeit laut `git log`; Messung unten ausgefüllt |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | |
| Zeilen der Story-Datei | |
| Eigene AC | 7 |
| Standardkriterien (Kennungen unter „Gilt“) | 5 |
| Agentenübergaben | |
| Im Browser gefundene Mängel | |
