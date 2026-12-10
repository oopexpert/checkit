# US-4.6: Mandant löschen löscht alles (Administrator)

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Vorarbeit für Teil 2
- **Priorität:** Must – V-E4-10/V-E4-11: Das Ende eines Vertrags entfernt den Mandanten mit allen Daten; ohne diese Story wäre ein Mandant mit freigegebenem Prüfprofil nie löschbar.
- **Abhängigkeiten:** US-4.5, US-2.29, US-4.3; [entscheidungen.md](entscheidungen.md) V-E4-10, V-E4-11
- **Größe:** groß (Backend, Frontend, Rauchtest getrennt; Review: größte zerstörerische Aktion, Nebenläufigkeit und Mandantenfilter je Anweisung)
- **Parallelisierbar mit:** keine

## Story

Als Administrator möchte ich einen Mandanten mit allen seinen Daten in einem Zug löschen, nachdem ich die Zahlen gesehen und bestätigt habe, damit das Ende eines Vertrags sauber umgesetzt ist.

## Scope

- IN: Mandant löschen entfernt Prüfprofile mit Qualitätsmerkmaltypen, Qualitätsmerkmalen und Versionen, Kategorien, Prüfmerkmaltypen, Zuordnungen mit Gewichtung, Prüfobjekte, Prüfmerkmale, Schema-Stände und die Zuordnungen von Managern und Prüfern (wie bisher), in einer Transaktion; der Dialog nennt vorher die Zahlen; die Blockade `CLIENT_NOT_EMPTY` entfällt.
- OUT: Prüfungen und Bewertungen (gibt es erst in Teil 2; die Kaskade wird dort erweitert); Wiederherstellen eines gelöschten Mandanten (nicht vorgesehen).

## Gilt

`S-AUTH` (nur Administrator), `S-CSRF`, `S-LOESCHEN-DIALOG`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-FOKUS-SEITENWECHSEL`, `S-I18N`, `S-A11Y`, `S-NICHT-MEHR-VORHANDEN`.

## Eigene Akzeptanzkriterien

- **AC1 – Dialog nennt die Zahlen:** Given ein Mandant „Klinik Nord“ mit 2 Prüfprofilen (davon 1 freigegeben), 5 Kategorien, 8 Prüfmerkmaltypen, 40 Prüfobjekten, When der Administrator „Mandant löschen“ betätigt, Then fragt ein modaler Dialog „Mandant ‚Klinik Nord‘ mit allen Daten löschen?“ und nennt, was endgültig entfernt wird (Zahlen mit Bezugswort und Einzahl/Mehrzahl: Prüfprofile, davon freigegebene, Kategorien, Prüfmerkmaltypen, Prüfobjekte) und dass es sich nicht rückgängig machen lässt; Fokus zuerst auf „Abbrechen“, Escape bricht ab; für einen leeren Mandanten entfällt die Zahlenliste.
- **AC2 – Löschen alles:** Given die Bestätigung, When bestätigt wird, Then genau eine Anfrage (204), Rückkehr zur Mandantenliste (Fokus `h1`), der Mandant und alle seine Daten sind weg (Versionen, Schema-Stände, Prüfprofile, Schema, Zuordnungen der Manager und Prüfer), Daten anderer Mandanten unverändert, der Name ist wieder vergebbar.
- **AC3 – Atomar:** Given ein Teil der Löschung scheitert, Then bleibt alles unverändert (Rollback) und die Wiederholung gelingt; jede Löschanweisung ist einzeln aufrufbar und mit einem fremden Mandanten bei aktueller Kennung wirkungslos.
- **AC4 – Wettlauf:** Given während des Löschens legt ein Manager Daten an oder gibt frei, Then gibt es kein halbes Ergebnis: entweder ist der Mandant mit allem weg, oder der Vorgang des Managers ist festgehalten und wird mitgelöscht; es bleibt nie ein Rest ohne Mandant (Sperre der Mandantenzeile als erste Anweisung). **Präzisierung nach Review:** Die Sperre serialisiert nur direkte Kinder des Prüfschemas; trifft ein Manager-Commit tiefere Zeilen zwischen zwei Löschanweisungen, endet das Löschen fail-closed mit Rollback und 500, die Wiederholung gelingt.
- **AC5 – Rechte:** Manager und Prüfer erhalten 403, Fremde 404 wie US-2.29; es gibt keine Blockade mehr, also keinen Zähler im Fehlerfall.
- **AC6 – Zahlen für den Dialog:** Der Dialog bekommt die Zahlen aus einem Lesevorgang am Mandanten (keine Ids in der Antwort); eine Abweichung zwischen Anzeige und Löschzeitpunkt ist unkritisch (gelöscht wird der aktuelle Bestand).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF, AC5 | T2 | `ClientHttpSliceTest.deleteRequiresAdministratorBeforeAnyEffects` (angepasst) | ✔ grün (Rauchtest: Teillauf US-4.6 5/5; Volllauf am Ende der Welle) |
| AC1, S-LOESCHEN-DIALOG | T1 (Frontend), T4 | Löschdialog des Mandanten `› nennt die Zahlen, Einzahl, leer`; Rauchtest „US-4.6 Mandant löschen mit Zahlen“ | ✔ grün (Rauchtest: Teillauf US-4.6 5/5; Volllauf am Ende der Welle) |
| AC2 | T1, T2, T4 | `ClientDeletionServiceTest.deletesEverythingExactlyOnce`; `ClientHttpSliceTest.administratorDeletesNonEmptyClient`; Rauchtest | ✔ grün (Rauchtest: Teillauf US-4.6 5/5; Volllauf am Ende der Welle) |
| AC3, AC4 | T3 | `ClientRepositoryIT.clientDeletionRemovesEverythingAndRollsBack` (je Anweisung fremder Mandant wirkungslos, Rollback über echten Fehler) und `ClientRepositoryIT.clientDeletionWaitsForConcurrentWrites` (zwei Methoden in der bestehenden Klasse; die bisherigen Methoden zur Blockade `CLIENT_NOT_EMPTY` entfallen) | ✔ grün (Rauchtest: Teillauf US-4.6 5/5; Volllauf am Ende der Welle) |
| AC6 | T2 | `ClientHttpSliceTest.contentCountsOfClient` (exakte Schlüssel, keine Ids) | ✔ grün (Rauchtest: Teillauf US-4.6 5/5; Volllauf am Ende der Welle) |

## Annahmen und offene Fragen

- Gegenproben (höchstens zwei): Mandantenfilter in einer Löschanweisung entfernen; Sperre der Mandantenzeile entfernen (AC4).
- Rauchtest: bestehende Schritte „Mandant löschen blockiert“ und „Aufräumen und Mandant löschen“ (E2/E3) und die Abschnitte US-4.3/US-4.4 werden auf das neue Verhalten umgebaut (Blockade entfällt); README-Demos E2/E3/E4 passend anpassen.
- Review Pflicht (eine Runde).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus V-E4-10, V-E4-11 |
| In Progress (**Beginn**) | 2026-12-10 10:58 | |
| Done (**Commit**) | 2026-12-10 12:27 | Review: kein kritisch/hoch; Nachbesserung (Kompensationstests, toter Code, Javadoc, SQLSTATE); Volllauf der Welle US-4.5 bis 4.7 folgt |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | ca. 1 h 15 (10:58 bis 2026-12-10 12:27) inkl. Review, Smoke-Umbau |
| Zeilen der Story-Datei | |
| Eigene AC | 6 |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben | 6 (Backend, Frontend, Review, Smoke, Nachbesserung, Orchestrator-Nachpruefung) |
| Im Browser gefundene Mängel | 0 berichtet |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (auch 0) | 0 berichtet |
| Zeit je Phase | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle) | Backend IT 16/16, Suite 427, Server-Läufe 2+1 (Nachbesserung); Frontend 664; Gegenproben 3 (Filter, Sperre rot an Wartebehauptung, Kompensation rot an `ensureAuthorities`); Rauchtest 6 gruene Teillaeufe, Volllauf offen |

## Backlog aus dem Review

- Wettlauf tiefere Kinder: einmal wiederholen bei 23001/23503 oder LOCK TABLE (nur Praezisierung AC4 umgesetzt).
- information_schema-Waechter in der IT: alle Tabellen mit FK-Pfad zu client gegen die Kaskadenliste pruefen (neue Tabellen in Teil 2: Pruefungen!).
- IT-Methode zum Rollback sehr lang (ca. 60 Assertions).
