# Roadmap CheckIt (Neuaufbau)

Grundlage: `strategy.md` (Kontext, Domänengrenzen, Glossar) und `AGENTS.md` (Zielstack, Arbeitsweise).

## Planungsregeln

- Der Plan ist grob. **Detail-Stories und Design entstehen nur für die jeweils nächste Etappe** (`docs/workflow/E<n>-<slug>/`). Spätere Etappen werden erst kurz vor Beginn konkretisiert und können sich nach Erkenntnissen aus früheren Etappen ändern.
- Jede Etappe liefert ein **sichtbares, ausprobierbares Ergebnis** mit **Demo-Anleitung** (in `orchestration-summary.md` der Etappe).
- Eine Story ist erst mit Tests und geprüften Akzeptanzkriterien „Done"; ein Commit je Story.
- Am Etappenende: AGENTS.md gegen verifizierte Erkenntnisse prüfen (Skill `session-reflection-agents-md`).
- Abnahme der Etappe durch den Auftraggeber anhand der Demo-Anleitung.

## Etappenübersicht

| Etappe | Ziel | Sichtbares Ergebnis | Demo-Skizze | Abhängigkeiten |
|---|---|---|---|---|
| **E0 Fundament** | Lauffähiges technisches Gerüst, auf dem alle weiteren Etappen aufsetzen | Eine Web-Seite zeigt Status von Backend und Datenbank; Sprache kommt aus Sprachdateien | `docker compose up` → Browser öffnen → Seite zeigt „Backend: ok, Datenbank: ok" (Deutsch); DB stoppen → Seite zeigt Fehlerstatus | – |
| **E1 Login & Benutzerverwaltung** | Anmeldung und Benutzerpflege über oopsecurity | Anmelden, Erstlogin mit Passwortwechsel, Administrator legt Benutzer an/ändert sie | Als Administrator anmelden → Passwort ändern → Benutzer anlegen → abmelden → als neuer Benutzer anmelden (Passwortwechsel) → geschützte Seite nur eingeloggt erreichbar | E0 |
| **E2 Mandanten & Schema-Stammdaten** | Mandanten und Prüfschema pflegen | Mandant anlegen; Kategorien, Prüfmerkmaltypen (mit Einheit), Prüfobjekte, Gewichtung und Standardmengen pflegen | Mandant anlegen → Kategorie, Prüfmerkmaltyp, Prüfobjekt erfassen → Gewichtung/Standardmenge setzen → Doppelter Name und Löschen mit Abhängigkeit zeigen verständliche Fehler | E1 |
| **E3 Prüfprofile & Qualitätsmerkmale** | Prüfprofil auf Basis eines Prüfschemas | Prüfprofil mit Qualitätsmerkmaltypen/-merkmalen; Vorschau der notwendigen Bewertungen | Profil zu Schema anlegen → Qualitätsmerkmale wählen → Vorschau listet die daraus folgenden notwendigen Bewertungen | E2 |
| **E4 Prüfung durchführen** | Kernnutzen: mobile Erfassung | Auf dem Smartphone Prüfung anlegen, Bewertungen erfassen, fehlende Bewertungen sehen | Am Handy (oder Geräte-Emulation) Prüfung starten → Bewertungen erfassen → Anzeige der noch fehlenden Bewertungen → Prüfung speichern/ansehen | E3 |
| **E5 Auswertung & Excel-Export** | Ergebnisse auswerten und exportieren | Auswertungsansicht; Excel-Dateien für Qualitätsmerkmale und ausführlichen Bericht | Prüfung(en) auswählen → Auswertung ansehen → Excel herunterladen und öffnen | E4; O1, O6 geklärt |
| **E6 Rollen je Mandant & Schema-Pflege** | Manager/Prüfer je Mandant; Schema kopieren/abgleichen | Benutzer erhalten Manager-/Prüferrechte pro Mandant; Schema kopieren und einseitig abgleichen | Prüfer sieht/ändert nur, was erlaubt ist; Mandantengrenze zeigbar; Schema kopieren → Quelle ändern → abgleichen | E1–E5; O9 geklärt (O4 entschieden) |
| **E7 Härtung & Packaging** | Betriebsreife | Reproduzierbarer Build/Start, dokumentierte Konfiguration, Fehler-/Lastgrenzen geprüft, weitere Sprachen (falls beschlossen) | Frischer Checkout → dokumentierte Schritte → System läuft; Sicherheits-/Regressionscheck | E0–E6 |

Einschub **Z1 Zugehörige je Mandant** (Auftraggeber 2026-12-19, vor E5): Der Administrator ordnet Benutzer einem Mandanten als „Zugehörige“ zu; der Manager vergibt die Prüferrolle nur an Zugehörige und sieht keine Benutzer außerhalb seiner Mandanten mehr (Kette Administrator → Zugehörige/Manager → Prüfer). Planung, Stories und Belege: `docs/workflow/Z1-zugehoerige/`.

Hinweis zur Reihenfolge: Das Rollenmodell steht seit 2026-12-06 fest (`strategy.md`, Abschnitt „Rollenmodell“): Der Administrator legt Mandanten an und verwaltet Benutzer und Manager, Fachdaten pflegt erst der Manager je Mandant (Rolle Manager enthält Rolle Prüfer). Deshalb wandert die Zuordnung „Manager zu Mandant“ von E6 nach E2; E6 behält Prüfer-Zuordnung, Schema kopieren/abgleichen und die Feinheiten. Die Mandantengrenze ist ab E2 die Zugriffsgrenze.

Ergänzung zu E2 (2026-12-06): Vor den fachlichen E2-Stories laufen kleine, verhaltensneutrale technische Vorarbeiten aus dem Vergleich mit einem unabhängig erzeugten Fremdstand (typisierte Routenrollen, zentrales JSON-Lesen, `SessionToken`-Wertobjekt, Formularbausteine, strengeres Rückkehrziel, Layout-Routen). Details und Abnahme: `docs/workflow/R1-retrospektive-e0-e1/vorarbeiten-aus-vergleich.md` (Teil der Retrospektive R1 über Prozess, Agenten-Setup und die Fallstudie; weitere Projekt-Ergebnisse A1 bis A6 dort in `retrospektive.md`).

Ergänzung zur Reihenfolge (2026-12-06): Die Zuordnung der Prüfer durch den Manager (Mechanismus aus E2) ist Voraussetzung für E4; sie darf nicht erst mit E6 kommen (Rollenzuschnitt von E6 beim E2-Schnitt neu festlegen).

**Vorgaben für E4 (Auftraggeber, 2026-12-09, nach E3; bei der Detailplanung von E4 zu übernehmen):**
- Eine **Bewertung** sagt, wie viele Einheiten eines Prüfmerkmals eine Qualität erfüllen, immer als „x von y“ (z. B. 2 Mülleimer bestückt, 1 geleert: „2 von 2“, „1 von 2“). Ohne Eingabe gilt das Qualitätsmerkmal als **nicht bewertet** (das ist die „fehlende Bewertung“ des Glossars), je Prüfobjekt, Prüfmerkmal und Qualitätsmerkmal.
- Die **Standardmenge** am Prüfmerkmal ist eine optionale Vorgabe. Bei der Prüfung übernimmt oder überschreibt der Prüfer sie (etwa wenn ein Mülleimer weggestellt oder dazugestellt wurde) oder zählt die Gegenstände vor Ort, wenn keine Standardmenge hinterlegt ist. Die Änderung gilt nur für diese Prüfung, nicht für das Prüfmerkmal. **Geändert durch F1 (Auftraggeber, 2026-12-23, `docs/workflow/F1-kommentar-und-ebene/entscheidungen.md` F1-4 und A6):** Jede in einer Prüfung eingegebene Menge wird sofort zur Standardmenge des Prüfmerkmals (die Zeile wird bei Bedarf angelegt), damit sie in der nächsten Prüfung vorbelegt ist; die Standardmenge ist nicht Teil der Version.
- **Die Menge gilt einmal je Prüfmerkmal und Prüfung (entschieden 2026-12-09):** Der Prüfer trägt „3 Mülleimer“ einmal ein (Standard vorbelegt); danach gibt er je Qualitätsmerkmal nur noch das x an (bestückt 3, geleert 1, krümelfrei 2, alle „von 3“). Die Prüfung speichert die Menge einmal je (Prüfobjekt, Prüfmerkmal), die Bewertungen nur das x. Das Altsystem speicherte das y je Bewertung (`bew_maxwert` in `JpaRating`), was widersprüchliche Mengen für dieselben Gegenstände erlaubte; das wird nicht übernommen.
- **Wertebereich:** „0 von 3“ ist eine gültige Bewertung (es wurde geschaut, nichts war bestückt) und etwas anderes als „nicht bewertet“ (nichts eingegeben). „0 von 0“ darf eingegeben werden, **erzeugt aber keinen Eintrag** und gilt als „nicht bewertet“ (der Kunde hat alle Gegenstände weggestellt, es gibt nichts zu bewerten); die Eingabe wird nicht abgelehnt. Die Stammdaten erlauben als Standardmenge weiter nur Werte über 0.
- **Der Prüfer ergänzt keine Prüfmerkmale (entschieden 2026-12-09, „sonst rauslassen“).** Das Altsystem legte beim Bewerten ein fehlendes Prüfmerkmal implizit an (`BewertungenEditAction`, Zeilen 343 bis 349: die eingegebene Menge wurde zur Standardmenge; eine vorhandene Standardmenge blieb unverändert); das wird nicht übernommen. Standardmengen setzt der Manager an der Prüfobjekt-Seite wie bisher; fehlt eine Standardmenge, zählt der Prüfer in jeder Prüfung neu. Welche Rollen im Altsystem so ergänzen durften, wurde nicht geprüft. **Ergänzung F1 (2026-12-23):** Das gilt weiter für Prüfobjekte, Zuordnungen und Qualitätsmerkmale; nur die Standardmenge wird aus der Prüfung nachgeführt (A6: das Prüfmerkmal ist nur Träger der Standardmenge).
- **Dezimalwerte (Auftraggeber, 2026-12-09: „wir sollten das auch“):** Mengen und Bewertungen sind Dezimalzahlen (das Altsystem rechnet mit `double`), zum Beispiel für Flächen in m². Die Standardmenge ist heute ganzzahlig (1 bis 1.000.000, `integer` in V10, ganzzahlige Validierung und Texte in E2). Die Umstellung der Standardmenge auf Dezimalwerte ist **Vorarbeit vor E4** und als Nachtrag **US-3.11** geschnitten (`docs/workflow/E3-pruefprofile/US-3.11-maximalwert-dezimal.md`; rund 40 Dateien in Backend, Frontend und Rauchtest nennen `maxValue`, grob gezählt). **Die Zahl der Nachkommastellen wird nicht fachlich festgelegt** (Auftraggeber: „ignorieren wir erst einmal“); wichtig ist nur, dass Dezimalwerte möglich sind. Entscheidung des Orchestrators in US-3.11: eine rein technische Grenze von höchstens 6 Nachkommastellen in der Validierung (nicht im Spaltentyp, also ohne Migration anhebbar), Eingabe mit Dezimalkomma (ein Punkt wird nicht akzeptiert, weil „1.000“ tausend bedeutet), Schnittstelle mit Punkt.
- **Kein Hinweistext in der Vorschau (Auftraggeber, 2026-12-09):** Dass ein Standard nicht bestimmt wurde, zeigt die **Gestaltung der Mengen-Eingabe in der Prüfung** (E4-UX, zum Beispiel ein leeres Feld mit Platzhalter, das zum Zählen auffordert, statt einer Vorbelegung); die Vorschau bekommt keinen zusätzlichen Hinweis. Weitere Hinweise und Texte der Oberfläche entscheidet der Orchestrator.
- Unterschiede innerhalb einer Klasse von Prüfobjekten werden über eigene **Kategorien** abgebildet („Sanitär (Frauen)“). Folge: Zuordnungen und Haken der Matrix müssen je Kategorie gepflegt werden; eine Funktion zum Übernehmen von Zuordnungen/Haken in eine andere Kategorie gibt es nicht und ist ein Backlog-Punkt (Bedarf zeigt sich an echten Daten; E6 „Schema kopieren“ ist verwandt).
- **Offline ist vertagt (Auftraggeber, 2026-12-09, O2 in `strategy.md`):** E4 wird online-first geplant, aber **offlinefähig vorbereitet**: lokaler Entwurf der Prüfung im Browser (IndexedDB, nicht `localStorage`), eindeutig erkennbare und wiederholbare Schreibvorgänge (kein doppeltes Anlegen bei erneutem Senden), Sitzungsablauf beim Senden sauber behandeln (Entwurf bleibt erhalten). Service Worker, Vorab-Laden und Nachsendewarteschlange kommen nicht in E4.
- **Prüfung abschließen (Auftraggeber, 2026-12-09, O5 in `strategy.md`):** Eine Prüfung hat die Zustände **offen** und **abgeschlossen**. Abgeschlossen ist nur lesbar; **der Manager kann sie wieder öffnen**. Das Abschließen darf unvollständige Prüfungen zulassen (Anzeige der fehlenden Bewertungen mit Bestätigung; Standard des Orchestrators). Folgen: „fehlende Bewertungen“ haben einen Endpunkt, die Auswertung (E5) zählt nur abgeschlossene Prüfungen (bei E5 zu bestätigen). Offen: Löschen und Zurücknehmen (siehe O5). Das Altsystem kannte keinen Abschluss.
- **Versionierung durch Freigabe des Prüfprofils (Auftraggeber, 2026-12-09; ersetzt die Anforderung „mehrere Prüfschemata je Mandant“; Grundentscheidung für E4, Details zu klären):** Der Auftraggeber wollte Strukturänderungen in einem neuen Schema abbilden; das Ergebnis der Diskussion ist ein Freigabemodell. **Das Prüfprofil ist der einzige Freigabepunkt.** Schema und Prüfprofil haben je einen **Entwurf** (Arbeitsstand, so wie die Pflegeseiten aus E2 und E3 ihn heute bearbeiten, es gibt **immer** einen Entwurf). Mit **„Prüfprofil freigeben“** friert das System den Stand von Schema und Prüfprofil zu einer **unveränderlichen Version** zusammen (das Schema wird also erst durch die Freigabe versioniert). Es gibt immer eine **aktuell freigegebene Version**; **neue Prüfungen entstehen nur auf ihr**; **Prüfungen auf früheren Versionen arbeiten auf diesen weiter** und ändern sich nie. Folgen: Änderungen am Entwurf (neuer Raum, Haken, neue Zuordnung) wirken erst mit der nächsten Freigabe; **Löschblockaden durch Prüfungen entfallen** (Prüfungen halten eigene eingefrorene Stände; F-E4-9); die Pflegeseiten aus E2/E3 bleiben im Kern unverändert (sie arbeiten am Entwurf); neu sind Freigeben, die Versionsübersicht (freigegeben, Änderungen seit der letzten Freigabe) und die Kopie bei Freigabe (nur wenn sich etwas geändert hat). Zu entwerfen: mehrere Prüfprofile je Schema (jede Freigabe eines Profils friert den Schema-Stand ein; unveränderter Stand wird wiederverwendet), Umgang mit dem Entwurf nach der Freigabe, Anzeige der Version in Prüfung und Prüfungsliste, Migration (der heutige Stand jedes Mandanten wird Version 1 oder bleibt Entwurf). Das Altsystem kannte mehrere Schemata je Mandant mit Namen, „Schema kopieren“ und „einseitig abgleichen“, aber keine Freigabe.

## E0 Fundament – Umfangsabgrenzung

Ziel: Ein neuer Entwickler (oder der Auftraggeber) startet das gesamte System mit einem Befehl und sieht eine funktionierende Seite mit echtem Backend- und Datenbankstatus.

IN
- Lokaler Start über Docker Compose (Projektpräfix `checkit`, eigene Host-Ports): Datenbank, Backend, Frontend.
- Backend-Durchstich: Webserver, Dependency Injection nach den oopdi-Regeln, Statusabfrage inkl. Datenbankprüfung.
- Frontend-Gerüst: responsive Grundlayout, Anzeige des Status, i18n-Grundgerüst mit deutscher Sprachdatei (keine hartkodierten Benutzertexte).
- Versionierte Datenbankmigrationen mit einer ersten (technischen) Migration.
- Build-/Test-Grundlage für Backend und Frontend (reproduzierbar, `npm ci`, Maven); Tests laufen mit einem Befehl; Beispieltest je Seite.
- Konfiguration ohne Geheimnisse (Beispiel-Umgebungsdatei mit Dummy-Werten).
- Architekturdokument (`architecture.md`) mit Schichtenregeln und gewonnenen Erkenntnissen zu Javalin+oopdi und Java 17/21-Kompatibilität (Risiken R2–R4).

OUT
- Anmeldung, Benutzer, Rechte (E1).
- Jegliche Fachdaten (Mandant, Schema etc.).
- Produktionshärtung, CI-Pipeline, Observability über den Statusendpunkt hinaus, weitere Sprachen.
- Mehr als eine technische Migration.

Demo-Anleitung (Skizze): Voraussetzungen prüfen → `docker compose up` → Frontend-URL öffnen → Status „ok" für Backend und Datenbank → Datenbank-Container stoppen → Status zeigt Fehler → wieder starten → ok. Zusätzlich: Testbefehle laufen grün.

Erfolgssignal: Frischer Checkout startet ohne manuelle Zusatzschritte; Risiken R2–R4 sind mit einem Nachweis (Test/Doku) bewertet.

## E1 Login & Benutzerverwaltung – Umfangsabgrenzung

Ziel: Nur angemeldete Benutzer erreichen die Anwendung; der Administrator verwaltet Benutzer. Die Sicherheitsfachlichkeit kommt vollständig aus oopsecurity.

IN
- Anmelden/Abmelden mit sicherer Sitzung (HttpOnly-Cookie), CSRF-Schutz für Änderungen, Bindung und Lösen des Sicherheitskontexts je Anfrage (Risiko R1).
- Initialer Administrator (Dummy-Zugangsdaten nur für Entwicklung, Erstlogin erzwingt Passwortwechsel).
- Passwort ändern (eigener Benutzer).
- Benutzer anlegen, ändern, sperren/entsperren oder löschen (Umfang je nach Bibliotheksfunktion; in der Detailplanung festlegen), Liste der Benutzer.
- Verständliche Fehlermeldungen (falsches Passwort, gesperrter Benutzer, Feldfehler), alle Texte über i18n.
- Geschützte Bereiche der Oberfläche; Routing vor/nach Login.
- Grundlegende Absicherung: Administrator kann sich nicht selbst aussperren (soweit durch oopsecurity unterstützt).

OUT
- Mandanten, Rollen Manager/Prüfer je Mandant, objektbezogene Berechtigungen (E2/E6).
- Selbstregistrierung, „Passwort vergessen"/E-Mail-Versand, Single Sign-on, Zwei-Faktor-Authentifizierung (siehe O7).
- Gruppen-/Rollen-Feinverwaltung über die für Benutzerpflege nötigen Teile hinaus.
- Auswertung des Audit-Protokolls in der Oberfläche (Audit selbst läuft in der Bibliothek).

Demo-Anleitung (Skizze): `docker compose up` → mit Start-Administrator anmelden → Passwortwechsel → Benutzer „Test" anlegen → abmelden → als „Test" anmelden, Passwortwechsel → Zugriff ohne Anmeldung (direkter Aufruf einer geschützten Seite) wird auf die Anmeldung umgeleitet; falsches Passwort zeigt verständliche Meldung.

Erfolgssignal: Tests belegen, dass der Sicherheitskontext je Anfrage gebunden und danach gelöst wird (keine Übernahme zwischen Anfragen), und dass Änderungen ohne gültigen CSRF-Nachweis abgelehnt werden.

## E2 Mandanten & Schema-Stammdaten – Umfangsabgrenzung

Ziel: Der Administrator legt Mandanten an und ernennt Manager; der Manager pflegt das Prüfschema seines Mandanten und ordnet Prüfer zu. Fachliche Grundlage: `docs/workflow/E2-mandanten-schema/altsystem-schema-modell.md`, Rollenmodell in `strategy.md`, Mechanik in `spike-rollenvergabe.md` (Variante C, `security:1.1.0`).

IN
- Mandanten (Administrator): anlegen, umbenennen, auflisten, löschen nur wenn leer (Name 1 bis 100 Zeichen, eindeutig, Groß-/Kleinschreibung unbeachtet); Mandant ist gesichertes Objekt der Bibliothek.
- Manager je Mandant (Administrator): zuordnen und entziehen; mehrere Manager je Mandant; Administrator wird nicht sein eigener Manager (Fachregel). Benutzerverzeichnis der Anwendung für die Auswahl.
- Prüfer je Mandant (Manager): zuordnen und entziehen (nur Rolle Prüfer, Obergrenze in der Bibliothek); Vergabe-Protokoll in der Anwendung.
- Prüfschema je Mandant (Manager): Kategorien, Prüfmerkmaltypen (mit Einheit), Prüfobjekte (genau einer Kategorie), Zuordnung Prüfmerkmaltyp zu Kategorie mit Gewichtung (ganzzahlig 1 bis 10), Prüfmerkmale mit optionaler Standardmenge (ganzzahlig ≥ 1); Ein Prüfschema je Mandant genügt für E2.
- Namen eindeutig je Elternobjekt, verständliche Feldfehler, Löschen nur ohne abhängige Daten mit Nennung der blockierenden Objekte (Referenzintegrität).
- Mandantengrenze: Fachrouten prüfen das Recht über die Bibliothek; fremde Mandanten wirken wie „nicht vorhanden“.
- Vorarbeiten aus der Retrospektive R1 (A4) vor den fachlichen Stories.

OUT
- Prüfprofile, Qualitätsmerkmale (E3); Prüfungen, Bewertungen (E4); Auswertung, Ergebnisformel, Excel (E5, O1, O6-Formel).
- Schema kopieren und abgleichen, mehrere Schemata je Mandant (E6, O9).
- Oberfläche zur Einsicht des Vergabe-Protokolls; Benutzer anlegen durch Manager (O11: nur Administrator).
- Ausnahmen je Prüfobjekt von Typen seiner Kategorie (eigene Kategorie anlegen).

Demo-Skizze: Als Administrator Mandant „Klinik Nord“ anlegen, Benutzer „anna“ zum Manager machen → als anna anmelden, Kategorie „Sanitär“, Prüfmerkmaltyp „Fußboden“ (Einheit „m²“), Prüfobjekt „WC“, Gewichtung und Standardmenge setzen → doppelter Name und Löschen mit Abhängigkeit zeigen verständliche Fehler → Prüfer „ben“ zuordnen → als Administrator die Fachdaten nicht sehen (keine Berechtigung) → Manager kann keinen weiteren Manager ernennen.

Erfolgssignal: Tests belegen Mandantengrenze und Hierarchie (Manager vergibt nur Prüfer, nur auf seinem Mandanten, Administrator ohne Fachdatenrecht); Rauchtest deckt die Demo ab.

Arbeitsannahmen (Orchestrator auf Basis der Empfehlungen des Architekten, vom Auftraggeber nicht gesondert bestätigt, korrigierbar): Gewichtung 1 bis 10; Standardmenge ganzzahlig und optional (Vorbelegung); Mandant nur löschbar, wenn leer; Prüfobjekt ohne Ausnahmen je Typ.
## Offene Punkte, die vor der jeweiligen Etappe zu klären sind

- Vor E1: O7 (Selbstregistrierung/Passwort-vergessen).
- Vor E2: O3, O10–O13 entschieden; Spike erledigt (Variante C, `security:1.1.0`); O6 für Stammdaten geklärt (Formel bleibt offen bis E4/E5).
- Vor E4: O2, O5, O6.
- Vor E5: O1, O6.
- Vor E6: O9 (O4 entschieden).
- Vor E7: O8.

Details und Begründungen: `strategy.md`, Abschnitt 10.
