# US-4.21: Gesamtlauf, Demo-Anleitung und Abnahme E4 Teil 2

> Folgestory zu US-4.4 (Rauchtest und Demo für Teil 1), schlank. Gilt als Skript-/Demo-Story: **nicht klein**, mindestens vier Gesamtläufe (je ca. 2 bis 8 Minuten, keine Wiederaufnahme ab Schritt) einplanen (AGENTS.md, Lehre E2 (4)). Der Volllauf verwendet die am 2026-12-11 beschlossene Datenbasis und läuft in drei Phasen.

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – jede Etappe liefert ein ausprobierbares Ergebnis mit Demo-Anleitung; der Auftraggeber soll Prüfungen selbst erfassen können.
- **Abhängigkeiten:** US-4.8 bis US-4.20 (bestehende Abschnitte); Datenbasis `basis` mit Mandant `Abschluss`, Managerin `anna`, Prüfer `ben` und Profil `Standard`
- **Größe:** groß (Skript, README, Gesamtläufe; kein Backend- oder Frontend-Code außer Korrekturen aus echten Mängeln)
- **Parallelisierbar mit:** keine

## Story

Als Auftraggeber möchte ich eine Demo-Anleitung und einen grünen Gesamtlauf des Browser-Rauchtests für Prüfungen und Bewertungen, damit ich das Ergebnis der Etappe selbst nachvollziehen und dem Stand vertrauen kann.

## Scope

- IN: Volllauf auf frischem Stack mit drei Phasen: Altlauf, Datenbasis und datenbasierte Abschnitte US-4.17 bis US-4.21; bestehende Abschnitte US-4.8 bis US-4.16 verbleiben vorerst im Altlauf (stufenweise Umstellung, Backlog); datenbasierter Abschnitt US-4.21 und Messwert „Klicks bis zur fertigen Prüfung“; README-Demo für den Auftraggeber und Abnahmeliste der nicht automatisierbaren Punkte; Etappenprotokoll und `INDEX.md` fortschreiben.
- OUT: Auswertung und Excel (E5); neue Fachfunktionen.

## Gilt

`S-A11Y` (nicht automatisierbare Punkte einmal je Etappe, siehe AC3), `S-I18N` (README-Zitate gleichen die Sprachdatei ab, wie US-4.7 AC5).

## Eigene Akzeptanzkriterien

- **AC1 – Gesamtlauf grün auf frischem Stack in drei Phasen:** Given der frische Stack des isolierten Volllaufs, When `run-isolated.ps1` ohne `--only` läuft, Then weist die Ausgabe die Phasen `PHASE Altlauf: <n>/<m> OK`, `PHASE Datenbasis: <n>/<m> OK` und `PHASE Datenabschnitte: <n>/<m> OK` sowie danach `Ergebnis: n/n Schritte OK` über alle Phasen aus. Phase 1 enthält vorerst alle bisherigen Abschnitte E1 bis US-4.16 einschließlich US-4.8 bis US-4.16; Phase 2 richtet die feste Datenbasis über die API ein; Phase 3 führt die datenbasierten Abschnitte US-4.17 bis US-4.21 aus. Die Abschnitte US-4.8 bis US-4.16 werden in dieser Story nicht umgestellt; ihre stufenweise Überführung bleibt im Backlog. Der Orchestrator liest das Ergebnis mit `scripts\test-result.ps1` aus der Ausgabedatei; `HINWEIS`-Zeilen stehen im Bericht.
- **AC2 – Klickzahl als Beleg aus der Datenbasis:** Given der Mandant `Abschluss` aus der frischen Datenbasis, When `ben` als Prüfer über **„Prüfungen“** eine neue Prüfung mit dem freigegebenen Profil `Standard` beginnt, vier Prüfmerkmale (zwei Prüfobjekte mit je zwei Prüfmerkmalen) per echten Mausklicks bewertet und die Prüfung abschließt, Then zählt der datenbasierte Abschnitt `US-4.21` die Klicks nach der Formel **Klicks zum Beginnen + 1 je Prüfmerkmal + 1 zum Abschließen** (also `Klicks zum Beginnen + 4 + 1`) und weist den Messwert im Bericht aus. Eine Abweichung von der beobachteten Klickzahl ist ein Befund; die Erwartung wird nicht nachträglich angepasst. Der Abschnitt verändert keine anderen Objekte der Datenbasis.
- **AC3 – Abnahme der nicht automatisierbaren Punkte:** Given die Demo, Then nennt die README die vom Auftraggeber manuell zu bestätigenden Punkte: Zahlenblock mit Dezimalkomma auf echten Geräten (Android, iOS), Tastaturverdeckung des Eingabefelds, Screenreader-Ansagen von Fokus, Fortschritt und Statuszeile, 200-%-Zoom, Kontrast am Bildschirm, Verhalten bei echtem Netzausfall im Gelände.
- **AC4 – Demo-Anleitung:** Given den README-Abschnitt „Demo: Prüfung durchführen (Etappe E4, Teil 2)“, Then führt er in höchstens 15 nummerierten Schritten durch Freigabe-Verweis auf Teil 1, Prüfungsbeginn als Prüfer, Sammelklick, abweichende Menge, begründetes „Nicht bewertet“, Menge 0, Fortschritt und „Nächste offene Bewertung“, Zusammenfassung und Abschluss mit Hinweis, Wiederöffnung und Löschung durch den Manager, Offline-Schaltung in den Entwicklerwerkzeugen, Sitzungsablauf per Abmeldung in einem zweiten Tab und erneute Anmeldung. Die UI-Zitate stimmen wörtlich mit `frontend/src/i18n/locales/de.json` überein; Klickwege stimmen mit Router und Seiten überein. Der README-Unterabschnitt „Von Hand abzunehmen (nicht automatisierbar)“ nennt die manuell zu prüfenden Geräte-, Tastatur-, Screenreader-, Zoom-, Kontrast- und Netzausfallpunkte sowie Hinweise auf `scripts/dev` und `scripts/smoke/README.md`.
- **AC5 – Gegenprobe und Aufräumen:** Given der Gesamtlauf, Then wird mindestens ein Schritt des Gesamtlaufs mit einem absichtlich eingebauten Fehler in einer Kopie an der erwarteten Assertion rot (`scripts/smoke/README.md`, Gegenprobe); nicht alle Schritte werden einzeln gegengeprüft. Nach dem Lauf bleibt kein temporärer Rauchtest-Stack zurück. Die Datenbasis des Laufs bleibt absichtlich im Stack erhalten, bis dieser verworfen wird; die Kaskade aus US-4.10, US-4.12 und US-4.15 löscht weiterhin die im Altlauf erzeugten Prüfungen.
- **AC6 – Protokoll:** Etappenprotokoll nennt je Welle Zeit, Aufträge, Volllauf (Zahl, Ergebnis), Review-Befunde, im Browser gefundene Mängel und die Messung „Sandbox fängt Fehler vor dem Browser?“; `INDEX.md` führt alle Stories mit Status; am Etappenende laufen einmal die Startup-Tests und der volle Docker-Lauf (T3), danach Prüfung der `AGENTS.md` und Retrospektive (AGENTS.md, „Abschluss groesserer Aufgaben“).

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T4 | Gesamtlauf `run-isolated.ps1`: `PHASE Altlauf`, `PHASE Datenbasis`, `PHASE Datenabschnitte`, Gesamtergebnis `Ergebnis: n/n` | ✔ Lauf 4 (`volllauf-e4t2-4.txt`): `PHASE Vortest: 6/6`, `PHASE Altlauf: 226/226`, `PHASE Datenbasis: 1/1`, `PHASE Datenabschnitte: 29/29`, `Ergebnis: 262/262 Schritte OK; Laufzeit 507523 ms` (Läufe 1 bis 3 rot, Ursachen siehe Abschnitt „Befunde des Gesamtlaufs“) |
| AC2 | T4 | `US-4.21 Klicks bis zur fertigen Prüfung`: **7 Klicks = 2 beginnen und bis zum ersten Erfassungsbildschirm + 4 Prüfmerkmale + 1 abschließen**; anschließend API-DELETE durch anna (204) | ✔ im Gesamtlauf 4 und im Teillauf; Messwert im echten Browser bestätigt |
| AC2 | T4 | `US-4.21 Zusammenfassung und Prüfung abschließen`; `US-4.21 Prüfung als Manager wieder öffnen`; `US-4.21 Prüfung mit Bestätigungsdialog löschen` | ✔ mit Abweichung: Der Abschnitt US-4.21 besteht aus zwei Schritten (`Klicks bis zur fertigen Prüfung`, `Prüfung entfernen (Aufräumen)`). Der Abschluss über die Zusammenfassung gehört zum Klickschritt (API bestätigt `COMPLETED`, `missing 0`), die Prüfung wird danach als anna per API gelöscht (204). Wiederöffnen und Löschen mit Dialog sind im Browser in den Abschnitten US-4.18 und US-4.19 belegt (Gesamtlauf 4: Datenabschnitte 29/29), nicht doppelt in US-4.21 |
| AC3, AC4 | – | README-Abschnitt und Zitate gegen `de.json`, Routen gegen `router.tsx`; manuelle Abnahme durch den Auftraggeber | ✔ Zitate vom Orchestrator maschinell gegen `de.json` abgeglichen (33 Zitate; die 10 nicht wörtlich gefundenen sind Platzhalter-/Pluralvarianten wie „Mit {{profile}} beginnen“ oder Browser-Begriffe „Netzwerk“/„Offline“); manuelle Abnahme durch den Auftraggeber steht aus |
| AC5 | T4 | Gegenprobe in Kopie (rot an einer erwarteten Assertion im Gesamtlauf); Datenbasis bleibt bis zum Verwerfen des Stacks bestehen | ✔ Kopie mit verfälschtem Wortlaut „Geraet“ im Schritt `US-4.20 Neuladen`: rot an genau dieser Erwartung („Zeitlimit: Wiederhergestellter Wert 2 mit Gerätehinweis …“), Original unverändert (Wortlaut per Textsuche geprüft), Kopie gelöscht; Stack `checkitsmoke` mit `down -v` verworfen |
| AC6 | – | Etappenprotokoll, `INDEX.md`, voller T3-Lauf einmal | siehe Etappenprotokoll (Abschnitt „Abschluss Welle 3“) |

## Annahmen und offene Fragen

- Der Volllauf ist laut `scripts/smoke/README.md`, Abschnitt „Volllauf in drei Phasen“, bereits auf Altlauf, API-Datenbasis und datenbasierte Abschnitte aufgeteilt. Die Altlauf-Abschnitte US-4.8 bis US-4.16 werden schrittweise umgestellt; US-4.21 wird von Beginn an datenbasiert für Mandant `Abschluss` geschrieben.
- Die Datenbasis enthält den Mandanten `Abschluss`, das freigegebene Profil `Standard`, zwei Prüfobjekte mit je zwei Prüfmerkmalen und die Konten `anna` (Managerin) und `ben` (Prüfer). Der neu begonnene US-4.21-Testlauf erzeugt eine eigene Prüfung; eine Wiederverwendung oder Mutation vorhandener Basisprüfungen ist nicht vorgesehen.
- Der Auftraggeber bestätigt die Punkte aus AC3 einmal je Etappe; fehlende Bestätigung blockiert den Commit nicht (Abnahme ist ein separater Schritt).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |
| In Arbeit | 2026-12-11 | Teilstand (Klick-Abschnitt, Demo-Anleitung) bis 13:18, Commit `d35f302`; Abschluss ab 13:19 in dieser Sitzung (Gesamtläufe, Diagnose, Korrekturen) |
| Done | 2026-12-11 14:2x | Gesamtlauf 262/262, Gegenprobe rot an erwarteter Erwartung, Frontend-Fix mit Gegenprobe, Backend-Abschlusslauf siehe Etappenprotokoll |

## Befunde des Gesamtlaufs (vier Läufe bis Grün)

| Lauf | Ergebnis | Ursache (am Code und im Browser belegt) | Einordnung |
|---|---|---|---|
| 1 | abgebrochen nach ca. 6 min | `runProfileReleaseStep()` (Funktion ab Zeile 6235) enthielt wegen einer falsch gesetzten schließenden Klammer den Phase-2-Code. Das Einspielen des Abzugs lief deshalb direkt nach US-4.1 und ersetzte die Datenbank samt Sitzungen; US-4.2 bis US-4.8 verloren die Anmeldung | Skriptfehler aus Commit `86fb8c4` |
| 2 | 258/262 | US-4.14, 4.15, 4.16 erwarteten am letzten Prüfmerkmal die Schaltfläche „Alle 3 erfüllt, weiter“; seit US-4.17 steht dort der Link „Weiter zur Zusammenfassung“. US-4.20 „Neuladen“ erwartete den Gerätehinweis, der im Produktions-Build nur wenige Millisekunden im DOM steht | zwei Skriptfehler (gewollte Verhaltensänderung bzw. Zeitabhängigkeit), Produkt ok |
| 3 | 261/262 | `US-4.20 Prüfung während Offline-Eingabe abgeschlossen` rot; Wiederholung des 4.20-Abschnitts im Docker-Stack: 3 von 6 Läufen rot, jedes Mal ein anderer Schritt, in zwei Fällen kein PUT nach „Netz zurück“ | echter Produktfehler (siehe unten) und Rest des Neuladen-Zeitproblems |
| 4 | 262/262 | nach Fix und Skriptkorrekturen; 4.20-Abschnitt danach 6 von 6 grün | Abnahme |

**Echter Mangel im Browser gefunden (1):** `useCheckAutosave.enqueueSend` gab bei laufendem Durchlauf nur dessen Promise zurück. Traf das `online`-Ereignis (oder der Sitzungswechsel, „Jetzt senden“) auf einen Durchlauf, der danach mit Netzfehler endete, wurde die Wiederholung verschluckt und die lokalen Eingaben blieben liegen. Behoben: Folgedurchlauf nur nach Netzfehler (nicht nach 409/404/401, sonst würde der Status `completed`/`gone`/`sessionExpired` überschrieben). Regressionstest `localDraft.test.tsx` (rot auf altem Code: `pendingCount: expected 1 to be +0`; Gegenprobe rot an derselben Zeile; Frontend 778/778).

**Skriptänderungen (`scripts/smoke/smoke.mjs`):** Phase-2-Klammer korrigiert; US-4.14/4.15/4.16 auf den Link „Weiter zur Zusammenfassung“ am letzten Prüfmerkmal umgestellt (Zusammenfassung statt Übersicht); US-4.20 „Neuladen“ verzögert das Mengen-PUT im Browser um 2 s, damit der Hinweis deterministisch sichtbar ist.

**Offene Beobachtung (Backlog):** Am letzten Prüfmerkmal hat die Hauptaktion („Weiter zur Zusammenfassung“) keine Beschriftung mit Zahl wie „Alle 3 erfüllt“, führt aber primaryAction (Sammelspeichern) aus. Ob das gewollt ist, ist eine Produktfrage an den Auftraggeber (US-4.17).

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | Abschluss ab 13:19 (vorher Teilstand, Commit `d35f302`); Commit siehe `git log`; davon vier Gesamtläufe zu je ca. 8,5 min und ca. 17 Diagnoseläufe |
| Zeilen der Story-Datei | ca. 90 |
| Eigene AC | 6 |
| Standardkriterien (Kennungen unter „Gilt“) | 2 |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | 1 Auftrag (Frontend-Entwickler: Fix der verschluckten Wiederholung mit Test und Gegenprobe); alles andere durch den Orchestrator |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | 1 echter (verschluckte `online`-Wiederholung, sporadisch: 3 von 6 Läufen); 3 Skriptfehler (Phase-2-Klammer, 4.14 bis 4.16 nach US-4.17, Gerätehinweis nach Neuladen) |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 0 (der Komponententest zur verschluckten Wiederholung entstand erst nach dem Browserbefund) |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | Volllauf 1 13:19 bis ca. 13:26 (mit Image-Build, abgebrochen), 2 13:26 bis ca. 13:35, 3 13:45 bis ca. 13:54, 4 14:09 bis 14:18; Diagnose und Korrektur Skript dazwischen; Frontend-Fix (ein Auftrag) ca. 15 min |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | 4 Volllaufversuche (1 abgebrochen, 258/262, 261/262, 262/262); 17 Teilläufe des 4.20-Abschnitts im Docker-Stack (Beleg: `docker-420*.txt`, `docker-loop-1..6.txt`, `docker-loopB-1..6.txt`); davon 1 Gegenprobe (Kopie, rot) |
