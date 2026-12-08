# US-2.31: Willkommensseite statt leerer Startseite

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema (Nachtrag aus der Abnahme)
- **Priorität:** Should – die Startseite zeigt nur „Start“; der Auftraggeber wünscht eine einladende Seite mit Bild und kurzer Erklärung (2026-12-08).
- **Abhängigkeiten:** US-1.1 bis US-1.3 (Startseite, Anwendungsrahmen)
- **Größe:** klein (nur Frontend: Seite, Sprachdatei, Tests, ein Rauchtest-Abschnitt)
- **Parallelisierbar mit:** keine (Konfliktstellen: `base.css`, Sprachdatei; US-2.32 baut auf dieser Seite auf)

## Story

Als angemeldeter Benutzer möchte ich nach der Anmeldung eine ansprechende Startseite sehen, die kurz erklärt, was CheckIt ist, damit ich mich willkommen fühle und weiß, wofür die Anwendung dient.

## Scope

- IN: `StartPage` mit Überschrift „Willkommen bei CheckIt“ (bleibt die `h1`), einem erklärenden Satz und einer dekorativen Grafik (eigene Inline-SVG, keine externe Datei); Sprachdatei; Anpassung der Tests, die die Überschrift „Start“ erwarten; Rauchtest-Abschnitt.
- OUT: Liste der zuletzt bearbeiteten Objekte (US-2.32); Schaltflächen oder Schnellzugriffe; Logo oder Foto (derzeit nicht vorhanden, später austauschbar); rollenabhängige Texte.

## Gilt

`S-FOKUS-SEITENWECHSEL` (Fokus bleibt auf der `h1`), `S-I18N` (alle Texte über Schlüssel in der Sprachdatei), `S-A11Y` (Kontrast wie übrige Seiten, keine Animation, Grafik für Screenreader ausgeblendet).

## Eigene Akzeptanzkriterien

- **AC1 – Inhalt:** Given ein angemeldeter Benutzer (jede Rolle, Passwort bereits geändert), When die Startseite (`/`) angezeigt wird, Then erscheinen die `h1` „Willkommen bei CheckIt“, darunter der Satz „CheckIt macht die Qualität Ihrer Reinigung prüfbar: Prüfschemata festlegen, Prüfungen durchführen, Ergebnisse auswerten.“ und eine Grafik. Dokumenttitel und Navigationspunkt heißen weiterhin „Start“ („Start - CheckIt“).
- **AC2 – Grafik:** Given die Startseite, When ein Screenreader sie liest, Then wird die Grafik nicht vorgelesen (rein dekorativ, `aria-hidden`), enthält keinen Text und hängt von keiner externen Datei ab.
- **AC3 – Layout:** Given die Startseite, When sie bei normaler Breite angezeigt wird, Then stehen Text und Grafik nebeneinander (Text links); When die Breite 320 px beträgt, Then steht die Grafik über dem Text und es gibt keinen horizontalen Seitenscroll.
- **AC4 – Fokus:** Given die Anmeldung oder der Passwortwechsel führt zur Startseite, When sie erscheint, Then liegt der Fokus auf der `h1` (wie bisher).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T1 | `StartPage.test › zeigt Willkommensüberschrift, Satz und Grafik` | geprüft |
| AC2 | T1 | `StartPage.test › blendet die Grafik für Screenreader aus` | geprüft |
| AC3 | T4 | Rauchtest: „US-2.31 Startseite: Text und Grafik, 320 px“ (Lauf: Desktop Text links, Grafik rechts, 320 px: kein Seitenscroll, Grafik unten bei 525 px über dem Text oben bei 653 px) | geprüft |
| AC4 | T1, T4 | bestehende Tests `LoginPage.test › … Fokus` (auf neuen Text angepasst); Rauchtest-Schritt „Startseite nach Passwortwechsel“ und der neue Schritt (Fokus auf der `h1`) | geprüft |
| S-FOKUS-SEITENWECHSEL | T1 | wie AC4 | geprüft |
| S-I18N | T1 | Sprachdatei-Vollständigkeitstest (bestehend), Frontend 476/476 | geprüft |
| S-A11Y | T1 | `StartPage.test › besteht axe ohne Barrierefreiheitsverstöße` | geprüft |

## Annahmen und offene Fragen

- Annahme: Der Satz verspricht auch Prüfen und Auswerten, was erst in E4/E5 folgt; der Auftraggeber hat den Text ausdrücklich bestätigt (2026-12-08).
- Annahme: Eigene Grafik, dezent in den Projektfarben (Klemmbrett mit Häkchen); austauschbar, sobald ein Logo vorliegt.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 18:25 | Aus Auftraggeberwunsch, Texte und Grafik bestätigt |
| In Progress (**Beginn**) | 2026-12-08 18:26 | Auftrag an Frontend-Entwickler (zunächst abgebrochen, dann nach Neuzuschnitt der Welle um 19:29 beauftragt) |
| Done (**Commit**) | siehe `git log` | Rauchtest 129/129 (Entwickler, ein Lauf), eigene Läufe: Frontend 476/476, typecheck, build |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 19:29 (Neuzuschnitt), Commit siehe `git log` (ein Auftrag, Entwicklerlauf bis 19:37) |
| Zeilen der Story-Datei | ca. 60 |
| Eigene AC | 4 |
| Standardkriterien | 3 |
| Agentenübergaben | 1 Auftrag |
| Im Browser gefundene Mängel | 0 |
| Laufzahlen | Entwickler npm 3 (Grenze 3 eingehalten), Rauchtest 1 (Grenze 2); Orchestrator 1 x typecheck/test/build; Gesamtlauf Rauchtest folgt am Wellenende |
