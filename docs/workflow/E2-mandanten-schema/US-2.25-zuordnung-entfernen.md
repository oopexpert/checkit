# US-2.25: Zuordnung Prüfmerkmaltyp–Kategorie entfernen (erster Beleg für Löschen mit Abhängigkeit)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – erste Blockade-Story: legt das Muster für Konfliktantwort, Dialog und Fokus fest, das US-2.27 bis US-2.29 übernehmen.
- **Abhängigkeiten:** US-2.24 (Prüfmerkmale erzeugen die Blockade)
- **Größe:** klein (Backend und Frontend in einem Auftrag; Empfehlung an `@agile-manager`: wegen des neuen Konfliktmusters bei Überschreitung von 25 Minuten in B und F teilen)
- **Parallelisierbar mit:** US-2.26 (Konfliktstellen: Sprachdatei, `ExceptionMapper`, Rauchtest-Skript)

## Story

Als Manager eines Mandanten möchte ich die Zuordnung eines Prüfmerkmaltyps zu einer Kategorie entfernen und, wenn Prüfmerkmale sie noch verwenden, erfahren, welche Prüfobjekte betroffen sind, damit ich gezielt aufräumen kann, ohne Daten zu verlieren.

## Scope

- IN: Aktion je Zuordnung im Abschnitt „Prüfmerkmaltypen (n)“ der Kategorie; Bestätigungsdialog; Konfliktantwort `CATEGORY_TYPE_IN_USE` mit benannten Prüfobjekten (neuer Antworttyp `ReferenceConflictException` mit `references`); Dialog-Verhalten bei Blockade; Eintrag des ersten Belegs in `standard-kriterien.md` (Vermerk: US-2.26 ist kein Beleg, siehe Design Abschnitt 5).
- OUT: Entfernen der blockierenden Prüfmerkmale (US-2.24, durch den Manager danach); Typ löschen (US-2.28); Kategorie löschen (US-2.27); Links aus dem Dialog zu den Prüfobjekten, Sammelentfernen, Rückgängig.

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“; Prüfer und Administrator 403, fremder Mandant 404), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`CATEGORY_TYPE_NOT_FOUND`: „Diese Zuordnung existiert nicht mehr.“, Dialog bleibt offen), `S-LOESCHEN-REFERENZ` (Code `CATEGORY_TYPE_IN_USE`, Konkretisierung in AC5 bis AC9). `S-FOKUS-SEITENWECHSEL` entfällt: Es gibt keinen Ortswechsel.

## Eigene Akzeptanzkriterien

- **AC1 – Auslöser:** Given der Abschnitt „Prüfmerkmaltypen (2)“, Then hat jede Zeile die Aktion „Zuordnung entfernen“ mit zugänglichem Namen „Zuordnung von ‚Sauberkeit‘ entfernen“ (je Zeile eindeutig); sie bleibt in der Arbeitsansicht (häufige fachliche Pflege), ist nicht nur farblich als destruktiv erkennbar und steht abgesetzt von „Gewichtung ändern“.
- **AC2 – Bestätigung:** Given „Zuordnung entfernen“, When betätigt, Then erscheint ein modaler Dialog: Überschrift „Zuordnung ‚Sauberkeit‘ aus Kategorie ‚Sanitär‘ entfernen?“, Text „Der Prüfmerkmaltyp bleibt erhalten, gehört dann aber nicht mehr zu dieser Kategorie. Die Gewichtung (5) geht verloren. Das lässt sich nicht rückgängig machen.“, Aktionen „Zuordnung entfernen“ (Hauptaktion, benennt das Ergebnis) und „Abbrechen“; kein „Sind Sie sicher?“.
- **AC3 – Fokus und Abbrechen:** Given der Dialog, Then liegt der Fokus zuerst auf „Abbrechen“, bleibt im Dialog gefangen, Escape und „Abbrechen“ schließen ihn ohne Anfrage, der Fokus kehrt zum Auslöser derselben Zeile zurück, nichts ist verändert.
- **AC4 – Entfernen ohne Abhängigkeit:** Given kein Prüfobjekt der Kategorie hat ein Prüfmerkmal dieses Typs, When „Zuordnung entfernen“ im Dialog betätigt wird, Then entsteht genau eine Anfrage, der Dialog schließt, die Zeile fehlt, der Zähler im Abschnitt ist aktuell (bei null der Leerzustand), der Fokus liegt auf der Abschnittsüberschrift (der Auslöser existiert nicht mehr), und es erscheint keine Erfolgsmeldung; der Typ bleibt im Mandanten vorhanden und ist wieder zuordenbar.
- **AC5 – Blockade benennt die Prüfobjekte:** Given die Prüfobjekte „WC“ und „Waschbecken“ der Kategorie haben ein Prüfmerkmal dieses Typs, When im Dialog bestätigt wird, Then antwortet das Backend 409 `CATEGORY_TYPE_IN_USE` mit `references` (je `kind` Prüfobjekt und `name`) und `total`, es wird nichts gelöscht oder verändert (Zuordnung samt Gewichtung und alle Prüfmerkmale bestehen unverändert); der Dialog bleibt offen und zeigt als `role=alert` „Die Zuordnung kann nicht entfernt werden, weil Prüfmerkmale sie noch verwenden. Betroffene Prüfobjekte (2):“, darunter die Namen alphabetisch (deutsche Sortierung) als Liste und „Entfernen Sie zuerst diese Prüfmerkmale.“; keine technischen IDs, kein SQL, kein Code im Text.
- **AC6 – Obergrenze der Nennung:** Given 12 betroffene Prüfobjekte, Then nennt die Antwort höchstens 10 Namen und `total` 12; der Dialog zeigt „Betroffene Prüfobjekte (12):“, die ersten 10 Namen und „… und 2 weitere“; Namen mit 100 Zeichen brechen um.
- **AC7 – Fokus und Wiederholbarkeit:** Given die Blockade, Then liegt der Fokus wieder auf „Zuordnung entfernen“ im Dialog (nie auf `BODY`), die Aktion bleibt bedienbar; Given die Prüfmerkmale wurden inzwischen entfernt (anderes Fenster), When erneut bestätigt wird, Then gelingt das Entfernen wie in AC4 und die Meldung verschwindet; „Abbrechen“ schließt den Dialog, beim erneuten Öffnen fehlt die alte Meldung.
- **AC8 – Wettlauf:** Given ein Prüfmerkmal entsteht zwischen Prüfung und Löschen, Then verhindert die Datenbank das Löschen (SQLSTATE `23503`) und die Antwort ist dieselbe `CATEGORY_TYPE_IN_USE` mit Namen; es bleibt kein halbes Ergebnis.
- **AC9 – Namen nur für Berechtigte:** Given Prüfer, Administrator oder Benutzer ohne Zugriff auf den Mandanten, When sie das Entfernen aufrufen, Then 403 bzw. 404 ohne `references`; die Rechteprüfung steht vor der Referenzprüfung, sonst verriete die Blockade Prüfobjektnamen.
- **AC10 – Form der Antwort:** Given jede `*_IN_USE`-Antwort (Muster für US-2.27 bis US-2.29), Then trägt sie die Felder der Standard-Problemantwort und zusätzlich `references` (höchstens 10 Einträge) und `total`; den Meldungstext bildet nur das Frontend aus den Codes; Frontend-Tests bilden genau diese Form nach.
- **AC11 – Robustheit und Responsivität:** Given 320 px bis Desktop und 200 % Zoom, Then bleiben Dialog, Meldung, Namensliste und beide Aktionen vollständig bedienbar ohne horizontales Scrollen der Seite; Inhalte und Funktionen sind in jedem Viewport dieselben.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH, S-CSRF | Backend `CategoryTypeApiIT.removalRequiresManageRightAndCsrfAndHidesForeignClient` (anonym 401, Prüfer/Administrator 403, fremd 404, ohne CSRF 403) | |
| S-DOPPELKLICK, S-FEHLER-SERVER | `CategoryTypesSection.test.tsx › sendet beim Entfernen höchstens eine Anfrage`, `› zeigt bei 503 eine sichere Meldung im Dialog`; Rauchtest: „Zuordnung entfernen: Doppelklick“ (genau ein `DELETE`) | |
| S-FOKUS-FEHLER | `CategoryTypesSection.test.tsx › stellt nach Fokusverlust bei Blockade den Fokus im Dialog wieder her`; Rauchtest: „Zuordnung entfernen: Fokus nach Blockade“ | |
| S-I18N, S-A11Y, S-SITZUNGSABLAUF | `i18n.test.ts`; `ConfirmDialog.test.tsx` (bestehend), `CategoryTypesSection.test.tsx › Dialog mit Blockade besteht axe`; `AuthProvider.test.tsx`; Rauchtest: 320 px | |
| S-NICHT-MEHR-VORHANDEN | `CategoryTypeApiIT.removalOfMissingAssignmentReturns404`; `CategoryTypesSection.test.tsx › hält den Dialog bei 404 offen` | |
| S-LOESCHEN-REFERENZ | `CategoryTypeApiIT.removalBlockedByCheckElementsNamesUnitsUnderTestAndChangesNothing`; `CategoryTypesSection.test.tsx › hält den Dialog bei CATEGORY_TYPE_IN_USE offen und nennt Prüfobjekte`; Rauchtest: „Zuordnung entfernen: blockiert“ | |
| AC1, AC2, AC3 | `CategoryTypesSection.test.tsx › Auslöser je Zeile mit eindeutigem Namen`, `› Dialog benennt Gegenstand und Folge, Fokus auf Abbrechen, Escape, Fokusrückgabe` | |
| AC4 | `CategoryTypeServiceTest.removesUnusedAssignment`; `CategoryTypesSection.test.tsx › entfernt, aktualisiert Zähler, Fokus auf Überschrift`; Rauchtest: „Zuordnung entfernen“ | |
| AC5, AC6 | wie S-LOESCHEN-REFERENZ; `CategoryTypeServiceTest.limitsReferencesToTenWithTotal`; `CategoryTypesSection.test.tsx › nennt höchstens 10 Namen und „… und n weitere“` | |
| AC7 | `CategoryTypesSection.test.tsx › erlaubt Wiederholung nach aufgelöster Blockade` | |
| AC8 | `CategoryTypeRepositoryIT.restrictViolationMapsToInUse` | |
| AC9 | `CategoryTypeServiceTest.checksPermissionBeforeReferenceLookup` | |
| AC10 | `ExceptionMapperTest.referenceConflictCarriesReferencesAndTotalWithoutIds` | |
| AC11 | Rauchtest: „Dialog bei 320 px“; Zoom 200 % nicht automatisierbar (einmal je Etappe, Auftraggeber) | |

## Annahmen und offene Fragen

- Annahme: Die Namen im Dialog sind Text ohne Link (ein Link würde den Dialog verlassen); der Manager schließt den Dialog und öffnet die Prüfobjekte über die Navigation.
- Vorschlag nach Done: Dialogverhalten (AC2/AC3) als Kennung `S-LOESCHEN-DIALOG` in den Katalog aufnehmen, sobald US-2.26 es belegt (zwei Stories, Beispieltests vorhanden).
- Frage `@architect`: Form von `references` (`kind` als Code, Übersetzung im Frontend) und Reihenfolge der Namen (Sortierung in der Anwendung, vor der Kürzung auf 10).
- Frage `@agile-manager`: Rauchtest-Schritte je Story in `smoke.mjs` kollidieren bei paralleler Arbeit (2.25 ∥ 2.26); Vorschlag: seriell mergen, Zusammenführung in US-2.30.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt und Design Abschnitt 2.3, 4 und 5 (Loesch-Muster, erster Beleg) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
