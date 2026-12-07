# R2: Vorgehensanalyse E2 (Tempo) und Teststrategie

Stand: 2026-12-06, ausgelöst durch den Auftraggeber nach Abbruch des Laufs bei US-2.11 (Mandant umbenennen). Dieses Dokument ist **normativ** für die Teststrategie (Abschnitt 4); `AGENTS.md` enthält die Kurzfassung.

## 1. Anlass und Befund in einem Satz

Eine kleine fachliche Story (Mandant umbenennen) dauerte über 85 Minuten und war noch nicht fertig, obwohl die technische Grundlage steht. Die Ursache liegt nicht in der Schwierigkeit der Fachlichkeit, sondern im **Prozess**: Teststrategie und Qualitätstore sind so gebaut, dass jede Story dieselbe teure Kette durchläuft, unabhängig von ihrem Risiko.

## 2. Messdaten (belegt, nicht geschätzt)

| Größe | Wert | Quelle |
|---|---|---|
| Unit-Tests Backend | 141 Tests in 4 s | Surefire-Berichte im Arbeitsbaum (211 Testfälle) |
| Docker-gebundene Tests (`*IT`, Vertrags-IT, Start-/Wiring-Tests) | 70 Tests in ca. 262 s, also 98 % der gesamten Testzeit | dieselben Berichte |
| `ClientApiIT` | 13 Tests, 80 s, ca. 6 s je Test | jeder Test startet eine **komplette Anwendung** mit eigener frischer Datenbank (Flyway V1 bis V5, Sicherheitsbibliothek, Rechte-Einrichtung); `TestApplication.started`/`SharedPostgres.newDatabase` kommen 74-mal vor |
| `RouteProtectionIT` | heißt IT, braucht aber kein Docker | Fehlklassifikation: der Name entscheidet bisher über „teuer“ |
| Dauer „kleiner“ Stories | Welle 1: 58 min für 3, Welle 2: 75 min für 2, Welle 3: 87 min für 2; US-2.9 ca. 110 min; US-2.10 ca. 25 min; AP-0 ca. 21 min; US-2.11 über 85 min offen | `orchestration-summary.md`, `git log` |
| Eigene Definition „klein“ | „ca. ≤ 25 Minuten“ (Story-Schnitt, Vorlage) | wird im Mittel um das Drei- bis Vierfache überschritten |
| Agentenübergaben US-2.11 | Backend, Frontend, Rauchtest, Review, Nachbesserung = 5 (ohne Architekt, AP-0) | Verlauf dieser Sitzung |

Rechnung: Ein voller Backend-Lauf kostet etwa 5 Minuten. Laut den Berichten der Entwickler liefen je Backend-Auftrag mindestens zwei volle Läufe, dazu jede Gegenprobe gegen eine IT-Klasse und nach jedem Review ein weiterer Lauf. Das sind pro Story 15 bis 25 Minuten reine Wartezeit auf Docker-Tests, bevor Rauchtest (frischer Stack, Gegenprobe-Stack) und Review hinzukommen.

## 3. Ursachen (kritisch, auch zur Rolle des Orchestrators)

**U1: Der Katalog schreibt Integrationstests vor.** `standard-kriterien.md` nennt als Testtyp für S-AUTH, S-CSRF, S-DOPPELTER-NAME, S-NICHT-MEHR-VORHANDEN und S-SITZUNGSABLAUF „Integration (HTTP)“. Die Story-Prüftabellen (zum Beispiel US-2.11: `ClientApiIT.renameRefusedForNonAdministratorBeforeLookup`, `…renameWithoutCsrfProofIsForbidden`, `…staleVersionYieldsVersionConflict`, `…oldAddressAfterRenameIsNotFound`) setzen das je Story um. CSRF und Zugriffsschutz sind aber **zentral** (`OriginGuard`, Routenrollen) und dort bereits getestet; jede Story prüft sie erneut über eine komplette Anwendung.

**U2: Es fehlt die mittlere Testebene.** Zwischen „Dienst mit Fakes“ (Millisekunden) und „ganze Anwendung mit Postgres“ (6 s je Test) gibt es nichts. Statuscodes, Fehlerformen, Pfadkodierung, Reihenfolge der Prüfungen sind HTTP-Verhalten **ohne** Datenbankbezug, landen aber in der teuren Ebene. Die Fakes für alle Ports (`FakeClientRepository`, `FakeClientAccess`, `FakeAuthentication`, …) und das Profil `test` von oopdi existieren schon.

**U3: Ein Test je Szenario mit eigener Anwendung.** Statt einer Datenbank je Klasse mit eindeutigen Daten je Test startet jede Methode alles neu. Das macht Triviales teuer: ein 403 kostet 6 s.

**U4: Das Qualitätstor-Paket gilt für jede Story gleich.** Gegenprobe je Schutz, voller Lauf, unabhängiger Review, Nachbesserungsrunde, voller Lauf, Rauchtest mit frischem Stack und Gegenprobe-Stack, Story-Dokumentation. Es wurde in E1/E2 für die **ersten** Stories je Muster entwickelt und dort rechtfertigt es sich (der Review fand die Admin-Abgrenzung und den fail-open-Fehler). Auf Musterwiederholungen wie „Umbenennen“ angewandt, findet es fast nur noch Testlücken, die das IT-Dogma selbst erzeugt: Der Review von US-2.11 fand keinen Produktionsfehler, aber drei Tests, die nie fehlschlagen konnten (M1 bis M3), und der Behebungsauftrag sollte vier **weitere** HTTP-ITs hinzufügen (darunter URL-Dekodierung von `+`, `%`, `;`). Das ist der Kreislauf, den der Auftraggeber zu Recht ablehnt.

**U5: Übergaben statt einem Entwickler.** „Klein“ heißt laut Regel: ein Entwickler für Backend und Frontend. Der Orchestrator hat US-2.11 trotzdem getrennt (Backend ∥ Frontend, wegen der Maven-Sperre), dann Rauchtest, Review und Nachbesserung als eigene Aufträge geschnitten. Jede Übergabe kostet Einlesezeit und eine Rückmeldung.

**U6: Fehlende Abbruchregel.** Niemand hat bei 2-fachem Überschreiten der Zeit angehalten und gefragt, ob der Weg richtig ist. Der Orchestrator hat sich an die vorhandenen Regeln gehalten, statt ihre Verhältnismäßigkeit zu prüfen; das war sein Fehler.

**Was gut war und bleibt:** schnelle Unit-Tests (4 s), zentrale Sicherheitsbausteine, Review bei neuer Sicherheitsfläche (fand den Admin-Befund H1 und die dreifache Rechteregel), Gegenprobe bei **Schutzmechanismen**, Rauchtest für echte Browser-Mängel (Fokus, Regression `USER_ALREADY_EXISTS`).

## 4. Neue Teststrategie (normativ)

### 4.1 Vier Ebenen

| Ebene | Was läuft echt | Wofür | Dauer |
|---|---|---|---|
| **T1 Unit** | eine Klasse, Fakes/Rekorder | Fachregeln, Validierung, Reihenfolge der Prüfungen (Rekorder-Fake zählt Aufrufe), Fehlerabbildung (`ExceptionMapper`, Übersetzer), Wertobjekte | ms |
| **T2 HTTP-Slice** (neu, Arbeitspaket T-B5) | echter Javalin-Server, echte Controller, Dienste, Guards, `ExceptionMapper`; Profil `test` mit Fakes, **kein Docker** | Routen, Rollen je Route, Statuscodes, Antwortformen, Pfadkodierung, 401/403/404/409/422-Abbildung, Body-Parsing | einmal Start je Klasse (unter 1 s), Test in ms |
| **T3 Integration** | echte PostgreSQL und/oder echte Sicherheitsbibliothek | nur, was ein Fake nicht belegen kann (4.2) | Sekunden, sparsam |
| **T4 Browser-Rauchtest** | Chrome gegen den ganzen Stack | Reise, Fokus, Layout, Zusammenspiel; kein Ersatz für T1 bis T3 | je Welle |

Frontend: unverändert (Vitest, 263 Tests in rund 17 s); gleiche Regel „Fachverhalt vor Optik“, kein neuer Aufwand.

### 4.2 Wann ein Integrationstest (T3) erlaubt ist

Ein T3 ist erlaubt, wenn **mindestens eine** dieser Annahmen nur mit der echten Komponente prüfbar ist:

1. **Datenbankverhalten:** Constraint/Unique-Index unter Last (Race, `23505`), Transaktionsgrenze (alles oder nichts), `UPDATE … WHERE version`, Sperren (`FOR UPDATE`), Migration (Schema, Reihenfolge, CHECK-Regeln), Zeichensatz/Sortierung.
2. **Vertrag der Sicherheitsbibliothek** gegen den Produktionsadapter und echten Store (InMemory und PostgreSQL), wenn die Anwendung eine **neue Art** der Nutzung einführt (neue Vergabe, neue Abfrage, neue Obergrenze), nicht bei jeder weiteren Verwendung derselben Art.
3. **Start, Verdrahtung, Ausfall:** Anwendung startet, Datenbank fehlt/kehrt zurück, Migration scheitert.
4. **Ein durchgehender Querschnitt je Etappe** (Anmelden, CSRF, Mutation, Abmelden) als Reise über echte Datenbank, nicht je Story.

Zusatzregeln:
- **Neue SQL-Art, nicht neue Tabelle:** Dieselbe SQL-Form für eine weitere Entität (zum Beispiel `UPDATE … WHERE version` für Kategorien statt Mandanten) bekommt **höchstens eine Testmethode in der bestehenden IT-Klasse**, keine neue Klasse und keinen neuen Container.
- **Eine Datenbank je Klasse**, eindeutige Daten je Test (zufällige Namen), kein Neustart der Anwendung je Methode.
- **Je Story höchstens eine neue oder erweiterte IT-Klasse mit höchstens drei Methoden** und einer Laufzeit unter 15 s; jede IT trägt in einem Javadoc-Satz das **Integrationsrisiko**, das sie abdeckt („Was kann nur Postgres/die Bibliothek zeigen?“). Kann der Satz nicht geschrieben werden, ist es kein T3.

### 4.3 Wofür ein Integrationstest nicht benutzt wird (Trivialitätsliste)

Nicht per T3, sondern per T1 oder T2:

- Statuscode und Fehlerform eines Endpunkts (401, 403, 404, 409-Abbildung, 422 mit `fieldErrors`).
- „Nicht-Administrator wird abgelehnt“, „CSRF fehlt“, „Rechteprüfung vor Objektsuche“ (Rekorder-Fake; CSRF/Routenrolle zentral, siehe 4.4).
- Namensregeln, Normalisierung, URL-Kodierung/Dekodierung, Sortierung.
- Reihenfolge der Prüfschritte in einem Dienst.
- Der Erfolgsfall „Anlegen/Umbenennen liefert 200/201 mit Body“.
- Alles, was mit einem Fake-Repository dasselbe Ergebnis liefert.

**Prüffrage für jede IT (auch im Review):** „Würde dieser Test mit einem Fake-Repository und Fake-Rechten dasselbe belegen?“ Ja = Test auf T1/T2 verschieben.

### 4.4 Standardkriterien und ihre Ebene

| Kennung | Wo geprüft | Je Story |
|---|---|---|
| S-AUTH, S-CSRF, S-SITZUNGSABLAUF | zentral: `RouteProtectionIT`-Familie und Routentabelle (jede Route mit ihrer Rolle in **einem** Tabellentest); Dienst-Test mit Rekorder („Recht vor Suche“) | nur: Route steht in der Routentabelle mit der richtigen Rolle (eine Zeile); Dienst-Test; Frontend-Guard-Test |
| S-DOPPELTER-NAME | Dienst-Test mit Fake; Unique-Index und Race einmal je Muster als T3 | nur Dienst-/Slice-Test, Frontend |
| S-NICHT-MEHR-VORHANDEN | Dienst-Test, Slice-Test (404-Form), Frontend | kein T3 |
| Optimistisches Sperren (`VERSION_CONFLICT`) | Dienst-Test (Fake liefert Konflikt), T3 einmal je SQL-Form | siehe 4.2 |
| S-DOPPELKLICK, S-FOKUS-*, S-A11Y, S-I18N | Frontend-Unit, Browser nach Regel 5.4 | unverändert |

`standard-kriterien.md` und `_vorlage.md` werden entsprechend angepasst (Testtyp-Zeilen, Spalte „Ebene“ in der Prüftabelle).

### 4.5 Voraussetzung T-B5: HTTP-Slice

Bis die Ebene T2 existiert, gilt als Übergang: keine neuen HTTP-ITs für Trivialitäten (4.3); Verhalten über Dienst-Unit-Tests und, wo nötig, einen Controller-Test mit direktem Aufruf absichern. **T-B5** (Auftrag, höchstens 30 Minuten, Backend): `TestApplication.slice()` startet `ApplicationRoot` mit Profil `test` und den vorhandenen Fakes ohne Datenbank und ohne Docker (Annahme zu prüfen: alle Ports haben ein Testdouble; ein fehlendes wird ergänzt). Abnahme: zwei vorhandene Trivial-ITs (zum Beispiel die 403/404-Fälle aus `ClientApiIT`) werden auf Slice umgestellt, laufen unter 1 s je Test, und die ITs entfallen; `ArchitectureTest` bleibt grün.

## 5. Neue Abläufe und Tore (proportional zum Risiko)

### 5.1 Größen

- **klein (Muster-Wiederholung, kein neues Recht, keine neue SQL-Art):** **ein** Entwicklerauftrag für Backend **und** Frontend (nacheinander, nicht parallel auf getrennte Agenten), Tests auf T1/T2, **kein** Review, **keine** eigene Gegenprobe außer bei einem Schutzmechanismus, kein eigener Rauchtest-Lauf (Abschnitt im Skript schreiben, Lauf einmal je Welle). Zeitbudget **30 Minuten** bis Commit.
- **groß / erste Story eines Musters / neue Sicherheitsfläche:** wie bisher getrennte Aufträge und Review; Review nur für diese Fälle (5.2).

### 5.2 Review

Nur, wenn die Story (a) das **erste** ihres Musters ist, (b) Rechte, Sicherheitsadapter, Sitzung/CSRF, Migrationen oder Nebenläufigkeit **neu** berührt. Reviewumfang: nur der Diff, **eine** Runde. Nachbesserung nur für kritisch und hoch sowie für „Schutz ohne Test“; mittel und niedrig wandern ins Backlog der Story. Der Review wird um die Prüffrage 4.3 ergänzt und meldet jede Trivial-IT.

### 5.3 Läufe

- Während der Arbeit: gezielt `mvn test "-DexcludedGroups=integration" -Dtest=<Klasse>` und `npm test -- <Datei>` (Sekunden).
- Vor dem Commit einer Story: Backend-Unit-Suite komplett (`-DexcludedGroups=integration`) **plus nur die in der Story neuen oder geänderten IT-Klassen**; Frontend vollständig.
- **Voller Docker-Lauf** (alle ITs): einmal je Welle (vor dem Abschluss-Commit der Welle), bei Änderungen an Migrationen/Persistenz-/Sicherheitsadaptern in der Story und zum Etappenende. Nach einer Review-Nachbesserung erneut nur die betroffenen Klassen.
- Gegenproben: nur für Schutzmechanismen (Rechte, Sperren, Fail-closed), höchstens zwei je Story, jeweils als Einzeltestlauf.

### 5.4 Rauchtest

Abschnitt je UI-Story im Skript (Happy Path plus ein Fehlerpfad), Lauf gegen frischen Stack **einmal je Welle**, Gegenprobe nur bei **neuem Interaktionsmuster** (erste Pflegeseite, erster Dialog, erste Tabelle mit Marker), nicht bei Wiederholungen.

### 5.5 Abbruchregel für den Orchestrator

Bei **2-facher Überschreitung** des Zeitbudgets (klein: 60 Minuten) hält er an, nennt die Ursache dem Auftraggeber und ändert den Zuschnitt, statt weitere Aufträge zu starten. Er prüft vor jedem Auftrag die Prüftabelle der Story gegen 4.3 und lehnt Trivial-ITs ab (Story anpassen, nicht den Entwickler nachbessern lassen).

## 6. Wirkung auf die restlichen E2-Stories

| Story | Neue Testfläche | Erlaubte T3 |
|---|---|---|
| 2.11 Umbenennen | Dienst, Slice | Version/Race einmal im vorhandenen `ClientRepositoryIT` (eine Methode) |
| 2.12 Manager zuordnen (Muster) | Dienst, Slice, Bibliotheksvertrag | **neue Art Vergabe/Leserolle:** Vertragstest gegen Produktionsadapter, eine Klasse (3 Methoden); Review ja |
| 2.13, 2.16 Entziehen | Dienst, Slice | höchstens eine Methode (Zählung/Wiederanlauf) im Vertragstest von 2.12 |
| 2.14 Meine Mandanten | Dienst, Slice | keine (Abfragen nach Rechten sind im Vertragstest 2.12 belegt, wenn neue Art, sonst Methode dort) |
| 2.15 Prüfer zuordnen | Dienst, Slice | eine Methode im Vertragstest |
| 2.17 Kategorien (Muster Schema) | Dienst, Slice | Repository-IT einmal je Muster (Unique, Version, Kaskade) |
| 2.18 bis 2.28 | Dienst, Slice | eine Methode in `SchemaRepositoryIT` nur bei neuer SQL-Art (Kaskade, Referenzsperre) |
| 2.29 Mandant löschen | Dienst, Slice | T3 für Sperre/Transaktion/Wiederanlauf (K11) |
| 2.30 Rauchtest/Demo | Browser | – |

## 7. Maßnahmen und Abnahme

| Nr. | Maßnahme | Abnahme | Ort |
|---|---|---|---|
| M1 | `AGENTS.md` mit Kurzfassung der Teststrategie und Tore | gelesen von Entwickler/Orchestrator; Zeitbudget und Abbruchregel stehen drin | `AGENTS.md` |
| M2 | Katalog und Vorlage: Testtypen angepasst, Spalte „Ebene“ | S-AUTH, S-CSRF usw. nennen T1/T2/zentral statt „Integration (HTTP)“ | `docs/stories/` |
| M3 | T-B5 HTTP-Slice (Spike, ≤ 30 min) | zwei Trivial-ITs ersetzt, je Test unter 1 s, Volllauf-Zeit sinkt messbar | Backend |
| M4 | Bestehende Trivial-ITs auf T1/T2 umstellen (`ClientApiIT`, `AuthApiIT`, `UserApiIT`) | Volllauf-Ziel: unter 120 s (Messung vorher 262 s) | Backend, nach M3 |
| M5 | `RouteProtectionIT` ohne Docker: Namen und Tag korrigieren (kein `integration`-Tag, wenn kein Docker) | Unit-Lauf zählt ihn mit | Backend |
| M6 | US-2.11: zusätzliche, noch nicht festgeschriebene IT-Methoden (Pfadkodierung, 422/409-Abbildung, Detailzugriff) nicht committen, sondern als Slice-/Unit-Tests umsetzen | Prüftabelle nennt Ebene je Zeile | Arbeitsbaum |
| M7 | Messung: je Story Zeit bis Commit, Übergaben, Laufzeit der Tests (Unit, IT) im Messblock | Auswertung nach den nächsten drei Stories gegen das Budget (klein 30 min) | Story-Dateien |

Projektübergreifende Kandidaten für das Setup-Repo (nur vormerken, nicht dort ändern): Regel „Testebene nach Integrationsrisiko“ samt Prüffrage; proportionale Qualitätstore (Review nur bei Neuem); Abbruchregel für Orchestratoren bei doppelter Zeitüberschreitung.

## 8. Stand des Arbeitsbaums beim Abbruch (zur Orientierung, nichts davon ist committet)

Backend von US-2.11 (Controller, Dienst, Repository, Version, Tests) und Frontend von US-2.11 sowie Rauchtest-Abschnitt (30/30 im Lauf) liegen uncommittet vor. Der abgebrochene Nachbesserungsauftrag hat teilweise geschrieben (zum Beispiel Tests `renameMapsValidationAndDuplicateNamesToTheirHttpContracts`, `encodedPlusPercentAndSemicolonAreDecodedAsOnePathSegmentForGetAndPut` in `ClientApiIT`; Änderungen an `FakeClientRepository`, `ClientRepositoryIT`, `LibraryClientAccessContractTest`). Der Zustand ist nicht geprüft; vor einem Commit ist er gegen M6 zu bereinigen.

## 9. Nachtrag nach US-2.12 (2026-12-07): Auftragszeit statt nur Testzeit

R2 hat die Testzeit gemessen (Unit 4 s, Docker-Tests 262 s) und daraus die Teststrategie abgeleitet. Die Wirkung war real (Unit/Slice-Lauf 33 s, `ClientApiIT` von 13 auf 3 Methoden), aber unvollständig: Die Wanduhrzeit einer Story wird von der **Auftragsdauer** bestimmt (Einlesen, Umsetzen, Bericht je Übergabe), die nicht gemessen wurde. US-2.12 lief von 23:27 bis 01:12 (105 Minuten, nicht committet) bei sieben Arbeitspaketen, davon vier Backend-Pakete zwingend nacheinander.

Eigene Fehler des Orchestrators bei US-2.12 (belegt):
1. Keine Dauer je Auftrag gemessen; ein Beginn wurde geschätzt eingetragen (23:40 statt 23:27).
2. Die Meldung „Lock-Gegenprobe nicht rot“ (Paket B2) wurde weitergereicht; der Review fand sie als „hoch“.
3. Der Nachbesserungsauftrag enthielt mittlere Befunde und Kleinigkeiten, entgegen der eigenen Regel (nur kritisch/hoch und Schutz ohne Test).
4. Ein roter Rauchtest (34/40: Manageranmeldung, Rückkehr zum Administrator, ein Ladezustand in US-2.9) wurde nicht vor der Nachbesserung diagnostiziert.
5. Gegenproben wurden je Paket statt je Story begrenzt (bis zu 14 statt 2).
6. Das Frontend lief parallel gegen einen vermuteten Vertrag und baute Dopplungen (eigene Fehlercode-Tabelle im Panel), die der Review fand.

Maßnahmen: `AGENTS.md`, Abschnitt „Teststrategie und Tore“, Punkt „Orchestrierung“ (sechs Regeln). Abnahme: Das Etappenprotokoll nennt ab jetzt je Auftrag Beginn, Ende und Dauer; Ziel je große Story höchstens vier Aufträge bis zum Review.
## 10. Nachtrag 2026-12-07: Beobachtung der Subagenten durch den Auftraggeber

Der Auftraggeber beobachtete laufende Subagenten und fand zwei vermeidbare Wiederholungen:
1. **Backend:** Nach jedem einzelnen Review-Befund lief ein Build mit Tests. Regel: mindestens fünf offensichtlich unabhängige Befunde bündeln, erst dann Tests (`AGENTS.md`, „Arbeitsweise der Entwickler (a)“).
2. **Frontend/Rauchtest:** Nach jeder Korrektur wurde ein frischer Stack aufgesetzt (ca. 25 s Hochfahren plus Anmeldung und Datenaufbau je Lauf). Regel: nach einem roten Schritt am laufenden Stack ab der Fehlerstelle weitermachen (Zustand manuell herstellen), Frontend-Image nur bei geänderten Quellen neu bauen; ein frischer Stack ist nur für den Gesamtlauf der Welle und für Gegenproben vorgeschrieben (`AGENTS.md`, „Arbeitsweise der Entwickler (b)“).
Auch dies ist ein Befund über Auftragszeit statt Testzeit (Abschnitt 9): Die Wiederholungen entstehen innerhalb der Aufträge und sind für den Orchestrator unsichtbar, solange er nicht in die Aufträge hineinsieht; die Regeln stehen deshalb im Auftragstext.