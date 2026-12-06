# E2 Mandanten und Schema-Stammdaten – Orchestrierungszusammenfassung

Stand: 2026-12-06. Status: **Planung** (keine Story begonnen).

## Auftrag

Etappe E2 liefert Mandanten und das Prüfschema (Kategorien, Prüfmerkmaltypen mit Einheit, Prüfobjekte, Gewichtung, Maximalwerte) sowie, weil der Administrator keine Fachdaten pflegt, die Zuordnung von Managern zu Mandanten und die Zuordnung von Prüfern durch den Manager. Grundlage: `docs/workflow/00-masterplan/` (Rollenmodell in `strategy.md`).

## Phasen und Stand

| Phase | Stand |
|---|---|
| Rollenmodell klären (O3, O4, O10–O13) | erledigt, Auftraggeber 2026-12-06 |
| Architektur-Spike Rollenvergabe gegen `security:1.0.0` | erledigt: `spike-rollenvergabe.md` |
| Rückfrage an oopsecurity (Vergaberecht je Zielobjekt) | Entwurf: `anfrage-oopsecurity-delegation.md`; vom Auftraggeber an den Bibliotheks-Agenten abgesetzt, Antwort offen |
| Projekt-Vorarbeiten aus der Retrospektive R1 (Code, Katalog, Vorlage, Rauchtest-Skript) | A1 bis A3 und A5 umgesetzt (Katalog, Vorlage, Rauchtest-Skript, AGENTS.md), siehe `../R1-retrospektive-e0-e1/retrospektive.md`; A4 (Code-Vorarbeiten) vor den fachlichen Stories offen, A6 (Messung) läuft mit den E2-Stories |
| Entscheidungen zum Spike (siehe unten) | offen |
| Umfangsabgrenzung E2 (IN/OUT, Demo) | offen, folgt nach den Entscheidungen |
| Story-Schnitt (Product Owner) | offen |
| Design (Architekt) | offen |
| Umsetzung je Story | offen |

## Artefakte

| Datei | Inhalt |
|---|---|
| `spike-rollenvergabe.md` | Belege zu Mandant als gesichertes Objekt, Rolle-aus-Rolle, Vergabe durch Manager (Varianten A Delegationsrolle, B Dienstbenutzer), Grenzen von `security:1.0.0` |
| `anfrage-oopsecurity-delegation.md` | Anfrage an die Bibliothek: Vergaberecht je Zielobjekt, Obergrenze vergebbarer Rollen, Lesen und Audit je Ziel; Quellenabgleich in Abschnitt 5a |

Die Retrospektive R1 (Prozess, Agenten-Setup, Fallstudie des Freundes) ist **nicht Teil von E2**, sondern liegt in `docs/workflow/R1-retrospektive-e0-e1/`. E2 nutzt ihre Projekt-Ergebnisse (A1 bis A6).

## Offene Entscheidungen des Auftraggebers

1. Variante für die Prüfer-Vergabe: A (Delegationsrolle je Manager), B (Dienstbenutzer, Empfehlung des Architekten) oder abwarten auf eine Bibliothekserweiterung; B ließe sich hinter dem Port `ClientAccessPort` später ersetzen.
2. Bei B: Name und Sichtbarkeit des technischen Kontos, Rotation des Geheimnisses.
3. Vergabe-Protokoll in der Anwendung (bei B zwingend): Umfang, Aufbewahrung, Einsicht.
4. Fachregel „Administrator nicht als eigener Manager“.
5. Versand der Anfrage an die Bibliothek (Inhalt freigeben).

Kleinere Punkte für den Product Owner: technische Konten (`security_admin`, Dienstkonto) in der Prüfer-Auswahl ausblenden; Regel für einen Manager, der zusätzlich ausdrücklich Prüfer ist.

## Hinweise aus der Planung

- Die Prüfer-Zuordnung muss vor E4 nutzbar sein (nicht erst E6).
- Annahme A4 in `strategy.md` („Bibliothek ohne Erweiterung ausreichend“) gilt nur mit Umweg A oder B; bei Freigabe der Anfrage an die Bibliothek anpassen.
- O7 in `strategy.md` ist noch als offen geführt, obwohl E1 abgeschlossen ist (Pflege).
- Fachliche Fragen mit Wirkung auf das Schema-Modell: O6 (Gewichtung/Maximalwert/Ergebnisformel) früh klären, bevor das Datenmodell der Prüfmerkmale feststeht.
