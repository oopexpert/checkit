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
| 5 | US-2.12 Manager zuordnen | Done (Commit siehe `git log`, Beginn 23:27) | siehe `git log` |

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