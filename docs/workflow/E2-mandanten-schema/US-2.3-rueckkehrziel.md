# US-2.3: Strengeres Rückkehrziel nach Anmeldung (T-F2)

- **Status:** Draft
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
| S-AUTH | bleibt grün: `guards.test › leitet anonym auf /login und bewahrt die Rueckkehradresse`, `… › leitet angemeldete Benutzer von /login zum sicheren Ziel oder /`; `LoginPage.test › AC1: ignoriert die Rueckkehradresse bei ausstehendem Passwortwechsel` | |
| AC1 | `guards.test › weist unsicheres Ziel %s ab` bleibt; neu `returnPath.test › verwirft %s zu /` (Tabelle: `https://evil.example`, `javascript:alert(1)`, `//evil.example`, `/\evil`, `/\t/evil`, `/a\nb`, `relative`, leer, `undefined`, Zahl) | |
| AC2 | neu `returnPath.test › verwirft /login, /login?x=1, /login#a, /login/ zu /` | |
| AC3 | `guards.test › erhaelt lokalen Pfad samt Query und Fragment`; neu `returnPath.test › behält Pfad, Query und Fragment`; `LoginPage.test › AC10: Anmeldung leitet an die sichere lokale Rueckkehradresse weiter` | |
| AC4 | neu `LoginPage.test › nutzt dieselbe Zielprüfung wie die Umleitung` (gleiche Eingabetabelle über beide Wege); Rauchtest: Schritt „Anmeldung nach Direktaufruf `/users` → `/users`, Fokus auf `h1`, Titel gesetzt“ (nach dem Abmelden mit dem neuen Administratorpasswort) | |

## Annahmen und offene Fragen

- Eine manipulierte `from`-Angabe lässt sich im Browser nicht ohne Eingriff in den Verlauf erzeugen; deshalb prüft der Rauchtest nur den guten Pfad (AC3), die Ablehnungen sind n. p. im Browser (Unit-Tabelle).
- Ob die Funktion in eine eigene Datei (`auth/returnPath.ts`) wandert, entscheidet der Entwickler; `guards.test` behält dann nur die Routentests.
- Rauchtest: Gegenprobe mit absichtlich falschem Ziel vor Abschluss.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 14:30 | Aus Vorarbeit T-F2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
