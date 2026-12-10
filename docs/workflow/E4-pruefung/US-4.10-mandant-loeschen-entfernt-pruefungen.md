# US-4.10: Mandant löschen entfernt auch die Prüfungen (Wächter über alle Tabellen mit Mandantenbezug)

> Folgestory zu US-4.6 (Muster „Mandant löschen löscht alles“), schlank. Früh gezogen: ab US-4.9 gibt es Prüfungen, die das Löschen sonst blockieren würden.

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – V-E4-10/V-E4-11: „Mandant löschen“ entfernt alles, auch Prüfungen und Bewertungen; ohne diese Story wäre ein Mandant mit Prüfung nicht löschbar.
- **Abhängigkeiten:** US-4.9, US-4.6; [entscheidungen.md](entscheidungen.md) V-E4-10, V-E4-11; Backlog der Story US-4.6 (Wächter-Test)
- **Größe:** klein (Backend und Frontend in einem Auftrag, kein Review: Musterwiederholung ohne neues Recht; der Orchestrator prüft den Diff)
- **Parallelisierbar mit:** US-4.11 (nur das Frontend dieser Story; Backend nacheinander)

## Story

Als Administrator möchte ich beim Löschen eines Mandanten auch dessen Prüfungen mit allen erfassten Daten entfernen und vorher die Zahl der Prüfungen sehen, damit nach Vertragsende nichts zurückbleibt.

## Scope

- IN: Kaskade von „Mandant löschen“ um Prüfungen erweitert (heute: Prüfungstabelle aus US-4.9; später kommen Mengen, Bewertungen und Begründungen hinzu und müssen ebenfalls in der Kaskade stehen, siehe AC3); Zahl der Prüfungen im Dialog; Wächter-Test über alle Tabellen mit Fremdschlüsselpfad zum Mandanten.
- OUT: Löschen einzelner Prüfungen (US-4.19); Zähler für Bewertungen (Annahme: die Zahl der Prüfungen genügt, siehe unten).

## Gilt

`S-AUTH` (nur Administrator, unverändert), `S-CSRF`, `S-LOESCHEN-DIALOG`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y` (jeweils unverändert aus US-4.6; Dialogmechanik bleibt).

## Eigene Akzeptanzkriterien

- **AC1 – Prüfungen werden mitgelöscht:** Given ein Mandant „Klinik Nord“ mit freigegebenem Prüfprofil und 3 Prüfungen (1 abgeschlossen), When der Administrator das Löschen bestätigt, Then sind Mandant und alle seine Prüfungen weg (eine Transaktion, Rollback bei Fehler, wie US-4.6 AC3/AC4), Prüfungen anderer Mandanten bleiben unverändert; jede neue Löschanweisung ist einzeln aufrufbar und mit fremdem Mandanten wirkungslos.
- **AC2 – Dialog nennt die Zahl:** Given derselbe Mandant, When „Mandant löschen“ betätigt wird, Then nennt der Dialog zusätzlich „3 Prüfungen“ (mit Bezugswort, Einzahl „1 Prüfung“, bei 0 entfällt die Zeile) in der Zahlenliste aus US-4.6; die Zahl stammt aus dem Lesevorgang am Mandanten (keine Ids).
- **AC3 – Wächter:** Given das Datenbankschema, When der Wächter-Test läuft, Then findet er **jede** Tabelle mit Fremdschlüsselpfad zum Mandanten und vergleicht sie mit der Kaskadenliste; eine Tabelle ohne Eintrag macht den Test rot (Meldung nennt die Tabelle). Folge: Jede spätere Migration mit Mandantenbezug (US-4.12, US-4.15) muss die Kaskade erweitern, sonst ist der Test rot.
- **AC4 – Frühere Blockaden bleiben weg:** Given ein Mandant mit Prüfungen, Then antwortet das Löschen weder 409 noch 500 (Regression gegen „Fremdschlüssel verletzt“).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2 | `ClientHttpSliceTest.deleteRequiresAdministratorBeforeAnyEffects` (bestehend, unverändert grün) | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-LOESCHEN-DIALOG, S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-I18N, S-A11Y | T1 (Frontend) | bestehende Tests des Mandanten-Löschdialogs (angepasst); `i18n.test` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC1 | T1, T2, T3 | `ClientDeletionServiceTest.deletesChecksWithClient`; `ClientHttpSliceTest.administratorDeletesClientWithChecks`; `ClientRepositoryIT.clientDeletionRemovesEverythingAndRollsBack` (bestehende Methode um die Prüfungstabelle erweitert; **keine neue Klasse**) | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC2 | T2, T1 (Frontend), T4 | `ClientHttpSliceTest.contentCountsContainChecks`; Löschdialog `› nennt Prüfungen, Einzahl, null`; Rauchtest „US-4.10 Mandant mit Prüfung löschen“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC3 | T3 | `ClientRepositoryIT.cascadeCoversEveryTableWithClientPath` (eine neue Methode: `information_schema`, Wächter aus dem Backlog von US-4.6) | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC4 | T4 | Rauchtest „US-4.10 Mandant mit Prüfung löschen“ (204, Liste ohne Mandant) | ✔ grün (Rauchtest-Belege am Ende der Welle) |

## Annahmen und offene Fragen

- Annahme: Der Dialog nennt nur „Prüfungen“, nicht Bewertungen (V-E4-10 verlangt „Zähler“; Bewertungen sind Teil der Prüfung).
- Gegenprobe (höchstens eine, Einzeltest in Kopie): Prüfungstabelle aus der Kaskadenliste entfernen; der Wächter muss mit Tabellennamen rot werden.
- Rauchtest: bestehender Abschnitt „US-4.6 Mandant löschen mit Zahlen“ bleibt; neuer Abschnitt legt eigenen Mandanten mit Prüfung an (Fixture aus US-4.9) und löscht ihn.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | 2026-12-10 16:01 bis 2026-12-10 16:13 (Zeitstempel, ohne Abzug von Unterbrechungen) |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 0 berichtet |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | Suite 444, IT 10 (Orchestrator-Lauf im Endstand), Startup 4/4 (Orchestrator), Frontend 689, Server-Laeufe 2; Gegenproben 2 (Kaskadeneintrag entfernt, Hilfstabelle it_ref_probe), beide rot an erwarteter Assertion |

## Backlog

- lockClientChecks (Sperre der Pruefungen beim Mandant-Loeschen) nicht gebaut: gehoert zu US-4.12/4.17 (erste Schreibvorgaenge nach dem Anlegen).
