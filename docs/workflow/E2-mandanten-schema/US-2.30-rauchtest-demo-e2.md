# US-2.30: Rauchtest und Demo-Anleitung für E2

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – die Roadmap verlangt, dass der Rauchtest die Demo abdeckt, und der Auftraggeber nimmt E2 anhand der Anleitung ab.
- **Abhängigkeiten:** alle E2-Stories (US-2.1 bis US-2.29)
- **Größe:** klein (Rauchtest-Skript und Dokumentation)
- **Parallelisierbar mit:** keine (Welle 14; ändert `scripts/smoke/smoke.mjs` und `README.md`)

## Story

Als Auftraggeber möchte ich die E2-Demo in einem wiederholbaren Rauchtest im echten Browser und in einer Anleitung nachvollziehen können, damit ich Mandanten, Schema, Rollengrenzen und verständliche Fehler abnehmen kann.

## Scope

- IN: E2-Abschnitte in `scripts/smoke/smoke.mjs` (Zusammenführung der Schritte aus US-2.9 bis US-2.29, Lücken schließen); Abschnitt „Demo: Mandanten und Schema (Etappe E2)“ in `README.md`; Anpassung von `scripts/smoke/README.md`; Gegenprobe.
- OUT: neue Fachfunktionen; Screenreader, 200 %-Zoom, Kontrast (einmal je Etappe vom Auftraggeber, nicht automatisiert); Firefox/Safari.

## Gilt

Browser-Rauchtest nach `scripts/smoke/README.md` (frischer Stack: `docker compose down -v`, `up -d --build`; echte Mausklicks; Passwörter zufällig, nie ausgegeben).

## Eigene Akzeptanzkriterien

- **AC1 – Reise in Schritten:** Given ein frischer Stack, When der Rauchtest läuft, Then bestehen zusätzlich zu den 14 E1-Schritten benannte E2-Schritte: Administrator legt Mandant „Klinik Nord“ an und macht Benutzer „anna“ zum Manager; anna meldet sich an (Passwortwechsel), legt Kategorie „Sanitär“, Prüfmerkmaltyp „Sauberkeit“ (Einheit „Stück“) und Prüfobjekt „WC“ an, ordnet den Typ mit Gewichtung zu und legt das Prüfmerkmal mit Maximalwert an.
- **AC2 – Verständliche Fehler:** Given dieselbe Reise, Then zeigen die Schritte „Doppelter Name“ (Kategorie „sanitär“: Feldfehler, Fokus im Feld, Eingabe bleibt) und „Löschen mit Abhängigkeit“ (Zuordnung entfernen und Kategorie löschen blockiert, Dialog bleibt offen, nennt „WC“, Fokus im Dialog, genau ein `DELETE` bei Doppelklick) das tatsächliche Verhalten per Fokus- und Textabfrage, nicht nur per Statuscode.
- **AC3 – Rollengrenzen:** Given Prüfer „ben“ (von anna zugeordnet), Then sieht er keine Pflegefunktionen („Keine Berechtigung“ unter derselben Adresse); der Administrator sieht unter der Adresse der Fachdaten „Keine Berechtigung“; anna kann keinen weiteren Manager ernennen (Aktion nicht angeboten, direkter Aufruf 403 `FORBIDDEN`).
- **AC4 – Aufräumen:** Given die Fachdaten, Then blockiert „Mandant löschen“ zuerst (`CLIENT_NOT_EMPTY`, Anzahlen), anna löscht Prüfmerkmal, Prüfobjekt, Zuordnung, Kategorie und Typ, danach löscht der Administrator den Mandanten (Fokus auf `h1`); annas Direktaufruf zeigt „Dieser Mandant existiert nicht mehr.“. `attemptCleanup` entfernt Mandant und Benutzer auch nach Fehlschlägen.
- **AC5 – Ergebnis:** Exit-Code 0 bei allen Schritten, 1 bei Assertion-Fehler, 2 bei fehlender Konfiguration; je Schritt `OK`/`FAIL` mit Laufzeit; Passwörter weder in URLs, Ausgaben noch Logs.
- **AC6 – Gegenprobe:** Given eine Kopie des Repos (wie `scripts/smoke/README.md`), When (a) der Dialog bei `CATEGORY_TYPE_IN_USE` schließt statt offen zu bleiben und (b) die Mandantengrenze entfernt wird (Manager sieht fremden Mandanten), Then endet der Lauf je mit Exit 1 und rotem Schritt „Zuordnung entfernen: blockiert“ bzw. „Mandantengrenze“; der unveränderte Stand ist grün; Kopie und Compose-Ressourcen sind entfernt.
- **AC7 – Demo-Anleitung:** Given `README.md`, Then führt der Abschnitt nach der Skizze der Roadmap (Mandant anlegen, anna zum Manager, Kategorie, Typ, Prüfobjekt, Gewichtung und Maximalwert, doppelter Name, Löschen mit Abhängigkeit, Prüfer „ben“, Administrator ohne Fachdaten, Manager ernennt keinen Manager) mit erwarteter Beobachtung je Schritt; Texte entsprechen wörtlich der Oberfläche; Passwörter nur als Platzhalter.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| AC1, AC2 | Lauf `node scripts/smoke/smoke.mjs` gegen frischen Stack: Schritte „Mandant und Manager anlegen“, „Schema anlegen“, „Gewichtung und Prüfmerkmal“, „Zuordnung entfernen: blockiert“, „Doppelter Name“, „Löschen mit Abhängigkeit“ | grün (Lauf 6: 124/124) |
| AC3 | Rauchtest: Schritte „Prüfer ohne Pflegefunktionen“, „Administrator ohne Fachdaten“, „Manager ernennt keinen Manager“, „Mandantengrenze“ | grün (Lauf 6) |
| AC4 | Rauchtest: Schritte „Mandant löschen blockiert“, „Aufräumen und Mandant löschen“, „Mandant nicht mehr vorhanden“ | grün (Lauf 6); kein Bereinigungshinweis |
| AC5 | Lauf mit Exit 0 (Skriptcode: `process.exitCode = 1` nur bei Fehlschlag; der Prozess-Wrapper gab den Code nicht aus, daher nicht direkt gemessen); Lauf ohne `SMOKE_ADMIN_START_PASSWORD`: Exit 2 (gemessen); Startpasswort in 12 Ausgabedateien nicht enthalten | erfüllt, Exit 0 nur aus dem Code abgeleitet |
| AC6 | Gegenprobe (a) Dialog schließt bei `CATEGORY_TYPE_IN_USE` (`CategoryTypesSection.tsx`): 122/124, rot an „Zuordnung entfernen: blockiert“ und am älteren US-2.25-Schritt; Gegenprobe (b) Mandantengrenze entfernt (`ClientContextResolver.forMember`): 122/124, rot an „Mandantengrenze“ und am älteren US-2.14-Schritt; unverändert grün im Hauptstack (keine eigene unveränderte Probe-Kopie gefahren); Probe-Ressourcen und Kopie entfernt | erfüllt |
| AC7 | Texte der README-Demo gegen `de.json` abgeglichen (Schlüssel geprüft, Korrekturen: „Prüfmerkmale (n)“, Löschaktion auf der Umbenennen-Seite, Wortlaut der Blockademeldung, Schritt 10 mit Adressen). **Durchlauf der Anleitung von Hand NICHT erfolgt**; Abnahme durch den Auftraggeber | Abgleich erfüllt, Handdurchlauf offen |

## Annahmen und offene Fragen

- Annahme: US-2.9 bis US-2.29 haben bereits eigene Schritte ergänzt; US-2.30 ordnet sie zur Demo-Reise, schließt Lücken und passt die README an. Wächst `smoke.mjs` unübersichtlich (aktuell ca. 22 KB), teilt der Entwickler in Module (Entscheidung `@architect`).
- Die Demo-Anleitung der Etappe steht laut Roadmap in `orchestration-summary.md`; sie verweist auf den README-Abschnitt (Orchestrator).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt und Roadmap (Demo-Skizze E2) |
| In Progress | 2026-12-08 12:29 | Auftrag an Frontend-Entwickler (Skript, README) |
| Done (**Commit**) | siehe `git log` | Rauchtest 124/124, Gegenproben (a) und (b) rot, README-Demo; Handdurchlauf der Anleitung offen (Abnahme durch Auftraggeber) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 12:29, Commit siehe `git log` (Budget 30 Minuten klar überschritten, ca. 70 Minuten: Auftrag Entwickler 12:29–13:10 mit 5 Skriptläufen statt höchstens 3, danach 5 Orchestrator-Läufe, Gegenproben, Doku) |
| Zeilen der Story-Datei | ca. 70 |
| Eigene AC | 7 |
| Standardkriterien | 0 (Skript-/Doku-Story) |
| Agentenübergaben | 1 Auftrag (Frontend-Entwickler) |
| Im Browser gefundene Mängel | 0 Anwendungsmängel; 5 Skriptfehler: Prüferzuordnung als Administrator statt als Manager (Entwickler diagnostizierte richtig), drei fehlende Wartebedingungen nach `navigateDirect`/Detailseite (Kategorie löschen, Mandant löschen, Benutzer löschen), Demo-Block an falscher Stelle einsortiert (Folgeschritt erwartete angemeldeten Manager) |
| Laufzahlen | Entwickler 5 Skriptläufe (Grenze 3 überschritten); Orchestrator 6 Gesamtläufe (je frischer Stack; die Fehler lagen jeweils an einer neuen Stelle hinter der vorherigen, daher kein Weiterarbeiten am laufenden Stack möglich: Admin-Passwort bleibt im Volume, das Skript startet immer mit Startpasswort) und 2 Gegenproben-Läufe |

## Backlog

- Das Skript kann nicht ab einem Schritt fortgesetzt werden (jeder Lauf braucht einen frischen Stack); ein Wiederaufnahme-Modus (anmelden mit gesetztem Neu-Passwort, Schritte ab Nummer) würde Diagnoseläufe von 2 auf unter 1 Minute verkürzen.
- `smoke.mjs` hat jetzt ca. 2800 Zeilen und 270 KB; Aufteilung in Module (Helfer, Abschnitte je Story) wäre überfällig (Architektenentscheidung laut Annahme der Story).
- Der Prozess-Wrapper (`Start-Process`) gibt den Exit-Code nicht aus; Hilfsskript, das den Code protokolliert.
