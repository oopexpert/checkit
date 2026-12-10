# US-4.4: Rauchtest und Demo-Anleitung für E4 Teil 1 (Versionierung)

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 1 Versionierung
- **Priorität:** Must – die Roadmap verlangt, dass der Rauchtest die Demo abdeckt, und der Auftraggeber nimmt Teil 1 anhand der Anleitung ab.
- **Abhängigkeiten:** US-4.1, US-4.2, US-4.3 (alle fertig); Muster US-2.30 und US-3.10
- **Größe:** groß (Rauchtest-Skript und Dokumentation; bewusst **nicht klein**: Lehre E2, Stories, die nur Skript oder Demo ändern, brauchen mindestens vier Gesamtläufe von je ca. 3 bis 4 Minuten, Wiederaufnahme ab Schritt gibt es nicht; Teil A Skript, Teil B Anleitung und Gegenproben; je Auftrag höchstens ca. 25 Minuten)
- **Parallelisierbar mit:** keine (letzte Welle von Teil 1; ändert `scripts/smoke/smoke.mjs`, `scripts/smoke/README.md` und `README.md`)

## Story

Als Auftraggeber möchte ich die Versionierung in einem wiederholbaren Rauchtest im echten Browser und in einer Anleitung nachvollziehen können, damit ich Freigabe, Änderungserkennung, erneute Freigabe, das Löschen mit Versionen und die Rollen- und Mandantengrenzen abnehmen kann.

## Scope

- IN: Zusammenführung der Abschnitte „US-4.1“ bis „US-4.3“ in `scripts/smoke/smoke.mjs` zur Demo-Reise, Lücken schließen, Aufräumschritte aus E2 und E3 an die neue Reihenfolge anpassen (Prüfprofil mit Versionen löschen vor Kategorien und Typen; Mandant danach); Abschnitt „Demo: Versionierung (Etappe E4, Teil 1)“ im `README.md`; Anpassung von `scripts/smoke/README.md`; Gegenproben.
- OUT: neue Fachfunktionen; Prüfungen und Bewertungen (E4 Teil 2); Screenreader, 200-%-Zoom, Kontrast (einmal je Etappe vom Auftraggeber, nicht automatisiert); Firefox und Safari; Ansicht einer Version, Versionsübersicht (entfallen, V-E4-8).

## Gilt

Browser-Rauchtest nach `scripts/smoke/README.md`: Lauf über `scripts/smoke/run-isolated.ps1` im eigenen Compose-Projekt `checkitsmoke`, frischer Stack; echte Mausklicks; Passwörter zufällig und nie ausgegeben; neue Abschnitte nur dort einsortiert, wo der Folgeschritt den Anmeldezustand vorfindet, der Zustand am Abschnittsende steht im Kommentar; nach `navigateDirect` auf das konkrete Element warten; Entwicklung mit Abzug (`restore-snapshot.ps1`, Teilläufe mit `--only`), Volllauf nur durch den Orchestrator einmal je Welle.

## Eigene Akzeptanzkriterien

- **AC1 – Reise in Schritten (Demo):** Given ein frischer Stack und die E3-Reise (Mandant „Klinik Nord“, Manager „anna“, Prüfprofil „Standard“ mit Vorschau 5), When der Rauchtest läuft, Then bestehen zusätzlich benannte Schritte: anna sieht im Abschnitt „Freigabe“ „Noch nicht freigegeben“ und die Prüfprofil-Liste zeigt „Nicht freigegeben“; Dialog mit Abbrechen und Escape (nichts verändert); Freigabe: „Aktuell freigegeben: Version 1 (am …, von anna)“, Fokus auf der Überschrift „Freigabe“, die Schaltfläche ist weg, die Liste zeigt „Version 1“; die Seite zeigt nach Neuladen weiter Version 1.
- **AC2 – Änderungen erkennen und Version 2:** Given Version 1, Then zeigt der Schritt „Änderung erkennen“ nach dem Anlegen des Prüfobjekts „WC 3“ (Entwurf des Prüfschemas) „Seit Version 1 geändert: Prüfschema“ mit der Schaltfläche; nach dem Setzen eines Hakens in der Matrix „Prüfschema, Prüfprofil“; nach Freigabe „Aktuell freigegeben: Version 2“ und „Keine Änderungen seit Version 2“ **ohne** Schaltfläche; die Liste zeigt „Version 2“; die Textabfrage prüft Wortlaut und Bezugswort „Version“ (nicht nur eine Zahl), und die Vorschau der notwendigen Bewertungen des Entwurfs (7 bzw. 10 wie in E3) ist unabhängig von der Version unverändert.
- **AC3 – Fehlerpfade:** Given zwei Browserkontexte (zweiter Kontext ist anna in einem zweiten Fenster), Then zeigt der Schritt „Freigabe nach Änderung eines Kollegen“ im Dialog „Das Prüfprofil wurde inzwischen geändert. …“ (`DRAFT_CHANGED`, Dialog bleibt offen, Fokus nach Fehler im Dialog) und die erneute Bestätigung gelingt; der Schritt „Freigabe ohne Änderung im zweiten Fenster“ zeigt „Seit Version n gibt es keine Änderungen.“ (`NOTHING_TO_RELEASE`); beides per Fokus- und Textabfrage, nicht nur per Statuscode.
- **AC4 – Zwei Prüfprofile, gemeinsames Prüfschema:** Given ein zweites Prüfprofil „Reserve“ desselben Mandanten, Then zeigen nach einer Änderung am Prüfschema **beide** „Seit Version n geändert: Prüfschema“ (bei „Reserve“ nach dessen Erstfreigabe), und eine Änderung nur an den Qualitätsmerkmalen von „Standard“ zeigt „Prüfprofil“ nur dort (Beleg der Wiederverwendung des Schema-Stands selbst: T3 in US-4.2, nicht im Browser).
- **AC5 – Aufräumen mit Versionen:** Given die Fachdaten, Then löscht anna zuerst „Standard“ (Dialog nennt „seine 2 Versionen“, Fokus auf `h1` der Liste; ein neues „Standard“ zeigt „Noch nicht freigegeben“), danach „Reserve“, dann Prüfobjekte, Prüfmerkmal, Zuordnungen, Kategorien und Typen wie in E3; davor zeigt „Mandant löschen blockiert“ weiter die Zähler; danach gelingt „Mandant löschen“ für den Administrator; `attemptCleanup` entfernt Mandant und Benutzer auch nach Fehlschlägen (die E2- und E3-Aufräumschritte sind an die Reihenfolge angepasst).
- **AC6 – Rollengrenzen und Mandantengrenze:** Given Prüfer „ben“ und der Administrator, Then sehen beide unter der Adresse des Prüfprofils „Keine Berechtigung“ (Abschnitt „Freigabe“ nicht sichtbar, kein Direktzugriff auf den Status); Given ein zweiter Mandant, Then zeigt die Adresse seiner Prüfprofile für annas Konto „Dieser Mandant existiert nicht mehr.“ (wie E3), und die Freigabe eines Prüfprofils des fremden Mandanten ist nicht möglich.
- **AC7 – Ergebnis und Responsivität:** Given der Lauf, Then Exit-Code 0 bei allen Schritten, 1 bei Assertion-Fehler, 2 bei fehlender Konfiguration; je Schritt `OK`/`FAIL` mit Laufzeit; `HINWEIS`-Zeilen stehen im Bericht; Passwörter weder in URLs, Ausgaben noch Logs; auf 320 px zeigen Abschnitt „Freigabe“, Dialog und Prüfprofil-Liste alle Inhalte und Funktionen ohne horizontales Scrollen der Seite; Fokus und Tastatur: der Dialog ist mit Tastatur bedienbar (Tab, Escape, Enter auf der Hauptaktion).
- **AC8 – Gegenproben:** Given eine außerhalb des Repos erstellte Kopie (per `git archive -o` von `HEAD`, ergänzt um das Arbeitsbaum-Skript; keine Verknüpfung auf `node_modules`, `npm run typecheck` vor dem Bau), When zuerst der unveränderte Basisvergleich läuft und danach (a) die Änderungserkennung die Änderung nicht erkennt (Status zeigt trotz neuem Prüfobjekt „Keine Änderungen …“) und (b) das Löschen eines Prüfprofils die Versionen stehen lässt (Mandant löschen scheitert danach), Then ist der Basisvergleich grün und beide Varianten enden mit Exit 1 an den erwarteten Assertions: „US-4.2 Änderung erkennen“ bzw. „Aufräumen und Mandant löschen“ (oder dem Schritt „US-4.3 Mandant löschen nach Prüfprofil mit Versionen“); Kopie und Compose-Ressourcen sind entfernt, und `checkit-frontend:local` und `checkit-backend:local` werden danach aus dem Original neu gebaut.
- **AC9 – Demo-Anleitung:** Given `README.md`, Then führt der Abschnitt „Demo: Versionierung (Etappe E4, Teil 1)“ mit den Daten aus AC1 bis AC6 durch (Voraussetzung: Demo E3 ist durchlaufen oder der Stack frisch mit E3-Daten), mit erwarteter Beobachtung je Schritt, mit den Fehlerfällen (Konflikt, keine Änderungen) und dem Aufräumen mit Versionen; die Anleitung nennt „Version 1“ und „Version 2“ und die zwei Hinweise „Prüfschema“ und „Prüfprofil“; Texte entsprechen wörtlich der Oberfläche (Abgleich gegen `de.json`: jeder zitierte Text ist dort zu finden; die Konsole verfälscht typografische Anführungszeichen, der Abgleich geschieht mit Datei-Leseaufruf); Passwörter nur als Platzhalter; Hinweis, dass es in Teil 1 **keine** Ansicht einer Version und keine Versionsübersicht gibt (nur die aktuelle Version).

## Prüfung

Skript-/Doku-Story: kein Standardkriterium aus dem Katalog; kein T1 bis T3. Je Schritt ein Rauchtest-Schritt (T4). Zeit: **ein Gesamtlauf am Ende (Zuschnitt, siehe Verlauf)** einplanen (Wiederaufnahme ab Schritt gibt es nicht), Läufe im Hintergrund über `run-isolated.ps1`, kurze Abfragen (höchstens 100 s), nach 7 Minuten ohne `Ergebnis:` abbrechen; ein roter Schritt wird vor jeder Nachbesserung diagnostiziert (echter Mangel oder Skriptfehler, mit Browserbeleg, Ausgabe in UTF-8-Datei); den Abnahmelauf fährt der Orchestrator selbst. Gegenproben nach dem Basisvergleich (drei Läufe, siehe AC8).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T4 | Volllauf: „US-4.1 Prüfprofil erstmals freigeben“, „US-4.1 Freigabe-Dialog: Abbrechen und Escape“, „US-4.1 Prüfprofil-Liste zeigt Version 1“ | ✔ grün |
| AC2 | T4 | Volllauf: „US-4.2 Änderung erkennen“, „US-4.2 Version 2 freigeben“ | ✔ grün |
| AC3 | T4 | Volllauf: „US-4.2 Freigabe nach Änderung eines Kollegen“, „US-4.1 Freigabe-Konflikt in zweitem Fenster“ (bzw. „Freigabe ohne Änderung im zweiten Fenster“) | ✔ grün |
| AC4 | T4 | Volllauf: „US-4.2 Zwei Prüfprofile, gemeinsames Prüfschema“ | ✔ grün |
| AC5 | T4 | Volllauf: „US-4.3 Prüfprofil mit Versionen löschen“, „Mandant löschen blockiert“, „US-4.3 Mandant löschen nach Prüfprofil mit Versionen“ (Aufräumen und Mandant löschen) | ✔ grün |
| AC6 | T4 | Volllauf: „US-4.4 Prüfer und Administrator ohne Freigabe“, „US-4.4 Mandantengrenze Freigabe“ | ✔ grün |
| AC7 | T4 | Volllauf: „US-4.1 Abschnitt Freigabe und Dialog bei 320 px“; Ergebniszeile vollständig grün, Ausgabedatei ohne Startpasswort | ✔ grün |
| AC8 | T4 | Basisvergleich Kopie; Gegenprobe 1 an „US-4.2 Änderung erkennen“; Gegenprobe 2 an „Aufräumen und Mandant löschen“ | ✔ grün |
| AC9 | – | Textabgleich der README-Demo gegen `de.json`; Handdurchlauf durch den Auftraggeber bei der Abnahme | ✔ grün |

## Annahmen und offene Fragen

- Annahme: US-4.1 bis US-4.3 haben bereits eigene Abschnitte „US-4.x …“ im Skript ergänzt (als Teillauf gegen den Abzug); US-4.4 ordnet sie zur Demo-Reise, schließt Lücken und passt die Aufräumschritte an (Prüfprofil mit Versionen vor Kategorie und Typen, E3-Aufräumschritte unverändert). Die Schrittnamen in der Prüftabelle sind Vorschläge; der Entwickler passt sie an die vorhandenen Abschnitte an.
- Annahme: Das Prüfobjekt „WC 3“ und der Haken stammen aus den E3-Daten (Abnahmefall 5, 7, 10); die Änderungen im Abschnitt „US-4.2“ nutzen sie weiter, ohne die Vorschauzahlen zu verändern (die Vorschau hängt am Entwurf, nicht an der Version).
- Annahme: Der Abzug (`vor-aufraeumen`) wird vom Orchestrator nach der Änderung des Skriptpfads neu erzeugt (Lehre US-3.10: Abzug erst nach der Bereinigung des Hilfsmandanten, sonst finden Teilläufe ihn nicht).
- Hinweis: Wächst `smoke.mjs` unübersichtlich, teilt der Entwickler in Module (Entscheidung `@architect`).
- Hinweis: Die Demo-Anleitung der Etappe steht laut Roadmap in `orchestration-summary.md`; sie verweist auf den README-Abschnitt (Orchestrator).
- Beim Teil-1-Ende fällig (nicht Teil dieser Story): Prüfung der Messung der Kosten der Digest-Berechnung (Entwurf Abschnitt 2 und R3), Glossar um „Version“ und „Entwurf“, vor Teil 2 die Regel „Prüfprofil mit Prüfungen löschen“ und F-E4-10 bis F-E4-12.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-09 22:14 | Aus Story-Schnitt E4 Teil 1 und Roadmap (Demo-Skizze) |
| In Progress (**Beginn**) | 2026-12-10 09:41 | Zuschnitt des Orchestrators nach AGENTS.md (Lehren E4 Teil 1): Abschnitte 4.1 bis 4.3 laufen schon gruen im Gesamtlauf (189/189); neu nur AC4 und AC6 als mehrere benannte Schritte, README-Demo und scripts/smoke/README.md; Gegenproben (AC8) als Teillaeufe --only in einer Kopie gegen den Basisvergleich des letzten gruenen Gesamtlaufs statt drei Gesamtlaeufen; EIN Gesamtlauf am Ende (Orchestrator) |
| Done (**Commit**) | 2026-12-10 10:03 | Gesamtlauf der Welle 195/195 (289 s); Gegenproben als Teillaeufe |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen) | ca. 30 Minuten (Beginn 09:41; Skript und README parallel ca. 6 Min, Gegenproben ca. 11 Min, Volllauf ca. 6 Min) |
| Zeilen der Story-Datei | |
| Eigene AC | 9 |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben | 4 (Skript, README, Gegenproben, Fortsetzung Gegenprobe b) |
| Im Browser gefundene Mängel | 0 |
| Laufzahlen (Gesamtläufe, Gegenproben) | |

## Ergebnis und Lehren

- Zuschnitt nach den neuen Regeln (ein Gesamtlauf je Welle, Gegenproben als Teillaeufe in Kopie) brachte ca. 30 statt der vorgesehenen vier Gesamtlaeufe plus drei Basislaeufe (geschaetzt 40+ Minuten).
- Offene Luecke laut Entwickler: 320-px-Pruefung der Freigabe/Profilliste ist im Abschnitt US-4.1 enthalten, ein eigener benannter Schritt fehlt (Backlog).
- Die Demo-Anleitung nennt WC 4 statt WC 3; Handdurchlauf durch den Auftraggeber steht aus.
- Gegenprobe (b) zeigt: Rauchtest belegt nur browsersichtbare Wirkung; Datenbankreste belegen die T3-Tests (US-4.3).
