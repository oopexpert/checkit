# US-2.25: Zuordnung Prüfmerkmaltyp–Kategorie entfernen (erster Beleg für Löschen mit Abhängigkeit)

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – erste Blockade-Story: legt das Muster für Konfliktantwort, Dialog und Fokus fest, das US-2.27 bis US-2.29 übernehmen.
- **Abhängigkeiten:** US-2.24 (Prüfmerkmale erzeugen die Blockade); Design: [design-loeschen-blockade.md](design-loeschen-blockade.md)
- **Größe:** mittel (Backend und Frontend mit Rauchtest-Abschnitt getrennt; Review nach Backend, weil erstes Muster und Fehlerabbildung berührt)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `ExceptionMapper`, `HttpServer`, Sprachdatei, Rauchtest-Skript)

## Story

Als Manager eines Mandanten möchte ich die Zuordnung eines Prüfmerkmaltyps zu einer Kategorie entfernen und, wenn Prüfmerkmale sie noch verwenden, erfahren, welche Prüfobjekte betroffen sind, damit ich gezielt aufräumen kann, ohne Daten zu verlieren.

## Scope

- IN: Aktion je Zuordnung im Abschnitt „Prüfmerkmaltypen (n)“ der Kategorie; Bestätigungsdialog; Konfliktantwort `CATEGORY_TYPE_IN_USE` mit benannten Prüfobjekten (neuer Antworttyp `ReferenceConflictException` mit `references` und `total`, `kind` = `UNIT_UNDER_TEST`); Dialog-Verhalten bei Blockade; Erweiterung von `ApiError` um die Konfliktdaten; Einträge in `standard-kriterien.md`: erster Beleg für `S-LOESCHEN-REFERENZ` und neue Kennung `S-LOESCHEN-DIALOG` (Belege: US-2.24 und US-2.25).
- OUT: Entfernen der blockierenden Prüfmerkmale (US-2.24, durch den Manager danach); Typ löschen (US-2.28); Kategorie löschen (US-2.27); Links aus dem Dialog zu den Prüfobjekten, Sammelentfernen, Rückgängig.

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“; Prüfer und Administrator 403, fremder Mandant 404), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`CATEGORY_TYPE_NOT_FOUND`: „Diese Zuordnung existiert nicht mehr.“, Dialog bleibt offen), `S-LOESCHEN-REFERENZ` (Code `CATEGORY_TYPE_IN_USE`, Konkretisierung in AC5 bis AC9). `S-FOKUS-SEITENWECHSEL` entfällt: Es gibt keinen Ortswechsel.

## Eigene Akzeptanzkriterien

- **AC1 – Auslöser:** Given der Abschnitt „Prüfmerkmaltypen (2)“, Then hat jede Zeile die Aktion „Zuordnung entfernen“ mit zugänglichem Namen „Zuordnung von ‚Sauberkeit‘ entfernen“ (je Zeile eindeutig); sie bleibt in der Arbeitsansicht (häufige fachliche Pflege), ist nicht nur farblich als destruktiv erkennbar und steht abgesetzt von „Gewichtung ändern“.
- **AC2 – Bestätigung:** Given „Zuordnung entfernen“, When betätigt, Then erscheint ein modaler Dialog: Überschrift „Zuordnung ‚Sauberkeit‘ aus Kategorie ‚Sanitär‘ entfernen?“, Text „Der Prüfmerkmaltyp bleibt erhalten, gehört dann aber nicht mehr zu dieser Kategorie. Die Gewichtung (5) geht verloren. Das lässt sich nicht rückgängig machen.“, Aktionen „Zuordnung entfernen“ (Hauptaktion, benennt das Ergebnis) und „Abbrechen“; kein „Sind Sie sicher?“.
- **AC3 – Fokus und Abbrechen:** Given der Dialog, Then liegt der Fokus zuerst auf „Abbrechen“, bleibt im Dialog gefangen, Escape und „Abbrechen“ schließen ihn ohne Anfrage, der Fokus kehrt zum Auslöser derselben Zeile zurück, nichts ist verändert.
- **AC4 – Entfernen ohne Abhängigkeit:** Given kein Prüfobjekt der Kategorie hat ein Prüfmerkmal dieses Typs, When „Zuordnung entfernen“ im Dialog betätigt wird, Then entsteht genau eine Anfrage (`DELETE`, 204, ohne `version`), der Dialog schließt, die Zeile fehlt, der Zähler im Abschnitt ist aktuell (bei null der Leerzustand), der Fokus liegt auf der Abschnittsüberschrift (der Auslöser existiert nicht mehr), und es erscheint keine Erfolgsmeldung; der Typ bleibt im Mandanten vorhanden und ist wieder zuordenbar.
- **AC5 – Blockade benennt die Prüfobjekte:** Given die Prüfobjekte „WC“ und „Waschbecken“ der Kategorie haben ein Prüfmerkmal dieses Typs, When im Dialog bestätigt wird, Then antwortet das Backend 409 `CATEGORY_TYPE_IN_USE` mit `references` (je `kind` = `UNIT_UNDER_TEST` und `name`) und `total`, es wird nichts gelöscht oder verändert (Zuordnung samt Gewichtung und alle Prüfmerkmale bestehen unverändert); der Dialog bleibt offen und zeigt als `role=alert` „Die Zuordnung kann nicht entfernt werden, weil Prüfmerkmale sie noch verwenden. Betroffene Prüfobjekte (2):“, darunter die Namen in der gelieferten Reihenfolge (deutsche Sortierung, bereits im Backend) als Liste und „Entfernen Sie zuerst diese Prüfmerkmale.“; keine technischen IDs, kein SQL, kein Code im Text.
- **AC6 – Obergrenze der Nennung:** Given 12 betroffene Prüfobjekte, Then nennt die Antwort höchstens 10 Namen (Sortierung vor der Kürzung) und `total` 12; der Dialog zeigt „Betroffene Prüfobjekte (12):“, die ersten 10 Namen und „… und 2 weitere“; Namen mit 100 Zeichen brechen um.
- **AC7 – Fokus und Wiederholbarkeit:** Given die Blockade, Then liegt der Fokus wieder auf „Zuordnung entfernen“ im Dialog (nie auf `BODY`), die Aktion bleibt bedienbar; Given die Prüfmerkmale wurden inzwischen entfernt (anderes Fenster), When erneut bestätigt wird, Then gelingt das Entfernen wie in AC4 und die Meldung verschwindet; „Abbrechen“ schließt den Dialog, beim erneuten Öffnen fehlt die alte Meldung. Ergibt die Bestätigung 404 `CATEGORY_TYPE_NOT_FOUND` (Zuordnung inzwischen weg), bleibt der Dialog mit der Meldung „Diese Zuordnung existiert nicht mehr.“ offen und beim Schließen wird die Liste neu geladen.
- **AC8 – Wettlauf:** Given ein Prüfmerkmal entsteht zwischen Suche und Löschen, Then verweigert die Datenbank das Löschen (SQLSTATE `23001` bei `RESTRICT`, daneben `23503` als Auffangfall) und die Antwort ist dieselbe `CATEGORY_TYPE_IN_USE` mit frisch ermittelten Namen; verschwand die Blockade inzwischen, wird genau einmal wiederholt; es bleibt kein halbes Ergebnis.
- **AC9 – Namen nur für Berechtigte:** Given Prüfer, Administrator oder Benutzer ohne Zugriff auf den Mandanten, When sie das Entfernen aufrufen, Then 403 bzw. 404 ohne `references`; die Rechteprüfung steht vor Suche und Referenzabfrage (Namensabfrage erst nach verweigertem `DELETE`), sonst verriete die Blockade Prüfobjektnamen.
- **AC10 – Form der Antwort:** Given jede `*_IN_USE`-Antwort (Muster für US-2.27 bis US-2.29), Then trägt sie die Felder der Standard-Problemantwort und zusätzlich `references` (höchstens 10 Einträge, nur `kind` und `name`) und `total`; den Meldungstext bildet nur das Frontend aus den Codes; alle anderen Fehlerantworten haben kein Feld `references`; Frontend-Tests bilden genau diese Form nach.
- **AC11 – Robustheit und Responsivität:** Given 320 px bis Desktop und 200 % Zoom, Then bleiben Dialog, Meldung, Namensliste und beide Aktionen vollständig bedienbar ohne horizontales Scrollen der Seite; Inhalte und Funktionen sind in jedem Viewport dieselben.

## Prüfung

Ebenen nach `AGENTS.md`. Größe `mittel`: ein Backend-Auftrag (höchstens 3 Maven-Läufe), danach Review (erstes Muster, Rechte und `ExceptionMapper` berührt), danach Frontend mit Rauchtest-Abschnitt (vom Entwickler selbst ausgeführt, frischer Stack je Lauf). **T3:** keine neue Methode und keine neue Klasse; `CategoryTypeRepositoryIT` (bereits drei Methoden) wird in Methode 2 und 3 erweitert; kein `CategoryTypeApiIT` (Statuscodes, Rechte, Fehlerform nie per IT). Der Mandantenfilter von `DELETE` und Namensabfrage wird mit der AKTUELLEN Id und unverändertem Zustand belegt (Lehre H1/M1).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2, T1 (Frontend) | `CategoryTypeHttpSliceTest` (DELETE in der Rechtematrix: 401, 403 Administrator/nur Prüfer, 404 fremd == unbekannter Mandant, CSRF fehlt/falsch, `calls()` ohne `delete`/`findUnitNamesUsing` bei Verweigerung); `RouteInventoryTest`; `CategoryTypesSection.test › Pflegerecht` (bestehend) | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER | T1 (Frontend), T4 | `CategoryTypesSection.test › sendet beim Entfernen höchstens eine Anfrage`, `› zeigt bei 503 eine sichere Meldung im Dialog`; Rauchtest „Zuordnung entfernen“ (genau ein `DELETE`) | ✔ |
| S-FOKUS-FEHLER | T1 (Frontend), T4 | `CategoryTypesSection.test › hält den Dialog bei CATEGORY_TYPE_IN_USE offen und nennt Prüfobjekte` (Fokus auf der Hauptaktion); Rauchtest „Zuordnung entfernen: blockiert“ | ✔ |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `sandbox/registry.test` (Szenarien Dialog, Blockade); Rauchtest 320 px | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `CategoryTypeHttpSliceTest` (404 `CATEGORY_NOT_FOUND`, `CATEGORY_TYPE_NOT_FOUND`, zweites Löschen); `CategoryTypesSection.test › hält den Dialog bei 404 offen`, `› lädt nach dem Schließen eines 404-Dialogs die Zuordnungsliste neu` | ✔ |
| S-LOESCHEN-REFERENZ | T1, T2, T3, T1 (Frontend), T4 | `CategoryTypeServiceTest.blockedRemovalNamesUnitsSortedGermanBeforeLimitWithTotal`; `CategoryTypeHttpSliceTest` (409 mit 10 Namen, `total` 12); `CategoryTypeRepositoryIT` (erweiterte Methode 2: echtes `23001`, Namen); `CategoryTypesSection.test › hält den Dialog bei CATEGORY_TYPE_IN_USE offen und nennt Prüfobjekte`; Rauchtest „Zuordnung entfernen: blockiert“ | ✔ |
| S-LOESCHEN-DIALOG | T1 (Frontend), T4 | `CategoryTypesSection.test › Dialog benennt Gegenstand und Folge, Fokus auf Abbrechen, Escape, Fokusrückgabe` | ✔ |
| AC1, AC2, AC3 | T1 (Frontend) | `CategoryTypesSection.test › Auslöser je Zeile mit eindeutigem Namen`, `› Dialog benennt Gegenstand und Folge, Fokus auf Abbrechen, Escape, Fokusrückgabe` | ✔ |
| AC4 | T1, T2, T1 (Frontend), T4 | `CategoryTypeServiceTest.removesUnusedAssignmentWithoutNameLookup`; `CategoryTypeHttpSliceTest` (204); `CategoryTypesSection.test › entfernt, aktualisiert Zähler, Fokus auf Überschrift`; Rauchtest „Zuordnung entfernen“ | ✔ |
| AC5, AC6 | T1, T2, T1 (Frontend) | `CategoryTypeServiceTest.blockedRemovalNamesUnitsSortedGermanBeforeLimitWithTotal`; `CategoryTypeHttpSliceTest`; `ReferenceConflictNotice.test › zeigt Namen in API-Reihenfolge, Anzahl, weitere und Hinweis innerhalb des Alerts` | ✔ |
| AC7 | T1, T1 (Frontend) | `CategoryTypeServiceTest.retriesOnceWhenBlockersVanishAndThenRemoves`; `CategoryTypesSection.test › erlaubt Wiederholung nach aufgelöster Blockade` | ✔ |
| AC8 | T1, T3 | `JdbcCategoryTypeRepositoryTest` (`23001` und `23503` auf Marker, anderes auf `IllegalStateException`); `CategoryTypeRepositoryIT` (echtes `23001`) | ✔ |
| AC9 | T2 | `CategoryTypeHttpSliceTest` (Rechte vor Referenz, `calls()`, Antwort ohne `references`) | ✔ |
| AC10 | T1, T1 (Frontend) | `ExceptionMapperTest.referenceConflictCarriesReferencesAndTotalWithoutIds` (und Regressionszeile „andere Fehler ohne `references`“); `client.test › parst Referenzkonflikte defensiv und verwendet bei fehlendem total die gültige Namensanzahl`, `assignments.test › erhält Konfliktcode und Feldcode …` | ✔ |
| AC11 | T4 | Rauchtest „Dialog bei 320 px“; Zoom 200 % nicht automatisierbar (einmal je Etappe, Auftraggeber) | ✔ |

## Annahmen und offene Fragen

- Annahme: Die Namen im Dialog sind Text ohne Link (ein Link würde den Dialog verlassen); der Manager schließt den Dialog und öffnet die Prüfobjekte über die Navigation.
- Entscheidung Architekt: `kind` = `UNIT_UNDER_TEST`, Sortierung und Obergrenze nur in `ReferenceConflicts` (Frontend sortiert nicht), Variante A (nur `DELETE` versuchen, bei Blockade Namen nachladen).
- `CLIENT_NOT_EMPTY` (US-2.29) liefert nur Anzahlen und braucht eine eigene Antwortform; dieses Muster blockiert sie nicht.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt und Design Abschnitt 2.3, 4 und 5 (Loesch-Muster, erster Beleg) |
| In Progress (**Beginn**) | 2026-12-08 07:47 | Design durch Architekt (Variante A, generische `ReferenceConflictException`); Story auf Ebenen und Vorlage umgestellt, Größe mittel |
| Done (**Commit**) | siehe `git log` | Review nach Backend (0 kritisch/hoch, 1 mittel behoben); Rauchtest 91/91 (drei Läufe in Folge grün) |
## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 07:47, Commit siehe `git log`; Aufträge nicht einzeln gestoppt; Orchestrator-Läufe: Backend-Suite 120 s (mit IT), Frontend 34 s, Rauchtest 55 bis 66 s (fünf Läufe, davon drei zur Diagnose bzw. Absicherung) |
| Zeilen der Story-Datei | ca. 100 |
| Eigene AC | 11 |
| Standardkriterien | 10 (+ `S-LOESCHEN-REFERENZ`, neu `S-LOESCHEN-DIALOG`) |
| Agentenübergaben | 6 Aufträge (Architekt, Backend, Review, Frontend, Frontend-Fortsetzung, Backend-Handgriff) |
| Im Browser gefundene Mängel | 0 Anwendungsmängel am Ende; 3 Skriptfehler: Fokus-Assertion auf den Auslöser hinter dem modalen Dialog statt auf die Dialog-Hauptaktion (vom Entwickler als „echter Mangel“ gemeldet), Schritte von US-2.25 zwischen den US-2.24-Schritten einsortiert, vermutlich Wettlauf beim Klick auf „Prüfmerkmal entfernen“ nach dem 320-px-Teil (ein roter Lauf ohne gesicherte Daten, danach drei grüne Läufe nach gezielter Wartebedingung) |
| Laufzahlen | Backend Maven 3 (+ 3 Handgriff), Frontend npm 3 + 2, Rauchtest des Entwicklers 3 + 2 (Grenzen 3/2 eingehalten), Orchestrator Rauchtest 5 |

## Prüfergebnis

Backend-Unit-Suite inklusive Server-Tests 293 Tests, 0 Fehler, 1 begründeter Skip; `CategoryTypeRepositoryIT` und `CheckElementRepositoryIT` 6/6 (Docker); Frontend Typecheck, 431 Tests in 50 Dateien und Build grün; Rauchtest 91/91 gegen frischen Stack (letzte drei Läufe in Folge). Keine Gegenprobe im Rauchtest (neues Interaktionsmuster „Dialog bleibt bei Blockade offen“ nur über Komponententests und einen Rauchtest-Schritt belegt). Backend-Gegenprobe zu M1 (Rechtepruefung hinter den Dienstaufruf verlegt) wurde rot.

## Review-Ergebnis und Backlog

- **M1 (mittel, „Schutz ohne Test“, behoben):** Der AC9-Beleg im Slice-Test war leer (bei Prüfer/Administrator/Passwortwechsel existierte noch keine blockierte Zuordnung); jetzt mit blockierter Zuordnung, Rekorder und Namensprüfung je Rolle.
- **Offen (niedrig):** Extremfall „zweiter Fehlschlag mit leerer Namensliste“ (`total` 0) ohne Test; `for`-Schleife mit `attempt == 1` im Catch schwer lesbar; Mapper schreibt Antwort in drei Kopien (`writeBody` extrahieren); `ExceptionMapperTest` prüft die Feldmenge der obersten Ebene nicht exakt.
- **Beobachtung (Bestandsrisiko):** einmaliger Verbindungsabbruch (Connection reset) in `CategoryTypeHttpSliceTest.requiresCsrfForCreateAndChangeAndDoesNotMutate` beim falschen CSRF-Token im Lauf des Entwicklers, danach nicht reproduziert; wahrscheinlich Server schließt bei ungelesenem Request-Body nach 403 die Verbindung (Review-Einschätzung, nicht belegt).
- **Rauchtest-Restunsicherheit:** ein einzelner roter Lauf des Schritts „Blockade …“ (Zeitlimit beim Öffnen des Löschdialogs für das Prüfmerkmal) blieb ohne Daten; Ursache nicht belegt, danach drei grüne Läufe.
- **Lehre:** Ein Fokus-Test muss das Element prüfen, das tatsächlich fokussiert sein soll (Dialog-Hauptaktion), nicht den Auslöser dahinter. PowerShell braucht `"-Dtest=A,B"` in Anführungszeichen. Rauchtest-Ausgabe erst löschen, wenn der Lauf grün ist.