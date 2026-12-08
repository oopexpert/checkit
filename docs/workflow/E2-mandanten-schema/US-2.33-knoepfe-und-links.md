# US-2.33: Knöpfe und Links – Hover, Unterstreichung, Lesbarkeit

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema (Nachtrag aus der Abnahme)
- **Priorität:** Must (Hover „Abbrechen“ unlesbar, betrifft fast alle Seiten) / Should (Linkgestaltung)
- **Abhängigkeiten:** keine
- **Größe:** klein (nur CSS, `styles.test.ts`, ein Rauchtest-Abschnitt)
- **Parallelisierbar mit:** US-2.32 Backend (keine gemeinsamen Dateien); nicht mit US-2.31, 2.34, 2.35 (alle ändern `base.css`)

## Story

Als Benutzer möchte ich, dass sekundäre Knöpfe beim Darüberfahren lesbar bleiben und Links zeitgemäß, aber erkennbar dargestellt werden, damit ich sicher bedienen kann und die Anwendung nicht veraltet wirkt.

## Scope

- IN: Hover-Zustand von `.button--secondary`; Darstellung der Inhaltslinks (Unterstreichung, besuchte Links, Hover); Kontrastprüfung der beteiligten Farbkombinationen.
- OUT: Navigationsleiste und Kontomenü (US-2.34); Abstände in Listen (US-2.35).

## Gilt

`S-A11Y` (Kontrast mindestens 4,5:1 in jedem Zustand, Fokusrahmen bleibt sichtbar, keine Information nur durch Farbe).

## Eigene Akzeptanzkriterien

- **AC1 – Hover sekundärer Knopf:** Given ein sekundärer Knopf oder Link mit Knopfdarstellung („Abbrechen“, „Zur Liste“ u. a.), When der Mauszeiger darüber steht, Then bleibt der Text lesbar: heller Hintergrund, Schrift und Rand in `--color-action-hover`, Kontrast mindestens 4,5:1; Ruhe-, Fokus- und deaktivierter Zustand bleiben unverändert. Ursache war die Regelreihenfolge (`.button:hover` überschrieb den Hintergrund der Sekundärvariante bei gleicher Spezifität); die Lösung benennt die Spezifität ausdrücklich (wie bei `.button--danger`).
- **AC2 – Inhaltslinks:** Given ein Link in Seiteninhalt (Tabellen, Rückwege, Bereichslinks; nicht Navigation, nicht Knopf, nicht Überspringen-Link), When er angezeigt wird, Then ist er in `--color-action` mit dünner Unterstreichung und Abstand zur Schrift dargestellt, besuchte Links haben **dieselbe** Farbe (kein Violett), When der Mauszeiger darüber steht, Then wechselt die Farbe zu `--color-action-hover` und die Unterstreichung wird dicker.
- **AC3 – Geschlossene Unterstreichung:** Given ein unterstrichener Link mit Unterlängen („Prüfmerkmaltypen“), When er angezeigt wird, Then ist die Linie durchgehend (kein Aussparen an „y“ und „p“, kein „Punkt“ zwischen den Buchstaben).
- **AC4 – Abgrenzung:** Given Links mit Knopfdarstellung (`a.button`), die Marke („CheckIt“ in der Kopfzeile) und der Überspringen-Link, When die Link-Regeln gelten, Then bleiben diese unverändert (keine Unterstreichung, Farben nach den Knopfregeln).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T1 | `styles.test › sekundaerer Button behaelt im Hover helle Flaeche und lesbare Aktionsfarbe mit hoeherer Spezifitaet` (Regeltext, Spezifität, Kontrast) | geprüft |
| AC1 | T4 | Rauchtest: „US-2.33 Hover sekundärer Knopf bleibt lesbar“ (Lauf: 8,68:1, Text und Fläche verschieden; Gegenprobe mit altem CSS: rot) | geprüft |
| AC2 | T1 | `styles.test › Inhaltslinks sind unterstrichen, besuchen/hovern konsistent und lassen Navigation sowie Knopflinks aus` (Regeltext inkl. `:visited`, Kontraste der Tokens) | geprüft |
| AC2 | T4 | Rauchtest: „US-2.33 Link-Hover und geschlossene Unterstreichung“ (Farbe `rgb(11, 92, 173)` → `rgb(8, 70, 127)`; Gegenprobe mit altem CSS: rot, Standardblau `rgb(0, 0, 238)`) | geprüft |
| AC3 | T1/T4 | `styles.test` (gleicher Test, `text-decoration-skip-ink: none`); Rauchtest: „US-2.33 Link-Hover und geschlossene Unterstreichung“ (`skip-ink=none`; Gegenprobe: `auto`) | geprüft |
| AC4 | T1 | `styles.test › Inhaltslinks … lassen Navigation sowie Knopflinks aus` | geprüft |
| S-A11Y | T1 | bestehende axe-Tests unverändert grün (Frontend 473/473) | geprüft |

## Annahmen und offene Fragen

- Besuchte Links lassen sich per Skript nicht prüfen (Browser verbergen den Besuchsstatus in `getComputedStyle`); die Regel wird deshalb im Regeltext des Stylesheets geprüft.
- Die Navigationsleiste erhält ihre eigene Darstellung in US-2.34; bis dahin darf die Navigation durch die neue Linkregel nicht verändert werden (AC4/Abgrenzung auf `.app-nav`).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 18:52 | Aus Abnahmebefunden 3, 4 und Wunsch 6 |
| In Progress (**Beginn**) | 2026-12-08 18:53 | gemeinsamer Auftrag mit US-2.35 |
| Done (**Commit**) | siehe `git log` | gemeinsamer Commit mit US-2.35; Rauchtest 128/128, Gegenprobe mit altem CSS: vier neue Schritte rot |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 18:53, Commit siehe `git log` (gemeinsam mit US-2.35; davon Entwicklerauftrag bis 19:09, Orchestratorprüfung und zwei Gegenprobenläufe danach) |
| Zeilen der Story-Datei | ca. 70 |
| Eigene AC | 4 |
| Standardkriterien | 1 |
| Agentenübergaben | 1 Auftrag (Frontend, gemeinsam mit US-2.35) |
| Im Browser gefundene Mängel | 0 Anwendungsmängel; 1 Testmangel („Schutz ohne Test“, siehe US-2.35, Überschriften-Schritt) |
| Laufzahlen | Entwickler npm 6 (Grenze 3 überschritten, Ursache: zwei Korrekturen vor dem Abschlusslauf); Orchestrator 1 x typecheck/test/build, 2 x Rauchtest-Gesamtlauf auf eigenem Projekt `checkitsmoke`, 2 x Gegenprobenlauf in Kopie |
