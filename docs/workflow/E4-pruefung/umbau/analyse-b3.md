# Analyse B3: Umbau des Altlaufs auf die Datenbasis, Prüfungs-Abschnitte US-4.8 bis US-4.16 (`scripts/smoke/smoke.mjs`)

Rein lesende Analyse, Stand `smoke.mjs` 6486 Zeilen (Commit 8004474). Gelesen: AGENTS.md (Absatz "Entwicklung ohne Docker und feste Datenbasis", Lehren E4 Teil 1 Punkt 4, Lehren E4 Abnahme), `dataset.mjs`, `seed.mjs`, `verify-dataset.mjs`, `README.md` (Abschnitte "Rauchtest gegen die Datenbasis" und "Volllauf in vier Phasen"), `smoke.mjs` 5026-5262, 5929-6108 vollständig sowie `step()`/`prepareDataSection`/`loginForPartialRun`/Phase 2 (601-634, 715-730, 6405-6449), US-4.17/4.21 als Vorbild (5263-5332, 5848-5877). Messdaten: `volllauf-e4t2-4-sicher.txt` (Lauf 4: 262/262, Altlauf 440 s, Datenabschnitte 58 s, gesamt 507 s). Zeitschätzungen für die neue Fassung sind Schätzungen aus den Schrittzeiten desselben Laufs (Anmeldewechsel, Navigation), keine Messung.

## 0. Befunde vorab

1. **Von 160 s Abschnittszeit sind nur etwa 27 s Test.** Je Abschnitt kostet die Einrichtung (`prepareCheckStory`/`prepareCaptureStory`: Benutzer per Browser-Formular anlegen mit Passwort-Hashing, Erstanmeldung mit Passwortwechsel, Struktur per `fetch`) 7,2 bis 13,3 s (zusammen 98 s, aus den Schrittnamen "... anlegen" im Lauf 4). Das Aufräumen (`removeCheckStoryUsers`: Mandant löschen, bis zu drei Benutzer im Browser löschen, Administrator anmelden) steckt im jeweils letzten Schritt (geschätzt 3 bis 6 s je Abschnitt, zusammen ca. 35 s). Der Rest ist die eigentliche Prüfung. Die Datenbasis ersetzt Einrichtung und Aufräumen vollständig.
2. **Keine einzige Anlegen-Interaktion außer "Prüfung beginnen" (US-4.9, Doppelklick) wird hier getestet.** Alle Benutzer-/Mandanten-/Profil-Anlagen in diesen Abschnitten sind Datenvorbereitung. Sie liegen in Variante A (Anlegen im Browser) nicht vor und gehen nicht verloren. Das Browser-"Prüfung beginnen" bleibt erhalten in US-4.9 (Doppelklick) und US-4.21 (7 Klicks); US-4.10, 4.11 und 4.12 bis 4.16 klicken es nur, um ein Objekt zu bekommen.
3. **Alle Hilfen sind lokal zu diesem Bereich** (Grep, Abschnitt 3): `prepareCheckStory`, `removeCheckStoryUsers`, `loginCheckInspector`, `prepareCaptureStory`, `startCaptureStory`, `cleanCaptureStory` und `waveCheckUsers` werden nirgends sonst verwendet. Nach vollständiger Umstellung entfallen sie ersatzlos (rund 135 Zeilen, 5029-5163).
4. **Die Datenbasis muss erweitert werden**, die vorhandene reicht nicht (Abschnitt 2): Das Capture-Profil (nur WC 10 ohne Standardmenge, ein Prüfmerkmal, drei Qualitätsmerkmale, 6 Bewertungen) lässt sich nicht aus `Abschluss`/`Standard` (4 Prüfmerkmale, 12 Bewertungen, Standardmenge überall gesetzt) ableiten; US-4.9 braucht einen Mandanten ohne Prüfung des Prüfers `ben`; US-4.8 braucht ein nicht freigegebenes Profil; US-4.9/4.16 brauchen einen zweiten Prüfer.

## 1. Abschnittstabelle (Ist)

Zeilen = `smoke.mjs`. Zeit = Summe der Schrittzeiten aus Lauf 4. Ia: A Anlegen im Browser, Z Ändern, L Löschen, V nur Anzeige/Fehler/Rechte. Alle Abschnitte legen heute Mandant (`Prüfungen <sfx>` bzw. in 4.12-4.16 derselbe Name plus Zusatzstruktur), Manager, Prüfer (4.9 und 4.12-4.16 zusätzlich ein zweiter Prüfer), Kategorie, Prüfmerkmaltyp, WC 2 und WC 10 und ein freigegebenes Profil an; Zustand am Ende: Administrator auf `/users`, alles gelöscht.

| Abschnitt | Zeilen | Schritte | Zeit | Ia | Testet | Legt zusätzlich an (Einrichtung) | Erbt / verbraucht |
|---|---|---|---|---|---|---|---|
| US-4.8 | 5165-5187 | 3 | 14,4 s (Einrichtung 7,2) | V | Prüfer sieht Navigation "Prüfungen" und nur die freigegebene Profilkarte "Version 1", keinen Entwurf; 320 px; Manager sieht Navigation/Profil; Administrator: kein Navigationspunkt, `/checks` zeigt "Keine Berechtigung". Zwei Rollenwechsel per UI-Anmeldung. | Profil `Standard <sfx>` freigegeben, Entwurf `Entwurf <sfx>` unveröffentlicht | Erbt nichts. Verbraucht nichts (nur lesend). Mandant gehört nur diesem Abschnitt. |
| US-4.9 | 5188-5232 | 3 | 20,5 s (Einrichtung 9,3) | A (Doppelklick "Mit ... beginnen" bei 700 ms Latenz, genau ein PUT) + V (Listenumfang je Rolle, 320 px) | Prüfer legt Prüfung an (Zustand OPEN, Version 1, h1-Fokus); eigene Liste genau 1 Eintrag ohne `createdBy`; zweiter Prüfer sieht 0 und die Adresse fremd ("nicht zugänglich"); Manager sieht Ersteller/Zustand/Version, 320 px | zweiter Prüfer `rauchtest-j-...`, Profil | **Verbraucht:** erzeugt die Prüfung selbst, Zählung "genau 1" setzt voraus, dass der Prüfer im Mandanten vorher keine Prüfung hat. Eigener Mandant zwingend. |
| US-4.10 | 5233-5252 | 3 | 13,9 s (Einrichtung 7,4) | L (Mandant mit Prüfung löschen) | Dialog nennt "1 Prüfung", Abbrechen und Escape ohne DELETE; Bestätigen: genau ein DELETE 204, Fokus h1; Administrator | Prüfung wird im Browser per "Mit ... beginnen" angelegt (Setup, keine getestete Interaktion) | **Verbraucht den Mandanten.** Schritt 2 hängt an Schritt 1 (Seitenzustand: Rename-Seite, der Schritt wartet auf den Zustand aus Schritt 1). |
| US-4.11 | 5253-5262 | 2 | 13,7 s (Einrichtung 7,4) | V | Prüfobjekte in natürlicher Reihenfolge "WC 2", "WC 10"; Zählzeile "2 Prüfobjekte/2 Prüfmerkmale/2 Bewertungen"; "0 von 2 bewertet"; 320 px | Prüfung per Klick auf "Mit ... beginnen" (Setup) | Erbt nichts, verbraucht nichts. Die Zahlen hängen an der Struktur (hier 1 Prüfmerkmaltyp). |
| US-4.12 | 5933-5950 | 3 | 17,5 s (Einrichtung 13,1, Aufräumen 4,0) | V (API im Browser) | PUT Menge 3 und x 1,5 mit CSRF, GET bestätigt Werte, Zustand OPEN | zusätzlich Typ `Erfassung <sfx>`, Profil `Erfassung <sfx>` (3 Qualitätsmerkmale, freigegeben), zweiter Prüfer, Prüfung per Browser-Klick, Reihenfolge-Prüfung API/Browser | Verändert die Prüfung (Menge/Wert). |
| US-4.13 | 5951-5994 | 4 | 19,1 s | Z | Dezimalkomma "1,5" speichern und nach Neuladen sehen; Fehler "Höchstens 3 möglich", Fokus, Leeren; 320 px | wie 4.12 | Verändert Wert (Schritte 1 und 2 auf demselben Eintrag: 2 leert, was 1 speichert; beide laufen aber auch einzeln). Schritt 3 nur lesend. |
| US-4.14 | 5995-6032 | 3 | 19,3 s | Z | "Übrige 2 erfüllt" mit genau einem Sammel-PUT, vorhandener Wert 1 bleibt; Schritt 2: Menge 3 ohne Standard, ein Klick, genau ein Sammel-PUT, Zusammenfassung | wie 4.12; vorhandener Wert (Menge 3, Sichtbar 1) per PUT im Schritt | Verändert die Prüfung. Schritt 2 setzt WC 10 leer voraus (unberührt durch Schritt 1). |
| US-4.15 | 6033-6072 | 3 | 19,0 s | Z | Nicht bewertet: Pflichtfehler und Fokus, Begründung gespeichert (alle drei Merkmale begründet); Menge 0: Hinweis, `QUANTITY_ZERO`, 320 px | wie 4.12 | Verändert die Prüfung (WC 2: Begründung, WC 10: Menge 0; Zähler `reasonedItems===1`, `zeroQuantityItems===1`). |
| US-4.16 | 6073-6108 | 3 | 22,4 s (zweiter Schritt 6,5 mit Anmeldung des zweiten Prüfers) | Z + V | Fortschritt "0 von 6" bis "6 von 6", "Nächste offene Bewertung", Fokus h1, "Alles bewertet"; fremder Prüfer: PUT = 404 `CHECK_NOT_FOUND` | wie 4.12 | Verändert die Prüfung (setzt "0 von 6" voraus). Schritt 2 ändert nichts (404). |
| Hilfen | 5029-5163 | | | | `prepareCheckStory`, `removeCheckStoryUsers`, `loginCheckInspector`, `prepareCaptureStory`, `startCaptureStory`, `cleanCaptureStory` | | siehe Abschnitt 3 |

Summe: 160 s Abschnittszeit, 27 Schritte (davon 9 reine "anlegen"-Schritte), 7,2 bis 13,3 s Einrichtung je Abschnitt.

## 2. Umbauvorschlag je Abschnitt

**Entscheidung: alle neun Abschnitte werden datenbasiert (Phase 3), keiner bleibt im Altlauf und keiner wird zusammengelegt.** Begründung gegen Zusammenlegen: Die Abschnitte tragen eigene Story-Präfixe (`--only "US-4.14"`), und die Anmeldung je Abschnitt (`prepareDataSection`, ca. 3 s) ist der kleinere Posten; eine "Anmeldung überspringen, wenn dasselbe Konto"-Abkürzung im Lader würde ca. 10 s sparen, ist aber Infrastruktur mit Zustandsleck-Risiko (Offline-Emulation, Viewport) und gehört nicht in diese Welle.

### 2.1 Erweiterung von `dataset.mjs` (einmal, vor allen Abschnitten)

Vier neue Mandanten, ein neues Konto, zwei Check-ID-Gruppen. Mandanten und Konto sind mit den Analysen A und B1/B2 abzustimmen (Namensraum; ein Schreiber auf `dataset.mjs` je Welle, siehe Risiken).

Neues Konto: `cora` (Prüferin, nur in `Pruefung Beginnen` und `Erfassung` zugeordnet) in `seed-accounts.json` (Dummy-Passwort wie die anderen), `accounts.cora`, `userKeys = ['anna','ben','cora']`. `verify-dataset.mjs` meldet auch `cora` an (heute fest `['admin','anna','ben']`).

```js
// Zusaetze in dataset.mjs (ASCII)
export const draftProfile = 'Entwurf'          // nicht freigegeben, nur in "Pruefung Anzeige"
export const structureWithDraft = { ...structure, draftProfile }

// Struktur der Erfassungs-Abschnitte: ein Pruefmerkmal, WC 10 OHNE Standardmenge, 3 Qualitaetsmerkmale = 6 Bewertungen
export const captureStructure = {
  category,
  checkElementTypes: [{ name: 'Erfassung', unit: 'St\u00fcck', importance: 4 }],
  unitsUnderTest: [
    { name: 'WC 2', elements: [{ type: 'Erfassung', defaultQuantity: 3 }] },
    { name: 'WC 10', elements: [{ type: 'Erfassung', defaultQuantity: null }] },
  ],
  profile: 'Erfassung',
  qualityElementTypes,
}

export const INSPECTION_IDS = {      // Pruefung Anzeige / Pruefung Loeschen
  struktur: 'a4c30000-0000-4000-8000-000000000001',
  loeschenMandant: 'a4c30000-0000-4000-8000-000000000002',
}
export const CAPTURE_IDS = {         // Mandant Erfassung, je Interaktion EINE Pruefung
  api: 'a4c20000-0000-4000-8000-000000000001',          // US-4.12
  dezimal: 'a4c20000-0000-4000-8000-000000000002',      // US-4.13
  sammelBestand: 'a4c20000-0000-4000-8000-000000000003',// US-4.14 Schritt 1
  sammelTypisch: 'a4c20000-0000-4000-8000-000000000004',// US-4.14 Schritt 2
  begruendung: 'a4c20000-0000-4000-8000-000000000005',  // US-4.15 Schritt 1
  menge0: 'a4c20000-0000-4000-8000-000000000006',       // US-4.15 Schritt 2
  fortschritt: 'a4c20000-0000-4000-8000-000000000007',  // US-4.16 Schritt 1
  fremd: 'a4c20000-0000-4000-8000-000000000008',        // US-4.16 Schritt 2 (cora, 404)
}
const E = 'Erfassung'
const emptyCheck = (key, purpose) => ({ key, id: CAPTURE_IDS[key], purpose, entries: [], complete: false, expect: { state: 'OPEN', missing: 6 } })
export const captureChecks = [
  emptyCheck('api', 'US-4.12 Menge und x per Browser-API'),
  emptyCheck('dezimal', 'US-4.13 Dezimalkomma, Wertfehler, 320 px'),
  { key: 'sammelBestand', id: CAPTURE_IDS.sammelBestand, purpose: 'US-4.14 Sammelklick mit vorhandenem Wert (Menge 3, Sichtbar 1)',
    entries: [{ unit: 'WC 2', item: E, quantity: 3, ratings: { Sichtbar: 1 } }], complete: false, expect: { state: 'OPEN', missing: 5 } },
  emptyCheck('sammelTypisch', 'US-4.14 typischer Fall, ein Klick je Pruefmerkmal'),
  emptyCheck('begruendung', 'US-4.15 Nicht bewertet mit Begruendung'),
  emptyCheck('menge0', 'US-4.15 Menge 0'),
  emptyCheck('fortschritt', 'US-4.16 Fortschritt 0 von 6 bis 6 von 6'),
  emptyCheck('fremd', 'US-4.16 fremder Pruefer (cora) schreibt: 404'),
]

// in clients (Reihenfolge am Ende anfuegen; Namen ASCII)
{ key: 'pruefAnzeige',  name: 'Pruefung Anzeige',  purpose: 'US-4.8/4.11 Rollensichten und Uebersicht (nur lesen)',
  managers: ['anna'], inspectors: ['ben'], structure: structureWithDraft, release: true,
  checks: [{ key: 'struktur', id: INSPECTION_IDS.struktur, purpose: 'offen und leer, 12 Bewertungen', entries: [], complete: false, expect: { state: 'OPEN', missing: 12 } }] },
{ key: 'pruefBeginnen', name: 'Pruefung Beginnen', purpose: 'US-4.9 Pruefung beginnen, ben hat vorher 0 Pruefungen',
  managers: ['anna'], inspectors: ['ben', 'cora'], structure, release: true, checks: [] },
{ key: 'pruefLoeschen', name: 'Pruefung Loeschen', purpose: 'US-4.10 Mandant mit genau einer Pruefung (wird geloescht)',
  managers: ['anna'], inspectors: ['ben'], structure, release: true,
  checks: [{ key: 'loeschenMandant', id: INSPECTION_IDS.loeschenMandant, purpose: 'offen, genau eine Pruefung', entries: [], complete: false, expect: { state: 'OPEN', missing: 12 } }] },
{ key: 'erfassung',     name: 'Erfassung',         purpose: 'US-4.12 bis 4.16 Erfassung, 8 Pruefungen',
  managers: ['anna'], inspectors: ['ben', 'cora'], structure: captureStructure, release: true, checks: captureChecks },
```

Änderungen in `seed.mjs` (klein): in `seedStructure` nach dem Anlegen des Profils `if (s.draftProfile) await manager.post(`${api}/profiles`, { name: s.draftProfile })` (ohne Freigabe); `seedChecks`/`verifyChecks` laufen unverändert (je Mandant `structure.profile`, `inspectors[0]` = ben). `verify-dataset.mjs`: Abschnitt "Abschluss" verallgemeinern auf alle Mandanten mit `checks`, zusätzlich Erwartungen "Pruefung Beginnen: ben sieht 0 Prüfungen" und "cora sieht in Erfassung 0 Prüfungen". `ApiClient`-Aufrufe: zusätzliche Anmeldung kostet ca. 2 s (Passwort-Hashing, einmalig im Seed).

Folgen: `datasetHash` ändert sich, der Abzug `basis.dump` muss neu erzeugt werden (Seed einmal ca. 100 s, dann Restore ca. 5 s im Volllauf wie heute; die zusätzlichen Zeilen sind für den Restore unerheblich). Alle bestehenden Abschnitte (US-4.17 bis 4.21) bleiben unberührt, weil sie `Abschluss` und die Konten anna/ben nutzen; Mandantenzahl wird dort nirgends geprüft (Grep `api/my/clients` im Datenbereich: kein Treffer; `verify-dataset` prüft Abschluss-Prüfungen nur dort).

### 2.2 Abschnitte

Gemeinsam: Neue Abschnitte nutzen die vorhandene Mechanik (`DATA_SECTIONS`, `prepareDataSection`, Teillauf `--only "<Präfix>" --login <Konto>`), legen KEINE Daten an und rufen nach Anmeldung nur `navigateDirect`. Schrittnamen behalten die Präfixe (`US-4.8 ` mit Leerzeichen). Rollenwechsel im Abschnitt über einen hochgezogenen Hilfsbaustein (siehe Risiko 2): der vorhandene `inspectLogin(account, label)` (5273) ist `const` und wird von `US-4.17` an dieser Stelle definiert; ihn zu einer `async function loginAs(account, label)` weit oben (Funktionsdeklaration) machen und für Altbestand und Neuanlage verwenden.

**DATA_SECTIONS** (Reihenfolge der Registrierung egal, die Abschnitte teilen keine Objekte):

```js
{ prefix: 'US-4.8 ',  login: 'ben' },   { prefix: 'US-4.9 ',  login: 'ben' },
{ prefix: 'US-4.10 ', login: 'admin' }, { prefix: 'US-4.11 ', login: 'ben' },
{ prefix: 'US-4.12 ', login: 'ben' },   { prefix: 'US-4.13 ', login: 'ben' },
{ prefix: 'US-4.14 ', login: 'ben' },   { prefix: 'US-4.15 ', login: 'ben' },
{ prefix: 'US-4.16 ', login: 'ben' },
```

Physische Lage: nicht an der alten Stelle (5165 liegt vor der Definition von `inspectLogin`/`checkBase` bei 5270; bei `--only` läuft `step()` sofort und würde die `const` im Temporal Dead Zone lesen), sondern als geschlossener Block nach US-4.21 (alter Platz 5929-6108, vor "Aufräumen und Mandant löschen"). Der Altlauf endet dann nach US-4.6 im Zustand "Administrator auf `/users`", den die Abschnitte 4.8 bis 4.16 heute auch hinterlassen; "Aufräumen und Mandant löschen" ruft `ensureAdministrator` und ist davon unabhängig.

| Abschnitt | Neue Fassung (Objekt, Konto, Änderungen an den Assertions) | Zeit neu (Schätzung) | Gewinn |
|---|---|---|---|
| **US-4.8** (Konto `ben`) | Mandant `Pruefung Anzeige`. 2 Schritte statt 3: (1) Prüfer: Navigation, Karte `Standard` + "Version 1", kein `Entwurf`, 320 px (wie bisher, Profil/Pfad aus Konstanten); (2) Manager (`anna`) und Administrator (`admin`) per `loginAs`. Die UI-Anmeldungen bleiben, weil der Rollenwechsel getestet wird. Kein Aufräumen. Profilname `Standard` statt `Standard <sfx>`; Entwurfsname `Entwurf` (darf in keinem Kartentext von `Standard` stecken). | ca. 8 s (3 Anmeldung + 2,7 + 2,5 für zwei Rollenwechsel) | ca. 6 s |
| **US-4.9** (Konto `ben`) | Mandant `Pruefung Beginnen` (0 Prüfungen, `ben` + `cora`). 2 Schritte statt 3 (Einrichtung und Aufräumen entfallen). Schritt 1 unverändert (Doppelklick, 700 ms Latenz, genau ein PUT 201). Schritt 2: `loginAs('cora')` statt `loginCheckInspector(secondInspector)`, `loginAs('anna')` statt Managerlogin mit Zufallspasswort; Assertion `createdBy === accounts.ben.username`. **Verbraucht** den Mandanten (die Prüfung bleibt): zweiter Lauf braucht frische Basis (15 s), im Kommentar und in der README nennen. | ca. 10 s | ca. 10 s |
| **US-4.10** (Konto `admin`) | Mandant `Pruefung Loeschen` mit Prüfung `loeschenMandant`. 2 Schritte statt 3. Schritt 1: Rename-Seite, Dialog, Zahl "1 Prüfung" (Assertion verschärfen: `/(^|\D)1 Prüfung(\D|$)/`, die Teilzeichenkette `'1 Prüfung'` träfe auch "11 Prüfungen"), Abbrechen, Escape. Schritt 2 navigiert selbst zur Rename-Seite (heute erbt er den Seitenzustand von Schritt 1), löscht, genau ein DELETE 204. **Verbraucht den Mandanten.** Das Browser-"Prüfung beginnen" entfällt als Setup (Datenbasis legt per API an). | ca. 6,5 s | ca. 7 s |
| **US-4.11** (Konto `ben`) | Mandant `Pruefung Anzeige`, Prüfung `struktur` (leer, offen). 1 Schritt statt 2: öffnet `/my-clients/Pruefung%20Anzeige/checks/<struktur>` direkt (kein Klick auf "Mit ... beginnen"). Zahlen an die Datenbasis-Struktur anpassen: "2 Prüfobjekte", "4 Prüfmerkmale", "12 Bewertungen", "0 von 12 bewertet" (Format "n von m bewertet" ist durch 4.16 belegt). | ca. 4,5 s | ca. 9 s |
| **US-4.12** (Konto `ben`) | Mandant `Erfassung`, Prüfung `api`. 1 Schritt statt 3; PUT/GET wie bisher mit `CAPTURE_IDS.api`. Die Reihenfolge-Prüfung WC 2 vor WC 10 (API und Browser) aus `startCaptureStory` entfällt hier, weil sie in US-4.11 im Browser belegt ist; der Strukturvertrag ("zwei Prüfobjekte, je drei Bewertungen") wird durch `verify-dataset`-Erwartung (`missing: 6`) abgedeckt. | ca. 3,5 s | ca. 14 s |
| **US-4.13** (Konto `ben`) | Prüfung `dezimal`; 3 Schritte statt 4 (kein Einrichtungs- und Aufräum-Anteil). Assertions unverändert (Standardmenge 3 an WC 2/`Erfassung`, `Höchstens 3 möglich, die Menge ist 3.`). Idempotent, weil Schritt 2 leert, was Schritt 1 speichert. | ca. 6 s | ca. 13 s |
| **US-4.14** (Konto `ben`) | Prüfung `sammelBestand` (Schritt 1; der Setup-PUT "Menge 3, Sichtbar 1" entfällt, steht in `dataset.mjs`) und `sammelTypisch` (Schritt 2). 2 Schritte statt 3. Assertions ("Übrige 2 erfüllt,", ein Sammel-PUT, "Weiter zur Zusammenfassung" am letzten Prüfmerkmal) unverändert; ein Fehler im Datensatz zeigt sich als "Übrige 3 erfüllt" an der Wartebedingung. | ca. 6,5 s | ca. 13 s |
| **US-4.15** (Konto `ben`) | Prüfungen `begruendung` (WC 2) und `menge0` (WC 10, steht leer ohne Standardmenge). 2 Schritte statt 3. `summary.reasonedItems===1` und `zeroQuantityItems===1` bleiben gültig, weil die Prüfungen getrennt sind (in der Altfassung teilten sich beide Schritte eine Prüfung). | ca. 6 s | ca. 13 s |
| **US-4.16** (Konto `ben`) | Prüfung `fortschritt` (Schritt 1, "0 von 6") und `fremd` (Schritt 2: `loginAs('cora')`, PUT, `404 CHECK_NOT_FOUND`; cora ist Prüferin des Mandanten, aber nicht Ersteller). 2 Schritte statt 3. | ca. 8,5 s | ca. 14 s |

**Summe Phase 3 neu:** ca. 59 s (9 Abschnitte, 17 Schritte) gegenüber heute 160 s in Phase 1. **Netto-Zeitgewinn im Volllauf: ca. 100 s** (507 s auf ca. 405 s; Altlauf 440 auf ca. 280 s, Datenabschnitte 58 auf ca. 118 s). Hinzu kommt einmalig Seed und neuer Abzug (ca. +20 s Seed, Restore unverändert). Die Teillauf-Kosten je Abschnitt sinken von ca. 14-22 s auf ca. 4-10 s (plus 15 s Neueinspielen bei verbrauchenden Abschnitten).

**Was an Abdeckung wegfällt (bewusst):** (a) Browser-"Prüfung beginnen" als Setup in 4.10 bis 4.16 (bleibt in 4.9 und 4.21 getestet); (b) Natursortierung der Prüfobjekte per API+Browser in `startCaptureStory` (bleibt in US-4.11 im Browser; API-Seite ist durch Backend-Tests und `verify-dataset` abgesichert); (c) Passwortwechsel eines frischen Prüfers/Managers in jedem Abschnitt (Erstanmeldung ist im Vortest und in E1/E2 abgedeckt). (d) 4.12 prüft nur noch die API-Form im Browser (CSRF, 200/200); das ist ein Vertragstest im Browser und könnte gestrichen werden (ca. 0,4 s Test, 3,5 s mit Anmeldung): bleibt hier, weil die Streichung eine Fachentscheidung ist.

## 3. Gemeinsame Hilfen

Grep über `scripts/smoke` (`*.mjs`):

| Hilfe | Zeile | Verwendet von | Nach Umstellung |
|---|---|---|---|
| `prepareCheckStory` | 5029 | US-4.8 (5165), 4.9 (5189), 4.10 (5234), 4.11 (5254), `prepareCaptureStory` (5109) | entfällt |
| `removeCheckStoryUsers` | 5075 | 4.8 (5186), 4.9 (5230), 4.10 (5251), 4.11 (5261), `cleanCaptureStory` (5162) | entfällt |
| `loginCheckInspector` | 5092 | 4.8, 4.9, 4.10, 4.11, `startCaptureStory`, 4.16 (6103) | entfällt (ersetzt durch `loginAs`) |
| `prepareCaptureStory` | 5108 | 4.12 bis 4.16 (5934, 5953, 5996, 6034, 6074) | entfällt |
| `startCaptureStory` | 5138 | 4.12 bis 4.16 | entfällt |
| `cleanCaptureStory` | 5160 | 4.12 bis 4.16 (5950, 5992, 6030, 6070, 6106) | entfällt |
| `waveCheckUsers` | 166, 817, 5052, 5088 | nur diese Hilfen und `attemptCleanup` | entfällt samt Zeile 817 (Aufräumliste in `attemptCleanup`) |
| `deleteClientAsAdministrator`, `ensureAdministrator` | 485-508 | US-4.2, 4.5, 4.6, `attemptCleanup`, Demo-Aufräumen | **bleiben** (nicht Teil dieses Bereichs) |
| `us45ClientCreated/us45ClientName/us45ManagerCreated/us45ManagerName` | 162-163, 796-802, 4871-4939 | US-4.5 und `attemptCleanup`; 5060, 5077, 5089, 5250 schreiben sie nur in den Hilfen von 4.8-4.11 | bleiben für US-4.5; die vier Schreibstellen in 4.8-4.11 entfallen mit den Hilfen |
| `checkCreateRequests`, `clientDeleteRequests`, `checkEntryWriteRequests` | 131-145 | 4.9, 4.10, 4.14 und weitere Abschnitte | bleiben |

Neu (klein): `loginAs(account, label)` als Funktionsdeklaration (ersetzt `inspectLogin` und `loginCheckInspector`), `captureUrl(key, unit, item)` und `checkUrlFor(client, id)` als reine Pfadbauer (ca. 10 Zeilen). Kein Hilfsbaustein mehr, der Daten anlegt oder löscht.

## 4. Abhängigkeiten, Risiken, Aufwand

### Abhängigkeiten

1. **Datenbasis zuerst:** Ohne die Erweiterung (Abschnitt 2.1) ist kein Abschnitt umstellbar; sie ist ein eigener Auftrag (Konto, vier Mandanten, 11 Prüfungen, `seed.mjs`, `verify-dataset.mjs`, `seed-accounts.json`, README-Tabelle, neuer Abzug). Alles in einem Auftrag, damit der Abzug nur einmal neu entsteht (je Dataset-Änderung neuer `datasetHash`).
2. **Abstimmung mit Analyse A und B1/B2:** Konto `cora` und Mandantennamen mit `Pruefung `/`Erfassung` sind Vorschläge; andere Teile brauchen ebenfalls ein zweites Prüfkonto (Analyse A: `mona`, `neu1`, `zoe`, `lena`, `bert` sind Manager). `userKeys` wird die gemeinsame Quelle. Ein Schreiber auf `dataset.mjs` zur Zeit (Merge-Konflikt in der Datei, die zugleich den Hash bestimmt).
3. Die fünf Capture-Abschnitte sind untereinander unabhängig (eigene Prüfungen); 4.8/4.11 teilen nur lesend `Pruefung Anzeige`; 4.9 und 4.10 haben eigene Mandanten. Reihenfolge der Registrierung ist daher beliebig.

### Risiken

1. **Reihenfolgefehler (Beleg):** Genau diese Abschnitte waren gegen eine falsche Reihenfolge grün geschrieben: US-4.17 änderte die Aktion am letzten Prüfmerkmal ("Weiter zur Zusammenfassung" statt Zahl-Schaltfläche); US-4.14 bis 4.16 wurden rot und erst ca. 12 Stunden später im Volllauf entdeckt (Lehren E4 Abnahme (2); Kommentar im Skript Zeile 6021, Commit 9626d5a). Ebenso waren neue Abschnitte im Teillauf grün, im Volllauf rot, weil `anna` nach dem Aufräumen nicht mehr existierte (Lehren E4 Teil 1 (4), US-4.1). Folgerung für den Umbau: (a) Vor "Done" Textsuche in `smoke.mjs` nach altem Text/Selektoren der verschobenen Abschnitte; (b) das Verschieben von Abschnitten zwischen Phasen ist eine Änderung an Phase/Reihenfolge und gilt erst nach einem **vollständigen Volllauf** als fertig (Lehren E4 Abnahme (1), Commit 86fb8c4); (c) jede Prüfung hat ein eigenes Objekt, damit die Schrittreihenfolge im Abschnitt egal ist (ausgenommen US-4.10, Abbrechen vor Löschen, im Kommentar benannt).
2. **Temporal Dead Zone / Hochziehen:** `inspectLogin` und `checkBase` (5270-5282) sind `const` und stehen NACH dem Code von 4.8-4.11. Im Teillauf (`--only`) führt `step()` sofort aus und würde einen früheren Abschnitt mit ReferenceError abbrechen, im Volllauf (aufgeschoben) nicht: ein Teillauf-Rot, das im Volllauf nicht auftritt, oder umgekehrt. Lösung: Block nach US-4.21 oder `loginAs` als Funktionsdeklaration; beide Wege per Teillauf UND `--data-only` prüfen.
3. **Verbrauchte Daten:** 4.9, 4.10 und alle acht Erfassungsprüfungen verändern ihr Objekt (4.13 Schritt 1+2 idempotent). Zweiter Lauf ohne `db-up.ps1 -Fresh -Name basis` + `backend-up.ps1` (ca. 15 s) wird rot (4.9 an "genau 1 Prüfung", 4.10 an "Mandant nicht gefunden"). Das ist die gewünschte Erkennung, aber README und Abschnittskopf müssen den Folgezustand nennen (wie US-4.17 bis 4.20). Gegenprobe "zweiter Lauf ohne neue Basis muss an der erwarteten Zählung/404 rot werden" ist ohne Aufwand ausführbar.
4. **Harte Zählungen im Datensatz:** 4.9 verlangt "ben hat 0 Prüfungen in `Pruefung Beginnen`", 4.11 "0 von 12", 4.16 "0 von 6", 4.10 "1 Prüfung". Jede spätere Datenänderung (eine zusätzliche Prüfung in diesen Mandanten) bricht das lautlos bis zum Browser. Gegenmaßnahme: `verify-dataset.mjs` prüft die Erwartungen aller Mandanten (Abschnitt 2.1), Abschnitte lesen Namen/IDs aus `dataset.mjs` (`CHECK_IDS`-Muster), nicht als Literale.
5. **Abzug/Hash:** Die Erweiterung macht den vorhandenen `basis.dump` ungültig; im Volllauf ersetzt der Seed ihn (ca. 100 s einmal; der Abzug liegt unter `snapshots/`, ist gitignored und wird nicht committet, jeder Entwickler und der Orchestrator erzeugen ihn mit `seed.ps1` neu). Backend-Neustart nach `db-up` nicht vergessen (Fehlerbild: 401/leere Listen).
6. **Schwache Assertions im Altbestand (niedrig):** 4.9 prüft Ersteller bei 320 px per `innerText.includes('ben')` (Teilzeichenkette bei kurzem Namen); 4.10 `includes('1 Prüfung')` (siehe oben). Beides beim Umbau mitverbessern (Handgriff unter 5 Minuten).
7. **Abdeckungsverlust:** siehe Ende von 2.2 (a bis d); zu bestätigen, nicht stillschweigend zu streichen.
8. **Gegenproben (README: Kopie in Temp, höchstens zwei je Story, rot an der ERWARTETEN Assertion, danach Hash/`LastWriteTime` und Abschlusslauf):** Die vorhandenen Gegenproben dieser Stories sind Backend-Schutzmechanismen und bleiben unberührt. Für den Umbau reicht je Welle EINE Probe, jeweils am Datenbezug: Welle 1: Entwurfsprofil in der Kopie von `dataset.mjs` freigeben (`release`) und neu einspielen; US-4.8 muss an "Nicht freigegebener Entwurf erscheint als Karte" rot werden (belegt, dass der Entwurf wirklich geprüft wird, nicht nur nie vorhanden war); Welle 2: US-4.9 zweimal gegen dieselbe Datenbasis (Erwartung: rot an `genau 1`); Welle 3: `sammelBestand` ohne vorhandenen Wert seeden: US-4.14 Schritt 1 muss an "Übrige 2 erfüllt" rot werden. Ein neues Interaktionsmuster entsteht nicht, daher keine weiteren Frontend-Gegenproben.

### Aufwand (S bis 15 min, M bis 30 min, L über 30 min; inkl. Teillauf, ohne Review und Volllauf)

| Posten | Aufwand | Anmerkung |
|---|---|---|
| Datenbasis erweitern (Konto, 4 Mandanten, 11 Prüfungen, `seed.mjs` Entwurf, `verify-dataset.mjs` verallgemeinert, README-Tabelle, Abzug neu) | M/L, ca. 45 min | Voraussetzung, einmal |
| `loginAs`/Pfadbauer, Block nach US-4.21, `DATA_SECTIONS`-Einträge | S, ca. 15 min | einmal, in der ersten Welle |
| US-4.8 | S, ca. 15 min | |
| US-4.11 | S, ca. 15 min | Zahlen 4/12 angepasst |
| US-4.9 | M, ca. 25 min | zwei Rollenwechsel, Zählungen |
| US-4.10 | S/M, ca. 20 min | Schritt 2 navigiert selbst, Zahl-Assertion |
| US-4.12 | S, ca. 10 min | |
| US-4.13 | S, ca. 15 min | |
| US-4.14 | M, ca. 20 min | |
| US-4.15 | M, ca. 20 min | |
| US-4.16 | M, ca. 20 min | cora-Schritt |
| Hilfen entfernen, `waveCheckUsers`, README/AGENTS-Sätze ("E1 bis US-4.16" ändern, Phase-3-Tabelle) | S, ca. 15 min | letzte Welle |
| **Summe** | ca. 4 Stunden Entwicklung (ca. 235 min) plus ca. 4 Volllaeufe à ca. 7 min | |

## Zusammenfassung

- **Zeitgewinn:** ca. 100 s im Volllauf (507 s auf ca. 405 s; Phase 1 440 auf ca. 280 s, Phase 3 58 auf ca. 118 s); je Abschnitt 6 bis 14 s (US-4.8 6, 4.9 10, 4.10 7, 4.11 9, 4.12 14, 4.13 13, 4.14 13, 4.15 13, 4.16 14). Im Teillauf der Entwicklung zusätzlich: die Abschnitte brauchen 4 bis 10 s statt 14 bis 22 s. Schritte: 262 auf ca. 252.
- **Aufwand:** ca. 235 min (ca. 4 h) Entwicklung, davon 60 min Voraussetzungen (Datenbasis, Lader) und 175 min für neun Abschnitte plus Aufräumen; Verhältnis Aufwand zu Gewinn: ca. 2,4 min Entwicklung je gespartes Volllauf-Sekunde, dazu der unmittelbar spürbare Teillauf-Gewinn bei jeder künftigen Änderung an Prüfungs-Stories.
- **Empfohlene Reihenfolge (Wellen, ein Volllauf je Welle nach AGENTS.md; `--legacy-only`/`--data-only` genügen zwischendurch):**
  1. **Welle 1 (3 Aufträge):** Datenbasis-Erweiterung komplett (alles auf einmal, ein neuer Abzug) + `loginAs`/Block + **US-4.8 und US-4.11** (rein lesend, kein Verbrauch, belegen Mechanik und die neuen Mandanten). Gegenprobe Entwurf.
  2. **Welle 2:** **US-4.9 und US-4.10** (Konto `cora`, verbrauchende Abschnitte, Mandantenlöschung). Gegenprobe "zweiter Lauf".
  3. **Welle 3:** **US-4.12, US-4.13, US-4.14** (Erfassungs-Mandant, `sammelBestand`); Gegenprobe `sammelBestand` ohne Wert.
  4. **Welle 4:** **US-4.15, US-4.16**, Hilfen und `waveCheckUsers` entfernen, README/AGENTS aktualisieren, abschließender Volllauf (erste Schätzung 405 s).
- **Was besser bleibt:** (a) Die Rollenwechsel in 4.8 und 4.9 laufen weiter über echte UI-Anmeldungen (sie sind Teil der Prüfung); keine API-Abkürzung. (b) Kein Zusammenlegen der Capture-Abschnitte und keine "Anmeldung überspringen"-Abkürzung im Lader (Zustandsleck, ca. 10 s Gewinn). (c) Das Browser-"Prüfung beginnen" bleibt in US-4.9 und US-4.21 (A-Interaktion mit Doppelklick bzw. Klickzählung), nur die Setup-Verwendungen entfallen. (d) Die Erweiterung ist bewusst vier Mandanten statt Wiederverwendung von `Abschluss`/`Klinik Nord`: eine zusätzliche Prüfung dort würde Zählungen in US-4.17 bis 4.21 und `verify-dataset` verändern; mehr Mandanten kosten im Restore nichts.
