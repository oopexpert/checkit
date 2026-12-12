# US-4.33: Automatisches Senden nach Rückkehr des Netzes

> Folge der manuellen Abnahme E4 (Befunde 7 und 8b; in beiden Varianten am Handy beobachtet: erst "Jetzt senden" bringt die Werte durch; die Meldung verspricht aber "Wird gesendet, sobald das Netz da ist"). Ändert das Verhalten aus US-4.20. Nur Frontend.

- **Status:** In Progress
- **Etappe:** E4 Prüfung durchführen, Nachlauf (Offline-Vorbereitung)
- **Priorität:** Must - das Versprechen der Meldung wird nicht eingehalten; im Gelände vergisst man das Senden.
- **Abhängigkeiten:** US-4.20
- **Größe:** groß (Hook, Zeitsteuerung, Test mit Fake-Uhr; Rauchtest getrennt, Offline im echten Browser; kein Review nötig, keine Rechte, keine Migration; der Hook ist aber Datenverlust-Pfad, daher Gegenproben auf Zeit und Reihenfolge)
- **Parallelisierbar mit:** US-4.31 (Hook `useCheckAutosave.ts` gegen `CheckCapturePage.tsx`), nicht mit US-4.32 im Rauchtest-Lauf

## Story

Als Prüfer möchte ich, dass lokal gespeicherte Eingaben nach Rückkehr des Netzes von selbst gesendet werden, damit ich im Gelände nichts vergesse und die Meldung stimmt.

## Scope

- IN: Wiederholung des Sendens mit wachsendem Abstand (5, 10, 30 Sekunden, danach alle 30 Sekunden), solange lokale Entwürfe offen sind, der Status `offline` ist und die Seite sichtbar ist; zusätzlich beim Zurückkehren in den Vordergrund (`visibilitychange`); die Wiederholung endet bei Erfolg, bei `sessionExpired`, `completed`, `gone`, beim Verlassen der Seite und läuft nie parallel zu einem Senden von Hand (serielle Queue, `activeSend`); Klärung und ggf. Behebung von Befund 8b (Hinweis "nur auf diesem Gerät gespeichert" bleibt an den Feldern stehen, obwohl gesendet wurde): zuerst im Komponententest nachstellen, nur bei Bestätigung beheben; Rauchtest-Abschnitt.
- OUT: Service Worker, Nachsendewarteschlange im Hintergrund außerhalb der Seite, Layout (US-4.31).

## Gilt

`S-SITZUNGSABLAUF`, `S-FEHLER-SERVER`, `S-I18N`.

## Eigene Akzeptanzkriterien

- **AC1 - Automatisches Senden:** Given lokal gespeicherte Eingaben und ein Server, der zuerst nicht erreichbar ist (Netzfehler), When er nach 8 Sekunden wieder antwortet, Then werden die Eingaben spätestens beim nächsten Versuch (ca. 5 bis 15 Sekunden nach Rückkehr) ohne Klick gesendet, die Statuszeile zeigt "Gespeichert", und die Zahl der offenen Eingaben ist 0.
- **AC2 - Abstände:** Given anhaltender Netzfehler, Then liegen die Versuche bei etwa 5, 10, 30 Sekunden und danach alle 30 Sekunden (Fake-Uhr prüft die Abstände).
- **AC3 - Kein paralleles Senden:** Given ein Senden von Hand läuft, Then startet kein zusätzlicher Versuch; Eingaben werden nicht doppelt gesendet (wiederholbare Schreibvorgänge aus US-4.9 und US-4.12 bleiben der Schutz).
- **AC4 - Ende der Wiederholung:** Given Sitzung abgelaufen, Prüfung abgeschlossen oder gelöscht oder Seite verlassen, Then stoppen die Versuche; bei abgelaufener Sitzung bleiben die Eingaben erhalten (US-4.20).
- **AC5 - Rückkehr in den Vordergrund:** Given Eingaben offen und das Handy wird entsperrt (Seite wieder sichtbar), Then wird sofort ein Versuch gestartet (nicht erst nach dem Zeitabstand).
- **AC6 - Pausiert im Hintergrund:** Given die Seite ist nicht sichtbar, Then laufen keine Zeitversuche (Akku), der Versuch bei Rückkehr genügt.
- **AC7 - Hinweis an den Feldern:** Given alle Eingaben gesendet, Then verschwindet "nur auf diesem Gerät gespeichert" an allen Feldern (Befund 8b; nur zu beheben, wenn der Test es als Mangel bestätigt, sonst im Protokoll als nicht reproduzierbar vermerken).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 bis AC6 | T1 | `localDraft.test.tsx`, neue Tests mit Fake-Uhr und Fake-Sichtbarkeit (je Kriterium ein Test). Gegenproben: Wiederholung entfernen macht AC1 rot (`expected "vi.fn()" to be called 2 times, but got 1 times`); AC3 wird erst rot, wenn BEIDE Schutzschichten (Zusammenführung über `activeSend` und serielle Queue) entfernt werden (Orchestrator: `expected "vi.fn()" to be called 2 times, but got 3 times`, Original wiederhergestellt, Hash gleich), jede Schicht allein ist redundant | ✔ geprüft |
| AC7 | T1 | Komponententest mit Fake-Hook: nach Erfolg sind `localDrafts` und `pendingCount` leer, Befund 8b im Hook nicht reproduzierbar (Anzeige an den Feldern in `CheckCapturePage.tsx` nicht direkt getestet) | ✔ geprüft (Hook), Browser offen |
| AC1, AC5 | T4 | Rauchtest: Netz im Browser abschalten (Emulation), Eingabe, Netz an, OHNE Klick bis zu 40 Sekunden warten, Eingabe ist auf dem Server (Datenbasis-Abschnitt, bestehende Offline-Schritte aus US-4.20 erweitern, nicht neu bauen) | ✖ offen |
| S-SITZUNGSABLAUF | T1 | bestehende Tests von US-4.20 bleiben grün | ✖ offen |

## Annahmen und offene Fragen

- Die Abstände sind eine Annahme des Orchestrators (5, 10, 30 Sekunden); sie lassen sich später ändern.
- Das Verhalten am echten Handy (ob `online` zu früh kommt) wurde nur am Code vermutet; der Rauchtest soll es im Browser belegen. Wenn der Rauchtest auch ohne die Änderung grün ist, ist die Ursache eine andere und wird gesucht, bevor weiter gebaut wird.

## Stand und Weiterarbeit (Orchestrator, 2026-12-12)

- **Fertig:** Hook useCheckAutosave.ts (Wiederholung 5/10/30 s, Sichtbarkeit) und Komponententests (792 grün im Orchestratorlauf orch-full-1.log).
- **Offen:** Rauchtest-Abschnitt (T4) und damit die Antwort auf die Diagnosefrage, ob das Verhalten vom Handy im echten Browser mit dem alten Code auftritt. Ein erster Lauf mit altem Hook war rot an der Erwartung Wert 2 nach 40 Sekunden nicht auf dem Server; die zweite Auftragsrunde (31 Läufe in ca. 110 Minuten) scheiterte am Schritt 3 (verfrühtes online, danach reines Warten): zu viel Zustand im Dokument (Fetch-Blockade, Offline-Emulation, Sitzung), im ersten Abschnitt war der Schritt außerdem durch eine Eingabe von Hand wirkungslos. Der Entwurf liegt als scripts/smoke/sections/e4-auto-senden.mjs (nicht registriert, nicht committet).
- **Zuschnitt (Abbruchregel):** Schritt 3 wird nicht weiter im Browser-Skript erzwungen; die zeitliche Wiederholung ist durch Komponententests mit Fake-Uhr belegt. Für den Browser genügen Schritt 1 und 2 (Netz weg, Netz zurück, ohne Klick angekommen; mit dem alten Hook rot), zusätzlich ein Handyversuch des Auftraggebers mit neuem Stand.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-12 05:25 | aus der Abnahme geschnitten |
| In Progress (**Beginn**) | 2026-12-12 05:26 | Hook und Komponententests fertig und geprüft (Teil 1, Commit 2026-12-12 08:25); Rauchtest-Abschnitt (T4) unfertig |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | |
| Agentenübergaben | |
| Im Browser gefundene Mängel | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser | |
| Rauchtest-Teilläufe | |
