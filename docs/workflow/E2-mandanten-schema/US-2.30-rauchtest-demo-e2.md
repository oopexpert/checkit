# US-2.30: Rauchtest und Demo-Anleitung für E2

- **Status:** Draft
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
| AC1, AC2 | Lauf `node scripts/smoke/smoke.mjs` gegen frischen Stack: Schritte „Mandant und Manager anlegen“, „Schema anlegen“, „Gewichtung und Prüfmerkmal“, „Doppelter Name“, „Löschen mit Abhängigkeit“ | |
| AC3 | Rauchtest: Schritte „Prüfer ohne Pflegefunktionen“, „Administrator ohne Fachdaten“, „Manager ernennt keinen Manager“ | |
| AC4 | Rauchtest: Schritte „Mandant löschen blockiert“, „Aufräumen und Mandant löschen“, „Mandant nicht mehr vorhanden“ | |
| AC5 | Lauf mit Exit 0; Lauf ohne `SMOKE_ADMIN_START_PASSWORD` mit Exit 2; Durchsicht der Ausgabe | |
| AC6 | Gegenprobe (a) und (b) mit Protokoll in der Etappenzusammenfassung: erwartet je Exit 1 | |
| AC7 | Durchlauf der Anleitung von Hand durch den Product Owner gegen frischen Stack; Abgleich der Texte mit der Sprachdatei | |

## Annahmen und offene Fragen

- Annahme: US-2.9 bis US-2.29 haben bereits eigene Schritte ergänzt; US-2.30 ordnet sie zur Demo-Reise, schließt Lücken und passt die README an. Wächst `smoke.mjs` unübersichtlich (aktuell ca. 22 KB), teilt der Entwickler in Module (Entscheidung `@architect`).
- Die Demo-Anleitung der Etappe steht laut Roadmap in `orchestration-summary.md`; sie verweist auf den README-Abschnitt (Orchestrator).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt und Roadmap (Demo-Skizze E2) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
