# Z1: Zugehoerige je Mandant (Rolle "Zugehoeriger") - Orchestrierungszusammenfassung

Stand: 2026-12-19 14:21. Status: **Planung** (Spike und Stories offen).

## Auftrag

Auftraggeber, 2026-12-19: Benutzer sollen je Mandant verwaltet werden. Ein Manager soll nur noch Benutzer sehen, die zu seinen Mandanten gehoeren (statt aller Benutzer des Systems). Dafuer kommt eine neue Mandantenrolle "Zugehoeriger" (intern `ClientAssociate`). "Bitte alles planen, umsetzen und am Ende auch deployen." (ausdrueckliche Anweisung zu Push, Release und Deployment fuer dieses Vorhaben)

## Entscheidungen des Auftraggebers (2026-12-19)

| Nr. | Thema | Entscheidung |
|---|---|---|
| Z1 | Wer ordnet Benutzer einem Mandanten zu? | **Nur der Administrator** (Variante A). Der Manager ordnet keine Benutzer zu. |
| Z2 | Name der Rolle | **Zugehoeriger / `ClientAssociate`** (nicht "Member": im Code schon "Manager oder Pruefer"; nicht "User": Bibliotheksbenutzer). Vorschlag des Orchestrators, vom Auftraggeber mit "Bitte A" und Folgefragen akzeptiert. |
| Z3 | Rolle hat ein Recht | Die Rolle ist **nicht rechtelos**: Sie enthaelt das Recht `CHECKIT_CLIENT_VIEW` (Mandant sehen: "Meine Mandanten", Kontext oeffnen, sonst nichts). Benutzer kann sich anmelden und sieht "Meine Mandanten". |
| Z4 | Pruefer | Nur der **Manager** weist die Pruefer-Rolle zu, nur an Zugehoerige seines Mandanten. **Keine Rollenkomposition** Pruefer enthaelt Zugehoeriger: Zugehoerigkeit ist eine explizite Zuweisung. Wird sie entzogen, ist der Benutzer auch kein Pruefer mehr (Logik in der Anwendung, Kaskade). |
| Z5 | Bestehende Pruefer | Erhalten die Rolle "Zugehoeriger" **explizit** (idempotente Bestandsmigration beim Start). |
| Z6 | Manager | Manager eines Mandanten ist **immer** zugehoerig: Rolle Manager enthaelt Rolle Zugehoeriger (Komposition, zusaetzlich zu Manager enthaelt Pruefer). Keine Migration der Manager. |
| Z7 | User Directory Reader | Entfaellt: die Wurzelrolle wird nicht mehr vergeben, bestehende Vergaben werden zurueckgebaut. Die Rolle ist nur aus dem Grund entstanden, dass der Manager auf der Wurzel nicht lesen darf; Zugehoerige wirken nur auf Mandanten. Ueberholt Klaerung K13 (2026-12-06, US-2.8). |
| Z8 | Auslieferung | Am Ende Push, Release und Deployment (ausdrueckliche Anweisung). |

### Annahmen des Orchestrators (korrigierbar)

- A1: Ein Manager kann nicht zusaetzlich explizit Zugehoeriger werden (Fachfehler, weil doppelt).
- A2: Entzug der Managerrolle entzieht dem Benutzer den Mandanten vollstaendig (keine verbleibende Zugehoerigkeit); wer weiter dazugehoeren soll, wird danach vom Administrator als Zugehoeriger eingetragen.
- A3: Der Manager ist kein Kandidat fuer die Pruefer-Vergabe.
- A4: Die Zugehoerigenliste zeigt nur explizite Zugehoerige; Manager erscheinen in der Managerliste.
- A5: Lesepfad fail-closed: Pruefer-Zugriff verlangt INSPECT **und** VIEW.

### Entscheidungen des Orchestrators nach Spike, Stories und Design (2026-12-19 14:58)

| Nr. | Thema | Entscheidung |
|---|---|---|
| O1 | Bootstrap-Zeitpunkt | Rechte, Rollen und Berechtigungen anlegen braucht eine Administratorsitzung (kein Systemkontext beim Start, `spike-rollenvergabe.md` 4.1). Migration und Reader-Rueckbau laufen deshalb im Bootstrap der Administratorsitzung; Ausloeser zusaetzlich Login und Passwortwechsel des Administrators. Bis dahin gilt ein **Uebergangsmodus** (Verhalten der Vorversion, niemand ausgesperrt). Folge fuer den Betrieb: nach dem Deployment einmal als Administrator anmelden. |
| O2 | D1 bis D5 des Designs | bestaetigt: Einzelinstanz; nur `security_admin` technisches Konto; `ClientExistencePort.allIds()` erlaubt; Datenbankabzug vor Deployment. |
| O3 | Befoerderung zum Manager (Widerspruch Design D3 / Story Z1.6 AC1, P4) | **Story-Fassung gilt (P4):** die ausdrueckliche Zugehoerigkeit bleibt unsichtbar bestehen, wird mit dem vollstaendigen Manager-Entzug entfernt. Der Design-Schritt "nach assignManager Zugehoerigkeit entziehen" entfaellt (kein Teilausfall). |
| O4 | Zuschnitt | 7 Stories Z1.1 bis Z1.7 (`story-schnitt.md`); Backend nacheinander; Release erst gemeinsam nach Z1.7; Staffelung: Reader/`reconcile*` bleiben bis Z1.6 unveraendert, `CURRENT_REFERENCES` waehrend der Zwischenstaende 8 Eintraege. |
| O5 | Kritischer Fund des Architekten | `ClientContextResolver.forMember` behandelt jede Rolle ausser Manager als Pruefer; ein Zugehoeriger haette Pruefungen anlegen koennen. Loesung `forInspector` in Z1.1 (bestaetigt am Code). |

## Phasen und Stand

| Phase | Stand |
|---|---|
| Strategie | uebersprungen (Erweiterung des Rollenmodells; Entscheidungen oben) |
| Spike gegen `security:1.1.0` | erledigt 14:21 bis 14:43 (`spike.md`), nur InMemory belegt, PostgreSQL ueber T3 |
| Stories (Product Owner) | erledigt 14:44 bis 14:57 (`story-schnitt.md`, `US-Z1.1` bis `US-Z1.7`) |
| Design (Architekt) | erledigt 14:44 bis 14:55 (`design.md`) |
| Umsetzung | Z1.1 bis Z1.7: offen |
| Verifikation (Volllauf, Review) | offen |
| Release und Deployment | offen |

## Artefakte

| Datei | Inhalt |
|---|---|
| `spike.md` | Bibliotheksgrenzen S1 bis S6 |
| `story-schnitt.md`, `US-Z1.1` bis `US-Z1.7` | Stories, Annahmen P1 bis P14, Fehlercodes |
| `design.md` | Bibliotheksmodell, Bootstrap, Ports, Dienste, HTTP, Frontend, Rauchtest, Arbeitspakete, Risiken, Rollback |

## Uebergaben und Messung

Beginn des Vorhabens: 2026-12-19 14:21 (Auftrag zur Umsetzung). Je Story Zeit bis Commit siehe Tabelle.

| Phase/Story | Beginn | Ende | Anmerkung |
|---|---|---|---|
| Spike | 14:21 | 14:43 | 1 Auftrag |
| Stories + Design (parallel) | 14:44 | 14:57 | 2 Auftraege |
| Z1.1 | 14:59 | 16:02 (Commit 8a4e0db) | 7 Uebergaben, Review mit 1 hohem Befund (Obergrenze fail-open-Fenster), alle Befunde behoben; 63 Minuten |
| Z1.2 Backend A (Migration) | 16:03 | ca. 19:00 | **Ueberschreitung:** Entwickler verlor rund 2,5 Stunden in Handarbeit an Gegenproben (Mutationsskripte, Wiederherstellung, Logs ohne Ergebnis). Code und Tests waren um 16:48 fertig; die Gegenproben fuehrte der Orchestrator selbst per deterministischem Wrapper in 3 Minuten aus (beide rot an erwarteter Assertion, Hash gleich). **Lehre:** Gegenproben nie dem Entwickler per Hand ueberlassen; Entwickler liefert exakte Spezifikation (Datei, Suchtext mit genau 1 Treffer, Ersatz, Test, erwartete Meldung), Orchestrator fuehrt sie mit Wrapper (Sicherung, Mutation, Lauf, Wiederherstellung per Hash in `finally`) aus. Zusaetzlich: komplette Unit-Suite vom Orchestrator fand 13 rote Tests (Fixtures ohne `allIds()`), die der Entwickler mit gezielten Laeufen nicht sah. |
| Z1.2 Backend B (strenger Lesepfad) | 19:04 | 19:06 | 1 Auftrag (1,5 min), Folgeauftrag Suite-Reparatur 2 min |

| Z1.2 Commit | 16:03 | 19:41 (336bd99) | 216 min, davon ca. 150 min Verlust durch Handarbeit des Entwicklers |
| Z1.3 Commit | 19:48 | 21:22 (92bc083) | 94 min |
| Z1.4 Commit | 21:23 | 21:58 (59cfced) | 35 min |
| Z1.5 Commit | 22:00 | 00:13 (a3efd8b) | 133 min (erster Entwickler gab mit nicht kompilierendem Stand auf) |
| Z1.6 Commit | 00:14 | 02:57 (c83dde3) | 163 min (drei rote PostgreSQL-ITs, die erst der Orchestrator fand) |
| Z1.7 Commit | 02:57 | 09:46 (b6e00ab) | rund 6,8 h, davon ca. 3,5 h Pause (Kontingent des Entwicklers); Teil 3 des Rauchtests fuenf Fassungen, Bereinigung und Abnahme durch den Orchestrator |
| Gesamt | 14:21 (19.12.) | 09:46 (20.12.) | 19 h 25 min Kalenderzeit; reine Arbeitszeit ca. 15 h |

Volllauf (frischer Stack): 339/340, nach Nachzug eines Altschritts gruen. Release und Deployment: siehe unten.

Release v0.7.0 und Deployment: 2026-12-20 10:05 bis 10:13 (Release 7 min 47 s, Deploy 26 s), Gesundheitsabfrage HTTP 200; Migration im Betrieb erst bei der ersten Administratoranmeldung (offen, R8 P5).
Prozess-Retrospektive: docs/workflow/R8-retrospektive-z1/retrospektive.md.
