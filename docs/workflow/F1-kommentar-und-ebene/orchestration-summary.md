# F1 Orchestrierungsprotokoll: Kundenfeedback Kommentar je Zeile, Ebene, Standardmenge

Auftrag (Auftraggeber, 2026-12-23): (1) optionaler Kommentar auch bei bewerteten Zeilen, (2) Ebene (1 bis 10) je Prüfmerkmaltyp je Kategorie für die Reihenfolge der Abfrage in der Prüfung (nicht Gewichtung), (3) Standardmenge implizit aus der in der Prüfung eingegebenen Menge nachführen (nicht versionsrelevant); danach "planen, ausspezifizieren und umsetzen bis zum Deployment".

## Entscheidungen

Alle fachlichen Entscheidungen (F1-0 bis F1-7) und Annahmen (A1 bis A6): [entscheidungen.md](entscheidungen.md). Die Fragen an den Auftraggeber wurden einzeln gestellt (fünf Fragen plus Abgrenzung Ebene/Gewichtung); der Architekt fand zwei weitere Fragen, die der Orchestrator mit Annahme beantwortete (A6: Zeile bei Bedarf anlegen, `auto_created` statt Blockade beim Entfernen einer Zuordnung).

## Phasen und Artefakte

| Phase | Rolle | Artefakt | Ergebnis |
|---|---|---|---|
| Stories | `@product-owner` (zweimal, zweite Runde nach dem Design) | `US-F1.1-kommentar-je-zeile.md`, `US-F1.2-ebene-am-pruefmerkmaltyp.md`, `US-F1.3-standardmenge-implizit-nachfuehren.md`, `docs/stories/INDEX.md` | Ready, jeweils mit Anpassung nach Design |
| Design | `@architect` (ein Gesamtauftrag abgebrochen "Tool execution aborted"; danach zwei parallele Teilaufträge F1.1 und F1.2/F1.3 plus zwei Nachschärfungen) | [design-f1.1.md](design-f1.1.md), [design-f1.2-f1.3.md](design-f1.2-f1.3.md) | V25 bis V27, Neuberechnung des Vergleichsstands aus der eingefrorenen Kopie (keine Datenmigration der Prüfsummen), `auto_created` |
| Umsetzung | `@backend-developer`, `@frontend-developer` | Commits `561f38e` (US-F1.1), `4e848c5` (US-F1.2), `6dc962c` (US-F1.3); Planungsdokumente `0370b00` | Done mit Messung in den Stories |
| Review | `@clean-code-guardian` (je Story eine Runde, nur Backend) | `review-f1.1-backend.md`, `review-f1.2-backend.md`, `review-f1.3-backend.md` | 0 kritisch, 0 hoch; 4 mittel (alle behoben außer F1.1 M1, akzeptiert) |

## Messung je Story (Zeit aus Zeitstempeln)

| Story | Beginn | Commit | Übergaben | Backend | Frontend | Rauchtest |
|---|---|---|---|---|---|---|
| US-F1.1 | 09:32 | 10:58 | 5 | B1 11 min, B2 9 min | 14 min | ca. 35 min (Seed 413 s) |
| US-F1.2 | 10:58 | 12:21 | 6 | B1 10 min, B2 4 min, Nachbesserung 1 min | 8 min | 36 min (Seed 497 s) |
| US-F1.3 | 12:21 | 13:57 | 5 | B1 20 min, B2 8 min, Nachbesserung 3 min | mit Rauchtest 50 min (5 über Budget) | siehe Frontend |

## Prozessbeobachtungen (Stolpersteine für die Retrospektive)

- Gesamtauftrag an den Architekten brach ohne Ergebnis ab ("Tool execution aborted", wie in E4); Aufteilung in zwei Teilaufträge mit Fassung nach 8 Minuten half.
- Der Architekt fand durch Code-Lektüre zwei Fachlücken, die die Stories verändert hätten (Prüfmerkmal-Zeile kann fehlen; Zuordnung entfernen wäre nach der ersten Prüfung blockiert): beide vor der Umsetzung gelöst.
- Das Review fand einen echten Deadlock (Nachführung gegen Zuordnung entfernen), der erst im echten Store belegt werden konnte; ein Fake hätte ihn nicht gezeigt.
- IT-Gegenproben mit Einzelmethode sind bei statischem Zustand zwischen IT-Methoden Fehlalarme (G1 in F1.1): im Wrapper immer die ganze Klasse laufen lassen.
- Gleichzeitiger Frontend-Gesamtlauf und Maven-ITs erzeugten eine Zeitüberschreitung (Wiederholung allein grün).
- Slice-Test `header parser received no bytes` einmal in `levelRoutesRequireManagerAndCsrf` (Wiederholung grün): zweites Auftreten dieser Art, bei Wiederkehr stabilisieren.

## Backlog (aus den Reviews, Bedingung zum Zurückkommen: bei Wiederkehr oder bei Anfassen der Stelle)

F1.1: Alias `PUT .../reason` entfernen (nach einem Release, wenn kein Altclient mehr kommt); Kommentare ohne Wert beim Löschen einer Prüfung ohne Hinweis; N3 Tests, die nur Fake/Stub prüfen. F1.2: N1 inhaltsgleiche zusätzliche Schema-Version bei Altstand mit nur Profiländerung (bewusst), N3 lange Methode `readFrozenSchemaContent`, N5 Vorschau bleibt alphabetisch ohne Test. F1.3: N2 Fake-Tests, O1 `version`-Array, O2 toter Zweig in `ContentDigest.value`, O3 Kreuzprodukt der Vorbelegungsabfrage bei jedem Request; Rückfall auf den eingefrorenen Standardmengenwert nach "Prüfmerkmal entfernen" (siehe US-F1.3, Abnahme).

## Verifikation der Etappe

- **Volllauf Rauchtest (Orchestrator, frischer Stack, `-Build -Scope full`, parallel 4 Worker, Beleg `f1-full-1.txt`):** `Ergebnis: 383/383 Schritte OK; Laufzeit 208553 ms.` (Vortest 8/8, Datenbasis 1/1, Datenabschnitte 374/374; alle vier Worker Exit 0). Scope `full` wegen neuer Migrationen und geänderter Datenbasis. Projekt `checkitsmoke` danach entfernt.
- **Backend komplett einschließlich aller ITs und Startup-Tests** (`mvn test` in `backend`, Beleg `f1-mvnfull.txt`): `Tests run: 774, Failures: 0, Errors: 0, Skipped: 1`, `BUILD SUCCESS` (der eine Skip ist `LibraryClientAccessInMemoryContractTest`, vorhanden seit vor F1). Grund für den vollen Docker-Lauf: Etappenende mit Migrationen V25 bis V27 und neuem Vergleichsmechanismus.
- **Frontend:** `Test Files 98 passed (98)`, `Tests 1112 passed (1112)`, typecheck grün (`f13-verify-f2.txt`).
- **Startup-Tests:** im vollen Lauf enthalten (Etappenende); der Diff berührt `ContentDigest` und Konfiguration der Rauchtests, nicht `bootstrap/` oder `pom.xml`.
- **Retrospektive (Skill `process-retrospective`):** projektspezifisch in `docs/lehren/f1-kundenfeedback.md` und AGENTS.md "Lehren F1" aufgenommen; projektübergreifend (Setup-Repository `agent-setup`): nichts übernommen, weil Änderungen dort nur auf ausdrückliche Anweisung erfolgen; Kandidaten: (a) Architektenaufträge in Teilaufträge schneiden und eine erste Fassung nach 8 Minuten verlangen, (b) Gegenproben für Tests mit geteiltem Zustand immer mit der ganzen Klasse, (c) neue Schreibwege, die Elternzeilen sperren, nutzen dieselbe Sperrreihenfolge.
