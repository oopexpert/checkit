# Etappenprotokoll E3: Prüfprofile und Qualitätsmerkmale

Auftrag des Auftraggebers (2026-12-08): E3 planen und umsetzen. E2 ist abgenommen (Nachbesserungen US-2.31 bis 2.35 abgenommen); F2 entschieden: **alle Benutzer außer `security_admin` dürfen Prüfer werden** (Ist-Zustand: die Kandidatenliste filtert nur `security_admin`, `InspectorHttpSliceTest` Zeile 94 belegt es; keine Änderung nötig). Das Logo ist ganz nach hinten gestellt (Backlog).

## Planung (2026-12-08, 23:00 bis 00:00)

| Dokument | Inhalt |
|---|---|
| [altsystem-profil-modell.md](altsystem-profil-modell.md) | Fachrecherche im Altsystem, 13 Fragen F-E3-1 bis F-E3-13: **alle Empfehlungen sind Auftraggeberentscheidung** (Standard, wenn der Auftraggeber nicht widerspricht) |
| [design.md](design.md) | Technisches Design (E1 bis E15): V11 bis V13, API unter `/api/clients/{client}/profiles`, Matrix, Vorschau, Löschkaskade, Blockaden, Teststrategie, Arbeitspakete, Risiken |
| [story-schnitt.md](story-schnitt.md) | Schnitt in 10 Stories (4 groß, 3 mittel, 3 klein), Wellenvorschlag, Konfliktstellen |
| `US-3.1` bis `US-3.10` | Stories nach Vorlage mit Prüfungstabelle (Ebene T1 bis T4) |

**Gate (Orchestrator):** (1) Stories enthalten keine Trivialitäten als T3 (geprüft: T3 nur bei Migration/Unique-Race, zusammengesetzten Fremdschlüsseln, Kaskadentransaktion, Mandantenfilter der neuen SQL). (2) Abweichungen zwischen PO und Architekt abgeglichen: Adressen `profiles` statt `check-profiles` (Design gewinnt); Mehrfachblockade in US-3.6 als **eine Antwort mit `totals`** (Design E9) statt zweistufigem Aufräumen. (3) Die Annahme der Stories „ohne Anpassung 500 zwischen 3.5 und 3.6“ ist durch den Code widerlegt (Design B2/B3): 409 mit leerer Liste; US-3.5 ergänzt nur Test und zentralen Rückfalltext. (4) Glossar um „Notwendige Bewertung“ und „Nicht abgedecktes Prüfobjekt“ ergänzt (`strategy.md`).

**Offene Rückfrage an den Auftraggeber (Standard gesetzt, kein Stopp):** Die notwendigen Bewertungen hängen nur von Kategorie und Qualitätsmerkmalen ab, nicht davon, ob für das Prüfobjekt ein Prüfmerkmal existiert (Verhalten des Altsystems, US-3.7). Fachlich ungewöhnlich; falls anders gewünscht, wird US-3.7 vor der Umsetzung angepasst.

## Umsetzung

| Story | Status | Commit | Anmerkung |
|---|---|---|---|
| US-3.1 | Done | siehe `git log` | Backend 352 Tests, ITs 3/3, Frontend 522, Volllauf 143/143 (neuer Abzug, Flyway 11); Review 0 kritisch, 1 hoch behoben, 2 mittel behoben |
| US-3.2 | Done | siehe `git log` | Ein Entwicklerauftrag Backend und Frontend (01:09 bis 01:43, 34 Minuten; Budget 30 überschritten, einfach). Backend-Unit 276/0 (ohne integration, server; Entwickler: 356 inkl. Server-Tests, 2 Serverläufe), `CheckProfileRepositoryIT` 2/2 (Race zweier Umbenennungen erweitert), Frontend 531, Rauchtest-Teillauf 4/4 (`--only "US-3.2"`). Kein Review (Musterwiederholung), kein Volllauf (einmal je Welle) |
| US-3.3 | Done | Backend `45cf9dc`, Rest siehe `git log` | B1 (Migration V12, Domain, Port, Adapter, Dienst; 01:45 bis 01:58) und B2 (HTTP: Controller, Route, `QualityElementTypeHttpSliceTest` mit 2 Methoden, zweimal abgebrochen, Rest geprüft) fertig; Backend-Unit 360/0 (ohne integration, startup), `CheckProfileRepositoryIT` 3/3, `FlywayMigrationsIT` 1/1; Gegenprobe Mandantenfilter rot an der erwarteten Assertion. Frontend (02:57 bis 03:13): 550 Tests, Teillauf 6/6; Orchestrator: Volllauf 153/153 im zweiten Lauf (erster Lauf 152/153: Skriptfehler im Vorbereitungsschritt, 409 weil US-3.1 das Profil schon anlegt; zugelassen). Mangel aus US-3.2 gefunden und behoben: `ProfileRenamePage` rendert beim Laden zwei verschiedene `h1`; `router.test` war unter Last sporadisch rot (`element could not be found in the document`), jetzt eine `h1` für alle Zustände. Bekannt: `LoginPage.test` (Fokus auf `h1`) war nur unter doppelter Testlast einmal rot, nicht untersucht. Start-/Verdrahtungstests (Tag `startup`) nicht gelaufen: der Diff ändert in `HttpServer` nur die Routenregistrierung eines Controllers ohne Profil (kein Grund laut Regel); laufen zum Etappenende |
| US-3.4 | Done | siehe `git log` | Ein Auftrag Backend und Frontend (03:34 bis ca. 03:58). Backend-Unit 363/0 (ohne integration, startup), `CheckProfileRepositoryIT` 3/3 (bestehende Methode erweitert), Frontend 559, Teillauf 4/4. Der Entwickler führte die Gegenprobe nicht aus (Regel: Schutz ohne Test); der Orchestrator holte sie nach: Mandantenfilter im UPDATE per `OR TRUE` entfernt, rot an `CheckProfileRepositoryIT:205` („Expected NotFoundException to be thrown“), danach Original per Hash nachgewiesen. Kein Review, kein Volllauf (Größe klein). `startup`-Tests: kein Grund (Diff ohne Bootstrap, Verdrahtung, pom) |
| US-3.5 bis US-3.10 | Ready | – | Umsetzung folgt in der Reihenfolge des Schnitts (Backend nacheinander, Backend und Frontend wo möglich parallel) |

Regeln dieser Etappe: Zeit je Auftrag mit `Get-Date` messen; Rauchtests nur über `scripts/smoke/run-isolated.ps1` (Projekt `checkitsmoke`), Abfrage in kurzen Schritten (höchstens 100 s), Abbruch nach 6 Minuten ohne `Ergebnis:`; Frontend-Aufträge starten, sobald der Backend-Vertrag per Slice-Test steht.

## Welle 24, Teil 1: US-3.1 (2026-12-08 23:41 bis 2026-12-09 01:10)

- **Neue Arbeitsweise (Auftraggeber, 2026-12-09):** Entwickler fahren keinen Rauchtest-Volllauf mehr, sondern spielen einen Abzug ein (`restore-snapshot.ps1`) und führen nur ihre Schritte mit `--only` aus; der Orchestrator fährt den Volllauf einmal je Welle und erzeugt den Abzug neu (`AGENTS.md`, Absatz „Rauchtest in der Entwicklung“). Erste Anwendung: Teillauf 2 × 7/7 in ca. 10 s statt Volllauf ca. 160 s.
- **Zwei abgebrochene Frontend-Aufträge:** (1) Abbruch durch den Auftraggeber vor dem Start, (2) Abbruch wegen fehlender Rückmeldung: Der Agent hatte `npm run sandbox` (Dev-Server, endet nie) im Vordergrund gestartet und wartete darauf (Prozess seit 00:41, 0 CPU-Sekunden). Der Orchestrator beendete genau diesen Prozess per PID samt Kindern und setzte den Auftrag fort; der neue Auftrag verbot Dauerprozesse im Vordergrund ausdrücklich. Lehre: Aufträge nennen Dauerprozesse (Sandbox, Dev-Server) als verboten, wenn sie nicht gebraucht werden. **Nachtrag 2026-12-09:** Das Verbot stand nur im Auftrag, nicht in `AGENTS.md`; der Dev-Server der Sandbox ist inzwischen entfernt (Commit `173d6a4`), Szenarien und Fakes laufen nur noch in jsdom (`registry.test.tsx`).
- **Review (Backend, nur lesend):** 0 kritisch, 1 hoch (`list` und `create` ohne Rechtetest, fail-open bei Mutation; `forManager` → `forMember` machte den neuen Slice-Test rot an `expected: <403> but was: <200>`), 2 mittel (zusammengesetzter Schlüssel und FK nicht provoziert; Mandantenfilter im `INSERT … SELECT` und `CLIENT_NOT_FOUND` ungetestet), alle in einem Auftrag behoben; der Orchestrator belegte den INSERT-Filter zusätzlich per Gegenprobe (`OR TRUE`: rot an `expected: <1> but was: <0>`).
- **Volllauf:** 143/143 (136 + 7 neue Schritte), neuer Abzug mit Flyway-Stand 11. Die Profile der Demo liegen in einem Hilfsmandanten (Zufallssuffix), weil ein Profil ab V11 das Löschen des Mandanten blockiert (US-3.6 bringt den Zähler, US-3.9 das Löschen).

## Rauchtest-Abzug (Nicht-Story, 2026-12-09, auf Anweisung des Auftraggebers)

Werkzeug für die Entwicklung: `run-isolated.ps1 -Snapshot <Name>` erzeugt im Volllauf einen Datenbankabzug (vor „Aufräumen und Mandant löschen“), `restore-snapshot.ps1` spielt ihn in das Projekt `checkitdev` ein (Flyway migriert vorwärts), `smoke.mjs --only <Präfix> --login <Konto>` führt nur die eigenen Schritte aus. Anleitung und Grenzen: `scripts/smoke/README.md`, Abschnitt „Entwicklung mit Abzug“. Gemessen: Volllauf ca. 153 s, Einspielen ca. 22 s, Teilschritt ca. 7 s. Die Regel „mindestens vier Gesamtläufe“ (AGENTS.md, Lehren E2 Nr. 4) wurde für diese Aufgabe auf Anweisung des Auftraggebers ausgesetzt; tatsächlich liefen drei Volllaeufe (ein sporadischer Fehler im Schritt „US-2.32 Startseite listet zuletzt bearbeitete Objekte“: das Skript wartete nur auf die Überschrift statt auf einen Eintrag; behoben, Lauf danach 136/136). Ab jetzt gilt für Entwicklungsaufträge: nicht den Volllauf fahren, sondern ab Abzug nur die eigenen Schritte; der Volllauf bleibt einmal je Welle Pflicht und erzeugt den Abzug neu.

## Testlaufzeit (Nicht-Story, 2026-12-09, auf Anweisung des Auftraggebers)

Anlass: Auftraggeber beobachtete lange Backend-Testläufe. Messung (`target/surefire-reports`, temporärer Zeitmess-Test, wieder gelöscht): Die Tests selbst brauchen Millisekunden; jede der 14 Slice-Klassen zahlte 8 bis 9 s für den Start eines eigenen oopdi-Containers (`@BeforeAll`, `TestApplication.slice()`). Maßnahmen (alle in `AGENTS.md`, Abschnitt „Teststrategie und Tore“):

| Maßnahme | Wirkung (gemessen) | Commit |
|---|---|---|
| Tag `startup` für `ApplicationRootStartupTest`, `ApplicationWiringTest` (je ca. 20 s); nur zum Etappenende oder bei nachgewiesener Änderung an Verdrahtung/Start | Abschlusslauf ohne diese beiden: ca. 40 s weniger | `429fe30` |
| Voller Docker-Lauf nur zum Etappenende oder bei nachgewiesener Änderung im Kontext (nicht mehr je Welle) | – | `429fe30` |
| Ein JVM-weiter Container für alle Slice-Klassen (`TestApplication.slice()`, `reset()` je Abholung, Shutdown-Hook); `HealthControllerTest` nutzt ihn mit | Server-Lauf (78 Tests) 138 s → 33 s → 26 s; Unit-Suite ohne Docker und `startup` (360 Tests) 31 s → 24 s | mit dem Backend-Commit von US-3.3 |
| Vite-Dev-Server der Sandbox entfernt, Regel (d) präzisiert (Szenarien und Fakes nur in jsdom) | – | `173d6a4` |

Verworfen nach Messung: (1) `container.validate()` in den Slice-Tests überspringen (keine Wirkung, der Scan fällt dann beim ersten Bean-Zugriff an); (2) JVM-Optionen `-XX:TieredStopAtLevel=1 -XX:+UseSerialGC` (Start langsamer: 18,8 s statt 12,6 s); (3) schlanker Testklassenpfad per Maven-Profil ohne `testcontainers` (nur ca. 2 s, 9 %, Zusatzregel nicht gerechtfertigt). Restzeit der Suite (ca. 22 s Maven): einmaliger Containerstart ca. 12 s, Maven/Kompilierung ca. 3 s, `ArchitectureTest` ca. 2 s, übrige 65 Klassen ca. 3 s. Der Containerstart ist nicht überwiegend der Klassenpfad-Scan von oopdi (40 % weniger JAR-Einträge senkten ihn nur um 15 %); die wahre Ursache ist unbelegt (Vermutung: Proxy-Erzeugung per ByteBuddy, Klassenladen), Profilierung bei Bedarf.
