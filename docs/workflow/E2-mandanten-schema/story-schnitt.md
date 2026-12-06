# E2 Story-Schnitt (Product Owner)

Stand: 2026-12-06. Status: Vorschlag zur Abnahme durch Architekt und Agile Manager; **IDs sind fest**. Grundlage: `roadmap.md` (E2-Umfangsabgrenzung), `orchestration-summary.md`, `spike-rollenvergabe.md` Abschnitt 8, `altsystem-schema-modell.md` Abschnitt 3, `vorarbeiten-aus-vergleich.md`. Es entstehen noch keine Story-Dateien; Dateiname je Story: `US-2.<n>-<slug>.md`.

## Legende

- Größe: **klein** = Backend und Frontend in einem Auftrag, ca. ≤ 25 Minuten; **groß** = Backend, Frontend, Rauchtest getrennte Aufträge (je ≤ ca. 25 Minuten). Rolle: B = Backend, F = Frontend, B+F = gemeinsam (nur bei klein), „B, F, R“ = getrennte Aufträge inkl. Rauchtest.
- Kennungen aus `standard-kriterien.md`. Paketkürzel (gelten vollständig, Abweichungen stehen später in der Story):
  - **UI** = S-AUTH, S-CSRF, S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-SEITENWECHSEL, S-FOKUS-FEHLER, S-I18N, S-A11Y, S-SITZUNGSABLAUF
  - **+NAME** = S-DOPPELTER-NAME; **+REF** = S-LOESCHEN-REFERENZ; **+NV** = S-NICHT-MEHR-VORHANDEN
- Die ersten Stories je Muster (2.9 Mandant anlegen/Liste, 2.12 Zuordnung, 2.17 Kategorien) werden ausführlich geschrieben, die Folgestories schlank. S-LOESCHEN-REFERENZ hat noch „Beleg fehlt“; der erste Beleg kommt mit 2.26/2.27.

## Stories

| ID | Slug | Titel | Größe | Rolle | Abhängig von | Welle | Gilt |
|---|---|---|---|---|---|---|---|
| US-2.1 | routenrollen-csrf | T-B1 Typisierte Routenrollen, sicher per Vorgabe, zentrale CSRF-Prüfung | klein | B | – | 1 | S-AUTH, S-CSRF |
| US-2.2 | formularbausteine | T-F1 Formularbausteine (Feld, Fokus auf ersten Fehler, Meldungsabbildung) | klein | F | – | 1 | S-FOKUS-FEHLER, S-I18N, S-A11Y |
| US-2.3 | rueckkehrziel | T-F2 Strengeres Rückkehrziel nach Anmeldung | klein | F | – | 1 | S-AUTH |
| US-2.4 | json-lesen-feldmapping | T-B2 JSON-Lesen zentral und streng + T-B4 Feldmapping im Übersetzer | klein | B | 2.1 | 2 | S-FEHLER-SERVER |
| US-2.5 | layout-routen | T-F3 Layout-Routen (angemeldet, Benutzerverwaltung) | klein | F | 2.2, 2.3 | 2 | S-AUTH, S-FOKUS-SEITENWECHSEL |
| US-2.6 | session-token | T-B3 `SessionToken` als Wertobjekt mit maskiertem `toString` | klein | B | 2.1, 2.4 | 3 | S-SITZUNGSABLAUF |
| US-2.7 | rechte-bootstrap | Rollen Prüfer/Manager und schmale Leserolle (K13), Rechte, Freigaben, Obergrenze `grantable(Manager, Mandant) = {Prüfer}`, idempotent, Vertragstest | groß | B | 2.1 | 3 | S-AUTH |
| US-2.8 | benutzerverzeichnis | **ENTFALLEN (K13, 2026-12-06):** ersetzt durch Leserolle „User Directory Reader“ für Manager (US-2.7, 2.12, 2.13, 2.29); Datei bleibt als Begründung | – | – | – | – | – |
| US-2.9 | mandant-anlegen-liste | Mandant anlegen und auflisten (Administrator), Mandant als gesichertes Objekt; **Muster, ausführlich** | groß | B, F, R | 2.2, 2.5, 2.7 | 4 | UI, +NAME |
| US-2.10 | vergabe-protokoll | Vergabe-Protokoll (Zuordnung, Entzug, Ablehnung; nur Backend, keine Einsicht) | klein | B | 2.7 | 4 | S-AUTH |
| US-2.11 | mandant-umbenennen | Mandant umbenennen | klein | B+F | 2.9 | 5 | UI, +NAME, +NV |
| US-2.12 | manager-zuordnen | Manager einem Mandanten zuordnen, Liste der Manager (Administrator), Leserolle mitvergeben; **Muster Zuordnung, ausführlich** | groß | B, F, R | 2.7, 2.9, 2.10 | 5 | UI, +NV |
| US-2.13 | manager-entziehen | Manager entziehen (Leserolle bei letzter Manager-Berechtigung mitentziehen) | klein | B+F | 2.12 | 6 | UI, +NV |
| US-2.14 | meine-mandanten | Meine Mandanten und Mandantenkontext (Manager/Prüfer); fremde Mandanten wirken „nicht vorhanden“ | groß | B, F, R | 2.5, 2.12 | 6 | UI, +NV |
| US-2.15 | pruefer-zuordnen | Prüfer zuordnen, Liste der Prüfer (Manager); nur Rolle Prüfer, Protokoll; Benutzerauswahl im Kontext des Managers | groß | B, F, R | 2.7, 2.10, 2.14 | 7 | UI, +NV |
| US-2.16 | pruefer-entziehen | Prüfer entziehen | klein | B+F | 2.15 | 8 | UI, +NV |
| US-2.17 | kategorien-anlegen-liste | Kategorien anlegen und auflisten (Schema je Mandant); **Muster Schema-Pflege, ausführlich** | groß | B, F, R | 2.14 | 7 | UI, +NAME |
| US-2.18 | kategorie-umbenennen | Kategorie umbenennen | klein | B+F | 2.17 | 8 | UI, +NAME, +NV |
| US-2.19 | pruefmerkmaltypen-anlegen-liste | Prüfmerkmaltypen mit Einheit anlegen und auflisten | klein | B+F | 2.17 | 8 | UI, +NAME |
| US-2.20 | pruefmerkmaltyp-aendern | Prüfmerkmaltyp umbenennen, Einheit ändern | klein | B+F | 2.19 | 9 | UI, +NAME, +NV |
| US-2.21 | pruefobjekte-anlegen-liste | Prüfobjekte (genau einer Kategorie) anlegen und auflisten | klein | B+F | 2.17 | 9 | UI, +NAME |
| US-2.22 | pruefobjekt-umbenennen | Prüfobjekt umbenennen (Kategorie bleibt) | klein | B+F | 2.21 | 10 | UI, +NAME, +NV |
| US-2.23 | zuordnung-gewichtung | Prüfmerkmaltyp einer Kategorie zuordnen, Gewichtung 1 bis 10 setzen/ändern, auflisten | groß | B, F, R | 2.17, 2.19 | 9 | UI, +NV |
| US-2.24 | pruefmerkmale | Prüfmerkmale eines Prüfobjekts: anlegen, optionaler Maximalwert (ganzzahlig ≥ 1) ändern, entfernen | groß | B, F, R | 2.21, 2.23 | 10 | UI, +NV |
| US-2.25 | zuordnung-entfernen | Zuordnung Typ–Kategorie entfernen (blockiert durch Prüfmerkmale; Objekte benannt) | klein | B+F | 2.24 | 11 | UI, +REF, +NV |
| US-2.26 | pruefobjekt-loeschen | Prüfobjekt löschen (Fachkaskade auf seine Prüfmerkmale, mit Bestätigung); **erster Beleg Löschmuster** | klein | B+F | 2.24 | 11 | UI, +REF, +NV |
| US-2.27 | kategorie-loeschen | Kategorie löschen (blockiert durch Prüfobjekte; Zuordnungen werden mitgelöscht) | klein | B+F | 2.25, 2.26 | 12 | UI, +REF, +NV |
| US-2.28 | pruefmerkmaltyp-loeschen | Prüfmerkmaltyp löschen (blockiert durch Zuordnungen; Kategorien benannt) | klein | B+F | 2.25 | 12 | UI, +REF, +NV |
| US-2.29 | mandant-loeschen | Mandant löschen nur wenn leer (Administrator); Zuordnungen und Leserolle der nur hier verwaltenden Manager werden aufgeräumt | klein | B+F | 2.7, 2.13, 2.16, 2.27, 2.28 | 13 | UI, +REF, +NV |
| US-2.30 | rauchtest-demo-e2 | Rauchtest-Abschnitt und README-Demo E2 (Demo-Skizze der Roadmap, Gegenprobe) | klein | R (+ Doku) | alle | 14 | – |

Anzahl: **29 aktive Stories** (6 Enabler, 23 fachlich; 8 groß, 21 klein); US-2.8 ist entfallen (K13), die ID bleibt vergeben.

## Wellen (parallelisierbare Gruppen)

W1: 2.1 ∥ 2.2 ∥ 2.3 · W2: 2.4 ∥ 2.5 · W3: 2.6 ∥ 2.7 · W4: 2.9 ∥ 2.10 · W5: 2.11 ∥ 2.12 · W6: 2.13 ∥ 2.14 · W7: 2.15 ∥ 2.17 · W8: 2.16 ∥ 2.18 ∥ 2.19 · W9: 2.20 ∥ 2.21 ∥ 2.23 · W10: 2.22 ∥ 2.24 · W11: 2.25 ∥ 2.26 · W12: 2.27 ∥ 2.28 · W13: 2.29 · W14: 2.30. (2.8 entfallen, K13.)
Konfliktstellen innerhalb einer Welle: Sprachdatei, Routen, Flyway-Versionsnummern (siehe Fragen; V3 bleibt unbesetzt).
**Kritische Reihenfolge:** 2.1 → 2.4 → 2.9 → 2.12 → 2.14 → 2.17 → 2.19 → 2.23 → 2.24 → 2.26 → 2.27 → 2.29 → 2.30 (13 Schritte); 2.6, 2.7 (vor 2.9 und 2.12 fertig), 2.10 und 2.2/2.3/2.5 laufen daneben.

## Begründung

1. Enabler zuerst, weil E2 viele Routen und Formulare bringt (Vorarbeiten A4); 2.6 (Sicherheitskontext) vor allen fachlichen Backend-Stories, damit nur einmal angefasst wird.
2. Rechte-Bootstrap und Mandant getrennt (2.7/2.9): Bootstrap ist unabhängig prüfbar (Vertragstest, Idempotenz, fail-open-Absicherung) und blockiert keine UI.
3. Je Entität zwei bis drei Stories (Anlegen+Liste, Ändern, Löschen); Löschen mit Abhängigkeit steht hinter den Stories, die die abhängigen Daten erst erzeugen, weil sonst die Blockade nicht prüfbar ist (daher 2.25 bis 2.29 gesammelt hinten).
4. Mandant löschen kommt zuletzt: „leer“ ist erst prüfbar, wenn alle Schema-Inhalte existieren; Rechte-Zuordnungen von Managern/Prüfern blockieren nicht (sonst sperrt der Administrator sich selbst aus, er hat kein Prüferrecht).
5. Manager- und Prüfer-Zuordnung stehen vor dem Schema, weil nur der Manager Fachdaten pflegt (Rollenmodell); der Mandantenkontext (2.14) ist Zugangsweg für alle späteren Schema-Seiten.
6. Eine Story je Muster ausführlich (2.9, 2.12, 2.17), alle Folgestories schlank mit Kennungen; Migration je Story nur für ihre Tabellen.

## Annahmen des Product Owners (korrigierbar)

- Ein Prüfobjekt ändert seine Kategorie nach dem Anlegen nicht (sonst würden Prüfmerkmale ungültig); der Weg ist löschen und neu anlegen.
- Ein Mandant darf vorübergehend ohne Manager sein; der Administrator ordnet neu zu.
- Ein Manager, der durch Vererbung ebenfalls Prüfer ist, steht in der Prüferliste mit Hinweis „über Rolle Manager“ und ist dort nicht entziehbar.
- Der Administrator sieht keine Schema-Daten (kein Fachrecht); Ablehnungen durch die Anwendungsregeln erscheinen als verständliche Meldung.
- Durch die Leserolle (K13) sehen Manager die Anmeldenamen aller Benutzer des Systems, auch solcher anderer Mandanten; Datenschutz vom Auftraggeber zu bestätigen (US-2.15).

## Fragen an @architect (max. 8)

1. Wann entsteht die Schema-Zeile je Mandant (mit 2.9 oder erst mit 2.17)? Wirkt auf den Tabellenschnitt der Migrationen.
2. Flyway-Versionsnummern bei parallelen Stories: feste Vorabvergabe je Story (V2 Rechte-Kennungen, V4 Mandant, V5 Protokoll …) oder Reihenfolge nur seriell? V3 (früher Verzeichnis) bleibt unbesetzt: Lücke zulässig oder umnummerieren?
3. Mandantenadresse und Navigation: Wie identifiziert die Adresse den Mandanten, ohne technische IDs in der Oberfläche? Ist „Mandant → Prüfer, Kategorien, Prüfmerkmaltypen, Prüfobjekte“ in höchstens zwei Ebenen darstellbar?
4. Rechte beim Löschen eines Mandanten (2.29): Kann die Bibliothek alle Zuordnungen am Objekt kompakt entfernen, und wie wird bei Teilausfall kompensiert (auch die Leserolle der nur hier verwaltenden Manager)?
5. Leserolle (2.7, 2.12, 2.13, 2.29): Liefert `getUsers` einem Benutzer mit nur `SECURITY_USER_READ` alle Benutzer (Vertragstest 2.7 AC10)? Wie wird bei jeder Zuordnung idempotent sichergestellt, wie über die Mandate des Benutzers gezählt (Wettlauf Zuordnen/Entziehen), und wie läuft der Teilausfall (erst Berechtigung, dann Rolle; Wiederanlauf)? Anpassung von `design.md` (Tabelle `user_directory`, Abschnitt 2.2 entfallen).
6. Bootstrap (2.7): Idempotenz beim Neustart und Reihenfolge Mandant anlegen → gesichertes Objekt registrieren → Rechte; Fehlerfall zwischen Datenbank und Bibliothek (Kompensation)?
7. Wettlauf und Versionsprüfung bei Umbenennen und Löschen: einheitlicher Fehlercode und Meldung (Katalog S-NICHT-MEHR-VORHANDEN erweitern?).
8. Paralleles Frontend: Aufteilung von Sprachdatei und Routen je Fachbereich (2.5 so zuschneiden, dass je Feature eine eigene Datei entsteht?).

## Klärungen vor Umsetzungsbeginn (Orchestrator-Entscheidungen, korrigierbar)

Bei der Ausarbeitung der 30 Stories blieben Widersprüche und Lücken gegenüber `design.md` und dem Katalog. Entscheidungen, damit die Umsetzung nicht stockt:

| Nr. | Frage | Entscheidung | Wirkt auf |
|---|---|---|---|
| K1 | 403 (Katalog S-AUTH) oder 404 (`design.md` 2.4) für fremde Mandanten | **404 `CLIENT_NOT_FOUND`** bei Mandanten-Routen ohne Recht (kein Existenz-Orakel); **403 `FORBIDDEN`** bei reinen Administrator-Routen für Nicht-Administratoren. Katalog S-AUTH um diese Unterscheidung ergänzen (Änderungshistorie) | 2.9, 2.12 bis 2.29 |
| K2 | `/` und `\` in Namen | verboten (Adresse enthält den Namen) | 2.9, 2.17 bis 2.22 |
| K3 | Mandant „new“ kollidiert mit `/clients/new` | Name `new` (und weitere Routenwörter) ist reserviert, Fehler wie bei ungültigem Namen | 2.9 |
| K4 | Protokollfehler verhindert die Zuordnung? | **Nein.** Die Bibliothek hat den Erfolg bereits auditiert; ein Fehler beim Protokolleintrag wird als Fehler geloggt (ohne Geheimnisse) und der Vorgang gemeldet, nicht zurückgerollt | 2.10, 2.12, 2.15 |
| K5 | „Administrator nicht als eigener Manager“ | weite Lesart wie 2.12: Der Administrator (Rolle) darf auf keinem Mandanten Manager sein | 2.12 |
| K6 | Lesezugriff Prüfer auf Schema in E2 | nein (403/404 laut K1); Prüfer sehen in E2 nur „Meine Mandanten“ | 2.14, 2.17 ff. |
| K7 | Maximalwert-Obergrenze 1.000.000 im Design | beibehalten (Schutz vor Überlauf), in der UI als Grenze benannt | 2.24 |
| K8 | Fehlende Codes (Typ fehlt/nicht zugeordnet, Wert nicht ganzzahlig, `USERNAME_UNKNOWN` 422 gegen `USER_NOT_FOUND` 404) | Der Architekt ergänzt `design.md` vor dem Start von 2.23 bzw. 2.12; bis dahin gelten die Annahmen in den Stories | 2.12, 2.23, 2.24 |
| K9 | `CLIENT_NOT_EMPTY` mit Namen, aber Administrator ohne Fachrecht | Der Administrator erhält nur Anzahlen je Art, keine Namen | 2.29 |
| K10 | 2.4 fehlt als Abhängigkeit von 2.9 | ergänzen | 2.9 |
| K11 | Wettlauf beim Löschen (unregister, dann Zeile) | Der Architekt klärt Ablauf und Wiederanlauf in `design.md` vor 2.29 | 2.29 |
| K12 | Erster Beleg `S-LOESCHEN-REFERENZ` | 2.25 (nicht 2.26), laut `design.md` | 2.25 |
| K13 | Benutzerauswahl für Manager und Administrator (Auftraggeberentscheidung 2026-12-06) | **Kein Benutzerverzeichnis der Anwendung (US-2.8 entfällt: keine Tabelle `user_directory`, kein `V3`, kein Abgleich, keine Kompensation).** Jeder Manager erhält auf der Wurzel (SecuritySystem) die schmale Rolle „User Directory Reader“ (nur `SECURITY_USER_READ`; Fachbegriff nie in der Oberfläche). Die Bibliothek (`getUsers`/`getUser`) liefert dem Manager alle Benutzer; die Anwendung gibt nur Anmeldenamen weiter und blendet technische Konten (`security_admin`) aus. Der Administrator vergibt die Rolle bei jeder Manager-Zuordnung idempotent (erst Berechtigung, dann Rolle; Wiederanlauf bei Teilausfall) und entzieht sie, wenn die letzte Manager-Berechtigung des Benutzers entfällt (Zählung über die Mandate des Benutzers, auch beim Mandant-Löschen). Auswahl für Prüfer-Zuordnung (Manager) und Manager-Zuordnung (Administrator) kommt aus `getUsers` im Kontext des Akteurs; ein Manager ohne Rolle erhält einen klaren Fehlerzustand statt leerer Auswahl. Hintergrund: `spike-rollenvergabe.md` Abschnitt 8, `design.md` anzupassen | 2.7, 2.8, 2.12, 2.13, 2.15, 2.16, 2.29 |

**Länge der Stories:** Die schlanken Stories liegen bei 36 bis 64 Zeilen (Muster 2.9: 71, 2.17: 64) gegen 73 bis 100 Zeilen von US-1.4 (inkl. Verifikation). Die Zielmarke „ca. 45“ wird bei Folgestories überschritten, weil jede Kennung eine Prüfzeile braucht; das ist die ehrliche Messgröße für A2 (Auswertung nach drei Stories, A6).