# US-4.15: „Nicht bewertet“ mit Begründung am Prüfmerkmal; Menge 0 gilt als begründet unbewertet

> Folgestory zu US-4.13, schlank. Entscheidungen V-E4-13, V-E4-14, V-E4-15.

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – eine Lücke muss begründbar sein (nicht zugänglich, Gegenstand fehlt), sonst wird jede Lücke beim Abschließen zur Warnung.
- **Abhängigkeiten:** US-4.14, US-4.12; [story-schnitt-teil2.md](story-schnitt-teil2.md) (Bewertungszustände, Annahme 5)
- **Größe:** mittel (Backend: Migration Begründung, Zustandsfunktion; Frontend: Auswahl und Hinweiszeile; Rauchtest-Abschnitt im Frontend-Auftrag)
- **Parallelisierbar mit:** keine

## Story

Als Prüfer möchte ich ein Prüfmerkmal bewusst als „Nicht bewertet“ mit Begründung kennzeichnen und bei Menge 0 ohne weitere Eingabe weitergehen, damit begründete Lücken von vergessenen unterscheidbar sind.

## Scope

- IN: Auswahl „Nicht bewertet“ am Erfassungsbildschirm mit Pflichtbegründung (je Prüfobjekt und Prüfmerkmaltyp, für alle seine leeren Qualitätsmerkmale); Zustand je notwendiger Bewertung (bewertet, begründet unbewertet, fehlend) als abgeleiteter Wert in der Strukturantwort; Menge 0 gilt automatisch als begründet unbewertet mit Hinweiszeile; Primärschaltfläche „Keine Gegenstände, weiter“ bei Menge 0; Migration Begründung; Kaskade erweitert.
- OUT: Zählung und Fortschritt (US-4.16); Abschlusshinweis mit „m begründet nicht bewertet“ und „k mit Menge 0“ (US-4.17); Begründung beim Abschließen (entfällt, V-E4-13).

## Gilt

`S-AUTH`, `S-CSRF` (wie US-4.12), `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`; abgeschlossene Prüfung 409 `CHECK_COMPLETED` (US-4.12 AC9).

## Eigene Akzeptanzkriterien

- **AC1 – Begründung erfassen:** Given Menge 3 und „bestückt“ mit „2 von 3“, When der Prüfer „Nicht bewertet“ wählt (Kontrollfeld mit sichtbarer Beschreibung „Gilt für alle noch leeren Merkmale dieses Prüfmerkmals.“) und „Tür verschlossen“ als Begründung eingibt und das Feld verlässt, Then ist die Begründung gespeichert; „bestückt“ bleibt „bewertet“, die beiden leeren Qualitätsmerkmale sind „begründet unbewertet“. Das Begründungsfeld erscheint unmittelbar nach dem Kontrollfeld; bereits bediente Felder behalten ihre Position.
- **AC2 – Pflicht und Länge:** Given „Nicht bewertet“ gewählt und die Begründung leer oder nur Leerzeichen, Then 422 `VALIDATION_FAILED` mit `REASON_REQUIRED` und am Feld „Begründung eintragen.“ (Fokus auf das Feld, kein Zustand gespeichert); mehr als 500 Zeichen: `REASON_TOO_LONG`, „Höchstens 500 Zeichen.“; Leerzeichen am Rand werden entfernt.
- **AC3 – Zurücknehmen:** Given eine gespeicherte Begründung, When „Nicht bewertet“ abgewählt wird, Then ist sie gelöscht (ohne Rückfrage, Annahme), die leeren Qualitätsmerkmale sind wieder „fehlend“; die Begründung ist nur bei offener Prüfung änderbar.
- **AC4 – Menge 0:** Given die Menge wird auf 0 gesetzt, Then gelten alle Qualitätsmerkmale dieses Prüfmerkmals als „begründet unbewertet“ (ohne zusätzliche Eingabe, ohne Warnung), eine Hinweiszeile unter dem Mengenfeld sagt „Menge 0: Die Merkmale gelten als begründet nicht bewertet. Eine Begründung ist nicht nötig.“; die Felder bleiben sichtbar („von 0“), das Kontrollfeld „Nicht bewertet“ wird nicht angeboten; die Primärschaltfläche heißt „Keine Gegenstände, weiter“ und speichert die Menge 0 (Fehler bei x größer 0: US-4.12 AC5).
- **AC5 – Wirkung auf den Sammelklick:** Given eine Begründung existiert, Then wird kein Sammelklick angeboten (Primärschaltfläche „Weiter“), damit nicht gegen die Begründung als erfüllt bewertet wird; wird die Begründung entfernt, kehrt die Beschriftung nach US-4.14 AC1 zurück.
- **AC6 – Zustand ist abgeleitet:** Given Menge, Werte und Begründung, Then liefert die Strukturantwort je notwendiger Bewertung genau einen Zustand: „bewertet“ (x gespeichert), sonst „begründet unbewertet“ (Begründung vorhanden oder Menge 0), sonst „fehlend“; die Menge 0 wird nie zu „bewertet“; ändert sich die Menge von 0 auf 2, wirkt eine vorhandene Begründung wieder.
- **AC7 – Rechte, Mandant, Migration:** Rechte, Eigentum, Mandantenfilter und Kaskade wie US-4.12 AC11 und AC13 (der Wächter aus US-4.10 muss grün bleiben); die Migration legt nur eine neue Tabelle an.

## Prüfung

Kein T3 (gleiche SQL-Art wie US-4.12; der Wächter aus US-4.10 belegt die Kaskade). Gegenprobe (höchstens eine): Menge-0-Regel aus der Zustandsfunktion entfernen → `RatingStateTest.quantityZeroIsReasonedUnrated` rot.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CheckRatingServiceTest.reasonChecksPermissionAndOwnershipBeforeLookup`; `CheckHttpSliceTest.reasonRouteRequiresMembershipOwnershipAndCsrf` (Routenzeile) | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend), T4 | `CaptureScreen.test › Begründung: Doppelaktion, 503, Fokus auf Feld`; Rauchtest „US-4.15 Fehlerpfad: leere Begründung“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers reason and quantity-zero states`; Rauchtest „US-4.15 320 px“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC1, AC2, AC3 | T1, T2, T1 (Frontend), T4 | `CheckRatingServiceTest.storesReasonTrimmedAndRefusesEmptyOrLong`; `CheckHttpSliceTest.reasonRoundTripAndErrorCodes` (reale Fehlerform); `CaptureScreen.test › Reveal folgt dem Kontrollfeld, Pflicht, Abwählen`; Rauchtest „US-4.15 Nicht bewertet mit Begründung“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC4 | T1 (Frontend), T4 | `CaptureScreen.test › Menge 0: Hinweiszeile, Beschriftung, kein Kontrollfeld`; Rauchtest „US-4.15 Menge 0, weiter“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC5 | T1 (Frontend) | `CaptureScreen.test › mit Begründung kein Sammelklick` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC6 | T1 | `RatingStateTest.derivesBewertetReasonedOrMissing`, `.quantityZeroIsReasonedUnrated`, `.reasonWorksAgainAfterQuantityRises` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC7 | T2, T3 | `CheckHttpSliceTest.foreignCheckIsNotFoundOnReasonRoute`; `ClientRepositoryIT.cascadeCoversEveryTableWithClientPath` (US-4.10); `MigrationRulesTest` | ✔ grün (Rauchtest-Belege am Ende der Welle) |

## Annahmen und offene Fragen

- Annahmen: Begründung gilt je Prüfmerkmal (Schnitt, Annahme 5); Abwählen löscht ohne Rückfrage (ein Klick verwirft bis zu 500 Zeichen; falls im Test der Abnahme als zu hart empfunden: Rückfrage nachziehen).
- UX: „Nicht bewertet“ ist ein Zustandsschalter mit Folgefeld (Kontrollfeld mit Beschreibung), kein Select; bei Menge 0 entfällt der Schalter (nur bei eigener unerfüllter Voraussetzung gibt es kein Control), Felder bleiben ohne Deaktivierung sichtbar.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | 2026-12-10 19:25 bis 2026-12-10 20:07 (Zeitstempel, ohne Abzug von Unterbrechungen) |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 0 berichtet |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | Frontend 713, typecheck gruen (Orchestrator) |
