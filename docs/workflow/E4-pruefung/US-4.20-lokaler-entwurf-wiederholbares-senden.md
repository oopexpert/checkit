# US-4.20: Lokaler Entwurf im Browser (IndexedDB), wiederholbares Senden, Sitzungsablauf ohne Datenverlust

> Offline ist **vorbereitet, nicht gebaut** (Roadmap O2, Auftraggeber 2026-12-09): kein Service Worker, kein Vorab-Laden, keine Nachsendewarteschlange im Hintergrund. In der Oberfläche heißt der Zustand „nur auf diesem Gerät gespeichert“, **nicht** „Entwurf“ (Verwechslung mit dem Entwurf des Prüfprofils; Altsystem-Recherche, Abschnitt 10).

- **Status:** Ready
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

Kein T3 (keine Datenbankänderung). Gegenprobe (höchstens zwei): (a) Persistieren vor dem Senden entfernen → `localDraft.test › Sitzungsablauf erhält Eingaben` rot an „Eintrag nach Ablauf vorhanden“; (b) Entfernen nach Bestätigung (nicht vor) → `› Wiederholung sendet nicht erneut` rot. Rauchtest: Netzausfall per Browserwerkzeug (Netzbedingungen offline) und serverseitig widerrufene Sitzung (wie US-1.2), neuer Abschnitt `--only "US-4.20"`.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-SITZUNGSABLAUF | T1 (Frontend), T4 | `localDraft.test › Sitzungsablauf erhält Eingaben und sendet nach Anmeldung`; `AuthProvider.test` (bestehend); Rauchtest „US-4.20 Sitzung widerrufen, Eingaben bleiben, nach Anmeldung gesendet“ | ✖ offen |
| S-FEHLER-SERVER, S-FOKUS-FEHLER, S-DOPPELKLICK | T1 (Frontend) | `localDraft.test › 503 und BACKEND_UNREACHABLE bleiben lokal ohne Banner`, `› Jetzt senden sendet nicht doppelt` | ✖ offen |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers local save states`; Rauchtest „US-4.20 320 px“ | ✖ offen |
| S-AUTH | T1 (Frontend) | Guard-Test bestehend (`CaptureScreen.test`) | ✖ offen |
| AC1, AC2, AC3 | T1 (Frontend), T4 | `localDraft.test › erst lokal dann senden`, `› offline: Zähler, Hinweis, Wechsel erlaubt`, `› online-Ereignis sendet in Reihenfolge, letzter Stand gewinnt` (fake-indexeddb); Rauchtest „US-4.20 Netz weg, erfassen, Netz zurück“ | ✖ offen |
| AC4 | T2, T1 (Frontend) | `CheckHttpSliceTest.replayOfSameWritesChangesNothing` (zweimal dieselbe Folge, Bestand gleich, Anlegen mit gleicher Kennung); `localDraft.test › Sammelklick wird als einzelne Werte vorgemerkt` | ✖ offen |
| AC5 | T1 (Frontend), T4 | `localDraft.test › Wiederaufnahme zeigt lokale Werte mit Hinweis`; Rauchtest „US-4.20 Seite neu laden mit ungesendeter Änderung“ | ✖ offen |
| AC6 | T1 (Frontend) | `localDraft.test › ein anderer Benutzer sieht und sendet fremde Einträge nie` | ✖ offen |
| AC7, AC8 | T1 (Frontend) | `localDraft.test › 422 bleibt als abgelehnt, Rest wird gesendet`, `› CHECK_COMPLETED verwirft mit Zahl`, `› CHECK_NOT_FOUND führt zur Liste` | ✖ offen |
| AC9 | T1 (Frontend) | `localDraft.test › ohne IndexedDB Hinweis, Erfassung funktioniert` | ✖ offen |
| AC10 | T1 (Frontend) | `localDraft.test › Speicher enthält keine Nachweise, Einträge werden entfernt` | ✖ offen |

## Annahmen und offene Fragen

- Annahmen: Prüfung beginnen braucht Netz; Sammelklick wird lokal in Einzelwerte aufgelöst (verliert dabei die Schutzwirkung „überschreibt nie“ aus US-4.14 AC3; akzeptiert, weil der Prüfer sie bewusst auslöste); letzter Stand gewinnt; keine Aufbewahrungsgrenze. Frage an den Auftraggeber (nicht gestellt, Standard: keine Grenze): sollen ungesendete Einträge nach z. B. 30 Tagen verfallen?
- UX: Texte „nur auf diesem Gerät gespeichert“ statt „Entwurf“; Glossareintrag `locallySaved` (Recherche Abschnitt 10).
- Sicherheit: gemeinsam genutzte Geräte (Bindung an Anmeldenamen, AC6); Hinweis für `@architect`: Schlüsselung nach Mandant, Prüfung, Anmeldename.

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
