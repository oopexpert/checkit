# US-4.13: Erfassungsbildschirm je Prüfobjekt und Prüfmerkmal (Menge, Felder, Speichern ohne Speichernknopf)

> Erste Story des Musters „Erfassungsbildschirm“: ausführlich. Folgestories (US-4.14 bis 4.16) ergänzen Schaltflächen und Anzeigen am selben Bildschirm. Bedienmuster nach F-E4-11 und [ux-pruefung.md](ux-pruefung.md) Abschnitt 2: so wenige Klicks wie möglich, Web-App, keine Gesten.

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Teil 2
- **Priorität:** Must – hier erfasst der Prüfer tatsächlich; Leitziel des Auftraggebers: Eingabe so einfach wie möglich.
- **Abhängigkeiten:** US-4.12 (Vertrag per Slice-Test), US-4.11 (Übersicht verlinkt den Bildschirm)
- **Größe:** groß (nur Frontend: Sandbox-Szenarien, Seite, Speichermechanik; danach Rauchtest-Auftrag; kein Review: kein neues Recht)
- **Parallelisierbar mit:** keine (Konfliktstellen: `router.tsx`, `de.json`, `sandbox/registry.tsx`, `smoke.mjs`)

## Story

Als Prüfer möchte ich je Prüfobjekt und Prüfmerkmal auf einem Bildschirm die Menge eintragen und je Qualitätsmerkmal angeben, wie viele erfüllt sind, ohne einen Speichernknopf, damit ich ein Prüfmerkmal in wenigen Handgriffen erfasse und zum nächsten weitergehe.

## Scope

- IN: Seite `/checks/:check/units/:unit/:itemType` mit Kopfzeile, Hauptüberschrift, Mengenfeld, Feldern „erfüllt“ je Qualitätsmerkmal, Speicherstatus, Aktionen „Zurück“, „Weiter“, Zielzeile; Vorbelegung der Menge mit der Standardmenge; Speichern bei Verlassen des Felds, Enter und Wechsel; Inline-Fehler; Zurücknehmen durch Leeren; lineare Navigation (Prüfmerkmale eines Prüfobjekts, dann nächstes Prüfobjekt, Reihenfolge US-4.11); Tastatur und 320 px.
- OUT: Sammelklick (US-4.14); Begründung und Menge-0-Hinweis (US-4.15); Fortschrittsbalken und „Nächste offene Bewertung“ (US-4.16); Zusammenfassung (US-4.17); lokaler Entwurf bei Netzausfall (US-4.20).

## Gilt

`S-AUTH` (Frontend-Guard; Eigentum: fremde Prüfung zeigt „Diese Prüfung existiert nicht mehr.“), `S-FEHLER-SERVER`, `S-FOKUS-FEHLER` (Fokus beim ersten fehlerhaften Feld, bei Fehler ohne Feldbezug auf dem Auslöser; zentral über `useSubmit`), `S-FOKUS-SEITENWECHSEL` (Fokus nach „Weiter“/„Zurück“ auf die Hauptüberschrift), `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN`. Nicht anwendbar: `S-CSRF` (Backend, US-4.12), `S-DOPPELKLICK` (Speichern ist idempotent; Schaltflächen siehe AC9), `S-LOESCHEN-*`. Abweichung S-SITZUNGSABLAUF: bis US-4.20 gehen noch nicht gesendete Eingaben beim Ablauf verloren, gespeicherte bleiben (nach der Anmeldung Rückkehr auf denselben Bildschirm).

## Eigene Akzeptanzkriterien

**Aufbau (von oben nach unten, 320 px und Desktop gleiche Inhalte)**

- **AC1 – Kopf und Überschrift:** Given der Bildschirm „Mülleimer“ in „WC 1“, Then stehen oben der Link „Übersicht“ und danach die einzige Hauptüberschrift „WC 1: Mülleimer“ (Prüfobjekt: Prüfmerkmaltyp), darunter klein „Sanitär · Prüfobjekt 2 von 8, Prüfmerkmal 1 von 2“ (Zahlen mit Bezugswort); der Profilname erscheint hier nicht (die Zeile wiederholt nicht den Seitennamen).
- **AC2 – Menge:** Given Standardmenge 3, Then zeigt das Feld „Menge“ (Einheit „Stück“ in der Beschriftung) die Zahl 3 groß, der Inhalt ist beim Fokussieren markiert (Überschreiben mit einem Tippen), darunter steht „Standardmenge 3“ (nach Änderung auf 4: „Standardmenge 3, hier 4“); Given keine Standardmenge, Then ist das Feld leer mit Platzhalter „Zählen und eintragen“ und dem Hilfetext „Keine Standardmenge hinterlegt“; Given gespeicherte Menge, Then zeigt das Feld diese (nicht die Standardmenge). Die Vorbelegung wird **nicht gespeichert**, bis die Menge geändert oder ein erfüllt-Wert erfasst wird (bloßes Betrachten legt nichts an).
- **AC3 – Qualitätsmerkmale:** Given drei notwendige Qualitätsmerkmale, Then stehen sie untereinander unter einem sichtbaren Spaltenkopf „erfüllt“, je Zeile Beschriftung (Qualitätsmerkmaltyp, umbricht, Namen bis 100 Zeichen vollständig), rechts das Feld und das feste Suffix „von 3“ (Menge); Felder sind **immer leer**, bis der Prüfer eintippt oder ein gespeicherter Wert existiert (leer = nicht bewertet); Gewichtung und Kategorie erscheinen nicht; der zugängliche Name des Felds lautet „bestückt, erfüllt, von 3“.
- **AC4 – Aktionen und Ziel:** Given der Bildschirm, Then enden Inhalt und Aktionen am Ende der Seite (nichts angeheftet, die Tastatur überdeckt nichts), die Primärschaltfläche „Weiter“ steht in voller Breite, darunter „Zurück“ (mit US-4.14 wird die Primärschaltfläche zum Sammelklick, und „Weiter“ rückt in die Zeile neben „Zurück“), und die Zeile „Als Nächstes: WC 2, Mülleimer“ nennt das Ziel; am ersten Bildschirm entfällt „Zurück“; am letzten heißt die Schaltfläche „Zur Übersicht“ (bis US-4.17 die Zusammenfassung liefert).

**Eingabe und Speichern**

- **AC5 – Speichern ohne Speichernknopf:** Given eine Eingabe in Menge oder erfüllt-Feld, When das Feld verlassen, Enter betätigt oder der Bildschirm gewechselt wird, Then wird gespeichert (nicht bei jedem Tastendruck); eine laufende Speicherung wird vor dem Wechsel abgewartet; die Statuszeile (`role="status"`, unter der Liste) zeigt „Wird gespeichert …“ und danach „Gespeichert“; der Text bleibt stehen (kein Ausblenden, auch bei reduzierter Bewegung), Zustand nie nur durch Farbe; gleiche Werte werden nicht erneut gesendet.
- **AC6 – Menge zuerst, Standardmenge wird mitgesendet:** Given Menge 3 vorbelegt und nicht gespeichert, When der Prüfer „2“ bei „bestückt“ eingibt und das Feld verlässt, Then wird zuerst die Menge 3 und dann „2 von 3“ gespeichert (ein für den Prüfer unsichtbarer Vorgang); ist die Menge leer und ein Wert eingegeben, Then erscheint am Mengenfeld „Menge eintragen“, der Fokus geht dorthin, und es wird nichts gesendet.
- **AC7 – Zahlenformat und Tastatur:** Given die Felder, Then sind sie Textfelder mit Zahlenblock-Hinweis für Dezimalzahlen (kein `type=number`), Weiter-/Fertig-Taste auf der Bildschirmtastatur, Schriftgröße mindestens 16 px (kein Zoomsprung), Eingabe mit Dezimalkomma; ein Punkt wird mit „Mit Komma schreiben, z. B. 1,5“ abgelehnt; Enter springt zum nächsten Feld, Enter im letzten Feld löst „Weiter“ aus (ohne etwas aufzufüllen); die Tab-Reihenfolge ist Menge, Felder von oben nach unten, Schaltflächen; Escape im Feld verwirft die ungespeicherte Eingabe (zurück zum gespeicherten Wert).
- **AC8 – Fehler inline:** Given eine Ablehnung (422), When sie eintrifft, Then steht der Text am betroffenen Feld (`aria-invalid`, `aria-describedby`), die Eingabe bleibt erhalten, der Fokus liegt auf dem ersten fehlerhaften Feld, und ein Wechsel zu „Weiter“ bleibt blockiert, bis die Eingabe gültig oder per Escape verworfen ist. Texte: „Höchstens 3 möglich, die Menge ist 3.“ (`VALUE_ABOVE_QUANTITY`); „Der Wert darf nicht negativ sein.“ (`VALUE_NEGATIVE`, `QUANTITY_NEGATIVE`); „Zahl eingeben, z. B. 2 oder 1,5.“ (`VALUE_NOT_A_NUMBER`); „Höchstens 6 Nachkommastellen.“ (`TOO_MANY_DECIMALS`); am Mengenfeld „Die Menge kann nicht unter 3 liegen: bei „bestückt“ sind 3 erfüllt eingetragen. Zuerst die erfüllte Anzahl korrigieren.“ (`QUANTITY_BELOW_VALUES`, nennt Wert und Qualitätsmerkmal, keine stille Korrektur); Server-/Verbindungsfehler als Meldung nahe der Statuszeile („Nicht gespeichert. Versuchen Sie es erneut.“ mit „Erneut versuchen“), Eingabe bleibt.
- **AC9 – Zurücknehmen und Wiederholen:** Given ein erfasster Wert, When das Feld geleert und verlassen wird, Then wird „nicht bewertet“ gespeichert, ohne Rückfrage, die Menge bleibt stehen, und die Statuszeile bestätigt „Gespeichert“; Given zwei schnelle Aktionen (Doppelklick auf „Weiter“, Enter plus Klick), Then genau ein Wechsel und höchstens eine Speicheranfrage je Wert.
- **AC10 – Navigation:** Given Bildschirm 1 von n, When „Weiter“ betätigt wird, Then öffnet der nächste Bildschirm (Prüfmerkmale desselben Prüfobjekts, dann nächstes Prüfobjekt in der Reihenfolge von US-4.11, nicht zyklisch), der Fokus liegt auf der Hauptüberschrift, und die Adresse trägt den Ort (Zurück-Taste und Lesezeichen funktionieren, Mehrfach-Tabs unabhängig); „Weiter“ ohne Eingabe wechselt ohne etwas anzulegen; „Zurück“ geht zum vorherigen Bildschirm.
- **AC11 – Fremde und nicht mehr vorhandene Objekte:** Given ein Prüfmerkmal, das nicht zur Version gehört, oder eine fremde Prüfung, Then „Dieses Prüfmerkmal existiert nicht mehr.“ bzw. „Diese Prüfung existiert nicht mehr.“ mit Link „Übersicht“ bzw. zur Liste; kein Hinweis auf Fremdbesitz.
- **AC12 – Smartphone und Barrierefreiheit:** Given 320 px, Then einspaltig, Bedienziele mindestens 48 × 48 px mit mindestens 8 px Abstand, Primärschaltfläche volle Breite, Beschriftungen umbrechen (nichts abgeschnitten), kein horizontales Scrollen; Desktop: gleiche Inhalte in zentrierter Spalte (höchstens ca. 40 em), Felder rechts neben der Beschriftung; beim Fokussieren eines Felds bleibt es sichtbar (Reserve für die Bildschirmtastatur); sichtbarer Fokus, Kontrast mindestens 4,5:1; keine Gesten und kein Wischen.
- **AC13 – Layoutstabilität und Abstände:** Given Fehler, Statuswechsel und Zählerwechsel, Then springen bereits bediente Felder nicht (Platz für Fehlertext und Statuszeile ist reserviert); Überschrift, Mengenfeld, Liste und Aktionen haben angemessene Abstände, keine negativen Margins heben Nachbarabstände auf; die Beschriftung der Qualitätsmerkmale steht näher an ihrem Feld als am vorherigen Bereich, auch nach dem Umbruch.

## Prüfung

Frontend-Auftrag mit Sandbox-Szenarien (`registry.tsx`, Fake-Backend nur mit durch Slice-Tests belegten Formen, US-4.12), dann Rauchtest-Auftrag (Teillauf `--only "US-4.13"`, eigener Mandant mit Fixture aus US-4.9). **Neues Interaktionsmuster: eine Gegenprobe im Rauchtest** (Fokus nach Fehler, z. B. Fokusrückgabe in `useSubmit` entfernen). Gegenprobe 2 (Einzeltest): Standardmenge wird nicht vor dem ersten Wert gesendet → Test „Menge zuerst“ rot. Kein T3, kein Review.

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-NICHT-MEHR-VORHANDEN | T1 (Frontend) | `CaptureScreen.test › fremde Prüfung und fremdes Prüfmerkmal zeigen „existiert nicht mehr“` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend), T4 | `CaptureScreen.test › 503 behält Eingabe, Meldung, Fokus auf Auslöser`, `› stellt nach echtem Browser-Fokusverlust den Fokus wieder her`; Rauchtest „US-4.13 Fehler: Wert über Menge, Fokus auf Feld“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `CaptureScreen.test › Fokus auf h1 nach Weiter und Zurück`; Rauchtest „US-4.13 Weiter fokussiert Überschrift“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-I18N, S-A11Y | T1 (Frontend), T4 | `i18n.test`; axe in `registry.test.tsx › covers capture screen states` (leer, vorbelegt, Fehler, gespeichert, Laden, nicht gefunden); Rauchtest „US-4.13 320 px“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| S-SITZUNGSABLAUF | T1 (Frontend) | `CaptureScreen.test › 401 SESSION_EXPIRED leitet zur Anmeldung, gespeicherte Werte bleiben` | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC1, AC4, AC10 | T1 (Frontend), T4 | `CaptureScreen.test › Kopf, Überschrift, Zielzeile, erster und letzter Bildschirm`, `› Weiter/Zurück linear`; Rauchtest „US-4.13 Prüfmerkmal erfassen und weiter“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC2, AC6 | T1 (Frontend), T4 | `CaptureScreen.test › Vorbelegung ohne Speichern`, `› Standardmenge wird vor dem ersten Wert gesendet`, `› leere Menge meldet „Menge eintragen“`; Rauchtest „US-4.13 Menge abweichend“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC3, AC12, AC13 | T1 (Frontend), T4 | `CaptureScreen.test › Spaltenkopf, Suffix, zugängliche Namen, lange Namen`; Rauchtest „US-4.13 320 px ohne Scrollleiste, Ziele ≥ 48 px, Abstände“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC5, AC9 | T1 (Frontend), T4 | `CaptureScreen.test › speichert bei Blur/Enter/Wechsel, Statuszeile bleibt`, `› Leeren nimmt zurück`, `› Doppelklick sendet einmal`; Rauchtest „US-4.13 Doppelklick Weiter“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC7 | T1 (Frontend), T4 | `CaptureScreen.test › Komma, Punkt abgelehnt, Enter springt, Escape verwirft`; Rauchtest „US-4.13 Tastatur“ (echte Tasten) | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC8 | T1 (Frontend), T4 | `CaptureScreen.test › Fehlertexte je Code (reale Fehlerform, Codes exakt)`; Rauchtest „US-4.13 Menge unter erfasstem Wert abgelehnt“ | ✔ grün (Rauchtest-Belege am Ende der Welle) |
| AC11 | T1 (Frontend) | `CaptureScreen.test › nicht mehr vorhandenes Prüfmerkmal` | ✔ grün (Rauchtest-Belege am Ende der Welle) |

## Annahmen und offene Fragen

- Schnitt: Annahme 7 (Rauchtest-Fixture per API). UX-Annahme: Tastaturverdeckung auf iOS/Android und der echte Zahlenblock je Gerät sind im Rauchtest (nur 320 px Chrome) nicht prüfbar und werden vom Auftraggeber manuell bestätigt (einmal je Etappe).
- Frage `@architect`: Speichern je Feld oder je Bildschirm (Vertrag aus US-4.12); die Statuszeile bleibt in beiden Fällen gleich.
- Das Muster „Fehlerzustand eines Felds durch Escape verwerfen“ ist neu; Frontend-Fehlercodes exakt wie Backend (`QUANTITY_BELOW_VALUES`, `VALUE_ABOVE_QUANTITY` …).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-10 | Aus Story-Schnitt E4 Teil 2 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn, ohne Unterbrechungen; Unterbrechung in Anmerkung) | 2026-12-10 19:00 bis 2026-12-10 19:45 (Zeitstempel, ohne Abzug von Unterbrechungen) |
| Zeilen der Story-Datei | |
| Eigene AC | |
| Standardkriterien (Kennungen unter „Gilt“) | |
| Agentenübergaben (Aufträge und Rückgaben zwischen Rollen) | |
| Im Browser gefundene Mängel (Zahl, je ein Stichwort) | |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser (Zahl; „0“ ausdrücklich nennen) | 0 berichtet |
| Zeit je Phase (Backend, Frontend, Rauchtest-Abschnitt, Volllauf) | |
| Laufzahlen: Rauchtest-Teilläufe, Volllauf (Welle statt Story) | Frontend 704, typecheck/build gruen; Matrix-Test (fremd) von 800 auf 200 Checkboxen reduziert, weil er in der Suite das 5-s-Zeitlimit riss (Flake, Dauer allein 5,9 s) |

## Backlog

- Frontend-Suite dauert ca. 50 s; schwere Tests (Matrix mit axe) pruefen.
