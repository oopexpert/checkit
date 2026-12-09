# US-3.6: Löschblockaden aus E2 um Prüfprofile und Qualitätsmerkmale ergänzen

- **Status:** Done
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
| S-AUTH | T2 | `CategoryTypeHttpSliceTest.deniedDeleteDoesNotReadReferencesOrMutateAssignment`, `CategoryHttpSliceTest.deleteRequiresAuthorizationAndCsrfBeforeLookingUpOrNamingCategory`, `ClientHttpSliceTest.deleteRequiresAdministratorBeforeAnyEffects` (bei Verweigerung existiert ein durch Qualitätsmerkmal blockiertes Objekt bzw. ein Mandant mit Prüfprofil, `calls()` ohne Lösch-/Namensabfrage, Antwort ohne `references`); `RouteInventoryTest` | ✔ Backend |
| S-LOESCHEN-REFERENZ | T1, T2, T3, T1 (Frontend), T4 | `CategoryTypeServiceTest.reportsCheckElementsAndProfilesInOneAnswer`; `CategoryServiceTest.reportsUnitsUnderTestAndProfilesInOneAnswer`; `ClientDeletionServiceTest.nonEmptyBecauseOfProfilesIsRejectedBeforeAnyLibraryEffect`; `CategoryTypeHttpSliceTest.blockedRemovalByProfileReturnsProfileReferenceWithoutTotals`, `CategoryTypeHttpSliceTest.reportsUnitsAndProfilesInOneConflictResponse`; `CategoryHttpSliceTest.blockedCategoryDeleteByProfileReturnsProfileReference`; `ClientHttpSliceTest.deleteCsrfAndNonEmptyConflictDoNotChangeClientOrAssignments`; `ExceptionMapperTest.referenceConflictCarriesReferencesAndTotalWithoutIdsAndOtherErrorsDoNot`; die drei Repository-IT-Methoden laut AC; Frontend: `ReferenceConflictNotice.test`, `DeleteEntityAction.test`, `ClientRenamePage.test`; Rauchtest: „US-3.6 Löschblockaden durch Prüfprofile“ | ✔ (Backend, Frontend, T4 im Volllauf) |
| S-LOESCHEN-DIALOG | T1 (Frontend) | `DeleteEntityAction.test › dialog names object and consequence, focuses cancel, supports Escape and restores trigger focus`; `CategoryTypesSection.test › hält den Dialog bei CATEGORY_TYPE_IN_USE offen und nennt Prüfobjekte` | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; `registry.test › renders every registered component scenario without runtime or axe violations`; `ReferenceConflictNotice.test › gruppiert Prüfobjekte und Prüfprofile mit eigenem Zähler je Art`; Rauchtest: „US-3.6 Löschblockaden durch Prüfprofile“ (inkl. Dialog bei 320 px) | ✔ T1/T4-Teillauf |
| AC1, AC2 | T1, T2, T1 (Frontend), T4 | `CategoryTypeHttpSliceTest.blockedRemovalByProfileReturnsProfileReferenceWithoutTotals`; `CategoryHttpSliceTest.blockedCategoryDeleteByProfileReturnsProfileReference`; `CategoryTypesSection.test › nennt bei einer Profilblockade das Prüfprofil statt Prüfobjekte`; `CategoryDetailPage.test › gruppiert Prüfobjekt und Prüfprofil bei Kategorieblockade nach Referenzart`; Rauchtest: „US-3.6 Löschblockaden durch Prüfprofile“ | ✔ Frontend/T4-Teillauf; Backend ✔ |
| AC3 | T1, T2, T1 (Frontend), T4 | `ClientHttpSliceTest.deleteCsrfAndNonEmptyConflictDoNotChangeClientOrAssignments`; `ClientRenamePage.test › zeigt Prüfprofile als Anzahl und bleibt bei einer Blockade nur durch Profile ohne Kategorienhinweis offen`; Rauchtest: „US-3.6 Löschblockaden durch Prüfprofile“ | ✔ Frontend/T4-Teillauf; Backend ✔ |
| AC4 | T1, T2 | `ReferenceConflictsTest.deleteOrConflictByKindReturnsOrderedKindsAndTotalsAndRetriesOnlyWhenAllListsAreEmpty`; `CategoryTypeServiceTest.reportsCheckElementsAndProfilesInOneAnswer`; `CategoryServiceTest.reportsUnitsUnderTestAndProfilesInOneAnswer`; `api/client.test › parst PROFILE und totals defensiv und behält Einzelart ohne totals`; `DeleteEntityAction.test › gruppiert eine Mehrfachblockade mit Referenznamen und Nenner je Art` | ✔ |
| AC5 | T1, T2, T1 (Frontend) | Backend-Regressionen laut Backend-Lauf; Frontend: `CategoryTypesSection.test`, `CategoryDetailPage.test`, `ClientRenamePage.test`, vollständige Frontend-Suite (587 Tests) | ✔ Frontend; E2-Rauchtest-Schritte (US-2.25, 2.27, 2.29) im Volllauf 164/164 unverändert grün |
| AC6 | T2 | `CategoryTypeHttpSliceTest.deniedDeleteDoesNotReadReferencesOrMutateAssignment`, `CategoryHttpSliceTest.deleteRequiresAuthorizationAndCsrfBeforeLookingUpOrNamingCategory`, `ClientHttpSliceTest.deleteRequiresAdministratorBeforeAnyEffects` (Rechte vor Referenz per `calls()`, Antwort ohne `references`; Administrator nur Anzahlen) | ✔ |
| AC7 | T1, T3 | `JdbcCategoryTypeRepositoryTest.mapsForeignKeyRestrictionStatesToMarker`; `CategoryTypeRepositoryIT.foreignSchemaReferencesMapToDomainErrors`; `CategoryRepositoryIT.categoryDeletionRollsBackAssignmentsWhenBlocked`; `ClientRepositoryIT.contentCountsAndDeletionRollBackOnRestrictAndKeepLog` | ✔ |

## Annahmen und offene Fragen

- Entscheidung Auftraggeber (F-E3-5): blockieren statt mitlöschen; der Manager entfernt zuerst die Haken im Prüfprofil (Konsistenz mit E2).
- Entscheidung (Architekt, `design.md` E9, ersetzt den Arbeitsstand des PO): beide Arten in einer Antwort mit `totals`; die Einzelart-Antwort der E2-Stories bleibt unverändert.
- Frage `@architect`: Der Zähler `profiles` in `counts` ist additiv; `kind` = `PROFILE` ist neu (Arbeitsstand).
- Hinweis: `CLIENT_NOT_EMPTY` liefert weiterhin nur Anzahlen, weil der Administrator keine Fachrechte hat (K9).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 und Fachrecherche |
| In Progress (**Beginn**) | 2026-12-09 09:37 | Backend-Auftrag begonnen |
| Done (**Commit**) | 2026-12-09 (Zeit laut `git log`) | Backend-Unit 376/0, ITs der drei Klassen 16/16, Frontend 588, Volllauf 164/164 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | Backend 09:37 bis ca. 10:03, Frontend ca. 10:03 bis 10:14, Orchestrator-Prüfung und zwei Volllaeufe (ca. 4 und 3 Minuten) bis 10:30 |
| Zeilen der Story-Datei | 74 |
| Eigene AC | 7 |
| Standardkriterien (Kennungen unter „Gilt“) | 5 |
| Agentenübergaben | 2 (Backend, Frontend) |
| Im Browser gefundene Mängel | 1 Skriptfehler (Schritt erwartete den Plural „Betroffene Prüfprofile (1):“; die Oberfläche zeigt bewusst die Einzahl „Betroffenes Prüfprofil (1):“; der Entwickler hatte den Text nach seinem grünen Teillauf noch geändert); der rote Schritt ließ den Dialog offen und kippte 13 Folgeschritte (150/164) |
