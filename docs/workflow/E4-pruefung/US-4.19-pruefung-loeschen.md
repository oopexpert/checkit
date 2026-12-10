# US-4.19: Prüfung löschen (Prüfer eigene offene, Manager jede) mit Rückfrage und Zahl

> Folgestory zu US-4.17 (Muster Löschdialog aus US-1.6/US-4.6), schlank. Entscheidungen F-E4-4, F-E4-6.

- **Status:** Ready
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – versehentlich angelegte oder abgebrochene Prüfungen müssen selbst aufräumbar sein (leere Prüfungen entstehen sofort beim Beginnen, F-E4-12).
- **Abhängigkeiten:** US-4.17 (Zustände), US-4.12 (Kaskade der Kinder), US-4.10 (Wächter)
- **Größe:** mittel (Backend: Löschen mit Kaskade und Zahl; Frontend: Dialog und Rückmeldung; Rauchtest-Abschnitt im Frontend-Auftrag; kein Review: Eigentums- und Mandantenregeln wie US-4.9, keine neue Rechteart)
- **Parallelisierbar mit:** US-4.18 (nur Frontend; Backend nacheinander)

## Story

Als Prüfer möchte ich meine eigenen offenen Prüfungen löschen, und als Manager jede Prüfung des Mandanten, nachdem ich die Zahl der erfassten Bewertungen gesehen und bestätigt habe, damit Fehlanlagen und Abgebrochenes verschwinden, ohne dass versehentlich Arbeit verloren geht.

## Scope

- IN: Aktion „Prüfung löschen“ in der Übersicht (nicht in der Liste); Dialog mit Zahl der erfassten Bewertungen; Löschen der Prüfung mit allen Mengen, Bewertungen und Begründungen in einer Transaktion; Rückkehr zur Liste mit Hinweiszeile.
- OUT: Löschen durch den Administrator außerhalb des Mandanten-Löschens (US-4.10); Papierkorb oder Wiederherstellen (nicht vorgesehen).

## Gilt

`S-AUTH` (siehe AC2 bis AC4), `S-CSRF`, `S-LOESCHEN-DIALOG` (Fokus zuerst auf „Abbrechen“, Escape, Fokusrückgabe), `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-FOKUS-SEITENWECHSEL`, `S-I18N`, `S-A11Y`, `S-NICHT-MEHR-VORHANDEN`. Nicht anwendbar: `S-LOESCHEN-REFERENZ` (Prüfungen sind nirgends referenziert, keine Blockade).

## Eigene Akzeptanzkriterien

- **AC1 – Dialog nennt Gegenstand, Zahl und Folge:** Given die Übersicht einer Prüfung „Standard“ vom 10.12.2026 mit 12 erfassten Bewertungen, When „Prüfung löschen“ betätigt wird, Then fragt ein modaler Dialog „Prüfung löschen?“ mit „Die Prüfung ‚Standard‘ vom 10.12.2026 mit 12 erfassten Bewertungen wird endgültig gelöscht.“ (Einzahl „1 erfassten Bewertung“; ohne Bewertungen „ohne erfasste Bewertungen“; Zahl = gespeicherte Bewertungen), Aktionen „Prüfung löschen“ und „Abbrechen“; Fokus zuerst auf „Abbrechen“, Escape bricht ab, der Fokus kehrt zum Auslöser zurück, nichts wurde verändert.
- **AC2 – Prüfer: eigene offene:** Given Prüfer Anna und ihre offene Prüfung, When sie bestätigt, Then genau eine Anfrage (204), die Prüfung samt Mengen, Bewertungen und Begründungen ist weg (eine Transaktion, Rollback bei Fehler), andere Prüfungen und Version/Prüfprofil bleiben unverändert. Given Anna und ihre **abgeschlossene** Prüfung, Then zeigt die Übersicht keine Aktion „Prüfung löschen“, und die Schnittstelle antwortet 403 `FORBIDDEN` ohne Wirkung (Prüfer löscht abgeschlossene nie, auch nicht eigene, F-E4-6). Given die Prüfung gehört Ben, Then 404 `CHECK_NOT_FOUND` (Eigentum vor Zustand).
- **AC3 – Manager: jede:** Given der Manager, Then kann er jede offene und jede abgeschlossene Prüfung des Mandanten löschen (gleicher Dialog, Zahl der Bewertungen); der Umweg „wieder öffnen, dann löschen“ bleibt zusätzlich möglich.
- **AC4 – Mandantengrenze:** Given eine Prüfung eines anderen Mandanten, Then 404 `CHECK_NOT_FOUND`/`CLIENT_NOT_FOUND` ohne Wirkung; jede Löschanweisung ist einzeln aufrufbar und mit fremdem Mandanten bei aktueller Kennung wirkungslos.
- **AC5 – Rückkehr und Rückmeldung:** Given erfolgreich gelöscht, Then öffnet die Liste (Fokus auf die Hauptüberschrift), und über der Liste steht „Prüfung vom 10.12.2026 gelöscht“ (`role=status`, bleibt bis zur nächsten Aktion; Ausnahme von „keine Erfolgsmeldung“, weil die Folgeansicht das Ergebnis nicht zeigt).
- **AC6 – Schon gelöscht oder gleichzeitig verändert:** Given die Prüfung wurde in einem anderen Fenster gelöscht, When bestätigt wird, Then 404 `CHECK_NOT_FOUND`, der Dialog bleibt mit „Diese Prüfung existiert nicht mehr.“ offen und der Link führt zur Liste; Given ein Schreibvorgang trifft die gelöschte Prüfung, Then 404 ohne Wirkung (US-4.12 AC11), die Oberfläche meldet es als „existiert nicht mehr“.
- **AC7 – Fehlerfall:** Given ein 500/503, Then bleibt alles unverändert, der Dialog offen mit der allgemeinen Meldung nahe der Aktion, Wiederholung möglich (S-FEHLER-SERVER, S-FOKUS-FEHLER).

## Prüfung

**T3: eine neue Methode `checkDeletionRemovesChildrenAndIsClientScoped` in der bestehenden Klasse `CheckRepositoryIT`** (Integrationsrisiko: Kaskade über Kindtabellen in einer Transaktion, Mandantenfilter je Anweisung; Vollständigkeit der Tabellenliste belegt der Wächter aus US-4.10). Gegenproben (höchstens zwei): (a) Regel „Prüfer löscht nur offene eigene“ entfernen → `CheckServiceTest.inspectorCannotDeleteCompletedCheck` rot; (b) Mandantenfilter einer Löschanweisung entfernen → IT-Methode rot.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CheckServiceTest.deleteChecksPermissionAndOwnershipBeforeLookup`; `CheckHttpSliceTest.deleteRequiresMembershipOwnershipAndCsrf` (Administrator 403, fremde Prüfung 404, Prüfer abgeschlossen 403; Routenzeile) | ✖ offen |
| S-LOESCHEN-DIALOG, S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend), T4 | `DeleteEntityAction.test › Prüfungsdialog: Zahl, Einzahl, ohne, Fokus auf Abbrechen, Escape, Fokusrückgabe, Doppelklick, 503` (wiederverwendete Komponente); Rauchtest „US-4.19 Prüfung löschen“ (genau ein `DELETE`) | ✖ offen |
| S-FOKUS-SEITENWECHSEL, S-NICHT-MEHR-VORHANDEN | T1 (Frontend), T4 | `CheckOverviewPage.test › Fokus auf Liste, 404 hält Dialog offen`; Rauchtest „US-4.19 zweites Fenster: schon gelöscht“ | ✖ offen |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers check delete dialog`; Rauchtest „US-4.19 320 px“ | ✖ offen |
| AC1, AC5 | T1 (Frontend), T4 | `CheckOverviewPage.test › Dialogtext, Hinweiszeile nach Löschen`; Rauchtest „US-4.19 Prüfung löschen“ | ✖ offen |
| AC2, AC3 | T1, T2, T1 (Frontend) | `CheckServiceTest.inspectorDeletesOwnOpenCheckOnly`, `.inspectorCannotDeleteCompletedCheck`, `.managerDeletesAnyCheck`; `CheckHttpSliceTest.deleteRoundTrip`; `CheckOverviewPage.test › Aktion nach Rolle und Zustand` | ✖ offen |
| AC4 | T3 | `CheckRepositoryIT.checkDeletionRemovesChildrenAndIsClientScoped` | ✖ offen |
| AC6, AC7 | T1, T2, T1 (Frontend) | `CheckServiceTest.deleteOfMissingCheckIsNotFound`; `CheckHttpSliceTest.deleteOfMissingReturns404`; `CheckOverviewPage.test › 404/503 im Dialog` | ✖ offen |

## Annahmen und offene Fragen

- Annahme: 403 `FORBIDDEN` als Code für „Prüfer löscht abgeschlossene“ (Fachregel statt Recht); `@architect` kann einen eigenen Konflikt-Code festlegen, Frontend folgt exakt.
- Hinweiszeile nach dem Löschen: einzige Erfolgsmeldung der Prüfungsstories (Schnitt, Annahme 10).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | |
