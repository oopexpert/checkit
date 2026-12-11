# US-4.21: Gesamtlauf, Demo-Anleitung und Abnahme E4 Teil 2

> Folgestory zu US-4.4 (Rauchtest und Demo für Teil 1), schlank. Gilt als Skript-/Demo-Story: **nicht klein**, mindestens vier Gesamtläufe (je ca. 2 bis 8 Minuten, keine Wiederaufnahme ab Schritt) einplanen (AGENTS.md, Lehre E2 (4)). Der Volllauf verwendet die am 2026-12-11 beschlossene Datenbasis und läuft in drei Phasen.

- **Status:** Ready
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
| AC1 | T4 | Gesamtlauf `run-isolated.ps1`: `PHASE Altlauf`, `PHASE Datenbasis`, `PHASE Datenabschnitte`, Gesamtergebnis `Ergebnis: n/n` | ✖ offen |
| AC2 | T4 | `US-4.21 Klicks bis zur fertigen Prüfung`: **7 Klicks = 2 beginnen und bis zum ersten Erfassungsbildschirm + 4 Prüfmerkmale + 1 abschließen**; anschließend API-DELETE durch anna (204) | ✔ Teillauf 2/2; Messwert im echten Browser bestätigt |
| AC2 | T4 | `US-4.21 Zusammenfassung und Prüfung abschließen`; `US-4.21 Prüfung als Manager wieder öffnen`; `US-4.21 Prüfung mit Bestätigungsdialog löschen` | ✖ offen |
| AC3, AC4 | – | README-Abschnitt und Zitate gegen `de.json`, Routen gegen `router.tsx`; manuelle Abnahme durch den Auftraggeber | n. p. (manuell) |
| AC5 | T4 | Gegenprobe in Kopie (rot an einer erwarteten Assertion im Gesamtlauf); Datenbasis bleibt bis zum Verwerfen des Stacks bestehen | ✖ offen |
| AC6 | – | Etappenprotokoll, `INDEX.md`, voller T3-Lauf einmal | n. p. (Dokument) |

## Annahmen und offene Fragen

- Der Volllauf ist laut `scripts/smoke/README.md`, Abschnitt „Volllauf in drei Phasen“, bereits auf Altlauf, API-Datenbasis und datenbasierte Abschnitte aufgeteilt. Die Altlauf-Abschnitte US-4.8 bis US-4.16 werden schrittweise umgestellt; US-4.21 wird von Beginn an datenbasiert für Mandant `Abschluss` geschrieben.
- Die Datenbasis enthält den Mandanten `Abschluss`, das freigegebene Profil `Standard`, zwei Prüfobjekte mit je zwei Prüfmerkmalen und die Konten `anna` (Managerin) und `ben` (Prüfer). Der neu begonnene US-4.21-Testlauf erzeugt eine eigene Prüfung; eine Wiederverwendung oder Mutation vorhandener Basisprüfungen ist nicht vorgesehen.
- Der Auftraggeber bestätigt die Punkte aus AC3 einmal je Etappe; fehlende Bestätigung blockiert den Commit nicht (Abnahme ist ein separater Schritt).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | |
