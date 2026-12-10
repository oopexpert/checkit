# US-4.12: Menge und Bewertung „x von y“ speichern (Backend: Regeln, Grenzen, Zurücknehmen)

> Reine Backend-Story (Enabler): Ergebnis per HTTP nachweisbar (Slice-Tests, Anfrage mit Browser-Sitzung), im Browser sichtbar erst mit US-4.13. Erste Story mit schreibenden Bewertungen: Sie legt den Fehlerfall „abgeschlossene Prüfung“ und die Wertregeln fest, auf die Folgestories verweisen.

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – Kern der Erfassung: Menge (y) einmal je Prüfobjekt und Prüfmerkmal, Bewertung (x) je notwendiger Bewertung (F-E4-5, F-E4-7, Vorgaben E4 der Roadmap).
- **Abhängigkeiten:** US-4.11, US-4.10 (Wächter-Test muss die neuen Tabellen kennen)
- **Größe:** groß (B1 Migration, Persistenz, Regeln; B2 Dienst und HTTP; kein Frontend; Review Pflicht: Nebenläufigkeit, Migration)
- **Parallelisierbar mit:** Frontend-Arbeit an US-4.13 erst, wenn der Vertrag per Slice-Test steht (AGENTS.md Orchestrierung 6)

## Story

Als Prüfer möchte ich die Menge eines Prüfmerkmals einmal eintragen und je Qualitätsmerkmal angeben, wie viele davon erfüllt sind (z. B. „2 von 3“), und eine Eingabe durch Leeren zurücknehmen können, damit die Prüfung das tatsächlich Vorgefundene abbildet.

## Scope

- IN: Menge je (Prüfung, Prüfobjekt, Prüfmerkmaltyp) setzen und ändern; erfüllt (x) je notwendiger Bewertung (Prüfobjekt, Prüfmerkmaltyp, Qualitätsmerkmaltyp) setzen, ändern und durch Leeren zurücknehmen; alle Wertregeln; Lesen der gespeicherten Mengen und Werte in der Strukturantwort aus US-4.11; Migration (Mengen, Bewertungen); Erweiterung der Mandanten-Kaskade um die neuen Tabellen; Sperre gegen gleichzeitige Änderung von Menge und Werten derselben Prüfung.
- OUT: Oberfläche (US-4.13); Sammelklick (US-4.14); Begründung (US-4.15); Zählung und Fortschritt (US-4.16); Abschließen (US-4.17, hier nur die Ablehnung bei bereits abgeschlossener Prüfung).

## Gilt

`S-AUTH` (Recht „Prüfungen durchführen“ plus Eigentum, US-4.9 AC9; Administrator 403), `S-CSRF` (jede Änderung), `S-FEHLER-SERVER`, `S-NICHT-MEHR-VORHANDEN` (`CHECK_NOT_FOUND`, `CHECK_ITEM_NOT_FOUND`), `S-SITZUNGSABLAUF`. Nicht anwendbar (kein Frontend): `S-I18N`, `S-A11Y`, `S-DOPPELKLICK`, `S-FOKUS-*`.

## Eigene Akzeptanzkriterien

- **AC1 – Menge setzen:** Given eine offene Prüfung, When die Menge von „Mülleimer“ in „WC 1“ auf 3 gesetzt wird, Then ist sie gespeichert (einmal je Prüfobjekt und Prüfmerkmaltyp, gilt für alle Qualitätsmerkmale dieses Prüfmerkmals), die Antwort zeigt sie, und die Standardmenge des Prüfmerkmals bleibt unverändert (die Änderung gilt nur für diese Prüfung). Erlaubt sind Dezimalwerte von 0 bis 1.000.000 mit höchstens 6 Nachkommastellen; sonst 422 `VALIDATION_FAILED` mit Feld `quantity` und `QUANTITY_NEGATIVE`, `VALUE_NOT_A_NUMBER` oder `TOO_MANY_DECIMALS`.
- **AC2 – x setzen:** Given Menge 3, When „bestückt“ auf 2 gesetzt wird, Then ist „2 von 3“ gespeichert; 0 ist ein gültiger Wert („0 von 3“, es wurde geschaut, nichts war bestückt) und etwas anderes als leer; Dezimalwerte wie 1,5 gelten; wiederholtes Senden desselben Werts ändert nichts (idempotent, kein Fehler).
- **AC3 – Wertebereich:** Given Menge 3, When x über 3 oder unter 0 oder keine Zahl gesetzt wird, Then 422 mit Feld `value` und `VALUE_ABOVE_QUANTITY` (Parameter: Menge 3, für die Oberfläche „Höchstens 3 möglich, die Menge ist 3.“), `VALUE_NEGATIVE`, `VALUE_NOT_A_NUMBER` bzw. `TOO_MANY_DECIMALS`; der gespeicherte Wert bleibt unverändert.
- **AC4 – Menge zuerst:** Given für das Prüfmerkmal ist noch keine Menge gespeichert, When x gesetzt wird, Then 422 `QUANTITY_REQUIRED` (Feld `quantity`); es entsteht nichts. (Die Oberfläche sendet die vorbelegte Standardmenge vor dem ersten x mit.)
- **AC5 – Menge nachträglich kleiner:** Given gespeicherte x (z. B. „bestückt“ 3 von 3), When die Menge auf 2 gesenkt wird, Then 422 `QUANTITY_BELOW_VALUES` (Feld `quantity`, Parameter: kleinste zulässige Menge 3 und der betroffene Qualitätsmerkmaltyp „bestückt“); die Menge und alle x bleiben unverändert (keine stille Korrektur, F-E4-7). Given die x sind zuvor korrigiert, Then gelingt das Senken.
- **AC6 – Menge 0:** Given Menge 3 und x gleich 0 bei einem Qualitätsmerkmal, When die Menge auf 0 gesetzt wird, Then gelingt es, und das x gleich 0 erzeugt keinen Eintrag mehr („0 von 0 erzeugt keinen Eintrag“); Given ein x größer 0 existiert, Then gilt AC5. Given Menge 0, When x gleich 0 gesetzt wird, Then wird die Eingabe nicht abgelehnt, es entsteht aber kein Eintrag; x größer 0 → `VALUE_ABOVE_QUANTITY` (Menge 0).
- **AC7 – Zurücknehmen:** Given „bestückt“ hat „2 von 3“, When der Wert mit leerer Eingabe gesendet wird, Then ist er nicht mehr gespeichert (Zustand „nicht bewertet“), ohne Rückfrage; die Menge bleibt stehen (sie ist der Zählwert der Prüfung, kein Teil der Bewertung); wiederholtes Leeren ist kein Fehler.
- **AC8 – Nur notwendige Bewertungen:** Given ein Prüfobjekt, Prüfmerkmaltyp oder Qualitätsmerkmaltyp, der in der Version der Prüfung nicht notwendig ist (auch aus dem Entwurf oder einem anderen Mandanten), When dazu Menge oder Wert gesendet wird, Then 404 `CHECK_ITEM_NOT_FOUND`, es entsteht nichts; der Prüfer ergänzt keine Prüfmerkmale (Altlast L9).
- **AC9 – Abgeschlossene Prüfung:** Given eine abgeschlossene Prüfung, When Menge oder Wert gesendet wird (veraltete Seite, zweites Fenster), Then 409 `CHECK_COMPLETED` ohne Wirkung (Kandidat für die Kennung `S-PRUEFUNG-ABGESCHLOSSEN`); gleichzeitiges Abschließen und Schreiben ergibt genau eines von beidem (siehe US-4.17 AC4).
- **AC10 – Menge gegen x gleichzeitig:** Given zwei Anfragen laufen gleichzeitig (Menge wird auf 2 gesenkt, während x auf 3 gesetzt wird), Then bleibt der Bestand in sich stimmig (nie x größer als Menge); eine der Anfragen wird abgelehnt (AC3 bzw. AC5), die andere gilt; keine Anfrage endet mit 500.
- **AC11 – Rechte und Eigentum:** Given Prüfer Ben und die Prüfung von Anna, Then 404 `CHECK_NOT_FOUND` bei jeder Lese- und Schreibanfrage (vor Objektsuche); der Manager darf jede offene Prüfung seines Mandanten bearbeiten; jede Lese- und Schreibanweisung ist mit fremdem Mandanten bei aktueller Kennung wirkungslos.
- **AC12 – Lesen:** Given gespeicherte Mengen und Werte, When die Struktur der Prüfung gelesen wird, Then enthält sie je Prüfmerkmal die Menge (oder leer) und je Qualitätsmerkmal den Wert (oder leer); nur Fachwerte, Dezimalwerte als Zahl mit Punkt, keine Ids als anzeigbare Werte; Frontend-Codes exakt wie Backend.
- **AC13 – Kaskade und Migration:** Given die neuen Tabellen, Then ist die Mandanten-Kaskade um sie erweitert (der Wächter aus US-4.10 ist grün), und die Migration legt nur neue Tabellen an (eindeutig je Prüfung, Prüfobjekt, Prüfmerkmaltyp bzw. zusätzlich Qualitätsmerkmaltyp), vorhandene Daten bleiben.

## Prüfung

**T3: genau eine neue Klasse `CheckRatingRepositoryIT` mit höchstens drei Methoden unter 15 s** (Integrationsrisiko: Upsert mit Eindeutigkeit, Dezimalgenauigkeit der Spalte, Sperre gegen gleichzeitiges Schreiben, Mandantenfilter je Anweisung). Alles andere (Regeln, Statuscodes, Rechte, Eigentum) T1/T2. Gegenproben (höchstens zwei, an erwarteter Assertion rot, Meldung lesen): (a) Sperre/Serialisierung von Menge und Wert entfernen → `concurrentQuantityAndValueKeepInvariant` rot an „nie x größer Menge“; (b) Prüfung „Menge nicht unter vorhandene x“ entfernen → `CheckRatingServiceTest.refusesQuantityBelowExistingValues` rot. Startup-Tests: nur wenn der Diff Verdrahtung ändert (neue verwaltete Klassen: ja, einmal).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CheckRatingServiceTest.checksPermissionAndOwnershipBeforeLookup`; `CheckHttpSliceTest.writeRoutesRequireMembershipOwnershipAndCsrf` (401, 403 Administrator, 404 Fremder/fremde Prüfung, CSRF fehlt: keine Wirkung); Routenzeilen `RouteInventoryTest` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-FEHLER-SERVER, S-SITZUNGSABLAUF | T2 | `ExceptionMapperTest` (bestehend); zentral | n. p. (zentral) |
| S-NICHT-MEHR-VORHANDEN | T2 | `CheckHttpSliceTest.unknownCheckAndItemReturn404` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC1, AC2, AC7 | T1, T2 | `CheckRatingServiceTest.setsQuantityAndValueAndClearsValueKeepingQuantity`; `CheckHttpSliceTest.putQuantityAndValueRoundTripWithDecimals` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC3, AC4 | T1, T2 | `CheckRatingServiceTest.rejectsValueAboveBelowAndNotNumeric`, `.requiresQuantityBeforeValue`; `CheckHttpSliceTest.validationErrorsCarryFieldCodesAndParams` (reale Fehlerform, Parameter Menge) | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC5, AC6 | T1 | `CheckRatingServiceTest.refusesQuantityBelowExistingValues`, `.quantityZeroDropsZeroValuesButRefusesPositive` (Rekorder: nichts geschrieben bei Ablehnung) | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC8 | T1, T2 | `CheckRatingServiceTest.refusesItemsOutsideReleaseStructure`; `CheckHttpSliceTest.itemOfDraftOrOtherClientIsNotFound` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC9 | T1, T2 | `CheckRatingServiceTest.refusesWritesOnCompletedCheck`; `CheckHttpSliceTest.completedCheckReturns409CheckCompleted` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC10 | T3 | `CheckRatingRepositoryIT.concurrentQuantityAndValueKeepInvariant` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC11 | T2, T3 | `CheckHttpSliceTest.foreignCheckIsNotFoundOnAllRatingRoutes`; `CheckRatingRepositoryIT.statementsAreClientScopedAndUpsertIsUnique` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC12 | T2, T1 (Frontend, Vertrag) | `CheckHttpSliceTest.structureContainsQuantitiesAndValuesOnly`; `checks.test.ts › Struktur mit Werten, reale Fehlerform` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC13 | T1, T3 | `MigrationRulesTest`; `ClientRepositoryIT.cascadeCoversEveryTableWithClientPath` (US-4.10, grün); `FlywayMigrationsIT` (einmal gezielt) | ✔ grün (Rauchtest-Belege am Ende der Welle) |

## Annahmen und offene Fragen

- Neuer Fehlercode `CHECK_ITEM_NOT_FOUND` (404) für Prüfobjekt/Prüfmerkmaltyp/Qualitätsmerkmaltyp außerhalb der Version; Name zur Bestätigung durch `@architect`.
- Frage `@architect`: Menge und x einzeln oder als ein Vorgang je Prüfmerkmal speichern (für US-4.14 wird ein atomarer Sammelvorgang gebraucht); Verträge so schneiden, dass beides trägt. Schreibvorgänge sind „setze auf Wert“ (idempotent), damit US-4.20 sie unverändert wiederholen kann.
- Annahme: Hat die Prüfung für ein Prüfmerkmal keine gespeicherte Menge, zeigt die Strukturantwort `quantity` leer und die Standardmenge getrennt davon (die Vorbelegung ist Sache der Oberfläche, US-4.13).
- Review Pflicht (eine Runde): Sperre/Serialisierung, Migration, Mandantenfilter; Review meldet jede Trivial-IT.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | 2026-12-10 18:15 bis 2026-12-10 19:20 (Zeitstempel, ohne Abzug von Unterbrechungen) |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 0 berichtet |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | Suite 461, IT 6 (+14 B1), Startup 4/4 einmal, Server-Laeufe ueber Vorgabe (3 in B2); Gegenproben 6 (Sperre, Mandanten-/Eigentumsfilter, Recht vor Suche, Leeren, Atomaritaet) alle rot an erwarteter Assertion; wiederkehrender Socket-Abbruch in Server-Tests (RouteProtectionTest/ClientHttpSliceTest), im Wiederholungslauf gruen: Flake |

## Backlog

- Performance get()/item(): Struktur je Pruefmerkmal neu geladen (vor grossen Pruefungen buendeln).`r`n- toter Parameter lock in visibleCheck, doppelte Zahlkonvertierung, persistItem mit Owner null (Test belegt Hilfsaufruf).`r`n- Flake Socket-Abbruch in Server-Tests beheben (Ursache klaeren statt wiederholen).
