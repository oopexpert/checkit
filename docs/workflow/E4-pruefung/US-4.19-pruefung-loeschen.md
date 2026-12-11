# US-4.19: Prüfung löschen (Prüfer eigene offene, Manager jede) mit Rückfrage und Zahl

> Folgestory zu US-4.17 (Muster Löschdialog aus US-1.6/US-4.6), schlank. Entscheidungen F-E4-4, F-E4-6.

- **Status:** Done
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

**T3: eine neue Methode `checkDeletionRemovesChildrenAndIsClientScoped` in der bestehenden Klasse `CheckRepositoryIT`** (Integrationsrisiko: Kaskade über Kindtabellen in einer Transaktion, Mandantenfilter je Anweisung; Vollständigkeit der Tabellenliste belegt der Wächter aus US-4.10). Gegenproben (beide belegt, an erwarteter Assertion rot, Original per Hash wiederhergestellt): (a) Regel „Prüfer löscht nur offene eigene“ entfernen → `CheckLifecycleServiceTest.inspectorCannotDeleteCompletedCheck` rot („Expected AccessDeniedException to be thrown, but nothing was thrown“); (b) Mandantenfilter einer Löschanweisung entfernen → `CheckRepositoryIT.checkDeletionRemovesChildrenAndIsClientScoped` rot („expected: <0> but was: <1>“).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T1, T2 | `CheckLifecycleServiceTest.deleteChecksPermissionAndOwnershipBeforeLookup`; `CheckHttpSliceTest.deleteRequiresMembershipOwnershipAndStateAndReturnsNoContent` (Administrator 403, fremde Prüfung 404, Prüfer abgeschlossen 403; Routenzeile) | ✔ grün |
| S-LOESCHEN-DIALOG, S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend), T4 | `CheckOverview.test › Prüfungsdialog: Zahl, Einzahl, ohne Bewertungen, Fokus auf Abbrechen, Escape und Fokusrückgabe`, `› Doppelklick sendet beim Löschen genau eine Anfrage`, `› 404 hält Dialog offen mit Listenlink; 503 bleibt wiederholbar und fokussiert Aktion` (wiederverwendete Komponente `DeleteEntityAction`); Rauchtest „US-4.19 Prüfer löscht eigene offene Prüfung mit Doppelklick“ (genau ein `DELETE`) | ✔ grün |
| S-FOKUS-SEITENWECHSEL, S-NICHT-MEHR-VORHANDEN | T1 (Frontend), T4 | `CheckOverview.test › Fokus auf Liste und Hinweiszeile nach erfolgreichem Löschen`, `› 404 hält Dialog offen…`; `CheckCapturePage.test › meldet beim Speichern eine inzwischen gelöschte Prüfung mit Rückweg zur Liste`; Rauchtest „US-4.19 zweites Fenster: Prüfung bereits gelöscht“ | ✔ grün |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers check delete dialog`; Rauchtest „US-4.19 Dialog bei 320 px“ | ✔ grün |
| AC1, AC5 | T1 (Frontend), T4 | `CheckOverview.test › Prüfungsdialog…`, `› Fokus auf Liste und Hinweiszeile…`; `ChecksPage.test › zeigt die Lösch-Hinweiszeile aus Router-State bei der Liste als Status`; Rauchtest „US-4.19 Dialog abbrechen und Escape“, „Prüfer löscht eigene offene Prüfung mit Doppelklick“ | ✔ grün |
| AC2, AC3 | T1, T2, T1 (Frontend) | `CheckLifecycleServiceTest.inspectorDeletesOwnOpenCheckOnly`, `.inspectorCannotDeleteCompletedCheck`, `.managerDeletesAnyCheck`; `CheckHttpSliceTest.deleteRequiresMembershipOwnershipAndStateAndReturnsNoContent`; `CheckOverview.test › Aktion nach Rolle und Zustand: Manager immer, Prüfer nur bei offener Prüfung`; Rauchtest „US-4.19 Prüfer ohne Aktion und API-Rechtsschutz“, „Manager löscht abgeschlossene Prüfung“ | ✔ grün |
| AC4 | T3 | `CheckRepositoryIT.checkDeletionRemovesChildrenAndIsClientScoped` | ✔ grün |
| AC6, AC7 | T1, T2, T1 (Frontend) | `CheckLifecycleServiceTest.deleteOfMissingCheckIsNotFoundAndNonUuidIsNotFound`; `CheckHttpSliceTest.deleteRequiresMembershipOwnershipAndStateAndReturnsNoContent`; `CheckOverview.test › 404 hält Dialog offen mit Listenlink; 503 bleibt wiederholbar…` | ✔ grün |

## Annahmen und offene Fragen

- Annahme: 403 `FORBIDDEN` als Code für „Prüfer löscht abgeschlossene“ (Fachregel statt Recht); `@architect` kann einen eigenen Konflikt-Code festlegen, Frontend folgt exakt.
- Annahme Zählung AC1: `summary.recorded` zählt `check_rating`-Zeilen mit gespeichertem Wert; Menge oder Begründung allein zählt nicht als Bewertung. `summary.rated` bleibt die fachliche Fortschrittszahl einschließlich begründet/Nullmenge.
- Hinweiszeile nach dem Löschen: einzige Erfolgsmeldung der Prüfungsstories (Schnitt, Annahme 10).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |
| In Arbeit | 2026-12-11 01:31 | Backend (bis 01:41), Frontend (bis 01:55), Datenbasis und Rauchtest-Abschnitt (bis 02:00) |
| Done | 2026-12-11 | Tests grün, Rauchtest-Teillauf 6/6, kein Review (Größe mittel, Story-Vorgabe) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | Beginn 2026-12-11 01:31:17; Commit siehe `git log` (ca. 35 Minuten, keine Unterbrechung) |
| Zeilen der Story-Datei | ca. 75 |
| Eigene AC | 7 |
| Standardkriterien (Kennungen unter „Gilt“) | 11 |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | 3 Aufträge (Backend, Frontend, Datenbasis und Rauchtest) |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | 0 |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 1 echter Mangel (Speicher-404 im Erfassungsbildschirm wurde nicht als gelöschte Prüfung gezeigt, behoben); dazu Testaufbau-Probleme (Name des Auslösers, Sandbox-Zeitgrenze) |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | Backend 01:31 bis 01:41, Frontend bis 01:55, Datenbasis und Rauchtest bis 02:00 (Dateizeiten und Berichte); Volllauf der Welle steht aus |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | 1 Teillauf US-4.19 (`us419-1.txt` 6/6, 19 s), 1 Regression US-4.18 (5/5); Datenbasis neu aufgebaut (173 API-Aufrufe, 65 s); Volllauf am Wellenende. Backend: 10 Maven-Läufe, 3 Server-Testläufe (eines über der Vorgabe von 2) |
