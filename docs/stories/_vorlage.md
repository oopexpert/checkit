# US-<n>.<m>: <Titel>

> **Vorlage (Ergebnis A2 der Retrospektive R1).** Zeilen in `<…>` ersetzen, Hinweise in Zitatblöcken beim Ausfüllen löschen. Die **erste Story je Muster** (z. B. erste Pflegeseite, erste Löschstory) wird ausführlich geschrieben; **Folgestories bleiben schlank**: nur Felder, Regeln und Abweichungen, alles Wiederkehrende über Kennungen aus [`standard-kriterien.md`](standard-kriterien.md).

- **Status:** Draft | Ready | In Progress | Done
- **Etappe:** <E<n> Name>
- **Priorität:** Must | Should | Could – <ein Satz Begründung>
- **Abhängigkeiten:** <US-x.y, …> oder keine
- **Größe:** klein (Backend und Frontend in einem Auftrag, ca. ≤ 25 Minuten) | groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Parallelisierbar mit:** <US-x.y> oder keine (Konfliktstellen: Sprachdatei, Routen)

## Story

Als <Rolle> möchte ich <Funktion>, damit <Nutzen>.

## Scope

- IN: <…>
- OUT: <… (Verweis auf Story/Etappe, wo es hingehört)>

## Gilt

> Nur Kennungen nennen, die für diese Story gelten; Abweichung oder Ergänzung (z. B. Recht, Fehlercode, Fachtext) in Klammern, größere Abweichungen als eigenes Kriterium unten.

`S-<…>` (<Ergänzung>), `S-<…>`, …

## Eigene Akzeptanzkriterien (nur Abweichungen und Fachverhalten)

> Given/When/Then, beobachtbar und implementierungsneutral, Fehlerfälle eingeschlossen. Nummerierung `AC1…`. Bei UI: UX-Erwartungen aus `ui-ux-interaction-standards` als eigene AC nur, soweit sie über die Kennungen hinausgehen (Struktur ohne Wiederholung, Ebene, Layoutstabilität). Keine technischen IDs in Texten und Feldern.

- **AC1 – <Name>:** Given <…>, When <…>, Then <…>.

## Prüfung

> **Eine** Tabelle für alle Kriterien, Standardkriterien eingeschlossen: je Kennung eine Zeile mit konkretem Test (Name), nicht nur „siehe Katalog“. Test: Backend `Klasse.methode`; Frontend `Datei › Testname`; Browser `Rauchtest: Schritt`. Ebene: **T1** Unit, **T2** HTTP-Slice, **T3** Integration (nur mit Integrationsrisiko, siehe `AGENTS.md` „Teststrategie und Tore“; Trivialitäten wie Statuscode, Rechteablehnung, Namensregeln, URL-Kodierung gehören nie nach T3), **T4** Browser. Ergebnis: ✔ geprüft | ✖ offen | n. p. (nicht prüfbar, mit Grund). UI-Story: Rauchtest-Abschnitt im Skript; Lauf gegen frischen Stack einmal je Welle.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-<…> | T1/T2/T4 | <…> | |
| AC1 | T1 | <…> | |

## Annahmen und offene Fragen (optional)

- <Annahme / Frage an `@architect`, Sicherheit, UX>

## Verlauf

> Nur Statuswechsel, kein Fließtext-Protokoll. Die Zeilen „Beginn“ und „Commit“ sind Pflicht (Messung A6). Der Commit-Hash wird **nicht** in die Story nachgetragen (das würde einen Zusatzcommit erzwingen, Amend ist verboten): Die Commit-Zeit entnimmt der Orchestrator mit `git log --format='%h %ad' --date=format:'%Y-%m-%d %H:%M' --grep='US-<n>.<m>'`, der Hash steht im Etappenprotokoll (`orchestration-summary.md`).

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft / Ready | <JJJJ-MM-TT hh:mm> | <…> |
| In Progress (**Beginn**) | <JJJJ-MM-TT hh:mm> | <…> |
| Done (**Commit**) | <JJJJ-MM-TT hh:mm> | Zeit laut `git log`; Messung unten ausgefüllt |

## Messung

> Beim Commit ausfüllen; Auswertung nach drei E2-Stories gegen die Baseline (E1: 30 bis 70 Minuten je Story, 50 bis 90 Zeilen, 8 bis 24 AC).

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | <Minuten> |
| Zeilen der Story-Datei | <n> |
| Eigene AC | <n> |
| Standardkriterien (Kennungen unter „Gilt“) | <n> |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | <n> |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | <n: …> |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl, je ein Stichwort; „0“ ausdrücklich nennen) | <n: …> |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf; aus Zeitstempeln der Ausgabedateien, nie geschätzt) | <Minuten je Phase> |
| Laufzahlen: Rauchtest-Teilläufe (Zahl aus den Logdateien, nicht aus dem Bericht), Volllauf (Welle statt Story, siehe AGENTS.md) | <n> |
