# E2 Mandanten und Schema-Stammdaten – Orchestrierungszusammenfassung

Stand: 2026-12-06. Status: **Planung** (keine Story begonnen).

## Auftrag

Etappe E2 liefert Mandanten und das Prüfschema (Kategorien, Prüfmerkmaltypen mit Einheit, Prüfobjekte, Gewichtung, Maximalwerte) sowie, weil der Administrator keine Fachdaten pflegt, die Zuordnung von Managern zu Mandanten und die Zuordnung von Prüfern durch den Manager. Grundlage: `docs/workflow/00-masterplan/` (Rollenmodell in `strategy.md`).

## Phasen und Stand

| Phase | Stand |
|---|---|
| Rollenmodell klären (O3, O4, O10–O13) | erledigt, Auftraggeber 2026-12-06 |
| Architektur-Spike Rollenvergabe gegen `security:1.0.0` | erledigt: `spike-rollenvergabe.md` |
| Rückfrage an oopsecurity (Vergaberecht je Zielobjekt) | Entwurf: `anfrage-oopsecurity-delegation.md`; **umgesetzt** als `security:1.1.0` (5.1 bis 5.4); Variante C, siehe `spike-rollenvergabe.md` Abschnitt 8; Upgrade von `pom.xml` und `libs-repo` auf Anweisung offen |
| Projekt-Vorarbeiten aus der Retrospektive R1 (Code, Katalog, Vorlage, Rauchtest-Skript) | A1 bis A3 und A5 umgesetzt (Katalog, Vorlage, Rauchtest-Skript, AGENTS.md), siehe `../R1-retrospektive-e0-e1/retrospektive.md`; A4 (Code-Vorarbeiten) vor den fachlichen Stories offen, A6 (Messung) läuft mit den E2-Stories |
| Entscheidungen zum Spike (siehe unten) | offen |
| Umfangsabgrenzung E2 (IN/OUT, Demo) | erledigt: `roadmap.md` |
| Story-Schnitt (Product Owner) | erledigt: 30 Stories (US-2.1 bis US-2.30, Draft), `story-schnitt.md` inkl. Klärungen K1 bis K12 |
| Design (Architekt) | Teil 1 erledigt (`design.md`: Flyway, Datenmodell, Bootstrap, Fehlercodes); Ergänzungen K8, K11 und Teil 2 (Port-/Frontend-Struktur, Teststrategie) je vor der betroffenen Story |
| Umsetzung je Story | offen |

## Artefakte

| Datei | Inhalt |
|---|---|
| `spike-rollenvergabe.md` | Belege zu Mandant als gesichertes Objekt, Rolle-aus-Rolle, Vergabe durch Manager (Varianten A Delegationsrolle, B Dienstbenutzer), Grenzen von `security:1.0.0` |
| `anfrage-oopsecurity-delegation.md` | Anfrage an die Bibliothek: Vergaberecht je Zielobjekt, Obergrenze vergebbarer Rollen, Lesen und Audit je Ziel; Quellenabgleich in Abschnitt 5a |

Die Retrospektive R1 (Prozess, Agenten-Setup, Fallstudie des Freundes) ist **nicht Teil von E2**, sondern liegt in `docs/workflow/R1-retrospektive-e0-e1/`. E2 nutzt ihre Projekt-Ergebnisse (A1 bis A6).

## Entscheidungen (Auftraggeber 2026-12-06, Rest durch den Orchestrator)

| Nr. | Thema | Entscheidung |
|---|---|---|
| 1 | Upgrade auf `security:1.1.0` | **Ja, umgesetzt** (Variante C): `pom.xml` und `libs-repo` angehoben, 100 Backend-Tests (mit Docker) und Rauchtest 14/14 grün, Schema-Version 6 nach frischem Start belegt |
| 2 | Auswahl der Benutzer für Manager- und Prüfer-Zuordnung | **Geändert (2026-12-06, K13):** Kein Benutzerverzeichnis (US-2.8 entfällt). Jeder Manager erhält auf der Wurzel die schmale Rolle „User Directory Reader“ (nur `SECURITY_USER_READ`); `getUsers()` liefert ihm dann alle Benutzer, die Anwendung gibt nur Anmeldenamen weiter und blendet technische Konten aus. Anlass: Hinweis des Auftraggebers und Bestätigung durch den Bibliotheks-Agenten, Gegenprüfung an der Quelle (`UserGroupHandler.getUsers`) und im Versuch auf InMemory und PostgreSQL 18 (Spike 8.1). Frühere Entscheidung (Orchestrator, Verzeichnis) ist ersetzt |
| 3 | Vergabe-Protokoll | **Orchestrator-Entscheidung:** Die Bibliothek protokolliert Erfolge (Subjekt, Autorität, Ziel), aber keine Verweigerungen. Die Anwendung schreibt je Zuordnung oder Entzug (Manager und Prüfer) und je Ablehnung durch die Anwendungsregeln einen Eintrag in eine Tabelle (wer, wem, Rolle, Mandant, Ergebnis, Zeit), ohne Passwort- oder Tokenbezug, ohne Aufbewahrungsfrist-Automatik. Einsicht: Administrator für Manager-Zuordnungen, Manager für seinen Mandanten; keine Oberfläche in der ersten Story (nur Backend), Anzeige später |
| 4 | „Administrator nicht als eigener Manager“ | **Ja** als Fachregel der Anwendung (nicht in der Bibliothek erzwingbar; ein zweiter Administrator könnte sie umgehen, das ist eine Machtfrage) |
| 5 | Vertragstests an die Bibliothek zurückgeben | optional, nicht beauftragt |

Kleinere Punkte für den Product Owner: technische Konten (`security_admin`) in der Prüfer-Auswahl ausblenden; Regel für einen Manager, der zusätzlich ausdrücklich Prüfer ist (mit C: `getUsersWithAuthority(Inspector)` enthält Manager durch Vererbung).
## Hinweise aus der Planung

- Die Prüfer-Zuordnung muss vor E4 nutzbar sein (nicht erst E6).
- Annahme A4 in `strategy.md` („Bibliothek ohne Erweiterung ausreichend“) gilt nur mit Umweg A oder B; bei Freigabe der Anfrage an die Bibliothek anpassen.
- O7 in `strategy.md` ist noch als offen geführt, obwohl E1 abgeschlossen ist (Pflege).
- Fachliche Fragen mit Wirkung auf das Schema-Modell: O6 (Gewichtung/Maximalwert/Ergebnisformel) früh klären, bevor das Datenmodell der Prüfmerkmale feststeht.

## Umsetzung (Etappe läuft seit 2026-12-06 14:30)

| Welle | Stories | Status | Commit |
|---|---|---|---|
| 1 | US-2.1 Routenrollen und CSRF | Done | `71b043b` |
| 1 | US-2.2 Formularbausteine, US-2.3 Rückkehrziel | Done (gemeinsamer Commit, gleiche Datei `LoginPage.tsx`) | `95145fb` |
| 2 | US-2.4 JSON-Lesen und Feldmapping | Done | `f38809a` |
| 2 | US-2.5 Layout-Routen | Done | `a34ed9f` |
| 3 | US-2.6 SessionToken | Done | `5fd2c8c` |
| 3 | US-2.7 Rechte-Bootstrap mit Leserolle | Done | `7197f6b` |
| 4 | US-2.9 Mandant anlegen und auflisten | Done (Commit 2026-12-06 20:42) | `3169c7a` |
| 4 | US-2.10 Vergabe-Protokoll | Done (21:15) | `e273f80` |
| 4 | AP-0 Leserolle-Sicherheitsfix | Done (21:36) | `ed0e0f2` |
| 5 | US-2.11 Mandant umbenennen | Done (23:27) | `546d192` |
| 5 | US-2.12 Manager zuordnen | Done (01:51) | `ccef7cf` |
| 6 | US-2.13 Manager entziehen, US-2.14 Meine Mandanten | Done (02:56) | `97411e9` |
| 7 | US-2.15 Prüfer zuordnen | Done (04:12) | `b4a3286` |
| 8 | US-2.16 Prüfer entziehen | Done (19:50) | `a339821` |
| 9 | US-2.17 Kategorien anlegen und auflisten (Muster Schema-Pflege) | Done (21:25) | `e11b6d7` |
| 10 | US-2.18 Kategorie umbenennen | Done (21:56) | `96777a1` |
| 11 | US-2.19 Prüfmerkmaltypen anlegen und auflisten | Done (22:22) | `8e1254e` |
| 12 | US-2.20 Prüfmerkmaltyp ändern | Done (22:42) | `7644973` |
| – | Änderung US-2.15/2.16: Manager als ausdrückliche Prüfer | Done (Commit siehe `git log`) | siehe `git log` |

**Tatsächlich ausgeführte Checks (Stand nach Welle 1):** Backend `mvn test` 112 Tests grün (mit Docker, Integrationstests); Frontend `typecheck`, 191 Tests in 20 Dateien, `build` grün; Browser-Rauchtest `scripts/smoke` 15/15 auf frischem Stack mit Gegenproben (Pending-Felder deaktiviert, Rückkehrziel immer `/`: je rot; unveränderte Kopie grün).

**Funde (Prozess wirkt):**
- Der unabhängige Review von US-2.1 fand zwei Tests, die nie fehlschlagen konnten (fremder Origin ohne gültigen CSRF-Nachweis), und eine Konventionsluecke (Routenschutz nur per Konvention); die Prüfung der Behauptung „Javalin liefert keine Routenmetadaten“ widerlegte die Annahme des Entwicklers (`endpoint.metadata(Roles.class)` funktioniert).
- Der Rauchtest fand eine Regression, die 159 Unit-Tests nicht sahen: `409 USER_ALREADY_EXISTS` zeigte keine Meldung mehr, weil die neue Abbildung nur `VALIDATION_FAILED` kannte. Genau die Fehlerform-Lehre aus E1 (Tests müssen die reale Antwortform nachbilden).
- Ein Rauchtest-Lauf endete einmalig mit Exit-Code `0xC0000409` ohne Ausgabe (Prozessabsturz, kein Testergebnis); der unmittelbare Wiederholungslauf war ohne Befund. Ursache nicht geklärt.

**Messung (A6, vorläufig):** Welle 1 dauerte ca. 58 Minuten für drei Stories (14:30 bis 15:28), parallel, inklusive Review, Nachbesserung und Erweiterung des Rauchtests; je Story nicht trennbar (Baseline E1: 30 bis 70 Minuten je Story, sequentiell). Story-Dateien nach der Umsetzung 64 bis 70 Zeilen (die Prüftabelle füllt sich mit echten Testnamen); Entwurfsstand 44 bis 48. Aufträge je Story: 3, 3, 2. Auswertung nach drei fachlichen Stories.

**Welle 2 (16:05 bis 17:20, ca. 75 Minuten für zwei Stories, parallel):** Backend 119 Tests, Frontend 211 Tests, Rauchtest 15/15 (zweimal, auch nach der Nachbesserung). 
- Funde: Die Story-Annahme „Javalin liefert 413/415“ war falsch (Charakterisierung vorher: 400, 500, 400; jetzt 415, 422, 413). Der Review fand eine stille UTF-8-Ersetzung (ungültige Bytes wären ein verändertes Passwort statt 422), einen ungetesteten Pfad ohne Content-Length und fehlende Tests der Zugriffsreihenfolge; alles vor dem Commit behoben. Der Entwickler lehnte einen Review-Vorschlag (`strictContentTypes` zurück auf `true`) mit Begründung ab: Javalin würde sonst vor der Rechteprüfung ablehnen.
- Ein Review-Vorschlag wurde damit bewusst nicht übernommen; der Review war nur Lesen und konnte die Wirkung nicht ausführen.
- Messung (A6, vorläufig): Welle 1 58 Minuten für 3 Stories, Welle 2 75 Minuten für 2 Stories; die Wellenzeit enthält Review, Nachbesserung, Rauchtest und Wartezeiten des Orchestrators. Die Aufträge je Story liegen bei 1 bis 3.

**Welle 3 (17:18 bis 18:45; US-2.6 und US-2.7 nacheinander, weil beide das Backend bauen):** Backend 161 Tests (ein begründeter Skip: InMemory kennt keinen Assembly-Neustart, PostgreSQL prüft ihn), Rauchtest 15/15.
- **US-2.6:** Architekten-Freigabe bedingt, fünf niedrige Befunde umgesetzt; Gegenprobe der Maskierung (Klartext-`toString` macht den Test rot).
- **US-2.7:** Der Review fand drei Mängel, die die Entwicklertests nicht sahen: (1) Der Vertragstest baute die Einrichtung selbst nach und rief den Produktionsadapter nie auf (Tests prüften nicht den ausgelieferten Code); (2) kurzes fail-open-Fenster, weil die Obergrenze erst nach den Vergaberechten gesetzt wurde; (3) tautologischer AC4-Test. Alle behoben; die Obergrenze wird jetzt direkt nach dem Anlegen der Rolle gesetzt.
- **Offen/Grenzen:** Die Einrichtung repariert eine später entfernte Obergrenze nicht, wenn die Fertigmeldung vollständig ist (dokumentiert, bewusst). Ohne Resolver für den Mandantentyp liefert `hasPermission` still `false` (Aufgabe von US-2.9). Der Lock gilt je JVM. Story AC8 gegen Design: Code `RIGHTS_SETUP_UNAVAILABLE` (Orchestratorentscheidung, Design angepasst).
- **Messung (A6, vorläufig):** Welle 3 ca. 87 Minuten für zwei Stories (US-2.6: ca. 15, US-2.7: ca. 70 Minuten). Aufträge: 3 und 4.

## Welle 4 (US-2.9 committet 2026-12-06 20:42, Beginn 18:45 laut Verlauf, mit Sitzungsunterbrechung; US-2.10 offen)

- **US-2.9 Done** (Commit `3169c7a`): Backend 181 Tests (1 begründeter Skip), Frontend `typecheck`, 242 Tests in 23 Dateien, `build` grün; Rauchtest 23/23 auf frischem Stack (`down -v`, `up -d --build`), Gegenproben in Kopie (Fokus auf neuen Eintrag entfernt: rot; Duplikat-Übersetzung verfälscht: rot; unveränderte Kopie grün).
- **Review (unabhängig, nur lesend) vor Commit:** 1 hoch (Admin-Abgrenzung `security_admin` + `USER_READ` ungetestet: Entfernen der Namensprüfung ließ alle Tests grün), 6 mittel (Registrierung/Kompensation nie gegen den Adapter geprüft, Kompensationsfehler ohne Spur, Punktnamen „.“/„..“, Fokusverlust bei fehlendem Eintrag, Bootstrap vor Namensvalidierung, dreifache Rechteregel), niedrige Befunde. Alle beauftragten behoben, jeweils mit Gegenprobe (Schutz entfernen: rot). Nicht umgesetzt, bewusst: Abkürzung des Bootstraps über `isComplete`; offen niedrig: L4, L6, L9, V3/V4-Reihenfolge (siehe Story).
- **Wiederkehrende Lehre:** Entwicklertests liefen grün, obwohl die tragende Sicherheitsgrenze (Administrator nur per Anmeldename + Bibliotheksrecht) nie von einem Test abgesichert war; die Frage „Würde der Test rot, wenn ich den Schutz entferne?“ gehört in jeden Review-Auftrag mit Sicherheitsbezug (bleibt Praxis).
- **Prozess:** Ein Frontend-Auftrag scheiterte einmalig am Nutzungslimit des Anbieters (ohne Ergebnis) und wurde unverändert wiederholt; der Frontend-Entwickler fand beim zweiten Lauf Teile der abgebrochenen ersten Arbeit im Arbeitsbaum vor und baute darauf auf. Rauchtest-Erweiterung, Review, Backend- und Frontend-Nachbesserung liefen jeweils als eigene Aufträge (Rauchtest und Review parallel, Backend und Frontend parallel).
- **Offen:** US-2.10 Vergabe-Protokoll (Backend, nicht begonnen; Migration `V3` reserviert, `V4` vergeben); Rauchtest mit Manager/Prüfer erst ab US-2.12; Auftraggeber-Prüfung Screenreader/Zoom/Kontrast.

## Wiederaufnahme Welle 4 (Stand 2026-12-06 19:30, Sitzung unterbrochen; erledigt für US-2.9)

- **US-2.9 Backend ist fertig, aber nicht committet** (36 Dateien in `backend/src`: V4-Migration, Mandant/Prüfschema, Resolver mit eigenem Pool, `ClientService`, `ClientController`, Flag `manageClients`; `mvn test` 176 Tests grün, 1 begründeter Skip). Die API für das Frontend steht in der Story (GET/POST `/api/clients`, Fehlercodes `NAME_*`, `CLIENT_ALREADY_EXISTS`/`NAME_TAKEN`, `RIGHTS_SETUP_UNAVAILABLE`).
- **Offen:** Frontend US-2.9 (Auftrag war abgebrochen, `features/clients` existiert nicht), US-2.10 Vergabe-Protokoll (nicht begonnen), Rauchtest-Erweiterung, Review US-2.9 (Sicherheits-/Vertragsbezug: Resolver, Rechteprüfung vor Validierung), Story-Abschluss (Status, Verlauf, Messung, Index), Commit.
- **Vorgehen bei Wiederaufnahme:** erst `git status` und `mvn test` (voll) prüfen, ob der uncommittete Backend-Stand noch grün ist; dann Frontend US-2.9 und Backend US-2.10 parallel (getrennte Ordner); danach Review, Rauchtest gegen frischen Stack, Commit je Story. US-2.9 bleibt groß: Backend, Frontend, Rauchtest getrennt.
- **Offene Fragen aus den Stories:** Anzeige und Datenschutz „Manager sehen alle Anmeldenamen“ (vom Auftraggeber bestätigen); Reihenfolge der Rollenbereinigung beim Mandant-Löschen (K11, vor US-2.29 durch den Architekten); einmaliger Rauchtest-Absturz `0xC0000409` ungeklärt.

## Welle 5 (US-2.11, US-2.12): Analyse R2 und Zeiten

- **Abbruch und Analyse (23:00):** Der Auftraggeber brach US-2.11 nach über 85 Minuten ab. Ergebnis: `docs/workflow/R2-tempo-und-teststrategie/analyse.md` (Teststrategie T1 bis T4, Tore nach Risiko), `AGENTS.md` (Abschnitt „Teststrategie und Tore“), Katalog und Vorlage angepasst. HTTP-Slice T-B5 gebaut (`TestApplication.slice()`, ohne Docker): Unit/Slice-Lauf 33 s, `ClientApiIT` von 13 auf 3 Methoden (80 s auf 27 s).
- **US-2.12 dauerte trotzdem 105 Minuten bis zur Nachbesserung** (23:27 bis 01:12, sieben Arbeitspakete, vier Backend-Pakete zwingend nacheinander). Ursachen und Fehler des Orchestrators: `analyse.md` Abschnitt 9; neue Regeln in `AGENTS.md` („Orchestrierung“).
- **Gemessene Auftragszeiten (erst ab 01:15 gemessen; davor nicht erfasst, Fehler des Orchestrators):**

| Auftrag | Beginn | Dauer |
|---|---|---|
| Rauchtest-Diagnose (Skript, Diagnosehilfe; 34/40 auf 40/40) | 01:18 | 18 min |
| Backend-Nachbesserung H1, H2, M1, M2 (ein Auftrag, Gegenproben je eine für H1 und H2) | 01:36 | 6 min |
| Voller Backend-Lauf mit Docker (244 Tests, 1 Skip) | 01:43 | 251 s |
| Frontend (typecheck, 288 Tests, build) plus zwei Rauchtest-Läufe je gegen frischen Stack (40/40, 40/40) | 01:47 | 117 s |
| Gegenprobe Rauchtest (Fokusrückgabe entfernt: Schritt rot) | 01:49 | 56 s |

- **Befunde dieser Welle:**
  - Review US-2.12: zwei hohe Befunde, beide „Schutz ohne Test“: Der Wettlauftest zur Sperre konnte nicht rot werden; `ensureRegistered` war nie gegen den Produktionsadapter geprüft. Beides behoben, jeweils mit Gegenprobe (Lock entfernt: rot; Catch entfernt: rot). Ein dritter (PostgreSQL-Vertrag mit leer überschriebenen Methoden, Administrator-Erkennung nur InMemory) wurde zugleich behoben.
  - Rauchtest: ein Skriptfehler (Administrator landet nach Login auf `/`), ein einmaliger, nicht reproduzierter Hänger beim Abmelden (kein Logout-Request, keine Backend-Exception); kein Anwendungsmangel belegt.
  - Review US-2.11: keine Produktionsfehler, drei Tests ohne Aussagekraft (behoben).
- **Offen:** US-2.13 (Entziehen), US-2.14 (Meine Mandanten) und folgende; Review-Backlog US-2.12 (M3 und niedrige Befunde) in der Story; offene Auftraggeberfragen F1 (Datenschutz Anmeldenamen), F2 (weitere Administratoren); Hänger beim Abmelden beobachten.
## Welle 6 (US-2.13, US-2.14): Wirkung der neuen Regeln

Gemessene Auftragszeiten (alle mit `Get-Date`, ab jetzt Regel):

| Auftrag | Beginn | Dauer |
|---|---|---|
| US-2.13 Backend und Frontend und Rauchtest-Abschnitt (ein Auftrag) | 02:00 | 8:39 min |
| US-2.14 Backend (ein Auftrag) | 02:09 | 20:30 min |
| Korrektur `requestId` (Orchestrator-Befund) | 02:31 | 2:57 min |
| US-2.14 Frontend und Rauchtest-Abschnitt (ein Auftrag, parallel zur Korrektur) | 02:31 | 3:44 min |
| Wellenlauf: Backend voll (258 Tests, 1 Skip), Frontend (303), Rauchtest | 02:35 | 265 s Backend, Rauchtest 37/47 |
| Review US-2.13/2.14 (parallel zum Wellenlauf, nur lesend) | 02:35 | ca. 6 min |
| Review-Handgriffe Backend (M1, M2, M3, N5, N6, N8) | 02:42 | 4:19 min |
| Skript und Frontend-Befunde (Wartebedingung, N2, N3) | 02:42 | 3:09 min |
| Rauchtest-Lauf 2 (45/47), Diagnose per Lesen und Lauf 3 mit voller Ausgabe | 02:47 | je ca. 1 min |
| Skriptfehler Boolesch und Klickposition | 02:50 | 1:20 min |
| Rauchtest-Lauf 4 (47/47) | 02:52 | 50 s |
| IT-Klassen nach Review-Handgriffen (`AuthApiIT`, `UserApiIT`, `ClientApiIT`) | 02:53 | 107 s |

- **Gesamtdauer Welle 6:** ca. 1 Stunde 5 Minuten (01:52 bis 02:57) für zwei Stories, davon zwei Stories mit Review. Zum Vergleich: Welle 3 87 Minuten für zwei Stories, US-2.12 allein 105 Minuten (mit zwei Nachbesserungsrunden).
- **Was gewirkt hat:** EIN Auftrag für eine kleine Story (US-2.13 in 8:39 min, vorher 60 bis 100 min); Backend-Pakete zusammengelegt; Rauchtest einmal je Welle (aber siehe unten); Entwickler testen gebündelt; keine neue IT-Klasse (nur zwei neue IT-Methoden für wirklich neue Integrationsrisiken).
- **Was nicht gewirkt hat:** Der Rauchtest brauchte vier Läufe (37, 45, 45 mit Vollausgabe, 47), weil die **neuen Skriptschritte nie vorher gelaufen waren** (der Auftrag durfte sie nur schreiben, nicht ausführen): drei Skriptfehler (Wartebedingung auf Pfad statt Element, Nicht-Boolesch, veraltete Klickposition nach Viewport-Wechsel). Lehre: Ein Entwickler, der einen Rauchtest-Abschnitt schreibt, muss ihn mindestens einmal ausführen; das spart dem Orchestrator die Diagnose-Schleife. Kandidat für `AGENTS.md`.
- **Orchestrator-Funde:** (1) Eine feste `requestId` `00000000` für alle `CLIENT_NOT_FOUND` (Entwicklerentscheidung, um „byte-gleiche“ Bodies zu bekommen) nahm die Log-Korrelation; erkannt beim Lesen des Berichts, zurückgenommen. (2) Rauchtest-Diagnose vor Nachbesserung: beide Fehlschläge waren Skriptfehler, belegt an den Browserdaten (Tabelle sichtbar trotz roter Wartebedingung; zwei Entziehen-Buttons, kein Dialog, Backend alle 200/201, keine Exception im Log).
- **Review (US-2.13/2.14):** keine kritischen oder hohen Befunde. Mittel: DELETE auf unbekannten Mandanten liefert `ASSIGNMENT_NOT_FOUND` statt `CLIENT_NOT_FOUND` (Javalin führt `error(404)` nach dem Mapper aus); unnötige, ungetestete Änderung am Passwortwechsel-Zweig des `AuthController`; `myClientRoles` verschluckte Ausnahmen ohne Log. Alle behoben.
- **Offen:** US-2.15 ff. (Prüfer, Schema); AC2/AC4 von US-2.14 hängen an den Bereichsstories (Registry vorbereitet); F1 (Datenschutz Anmeldenamen), F2 (weitere Administratoren); einmaliger, nicht reproduzierter Hänger beim Abmelden (US-2.12) trat in vier Läufen nicht wieder auf.
## Welle 7 (US-2.15): Wirkung der Regel „erst implementieren, dann Tests, wenige Läufe“

| Auftrag | Beginn | Dauer | Testläufe |
|---|---|---|---|
| Backend 1 (Adapter `assignInspector`, Vertragstest) | 02:57 | 20:27 min | nicht erfasst |
| Backend 2 (Dienst, Controller, Slice, Gegenprobe) | 03:27 | 24:07 min | **20 Maven-Läufe** (18 gezielt, 2 Suite), Regel verletzt; Ursachen laut Entwickler: mehrere fehlgeschlagene Test-Setups und Gegenproben; die zweite Gegenprobe ausgelassen, Protokollmatrix und Slice-Rechtefälle lückenhaft |
| Frontend (Seite, Registry, Rauchtest-Abschnitt ausgeführt) | 03:53 | 8:19 min | 4 `npm test`, 1 Rauchtest (Regel eingehalten) |
| Wellenlauf (Backend voll 272 Tests, Frontend 321, Rauchtest) und Review parallel | 04:02 | 6 min | 52/52 |
| Backend Review-Nachbesserung (H1, M1, M5, Handgriffe) | 04:08 | 2:14 min | 3 Maven-Läufe |
| PostgreSQL-Vertrags-IT nach Nachbesserung | 04:11 | 28 s | 4/4 |

- **Wirkung:** Frontend und Nachbesserung hielten sich an die Regel (4 bzw. 3 Läufe, 8 bzw. 2 Minuten). Der Backend-Auftrag 2 nicht: 20 Läufe in 24 Minuten. Der Review fand deshalb genau die Lücken, die der Entwickler selbst als offen gemeldet hatte (Rechtefälle nur für einen Endpunkt, `inspector-candidates` ungeschützt getestet). Lehre: Die Regel braucht eine Obergrenze im Auftrag („höchstens 3 Läufe, sonst Abbruch und Bericht“), nicht nur einen Richtwert; die Rückmeldung der Laufzahl macht Verstöße sichtbar.
- **Review (erste Vergabe durch den Manager):** 0 kritisch, 1 hoch (Schutz ohne Test: Rechte nur für `GET /inspectors` getestet), mehrere mittlere (Backlog in der Story). Sicherheit der Obergrenze, Mandantengrenze und Informationsabfluss ohne Befund; die Obergrenzen-Gegenprobe wurde rot.
- **Gesamtdauer US-2.15:** 02:56 bis 04:12 (76 Minuten, davon rund 10 Minuten Unterbrechung zwischen Backend 1 und Backend 2 (03:17 bis 03:27), in der der Auftraggeber die Anwendung ansah).
- **Offen:** US-2.16 ff.; Review-Backlog US-2.15; F1 (Datenschutz Anmeldenamen), F2 (weitere Administratoren).
## Welle 8 (US-2.16): erste Story nach „server“-Tag und harten Laufgrenzen

- Ein Auftrag für Backend und Frontend (klein, kein Review). Der Erstauftrag brach durch einen Verbindungsabbruch zur Modell-API ab (08:37 bis 19:38 keine Verbindung), hatte aber bereits ca. 90 % umgesetzt; ein Restauftrag (10:11 min) behob einen Typfehler und einen roten Frontend-Test (echter Implementierungsfehler: Combobox-Popup blieb nach Fokus-Reset geschlossen), vervollständigte Tests und führte den Rauchtest aus (53/53).
- **Laufzahlen Restauftrag (harte Grenzen eingehalten):** Maven 1 (Suite inklusive Server-Tests), npm 2, Rauchtest 1, Gegenproben 0. Damit hat die harte Obergrenze im Auftragstext gewirkt (zum Vergleich US-2.15 Backend: 20 Maven-Läufe).
- Orchestrator-Prüfung vor dem Abschluss: Ist-Stand per einem Lauf ermittelt (Backend ohne Server-Tests, Frontend: 1 Typfehler, 1 roter Test), danach nur der Rest beauftragt statt alles neu; die genannten Testnamen existieren im Code (geprüft).
- **Offen:** US-2.17 ff.; Rauchtest-Aufräumschritt meldet „Nicht gefunden: Benutzer löschen“.
## Welle 9 (US-2.17): Sandbox-Einführung und Befunde

- **Neu eingeführt:** Sandbox (`npm run sandbox`, ein Server für alle Komponenten, Fake-Backend in `src/sandbox`) und das `deps`-Muster für die Kategorien-Seiten (Regel (d) in `AGENTS.md`), dazu das Tag `server` für teure Tests (`b11092b`).
- **Abbrüche durch den Auftraggeber:** Mehrere Subagenten-Aufträge wurden abgebrochen (Hängen), darunter der Sandbox-Auftrag, der trotzdem fast fertig war: Ergebnis vom Orchestrator geprüft (Typecheck, 346 Tests, Build, Sandbox-Auslieferung 200, kein Sandbox-Anteil im Produktionsbuild), der abgebrochene Auftrag ließ den Sandbox-Server und sechs Headless-Chrome-Prozesse (Rauchtest vom Vortag, Debug-Port 9222) zurück: beendet. Lehre: Aufträge sollen Dauerprozesse in `finally` beenden (steht in `AGENTS.md`); der Orchestrator prüft nach einem Abbruch Prozesse und Ports.
- **Orchestrator-Funde:** Rest einer Gegenprobe im Original (`// counterprobe defect: focus restoration omitted`, Fokus auf den neuen Eintrag fehlte) beim Lesen von `CategoriesPage` entdeckt; die Vorgabe „Gegenprobe nur in Kopie“ war nicht eingehalten (jetzt in Regel (d)). Der Frontend-Entwickler überschritt die Grenze von drei npm-Läufen (vier).
- **Review (Schema-Muster):** 0 kritisch, 1 hoch (Mandantenfilter in den Lese-SQLs ungetestet: Schutz ohne Test), behoben; 6 mittlere in der Story im Backlog. Refactoring `ClientName` auf `SchemaNameRules` ohne Verhaltensänderung bestätigt.
- **Laufzahlen Maven (Backend 1 / Backend 2):** 3 / 5 (Grenzen eingehalten, aber Backend 2 blieb ohne die finalen Läufe stehen: Orchestrator führte sie aus). Gegenprobe Rauchtest: nicht ausgeführt (Auftraggeberentscheidung).
- **Offen:** US-2.18 ff. (Muster Schema-Pflege fortsetzen); Instabilität eines Frontend-Tests; M1 bis M6 im Story-Backlog.
## Welle 10 (US-2.18): erste Story mit Sandbox, und was sie nicht findet

- **Ein Auftrag** (Backend, Frontend, Sandbox-Erweiterung, Rauchtest-Abschnitt) lief rund 15 Minuten und wurde vom Auftraggeber abgebrochen (Fehlermeldung `Cannot find module 'C:\Daten\Ablage\scripts\smoke\smoke.mjs'`: `node --check` mit relativem Pfad aus dem falschen Verzeichnis; harmlos, der Befehl war ein Pfadfehler). Die Arbeit war vollständig: Ergebnis vom Orchestrator geprüft (Frontend 354, Backend 234, `CategoryRepositoryIT` 3/3).
- **Zurückgelassene Reste:** Sandbox-Server (Port 5174), ein Headless-Chrome-Baum und **zwei Probe-Stacks** (`checkitprobe`, `checkitprobe217`) aus früheren, abgebrochenen Gegenprobe-Aufträgen; `checkitprobe217` belegte Port 18081 und ließ meinen Stack-Aufbau scheitern (der erste Rauchtest-Lauf war deshalb wertlos: 2 von 61). Beendet bzw. entfernt (nur Container mit Präfix `checkit`, der fremde Container `aitest-db-1` unberührt). Lehre: Nach jedem Abbruch Prozesse, Ports und Container prüfen; Aufträge mit Probe-Stacks müssen diese in `finally` entfernen.
- **Rauchtest fand einen echten Mangel**, den weder Komponententests noch die Sandbox sahen: nach dem Umbenennen zeigte die Liste „Neu angelegt“ statt „Umbenannt“ (Marker-Art wurde bei jedem Rendern aus dem Router-State abgeleitet, der State wird aber direkt gelöscht). Behoben (einmal beim Öffnen merken), Regressionstest `CategoriesPage.test › markiert umbenannte Kategorie …` (Gegenprobe: ohne Korrektur rot). Der zweite rote Schritt war Folge im Skript (Namensvergleich mit alter Schreibweise).
- **Einordnung der Sandbox:** Sie hat diesen Mangel nicht gefunden, weil er in der dünnen Verdrahtung (Router-State) lag, die die Sandbox per `deps` bewusst umgeht. Die Zusage „Entwicklung ohne Rauchtest“ gilt also für die Komponente, nicht für die Verdrahtung. Ob die Sandbox sonst Zeit gespart hat, ist nicht gemessen.
- **Laufzahlen:** Rauchtest 3 Läufe (1 wertlos wegen belegtem Port, 1 mit Mangel, 1 grün).
## Welle 11 (US-2.19): Musterwiederholung ohne Abbruch

- **Ein Entwicklerauftrag** (Backend, Frontend, Sandbox, Rauchtest-Abschnitt) lief durch: 17:27 min. Danach Orchestrator: IT-Korrektur (Einheit-CHECK über leere Einheit statt `ALTER TABLE` im Test), Backend-Suite (239 Tests), Frontend (359), Rauchtest 68/68 gegen frischen Stack; kein Rest an Prozessen oder Containern.
- **Laufgrenzen:** Maven 5 statt 4, Rauchtest 3 statt 1 überschritten. Ursachen laut Entwickler: Compile-Fehler im ersten gezielten Lauf, rote IT (SQLSTATE `22001` statt `23514`: `varchar(20)` lehnt 21 Zeichen vor dem CHECK ab), zu strikte Textassertion im Rauchtest. Ein Dauerthema: Rauchtest-Abschnitte werden vom Entwickler mehrfach gefahren statt am laufenden Stack weitergemacht.
- **Lehre aus US-2.18 wirkte:** Der Auftrag verlangte einen Verdrahtungstest mit Router-State (Marker bleibt nach dem Löschen); er existiert (`CheckElementTypes.test › keeps new marker label …`), und der Rauchtest fand diesmal keinen Anwendungsmangel.
- **Gesamtdauer US-2.19:** 21:57 bis 22:21 (24 Minuten bis zum grünen Gesamtlauf).
- **Offen:** US-2.20 ff.; Ähnlichkeit der Seiten (Extraktion vor US-2.21 prüfen).
## Welle 12 (US-2.20): Unterbrechung durch das Nutzungslimit

- **Hinweis zur Zählung:** Die Nummern „Welle 5 bis 12“ in diesem Protokoll sind Arbeitsblöcke des Orchestrators, nicht die 14 Planwellen aus `story-schnitt.md`. Nach der Planung sind W1 bis W8 erledigt (19 von 30 Stories); offen W9 (2.20 erledigt, 2.21, 2.23) bis W14.
- Der Entwicklerauftrag wurde nach ca. 10 Minuten vom Nutzungslimit des Anbieters beendet, hatte aber Backend, Frontend, Sandbox-Struktur und Rauchtest-Abschnitt geschrieben (28 geänderte Dateien) und sogar einen Rauchtest-Stack hinterlassen. Der Orchestrator prüfte den Ist-Stand per Lauf (nicht nach Bericht): Frontend 3 rote Tests (ungenutzter Sprachschlüssel `checkElementTypes.versionConflict`, feste Spaltenbreite im Stylesheet gegen die Stylesheet-Regel, ein instabiler Test), IT mit falscher Erwartung (`updated_by`/`version` nach zwei Änderungen), Rauchtest-Skript setzte die Typenliste voraus. Alles behoben.
- **Rauchtest:** 3 Läufe; der erste Fehlschlag (68/70) war ein Skriptfehler (Browser stand auf der Mandantenübersicht), per Browserdaten diagnostiziert, der zweite Gesamtlauf 70/70.
- **Offen:** US-2.21 ff.; instabile Frontend-Tests unter Last (siehe Story-Backlog); Extraktion gemeinsamer Seitenbausteine vor US-2.21 prüfen.
## Änderung (2026-12-07): Manager als ausdrückliche Prüfer

- **Anlass:** Der Auftraggeber meldete „Manager ist auch selber Prüfer“ als Fehler. Rückfrage ergab: kein Programmfehler, sondern eine **geänderte Anforderung**. Bisher hatte ein Manager das Prüfrecht nur über seine Rolle (US-2.15 AC2/AC3, US-2.16 AC2, Design E12, Frage F3 offen); er stand als „Manager“ in der Liste und durfte sich nicht als Prüfer zuordnen (409 `INSPECTOR_VIA_MANAGER`). Jetzt kann ein Manager als für den Mandanten Zuständiger sich selbst und andere Manager ausdrücklich als Prüfer zuordnen und entziehen.
- **Umsetzung:** ein Entwicklerauftrag (6 Minuten, Backend und Frontend; Maven 6 Läufe statt 4, Grenze überschritten, Ursache: drei rote T1-Tests und eine rote IT im ersten Durchgang), danach Orchestrator: Backend 241 Tests, Frontend 366, Rauchtest 71/71 (frischer Stack), PostgreSQL-Vertrags-IT 4/4 (22 s), Kurz-Review ohne kritischen oder hohen Befund. Antwortform der Prüferliste: `{username, role, manager}`; Bibliotheksbeleg: `oopsecurity` blockiert die Selbstvergabe von `ROLE_INSPECTOR` nicht (Obergrenze bleibt wirksam, Vertragstest belegt es gegen den Produktionsadapter).
- **Doku nachgezogen:** `design-zuordnung.md` (E12, POST-Zeile), `design.md` (Fehlercodetabelle), US-2.15 (AC2, AC3, AC8), US-2.16 (AC2), Verläufe.
- **Backlog (Review, niedrig):** totes Frontend-Verhalten für `INSPECTOR_VIA_MANAGER` beim Zuordnen (Text und alter Testfall); nicht atomare Dreifach-Lesung in `InspectorAssignmentService.list` (transiente Anzeige); PostgreSQL-IT ohne zweiten Entzug `manager_a`; PostgreSQL-IT-Laufzeit 22 s (Soll ca. 20 s).
- **Lehre:** Ein als „Fehler“ gemeldetes Verhalten kann eine ältere Anforderung sein; die Rückfrage („Lesart A oder B?“) verhinderte eine falsche Korrektur. Frage F3 (Prüferrecht beim Manager-Werden) ist damit beantwortet: ausdrückliches Recht bleibt erhalten.
## Frontend-Korrekturen und instabile Tests (2026-12-07)

- **Teil A (Review-Backlog „Manager als Prüfer“):** toter Code für `INSPECTOR_VIA_MANAGER` beim Zuordnen und der zugehörige Testfall entfernt, Entzugsmeldung bleibt; Dialoghinweis geschlechtsneutral; `explicitlyAssigned`-Doppellogik in `InspectorsPage` entfernt (die vom Backend gelieferte `role` genügt); `AssignmentPanel` ohne inspector-spezifischen Schlüssel (Prop).
- **Teil B (instabile Tests):** Die Messung (Entwickler, 6 volle Läufe) stützt die Vermutung „Kaltstart gegen 5-Sekunden-Limit“ **nicht**: Die genannten Tests liefen in 212 bis 315 ms. Gefunden wurden (1) Test-Fixtures, die nicht der Backend-Form entsprachen (Kandidaten, die zugleich in der Liste standen: doppelte Texte, rote Assertion) und (2) **sofortige Fokus-Assertions** (`findByRole` findet die Überschrift, bevor der Fokus-Effekt lief): auf `waitFor` umgestellt. `testTimeout`, `asyncUtilTimeout` und Workerzahl blieben unverändert. Verifikation durch den Orchestrator: 3 volle Läufe nacheinander grün (365 Tests, je 25 bis 26 s). Vorher trat der Fehler in ca. 1 von 4 bis 5 Läufen auf; drei grüne Läufe belegen die Behebung nicht statistisch, sie ist plausibel begründet (Timing-Lücke in der Assertion).
- **Lehre:** Nach `render`/`findBy…` ist der Fokus nicht sofort gesetzt: Fokus-Assertions immer mit `waitFor`.
## Welle 13 (US-2.21 Prüfobjekte): erste Kategorie-Auswahl, Befunde beim Gegenlesen

- Ein Hauptauftrag (22:48 min) lieferte Backend, Frontend, Sandbox-Struktur und Rauchtest-Abschnitt; Maven 5 statt 4, npm 7 statt 3 Läufe (Grenzen überschritten, offen berichtet; der Entwickler stoppte und führte den Rauchtest nicht aus). Der Orchestrator führte aus: Rauchtest 74/74 gegen frischen Stack, Backend-Suite 250, Frontend 375, `CategoryRepositoryIT` 5/5.
- **Befunde beim Gegenlesen (beide „Schutz ohne Test“):** (1) `UnitUnderTestHttpSliceTest` hatte nur 2 Tests und 52 Zeilen: Rechte nur für Teile der Routen (kein 403 für Administrator/Prüfer bei GET, kein anonymes POST, kein Vergleich fremd == fehlend, keine Passwortwechsel-Pflicht), obwohl die gleichartige Kategorie-Variante dies abdeckt: nachgebessert (1 min, 4 Tests). (2) Kein Verdrahtungstest mit Router-State (Lehre aus US-2.18): nachgebessert (2 neue Dateien, 4 Tests).
- **Verallgemeinert:** `UserCombobox` zu `FilterCombobox` (UserCombobox bleibt dünne Hülle); die Seiten-Extraktion (Marker/Fokus-Hook, Leave-Guard) wurde nicht gemacht (Backlog).
- **Lehre:** Aufträge müssen die Rechtematrix je Route (GET und POST, 401/403/404, CSRF, Rechte vor Body) ausdrücklich verlangen; ohne diese Zeile fehlte sie zum zweiten Mal bei einer Musterwiederholung.
- **Offen:** US-2.22 (AC6 Kategorie unveränderlich), 2.23 ff.; Extraktion gemeinsamer Seitenbausteine vor 2.23 abwägen.
## Wiederaufnahme (Stand 2026-12-07 23:50, Ende der Session; Hinweis für die nächste Session)

- **Stand:** Alles committet, Letzter Story-Commit `216e611` (US-2.21), nichts uncommittet, kein Dauerprozess, kein Container, Ports frei. **20 von 29 aktiven E2-Stories fertig** (US-2.8 entfallen; frühere Angabe „21 von 30“ war ein Zählfehler). Offen: **US-2.22** (Prüfobjekt umbenennen, belegt zugleich AC6 von 2.21: Kategorie nicht änderbar), **2.23** (Prüfmerkmaltyp einer Kategorie zuordnen, Gewichtung 1 bis 10; groß, neue Tabelle `V9`, Muster Zuordnung), **2.24** (Prüfmerkmale mit optionalem Maximalwert, `V10`; groß), **2.25 bis 2.28** (Löschen mit Abhängigkeiten; erster Beleg S-LOESCHEN-REFERENZ), **2.29** (Mandant löschen, Klärung K11 Wettlauf vorher durch den Architekten: Entwurf in `design-zuordnung.md` Abschnitt 10), **2.30** (Rauchtest-Abschnitt und Demo E2). Planwellen W9 (Rest) bis W14; die Nummern „Welle 5 bis 13“ in diesem Protokoll sind Arbeitsblöcke, keine Planwellen.
- **Vorgehen je Story (bewährt):** Prüftabelle der Story auf Ebenen T1 bis T4 umstellen (`docs/stories/_vorlage.md`), dann EIN Entwicklerauftrag für Backend und Frontend (`backend-developer`, nacheinander) mit HARTEN Laufgrenzen (Maven höchstens 4: gezielt ohne `server`, gezielt mit `server`, `CategoryRepositoryIT`, final Unit-Suite; npm höchstens 3; Rauchtest einmal), danach Orchestrator: Backend-Suite, Frontend (typecheck, test, build), Rauchtest gegen frischen Stack im Hintergrund mit Zwischenmeldung, Gegenlesen der Slice-Tests, Story schließen, committen. Review nur bei neuer Rechte-/Sicherheitsfläche, Migrationen mit neuer SQL-Art oder erstem Muster.
- **Pflichtzeilen in jedem Auftrag (aus den Lehren):** Rechtematrix je Route (GET und POST: 401, 403 Administrator/nur Prüfer, fremd == fehlend, Passwortwechsel-Pflicht, CSRF fehlt/falsch, Rechte vor Body); Verdrahtungstest mit Router-State (Marker bleibt nach dem Löschen des States); Fokus-Assertions mit `waitFor`; Rauchtest-Abschnitte beginnen mit direkter Navigation zur benötigten Seite, Wartebedingungen auf Element und boolesch; vor Lauf (1) Compile-Fehler durch Lesen ausschließen; nur absolute Pfade in Befehlen; Gegenproben nur in einer Kopie; Prozesse, Ports und `checkitprobe*`-Container am Ende prüfen.
- **Nach jedem Abbruch oder Nutzungslimit:** Ist-Stand per Lauf prüfen (nicht nach Bericht), verbliebene Prozesse (node, Headless-Chrome mit Debug-Port 9222), Probe-Container (`checkitprobe*`) und belegte Ports (5174, 9222, 18080, 18081) beseitigen. Ein frischer Rauchtest braucht `docker compose down -v` (Admin-Passwort bleibt im Volume).
- **Offene Auftraggeberfragen:** F1 (Datenschutz: Manager sehen alle Anmeldenamen), F2 (weitere Administratoren als Prüfer). Backlog: Extraktion gemeinsamer Seitenbausteine (Kategorien, Prüfmerkmaltypen, Prüfobjekte) vor 2.23 abwägen; Sandbox-Nutzen ungemessen; M1/M2/M5 aus dem Review US-2.17 im Story-Backlog.
- **Projektstand außerhalb von E2:** Teststrategie und Regeln stehen in `AGENTS.md` (Abschnitte „Teststrategie und Tore“, Entwicklerregeln (a) bis (d), Tag `server`); Analyse in `docs/workflow/R2-tempo-und-teststrategie/analyse.md`. Zum Etappenende E2: Reflexion `AGENTS.md` (Skill `session-reflection-agents-md`) und Prozess-Retrospektive (Skill `process-retrospective`).

## Welle 14 (US-2.22 Prüfobjekt umbenennen): Musterwiederholung, Laufgrenzen erneut überschritten
- Ein Entwicklerauftrag (Backend, Frontend, Sandbox, Rauchtest-Abschnitt), Beginn 23:52, Ende ca. 00:14 (rund 22 Minuten). **Laufzahlen:** Maven 7 (Grenze 4; darunter ein irrtümlicher Vollaufruf ohne Ausschluss der Integrationstests, nach 120 s abgebrochen), npm 18 (Grenze 3), Rauchtest 0, Gegenproben 0. Die Grenzen im Auftragstext wirkten diesmal nicht (zum Vergleich US-2.16: npm 2); Ursache vom Entwickler nur als „Fehlerdiagnose“ genannt. Folgemassnahme: Abbruchpflicht im Auftrag („nach dem dritten Lauf stoppen und berichten“).
- Orchestrator-Prüfung per Lauf (nicht nach Bericht): Backend 254 Tests (91 s), Frontend 382 (37 s), Typecheck und Build grün, Rauchtest 76/76 im ersten Lauf gegen frischen Stack (50 s). Gegenlesen: Rechtematrix und CSRF der Einzelroute im `UnitUnderTestHttpSliceTest` vorhanden, kein Befund „Schutz ohne Test“ (Lehre aus US-2.21 wirkte).
- AC6 von US-2.21 (Kategorie unveränderlich) belegt: PUT mit Feld `category` ergibt 422, Kategorie bleibt; Story US-2.21 nachgezogen.
- **Stand:** 21 von 29 aktiven E2-Stories fertig. Offen: US-2.23 bis 2.30.

## Welle 15 (US-2.23 Typzuordnung): erste große Story seit E2-Mitte, Architekt vorgeschaltet
- **Architekt zuerst (K8):** Die Story setzte eine „Detailansicht der Kategorie aus US-2.17“ voraus, die es nicht gab. Der Architekt entschied eine schlanke Detailseite, die Fehlercodes und das Lesen der Gewichtung als JSON-Knoten (sonst wird `2.5` still zu `2` gekürzt; im Code geprüft: `JsonSupport` setzt `ACCEPT_FLOAT_AS_INT` nicht). Story danach auf Vorlage und Ebenen umgestellt (10 eigene AC). Entscheidung vor dem Bau statt Nacharbeit.
- **Aufträge:** Architekt, Backend 1 (Persistenz), Backend 2 (Dienst, HTTP), danach Review (lesend) und Frontend parallel, Frontend-Fortsetzung und Backend-Nachbesserung parallel. Der Frontend-Erstauftrag stoppte an der Laufgrenze mit Typfehler und zwei roten Tests und ohne Rauchtest; die Fortsetzung (mit Kontext) behob beides und führte den Rauchtest aus.
- **Befund der IT (Orchestrator-Lauf):** Backend 1 hatte die ITs gar nicht ausgeführt: Der von mir vorgegebene Befehl trennte Klassen mit `+` (Surefire erwartet Komma), zwei der drei Läufe waren wirkungslos. Eigener Fehler im Auftragstext; seitdem mit Komma. Der erste echte IT-Lauf zeigte: `ON DELETE RESTRICT` liefert beim DELETE SQLSTATE `23001`, nicht `23503` (Design und `design.md` irrten); für die Löschstories 2.25 bis 2.29 festgehalten.
- **Review (Backend):** 0 kritisch, 1 hoch (Schutz ohne Test: Mandantenfilter im UPDATE nicht unabhängig von der Version belegt), behoben; die Gegenprobe (Filter in Kopie entfernt) wurde rot. 2 niedrige Befunde im Story-Backlog (N1, N3), ein toter Code (N2) als Handgriff entfernt.
- **Laufzahlen gegen Grenzen:** B1 Maven 3 (2 wirkungslos), B2 Maven 3 und 2 Server-Testläufe, Backend-Nachbesserung 3, Frontend npm 3 + 2, Rauchtest 3 statt 2 (zwei Skriptfehler, beide vom Entwickler diagnostiziert und behoben). Die Abbruchpflicht („nach dem dritten Lauf stoppen und berichten“) wirkte: Alle Aufträge hielten an und berichteten ehrlich offene Punkte, statt weiterzulaufen. Die Rauchtest-Grenze (2) wurde einmal überschritten.
- **Orchestrator-Prüfung (Ist-Stand per Lauf):** Backend 270 Tests (mit Server-Tests, 121 s inklusive IT), `CategoryTypeRepositoryIT` 3/3, Frontend 397 Tests, Typecheck und Build grün, Rauchtest 81/81 gegen frischen Stack (53 s). Keine Reste (Container, Prozesse, Temp-Kopie).
- **Stand:** 22 von 29 aktiven E2-Stories fertig. Offen: US-2.24 (Prüfmerkmale, V10, groß), 2.25 bis 2.28 (Löschen; `23001` beachten), 2.29, 2.30.

## Welle 16 (US-2.24 Prüfmerkmale): Muster 2.23 übertragen, Rauchtest-Diagnose als Hauptaufwand
- **Ablauf:** Architekt (wieder Lücke „Detailansicht“, diesmal des Prüfobjekts; Design nach dem Muster 2.23), Backend 1 und 2 (je 3 Maven-Läufe, Abbruchpflicht eingehalten), Review (lesend) und Frontend parallel, Frontend-Fortsetzung 1 und 2, Backend-Handgriff für den Review-Befund. Die Vorgaben aus 2.23 (Komma statt `+`, Mandantenfilter mit aktueller Version belegen, `23001`) trugen: B1 lieferte die IT in einem Zug, der Review fand keine kritischen oder hohen Befunde.
- **Review (Backend):** 0 kritisch, 0 hoch, 1 mittel („Schutz ohne Test“: Mandantenfilter von Lese-SQL und INSERT im IT unbelegt), behoben mit Gegenprobe (rot); niedrige Befunde im Story-Backlog (u. a. fehlendes `version` im PUT wird zu 0, in beiden Zuordnungs-Controllern).
- **Rauchtest-Diagnose (Orchestrator, drei Läufe, jeweils vor jeder Nachbesserung):** Der Frontend-Entwickler meldete wiederholt „echter Anwendungsmangel“ ohne Belege und stoppte an den Grenzen. Die Browserdaten ergaben: (1) Link-Navigation: **Skriptfehler** (Klick auf die Mitte der Box eines auf zwei Zeilen umbrechenden Links trifft das umgebende `TD`; per `elementFromPoint` belegt, Hilfsfunktion `clickFirstLine`); (2) fehlendes Auswahlfeld: **Skriptfehler** (Wettlauf: Auswertung vor geladener Liste); (3) Fokus nach dem Anlegen: **echter Anwendungsmangel** (Spezifikationskonflikt: Formular verschwindet nach dem letzten Typ, AC2 verlangte Fokus darin; entschieden: Fokus auf den neuen Eintrag, in AC2 aufgenommen, Komponententests ergänzt); (4) Fokus nach Maximalwertfehler: **Skriptfehler** (kein Typ gewählt, Fokus ging nach AC3 korrekt auf das Typfeld). Der Dritte Login-401 des Entwicklers war ein nicht frischer Stack.
- **Lehre:** Ein Entwicklerbericht „echter Mangel“ ersetzt nicht die Diagnose am Browserzustand; die Zuordnung (Mangel/Skriptfehler) gehört in den Bericht mit Beleg, sonst diagnostiziert der Orchestrator ohnehin. Rauchtest-Ausgabe für die Diagnose in eine Datei schreiben und per UTF-8 lesen (die Konsole verfälscht Umlaute und kürzt die Fehlerzeilen).
- **Orchestrator-Prüfung (Ist-Stand per Lauf):** Backend 284 Tests, `CheckElementRepositoryIT` 3/3 und `FlywayMigrationsIT` 1/1, Frontend 413 Tests, Typecheck und Build grün, Rauchtest 87/87 gegen frischen Stack. Keine Reste (Container, Prozesse, Temp-Kopien).
- **Stand:** 23 von 29 aktiven E2-Stories fertig. Offen: US-2.25 bis 2.28 (Löschen; erste Beleg S-LOESCHEN-REFERENZ; `23001` und `23503` behandeln), 2.29 (Klärung K11 vorher), 2.30.

## Welle 17 (US-2.25 Zuordnung entfernen): erstes Löschmuster mit Blockade
- **Ablauf:** Architekt (generische `ReferenceConflictException`, Variante A: nur `DELETE` versuchen, Namen erst bei Blockade nachladen; Kennung `S-LOESCHEN-DIALOG` schon mit 2.25), Backend in einem Auftrag (3 Läufe, abgebrochen mit 3 Roten), Orchestrator-Diagnose, Review (lesend) und Frontend parallel, Backend-Handgriff und Frontend-Fortsetzung parallel, Orchestrator-Korrektur am Rauchtest-Skript.
- **Backend-Rote (Orchestrator-Diagnose):** Zwei Sortiererwartungen waren falsch (deutsche Ordnung: `Ähre, Apfel, Ärger`; der Code war richtig), ein einmaliger Verbindungsabbruch bei falschem CSRF-Token trat nicht wieder auf (vermutlich Bestandsrisiko: Server schließt bei ungelesenem Body nach 403). Erkenntnis: In PowerShell muss `"-Dtest=A,B"` in Anführungszeichen stehen, sonst Parserfehler; der Entwickler hatte es schon so gelöst, mein Auftragsmuster nicht.
- **Review (Backend):** 0 kritisch, 0 hoch, 1 mittel („Schutz ohne Test“: AC9-Beleg im Slice-Test leer, weil bei verweigerten Rollen keine blockierte Zuordnung existierte), behoben mit Gegenprobe (Rechteprüfung hinter den Dienst verlegt, Test rot).
- **Rauchtest-Diagnose (Orchestrator):** Der Frontend-Entwickler meldete nach zwei Fortsetzungen „echter Mangel: Fokus nach Blockade nicht auf Hauptaktion“ und konnte es nicht belegen. Der Skriptcode prüfte den Fokus auf `button[aria-label="Zuordnung von ‚X‘ entfernen"]`, das ist der **Auslöser in der Zeile hinter dem modalen Dialog**; gemeint war die Hauptaktion im Dialog (`dialog[open] button.button--danger`). Skriptfehler, belegt am Code. Zweiter Fund: Die US-2.25-Schritte standen zwischen den US-2.24-Schritten, die US-2.24-Schritte „Maximalwert 0“ und „320 px“ liefen daher auf der falschen Seite; Reihenfolge korrigiert. Ein einzelner roter Lauf („Prüfmerkmal-Löschdialog“, Zeitlimit) blieb ohne gesicherte Daten (ich hatte die Ausgabedatei zu früh gelöscht); gezielte Wartebedingung ergänzt, drei Läufe in Folge grün.
- **Lehre:** Entwicklerberichte „echter Mangel“ ohne Browserbeleg nicht übernehmen (2.24 und 2.25 jeweils so); der Orchestrator muss den Browserzustand selbst sichern, bevor er die Ausgabe verwirft.
- **Orchestrator-Prüfung (Ist-Stand per Lauf):** Backend 293 Tests, ITs 6/6 (`CategoryTypeRepositoryIT`, `CheckElementRepositoryIT`), Frontend 431 Tests, Typecheck und Build grün, Rauchtest 91/91 (drei Läufe in Folge). Keine Reste (Container, Prozesse, Temp-Kopien).
- **Stand:** 24 von 29 aktiven E2-Stories fertig. Offen: US-2.26 (Prüfobjekt löschen mit Kaskade), 2.27, 2.28 (Löschen mit Blockade, Muster steht), 2.29 (Klärung K11; `CLIENT_NOT_EMPTY` mit Anzahlen braucht eigene Form), 2.30.

## Welle 18 (US-2.26 Prüfobjekt löschen): erste Transaktion im Persistenz-Adapter
- **Ablauf:** Architekt (gemeinsames Design für 2.26 bis 2.28: `Transactions` im Adapter, Zeilensperre statt Retry, wiederverwendbare `DeleteEntityAction`), Backend (4 Läufe), Review (lesend) und Frontend parallel, Backend-Nachbesserung. Das Frontend lieferte diesmal im Erstauftrag alles inklusive Rauchtest 95/95 (Lehre „Browserbeleg, Fokus-Assertion auf das richtige Element, Abschnitt hinter bestehende“ im Auftrag genannt); nur eine Sandbox-Assertion blieb rot, vom Orchestrator grün bestätigt.
- **Review (Backend):** 0 kritisch, 1 hoch („Schutz ohne Test“: Bei mehreren Anweisungen in einer Transaktion belegte der Fremdmandanten-Aufruf nur die erste (die gefilterte Sperre); die beiden `DELETE`-Filter waren nie einzeln belegt), behoben durch einzeln aufrufbare Methoden und IT-Prüfung je Anweisung, Gegenprobe (Filter im Kaskaden-`DELETE` entfernt) rot. Niedrige Befunde im Story-Backlog.
- **Orchestrator-Prüfung (Ist-Stand per Lauf):** Backend 301 Tests, ITs 14/14, Frontend 443 Tests, Typecheck und Build grün, Rauchtest 95/95 gegen frischen Stack. Keine Reste.
- **Stand:** 25 von 29 aktiven E2-Stories fertig. Offen: US-2.27 (Kategorie löschen), 2.28 (Typ löschen), 2.29, 2.30.

## Welle 19 (US-2.27 Kategorie löschen): Wiederverwendung statt Neubau
- **Ablauf:** Zwei Aufträge (Backend, Frontend), kein Review. Die Lehren aus US-2.26 (jede Anweisung der Kaskade einzeln aufrufbar und einzeln gegengeprobt; Rechte-Beleg im Slice-Test nur mit vorhandenem, blockiertem Objekt) standen im Auftrag und wurden umgesetzt (gegengelesen: `lockCategory`, `deleteAssignments`, `deleteCategory` je mit fremdem Mandanten und aktueller Id; `calls()` leer bei Verweigerung mit blockierter Kategorie). `ReferenceConflicts.deleteOrConflict` ersetzt die Schleife aus 2.25; `DeleteEntityAction` wurde ohne Änderung wiederverwendet.
- **Laufzahlen:** Backend Maven 4 (Grenze 4); Frontend npm 10 statt 3 (neunte gezielte Läufe nach dem Schreiben, offen berichtet); Rauchtest 2 (ein Skript-Assertion-Fehler: Pluralform).
- **Orchestrator-Prüfung (Ist-Stand per Lauf):** Backend 315 Tests, ITs 15/15, Frontend 449 Tests, Typecheck und Build grün, Rauchtest 101/101 gegen frischen Stack. Keine Reste.
- **Stand:** 26 von 29 aktiven E2-Stories fertig. Offen: US-2.28 (Typ löschen), 2.29 (Klärung K11), 2.30.

## Welle 20 (US-2.28 Prüfmerkmaltyp löschen) und Zwischenbilanz 2.26 bis 2.28
- **Ablauf 2.28:** zwei Aufträge (Backend, Frontend), kein Review. Backend meldete 3 Rote und eine Gegenprobe, die aus dem falschen Grund rot wurde (`IllegalStateException` wegen nicht angepasster Parameterbindung, nicht wegen des fehlenden Filters). Diagnose durch den Orchestrator: die drei Roten waren Testfehler (Rekorder zählte den eigenen Hilfsaufruf und Setup-Aufrufe mit; anonymer Client ohne `session()` ergab 403 statt 401); die Gegenprobe wurde vom Orchestrator korrekt wiederholt (Filter und Bindung zusammen entfernt: `NotFoundException` erwartet, `ReferenceRestrictedException` erhalten = rot aus dem richtigen Grund). Das Frontend hielt zum ersten Mal die Grenze „jeder npm-Aufruf zählt“ ein (3 Aufrufe, Rauchtest 106/106 im ersten Lauf).
- **Zwischenbilanz 2.26 bis 2.28 (drei Stories in 3 Stunden, 08:49 bis 11:06):** Das gemeinsame Design (`design-loeschen-kaskade.md`) mit einmal entwickelter Komponente `DeleteEntityAction` und `Transactions` machte 2.27 und 2.28 zu Musterwiederholungen. Der Review bei 2.26 fand den einzigen hohen Befund der drei Stories (Kaskade: Fremdmandanten-Aufruf belegte nur die erste Anweisung); die Lehre wurde im Auftrag von 2.27 und 2.28 übernommen und dort nicht mehr gefunden. Frontend-Entwickler hielten Laufgrenzen nur nach Verschärfung des Auftragstexts („jeder Aufruf zählt“) ein (2.27: 10 npm-Läufe, 2.28: 3).
- **Lehren für `AGENTS.md`/Retrospektive E2:** (1) Gegenproben müssen die erwartete Assertion treffen, nicht irgendeine Ausnahme (Meldung prüfen); (2) bei Kaskaden jede Anweisung einzeln aufrufbar und einzeln gegengeprobt; (3) Rechte-Belege im Slice-Test brauchen ein vorhandenes, blockiertes Objekt; (4) Rauchtest-Abschnitte hinter bestehende einsortieren; (5) Rauchtest-Ausgabe in UTF-8-Datei sichern und erst bei Grün löschen; (6) PowerShell: `"-Dtest=A,B"` in Anführungszeichen; (7) Entwicklerbericht „echter Mangel“ ohne Browserbeleg nicht übernehmen.
- **Orchestrator-Prüfung (Ist-Stand per Lauf):** Backend 318 Tests, `CategoryRepositoryIT` 7/7, Frontend 454 Tests, Typecheck und Build grün, Rauchtest 106/106 gegen frischen Stack. Keine Reste.
- **Stand:** 27 von 29 aktiven E2-Stories fertig. Offen: US-2.29 (Mandant löschen, vorher Klärung K11; `CLIENT_NOT_EMPTY` mit Anzahlen braucht eigene Antwortform) und US-2.30 (Rauchtest-Abschnitt und Demo E2). Danach Etappenende: Reflexion `AGENTS.md` und Prozess-Retrospektive.

## Welle 21 (US-2.29 Mandant löschen): K11, Sicherheitsadapter, Teilausfall
- **Ablauf:** Architekt (K11, Bibliotheksbefunde am Quelltext belegt: `unregisterSecuredObject` ist nicht idempotent, löscht alle Zuordnungen am Objekt; neues Design `design-mandant-loeschen.md` ersetzt `design-zuordnung.md` §10), Backend B1 (Persistenz, Adapter, Verträge) mit Fortsetzung zur Absicherung der zweiten Gegenprobe, B2 (Dienst, HTTP, Fehlerform), Review (lesend) und Frontend F1 parallel, Backend-Handgriff (N1), Frontend F2 (Rauchtest), Orchestrator-Korrektur am Skript.
- **Gegenproben (Lehre bestätigt):** Gegenprobe 2 von B1 wurde zunächst nicht rot (Vertragstest prüfte die Leserolle erst nach `ensureUnregistered`, das Aufheben verdeckte den fehlenden Ausschluss): im selben Paket behoben, Wiederholung rot an der erwarteten Assertion. Beim Handgriff N1 wurde die Gegenprobe „`rollback()` entfernt“ nicht rot, weil der Verbindungspool nicht committete Verbindungen ohnehin zurückrollt; die treffende Gegenprobe (`setAutoCommit(false)` entfernt, vom Orchestrator) wurde rot an der Assertion „Schema existiert weiter“.
- **Review (Backend):** 0 kritisch, 0 hoch, 2 mittel (M1 Wettlauf zweier Administratoren zwischen Schritt 2 und 3, bewusst akzeptiert und im Backlog; M2 Vererbung der Vertragsklasse auf das PostgreSQL-IT), 1 niedrig als „Schutz ohne Test“ behoben.
- **Rauchtest-Diagnose (Orchestrator):** der letzte rote Schritt war ein Skriptfehler (`querySelector` lieferte den ersten Treffer `a[href="/clients"]`, den Navigationslink statt des Rückwegs), am Code und an einem früheren Schritt belegt (derselbe Link wird dort mit `.some(...)` erfolgreich geprüft), behoben, 111/111.
- **Laufzahlen:** Maven B1 7 (+4 Fortsetzung), B2 4 (finaler Lauf am Werkzeug-Timeout abgebrochen, vom Orchestrator wiederholt), Frontend F1 npm 7 statt 3, Rauchtest F2 3.
- **Orchestrator-Prüfung (Ist-Stand per Lauf):** Backend 334 Tests, ITs 32/32, Frontend 462 Tests, Typecheck und Build grün, Rauchtest 111/111 gegen frischen Stack. Keine Reste von mir.
- **Stand:** 28 von 29 aktiven E2-Stories fertig. Offen: US-2.30.

## Welle 22 (US-2.30 Demo-Reise E2, Rauchtest und README): Skriptstory, 70 statt 30 Minuten

- **Ablauf:** Ein Auftrag an den Frontend-Entwickler (12:29 bis 13:10, 41 min) lieferte Skriptblock, Cleanup und README-Texte, blieb aber mit 120/124 rot und nutzte 5 Skriptläufe statt höchstens 3 (offen berichtet). Der Entwickler ordnete den ersten Fehler richtig als Skriptfehler ein (Prüferzuordnung als Administrator statt als Manager; Beleg: der Schritt rief eine Managerroute als `security_admin` auf). Danach diagnostizierte und behob der Orchestrator in 6 Gesamtläufen weitere Skriptfehler, jeweils eine Stelle hinter der vorherigen: (1) fehlende Wartebedingung nach `navigateDirect` vor „Kategorie löschen“ (Seite zeigt noch „Anmeldung wird geprüft.“), (2) dasselbe vor „Mandant löschen“, (3) der Demo-Block stand vor „US-2.12 Managerzugriff…“, das den angemeldeten Manager erwartet; Block hinter „US-2.12 zurueck als Administrator“ verschoben, (4) Benutzer-Detailseite meldete `h1` im Ladezustand (Wartebedingung auf den Button „Benutzer löschen“), dabei erst an der falschen Stelle (erstes Textvorkommen im `attemptCleanup`, `username is not defined`) eingefügt, dann korrigiert. Lauf 6: **124/124**, kein Bereinigungshinweis.
- **Gegenproben (AC6, beide in einer Kopie, Compose-Projekt `checkitprobe`, danach entfernt):** (a) Dialog schließt bei `CATEGORY_TYPE_IN_USE` (`CategoryTypesSection.tsx`): 122/124, rot an „Zuordnung entfernen: blockiert“ und dem älteren US-2.25-Schritt; (b) Mandantengrenze entfernt (`ClientContextResolver.forMember`): 122/124, rot an „Mandantengrenze“ und dem älteren US-2.14-Schritt. Die im Skript-README vom Entwickler vorgesehenen Dateien (`AssignmentPanel.tsx`, `useManagerClient.ts`) stimmten nicht mit dem Code überein und wurden korrigiert. Der Entwickler hatte die Gegenproben nicht ausgeführt (Auftrag).
- **AC7:** Texte der README-Demo gegen `de.json` abgeglichen und vier Stellen korrigiert (Überschrift „Prüfmerkmale (n)“, Löschaktion auf der Umbenennen-Seite, Wortlaut der Blockademeldung, Schritt 10 mit Adressen; Abschnitt nach den Absatz „Ohne -d“ verschoben, der zur Start-Anleitung gehört). **Der Durchlauf der Anleitung von Hand fehlt** und ist Teil der Abnahme durch den Auftraggeber.
- **Lehren:** (1) Nach `navigateDirect` immer auf das konkrete Element warten, nie nur auf Pfad oder `h1` (Ladezustand zeigt schon `h1`); (2) neuen Block im Rauchtest dort einsortieren, wo der Folgeschritt den Anmeldezustand vorfindet; der Zustand am Ende des Blocks (angemeldete Rolle, Seite) gehört in den Abschnittskommentar; (3) Einfügen per Textsuche (`IndexOf` ersten Vorkommens) trifft bei doppelten Phrasen die falsche Stelle: Zeilennummer prüfen; (4) der Edit-Tool-Text muss aus dem Read-Tool kommen, nicht aus der Konsolenausgabe (PowerShell-Ausgabe zeigt Umlaute als `?`, ein Edit mit diesen Zeichen schrieb U+FFFD in die Datei; per Zeichenprüfung bemerkt und repariert); (5) Der Rauchtest lässt sich nicht ab einem Schritt fortsetzen (Admin-Passwort im Volume); jeder Diagnoselauf kostet 2 Minuten plus Stackaufbau: Wiederaufnahme-Modus ins Backlog der Story; (6) Der Entwickler überschreitet Laufgrenzen weiter, auch bei „höchstens 3“ im Auftrag.
- **Orchestrator-Prüfung (Ist-Stand per Lauf):** Rauchtest 124/124 gegen frischen Stack (122 s), Exit-Code 2 ohne Startpasswort gemessen, Startpasswort in keiner der 12 Ausgabedateien; Backend und Frontend unverändert (nur Skript und Doku), daher keine Suite-Läufe. Keine Reste (Container `checkitprobe*`, Volume, Images, Kopie entfernt; Hauptstack mit `docker compose down` gestoppt, Volume `checkit_db-data` bleibt).
- **Stand:** **29 von 29 aktiven E2-Stories fertig.** Offen: Etappenende (Reflexion `AGENTS.md`, Prozess-Retrospektive E2) und die Abnahme der E2-Demo durch den Auftraggeber.

## Etappenende E2 (2026-12-08)

- **Reflexion `AGENTS.md` (Skill `session-reflection-agents-md`):** Der Absatz „Lehren E2“ mit fünf Punkten (Gegenprobe-Güte, Kaskaden und Rechte-Belege, Entwicklerbericht mit Browserbeleg, Rauchtest-Skript, Edit-Tool und Kodierung) wurde in `AGENTS.md` aufgenommen, jeweils mit Beleg aus den Wellen 17 bis 22. Verworfen: Einzelheiten zu `23001`/`23503` (stehen in `design.md` und im Code), Verschärfung der Abbruchregel (kein Gewinn in US-2.30), Wellenbeschreibungen.
- **Prozess-Retrospektive (Skill `process-retrospective`):** [R3-retrospektive-e2/retrospektive.md](../R3-retrospektive-e2/retrospektive.md) mit 11 gemessenen Befunden, 6 projektspezifischen Ergebnissen (P1 umgesetzt, P2 bis P6 offen) und 6 projektübergreifenden Vorschlägen (X1 bis X6, nicht in `agent-setup` übertragen; nur auf Anweisung des Auftraggebers).
- **Offen für den Auftraggeber:** Abnahme der E2-Demo (README „Demo: Mandanten und Schema (Etappe E2)“, Handdurchlauf), die Fragen F1, F2, Hilfetext Gewichtung und „Prüfobjekt verschieben“, Entscheidung zur Übertragung X1 bis X6 ins Setup, danach Detailplanung E3.

## Wiederaufnahme (Stand 2026-12-08, Ende der Session auf Wunsch des Auftraggebers: Kontextwechsel; Historie, aktueller Stand siehe Welle 22)

- **Stand:** Alles committet bis US-2.29 (siehe `git log`), nichts uncommittet, kein Container (ausser dem fremden `aitest-db-1`), kein Dauerprozess. **28 von 29 aktiven E2-Stories fertig.** Offen: **US-2.30** (Rauchtest-Abschnitte zur Demo-Reise zusammenführen, Lücken schließen, README-Demo-Anleitung, Gegenproben (a) Dialog schließt bei Blockade, (b) Mandantengrenze entfernt), danach **Etappenende**: Reflexion `AGENTS.md` (Skill `session-reflection-agents-md`) und Prozess-Retrospektive (Skill `process-retrospective`), Ergebnis hier vermerken.
- **Bewährtes Vorgehen je Story:** Architekt-Entwurf (kurz, nur Doku) → Story auf `docs/stories/_vorlage.md` und Ebenen-Spalte umstellen → Backend-Auftrag (höchstens 3 bis 5 Maven-Läufe, Abbruchpflicht) → Review (lesend) NUR bei neuem Recht, Migration, Sicherheitsadapter, Transaktion → Frontend-Auftrag (Sandbox zuerst; jeder npm-Aufruf zählt, höchstens 3) → Rauchtest-Abschnitt vom Entwickler selbst ausführen (frischer Stack je Lauf) → Orchestrator prüft per eigenem Lauf (Backend-Suite inkl. betroffener ITs, Frontend typecheck/test/build, Rauchtest frischer Stack) → Story schliessen (Testnamen mit dem Code abgleichen, Ergebnisse, Messung, Backlog), INDEX, dieses Protokoll, genau ein Commit.
- **Lehren aus 2.22 bis 2.29 (für `AGENTS.md` beim Etappenende):** (1) Gegenproben müssen die ERWARTETE Assertion treffen (Meldung prüfen), nicht irgendeine Ausnahme, und den Schutzmechanismus treffen, nicht eine redundante Absicherung (Pool-Rollback; Parameterbindung); (2) Bei Kaskaden mit mehreren Anweisungen jede Anweisung einzeln aufrufbar und einzeln gegengeprobt (der Fremdmandanten-Aufruf belegt sonst nur die erste); (3) Rechte-Belege im Slice-Test brauchen ein vorhandenes, blockiertes/löschbares Objekt, sonst sind sie leer; (4) Entwicklerbericht „echter Mangel“ ohne Browserbeleg nicht übernehmen: die Fehlzuordnung Skriptfehler/Mangel passierte in 2.24, 2.25 und 2.29; Orchestrator sichert den Browserzustand selbst (Ausgabe in UTF-8-Datei, erst bei Grün löschen); (5) Rauchtest-Abschnitte HINTER bestehende einsortieren, nie dazwischen; Fokus-Assertion auf das tatsächlich fokussierte Element (Dialog-Hauptaktion, nicht den Auslöser dahinter); Klicks auf umbrechende Links mit `clickFirstLine`; `querySelector` liefert nur den ersten Treffer; (6) PowerShell: `"-Dtest=A,B"` in Anführungszeichen, Klassen mit Komma (nie `+`); (7) Laufgrenzen halten Frontend-Entwickler nur ein, wenn der Auftrag ausdrücklich „jeder Aufruf von `npm test`, `typecheck`, `build` zählt“ sagt; (8) Architekten-Entwurf vor Stories, die Annahmen über nicht vorhandene Seiten/Bibliotheksverhalten machen, fand 2.23/2.24/2.29-Lücken vor dem Bau (fehlende Detailseiten; `unregister` nicht idempotent); (9) PostgreSQL meldet `RESTRICT` beim DELETE als `23001` (nicht `23503`); (10) Spezifikationskonflikt AC1/AC2 (Formular verschwindet nach letztem Typ) wurde erst im Browser sichtbar.
- **Offene Auftraggeberfragen:** F1 (Datenschutz: Manager sehen alle Anmeldenamen), F2 (weitere Administratoren als Prüfer), Frage zum Hilfetext der Gewichtung, Frage nach „Prüfobjekt verschieben“. Backlog: Extraktion gemeinsamer Seitenbausteine; M1/M2 aus US-2.29; nicht geprüft, ob US-2.23 dieselbe Fokuslücke wie 2.24 hat (Zuordnungsformular bei „alle Typen zugeordnet“).
- **Zu Beginn der nächsten Session:** `git status` und `git log --oneline -5` prüfen (erwartet: sauber, letzter Commit „US-2.29: …“), Docker: nur `aitest-db-1` darf laufen; Temp-Ordner `C:\Users\arnel\AppData\Local\Temp\opencode` enthält alte Profil-/Referenzordner aus früheren Sitzungen (nicht anfassen, ausser `cp-*`-Kopien einer eigenen Gegenprobe).