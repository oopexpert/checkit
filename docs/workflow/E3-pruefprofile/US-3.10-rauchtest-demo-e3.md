# US-3.10: Rauchtest und Demo-Anleitung für E3

- **Status:** Ready
- **Etappe:** E3 Prüfprofile und Qualitätsmerkmale
- **Priorität:** Must – die Roadmap verlangt, dass der Rauchtest die Demo abdeckt, und der Auftraggeber nimmt E3 anhand der Anleitung ab.
- **Abhängigkeiten:** alle E3-Stories (US-3.1 bis US-3.9); Muster US-2.30
- **Größe:** mittel (Rauchtest-Skript und Dokumentation; bewusst nicht `klein`: Lehre E2, Stories, die nur Skript oder Demo ändern, brauchen mindestens vier Gesamtläufe von je ca. 2 bis 3 Minuten; ein Auftrag, Budget 60 Minuten)
- **Parallelisierbar mit:** keine (letzte Welle; ändert `scripts/smoke/smoke.mjs`, `scripts/smoke/README.md` und `README.md`)

## Story

Als Auftraggeber möchte ich die E3-Demo in einem wiederholbaren Rauchtest im echten Browser und in einer Anleitung nachvollziehen können, damit ich Prüfprofile, Qualitätsmerkmale, die Vorschau der notwendigen Bewertungen, Löschblockaden und die Mandantengrenze abnehmen kann.

## Scope

- IN: E3-Abschnitte in `scripts/smoke/smoke.mjs` (Zusammenführung der Schritte aus US-3.1 bis US-3.9 zur Demo-Reise, Lücken schließen, E2-Aufräumschritte an die neuen Blockaden anpassen); Abschnitt „Demo: Prüfprofile (Etappe E3)“ in `README.md`; Anpassung von `scripts/smoke/README.md`; Gegenproben.
- OUT: neue Fachfunktionen; Screenreader, 200-%-Zoom, Kontrast (einmal je Etappe vom Auftraggeber, nicht automatisiert); Firefox/Safari; Prüfungen und Bewertungen (E4).

## Gilt

Browser-Rauchtest nach `scripts/smoke/README.md` (Lauf über `scripts/smoke/run-isolated.ps1` im eigenen Compose-Projekt `checkitsmoke`, frischer Stack; echte Mausklicks; Passwörter zufällig, nie ausgegeben; neue Abschnitte nur dort einsortiert, wo der Folgeschritt den Anmeldezustand vorfindet, der Zustand am Abschnittsende steht im Kommentar; nach `navigateDirect` auf das konkrete Element warten).

## Eigene Akzeptanzkriterien

- **AC1 – Reise in Schritten (Demo der Roadmap):** Given ein frischer Stack und die E2-Reise (Mandant „Klinik Nord“, Manager „anna“), When der Rauchtest läuft, Then bestehen zusätzlich benannte E3-Schritte: anna legt die Kategorien „Sanitär“ (Zuordnungen Sauberkeit mit Gewichtung 5 und Geruch mit 3) und „Flur“ (Sauberkeit 5) an, die Prüfobjekte „WC 1“, „WC 2“ und „Flur EG“, legt das Prüfprofil „Standard“ an (der Hinweis „Prüfschema von ‚Klinik Nord‘“ ist sichtbar, es gibt kein Schemafeld), die Qualitätsmerkmaltypen „sichtbar sauber“ und „geruchsfrei“, setzt in der Matrix die Haken (Sanitär, Sauberkeit, sichtbar sauber), (Sanitär, Geruch, geruchsfrei), (Flur, Sauberkeit, sichtbar sauber) und liest im Tab „Notwendige Bewertungen“ **5** ab.
- **AC2 – Abnahmefall 5, 7, 10:** Given dieselbe Reise, Then zeigt der Schritt „Abnahmefall“ per Textabfrage: nach dem Anlegen des Prüfobjekts „WC 3“ in „Sanitär“ **7** notwendige Bewertungen (gruppiert nach Prüfobjekt, alphabetisch), nach der neuen Zuordnung „Fenster“ in „Sanitär“ ohne Haken weiter **7**, nach dem Haken (Sanitär, Fenster, geruchsfrei) **10**; der Abschnitt „Nicht abgedeckte Prüfobjekte“ nennt ein Prüfobjekt einer Kategorie ohne Qualitätsmerkmal (Fall mit „Büro 1“ in einer Kategorie „Büro“); Maximalwert und Einheit erscheinen bei dem Prüfmerkmal, das anna dafür angelegt hat.
- **AC3 – Verständliche Fehler und Blockaden:** Given dieselbe Reise, Then zeigen die Schritte „Doppelter Name“ (Prüfprofil „standard“: Feldfehler, Fokus im Feld, Eingabe bleibt) und „Löschen mit Abhängigkeit“ das tatsächliche Verhalten per Fokus- und Textabfrage, nicht nur per Statuscode: Zuordnung entfernen blockiert (Dialog bleibt offen, nennt „Standard“, Fokus im Dialog, genau ein `DELETE` bei Doppelklick), Kategorie löschen blockiert (nennt „Standard“), Qualitätsmerkmaltyp löschen blockiert (nennt „Sanitär / Sauberkeit“ und die weiteren), Mandant löschen blockiert (Zähler „1 Prüfprofil“); ein Haken wird in der Matrix mit Fokus auf dem Kästchen gesetzt und entfernt, auch mit der Leertaste, und bleibt nach Neuladen erhalten.
- **AC4 – Aufräumen:** Given die Fachdaten, Then löscht anna zuerst das Prüfprofil „Standard“ (Dialog nennt Anzahlen der Qualitätsmerkmale und Qualitätsmerkmaltypen, Fokus auf `h1` der Liste), danach Prüfmerkmal, Prüfobjekte, Zuordnungen, Kategorien und Typen wie in E2; danach gelingt „Mandant löschen“ für den Administrator; `attemptCleanup` entfernt Mandant und Benutzer auch nach Fehlschlägen, die E2-Aufräumschritte sind an die neue Reihenfolge (Prüfprofil vor Kategorie/Typ) angepasst.
- **AC5 – Rollengrenzen und Mandantengrenze:** Given Prüfer „ben“ und der Administrator, Then sehen beide unter der Adresse der Prüfprofile „Keine Berechtigung“ (Navigationspunkt „Prüfprofile“ fehlt); Given ein zweiter Mandant, Then zeigt die Adresse seiner Prüfprofile für annas Konto „Dieser Mandant existiert nicht mehr.“ (Mandantengrenze, nicht unterscheidbar von einem nie vorhandenen Mandanten).
- **AC6 – Ergebnis und Responsivität:** Given der Lauf, Then Exit-Code 0 bei allen Schritten, 1 bei Assertion-Fehler, 2 bei fehlender Konfiguration; je Schritt `OK`/`FAIL` mit Laufzeit; `HINWEIS`-Zeilen stehen im Bericht; Passwörter weder in URLs, Ausgaben noch Logs; auf 320 px zeigen Detailseite, Matrix (als Gruppen) und Vorschau alle Inhalte und Funktionen ohne horizontales Scrollen der Seite.
- **AC7 – Gegenproben:** Given eine Kopie des Repos (wie `scripts/smoke/README.md`, `docker compose build` danach für das Image `checkit-frontend:local` nicht vergessen), When (a) der Dialog bei `CATEGORY_TYPE_IN_USE` mit Prüfprofilen schließt statt offen zu bleiben und (b) die Mandantengrenze entfernt wird (Manager sieht den fremden Mandanten), Then endet der Lauf je mit Exit 1 und rotem Schritt „US-3.6 Zuordnung entfernen: blockiert durch Prüfprofil“ bzw. „Mandantengrenze“ (die Meldung des Schritts nennt die erwartete Assertion); der unveränderte Stand ist in einer eigenen Probe-Kopie grün (Basisvergleich); Kopie und Compose-Ressourcen sind entfernt; das Image `checkit-frontend:local` ist danach neu gebaut.
- **AC8 – Demo-Anleitung:** Given `README.md`, Then führt der Abschnitt „Demo: Prüfprofile (Etappe E3)“ nach der Skizze der Roadmap („Profil zu Schema anlegen → Qualitätsmerkmale wählen → Vorschau listet die daraus folgenden notwendigen Bewertungen“) mit den Daten aus AC1 und AC2 durch (Voraussetzung: Demo E2 ist durchlaufen oder der Stack frisch mit E2-Daten), mit erwarteter Beobachtung je Schritt, mit den Blockaden und dem Aufräumen; die Anleitung nennt die Zahlen 5, 7, 10; Texte entsprechen wörtlich der Oberfläche (Abgleich gegen `de.json`: jeder zitierte Text ist dort zu finden); Passwörter nur als Platzhalter.

## Prüfung

Skript-/Doku-Story: kein Standardkriterium aus dem Katalog; kein T1 bis T3. Je Schritt ein Rauchtest-Schritt (T4). Zeit: mindestens vier Gesamtläufe einplanen (Wiederaufnahme ab Schritt gibt es nicht), Läufe im Hintergrund über `run-isolated.ps1`, kurze Abfragen, nach 6 Minuten ohne `Ergebnis:` abbrechen; ein roter Schritt wird vor jeder Nachbesserung diagnostiziert (echter Mangel oder Skriptfehler, mit Browserbeleg).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T4 | Rauchtest: Schritte „US-3.10 Prüfprofil und Qualitätsmerkmaltypen anlegen“, „US-3.10 Haken setzen“, „US-3.10 Vorschau: 5“ | ✖ offen |
| AC2 | T4 | Rauchtest: Schritt „US-3.10 Abnahmefall 5, 7, 10“, „US-3.10 Nicht abgedeckte Prüfobjekte“ | ✖ offen |
| AC3 | T4 | Rauchtest: „US-3.10 Doppelter Name“, „US-3.10 Zuordnung entfernen: blockiert“, „US-3.10 Kategorie löschen: blockiert“, „US-3.10 Qualitätsmerkmaltyp löschen: blockiert“, „US-3.10 Mandant löschen: blockiert“, „US-3.10 Haken per Tastatur“ | ✖ offen |
| AC4 | T4 | Rauchtest: „US-3.10 Prüfprofil löschen“, „US-3.10 Aufräumen und Mandant löschen“ (Fortsetzung der E2-Schritte) | ✖ offen |
| AC5 | T4 | Rauchtest: „US-3.10 Prüfer und Administrator ohne Prüfprofile“, „US-3.10 Mandantengrenze Prüfprofile“ | ✖ offen |
| AC6 | T4 | Lauf `scripts/smoke/run-isolated.ps1` gegen frischen Stack (Exit 0; ohne `SMOKE_ADMIN_START_PASSWORD` Exit 2); Startpasswort in den Ausgabedateien nicht enthalten; Schritt „US-3.10 Prüfprofile bei 320 px“ | ✖ offen |
| AC7 | T4 | Gegenproben (a) und (b) in Kopie, je Exit 1 am benannten Schritt; Basisvergleich unverändert grün; Image neu gebaut | ✖ offen |
| AC8 | – | Textabgleich der README-Demo gegen `de.json` (zitierte Texte); Durchlauf der Anleitung anhand der Schritte (Handdurchlauf durch den Auftraggeber bei der Abnahme) | ✖ offen |

## Annahmen und offene Fragen

- Annahme: US-3.1 bis US-3.9 haben bereits eigene Abschnitte „US-3.x …“ im Skript ergänzt; US-3.10 ordnet sie zur Demo-Reise, schließt Lücken und passt die E2-Aufräumschritte an (Prüfprofil vor Kategorie und Typen; `CLIENT_NOT_EMPTY` nennt jetzt auch Prüfprofile). Die Schrittnamen in der Prüftabelle sind Vorschläge; der Entwickler passt sie an die vorhandenen Abschnitte an.
- Annahme: Der Fall „Nicht abgedeckte Prüfobjekte“ benötigt eine zusätzliche Kategorie mit einem Prüfobjekt ohne Qualitätsmerkmal; die Daten sind Teil des Skripts, nicht der Pflichtreise der Anleitung.
- Hinweis: Wächst `smoke.mjs` unübersichtlich, teilt der Entwickler in Module (Entscheidung `@architect`).
- Die Demo-Anleitung der Etappe steht laut Roadmap in `orchestration-summary.md`; sie verweist auf den README-Abschnitt (Orchestrator).
- Beim Etappenende fällig (nicht Teil dieser Story): AGENTS.md-Prüfung, Prozess-Retrospektive, Glossar um „Notwendige Bewertung“ (falls nicht schon mit US-3.7 geschehen).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 23:28 | Aus Story-Schnitt E3 und Roadmap (Demo-Skizze E3) |
| In Progress (**Beginn**) | | |
| Done (**Commit**) | | Zeit laut `git log`; Messung unten ausgefüllt |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | |
| Zeilen der Story-Datei | |
| Eigene AC | 8 |
| Standardkriterien (Kennungen unter „Gilt“) | 0 (Skript-/Doku-Story) |
| Agentenübergaben | |
| Im Browser gefundene Mängel | |
| Laufzahlen (Gesamtläufe, Gegenproben) | |
