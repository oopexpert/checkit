# US-4.7: „Standardmenge“ statt „Maximalwert“

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Vorarbeit für Teil 2
- **Priorität:** Must – Entscheidung F-E4-10: Der Wert am Prüfmerkmal ist nur ein Vorschlag für die Menge in der Prüfung.
- **Abhängigkeiten:** US-3.11, US-4.1/4.2 (Kopie der Version); [entscheidungen.md](entscheidungen.md) F-E4-10, V-E4-9
- **Größe:** groß (ca. 59 Dateien nennen den Begriff; rein mechanische Umbenennung ohne neue Fachlogik; Review: Migration, Vollständigkeit)
- **Parallelisierbar mit:** keine

## Story

Als Manager möchte ich den Vorgabewert am Prüfmerkmal „Standardmenge“ nennen, damit klar ist, dass er in der Prüfung überschrieben werden kann.

## Scope

- IN: Oberflächentexte, Glossar (Strategie, Masterplan), README-Demos, Rauchtest-Texte, API-Feld und Fehlercodes, Code-Bezeichner und Datenbankspalten (Entwurf `check_element.max_value` und Kopie `release_check_element.max_value` zu `default_quantity`) einheitlich von „Maximalwert/maxValue/max_value“ auf „Standardmenge/defaultQuantity/default_quantity“; Migration V17 (reiner `RENAME COLUMN`, Constraint-Namen eingeschlossen).
- OUT: Verhalten, Wertebereich (größer 0, höchstens 1.000.000, höchstens 6 Nachkommastellen, Dezimalkomma) und Berechnungen bleiben unverändert; der Begriff „Menge“ in der Prüfung entsteht erst in Teil 2.

## Gilt

`S-I18N`, `S-A11Y` (unverändert), Frontend-Fehlercodes exakt wie Backend (`MAX_VALUE_*` wird `DEFAULT_QUANTITY_*`, auf beiden Seiten gleichzeitig).

## Eigene Akzeptanzkriterien

- **AC1 – Texte:** Given alle Seiten und Meldungen, Then kommt „Maximalwert“ (in jeder Schreibweise) nirgends mehr vor, stattdessen „Standardmenge“; Plural, Einzahl, Meldungen („Die Standardmenge muss größer als 0 sein.“) und Hilfetexte lesen sich grammatisch korrekt.
- **AC2 – Verhalten unverändert:** Given Prüfmerkmale mit und ohne Wert (auch Dezimalwert), Then verhalten sich Anlegen, Ändern, Entfernen, Vorschau der notwendigen Bewertungen, Freigabe und Kopie wie vorher; vorhandene Daten behalten ihre Werte.
- **AC3 – Versionen unverändert:** Given eine freigegebene Version, Then ändern sich Inhalt und Prüfsumme der Version durch die Umbenennung nicht (kein Hinweis „geändert“ allein durch das Update).
- **AC4 – Migration:** Given eine Datenbank mit V1 bis V16, When V17 läuft, Then sind beide Spalten umbenannt, Constraints und Werte bleiben, die Migration ändert keine Daten.
- **AC5 – Dokumentation:** Glossar (`strategy.md`), README-Demos und Rauchtest-Beschreibungen nennen „Standardmenge“; die Story-Historie bis einschließlich US-4.6 bleibt unverändert.

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T1 (Frontend), T4 | `i18n.test` (Suche nach „Maximalwert“ in `de.json` leer), betroffene Komponenten-/Sandboxtests; Rauchtest-Texte | ✔ grün |
| AC2 | T1, T2 | alle bestehenden Tests der Prüfmerkmale (angepasst), `RequiredRatings*Test` | ✔ grün |
| AC3 | T1 | `ContentDigestTest` (kanonische Form unverändert, Digest-Beispiel stabil); Rauchtest-Abschnitt US-4.2 | ✔ grün |
| AC4 | T3 | `FlywayMigrationsIT` (bestehende Methode erweitert), `MigrationRulesTest` (Dateiliste V17) | ✔ grün |
| AC5 | – | Textsuche im Repo (ohne Story-Historie), `de.json`-Abgleich der README-Zitate | ✔ grün |

## Annahmen und offene Fragen

- Fehlercodes und JSON-Feld werden mit umbenannt (Konsistenz Code/UI), alte Namen entfallen (Greenfield, keine externen Clients).
- Aufträge: B (Migration, Backend, Tests), F (Frontend, Sandbox, Texte), D (Rauchtest, READMEs, Glossar); ein Volllauf am Ende der Welle (US-4.5 bis 4.7).
- Review (eine Runde, schlank): Vollständigkeit der Umbenennung und der Migration.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus F-E4-10 |
| In Progress (**Beginn**) | 2026-12-10 12:40 | |
| Done (**Commit**) | 2026-12-10 13:38 | Volllauf der Welle US-4.5 bis 4.7: 205/205 (zweiter Lauf; erster 194/205 durch falsche feste Zahlen im Skript); Review durch Orchestrator-Grep ersetzt (mechanisch) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | ca. 1 h 20 (12:40 bis 2026-12-10 13:38), davon Backend/Frontend parallel ca. 15 Min, Doku/Smoke ca. 20 Min, Volllauf 2 x 6 Min, Diagnose 10 Min |
| Zeilen der Story-Datei | |
| Eigene AC | 5 |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben | 4 (B, F parallel, D, Diagnose) |
| Im Browser gefundene Mängel | 0 echte; 1 Skriptfehler (feste Zahlen im Mandantendialog) |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (auch 0) | 0 berichtet |
| Zeit je Phase | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle) | Backend 427, IT 10, Server-Lauf 1; Frontend 665; Rauchtest-Teillaeufe ca. 8 (Dev), Volllauf 2 (194/205, 205/205); Gegenproben keine (mechanische Umbenennung, Digest gepinnt) |
