# Etappenprotokoll E3: Prüfprofile und Qualitätsmerkmale

Auftrag des Auftraggebers (2026-12-08): E3 planen und umsetzen. E2 ist abgenommen (Nachbesserungen US-2.31 bis 2.35 abgenommen); F2 entschieden: **alle Benutzer außer `security_admin` dürfen Prüfer werden** (Ist-Zustand: die Kandidatenliste filtert nur `security_admin`, `InspectorHttpSliceTest` Zeile 94 belegt es; keine Änderung nötig). Das Logo ist ganz nach hinten gestellt (Backlog).

## Planung (2026-12-08, 23:00 bis 00:00)

| Dokument | Inhalt |
|---|---|
| [altsystem-profil-modell.md](altsystem-profil-modell.md) | Fachrecherche im Altsystem, 13 Fragen F-E3-1 bis F-E3-13: **alle Empfehlungen sind Auftraggeberentscheidung** (Standard, wenn der Auftraggeber nicht widerspricht) |
| [design.md](design.md) | Technisches Design (E1 bis E15): V11 bis V13, API unter `/api/clients/{client}/profiles`, Matrix, Vorschau, Löschkaskade, Blockaden, Teststrategie, Arbeitspakete, Risiken |
| [story-schnitt.md](story-schnitt.md) | Schnitt in 10 Stories (4 groß, 3 mittel, 3 klein), Wellenvorschlag, Konfliktstellen |
| `US-3.1` bis `US-3.10` | Stories nach Vorlage mit Prüfungstabelle (Ebene T1 bis T4) |

**Gate (Orchestrator):** (1) Stories enthalten keine Trivialitäten als T3 (geprüft: T3 nur bei Migration/Unique-Race, zusammengesetzten Fremdschlüsseln, Kaskadentransaktion, Mandantenfilter der neuen SQL). (2) Abweichungen zwischen PO und Architekt abgeglichen: Adressen `profiles` statt `check-profiles` (Design gewinnt); Mehrfachblockade in US-3.6 als **eine Antwort mit `totals`** (Design E9) statt zweistufigem Aufräumen. (3) Die Annahme der Stories „ohne Anpassung 500 zwischen 3.5 und 3.6“ ist durch den Code widerlegt (Design B2/B3): 409 mit leerer Liste; US-3.5 ergänzt nur Test und zentralen Rückfalltext. (4) Glossar um „Notwendige Bewertung“ und „Nicht abgedecktes Prüfobjekt“ ergänzt (`strategy.md`).

**Offene Rückfrage an den Auftraggeber (Standard gesetzt, kein Stopp):** Die notwendigen Bewertungen hängen nur von Kategorie und Qualitätsmerkmalen ab, nicht davon, ob für das Prüfobjekt ein Prüfmerkmal existiert (Verhalten des Altsystems, US-3.7). Fachlich ungewöhnlich; falls anders gewünscht, wird US-3.7 vor der Umsetzung angepasst.

## Umsetzung

| Story | Status | Commit | Anmerkung |
|---|---|---|---|
| US-3.1 bis US-3.10 | Ready | – | Umsetzung folgt in der Reihenfolge des Schnitts (Backend nacheinander, Backend und Frontend wo möglich parallel) |

Regeln dieser Etappe: Zeit je Auftrag mit `Get-Date` messen; Rauchtests nur über `scripts/smoke/run-isolated.ps1` (Projekt `checkitsmoke`), Abfrage in kurzen Schritten (höchstens 100 s), Abbruch nach 6 Minuten ohne `Ergebnis:`; Frontend-Aufträge starten, sobald der Backend-Vertrag per Slice-Test steht.

## Rauchtest-Abzug (Nicht-Story, 2026-12-09, auf Anweisung des Auftraggebers)

Werkzeug für die Entwicklung: `run-isolated.ps1 -Snapshot <Name>` erzeugt im Volllauf einen Datenbankabzug (vor „Aufräumen und Mandant löschen“), `restore-snapshot.ps1` spielt ihn in das Projekt `checkitdev` ein (Flyway migriert vorwärts), `smoke.mjs --only <Präfix> --login <Konto>` führt nur die eigenen Schritte aus. Anleitung und Grenzen: `scripts/smoke/README.md`, Abschnitt „Entwicklung mit Abzug“. Gemessen: Volllauf ca. 153 s, Einspielen ca. 22 s, Teilschritt ca. 7 s. Die Regel „mindestens vier Gesamtläufe“ (AGENTS.md, Lehren E2 Nr. 4) wurde für diese Aufgabe auf Anweisung des Auftraggebers ausgesetzt; tatsächlich liefen drei Volllaeufe (ein sporadischer Fehler im Schritt „US-2.32 Startseite listet zuletzt bearbeitete Objekte“: das Skript wartete nur auf die Überschrift statt auf einen Eintrag; behoben, Lauf danach 136/136). Ab jetzt gilt für Entwicklungsaufträge: nicht den Volllauf fahren, sondern ab Abzug nur die eigenen Schritte; der Volllauf bleibt einmal je Welle Pflicht und erzeugt den Abzug neu.
