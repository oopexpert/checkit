# Browser-Rauchtest

## Skriptstruktur (US-4.29)

- `smoke.mjs` ist der Einstieg: Er baut die gemeinsamen Konstanten `K` und den Kontext `ctx` auf, ruft die Abschnitte auf und beendet Browser/Profil im `finally`-Block.
- `lib/` enthaelt Zustand (`state.mjs`, Objekt `S`), Konfiguration (`config.mjs`), Browser/CDP (`browser.mjs`), UI-Aktionen (`ui.mjs`), Anmeldung/Kontoverwaltung (`auth.mjs`), Schritte und Ergebnisformat (`step.mjs`), Datenbasis/Bereinigung (`data.mjs`), API (`api.mjs`) und Snapshot-Funktionen (`snapshot.mjs`).
- `sections/` enthaelt die zwoelf Abschnitte der Ablaufreihenfolge. Jede Datei exportiert `run(ctx)`; Schritt-Namen und Reihenfolge bleiben dort definiert.
- Abschnittsuebergreifende Werte werden ueber `K` geteilt; `S` ist der veraenderliche Laufzustand und liegt zentral in `lib/state.mjs`.

Der Rauchtest prueft die zentrale Reise in CheckIt in einem echten Headless-Chrome/Edge. Mausaktionen werden als DevTools-Eingabeereignisse gesendet, nicht ueber `element.click()`. Der Lauf prueft Navigation, Authentifizierung, Feldfehler und Fokus, Benutzerverwaltung, Passwort-Reset und Loeschdialog sowie Datenabschnitte fuer E2 bis E4.

## Voraussetzungen

- Node.js gemaess `frontend/package.json` (Node 22.22.2, 24.15.0 oder >= 26); keine zusaetzlichen npm-Pakete.
- Docker Compose mit dem eigenen CheckIt-Stack gestartet und erreichbar (Frontend standardmaessig unter `http://127.0.0.1:18081`).
- Chrome oder Edge installiert. Bei abweichendem Ort `CHROME_PATH` setzen.
- Der Rauchtest-Browser startet fest mit `--lang=de-DE` (`BROWSER_LANGUAGE` in `lib/browser.mjs`), unabhaengig von der Systemsprache: Die Oberflaeche folgt der Browsersprache (`en-*` = Englisch), die Pruefungen erwarten deutsche Texte.
- `SMOKE_ADMIN_START_PASSWORD` gesetzt auf den aktuellen Initialwert aus der lokalen `.env` (`SECURITY_ADMIN_PASSWORD`). Das Skript liest `.env` nicht selbst.

**Wichtig:** Der Test aendert das Passwort des Administratorkontos. Danach passt das Initialpasswort nicht mehr; fuer einen weiteren Lauf ist ein frischer Stack noetig: im Repo-Root `docker compose down -v` und danach `docker compose up -d --build`. Am Ende eines Testlaufs den Stack mit `docker compose down` stoppen.

## Aufruf

PowerShell aus dem Repo-Root (Initialpasswort wird nicht ausgegeben):

```powershell
$env:SMOKE_ADMIN_START_PASSWORD = ((Get-Content .env | Where-Object { $_ -like 'SECURITY_ADMIN_PASSWORD=*' }) -replace '^[^=]*=','')
node scripts/smoke/smoke.mjs
Remove-Item Env:\SMOKE_ADMIN_START_PASSWORD
```

Alternativ kann die URL als erstes positionsbezogenes Argument oder mit `--base-url` uebergeben werden:

```powershell
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:18081
```

## Konfiguration

| Variable / Argument | Standard | Bedeutung |
|---|---|---|
| `BASE_URL` / `--base-url URL` / erstes Argument | `http://127.0.0.1:18081` | Basisadresse der Webanwendung |
| `SMOKE_ADMIN_START_PASSWORD` | kein Standard; Pflicht | Initialpasswort des Administrators; nie in Dateien ablegen oder ausgeben |
| `SMOKE_ADMIN_NEW_PASSWORD` | zufaellig je Lauf | Neues Administratorpasswort; wird nicht ausgegeben. Bei gesetztem Wert muss es die Passwortregeln erfuellen und vom Startpasswort abweichen. |
| `CHROME_PATH` / `--chrome PFAD` | automatische Suche | Chrome-/Edge-Executable; Windows-Installationsorte sowie gaengige Linux-Befehle werden erkannt |
| `SMOKE_TIMEOUT_MS` | `10000` | Zeitlimit fuer UI-Polling in Millisekunden |

## Exit-Codes

- `0`: alle Pruefschritte bestanden.
- `1`: mindestens eine fachliche Assertion ist fehlgeschlagen.
- `2`: Konfiguration unvollstaendig (z. B. kein Startpasswort oder kein Browser).

Jeder Schritt gibt `OK` oder `FAIL` mit Laufzeit und gegebenenfalls einem Fehlergrund aus. Passwoerter werden weder in URLs noch in Protokollausgaben geschrieben.

## Gegenprobe

Gegenproben laufen ausschliesslich in einer Repo-Kopie unter `C:\Users\arnel\AppData\Local\Temp\opencode\probe\checkit`, ohne `.git`, `node_modules`, `target`, `dist` und `.opencode`; `.env` wird mitkopiert. Fuer die Kopie gelten Compose-Projekt `checkitprobe`, DB-Port `57440`, Backend-Port `38080`, Frontend-Port `38081` und Origin `http://127.0.0.1:38081` (auch `localhost`-Origin). Vor jedem Lauf Kopie frisch starten (`docker compose -p checkitprobe down -v`, dann `up -d --build`) und den Smoke-Test auf `http://127.0.0.1:38081` ausfuehren, Startpasswort aus der Kopie-`.env` setzen. Geheimnisse nie ausgeben.

1. Unveraenderte Kopie: alle Schritte muessen gruen sein.
2. Variante A: in `frontend/src/components/FormField.tsx` oder der Login-Seite beide Login-Eingabefelder bei `pending` deaktivieren. Erwartung: der Schritt „Anmeldefehler: Eingabefelder bleiben bedienbar und Fokus bleibt im Formular“ wird rot, weil ein Feld waehrend des Requests deaktiviert ist.
3. Variante B: in `frontend/src/auth/returnPath.ts` `safeReturnPath` so aendern, dass es immer `/` zurueckgibt. Erwartung: `E2 admin E1 Anmeldung bewahrt geschuetzten Rueckkehrpfad mit Query und Fragment` wird rot.

Jede Variante nach dem Build mit frischer Datenbank starten. Anschliessend ausschliesslich die Probe-Ressourcen mit `docker compose -p checkitprobe down -v --rmi local` entfernen und die Temp-Kopie loeschen. Niemals das echte Projekt oder fremde Container anfassen.

Ausgefuehrte Gegenproben: Variante A war rot am benannten Fokus-/Eingabeschritt (14/15; restliche Reise lief weiter), unveraenderte Kontrolle 15/15 gruen. Variante B war rot am Rueckkehrschritt (14/15; die Adresse blieb nicht exakt erhalten). Probe-Container, Volume und lokale Images wurden danach entfernt.

## E2-Erweiterungen

- Nach dem Abmelden wird `/users?x=1#y` ohne Sitzung direkt aufgerufen. Der bereits geaenderte Administrator meldet sich mit dem neuen Passwort erneut an; geprueft wird exakt `/users?x=1#y` (Pfad, Query und Fragment).
- Beim falschen Login wird waehrend eines kuenstlich verzoegerten Requests geprueft, dass die Login-Felder bedienbar bleiben; nach der fachlichen Ablehnung werden Meldung, Fokus und geleertes Passwort geprueft.
- Ein unbekannter Feldfehler sowie 5xx-/Verbindungs-/CSRF-Fehler an den Formularen sind durch diesen Stacklauf nicht gezielt ausloesbar; ihre Abbildung bleibt Unit-Test-abgedeckt, aber im Browser nicht abgedeckt. Auch Screenreader-Ausgabe, weitere Browser, Touchgeraete und responsives Verhalten sind nicht durch diesen Lauf verifiziert.

## US-2.9: Mandanten anlegen und auflisten

Die Vortest-Abdeckung des leeren Mandantenbestands steht als letzter Schritt in `sections/vortest.mjs` und laeuft ausschliesslich vor Datenbasis/Seed im Volllauf. Datenabschnitte pruefen Pflichtfeld, Umlaut/`&`, exakten Duplikatfehler gegen `Klinik Nord`, unzulaessigen Schraegstrich, Doppelklick, Abbrechen/Escape und 320-px-Layout mit 100 Zeichen. Feste Anlegenamen stammen aus `dataset/e2mandanten.mjs` und verbleiben als Browsermutationen; jeder Schritt navigiert eigenstaendig. Details und Teillaeufe stehen im Paket-11-Abschnitt weiter unten.

## US-2.11: Mandant umbenennen

Die Vorbelegung, Schreibweisen-Aenderung, Duplikat, Doppelklick, Versionskonflikt, alte Adresse und 320-px-Pruefung laufen jetzt lesend oder gezielt schreibend auf den Seed-Mandanten aus `dataset/e2mandanten.mjs`. Der Versionskonflikt wird im bestehenden Browserkontext per direktem API-Aufruf mit Sitzung und CSRF erzeugt; die zwei Zwischen-Updates stellen den Namen wieder her, erhoehen aber bewusst seine Version. Feste Testnamen und die beiden Gegenproben G1/G2 sind im Paket-11-Abschnitt dokumentiert.

Paket 11 verschiebt die Mandantenpruefungen in den Datenabschnitt `sections/e2-mandanten.mjs` und die vorgeschalteten Anmeldungsschritte nach `sections/vortest.mjs`. Die Vortest-Reihenfolge ist: geschuetzte Seite ohne Anmeldung, Anmeldefehler mit bedienbaren Feldern/Fokus, Administrator anmelden zum Pflichtwechsel, Kontomenue beim Pflichtwechsel (nur Abmelden), `/users`-Sperre, zu kurzes Passwort, Passwortwechsel zur Startseite, zuletzt der Leerzustand „Noch keine Mandanten.“ samt fester Aktion und h1-Fokus. Dieser letzte Schritt laeuft ausschliesslich im Volllauf vor der Datenbasis auf leerer Datenbank. `--data-only` und `--only`-Teillaeufe ueberspringen ihn.

Die Admin-Datenabschnitte `E2 admin US-2.31 `, `US-2.32 `, `US-2.34 `, `US-2.33 `, `US-2.9 ` und `US-2.11 ` liegen vor `E2 admin E1 ` in der Gruppe `e2-admin`. Mandanten-Anlage verwendet feste Namen aus `dataset/e2mandanten.mjs`; sie bleiben bestehen. Duplikate pruefen gegen den Seed-Mandanten `Klinik Nord`. Umbenennen ist lesend auf `Umbenennen`, `Umbenennen Schreibweise`, `Umbenennen Doppelklick` und `Umbenennen Konflikt`; der Konfliktschritt baut den Versionskonflikt per Browser-API bewusst als Schreibaktion auf. Jede Pruefung navigiert eigenstaendig. Vor jedem der beiden Kettenlaeufe eine frische Basis verwenden:

```powershell
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 admin US-2.9 " --login admin
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 admin US-2.11 " --login admin
```

Gegenproben fuer die Umbenennung verwenden frische Basis: G1 verfremdet den erwarteten Text „Umbenannt“ im Schritt `E2 admin US-2.11 Schreibweise aendern ...`; erwartet wird Rot an der Assertion der Markierung. G2 verfremdet den erwarteten VERSION_CONFLICT-Text im Schritt `E2 admin US-2.11 veralteter Stand ...`; erwartet wird Rot an dieser Meldungsassertion. Nach jeder Gegenprobe muessen Originalhash und anschliessender gruener Lauf belegt sein. Frontend-Komponententest fuer den Leerzustand: `frontend/src/features/clients/ClientsPage.test.tsx`, Test findet „Noch keine Mandanten. Legen Sie den ersten Mandanten an.“.

## US-2.12: Manager einem Mandanten zuordnen

Paket 10 des Datenbasis-Umbaus verschiebt die drei Benutzeranlage-Schritte in `sections/e2-manager.mjs` (`E2 admin E1 `); sie laufen vor den E1-Benutzerprüfungen, die Administratorabmeldung und Rückkehrpfad zuletzt ausführen. Das zufällig benannte `rauchtest-<Suffix>`-Konto bleibt bestehen (F8). Die Managerprüfungen laufen auf den Seed-Mandanten aus `dataset/e2manager.mjs`: `Manager Leer` ist lesend, `Manager Tastatur` ordnet dora zu und prüft Zähler/Markenabstand im selben Schritt, `Manager Doppelklick` ordnet dora genau einmal zu, und `Manager Entziehen` prüft Abbruch und bestätigten Entzug. Die Schritte beginnen jeweils mit `E2 admin US-2.12 `, `E2 admin US-2.13 ` oder `E2 admin US-2.35 `; DATA_SECTIONS verwendet jeweils `admin` und die gemeinsame Gruppe `e2-admin`.

Aufruf auf jeweils frischer Datenbasis (Tastatur, Doppelklick und Entzug verbrauchen Seed-Zustand):

```powershell
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 admin US-2.12 " --login admin
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 admin US-2.13 " --login admin
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 admin US-2.35 " --login admin
```

Die Datenbasisabschnitte nutzen `Manager Leer`, `Manager Tastatur`, `Manager Doppelklick` und `Manager Entziehen` aus `dataset/e2manager.mjs`. Tastatur-/Doppelklick-/Entzugspruefungen verbrauchen jeweils eine eigene Seed-Zuordnung.

US-2.13 prueft auf `Manager Entziehen` den Abbruchpfad und den Entzug von dora. Der Dialog muss zuerst „Abbrechen“ fokussieren, mit Escape schliessen und nach erneuter Bestaetigung dora entfernen. Geprueft werden „1 Manager“ und der Fokus auf der Benutzerauswahl; anna bleibt zugeordnet.

Stolperstein: Nach `clearDeviceMetricsOverride` ist das Layout nicht zwingend sofort auf Fensterbreite zurueck. Der Klick-Helfer wartet deshalb vor echten Mausereignissen auf zwei stabile Layout-Frames; nach jedem Entfernen der 320-px-Emulation wartet das Skript zusaetzlich auf eine Fensterbreite ueber 320 px.

Als Sicherheits-Regressionsprobe meldet sich der zugeordnete erste Manager mit dem zufaelligen Initialpasswort an und aendert es ueber den erforderlichen Passwortwechsel. Es wird geprueft, dass Navigation weder „Mandanten“ noch „Benutzer“ anbietet und ein direkter Aufruf der Zuordnungsseite „Keine Berechtigung“ ergibt. Danach meldet sich das Skript mit dem neuen Administratorpasswort wieder an, bevor die bestehenden Benutzerverwaltungs-Schritte fortfahren. Beide zufaelligen Managerpasswoerter werden ausschliesslich im Prozess verwendet und weder ausgegeben noch gespeichert. Alle erzeugten Daten werden mit dem Stack-Volume verworfen.

Vor jedem Lauf ausschliesslich den eigenen CheckIt-Stack frisch aufbauen (fremde Container nicht anfassen): `docker compose down -v`, dann `docker compose up -d --build`. Per Polling auf das Frontend `http://127.0.0.1:18081` und Backend `http://127.0.0.1:18080` warten, dann den vollstaendigen Aufruf aus „Aufruf“ ausfuehren. Am Ende `docker compose down` (ohne `-v`). Der Rauchtest ist einmal je Welle gegen diesen frischen Stack auszufuehren.

Gegenprobe fuer das neue Interaktionsmuster laeuft in einer Repo-Kopie nach den allgemeinen Regeln unter „Gegenprobe“ (Compose-Projekt `checkitprobe`, Origin `http://127.0.0.1:38081`, frischer Stack je Lauf):

1. Unveraenderte Kopie: vorhandene Abschnitte einschliesslich US-2.12 muessen gruen sein.
2. Variante A: in `frontend/src/features/assignments/AssignmentPanel.tsx` im Erfolgszweig von `submitAssignment` den Aufruf `inputRef.current?.focus()` entfernen. Der Schritt „US-2.12 per Tastatur zuordnen -> Neu zugeordnet, Feldfokus und Zaehler“ muss rot werden, weil er den realen Fokus nach dem Speichern prueft.

Nach dem Gegenprobenlauf ausschliesslich Probe-Ressourcen mit `docker compose -p checkitprobe down -v --rmi local` entfernen und die Temp-Kopie loeschen. Screenreader-Ausgabe, andere Browser/Engines, Touchgeraete sowie Zoom/Textskalierung werden auch durch diese Erweiterung nicht verifiziert.

## US-2.14: Meine Mandanten und Mandantenkontext

Im bestehenden Managerabschnitt wird vor der Zuordnung ein zweiter, fremder Mandant angelegt. Nach Anmeldung des zugeordneten Managers prueft der Zusatz die Navigation „Meine Mandanten“, genau den zugeordneten Mandanten mit Rolle „Manager“, den fokussierten Uebersichtstitel, den E2-Hinweis fuer fehlende Bereiche, den 404-Text und Rueckweg fuer den fremden Mandanten sowie Listen- und Uebersichtslayout bei 320 px ohne Seitenscroll. Die bestehende Abfolge zur Rueckkehr des Administrators vor den Benutzerverwaltungsschritten bleibt unveraendert. Kein separater Rauchtestlauf waehrend dieses Arbeitspakets; der Orchestrator fuehrt den gesamten Lauf gegen einen frischen Stack aus.

## Erweiterung fuer eine neue Story

Ergaenze fuer eine neue UI-Story einen benannten `step('…', async () => { … })` in der Reise und pruefe das Ergebnis mit expliziten Assertions (`require`) statt nur einen Zustand auszugeben. Verwende `click`/`clickText` fuer echte Mausereignisse, `fill` fuer Texteingaben und `waitExpression` fuer zustandsbasierte Polling-Wartezeiten. Neue Testdaten muessen eindeutig sein und im Erfolgsfall in `attemptCleanup` entfernt werden. Bei Fokus-Akzeptanzkriterien den tatsaechlichen Fokus abfragen; bei Abweichung die Assertion nicht abschwaechen.

## US-2.15: Prüfer zuordnen und auflisten

Im Anschluss an US-2.14 oeffnet der Manager von der Mandantenuebersicht den Bereich „Prüfer“. Der Abschnitt prueft h1-Fokus und Dokumenttitel, den Manager als Listeneintrag mit Rolle „Manager“ und Hinweis „Prüfrecht über die Rolle Manager“ ohne Entziehaktion, den Pflichtfehler bei leerer Auswahl, die per Tastatur ausgewaehlte Zuordnung des zweiten bereits im Skript angelegten Benutzers, „Neu zugeordnet“, den Zaehler „2 Personen mit Prüfrecht“ sowie Feldfokus und geleertes Feld. Abschliessend prueft er die Mandantenuebersicht als Rueckweg und 320-px-Layout ohne horizontalen Seitenscroll. Der zweite Benutzer wird wiederverwendet; es werden keine weiteren Testkonten erzeugt.

Gegenprobe: fuer diese Erweiterung wurde keine zusaetzliche Gegenprobe ausgefuehrt (Kontingent der Story: hoechstens eine). Sie ist fuer den abschliessenden Wellenlauf vorbehalten. Der Browserpfad „Manager ohne Leserolle“ entfaellt: das Entfernen und Wiederherstellen der Bibliotheksrolle waere unverhaeltnismaessig aufwendig fuer diesen Frontend-Auftrag; der dafuer benoetigte Fachzustand wird durch die Backend-Vertrags-/Slice-Tests abgedeckt. Screenreader-Ausgabe und andere Browser bleiben unverifiziert.

## US-2.16: Prüfer entziehen

Unmittelbar nach den US-2.15-Schritten entzieht der Manager den gerade zugeordneten zweiten Prüfer. Der Dialog prüft die Folge, zuerst den Fokus auf „Abbrechen“, Escape mit unveränderter Liste und Rückfokus auf den auslösenden Knopf; danach die bestätigte Aktion mit aktualisierter Zahl, Fokus auf „Benutzer“ und dem entzogenen Anmeldenamen wieder als Auswahloption. Wartebedingungen prüfen konkrete Dialog-/Listenelemente über boolesche `waitExpression`-Ausdrücke, damit der folgende 320-px- und Rücklinkpfad stabil bleibt.

Der Abschnitt gehört zum vorhandenen US-2.15-Lauf und wird vom abschließenden Rauchtestlauf der Welle auf frischem Stack mit ausgeführt; kein zusätzlicher Stacklauf und keine neue Gegenprobe in diesem Auftrag. Der Frontend-Test prüft axe im Dialog und mehrere Fehlerpfade. Weitere Browser, Screenreader und Touchbedienung bleiben unverifiziert.

## US-2.17: Kategorien anlegen und auflisten

Die Komponenten-Szenarien (`frontend/src/sandbox/registry.tsx`, geprueft in `npm test` per jsdom und axe) beschleunigen Entwicklung und Szenarioabsicherung, ersetzen aber nicht den abschliessenden Browser-Gesamtlauf gegen einen frischen Stack.

Im bestehenden Managerabschnitt öffnet der zugeordnete Manager von der Mandantenübersicht „Kategorien“. Der Zusatz prüft h1-Fokus und Titel, den Leerzustand mit fester Aktion, Anlegen einer eindeutigen Kategorie mit Umlaut und `&` samt Textmarkierung/Fokus und Zählung, Duplikat mit abweichender Groß-/Kleinschreibung samt Feldfehler und Eingabeerhalt, leeren Namen samt Pflichtfehler/Fokus, den Verwerfungsdialog mit sicherem Fokus und Escape sowie die Liste bei 320 px. Ein separater Prüferlogin ist nicht billig: dieser Lauf hat nur einen zugeordneten Manager und ein zweites Konto würde Manager- und Prüferrechte gleichzeitig erhalten; Administrator hat den Bereich „Meine Mandanten“ bereits nicht. Der Rollen-Guard wird durch Frontend- und Backend-Vertragstests geprüft.

Der Abschnitt gehört zum bestehenden US-2.15-Lauf. Vor dem Lauf den eigenen Stack frisch aufsetzen (`docker compose down -v`, dann `docker compose up -d --build`); nach dem Lauf `docker compose down`. Nach einem roten Abschnitt erst die Diagnose auswerten, danach Korrekturen am laufenden Stack/Browserverlauf prüfen und nur das Frontend-Image neu bauen, falls Frontendquellen geändert wurden. Gegenprobe ausschließlich in der Repo-Kopie: den Fokusaufruf auf `newCell.current` in `frontend/src/features/categories/CategoriesPage.tsx` entfernen; „US-2.17 Umlaut und & anlegen -> markierter, fokussierter Eintrag“ muss rot werden. Kopie nach den allgemeinen Gegenprobenregeln bereinigen. Screenreader, weitere Browser, Touch und Zoom/Textskalierung bleiben unverifiziert.

## US-2.18: Kategorie umbenennen

Der Zusatz im bestehenden Managerlauf öffnet die Kategorie über den zugänglichen Umbenennen-Link, ändert nur die Schreibweise und prüft „Umbenannt“ sowie Fokus auf dem Eintrag ohne Erfolgsmeldung. Danach wird eine zweite Kategorie angelegt, ein Namenskonflikt beim Umbenennen mit Feldfehler und erhaltener Eingabe geprüft und der Abbruchdialog verwendet. Der Abschnitt wird einmal im frischen Wellenlauf ausgeführt; kein eigener Stacklauf und keine Gegenprobe in diesem Auftrag. 503, Sitzungsablauf, weitere Browser und Screenreader bleiben unverifiziert.

## US-2.19: Prüfmerkmaltypen anlegen und auflisten

Im bestehenden Managerlauf öffnet der Manager von der Mandantenübersicht den Bereich „Prüfmerkmaltypen“. Der Zusatz prüft den fokussierten Leerzustand, die feste Aktion, Anlegen mit Einheit „Stück“ samt Markierung und Fokus, einen Duplikatfehler mit Eingabeerhalt, `UNIT_TOO_LONG` am Einheitsfeld mit Fokus, Pflichtfeld und Verwerfungsdialog. Ein weiterer Typ ohne Einheit muss mit „–“ und zugänglichem Text erscheinen. Zum Abschluss werden Liste und Rücklink bei 320 px geprüft. Wait-Bedingungen beziehen sich auf konkrete Elemente und boolesche Ausdrücke; Namen werden bei durch andere Schritte veränderlichen Testdaten case-insensitiv verglichen.

Der Abschnitt gehört zum einmaligen frischen Wellenlauf des vorhandenen Managerpfads. Davor `docker compose down -v`, dann `docker compose up -d --build`; auf alle drei Container `healthy` warten. Bei roten Schritten zuerst die Diagnoseausgabe lesen und Skriptfehler von echtem Mangel unterscheiden; danach am laufenden Stack ab der betroffenen Stelle fortfahren. Am Ende `docker compose down` ohne `-v`. Keine Gegenprobe in diesem Auftrag. Screenreader, andere Browser und Touch bleiben unverifiziert.

## US-2.20: Prüfmerkmaltyp ändern

Nach US-2.19 öffnet der Manager über den zugänglichen Link die Bearbeitung, prüft die vorbelegte Einheit und ändert „Stück“ in „m²“. Liste, Textmarker „Geändert“, Fokus auf dem Eintrag und Einheit werden kontrolliert; ein direkter erneuter Listenabruf bestätigt die persistierte Einheit. Danach wird die Einheit geleert und „ohne Einheit“ in der Zeile erwartet. Ein Duplikatname wird am Namensfeld mit Fokus geprüft, anschließend eine 21 Zeichen lange Einheit am Einheitsfeld. Abbrechen mit geänderter Einheit öffnet den Verwerfungsdialog. Der Marker-/Namensvergleich erfolgt case-insensitiv, da frühere Schritte Namen umschreiben können; Waits warten auf Elemente/booleesche Bedingungen.

Der Abschnitt gehört zum einmaligen frischen Wellenlauf nach US-2.19: vor dem Lauf eigener Stack `docker compose down -v`, danach `docker compose up -d --build` und Polling auf alle drei `healthy` Container. Bei einem Fehler erst Diagnose und Browserdaten auswerten, dann am laufenden Stack ab der Fehlerstelle fortsetzen; kein weiterer frischer Stack. Am Ende `docker compose down` ohne `-v`. Keine Gegenprobe. Screenreader, weitere Browser, Touch und Zoom bleiben unverifiziert.

## US-2.21: Prüfobjekte anlegen und auflisten

Im bestehenden Managerabschnitt öffnet die Reise die Prüfobjekteliste direkt und prüft Leerzustand, Aktion und h1-Fokus. Anschließend wird mit Tastatur eine vorhandene US-2.17-Kategorie gewählt, ein Prüfobjekt mit Umlaut angelegt und Name/Kategoriename, Textmarker, Fokus und fehlende Erfolgsmeldung geprüft. Der Fehlerabschnitt navigiert direkt zum Formular, prüft den Duplikatfehler bei abweichender Großschreibung samt Eingabeerhalt, Pflichtfehler, den Verwerfungsdialog, die Liste bei 320 px und den Rücklink.

Der Abschnitt gehört zum einmaligen frischen Wellenlauf: `docker compose down -v`, `docker compose up -d --build`, auf alle drei Container `healthy` warten und das Smoke-Skript im Hintergrund starten. Kein zweiter frischer Stacklauf und keine Gegenprobe in diesem Auftrag. Bei Rot zuerst Browserdaten/Skriptfehler diagnostizieren; falls korrigiert wird, am laufenden Stack ab der Fehlerstelle weiterprüfen. Danach `docker compose down` ohne `-v`. Screenreader, weitere Browser und Zoom bleiben unverifiziert.

## US-2.22: Prüfobjekt umbenennen

Der Zusatz navigiert direkt zur Umbenennen-Seite, prüft die vorbelegte Eingabe und die nur lesbare Kategorie mit Hinweis. Anschließend ändert er die Schreibweise und erwartet „Umbenannt“ sowie Fokus auf dem Eintrag. Für den Fehlerpfad wird ein zweites Prüfobjekt derselben Kategorie angelegt und als Duplikatname eingetragen; Feldfehler, erhaltener Wert und Fokus werden geprüft. Abschließend wird „Abbrechen“ mit geänderter Eingabe ausgeführt und der Verwerfungsdialog bestätigt. Echte Mausereignisse, Wartebedingungen auf konkrete Elemente und boolesche Ausdrücke.

Dieser Abschnitt wird ausschließlich im einmaligen frischen Wellenlauf des Orchestrators ausgeführt; in diesem Entwicklerauftrag erfolgt kein Stacklauf. Screenreader, weitere Browser, Touch und responsive Zoom/Textskalierung bleiben unverifiziert.

## US-2.23: Prüfmerkmaltyp einer Kategorie zuordnen und gewichten

Der Zusatz öffnet eine Kategorie über den Namenslink, ordnet den zuvor in US-2.19 angelegten Prüfmerkmaltyp zu, prüft „Neu zugeordnet“, den Zähler, das geleerte Auswahlfeld und den Fokus. Anschließend ändert er die Gewichtung inline und kontrolliert den zurückgegebenen Auslöserfokus. Der Fehlerpfad prüft Gewichtung 11 und leer jeweils mit Feldmeldung, Fokus und erhaltener Eingabe. Zum Abschluss werden Detailseite bei 320 px ohne horizontalen Seitenscroll und der Rückweg zur Kategorienliste geprüft. Er verwendet direkte Navigation zum Start der Story, echte Mausereignisse und Tastatureingaben.

Der Abschnitt gehört zum einmaligen frischen Wellenlauf: `docker compose down -v`, dann `docker compose up -d --build`; das Startpasswort stammt aus `.env` und wird nie ausgegeben. Bei Rot zuerst Browser-/Skriptfehler diagnostizieren; Korrekturen am laufenden Stack ab der Fehlerstelle fortsetzen. Am Ende `docker compose down` ohne `-v`. Screenreader, andere Browser und Zoom/Textskalierung bleiben unverifiziert.

## US-2.24: Prüfmerkmale eines Prüfobjekts

Der Zusatz öffnet ein Prüfobjekt per Namenslink und stellt für seinen eigenen Abschnitt sicher, dass ein Kategorie-Prüfmerkmaltyp zugeordnet ist. Der letzte verfügbare Typ wird angelegt; deshalb prüft der Lauf den Fokus auf dem zugänglich benannten, neu markierten Eintrag und dass das Formular verschwindet. Danach ändert und leert er die Standardmenge, entfernt das Prüfmerkmal mit Dialog (Fokus zuerst „Abbrechen“) und prüft Zähler 0 sowie den Fokus auf der Abschnittsüberschrift. Nach dem Entfernen muss das Formular wieder erscheinen; dort prüft der Fehlerpfad Standardmenge 0 mit exaktem Feldfehler, Fokus und Eingabeerhalt, ohne ein Prüfmerkmal anzulegen. Abschließend werden 320 px ohne Seitenscroll und der Rückweg zur Prüfobjektliste geprüft. Daten wie Typname und Einheit werden dynamisch verwendet; der Abschnitt verlässt sich nicht auf frühere Zuordnungen oder deren Einheiten.

Der Abschnitt gehört zum einmaligen frischen Wellenlauf: `docker compose down -v`, dann `docker compose up -d --build`; das Startpasswort stammt aus `.env` und wird nie ausgegeben. Bei Rot zuerst Browser-/Skriptfehler diagnostizieren; Korrekturen am laufenden Stack ab der Fehlerstelle fortsetzen und nur bei geänderten Frontendquellen das Frontend-Image neu bauen. Am Ende `docker compose down` ohne `-v`. Keine Gegenprobe in diesem Auftrag. Screenreader, andere Browser, Touch und Zoom/Textskalierung bleiben unverifiziert.

## US-2.25: Prüfmerkmaltyp-Zuordnung entfernen

Der Datenabschnitt `sections/e2-schema-loeschen.mjs` prüft auf dem Seed-Mandanten `Schema Loeschen` die freie Zuordnung `LZ Frei` (Escape, Abbrechen, genau ein DELETE ohne Version, Zähler „Prüfmerkmaltypen (0)“, Abschnittsüberschrift fokussiert) und die durch das Prüfmerkmal von `LZ Blockiert Objekt` blockierte Zuordnung `LZ Blockiert`. Die Blockademeldung nennt das Prüfobjekt, hält den Fokus auf der Hauptaktion und bleibt bei 320 px bedienbar. Erst nach den lesenden Blockadeprüfungen wird das Prüfmerkmal entfernt und anschließend die Zuordnung erfolgreich entfernt.

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 anna US-2.25 " --login anna`. Position: nach `E2 anna US-2.29 ` in Phase 3, Gruppe `e2-anna`; die Anmeldung wird mit den anna-Abschnitten geteilt. Folgezustand: Zuordnungen `LZ Frei` und `LZ Blockiert` sind entfernt; das Prüfmerkmal von `LZ Blockiert Objekt` ist entfernt.

## US-2.26: Prüfobjekt löschen

Der Datenabschnitt prüft auf `Schema Loeschen` zunächst `LO Abbrechen`: der Dialog nennt „sein 1 Prüfmerkmal“, Abbrechen und Escape lassen Objekt und Zähler unverändert und stellen den Fokus wieder her. Für `LO Loeschen` prüft er den Dialog bei 320 px und danach das bestätigte Löschen mit genau einem DELETE ohne Version, Listenwechsel ohne Erfolgsmeldung und Fokus auf der Listen-h1. Der gekoppelte Folgeschritt legt den gelöschten Namen in anderer Schreibweise erneut an.

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 anna US-2.26 " --login anna`. Position: direkt nach `E2 anna US-2.25 `, Gruppe `e2-anna`. Folgezustand: `LO Loeschen` ist gelöscht und der Prüfobjektname in anderer Schreibweise wieder vergeben. Beide Abschnitte verbrauchen Daten; für Wiederholung ist eine frische Basis erforderlich.

## US-2.27: Kategorie löschen

Der Zusatz legt nach den US-2.26-Schritten eigene Kategorie-, Prüfmerkmaltyp-, Zuordnungs- und Prüfobjektdaten an. Er prüft Abbrechen/Escape mit Zuordnungszahl und Rückfokus, danach die Blockade durch das eigene Prüfobjekt samt Dialogfokus, erhaltener Zuordnung und wiederholbarem Versuch. Ein parallel über eine separate API-Anfrage gelöschtes Objekt belegt den 404-Dialog und das Neuladen beim Schließen. Anschließend wird das Prüfobjekt über seine Detailseite entfernt und die Kategorie erneut gelöscht: genau ein DELETE ohne Version, Kategorienliste mit h1-Fokus ohne Erfolgsmeldung, fortbestehender Prüfmerkmaltyp und wieder vergebbarer Kategoriename. Der Konfliktdialog sowie Dialog und Aktionen werden bei 320 px auf Seitenscroll und Bedienbarkeit geprüft.

Der Abschnitt gehört zum einmaligen frischen Wellenlauf: vor jedem Lauf `docker compose down -v`, dann `docker compose up -d --build`; Typecheck vorher ausführen und Startpasswort nur aus der lokalen `.env` beziehen, nie ausgeben. Bei Rot zuerst Browserzustand diagnostizieren und Skriptfehler von Anwendungsmängeln trennen; Korrekturen am laufenden Stack an der Fehlerstelle fortsetzen. Am Ende `docker compose down` ohne `-v`. Keine Gegenprobe in diesem Auftrag. Screenreader, andere Browser und Zoom/Textskalierung bleiben unverifiziert.

## US-2.23 und US-2.24: Kategoriezuordnung und Prüfmerkmale

`sections/e2-detail.mjs` enthält `E2 anna US-2.23 ` und `E2 anna US-2.24 ` auf dem Seed-Mandanten `Schema Detail` (`dataset/e2schema.mjs`). Jeder Schritt navigiert selbst und verwendet die seed-eigenen Objekte: US-2.23 ordnet `Detail Typ A` `Detail Zuordnen` zu, ändert bei `Detail Gewichtung` Typ B von 5 auf 7 und prüft dort 11/leer mit Feldfehler, Eingabe und Fokus. US-2.24 legt bei `Detail Anlegen` das Merkmal für den einzigen Typ C an (inklusive „Alle Prüfmerkmaltypen dieser Kategorie werden bereits verwendet.“), ändert/leert bei `Detail Menge` die Standardmenge 12/24, entfernt bei `Detail Entfernen` das Merkmal mit Dialogfokus und Zähler „Prüfmerkmale (0)“, und prüft Standardmenge 0 samt Feldfehler auf dem von Anfang an leeren `Detail Fehler`-Formular. Beide Abschnitte prüfen 320 px und ihren Rückweg. Die Combobox wartet auf geladene Optionen und `settle(400, 4000)` vor Eingabe. Die Prüfobjektseite trägt bis zum Eintreffen der Typen `.check-elements--loading` (nur Überschrift und Ladehinweis, keine Aktionen); Schritte warten auf `.check-elements:not(.check-elements--loading)` bzw. auf die Aktion selbst. Der Schritt „Layout bleibt stabil, wenn die Typen spät eintreffen“ verzögert die Typanfrage per `Page.addScriptToEvaluateOnNewDocument` um 1,5 s und prüft an `Detail Menge`, dass „Prüfobjekt löschen“ und „Prüfmerkmal entfernen“ nach der Typantwort höchstens 1 px von ihrer ersten sichtbaren Position abweichen.

Aufruf je auf frischer Datenbasis, da Zuordnung, Gewichtung, Anlage, Mengenänderung und Entfernung Seed-Daten verbrauchen:

```powershell
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 anna US-2.23 " --login anna
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 anna US-2.24 " --login anna
```

Gegenproben mit frischer Basis: G1 verfälscht „Prüfmerkmaltypen (1)“ zu „(2)“ im Zuordnungsschritt; erwartet wird Rot an „Zähler Prüfmerkmaltypen (1) fehlt“. G2 verfälscht „Prüfmerkmale (0)“ zu „(1)“ im Entfernen-Schritt; erwartet wird Rot an „Prüfmerkmale (0) und Abschnittsfokus“. Danach Originalhash prüfen und denselben Abschnitt wieder grün ausführen. US-2.17 bis 2.20 sind in `sections/e2-kategorien-typen.mjs` als Datenabschnitte umgesetzt. Screenreader, andere Browser und Zoom/Textskalierung bleiben unverifiziert.

## US-2.28: Prüfmerkmaltyp löschen

Der Zusatz legt eigene Kategorie-, Prüfmerkmaltyp- und Zuordnungsdaten an. Er prüft Abbrechen/Escape mit Dialogtext, sicherem Anfangsfokus und Rückfokus, danach die Blockade durch die eigene Kategorie samt Dialogfokus, unveränderter Ressource und geleerter Meldung beim erneuten Öffnen. Anschließend wird die Zuordnung in der Kategorieansicht entfernt; das Typ-Löschen gelingt mit genau einem DELETE ohne Version, ersetzendem Wechsel zur Liste, h1-Fokus und ohne Erfolgsmeldung. Der Typname wird danach in anderer Schreibweise erneut angelegt. Bei 320 px bleiben Dialog, Blockademeldung, Namensliste und beide Aktionen bedienbar, ohne horizontalen Seitenscroll.

## US-2.15/2.16 und US-2.21/2.22: Prüferbereich und Prüfobjekte

`sections/e2-pruefer.mjs` enthält den Abschnitt `E2 anna US-2.15 ` auf den Seed-Mandanten `Pruefer Ansicht`, `Pruefer Zuordnen` und `Pruefer Entziehen`. Er prüft Managerrolle, leere Auswahl, Selbstzuordnung mit anschließend gezieltem Entzug des ausdrücklichen Prüfrechts, 320 px und Rücklink. `Pruefer Zuordnen` verbraucht `dora` per Tastatur und erwartet „2 Personen mit Prüfrecht“; der US-2.16-Schritt erwartet Escape ohne Mutation, bestätigten Entzug, „1 Person mit Prüfrecht“ und dora wieder als Kandidatin. Alle Schritte beginnen mit dem Datenpräfix `E2 anna US-2.15 `, navigieren selbst und teilen `e2-anna`.

`sections/e2-objekte.mjs` enthält `E2 anna US-2.21 ` auf `Schema Leer` und `Objekte Anlegen`, sowie `E2 anna US-2.22 ` auf `Schema Aendern`. US-2.21 legt `Raum` in `Räume & Öl` an, prüft den bestehenden `Vorhanden O`-Duplikatpfad, Pflichtfehler, Verwerfen, 320 px und Rücklink. US-2.22 benennt `objekt schreibweise` um und prüft den Duplikatfehler gegen `Objekt Quelle`/`Objekt Ziel` samt Abbrechen. Alle Texte und Seed-Namen stammen aus `dataset/e2schema.mjs`; jede Story navigiert unabhängig.

Aufruf und frische Basis (die Zuweisung bzw. Anlage/Umbenennung verbraucht Seed-Daten):

```powershell
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 anna US-2.15 " --login anna
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 anna US-2.21 " --login anna
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 anna US-2.22 " --login anna
```

US-2.17 bis 2.22 sind Datenabschnitte in `sections/e2-kategorien-typen.mjs` und `sections/e2-objekte.mjs`. Die neu1- und US-2.14-Prüfschritte sind im Datenabschnitt `sections/e2-neu1.mjs` zusammengeführt. Zufällige Administrator-/Managerpasswörter werden nur noch in den tatsächlich erzeugenden Abschnitten angelegt.

## US-2.17 bis US-2.20: Kategorien und Prüfmerkmaltypen

`sections/e2-kategorien-typen.mjs` enthaelt die Kategorien- und Pruefmerkmaltyp-Schritte einschliesslich der Kategorien-Responsive-/Ruecklinkschritte. Jeder Schritt navigiert selbst, verwendet die Seed-Mandanten aus `dataset/e2schema.mjs` und läuft mit anna in `e2-anna`. US-2.17 prüft `Schema Leer`, „1 Kategorie“ vor der Anlage und „2 Kategorien“ danach auf `Kategorien Anlegen`, einschließlich `Vorhanden K`, Umlaut/`&`, Markierung/Fokus, Duplikat, Pflichtfeld, Verwerfungsdialog/Escape, 320 px und Rücklink. US-2.18 ändert `kategorie schreibweise` und prüft `Kategorie Quelle` gegen `Kategorie Ziel` mit Feldfehler und Abbrechen. US-2.19 prüft den Typen-Leerzustand, `Vorhanden T`, legt `Fenster` mit „Stück“ und `Fläche` ohne Einheit an und deckt Duplikat, 21-Zeichen-Einheit, Pflichtfeld, Verwerfen, 320 px und Rücklink ab. US-2.20 ändert `Einheit Aendern` auf „m²“ samt Marker/Fokus/Neuladen und leert bei `Einheit Leeren` die Einheit; `Typ Ziel` dient als Duplikatkontrolle, anschließend werden 21 Zeichen und Abbrechen geprüft. Die Kategorienschritte mit 320 px und Rücklink sind getrennt und beide auf `Kategorien Anlegen` lesend.

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 anna US-2.17 " --login anna` (entsprechend US-2.18, US-2.19 oder US-2.20). Jeder Lauf benötigt eine frische Basis, da Kategorienamen und Einheiten verändert beziehungsweise angelegt werden. Screenreader, weitere Browser, Touch und Zoom/Textskalierung bleiben unverifiziert.

## US-2.27 und US-2.28: Kategorien und Prüfmerkmaltypen löschen

`sections/e2-schema-loeschen.mjs` enthält die Seed-basierten Abschnitte `E2 anna US-2.27 ` und `E2 anna US-2.28 ` auf `Schema Loeschen`, in der Gruppe `e2-anna`. Die Anmeldung übernimmt `--login anna` beziehungsweise `prepareDataSection`; jeder Schritt navigiert selbst. US-2.27 liest `LK Abbrechen` für Escape/Abbrechen und den Dialog bei 320 px; `LK Blockiert` für die Prüfobjekt-Blockade, wiederholten Versuch und Fokus; `LK 404` wird im Schritt per Browser-`fetch` gelöscht, worauf der Dialog-404 geprüft wird; zuletzt wird `LK Loeschen Objekt` entfernt, `LK Loeschen` mit genau einem Kategorie-DELETE gelöscht, der fortbestehende Typ geprüft und der Kategoriename in Großschreibung neu vergeben. Die 320-px-Ansicht wird auf dem nicht verbrauchten `LK Abbrechen` geprüft, damit keine Neuanlage für den Responsive-Schritt nötig ist.

US-2.28 prüft Escape/Abbrechen an `LT Abbrechen`. Die Blockade an `LT Blockiert` nennt `LT Blockiert Kategorie`, hält Fokus und Meldung im Dialog und wird bei 320 px geprüft; erst nach einer Wiederholung wird die Zuordnung entfernt. Anschließend wird `LT Loeschen` mit genau einem DELETE gelöscht, der Name in Großschreibung neu vergeben und bei 320 px die verbliebene Blockade sowie die Typenliste geprüft. Reihenfolge von Blockade/320 px vor Auflösung folgt Plan E2, Abschnitt 3.4.

Teilläufe jeweils auf frischer Basis, da die Schritte Seed-Daten verändern:

```powershell
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 anna US-2.27 " --login anna
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 anna US-2.28 " --login anna
```

Gegenproben auf je frischer Basis: G1 verfälscht den Sollwert `categoryDeleteRequests.length === before + 1` im Schritt `E2 anna US-2.27 Prüfobjekt und Kategorie löschen`; erwartet wird Rot an „Erwartet genau ein Kategorie-DELETE“. G2 verfälscht den erwarteten Kategorienamen `LT Blockiert Kategorie` im Schritt `E2 anna US-2.28 Blockade und 320 px`; erwartet wird Rot an der Assertion, dass die Blockademeldung genau diese Kategorie nennt. Nach jeder Gegenprobe Originalhash wiederherstellen und denselben Abschnitt grün ausführen. Bildschirmleser, andere Browser, Touch und Zoom/Textskalierung bleiben unverifiziert.

Der Abschnitt gehört zum einmaligen frischen Wellenlauf: vor jedem Lauf `docker compose down -v`, dann `docker compose up -d --build`; Typecheck vorher ausführen und Startpasswort nur aus der lokalen `.env` beziehen, nie ausgeben. Bei Rot zuerst Browserzustand diagnostizieren und Skriptfehler von Anwendungsmängeln trennen; Korrekturen am laufenden Stack an der Fehlerstelle fortsetzen. Am Ende `docker compose down` ohne `-v`. Keine Gegenprobe in diesem Auftrag. Screenreader, andere Browser und Zoom/Textskalierung bleiben unverifiziert.

## US-2.29: Mandant löschen

Die US-2.29-Prüfungen laufen als drei Datenabschnitte auf den Seed-Mandanten aus `dataset/e2loeschen.mjs`: `E2 admin US-2.29 ` (Abbrechen/Escape auf `Loeschen`, Folge auf `Loeschen Inhalt`, Löschen von `Loeschen Leer` mit genau einem DELETE/204, Fokus und Wiedervergabe in Grossschreibung), danach `E2 anna US-2.29 ` (Inhaltsmandant bleibt sichtbar, leerer Mandant nicht) und `E2 lena US-2.29 ` (Mandantenliste leer, alte Adresse nicht erreichbar). Reihenfolge admin → anna → lena ist erforderlich, da die beiden Zugriffsprüfungen nach dem Löschen stattfinden. Aufruf je Abschnitt mit passendem Konto und Präfix, jeweils frische Basis vor Wiederholung, da `Loeschen Leer` verbraucht wird. Die frühere Testbenutzer-/Mandantenanlage und Erstanmeldungen entfallen: Seed-Objekte enthalten `Loeschen Leer` (Managerin lena) und `Loeschen Inhalt` (Managerin anna, eine Kategorie).

Der Zusatz läuft im einmaligen frischen Wellenlauf. Vorher Frontend-Typecheck, danach eigener Stack mit `docker compose down -v` und `docker compose up -d --build`; Startpasswort nur aus `.env` beziehen und nie ausgeben. Bei Rot zuerst den Browserzustand diagnostizieren; Skriptfehler und Anwendungsmangel unterscheiden und Korrekturen am laufenden Stack prüfen. Am Ende `docker compose down` ohne `-v`. Screenreader, weitere Browser, Touch und Zoom/Textskalierung bleiben unverifiziert.

## US-2.30: Demo-Reise E2

Der E2-Demo-Aufbau und die abhängigen Lösch-/Duplikatprüfungen sind Datenabschnitte in Phase 3 und verwenden die Konstanten `E2_DEMO` aus `dataset/e2demo.mjs`. `Demo Leer` startet leer; `Demo Fertig` enthält bereits Sanitär, Sauberkeit (Stück), WC und das Prüfmerkmal mit Standardmenge 3. Die Abschnitte verändern ihre Seed-Objekte und verbrauchen sie. Der anschliessende Administratorabschnitt „Mandant mit Inhalt“ liest die Klinik-Nord-Zählungen aus der Datenbasis und vergleicht sie im Löschdialog mit der API; Escape bricht ab, der Mandant bleibt bestehen.

Benannte Schritte und Aufruf:

- `E2 admin E2-Demo Mandant und Manager zuordnen`: ordnet anna dem vorhandenen `Demo Leer` zu; der Leerzustand ohne Manager wird zuvor geprüft.
- `E2 anna E2-Demo Reise Schema anlegen` und `E2 anna E2-Demo Reise Gewichtung und Prüfmerkmal`: legen Sanitär, Sauberkeit/Stück, WC, Gewichtung 5 und Standardmenge 3 als gekoppelte Reise an.
- `E2 anna E2-Demo Fertig Zuordnung entfernen: blockiert`, `E2 anna E2-Demo Fertig Doppelter Name` und `E2 anna E2-Demo Fertig Löschen mit Abhängigkeit`: prüfen die vorhandene WC-Blockade, den Duplikatnamen `sanitär` gegen `Sanitär` und das Entfernen von Prüfmerkmal/Zuordnung vor der durch WC blockierten Kategorie. Der Doppelklick muss genau ein Kategorie-DELETE ergeben.

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 admin E2-Demo " --login admin` und `--only "E2 anna E2-Demo " --login anna` (Teilstring-Präfix: anna führt sowohl die Reise- als auch Fertig-Schritte aus). Der Administratorabschnitt `E2 admin Mandant mit Inhalt` folgt direkt danach. Position: Phase 3 am Anfang der E2-Demo-Folge; Gruppe `e2-admin`, danach zwei anna-Gruppenabschnitte `e2-anna`. Folgezustand: `Demo Leer` hat anna, Kategorie, Typ, Prüfobjekt und Prüfmerkmal; in `Demo Fertig` sind Prüfmerkmal und Zuordnung entfernt, die Kategorie besteht wegen WC weiter. Beide Konten/Objekte sind beim Wiederholungslauf verbraucht: vor jedem Lauf `scripts\dev\db-up.ps1 -Fresh -Name basis`, danach `scripts\dev\backend-up.ps1` und `scripts\dev\dev-status.ps1`. Gegenproben G1/G2 benötigen ebenfalls je frische Basis: G1 verfälscht im Löschschritt die Erwartung `categoryDeleteRequests.length === categoryDeleteBefore + 1`; erwartet wird Rot an „Erwartet genau ein Kategorie-DELETE“. G2 verfälscht den Sollwert `E2_DEMO.unit` der Blockademeldung; erwartet wird Rot an „Dialog bleibt mit betroffenem WC offen“. Danach Originaldatei mit identischem Hash und aktualisiertem `LastWriteTime` wiederherstellen und denselben Abschnitt grün ausführen.

Der Datenabschnitt `E2 admin Mandant mit Inhalt Löschfolgen sichtbar, Abbruch ohne Wirkung` läuft lesend auf Klinik Nord. Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 admin Mandant mit Inhalt " --login admin`. Position: direkt nach `E2 admin E2-Demo ` in Phase 3; dieselbe Gruppe `e2-admin`, keine zusätzliche Anmeldung im Gesamtlauf. Folgezustand: Löschdialog per Escape geschlossen, Klinik Nord unverändert. Wiederholbar ohne frische Basis, da keine Daten verändert werden. Die früheren Schritte „Aufräumen und Mandant löschen“, „Mandantengrenze“ und „Mandant nicht mehr vorhanden“ sind gestrichen: die Löschzählungen deckt dieser Schritt, DELETE 204 und Mandantenentfernung deckt `US-4.6 Alles löschen`; Mandantengrenze bleibt in `US-3.10 Mandantengrenze`, die Benutzerlöschung wird im späteren Paket 3 mit `emil` abgedeckt.

Der Datenabschnitt `E2 admin E1 ` verschiebt die sechs E1-Benutzerprüfungen in Phase 3: Duplikat gegen den vorhandenen Benutzer anna, Passwort-Reset und Löschdialog für emil sowie Eigenkonto, Abmelden/Schutz und Rückkehrpfad für security_admin. Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 admin E1 " --login admin`. Vor jedem Lauf frische Basis einspielen, da emil nach der Löschung verbraucht ist. Die Abschnitte stehen direkt nach E2 admin E2-Demo und Mandant mit Inhalt; Abmelden und Rückkehrpfad bilden die letzten Schritte der Admin-Gruppe. Folgezustand: security_admin angemeldet auf `/users?x=1#y`.

Stolpersteine (Skriptfehler im ersten Lauf): Nach `navigateDirect` immer auf das konkrete Element warten, nicht nur auf Pfad oder `h1` (die Seite zeigt zuerst „Anmeldung wird geprüft.“ bzw. „Benutzer wird geladen.“); Prüferzuordnung und Pflegeseiten gehören zum Manager, nicht zum Administrator.

Gegenproben (Kopie nach den allgemeinen Regeln unter „Gegenprobe“, Compose-Projekt `checkitprobe`, frischer Stack je Variante):

1. Variante (a): in `frontend/src/features/categories/CategoryTypesSection.tsx` im Zweig `CATEGORY_TYPE_IN_USE` zusätzlich `setRemoveTarget(undefined);` aufrufen (Dialog schließt bei Blockade). Das neue Gegenprobeziel ist „E2 anna US-2.25 Zuordnung mit Prüfmerkmal blockiert -> Namen, Fokus, 320 px und auflösen“; es muss rot werden, weil der Dialog mit der Blockademeldung nicht offen bleibt.
2. Variante (b): in `backend/src/main/java/de/oopexpert/checkit/application/ClientContextResolver.java` in `forMember` die Zeile `if (role == null) throw new NotFoundException("CLIENT_NOT_FOUND");` durch `if (role == null) role = ClientRole.MANAGER;` ersetzen (Mandantengrenze entfernt). Ergebnis: Lauf 122/124, rot an „Mandantengrenze“ und am älteren Schritt „US-2.14 fremder Mandant -> …“.

Der unveränderte Stand ist grün (124/124 im Hauptstack, kein Fehlschlag, keine Bereinigungshinweise). Probe-Container, -Volume, -Images und die Temp-Kopie wurden danach entfernt. Ohne `SMOKE_ADMIN_START_PASSWORD` endet das Skript mit Exit-Code 2. Screenreader, andere Browser/Engines, Touch und Zoom/Textskalierung bleiben unverifiziert.

## Robustheit des Skripts (Welle 23, US-2.34)

## US-2.32: Zuletzt bearbeitet

`E2 zoe US-2.32 Startseite listet zuletzt bearbeitete Objekte` verwendet `Zuletzt Mandant` aus `dataset/e2zuletzt.mjs`. Geprüft werden genau drei Einträge (Typ, Kategorie, Prüfobjekt `Zuletzt Objekt`), Bearbeiter `zoe`, Sortierung mit dem Prüfobjekt zuerst, Datumsformat, 320-px-Layout und Navigation vom ersten Eintrag zum Prüfobjekt. Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "E2 zoe US-2.32 " --login zoe`. Der Abschnitt ist lesend und wiederholbar; danach zoe auf dem Prüfobjekt von `Zuletzt Mandant`.

Das Skript fängt bekannte Wettläufe zwischen Skript und Seite ab und meldet jeden als `HINWEIS` im Protokoll (Hinweise sind Messdaten: sie zeigen, wo das Skript auf Wettläufe stößt):

- **Schnellabbruch:** Antwortet der Browser dreimal in Folge nicht auf DevTools-Befehle (je 10 s), bricht der Lauf mit `ABBRUCH: Browser antwortet nicht mehr …` ab und zählt als fehlgeschlagen (früher: 50 Folgeschritte mit je 20 s, 18 Minuten Stille). Belegt durch Einfrieren des Browsers mitten im Lauf: Abbruch nach ca. 25 s.
- **JavaScript-Dialoge:** Ein offener Dialog (z. B. `beforeunload` der Formulare bei ungespeicherten Eingaben) blockiert den Renderer. Das Skript bestätigt ihn und schreibt `HINWEIS JavaScript-Dialog …`.
- **Klick mit Trefferprüfung:** Vor dem Drücken prüft `click` per `elementFromPoint`, ob an der Klickstelle noch das Ziel liegt (oder ein Nachfahre), und misst sonst bis zu dreimal neu (`HINWEIS Layout hat sich vor dem Klick verschoben …` mit dem Element, das stattdessen dort liegt). Vorher traf die gemessene Mitte nicht mehr, wenn z. B. eine „wird geladen“-Zeile über der Liste nach der Antwort verschwand.
- **Netzwerkruhe:** Vor jeder Zielmessung wartet `settle` (höchstens 3 s), bis die letzte Netzwerkaktivität 150 ms her ist. Offene Anfragen werden bewusst nicht gezählt (nicht jede meldet ein Ende; die erste Fassung wartete bei jedem Klick die volle Zeit).
- **Abmelden:** `logout` öffnet das Kontomenü, klickt „Abmelden“ und wiederholt bis zu dreimal, wenn die Anmeldeseite nicht erscheint (das Menü schließt sich, sobald die Seite beim Laden den Fokus verschiebt).

Hintergrundläufe brauchen eine Gesamtfrist (ein Lauf dauert ca. 220 bis 250 s): Fortschritt in kurzen Abständen aus der Ausgabedatei lesen, nicht blockierend warten. Nach einem Lauf mit manipulierter Kopie das Image `checkit-frontend:local` aus dem echten Stand neu bauen (`docker compose build`), weil der Image-Name projektübergreifend gleich ist. Bei Gegenproben mit Backend-Manipulation auch `checkit-backend:local` aus dem Original neu bauen. Eine Gegenprobe zählt nur, wenn die erwartete Assertion im benannten Schritt rot wird; die wörtliche Fehlermeldung im Ergebnis lesen. Ein beliebiger Exit-Code 1 oder ein früherer Fehler belegt die Gegenprobe nicht.
Isolierter Hintergrundlauf: `scripts/smoke/run-isolated.ps1 -Out <Datei> [-Build]` setzt im eigenen Compose-Projekt `checkitsmoke` (Ports 58441/38080/38081) einen frischen Stack auf und startet den Rauchtest im Hintergrund (kehrt sofort zurueck, die eigene Instanz `checkit` bleibt unberuehrt). Standard sind 4 Worker mit 10 s Versatz; Parallellauf ist zu bevorzugen, bis Hinweise auf Instabilitaet vorliegen, erst dann `-Workers 1` (seriell). Den Fortschritt in kurzen Abfragen aus der Ausgabedatei lesen; am Ende `docker compose -p checkitsmoke down -v` (mit gesetzten `CHECKIT_*`-Variablen).

## US-3.10: Demo-Reise E3

Die E3-Reise läuft in vier getrennten Mandanten der Datenbasis (`dataset/profilreise.mjs`, Konstanten `PROFILE_REISE`), jeweils mit anna als Managerin und ohne Prüfer. `Profile Erstanlage` beginnt mit Sanitär/Sauberkeit und leerer Profilliste; im Browser entstehen Profil `Standard` und die Qualitätsmerkmaltypen `sichtbar sauber` und `geruchsfrei`. `Profile Haken` startet mit leerer Matrix, Schema Sanitär/Flur und drei Prüfobjekten; drei Haken ergeben fünf notwendige Bewertungen für drei Prüfobjekte. `Profile Abnahme` enthält drei vorbelegte Zellen und Fenster als unzugeordneten Typ; WC 3 erhöht die Vorschau auf sieben, die unmarkierte Fensterzuordnung lässt sie bei sieben, der Fensterhaken erhöht sie auf zehn. `Profile Reise` enthält vier gesetzte Zellen und Büro 1 als nicht abgedecktes Prüfobjekt; die API-Vorschau liefert **7 notwendige Bewertungen für 3 Prüfobjekte** sowie Büro 1 als nicht abgedeckt. Der Leseabschnitt prüft Blockaden, Tastaturpersistenz und 320 px.

Die früheren Mutationen an Klinik Nord entfallen: die vier Abschnitte lesen ihre eigenen Seed-Mandanten, Änderungen einer Reise verbrauchen keine Daten der anderen. `E2 admin Mandant mit Inhalt` liest die Klinik-Nord-Zählungen zur Laufzeit; DELETE 204 und Mandantenentfernung prüft `US-4.6`. Die Mandantengrenze und Rollen bleiben separate Datenabschnitte.

Die Reise-Schritte sind unter `US-3.10 Reise Erstanlage `, `US-3.10 Reise Haken `, `US-3.10 Reise Abnahme ` und `US-3.10 Reise Lesen ` registriert. Die früheren Aufbauschritte in Klinik Nord sind entfernt. „Mandant mit Inhalt“ bleibt als lesender E2-Datenabschnitt erhalten. „US-3.10 Mandantengrenze Prüfprofile“ ist ein separater Datenabschnitt in Phase 3 (`sections/e3-mandantengrenze.mjs`); ebenso „US-3.6 Löschblockaden durch Prüfprofile“ (`sections/e3-profilsperre.mjs`).

**US-3.10 Mandantengrenze (Datenabschnitt, Pilot der E3-Umstellung):** Zwei benannte Schritte, Startkonto `anna` (`DATA_SECTIONS`, Präfix `US-3.10 Mandantengrenze`). „US-3.10 Mandantengrenze Prüfprofile“ prüft zuerst per `/api/my/clients`, dass `anna` `Freigabe Fremd` nicht verwalten darf, öffnet dann `/my-clients/Freigabe%20Fremd/profiles` und erwartet „Dieser Mandant existiert nicht mehr.“ ohne Profilliste. Die Positivkontrolle „US-3.10 Mandantengrenze Eigener Mandant sichtbar“ erwartet auf `/my-clients/Klinik%20Nord/profiles` die Überschrift „Prüfprofile“ und das Profil `Standard`, damit der erste Schritt nicht grün ist, weil die Route immer „nicht vorhanden“ zeigt. Der Abschnitt arbeitet nur lesend, legt keine Daten an und ändert den Datenbasis-Hash nicht; er ist ohne frische Datenbasis beliebig oft wiederholbar. Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.10 Mandantengrenze" --login anna`. Position: nach US-4.30c, vor dem Aufräumabschnitt, der die Datenschritte ausführt. Folgezustand: `anna` angemeldet auf der Prüfprofilliste von Klinik Nord, nichts verändert. Gegenprobe: in einer Kopie den Sollwert „Dieser Mandant existiert nicht mehr.“ (Negativschritt) bzw. „Prüfprofile“ (Positivkontrolle) verfälschen; der jeweilige Schritt wird an „Prüfprofiladresse des fremden Mandanten zeigt Nichtvorhanden“ bzw. „Prüfprofilliste des eigenen Mandanten zeigt das Profil“ rot.

**Rollen (Datenabschnitte anna/ben/admin, R6-Umstellung):** `sections/e3-rollen.mjs`, in `DATA_SECTIONS` je Konto ein Präfix: `Rollen anna ` (Gruppe `rollen-anna`, teilt die Anmeldung mit „US-3.10 Mandantengrenze“), `Rollen ben `, `Rollen admin `. Grundlage ist die Datenbasis (Mandant `Klinik Nord`: anna Managerin, ben Prüfer, belegt in `dataset/basis.mjs` und je Konto per `/api/my/clients`). Alle elf Schritte sind nur lesend und ohne frische Basis beliebig oft wiederholbar. Sie ersetzen die fruehere Schritte „US-3.10 Prüfer und Administrator ohne Prüfprofile“, „US-3.10 Administrator ohne Prüfprofile“, „US-3.10 Manager ernennt keinen Manager“, „Prüfer ohne Pflegefunktionen“, „Administrator ohne Fachdaten“ und „Manager ernennt keinen Manager“ (je Aussage einmal, nur wortgleiche Wiederholungen entfallen):

| Schritt | Aussage | Art |
|---|---|---|
| `Rollen anna Managerzuordnung nicht angeboten` | anna: `/clients/Klinik%20Nord/managers` = „Keine Berechtigung“, keine Auswahl | Negativ |
| `Rollen anna Manager-POST liefert 403` | anna: `POST /api/clients/Klinik%20Nord/managers` = 403 `FORBIDDEN` | Negativ |
| `Rollen anna Prüferzuordnung sichtbar` | anna: `/my-clients/Klinik%20Nord/inspectors` mit Auswahl und ben | Positivkontrolle |
| `Rollen anna Mandantenübersicht zeigt Prüfprofile` | anna: Übersicht mit Bereichen „Prüfprofile“ und „Prüfer“ | Positivkontrolle |
| `Rollen ben Prüfprofile gesperrt` | ben: `/my-clients/Klinik%20Nord/profiles` = „Keine Berechtigung“ + „Sie dürfen diese Seite nicht aufrufen.“, kein Navigationspunkt „Prüfprofile“ | Negativ |
| `Rollen ben Kategorien gesperrt` | ben: `.../categories` = „Keine Berechtigung“ | Negativ |
| `Rollen ben Prüfungsliste sichtbar` | ben: `.../checks` mit „Prüfungen“ und „Neue Prüfung“ | Positivkontrolle |
| `Rollen ben Mandantenübersicht ohne Prüfprofile` | ben: Übersicht mit „Prüfungen“, ohne „Prüfprofile“ (dort steht die Navigation) | Positivkontrolle |
| `Rollen admin Prüfprofile gesperrt` | Administrator: `.../profiles` = „Keine Berechtigung“ + Text, kein Navigationspunkt „Prüfprofile“ | Negativ |
| `Rollen admin Kategorien gesperrt` | Administrator: `.../categories` = „Keine Berechtigung“ | Negativ |
| `Rollen admin Benutzerliste sichtbar` | Administrator: `/users` mit anna | Positivkontrolle |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "Rollen anna " --login anna` (analog `"Rollen ben " --login ben`, `"Rollen admin " --login admin`; Leerzeichen im Präfix beachten). Position: nach „US-3.10 Mandantengrenze“ (anna, dann ben, dann Administrator), vor dem Aufräumabschnitt, der die Datenschritte ausführt; Folgezustand: Administrator auf der Benutzerliste, nichts verändert. Die Benutzeranlage und Managerzuordnungen liegen im Administrator-Abschnitt `sections/e2-manager.mjs` (die ersten 15 Schritte); die neu1-Erstanmeldung läuft nun im eigenständigen Datenabschnitt `E2 neu1 `.

**US-3.6 Löschblockaden durch Prüfprofile (Datenabschnitt, R6-Umstellung):** `sections/e3-profilsperre.mjs`, Präfix `US-3.6 ` (`DATA_SECTIONS`: Konto `anna`, Gruppe `rollen-anna`, teilt die Anmeldung mit „US-3.10 Mandantengrenze“; keine Neuanmeldung). Neue Daten: Mandant `Profile Sperre` (`dataset/profilsperre.mjs`, Konstante `PROFILE_SPERRE`): Managerin `anna`, kein Prüfer, Kategorie `Löschprobe` mit Prüfmerkmaltyp `Sperrmerkmal` (Gewichtung 5), kein Prüfobjekt, Profil `Blockade` mit Qualitätsmerkmaltyp `sperrsauber` und gesetzter Zelle. Drei Schritte, nur lesend (Dialog öffnen, Blockade auslösen = das Backend lehnt das DELETE mit 409 ab, abbrechen), ohne frische Basis beliebig oft wiederholbar:

| Schritt | Aussage | Art |
|---|---|---|
| `US-3.6 Zuordnungsdialog vor Bestätigung ohne Blockadehinweis` | Dialog „Zuordnung ‚Sperrmerkmal‘ aus Kategorie ‚Löschprobe‘ entfernen?“ zeigt vor der Bestätigung nur den Standardtext (Gewichtung 5), Abbrechen im Fokus, keine Blockademeldung, kein DELETE | Positivkontrolle |
| `US-3.6 Löschblockaden durch Prüfprofile` | Bestätigen: Dialog bleibt offen und nennt `Blockade`, „Betroffenes Prüfprofil (1):“ und „Entfernen Sie zuerst diese Qualitätsmerkmale in den Prüfprofilen.“, Fokus bleibt auf der Aktion, genau ein DELETE, Zuordnung bleibt, 320 px ohne Seitenscroll | Negativ |
| `US-3.6 Kategorie löschen durch Prüfprofil blockiert` | Standardtext mit „ihres 1 Prüfmerkmaltyps“ vor der Bestätigung, danach Blockade mit `Blockade`, Einleitung, Hinweis, Fokus, genau ein DELETE; nach Neuladen bestehen Kategorie und Zuordnung weiter | Positivkontrolle plus Negativ |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.6 " --login anna` (Leerzeichen im Präfix beachten). Position: Phase 3 nach „US-3.10 Mandantengrenze“ und vor „Rollen anna“ (gleiche Gruppe, dadurch keine Neuanmeldung zwischen Mandantengrenze, US-3.6 und Rollen anna); Folgezustand: `anna` angemeldet auf der Kategorie `Löschprobe` von `Profile Sperre`, nichts verändert. Der fruehere Schritt legte Profil, Kategorie und Typen mit Zufallssuffix an; die Objekte werden jetzt ausschließlich aus der Datenbasis gelesen. Die frühere zweite Hälfte (Mandant mit einem Profil per Oberfläche löschen, „Endgültig entfernt werden: 1 Prüfprofil“, ein DELETE, Mandant entfernt) entfällt: DELETE 204 und Mandantenentfernung belegt `US-4.6 Mandant mit sämtlichen Daten in einem DELETE löschen`; die Einzahl wird zusätzlich durch `ClientRenamePage.test.tsx` (T1) geprüft. Gegenprobe: in einer Kopie bzw. mit sofortiger Wiederherstellung (Hash, `LastWriteTime`) „Betroffenes Prüfprofil (1):“ im Schritt `US-3.6 Löschblockaden durch Prüfprofile` verfälschen: rot an „Zuordnungsblockade hat keine lesbare Einleitung oder Handlung“; die Fokus-Assertion auf `button:not(.button--danger)` umstellen: rot an „Fokus bleibt auf der Zuordnungsaktion“. Backend-Schutz: 409 `CATEGORY_TYPE_IN_USE`/`CATEGORY_IN_USE` mit Prüfprofilverweis. Gegenprobe 1 im Abschnitt „US-3.10: Demo-Reise E3“ (Frontend, Blockadedialog schließen) trifft den Schritt `US-3.6 Löschblockaden durch Prüfprofile`.

**US-3.11 Dezimal-Standardmenge (Datenabschnitt, R6-Umstellung, E3-Kette Welle 1):** `sections/e3-dezimal.mjs`, Präfix `US-3.11 ` (`DATA_SECTIONS`: Konto `anna`, Gruppe `rollen-anna`; trifft weder `US-3.1 ` noch `US-3.10 `, per `startsWith`). Daten: Mandant `Profile Dezimal` (`dataset/profilkette.mjs`, Konstante `PROFILE_DEZIMAL`): Managerin `anna`, Kategorie `Dezimalkategorie` mit den Prüfmerkmaltypen `Dezimaltyp` (m²) und `Dezimaltyp B` (Stück), Prüfobjekt `Dezimalraum A` ohne Prüfmerkmale, Prüfobjekt `Dezimalraum B` mit Prüfmerkmal `Dezimaltyp` und Standardmenge 12,5 (JSON-Zahl im Seed), kein Profil. Fünf Schritte, je Aussage einer, die Datenobjekte nicht in einer Kette verbraucht (nur Schritt 3 setzt Schritt 2 voraus):

| Schritt | Objekt | Aussage | Verbraucht |
|---|---|---|---|
| `US-3.11 Dezimal Punkt als Trennzeichen abgelehnt` | B | Positivkontrolle zu `anna` als Managerin; `Dezimaltyp B` mit „12.5“: Meldung „Geben Sie die Standardmenge als Zahl mit Komma an, zum Beispiel 12,5.“, Fokus am Feld, Eingabe bleibt, KEIN Request, weiter 1 Prüfmerkmal | nein |
| `US-3.11 Dezimal 12,5 anlegen als JSON-Zahl` | A | „12,5“ mit Komma angenommen (Positivkontrolle zum Punkt-Fall): ein Request mit JSON-Zahl 12.5, Anzeige „Standardmenge 12,5“, 1 Prüfmerkmal | A |
| `US-3.11 Dezimal 12,5 nach Neuladen angezeigt` | A | nach Neuladen weiter „Standardmenge 12,5“ (setzt den Vorschritt voraus) | nein |
| `US-3.11 Dezimal Vorbelegung im Ändern-Formular` | B | Änderungsformular mit „12,5“ (Komma) vorbelegt, nichts gespeichert | nein |
| `US-3.11 Dezimal ändern auf 7,125` | B | „7,125“ gespeichert und angezeigt, 1 Prüfmerkmal | B |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.11 " --login anna` (Leerzeichen im Präfix beachten). Position: Phase 3 nach „US-3.6 “ und vor „Rollen anna “ (gleiche Gruppe, keine Neuanmeldung); Folgezustand: `anna` angemeldet auf `Dezimalraum B` von `Profile Dezimal`; A und B sind verbraucht, vor einem Wiederholungslauf frische Basis einspielen (`scripts\dev\db-up.ps1 -Fresh -Name basis`, dann `scripts\dev\backend-up.ps1`). Der fruehere Schritt „US-3.11 Dezimal-Standardmenge“ (legte Kategorie/Typen/Prüfobjekt selbst an) ist gelöscht; Vor-/Nachbereitung im Nachlauf entfällt ebenfalls. Gegenprobe: in einer Kopie bzw. mit sofortiger Wiederherstellung (Hash, `LastWriteTime`) die Meldung „zum Beispiel 12,5.“ in `dotMessage` oder „7,125“ in `US-3.11 Dezimal ändern auf 7,125` verfälschen: rot an „Formatfehler und Fokus am Standardmengenfeld“ bzw. „Geänderte Standardmenge 7,125“.

**US-3.9 Prüfprofil löschen (Datenabschnitt, R6-Umstellung, E3-Kette Welle 1):** `sections/e3-profil-loeschen.mjs`, Präfix `US-3.9 ` (`DATA_SECTIONS`: Konto `anna`, Gruppe `rollen-anna`; in den anderen Abschnitten beginnt kein Schritt mit `US-3.9 `). Daten: Mandant `Profile Loeschen` (`dataset/profilkette.mjs`, Konstante `PROFILE_LOESCHEN`): Managerin `anna`, Profil `Kaskade` mit einem Qualitätsmerkmaltyp `Sauber` und einer gesetzten Zelle, Profil `Nichtmehr` ohne Typen. Vier Schritte; jeder navigiert selbst und wartet auf das konkrete Element:

| Schritt | Objekt | Aussage | Verbraucht |
|---|---|---|---|
| `US-3.9 Prüfprofil Löschdialog bei 320 px` | Kaskade | Positivkontrolle zu `anna` als Managerin; Tab-Zähler 1/1, Dialog „Prüfprofil ‚Kaskade‘ löschen?“, Abbrechen im Fokus, „sein 1 Qualitätsmerkmal“/„sein 1 Qualitätsmerkmaltyp“, 320 px erreichbar mit zwei Aktionen, Escape schließt, Fokus am Auslöser, KEIN DELETE | nein |
| `US-3.9 Prüfprofil löschen per Doppelklick` | Kaskade | Doppelklick auf Löschen: genau ein DELETE 204, Liste ohne Profil, Fokus auf h1, keine Erfolgsmeldung | Kaskade |
| `US-3.9 Prüfprofilname nach Löschen wiederverwendbar` | Kaskade | setzt den Vorschritt voraus (Voraussetzung per GET 404 geprüft): gleichnamig neu anlegen = 201 mit 0 Qualitätsmerkmaltypen, in der Liste sichtbar, wieder gelöscht | (legt den Namen an und löscht ihn) |
| `US-3.9 Prüfprofil zwischenzeitlich gelöscht: 404 im Dialog` | Nichtmehr | Seite geladen, Profil per fetch gelöscht (bewusstes Rennen), Löschen im Dialog = 404: Dialog bleibt mit „Dieses Prüfprofil existiert nicht mehr.“ offen, Schließen zeigt h1 mit Rückweg „Zurück zu den Prüfprofilen“ | Nichtmehr |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.9 " --login anna` (Leerzeichen im Präfix beachten). Position: Phase 3 nach „US-3.11 “ und vor „Rollen anna “ (gleiche Gruppe, keine Neuanmeldung); Folgezustand: `anna` angemeldet auf dem nicht mehr vorhandenen Profil `Nichtmehr`; `Kaskade` und `Nichtmehr` sind verbraucht, vor einem Wiederholungslauf frische Basis einspielen (`scripts\dev\db-up.ps1 -Fresh -Name basis`, dann `scripts\dev\backend-up.ps1`). Entfallen gegenüber dem Altschritt (legte Profil/Kategorie/Typ selbst an): das Anlegen der Testdaten und das Aufräumen von Kategorie/Typ (die Datenbasis trägt sie; die Kaskade der Zelle belegen der Dialog „sein 1 Qualitätsmerkmal“ und `CheckProfileRepositoryIT`). Die API-Prüfung „gleichnamig neu ohne Qualitätsmerkmaltypen“ bleibt bewusst im Rauchtest: `CheckProfileHttpSliceTest` belegt sie nur mit Fakes, nicht gegen die echte Datenbank. Gegenprobe: in einer Kopie bzw. mit sofortiger Wiederherstellung (Hash, `LastWriteTime`) „sein 1 Qualitätsmerkmal“ im ersten Schritt auf „sein 2 …“ oder den Text in `goneText` verfälschen: rot an „Dialog benennt die geladenen Anzahlen nicht singular“ bzw. „404 hält den Dialog mit verständlicher Meldung offen“ (Teilläufe `--only "US-3.9 Prüfprofil Löschdialog"` bzw. `--only "US-3.9 Prüfprofil zwischenzeitlich"`, bei Umlauten im Präfix das Wrapper-Skript mit UTF-8-BOM schreiben).

**US-3.8 Qualitätsmerkmaltyp löschen (Datenabschnitt, R6-Umstellung, E3-Kette Welle 1):** `sections/e3-qualitaetstyp-loeschen.mjs`, Präfix `US-3.8 ` (`DATA_SECTIONS`: `anna`, Gruppe `rollen-anna`). Daten: Mandant `Profile Typ Loeschen` (`PROFILE_TYP_LOESCHEN`): Profil `Typtest` mit genau zwei Qualitätsmerkmaltypen, `Blockiert` (Zelle gesetzt) und `Frei` (ohne Zelle). Zwei Schritte, eine Navigation:

| Schritt | Aussage | Verbraucht |
|---|---|---|
| `US-3.8 Qualitätsmerkmaltyp löschen` | Positivkontrolle zu `anna` als Managerin; „genau zwei Typen“ (Liste und Tab-Zähler) vor dem Löschen; Blockade von `Blockiert`: Dialog mit Fokus auf Abbrechen, Meldung „Löschtest / Prüfmerkmal“, Fokus an der Aktion, Typ bleibt in der Liste, 320 px ohne Seitenscroll; `Frei` löschen: Zähler 2 -> 1, `Blockiert` bleibt | `Frei` |
| `US-3.8 Fokus nach Löschen auf der h1` | liest den Seitenzustand des Vorschritts (Kette, keine Navigation): Fokus liegt auf der Profil-h1 | nein |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.8 " --login anna`. Position: Phase 3 nach „US-3.9 “, vor „US-3.7 “; Folgezustand: `anna` auf der Detailseite von `Typtest`, `Frei` verbraucht (frische Basis vor Wiederholung). **Befund (behoben 2026-12-20):** Der Fokus-Schritt war im Vite-Entwicklungsserver und im Docker-Stack rot. Ursache (Browserprotokoll): `DeleteEntityAction` rief `focusTargetAfterDelete` in einem `requestAnimationFrame` nach der Serverantwort auf; der Frame lief rund 8 ms vor dem React-Commit, der den Eintrag samt Bestätigungsdialog entfernt, der Dialog war noch modal (`modal=true`), die Seite inert und `h1.focus()` wirkungslos (Fokus auf BODY). Das Ergebnis hing vom Timing ab (Docker-Build und Dev-Server unterschieden sich nur darin). Korrektur: `DeleteEntityAction` merkt sich das Ziel und fokussiert es erst in einem Effekt nach dem Schließen bzw. Entfernen des Dialogs (Test `DeleteEntityAction.test.tsx`, „Fokus nach erfolgreichem Löschen“); die Assertion des Schritts bleibt unverändert streng. Gegenprobe: in einer Kopie bzw. mit sofortiger Wiederherstellung (Hash, `LastWriteTime`) „Löschtest / Prüfmerkmal“ (Trennzeichen) oder die Erwartung `initialTypeCount - 1` verfälschen: rot an „Blockade nennt Kategorie / Prüfmerkmaltyp und fokussiert die Aktion“ bzw. „Erfolgreiches Löschen aktualisiert den Zähler“ (Teillauf `--only "US-3.8 Qualit"`, schließt den Fokus-Schritt aus).

**US-3.7 Notwendige Bewertungen (Datenabschnitt, R6-Umstellung, E3-Kette Welle 1):** `sections/e3-vorschau.mjs`, Präfix `US-3.7 ` (`DATA_SECTIONS`: `anna`, Gruppe `rollen-anna`; trifft weder `US-3.1 ` noch `US-3.10 ` noch `US-3.11 `). Daten: Mandant `Profile Vorschau` (`PROFILE_VORSCHAU`): Kategorie `Vorschau` mit Prüfmerkmaltyp `Sauberkeit`, Prüfobjekte `WC` und `Waschbecken`, Profile `Vorschau Leer` und `Vorschau Klick` ohne Zellen (je zwei Qualitätsmerkmaltypen `sichtbar sauber`, `geruchsfrei`); `Vorschau Voll` (vier Bewertungen) ist angelegt, wird aber nicht gebraucht (nach den Klicks zeigt `Vorschau Klick` denselben Zustand) und kann bei Gelegenheit aus `profilkette.mjs` entfallen. Zwei Schritte, zwei Navigationen:

| Schritt | Objekt | Aussage | Verbraucht |
|---|---|---|---|
| `US-3.7 Notwendige Bewertungen Leerzustand` | Vorschau Leer | Positivkontrolle zu `anna`; Tab „Notwendige Bewertungen“ in der Adresse, „Dieses Prüfprofil verlangt noch keine Bewertungen.“, `WC` und `Waschbecken` als nicht abgedeckt | nein |
| `US-3.7 Notwendige Bewertungen nach Zellen` | Vorschau Klick | zwei Zellen per Mausklick gesetzt, Tabwechsel: „4 notwendige Bewertungen für 2 Prüfobjekte“ und „Alle Prüfobjekte sind abgedeckt.“, kein Seitenscroll, 320 px mit zwei Gruppen | Vorschau Klick |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.7 " --login anna`. Position: Phase 3 nach „US-3.8 “, vor „Rollen anna “; Folgezustand: `anna` auf `Vorschau Klick` (Tab Notwendige Bewertungen), `Vorschau Klick` verbraucht. Gegenprobe: in einer Kopie bzw. mit sofortiger Wiederherstellung (Hash, `LastWriteTime`) den Text in `emptyText` und „4 notwendige Bewertungen für 2 Prüfobjekte“ verfälschen: rot an „Konkreter Leerzustand von Vorschau Leer“ bzw. „Tabwechsel lädt alle vier Bewertungen für beide Prüfobjekte und bestätigt Abdeckung“ (beide in EINEM Lauf rot, weil die Schritte unabhängig sind).

**US-3.5 Matrix der Qualitätsmerkmale (Datenabschnitt, R6-Umstellung, E3-Kette Welle 2):** `sections/e3-matrix.mjs`, Präfix `US-3.5 ` (`DATA_SECTIONS`: `anna`, Gruppe `rollen-anna`; trifft keinen anderen Schrittnamen, per `startsWith` geprüft). Daten: Mandant `Profile Matrix` (`dataset/profilmatrix.mjs`, Konstante `PROFILE_MATRIX`): Managerin `anna`, Kategorie `Matrix` mit Prüfmerkmaltyp `Sauberkeit`, Profil `Matrix Setzen` mit den Qualitätsmerkmaltypen `Krümelfrei` (Zelle gesetzt) und `Staubfrei` (Zelle frei), Profil `Matrix Konflikt` mit dem Typ `Konflikt` ohne Zelle. Der Datenbasis-Seed legt dort zugleich die Mandanten für US-3.4 (`Profile Typ Umbenennen`) und US-3.3 (Mandant `Profile Detail`) an; deren Abschnitte stehen unten. Zwei Schritte, drei Navigationen (der fruehere Selbstaufbau hatte sechs Schritte, fünf Navigationen und fünf `fetch`-Anlagen):

| Schritt | Profil | Aussagen | verbraucht |
|---|---|---|---|
| `US-3.5 Matrix Tabs, Zähler, Setzen und Persistenz` | Matrix Setzen | Positivkontrolle zu `anna` als Managerin; Matrix-Tab in der Adresse, Tab ausgewählt mit Zähler, Panel über `aria-labelledby` benannt und ohne wiederholte Überschrift; Zähler 1 (Datenbasis) -> 2 nach dem Klick auf `Staubfrei`, genau ein POST, Fokus auf der Checkbox; nach Neuladen beide Zellen gesetzt und Tab samt Zähler aus der Adresse wiederhergestellt; Leertaste entfernt die Zelle, Fokus bleibt; 320 px ohne Seitenscroll mit sichtbaren Zeilennamen | nichts (setzt und entfernt `Staubfrei` wieder) |
| `US-3.5 Matrix Konflikt 409 aktualisiert die Matrix` | Matrix Konflikt | Seite geladen (Zelle frei), Zelle per `fetch` gesetzt (bewusstes Rennen, 201), Klick: Hinweis „Dieses Qualitätsmerkmal war bereits gesetzt. Die Matrix wurde aktualisiert.“, Zelle gesetzt, Fokus bleibt | Zelle `Konflikt` |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.5 " --login anna` (Leerzeichen im Präfix beachten). Position: Phase 3 nach „US-3.7 “ und vor „Rollen anna “ (gleiche Gruppe, keine Neuanmeldung); Folgezustand: `anna` angemeldet auf der Matrix von `Matrix Konflikt` (Tab Qualitätsmerkmale), die Zelle `Konflikt` ist verbraucht, vor einem Wiederholungslauf frische Basis einspielen (`scripts\dev\db-up.ps1 -Fresh -Name basis`, dann `scripts\dev\backend-up.ps1`; Schritt 1 allein ist ohne frische Basis wiederholbar). Die früheren sechs Schritte im E3-Profilabschnitt sind gelöscht; die Matrixdaten kommen aus dem Seed. Die Klinik-Nord-Profilreise ist vollständig in vier getrennte Datenabschnitte umgestellt. Gegenproben (mit sofortiger Wiederherstellung, Hash und `LastWriteTime`): in `US-3.5 Matrix Tabs, Zähler, Setzen und Persistenz` die Erwartung `before + 1` der POST-Zahl auf `before + 2` verfälschen: rot an „Setzen muss genau einen POST ergeben, erhielt 1“ (Teillauf `--only "US-3.5 Matrix Tabs"`); in `US-3.5 Matrix Konflikt 409 aktualisiert die Matrix` den Hinweistext „Die Matrix wurde aktualisiert.“ verfälschen: rot an „Zeitlimit: 409-Hinweis, Matrix-Neuladen und Fokus“ (Teillauf `--only "US-3.5 Matrix Konflikt"`, vorher frische Basis, sonst ist die Zelle schon gesetzt).

**US-3.4 Qualitätsmerkmaltyp umbenennen (Datenabschnitt, R6-Umstellung, E3-Kette Welle 2):** `sections/e3-typ-umbenennen.mjs`, Präfix `US-3.4 ` (`DATA_SECTIONS`: `anna`, Gruppe `rollen-anna`; trifft keinen anderen Schrittnamen). Daten: Mandant `Profile Typ Umbenennen` (`dataset/profilmatrix.mjs`, Konstante `PROFILE_TYP_UMBENENNEN`): Managerin `anna`, Profil `Umbenennung` mit den Qualitätsmerkmaltypen `Krümelfrei`, `Abbruchtyp` und `Doppelt`. Zwei Schritte, zwei Navigationen (der fruehere Selbstaufbau hatte vier Schritte, fünf Navigationen und drei `fetch`-Anlagen und verkettete die Schritte über den umbenannten Namen):

| Schritt | Typ | Aussagen | verbraucht |
|---|---|---|---|
| `US-3.4 Schreibweise ändern -> Marker und Fokus` | Krümelfrei | Positivkontrolle zu `anna` als Managerin; Umbenennen-Aktion des Typs, Formular vorbelegt mit einer einzigen `h1`; „KRÜMELFREI“ speichern: Marker „Umbenannt“ an der Detailseite, Fokus auf dem umbenannten Typ, genau ein PUT | `Krümelfrei` (heißt danach `KRÜMELFREI`) |
| `US-3.4 Abbrechen und Duplikat` | Abbruchtyp | direkte Adresse des Umbenennenformulars, Änderung eingeben, Abbrechen: Rückfrage „Eingaben verwerfen?“, Verwerfen, Name bleibt; Umbenennen auf `Doppelt` (Formular über die Aktion der Detailseite): „Dieser Name ist bereits vergeben.“ am Feld, Eingabe und Fokus bleiben, Abbrechen und Verwerfen | nichts |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.4 " --login anna` (Leerzeichen im Präfix beachten). Position: Phase 3 nach „US-3.5 “ und vor „US-3.3 “ (gleiche Gruppe, keine Neuanmeldung); Folgezustand: `anna` angemeldet auf der Detailseite von `Umbenennung`; vor einem Wiederholungslauf frische Basis einspielen (`scripts\dev\db-up.ps1 -Fresh -Name basis`, dann `scripts\dev\backend-up.ps1`; Schritt 2 allein ist ohne frische Basis wiederholbar). Die vier früheren Schritte sind gelöscht; die Qualitätsmerkmaltypdaten kommen aus dem Seed. Gegenproben (mit sofortiger Wiederherstellung, Hash und `LastWriteTime`): in `US-3.4 Abbrechen und Duplikat` „Dieser Name ist bereits vergeben.“ verfälschen: rot an „Zeitlimit: NAME_TAKEN am Feld und Eingabefokus“ (Teillauf `--only "US-3.4 Abbrechen"`, ohne frische Basis wiederholbar); in `US-3.4 Schreibweise ändern -> Marker und Fokus` die Erwartung `before + 1` der PUT-Zahl auf `before + 2` verfälschen: rot an „Umbenennen muss genau ein PUT ergeben, erhielt 1“ (Teillauf `--only "US-3.4 Schreib"`, vorher frische Basis).

**US-3.3 Prüfprofil-Detailseite und Qualitätsmerkmaltyp anlegen (Datenabschnitt, R6-Umstellung, E3-Kette Welle 2):** `sections/e3-typ-anlegen.mjs`, Präfix `US-3.3 ` (`DATA_SECTIONS`: `anna`, Gruppe `rollen-anna`; per `startsWith` gegen alle Schrittnamen geprüft, kein anderer beginnt so, auch nicht `US-3.30`). Daten: Mandant `Profile Detail` (`dataset/profilmatrix.mjs`, Konstante `PROFILE_DETAIL`): Managerin `anna`, Profil `Öl & Wasser` (Umlaut und `&`, URL-kodierte Adresse) mit dem Typ `Krümelfrei`, Profil `Anlegeprofil` ohne Typen. Zwei Schritte, zwei Navigationen (der fruehere Selbstaufbau hatte sechs Schritte, drei Navigationen und eine `fetch`-Anlage; die Schritte „Doppelter Name“, „leerer Name“ und „320 px“ nutzten den Typ des Anlegeschritts). Der Zähler „(1)“ setzt ein Profil ohne Typen voraus, deshalb hat der Anlegeschritt sein eigenes Profil; der Duplikatvergleich steht in `Öl & Wasser`:

**US-3.1 Prüfprofile anlegen (Datenabschnitt, R6-Umstellung, E3-Welle 4):** `sections/e3-profil-anlegen.mjs`, Präfix `US-3.1 ` (`DATA_SECTIONS`: `anna`, Gruppe `rollen-anna`; das Leerzeichen trennt US-3.1 von US-3.10). Daten aus `dataset/profilanlegen.mjs`, Konstante `PROFILE_ANLEGEN`: `Profile Leer` (kein Profil), `Profile Anlegen` (Profil `Standard`) und `Profile Formular` (Profil `Standard`). Sechs Schritte prüfen Leerzustand und Aktion, legen `Öl & Wasser` an (Zähler 1 -> 2), prüfen Duplikat und Pflichtfeld, legen `Doppelklick` mit genau einem POST an und prüfen Verwerfen/Escape sowie 320 px. Jede Prüfung navigiert selbst. Der Abschnitt verbraucht `Profile Anlegen/Öl & Wasser` und `Profile Formular/Doppelklick`; vor Wiederholung stets frische Basis einspielen. Der Administratorzugriff ist Teil von `Rollen admin Prüfprofile gesperrt` (keine Bereichsverknüpfung oder Anlegeaktion).

| Schritt | Mandant/Profil | Aussagen | verbraucht |
|---|---|---|---|
| `US-3.1 Leerzustand und Anlegeaktion` | Profile Leer | Bereichslink von der Übersicht, h1-Fokus, Leerzustand, genau ein Anlege-Link | nichts |
| `US-3.1 Profil mit Umlaut und & anlegen` | Profile Anlegen | Positivkontrolle „1 Prüfprofil“, Dokumenttitel, Feldfokus, „Neu angelegt“, Eintragsfokus, „2 Prüfprofile“, keine Erfolgsmeldung | Öl & Wasser |
| `US-3.1 Duplikat standard gegen Standard` | Profile Formular | `standard` gegen `Standard`: exakter `NAME_TAKEN`-Fehler, Eingabe und Feldfokus | nichts |
| `US-3.1 leerer Name und Doppelklick` | Profile Formular | Pflichtfehler mit Fokus | nichts |
| `US-3.1 Doppelklick legt ein Profil an` | Profile Formular | gedrosselter Doppelklick ergibt genau eine Zeile und einen POST | Doppelklick |
| `US-3.1 Verwerfen-Dialog und 320 px` | Profile Formular | sicherer Dialogfokus, Escape, Eingabeerhalt, 320 px ohne Seitenscroll, Rückkehr zur Übersicht | nichts |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.1 " --login anna`. Jeder Wiederholungslauf benötigt frische Basis (`scripts\dev\db-up.ps1 -Fresh -Name basis`, danach `scripts\dev\backend-up.ps1` und `dev-status.ps1`). Position: Phase 3 nach den Rollenprüfungen und vor `runK`; Folgezustand: anna auf der Übersicht `Profile Formular`, `Öl & Wasser` und `Doppelklick` sind verbraucht.

**US-3.2 Prüfprofile umbenennen (Datenabschnitt, R6-Umstellung, E3-Welle 4):** `sections/e3-profil-aendern.mjs`, Präfix `US-3.2 ` (`DATA_SECTIONS`: anna, Gruppe `rollen-anna`, direkt nach US-3.1). Daten aus `PROFILE_ANLEGEN`: Mandant `Profile Aendern`, Profile `Schreibweise`, `Abbrechen Profil`, `Duplikat Quelle` und `Duplikat Ziel`. Drei eigenständig navigierende Schritte: Schreibweise ändern (`SCHREIBWEISE`, genau ein PUT, Marker/Fokus; verbraucht), Abbrechen (Eingaben verwerfen, unverändert; lesend) und Duplikat Quelle -> Ziel (`NAME_TAKEN`, Feldfokus/Eingabe/Adresse; lesend). Das Anlegen der Umbenennungs- und Duplikatprofile per `fetch` entfällt, da die Datenbasis sie bereitstellt.

| Schritt | Profil | Aussagen | verbraucht |
|---|---|---|---|
| `US-3.2 Schreibweise ändern -> Marker und Fokus` | Schreibweise | Positivkontrolle in Liste, Umbenennen-Link, Formularwert und h1-Fokus; `SCHREIBWEISE`, Marker, Eintragsfokus, ein PUT, keine Erfolgsmeldung | Schreibweise |
| `US-3.2 Abbrechen` | Abbrechen Profil | Direktnavigation, Eingabe, Rückfrage „Eingaben verwerfen?“, Bestätigung, ursprünglicher Name bleibt | nichts |
| `US-3.2 Duplikat` | Duplikat Quelle -> Duplikat Ziel | Direktnavigation, exakter `NAME_TAKEN`-Text, Eingabe/Fokus/Adresse bleiben; Abbrechen und Verwerfen, Tabelle sichtbar | nichts |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.2 " --login anna`. Vor jedem Lauf frische Basis einspielen und `dev-status.ps1` prüfen. Folgezustand: anna auf der Profilliste von `Profile Aendern`, nur `Schreibweise` ist verbraucht. Gegenproben: PUT-Erwartung `before + 1` auf `before + 2` setzen (rot an der PUT-Assertion), Duplikatmeldung „Dieser Name ist bereits vergeben.“ ändern (rot an `NAME_TAKEN`-Assertion); jeweils frische Basis und Wiederherstellung mit Hash/LastWriteTime.

| Schritt | Profil | Aussagen | verbraucht |
|---|---|---|---|
| `US-3.3 Detailseite über Namenslink, doppelter und leerer Name, 320 px` | Öl & Wasser | Positivkontrolle zu `anna` als Managerin; Namenslink in der Liste per Mausklick, URL-kodierte Adresse, `h1` „Prüfprofil ‚Öl & Wasser‘“ mit Fokus, Aktion „Umbenennen“, Zähler „(1)“ aus der Datenbasis; „KRÜMELFREI“: „Dieser Name ist bereits vergeben.“ am Feld, Eingabe, Fokus und Adresse bleiben; leerer Name: „Namen eingeben.“ mit Fokus; 320 px ohne Seitenscroll mit Formular und Liste | nichts |
| `US-3.3 Qualitätsmerkmaltyp anlegen` | Anlegeprofil | Zähler „(0)“ vorher; Typ `Staubfrei` anlegen: genau ein POST, Marker „Neu angelegt“, leeres fokussiertes Feld, Zähler „(1)“ | Zähler 0 -> 1 |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.3 " --login anna` (Leerzeichen im Präfix beachten). Position: Phase 3 nach „US-3.4 “ und vor „Rollen anna “ (gleiche Gruppe, keine Neuanmeldung); Folgezustand: `anna` angemeldet auf der Detailseite von `Anlegeprofil` (jetzt mit `Staubfrei`); vor einem Wiederholungslauf frische Basis einspielen (Schritt 1 allein ist ohne frische Basis wiederholbar). Die früheren sechs Schritte sind gelöscht; die Qualitätsmerkmaltypdaten kommen aus dem Seed. Die Administrator-Prüfung der Profilliste ist in `Rollen admin Prüfprofile gesperrt` enthalten; US-3.1 selbst endet nun auf der Übersicht `Profile Formular`. Die frühere US-3.10-Klinik-Nord-Reise ist vollständig in die Datenbasisabschnitte in Profile-Reise-Mandanten umgezogen. Gegenproben (mit sofortiger Wiederherstellung, Hash und `LastWriteTime`): in `US-3.3 Detailseite ...` „Namen eingeben.“ verfälschen: rot an „Zeitlimit: NAME_REQUIRED am Feld und Feldfokus“ (Teillauf `--only "US-3.3 Detailseite"`, ohne frische Basis wiederholbar); in `US-3.3 Qualitätsmerkmaltyp anlegen` den Zählertext „Qualitätsmerkmaltypen (1)“ im Wait „Zähler nennt einen Qualitätsmerkmaltyp“ auf „(2)“ verfälschen: rot an „Zeitlimit: Zähler nennt einen Qualitätsmerkmaltyp“ (Teillauf `--only "US-3.3 Qualit"`, vorher frische Basis).

**E3-Umstellungen: Stand der Datenabschnitte** (Umstellung abschnittsweise von hinten nach vorn):

| Abschnitt | Stand |
|---|---|
| US-3.11 Dezimal-Standardmenge | umgestellt (`sections/e3-dezimal.mjs`, Mandant `Profile Dezimal`) |
| US-3.10 Mandantengrenze | umgestellt (`sections/e3-mandantengrenze.mjs`) |
| US-3.10 Reise: vier getrennte Profile-Reise-Mandanten | umgestellt (`sections/e3-reise-erstanlage.mjs`, `sections/e3-reise-haken.mjs`, `sections/e3-reise-abnahme.mjs`, `sections/e3-reise-lesen.mjs`); Klinik-Nord-Setup entfernt |
| US-3.9 Prüfprofil löschen | umgestellt (`sections/e3-profil-loeschen.mjs`, Mandant `Profile Loeschen`) |
| US-3.8 Qualitätsmerkmaltyp löschen | umgestellt (`sections/e3-qualitaetstyp-loeschen.mjs`, Mandant `Profile Typ Loeschen`; Fokus-Schritt: Befund am 2026-12-20 behoben, siehe oben) |
| US-3.7 Notwendige Bewertungen | umgestellt (`sections/e3-vorschau.mjs`, Mandant `Profile Vorschau`) |
| US-3.6 Löschblockaden | umgestellt (`sections/e3-profilsperre.mjs`) |
| US-3.5 Matrix der Qualitätsmerkmale | umgestellt (`sections/e3-matrix.mjs`, Mandant `Profile Matrix`) |
| US-3.4 Qualitätsmerkmaltyp umbenennen | umgestellt (`sections/e3-typ-umbenennen.mjs`, Mandant `Profile Typ Umbenennen`) |
| US-3.3 Prüfprofil-Detailseite, Qualitätsmerkmaltyp anlegen | umgestellt (`sections/e3-typ-anlegen.mjs`, Mandant `Profile Detail`) |
| US-3.1 Prüfprofile anlegen | umgestellt (`sections/e3-profil-anlegen.mjs`, drei Seed-Mandanten); Administratorprüfung in `Rollen admin Prüfprofile gesperrt` |
| US-3.2 Prüfprofile umbenennen | umgestellt (`sections/e3-profil-aendern.mjs`, Mandant `Profile Aendern`) |

Die Teil-B/Teil-C-Reiseabschnitte laufen einzeln gegen `basis`: `--only "US-3.10 Reise Erstanlage "`, `--only "US-3.10 Reise Haken "`, `--only "US-3.10 Reise Abnahme "` und `--only "US-3.10 Reise Lesen "`, jeweils `--login anna`. Der Leseabschnitt ist idempotent; die Tastaturprüfung setzt den Haken wieder auf den Ausgangszustand. Die ersten drei Abschnitte verändern eigene Datenbasis-Mandanten und benötigen vor Wiederholung `scripts\dev\db-up.ps1 -Fresh -Name basis` sowie `scripts\dev\backend-up.ps1`. Der kombinierte Teillauf `--only "US-3.10 Reise "` führt alle vier Abschnitte der Reihe nach aus und braucht frische Basis. Jeder Abschnitt umfasst mehrere benannte Prüfschritte:

| Abschnitt / Schritt | Prüfung | Verbrauch |
|---|---|---|
| Erstanlage – Positivkontrolle Leerzustand | Profilliste von Profile Erstanlage ist leer | nichts |
| Erstanlage – Pflichtfeldfehler | Hinweis „Prüfschema von ‚Profile Erstanlage‘“, kein Schemafeld; leerer Name ergibt „Namen eingeben.“ und Fokus | nichts |
| Erstanlage – Profil und Qualitätsmerkmaltypen anlegen | Standard im Browser öffnen und sichtbar sauber/geruchsfrei anlegen; Zähler (2) | Profil und beide Typen |
| Haken – Positivkontrolle Leerzustand | Matrixzelle frei und Vorschau-Leerzustand | nichts |
| Haken – setzen, Vorschau und Persistenz | drei Haken, 5/3, alphabetische Gruppen, Neuladen und 320 px | drei Zellen |
| Abnahme – Positivkontrolle Ausgangszustand 5 | drei Datenbasiszellen, Fenster nicht zugeordnet, 5/3 | nichts |
| Abnahme – Abnahmefall 5, 7, 10 | WC 3, Fenster-Zuordnung (Gewichtung 2), Fensterzelle; 7/4, 7/4, 10/4 | WC 3, Zuordnung, Zelle |
| Lesen – nicht abgedeckt und Standardmenge | 7 Bewertungen/3 abgedeckte Gruppen, Büro 1 nicht abgedeckt; WC 1 Menge 5 Stück; 320 px | nichts |
| Lesen – doppelter Profilname | standard wird mit Feldfehler und Fokus abgelehnt | nichts |
| Lesen – Zuordnung entfernen blockiert | ein DELETE trotz Doppelklick, Profilreferenz Standard, Dialog/Fokus erhalten; Zuordnung besteht weiter | nichts |
| Lesen – Kategorie löschen blockiert | Standardreferenz, Abbruch, Sanitär bleibt | nichts |
| Lesen – Qualitätsmerkmaltyp löschen blockiert | Referenzhinweis und sicherer Abbruch; zwei Typen bleiben | nichts |
| Lesen – Tastaturhaken bleibt gesetzt | Leertaste aus/an, Fokus und Persistenz | flüchtig, Endzustand gesetzt |
| Lesen – Prüfprofile bei 320 px | Detail, Matrix, Vorschau und Büro 1 ohne Seitenscroll | nichts |

Die frühere Klinik-Nord-Reise ist vollständig aus dem Rauchtest entfernt; die Datenbasis enthält Klinik Nord mit E2-Schema und anna, aber keinen separaten Prüfprofilmandanten. Der Abzug ist kein Stand für die vier Profile-Reise-Abschnitte.

Gegenproben für E3 werden ausschließlich in einer Kopie außerhalb des Repos ausgeführt. Die Kopie entsteht mit `git archive -o <Temp>\kopie.tar HEAD` und `tar -xf <Temp>\kopie.tar -C <Kopie>`; anschließend das ungecommitete `scripts/smoke/smoke.mjs` aus dem Arbeitsbaum und die für Compose benötigte lokale `.env` in die Kopie übernehmen. Keine Verknüpfung auf `node_modules` verwenden. Der Basisvergleich läuft unverändert mit `scripts\smoke\run-isolated.ps1 -Out <Ausgabedatei> -Build`; die erwartete Schrittzahl steht in der Ergebniszeile des letzten gruenen Volllaufs (Stand Commit 7d74e49: 299/299). Der Lauf muss Exit 0 liefern.

Danach je eine frische Kopie beziehungsweise eine vollständig zurückgesetzte Kopieversion für jede Mutation verwenden und die Vollläufe nacheinander durchführen:

1. **Blockadedialog schließen:** In der Kopie `frontend/src/features/categories/CategoryTypesSection.tsx` im Fehlerzweig `CATEGORY_TYPE_IN_USE` nach `setRemoveBlock(...)` testweise `setRemoveTarget(undefined);` setzen. Vor dem Image-Build im Kopieordner `frontend` `npm ci` und `npm run typecheck` ausführen. Dann aus der Kopie `scripts\smoke\run-isolated.ps1 -Out <Datei> -Build` starten. Erwartet: Exit 1 am Schritt „US-3.6 Löschblockaden durch Prüfprofile“ (Datenabschnitt in Phase 3, Mandant `Profile Sperre`, Zuordnung `Sperrmerkmal` der Kategorie `Löschprobe`, Profil `Blockade`; der Positivkontroll-Schritt „US-3.6 Zuordnungsdialog vor Bestätigung ohne Blockadehinweis“ bleibt grün, weil er nichts bestätigt); die Assertion „Zuordnungsdialog nennt das Prüfprofil“ muss rot sein, weil der Dialog nach der 409-Antwort geschlossen wurde. Im Dev-Setup (Vite-Server aus `scripts\dev`, Frontend-Kopie dort eingespielt) genügt der Teillauf `--only "US-3.6 " --login anna`; dieser Weg wurde hier NICHT ausgeführt.
2. **Mandantengrenze entfernen:** In der Kopie `backend/src/main/java/de/oopexpert/checkit/application/ClientContextResolver.java` in `forMember` die Mitgliedschaftsprüfung `if (role == null) throw new NotFoundException("CLIENT_NOT_FOUND");` testweise durch `if (role == null) role = ClientRole.MANAGER;` ersetzen. Die Kopie mit `scripts\smoke\run-isolated.ps1 -Out <Datei> -Build` neu bauen und starten. Der Schritt „US-3.10 Mandantengrenze Prüfprofile“ ist seit der Umstellung ein Datenabschnitt (Phase 3): `anna` öffnet die Prüfprofiladresse des Mandanten `Freigabe Fremd` (Managerin dort nur `cora`). Erwartet: Exit 1 an diesem Schritt (oder an „Mandantengrenze“ bzw. „US-4.4 Mandantengrenze Freigabe“), weil die konkrete Assertion „Prüfprofiladresse des fremden Mandanten zeigt Nichtvorhanden“ nicht erfüllt wird (zuerst die vorgeschaltete Prüfung, dass `/api/my/clients` den Fremdmandanten nicht nennt, danach die Seite). Im Dev-Setup (Backend-Neustart mit `backend-up.ps1 -Rebuild`) genügt der Teillauf `--only "US-3.10 Mandantengrenze" --login anna`; dieser Weg wurde hier NICHT ausgeführt.

Je Lauf eine eigene Ausgabedatei unter `C:\Users\arnel\AppData\Local\Temp\opencode\` verwenden und den Prozess im Hintergrund starten. In Abständen von höchstens 100 Sekunden Ausgabe lesen; nach sieben Minuten ohne `Ergebnis:` den Prozess anhand der vom Startskript ausgegebenen PID abbrechen. Nur ein abgeschlossener Volllauf mit der Ergebniszeile zählt. Nach jeder Variante `docker compose -p checkitsmoke down -v` mit denselben `CHECKIT_*`-Variablen ausführen. Danach die Kopie entfernen und `docker compose build` im Original-Repo ausführen, damit sowohl `checkit-frontend:local` als auch `checkit-backend:local` wieder aus unverändertem Originalcode stammen; die neuen Image-Zeitstempel dokumentieren.

## US-4.1 bis US-4.4: Versionierung (E4, Teil 1)

Die Demo-Reise der Versionierung besteht aus Abschnitten im Skript. Sie entspricht der Anleitung „Demo: Versionierung (Etappe E4, Teil 1)“ im `README.md` im Repo-Wurzelverzeichnis; die Reihenfolge der Abschnitte im Skript ist eine andere als die der Anleitung, weil jeder Abschnitt seine Daten selbst anlegt. Abschnitte mit gemeinsamem Prefix `US-4.` ausführen: `--only "US-4"` (Teillauf gegen den Abzug, siehe „Entwicklung mit der Datenbasis“); einzelne Abschnitte mit `--only "US-4.1 "`, `--only "US-4.2 "`, `--only "US-4.3 "`, `--only "US-4.4 "`. Das Leerzeichen bei den datenbasierten Abschnitten ist wichtig, damit nicht etwa US-4.20 mitläuft. US-4.1 bis US-4.5 verwenden Seed-Konto `anna`.

| Abschnitt (Präfix) | Inhalt | Eigener Mandant | Position im Skript (Stand beim Schreiben, vor Änderung mit `grep -n "US-4" scripts/smoke/smoke.mjs` prüfen) | Zustand am Abschnittsende |
|---|---|---|---|---|
| `US-4.1 ` | Erstfreigabe: Status, Dialog/Escape, Doppelklick mit genau einem POST, Version 1, h1-Fokus, Liste, 320 px und konkurrierende Erstfreigabe (`NOTHING_TO_RELEASE` 409) | `Freigabe Erst` (`Versionstest`, `Konflikttest`) | Phase 3 nach US-4.5 | Versionstest und Konflikttest freigegeben; anna auf Profilseite |
| `US-4.2 ` | Erstfreigabe eines inhaltlichen Entwurfs, Schema-/Profiländerung erkannt, Version 2 mit genau einem POST, `DRAFT_CHANGED`/409 durch `cora` in getrennter Node-Sitzung, erneute Freigabe Version 3 und 320 px | `Freigabe Aendern` (`Standard`), Managerinnen anna und cora aus dem Seed | Phase 3 nach den bestehenden Datenabschnitten | anna auf Profil `Standard`; Profil Version 3 |
| `US-4.3 ` | Entwurf löschen (Dialog ohne Versionen, Escape/Abbrechen ohne DELETE und mit Auslöserfokus, Bestätigen mit DELETE 204 und Listen-`h1`-Fokus); gleichnamiges Prüfprofil im Formular neu anlegen und „Noch nicht freigegeben“ prüfen | `Freigabe Loeschen` (`Entwurf Loeschen`) | Phase 3 nach US-4.1, vor US-4.5 | anna auf Profilseite; Profil neu angelegt, Mandant bleibt |
| `US-4.4 ` | Fremdmandantengrenze; unveränderte freigegebene Version-1-Profile `Standard` und `Reserve`; gemeinsames Prüfschema ändert beide Profile, eine profilbezogene Änderung nur `Standard`; Prüfer `ben` und Administrator ohne Freigabe („Keine Berechtigung“) | `Freigabe Fremd`/`Standard`, `Freigabe Profile`/`Standard` und `Reserve` | Phase 3 nach US-4.2 und vor US-4.17 | Administrator auf fremdem Profil; keine Objekte angelegt oder gelöscht |
| `US-4.5 ` | Profil `Zur Freigabe` freigeben; auf derselben Seite verschwindet die Löschaktion und der Hinweistext bleibt sichtbar | `Freigabe Loeschen` | Phase 3 nach US-4.6 | `Zur Freigabe` ist Version 1 freigegeben |
| `US-4.6 ` | Mandant mit zwei Profilen (eines zweimal versioniert), Kategorie, Prüfmerkmaltyp, Prüfobjekt; Dialogzahlen, Escape, 320 px, ein DELETE und Managerzugang | `Alles Loeschen` | Phase 3 zuerst | Mandant vollständig gelöscht |

Regeln für diese Abschnitte (aus den Lehren E4 Teil 1, `AGENTS.md`):

- **Datenbasierte Abschnitte:** Für US-4.1, US-4.2, US-4.3, US-4.4 und US-4.5 `--only "US-4.1 " --login anna`, `--only "US-4.2 " --login anna`, `--only "US-4.3 " --login anna`, `--only "US-4.4 " --login anna`, `--only "US-4.5 " --login anna`; für US-4.6 `--only "US-4.6 " --login admin` (Leerzeichen im Prefix beachten). Je Lauf Datenbasis frisch einspielen: `db-up.ps1 -Fresh -Name basis`, Backend, Frontend, `dev-status.ps1`. Volllauf Welle 2 bleibt beim Orchestrator.
- US-4.1 und US-4.5 verwenden keinen selbst angelegten Mandanten, Benutzer oder Profile. US-4.2 verwendet `Freigabe Aendern`/`Standard`, legt nichts an und verbraucht das Objekt durch Freigaben bis Version 3. US-4.3 verwendet Mandant `Freigabe Loeschen` und löscht/legt nur das Seed-Profil `Entwurf Loeschen` neu an; der Mandant bleibt. US-4.4 nutzt `Freigabe Fremd` und `Freigabe Profile` aus der Datenbasis; das Verändern von Schema und Profil verbraucht `Freigabe Profile`. US-4.6 verwendet ebenfalls keine selbst angelegten Objekte. Vor einem erneuten Lauf muss die Datenbasis frisch eingespielt werden.
- **Mehrere benannte `step()` statt eines großen** (Happy Path, Fehlerpfad, 320 px), damit ein rotes Ergebnis den Ort nennt.
- Ein Teillauf kann grün sein, obwohl der Volllauf rot wäre (anderer Zustand von `anna` nach dem Aufräumen; Beleg US-4.1). Er ersetzt den Volllauf nicht.
- US-4.4 endet als Administrator angemeldet auf dem Profil `Freigabe Fremd`/`Standard`; der anschließende Abschnitt der Phase 3 stellt sein eigenes Anmeldekonto über `prepareDataSection` her.
- Gegenprobe zu „freigegebenes Prüfprofil nicht löschbar“ bleibt für US-4.5 aussagekräftig. Die README-Gegenprobe „Profil löschen lässt Versionen stehen“ ist seit US-4.5 gegenstandslos, da freigegebene Profile einzeln nicht löschbar sind; die Kaskade wird durch den Mandanten-DELETE US-4.6 geprüft.

US-4.2 verändert Seed-Daten und benötigt für jeden Lauf eine frische Basis. Ausführen: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.2 " --login anna`. Der Abschnitt prüft Erstfreigabe mit Inhalt, Änderungserkennung, genau einen Version-2-POST, den Konflikt mit `cora` in einer getrennten API-Sitzung, die erneute Freigabe und 320 px. Der Unter-Schritt „Freigegebenes Profil nicht einzeln löschen“ entfällt hier: die fehlende Löschaktion und derselbe Hinweis werden schon im US-4.5-Profil auf derselben Seite nachgewiesen; US-4.4 prüft außerdem das Fehlen dieser Aktion für mehrere Version-1-Profile. US-4.5 behält die spezifische Freigabe-ohne-Neuladen-Prüfung. Gegenprobe (a): in einer Kopie ausschließlich den bestehenden Sollwert `includes('Version 2')` im Prüfschritt `US-4.2 Änderungen erkennen und erneut freigeben` auf `includes('Version 3')` ändern. Der frische Teillauf muss genau an der Assertion `US-4.2 Dialog nennt Version 2` rot werden.

US-4.4 verändert das Schema und Profil im Mandanten `Freigabe Profile` und braucht vor jedem Lauf eine frische Datenbasis. Ausführen: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.4 " --login anna`. Die Schritte heißen „US-4.4 Mandantengrenze Freigabe“, „US-4.4 Version-1-Profile und gemeinsames Prüfschema“ und „US-4.4 Prüfer und Administrator ohne Freigabe“. Die Mandantengrenzenprüfung öffnet `Freigabe Fremd`/`Standard` und erwartet den Nichtvorhanden-Text ohne Freigabeaktion. Die Schemaänderung gilt für beide Profile; die Profiländerung betrifft nur `Standard`. Gegenprobe: in einer Skriptkopie ausschließlich den bestehenden Sollwert „Dieser Mandant existiert nicht mehr.“ in der Assertion des Schritts „US-4.4 Mandantengrenze Freigabe“ verfälschen; der Schritt muss genau an dieser Text-Assertion rot werden. Die Profile selbst werden nicht neu freigegeben oder gelöscht. Vor jedem Wiederholungslauf den Abzug `basis` frisch einspielen.

## Entwicklung mit der Datenbasis (Dev-Stack, Teilausfuehrung)

Zweck: Wer an einem Teilbereich arbeitet (z. B. Frontend einer neuen Seite), spielt die Datenbasis ein und fuehrt nur die Schritte aus, an denen er arbeitet, statt jedes Mal die ganze Reise zu fahren. Der Dev-Stack (Projekt `checkitdev`: Datenbank Port 58442, lokales Backend Port 38090, Vite Port 5173) kommt aus `scripts\dev\*`; die Instanzen `checkit` und `checkitsmoke` bleiben unberuehrt. Ein Selbstaufbau-Lauf mit Abzug `vor-aufraeumen` (`restore-snapshot.ps1`, `--snapshot-dir/--snapshot-name`, `--legacy-only`, `run-isolated.ps1 -Snapshot`) existiert seit Commit 7d74e49 nicht mehr.

**1. Datenbasis erzeugen (nur bei neuen oder geaenderten Daten):**

```powershell
scripts\smoke\seed.ps1
```

`seed.ps1` legt die Datenbasis per API an und schreibt den Abzug `scripts\smoke\snapshots\basis.dump` (+ `.json`). Neue Datenabschnitte lesen diese Basis und legen keine Daten an; neue Daten gehoeren in `dataset.mjs`/`dataset/*.mjs`, danach Abzug neu erzeugen und `node scripts\smoke\verify-dataset.mjs` gruen sehen.

**2. Datenbasis einspielen (vor jedem Lauf, der Daten verbraucht):**

```powershell
powershell -NoProfile -File scripts\dev\db-up.ps1 -Fresh -Name basis
powershell -NoProfile -File scripts\dev\backend-up.ps1
powershell -NoProfile -File scripts\dev\dev-status.ps1
```

Das Backend migriert die Datenbank beim Start per Flyway auf den Stand des Codes (ein Abzug mit aelterem Stand genuegt auch bei neuer Migration). Bei geaenderten Backend-Quellen `backend-up.ps1 -Rebuild`. Ein defekter Abzug bricht mit der Meldung von `pg_restore` ab, eine nachtraeglich geaenderte Migration mit `FlywayValidateException`; es gibt keinen stillen Fallback.

**3. Nur die eigenen Schritte ausfuehren:**

```powershell
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-3.2" --login anna
```

- `--only <Praefix>` fuehrt nur Schritte aus, deren Name mit dem Praefix beginnt (die anderen werden ohne Ausgabe uebersprungen), und raeumt nicht auf. Fuer die E3-Reisen die vier Praefixe `US-3.10 Reise Erstanlage `, `US-3.10 Reise Haken `, `US-3.10 Reise Abnahme `, `US-3.10 Reise Lesen ` (jeweils mit Leerzeichen); der kombinierte Lauf `US-3.10 Reise ` umfasst alle vier.
- `--login admin|anna|ben` meldet sich vorher mit dem Seed-Passwort an. Der Browserzustand ist nicht Teil der Datenbasis. `--login none` startet abgemeldet auf der Anmeldeseite; `E2 neu1 ` benoetigt das, weil `neu1` sein Seed-Initialpasswort im ersten Schritt selbst verwendet. Im Volllauf stellt `prepareDataSection` den abgemeldeten Zustand her und meldet das Konto nicht vorab an.
- `E2 neu1 ` umfasst zusammenhaengend `E2 neu1 US-2.12 Manageranmeldung` sowie die US-2.14-Schritte fuer Managerliste, Uebersicht, fremden Mandanten, 320 px und die verweigerte Zuordnungsseite. Dieser Datenabschnitt folgt im Volllauf nach den anderen E2-Abschnitten; sein letztes Konto bleibt angemeldet. Fuer einen Wiederholungslauf ist eine frische Basis erforderlich, weil der Passwortwechsel das Initialpasswort verbraucht.
- `--seed` setzt nur die festen Passwoerter (`--only` setzt sie von selbst). `--compose-project` (Standard `checkitsmoke`, DB-Container `<Projekt>-db-1`) bestimmt im Docker-Stack den DB-Container fuer Restore/Seed.
- Schritte, die ihr Objekt veraendern, kollidieren bei einem zweiten Lauf mit dem Stand des ersten (Duplikate): vorher die Datenbasis erneut einspielen.

**Grenzen:** Ein Teillauf kann gruen sein, obwohl der Volllauf rot waere (anderer Zustand von Konten nach vorherigen Abschnitten). Er beschleunigt die Entwicklung, ersetzt aber nicht den Volllauf je Welle auf frischem Stack (`run-isolated.ps1`). Ein Abzug wird ungueltig bei Aenderung an `dataset*`/`seed*` (Hash) oder Versionssprung der Sicherheitsbibliothek; dann neu erzeugen. Die Dummy-Passwoerter gelten nur fuer lokale Entwicklungsstacks.

## Rauchtest gegen die Datenbasis

Namen der Datenbasis (seit 2026-12-14): Pruefmerkmaltyp **Waschbecken** (neben **Tür**; frueher "Sauberkeit"), Qualitaetsmerkmaltypen **sichtrein**, **geruchsfrei**, **vollständig** (frueher "Sichtbar", "Geruch", "Vollständig"; Kleinschreibung gewollt). Der Abzug wurde dafuer nicht neu per API angelegt, sondern per SQL umbenannt (Name, `name_key`, eingefrorene `release_*`-Namen und die Inhaltsdigests der Freigaben, die die Namen enthalten); `dataset/*.mjs` beschreibt dieselben Namen, ein spaeterer Seed erzeugt damit denselben Stand. weiter selbst an und bleibt unveraendert.

US-4.1, US-4.3, US-4.5 und US-4.6 verwenden **Freigabe Erst**, **Freigabe Loeschen** und **Alles Loeschen**. US-4.3 und US-4.5 teilen `Freigabe Loeschen`, verwenden aber unterschiedliche Profile. Teillaeufe: `--only "US-4.1 " --login anna`, `--only "US-4.3 " --login anna`, `--only "US-4.5 " --login anna`, `--only "US-4.6 " --login admin` (Leerzeichen im Prefix beachten). Vor jedem Lauf die Datenbasis frisch einspielen, Backend und Frontend starten und `dev-status.ps1` pruefen. US-4.6 loescht seinen Mandanten, US-4.5 gibt `Zur Freigabe` frei, US-4.3 loescht `Entwurf Loeschen` und legt es gleichnamig neu an (Mandant bleibt), US-4.1 gibt `Versionstest` frei und loest den 409-Pfad mit `Konflikttest` aus. Ein erneuter Lauf braucht eine frische Basis.

Die thematischen Dataset-Module liegen in `scripts/smoke/dataset/`: Konten, Schema, Abschluss, Pruefung, Erfassung, Freigabe, Profilsperre (`profilsperre.mjs`, Mandant `Profile Sperre` fuer US-3.6), Profilkette (`profilkette.mjs`, vier Mandanten fuer die E3-Kette Welle 1: `Profile Dezimal` US-3.11, `Profile Loeschen` US-3.9, `Profile Typ Loeschen` US-3.8, `Profile Vorschau` US-3.7; Konstanten `PROFILE_DEZIMAL`, `PROFILE_LOESCHEN`, `PROFILE_TYP_LOESCHEN`, `PROFILE_VORSCHAU`) und uebrige Basis-Mandanten. `dataset.mjs` bleibt die kompatible Fassade; `freigabe.mjs`, `profilsperre.mjs` und `profilkette.mjs` werden nach den bisherigen Mandanten angehaengt. Der Snapshot-Hash umfasst alle Moduldateien. Ein Profil kann neben `qualityElements: true` (Zellen fuer alle Typen x Qualitaetsmerkmaltypen) eine Liste `cells` (`checkElementType`, `qualityElementType`) fuer einzelne Zellen haben (`seed.mjs`, `seedStructure`).


```powershell
powershell -NoProfile -File scripts\dev\db-up.ps1 -Fresh -Name basis
powershell -NoProfile -File scripts\dev\backend-up.ps1
node scripts\smoke\verify-dataset.mjs
node scripts\smoke\smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.17" --login ben
```

Der Abschnitt läuft nur mit `--only "US-4.17"`; ohne `--only` gibt er einen Hinweis aus und überspringt die Schritte, da der Volllauf diese Datenbasis nicht hat. Die Prüfung `luecken` wird im Lauf abgeschlossen, ebenso `leer`, `doppelklick` und `parallel`; `komplett` und `abgeschlossen` bleiben unverändert. **Jeder zweite Lauf braucht die Basis erneut**, da ein abgeschlossener Check nicht wiederverwendbar ist: `db-up.ps1 -Fresh -Name basis`, danach `backend-up.ps1`. Folgezustand nach erfolgreichem Lauf: diese vier Prüfungen sind abgeschlossen. Nicht im Browser oder per API neue Testdaten anlegen.

US-4.9 und US-4.10 verbrauchen jeweils eigene Datenbasisobjekte. US-4.9 hinterlässt eine Prüfung im Mandanten **Pruefung Beginnen**; US-4.10 löscht den Mandanten **Pruefung Loeschen**. Für jeden Lauf die Basis frisch einspielen, Backend neu starten und den Dev-Serverstatus prüfen (Vite wird bei DB-/Backend-Neustarts gelegentlich beendet; falls nötig `frontend-up.ps1`):

```powershell
powershell -NoProfile -File scripts\dev\db-up.ps1 -Fresh -Name basis
powershell -NoProfile -File scripts\dev\backend-up.ps1
powershell -NoProfile -File scripts\dev\frontend-up.ps1
powershell -NoProfile -File scripts\dev\dev-status.ps1
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.9 " --login ben
```

Danach erneut `db-up.ps1 -Fresh -Name basis`, `backend-up.ps1`, bei Bedarf `frontend-up.ps1` und `dev-status.ps1` ausführen; US-4.10 startet als Administrator und navigiert selbst zur Umbenennen-Seite:

```powershell
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.10 " --login admin
```

Ein weiterer Lauf von US-4.9 oder US-4.10 benötigt wieder eine frische Basis.

US-4.12 bis US-4.16 verwenden je eigene feste Prüfungen im Mandanten **Erfassung** und starten als `ben`. US-4.12 speichert Menge und Bewertung per Browser-API; US-4.13 prüft Dezimalkomma, Mengenfehler/Fokus und 320 px (Schritt 2 leert die Bewertung aus Schritt 1); US-4.14 prüft den vorhandenen Sammelwert sowie den typischen Fall mit dem Link „Weiter zur Zusammenfassung“. US-4.15 prüft begründetes Nichtbewerten mit Pflichtfehler und Neuladen sowie den Fehlerpfad für Menge 0: Feldfehler, kein Schreibrequest, Navigation blockiert und 320 px. US-4.16 prüft den Fortschritt von 0 bis 6, den Sprung zur offenen Bewertung mit h1-Fokus, „Alles bewertet“ und den Schreibschutz für `cora` (404 `CHECK_NOT_FOUND`). Die Abschnitte verbrauchen ihre Prüfungen. Vor jedem Teillauf die Datenbasis frisch einspielen, Backend neu starten und den Dev-Serverstatus prüfen:

```powershell
powershell -NoProfile -File scripts\dev\db-up.ps1 -Fresh -Name basis
powershell -NoProfile -File scripts\dev\backend-up.ps1
powershell -NoProfile -File scripts\dev\frontend-up.ps1
powershell -NoProfile -File scripts\dev\dev-status.ps1
node scripts\smoke\smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.12 " --login ben
```

Für die Abschnitte US-4.13 bis US-4.16 jeweils die Basis erneut frisch einspielen und im Aufruf das Präfix ersetzen. US-4.12 bis US-4.16 verändern gespeicherte Werte oder Prüfungszustände; jeder erneute Lauf braucht eine frische Basis.

US-4.18 ergänzt im selben Mandanten die abgeschlossenen Prüfungen `wiederoeffnen` und `bereitsOffen` (je drei fehlende Bewertungen). Nach dem Abschnitt sind beide offen: `wiederoeffnen` wird vom Manager geöffnet und von ben als Prüfer bearbeitet; `bereitsOffen` wird per Hintergrund-API geöffnet und der zweite Klick prüft den Konflikt. Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.18" --login anna`. Der Abschnitt prüft zusätzlich den Prüfer-Rechtsschutz, Doppelklick mit genau einem DELETE, die mobile Manageransicht und den Konflikt-/Fokuspfad. Der 404-Pfad bleibt im US-4.17-Abschnitt abgedeckt. Jeder weitere US-4.18-Lauf benötigt vorab eine frisch eingespielte Datenbasis (`db-up.ps1 -Fresh -Name basis`, danach `backend-up.ps1`); Vite läuft unverändert auf Port 5173. Keine Daten werden durch den Browserabschnitt angelegt.

US-4.19 ergänzt `loeschenPruefer` und `schonGeloescht` als offene Prüfungen mit 12 gespeicherten Bewertungen sowie `loeschenManager` als abgeschlossene Prüfung mit 12 Bewertungen. Der Abschnitt prüft Rechte, gezielte Dialoginhalte, Abbrechen/Escape, 320 px, genau eine DELETE-Anfrage, Hinweiszeile und den 404-Fall im zweiten Fenster. Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.19" --login ben`. Folgezustand: alle drei Prüfungen gelöscht, übrige Daten unverändert. Jeder weitere Lauf braucht eine frisch eingespielte Datenbasis (`db-up.ps1 -Fresh -Name basis`, danach Backendstart); der Volllauf überspringt diesen Datenbasisabschnitt.

US-4.20 ergänzt sechs offene Prüfungen für lokalen Speicher, Neuladen, Sitzungsablauf, 422-Ablehnung, fehlendes IndexedDB und parallelen Abschluss. Die sechs Prüfungen werden durch `verify-dataset.mjs` aus `dataset.mjs` verifiziert. Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.20" --login ben`. Die CDP-Netzwerksimulation wird nach jedem Offline-Schritt zurückgesetzt; der Sitzungsschritt löscht nur das HttpOnly-Sitzungscookie im Browserkontext. Folgezustand: alle sechs Prüfungen verändert; jeder weitere Lauf braucht eine frisch eingespielte Datenbasis (`db-up.ps1 -Fresh -Name basis`, danach Backendstart). Der Abschnitt wird ohne `--only` übersprungen.

US-4.31 steht in Phase 3 direkt nach US-4.12 bis US-4.16 und verwendet vier eigene offene Prüfungen im Mandanten **Erfassung** (`layout`, `toast`, `offline`, `layoutError`). Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.31" --login ben`. Fünf benannte Schritte prüfen alle Zeilennamen bei 320 CSS-px, bei 640 CSS-px mit deviceScaleFactor 2 (200-%-Zoom-Annäherung, kein echter Browser-Zoom), den Toast nach einer um 2 s verzögerten Speicherantwort, Offlinehinweis ohne Toast sowie Feld und Fehler in einem 300-px-Sichtbereich. Der Toastschritt schreibt `toast`; der Offlinewert verbleibt nur als lokaler Entwurf im Browserprofil; `layoutError` enthält den abgelehnten Wert. `layout` bleibt unverändert. Folgezustand: `toast` und `layoutError` wurden serverseitig verändert, `offline` bleibt ungesendet lokal. Jeder weitere Lauf braucht eine frisch eingespielte Datenbasis.

US-4.33 (automatisches Senden): Der registrierte Abschnitt `sections/e4-auto-senden.mjs` steht in Phase 3 direkt nach US-4.31 und nutzt die vorbereitete Prüfung `autoSenden` im Mandanten Erfassung. Zwei Schritte prüfen das lokale Sichern bei Netzausfall und das automatische Senden nach Netzwiederkehr: ohne weitere Eingabe oder Klick werden Wert 2 per Backend-API bestätigt, „Gespeichert“ angezeigt und der lokale Zeilenhinweis entfernt. Folgezustand: nur `autoSenden` wurde verändert; jeder weitere Lauf braucht eine frisch eingespielte Datenbasis (`db-up.ps1 -Fresh -Name basis`, danach Backendstart). `fruehesNetz` bleibt als vorbereitete Datenbasisprüfung bestehen und wird von diesem Abschnitt nicht benutzt.

US-4.30a steht in Phase 3 direkt nach US-4.33 und verwendet sechs eigene Prüfungen im Mandanten **Erfassung**. Sechs benannte Schritte prüfen eine gespeicherte Zeilenbegründung samt Neuladen und API-Antwort, den Feldfehler ohne Schreibrequest, „Alles ok“ mit Wert 3, das Zurücksetzen auf „bewertet“ ohne Wert, die Bedienbarkeit bei 320 px sowie Fokus und Enter-/Leertastenbedienung des Umschalters. Die Schritte mit Veränderungen verbrauchen jeweils nur ihr eigenes Prüfungsobjekt; die 320-px- und Tastaturschritte nutzen separate Prüfungen, damit auch sie nicht in einem Zustand aufeinander aufbauen. Folgezustand: `nichtBewertet`, `allesOk` und `bewertetZurueck` wurden serverseitig geändert; die drei übrigen Prüfungen bleiben unverändert. Jeder weitere Lauf braucht vorab eine frisch eingespielte Datenbasis (`db-up.ps1 -Fresh -Name basis`, danach `backend-up.ps1`) und einen grünen `dev-status.ps1`. Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.30a" --login ben`.

US-4.30b steht unmittelbar nach US-4.30a in Phase 3 und ist als `US-4.30b ` für `ben`/Gruppe `checks-ben` registriert. Fünf benannte Schritte prüfen das Verdrängen einer vorbelegten Menge und eines Zeilenwerts durch die Prüfmerkmalbegründung (einschließlich API und Neuladen), den Pflichtfehler ohne Schreibrequest, das Zurücknehmen ohne Wiederherstellung der gelöschten Werte, die Bedienung bei 320 px sowie Fokus und Tastatur. Jede zustandsverändernde Interaktion verwendet eine eigene Prüfung. Folgezustand: `nichtBewertetPruefmerkmal` und `nichtBewertetZurueck` sind serverseitig verändert; `nichtBewertetLeer` bleibt ohne Änderung, Layout- und Fokusprüfung verändern nur ihren flüchtigen Auswahlzustand. Jeder erneute Lauf benötigt eine frisch eingespielte Datenbasis und nach V21 einen grünen `dev-status.ps1`. Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.30b" --login ben`.

US-4.30c steht direkt nach US-4.30b in Phase 3 und ist als `US-4.30c ` für `ben`/Gruppe `checks-ben` registriert. Sechs benannte Schritte prüfen Dialogabbruch per Escape und „Abbrechen“ mit Fokus-Rückkehr und unveränderter API, den leeren Pflichtfehler ohne Schreibrequest, das Speichern von „Baustelle“ mit Sprung/Fokus auf WC 10 und anschließend gesperrtem Direktaufruf von WC 2, das Wiederaktivieren eines eigenen vorab ausgeschlossenen WC 2 ohne Wiederherstellung gelöschter Werte, die getrennte Zusammenfassungszeile sowie Dialog, Feld und Aktionen bei 320 px. Für abbruch-, fehler- und layoutbezogene Schritte gibt es je eigene Prüfungen; Speichern und Wiederaktivieren verbrauchen jeweils eine eigene Prüfung. `pruefobjektZusammenfassung` bleibt als eigener vorab ausgeschlossener Fall bestehen. Folgezustand: `pruefobjektSpeichern` ist ausgeschlossen, `pruefobjektReaktivieren` wieder offen und leer; die Zusammenfassungsprüfung bleibt ausgeschlossen. Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.30c" --login ben`.

Die Erfassungsbasis enthält nach US-4.30c 31 Prüfungen für `ben` (14 bisherige, sechs für US-4.30a, fünf für US-4.30b und sechs für US-4.30c). Die zuvor reservierte ID `...022` wird für `pruefobjektDialogAbbrechen` verwendet; die fünf neuen c-Prüfungen verwenden IDs `...027` bis `...031`. Die US-4.12-bis-US-4.16-Abschnitte sowie US-4.30a, US-4.30b und betroffene Abschlussschritte müssen nach der Datenbasisänderung jeweils mit frischer Basis als Regression ausgeführt werden. Der Volllauf stellt die Konten zwischen verschiedenen Abschnitten her; im Entwickler-Teillauf meldet sich `ben` an.

US-4.21 startet als Prüfer `ben` auf `/my-clients/Abschluss/checks/new`, beginnt `Standard` und bewertet die vier Prüfmerkmale mit je einem echten Sammelklick auf „Alle n erfüllt, weiter“. Die zwei Klicks „Mit Standard beginnen“ und „Fortsetzen“ führen zum ersten Erfassungsbildschirm; ein weiterer Klick schließt auf der Zusammenfassung ab. Erwartet werden **7 Klicks: 2 beginnen und bis zum ersten Bildschirm, 4 Prüfmerkmale, 1 abschließen**. Der Schritt prüft unveränderte Standardmengen, dass keine Eingabe getippt wurde, sowie per API `COMPLETED` und `summary.missing` 0. Anschließend löscht ein eigener Schritt die neu erzeugte Prüfung per API als `anna` (204), ohne die Browser-Sitzung von `ben` zu ändern. Aufruf im bereits laufenden Dev-Setup:

```powershell
powershell -NoProfile -File scripts\dev\db-up.ps1 -Fresh -Name basis
powershell -NoProfile -File scripts\dev\backend-up.ps1
powershell -NoProfile -File scripts\dev\dev-status.ps1
node scripts\smoke\smoke.mjs --base-url http://127.0.0.1:5173 --only "US-4.21" --login ben
node scripts\smoke\verify-dataset.mjs
```

Vor jedem weiteren Lauf die Datenbasis frisch einspielen und das Backend neu starten. Erwarteter Folgezustand ist die unveränderte Datenbasis. Phase 3 des Volllaufs registriert US-4.21 als Datenabschnitt mit Startkonto `ben`; die API-Bereinigung lässt die Basisprüfungen bestehen.

Ausführung des Abschnitts und Datenbasis-Prüfung erfolgen gegen `http://127.0.0.1:5173` und das lokale Backend auf Port 38090. Der vollständige Volllauf wird später separat auf die Datenbasis umgestellt; dieser Abschnitt ist dafür kein Ersatz.

**Grenzen:** Ein Teillauf kann gruen sein, obwohl der Gesamtlauf rot waere (der Abzug kennt Aenderungen an frueheren Schritten nicht). Er beschleunigt die Entwicklung, ersetzt aber nicht den Volllauf je Welle auf frischem Stack; dieser erzeugt den Abzug neu. Ungueltig wird ein Abzug bei Versionssprung der Sicherheitsbibliothek (`sec_*` migriert sie selbst) oder wenn eine Story das Verhalten frueherer Schritte aendert; dann neu erzeugen. Die Dummy-Passwoerter gelten nur fuer lokale Entwicklungsstacks.

Belege (2026-12-09): Volllauf mit Abzug 136/136 OK; Restore + Teillauf gruen; Gegenproben: ein defekter Abzug (Zufallsbytes) -> `pg_restore`-Meldung, Exit 1; ein Abzug mit manipulierter Flyway-Pruefsumme -> Abbruch nach 16 s mit `FlywayValidateException`, Exit 1.

## Volllauf in drei Phasen (Vortest, Datenbasis, Datenabschnitte)

Der Volllauf (`run-isolated.ps1`, ohne `--only`) laeuft in drei Phasen (Stand Commit 7d74e49: 299/299 Schritte, ca. 320 s inklusive Stackstart ohne Build). Ein frueherer Selbstaufbau-Lauf als eigene Phase 1 existiert nicht mehr; die Nummern 2 und 3 blieben, damit die Verweise "Phase 3" in diesem Dokument gueltig bleiben.

| Phase | Inhalt | Schritte mit Praefix | Dauer (Richtwert) |
|---|---|---|---|
| 0 Vortest | geschuetzte Route, falscher Login, Administrator-Login mit Startpasswort, Pflichtwechsel inklusive eingeschraenktem Kontomenue, Zugriffssperre, Feldfehler und erfolgreicher Wechsel auf Seed-Passwort; zuletzt der Mandanten-Leerzustand auf der noch leeren Datenbank | fest registrierte Schritte aus `sections/vortest.mjs` | wenige Sekunden |
| 2 Datenbasis | spielt den gueltigen Abzug ein; falls nicht gueltig, legt `seed.mjs` Daten ueber die Backend-API an und schreibt den Abzug neu | Datenbasis | Restore ca. 20 s, Seed ca. 80 s |
| 3 Datenabschnitte | datenbasierte Abschnitte, Registrierung `DATA_SECTIONS` in `lib/config.mjs` (Praefix und Startkonto); jeder Abschnitt navigiert zum eigenen Ausgangszustand und nutzt das passende Konto; direkt aufeinanderfolgende Abschnitte derselben Gruppe koennen die Anmeldung teilen | C1-US-C1.1, US-4.34, E1, E2, E3 (Reisen, Rollen, Profile, Typen), US-4.x | ca. 2 bis 3 Minuten |

Scheitert einer der Vortest-Schritte, bricht der Volllauf mit `ABBRUCH: Vortest Erstanmeldung fehlgeschlagen` sofort ab; Datenbasis und Datenabschnitte starten nicht. Am Ende steht je ausgefuehrter Phase eine Zeile `PHASE <Name>: <n>/<m> OK, <s> s`, danach `Ergebnis: n/m Schritte OK` ueber alle Phasen.

**Gueltigkeit und Auswahl des Abzugs:** `--basis <Name>` waehlt `scripts/smoke/snapshots/<Name>.dump` und die benachbarte JSON-Metadatei (Standard `basis`). Beide Dateien muessen vorhanden sein. Das Metadatenfeld `datasetHash` muss dem SHA-256-Hash ueber Inhalt und Pfad der Dateien `dataset.mjs`, `seed.mjs`, `seed-accounts.json` und aller alphabetisch sortierten `dataset/*.mjs`-Module im aktuellen Quellstand entsprechen. `flywayVersion` muss eine gueltige positive Versionsnummer sein und darf nicht hoeher als die hoechste Migration unter `backend/src/main/resources/db/migration` sein. Ein aelterer Stand ist zulaessig: Flyway migriert beim Backendstart vorwaerts. Ein fehlender oder ungueltiger Abzug wird im Volllauf durch den API-Seed ersetzt und anschliessend neu geschrieben. Der Hash schuetzt vor veralteten Testdaten und Konten; er ist keine Integritaetspruefung des binaeren Dumps.

**Schalter (Dev-Umgebung ohne Docker bzw. Teilaufrufe):**
- `--data-only`: nur Phase 2 und 3; der Vortest bleibt aus. Ohne `--compose-project` (lokales Backend, Datenbank `checkitdev-db-1`) nimmt der Lauf immer den Seedweg: Voraussetzung leere Datenbank, laufendes Backend und `SMOKE_ADMIN_START_PASSWORD` aus der lokalen `.env` (nie ausgeben); mit `--admin-changed` hat der Administrator das Seed-Passwort bereits.
- `--data-only --basis-restored`: der Aufrufer hat den Abzug bereits eingespielt und das Backend gestartet; Phase 2 prueft nur noch mit `verify-dataset.mjs`, dass Konten, Rechte und Pruefungen vorhanden sind, und legt keinen neuen Abzug an. Dev-Vorbereitung: `scripts\dev\db-up.ps1 -Fresh -Name basis`, danach `scripts\dev\backend-up.ps1`.
- `--basis <Name>`: Abzugsname (Standard `basis`). Im Volllauf wird bei gueltigem Abzug das Backend gestoppt, die Datenbank geleert und der Dump wiederhergestellt; anschliessend startet das Backend und `/api/health` muss innerhalb von 120 s HTTP 200 liefern.
- `--only "<Praefix>" --login <Konto>`: gegen die eingespielte Datenbasis; im Teillauf laeuft keine Phase 2 und kein Startzustand. `--login none` startet abgemeldet; fuer C1-US-C1.1 sind die anonymen Schritte unter `C1-US-C1.1 anonym ` und der angemeldete Schritt unter `C1-US-C1.1 angemeldet ` getrennt. `US-4.34 ` startet als `ben`.
- Der letzte Vortest-Schritt `US-2.9 Leerzustand Mandantenliste` setzt eine leere Datenbank voraus. Er laeuft nur im Volllauf vor der Datenbasis; `--data-only` und jeder `--only`-Teillauf ueberspringen ihn.

## Wann Vortest? (smoke-scope.ps1)

`scripts\smoke\smoke-scope.ps1 [-Base HEAD] [-Release]` liest `git diff --name-only <Base>` plus ungetrackte Dateien und gibt in der ersten Zeile `full` (Volllauf mit Vortest, Erstanmeldung auf leerer Datenbank, Pflicht) oder `data` (nur Datenbasis und Datenabschnitte reichen) aus, danach die Begruendung; Exit-Code immer 0, bei Git-Fehler `full`. `-Release` erzwingt `full` (Etappen-/Release-Abnahme). Im Zweifel `full`. Die Regeltabelle steht oben in `smoke-scope.ps1` (hier gespiegelt, beide gemeinsam pflegen); die erste passende Zeile gewinnt:

| Nr | Wirkung | Pfade | Grund |
|---|---|---|---|
| 1 | data | `*.test.ts/tsx/mjs/js`, `backend/src/test/`, `frontend/src/test/`, `frontend/src/sandbox/` | Tests, kein Laufzeitcode |
| 2 | data | `docs/`, `*.md` | Doku |
| 3 | data | `scripts/smoke/sections/e4-*`, `frontend/src/features/checks/` | E4-Bereich, nur Datenabschnitte |
| 4 | full | `backend/` (ausser `backend/src/test/`, also auch Migrationen), `pom.xml` | Backend-Verhalten, Schema |
| 5 | full | `frontend/src/api/`, `auth/`, `components/`, `styles/`, `i18n/`, `lib/`, `hooks/` | gemeinsamer Frontend-Code (z. B. gemeinsame CSS-Datei) |
| 6 | full | `frontend/index.html`, `package*.json`, `vite.config.*`, `tsconfig*.json`, `nginx.conf` | Frontend-Bau |
| 7 | full | `scripts/smoke/lib/`, `scripts/smoke/smoke.mjs` | Rauchtest-Grundlage |
| 8 | full | `scripts/smoke/sections/` ausser `e4-*` (`vortest`, `datenbasis`, `c1-`, `e1-` bis `e3-`) | Abschnitte ausser E4 |
| 9 | full | `docker-compose*`, `Dockerfile*` | Container-Aufbau |
| 10 | full | `frontend/src/` sonst (`main.tsx`, `router.tsx`, `features/<ausser checks>/`, `legal/`, `assets/`) | E1 bis E3 befahren diese Seiten |
| 11 | data | alles andere (z. B. `scripts/smoke/dataset/`, `seed.mjs`, `*.ps1`) | kein Laufzeitbezug; bei `dataset/` oder `seed.mjs` Abzug neu erzeugen |

Abweichung von der Grundregel: Zeile 10 macht Feature-Ordner ausser `checks` zu `full`, weil E1 bis E3 deren Seiten befahren. Soll ein weiterer Bereich seitenlokal `data` sein, ihn in Zeile 3 (Skript und Tabelle) ergaenzen. Test: `powershell -NoProfile -File scripts\smoke\smoke-scope.tests.ps1` (letzte Zeile `Ergebnis: n/m Faelle OK`).

`run-isolated.ps1 -Scope auto|full|data` (Standard `full` = Vortest + Datenbasis + Datenabschnitte) nutzt die Entscheidung: bei `auto`/`data` steht als erste Zeile der Ausgabedatei `SCOPE: <Entscheidung> (angefordert: ...) - <Begruendung>`; `data` startet `smoke.mjs --data-only` im frischen Docker-Stack und laesst den Vortest weg (spart nur den Vortest, ca. 10 s: Volllauf 299/299 in ca. 321 s, `-Scope data` 291/291 in ca. 323 s; Beleg Protokoll R6, Welle 6). `-Scope auto` waehlt `data`, wenn `smoke-scope.ps1` dies anhand des Diffs entscheidet. `-DryRun` zeigt und protokolliert Entscheidung und geplante Smoke-Befehlszeile ohne Docker.

**Warum `--data-only` im Docker-Stack funktioniert:** `sections/datenbasis.mjs` validiert den Abzug und spielt ihn bei passendem Hash/Flyway-Stand ueber `restoreBasisSnapshot` ein. Fehlt der Abzug oder ist seine Metadatei ungueltig, wird `seed.mjs` gegen den durch `--compose-project` bestimmten DB-Container (`<Projekt>-db-1`) ausgefuehrt; dadurch bleibt der Dev-Container `checkitdev-db-1` unberuehrt und der Abzug wird aus der richtigen Datenbank geschrieben. `--basis-restored` verifiziert Konten und Fachdaten gegen `--api <baseUrl>` (im Docker-Stack also die Stack-Adresse, nicht Port 38090). Der Docker-Aufruf lautet `scripts\smoke\run-isolated.ps1 -Scope data -Out <Datei>`. Erwartet: `SCOPE: data ...`, `PHASE Datenbasis: 1/1 OK`, `PHASE Datenabschnitte: n/n OK`, keine Phase Vortest. Bei gueltigem Abzug dauert das Restore etwa 20 s (Seed-Fallback deutlich laenger); Stackstart kommt hinzu. **Dev-Modus unveraendert:** `--data-only` OHNE `--compose-project` (lokales Backend, Datenbank `checkitdev-db-1`) nimmt immer den Seedweg und `verify-dataset.mjs` mit seinem Standard (Backend Port 38090). Haben sich `dataset*`/`seed*` geaendert, ist der Abzug ungueltig und der Lauf nimmt den Seed-Fallback (Abzug wird neu geschrieben, ca. 70 s laenger).

## Schnelle Pruefung je Story: verify-story, smoke-scope, Gegenprobe gegen alten Stand

Drei kleine Hilfen fuer die Entwicklungsrunde; keine schwaecht eine Qualitaetsstufe ab, sie sparen nur Handarbeit und Wartezeit. Der Volllauf je Welle (Orchestrator) und Handgegenproben fuer Backend-Schutzmechanismen bleiben unberuehrt.

**`scripts\verify-story.ps1 [-Backend] [-SmokeOnly "<Praefix>" -Login <ben|anna|admin>] [-Out <Datei>]`**: ein Aufruf, eine UTF-8-Belegdatei (Standard `%TEMP%\opencode\verify-<Zeitstempel>.txt`, Datei nur einmal verwendbar, sonst Exit 2) mit den woertlichen Ergebniszeilen: Frontend `npm run typecheck` (Exitcode in der Zeile `ENDE typecheck`), `npm test` (`Test Files`, `Tests`, `Duration`), mit `-Backend` `mvn test "-DexcludedGroups=integration,server,startup"` (`Tests run:`-Summe, `BUILD`), mit `-SmokeOnly` der Rauchtest-Teillauf (`Ergebnis:`), aber nur, wenn `dev-status.ps1` Exit 0 meldet, sonst `UEBERSPRUNGEN: Dev-Stack laeuft nicht` (kein Rot, aber auch kein Beleg; die Belegdatei enthaelt dann eine `HINWEIS`-Zeile). Schluss: `VERIFY: GRUEN` (Exit 0) oder `VERIFY: ROT (<Schritt>[, ...])` (Exit 1); ein Schritt ohne erwartete Ergebniszeile (z. B. kein `Test Files`) ist rot, auch bei Exitcode 0. Bei Rot stehen die letzten 15 Zeilen des Schritts in der Datei, die Rohausgaben in `<Out>.<Schritt>.log`. Das Startpasswort wird nie gelesen. Typecheck und Tests laufen immer. Maven laeuft im Ordner `backend`, nie an der Wurzel: das Wurzel-pom enthaelt das Modul `frontend`, dessen `npm ci` bei laufendem Vite-Server `frontend\node_modules` halb loescht (EPERM; Reparatur: Vite stoppen, `npm ci`, `frontend-up.ps1`). Ein `-SmokeOnly`-Lauf veraendert Daten der Datenbasis (wie jeder Teillauf). Lange Laeufe (Backend, Rauchtest) nie per `Start-Process` aus der Werkzeug-Shell, sondern abgekoppelt (`run-detached.ps1` nimmt nur die Skriptdatei, daher ein Wrapper unter `%TEMP%\opencode\`):

```powershell
$out = "$env:TEMP\opencode\verify-us99.txt"
$wrap = "$env:TEMP\opencode\verify-us99-wrap.ps1"
[IO.File]::WriteAllText($wrap, "& 'C:\Daten\Ablage\checkitnew\scripts\verify-story.ps1' -Backend -Out '$out' | Out-Null`r`n")
powershell -NoProfile -File scripts\dev\run-detached.ps1 -File $wrap
Get-Content $out -Encoding UTF8 | Select-Object -Last 5   # fertig, wenn "VERIFY:" erscheint (Frontend ca. 3 Minuten, mit -Backend mehr)
```

**`scripts\smoke\smoke-scope.ps1`**: siehe Abschnitt "Wann Vortest?".

**`scripts\smoke\counterproof-old-state.ps1 -Only "<Praefix>" -Login <Konto> [-Files <relativ zu frontend/src>] [-Base HEAD] [-DryRun]`**: Gegenprobe gegen den alten Stand fuer Frontend-Aenderungen. Sichert die geaenderten Dateien (Standard: `git diff --name-only <Base> -- frontend/src` ohne Tests) mit SHA-256 nach `%TEMP%\opencode\cp-<Zeitstempel>\`, schreibt per `git show <Base>:<Datei>` den alten Stand zurueck, wartet auf Vite (Status 200), faehrt den Teillauf `--only/--login` gegen `http://127.0.0.1:5173` und stellt die Dateien IMMER in `finally` wieder her (Hash geprueft, `LastWriteTime = Get-Date`). Ausgabe: `GEGENPROBE: BESTANDEN (Teillauf war rot)` (Exit 0) bzw. `GEGENPROBE: NICHT ROT (Schutz ohne Test?)` (Exit 1) und `Wiederhergestellt: ja (Hash gleich)`; Exit 2 bei Eingabefehler oder ohne laufenden Dev-Stack (nichts wird veraendert), Exit 3 wenn die Wiederherstellung scheitert (Sicherungsordner wird genannt). Neue (ungetrackte) Dateien gibt es im alten Stand nicht und werden uebersprungen gemeldet; ein Diff, der nur neue Dateien enthaelt, ist so nicht pruefbar (Exit 2). **Grenzen:** ersetzt nicht die Handgegenprobe fuer Backend-Schutzmechanismen (Rechte, Sperren, fail-closed); "rot" zaehlt nur, wenn der Teillauf an der ERWARTETEN Assertion rot wird (Meldung lesen); der Teillauf veraendert Daten, vor dem naechsten Lauf frische Datenbasis. Dateihandhabung getestet im Trockenlauf gegen ein Wegwerf-Repository: `powershell -NoProfile -File scripts\smoke\counterproof-old-state.tests.ps1` (letzte Zeile `Ergebnis: n/m Faelle OK`). Echter Lauf (Dev-Stack aus `dev-up.ps1`, frische Datenbasis): `powershell -NoProfile -File scripts\smoke\counterproof-old-state.ps1 -Only "US-4.12 " -Login ben` (ca. 20 bis 40 s plus Teillauf).

## Worker-Modus (R9, Teil A)

Zweck: mehrere `smoke.mjs`-Prozesse (Worker) laufen gleichzeitig gegen EIN Backend und EINE Datenbank und fuehren je nur eine vorgegebene Liste von Datenabschnitten aus. Der serielle Lauf (`--data-only`, Volllauf, `--only`) bleibt unveraendert; Starter und Konsolidierer (Teil B) gibt es noch nicht, einen Worker startet man von Hand oder per Wrapper:

```powershell
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --data-only --basis-restored --worker-name w1 --worker-sections <Liste>
```

- `--worker-sections <Liste>`: Praefixe aus `DATA_SECTIONS` als JSON-Feld (`["US-3.4 ","US-4.12 "]`), als Dateipfad (JSON-Feld oder eine Zeile je Praefix) oder `a|b|c`. Pflicht zusammen mit `--data-only --basis-restored`, nicht mit `--only`. Unbekannte oder doppelte Praefixe sowie eine Reihenfolge, die nicht der Aufrufreihenfolge in `smoke.mjs` (`SERIAL_ORDER`) entspricht, brechen mit Exit 2 ab. Fuehrt ein zugeteilter Abschnitt keinen einzigen Schritt aus, steht ein `FAIL Worker <Name>: Abschnitt ohne ausgefuehrte Schritte`.
- `--worker-name <Name>`: Name in der Abschlusszeile `WORKER <Name>: <ok>/<gesamt> Schritte OK; Abschnitte <n>/<m>; Laufzeit <ms> ms; Exit <0|1>`. Die Zeile `Ergebnis: ...` und die Schrittzeilen bleiben wie im seriellen Lauf.
- Der Worker verifiziert die Datenbasis NICHT (`verify-dataset.mjs` meldet `neu1` mit dem Initialpasswort an und waere ab dem zweiten Prozess rot): der Starter spielt den Abzug ein, startet das Backend und verifiziert einmal. Die Anmeldung je Abschnitt macht weiter `prepareDataSection` (Wiederverwendung nur bei gleicher Gruppe und tatsaechlich angemeldetem Konto).
- `step()` ordnet einen Schritt dem LAENGSTEN passenden Praefix zu (bisher dem ersten; Folge: `Z1 admin US-Z1.6 ...` gehoert jetzt zu `Z1 admin US-Z1.6 ` statt zu `Z1 admin `, gleiche Anmeldungen). Die Sonderfaelle `US-2.9 Leerzustand Mandantenliste` und `US-4.5 ...` in `step()` gelten unveraendert.
- Chrome waehlt den Debug-Port selbst (`--remote-debugging-port=0`, Port aus `<Profil>/DevToolsActivePort`); Profil und Daten je Prozess eigen. Das gilt auch fuer den seriellen Lauf.
- `lib/parallel.mjs`: `SERIAL_ORDER` (Praefixe in Aufrufreihenfolge), `STEP_COUNTS`, `CHAINS` (Praefixe, die im selben Worker laufen muessen, mit Begruendung und Fundstelle: EMIL, Z1.6, US-2.29, DEMO, LAYOUT, ZEILE, SCHEMA-AENDERN/-DETAIL/-LOESCHEN, FREIGABE-LOESCHEN, SPRACHE) und `planWorkers(n, durations?)` (Ketten unteilbar, greedy nach Gewicht; Standard Schrittzahl, optional Dauern aus `lib/parallel-durations.json` oder `durationsFromLog`). Wer einen Datenabschnitt anlegt, aendert oder Daten gemeinsam nutzt, pflegt `SERIAL_ORDER`/`STEP_COUNTS`/`CHAINS` mit.
- Pruefung: `node scripts/smoke/tools/check-parallel-plan.mjs` (Exit 1 bei Verstoessen, letzte Zeile `Parallelplan-Verstoesse: n`) prueft fuer n = 1, 2, 3, 4, 6, dass jedes Praefix genau einmal zugeordnet ist, Ketten ungeteilt bleiben, die Reihenfolge je Worker der Aufrufreihenfolge folgt und n = 1 den seriellen Lauf ergibt; `SERIAL_ORDER` und `STEP_COUNTS` werden dabei unabhaengig aus `smoke.mjs` und den Abschnittsdateien nachgezaehlt.
- Schritte, die ihr Objekt veraendern, brauchen vor jedem Lauf frische Datenbasis (wie im seriellen Lauf); Worker veraendern gemeinsam EINE Datenbank, ein zweiter Lauf auf demselben Stand ist ungueltig.

### Starter `run-parallel.mjs` (R9, Teil B)

```powershell
node scripts/smoke/run-parallel.mjs --base-url <URL> [--basis <Name>] [--compose-project <Name>] [--data-only] [--basis-restored] --workers <N> [--stagger <s>] [--out <Stamm>] [--durations <json|Log>] [--sections <a|b|c|Datei>] [--worker-timeout <s>]
scripts\smoke\run-isolated.ps1 -Scope data -Out <Datei>     # Docker-Stack wie bisher; Standard 4 Worker, 10 s Versatz; -Workers 1 nur bei Hinweisen auf Instabilitaet
```

- **Ablauf:** (a) serielle Phase mit `smoke.mjs ... --stop-after-basis` (Vortest nur ohne `--data-only`, Datenbasis einspielen bzw. `verify-dataset.mjs` EINMAL, keine Datenabschnitte; `--stop-after-basis` ist ein eigenes Argument von `smoke.mjs`, der serielle Standardpfad bleibt unveraendert); (b) `planWorkers(N, Dauern)` mit `lib/parallel-durations.json`, je Worker ein `smoke.mjs --data-only --basis-restored --worker-name wK --worker-sections <Stamm>.wK.sections` mit eigener Ausgabe `<Stamm>.wK` und `<Stamm>.wK.err`, Start von Worker K nach `(K-1) x Versatz` Sekunden (Lastspitze beim Anlauf: Chrome-Start, erste Anmeldung, Rechte-Bootstrap); (c) Konsolidierung (reine Funktionen in `lib/parallel-run.mjs`, getestet in `tools/parallel-run.tests.mjs`).
- **Konsolidierte Ausgabe (stdout; bei `run-isolated.ps1` die Datei `-Out`):** Zeilen der seriellen Phase (ohne deren `Ergebnis:`), `PARALLEL ...`-Statuszeilen (Plan, Start mit PID, Ende), dann JEDER Datenschritt als unveraenderte `OK`/`FAIL`-Zeile in der Reihenfolge von `SERIAL_ORDER` (nicht in Eintreffreihenfolge; innerhalb eines Praefixes in Dateireihenfolge, verschraenkte Praefixe wie `UX1 ` stehen gruppiert), `HINWEIS [wK] ...` vor dem Schritt, dem sie vorausgingen, lose `FAIL`-Zeilen und stderr-Zeilen (`HINWEIS [wK] stderr: ...`), `PHASE Datenabschnitte (parallel, N Worker): ok/gesamt OK, <s> s`, je Worker `WORKER wK: ...; Start +<s> s; Wanduhr <s> s` und GENAU EINE Schlusszeile `Ergebnis: n/m Schritte OK; Laufzeit <ms> ms.` (Wanduhr gesamt, serielle Phase eingerechnet; `scripts\test-result.ps1` liest sie wie bisher). Die Zeilen `PHASE Vortest`/`PHASE Datenbasis` stammen aus der seriellen Phase.
- **Rot:** Exit 0 nur, wenn alle Prozesse Exit 0 haben und die Schrittmenge stimmt. Die Vollstaendigkeitspruefung vergleicht je Praefix die Zahl der Schritte mit `STEP_COUNTS`, sucht doppelte Namen und Schritte ausserhalb des Plans des Workers; Abweichung: `FAIL Parallel: Schrittmenge weicht ab (...)`. Ein Worker ohne Abschlusszeile, mit Exit ungleich 0 ohne roten Schritt oder mit Zeitlimit ergibt eine eigene `FAIL Parallel: Worker wK ...`-Zeile. Ist die serielle Phase rot, starten keine Worker (`PARALLEL Abbruch ...`). Es gibt KEINEN Wiederholungsversuch roter Schritte (das wuerde Instabilitaet verstecken).
- **Zeitlimit und Aufraeumen:** Standard je Worker 2 x erwartete Dauer (Summe der Dauern seiner Praefixe) + 120 s, `--worker-timeout` ueberschreibt. Danach beendet der Starter den Prozessbaum des Workers per PID (`taskkill /PID <pid> /T /F`): damit auch dessen Chrome. Im Normalfall raeumt `smoke.mjs` im `finally` selbst auf (Chrome-Baum, Profil). Wird der Starter von aussen abgebrochen, den Baum beenden (`taskkill /PID <Starter> /T /F`), sonst laufen Worker weiter; SIGINT/SIGTERM beenden die Worker.
- **Dauern erneuern:** `node scripts/smoke/tools/update-parallel-durations.mjs <Ausgabedatei> [--dry-run]` (serielle ODER konsolidierte Datei; gleiche Auswertung wie `durationsFromLog`, Praefixe ohne Schritt behalten den alten Wert). Gewichte aus parallelen Laeufen sind unter Last gemessen; fuer die Basis besser einen seriellen Volllauf nehmen.
- **Tests am Stack:** `--sections <Liste>` begrenzt den Plan auf eine Teilmenge (die Vollstaendigkeitspruefung gilt dann gegen sie), `--skip-serial` laesst die serielle Phase aus (Datenbasis muss eingespielt und verifiziert sein), `--worker-timeout <s>` setzt ein kleines Zeitlimit. Auf dem Dev-Stack dauert `verify-dataset.mjs` mehrere Minuten (Zeitlimit des Schritts 120 s, ueberschreibbar mit der Umgebungsvariable `SMOKE_VERIFY_TIMEOUT_MS`); im Docker-Stack ist die serielle Phase kurz (Restore).
- **Tests ohne Browser:** `node --test scripts/smoke/tools/parallel-run.tests.mjs` (Konsolidierung, Sortierung, Vollstaendigkeit, Exitcodes, Zeitlimit-Meldung, Teilmenge im Plan) und `node scripts/smoke/tools/check-parallel-plan.mjs`.
- **Grenze:** Auf dem Vite-Dev-Stack waren gleichzeitige Worker teils rot (CDP-Zeitlimit bei laengerer Anfrage waehrend eines Admin-Schritts; frische Browserprofile gegen Vite). Die Stabilitaet ist im Docker-Stack (nginx) zu entscheiden; `-Stagger` verteilt die Anlaufspitze.

### CPU-Drosselung `--cpu-throttle <Faktor>` (R9, Stabilitaetspruefung ohne Parallellauf)

Zweck: eine Zeitabhaengigkeit in Test oder Oberflaeche, die sonst erst im Parallellauf unter Last auffaellt, im Einzelprozess pruefen. `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "<Praefix>" --login <Konto> --cpu-throttle 4` setzt per CDP `Emulation.setCPUThrottlingRate` (Faktor 1 bis 20, 4 = viermal langsamer) fuer den Seitenprozess; `connectToPage` setzt sie bei jeder neuen DevTools-Sitzung der Seite, sie bleibt ueber Navigationen erhalten. Ohne die Option bleibt der Lauf unveraendert (Standard aus). Grenzen: gedrosselt wird nur der Renderer, nicht Backend und Netzwerk; Wettlaeufe zwischen spaet eintreffender Antwort und Klick (Layoutsprung beim Eintreffen der Typen, Auswahl waehrend des Ladens deaktiviert) entstehen im Parallellauf vor allem durch langsame Antworten. Im Dev-Stack (Vite) machte Faktor 6 (6 Laeufe) und 8 (2 Laeufe) den Schritt US-2.24 "Pruefmerkmal entfernen" NICHT rot (fuer US-2.25 und US-3.11 nicht gemessen); belastbar reproduzieren liess sich der Wettlauf nur durch erzwungene Verzoegerung der Typantwort bzw. des Klicks (Ereignisprotokoll im Browser, Ursache: Layoutsprung beim Eintreffen der Typen, Typauswahl waehrend des Ladens deaktiviert). Der Parameter wird nicht an Worker (`run-parallel.mjs`) weitergereicht.

### Ablaufspur der Worker und bekannter Absturz (R9)

Mit `run-isolated.ps1 ... -Workers N -Trace` (nicht Standard: kostet in der Datenphase gemessen ca. 25 bis 50 % Laufzeit) setzt das Skript `CHECKIT_SMOKE_WORKER_TRACE=1`; der Starter legt dann je Worker `<Out>.wK.trace.jsonl` an (Schrittbeginn/-ende, CDP-Methode und -Id, keine Nachrichteninhalte, ca. 1,6 MB je Lauf; `scripts/smoke/lib/worker-trace.mjs`). Zweck: Einzelne Worker sind bisher in rund 30 parallelen Laeufen etwa viermal hart abgestuerzt (Node-Exit `3221226505`, keine Fehlerausgabe); Ursache ungeklaert, Stand und Belege in `docs/workflow/R9-smoke-parallel/absturz-ursache.md`. Tritt er auf, Spurdatei, Worker-Ausgabe und Exitcode DESSELBEN Workers zusammen auswerten (letzter Eintrag der Spur = letzter bekannter Befehl). Standard sind `-Workers 4 -Stagger 10`; Parallellauf ist zu bevorzugen, bis Hinweise auf Instabilitaet vorliegen, erst dann `-Workers 1` (seriell) und Ursache klaeren.

## US-F1.1: Kommentar je Zeile

Abschnitt `sections/f1-kommentar.mjs`, Praefix `US-F1.1 ` (`DATA_SECTIONS`: `ben`, Gruppe `checks-ben`), nach `US-4.30c ` und vor `US-3.10 Mandantengrenze`. Daten: eigene leere Pruefung `kommentar` im Mandanten `Erfassung` (`CAPTURE_IDS.kommentar`, Datenbasis 32 Pruefungen fuer ben). Sechs Schritte bauen aufeinander auf (Aufklappen und Speichern, Wiedersehen/Einklappen/Enter, Fehlerpfad 501 Zeichen mit entferntem `maxlength`, Wechsel bewertet/nicht bewertet/bewertet, Zusammenfassung `Kommentare (2)`, 320 px). Der Abschnitt legt keine Daten an, veraendert aber die Pruefung: vor einem erneuten Lauf frische Datenbasis (`scripts\smoke\tools\kette.ps1`). Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-F1.1 " --login ben`. Folgezustand: `ben` angemeldet auf der Erfassungsseite von WC 2; WC 2 geruchsfrei und vollstaendig tragen den Kommentar, WC 10 geruchsfrei ist begruendet nicht bewertet. Die Schreibroute der Zeilennotiz ist `.../ratings/<Qualitaet>/comment` (die alte `/reason` bleibt Alias, das Frontend ruft sie nicht mehr).

## US-F1.2 Ebene und Datenbasis fuer US-F1.3 (Standardmenge)

Daten: `dataset/f1.mjs` (Konstanten `F1_EBENE`, `F1_STANDARDMENGE`), Schema-Namen und Reihenfolgen in `dataset/schema.mjs` (`levelTypes`, `levelOrder`, `alphabeticalOrder`, `weightOrder`, `DEFAULT_LEVEL`). Alle Mandanten: Managerin `anna`; Pruefer `ben` nur dort, wo eine noch nicht begonnene Pruefung vorbereitet ist. `seed.mjs` sendet `level` nur fuer Zuordnungen, die `level` in `dataset/f1.mjs` nennen; alle uebrigen Zuordnungen bleiben ohne `level` (= Ebene 5). `verify-dataset.mjs` prueft Ebenen, Pruefmerkmale/Standardmengen, freigegebene Profile und die Reihenfolge der Items der vorbereiteten Pruefungen (Block am Ende).

| Mandant | Konstante | Inhalt | benutzt von |
|---|---|---|---|
| `Ebene Reihenfolge` | `F1_EBENE.order` | Kategorie Sanitär, Pruefobjekt `WC` mit vier Zuordnungen Fußboden (Ebene 1, Gewichtung 2), Spiegel (3, 10), Waschbecken (3, 4), Decke (9, 6) und vier Pruefmerkmalen (nur Fußboden ohne Standardmenge); Profil `Ebene` (je Typ die Zelle `sauber`) freigegeben; Pruefung `reihenfolge` fuer ben (4 offen, keine Eintraege). Die Gewichtungen laufen gegen die Ebenen: Ebenenreihenfolge Fußboden, Spiegel, Waschbecken, Decke; alphabetisch Decke, Fußboden, Spiegel, Waschbecken; nach Gewichtung absteigend Spiegel, Decke, Waschbecken, Fußboden | `US-F1.2 Pruefung ` (nur lesend) |
| `Ebene Pflege` | `F1_EBENE.care` | Kategorie `Ebene Anlegen` (keine Zuordnung) mit den noch nicht zugeordneten Typen `Anlegen Typ` und `Anlegen Fehler Typ`; Kategorie `Ebene Aendern` mit `Aendern Typ` (Gewichtung 7, Ebene 5), `Fehler Typ` (4, 6), `Layout Typ` (3, 8); kein Profil, kein Pruefer | `US-F1.2 Pflege ` |
| `Standardmenge Basis` | `F1_STANDARDMENGE.basis` | (F1.3) Pruefobjekt `WC Menge` mit drei Items: `Menge Ohne Zeile` (Zuordnung OHNE `check_element`-Zeile), `Menge Ohne Menge` (Zeile ohne Standardmenge), `Menge Mit Menge` (Zeile mit Standardmenge 4); Profil `Standardmenge` freigegeben; Pruefung `erste` fuer ben (3 offen). Die zweite Pruefung desselben Items entsteht spaeter per Oberflaeche. | spaeter `US-F1.3` |
| `Standardmenge Entfernen` | `F1_STANDARDMENGE.remove` | (F1.3) Fall "Manager entfernt die vom Pruefer angelegte Zeile": Pruefobjekt `WC Entfernen`, Zuordnung `Entfernen Typ` OHNE Zeile; Profil freigegeben; Pruefung `entfernen` fuer ben (1 offen) | spaeter `US-F1.3` |
| `Standardmenge Zuordnung` | `F1_STANDARDMENGE.assignment` | (F1.3) Fall "Zuordnung mit nur automatisch angelegter Zeile entfernen" (erst die Profilzelle in der Matrix entfernen, dann die Zuordnung): Pruefobjekt `WC Zuordnung`, Zuordnung `Zuordnung Typ` OHNE Zeile; Profil freigegeben; Pruefung `zuordnung` fuer ben (1 offen) | spaeter `US-F1.3` |

Abschnitt `sections/f1-ebene.mjs`, zwei Praefixe in `DATA_SECTIONS` (`US-F1.2 Pruefung ` ben/`checks-ben`, `US-F1.2 Pflege ` anna/`rollen-anna`), Position direkt nach `US-F1.1 ` und vor `US-3.10 Mandantengrenze`:

| Schritt | Aussage | Verbraucht |
|---|---|---|
| `US-F1.2 Pruefung Uebersicht zeigt die Pruefmerkmale nach Ebene` | Uebersicht und Server-API: Fußboden, Spiegel, Waschbecken, Decke (Ebene aufsteigend, bei gleicher Ebene nach Name) | nichts |
| `US-F1.2 Pruefung Weiter durch die Erfassung folgt der Ebene` | echte Klicks auf "Als Nächstes" in Ebenenreihenfolge, Zurueck-Link zeigt jeweils den Vorgaenger, am Ende "Zur Zusammenfassung"; keine Schreibanfrage | nichts |
| `US-F1.2 Pruefung Gewichtung bestimmt die Reihenfolge nicht, Fortsetzen beginnt bei der niedrigsten Ebene` | gegenlaeufige Gewichtungen: Server-Reihenfolge weder alphabetisch noch nach Gewichtung; "Fortsetzen" fuehrt zu Fußboden | nichts |
| `US-F1.2 Pflege Anlegen: Ebene mit 5 vorbelegt, ...` | eigenes Zahlenfeld "Ebene" (5) nach der Gewichtung, Hilfetext VOR dem Feld und mit Abgrenzung zur Gewichtung, Zuordnung ohne Aenderung der Vorbelegung: Liste "Gewichtung 6 / Ebene 5", Formular danach wieder 5, Server Ebene 5 | `Anlegen Typ` (zugeordnet) |
| `US-F1.2 Pflege Aendern: Ebene 5 auf 2, ...` | Bearbeiten mit beiden Feldern, Ebene 2 speichern, Gewichtung bleibt 7, Liste "Ebene 2", Fokus am Ausloeser, Server Ebene 2 / Version 1 | `Aendern Typ` (Ebene 2) |
| `US-F1.2 Pflege Fehlerpfad Anlegen: Ebene 11 und leer ...` | Meldung am Feld, Fokus im Ebenenfeld, Eingaben bleiben, kein Request, Server ohne Zuordnung | nichts |
| `US-F1.2 Pflege Fehlerpfad Aendern: Ebene 11 im Bearbeiten, ...` | Meldung am Feld, Fokus im Feld, Server unveraendert (Ebene 6, Version 0) | nichts |
| `US-F1.2 Pflege Entfernen-Dialog nennt Gewichtung und Ebene` | "Die Gewichtung (3) und die Ebene (8) gehen verloren.", Escape ohne Wirkung | nichts |
| `US-F1.2 Pflege Formular und Bearbeiten bei 320 px ohne Seitenscroll` | Gewichtung, Label, Hilfetext und Ebenenfeld untereinander im Viewport, Bearbeiten ebenso | nichts |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-F1.2 Pruefung " --login ben` (wiederholbar) und `--only "US-F1.2 Pflege " --login anna` (Schritte 4 und 5 verbrauchen `Anlegen Typ` und `Aendern Typ`: vor einem Wiederholungslauf frische Basis einspielen). Folgezustand `Pruefung`: ben auf der Erfassung des letzten Items (Decke) von `Ebene Reihenfolge`; `Pflege`: anna auf `Ebene Aendern` von `Ebene Pflege`.

Angepasste Altschritte (Text der Oberflaeche): `e2-detail.mjs` ("Gewichtung und Ebene von ‚X‘ ändern", "Gewichtung und Ebene speichern"), `e2-schema-loeschen.mjs` und `e3-profilsperre.mjs` (Dialogtext "Die Gewichtung (5) und die Ebene (5) gehen verloren.").

## US-F1.3: Standardmenge implizit nachfuehren

Abschnitt `sections/f1-standardmenge.mjs`, zwei Praefixe in `DATA_SECTIONS` direkt nach `US-F1.2 Pflege `: `US-F1.3 Pruefung ` (ben, `checks-ben`, 7 Schritte) und `US-F1.3 Pflege ` (anna, `rollen-anna`, 5 Schritte); Aufruf in `smoke.mjs` nach `runF1Ebene`. **Beide Praefixe gehoeren zusammen** (Kette `F1.3` in `lib/parallel.mjs`, `ordered`): Pflege liest und aendert, was ben in Pruefung nachgefuehrt hat. Daten: `dataset/f1.mjs` (`F1_STANDARDMENGE.basis/remove/assignment`, keine Erweiterung der Datenbasis noetig).

| Schritt | Aussage | Verbraucht |
|---|---|---|
| `Pruefung Hinweis vor dem Mengenfeld, Menge ohne vorhandene Zeile ...` | Hinweis "Die Menge wird für die nächste Prüfung vorgeschlagen." im Feldblock VOR dem Feld, `aria-describedby`, kein Layoutsprung beim Speichern, keine Zusatzmeldung ohne "Standardmenge"; `Menge Ohne Zeile` (keine Zeile) Menge 5 -> Server `quantity 5`, `defaultQuantity 5` | Pruefung `erste`, Item `Menge Ohne Zeile` |
| `Pruefung Abweichende Menge ueberschreibt ...` | `Menge Mit Menge`: Vorbelegung 4, eingetragen 6 -> Standardmenge 6 | Item `Menge Mit Menge` |
| `Pruefung Geleerte Menge laesst die Standardmenge stehen` | Menge geleert: `quantity null`, `defaultQuantity` bleibt 6, nach Neuladen steht 6 als Vorbelegung | wie vorher |
| `Pruefung Fehlerpfad: ungueltige Menge fuehrt nichts nach` | Menge 0: Feldfehler, keine Anfrage; Menge 1000001 per API: 422; `Menge Ohne Menge` bleibt ohne Menge und ohne Standardmenge (`until`-Beleg) | nichts |
| `Pruefung Zweite Pruefung ist ... vorbelegt` | zweite Pruefung per Oberflaeche ("Mit Standardmenge beginnen"): 5 / 6 / leer vorbelegt, keine gespeicherte Menge; erste Pruefung behaelt 5 | zweite Pruefung in `Standardmenge Basis` |
| `Pruefung Weitere Mengen legen die Standardmengen fuer Entfernen und Zuordnung an` | ben traegt 3 (`Entfernen Typ`) und 2 (`Zuordnung Typ`) ein | Pruefungen `entfernen`, `zuordnung` |
| `Pruefung Hinweis bei 320 px ...` | Hinweis ueber dem Feld, im Viewport, kein Seitenscroll, Eingabe verschiebt nichts | nichts |
| `Pflege Manager sieht die nachgefuehrten Standardmengen ...` | Pruefobjekt `WC Menge`: Standardmenge 5 / ohne / 6 wie von Hand gepflegt (Liste und API); Hilfetext (Bearbeiten-Formular, das Anlegen-Formular ist bei vollstaendiger Verwendung ausgeblendet) nennt Nachfuehrung, Handpflege, Entfernen und Abgrenzung zur Version, steht vor dem Feld | nichts |
| `Pflege Aenderungen erkennen meldet keine Aenderung ...` | Profil `Standardmenge`: "Keine Änderungen seit Version 1", keine Freigabeaktion | nichts |
| `Pflege Manager entfernt die vom Pruefer angelegte Zeile ...` | `Entfernen Typ` (Standardmenge 3) entfernen: Liste und API leer | `Entfernen Typ` |
| `Pflege Zuordnung mit nur automatisch angelegter Zeile entfernen gelingt` | Profilzelle in der Matrix entfernen, dann Zuordnung `Zuordnung Typ` entfernen: kein Konflikt, Zuordnung und automatische Zeile verschwunden (Gegenstueck mit von Hand gepflegter Zeile: `e2-demo.mjs`, blockiert weiter) | `Zuordnung Typ`, Profilzelle |
| `Pflege Hilfetext der Standardmenge bei 320 px ...` | Label, vollstaendiger Hilfetext und Feld untereinander im Viewport | nichts |

Aufruf: `node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only "US-F1.3 Pruefung " --login ben`, danach `--only "US-F1.3 Pflege " --login anna`; Kette mit frischer Basis: `scripts\smoke\tools\kette.ps1 -Out <Praefix> -Specs 'US-F1.3 Pruefung |ben','US-F1.3 Pflege |anna'`. Beide Teillaeufe veraendern Daten: vor jedem Wiederholungslauf frische Basis. Folgezustand: ben auf der Erfassung (320 px aufgehoben) von `Menge Ohne Zeile`; anna auf der Kategorie `Sanitär` von `Standardmenge Zuordnung`.

**Wirkung auf Altabschnitte (Backend-Regel: jede Mengeneingabe schreibt die Standardmenge, ab dann ist die Vorbelegung "die zuletzt eingetragene Menge des Mandanten"):** Schritte, die eine Menge eintragen, veraendern die Vorbelegung spaeterer Pruefungen desselben Mandanten; Schritte, die "Menge leer/ohne Standardmenge" oder eine bestimmte Vorbelegung voraussetzen, oder eine Menge tippen, die der Vorbelegung gleicht (dann ist keine Eingabe geaendert), sind reihenfolge- und damit parallelabhaengig. Angepasst: `e4-erfassung-layout.mjs` (US-4.35 entfernt vor dem Schritt per Managerkonto die Zeile `WC 10`/`Erfassung`, damit "Menge eintragen" erscheint; Kette `LAYOUT` enthaelt jetzt auch `US-4.14 ` und `US-4.16 `, die WC 10 Mengen eintragen), `e4-abschluss.mjs` (US-4.20 "Kein IndexedDB" tippt 7 statt 2, weil 2 inzwischen die Vorbelegung ist), und die Zuordnung des Mengenfelds (`aria-describedby="capture-quantity-hint capture-quantity-error"`, `e4-erfassung-layout.mjs`). Der Hinweis sitzt auf breiten Seiten (ab 64 rem) links neben dem Mengenfeld, auf schmalen darueber. Weitere Schritte in `e4-abschluss.mjs` tippen 1, 2 oder 3 gegen eine bewegliche Vorbelegung (Zeilen 527, 532, 583, 587, 623, 627, 681, 726, 730): im seriellen Teillauf gruen, im Parallellauf nicht bewiesen.
