# US-Z1.7: Rauchtest, Datenbasis und Demo-Anleitung für Z1 (Abnahme)

- **Status:** Draft
- **Etappe:** Z1 Zugehörige je Mandant
- **Priorität:** Must – schließt die Etappe ab: Gesamtlauf gegen frischen Stack, angepasste Altabschnitte, Demo-Anleitung; Voraussetzung für Release und Deployment (Entscheidung Z8).
- **Abhängigkeiten:** US-Z1.1 bis US-Z1.6 (alle Done); die Abschnitte und Daten je UI-Story (Z1.3 bis Z1.5) liegen schon dort, diese Story bündelt Abnahme, Altabschnitte und Dokumentation
- **Größe:** groß (nur Skript, Daten, Dokumentation; mindestens vier Gesamtläufe einplanen, Aufträge je Zerlegungsstufe: Daten/Abzug, Altabschnitte, Abnahmelauf und Gegenproben, Demo)
- **Parallelisierbar mit:** keine (letzte Story der Etappe; Konfliktstellen: `smoke.mjs`, `dataset/`, `seed.mjs`, README)

## Story

Als Auftraggeber möchte ich Z1 anhand einer Demo-Anleitung und eines grünen Gesamtlaufs abnehmen, damit klar ist, dass Zugehörige, der eingeschränkte Blick des Managers, die Bestandsmigration und der Rückbau im Browser und gegen frischen Stack funktionieren.

## Scope

- IN: Anpassung aller bestehenden Rauchtest-Abschnitte und Daten, die durch Z1 ihre Annahmen verlieren (Prüfer ohne Zugehörigkeit, Leserolle, „Benutzerauswahl nicht verfügbar“, Manager-Dialogtext, Mandant-löschen-Dialog, Leerzustand „Meine Mandanten“); Konten und Namenskonstanten (`scripts/smoke/dataset/schema.mjs`); Abzug neu; Gesamtlauf (`run-isolated.ps1`, Scope `full`, wegen Bootstrap, Start und Migration); Gegenproben; Demo-Anleitung im README; Stand im Story-Index.
- OUT: neue Fachfunktionen; Release und Deployment (Orchestrator, Entscheidung Z8); die Rauchtest-Abschnitte von Z1.3 bis Z1.5 (liegen dort).

## Gilt

keine Standardkriterien (Skript- und Dokumentationsstory; die Standardkriterien der UI-Stories werden dort belegt).

## Eigene Akzeptanzkriterien

- **AC1 – Datenbasis:** Given die Daten des Rauchtests, When der Abzug neu erzeugt wird (`seed.ps1`), Then gibt es je Interaktion ein eigenes benanntes Objekt (Namen als Konstanten in `schema.mjs`, keine Literale in Abschnitten): ein Mandant mit reinem Zugehörigen (Vorschlag: Konto „emil“), einer mit Zugehörigem und Prüfer (Vorschlag „dora“), einer ohne Zugehörige, einer mit Manager „anna“ zur Beförderung; Prüfer der Daten sind zuerst Zugehörige; `verify-dataset.mjs` ist grün; ein Lauf gegen einen veralteten Abzug zählt nicht.
- **AC2 – Abschnitte und Präfixe:** Given alle Abschnitte von Z1 und die angepassten Altabschnitte, When `node scripts/smoke/tools/check-prefixes.mjs` und der Typcheck des Skripts laufen, Then 0 Verstöße; jeder `step()`-Name beginnt mit einem Präfix aus `DATA_SECTIONS` (Vorschlag `US-Z1.3 `, `US-Z1.4 `, `US-Z1.5 `, `US-Z1.6 ` mit je einem Startkonto: Administrator bzw. „anna“ bzw. „emil“); die Reihenfolge der `run()`-Aufrufe ist die Ausführungsreihenfolge.
- **AC3 – Altabschnitte angepasst:** Given die Umstellung, When per Textsuche in `smoke.mjs` und `dataset/` nach den alten Annahmen gesucht wird (Leserolle, „User Directory“, „Benutzerauswahl nicht verfügbar“, „Zugeordnete Prüfer bleiben bestehen“, alter Text des Mandant-löschen-Dialogs, „Der Administrator oder ein Manager ordnet Sie zu“, Zuordnung eines Prüfers ohne Zugehörigkeit, Manager als Prüfer-Kandidat), Then gibt es 0 Treffer und die betroffenen Abschnitte (E2 Manager und Prüfer, Mandant löschen, „Rollen …“) sind angepasst und grün.
- **AC4 – Gesamtlauf:** Given ein frischer Stack (`docker compose down -v`, `up -d --build` über `run-isolated.ps1`, Scope `full`), When der Volllauf läuft, Then endet er mit einer Ergebniszeile ohne rote Schritte; der Orchestrator liest sie mit `scripts\test-result.ps1` aus der Ausgabedatei; mindestens vier Gesamtläufe sind eingeplant, die Zahl der tatsächlichen steht in der Messung.
- **AC5 – Gegenproben:** Given die Wirkungen von Z1.3 bis Z1.6, When je Schutz ein bestehender Sollwert mit `scripts\smoke\tools\gegenprobe.ps1` verfälscht wird, Then wird der Lauf an genau dieser Assertion rot und mit Original wieder grün: (a) Prüfer-Auswahl enthält nur Zugehörige (ein Benutzer ohne Zugehörigkeit darf nie erscheinen), (b) Prüfer verliert beim Entzug der Zugehörigkeit den Zugriff, (c) Manager sieht keine fremden Benutzer; höchstens zwei Gegenproben je Story, Kopien liegen nicht im Repository (`Get-ChildItem scripts\smoke -Filter "_*"` leer).
- **AC6 – Demo-Anleitung:** Given das README, When der Auftraggeber die Anleitung „Demo: Zugehörige je Mandant (Z1)“ befolgt, Then kann er: als Administrator einen Benutzer einem Mandanten zuordnen, als dieser Benutzer „Meine Mandanten“ mit der Rolle „Zugehöriger“ sehen, als Manager in „Prüfer“ nur Zugehörige wählen (ein fremder Benutzer erscheint nicht), den Zugehörigen als Prüfer eintragen, als Administrator die Zugehörigkeit entziehen (Prüferrolle entfällt mit), einen Manager befördern und entziehen, und er erfährt, dass Bestandsmigration und Rückbau im Bootstrap der Administratorsitzung laufen (spätestens bei der ersten Administratoranmeldung nach dem Update; bis dahin Übergangsmodus wie die Vorversion) und welche Zeile im Betriebslog sie belegt; die Anleitung nennt, was von Hand abzunehmen bleibt (Screenreader, 200 %-Zoom, Kontrast) und den Rollback-Hinweis aus Z1.6 AC8.
- **AC7 – Index und Hinweise:** Given der Abschluss, When Story-Dateien Done sind, Then stehen die Stories in `docs/stories/INDEX.md`; neue wiederkehrende Kriterien werden nur dann in `standard-kriterien.md` aufgenommen, wenn mindestens zwei Stories sie brauchen (hier: Kandidat „Prüfer ohne Zugehörigkeit = 404“ aus Z1.2/Z1.5; Entscheidung am Etappenende).

## Prüfung

> Testnamen sind Vorschläge. Ebene durchgehend T4 (Skript); T1 bis T3 liegen in den Stories Z1.1 bis Z1.6.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T4 | `scripts\smoke\verify-dataset.mjs` nach `seed.ps1` | ✖ |
| AC2 | T4 | `tools\check-prefixes.mjs` (0 Verstöße), Typcheck (0 TS2304/TS2307) | ✖ |
| AC3 | T4 | Textsuche mit Grep über `smoke.mjs`, `lib/`, `dataset/` (0 Treffer, Ausgabe im Bericht) | ✖ |
| AC4 | T4 | `run-isolated.ps1` Scope `full`, Ergebniszeile aus der Ausgabedatei | ✖ |
| AC5 | T4 | `gegenprobe.ps1` (a), (b), (c), rote und grüne Ergebniszeile | ✖ |
| AC6 | – | Durchlauf der Demo-Anleitung durch den Orchestrator (Schritt für Schritt gegen den Dev-Stack) | ✖ |
| AC7 | – | Sichtprüfung `INDEX.md` | ✖ |

## Annahmen und offene Fragen

- Annahme: Der Altzustand „Prüfer ohne Zugehörigkeit“ (Bestandsmigration) lässt sich in der Datenbasis nicht herstellen, ohne die neue Schnittstelle zu umgehen; er ist durch T3 in Z1.2 belegt, die Demo-Anleitung nennt nur die Logzeile.
- Annahme: Der Vortest (Erstanmeldung, leere DB) bleibt wegen Bootstrap und Start im Scope `full` (Pfadregel `smoke-scope.ps1`: Backend-Start/Bootstrap berührt).
- Hinweis: Vor „Done“ gilt die Regel „nach dem letzten grünen Teillauf keine Texte oder Selektoren mehr ändern“.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-19 | Product Owner |
| In Progress (**Beginn**) | | |
| Done (**Commit**) | siehe git log | |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | |
| Zeilen der Story-Datei | |
| Eigene AC | 7 |
| Standardkriterien | 0 |
| Agentenübergaben | |
| Im Browser gefundene Mängel (Zahl, Stichwort) | |
| Laufzahlen (Teilläufe, Gesamtläufe) | |
