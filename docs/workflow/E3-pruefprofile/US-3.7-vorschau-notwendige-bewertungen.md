# US-3.7: Vorschau der notwendigen Bewertungen eines Prüfprofils

- **Status:** Ready
- **Etappe:** E3 Prüfprofile und Qualitätsmerkmale
- **Priorität:** Must – die Vorschau macht die Wirkung des Prüfprofils sichtbar und ist die Demo der Etappe („Vorschau listet die daraus folgenden notwendigen Bewertungen“); das Altsystem hatte sie nur für die Android-App, in keiner Oberfläche.
- **Abhängigkeiten:** US-3.5 (Qualitätsmerkmale), US-2.21 (Prüfobjekte), US-2.23 (Zuordnungen), US-2.24 (Prüfmerkmale mit Maximalwert); Fachgrundlage: [altsystem-profil-modell.md](altsystem-profil-modell.md) (3.1 bis 3.3, Altlast L6; F-E3-8, F-E3-13)
- **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt; neue Facette mit abgeleiteten Daten; kein Review: nur lesend, kein neues Recht, keine Migration)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `ProfileDetailPage`, Sprachdatei, Routen, `HttpServer`, `RouteInventoryTest`, Rauchtest-Skript)

## Story

Als Manager eines Mandanten möchte ich zu einem Prüfprofil sehen, welche Bewertungen es bei einer Prüfung notwendig macht und welche Prüfobjekte es nicht abdeckt, damit ich prüfe, ob meine Auswahl an Qualitätsmerkmalen das Gewollte verlangt, bevor Prüfungen stattfinden.

## Scope

- IN: Dritte Facette der Detailseite: Tab „Notwendige Bewertungen“ mit der Liste der notwendigen Bewertungen, gruppiert nach Prüfobjekt, der Gesamtzahl und dem Abschnitt „Nicht abgedeckte Prüfobjekte (n)“; Berechnung bei **jedem** Aufruf aus dem aktuellen Stand (reine Funktion, nie gespeichert); Anzeige von Einheit des Prüfmerkmaltyps und Maximalwert des Prüfmerkmals, wenn vorhanden; neues Glossarwort „Notwendige Bewertung“ (Code `RequiredRating`, F-E3-13).
- OUT: Abziehen erfasster Bewertungen („Fehlende Bewertung“, `MissingRating`, E4); Prüfung anlegen (E4); Bearbeiten in der Vorschau; Export (E5); Speichern oder Zwischenspeichern der Vorschau.

## Gilt

`S-AUTH` (Rollen und Mandantengrenze wie US-3.1 AC1, AC2; nur lesender Zugriff, kein CSRF-Nachweis nötig), `S-FEHLER-SERVER` (Laden), `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`PROFILE_NOT_FOUND`: „Dieses Prüfprofil existiert nicht mehr.“). Es gibt keinen Ortswechsel (`S-FOKUS-SEITENWECHSEL` entfällt) und keine Eingabe (`S-CSRF`, `S-DOPPELKLICK`, `S-FOKUS-FEHLER` entfallen).

## Eigene Akzeptanzkriterien

- **AC1 – Tab und Zusammenfassung:** Given die Detailseite eines Prüfprofils, When der Tab „Notwendige Bewertungen“ gewählt wird (dritter Tab neben „Qualitätsmerkmaltypen (n)“ und „Qualitätsmerkmale (m)“, Fachbegriff, kein „Vorschau“ als Etikett), Then beginnt das Panel (ohne den Tabnamen als Überschrift zu wiederholen) mit der Zusammenfassung „10 notwendige Bewertungen für 3 Prüfobjekte“ („1 notwendige Bewertung für 1 Prüfobjekt“), die Zahlen tragen ihr Bezugswort; der Tab trägt bewusst keinen Zähler, weil sich der Wert durch Änderungen in den anderen Tabs ändert.
- **AC2 – Berechnungsvorschrift:** Given ein Prüfschema und ein Prüfprofil, Then entsteht je **Prüfobjekt des Prüfschemas**, je **Zuordnung der Kategorie dieses Prüfobjekts** und je **Qualitätsmerkmal dieses Prüfprofils auf dieser Zuordnung** genau eine notwendige Bewertung (Prüfobjekt, Prüfmerkmaltyp, Qualitätsmerkmaltyp); Prüfmerkmale und Gewichtung beeinflussen die Menge nicht; Qualitätsmerkmale **anderer** Prüfprofile (auch desselben Mandanten) und Prüfobjekte oder Zuordnungen anderer Mandanten gehen nie ein.
- **AC3 – Abnahmefall (Recherche 3.2):** Given Kategorie „Sanitär“ mit den Zuordnungen Sauberkeit (Gewichtung 5) und Geruch (3), Kategorie „Flur“ mit Sauberkeit (5), Prüfobjekte „WC 1“, „WC 2“ (Sanitär) und „Flur EG“ (Flur), Prüfprofil „Standard“ mit den Qualitätsmerkmaltypen „sichtbar sauber“ und „geruchsfrei“ und den Qualitätsmerkmalen (Sanitär, Sauberkeit, sichtbar sauber), (Sanitär, Geruch, geruchsfrei), (Flur, Sauberkeit, sichtbar sauber), Then zeigt die Vorschau **5** notwendige Bewertungen (WC 1: Sauberkeit/sichtbar sauber und Geruch/geruchsfrei; WC 2: dieselben zwei; Flur EG: Sauberkeit/sichtbar sauber). When ein weiteres Prüfobjekt „WC 3“ in „Sanitär“ angelegt wird, Then zeigt der nächste Aufruf **7**. When eine neue Zuordnung „Fenster“ in „Sanitär“ ohne Qualitätsmerkmal entsteht, Then bleibt es bei **7**. When das Qualitätsmerkmal (Sanitär, Fenster, geruchsfrei) gesetzt wird, Then zeigt der nächste Aufruf **10**.
- **AC4 – Darstellung:** Given notwendige Bewertungen, Then stehen sie gruppiert nach Prüfobjekt (deutsch sortiert ohne Beachtung der Groß-/Kleinschreibung; die Gruppe nennt Prüfobjekt und „Kategorie: Sanitär“); innerhalb der Gruppe nach Prüfmerkmaltyp, dann nach Qualitätsmerkmaltyp sortiert, je Zeile „Prüfmerkmaltyp (Einheit)“ (ohne Einheit nur der Name), „Qualitätsmerkmaltyp“ und „Maximalwert“; der Maximalwert erscheint nur, wenn das Prüfmerkmal des Prüfobjekts zu diesem Typ existiert und einen Maximalwert hat, sonst steht „–“ mit zugänglichem Text „ohne Maximalwert“; keine technischen IDs.
- **AC5 – Mehrfachvorkommen ohne Zusammenfallen (Altlast L6):** Given zwei Qualitätsmerkmale derselben Zuordnung (zwei Qualitätsmerkmaltypen), Then ergeben sich zwei Zeilen für dasselbe Prüfobjekt; Given Testdaten, bei denen das Produkt interner Kennungen zweier notwendiger Bewertungen gleich wäre (im Altsystem fielen sie zusammen), Then bleiben alle Zeilen erhalten, nichts fällt zusammen.
- **AC6 – Nicht abgedeckte Prüfobjekte:** Given Prüfobjekte, für die das Prüfprofil keine Bewertung verlangt, Then zeigt der Abschnitt „Nicht abgedeckte Prüfobjekte (2)“ sie alphabetisch mit Kategorie und einem sichtbaren Erklärungssatz („Für diese Prüfobjekte verlangt das Prüfprofil keine Bewertung.“); sind alle abgedeckt, steht „Alle Prüfobjekte sind abgedeckt.“; hat das Prüfschema keine Prüfobjekte, steht „Das Prüfschema hat noch keine Prüfobjekte.“ statt der Liste; ein Prüfobjekt erscheint nie zugleich als abgedeckt und nicht abgedeckt.
- **AC7 – Leerzustand:** Given ein Prüfprofil ohne Qualitätsmerkmale, Then steht statt der Liste „Dieses Prüfprofil verlangt noch keine Bewertungen.“ mit einer Aktion, die zum Tab „Qualitätsmerkmale“ wechselt (Fokus auf den Tab), und die Zusammenfassung „0 notwendige Bewertungen für 0 Prüfobjekte“ entfällt zugunsten dieses Hinweises; alle Prüfobjekte erscheinen unter „Nicht abgedeckte Prüfobjekte“.
- **AC8 – Nie gespeichert, immer aktuell:** Given Änderungen am Prüfschema oder am Prüfprofil (neues oder gelöschtes Prüfobjekt, gesetzter oder entfernter Haken, umbenannter Qualitätsmerkmaltyp oder Prüfmerkmaltyp), When der Tab danach geöffnet oder die Seite neu geladen wird, Then spiegelt die Vorschau ohne weitere Aktion den aktuellen Stand; es existiert keine Tabelle und kein Zwischenspeicher dafür; Änderungen von Gewichtung, Maximalwert oder Einheit ändern nur die Anzeige, nicht die Menge; wird in einem anderen Tab desselben Prüfprofils ein Haken gesetzt und danach zum Tab „Notwendige Bewertungen“ gewechselt, ist der neue Stand ohne Neuladen der Seite sichtbar.
- **AC9 – Rechte und Mandantengrenze:** Given Prüfer, Administrator oder Benutzer ohne Recht auf den Mandanten, When die Vorschau aufgerufen wird, Then 403 `FORBIDDEN` bzw. 404 `CLIENT_NOT_FOUND` ohne Daten (Rechte vor Suche); Given unbekanntes oder fremdes Prüfprofil in der Adresse eines eigenen Mandanten, Then 404 `PROFILE_NOT_FOUND`.
- **AC10 – Zustände und Robustheit:** Given Laden, Fehler und 0, 1 und 200 Prüfobjekte mit insgesamt 600 notwendigen Bewertungen, 320 px Breite und Namen mit 100 Zeichen, When die Vorschau angezeigt wird, Then „Notwendige Bewertungen werden geladen…“ mit reserviertem Platz, bzw. verständliche Meldung mit „Erneut versuchen“; alle Zeilen erscheinen vollständig (keine stille Kürzung); auf 320 px keine horizontale Seitenscrollleiste, jede Zeile bleibt mit allen Angaben lesbar (Anordnung wechselt, Inhalt nicht).

## Prüfung

Ebenen nach `AGENTS.md`. Größe `groß`: Backend (reine Funktion, Dienst, HTTP; ein oder zwei Aufträge), Frontend (Sandbox, Panel, Tab), Rauchtest-Abschnitt. Kein Review: nur lesend, kein neues Recht, keine Migration; der Orchestrator prüft die Abnahmetests auf Tests, die nie fehlschlagen können. **T3:** Vorgabe ist die Berechnung als reine Funktion über vorhandene Leseports (T1), daher kein T3; entscheidet der Architekt für eine eigene Sammel-SQL, ist genau eine Methode `…scopesToClientAndProfile` (Mandanten- und Profilfilter der Joins) Pflicht und wird gemeldet. Gegenprobe (höchstens eine, Einzeltestlauf in Kopie): Profilfilter (nur Qualitätsmerkmale dieses Prüfprofils) entfernen; `RequiredRatingsCalculatorTest` muss an der Assertion „Zweitprofil geht nicht ein“ rot werden.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T1, T2, T1 (Frontend) | `RequiredRatingsServiceTest.checksPermissionBeforeProfileLookup` (Rekorder-Fake); `RequiredRatingsHttpSliceTest.requiresManagerHidesForeignClientAndReadsOnly` (401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, fremd == fehlend, 404 `PROFILE_NOT_FOUND`); `RouteInventoryTest`; `ProfileDetailPage.test › Prüfer und Administrator sehen Forbidden` | ✖ offen |
| S-FEHLER-SERVER | T1 (Frontend) | `RequiredRatingsPanel.test › zeigt bei 503 eine sichere Meldung mit Erneut versuchen` | ✖ offen |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `RequiredRatingsPanel.test` und `sandbox/registry.test` (Laden, Fehler, leer, Liste, nicht abgedeckt); Rauchtest: „US-3.7 Notwendige Bewertungen bei 320 px“ | ✖ offen |
| S-SITZUNGSABLAUF | – | zentral (`api/client`) | n. p. (zentral) |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `RequiredRatingsHttpSliceTest` (404 `PROFILE_NOT_FOUND`); `ProfileDetailPage.test › Prüfprofil nicht mehr vorhanden im Tab` | ✖ offen |
| AC1 | T1 (Frontend), T4 | `RequiredRatingsPanel.test › Zusammenfassung mit Bezugswörtern, Singular, ohne Überschrift-Wiederholung`; `ProfileDetailPage.test › drei Tabs, Tab ohne Zähler`; Rauchtest: „US-3.7 Tab Notwendige Bewertungen“ | ✖ offen |
| AC2, AC3 | T1, T2, T4 | `RequiredRatingsCalculatorTest.recomputesExampleFiveSevenSevenTen`, `…ignoresCheckElementsImportanceAndOtherProfilesAndClients`; `RequiredRatingsServiceTest` (Abnahmefall über Fake-Ports); `RequiredRatingsHttpSliceTest` (Antwortform ohne IDs); Rauchtest: „US-3.7 Abnahmefall 5, 7, 10“ | ✖ offen |
| AC4 | T1, T1 (Frontend), T4 | `RequiredRatingsCalculatorTest.sortsByUnitThenTypeThenQualityElementType`, `…addsUnitAndMaxValueOnlyWhenPresent`; `RequiredRatingsPanel.test › gruppiert nach Prüfobjekt, zeigt Einheit und Maximalwert oder „ohne Maximalwert“`; Rauchtest: „US-3.7 Notwendige Bewertungen: Gruppen“ | ✖ offen |
| AC5 | T1 | `RequiredRatingsCalculatorTest.keepsAllRowsForCollidingIdProducts`, `…yieldsTwoRowsForTwoQualityElementsOfOneAssignment` | ✖ offen |
| AC6, AC7 | T1, T1 (Frontend), T4 | `RequiredRatingsCalculatorTest.listsUncoveredUnitsAlphabeticallyAndNeverAlsoCovered`; `RequiredRatingsPanel.test › Abschnitt Nicht abgedeckte Prüfobjekte mit Erklärung, „Alle abgedeckt“, „keine Prüfobjekte“`, `› Leerzustand mit Aktion zum Tab Qualitätsmerkmale`; Rauchtest: „US-3.7 Leerzustand (Prüfprofil ohne Qualitätsmerkmale)“ | ✖ offen |
| AC8 | T1, T1 (Frontend), T4 | `RequiredRatingsServiceTest.computesOnEveryCallFromCurrentState` (Fake ändert sich zwischen zwei Aufrufen; kein Schreibaufruf, `calls()` ohne Persistieren); `ProfileDetailPage.test › Tabwechsel lädt den aktuellen Stand nach Änderung in der Matrix`; Rauchtest: „US-3.7 Abnahmefall 5, 7, 10“ (Änderung per Oberfläche, dann Tabwechsel) | ✖ offen |
| AC9 | T2 | `RequiredRatingsHttpSliceTest.requiresManagerHidesForeignClientAndReadsOnly` (siehe S-AUTH; Profil eines anderen Mandanten unter eigener Adresse: 404) | ✖ offen |
| AC10 | T1 (Frontend), T4 | `RequiredRatingsPanel.test › Laden, Fehler, 0/1/200 Prüfobjekte, lange Namen, keine Kürzung`; Rauchtest: „US-3.7 Notwendige Bewertungen bei 320 px“ | ✖ offen |

## Annahmen und offene Fragen

- Entscheidung Auftraggeber (F-E3-8, F-E3-13): Vorschau zusätzlich mit „nicht abgedeckten Prüfobjekten“ und Maximalwert; UI-Begriff „Notwendige Bewertung“ (Code `RequiredRating`); „Fehlende Bewertung“ bleibt E4 (Differenz zu erfassten Bewertungen). Das Glossar in `strategy.md` ist um „Notwendige Bewertung“ zu ergänzen (Aufgabe des Orchestrators beim Commit dieser Story).
- Rückfrage Auftraggeber (nicht blockierend, Standard = Altsystem): Die Menge hängt nur von Kategorie und Qualitätsmerkmalen ab, **nicht** davon, ob das Prüfobjekt das Prüfmerkmal (Prüfobjekt × Zuordnung) tatsächlich hat. Ein Prüfobjekt ohne Prüfmerkmal erhält also trotzdem die notwendige Bewertung, mit „–“ beim Maximalwert. Soll die Menge auf vorhandene Prüfmerkmale beschränkt werden, ist das eine Änderung der Fachregel vor E4.
- Frage `@architect`: Obergrenze oder Seitenaufteilung für sehr große Mengen; Vorgabe dieser Story ist, dass nie still gekürzt wird (bei Kürzung ein sichtbares „… und n weitere“ mit Gesamtzahl).
- Frage `@architect`: Adresse und Form der Antwort (Vorschlag `GET /api/clients/{client}/profiles/{profile}/required-ratings`; gruppiert und mit Gesamtzahl; keine IDs).
- Hinweis UX: Gruppenüberschriften stehen sichtbar näher an ihren Zeilen als am vorherigen Block; angemessener Abstand zwischen Überschrift und Folgeelement.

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
| Eigene AC | 10 |
| Standardkriterien (Kennungen unter „Gilt“) | 6 |
| Agentenübergaben | |
| Im Browser gefundene Mängel | |
