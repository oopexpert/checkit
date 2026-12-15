# R6: Tempo-Massnahmen nach Vorgehensprüfung (2026-12-14/15)

Anlass: Auftraggeber bat um kritische Prüfung des Vorgehens auf unnötige Schleifen sowie vereinfachbare Test- und Entwicklungsmethoden, ohne die Qualität zu mindern. Quellen der Befunde: `git log` seit 2026-12-13 (49 Commits), `docs/workflow/R5-retrospektive-e4/retrospektive.md`, `docs/workflow/UX1-feinschliff/offene-punkte.md`, eigene Messung der Frontend-Suite am 2026-12-14. Die Hochrechnungen sind Hypothesen, keine Messungen.

## 1. Basislinie (vor den Maßnahmen)

| Größe | Wert | Beleg / Unsicherheit |
|---|---|---|
| Frontend-Suite `npm test` | 94 s und 95 s (874 Tests), Summe aller Dateisekunden 219 s | eigene Läufe 2026-12-14; unter Last schwankend |
| `registry.test.tsx` | 53,5 s (26 Tests), längste Einzeldatei | JSON-Reporter |
| `AGENTS.md` | 47.173 Zeichen | Dateigröße |
| Volllauf Rauchtest | 376 bis 378 s (Altlauf 187 Schritte, Datenabschnitte 106 bis 108) | UX1-Protokoll, 2026-12-14 |
| Volllaufversuche UX1 (2 Tage) | ca. 11, davon ca. 5 rot, kein roter Lauf mit Produktfehler im Altlauf | aus der Doku gezählt, nicht aus Logdateien |
| Gegenproben vom Entwickler geliefert | 0 von 3 Runden | UX1-Protokoll |
| Sporadische Rotstellen ohne Ursache | 3 (US-3.4, US-3.5, US-4.21) | UX1-Protokoll |
| Nicht gemessen | Backend-Suite, Zeit je Phase, Token-Kosten | |

## 2. Maßnahmen, Stand und Abnahmekriterium

| Nr. | Maßnahme | Stand | Abnahmekriterium |
|---|---|---|---|
| M1 | `registry.test.tsx` in fünf Dateien teilen, Abdeckungswächter | umgesetzt | 26 Tests und 30 `runAxe`-Aufrufe wie vorher; Gegenprobe rot an der erwarteten Assertion (Überschrift `Prüfprofil anlegen`, Datei `registry-profiles.test.tsx`); Suite-Dauer gegen 94 s |
| M2 | `AGENTS.md` kürzen, Lehren nach `docs/lehren/` mit `INDEX.md` | umgesetzt, 29.691 Zeichen (Ziel ca. 14.000 nicht erreicht: Teststrategie, Git, Architektur und Shell belegen allein ca. 15.000) | keine Regel verloren (Prüfliste `docs/lehren/INDEX.md`); Widersprüche zu `npm run sandbox` und den zwei Rauchtest-Wegen klargestellt |
| M3a | `smoke-scope.ps1` (Pfadregel Altlauf) mit Test | umgesetzt, `Ergebnis: 28/28 Faelle OK` | im Zweifel `full`; gemeinsame CSS-Datei = full |
| M3b | `run-isolated.ps1 -Scope auto|full|data` | `auto` und `data` fallen auf `full` zurück bzw. werden abgelehnt, weil `--data-only` im frischen Stack nicht lauffähig ist (siehe Abschnitt 4) | Sperre entfällt erst nach Korrektur von `sections/aufraeumen-datenbasis.mjs` |
| M3c | `verify-story.ps1`: ein Beleg je Story | umgesetzt; echter Lauf mit `-Backend`: `VERIFY: GRUEN`, 879 Frontend-Tests, 369 Backend-Tests | Rot-Pfad an Attrappe geprüft (`VERIFY: ROT (tests)`) |
| M3d | `counterproof-old-state.ps1`: Gegenprobe gegen den alten Stand | umgesetzt, Dateihandhabung `Ergebnis: 20/20 Faelle OK`; echter Lauf gegen den Dev-Stack steht aus | erste echte Anwendung in der nächsten UI-Story |
| M4 | Testdaten-Namen als Konstanten in `dataset/schema.mjs`, 116 Ersetzungen in den E4-Abschnitten | umgesetzt; Beleg: alle aufgelösten Zeichenketten identisch (8 Dateien), Gegenprobe `7 Datei(en) mit Abweichung` | Umbenennung künftig an einer Stelle; Altlauf-Abschnitte (E2/E3) bewusst nicht umgestellt |
| M5 | Sporadische Rotstellen (US-3.4, US-3.5, US-4.21) sechsmal wiederholen und beheben | offen | Regel steht in `AGENTS.md` ("Sporadisches Rot") |
| M6 | Sitzung wiederverwenden, Screenshot vor UI-Umsetzung, eine Entscheidungstabelle je Runde | Regeln in `AGENTS.md` aufgenommen, noch nicht erprobt | Auswertung nach der nächsten UI-Runde: Zahl der Umbauten nach Entscheidung |

## 3. Nebenbefunde der Umsetzung

- `CheckSummaryPage.test.tsx` "sendet bei Doppelklick nur einmal und fokussiert ...": einmal rot im Gesamtlauf, einzeln 3 von 3 grün. Ursache: Fokus-Assertion ohne Warten. Behoben mit `waitFor(() => expect(heading).toHaveFocus())`. Der Test lief danach einzeln grün (10/10); eine Wiederholung unter Last steht aus.
- Der Entwickler des Skript-Auftrags berichtet zwei rote Frontend-Läufe unter Last (`CheckOverview.test.tsx` "200 Prüfobjekte", Zeitlimit 5000 ms). Nicht untersucht; Kandidat für M5.
- `mvn` an der Repo-Wurzel löscht `frontend\node_modules` (frontend-maven-plugin). `verify-story.ps1` startet Maven daher in `backend`. Regel steht in `AGENTS.md`.
- Die Namens-Konstanten ändern den `datasetHash` des Abzugs; der Abzug wurde mit `scripts\smoke\seed.ps1` neu erzeugt (Exit 0, 195 s) und `verify-dataset.mjs` ist grün (`Datenbasis in Ordnung`).
- `smoke.mjs --data-only --basis-restored --admin-changed` gegen den Dev-Stack gab keine Ausgabe und keinen Schritt. Nicht untersucht.

## 4. `--data-only` im frischen Stack: was fehlt

Nach Bericht des Entwicklers in `scripts/smoke/sections/aufraeumen-datenbasis.mjs`: (1) im Seed-Weg ist der Datenbank-Container fest `checkitdev-db-1` statt `<Projekt>-db-1` (der Abzug käme aus der Dev-Datenbank und überschreibt `snapshots\basis.dump`), (2) `validateSnapshot` und `restoreBasisSnapshot` werden im Datenmodus nie benutzt (immer Seed, ca. 80 s statt Restore ca. 20 s), (3) mit `--basis-restored` ruft die Phase `verify-dataset.mjs` ohne `--api` auf. Der Entwickler hat es nicht halb gebaut. Die Beobachtung der leeren Ausgabe oben ist ein weiterer, unabhängiger Hinweis. Eigene Story, nicht Teil von R6.

## 5. Messung nach den Maßnahmen

**Volllauf im frischen Docker-Stack, zwei Läufe (nach M1 bis M4, mit neuem Abzug):**

| Lauf | Ergebnis | Vortest | Altlauf | Datenbasis | Datenabschnitte |
|---|---|---|---|---|---|
| 1 (mit Image-Build, Dev-Stack lief parallel) | 309/309, 401,8 s | 5 s | 187/187, 229 s | 1/1, 7 s | 115/115, 161 s |
| 2 (mit Aufzeichnung `--record-api`) | 309/309, 412,3 s | 5 s | 187/187, 236 s | 1/1, 7 s | 115/115, 164 s |

Basislinie 376 bis 378 s: **keine Verbesserung der Volllaufzeit** (+6 bis +9 %). Das war zu erwarten: M1 bis M4 zielen auf die Runden zwischen den Volllaeufen, nicht auf den Volllauf. Die Abweichung liegt im Rahmen der Schwankung (zwei Laeufe, parallel laufender Dev-Stack in Lauf 1); eine Ursache wurde nicht untersucht.

**Versuch "API-Aufrufe aufzeichnen" (Lauf 2; Idee anschliessend vom Auftraggeber verworfen, der Aufzeichnungscode ist wieder entfernt):** 2280 Aufrufe (2216 aus der Oberfläche, 64 aus dem Node-ApiClient), nur Methode, Pfad, Status, Schritt, Dauer. Zuordnung: Aufrufe ausserhalb eines Schritts zählen zum zuletzt begonnenen Schritt; "Aufbau" in der Tabelle unten ist nach dem Schrittnamen geschätzt (vorbereiten, anlegen, bereinigt), nicht gemessen.

| Anteil an der Altlaufzeit (191 Schritte, 238,9 s) | Schritte | Zeit | Anteil |
|---|---|---|---|
| Schritte mit Anmeldung (`POST /api/auth/login`, Passwort-Hash) | 26 | 98,2 s | 41 % |
| Schritte, deren Name auf Datenaufbau deutet | 27 | 65,4 s | 27 % (davon ohne Anmeldung 22 Schritte, 32,2 s) |
| Schritte mit Schreibaufruf, Name ohne Aufbau-Hinweis (die geprüfte Aktion selbst) | 80 | 123,0 s | 52 % |
| Schritte ganz ohne Schreibaufruf (reine Oberflächenprüfung) | 87 | 54,5 s | 23 % |

(Die Gruppen überlappen sich; die Anmelde-Schritte sind teils auch Aufbauschritte.) Schreibaufrufe im Altlauf: 263, davon rund 190 Anlegen (Mandant 16, Kategorie 20, Prüfmerkmaltyp 38, Profil 18, Prüfobjekt 16, Qualitätsmerkmaltyp 16 usw.), 45 Anmeldungen.

**Schlüsse (Hypothesen, nicht umgesetzt):**
1. Ein Abspielen der Aufzeichnung statt des Browsers würde die 52 % und 23 % streichen, also genau die Oberflächenprüfung, die echte Mängel gefunden hat (R5, F6). Abgelehnt.
2. Die Umstellung der Altlauf-Abschnitte auf die Datenbasis kann höchstens die Aufbauschritte sparen: obere Grenze ca. 65 s von 412 s (16 %), realistisch weniger, weil manche dieser Schritte die Anlege-Oberfläche selbst prüfen. Die Aufzeichnung liefert die Vorlage dafür (welcher Abschnitt legt welche Objekte an), nicht den Zeitgewinn.
3. ~~Größerer Hebel: die Passwort-Hash-Berechnung (41 %)~~ **Korrigiert nach der Hash-Analyse (Abschnitt 5b):** Die 41 % sind die Zeit ganzer Schritte, in denen auch angemeldet wird (samt aller Oberflächenaktionen dieser Schritte), nicht die Hash-Zeit. Der Hash kostet gemessen ca. 65 bis 70 s von rund 380 bis 410 s (ca. 16 %).
4. Aufzeichnung der API-Aufrufe als Wiedergabe gegen das Backend (Rückkopplung des Backend-Entwicklers): **verworfen** (Auftraggeber, 2026-12-15). Begründung: In den Protokollen von E2 bis UX1 ist kein Backend-Fehler belegt, der erst im Volllauf über die Oberfläche auffiel (die späten Funde lagen im Frontend und im Skript; Backend-Fehler fanden Slice-Test und Review). Die Aussage beruht auf einer Textsuche, nicht auf einer Einzelprüfung jeder Story. Offen bleibt die Frage nach der Wartezeit des Backend-Entwicklers (Slice-Lauf ca. 30 bis 60 s, nicht gemessen; Integrationstests ca. 10 Minuten).
5. Aufzeichnung als Vertragsprüfung für die Fakes bleibt als Idee für eine eigene kleine Story, mit Antworten aus den HTTP-Slice-Tests statt aus dem Volllauf; nicht begonnen.

## 5a. Umstellung der Selbstaufbau-Abschnitte (bisher "Altlauf") auf Phase 3

Vorgehen (Auftraggeber, 2026-12-15): in Abschnitten denken, E3 zuerst, ein Abschnitt je Auftrag. Reihenfolge und Zuschnitt nach `docs/workflow/E4-pruefung/umbau/analyse-b1.md` (Zeilennummern dort veraltet; Abschnitte liegen jetzt in `scripts/smoke/sections/e3-*.mjs`).

| Nr | Abschnitt | Ergebnis | Belege |
|---|---|---|---|
| 1 | `US-3.10 Mandantengrenze Prüfprofile` (jetzt `sections/e3-mandantengrenze.mjs`, Phase 3, Konto anna) | Fremdmandant `Freigabe Fremd` aus der Datenbasis statt Anlegen/Löschen per Administrator, vier Anmeldewechsel entfallen, nur lesend; neue Positivkontrolle `US-3.10 Mandantengrenze Eigener Mandant sichtbar` (Klinik Nord). Keine Änderung an `dataset/`, Abzug bleibt gültig. | Teilläufe 2/2 (zwei Läufe ohne frische Basis); Abschnittszeit ca. 2 s statt 5,5 s; Volllauf im frischen Docker-Stack 310/310, 388,6 s (Altlauf 186 Schritte, 220 s; Datenabschnitte 117, 157 s). Gegenproben: Sollwert verfälscht (beide Schritte rot an der erwarteten Assertion); Backend-Gegenprobe 2 der README (`ClientContextResolver.forMember`, `role == null` ersetzt durch `MANAGER`): Negativschritt rot (`Zeitlimit: Prüfprofiladresse des fremden Mandanten zeigt Nichtvorhanden`), Positivkontrolle grün, Original wiederhergestellt (Hash gleich), 2/2 grün. || 2 | Rollen- und Berechtigungsschritte: sechs Selbstaufbau-Schritte (`US-3.10 Prüfer und Administrator ohne Prüfprofile`, `US-3.10 Administrator ohne Prüfprofile`, `US-3.10 Manager ernennt keinen Manager`, `Prüfer ohne Pflegefunktionen`, `Administrator ohne Fachdaten`, `Manager ernennt keinen Manager`) jetzt `sections/e3-rollen.mjs`, Phase 3, Präfixe `Rollen anna `, `Rollen ben `, `Rollen admin ` (11 Schritte, nur lesend). `ben` wird im Selbstaufbau-Lauf nicht mehr per Oberfläche angelegt. Jede (Rolle, Route/Aktion)-Aussage bleibt mindestens einmal, gestrichen wurden nur wortgleiche Wiederholungen (Administrator-Profilliste dreimal, Manager-POST zweimal); je Konto Positivkontrollen. Abgedeckt bleiben die Interaktionen Benutzer anlegen (`e2-benutzer-manager.mjs:23-30`), Prüfer per Combobox zuordnen (`e2-pruefer-demo.mjs:62-76`) und Erstanmeldung mit Passwortwechsel (`e2-benutzer-manager.mjs:211-232`, bisher nur für die Managerrolle belegt; das Flag hängt am Benutzer, aus dem Code abgeleitet). | Teilläufe 4/4 (anna), 4/4 (ben), 3/3 (admin), mehrfach ohne frische Basis; Volllauf im frischen Docker-Stack **315/315, 377,8 s** (Altlauf 180 Schritte, 202 s statt 220 s; Datenabschnitte 128, 164 s); entfernte Schritte zusammen 17,5 s, neue Schritte 8,1 s. Gegenproben: Sollwert (beide Probe rot an der erwarteten Assertion, wiederhergestellt, grün); Backend-Guard `ClientContextResolver.requireAdministratorRole` entfernt: `Rollen anna Manager-POST liefert 403` rot (`erhielt 503 RIGHTS_SETUP_UNAVAILABLE`, die Rechteprüfung der Bibliothek greift als zweite Schicht); `ben` per API zum Manager von Klinik Nord gemacht: `Rollen ben Kategorien gesperrt` rot (Seite zeigt Kategorien), danach Basis neu eingespielt und alle neuen Abschnitte grün. **Entfernen von `forManager` (Backend) allein machte den ben-Schritt NICHT rot**: `ben` ist zusätzlich durch die Rechteprüfung der Sicherheitsbibliothek gesperrt (zwei Schichten); diese Probe traf eine redundante Absicherung und zählt nicht. |
| 3 | `US-3.6 Löschblockaden durch Prüfprofile` (jetzt `sections/e3-profilsperre.mjs`, Phase 3, Konto anna, 3 Schritte, nur lesend) | Neuer Mandant `Profile Sperre` in der Datenbasis (`dataset/profilsperre.mjs`: Kategorie `Löschprobe`, Typ `Sperrmerkmal`, Profil `Blockade` mit gesetzter Zelle), Abzug neu erzeugt (459 API-Aufrufe, verify grün). Die Daten werden nicht mehr per `fetch` angelegt; Zuordnungs- und Kategorieblockade, Fokus, genau ein DELETE, 320 px bleiben; neue Positivkontrolle (Dialog zeigt vor der Bestätigung nur den Standardtext). Die frühere zweite Hälfte (Mandant mit einem Profil als Administrator löschen, vier Anmeldewechsel) entfällt: abgedeckt durch `aufraeumen-datenbasis.mjs` (`assertClientDeleteCounts` mit echter Profilzahl, hier 1; die Einzahl hängt an der gelesenen Zahl, solange Klinik Nord genau ein Profil hat) und `e4-versionierung.mjs` US-4.6 (ein DELETE 204, Mandant weg). | Teilläufe 3/3 viermal (davon zwei ohne frische Basis); Volllauf im frischen Docker-Stack **317/317, 306,5 s** (Selbstaufbau-Lauf 179 Schritte, 164 s; Datenabschnitte 131, 133 s); alter Schritt 5,8 s, neuer Abschnitt ca. 5,7 s inklusive Positivkontrolle und Kategorieschritt. Gegenproben: Sollwerte (G1 Einleitungstext, G2 Fokus) rot an der erwarteten Assertion; README-Gegenprobe 1 (Blockadedialog schließt sich, Frontend): rot an `Zuordnungsdialog nennt das Prüfprofil`; Backend (`CategoryTypeService.remove`, Profilnamen leer): ebenfalls rot an `Zuordnungsdialog nennt das Prüfprofil`; beides wiederhergestellt (Hash gleich), danach 3/3 grün. Die Blockade selbst liegt im Fremdschlüssel der Datenbank; der Dienst liefert nur die Namen. |

**E3-Kette als Bündel (Auftraggeber: "die Kette der E3-Abschnitte als Bündel angehen", 2026-12-15), Welle 1: US-3.11, US-3.9, US-3.8, US-3.7**

| Nr | Abschnitt | Ergebnis |
|---|---|---|
| 4 | `US-3.11 Dezimal-Standardmenge` (`sections/e3-dezimal.mjs`, 5 Schritte) | Mandant `Profile Dezimal`: Prüfobjekt A leer (Anlegen 12,5, Fehlerpfad Punkt), B mit vorbelegtem Prüfmerkmal 12,5 (Ändern auf 7,125). Gemeinsames Datenmodul `dataset/profilkette.mjs` für alle vier Abschnitte, Seed um optionale `cells` je Profil erweitert (abwärtskompatibel). |
| 5 | `US-3.9 Prüfprofil löschen` (`e3-profil-loeschen.mjs`, 4 Schritte) | Mandant `Profile Loeschen` (`Kaskade`, `Nichtmehr`); 404-Rennen und die Prüfung "Name nach Löschen wiederverwendbar" bleiben (Backend-Vertrag nur durch Fake-Slice-Test belegt); neue Positivkontrolle. |
| 6 | `US-3.8 Qualitätsmerkmaltyp löschen` (`e3-qualitaetstyp-loeschen.mjs`, 2 Schritte) | Mandant `Profile Typ Loeschen` (`Blockiert` mit Zelle, `Frei`). |
| 7 | `US-3.7 Notwendige Bewertungen` (`e3-vorschau.mjs`, 2 Schritte) | Mandant `Profile Vorschau` (`Vorschau Leer`, `Vorschau Klick`; `Vorschau Voll` ungenutzt, kann entfallen). |

Messung: Volllauf im frischen Docker-Stack **326/326, 309,3 s** (Selbstaufbau-Lauf 175 Schritte, 157 s; Datenabschnitte 144, 143 s) gegen 317/317, 306,5 s davor: +9 Schritte, +2,8 s. Die vier Abschnitte brauchen im Docker-Lauf zusammen ca. 10 s gegen ca. 9,4 s alt; die im Teillauf am Vite-Dev-Server gemessenen Zeiten (z. B. 12,9 s für US-3.9) waren deutlich länger und kein Maß für den Volllauf. Ein Zeitgewinn entsteht hier nicht; der Nutzen ist die Entkopplung (Teillauf je Abschnitt ohne Kette, weniger Anlegen per `fetch`). Gegenproben (Sollwerte, je rot an der erwarteten Assertion, wiederhergestellt): US-3.11 (Fehlermeldung, 7,125), US-3.9 (Dialogzahl, 404-Text), US-3.8 (Alert-Trennzeichen, Zähler), US-3.7 (Leerzustandstext, Bewertungszahl). Zweite Läufe nach frischer Basis: US-3.11 und US-3.9 ja, US-3.8 und US-3.7 nur durch den Volllauf (der Entwickler erreichte sein Laufbudget).

**Welle 2: US-3.5, US-3.4, US-3.3**

| Nr | Abschnitt | Ergebnis |
|---|---|---|
| 8 | `US-3.5 Matrix` (`e3-matrix.mjs`, 2 Schritte: Tabs/Zähler/Setzen/Persistenz/320 px, Konflikt 409) | Mandant `Profile Matrix` (`dataset/profilmatrix.mjs`); Altlauf: 6 Schritte, 5 Navigationen, 5 `fetch`-Anlagen -> 2 Schritte, 3 Navigationen, 1 `fetch` (das bewusste 409-Rennen). |
| 9 | `US-3.4 Qualitätsmerkmaltyp umbenennen` (`e3-typ-umbenennen.mjs`, 2 Schritte) | Mandant `Profile Typ Umbenennen`; `Krümelfrei` wird verbraucht (heißt danach `KRÜMELFREI`), Abbrechen/Duplikat verbrauchen nichts. |
| 10 | `US-3.3 Qualitätsmerkmaltyp anlegen` (`e3-typ-anlegen.mjs`, 2 Schritte) | Mandant `Profile Detail`; `Anlegeprofil` (ohne Typen) wird verbraucht, `Öl & Wasser` nur lesend. |

Messung: Volllauf im frischen Docker-Stack **316/316, 312,0 s** (Selbstaufbau-Lauf 159 Schritte, 149 s; Datenabschnitte 150, 153 s); der erste Lauf der Welle (315/316, 315,4 s) war an der sporadischen Stelle rot (unten). Gegenproben (Sollwerte): je zwei je Abschnitt, rot an der erwarteten Assertion, wiederhergestellt.

**Sporadische Stelle `US-3.4 ... Fokus auf dem umbenannten Typ` (M5, zweites Auftreten): Ursache behoben.** Im Docker-Stack: Volllauf 1 von 1 und Wiederholung 1 von 6 rot (zusammen 2 von 7), jeweils nach sichtbarem Marker "Umbenannt" ohne Fokus. Frontend-Mangel, kein Skriptfehler: `ProfileDetailPage` setzt beim erneuten Laden `types` kurz auf `undefined`; die Liste verschwindet, das fokussierte Marker-Element wird entfernt, der Fokus fällt auf `body`. Reproduktion im jsdom-Test (vorher rot: Fokus auf `<body>`), Korrektur in `QualityElementTypesSection.tsx` (umbenannter Eintrag bleibt beim erneuten Laden im lokalen Zustand; Fokus wird nur wiederhergestellt, wenn er auf `body` gefallen ist, überschreibt also keine Tastatur-/Dialogbedienung). Gegenprobe (Korrektur entfernt: Test rot), Frontend 880/880, Typecheck, Build grün. Beleg im echten Stack nach Neubau: Volllauf 316/316 (312,0 s) und **12 von 12 Wiederholungen grün**. Der echte Browser-Auslöser ist damit nicht einzeln bewiesen (der Test bildet den Fehlerpfad nach), aber die Rate fiel von 2 von 7 auf 0 von 13.
**Welle 3: US-3.10 Reise (Klinik-Nord-Reise des Altlaufs)**

| Nr | Abschnitt | Ergebnis |
|---|---|---|
| 11 | Seed und Datenmodul (`dataset/profilreise.mjs`, `seed.mjs` um `structure.categories` erweitert, abwärtskompatibel; `verify-dataset.mjs` belegt Zähler, Zuordnungen, Zellen und die Vorschau per `required-ratings`) | vier Mandanten: `Profile Erstanlage`, `Profile Haken`, `Profile Abnahme` (Fenster unzugeordnet, 3 Zellen), `Profile Reise` (Fenster zugeordnet, Büro, 4 Zellen); 26 Mandanten, 592 API-Aufrufe, Seed 249,9 s (Dev-Stack unter Last), Verifier `Datenbasis in Ordnung`. |
| 12 | `US-3.10 Reise Erstanlage` (3 Schritte), `Reise Haken` (2), `Reise Abnahme` (2) | je Positivkontrolle (Leerzustand/Ausgangszustand 5) plus Happy Path; Erstanlage zusätzlich Pflichtfeldfehler; Abnahme: WC 3 und Fensterzuordnung per `fetch` bleiben als bewusstes Laufzeit-Schreiben (5 -> 7 -> 7 -> 10). Praefixe tragen `Reise`, damit `step()` keine noch bestehenden Altlaufschritte `US-3.10 ...` einfängt. |
| 13 | `US-3.10 Reise Lesen` (`e3-reise-lesen.mjs`, 7 Schritte, nur lesend bis auf den idempotenten Tastaturhaken) | ersetzt: Nicht abgedeckte Prüfobjekte, Doppelter Name, Zuordnung/Kategorie/Qualitätsmerkmaltyp blockiert, Sanitär bleibt (gefaltet), Haken per Tastatur, 320 px. `e3-rest-nachlauf.mjs` ist gelöscht; im Altlauf stehen Abzug, Hilfsmandant-Bereinigung und "Mandant mit Inhalt" in `e3-matrix-nachlauf.mjs` (Welle 4). |

Messung: Volllauf im frischen Docker-Stack **316/316, 314,6 s** (Vortest 3 s, Selbstaufbau-Lauf 145 Schritte, 135 s; Datenabschnitte 164, 170 s) gegen 316/316, 312,0 s davor: Selbstaufbau-Lauf 159 -> 145 Schritte (−14 s), Datenabschnitte +14 Schritte (+17 s); kein Zeitgewinn, wie in Analyse B1 erwartet (Gewinn dort ca. 1,8 s). Teilläufe grün: Erstanlage 3/3, Haken 2/2, Abnahme 2/2 (je zweimal), Lesen 7/7 (dreimal), alle vier Abschnitte gegen frische Basis 14/14 (49,5 s). Gegenproben (Sollwerte, wiederhergestellt, Hash gleich): Erstanlage Zähler "(2)", Haken Vorschau "5", Abnahme "10/4", Lesen G2 Standardmenge (rot an `WC 1 zeigt Sauberkeit mit Standardmenge 5 und Stück`); Lesen G1 (Kategorie/Typ-Paare) wurde an der Datenvoraussetzung rot, nicht an der Blockademeldung; die Blockademeldung ist durch den Teillauf belegt, eine eigene Gegenprobe an der Meldung steht aus. Seed-Gegenprobe: `FAIL Mandant Profile Abnahme: 3 Profilzellen (erwartet 2)`. Echte Vorschauzahl der Reise: 7 notwendige Bewertungen für 3 abgedeckte Prüfobjekte (nicht 10 wie angenommen; Wert aus der Oberfläche übernommen).

**Zeit der Entwicklerläufe (Abbruchregel):** Teil A 11,5 min (Budget 25), Teil B 31 min (Budget 30), Teil C **97 min (Budget 30)**. Ursache laut Entwickler: eigene Fehler in Gegenproben und Assertions (Meldungsform "Qualitätsmerkmale" statt Typen, falsche Erwartung 10 statt 7, verbrauchte Mandanten bei Kombinationsläufen, rote Positivkontrolle im `run-detached`-Lauf, die im frischen Einzellauf grün war). Orchestrator: Welle 4 wird nicht gestartet, bevor der Zuschnitt geändert ist (siehe Abschlussbericht).

**Welle 4: US-3.1, US-3.2 und Entfernen des Hilfsmandanten**

| Nr | Abschnitt | Ergebnis |
|---|---|---|
| 14 | Datenmodul `dataset/profilanlegen.mjs` (vier Mandanten `Profile Leer`, `Profile Anlegen`, `Profile Formular`, `Profile Aendern`), `verify-dataset.mjs` | Seed 606 API-Aufrufe, 239,4 s; Verifier `Datenbasis in Ordnung`; Gegenprobe `FAIL Mandant Profile Aendern: 4 Profile ... (erwartet 3 ...)`, wiederhergestellt (Hash gleich). |
| 15 | `US-3.1 ` (`e3-profil-anlegen.mjs`, 6 Schritte: Leerzustand, Anlegen `Öl & Wasser` mit Zähler "2 Prüfprofile", Duplikat, Pflichtfehler, Doppelklick, Verwerfen/320 px) | ersetzt sieben Altlaufschritte; "Administrator ohne Prüfprofile" war durch `e3-rollen.mjs` ("Rollen admin ") abgedeckt, dort kam die fehlende Prüfung der Anlegeaktion hinzu. Teilläufe 6/6 (zweimal frische Basis); Gegenproben `Zeitlimit: Zähler nennt zwei Prüfprofile`, `Doppelklick muss genau einen POST ergeben, erhielt 1`. |
| 16 | `US-3.2 ` (`e3-profil-aendern.mjs`, 3 Schritte) | `Schreibweise` -> `SCHREIBWEISE` verbraucht, Abbrechen und Duplikat nur lesend; Teillauf 3/3 (zweimal frische Basis); Gegenproben `Umbenennen muss genau ein PUT ergeben, erhielt 1`, `Zeitlimit: NAME_TAKEN am Profilnamen, Eingabe und Feldfokus`. |
| 17 | Hilfsmandant `Prüfprofile <Suffix>` entfernt: Schritt `US-3.10 Prüfprofilmandant bereinigt`, `profileHelper*`, `profileSuffix`, `K.profileName`, Aufräumzweig in `lib/data.mjs`, README | 0 Treffer in `scripts/smoke` (Grep). Die Altlauf-Dublette "Mandant mit Inhalt" bleibt (Kandidat für spätere Streichung, Gewinn ca. 1,5 s). |

**Produktbefund:** Der Schritt `US-3.1 Profil mit Umlaut und & anlegen` scheiterte im neuen Abschnitt reproduzierbar an der Erwartung "Eingabefokus nach Direktnavigation" (aktives Element: `<h1>`; belegt am unveränderten Code mit 5/6 Schritten). `ProfileCreatePage` setzte `focusOnMount` auf der Überschrift UND fokussierte das Namensfeld per Effekt; die Jsdom-Tests (Namensfeld hat Fokus) belegen die Absicht. Der Entwickler entfernte `focusOnMount` (Commit `fix: Pruefprofil-Anlegeformular fokussiert ...`). **Ungeklärt:** das gleiche Muster steht in `CategoryCreatePage.tsx:104/109` (und weiteren Anlegeseiten: Prüfmerkmaltyp, Prüfobjekt); ob sie dasselbe Verhalten zeigen, ist nicht geprüft (Backlog). Die Änderung kam ohne Auftrag in den Arbeitsbaum; der Orchestrator hat sie vor dem Commit reproduziert und `verify-story.ps1` (typecheck, 880/880 Tests) laufen lassen: `VERIFY: GRUEN`.

**Messung:** Der erste Volllauf (mit Image-Build) war ungültig: Aufräumen hatte Destrukturierungsnamen entfernt, die andere Stellen brauchten (`fill`, `click`, `seed`, `loggedIn` in `e3-matrix-nachlauf.mjs` für `K.inspectLogin`/"Mandant mit Inhalt", `demoCategoryName` in `e3-profile-1-5.mjs`), 289/313. Der Orchestrator fand sie am Lauf und prüfte danach mit dem TypeScript-Checker (`tsc --allowJs --checkJs`, Filter `TS2304`: 0 Treffer). Zweiter Volllauf im frischen Docker-Stack: **312/313, 317,4 s** (Vortest 3 s; Selbstaufbau-Lauf 133 Schritte, 118 s; Datenabschnitte 172/173, 190 s); der rote Schritt ist `US-3.4 Schreibweise ändern -> Marker und Fokus` (siehe unten). Gegenüber Welle 3 (316/316, 314,6 s): Selbstaufbau-Lauf −12 Schritte, −17 s; Datenabschnitte +9 Schritte, +20 s; kein Zeitgewinn. Der Nutzen ist wieder die Entkopplung (kein Hilfsmandant mehr, keine Anmeldewechsel in US-3.1 bis US-3.11).

**Sporadische Stelle `US-3.4 ... Fokus auf dem umbenannten Typ` tritt nach der Korrektur von Welle 2 erneut auf** (Welle 2: 12/12 Wiederholungen grün; jetzt 1 rot im Volllauf 2). Die Diagnose zeigt nach dem Umbenennen ein weiteres Neuladen von Mandant, Profil, Typliste, Zellen und Freigabe. Die Ursache ist nicht mehr bewiesen. Offen: Stabilisierung nach Regel "Sporadisches Rot" (sechs Wiederholungen im Docker-Stack, Ursache im Frontend suchen).

**Zeit der Entwicklerläufe:** Auftrag 1 13 min (Budget 25), Auftrag 2 18,5 min (25), Auftrag 3 6 min (25), Auftrag 4 15 min (15; README-Bereinigung und Abschlusschecks vom Orchestrator beendet). Zuschnitt aus der Abbruchregel (zwei kurze Aufträge je Schritt, Erwartungswerte aus der echten Oberfläche) hielt die Budgets; die Ursache der Überschreitung in Welle 3 (Gegenproben und Erwartungswerte) trat nicht mehr auf.

**Befunde der Umstellung (Produkt, nicht Skript):**
1. **Typauswahl verliert Eingaben beim Laden (Frontend, klein):** `CheckElementsSection.tsx:63-69`: nach dem Laden der Optionen erhöht `loadTypes` den `resetKey`, das setzt die Combobox zurück. Wählt ein Nutzer in diesem Fenster schon einen Typ, geht die Auswahl verloren (Meldung "Wählen Sie einen Prüfmerkmaltyp."). Der alte Schritt lag durch seine Anlagezeit zufällig außerhalb. Der Abschnitt wartet mit `settle(400, 4000)` (begründete Umgehung). Backlog für eine Frontend-Story.
2. **Fokus nach dem Löschen im Vite-Dev-Server (US-3.8):** im Dev-Server liegt der Fokus nach dem Löschen auf `body` statt auf der Profil-`h1` (4 von 4 Läufen; `DeleteEntityAction` ruft `focusTargetAfterDelete` per `requestAnimationFrame` auf, solange der Dialog noch modal offen ist); im Docker-Build ist der Schritt grün (Volllauf 326/326). Ob das im Produktions-Build zufällig gewinnt, ist nicht geprüft. Der Schritt `US-3.8 Fokus nach Löschen auf der h1` ist deshalb im Entwicklerweg (`--only` am Vite-Server) rot, im Volllauf grün. Backlog.
Befunde der Umstellung:
- **Wirkungslose Prüfung im Altlauf:** `![...nav a].some('Prüfprofile')` auf der gesperrten Profilseite war immer wahr (die Navigation "Prüfprofile" steht nur in der Mandantenübersicht). Die Aussage steht weiter im Schritt, ist aber durch zwei Übersichtsschritte (anna sieht "Prüfprofile", ben nicht) ergänzt; für den Administrator gibt es keine Übersichtskontrolle, er erreicht diese Seite nicht.
- **Abzug `vor-aufraeumen`:** nach einem Lauf mit `-Snapshot` enthält er kein `ben` mehr; `restore-snapshot.ps1:86` und die README-Zeile zu `--login admin|anna|ben` nennen `ben` weiter. Der vorhandene Abzug hat `ben` noch. Teilläufe `--only "US-3.10"` gegen diesen Abzug liefen schon vorher nicht mehr.
- **Laufzahl:** der Entwickler brauchte 13 statt höchstens 5 Rauchtest-Aufrufe (Positivkontrollen erst im Lauf korrigiert).
- **Dev-Stack:** Vite fiel während der Gegenprobe still aus (bekannte Falle, `frontend-up.ps1`); der Lauf mit "Die Website ist nicht erreichbar" zählte nicht und wurde wiederholt. Ein Setup-Skript scheiterte an einem ESM-Importpfad (absoluter Pfad statt `file://`), die Probe wurde wiederholt.

Muster für die weiteren Abschnitte: eigene Datei mit `run(ctx)`, Aufruf in `smoke.mjs` vor `runK`, Eintrag in `DATA_SECTIONS`, Namen nur über Konstanten, Direktnavigation mit Warten auf das konkrete Element, Positivkontrolle neben dem Negativschritt, alter Block gelöscht, Gegenprobe am Schutz.

Nächster Kandidat nach Analyse B1: `US-3.11 Dezimal-Standardmenge` (klein, Gewinn ca. 0,4 s, sucht aber den Hilfsmandanten per Präfix) oder die Rollenabschnitte (`Prüfer ohne Pflegefunktionen`, `Administrator ohne Fachdaten`, `Manager ernennt keinen Manager`; größter Gewinn laut Analyse, legen `ben` per Oberfläche an). Noch nicht entschieden.

## 5b. Analyse Passwort-Hash (2026-12-15, nur lesend, nichts geändert)

**Quellen:** `Pbkdf2PasswordHasher` der Sicherheitsbibliothek (öffentliches Repository `oopexpert/oopsecurity`, `main` = `security:1.1.0`), `LibrarySecurity.java` des Projekts, eigene Messung.

| Befund | Beleg |
|---|---|
| Der Hasher ist PBKDF2-HMAC-SHA256 mit **fest einkompilierten 600.000 Iterationen**; die Klasse ist `final`, die Stärke ist nicht konfigurierbar. Ältere Hashes werden akzeptiert (bis 5.000.000 Iterationen), `needsRehash` meldet alles unter 600.000. | Quelltext der Bibliothek |
| Die Bibliothek bietet einen **unterstützten Erweiterungspunkt** `SecurityConfig.withPasswordHasher(PasswordHasherPort)`. Das Projekt nutzt ihn schon: `LibrarySecurity.initialize()` übergibt per Reflexion den `TestPasswordHasher`, wenn die Testklasse auf dem Klassenpfad liegt und aktiviert ist; im Betrieb fehlt die Klasse, es gilt der Standard. | `LibrarySecurity.java:29-45` |
| Ein Hash kostet auf diesem Rechner **ca. 0,5 s** (625, 527, 515, 500, 522 ms bei 600.000 Iterationen; 85 ms bei 100.000; 8,9 ms bei 10.000). | Einzelmessung mit dem JDK, 5 Läufe |
| Eine Anmeldung kostet im lokalen Backend **ca. 0,6 s** (638, 604, 605, 625, 621, 603 ms), die Sitzungsabfrage 1 bis 2 ms. | 6 + 6 Aufrufe am Dev-Backend |
| Im Volllauf (Lauf 2) fallen **103 Anmeldungen** an (Selbstaufbau/Vortest 45, Datenabschnitte 58, davon 19 über den Node-ApiClient) plus 3 Passwortwechsel und 7 Benutzeranlagen: rund **116 Hash-Berechnungen = ca. 65 bis 70 s** (ca. 16 % von 412 s). Die frühere Schätzung "ca. 200 s" (`E4-pruefung/analyse-smoke-laufzeit.md`) stammt aus der Zeit mit 440 s Altlauf und ist durch die Umstellungen überholt. | `rec-r6-2.jsonl` (Aufzeichnung, Auswertung durch Zählen) |
| Im Entwickler-Teillauf eines Abschnitts fällt 1 bis 3 Mal ein Hash an (0,6 bis 2 s): **kein Hebel für die Rückkopplung eines Entwicklers**. | Zählung |

**Optionen (nicht umgesetzt, Entscheidung des Auftraggebers):**

| Option | Gewinn | Risiko / Aufwand |
|---|---|---|
| F: eigener Hasher mit konfigurierbarer Iterationszahl, nur im Rauchtest-Stack per Umgebungsvariable (Erweiterungspunkt der Bibliothek) | ca. 60 bis 65 s je Volllauf | Sicherheitsbezug: eine Einstellung, die im Betrieb schwache Hashes erzeugen würde (fail-open bei Fehlkonfiguration). Nötig wären: Standard unverändert, `needsRehash` für alles unter 600.000, Startwarnung, Test, dass die Betriebs-Compose-Datei die Variable nicht setzt. Der Rauchtest prüfte dann nicht mehr die Betriebsstärke. |
| C: Anmeldungen der Datenabschnitte durch Sitzungs-Cookies ersetzen (je Konto einmal anmelden, in `prepareDataSection` das Cookie setzen) | ca. 20 bis 30 s | nur Testcode, keine Sicherheitsänderung; berührt die Vorbereitung ALLER Datenabschnitte; Abschnitte mit Sitzungsablauf und parallelen Sitzungen brauchen echte Anmeldungen. |
| D: weitere Abschnitte umstellen (jede entfernte Anmeldung spart 0,6 s) | schon in 5a enthalten | läuft bereits. |

**Weitere Befunde (nach dem Einwand des Auftraggebers, 2026-12-15: "16 % von 200 s sind immerhin 32 s"):**
- Rechnung bestätigt: im Selbstaufbau-Lauf (202 s) liegen ca. 45 Anmeldungen × 0,6 s + 10 weitere Hashes, also **ca. 32 s**; in den Datenabschnitten kommen ca. 35 s dazu (58 Anmeldungen), zusammen 65 bis 70 s.
- **Sicherheitsnetz in der Bibliothek:** `AuthenticationAndSessionHandler.login` ruft nach erfolgreichem Login `passwordHasher.needsRehash(storedHash)` auf und speichert den Hash mit dem konfigurierten Hasher neu. Ein schwacher Hash (unter 600.000 Iterationen) würde mit dem Standard-Hasher also beim nächsten Login automatisch angehoben. `matches` liest die Iterationszahl aus dem gespeicherten Hash (bis 5.000.000), das Format `pbkdf2$<Iterationen>$<Salt>$<Hash>` ist für einen eigenen Hasher übernehmbar.
- **Wirkungsbedingung:** Die Datenbasis (`basis.dump`) enthält die Hashes von anna, ben, cora und Administrator mit 600.000 Iterationen; deren Anmeldung bliebe auch mit einem schnellen Hasher langsam. Der Abzug müsste mit dem schnellen Hasher neu erzeugt werden (`seed.ps1`, ca. 3 Minuten), das Backend (Dev und Docker-Stack) müsste ihn konsistent nutzen.

**Einschätzung des Orchestrators (korrigiert):** Gewinn ca. 60 s je Volllauf (ca. 16 % von rund 380 s), der größte einzelne Hebel, der nach den Umstellungen noch sichtbar ist; für Entwickler-Teilläufe ohne Wirkung. Mit dem Sicherheitsnetz (Standard unverändert, Rehash beim nächsten Login) ist das Risiko kleiner als zunächst bewertet. Option F ist **vertretbar, wenn der Auftraggeber die Sicherheitsfolge akzeptiert**; Entscheidung steht aus. Bedingungen bei Umsetzung: Standard ohne Variable unverändert; Mindestgrenze der Iterationen; `needsRehash` des eigenen Hasher für alles unter 600.000; Startwarnung bei aktiver Abschwächung; Test, dass die Betriebs-Compose-Dateien die Variable nicht setzen; Tests für Formatverträglichkeit in beide Richtungen mit dem Hasher der Bibliothek; Abzug neu erzeugen.
## 5c. Umsetzung Option F (Auftraggeber: "Bitte Option F umsetzen", 2026-12-15)

| Teil | Ergebnis |
|---|---|
| Backend (Commit `053f258`) | `CHECKIT_PASSWORD_HASH_ITERATIONS` (1000 bis 599999; leer/fehlend = Bibliotheksstandard unverändert; alles andere beendet den Start, Meldung nennt nur den Namen); `ReducedStrengthPbkdf2PasswordHasher` im Format der Bibliothek, `needsRehash` = gespeichert < konfiguriert; Startwarnung; Start lehnt die Kombination mit `CHECKIT_COOKIE_SECURE=true` ab (Betrieb hinter Caddy); `requireAll()` prüft den Wert früh. |
| Tests | T1: Hasher (Rundlauf, Format in beide Richtungen mit der Bibliotheksklasse, `needsRehash`-Tabelle), Settings, Auswahl, `ProductionConfigDoesNotWeakenPasswordHashTest` (liest `deployment/`, `.env.example`, `docker-compose.yml`); T3: `PasswordHasherRehashPostgresIT` (eine Methode, 7 s): mit Reduced-Hasher angelegter Benutzer, Login mit Standard-Hasher, Hash danach `pbkdf2$600000$` = das Rehash-Sicherheitsnetz mit echter PostgreSQL. Unit-Suite 518/518 (1 übersprungen). |
| Gegenproben | G1 Betriebsdatei (`deployment/server/checkit.service`) mit Variable: rot an der erwarteten Assertion, wiederhergestellt; G2 IT-Erwartung verfälscht: rot an der Rehash-Assertion; `needsRehash`-Zweig: rot; Schranke Cookies: rot. Alle wiederhergestellt (Hash gleich), danach grün. |
| Review (unabhängig, lesend) | 0 kritisch, 0 hoch, 1 mittel (Trivial-IT, Methode gestrichen), 5 niedrig (übernommen: `needsRehash`-Zweig testen, frühe Prüfung, Schranke gegen Betriebsnutzung; offen im Backlog: Verdrahtung `initialize()` nur über die Auswahlmethode getestet, doppelte Grenzen, Test erweitern auf `.github/` und Dockerfiles). Restrisiko: ein manuell auf dem Server in `/etc/checkit/checkit.env` eingetragener Wert wirkt wie im Rauchtest-Stack (nur Warn-Log, Schranke gegen sichere Cookies). |
| Skripte | `docker-compose.yml` reicht die Variable mit leerem Standard durch; `run-isolated.ps1` setzt sie nur in der eigenen Prozess-Umgebung auf 1000; `scripts/dev/launch.ps1` (nicht `backend-up.ps1`, dessen Variablenliste ist nur Dokumentation) setzt sie für das Dev-Backend. Abzug mit `seed.ps1` neu erzeugt (Hashes 1000, Anmeldung im Dev-Backend ca. 100 ms statt 620 ms; Seed 158 s statt 195 s). Erster Versuch scheiterte, weil die Variable in der falschen Datei stand (Hashes blieben 600000, am Datenbestand gefunden). |
| Messung (Volllauf im frischen Docker-Stack) | **315/315, 315,5 s** statt 377,8 s (−62 s, −16,5 %); Selbstaufbau-Lauf 175 s statt 202 s, Datenabschnitte 130 s statt 164 s, Vortest 3 s. Passt zur Vorhersage (ca. 60 s). Startwarnung im Docker-Backend sichtbar. |

Entscheidung steht beim Auftraggeber, falls die Abschwächung zurückgenommen werden soll: Variable aus `launch.ps1` und `run-isolated.ps1` entfernen, Abzug neu erzeugen.
## 6. Auswertung

Nach drei vergleichbaren Stories bzw. der nächsten UI-Runde: Dauer je Runde, Zahl der Volllaufversuche je Welle, Zahl der Gegenproben vom Orchestrator nachgeholt, Zahl später entdeckter Fehler (gemessen daran, dass kein Fehler erst im Volllauf statt im Teillauf sichtbar wird). Keine Zielwerte vorab. Nichts davon wird ohne Anweisung in das Setup-Repository übernommen; übergreifende Kandidaten (Pfadregel für den Volllauf, Gegenprobe gegen den alten Stand, ein Beleg je Story) bleiben bis zur Erprobung Hypothesen.
