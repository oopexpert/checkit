# US-3.11: Maximalwert als Dezimalzahl (Vorarbeit vor E4, Nachtrag zu E3)

- **Status:** Done
- **Etappe:** E3 Prüfprofile und Qualitätsmerkmale (Nachtrag; Vorarbeit vor E4, Auftraggeber 2026-12-09)
- **Priorität:** Must – Mengen und Bewertungen sind Dezimalzahlen (Flächen in m², Vorgabe in `roadmap.md`, „Vorgaben für E4“); die Stammdaten sollen später nicht noch einmal umgebaut werden.
- **Abhängigkeiten:** US-2.24 (Prüfmerkmale), US-3.7 (Vorschau); Migration `V14`
- **Größe:** mittel (Backend, Review wegen Migration, Frontend mit Rauchtest-Abschnitt)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `MaxValue`, `CheckElement*`, `RequiredRatings*`, Sprachdatei, `smoke.mjs`)

## Story

Als Manager möchte ich den Maximalwert eines Prüfmerkmals als Dezimalzahl angeben (zum Beispiel 12,5 m²), damit Mengen nicht auf ganze Zahlen beschränkt sind und die Stammdaten für die Bewertungen in E4 nicht noch einmal umgebaut werden müssen.

## Scope

- IN: Maximalwert (der optionale Standard des Prüfmerkmals) als Dezimalzahl in Datenbank, Schnittstelle, Prüfmerkmal-Formularen und Vorschau; Eingabe mit Dezimalkomma; unveränderte Darstellung ganzer Zahlen.
- OUT: Umbenennung des Begriffs „Maximalwert“ (E4-Planung); Bewertungen und Prüfungen (E4); ein Hinweistext zu fehlenden Standards in der Vorschau (entfällt: die Gestaltung der Mengen-Eingabe in der Prüfung weist darauf hin, E4); Gewichtung (bleibt ganzzahlig 1 bis 10).

## Entscheidungen (Orchestrator, Auftraggeber 2026-12-09: „Dezimalstellen erst einmal ignorieren, wichtig ist nur, dass wir sie könnten“)

- **Technische Grenze:** höchstens **6 Nachkommastellen**. Das ist keine Fachregel, sondern verhindert, dass absurde Eingaben (0,0000…1 mit tausenden Stellen) als Datenbankfehler enden. Die Grenze steht nur in der Validierung, nicht im Spaltentyp: Sie lässt sich später ohne Migration anheben.
- **Spalte:** `numeric` ohne Genauigkeit (keine stille Rundung durch die Datenbank).
- **Eingabe in der Oberfläche:** Dezimalkomma; ein Punkt wird **nicht** akzeptiert, weil „1.000“ im Deutschen tausend bedeutet und still falsch gelesen würde.
- **Schnittstelle:** JSON-Zahl mit Punkt in Dezimalschreibweise; ohne überflüssige Nullen geschrieben (`12`, nicht `12.0`).
- **Obergrenze** 1.000.000 und „größer als 0“ bleiben.

## Gilt

`S-I18N` (neue Texte, Hilfetext), `S-A11Y` (Feldfehler, Fokus), `S-FOKUS-FEHLER`, `S-FEHLER-SERVER` (unverändert für die bestehenden Formulare); Rechte und CSRF ändern sich nicht (`S-AUTH`, `S-CSRF` unverändert).

## Eigene Akzeptanzkriterien

- **AC1 – Dezimalwert anlegen und ändern:** Given das Formular „Prüfmerkmal anlegen“ oder „Maximalwert ändern“, When „12,5“ eingegeben und gespeichert wird, Then steht der Eintrag als „Sauberkeit (m²) – Maximalwert 12,5“ in der Liste, die Schnittstelle erhielt die Zahl `12.5`, und nach dem Neuladen steht weiter 12,5; ganze Zahlen erscheinen unverändert („Maximalwert 12“, nicht „12,0“).
- **AC2 – Eingabeformat:** Given eine Eingabe mit Punkt („12.5“, „1.000“) oder Text („abc“), Then Feldfehler am Feld „Maximalwert“ „Geben Sie den Maximalwert als Zahl mit Komma an, zum Beispiel 12,5.“, Fokus im Feld, Eingabe bleibt, keine Anfrage; ein leeres Feld bleibt „ohne Maximalwert“.
- **AC3 – Wertebereich:** Given 0, −3, 1.000.001 oder eine Zahl mit mehr als 6 Nachkommastellen (Eingabe über die Schnittstelle), Then 422 `MAX_VALUE_OUT_OF_RANGE` am Feld `maxValue` (Parameter `max` und `maxDecimals`), Meldung „Der Maximalwert muss eine Zahl größer als 0 und höchstens 1.000.000 sein, mit höchstens 6 Nachkommastellen.“, nichts wird gespeichert oder gerundet.
- **AC4 – Zahlenform der Schnittstelle (ersetzt US-2.24 AC10):** Given die Schnittstelle, When `maxValue` gesendet wird als `12`, `12.5`, `12.50`, Then gültig; als `1e1` (Exponentschreibweise), `"5"`, `true`, `NaN` oder ein Objekt, Then 422 `MAX_VALUE_OUT_OF_RANGE`, nie eine stille Umdeutung; `null` oder fehlend beim Anlegen bleibt gültig (kein Maximalwert). `12`, `12.0` und `12.50`/`12.5` sind jeweils derselbe Wert: „Maximalwert ändern“ mit dem gleichen Wert in anderer Schreibweise ist kein Fehler und schreibt nichts (Version bleibt).
- **AC5 – Persistenz ohne Rundung:** Given `V14` auf einer Datenbank mit vorhandenen ganzzahligen Maximalwerten, Then bleiben sie unverändert (Wert und Version), ein Wert wie 12,125 wird exakt gespeichert und gelesen (kein Rundungsfehler), die Bereichsprüfung der Datenbank (größer 0, höchstens 1.000.000) bleibt als Constraint erhalten und liefert bei Verstoß `23514`, abgebildet wie bisher; die Antwort der Schnittstelle enthält `12` für 12,000 und `12.5` für 12,500.
- **AC6 – Vorschau:** Given ein Prüfmerkmal mit Maximalwert 12,5, Then zeigt die notwendige Bewertung in der Vorschau „Maximalwert 12,5“; ohne Maximalwert bleibt `maxValue` `null` („–“, „ohne Maximalwert“ wie bisher).
- **AC7 – Robustheit:** Given extreme Eingaben über die Schnittstelle (`1E+400`-ähnlich, `0.0000001`, sehr lange Ziffernfolgen), Then immer 422 `MAX_VALUE_OUT_OF_RANGE`, nie 500 und nie eine Datenbankausnahme.
- **AC8 – Hilfetext:** Given das Feld „Maximalwert (optional)“, Then lautet der Hilfetext „Zahl größer als 0, zum Beispiel die Anzahl der Fenster im Raum oder die Fläche. Dezimalstellen mit Komma, höchstens 6. Leer lassen, wenn es keinen Höchstwert gibt.“

## Prüfung

Ebenen nach `AGENTS.md`. Größe `mittel`: ein Backend-Auftrag, Review (Migration), Frontend mit Rauchtest-Abschnitt. **T3:** keine neue Klasse, keine neue Methode: die vorhandenen IT-Methoden werden um den Dezimalfall erweitert (`CheckElementRepositoryIT` für die Spalte, Constraint und Mandantenfilter unverändert; `RequiredRatingSourceIT` mit einer Zusicherung, weil ein zweiter Adapter dieselbe Spalte liest), `FlywayMigrationsIT` und `MigrationRulesTest` für `V14`. Die `startup`-Tests laufen nicht: der Diff ändert weder Verdrahtung noch Bootstrap noch `pom.xml`; Migration allein ist kein Anlass. `CheckElementRepositoryIT` hat in `HEAD` bereits vier `@Test`-Methoden; diese Struktur bleibt erhalten. Doppelte `maxValue`-Schlüssel lehnt der Maximalwert-Parser strikt ab (auch wenn beide Werte gültig sind), sodass kein Vorkommen still überschrieben wird. Gegenproben (höchstens zwei, Schutzmechanismus): (a) die Nachkommastellen-Grenze der Validierung entfernen, (b) den Exponent-Zweig der Zahlenform entfernen; je Einzeltestlauf, rot an der erwarteten Assertion.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1, AC2 | T1 (Frontend) | `CheckElementsSection › legt Dezimalwerte mit Komma an und lehnt Punkt sowie Text ohne Anfrage ab`, `› ändert Dezimalwert mit Komma, lehnt Punkt ab und zeigt die Eingabe formatiert vor`, `› erhält ganze Maximalwerte beim Anlegen ohne Dezimalnullen` | ✔ |
| AC1, AC2 | T4 | Rauchtest: „US-3.11 Dezimal-Maximalwert“ | ✔ (1/1) |
| AC3, AC4, AC7 | T1, T2 | `MaxValueTest.acceptsDecimalsNormalizesScaleAndKeepsOptionalValue`, `MaxValueTest.rejectsValuesOutsideRangeOrWithTooManyDecimalPlaces`, `CheckElementServiceTest.validatesTypeAndMaximumTogetherBeforeAnyLookup`, `CheckElementHttpSliceTest.validatesFormalErrorsAndStrictJsonNumberForms`, `CheckElementHttpSliceTest.rejectsExponentNotationWhenCreating`, `CheckElementHttpSliceTest.rejectsExponentNotationWhenChanging` (POST/PUT, Zahlenform, Grenzen, Exponent, Extremwerte, escaped key, Duplikate) | ✔ |
| AC5 | T3 | `CheckElementRepositoryIT.constraintsMapToDomainErrors` (Migration/Rundlauf/Constraint), `FlywayMigrationsIT.firstStartAppliesV1AndSecondStartAppliesNothing`, `MigrationRulesTest.migrationNumbersAreUnique` | ✔ (ITs 28/28 mit den weiteren Klassen auf der Spalte) |
| AC6 | T1 (Frontend) | `RequiredRatingsPanel › zeigt Bezugswörter, gruppiert, mit Einheit, Maximalwert und zugänglichem Fehlwert ohne wiederholte Panelüberschrift` (12,5); `requiredRatings.test.ts › accepts decimal maxValue in the response without converting its numeric contract` | ✔ |
| AC6 | T1, T2, T3 | `RequiredRatingsCalculatorTest`, `RequiredRatingsHttpSliceTest.requiresManagerHidesForeignClientAndReadsOnly`, `RequiredRatingSourceIT.sourceIsClientAndProfileScopedAndReadsAssignmentsQualitiesAndMaxValues` (eine Zusicherung) | ✔ |
| AC8, S-I18N, S-A11Y, S-FOKUS-FEHLER | T1 (Frontend) | `i18n: keine hartkodierten Benutzertexte › enthaelt die verbindlichen Texte der Prüfmerkmale`; `sandbox/registry.test.tsx › renders every registered component scenario without runtime or axe violations`, `› maps the exact maxValue range field error from the fake backend to the focused form field`; `CheckElementsSection › zeigt Server-422 MAX_VALUE_OUT_OF_RANGE am Feld mit Fokus und erhält den Wert` | ✔ |
| AC1, AC2, AC3 | T1 (Frontend) | `quantity.test.ts` (Parser, Formatierung, JSON-Exponentfreiheit); `checkElements.test.ts › sends decimal max values as JSON numbers in decimal notation for create and update` | ✔ |

## Annahmen und offene Fragen

- Die Zahl der Nachkommastellen ist kein Auftraggeberwunsch, sondern eine technische Grenze (siehe „Entscheidungen“); ändert sich der Bedarf, wird nur die Validierung angepasst.
- Der Begriff „Maximalwert“ bleibt in dieser Story unverändert; die Umbenennung entscheidet die E4-Planung.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-09 16:28 | Nachtrag aus der Diskussion zur Bewertung (Dezimalwerte), Vorarbeit vor E4 |
| In Progress (**Beginn**) | 2026-12-09 16:34 | Backend-Implementierung begonnen |
| Done (**Commit**) | 2026-12-09 (Zeit laut `git log`) | Backend-Unit 395/0, ITs 28/28, Frontend 637, Volllauf 187/187; Gegenproben (3) rot an der erwarteten Assertion |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | Beginn 16:34; Backend (ein Auftrag, vom Auftraggeber wegen der unnötigen Startup-Tests abgebrochen, Rest vom Orchestrator geprüft) bis 17:12, Review und Nachbesserung 17:15 bis ca. 17:48 (Frontend parallel), Orchestrator-Prüfung und Volllauf bis 18:00 |
| Zeilen der Story-Datei | 79 |
| Eigene AC | 8 |
| Standardkriterien (Kennungen unter „Gilt“) | 4 |
| Agentenübergaben | 4 Aufträge (Backend, Review, Nachbesserung, Frontend; Backend einmal abgebrochen) |
| Im Browser gefundene Mängel | 0 (Teillauf 1/1, Volllauf 187/187 beim ersten Lauf) |

## Backlog aus dem Review (niedrig, nicht umgesetzt)

- Parameter `min: 0` bedeutet „größer als 0“ (exklusiv); die Parameter-Map steht in `MaxValue.from` und in `mapConstraintFailure` doppelt; `23514` wird ohne Constraint-Namen abgebildet (heute korrekt, es gibt nur einen CHECK auf der Tabelle).
- Der `Double`/`Float`-Pfad in `MaxValue.decimalValue` wird von der Produktion nie erreicht; `rehydrate` macht aus unlesbaren Werten still `null`.
- `ALTER COLUMN TYPE numeric` schreibt die Tabelle neu (ACCESS EXCLUSIVE) und validiert den Constraint erneut; bei Greenfield-Datenmenge unkritisch.
- Die Altdaten der Migrations-IT werden über den neuen Adapter eingefügt (implizite Konvertierung in die `integer`-Spalte); nur eine Altzeile, keine Randwerte.
