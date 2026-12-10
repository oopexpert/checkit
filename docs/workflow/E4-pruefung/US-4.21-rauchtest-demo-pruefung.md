# US-4.21: Gesamtlauf, Demo-Anleitung und Abnahme E4 Teil 2

> Folgestory zu US-4.4 (Rauchtest und Demo für Teil 1), schlank. Gilt als Skript-/Demo-Story: **nicht klein**, mindestens vier Gesamtläufe (je ca. 2 bis 8 Minuten, keine Wiederaufnahme ab Schritt) einplanen (AGENTS.md, Lehre E2 (4)).

- **Status:** Ready
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – jede Etappe liefert ein ausprobierbares Ergebnis mit Demo-Anleitung; der Auftraggeber soll Prüfungen selbst erfassen können.
- **Abhängigkeiten:** US-4.8 bis US-4.20 (die Abschnitte der Stories liegen im Skript, hier nur Gesamtlauf, Reihenfolge, Aufräumen, Messwerte, Doku)
- **Größe:** groß (Skript, README, Gesamtläufe; kein Backend- oder Frontend-Code außer Korrekturen aus echten Mängeln)
- **Parallelisierbar mit:** keine

## Story

Als Auftraggeber möchte ich eine Demo-Anleitung und einen grünen Gesamtlauf des Browser-Rauchtests für Prüfungen und Bewertungen, damit ich das Ergebnis der Etappe selbst nachvollziehen und dem Stand vertrauen kann.

## Scope

- IN: Einsortierung der Abschnitte US-4.8 bis US-4.20 in den Gesamtlauf (Position und Folgezustand im Kommentar, jeweils eigener Mandant mit Zufallssuffix, Aufräumen löscht ihn über „Mandant löschen“); Messwert „Klicks bis zur fertigen Prüfung“; README-Demo „E4 Teil 2: Prüfung durchführen“ (Schrittfolge für den Auftraggeber); Abnahmeliste der nicht automatisierbaren Punkte; Etappenprotokoll und `INDEX.md` fortschreiben.
- OUT: Auswertung und Excel (E5); neue Fachfunktionen.

## Gilt

`S-A11Y` (nicht automatisierbare Punkte einmal je Etappe, siehe AC3), `S-I18N` (README-Zitate gleichen die Sprachdatei ab, wie US-4.7 AC5).

## Eigene Akzeptanzkriterien

- **AC1 – Gesamtlauf grün auf frischem Stack:** Given ein frischer Stack (`docker compose down -v`, `up -d --build`, Abzug neu über `run-isolated.ps1`), When der Gesamtlauf läuft, Then enden alle Schritte inklusive der Abschnitte US-4.8 bis US-4.20 grün (`Ergebnis: n/n`); jeder neue Abschnitt legt eigenen Mandanten, Manager und zwei Prüfer mit Zufallssuffix an und hinterlässt den Gesamtlauf unveränderten Zustands; die Ergebniszeile liest der Orchestrator mit `scripts\test-result.ps1` aus der Ausgabedatei; `HINWEIS`-Zeilen stehen im Bericht.
- **AC2 – Klickzahl als Beleg:** Given eine Prüfung mit zwei Prüfmerkmalen, Standardmenge und voll erfüllt, When sie mit echten Mausklicks erfasst wird, Then zählt der Schritt „US-4.21 Klicks bis zur fertigen Prüfung“ die Klicks (Erwartung: 2 zum Beginnen, 1 je Prüfmerkmal, 1 zum Abschließen = 5, ohne Tippen) und weist sie im Bericht aus; weicht die Zahl ab, ist das ein Befund, kein Anpassen der Erwartung.
- **AC3 – Abnahme der nicht automatisierbaren Punkte:** Given die Demo, Then nennt die README die vom Auftraggeber manuell zu bestätigenden Punkte: Zahlenblock mit Dezimalkomma auf echten Geräten (Android, iOS), Tastaturverdeckung des Eingabefelds, Screenreader-Ansagen von Fokus, Fortschritt und Statuszeile, 200-%-Zoom, Kontrast am Bildschirm, Verhalten bei echtem Netzausfall im Gelände.
- **AC4 – Demo-Anleitung:** Given die README, Then führt sie in höchstens 15 Schritten durch: als Manager Prüfprofil freigeben (aus Teil 1), als Prüfer eine Prüfung beginnen, ein Prüfmerkmal per Sammelklick und eines mit abweichender Menge erfassen, „Nicht bewertet“ mit Begründung, Menge 0, Fortschritt und Sprung, abschließen mit Hinweis, als Manager wieder öffnen und löschen, Netz weg (Browserwerkzeug), Sitzung ablaufen lassen; Zitate stimmen mit der Sprachdatei überein.
- **AC5 – Gegenprobe und Aufräumen:** Given der Gesamtlauf, Then wird er mit einem absichtlich eingebauten Fehler in einer Kopie rot (`scripts/smoke/README.md`, Gegenprobe), und nach dem Lauf bleibt kein Mandant des Laufs zurück (die Kaskade aus US-4.10, US-4.12, US-4.15 löscht Prüfungen mit).
- **AC6 – Protokoll:** Etappenprotokoll nennt je Welle Zeit, Aufträge, Volllauf (Zahl, Ergebnis), Review-Befunde, im Browser gefundene Mängel und die Messung „Sandbox fängt Fehler vor dem Browser?“; `INDEX.md` führt alle Stories mit Status; am Etappenende laufen einmal die Startup-Tests und der volle Docker-Lauf (T3), danach Prüfung der `AGENTS.md` und Retrospektive (AGENTS.md, „Abschluss groesserer Aufgaben“).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T4 | Gesamtlauf `run-isolated.ps1` (Ausgabedatei, `Ergebnis: n/n`) | ✖ offen |
| AC2 | T4 | Rauchtest „US-4.21 Klicks bis zur fertigen Prüfung“ | ✖ offen |
| AC3, AC4 | – | Dokumentenprüfung (README-Zitate gegen `de.json`, Textabgleich wie US-4.7); Abnahme durch den Auftraggeber | n. p. (manuell) |
| AC5 | T4 | Gegenprobe in Kopie (rot an erwartetem Schritt); Mandantenliste nach Lauf | ✖ offen |
| AC6 | – | Etappenprotokoll, `INDEX.md`, voller T3-Lauf einmal | n. p. (Dokument) |

## Annahmen und offene Fragen

- Die Abschnitte der Stories liegen bereits im Skript (je Story Teillauf); hier fällt nur die Einordnung an. Ein zweiter Abzug am Einsatzpunkt bleibt verworfen (Lehre E4 Teil 1).
- Der Auftraggeber bestätigt die Punkte aus AC3 einmal je Etappe; fehlende Bestätigung blockiert den Commit nicht (Abnahme ist ein separater Schritt).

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
