# Z1 Story-Schnitt (Product Owner): Zugehörige je Mandant

Stand: 2026-12-19. Status: Draft, zur Übernahme durch Architekt (`design.md`) und Agile Manager/Orchestrator. **IDs sind fest.** Grundlage: `orchestration-summary.md` (Entscheidungen Z1 bis Z8, Annahmen A1 bis A5, verbindlich), `spike.md` (Bibliotheksgrenzen S1 bis S6), `docs/workflow/E2-mandanten-schema/` (Muster US-2.12 bis 2.16, 2.29), `docs/workflow/00-masterplan/strategy.md` (Glossar, Rollenmodell). Fragen an den Auftraggeber entfallen (alle Entscheidungen getroffen); offene Punkte stehen als **Annahme P1 bis P14** unten und sind korrigierbar.

Neuer Begriff: **Zugehöriger / `ClientAssociate`** (Mandantenrolle: sieht den Mandanten, sonst nichts). Glossareintrag in `strategy.md` und Zeile im Rollenmodell vorschlagen wir dem Orchestrator bzw. `@strategist` (die Story-Dateien ändern die Strategie nicht).

## Legende

- Größe: **klein** = Backend und Frontend in einem Auftrag, Budget 30 Minuten, kein Review; **groß** = Backend (in Teilen), Frontend, Rauchtest getrennt, Review bei neuem Recht/Start/Bootstrap (`AGENTS.md`, „Tore nach Risiko“).
- Kennungen wie in `docs/stories/standard-kriterien.md`; **UI** = S-AUTH, S-CSRF, S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-SEITENWECHSEL, S-FOKUS-FEHLER, S-I18N, S-A11Y, S-SITZUNGSABLAUF; +NV = S-NICHT-MEHR-VORHANDEN; +DLG = S-LOESCHEN-DIALOG. Es entsteht keine neue Standardkennung (Kandidat „Prüfer ohne Zugehörigkeit = 404“ wird am Etappenende bewertet, Z1.7 AC7).

## Stories

| ID | Slug | Titel | Größe | Rolle | Abhängig von | Welle | Gilt |
|---|---|---|---|---|---|---|---|
| US-Z1.1 | rolle-zugehoeriger-meine-mandanten | Rolle „Zugehöriger“ mit Recht „Mandant sehen“ im Bootstrap, Manager enthält Zugehöriger, „Meine Mandanten“ und Übersicht für Zugehörige (Enabler) | groß | B (2 Teile), F klein | – | 1 | UI (S-CSRF n. p.), +NV |
| US-Z1.2 | bestandsmigration-pruefer-lesepfad | Bestandsmigration der Prüfer im Bootstrap (Übergangsmodus bis Abschluss); Lesepfad „Prüfrecht UND Sicht-Recht“ fail-closed | groß | B (2 Aufträge) | Z1.1 | 2 | S-AUTH, S-FEHLER-SERVER |
| US-Z1.3 | zugehoerige-zuordnen | Administrator ordnet Zugehörige zu, Liste; Mandant löschen mit Zugehörigen; **Muster, ausführlich** | groß | B, F, R | Z1.1 | 3 | UI, +NV |
| US-Z1.4 | zugehoerige-entziehen | Administrator entzieht Zugehörige (Kaskade Prüferrolle, Teilausfall), Benutzer löschen | klein | B+F | Z1.2, Z1.3 | 4 | UI, +NV, +DLG |
| US-Z1.5 | pruefer-nur-aus-zugehoerigen | Manager vergibt die Prüferrolle nur an Zugehörige; Hinweis und Fehlerzustände; Prüfer entziehen lässt Zugehörigkeit; Wettlauf | groß | B, F, R | Z1.2, Z1.3 | 4 | UI, +NV, +DLG |
| US-Z1.6 | manager-zugehoerigkeit-rueckbau-leserolle | Manager-Zuordnung/-Entzug mit Zugehörigkeit (A1, A2), Rückbau der Wurzelrolle „User Directory Reader“ | groß | B (2 Aufträge), F klein | Z1.5, Z1.4, Z1.2 | 5 | S-AUTH, S-CSRF, S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER, S-I18N, S-A11Y, +NV, +DLG |
| US-Z1.7 | rauchtest-daten-demo-z1 | Rauchtest-Abnahme, Datenbasis, Altabschnitte, Demo-Anleitung | groß | R (+ Doku) | Z1.1 bis Z1.6 | 6 | – |

Anzahl: **7 Stories** (1 Enabler, 2 reine Backend-Stories, 3 UI-Stories, 1 Abnahme; 6 groß, 1 klein).

## Abweichung vom vorgeschlagenen Schnitt (begründet)

1. **Rückbau der Wurzelrolle nicht in Story 1, sondern nach der Prüfer-Auswahl (Z1.6 nach Z1.5).** Die Prüfer-Auswahl des Managers liest bis Z1.5 die Benutzer über die Leserolle. Würde sie vorher zurückgebaut, wäre die Auswahl leer, und der Fehlerzustand „Benutzerauswahl nicht verfügbar“ (US-2.15 AC9) träte bei allen Managern auf. Der Rückbau braucht außerdem Zugehörige (Z1.3) und die Prüfer-Quelle (Z1.5) und gehört in dieselbe Story wie die Entfernung der Leserollen-Schritte aus Manager-Zuordnung, -Entzug und Mandant löschen (gleicher Dienst, gleicher Startablauf).
2. **Zugehörigkeit des Managers (Beförderung, vollständiger Entzug, A2) steht in Z1.6**, nicht in Z1.4: Beide Fälle ändern `ManagerAssignmentService`, den Z1.6 ohnehin anfasst; Z1.4 bleibt dadurch klein.
3. **Rauchtest-Abschnitte und Daten je UI-Story (Z1.3, Z1.4, Z1.5, je eine T4-Zeile), Z1.7 bündelt Abnahme.** Grund: Jede Story braucht eigene benannte Objekte (`dataset`) und der Seed bricht sonst, sobald Z1.5 gilt (Prüfer ohne Zugehörigkeit lassen sich nicht mehr zuordnen: AC11 in Z1.5 passt den Seed an). Z1.7 passt Altabschnitte an, führt Gesamtlauf, Gegenproben, Demo.
4. **Z1.2 vor Z1.3 in der Auftragsfolge**, obwohl Z1.3 nur Z1.1 braucht: Die Backend-Aufträge laufen nacheinander (gemeinsames `target`); Z1.3-Frontend läuft parallel zu Z1.2-Backend, sobald der Z1.3-Backend-Vertrag steht.

## Wellen, Auftragsfolge, Abhängigkeiten

Abhängigkeiten: Z1.1 → Z1.2, Z1.3 · Z1.2, Z1.3 → Z1.4, Z1.5 · Z1.5 (und Z1.4, Z1.2) → Z1.6 · alle → Z1.7. **Reihenfolge-Pflichten:** (a) Z1.1 vor Z1.2 und Z1.3; (b) in Z1.2 erst Migration, dann die strenge Lesepfad-Regel scharf (letzter Schritt des Bootstraps: Referenztabelle auf „Neu“); bis dahin Übergangsmodus wie die Vorversion; (c) Z1.5 vor Z1.6 (Auswahl nicht mehr über die Leserolle); (d) Z1.6 und Z1.2 gehen nur **gemeinsam** in ein Release (kein Zwischenrelease nach Z1.5 oder Z1.6 ohne Z1.7-Abnahme; Entscheidung Z8: Release und Deployment am Ende).

| Welle | Stories | Auftragsfolge (Backend nacheinander, Frontend parallel) |
|---|---|---|
| 1 | Z1.1 | B1 (Bootstrap, Vertrag), B2 (HTTP, Lesepfad) → F (klein); Review |
| 2 | Z1.2 | B1 (Migration im Bootstrap, Übergangsmodus, Administratoranmeldung als Auslöser), B2 (Lesepfad); Review |
| 3 | Z1.3 | B → F ∥ (Z1.2-B falls noch offen) → R (Abschnitt, Daten, Abzug); Review |
| 4 | Z1.4 ∥ Z1.5 | Z1.4-B, Z1.5-B nacheinander; Z1.4-F ∥ Z1.5-B; Z1.5-F, Z1.5-R, Z1.4 (B+F in einem Auftrag, danach R); Review Z1.5 |
| 5 | Z1.6 | B1 (Manager), B2 (Rückbau im Bootstrap), F (Text); Review |
| 6 | Z1.7 | Daten/Abzug, Altabschnitte, Abnahmelauf und Gegenproben, Demo; mindestens vier Gesamtläufe |

Konfliktstellen innerhalb einer Welle: Sprachdatei, Routen, Mandantenliste, `dataset/`, `seed.mjs`, `smoke.mjs` (Reihenfolge der `run()`-Aufrufe).

## Vom Vorhaben überholte E2-Kriterien (Fortschreibung, E2-Dateien bleiben unverändert)

| E2-Kriterium | Wirkung | Wo ersetzt |
|---|---|---|
| US-2.12 AC12 (Leserolle mitvergeben), AC13 (Teilausfall Leserolle) | entfallen | Z1.6 AC4 |
| US-2.13 AC1 (Dialogtext), AC6, AC7 (Leserolle bei letzter Manager-Berechtigung) | Text neu, AC6/7 entfallen; Entzug vollständig (A2) | Z1.6 AC2, AC3 |
| US-2.14 AC1 (Leerzustand-Text) | Text ohne „oder ein Manager“; Rolle „Zugehöriger“ ergänzt | Z1.1 AC4, AC6 |
| US-2.15 AC3 (Manager als Prüfer), AC7 (alle Benutzer), AC9 (Manager ohne Leserolle) | ersetzt | Z1.5 AC1, AC3, AC4, AC6 |
| US-2.16 AC1 (Mandant danach 404), AC5 (Leserolle) | Zugehörigkeit bleibt | Z1.5 AC7 |
| US-2.29 AC1 (Dialogtext), AC5 Reihenfolge 2, AC8 (Leserolle) | Text neu, Leserollen-Schritte entfallen | Z1.3 AC11, Z1.6 AC4 |
| K13 (US-2.8 entfallen, Leserolle) | Leserolle wird zurückgebaut (Z7) | Z1.6 AC5 |

## Fehlercodes (Vorschlag; `@architect` übernimmt oder meldet Abweichungen)

| Zweck | Status und Code | Story |
|---|---|---|
| Nicht-Administrator auf Administrator-Routen; Zugehöriger auf Bereichs-/Manager-/Prüfer-Routen | 403 `FORBIDDEN` | Z1.1, Z1.3, Z1.4 |
| Mandant fehlt oder fremd (Manager, Zugehöriger, Prüfer ohne Zugehörigkeit); Administrator unbekannter Mandant | 404 `CLIENT_NOT_FOUND` | Z1.1, Z1.2, Z1.3 |
| Zuordnung nicht vorhanden beim Entziehen | 404 `ASSIGNMENT_NOT_FOUND` | Z1.4, Z1.6 |
| Administrator als Zugehöriger | 409 `ADMINISTRATOR_CANNOT_ASSOCIATE` (Feld am Auswahlfeld) | Z1.3 |
| Manager als Zugehöriger (Zuordnen, Entziehen über Schnittstelle) | 409 `ASSOCIATE_VIA_MANAGER` | Z1.3, Z1.4 |
| bereits Zugehöriger / bereits Prüfer | 409 `ASSIGNMENT_ALREADY_EXISTS` | Z1.3, Z1.5 |
| Prüfer-Vergabe an Nicht-Zugehörigen oder unbekannten Anmeldenamen (ein einheitliches Bild, kein Existenzhinweis) | 409 `ASSOCIATE_REQUIRED` | Z1.5 |
| Prüfer-Vergabe an Manager | 409 `INSPECTOR_VIA_MANAGER` (besteht) | Z1.5 |
| Benutzer weg (nur Administrator-Kontext) | 422 `USERNAME_UNKNOWN`; Pflichtfeld 422 `USERNAME_REQUIRED` | Z1.3 |
| Teilausfall Kaskade, Beförderung | 503 `ASSIGNMENT_INCOMPLETE` (besteht) | Z1.4, Z1.6 |
| Rechte-Grundausstattung nicht herstellbar | 503 `RIGHTS_SETUP_UNAVAILABLE` (besteht) | Z1.3 |
| entfällt | `USER_SELECTION_UNAVAILABLE` (Leserolle weg) | Z1.5 |

Rollenwert im Vergabe-Protokoll: „Zugehöriger“ (Aktionen Zuordnen/Entziehen; Ergebnis `SUCCESS`/`DENIED`/`FAILED`; Gründe wie oben).

## Größen und Begründung

- **Z1.1 groß:** neues Recht und neue Rolle im Rechte-Bootstrap (Review Pflicht), neue Nutzungsart Rolle-in-Rolle gegen den echten Store (T3, eine Methode), Frontend klein.
- **Z1.2 groß:** Bootstrap/Migration und fail-closed-Zugriff, Review Pflicht, T3 mit Altzustand und zweimaligem Bootstrap (genau eine Methode).
- **Z1.3 groß:** erste Story des Musters „Zugehörige pflegen“ (Backend, Frontend, Rauchtest getrennt).
- **Z1.4 klein:** Musterwiederholung von US-2.13; Kaskade analog Mitentzug der Leserolle, ein T3 für Benutzer-löschen (Beleg fehlt bisher); Grenzfall, bei doppelter Zeitüberschreitung Zuschnitt ändern (Abbruchregel).
- **Z1.5 groß:** neue Quelle der Kandidaten über die Bibliothek (Datenschutz, T3 eine Methode), neue Fachregeln, Wettlauf, Seed-Anpassung; Review Pflicht.
- **Z1.6 groß:** Rollenlöschung im Bootstrap (Review Pflicht), T3 eine Methode, Kaskaden mit Einzelaufrufbarkeit und höchstens zwei Gegenproben.
- **Z1.7 groß:** Skript-Story, nach `AGENTS.md` nicht klein, mindestens vier Gesamtläufe.

## Annahmen des Product Owners (P1 bis P14, korrigierbar)

| Nr. | Annahme | Story |
|---|---|---|
| P1 | Administratoren können nicht Zugehörige sein (wie bei Manager, K5); die Bestandsmigration überspringt sie (Hinweis im Betriebslog) | Z1.2, Z1.3 |
| P2 | Zugehörige zählen beim Löschen eines Mandanten nicht als Inhalt (Zuordnungen wie Manager/Prüfer); sie werden mit der Registrierung aufgehoben; Dialogtext nennt sie | Z1.3 |
| P3 | Die Bibliothek entfernt beim Löschen eines Benutzers dessen Berechtigungen (Spike E2); fehlender Beleg wird per T3 geschlossen; keine Verwaisung | Z1.4 |
| P4 | Beförderung zum Manager ändert die ausdrückliche Zugehörigkeit nicht (unsichtbar, Zugehörigenliste blendet Manager aus); sie wird mit dem vollständigen Manager-Entzug entfernt; ausdrückliche Prüferrolle bleibt („Prüfer und Manager“); übernommen aus `design.md` D3 (einfacher, ohne Teilausfall) | Z1.6 |
| P5 | Manager-Entzug entzieht den Mandanten vollständig (A2), auch die ausdrückliche Prüferrolle; Dialogtext verweist auf erneute Zuordnung als Zugehöriger | Z1.6 |
| P6 | Bestehende Prüfungen eines entzogenen Prüfers bleiben unverändert | Z1.4 |
| P7 | **Neu gefasst (Abgleich `design.md`):** Bestandsmigration und Rückbau laufen im Bootstrap der Administratorsitzung (kein Systemkontext beim Start); Fehler lassen die Anwendung im Übergangsmodus (Verhalten der Vorversion, niemand ausgesperrt), die Wiederholung (nächste Administratoranmeldung oder -aktion) ist idempotent; kein Eintrag im Vergabe-Protokoll, nur Betriebslog mit Zahl, ohne Namen. Das ursprüngliche „Start bricht ab“ entfällt | Z1.2, Z1.6 |
| P8 | Der Manager hat keine eigene Zugehörigenliste, nur Kandidaten der Prüfer-Auswahl | Z1.5 |
| P9 | Der Manager erfährt nicht, ob ein Anmeldename außerhalb seiner Mandanten existiert (einheitliches Fehlerbild `ASSOCIATE_REQUIRED`) | Z1.5 |
| P10 | Bestehende ausdrückliche „Prüfer und Manager“-Einträge bleiben bestehen und sind entziehbar; die Migration gibt Managern keine ausdrückliche Zugehörigkeit | Z1.2, Z1.5 |
| P11 | Einzelzuordnung wie bei Managern (keine Mehrfachauswahl); Mehrfachzuordnung wäre eine eigene Story | Z1.3 |
| P12 | Der Administrator sieht weiterhin alle Benutzer (Benutzerabfrage im Administratorkontext); die Einschränkung gilt nur dem Manager | Z1.3 |
| P13 | Eine Anwendungsinstanz genügt (Strategie A6): Wettläufe zwischen Prüfer-Vergabe und Entzug werden per Sperre in der JVM serialisiert; Restfenster bei mehreren Instanzen benannt | Z1.4, Z1.5 |
| P14 | Der Rückbau ist nicht rückgängig; Rollback auf die Vorversion braucht danach die erneute Zuordnung der Manager (Hinweis in der Demo-Anleitung) | Z1.6, Z1.7 |

Zusätzlich gelten A1 bis A5 aus `orchestration-summary.md` unverändert; A4 (Zugehörigenliste zeigt nur ausdrückliche Zugehörige) ist in Z1.3 AC1 als beobachtbarer Hilfetext umgesetzt.

## Hinweise für Architektur, Sicherheit und UX

- **Architekt (`design.md`, nicht von uns bearbeitet):** Rolle und Recht im Bootstrap (Reihenfolge Rolle, Allowlist, Komposition, Vergabe; Obergrenze Manager exakt {Prüfer}); Bootstrap-Ablauf Grundausstattung → Migration (Z1.2) → Rückbau (Z1.6) → Referenzen auf „Neu“ (schaltet die strenge Regel scharf); Kandidatenabfrage des Managers über „Sicht-Recht am Mandanten“ (Spike S1, S3: nötiges Leserecht des Managers; Zugehörige erhalten bewusst kein Leserecht für Zuordnungen); Sperre für Kaskade/Prüfer-Vergabe/Beförderung; Protokollspalte der Rolle (Migration nötig?); Laufzeit der Benutzerabfragen mit PostgreSQL (Spike S6 nur InMemory, R10); Reihenfolge des Rückbaus nach Spike S5; Seed-Reihenfolge Zugehörige vor Prüfer.
- **Sicherheit:** Prüfer-Zugriff verlangt Prüfrecht UND Sicht-Recht (fail-closed, Z1.2 AC6); Rechteprüfung vor Mandantensuche (S-AUTH); kein Existenz-Orakel für Anmeldenamen beim Manager (P9) und für Mandanten (K1); Datenschutz: Manager sieht nur Anmeldenamen seiner Zugehörigen (Ziel des Vorhabens, Z7); Review in Z1.1, Z1.2, Z1.5, Z1.6 (Gegenproben: Schutz entfernen, Test muss rot werden).
- **UX:** „Zugehörige“ ist ein Ortswechsel (eigene Seite, eigene Adresse, höchstens zwei Ebenen), kein Tab und kein Select-Umschalter; Zählwörter mit Bezugswort („2 Zugehörige“); keine Kennungen, keine Leserolle in Texten; Hinweise vor dem Feld statt leerer Auswahl (Zustände unterscheidbar: keine Zugehörigen, alle schon Prüfer, kein Treffer, Ladefehler); Kaskaden-Folge im Dialogtext benannt; Rückmeldung „Neu zugeordnet“ an der Zeile mit Statustext, bei reduzierter Bewegung bleibend; Erfolg beim Entziehen nicht zusätzlich gemeldet, Fokus auf Auswahl; 320 px ohne Funktionsverlust.
- **Betrieb/Release:** Migration (Z1.2) und Rückbau (Z1.6) laufen im Bootstrap der Administratorsitzung, spätestens bei der ersten Administratoranmeldung nach dem Update, ohne manuellen Schritt; bis dahin Übergangsmodus wie die Vorversion (kein Ausfall, Prüfer-Auswahl des Managers leer); Laufzeit steigt mit der Zahl der Prüfer und Mandanten; Logzeilen ohne Namen; Release nur gemeinsam (siehe Reihenfolge-Pflicht d); ein Rollback der Anwendung allein ist nach dem Bootstrap nicht sauber (P14, `design.md` Abschnitt 9: Datenbankabzug vorher ziehen).

## Klärungen (Annahme statt Rückfrage)

Keine Rückfrage an den Auftraggeber. Bewusst eingetragene Annahmen mit Wirkung auf Verhalten: P1 (Administrator), P4/P5 (Manager-Übergänge), P7 (Übergangsmodus statt Startabbruch bei Migrations- oder Rückbaufehler), P9 (einheitliches Fehlerbild). Widerspricht der Auftraggeber einer davon, ändert sich nur die genannte Story.

## Abgleich mit `design.md` (Stand 2026-12-19, Entwurf des Architekten; Datei nicht bearbeitet)

| Punkt | Entwurf des Architekten | Haltung des Product Owners | Wo |
|---|---|---|---|
| Migration „vor Freigabe des Servers“ / „Start bricht ab“ | technisch nicht umsetzbar (kein Systemkontext); stattdessen Bootstrap in der Administratorsitzung mit Legacy-Modus (Übergangsmodus) | **übernommen**: Z1.2 AC1, AC3, AC4, AC7, AC8 und Z1.6 AC5, AC6 neu gefasst, P7 neu; das Ergebnis „niemand ausgesperrt“ bleibt das Kriterium | Z1.1 AC1, Z1.2, Z1.6 |
| Beförderung zum Manager (D3) | explizite Zugehörigkeit bleibt bestehen, wird mit dem Manager-Entzug entfernt | **übernommen** (einfacher, ohne Teilausfall; Zugehörigenliste blendet Manager aus) | Z1.6 AC1, P4 |
| Fehlercodes | Entwurf nennt `ALREADY_MANAGER`, `ADMINISTRATOR_CANNOT_BE_ASSOCIATE`, `USERNAME_UNKNOWN` für Nicht-Zugehörige im Managerkontext, Routen `/associates`, `/associate-candidates` | **offen, Architekt entscheidet**: Die Stories nennen `ADMINISTRATOR_CANNOT_ASSOCIATE`, `ASSOCIATE_VIA_MANAGER`, `ASSOCIATE_REQUIRED`. Der Product Owner akzeptiert andere Namen, wenn (1) beide Wege „Anmeldename unbekannt“ und „Benutzer gehört nicht zum Mandanten“ im Managerkontext dasselbe Fehlerbild liefern (P9) und (2) die Meldetexte der Stories erhalten bleiben; die Stories werden bei der Übernahme nachgezogen | Z1.3, Z1.4, Z1.5 |
| Wegfall Reader-Referenz und `RIGHT_USER_READ` bleibt | `RIGHT_USER_READ` bleibt für die Authentifizierung bestehen | kein Widerspruch (Z1.6 AC5 spricht vom Recht „Benutzer lesen“ nur im Sinne der Vergabe der Rolle an Manager) | Z1.6 |
| T3-Verteilung | Belege auf Stories verteilen, je Story höchstens eine neue/erweiterte IT-Klasse mit höchstens drei Methoden | erfüllt: je Story höchstens eine T3-Methode in vorhandenen Vertragsklassen (Z1.1: 1, Z1.2: 1, Z1.3: 0 bis 1, Z1.4: 1, Z1.5: 1, Z1.6: 1) | alle |
