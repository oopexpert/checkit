# US-4.30: Erfassung: Bewertungsart je Zeile (bewertet, nicht bewertet), "Alles ok" und "Nicht bewertet" auf drei Ebenen

> Vermerk aus der manuellen Abnahme von E4 (Auftraggeber, 2026-12-12, beim Durchgehen der Erfassungsseite). Noch nicht geschnitten oder geplant; Status Draft. Die Fassung wurde vom Auftraggeber im selben Gespräch mehrfach korrigiert; maßgeblich ist der Abschnitt "Verhalten" mit den Entscheidungen. Fachliche Änderung am Datenmodell, daher keine Größe `klein`.

- **Status:** In Progress (Teile a und b Done, c offen)
- **Etappe:** E4 Prüfung durchführen, Nachlauf (Erfassung)
- **Priorität:** Should bis Must - der Fachfall "Wiederverschmutzung auf Baustellen darf nicht zulasten der Reinigung gewertet werden" ist ohne begründetes "Nicht bewertet" auf Ebene Prüfmerkmal und Prüfobjekt nur über Umwege abbildbar (zu bestätigen).
- **Abhängigkeiten:** US-4.15 (Nicht bewertet mit Begründung), US-4.14 (Sammelklick), US-4.13 (Eingabe x von y), US-4.17 (Zusammenfassung und fehlende Bewertungen)
- **Größe:** groß (Datenmodell, Backend, Frontend, Rauchtest); Schnitt in Teilstories bei der Planung (Vorschlag unten)
- **Parallelisierbar mit:** keine (gleiche Dateien: `CheckCapturePage.tsx`, Sprachdatei, Prüfungs-Dienst)

## Anlass (Wortlaut des Auftraggebers, in zeitlicher Reihenfolge)

1. "Nicht bewertet" sollte pro Prüfmerkmal ein Button sein, keine Checkbox. Dann sollte auch das Eingabefeld von x und der Button, den ich als nächstes vorschlage, deaktiviert werden. Außerdem ein Button pro Zeile "erfüllt", der x mit dem Maxwert füllt (nur Convenience).
2. "Ich sehe bei WC 2 drei Zeilen bei Sauberkeit: Geruch, Sichtbar, Vollständig. Diese Zeilen meine ich. Dort sollen pro Zeile (ich korrigiere mich) drei Togglebuttons sein, die jeweils *individuell*, *alles ok* oder *nicht bewertet* heißen. Nur ein Button kann aktiv sein. Bei *nicht bewertet* erscheint ein Kommentarfeld für die Begründung. Des Weiteren sollte es möglich sein, auch *WC 2 Sauberkeit* und auch *WC 2 komplett* nicht zu bewerten. Beispiel Sauberkeit: Auf Baustellen kann es häufig zu schnellen Wiederverschmutzungen kommen, und das sollte nicht zulasten der Reinigung gewertet werden. Das aktuelle *Nicht bewertet* mit Kommentarfeld ist von der Position soweit korrekt, sollte sich aber auf *WC 2 Sauberkeit* beziehen."
3. "Ich würde das [WC 2 komplett] auf der Erfassungsseite machen. Da würde ich ein Popup mit Begründung-Formularfeld erwarten mit dem Hinweis, dass WC 2 dann komplett rausfällt. Man kann das dann auf der Übersichtsseite wieder aktivieren. Man kann das eh alles wieder rückgängig machen."
4. "[Eingetragene Werte, wenn eine höhere Ebene auf nicht bewertet gesetzt wird] sollten dann entfernt werden. Maßgeblich gilt die Auswahl *individuell*, *alles ok* und *nicht bewertet*. Ich korrigiere mich: *Alles ok* sollte nicht als Toggle-Button auftauchen und unabhängig sein. Dieser Button setzt einfach nur das Feld x bei x von y. Wird natürlich auch deaktiviert, wenn *nicht bewertet* ausgewählt wurde. Eventuell sollte *individuell* besser *bewertet* heißen."

## Story

Als Prüfer möchte ich je Qualitätsmerkmal wählen, ob ich bewerte oder begründet nicht bewerte (mit "Alles ok" als Abkürzung für das Ausfüllen), und ein ganzes Prüfmerkmal oder Prüfobjekt begründet aus der Wertung nehmen, damit Umstände außerhalb der Reinigungsleistung (z. B. schnelle Wiederverschmutzung auf Baustellen) nicht zu ihren Lasten gewertet werden und die Erfassung schnell bleibt.

## Heutiger Stand (am Code und Schema geprüft)

- Erfassungsseite: ein Prüfmerkmal je Seite ("WC 2, Sauberkeit"), Menge einmal je Prüfmerkmal, darunter je **Qualitätsmerkmal** eine Zeile (Feld x, "von y").
- "Nicht bewertet" ist eine **Checkbox** auf Ebene **Prüfmerkmal** (`CheckCapturePage.tsx` Zeilen 458 bis 462) mit Begründung; gespeichert in `check_item.reason` (V19, höchstens 500 Zeichen). Auf Ebene Prüfobjekt gibt es nichts, auf Ebene Zeile (`check_rating`) ebenfalls nicht: `check_rating.value` ist `NOT NULL`, eine Zeile kann heute nur "leer" (kein Datensatz) oder bewertet sein.
- Die Begründung gilt heute für "alle noch leeren Merkmale dieses Prüfmerkmals"; Felder x bleiben bedienbar.
- Es gibt den Sammelklick "Alle {y} erfüllt, weiter" für das ganze Prüfmerkmal, aber keine Schaltfläche je Zeile.

## Verhalten (Entscheidungen des Auftraggebers, Stand 2026-12-12)

**Ebene Zeile (Qualitätsmerkmal, z. B. WC 2 / Sauberkeit / Geruch):**
- **Zwei Umschalter, genau einer aktiv** (Gruppe von Optionen, Zustand für Hilfstechnik ansagbar): *bewertet* (Beschriftung vom Auftraggeber bestätigt 2026-12-12, vorher "individuell") und *nicht bewertet*. Maßgeblich ist diese Auswahl.
  - *bewertet*: Feld x ist bedienbar (heutiges Verhalten; leeres x = fehlt).
  - *nicht bewertet*: Feld x ist deaktiviert und geleert, ein Kommentarfeld für die Begründung erscheint (Pflicht); die Zeile zählt als "begründet nicht bewertet".
- **"Alles ok" ist kein Umschalter, sondern eine eigenständige Schaltfläche je Zeile.** Sie setzt nur das Feld x auf die Menge (y) und speichert wie eine Eingabe. Bei *nicht bewertet* ist sie deaktiviert (wie das Feld x).
- **Layout (Befund der Abnahme, 2026-12-12):** Der Name des Qualitätsmerkmals steht **oberhalb** des Eingabefeldes, nicht daneben (bei 200 % Zoom brach "Geruch" Buchstabe für Buchstabe um, siehe Abschnitt "Befund Layout"). Die Zeile muss auch mit den neuen Elementen (zwei Umschalter, "Alles ok", Kommentarfeld) bei 320 px und bei 200 % Zoom ohne seitliches Scrollen bedienbar bleiben.

**Ebene Prüfmerkmal (z. B. WC 2 / Sauberkeit):** Das heutige "Nicht bewertet" mit Kommentarfeld bleibt an seiner Position, bezieht sich aber ausdrücklich auf "WC 2 Sauberkeit" (Beschriftung nennt Prüfobjekt und Prüfmerkmal) und wird eine Schaltfläche (Umschalter). Ist es gesetzt, sind Menge, alle Zeilen (Felder x, "Alles ok", Auswahl) und der vorgeschlagene Sammelklick gesperrt.

**Ebene Prüfobjekt (z. B. WC 2 komplett):** Bedienung **auf der Erfassungsseite** per **Popup (Dialog)** mit Formularfeld für die Begründung (Pflicht) und dem Hinweis, dass "WC 2" dann **komplett aus der Wertung fällt**. Nach Bestätigung sind alle Prüfmerkmale und Zeilen dieses Prüfobjekts gesperrt. **Wieder aktivieren** lässt es sich auf der **Prüfungsübersicht** (Aktion je Prüfobjekt).

**Gemeinsame Regeln:**
- **Eine höhere Ebene entfernt die darunter eingetragenen Werte** (Menge, x, Begründungen der Zeilen und des Prüfmerkmals): Beim Setzen von "nicht bewertet" auf Prüfmerkmal oder Prüfobjekt werden sie gelöscht (Entscheidung des Auftraggebers 2026-12-12; sie ersetzt die frühere Annahme "Werte bleiben gespeichert"). Rückgängig machbar ist der **Zustand** (wieder bewerten, wieder in die Wertung nehmen), nicht die gelöschten Werte; danach ist alles leer und gilt als fehlend.
- **Kein Hinweis vor dem Löschen auf Ebene Zeile und Prüfmerkmal** (Entscheidung des Auftraggebers 2026-12-12): Der Verlust einer Zahl ist verträglich, und auf Ebene Prüfmerkmal muss ohnehin eine Begründung eingegeben werden. Wichtig ist, dass Formularfelder **immer sauber deaktiviert und geleert** werden. Auf Ebene Prüfobjekt zeigt das Popup nur den Hinweis, dass WC 2 komplett aus allen Bewertungen herausgenommen wird (keine Zahl betroffener Werte).
- "Weiter" (ohne zu bewerten) bleibt immer bedienbar. Begründet nicht bewertete Zeilen, Prüfmerkmale und Prüfobjekte zählen in der Zusammenfassung als "begründet nicht bewertet" und nicht als fehlend.

## Scope

- IN: Umschalter *bewertet*/*nicht bewertet* je Zeile mit Begründung; "Alles ok" je Zeile als eigene Schaltfläche; "Nicht bewertet" auf Ebene Prüfmerkmal als Schaltfläche mit Bezug "WC 2 Sauberkeit"; "Nicht bewertet" auf Ebene Prüfobjekt mit Popup und Wiederaktivieren in der Übersicht; Sperren und Löschen der untergeordneten Werte; Persistenz der Begründung je Ebene (Schema, Migration); Zusammenfassung und Fortschritt zählen die neuen Fälle; i18n; Rauchtest-Abschnitt.
- OUT: Auswertung und Excel (E5): dort bestimmt die Regel "begründet nicht bewertet = nicht zulasten der Reinigung" die Ergebnisformel (Vermerk für E5, O6); Änderungen am Prüfschema oder Prüfprofil.

## Vorschlag zum Schnitt (bei der Planung zu bestätigen)

1. **US-4.30a Zeile:** Umschalter je Zeile mit Begründung und "Alles ok" (Migration `check_rating`: Wert nullable plus Begründung oder eigene Zustandsspalte; Backend, Frontend). "Alles ok" ist reines Frontend (setzt x). Gegenüber heute die kleinste fachliche Erweiterung.
2. **US-4.30b Prüfmerkmal:** bestehendes Prüfmerkmal-"Nicht bewertet" als Schaltfläche, Bezug "WC 2 Sauberkeit", Sperren und Löschen der Werte der Zeilen; Frontend, Backend (Löschen in einer Transaktion).
3. **US-4.30c Prüfobjekt:** neue Ebene (neue Tabelle oder Spalte je Prüfobjekt und Prüfung, Migration), Popup, Wiederaktivieren in der Übersicht, Zusammenfassung; Löschen aller Werte des Prüfobjekts in einer Transaktion.
4. Rauchtest-Abschnitt je Teil; Architekt vor Beginn (Datenmodell, Löschen in einer Transaktion, Wirkung auf `missingRatings` und Zusammenfassung, Wiederholbarkeit des Sendens aus US-4.20, Verhalten bei lokalem Entwurf, der Werte einer inzwischen ausgeschlossenen Ebene enthält).

## Befund Layout (manuelle Abnahme E4, Punkt A Zoom 200 %, 2026-12-12)

Bei 200 % Zoom steht der Name des Qualitätsmerkmals links neben dem Feld und bricht **Buchstabe für Buchstabe** um ("G, e, r, u, c, h" untereinander, Bildschirmfoto des Auftraggebers); Feld und "von 3" stehen rechts. Gewünscht: **Name oberhalb des Eingabefeldes.** Die übrigen Prüfungen des Zooms (Erreichbarkeit der Felder, Hinweise, Aktionen, Fokus beim Hineinklicken) waren in Ordnung. Derselbe Umbruch tritt auf dem Handy im Hochformat auf (Punkt E, Auftraggeber). Zusätzlich (Befund 6 und 5 im Etappenprotokoll): Bei geöffneter Tastatur sind Fehlermeldung, Hinweis "x von y erfüllt" und Statuszeile unter dem Feld nicht zu sehen; das neue Zeilenlayout soll Rückmeldungen (Fehler, Gespeichert) am Feld oder oberhalb des Feldes zeigen und das Feld oberhalb der Tastatur positionieren.

Vermutete Ursache (am Code gelesen, nicht im Browser belegt): `frontend/src/styles/base.css` Zeile 276 legt die Zeile als Raster `minmax(0, 1fr) auto auto` an; das Feld nimmt in der `auto`-Spalte seine natürliche Breite, die Beschriftung bekommt fast keinen Platz, und `overflow-wrap: anywhere` (Zeile 277) bricht dann überall um. Erst ab `40rem` (Zeile 293) ist das Feld auf `6rem` begrenzt. Die Rauchtests prüfen 320 px, aber offenbar nicht, dass die Beschriftung lesbar bleibt. Dieselbe Ursache quetscht die Meldung "nur auf diesem Gerät gespeichert" (`.check-capture__local-hint` ohne `grid-column: 1 / -1`, am Code belegt, Befund 8). Gestaltungsvorgaben des Auftraggebers (2026-12-12): (1) Hinweise und Fehler der Zeile stehen **in derselben Spalte oberhalb des Eingabefeldes**; die Namensspalte wird nicht verbreitert, damit das Eingabefeld nicht aus dem Sichtfeld wandert oder zu klein wird. (2) Erfolgreiches Speichern zeigt ein **Toast rechts oben im Sichtbereich** (fixiert am Viewport): grüner Kreis mit weißem Haken, auf dem Handy ohne Text; für Hilfstechnik unsichtbarer Text und Statuszeile bleiben, der Toast verschwindet nach kurzer Zeit, Fehler sind nie ein Toast. (3) Platz für die neuen Schaltflächen (Umschalter *bewertet*/*nicht bewertet*, "Alles ok"): Das Eingabefeld kann auf **etwa die halbe Breite** verkleinert werden, dann passen die Schaltflächen rechts daneben; sonst stehen sie **unterhalb des Feldes**. Zielgröße der Schaltflächen und Bedienbarkeit bei 320 px und 200 % Zoom bleiben maßgeblich (Rauchtest-Abschnitt). Lösung gehört in dieselbe Umgestaltung der Zeile (Beschriftung oben, darunter Auswahl, Feld, "von y", "Alles ok"); vorab als kleiner Fehlerfix möglich (Entscheidung nach Abschluss der Abnahme).

## Gilt

`S-AUTH` (bestehende Rechte der Erfassung), `S-CSRF`, `S-SITZUNGSABLAUF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y` (Umschaltergruppe mit Zustand, Zielgröße, Bedienung per Tastatur, Fokus bleibt auf dem Umschalter; deaktivierte Elemente verlieren im echten Browser den Fokus, siehe `useSubmit`; Dialog mit Fokus hinein und zurück), `S-NICHT-MEHR-VORHANDEN`.

## Eigene Akzeptanzkriterien (Entwurf, bei der Planung zu schärfen)

- **AC1 - Auswahl je Zeile:** Given die Erfassung "WC 2 / Sauberkeit" mit den Zeilen Geruch, Sichtbar, Vollständig, Then hat jede Zeile die Optionen *bewertet* und *nicht bewertet*, genau eine ist aktiv (Vorgabe: *bewertet*), plus die eigenständige Schaltfläche "Alles ok".
- **AC2 - Alles ok:** Given *bewertet* und eine gültige Menge, When "Alles ok" gewählt wird, Then steht x = Menge, es wird wie eine Eingabe gespeichert und Fortschritt/Statuszeile aktualisieren sich; die Auswahl bleibt *bewertet*. Ohne gültige Menge ist die Schaltfläche nicht bedienbar oder meldet verständlich, dass erst die Menge fehlt. Bei *nicht bewertet* ist sie deaktiviert.
- **AC3 - Nicht bewertet je Zeile:** Given *nicht bewertet* in einer Zeile, Then ist Feld x dieser Zeile gesperrt und leer (ein bisher eingetragenes x wird entfernt), ein Kommentarfeld erscheint, die Begründung ist Pflicht (Fehlermeldung bei leerer Begründung wie in US-4.15) und die Zeile zählt in der Zusammenfassung als begründet nicht bewertet.
- **AC4 - Wechsel zurück:** Given *nicht bewertet* ist aktiv, When *bewertet* gewählt wird, Then entfällt die Begründung dieser Zeile ohne Rückfrage, Feld x und "Alles ok" sind wieder bedienbar, x ist leer (fehlt).
- **AC5 - Prüfmerkmal:** Given "WC 2 Sauberkeit" wird auf nicht bewertet gesetzt (mit Begründung), Then sind Menge, alle Zeilen und der Sammelklick gesperrt, die Beschriftung nennt "WC 2 Sauberkeit", Menge, x und Zeilenbegründungen sind entfernt und die Felder geleert und deaktiviert (ohne Hinweis vor dem Löschen), "Weiter" bleibt bedienbar; nach Zurücknehmen sind die Eingaben wieder bedienbar und leer.
- **AC6 - Prüfobjekt:** Given die Erfassungsseite "WC 2 / Sauberkeit", When der Prüfer die Aktion "WC 2 komplett nicht bewerten" wählt, Then öffnet ein Dialog mit Begründungsfeld (Pflicht) und dem Hinweis, dass WC 2 komplett aus allen Bewertungen herausgenommen wird (keine Zahl betroffener Werte); der Fokus liegt im Dialog, Escape und "Abbrechen" schließen ohne Änderung. Nach Bestätigung sind alle Prüfmerkmale und Zeilen von WC 2 gesperrt und ohne Werte, die Erfassung springt zum nächsten Prüfobjekt, die Zusammenfassung nennt WC 2 als begründet nicht bewertet.
- **AC6a - Wieder aktivieren:** Given WC 2 ist komplett nicht bewertet, When der Prüfer in der Prüfungsübersicht bei WC 2 "Wieder in die Wertung nehmen" wählt (ohne Rückfrage, weil der Zustand umkehrbar ist), Then ist WC 2 wieder bearbeitbar, alle Werte sind leer (die entfernten Werte kommen nicht zurück), und die Begründung des Prüfobjekts entfällt.
- **AC7 - Vorrang:** Given nicht bewertet auf mehreren Ebenen, Then gilt die höchste Ebene; beim Setzen einer höheren Ebene werden darunterliegende Werte und Begründungen entfernt, sodass keine widersprüchlichen Zustände gespeichert werden (Ebenenregel im Backend durchgesetzt).
- **AC8 - Fortschritt und Zusammenfassung:** Given die neuen Fälle, Then zählen sie nicht als fehlend, und der Abschluss zeigt sie als "begründet nicht bewertet" getrennt von "fehlend" (Zahlen konsistent mit `summary.missingRatings`).
- **AC9 - Wiederholbares Senden:** Given dieselbe Änderung wird erneut gesendet (US-4.20), Then bleibt der Zustand unverändert (keine doppelten Einträge); ein lokaler Entwurf mit Werten einer inzwischen ausgeschlossenen Ebene geht nicht verloren, sondern wird mit Meldung verworfen (Architekt klärt).

## Annahmen und offene Fragen (vor der Planung dem Auftraggeber einzeln stellen)

1. ~~Ort der Bedienung "WC 2 komplett"~~ **Entschieden:** Erfassungsseite mit Popup, Wiederaktivieren in der Übersicht.
2. ~~Eingetragene Werte bei höherer Ebene~~ **Entschieden:** werden entfernt; nur der Zustand ist rückgängig. ~~Hinweis vor dem Löschen~~ **Entschieden (2026-12-12):** kein Hinweis auf Ebene Zeile und Prüfmerkmal (Verlust einer Zahl verträglich, Begründung ohnehin Pflicht); Formularfelder werden immer deaktiviert und geleert; auf Ebene Prüfobjekt nur der Hinweis, dass WC 2 komplett aus allen Bewertungen herausgenommen wird.
3. ~~"Alles ok" Zustand oder Füllung~~ **Entschieden:** eigenständige Schaltfläche, setzt nur x einmal.
4. ~~Beschriftung "bewertet" statt "individuell"~~ **Entschieden (2026-12-12):** *bewertet*.
5. **Wirkung auf die Auswertung (E5):** "Begründet nicht bewertet" wird aus der Wertung genommen und nicht als 0 gezählt. Annahme; die Formel (O6) wird in E5 festgelegt.
6. **Glossar:** "Begründet nicht bewertet" (Zeile, Prüfmerkmal, Prüfobjekt) im Glossar `strategy.md` ergänzen.

## Stand der Teilstories (Orchestrator, 2026-12-12)

Technisches Design: [design-us-4.30.md](design-us-4.30.md) (Architekt; keine offenen Fragen, sieben Annahmen in Abschnitt 9). Schnitt a, b, c wie im Design (Migrationen V20, V21, V22).

| Teil | Inhalt | Status |
|---|---|---|
| **a Zeile** | Migration V20 (`check_rating.value` nullable, `reason`, CHECK Wert XOR Begründung), Regeln, Route `PUT .../ratings/{quality}/reason`, `summary.notRatedRatings`; Frontend `CaptureRatingRow` (Umschalter bewertet/nicht bewertet, Begründung, "Alles ok", lokaler Entwurf `ratingReason`); Rauchtest-Abschnitt `US-4.30a` (6 Schritte) | Done (siehe unten) |
| **b Prüfmerkmal** | V21 (normalisiert Altdaten, CHECK Begründung schließt Menge aus), Vorrang Prüfmerkmal vor Zeile, 409 `ITEM_NOT_RATED`, Schaltfläche `capture-item-not-rated` statt Checkbox, Entwurf bei 409 verworfen und gemeldet; Rauchtest-Abschnitt `US-4.30b` (5 Schritte), Altabschnitte und Datenbasis angepasst | Done (siehe unten) |
| c Prüfobjekt | V22 `check_unit_exclusion`, Dialog, Übersicht "Wieder in die Wertung nehmen", 409 `UNIT_EXCLUDED` | offen |

**Teil a, Belege:** Backend Unit-Suite 486 grün (`us430a-repair-unit-final-03.txt`), `CheckEntryRepositoryIT` 3/3 und `FlywayMigrationsIT` 1/1; Frontend 802 grün; Review (unabhängig, eine Runde): 0 kritisch/hoch, 4 mittel (M1 Verhaltensänderung im Zustand bei Menge 0 plus Prüfmerkmal-Begründung zurückgenommen, M2 bis M4 Tests, die ihren Schutz nicht bewiesen) alle behoben, N4 behoben. Gegenproben: Domäne (Wert wird entfernt, `expected: <true> but was: <false>`), XOR-CHECK direkt per SQL (`Expected java.sql.SQLException to be thrown, but nothing was thrown`), Abschluss-Sperre der neuen Route (Dienst: `Expected ... CheckCompletedException to be thrown`; Slice: `expected: <409> but was: <200>`; die erste Fassung rief `access(..., false)` auf und hatte KEINE Sperre: vom Orchestrator am Code gefunden, weil die Gegenprobe nicht rot wurde), Zähler `notRatedRatings` (`expected: <1> but was: <0>`), M3 (`expected: <Grund B> but was: <null>`) und M2 (`expected: <{4=not applicable}> but was: <{}>`), Frontend Sperre/Alles ok/readOnly (rot an `expect(element).toBeDisabled()`, `Menge eintragen`, `toHaveAttribute("readonly")`), Browser: Fokus bleibt auf dem Umschalter (rot an "Fokus bleibt auf dem Umschalter nach dem Klick"). Rauchtest: `US-4.30a` 6/6; Regression US-4.12 bis 4.20, 4.30a, 4.31, 4.33 je gegen frische Datenbasis grün (`orch-regress-430a.txt`). Im Volllauf zuvor (265/268) fielen drei Altabschnitte auf (Felder lesend: neue Zeile setzte `disabled` statt `readOnly`; geänderte Fehler-Id): beides im Frontend behoben, die Altabschnitte blieben unverändert.

**Backlog aus dem Review (Teil a):** N1 (Reihenfolge 404 vor 422 weicht vom Design ab, Normalisierung läuft doppelt), N2 (Begründung und Ebene aus zwei Lesevorgängen abgeleitet; bei gleichzeitiger Änderung `reasonLevel=ITEM` mit `reason=null` möglich), N5 (Summary-Invariante `rated + missing = total` mit gemischtem Bestand), N6 (Clean Code im JDBC-Adapter: doppelte Parameterbindung, `java.util.Objects` vollqualifiziert).
**Teil b, Belege:** Backend Unit-Suite 491 grün, ITs 5/5 (`CheckEntryRepositoryIT` mit V21 und Altdaten per direktem SQL `23514`, transaktionales Löschen mit Fehler-Trigger-Rollback, `FlywayMigrationsIT`); Frontend 809 grün, Typecheck und Build grün. Gegenproben: Backend (Sperre `ITEM_NOT_RATED` entfernt: `Expected ItemNotRatedException to be thrown, but nothing was thrown`; Löschaufruf weggelassen: `expected: <true> but was: <false>`), Frontend vom Orchestrator wiederholt (Sperre: `itemReasoned` immer false: 5 Tests rot; Entwurf-Verwerfen entfernt: genau `verwirft ITEM_NOT_RATED-Eingaben` rot; Menge-0-Weiche entfernt: `expected document not to contain element, found <button`), Browser: `itemReasoned` immer false macht alle 5 Schritte rot (`Umschalter meldet aria-pressed=true`). Rauchtest `US-4.30b` 5/5 (`orch-us430b-5.txt`); Regression US-4.12 bis 4.20, 4.30a, 4.31, 4.33 grün (`orch-regress-430b.txt`; US-4.15 nach Korrektur 2/2). Im Browser gefundene Mängel (Rauchtest, Orchestrator): (1) Die Menge-0-Weiche der alten Checkbox ging verloren (bei Menge 0 erschien der Umschalter); der Komponententest dazu prüfte zweimal dasselbe und schützte nichts, jetzt korrigiert; (2) im Skript: stray Klammer im Zustandsausdruck, Begründungsfeld bleibt im DOM (nur `hidden`), Fokus springt wie bei der Checkbox auf das Pflichtfeld (Rauchtest erwartete Fokus auf dem Umschalter, Erwartung korrigiert, Umschalter bleibt aktiv und bedienbar). Beim Zurücknehmen ist die Begründung nicht mehr sichtbar. Flaky: ein Slice-Test (`CategoryTypeHttpSliceTest`) schlug im Gesamtlauf einmal mit "Slice-HTTP-Aufruf fehlgeschlagen" fehl, grün bei Wiederholung (zweites Auftreten dieser Art nach `RouteProtectionTest`; Backlog: gemeinsamer Container der Slice-Tests).
## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 bis AC9 | T1/T2/T3/T4 | noch nicht geplant (T3 nur für Migration und transaktionales Löschen) | ✖ offen |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-12 03:55 | Vermerk aus der manuellen Abnahme E4 (Auftraggeber), erste Fassung |
| Draft | 2026-12-12 04:06 | Korrektur und Erweiterung durch den Auftraggeber: Umschalter je Zeile, Nicht bewertet auf drei Ebenen |
| Draft | 2026-12-12 04:11 | Entscheidung Auftraggeber: Prüfobjekt auf der Erfassungsseite per Popup, Wiederaktivieren in der Übersicht |
| Draft | 2026-12-12 04:17 | Entscheidung Auftraggeber: höhere Ebene entfernt eingetragene Werte; "Alles ok" ist eigenständige Schaltfläche; zwei Umschalter je Zeile (bewertet, nicht bewertet) |
| Draft | 2026-12-12 04:26 | Entscheidungen Auftraggeber: kein Hinweis vor dem Löschen auf Ebene Zeile und Prüfmerkmal, Beschriftung bewertet; Befund Layout aus Abnahme Punkt A (Name oberhalb des Feldes) |
| In Progress | 2026-12-12 13:52 | Teil a umgesetzt und geprüft (Commit); Teile b und c offen |
| In Progress | 2026-12-12 16:03 | Teil b umgesetzt und geprüft (Commit); Teil c offen |
