# US-4.20: Lokaler Entwurf im Browser (IndexedDB), wiederholbares Senden, Sitzungsablauf ohne Datenverlust

> Offline ist **vorbereitet, nicht gebaut** (Roadmap O2, Auftraggeber 2026-12-09): kein Service Worker, kein Vorab-Laden, keine Nachsendewarteschlange im Hintergrund. In der Oberfläche heißt der Zustand „nur auf diesem Gerät gespeichert“, **nicht** „Entwurf“ (Verwechslung mit dem Entwurf des Prüfprofils; Altsystem-Recherche, Abschnitt 10).

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – Vorgabe des Auftraggebers: Eingaben dürfen bei Netzausfall und Sitzungsablauf nicht verloren gehen; Prüfer arbeiten vor Ort mit schwachem Netz.
- **Abhängigkeiten:** US-4.13 bis US-4.16 (Bildschirm, Sammelklick, Begründung); Backend-Wiederholbarkeit aus US-4.9 (Anlegekennung) und US-4.12 (Schreibvorgänge „setze auf Wert“)
- **Größe:** groß (Frontend: Speicherschicht, Sendelogik, Zustandsanzeige; ein kurzer Backend-Auftrag nur für den Wiederholungsbeleg im Slice-Test; Rauchtest getrennt; kein Review: kein neues Recht, keine Migration, keine Serverseite Nebenläufigkeit)
- **Parallelisierbar mit:** keine (gleiche Bildschirme)

## Story

Als Prüfer möchte ich, dass meine Eingaben auf dem Gerät gesichert sind, bis der Server sie bestätigt hat, auch wenn das Netz ausfällt oder meine Sitzung abläuft, damit ich vor Ort nie Arbeit verliere und Wiederholungen nichts doppelt anlegen.

## Scope

- IN: Jede Eingabe (Menge, erfüllt, Begründung, Sammelklick) wird zuerst im Browser-Speicher (IndexedDB, nicht `localStorage`) abgelegt und dann gesendet; Anzeige „nur auf diesem Gerät gespeichert“ mit Zähler und „Jetzt senden“; Senden beim Wiederkehren des Netzes, solange die Seite offen ist; Wiederaufnahme beim erneuten Öffnen der Prüfung; Sitzungsablauf ohne Datenverlust (Anmeldung, Rückkehr auf denselben Bildschirm, automatisches Senden); Behandlung abgelehnter und nicht mehr annehmbarer Eingaben; Wiederholbarkeit belegt (Backend-Test).
- OUT: Service Worker, Hintergrundsynchronisierung, Vorab-Laden der Struktur, Prüfung offline beginnen (braucht Netz, weil die aktuelle Version vom Server kommt; Annahme), Löschen/Abschließen/Wiederöffnen offline (nur Erfassen ist vorbereitet).

## Gilt

`S-SITZUNGSABLAUF` (Abweichung: ersetzt die Einschränkung aus US-4.13; Eingaben bleiben erhalten), `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-DOPPELKLICK` („Jetzt senden“ sendet nicht doppelt), `S-I18N`, `S-A11Y`, `S-AUTH` (Frontend-Guard unverändert). Nicht anwendbar: `S-CSRF` (Backend unverändert; Nachweis wird beim Senden frisch geholt), `S-PASSWORT-GEHEIM` (der Speicher enthält nie Passwörter, Token oder Nachweise).

## Eigene Akzeptanzkriterien

- **AC1 – Erst lokal, dann senden:** Given eine Eingabe am Erfassungsbildschirm, When sie gespeichert werden soll (Blur, Enter, Wechsel), Then liegt sie sofort im lokalen Speicher und wird gesendet; nach der Bestätigung des Servers wird der lokale Eintrag entfernt; die Statuszeile (`role="status"`, bleibt stehen, auch bei reduzierter Bewegung) sagt „Gespeichert“ erst nach der Bestätigung, bis dahin „Wird gespeichert …“; im Normalbetrieb ändert sich für den Prüfer nichts Sichtbares gegenüber US-4.13.
- **AC2 – Netz fehlt:** Given der Server ist nicht erreichbar (`BACKEND_UNREACHABLE`, Zeitüberschreitung), When gespeichert wird, Then bleibt die Eingabe im lokalen Speicher, die Statuszeile zeigt „Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.“ mit der Aktion „Jetzt senden“, der Kopf zeigt „3 Änderungen noch nicht gesendet“ (Zahl mit Bezugswort, Einzahl „1 Änderung“); der Wechsel zu anderen Bildschirmen bleibt erlaubt (die Struktur ist geladen); kein Fehlerbanner, keine Fehlermeldung rot, Eingaben bleiben stehen; Fokus bleibt, wo er war.
- **AC3 – Senden:** Given ungesendete Änderungen, When „Jetzt senden“ betätigt wird oder der Browser meldet, dass das Netz wieder da ist (Seite offen), Then werden sie je Feld in der Reihenfolge der Erfassung gesendet (Menge vor Werten), der letzte Stand je Feld gilt; bei Erfolg verschwinden Zähler und Hinweis, die Statuszeile zeigt „Gespeichert“; es entsteht kein Hintergrundversand bei geschlossener Seite (Annahme: kein Service Worker).
- **AC4 – Wiederholung ändert nichts:** Given dieselben Schreibvorgänge werden zweimal gesendet (Antwort ging verloren, zweiter Klick, zweites Fenster), Then bleibt der Bestand gleich (genau ein Wert je Feld, genau eine Menge, genau eine Begründung, keine zweite Prüfung); der Sammelklick im lokalen Speicher wird als einzelne Werte vorgemerkt (Annahme).
- **AC5 – Wiederaufnahme:** Given der Prüfer schließt die Seite oder den Browser mit ungesendeten Änderungen und öffnet die Prüfung wieder (angemeldet), Then zeigt der Bildschirm die lokalen Werte mit dem Hinweis „nur auf diesem Gerät gespeichert“ (Wort, nicht nur Farbe) vor den Serverwerten, und das Senden wird angeboten und automatisch versucht; Given dieselbe Prüfung wurde inzwischen am Server geändert, Then gilt beim Senden die lokale Änderung (letzter Stand gewinnt, Annahme).
- **AC6 – Sitzungsablauf:** Given die Sitzung ist abgelaufen (`SESSION_EXPIRED`), When gesendet wird, Then bleiben die Eingaben erhalten, die Statuszeile sagt „Sitzung abgelaufen. Melden Sie sich an, die Eingaben bleiben erhalten.“ mit Link zur Anmeldung (Rückkehr auf denselben Bildschirm, Fokus auf Hauptüberschrift, kein Erfolgsbanner); nach der Anmeldung werden die Änderungen automatisch gesendet; ein anderer Benutzer auf demselben Gerät sieht diese Eingaben nicht und sendet sie nie (Eintrag ist an Prüfung und Anmeldenamen gebunden).
- **AC7 – Abgelehnte Eingaben bleiben sichtbar:** Given der Server lehnt eine Eingabe beim Senden mit 422 ab (z. B. `VALUE_ABOVE_QUANTITY`, `QUANTITY_BELOW_VALUES`), Then wird sie nicht still verworfen: das Feld zeigt den Fehler nach US-4.13 AC8, der Eintrag bleibt als „abgelehnt“ bis zur Korrektur, die übrigen Änderungen werden gesendet.
- **AC8 – Nicht mehr annehmbar:** Given die Prüfung wurde inzwischen abgeschlossen oder gelöscht (`CHECK_COMPLETED`, `CHECK_NOT_FOUND`), When gesendet wird, Then meldet die Oberfläche „Diese Prüfung wurde abgeschlossen. 3 Eingaben wurden nicht übernommen.“ bzw. „Diese Prüfung existiert nicht mehr.“, die Seite wird lesend bzw. führt zur Liste, und die lokalen Einträge dieser Prüfung werden entfernt (Zahl in der Meldung).
- **AC9 – Kein IndexedDB:** Given der Browser stellt keinen lokalen Speicher bereit (privater Modus, gesperrt), Then funktioniert die Erfassung wie in US-4.13, und ein Hinweis sagt „Dieses Gerät kann Eingaben nicht lokal sichern. Bei Netzausfall gehen ungesendete Eingaben verloren.“ (einmal je Prüfung, bleibt sichtbar).
- **AC10 – Inhalt und Umfang des Speichers:** Given der lokale Speicher, Then enthält er nur Prüfungsdaten (Prüfung, Position, Menge, Werte, Begründung, Zeitpunkt der Eingabe), nie Passwörter, Sitzungs- oder Schutznachweise; erfolgreich gesendete Einträge werden entfernt; es gibt keine automatische Aufbewahrungsgrenze (Annahme).

## Prüfung

Kein T3 (keine Datenbankänderung). Gegenproben (je an erwarteter Assertion rot, Original per Hash wiederhergestellt): (a) bedingungsloses Entfernen statt Compare-and-Delete → `localDraft.test` rot („expected [ 2 ] to deeply equal [ 2, 4 ]“); (b) Persistieren vor dem Senden entfernen → `localDraft.test` rot („expected "put" to be called once, but got 0 times“); Rauchtest: dieselbe Entfernung → „US-4.20 Sitzung abgelaufen“ rot an „Eingabe vor Sitzungsablauf lokal gespeichert“. Rauchtest: Netzausfall per CDP (`Network.emulateNetworkConditions`), Sitzungsablauf serverseitig (Abmelden mit behaltenem Cookie ergibt 401 `SESSION_EXPIRED`; Cookie löschen ergäbe 403), Abschnitt `--only "US-4.20"` gegen die Datenbasis.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-SITZUNGSABLAUF | T1 (Frontend), T4 | `localDraft.test › Sitzungsablauf erhält Eingaben und sendet nach Anmeldung`; `CheckCapturePage.test › Sitzung abgelaufen: Link, Eingaben bleiben und Rückkehradresse bleibt erhalten`; Rauchtest „US-4.20 Sitzung abgelaufen: Eingabe bleibt und Anmeldung setzt fort“ | ✔ grün |
| S-FEHLER-SERVER, S-FOKUS-FEHLER, S-DOPPELKLICK | T1 (Frontend) | `localDraft.test › navigator offline erhält den lokalen Entwurf und meldet den Netzfehler als persistiert`, `› Jetzt senden sendet nicht doppelt`; `CheckCapturePage.test › echter Offline-Zustand bleibt als lokaler Entwurf statt als fehlgeschlagen markiert` | ✔ grün |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx` (lokale Speicherzustände); Rauchtest „US-4.20 Netz weg: lokal sichern, Bildschirmwechsel und 320 px“ | ✔ grün |
| S-AUTH | T1 (Frontend) | Guard-Tests bestehend (`CheckCapturePage.test`) | ✔ grün |
| AC1, AC2, AC3 | T1 (Frontend), T4 | `localDraft.test › erst lokal dann senden`, `› Wiederholung sendet nicht erneut`, `› online-Ereignis sendet in Reihenfolge, letzter Stand gewinnt`, `› bewahrt einen während des Sendens neu eingegebenen Stand`, `› löscht einen inzwischen ersetzten Eintrag beim Compare-and-Delete nicht`; `CheckCapturePage.test › Netz weg zeigt Zähler und Jetzt senden ohne Banner`, `› Jetzt senden stellt zu und entfernt nach Bestätigung den lokalen Eintrag`, `› nutzt beim Offline-Routenwechsel die zuletzt geladene Prüfungsstruktur mit lokalen Werten`; Rauchtest „US-4.20 Netz weg…“, „Netz zurück: genau ein Sendedurchlauf und bestätigte Werte“ | ✔ grün |
| AC4 | T2, T1 (Frontend) | `CheckHttpSliceTest.replayOfSameWritesChangesNothing` (zweimal dieselbe Folge, Bestand gleich, Anlegen mit gleicher Kennung); `localDraft.test › Sammelklick wird als einzelne Werte vorgemerkt` | ✔ grün |
| AC5 | T1 (Frontend), T4 | `CheckCapturePage.test › Wiederaufnahme zeigt lokale Werte mit Hinweis vor den Serverwerten`; `localDraft.test › Wiederaufnahme laedt lokale Eintraege des Benutzers`; Rauchtest „US-4.20 Neuladen: lokalen Wert wiederherstellen und automatisch senden“ | ✔ grün |
| AC6 | T1 (Frontend), T4 | `localDraft.test › ein anderer Benutzer sieht und sendet fremde Eintraege nie`, `› IndexedDB bindet Einträge an den angemeldeten Benutzer`; Rauchtest „Sitzung abgelaufen…“ (anna sieht keinen Eintrag) | ✔ grün |
| AC7, AC8 | T1 (Frontend), T4 | `localDraft.test › 422 bleibt als abgelehnt, Rest wird gesendet`, `› CHECK_COMPLETED verwirft mit Zahl`, `› CHECK_NOT_FOUND`; `CheckCapturePage.test › abgelehnte Eingabe bleibt sichtbar…`, `› CHECK_COMPLETED mit mehreren verworfenen Eingaben nennt die Zahl`; Rauchtest „US-4.20 Abgelehnt…“, „Prüfung während Offline-Eingabe abgeschlossen: drei Werte verworfen“ | ✔ grün |
| AC9 | T1 (Frontend), T4 | `localDraft.test › ohne IndexedDB funktioniert die Erfassung`; `CheckCapturePage.test › zeigt ohne lokalen Speicher den bleibenden Hinweis…`, `› zeigt bei fehlendem IndexedDB und Serverfehler keinen gespeicherten Zustand`; Rauchtest „US-4.20 Kein IndexedDB: Warnung und kein falscher Gespeichert-Status“ | ✔ grün |
| AC10 | T1 (Frontend), T4 | `localDraft.test › Speicher enthaelt keine Nachweise, Eintraege werden entfernt`; Rauchtest „Netz weg…“ (IndexedDB-Felder geprüft) | ✔ grün |

## Annahmen und offene Fragen

- Annahmen: Prüfung beginnen braucht Netz; Sammelklick wird lokal in Einzelwerte aufgelöst (verliert dabei die Schutzwirkung „überschreibt nie“ aus US-4.14 AC3; akzeptiert, weil der Prüfer sie bewusst auslöste); letzter Stand gewinnt; keine Aufbewahrungsgrenze. Frage an den Auftraggeber (nicht gestellt, Standard: keine Grenze): sollen ungesendete Einträge nach z. B. 30 Tagen verfallen?
- UX: Texte „nur auf diesem Gerät gespeichert“ statt „Entwurf“; Glossareintrag `locallySaved` (Recherche Abschnitt 10).
- Sicherheit: gemeinsam genutzte Geräte (Bindung an Anmeldenamen, AC6); Hinweis für `@architect`: Schlüsselung nach Mandant, Prüfung, Anmeldename.

## Review (clean-code-guardian, eine Runde, 2026-12-11)

Kein kritisch. Behoben im selben Paket: F1 (hoch, Bestätigung des älteren Stands löschte den neueren: Compare-and-Delete), F2 (hoch, falsches „Gespeichert“ ohne IndexedDB), F3 (hoch, Anzeige sprang auf den alten Serverwert zurück: `onConfirmed`), F4 (hoch, Statuszeile „Gespeichert“ bei Fehler), F7 (Store je Render), F5-Teil (`NOT_AUTHENTICATED`), F9 (abgelehnt wird bei erneutem Senden neu versucht), Schutz ohne Test S1 bis S4. Im Browser zusätzlich gefunden und behoben: Offline-Wechsel zu einem anderen Erfassungsbildschirm lud die Struktur neu und scheiterte (Cache der zuletzt geladenen Struktur als Rückfall bei Netzfehler, AC2); `navigator.onLine === false` ließ `sendPending` still zurückkehren (Komponententests liefen immer mit `onLine === true`).

**Backlog (mittel/niedrig, nicht umgesetzt):**
- **F6:** Anmeldename gegen die tatsächliche Sitzung prüfen (zwei Tabs).
- **F10:** Zahl bei `CHECK_COMPLETED` aus zwei Quellen abgleichen.
- **F11:** Fokus nach „Jetzt senden“ bei Erfolg prüfen.
- **F12:** Speicher-Schlüssel strukturiert mit JSON statt `|` kodieren.
- **Offen:** Mandantenumbenennung kann gespeicherte Einträge verwaisen; Einträge bleiben beim Abmelden absichtlich bestehen (F13).
- **F14:** Aufräumen: toter `if (!batch.length)`-Zweig, `queue` und `activeSend`, lange `sendPending`-Funktion sowie Store-Erzeugung je Render in der Sandbox.
- **F15:** Zwei Tabs können denselben Eintrag senden (idempotent, aber ohne Koordination).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |
| In Arbeit | 2026-12-11 02:07 | Backend-Beleg und Frontend Teil 1 (bis 02:28); Unterbrechung durch Rechnerneustart (02:30 bis 09:06) |
| In Arbeit | 2026-12-11 09:06 | Frontend Teil 2, Review, Nachbesserung, Datenbasis und Rauchtest (bis 10:50) |
| Done | 2026-12-11 | Tests grün, Review eingearbeitet, Rauchtest-Teillauf 7/7, Regression US-4.17/4.18/4.19 grün |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | Beginn 2026-12-11 02:07; Commit siehe `git log`; Netto ca. 3 h (ohne die Unterbrechung 02:30 bis 09:06 durch den Rechnerneustart); davon ca. 1 h 45 min Rauchtest (zwei Aufträge mit Diagnose) |
| Zeilen der Story-Datei | ca. 110 |
| Eigene AC | 10 |
| Standardkriterien (Kennungen unter „Gilt“) | 7 |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | 9 Aufträge (Backend-Beleg, Frontend Teil 1, Teil 2 (ein Abbruch durch Neustart), Review, Nachbesserung, Datenbasis/Rauchtest, Diagnose, Rauchtest grün) |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | 2 echte (Offline-Bildschirmwechsel ohne gecachte Struktur; `navigator.onLine=false` ergab stilles Abbrechen und „Nicht gespeichert“); übrige Rotstellen waren Skript-/Simulationsfehler (Cookie löschen ergibt 403 statt 401; falsche Eingabe-Reihenfolge; Abgelehnt-Schritt) |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 4 hohe Mängel erst im Review (nicht in den Tests): Datenverlust-Race, falsches „Gespeichert“ ohne IndexedDB, Rücksprung der Anzeige, Statuszeile bei Fehler; Komponententests fanden 0 davon |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | nicht je Phase gemessen; Backend-Beleg 02:08 bis 02:10; Frontend Teil 1 bis 02:28; Teil 2, Review, Nachbesserung 09:06 bis ca. 09:45; Rauchtest 09:48 bis 10:50; Volllauf der Welle steht aus |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | 23 Teilläufe US-4.20 (Ausgabedateien `us420s-1` bis `-23`, davon 13 im Diagnoseauftrag, 10 im letzten); letzter Lauf 7/7 (`us420s-22.txt`, 22 s); Regression 4.17 9/9, 4.18 5/5, 4.19 6/6; Volllauf am Wellenende |
