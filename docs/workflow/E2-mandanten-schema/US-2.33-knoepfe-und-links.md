# US-2.33: Knöpfe und Links – Hover, Unterstreichung, Lesbarkeit

- **Status:** Ready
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
| AC1 | T1 | `styles.test › sekundärer Knopf im Hover: Kontrast Schrift auf Hintergrund mindestens 4,5:1` und Regelreihenfolge/Spezifität | |
| AC1 | T4 | Rauchtest: „US-2.33 Hover sekundärer Knopf bleibt lesbar“ (Maus über „Abbrechen“, berechnete Schrift- und Hintergrundfarbe unterscheiden sich, Kontrast mindestens 4,5:1) | |
| AC2 | T1 | `styles.test › Inhaltslinks: Farbe, :visited gleiche Farbe, Hover` (Regeltext) und Kontrast von `--color-action` und `--color-action-hover` auf Hintergrund und `--color-surface` | |
| AC2 | T4 | Rauchtest: „US-2.33 Link-Hover“ (berechnete Farbe und Linienstärke ändern sich beim Hover) | |
| AC3 | T1/T4 | `styles.test › text-decoration-skip-ink: none`; Rauchtest: berechneter Stil `textDecorationSkipInk` ist `none` am Link „Prüfmerkmaltypen“ | |
| AC4 | T1 | `styles.test › Ausnahmen für .button, .app-brand, .skip-link` | |
| S-A11Y | T1 | bestehende axe-Tests unverändert grün | |

## Annahmen und offene Fragen

- Besuchte Links lassen sich per Skript nicht prüfen (Browser verbergen den Besuchsstatus in `getComputedStyle`); die Regel wird deshalb im Regeltext des Stylesheets geprüft.
- Die Navigationsleiste erhält ihre eigene Darstellung in US-2.34; bis dahin darf die Navigation durch die neue Linkregel nicht verändert werden (AC4/Abgrenzung auf `.app-nav`).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 18:52 | Aus Abnahmebefunden 3, 4 und Wunsch 6 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | – |
| Zeilen der Story-Datei | – |
| Eigene AC | 4 |
| Standardkriterien | 1 |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
