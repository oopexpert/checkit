# Plan: Umbau des Altlaufs auf die Datenbasis (E4-Nachlauf, Stories US-4.22 bis US-4.28)

Stand: 2026-12-11. Grundlage: Retrospektive R5 (F1, P1), Messung des Altlaufs (Lauf 4: 226 Schritte, 440 s) und die Analysen `analyse-a.md` (E2), `analyse-b1.md` (E3), `analyse-b2.md` (US-4.1 bis 4.6), `analyse-b3.md` (US-4.8 bis 4.16).

## 1. Ziel und Messgröße

Der Volllauf (507 s) soll kürzer werden, ohne Prüftiefe zu verlieren. Messgröße: Laufzeit des Volllaufs (`Ergebnis:`-Zeile), Schrittzahl, Zahl der roten Versuche je Welle. Baseline Lauf 4: 262 Schritte, 507 s, davon Altlauf 440 s.

## 2. Entscheidung über den Umfang (Orchestrator, aus den Zahlen)

| Bereich | Zeit heute | geschätzter Netto-Gewinn | Aufwand (Analyse) | Entscheidung |
|---|---|---|---|---|
| E4 US-4.8 bis 4.16 (`analyse-b3`) | 160 s (Einrichtung 98 s, Aufräumen ca. 35 s, Test ca. 27 s) | ca. 100 s | ca. 235 min | **Umsetzen** (Welle 1: US-4.22 bis 4.26) |
| E4 US-4.1 bis 4.6 (`analyse-b2`) | 70 s | ca. 43 s | ca. 275 min | **Umsetzen** (Welle 2: US-4.27, 4.28) |
| E3 US-3.x (`analyse-b1`) | 83 s | ca. 40 s (8 %), davon 74 % an drei Stellen | ca. 310 min | **Zurückgestellt**: Nutzen/Aufwand klein; nach Welle 2 neu bewerten |
| E2 (`analyse-a`) | ca. 110 s | nicht beziffert | ca. 525 min (9 h) | **Zurückgestellt**: schlechtestes Verhältnis; bleibt im Altlauf, verbliebener Altlauf dient als Interaktions-Regression |

Erwartung nach Welle 1 und 2: ca. 507 s auf ca. 360 s (Schätzung ±30 %, zu messen).

## 3. Gemeinsame Grundlage (US-4.22, vor allen anderen)

- Konto `cora` (ein Konto, Rolle je Mandant): Prüferin in `Pruefung Beginnen` und `Erfassung` (B3), Managerin in `Freigabe Aendern`, `Freigabe Fremd` (B2). Wird einmal in `seed-accounts.json`, `dataset.mjs` (`accounts`, `userKeys`) und `verify-dataset.mjs` aufgenommen.
- `seed.mjs`/`dataset.mjs`: mehrere Profile je Mandant, Entwurfsprofil (nicht freigegeben), Freigabe je Profil (heute genau ein Profil, ein boolesches `release`).
- `prepareDataSection` meldet pro Abschnitt ab und an (ca. 1,8 s); Einträge mit gleichem Konto direkt hintereinander teilen sich eine Vorbereitung (`group`), sonst frisst die Umstellung ihren Gewinn.
- Hilfen `loginAs(account)` als Funktionsdeklaration (vor den Abschnitten verfügbar) und `apiSession(account)`.
- Regeln für alle Folgestories: kein Mandant, kein Benutzer, kein Profil wird im Abschnitt angelegt; je Interaktion ein eigenes Objekt; Abschnitte laufen in Phase 3 hinter US-4.21 (Lader-Reihenfolge, B3 Befund) und ihre Präfixe enden mit Leerzeichen (`--only "US-4.1 "`).

## 3a. Datenbasis thematisch modularisieren (Anregung des Auftraggebers, 2026-12-11; Teil B von US-4.22)

Anlass: `dataset.mjs` wuchs mit Teil A von 125 auf 191 Zeilen, und B2/B3/B1/A würden ihn weiter füllen; mehrere Stories ändern dieselbe Datei (B3 Befund: ein Schreiber zur Zeit). Zuschnitt:

- Verzeichnis `scripts/smoke/dataset/` mit einem Modul je Thema, jedes exportiert seine Mandanten (`clients`) und Kennungen: `accounts.mjs` (Konten, `userKeys`), `schema.mjs` (Kategorie, Typen, Prüfobjekte, Profil, auch `captureStructure`, `structureWithDraft`), `abschluss.mjs` (Mandant `Abschluss`, `CHECK_IDS`, US-4.17 bis 4.21), `pruefung.mjs` (US-4.8 bis 4.11: `Pruefung Anzeige`, `Beginnen`, `Loeschen`), `erfassung.mjs` (US-4.12 bis 4.16, `CAPTURE_IDS`), später `freigabe.mjs` (US-4.1 bis 4.6) und `e2.mjs` (falls Teil A umgesetzt wird).
- `dataset.mjs` bleibt als dünne Fassade: re-exportiert alles unverändert (Importe in `smoke.mjs`, `seed.mjs`, `verify-dataset.mjs` ändern sich nicht) und setzt `clients` aus den Modulen zusammen (feste Reihenfolge).
- **Sicherheitsregel (fail-open vermeiden):** `datasetHash` in `scripts/smoke/lib/snapshot.mjs` bildet heute den Hash über genau drei Dateien (`dataset.mjs`, `seed.mjs`, `seed-accounts.json`). Der Hash muss das ganze Verzeichnis `dataset/` (alle `*.mjs`, sortiert) einschließen, sonst würde ein veralteter Abzug als gültig akzeptiert. Ein Test belegt: Änderung in einem Modul macht den Abzug ungültig (Gegenprobe).
- Verhalten unverändert: Seed erzeugt dieselben Objekte wie vor der Aufteilung (Abzug vorher/nachher inhaltlich gleich; `verify-dataset.mjs` grün).
- Nutzen: je Story eine Datei, weniger Merge-Konflikte, `verify` und Seed können je Modul gemeldet werden; **kein** Zeitgewinn beim Seed (eine Datenbank, ein Abzug; 131 s bleiben).

## 4. Stories und Reihenfolge


Alle Stories ändern `scripts/smoke/smoke.mjs` und `dataset.mjs`: **strikt nacheinander**, nie parallel (gemeinsame Dateien). Jede Story: Teillauf gegen frische Datenbasis (`db-up.ps1 -Fresh -Name basis`), eine Gegenprobe, ein Commit. Volllauf je Welle (nach US-4.26 und nach US-4.28).

| Story | Inhalt | Netto-Gewinn (Schätzung) |
|---|---|---|
| US-4.22 | Grundlage (siehe 3) und Datenbasis-Objekte für US-4.8/4.11 (`Pruefung Anzeige`); US-4.8 und US-4.11 umgestellt; Abzug neu | ca. 15 s |
| US-4.23 | US-4.9 und US-4.10 (`Pruefung Beginnen`, `Pruefung Loeschen`) | ca. 20 s |
| US-4.24 | US-4.12 bis US-4.14 (Mandant `Erfassung`, je Interaktion eine Prüfung) | ca. 30 s |
| US-4.25 | US-4.15, US-4.16; Hilfen `prepareCheckStory` u. a. entfernen | ca. 25 s |
| US-4.26 | Volllauf Welle 1, Messung, Gegenprobe (AC5-Muster), Protokoll | – |
| US-4.27 | US-4.6, US-4.5, US-4.1 (Freigabe-/Lösch-Objekte `Alles Loeschen`, `Freigabe Erst`, `Freigabe Loeschen`) | ca. 15 s |
| US-4.28 | US-4.3, US-4.2, US-4.4 (`Freigabe Profile`, `Freigabe Aendern`, `Freigabe Fremd`), Volllauf Welle 2, Messung | ca. 28 s |

## 5. Risiken und Gegenmittel

- Reihenfolge-/Zustandsfehler (R5 F4/F5): Volllauf je Welle bleibt Pflicht; Abschnittsende nennt Zustand im Kommentar.
- Datenverbrauch: Objekte werden von Schritten verbraucht; ein zweiter Teillauf braucht frische Basis (15 s).
- Gegenproben der README (US-4.2, 4.4, 4.6) müssen nach dem Umbau weiter rot werden (Schrittnamen bleiben); je Story höchstens zwei Gegenproben.
- Verlust von Interaktionsabdeckung: Die Interaktion "Prüfung beginnen im Browser" bleibt in US-4.9 und US-4.21; Einrichtungsschritte, die nur Datenvorbereitung sind, entfallen bewusst (Variante A der Analyse A: Anlegen-Interaktionen bleiben im Browser).
- Dubletten (B1) werden in diesem Plan nicht gestrichen.

## 6. Abbruchkriterium

Liegt der Volllauf nach Welle 1 nicht mindestens 60 s unter 507 s, hält der Orchestrator an und bewertet Welle 2 neu (Abbruchregel in AGENTS.md).

## 7. Ergebnis Welle 1 (US-4.22 bis US-4.26, 2026-12-11)

Volllauf auf frischem Docker-Stack beim ersten Versuch: 254/254, 390 s statt 507 s (-117 s, -23 %); Altlauf 294 s statt 440 s, Datenabschnitte 84 s statt 58 s. Geschaetzt waren ca. 155 s Gewinn (Summe der Stories), gemessen 117 s: die Datenabschnitte sind durch 19 zusaetzliche Schritte um 26 s gewachsen und ein Teil der Ersparnis liegt im Altlauf-Rest. Abbruchkriterium (mind. 60 s) erfuellt, Welle 2 (US-4.27, 4.28) wird umgesetzt. Ausfuehrungszeit Welle 1: 16:40 bis 19:51 (ca. 3 h 10 min fuer fuenf Stories, davon ca. 30 min Diagnose von Skriptfehlern aus Teil A).

## 8. Ergebnis Welle 2 (US-4.27, US-4.28, 2026-12-11) und Abschluss des Umbaus

Volllauf auf frischem Docker-Stack (zweiter Versuch; der erste stuerzte ohne Meldung ab): **255/255, 366 s** statt 507 s (-141 s, -28 %). Altlauf 180 Schritte/230 s (Baseline 226/440 s), Datenabschnitte 68/123 s (Baseline 29/58 s), Datenbasis 7 s. Gesamtwirkung des Umbaus (Welle 1 und 2): 262 -> 255 Schritte, 507 -> 366 s. Zurueckgestellt bleiben E2 (analyse-a, ca. 110 s Laufzeit, ca. 9 h Aufwand) und E3 (analyse-b1, ca. 83 s, ca. 5 h): Nutzen/Aufwand gering, der verbliebene Altlauf dient als Regression der Anlege-Interaktionen. Erste Ausfuehrung der Story US-4.28 als ein Auftrag war zu gross (drei Abschnitte, kein belastbares Ergebnis) und wurde in drei Auftraege je Abschnitt geschnitten. Zeit Welle 2: 19:59 bis 22:38 (ca. 2 h 40 min fuer zwei Stories).
