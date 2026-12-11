# E4 Orchestrierungsprotokoll (Planungsphase)

| Zeit (2026-12-09) | Schritt | Ergebnis |
|---|---|---|
| bis 21:33 | Fachrecherche, Entscheidungen F-E4-1 bis 9, Reihenfolge (Versionierung zuerst) | [altsystem-pruefung-modell.md](altsystem-pruefung-modell.md), [entscheidungen.md](entscheidungen.md) |
| 21:33 bis ca. 21:42 | Auftrag an `@architect`: Entwurf Versionierung | abgebrochen („Tool execution aborted“), nichts geliefert |
| 21:42 bis 21:51 | zweiter Auftrag, enger geschnitten | wieder abgebrochen, nichts geliefert; Abbruchregel: Auftraggeber informiert |
| nach 21:51 | Auftraggeber wählt Option A: Orchestrator schreibt den Entwurf selbst (reine Doku) | [versionierung-entwurf.md](versionierung-entwurf.md) (Entwurf, vom Architekten noch nicht geprüft) |

Einschränkung: Der Entwurf stammt vom Orchestrator, nicht vom Architekten; die Prüfung durch `@architect` steht aus (kleine Einzelaufträge, siehe Abschnitt 10 des Entwurfs).

Fragen 1 bis 9 des Entwurfs vom Auftraggeber beantwortet (V-E4-1 bis 9 in entscheidungen.md, Entwurf angepasst: keine Bemerkung, keine Versionsuebersicht in Teil 1, US-4.3 entfaellt).

Offen: Pruefung des Entwurfs durch @architect (kleine Auftraege), Profil loeschen mit Versionen (Annahme), danach Stories (PO); F-E4-10 bis 12 (vor Teil 2).

Story-Schnitt Teil 1 nach den Antworten: US-4.1 Erstfreigabe, US-4.2 Aenderungen erkennen/erneut freigeben, US-4.3 Mandant und Profil loeschen mit Versionen, US-4.4 Rauchtest/Demo (Ansicht einer Version entfaellt).

## Stories US-4.1 bis 4.4 (Product Owner, 2026-12-09 22:10 bis ca. 22:15, Auftrag @product-owner lieferte)

Dateien: US-4.1-pruefprofil-erstmals-freigeben.md (gross), US-4.2-aenderungen-erkennen-erneut-freigeben.md, US-4.3-mandant-und-profil-loeschen-mit-versionen.md, US-4.4-rauchtest-demo-versionierung.md; Status Ready.

Entscheidungen des Orchestrators zu den Rueckfragen des PO (2026-12-09, bei Bedarf vom Auftraggeber zu korrigieren):
- **Ausfuehrungsreihenfolge: US-4.1, US-4.3, US-4.2, US-4.4** (US-4.3 haengt nur von 4.1 ab; so bleibt "Mandant loeschen" nie mit Versionen ohne Aufraeumen haengen, E3-Befund B3). Nummern bleiben.
- Leeres Profil (ohne Qualitaetsmerkmale, leeres Schema) ist freigebbar; kein Mindestinhalt (die leere Pruefung ist F-E4-12, Teil 2).
- Kein Location-Header beim 201 der Freigabe (keine Adresse einer einzelnen Version in Teil 1).
- Uebergangsregel AC9 in US-4.1 (zweite Freigabe = 409 NOTHING_TO_RELEASE, bis US-4.2 den Vergleich bringt) bleibt; der Vergleich wird nicht vorgezogen.
- US-4.3: T3 in zwei bestehenden Klassen (CheckProfileRepositoryIT, ClientRepositoryIT, drei Methoden) bewusst abweichend von "eine Klasse", Begruendung in der Story (zwei Loeschwege plus Wettlauf); vom Orchestrator akzeptiert.
- Wettlauf Freigabe gegen Profil loeschen: Zeilensperre des Profils in der Freigabe (Design US-4.1), Beleg in US-4.3.
- Glossar-Ergaenzung "Version"/"Entwurf" im Masterplan: bei Umsetzung von US-4.1 durch den Orchestrator.
- Name des Profils zaehlt in US-4.2 zur Aenderungserkennung (Annahme des PO, nicht bestaetigt).

Naechster Schritt: technisches Design US-4.1 (@architect, kleine Auftraege), danach Umsetzung.
## US-4.1 Umsetzung (2026-12-09 22:22 bis 2026-12-10 07:14, mit Pause ca. 3 h durch Nutzungslimit des Modellanbieters)

Design design-US-4.1.md (Architekt, 1 Auftrag). Backend: B1 Migrationen/Domaene, B2 Port/Adapter/IT (Abbruch durch Limit, per Fortsetzung der Sitzung abgeschlossen; Gegenproben a und b an erwarteter Assertion rot, vom Orchestrator an den Ausgabedateien nachgelesen), B3 Fake/Dienst/HTTP (3 Server-Laeufe statt 2, erster Lauf rot, Startup 4/4 einmal: Grund neue verwaltete Klassen). Review (clean-code-guardian): kein kritisch/hoch; Handgriffe umgesetzt (RETURNING statt Extra-SELECT ohne Mandantenfilter, Digest-Test mit Gegenprobe rot), Rest als Backlog in der Story. Frontend (Komponente, Sandbox, 652 Tests), Rauchtest-Abschnitt, Diagnoseauftrag.
Rauchtest: Volllauf 1: 181/187 (Ursachen: Klick auf Zellenmitte neben umbrochenem Namenslink = Skriptfehler; Abschnitt nach Aufraeumen ohne Benutzer anna = Skriptfehler; zusaetzlich echter Fokusmangel nach Freigabe, behoben); Volllauf 2: 187/187 (240 s).
Glossar im Masterplan um "Version" und "Entwurf" ergaenzt. Abweichungen: Backend in drei statt zwei Auftraegen (Design), Server-Laeufe 3.
## US-4.3 (2026-12-10 07:16 bis 2026-12-10 08:31)

Backend-Auftrag meldete Gegenproben als nicht belegbar; Orchestrator prueft Ausgabedateien: (a) sauber rot an erwarteter Assertion, (b) rot am Fremdmandanten-Zaehler, akzeptiert. ITs und Suite vom Orchestrator im Endstand neu gefahren (17/17, 418). Frontend 656, Rauchtest-Abschnitt, Volllauf 188/188. Ausfuehrungsreihenfolge Teil 1 bisher: 4.1, 4.3; offen 4.2, 4.4.

## US-4.2 (2026-12-10 08:34 bis 2026-12-10 09:31)

Orchestrator-Entscheidung: Profilname zaehlt als Aenderung des Pruefprofils (Namensvergleich zusaetzlich zum Digest, Digest-Format unveraendert). Backend: Gegenprobe (b) zunaechst nicht rot (Schutz im Adapter nur ueber Fake belegt) -> IT-Assertion ergaenzt; danach meldete der Entwickler gruen, obwohl der Adapter im Probezustand war (Orchestrator an Logdatei erkannt, Wiederherstellung veranlasst, Ergebnis am Code per Grep und an Logs verifiziert). Frontend 661, Rauchtest-Abschnitt, Volllauf 189/189. Offen in Teil 1: US-4.4 (Rauchtest/Demo-Anleitung, Gesamtlaeufe, Etappenprotokoll).

## US-4.4 und Abschluss Teil 1 (2026-12-10 09:41 bis 2026-12-10 10:03)

Welle US-4.1 bis 4.4: EIN Gesamtlauf (195/195, 289 s) statt je Story. Skript (6 Schritte) und README parallel, Gegenproben (a) und (b2) rot, (b1) nicht rot (Browser sieht Datenbankreste nicht). Demo-Anleitung: README.md Abschnitt Demo: Versionierung (Etappe E4, Teil 1).

### Teil 1 gesamt

Stories 4.1 (dd10c60), 4.3 (f7c01e6), 4.2 (204fe6b), 4.4 (siehe Git-Log). Offen vor Teil 2: Regel Pruefprofil mit Pruefungen loeschen, F-E4-10 (Begriff Standardmenge), F-E4-11, F-E4-12, Messung der Digest-Kosten, Backlog aus Review US-4.1, Retrospektive und AGENTS-Pruefung zum Etappenende (Teil 2).

## Vorarbeiten Teil 2: US-4.5 bis US-4.7 (2026-12-10 13:38)

Fragen F-E4-10 bis 12 und Loeschregel einzeln geklaert (V-E4-10, V-E4-11). Folgen: US-4.5 Profil nach Freigabe nicht loeschbar, US-4.6 Mandant loeschen loescht alles (Review: kein kritisch/hoch, Nachbesserung Kompensationstests), US-4.7 Standardmenge (V17). Welle mit EINEM Volllauf (zweiter Anlauf 205/205; erster 194/205 durch feste Zahlen im Skript). Naechster Schritt: Teil 2 (Pruefungen, Bewertungen): Strategie/UX-Entwurf, Story-Schnitt, Design.

## E4 Teil 2, Welle 1: Pruefung entsteht (US-4.8 bis 4.11, 2026-12-10)

Stories 4.8 (Pruefer sieht Profile), 4.9 (Pruefung anlegen/Liste, Review: 2 hoch Schutz ohne Test behoben), 4.10 (Mandant loeschen entfernt Pruefungen, Waechter-Test), 4.11 (Uebersicht). Rauchtest-Abschnitte gesammelt am Ende, Teillaeufe 3/3, 3/3, 3/3, 2/2; EIN Volllauf der Welle: 216/216 (354 s). Abweichungen: Server-Testlaeufe in US-4.11 weit ueber Vorgabe (14 gezielte Aufrufe), zwei Nutzungslimit-Unterbrechungen (Sitzungen fortgesetzt), Entwickler berief sich in US-4.8 auf ein nicht existierendes Docker-Verbot (IT und Startup vom Orchestrator gefahren). Naechste Welle 2: US-4.12 bis 4.16 (Erfassen).

## E4 Teil 2, Welle 2: Erfassen (US-4.12 bis 4.16, 2026-12-10)

Backend US-4.12 (Review: 1 hoch Leeren wurde nicht gespeichert, behoben), Frontend 4.13 bis 4.16, Rauchtest-Abschnitte (18 Teillaeufe). Volllaeufe: 3 statt 1 (1. Lauf 230/232: Regression der natuerlichen Reihenfolge aus US-4.12 und Skriptfehler; 2. Lauf 230/232: Smoke-Abschnitte waren gegen die falsche Reihenfolge gruen geschrieben; 3. Lauf 232/232, 488 s). Analyse der Laufzeit: nalyse-smoke-laufzeit.md (ca. die Haelfte der Laufzeit: Passwort-Hashing durch Anmeldungen und Benutzeraktionen). Prozessbefund: Maven-Suite nicht gleichzeitig mit dem Smoke-Stack/Chrome fahren (Verbindungsabbrueche unter Last).

## E4 Teil 2, Welle 3: Abschluss (US-4.17 bis 4.21, 2026-12-10/11)

US-4.17 (Prüfung abschließen): Backend (Abschluss mit Zeilensperre, CheckLifecycleService, summary.missingRatings), Frontend (Zusammenfassungsseite, Ansicht abgeschlossen, Erfassung lesend nach CHECK_COMPLETED), Rauchtest-Abschnitt. Review: kein kritisch; hoch/mittel behoben (Schreibpfade nach Abschluss und Gegenrichtung der Sperre per IT, Rechte der Route per Slice-Test, Rauchtest-Abschnitt lief im Volllauf mit); Rest im Backlog der Story.

Prozess (Auftraggeber, 2026-12-11): Ein Rauchtest-Auftrag änderte wenige Zeilen und fuhr danach Docker-Build und Volllauf; zusätzlich hingen mehrere Aufträge, weil Start-Process aus der Werkzeug-Shell erst zurückkehrt, wenn der Prozess endet (geerbte Handles). Folge: Entwicklung ohne Docker für Anwendungsteile (Vite-Dev-Server, lokaler Java-Prozess, nur die Datenbank im Container; scripts/dev/), Dauerprozesse über WMI abgekoppelt (launch.ps1), feste Datenbasis per Backend-API statt Selbstanlegen im Rauchtest (dataset.mjs, seed.mjs, Abzug asis, erify-dataset.mjs; Wiederherstellen ca. 15 s). Regeln in AGENTS.md, Entwurf: [dev-umgebung-und-datenbasis.md](dev-umgebung-und-datenbasis.md), Commit 66e43e4. Pilot: Rauchtest-Abschnitt US-4.17 gegen die Datenbasis, 9 Schritte in 21 s (statt Volllauf ca. 8 Minuten). Offen: Umstellung der bestehenden Abschnitte und des Volllaufs auf die Datenbasis (eigene Story), Volllauf der Welle nach US-4.21.
US-4.18 (Prüfung wieder öffnen, 01:12 bis 01:29, Commit 7ad5bae): klein, ein Auftrag Backend und Frontend, ein Auftrag Datenbasis und Rauchtest (5/5), kein Review. Datenbasis um wiederoeffnen, ereitsOffen erweitert.

US-4.19 (Prüfung löschen, 01:31 bis 02:01): drei Aufträge (Backend mit Gegenproben a und b rot an erwarteter Assertion, Frontend mit wiederverwendeter DeleteEntityAction, Datenbasis und Rauchtest 6/6, Regression US-4.18 5/5). Neue Zahl summary.recorded (gespeicherte Bewertungen) für den Dialog; im Komponententest gefundener echter Mangel: Speicher-404 im Erfassungsbildschirm wurde nicht als gelöschte Prüfung gezeigt. Kein Review (Story-Vorgabe; gleiches Sperrmuster wie US-4.17). Abweichung: 3 statt 2 Server-Testläufe im Backend-Auftrag. Datenbasis um loeschenPruefer, loeschenManager, schonGeloescht erweitert. Offen in Welle 3: US-4.20 (lokaler Entwurf), US-4.21 (Gesamtlauf, Demo, Abnahme), Volllauf.

US-4.20 (lokaler Speicher, wiederholbares Senden, 2026-12-11 02:07 bis 10:50 mit Unterbrechung durch Rechnerneustart): Backend-Beleg (Wiederholung ändert nichts), Frontend in zwei Teilen (Speicherschicht und Sendelogik, dann sichtbare Zustände), Review (4 hohe Befunde, am Code bestätigt: Datenverlust-Race, falsches Gespeichert, Anzeige-Rücksprung, Statuszeile), Nachbesserung mit zwei Gegenproben, Rauchtest-Abschnitt 7/7 (im Browser 2 echte Mängel: Offline-Wechsel ohne gecachte Struktur, navigator.onLine=false; sonst Simulationsfehler: Cookie löschen ergibt 403 statt 401). Regression US-4.17/4.18/4.19 grün. Lehre: Komponententests liefen mit navigator.onLine=true und sahen den Offline-Pfad nie; die Review fand 4 Mängel, die kein Test sah.

## Übergabe für den nächsten Kontext (Stand 2026-12-11 13:20, letzter Commit d35f302)

**Erledigt (committet):** US-4.17 bis US-4.20 (Done, im INDEX), Entwicklung ohne Docker (scripts/dev), feste Datenbasis (dataset.mjs, seed.mjs, erify-dataset.mjs, Abzug snapshots/basis.dump mit datasetHash), Volllauf in Phasen (Vortest Erstanmeldung mit Fail-fast, Altlauf, Datenbasis per Abzug oder Seed, datenbasierte Abschnitte US-4.17 bis US-4.21; Registrierung DATA_SECTIONS in smoke.mjs), US-4.21 Teilstand (Klick-Abschnitt gemessen: 7 Klicks = 2 beginnen und bis zum ersten Bildschirm + 4 Prüfmerkmale + 1 abschließen, Demo-Anleitung im Wurzel-README).

**Belegt:** Teillauf --data-only --basis-restored über alle datenbasierten Abschnitte 30/30 (Phase Datenbasis 9 s, Datenabschnitte 96 s); Vortest-Abbruch mit falschem Startpasswort nach 26 s (Exit 1); Regressionen --only US-4.17 bis 4.20 grün.

**Offen, in dieser Reihenfolge:**
1. **Docker-Volllauf** (scripts\smoke\run-isolated.ps1 -Build, Projekt checkitsmoke, Ports 58441/38080/38081, Ausgabe in Datei, Abbruch nach 14 Minuten ohne Ergebnis:; Startpasswort aus .env, nie ausgeben). Der Docker-Einspielweg des Abzugs (estoreBasisSnapshot in smoke.mjs: compose stop backend, dropdb/createdb/pg_restore, start, Health) ist NIE ausgeführt worden: nur gelesen. Der Altlauf läuft in dieser Phasenreihenfolge zum ersten Mal komplett. Der Auftraggeber hat den Volllauf freigegeben (Wahl A), wollte vorher den Kontext wechseln. Wichtig: docker compose build ersetzt die Images checkit-*:local auch für die Instanz checkit des Auftraggebers beim nächsten Neustart (nennen). Zu prüfen: der Dev-Abzug asis.dump enthält Daten aus dem Dev-Stack; Docker-Backend hat gleiche Migrationen.
2. **US-4.21 abschließen:** Story-Datei (Status Ready; Prüftabelle, Messblock, Verlauf), Demo-Anleitung im README gegen die Oberfläche prüfen (vom Orchestrator NICHT geprüft, nur vom Entwickler gegen de.json abgeglichen), Gegenprobe AC5 (an einem Schritt des Gesamtlaufs, in Kopie), INDEX auf Done, Etappenprotokoll Welle 3 (Wellenzeit, Aufträge, Volllaufzahl und Ergebnis, Review-Befunde, im Browser gefundene Mängel), Startup-Tests und voller Docker-Lauf der Integrationstests (T3) einmal zum Etappenende (mvn test ohne Ausschlüsse außer Docker-fremden; siehe AGENTS.md "Laeufe"), danach AGENTS.md-Reflexion (Skill session-reflection-agents-md) und Retrospektive (Skill process-retrospective).
3. **Umstellung der Altlauf-Abschnitte (Backlog, eigene Stories):** Analyse Teil A liegt in docs/workflow/E4-pruefung/umbau/analyse-a.md (26 Abschnitte, ca. 9 h + 1,5 h Gerüst, Empfehlungen zur Dateiaufteilung scripts/smoke/sections/ und Datenbasis-Erweiterung); Teil B (Zeilen ca. 3200 bis 6275, E3/E4) wurde nicht analysiert (Auftrag abgebrochen). Danach gruppenweise umstellen, je Gruppe ein Commit.
4. **Backlog aus den Reviews:** siehe jeweils Abschnitt "Review" in den Story-Dateien US-4.17 und US-4.20 (F6, F10 bis F15, B3 bis B9).

**Stolpersteine (verifiziert, 2026-12-11):** (a) Start-Process aus der Werkzeug-Shell hängt (Handles); Dev-Skripte starten per WMI. Längere Läufe: abgekoppelt über Invoke-CimMethod Win32_Process Create mit Wrapper-Skript, Ausgabe in Datei, kurze Abfragen (Vorlagen: %TEMP%\opencode\run-data-only.ps1, un-restored.ps1). (b) Der Vite-Dev-Server (scripts\dev\frontend-up.ps1) war mehrfach nach Datenbank-/Backend-Neustarts weg: nach db-up.ps1 -Fresh/ackend-up.ps1 immer dev-status.ps1 prüfen (Symptom im Rauchtest: ERR_CONNECTION_REFUSED). (c) Nach einem Lauf der Datenabschnitte ist die Datenbasis verbraucht: vor dem nächsten Lauf db-up.ps1 -Fresh -Name basis + ackend-up.ps1. (d) smoke.mjs hat CRLF-Zeilenenden: Skriptänderungen per Node mit erhaltenem Zeilenende und ASCII-Ankern (Beleg: Entwickler beschädigte die Datei beim Wiederherstellen; Hilfsskripte %TEMP%\opencode\wire-*.mjs, move-*.mjs). (e) Entwicklerberichte am Beleg prüfen: zweimal wurden Umbauten still zurückgesetzt, ApiClient('http://127.0.0.1:38090' kam dadurch zweimal zurück (im Docker-Volllauf ist das Backend 38080: immer aseUrl). (f) Das Nutzungslimit des Modellanbieters wurde einmal erreicht (Aufträge mit "Payment Required"); danach lief es wieder.

## Abschluss Welle 3 und E4 Teil 2 (2026-12-11, Orchestrator)

**US-4.21 Done.** Volllaeufe 4 (Ausgabedateien in `%TEMP%\opencode\volllauf-e4t2*.txt`): Lauf 1 abgebrochen (Phase-2-Klammer, Commit 86fb8c4), Lauf 2 258/262, Lauf 3 261/262, **Lauf 4 262/262** (Vortest 6/6, Altlauf 226/226 in 440 s, Datenbasis 1/1 in 5 s, Datenabschnitte 29/29 in 58 s, 507 s gesamt). Der Docker-Einspielweg des Abzugs lief erstmals und funktioniert (5 s). Details und Ursachen: Abschnitt "Befunde des Gesamtlaufs" in US-4.21.

**Im Browser gefundener Mangel (Produkt):** verschluckte `online`-Wiederholung in `useCheckAutosave` (sporadisch, 3 von 6 Docker-Laeufen; Vite-Dev-Server 0 von 3). Behoben in Commit 9c0596a mit Regressionstest und Gegenprobe (Frontend 778/778). Drei Skriptfehler: Phase-2-Klammer, US-4.14 bis 4.16 nach US-4.17, Geraetehinweis nach Neuladen. In Sandbox/Komponententests vorher gefunden: 0.

**Gegenprobe AC5:** Kopie mit verfaelschtem Wortlaut, rot an genau dieser Erwartung; Original geprueft, Kopie geloescht.

**Etappenende-Laeufe:** Frontend komplett 778/778 (Auftrag, Ausgabedatei `localdraft-full-tests.log`), Backend `mvn test` ohne Ausschluesse (Docker-ITs und Startup-Tests): 582 Tests, 0 Fehler, 1 Skipped (vorbestehend), 8:39 min (`backend-full-e4t2.txt`). Grund fuer Startup-Tests: Etappenende. Wellenzeit US-4.17 bis 4.21: 2026-12-10 bis 2026-12-11.

**Aufraeumen:** Stack `checkitsmoke` mit `down -v` verworfen; die Instanz `checkit` des Auftraggebers wurde nicht angefasst, ihr Image `checkit-frontend:local` wurde aber neu gebaut (gilt projektuebergreifend; wirksam erst bei deren naechstem Neustart).

**Offen:** Abnahme der nicht automatisierbaren Punkte durch den Auftraggeber (README, "Von Hand abzunehmen"); Produktfrage: Beschriftung der Hauptaktion am letzten Pruefmerkmal; Umstellung der Altlauf-Abschnitte auf die Datenbasis (eigene Stories, Analyse `umbau/analyse-a.md`); Backlog aus den Reviews US-4.17 und US-4.20.

## Altlauf-Umbau auf die Datenbasis (US-4.22 bis US-4.28, 2026-12-11, Orchestrator)

Anlass: Retrospektive R5 (F1, P1). Plan, Analysen (A, B1 bis B3) und Ergebnis: [umbau/plan.md](umbau/plan.md) (Abschnitte 7 und 8). Auf Anregung des Auftraggebers wurde die Datenbasis thematisch modularisiert (`scripts/smoke/dataset/*.mjs`, Fassade `dataset.mjs`, Hash ueber das ganze Verzeichnis).

| Welle | Stories | Commits | Volllauf | Zeit |
|---|---|---|---|---|
| Baseline (Lauf 4, E4 Abnahme) | - | 9626d5a | 262/262, 507 s (Altlauf 226/440 s) | - |
| 1 | US-4.22 bis 4.26 (US-4.8 bis 4.16) | efe62d4, 58b4108, 6cbf05b, 890b36b, 62ddd09 | 254/254, 390 s (1 Versuch) | 16:40 bis 19:59 |
| 2 | US-4.27, 4.28 (US-4.1 bis 4.6) | c9c1998, 187924b, da974ca, bdc841a, f499e45 | 255/255, 366 s (2. Versuch; 1. Absturz ohne Meldung, Ursache nicht gefasst) | 19:59 bis 22:38 |

Zurueckgestellt: E2 und E3 (siehe Plan). Beobachtungen: Skriptfehler aus Teil A (Vorbereitung je Schritt statt je Abschnitt, Endlosschleife bei rotem Datenbasis-Schritt, verify-Limit) kosteten ca. 30 Minuten; von 7 Entwicklerberichten fehlte in 3 eine gueltige Gegenprobe (der Orchestrator holte sie nach); ein zu grosser Auftrag (US-4.28 komplett) lieferte nichts Belastbares und wurde in drei Teile geschnitten. Nebenbei: Dev-Skripte und `scripts/dev/run-detached.ps1` starten ohne sichtbares Fenster (commit 58b4108). Lehren: AGENTS.md "Lehren Altlauf-Umbau". Offen: Absturz im ersten Volllaufversuch; Abnahme der manuellen Punkte (README); Backlog Reviews US-4.17/4.20; Umbau E2/E3 optional.
