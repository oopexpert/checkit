# US-2.35: Layout-Feinschliff (Mandantenliste, Zuordnungsliste, Überschrift)

- **Status:** Ready
- **Etappe:** E2 Mandanten und Schema (Nachtrag aus der Abnahme)
- **Priorität:** Should – drei kleine Darstellungsmängel aus der Abnahme.
- **Abhängigkeiten:** US-2.9 (Mandantenliste), US-2.12/2.15 (Zuordnungsliste)
- **Größe:** klein (Frontend, CSS, wenige Tests, ein Rauchtest-Abschnitt)
- **Parallelisierbar mit:** US-2.32 Backend; nicht mit anderen Frontend-Stories dieser Welle (`base.css`, `smoke.mjs`)

## Story

Als Benutzer möchte ich eine aufgeräumte Darstellung ohne doppelte Aktionen, mit klar getrennten Eintragsaktionen und einem unaufdringlichen Fokusrahmen an Überschriften, damit ich Fehlklicks vermeide und die Seiten ruhiger wirken.

## Scope

- IN: (a) Mandantenliste: im Leerzustand nur eine Aktion „Mandant anlegen“ (die feste Aktion oben; der zweite Link unter dem Hinweis entfällt); (b) Zuordnungsliste (Manager und Prüfer, Komponente `AssignmentPanel`): Zeilenaufbau mit Abstand zwischen Name, Marke „Neu zugeordnet“ und der Aktion „entziehen“; (c) Fokusrahmen der Seitenüberschrift umschließt nur den Text.
- OUT: Linkdarstellung und Hover (US-2.33); Kopfzeile (US-2.34).
- **Fortschreibung:** AC3 von US-2.9 verlangte die Aktion im Leerzustand; sie ist mit dieser Story zurückgenommen (die feste Aktion oben genügt). Der Komponententest und der Rauchtest-Schritt „US-2.9 Navigation, leerer Zustand…“ werden angepasst.

## Gilt

`S-A11Y` (Zielgröße mindestens 44 px, Fokusrahmen bleibt sichtbar), `S-FOKUS-SEITENWECHSEL` (Fokus bleibt auf der `h1`).

## Eigene Akzeptanzkriterien

- **AC1 – Eine Aktion:** Given keine Mandanten existieren, When der Administrator die Mandantenliste öffnet, Then gibt es genau **eine** Aktion „Mandant anlegen“ (oben, fest) und darunter den Hinweis „Noch keine Mandanten. Legen Sie den ersten Mandanten an.“ ohne weiteren Knopf.
- **AC2 – Zeilenaufbau der Zuordnungsliste:** Given ein Eintrag mit Marke „Neu zugeordnet“ und Aktion („Manager entziehen“ bzw. „Prüfer entziehen“), When die Liste angezeigt wird, Then stehen Name und Marke links, die Aktion rechts abgesetzt; zwischen den Rahmen von Marke und Aktion liegen mindestens 8 px, bei 320 px darf die Aktion unter den Namen umbrechen, ohne horizontalen Seitenscroll; ohne Marke klebt die Aktion nicht am Namen.
- **AC3 – Überschriftenrahmen:** Given die Seitenüberschrift hat den Fokus (nach Seitenwechsel), When der Fokusrahmen erscheint, Then umschließt er nur den Text der Überschrift (nicht die ganze Spaltenbreite) und bleibt mit mindestens 3 px Stärke und Kontrast sichtbar; die Überschrift bleibt Fokusziel (`tabIndex=-1`, nicht in der Tab-Reihenfolge).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T1 | `ClientsPage.test › zeigt im Leerzustand genau eine Aktion „Mandant anlegen“` | |
| AC1 | T4 | Rauchtest: „US-2.9 Navigation, leerer Zustand…“ angepasst (genau ein Link „Mandant anlegen“) | |
| AC2 | T1 | `AssignmentPanel.test › Zeile mit Marke und Aktion: Struktur und Klassen` (Aufbau; Abstand ist visuell) | |
| AC2 | T4 | Rauchtest: „US-2.35 Zuordnungsliste: Abstand zwischen Marke und Aktion mindestens 8 px, bei 320 px kein Seitenscroll“ (Rahmen per `getBoundingClientRect`) | |
| AC3 | T1/T4 | `styles.test › .page-heading hat fit-content`; Rauchtest: Breite der fokussierten `h1` kleiner als die Breite des Inhaltsbereichs und Fokus liegt auf `h1` | |
| S-A11Y, S-FOKUS-SEITENWECHSEL | T1/T4 | bestehende axe- und Fokustests unverändert grün | |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 18:52 | Aus Abnahmebefunden 1, 2 und Überschriftenrahmen |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | – |
| Zeilen der Story-Datei | – |
| Eigene AC | 3 |
| Standardkriterien | 2 |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
