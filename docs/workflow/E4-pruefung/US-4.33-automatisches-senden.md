# US-4.33: Automatisches Senden nach Rückkehr des Netzes

> Folge der manuellen Abnahme E4 (Befunde 7 und 8b; in beiden Varianten am Handy beobachtet: erst "Jetzt senden" bringt die Werte durch; die Meldung verspricht aber "Wird gesendet, sobald das Netz da ist"). Ändert das Verhalten aus US-4.20. Nur Frontend.

- **Status:** Done (Browserbeleg eingeschränkt, siehe Stand)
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
| AC1 (Regression, Gegenprobe nicht rot) | T4 | Rauchtest: Netz im Browser abschalten (Emulation), Eingabe, Netz an, OHNE Klick bis zu 40 Sekunden warten, Eingabe ist auf dem Server (Datenbasis-Abschnitt, bestehende Offline-Schritte aus US-4.20 erweitern, nicht neu bauen) | ✔ eingeschränkt |
| S-SITZUNGSABLAUF | T1 | bestehende Tests von US-4.20 bleiben grün | ✔ eingeschränkt |

## Annahmen und offene Fragen

- Die Abstände sind eine Annahme des Orchestrators (5, 10, 30 Sekunden); sie lassen sich später ändern.
- Das Verhalten am echten Handy (ob `online` zu früh kommt) wurde nur am Code vermutet; der Rauchtest soll es im Browser belegen. Wenn der Rauchtest auch ohne die Änderung grün ist, ist die Ursache eine andere und wird gesucht, bevor weiter gebaut wird.

## Stand (Orchestrator, 2026-12-12, abgeschlossen)

- **Hook und Komponententests:** fertig und belegt (792 Tests grün im Orchestratorlauf orch-full-1.log; Gegenproben: ohne Wiederholung ist AC1 rot, ohne BEIDE Schutzschichten (ctiveSend und serielle Queue) ist AC3 rot).
- **Rauchtest-Abschnitt (T4, sections/e4-auto-senden.mjs, zwei Schritte, registriert):** Netz weg, Eingabe lokal gesichert; Netz zurück, ohne Klick auf dem Server angekommen, Status Gespeichert, Zeilenhinweis weg. Orchestratorlauf orch-US433-final.txt: 2/2 OK; Regression US-4.20 7/7 (orch-US420-final.txt). **Einschränkung:** Die Gegenprobe mit dem alten Hook wurde im letzten Anlauf NICHT rot (der Schritt schaltet das Netz mit sofort ausgelöstem online ein und bei funktionierender Verbindung sendet auch der alte Hook). Der Schritt ist also eine Regression gegen Verlust des automatischen Sendens, kein Beleg für die Behebung des Handy-Verhaltens (zu früh kommendes online). Dieser Fall ist nur durch die Komponententests mit Fake-Uhr belegt; ein Rauchtest-Schritt dafür (verfrühtes online, danach reines Warten) wurde nach 31 Läufen gestrichen (Abbruchregel). Der Beleg am echten Gerät steht beim Auftraggeber (Handyversuch mit neuem Stand) aus.
- **Befund 8b** (Hinweis bleibt nach dem Senden stehen): im Hook nicht reproduzierbar; im Rauchtest-Schritt 2 wird der Zeilenhinweis nach dem Senden als verschwunden geprüft.
- **Datenbasis:** fruehesNetz ist vorbereitet, ungenutzt.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-12 05:25 | aus der Abnahme geschnitten |
| In Progress (**Beginn**) | 2026-12-12 05:26 | Hook und Komponententests fertig und geprüft (Teil 1, Commit 2026-12-12 08:25); Rauchtest-Abschnitt (T4) unfertig |
| Done (**Commit**) | 2026-12-12 11:05 | Hook und Komponententests geprüft, Rauchtest-Abschnitt als Regression; Einschränkung siehe Stand |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Hook und Komponententests ca. 30 Minuten (05:26 bis 05:55); Rauchtest-Abschnitt ca. 6 Stunden Wanduhr (viele Abbrüche, 31 + 8 Läufe), davon Orchestrator-Wartezeit; deutlich über Budget |
| Agentenübergaben | 7 (Hook, Nachbesserung, Rauchtest erster Entwurf, Nachbesserung 1, Nachbesserung 2 (gekürzt), dazu zwei Frontend-Nachbesserungen) |
| Im Browser gefundene Mängel | 0 am Frontend; 1 Mangel des Skriptentwurfs (Eingabe von Hand im Schritt 3), 1 Messfehler (0 ms) |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser | 0; durch Orchestratorprüfung: AC3-Gegenprobe war nicht rot (Schutzschichten redundant) |
| Rauchtest-Teilläufe | 31 (Runde 2) + 8 (Runde 3) + 4 der ersten Runde; Orchestratorläufe 2/2 und US-4.20 7/7 |
