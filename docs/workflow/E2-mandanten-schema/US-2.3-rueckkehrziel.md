# US-2.3: Strengeres Rückkehrziel nach Anmeldung (T-F2)

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema (Enabler, verhaltensneutral für gültige Ziele)
- **Priorität:** Should – kleine Härtung, bevor E2 viele Zieladressen (Mandanten, Schema) erzeugt.
- **Abhängigkeiten:** keine
- **Größe:** klein (Frontend)
- **Parallelisierbar mit:** US-2.1, US-2.2 (Konfliktstelle `LoginPage.tsx`: nur der Import der Funktion)

## Story

Als Entwicklerteam möchten wir, dass nur lokale, sinnvolle Rückkehradressen nach der Anmeldung angesteuert werden und alles andere auf `/` fällt, damit keine manipulierte Adresse und keine Anmeldeschleife entsteht.

## Scope

- IN: Anlass: `safeReturnPath` (voraussichtlich `auth/guards.tsx`, genutzt von `RequireAnonymous` und `LoginPage`) verwirft nur Nicht-String, fehlenden Anfangsschrägstrich, `//` und `/\` am Anfang; Steuerzeichen, Backslash an anderer Stelle und Ziele auf `/login` (Schleife) werden nicht geprüft. Die Rückkehradresse enthält schon Pfad, Query und Fragment (`RequireAuth` baut sie so); der Erhalt des Fragments ist nur nicht getestet.
- OUT: Rückkehr bei ausstehendem Passwortwechsel (bleibt: Ziel wird ignoriert, US-1.3), neue Seiten.

## Gilt

`S-AUTH` (anonym → Anmeldung mit Rückkehradresse)

## Eigene Akzeptanzkriterien

- **AC1 – Ungültige Ziele:** Given ein Rückkehrziel, das ein Nicht-String, leer, ohne Anfangsschrägstrich, absolut (`https:`, `javascript:`), protokollrelativ (`//…`), mit Backslash oder mit Steuerzeichen/Tab/Zeilenumbruch ist, When die Anmeldung gelingt oder ein angemeldeter Benutzer `/login` aufruft, Then landet er auf `/`.
- **AC2 – Schleife:** Given das Ziel ist `/login` (auch mit Query, Fragment oder abschließendem Schrägstrich), When die Anmeldung gelingt, Then landet er auf `/`.
- **AC3 – Gültige Ziele bleiben:** Given ein lokaler Pfad mit Query und Fragment (z. B. `/users?sort=name#list`), When die Anmeldung gelingt, Then wird genau diese Adresse inklusive Fragment angezeigt.
- **AC4 – Eine Regel:** Given Anmeldeseite und Umleitung angemeldeter Benutzer, When sie das Ziel auswerten, Then nutzen beide dieselbe Funktion (kein zweiter Prüfpfad).

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | `guards.test › leitet anonym auf /login und bewahrt die Rueckkehradresse`; `guards.test › leitet angemeldete Benutzer von /login zum sicheren Ziel oder /`; `LoginPage.test › AC1: ignoriert die Rueckkehradresse bei ausstehendem Passwortwechsel` | bestanden; Teil des Frontend-Gesamttests |
| AC1 | `returnPath.test › verwirft %s zu /` (Tabelle mit 16 Werten: Nicht-Strings, leer/relativ, HTTPS-/JavaScript-/Protokoll-relative URLs, Backslash am Anfang/im Pfad, Tabulator, Zeilenumbruch, Steuerzeichen); `guards.test › weist unsicheres Ziel %s ab` | bestanden; Tabelle als gezielter Test und im Gesamttest |
| AC2 | `returnPath.test › verwirft die Anmeldeschleife %s zu /` (5 Werte inkl. Query, Fragment und abschließendem Schrägstrich) | bestanden; Tabelle als gezielter Test und im Gesamttest |
| AC3 | `returnPath.test › behaelt das lokale Ziel %s unveraendert`; `guards.test › erhaelt lokalen Pfad samt Query und Fragment`; `LoginPage.test › AC10: Anmeldung leitet an die sichere lokale Rueckkehradresse weiter` (Query und Fragment) | bestanden; gezielter Login-/Guard-Test sowie Gesamttest |
| AC4 | `LoginPage.test › nutzt dieselbe Zielprüfung wie die Umleitung` (Funktionsidentität zwischen Login und Guard) | bestanden; Gesamttest |
| Browser | Nach Abmeldung geschützte Adresse `/users?x=1#y` direkt aufrufen, mit neuem Administratorpasswort anmelden und Ziel exakt vergleichen | Hauptlauf auf frischem Stack 15/15 grün; Gegenprobe mit immer `/` gab am Rückkehrschritt erwartungsgemäß rot, unveränderte Kopie 15/15 grün. |

## Annahmen und offene Fragen

- Eine manipulierte `from`-Angabe lässt sich im Browser nicht ohne Eingriff in den Verlauf erzeugen; deshalb prüft der Rauchtest nur den guten Pfad (AC3), die Ablehnungen sind n. p. im Browser (Unit-Tabelle).
- Die gemeinsame Zielprüfung liegt in `auth/returnPath.ts`; Guards und Login importieren dieselbe Funktion. Der bestehende öffentliche Import über `auth/guards.tsx` bleibt erhalten.
- Backslash und rohe ASCII-/C1-Steuerzeichen werden an jeder Stelle verworfen; URL-encoded Zeichen werden nicht dekodiert und Query/Fragment gültiger lokaler Ziele unverändert bewahrt.
- Rauchtest und Gegenprobe: siehe Prüfungstabelle. Manipulierte `from`-Angaben und ungültige Ziele bleiben im Browser nicht abgedeckt; ihre Ablehnung wird durch Unit-Tests geprüft.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeit T-F2 |
| In Progress (**Beginn**) | 2026-12-06 14:30 | Welle 1, parallel mit den Nachbarstories |
| Done (**Commit**) | 2026-12-06 15:28 | Zeit laut `git log`; Zusammenfassung im Etappenprotokoll |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit - Beginn) | ca. 58 Minuten Wellenzeit (3 Stories parallel, inkl. Review/Nachbesserung und Rauchtest-Erweiterung; nicht je Story trennbar) |
| Zeilen der Story-Datei | 64 |
| Eigene AC | 4 |
| Standardkriterien (Kennungen unter Gilt) | 1 |
| Agentenuebergaben (Auftraege) | 2 |
| Im Browser gefundene Maengel | 0 |
