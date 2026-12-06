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
| 2 | Benutzerverzeichnis der Anwendung (Anmeldename → `UserId`) für die Prüfer-Auswahl | **Orchestrator-Entscheidung, Auftraggeber unsicher:** ja. Begründung: Die Bibliothek liefert Nicht-Administratoren nur das eigene Konto, `sec_users` darf nicht direkt gelesen werden; ohne Verzeichnis ist keine Auswahl möglich. Schmal gehalten (Anmeldename, Bibliotheks-`UserId`; keine Rechte, keine Passwörter), gepflegt im Administratorfluss mit Kompensation bei Teilausfall wie bei `createUser`; technische Konten (`security_admin`) ausgeblendet. Rücknahme möglich, solange keine Story es nutzt. Entwurf durch den Architekten |
| 3 | Vergabe-Protokoll | **Orchestrator-Entscheidung:** Die Bibliothek protokolliert Erfolge (Subjekt, Autorität, Ziel), aber keine Verweigerungen. Die Anwendung schreibt je Zuordnung oder Entzug (Manager und Prüfer) und je Ablehnung durch die Anwendungsregeln einen Eintrag in eine Tabelle (wer, wem, Rolle, Mandant, Ergebnis, Zeit), ohne Passwort- oder Tokenbezug, ohne Aufbewahrungsfrist-Automatik. Einsicht: Administrator für Manager-Zuordnungen, Manager für seinen Mandanten; keine Oberfläche in der ersten Story (nur Backend), Anzeige später |
| 4 | „Administrator nicht als eigener Manager“ | **Ja** als Fachregel der Anwendung (nicht in der Bibliothek erzwingbar; ein zweiter Administrator könnte sie umgehen, das ist eine Machtfrage) |
| 5 | Vertragstests an die Bibliothek zurückgeben | optional, nicht beauftragt |

Kleinere Punkte für den Product Owner: technische Konten (`security_admin`) in der Prüfer-Auswahl ausblenden; Regel für einen Manager, der zusätzlich ausdrücklich Prüfer ist (mit C: `getUsersWithAuthority(Inspector)` enthält Manager durch Vererbung).
## Hinweise aus der Planung

- Die Prüfer-Zuordnung muss vor E4 nutzbar sein (nicht erst E6).
- Annahme A4 in `strategy.md` („Bibliothek ohne Erweiterung ausreichend“) gilt nur mit Umweg A oder B; bei Freigabe der Anfrage an die Bibliothek anpassen.
- O7 in `strategy.md` ist noch als offen geführt, obwohl E1 abgeschlossen ist (Pflege).
- Fachliche Fragen mit Wirkung auf das Schema-Modell: O6 (Gewichtung/Maximalwert/Ergebnisformel) früh klären, bevor das Datenmodell der Prüfmerkmale feststeht.
