# E4 Teil 2: Story-Schnitt „Prüfungen und Bewertungen erfassen“

Stand: 2026-12-10 (Product Owner). Grundlagen: [entscheidungen.md](entscheidungen.md) (F-E4-1 bis 12, V-E4-10 bis 16, verbindlich), [ux-pruefung.md](ux-pruefung.md) (Entwurf; bei Widerspruch gehen die Entscheidungen vor), [altsystem-pruefung-modell.md](altsystem-pruefung-modell.md), `roadmap.md` („Vorgaben für E4“), Versionierung US-4.1 bis 4.7. Auswertung und Excel sind E5 und nicht Teil dieses Schnitts.

## Übersicht

Größe: **klein** = Backend und Frontend (mit Rauchtest-Abschnitt) in einem Auftrag, Budget 30 Minuten, kein Review. **mittel** = ein Backend-Auftrag, danach ein Frontend-Auftrag (inklusive Rauchtest-Abschnitt), kein Review, kein eigener Rauchtest-Auftrag (Zwischenstufe, in `AGENTS.md` nicht vorgesehen; Annahme). **groß** = Backend (höchstens zwei Aufträge), Frontend, Rauchtest getrennt, Review nach den Regeln „Tore nach Risiko“.

| ID | Titel | Größe | Abhängigkeit | Welle | Ebenen (T3 nur bei Integrationsrisiko) |
|---|---|---|---|---|---|
| [US-4.8](US-4.8-pruefer-sieht-freigegebene-pruefprofile.md) | Prüfer sieht die freigegebenen Prüfprofile (Bereich „Prüfungen“, Seite „Neue Prüfung“) | klein | US-4.1, US-4.2 | 1 | T1, T2, T4 |
| [US-4.9](US-4.9-pruefung-anlegen-liste.md) | Prüfung anlegen und Prüfungsliste (Ersteller, Version, Anlegezeitpunkt, offen) | groß | US-4.8 | 1 | T1, T2, **T3 (1 Klasse)**, T4 |
| [US-4.10](US-4.10-mandant-loeschen-entfernt-pruefungen.md) | Mandant löschen entfernt auch die Prüfungen (Wächter über alle Tabellen mit Mandantenbezug) | klein | US-4.9, US-4.6 | 1 | T1, T2, **T3 (bestehende Klasse)**, T4 |
| [US-4.11](US-4.11-pruefung-uebersicht-struktur.md) | Übersicht der Prüfung: Prüfobjekte und Prüfmerkmale aus der Version | mittel | US-4.9 | 1 | T1, T2, T4 |
| [US-4.12](US-4.12-menge-bewertung-speichern.md) | Menge und Bewertung „x von y“ speichern (Backend: Regeln, Grenzen, Zurücknehmen) | groß | US-4.11, US-4.10 | 2 | T1, T2, **T3 (1 Klasse)** |
| [US-4.13](US-4.13-erfassungsbildschirm.md) | Erfassungsbildschirm je Prüfobjekt und Prüfmerkmal (Menge, Felder, Speichern ohne Speichernknopf) | groß | US-4.12 | 2 | T1, T4 |
| [US-4.14](US-4.14-sammelklick.md) | Sammelklick „Alle n erfüllt, weiter“ und „Übrige m erfüllt, weiter“ | mittel | US-4.13 | 2 | T1, T2, T4 |
| [US-4.15](US-4.15-begruendet-unbewertet-menge-null.md) | „Nicht bewertet“ mit Begründung am Prüfmerkmal; Menge 0 gilt als begründet unbewertet | mittel | US-4.14 | 2 | T1, T2, T4 |
| [US-4.16](US-4.16-fortschritt-sprung.md) | Fortschrittsbalken, „Nächste offene Bewertung“, Fortsetzen an der letzten Position | mittel | US-4.15 | 2 | T1, T2, T4 |
| [US-4.17](US-4.17-pruefung-abschliessen.md) | Prüfung abschließen mit Hinweis; abgeschlossene Prüfung nur lesbar | groß | US-4.16 | 3 | T1, T2, **T3 (1 Methode)**, T4 |
| [US-4.18](US-4.18-pruefung-wieder-oeffnen.md) | Manager öffnet eine abgeschlossene Prüfung wieder | klein | US-4.17 | 3 | T1, T2, T4 |
| [US-4.19](US-4.19-pruefung-loeschen.md) | Prüfung löschen (Prüfer eigene offene, Manager jede) mit Rückfrage und Zahl | mittel | US-4.17 | 3 | T1, T2, **T3 (1 Methode)**, T4 |
| [US-4.20](US-4.20-lokaler-entwurf-wiederholbares-senden.md) | Lokaler Entwurf im Browser (IndexedDB), wiederholbares Senden, Sitzungsablauf ohne Datenverlust | groß | US-4.13 (Backend-Idempotenz: US-4.9, US-4.12) | 4 | T1 (jsdom mit IndexedDB-Fake), T2, T4 |
| [US-4.21](US-4.21-rauchtest-demo-pruefung.md) | Gesamtlauf, Demo-Anleitung und Abnahme E4 Teil 2 | groß | US-4.8 bis 4.20 | 4 | T4 |

## Reihenfolge und Wellen

Ein Volllauf des Rauchtests je Welle (am Ende), dazwischen nur Teilläufe (`--only`); Backend-Stories laufen nacheinander (gemeinsames `target`), Frontend darf parallel zu einem fremden Backend-Auftrag laufen (AGENTS.md).

1. **Welle 1: Prüfung entsteht** – US-4.8 → US-4.9 → US-4.10 → US-4.11. Ergebnis im Browser: Prüfer legt eine Prüfung an, sieht sie in der Liste und öffnet die Übersicht mit allen Prüfobjekten. US-4.10 ist früh gezogen, weil ab US-4.9 sonst „Mandant löschen“ an einer Prüfung scheitern würde; Frontend von US-4.10 darf parallel zum Backend von US-4.11 laufen.
2. **Welle 2: Erfassen** – US-4.12 (Backend, Enabler: Ergebnis per HTTP nachweisbar, im Browser erst mit US-4.13) → US-4.13 → US-4.14 → US-4.15 → US-4.16. Ergebnis im Browser: eine komplette Prüfung wird mit wenigen Klicks erfasst, mit Fortschritt.
3. **Welle 3: Abschluss und Pflege** – US-4.17 → US-4.18 und US-4.19 (Frontend dürfen parallel laufen, Backend nacheinander).
4. **Welle 4: Offline vorbereitet und Abnahme** – US-4.20 → US-4.21 (Gesamtlauf mit Aufräumen, Demo, README).

Review (unabhängig, nur lesend, eine Runde): US-4.9 (erste Eigentumsregel, Migration), US-4.12 (Nebenläufigkeit Menge gegen Bewertung, Migration), US-4.17 (Abschluss gegen gleichzeitiges Schreiben). Alle anderen ohne Review (Musterwiederholung, Diff-Prüfung durch den Orchestrator).

## Gemeinsame Begriffe, Rechte und Fehlercodes (gelten für alle Stories dieses Schnitts)

Code-Namen sind Vorschläge für `@architect`; sobald festgelegt, gilt je Code **exakt derselbe Name** in Backend und Frontend (Lehre US-1.5). Glossar: Prüfung `Check`, Menge `quantity`, erfüllt `value`, Bewertung `Rating`, Standardmenge `defaultQuantity`, Zustände `OPEN`/`COMPLETED`.

- **Rechte (Fachsprache):** *Prüfungen durchführen* = Prüfer oder Manager des Mandanten (der Manager enthält die Rolle Prüfer). *Alle Prüfungen des Mandanten verwalten* = Manager. Der Administrator hat kein Recht auf Prüfungen (403 `FORBIDDEN`, Annahme wie E3). Fremder oder unbekannter Mandant: 404 `CLIENT_NOT_FOUND` (S-AUTH, E2). Rechtefrage entscheidet ausschließlich die Sicherheitsbibliothek; Eigentümerregeln („nur eigene Prüfungen“) sind Fachregeln der Anwendung und stehen nach der Rechteprüfung.
- **Sichtbarkeit (F-E4-3):** Ein Prüfer sieht, öffnet und bearbeitet nur Prüfungen, die er selbst angelegt hat. Eine fremde Prüfung verhält sich für ihn wie nicht vorhanden: 404 `CHECK_NOT_FOUND` (keine Auskunft, ob es sie gibt). Der Manager sieht alle Prüfungen des Mandanten.
- **Fachfehler:** 404 `CHECK_NOT_FOUND`, `CHECK_ITEM_NOT_FOUND` (Prüfobjekt, Prüfmerkmaltyp oder Qualitätsmerkmaltyp nicht in der Version), `PROFILE_NOT_FOUND`; 403 `FORBIDDEN` auch für die Fachregel „Prüfer löscht keine abgeschlossene Prüfung“ (US-4.19, Annahme); 409 `CHECK_COMPLETED` (Änderung an einer abgeschlossenen Prüfung), 409 `CHECK_NOT_COMPLETED` (Wiederöffnen einer offenen Prüfung); 409 `PROFILE_NOT_RELEASED` (Prüfprofil ohne Version ist nicht prüfbar); 422 `NO_REQUIRED_RATINGS` (Version verlangt keine Bewertungen); 422 `VALIDATION_FAILED` mit Feldcodes `VALUE_NOT_A_NUMBER`, `VALUE_NEGATIVE`, `VALUE_ABOVE_QUANTITY` (Parameter: Menge), `QUANTITY_REQUIRED`, `QUANTITY_NEGATIVE`, `QUANTITY_BELOW_VALUES` (Parameter: kleinste zulässige Menge, Qualitätsmerkmaltyp), `TOO_MANY_DECIMALS`, `REASON_REQUIRED`, `REASON_TOO_LONG`. Antworten enthalten nur Fachwerte, keine Datenbank-Ids als anzeigbare Werte.
- **Zahlenform:** Eingabe mit Dezimalkomma (ein Punkt wird nicht akzeptiert: „Mit Komma schreiben, z. B. 1,5“), Schnittstelle mit Punkt; Menge 0 bis 1.000.000, erfüllt 0 bis Menge, höchstens 6 Nachkommastellen (gleiche technische Grenze wie die Standardmenge, US-3.11), Vergleich exakt dezimal.
- **Bewertungszustände je notwendiger Bewertung (Prüfobjekt, Prüfmerkmaltyp, Qualitätsmerkmaltyp):** *bewertet* (x ist erfasst), *begründet unbewertet* (kein x, aber das Prüfmerkmal hat eine Begründung oder die Menge ist 0), sonst *fehlend* (V-E4-14, V-E4-15). Die Menge 0 mit x gleich 0 erzeugt keinen Bewertungseintrag.
- **Struktur der Prüfung:** Die notwendigen Bewertungen einer Prüfung ergeben sich aus der **Version** (eingefrorener Stand von Prüfschema und Prüfprofil), auf der die Prüfung entstanden ist, nie aus dem Entwurf; Änderungen am Entwurf wirken nicht auf laufende Prüfungen. Reihenfolge: Prüfobjekte alphabetisch mit natürlicher Zahlenfolge („WC 2“ vor „WC 10“, ohne Beachtung der Groß-/Kleinschreibung), darin Prüfmerkmaltypen, darin Qualitätsmerkmaltypen ebenso (V-E4-16; Annahme für die inneren Ebenen).
- **Adressen** (unter `/my-clients/:client`): `/checks` (Liste), `/checks/new`, `/checks/:check` (Übersicht, abgeschlossen: Ansicht), `/checks/:check/units/:unit/:itemType` (Erfassungsbildschirm), `/checks/:check/summary` (Abschließen) nach [ux-pruefung.md](ux-pruefung.md). Kein Tab-Satz und kein Select als Ansichtsumschalter; die Bildschirme sind Orte mit eigener Adresse.
- **Rauchtest-Aufbau:** Der Rauchtest legt für Prüfungsabschnitte einmal einen **eigenen Mandanten** mit Zufallssuffix an (Manager, zwei Prüfer, Schema mit mindestens zwei Prüfobjekten, zwei Prüfmerkmalen, drei Qualitätsmerkmalen, ein freigegebenes Prüfprofil) und nennt Position und Folgezustand im Kommentar (Lehre E4 Teil 1). Neue Abschnitte bestehen aus mehreren benannten Schritten (Happy Path, Fehlerpfad, 320 px).

## Annahmen des Product Owners (im Bericht gebündelt; keine Fragen an den Auftraggeber gestellt)

1. **Lockerung der Lesezugriffe (Abweichung vom Hinweis „GET Profile/Vorschau auf forMember lockern“):** Mitglieder lesen die **Profilliste** (Prüfer nur freigegebene Profile, nur Name, Versionsnummer, Freigabedatum). Die **Vorschau** und die Entwurfs-Details bleiben Manager-only, weil der Prüfer die Struktur aus der Version über die Prüfung liest (US-4.11), nicht aus dem Entwurf. `@architect` kann die Lockerung der Vorschau begründet nachziehen.
2. **Fortschritt zählt „erledigt“** (bewertet oder begründet unbewertet), Text „12 von 30 erledigt“ statt „bewertet“ aus dem UX-Entwurf, damit der Balken mit der Abschlusslogik (V-E4-14) übereinstimmt.
3. **Abschlusshinweis** folgt V-E4-14: „n Bewertungen fehlen. m Prüfmerkmale wurden begründet nicht bewertet.“ plus Zeile „k Prüfmerkmale mit Menge 0“ (V-E4-15, Annahme des Orchestrators); das gilt vor dem Wortlaut „Es fehlen 4 Bewertungen“ im UX-Entwurf.
4. Eine Version, die **keine notwendigen Bewertungen** verlangt, lässt keine Prüfung zu (422 `NO_REQUIRED_RATINGS`, Hinweis an der Profilkarte).
5. **Begründung** gilt je Prüfmerkmal (Prüfobjekt und Prüfmerkmaltyp) für alle seine noch leeren Qualitätsmerkmale, Pflichttext, höchstens 500 Zeichen; bereits erfasste x bleiben „bewertet“.
6. Die Liste der Prüfungen hat **keine Seitenaufteilung** (bis ca. 500 Einträge unkritisch); Backlog, falls Bedarf entsteht. Ersteller wird als Anmeldename angezeigt (wie `released_by`).
7. **Rauchtest-Fixture** über API-Hilfsfunktionen im Skript statt über Oberflächenschritte (Dauer).
8. Zeitzone: Anzeige in der Zeitzone des Geräts (F-E4-1); gespeichert wird ein genauer Moment.
9. **Standardkriterien-Kandidaten** (je mit Beleg in der ersten Story, danach Kennung beantragen, sobald zwei Stories sie nutzen): `S-PRUEFER-EIGENTUM` (fremde Prüfung = nicht vorhanden; erster Beleg US-4.9) und `S-PRUEFUNG-ABGESCHLOSSEN` (Änderung an abgeschlossener Prüfung 409 `CHECK_COMPLETED`; erster Beleg US-4.12). Bis dahin verweisen Folgestories auf die AC der Ursprungsstory.
10. Keine Erfolgsmeldungen für Ergebnisse, die die Folgeansicht zeigt (Anlegen, Abschließen, Wiederöffnen); Ausnahme Löschen (Zeile „Prüfung vom … gelöscht“, wie UX-Entwurf Abschnitt 5, weil die Folgeansicht das Ergebnis nicht zeigt).
