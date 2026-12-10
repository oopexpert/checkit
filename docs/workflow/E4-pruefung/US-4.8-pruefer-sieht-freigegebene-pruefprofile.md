# US-4.8: Prüfer sieht die freigegebenen Prüfprofile (Bereich „Prüfungen“, Seite „Neue Prüfung“)

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – ohne Lesezugriff des Prüfers auf die freigegebenen Prüfprofile kann er keine Prüfung beginnen; schafft zugleich den Bereich „Prüfungen“.
- **Abhängigkeiten:** US-4.1, US-4.2 (Versionen); [story-schnitt-teil2.md](story-schnitt-teil2.md) (Rechte, Codes, Annahme 1); F-E4-3, V-E4-10
- **Größe:** klein (Backend und Frontend in einem Auftrag)
- **Parallelisierbar mit:** keine (Konfliktstellen: Navigation, `router.tsx`, `de.json`, Routen, `RouteInventoryTest`)

## Story

Als Prüfer eines Mandanten möchte ich sehen, welche Prüfprofile freigegeben sind und in welcher Version, damit ich weiß, womit ich eine Prüfung beginnen kann.

## Scope

- IN: Navigationspunkt „Prüfungen“ in der Mandantennavigation für Prüfer und Manager; Seite „Prüfungen“ (`/checks`) als Rumpf mit Leerzustand und Aktion „Neue Prüfung“ (die Liste füllt US-4.9); Seite „Neue Prüfung“ (`/checks/new`) mit je einer Karte je freigegebenem Prüfprofil (Name, „Version 3, freigegeben am 10.12.2026“); Lesezugriff der Mitglieder auf die Profilliste (Prüfer: nur freigegebene Profile, nur Name, Versionsnummer, Freigabedatum).
- OUT: Beginnen/Anlegen einer Prüfung (US-4.9); Lesen von Entwurf und Vorschau durch Prüfer (bleibt Manager-only, Annahme 1); Versionsübersicht (V-E4-8).

## Gilt

`S-AUTH` (Recht „Prüfungen durchführen“; Administrator 403 `FORBIDDEN`, fremder Mandant 404 `CLIENT_NOT_FOUND`), `S-FEHLER-SERVER` (Laden), `S-FOKUS-SEITENWECHSEL`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`. Nicht anwendbar: `S-CSRF`, `S-DOPPELKLICK` (nur lesend).

## Eigene Akzeptanzkriterien

- **AC1 – Bereich und Navigation:** Given ein Prüfer oder Manager im Mandantenkontext, When er die Navigation sieht, Then enthält sie „Prüfungen“ (fachliche Bezeichnung, eine Ebene, kein Untermenü); der Administrator sieht den Punkt nicht, und ein Direktaufruf von `/checks` zeigt ihm „Keine Berechtigung“ unter derselben Adresse. Die Seite „Prüfungen“ hat die Hauptüberschrift „Prüfungen“, der Fokus liegt nach dem Wechsel darauf, und darunter wiederholt keine Überschrift oder Beschreibung den Begriff (leer: „Noch keine Prüfungen.“ mit der Aktion „Neue Prüfung“).
- **AC2 – Karten der freigegebenen Profile:** Given zwei freigegebene Prüfprofile „Standard“ (Version 3) und „Küche“ (Version 1) und ein nie freigegebenes „Entwurf neu“, When ein Prüfer „Neue Prüfung“ öffnet, Then zeigt die Seite (Hauptüberschrift „Neue Prüfung“) genau zwei Karten, alphabetisch natürlich sortiert, je mit Name und „Version 3, freigegeben am 10.12.2026“ (Nummer mit Bezugswort, Datum deutsch); „Entwurf neu“ erscheint nicht; die Karten tragen noch keine Schaltfläche zum Beginnen (kommt mit US-4.9).
- **AC3 – Kein Profil freigegeben:** Given der Mandant hat kein freigegebenes Prüfprofil, Then steht statt der Karten „Es ist noch kein Prüfprofil freigegeben. Ein Manager muss ein Prüfprofil erst freigeben.“; für den Manager zusätzlich der Link „Zu den Prüfprofilen“ (Ortswechsel zur Prüfprofil-Liste, Fokus auf deren Hauptüberschrift).
- **AC4 – Prüfer sieht keinen Entwurf:** Given ein Prüfer, When er die Profilliste per Oberfläche oder Schnittstelle liest, Then enthält sie nur Prüfprofile mit Version und nur Name, Versionsnummer und Freigabedatum (nie Entwurfsinhalte, Zuordnungen, Qualitätsmerkmale); der Manager sieht die Liste unverändert wie bisher (alle Profile, „Nicht freigegeben“ eingeschlossen).
- **AC5 – Entwurf und Vorschau bleiben Manager-only:** Given ein Prüfer, When er die Detailseite eines Prüfprofils, die Vorschau der notwendigen Bewertungen oder die Freigabe aufruft, Then antwortet das Backend weiterhin 403 `FORBIDDEN` (Regressionsschutz der Lockerung).
- **AC6 – Zustände und 320 px:** Given Laden, Fehler und 0, 1 und 30 Karten, 320 px Breite und Namen mit 100 Zeichen, Then erscheint „Prüfprofile werden geladen …“ mit reserviertem Platz, bei Fehler eine verständliche Meldung mit „Erneut versuchen“; alle Karten mit allen Angaben bleiben erreichbar (Anordnung wechselt, Inhalt nicht), kein horizontales Scrollen der Seite.

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH | T1, T2, T1 (Frontend) | `CheckProfileServiceTest.listForMembersChecksPermissionBeforeLookup` (Rekorder-Fake); `CheckProfileHttpSliceTest.membersReadReleasedProfilesAndOutsidersAreRefused` (Routenzeile in `RouteInventoryTest`; Administrator 403, Fremder 404); Frontend-Guard `AppFrame.test › zeigt „Prüfungen“ nur Mitgliedern` | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| S-FEHLER-SERVER, S-FOKUS-SEITENWECHSEL, S-SITZUNGSABLAUF | T1 (Frontend), T4 | `NewCheckPage.test › zeigt bei 503 Meldung mit Erneut-versuchen`, `› Fokus auf h1`; Rauchtest „US-4.8 Neue Prüfung öffnen“ | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| S-I18N, S-A11Y | T1 (Frontend) | `i18n.test`; axe in `registry.test.tsx › covers new-check page states` (Karten, leer, Laden, Fehler) | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC1 | T1 (Frontend), T4 | `AppFrame.test › Navigationspunkt Prüfungen`; `ChecksPage.test › Leerzustand`; Rauchtest „US-4.8 Navigation Prüfer/Manager/Administrator“ | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC2, AC3 | T1 (Frontend), T4 | `NewCheckPage.test › Karten sortiert, nur freigegebene`, `› kein Profil freigegeben (Prüfer, Manager mit Link)`; Rauchtest „US-4.8 Karten“ | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC4 | T1, T2 | `CheckProfileServiceTest.inspectorGetsOnlyReleasedProfilesWithoutDraftData`; `CheckProfileHttpSliceTest.inspectorListContainsOnlyReleasedProfileFields` (exakte Schlüssel); Manager-Liste unverändert (bestehender Test) | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC5 | T2 | `CheckProfileHttpSliceTest.inspectorStillRefusedOnDetailPreviewAndRelease` (403) | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |
| AC6 | T1 (Frontend), T4 | `NewCheckPage.test › Laden, Fehler, viele Karten`; Rauchtest „US-4.8 320 px“ | ✔ grün (Rauchtest-Belege am Ende der Welle 1) |

## Annahmen und offene Fragen

- Siehe Schnitt, Annahme 1 (Abweichung beim Lockern der Vorschau); Frage `@architect`: Lockerung der Profilliste als eigene Route für Mitglieder oder dieselbe Route mit rollenabhängigem Umfang.
- Sicherheit: die Lockerung ist die einzige neue Rechteberührung; Rechteprüfung vor Suche, kein zweites Autorisierungssystem.
- Gegenprobe (höchstens eine): Filter „nur freigegeben“ für Prüfer entfernen; `inspectorGetsOnlyReleasedProfilesWithoutDraftData` muss an „nicht freigegebenes Profil taucht nicht auf“ rot werden.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | |
| Zeilen der Story-Datei | |
| Eigene AC | 6 |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | |
