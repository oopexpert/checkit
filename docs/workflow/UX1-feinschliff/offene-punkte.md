# UX1: Feinschliff der Oberfläche, offene Punkte

Arbeitsmodus (Auftraggeber, 2026-12-13): Änderungen in kurzen Runden mit Entwicklungsansicht (`scripts\dev\dev-up.ps1`, `http://127.0.0.1:5173`), ohne Story-Datei; jeder Arbeitsschritt wird einzeln committet (Präfix ohne Release, z. B. `style:`), damit er sich zurücknehmen lässt. Der erste Commit `f488057` fasst vier Runden zusammen (nicht trennbar, weil dieselben Zeilen betroffen waren); ab da gilt ein Commit je Schritt.

## Offen

| # | Punkt | Stand |
|---|---|---|
| 1 | **Testdaten umbenennen** (Entscheidung des Auftraggebers 2026-12-13: nur notieren, nicht umsetzen). Im Datenbestand (`scripts/smoke/dataset/schema.mjs` u. a.) heißt ein Prüfmerkmaltyp „Sauberkeit“; das ist eine Qualität, kein Gegenstand im Prüfobjekt und wirkt in der Oberfläche irreführend („Sauberkeit, 3 Stück“). Vorschläge des Auftraggebers: Prüfmerkmaltyp „Raum“, Qualitätsmerkmaltyp „sichtrein“. Vorschlag des Orchestrators: Prüfmerkmaltyp „Waschbecken“ (neben „Tür“), weil „WC 2“ selbst schon ein Raum ist; Qualitätsmerkmaltypen „sichtrein“, „geruchsfrei“, „vollständig“ statt „Sichtbar“, „Geruch“, „Vollständig“. Aufwand: „Sauberkeit“ steht an rund 140 Stellen (Datenbestand, Rauchtest-Abschnitte, Sandbox-Szenarien, Tests); Abzug neu erzeugen (`scripts\smoke\seed.ps1`, ca. 160 s, danach `verify-dataset.mjs`), betroffene Abschnitte und einen Volllauf; etwa eine Stunde. Nur Testdaten, keine Programmfunktion. | offen, Namen nicht endgültig entschieden |
| 2 | Abgeschlossene Prüfungen: Der Prüfmerkmaltyp-Name klappt weiter die Einzelbewertungen auf (nötig, um sie dort zu lesen). Soll das entfallen? | nicht entschieden |
| 3 | Offene Prüfungen: Die Trefferzahl beim Suchen („2 von 3 Prüfobjekten“) ist entfallen, weil die Zählzeile weg ist. Soll sie direkt unter dem Suchfeld stehen? | nicht entschieden |
| 4 | Erfassungsseite: Der Fortschrittstext dort heißt weiter „x von y bewertet“, die Übersicht „x von y Bewertungen“. Angleichen? | nicht entschieden |

## Vorgemerkt für die Erfassungsseite (2026-12-13, Auftraggeber: noch NICHT umsetzen, erst bestätigen lassen)

| # | Vorgemerkte Änderung | Anmerkung des Orchestrators |
|---|---|---|
| E1 | Je Bewertungszeile steht bei "nicht bewertet" doppelt etwas ("Begründet nicht bewertet: ..." und "Begründung für Geruch"). Stattdessen EINMAL nur das Wort "Begründung". | Betrifft `CaptureRatingRow.tsx` (Hinweis `reasonedRow` und Beschriftung `ratingReasonLabel`); Zugriffsname des Feldes für Screenreader bleibt zu klären. |
| E2 | Der Knopf "WC 2 komplett nicht bewerten" (Prüfobjekt ausschließen) soll ganz aus der Erfassungsseite raus. | Folgefrage: Wo wird ein Prüfobjekt dann aus der Wertung genommen? Die Übersicht kennt "Wieder in die Wertung nehmen" und den Ausschlussgrund; ohne den Knopf gäbe es keinen Weg mehr, ein Prüfobjekt auszuschließen (US-4.30c, Rauchtests, Dialog `ReasonDialog` betroffen). Vor dem Umsetzen klären: nur den Knopf entfernen (Funktion verschieben) oder die Funktion ganz streichen. |
| E3 | Mengenfeld: das Eingabefeld rechts oben auf Höhe der Überschrift; daneben nur die Einheit ("[     ] Stück"), ohne die Beschriftung "Menge (Stück)". | Das Feld braucht weiter einen zugänglichen Namen (Screenreader, `S-A11Y`), nur nicht sichtbar. Überschrift ist die `h1` "WC 2: Sauberkeit". |
| E4 | Ist "WC 2 Sauberkeit nicht bewerten" aktiv, soll auch der Knopf "Alle 3 erfüllt, weiter" ausgeblendet werden (er heißt dann nur anders, schreibt aber Bewertungen, die es nicht geben soll). | Heute wechselt der Hauptknopf bei aktiver Begründung auf "Weiter" (kein Schreiben); gemeint ist vermutlich der zusätzliche, deaktivierte Knopf "Übrige 2 erfüllt, weiter" (`remainingNext`), den es bei aktiver Begründung als Platzhalter gibt. Beim Umsetzen am laufenden Bild prüfen, welcher Knopf gemeint ist. |
