# US-4.31: Erfassung: Zeilenlayout (Name oben), Hinweise oberhalb des Feldes, Toast beim Speichern

> Folge der manuellen Abnahme E4 (Befunde 2, 3, 5, 6, 8, 9 im Etappenprotokoll). Nur Frontend, kein neues Recht, keine Migration. Vorgaben des Auftraggebers (2026-12-12) stehen in [US-4.30](US-4.30-erfassung-nicht-bewertet-und-erfuellt-knoepfe.md) im Abschnitt "Befund Layout"; die Umgestaltung ist so geschnitten, dass US-4.30 (Schaltflächen je Zeile) darauf aufsetzt.

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Nachlauf (Bedienung der Erfassung)
- **Priorität:** Must - Name unlesbar bei 200 % Zoom und auf dem Handy; Rückmeldungen bei offener Tastatur unsichtbar.
- **Abhängigkeiten:** US-4.13 bis US-4.16, US-4.20 (Hinweis "nur auf diesem Gerät gespeichert")
- **Größe:** groß genug für zwei Aufträge (Frontend mit Sandbox-Szenarien, danach Rauchtest-Abschnitt); neues Interaktionsmuster (Toast), daher Gegenprobe im Rauchtest
- **Parallelisierbar mit:** US-4.33 (nur Hook und Rauchtest), nicht mit US-4.32 (gleiche Datei)

## Story

Als Prüfer möchte ich den Namen jeder Zeile lesbar, Hinweise und Fehler direkt am Feld und eine sichtbare Bestätigung des Speicherns, damit ich auf dem Handy auch bei offener Tastatur und bei vergrößerter Darstellung sicher erfasse.

## Scope

- IN: Raster der Zeilen und der Mengen-Eingabe in `CheckCapturePage.tsx` und `base.css`; Toast; Sprachdatei; Szenarien in `frontend/src/sandbox/`; Rauchtest-Abschnitt.
- OUT: Neue Schaltflächen je Zeile (US-4.30), Fehlertext zu zu kleiner Menge (US-4.32), automatisches Senden (US-4.33), Backend.

## Gilt

`S-I18N`, `S-A11Y`, `S-FEHLER-SERVER` (Fehler bleiben dauerhaft sichtbar, nie ein Toast).

## Eigene Akzeptanzkriterien

- **AC1 - Name oben:** Given die Erfassung bei 320 px, 640 px und 200 % Zoom, Then steht der Name jeder Zeile (z. B. "Geruch", "Vollständig") **oberhalb** des Eingabefeldes auf einer eigenen Zeile und bricht nie Buchstabe für Buchstabe um (die Höhe des Namens ist bei einem Wort höchstens eine Textzeile; längere Namen brechen an Wortgrenzen).
- **AC2 - Reihenfolge je Zeile (und für die Menge):** Von oben nach unten: Name, Hinweis "nur auf diesem Gerät gespeichert" (nur wenn zutreffend), Fehlermeldung (nur bei Fehler), dann Eingabefeld mit "von y" daneben, darunter der Fortschrittstext "x von y erfüllt". Hinweis und Fehler stehen also in derselben Spalte oberhalb des Feldes; die Namensspalte wird nicht verbreitert und das Feld wandert nicht aus dem Sichtfeld.
- **AC3 - Feldbreite:** Das Eingabefeld ist auf höchstens etwa die halbe Zeilenbreite begrenzt (mindestens 5 rem, Zielgröße 44 px Höhe bleibt), "von y" steht rechts daneben; auf der rechten Seite bleibt Platz für spätere Schaltflächen (US-4.30).
- **AC4 - Lesbarkeit des Fortschrittstextes (Befund 3):** Der Text "x von y erfüllt" verwendet die Haupttextfarbe (Kontrast mindestens 7:1), nicht die gedämpfte Hinweisfarbe. Annahme des Orchestrators auf Basis der Rückmeldung "wirkt blass"; die Messung steht im Etappenprotokoll.
- **AC5 - Toast:** Given ein Wert, die Menge oder eine Begründung wird vom Server angenommen (Antwort 200), Then erscheint rechts oben im **Sichtbereich** (fixiert am Viewport) ein grüner Kreis mit weißem Haken ohne sichtbaren Text, verschwindet nach etwa 1,5 Sekunden, nimmt keinen Fokus und keine Klicks (`pointer-events: none`), überdeckt nichts Bedienbares dauerhaft und bewegt sich bei `prefers-reduced-motion` nicht. Für Hilfstechnik gibt es einen unsichtbaren Text "Gespeichert" in einem `role="status"`-Bereich; die Statuszeile bleibt wie bisher.
- **AC6 - Kein Toast bei lokalem Speichern oder Fehler:** Given der Wert wird nur lokal gespeichert (Netz fehlt, Sitzung abgelaufen) oder der Server lehnt ab, Then erscheint kein grüner Haken; Hinweis bzw. Fehler stehen dauerhaft oberhalb des Feldes (AC2).
- **AC7 - Tastatur:** Given ein Fehler bei einem fokussierten Feld und ein auf 300 px Höhe verkleinerter Sichtbereich (Bildschirmtastatur), Then sind Feld und Fehlermeldung gleichzeitig sichtbar (Fehler liegt oberhalb des Feldes).
- **AC8 - Keine Verhaltensänderung:** Alle bisherigen Erfassungs-, Speicher- und Fokusregeln bleiben unverändert (bestehende Tests grün).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1, AC2, AC3 | T1 (Sandbox-Szenario, jsdom/axe) und T4 | Szenario in `registry.tsx` und `registry.test.tsx`; Rauchtest: Schritte "Name oben bei 320 px" und "Name oben bei 200 % Zoom" (Rechteck des Namens, Höhe) | ✔ geprüft |
| AC4 | T1 | Komponententest Farbe des Fortschrittstextes (Klasse/Token) | ✔ geprüft |
| AC5, AC6 | T1 und T4 | Komponententest Toast sichtbar nach 200, nicht bei lokalem Speichern, Zeitablauf mit Fake-Uhr; Rauchtest: Schritt "Toast nach Speichern" | ✔ geprüft |
| AC7 | T4 | Rauchtest: Schritt "Fehler und Feld bei verkleinertem Sichtbereich" | ✔ geprüft |
| AC8 | T1 | bestehende Suite `npm test` | ✔ geprüft |
| S-I18N, S-A11Y | T1 | Sandbox-Szenarien mit axe, Texte nur über Schlüssel | ✔ geprüft |

## Annahmen und offene Fragen

- Toast nur für erfolgreiches Speichern (Wunsch des Auftraggebers); ein eigenes Symbol für "nur lokal gespeichert" gibt es nicht (der Hinweis oberhalb des Feldes zeigt es). Offen für die Planung von US-4.30, falls gewünscht.
- Befund 8b (Hinweis bleibt nach dem Senden stehen) wird in US-4.33 geklärt.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-12 05:25 | aus der Abnahme geschnitten |
| In Progress (**Beginn**) | 2026-12-12 05:26 | Frontend-Auftrag (zwei Läufe, Nachbesserung Toast bei reduzierter Bewegung und Live-Region), danach Rauchtest-Abschnitt |
| Done (**Commit**) | 2026-12-12 08:25 | Zeit laut git log; Messung unten |

## Messung

> Beim Commit ausfüllen.

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | ca. 180 Minuten (05:26 bis 08:25), davon ca. 130 Minuten Verzögerung durch den parallelen Rauchtest US-4.33 (siehe dort), ohne ihn ca. 60 |
| Agentenübergaben | 3 (Frontend, Nachbesserung, Rauchtest-Abschnitt) |
| Im Browser gefundene Mängel | 0 (fünf Schritte grün; Layout wurde bereits in Komponenten-/Stiltests abgesichert) |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser | 0 aus den Tests selbst; 2 durch die Orchestrator-Prüfung am Diff (Toast bei reduzierter Bewegung blieb dauerhaft sichtbar, Live-Region sagte wiederholtes Speichern nicht erneut an) |
| Rauchtest-Teilläufe | 14 Aufrufe laut Entwicklerbericht (inkl. fünf Regressionen und zwei Gegenproben), Abschlusslauf des Orchestrators 5/5 (orch-us431-final.txt) |
