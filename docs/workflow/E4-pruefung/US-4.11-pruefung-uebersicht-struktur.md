# US-4.11: Übersicht der Prüfung: Prüfobjekte und Prüfmerkmale aus der Version

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – die Übersicht zeigt, was zu prüfen ist, und ist der Einstieg in jeden Erfassungsbildschirm (F-E4-11, V-E4-16).
- **Abhängigkeiten:** US-4.9; [story-schnitt-teil2.md](story-schnitt-teil2.md) (Struktur der Prüfung, Reihenfolge); [ux-pruefung.md](ux-pruefung.md) Abschnitte 1 und 3
- **Größe:** mittel (Backend: Struktur aus der Version lesen; Frontend: Übersicht mit Suche und Sprungliste)
- **Parallelisierbar mit:** US-4.10 (nur Frontend dieser Story gegen Backend von US-4.10)

## Story

Als Prüfer möchte ich in der Übersicht meiner Prüfung alle Prüfobjekte mit ihren Prüfmerkmalen in sinnvoller Reihenfolge sehen und gezielt eines auswählen, damit ich den Rundgang planen und ein bestimmtes Prüfobjekt schnell finden kann.

## Scope

- IN: Lesen der Struktur einer Prüfung aus ihrer **Version** (Prüfobjekte, die mindestens eine notwendige Bewertung haben, darin Prüfmerkmaltypen mit Einheit, Standardmenge und den notwendigen Qualitätsmerkmaltypen); Übersicht `/checks/:check` mit Kopf (Profil, Version, Datum, Ersteller, Zustand), Suchfeld für Prüfobjekte, Prüfobjekte mit Kategorie als Nebeninfo und je Prüfmerkmal ein Link zur Adresse des Erfassungsbildschirms (bis US-4.13 liegt dort ein Rumpf, siehe Annahmen); Zahl der notwendigen Bewertungen je Prüfobjekt.
- OUT: Erfassen (US-4.12/4.13); Fortschritt in Zahlen und Balken (US-4.16); Abschließen, Wiederöffnen, Löschen (US-4.17 bis 4.19).

## Gilt

`S-AUTH` (Recht „Prüfungen durchführen“ plus Eigentum nach US-4.9 AC9), `S-FEHLER-SERVER` (Laden), `S-FOKUS-SEITENWECHSEL`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`CHECK_NOT_FOUND`). Nicht anwendbar: `S-CSRF`, `S-DOPPELKLICK` (nur lesend).

## Eigene Akzeptanzkriterien

- **AC1 – Struktur aus der Version:** Given eine Prüfung auf Version 3, in der „WC 1“ (Sanitär) das Prüfmerkmal „Mülleimer (Stück)“ mit den notwendigen Qualitätsmerkmalen „bestückt“, „geleert“ und „Flur EG“ (Flur) das Prüfmerkmal „Boden (m²)“ hat, When die Übersicht geöffnet wird, Then erscheinen diese Prüfobjekte und Prüfmerkmale mit den Qualitätsmerkmalen; Given der Entwurf wurde danach geändert (neues Prüfobjekt, anderer Haken), Then erscheint davon nichts in dieser Prüfung.
- **AC2 – Reihenfolge:** Given Prüfobjekte „WC 10“, „WC 2“, „Flur EG“, „küche“, Then stehen sie „Flur EG“, „küche“, „WC 2“, „WC 10“ (alphabetisch, natürliche Zahlenfolge, ohne Beachtung der Groß-/Kleinschreibung); darin Prüfmerkmale und Qualitätsmerkmale gleich sortiert; Prüfobjekte ohne notwendige Bewertung erscheinen nicht.
- **AC3 – Übersicht lesbar:** Given die Übersicht, Then hat sie genau eine Hauptüberschrift (Prüfprofil und Datum, z. B. „Standard, 10.12.2026“; der Zustand „Offen“ und „Version 3“ stehen im Kopf als Text mit Bezugswort, nicht als Wiederholung der Überschrift), Prüfobjekte als Überschriften der nächsten Ebene mit Kategorie als Nebeninfo und der Zahl „3 Bewertungen“, je Prüfmerkmal einen Link „Mülleimer“ (Name eindeutig, auch mit gleichnamigem Prüfmerkmal in anderem Prüfobjekt durch den umgebenden Prüfobjektnamen im zugänglichen Namen); keine Technik-IDs.
- **AC4 – Suche:** Given 40 Prüfobjekte, When der Prüfer „wc“ oder „sani“ in das Suchfeld (Beschriftung „Prüfobjekt suchen“) tippt, Then bleiben Prüfobjekte, deren Name oder Kategorie einen der durch Leerzeichen getrennten Suchteile enthält (Teiltreffer, ohne Groß-/Kleinschreibung, wie Altsystem); der Zähler nennt „5 von 40 Prüfobjekten“; ohne Treffer: „Kein Prüfobjekt entspricht der Suche.“ mit „Suche zurücksetzen“; die Liste springt beim Tippen nicht (Layoutstabilität: Platz der Trefferzahl reserviert); die Suche verändert keine Daten.
- **AC5 – Leere und große Struktur:** Given eine Version mit 200 Prüfobjekten und 600 notwendigen Bewertungen, Namen mit 100 Zeichen und 320 px Breite, Then erscheinen alle ohne stille Kürzung, Namen brechen um, kein horizontales Scrollen der Seite; Laden mit reserviertem Platz, Fehler mit „Erneut versuchen“.
- **AC6 – Rechte und Eigentum:** Given Prüfer Ben ruft die Prüfung von Anna auf, Then 404 `CHECK_NOT_FOUND` wie US-4.9 AC9; der Manager sieht jede Prüfung des Mandanten; ein Administrator 403.
- **AC7 – Antwortform:** Given die Strukturantwort, Then enthält sie Prüfobjekt, Kategorie, Prüfmerkmaltyp, Einheit, Standardmenge (oder leer), Qualitätsmerkmaltypen in Reihenfolge; Felder für Menge und Werte sind bereits vorgesehen und leer (US-4.12 füllt sie); keine Ids als anzeigbare Werte; Dezimalwerte als Zahl mit Punkt.

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T1, T2, T1 (Frontend) | `CheckStructureServiceTest.checksPermissionAndOwnershipBeforeLookup`; `CheckHttpSliceTest.structureRoutesRequireMembership` (Routenzeile); `CheckOverviewPage.test › Prüfer sieht fremde Prüfung nicht` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-FEHLER-SERVER, S-FOKUS-SEITENWECHSEL, S-NICHT-MEHR-VORHANDEN, S-SITZUNGSABLAUF | T1 (Frontend), T4 | `CheckOverviewPage.test › Fehler, Fokus auf h1, 404`; Rauchtest „US-4.11 Übersicht öffnen“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers check overview states`; Rauchtest „US-4.11 320 px“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC1 | T1, T2 | `RequiredRatingsOfReleaseTest.usesReleaseNotDraft` (Berechnung auf Versions-Inhalt, Entwurf danach geändert); `CheckHttpSliceTest.structureComesFromRelease` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC2 | T1 | `NaturalOrderTest.sortsWc2BeforeWc10IgnoringCase`; `CheckStructureServiceTest.sortsAllThreeLevels` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC3, AC5 | T1 (Frontend), T4 | `CheckOverviewPage.test › Überschriften, Nebeninfo, Zähler mit Bezugswort, zugängliche Linknamen, 200 Prüfobjekte`; Rauchtest „US-4.11 Übersicht“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC4 | T1 (Frontend), T4 | `CheckOverviewPage.test › Suche mit Teilbegriffen, ohne Treffer, Zähler`; Rauchtest „US-4.11 Suche“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC6 | T2 | `CheckHttpSliceTest.foreignCheckIsNotFoundForInspector` (um Strukturroute erweitert) | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC7 | T2, T1 (Frontend) | `CheckHttpSliceTest.structureContainsOnlyBusinessValues`; `checks.test.ts › Struktur: exakte Form` | ✔ grün (Rauchtest-Belege am Ende der Welle) |

## Annahmen und offene Fragen

- Die Links der Prüfmerkmale führen auf die Adresse des Erfassungsbildschirms; bis US-4.13 liefert, ist die Seite dort ein Rumpf mit Hauptüberschrift „Prüfobjekt: Prüfmerkmal“ (Annahme, damit die Welle 1 ohne tote Links auskommt).
- Annahme: Eine Prüfung, deren Version nachträglich nicht mehr berechenbar wäre, gibt es nicht (Versionen sind unveränderlich und werden nur mit dem Mandanten gelöscht).
- `@architect`: Berechnung der notwendigen Bewertungen auf dem Inhalt der Version als reine Funktion (Wiederverwendung der Vorschau-Logik, US-3.7); kein T3.
- Gegenprobe: keine (nur lesend).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | 2026-12-10 16:20 bis 2026-12-10 17:10 (Zeitstempel, ohne Abzug von Unterbrechungen) |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 0 berichtet |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | Suite 450, IT 3+5, Startup 4/4 einmal, Frontend 697; Server-Laeufe weit ueber Vorgabe 2 (14 gezielte Aufrufe inkl. Gegenproben und Diagnose + 3 Suiten): Abweichung; Gegenproben 2 (Mandanten-/Versionsfilter der neuen Quelle, Eigentumsfilter), beide rot an erwarteter Assertion |
