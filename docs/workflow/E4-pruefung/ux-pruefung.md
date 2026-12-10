# E4 Teil 2: UX-Entwurf Prüfungsdurchführung

Status: Entwurf des UI/UX-Designers (2026-12-10), keine Entscheidung. Grundlagen: `entscheidungen.md` (F-E4-1 bis 12), `roadmap.md` (Vorgaben E4), `altsystem-pruefung-modell.md`, Standards `ui-ux-interaction-standards`, `US-3.7` (Form der notwendigen Bewertungen). Leitziel des Auftraggebers: **Eingabe so einfach wie möglich, möglichst wenige Klicks**; Web-App, keine Gesten, auch Desktop nutzbar. Begriffe: Menge (y), erfüllt (x), Standardmenge, Anzeige „2 von 3 erfüllt“.

## 1. Seitenstruktur, Routen, Rollen

Ebene 1 (Bereich): Navigationspunkt **„Prüfungen“** in der Mandantennavigation. Darunter keine Tabs und kein Select: eine Prüfung ist eine Instanz (Master-Detail), die Bildschirme je Prüfobjekt und Prüfmerkmal sind echte Orte mit eigener Adresse (Zurück-Taste, Lesezeichen, Mehrfach-Tabs funktionieren). Adressen enthalten nur Kennungen, nie Personendaten.

| Route (unter `/my-clients/:client`) | Seite | Zweck |
|---|---|---|
| `/checks` | Prüfungsliste | Datum absteigend; je Zeile Profil mit Version, Datum und Uhrzeit, Ersteller (nur Manager), Status und „12 von 30 bewertet“; Filter Status (Alle/Offen/Abgeschlossen) und Profil; Aktion „Neue Prüfung“. Leer: „Noch keine Prüfungen.“ mit der Aktion |
| `/checks/new` | Neue Prüfung | Je freigegebenem Prüfprofil eine Karte (Name, „Version 3, freigegeben am …“) mit eigener Schaltfläche „Mit <Profil> beginnen“; legt sofort an (F-E4-12) und öffnet Erfassung 1. Kein Profil freigegeben: Hinweis, dass der Manager erst freigeben muss (Manager: Link zu den Prüfprofilen) |
| `/checks/:check` | Übersicht (offen) / Ansehen (abgeschlossen) | Kopf, Fortschritt, Prüfobjekte mit Suchfeld und Prüfmerkmalen als Sprungliste, Aktionen |
| `/checks/:check/units/:unit/:itemType` | Erfassungsbildschirm | ein Bildschirm je Prüfobjekt und Prüfmerkmal (Abschnitt 2); abgeschlossen: Weiterleitung zu `/checks/:check` |
| `/checks/:check/summary` | Abschließen | fehlende Bewertungen, Bestätigung (Abschnitt 4) |

Rollen: **Prüfer** sieht nur eigene Prüfungen (Spalte „Ersteller“ entfällt, nur ein Typ), bearbeitet eigene offene, liest eigene abgeschlossene, löscht eigene offene (F-E4-3/4/6). **Manager** sieht und bearbeitet alle, löscht offene und abgeschlossene, öffnet abgeschlossene wieder. Fremde Prüfung per Adresse: wie „nicht vorhanden“ (404-Meldung), keine Auskunft. Administrator: kein Zugriff auf Mandanteninhalte (Annahme wie E3).

Anlegen kostet **2 Klicks** (Neue Prüfung, Profilkarte). Keine Bestätigungsmeldung; Fokus auf die `h1` des ersten Bildschirms. Doppelklick-Schutz und Wiederholbarkeit über eine Client-Kennung je Anlegen (kein doppeltes Anlegen).

## 2. Erfassungsbildschirm (Kernstück)

Reihenfolge von oben nach unten, 320 px und Desktop gleich (auf Desktop zentrierte Spalte, maximal ca. 40 em):

1. **Kopfzeile:** Link „Übersicht“ (alle Prüfobjekte), Fortschrittsbalken mit Text „12 von 30 bewertet“ (Prüfung gesamt), Schaltfläche „Nächste offene Bewertung“ (nur sichtbar, solange etwas offen ist).
2. **`h1` „WC 1: Mülleimer“** (Prüfobjekt: Prüfmerkmaltyp). Darunter klein „Sanitär · Prüfobjekt 2 von 8, Prüfmerkmal 1 von 2“. Kein Profilname (steht in der Übersicht).
3. **Menge:** Feld, Beschriftung „Menge“ plus Einheit (z. B. „Stück“), groß (Ziffern 1,5 rem), `inputmode="decimal"`, Inhalt beim Fokussieren markiert (Überschreiben mit einem Tippen). Hilfetext darunter: „Standardmenge 3“ oder, ohne Standard, Platzhalter **„Zählen und eintragen“** und Hilfetext „Keine Standardmenge hinterlegt“.
4. **Qualitätsmerkmale untereinander:** Spaltenkopf einmalig „erfüllt“ (sichtbar), je Zeile Qualitätsmerkmaltyp als Beschriftung (umbricht), rechts Feld und festes Suffix „von 3“. Feld **immer leer** bis zur bewussten Eingabe (leer = nicht bewertet); der Platzhalter bleibt leer, die Beschriftung nennt, was zu tun ist. Gewichtung und Kategorie erscheinen hier nicht.
5. **Speicherstatus** (eine Zeile unter der Liste, `role="status"`): „Gespeichert“ (Abschnitt 2.5).
6. **Aktionen** (am Ende des Inhalts, nicht angeheftet, damit die Tastatur und Fokus nie überdeckt werden): primär volle Breite, darunter Zeile [Zurück] [Weiter]; Zeile „Als Nächstes: WC 2, Mülleimer“ nennt das Ziel.

### 2.1 Klickzahl: typischer Fall und Abweichungen (Ziel 1 Klick je Prüfmerkmal)

Die **Primärschaltfläche** übernimmt in einem Zug alle noch leeren Felder als „voll erfüllt“ (x = y) **und** wechselt weiter. Beschriftung nennt Ergebnis und Zahl, damit die Wirkung sichtbar ist (Sicherung gegen unbewusste Eingabe):

| Zustand | Primärschaltfläche | Sekundär |
|---|---|---|
| alle Felder leer, Menge gültig | „Alle 3 erfüllt, weiter“ | „Weiter“ (ohne Eintrag) |
| einige Felder gefüllt | „Übrige 2 erfüllt, weiter“ | „Weiter“ |
| alle gefüllt | „Weiter“ | entfällt |
| letzter Bildschirm | je „… zur Zusammenfassung“ | wie oben |
| Menge leer | Klick meldet am Mengenfeld „Menge eintragen“, Fokus dorthin (Schaltfläche bleibt aktiv, Fokusverlust deaktivierter Buttons vermeiden) | |

| Fall | Aufwand je Prüfmerkmal |
|---|---|
| Menge = Standard, alles voll erfüllt | **1 Klick** (Primärschaltfläche) |
| Menge abweichend (4 statt 3), alles erfüllt | Mengenfeld antippen (markiert), „4“ tippen, 1 Klick; Beschriftung wird „Alle 4 erfüllt, weiter“ |
| 1 von 3 Qualitätsmerkmalen nicht voll (z. B. 1 von 3) | Feld antippen, „1“ tippen, 1 Klick (übrige 2 erfüllt) |
| kein Standard hinterlegt | Menge antippen, zählen, tippen, 1 Klick |
| alle Felder einzeln | Menge, dann je Feld Ziffern, **Enter** springt zum nächsten Feld, Enter im letzten Feld = „Weiter“ (ohne Auffüllen); danach 1 Klick |
| Menge 0 (Kunde hat alles weggestellt) | „0“ tippen, Primärschaltfläche heißt „Keine Gegenstände, weiter“ (setzt Menge 0, kein Eintrag, F-E4-Vorgabe „0 von 0“) |

Beispielrechnung: Prüfung mit 10 Prüfmerkmalen (30 Bewertungen), alles Standard und voll erfüllt: 2 (anlegen) + 10 (je ein Klick, der letzte führt zur Zusammenfassung) + 1 (abschließen) = **13 Klicks**, kein Tippen. Altsystem (Android): je Wert Zeile, Ziffern, „Übernehmen“ plus Wischen, also ca. 10 Aktionen je Prüfmerkmal mit drei Werten.

### 2.2 Vorbelegung der Menge: Entscheidung

**Mit Standardmenge: vorbelegt**, **ohne Standardmenge: leeres Feld mit Platzhalter „Zählen und eintragen“** (Auftraggeber). Begründung: Die Vorbelegung spart je Prüfmerkmal einen Tipp (Klickziel); die Gefahr „Bewertung ohne bewusste Eingabe“ betrifft das x, nicht die Menge: x bleibt immer leer, und eine Bewertung entsteht nur durch Eingabe oder durch die beschriftete Primärschaltfläche („Alle **3** erfüllt“). Zwei Sicherungen gegen übersehene Abweichungen: Die Zahl steht groß im Feld und in der Schaltflächenbeschriftung; die Menge wird erst gespeichert, wenn sie geändert oder eine Bewertung erfasst wird (bloßes Betrachten legt nichts an). Erkennbar vorbelegt: Hilfetext „Standardmenge 3“ bleibt sichtbar, auch nach Änderung („Standardmenge 3, hier 4“).

### 2.3 Tastatur und Zahlenformat

Felder: `type="text"`, `inputmode="decimal"` (Zahlenblock mit Komma auf dem Handy; `type="number"` wegen Lokalisierungs- und Komma-Problemen vermieden), `enterkeyhint="next"` (letztes Feld „done“), `autocomplete="off"`. Dezimalkomma wie US-3.11; ein Punkt wird nicht als Dezimaltrenner akzeptiert (Meldung: „Mit Komma schreiben, z. B. 1,5“). Tab-Reihenfolge: Menge, Felder von oben nach unten, Primärschaltfläche, Zurück, Weiter. Esc im Feld verwirft die ungespeicherte Eingabe (zurück zum gespeicherten Wert). Schriftgröße in Feldern mindestens 16 px (kein Zoomsprung auf dem Handy).

### 2.4 Fehler und Zurücknehmen

Alle Fehler stehen inline am Feld (`aria-invalid`, `aria-describedby`), die Eingabe bleibt erhalten, Fokus geht beim Absenden/Wechsel auf das erste fehlerhafte Feld.

| Anlass | Meldung (Entwurf) |
|---|---|
| x über Menge | „Höchstens 3 möglich, die Menge ist 3.“ (F-E4-7) |
| Menge kleiner als erfasstes x | am Mengenfeld: „Die Menge kann nicht unter 3 liegen: bei „bestückt“ sind 3 erfüllt eingetragen. Zuerst die erfüllte Anzahl korrigieren.“ (keine stille Korrektur, Wechsel bleibt blockiert, bis gültig oder per Esc verworfen) |
| negativ | „Der Wert darf nicht negativ sein.“ |
| keine Zahl | „Zahl eingeben, z. B. 2 oder 1,5.“ |

**Zurücknehmen** = Feld leeren (F-E4-5): speichert „nicht bewertet“, ohne Rückfrage; der Fortschritt sinkt, der Speicherstatus bestätigt. Die Menge bleibt stehen.

### 2.5 Speichern ohne Speichernknopf

Gespeichert wird beim Verlassen eines Feldes, bei Enter und beim Wechsel (nicht bei jedem Tastendruck); eine laufende Speicherung wird vor dem Wechsel abgewartet. Statuszeile am Bildschirm (Text bleibt stehen, kein Ausblenden, auch bei reduzierter Bewegung; Farbe nie allein):

- „Wird gespeichert …“ (kurz), danach „Gespeichert“.
- Netzfehler: „Nur auf diesem Gerät gespeichert, wird gesendet, sobald das Netz da ist“ mit „Jetzt senden“. Eingaben liegen in IndexedDB, Schreibvorgänge tragen eine Kennung (wiederholbar). Wechsel bleibt erlaubt; Kopf zeigt „3 Änderungen noch nicht gesendet“.
- Sitzungsablauf: „Sitzung abgelaufen. Anmelden, die Eingaben bleiben erhalten.“ Link zur Anmeldung mit Rückkehr auf denselben Bildschirm, danach automatisches Senden.
- Serverablehnung (Validierung): Feldfehler wie 2.4, Eingabe bleibt im Feld.
- Prüfung inzwischen abgeschlossen/gelöscht (Manager): Meldung mit Folge („Diese Prüfung wurde abgeschlossen. Ihre letzten Eingaben wurden nicht übernommen.“), Seite wird lesend.

## 3. Fortschritt und Navigation

- **Balken** (`<progress>` mit Namen „Fortschritt der Prüfung“) plus Text **„12 von 30 bewertet“**; gleiche Zahlen als Text, Balken nur Zusatz. Gleiche Darstellung klein je Prüfobjekt in der Übersicht („2 von 6 bewertet“).
- **Weiter/Zurück** gehen linear: Prüfmerkmale eines Prüfobjekts, dann nächstes Prüfobjekt (natürlich nach Namen sortiert, „WC 2“ vor „WC 10“), nicht zyklisch. Am Anfang entfällt „Zurück“, am Ende wird „Weiter“ zu „Zur Zusammenfassung“.
- **„Nächste offene Bewertung“** (Kopf): springt zum nächsten Bildschirm mit mindestens einem leeren Feld, ab der aktuellen Position, am Ende wieder von vorn; sind alle erfasst, ersetzt „Zur Zusammenfassung“ die Schaltfläche. Beim erneuten Öffnen der Prüfung wählt die Übersicht „Fortsetzen“ dieselbe Position (Altsystem begann immer vorn).
- **Übersicht** (Master): Suchfeld für Prüfobjekte (Teiltreffer, ohne Groß-/Kleinschreibung, Altsystem), gruppiert nach Prüfobjekt mit Kategorie als Nebeninfo; jedes Prüfmerkmal ein Link zum Bildschirm mit „3 von 3 bewertet“; Prüfobjekte ohne Prüfmerkmal bleiben sichtbar (Menge dann leer, Platzhalter).

## 4. Abschließen

Seite `/summary`, `h1` „Prüfung abschließen“. Ohne Lücken: „Alle 30 Bewertungen sind erfasst.“, primär **„Prüfung abschließen“**, Hinweis „Danach ist die Prüfung nur noch lesbar; nur ein Manager kann sie wieder öffnen.“ (bei Manager: „Sie können sie wieder öffnen“). Mit Lücken: Text **„Es fehlen 4 Bewertungen“** und die vollständige Liste (nie gekürzt) gruppiert nach Prüfobjekt und Prüfmerkmal, jede Zeile ein Link zum Bildschirm („WC 1: Mülleimer, bestückt, geleert“); primär **„Fehlende ausfüllen“** (zum ersten), sekundär **„Mit 4 fehlenden Bewertungen abschließen“** (F-E4-8: die Seite ist die Bestätigung, kein weiterer Dialog, spart einen Klick). Nach dem Abschluss die Ansicht (Status „Abgeschlossen am …“, Zusammenfassung, kein Erfolgsbanner), Fokus auf `h1`.

**Ansehen (abgeschlossen):** gleiche Übersicht, jedes Prüfmerkmal klappt sich mit den Zeilen „bestückt: 2 von 3 erfüllt“ oder „nicht bewertet“ auf (Text, keine Felder). Manager: „Wieder öffnen“ (ohne Rückfrage, weil umkehrbar; die Ansicht wechselt in den bearbeitbaren Zustand, Fokus auf `h1`).

## 5. Löschen

Aktion „Prüfung löschen“ in der Übersicht (nicht in der Liste, kein Fehlklick beim Scrollen), sekundär, Wortlaut mit Gegenstand. Dialog mit Fokus auf **„Abbrechen“**: Titel „Prüfung löschen?“, Text „Die Prüfung ‚Standard‘ vom 10.12.2026 mit 12 erfassten Bewertungen wird endgültig gelöscht.“ (ohne Bewertungen: „ohne erfasste Bewertungen“), Schaltflächen „Prüfung löschen“ / „Abbrechen“. Danach Liste, Fokus auf `h1`, über der Liste eine Zeile „Prüfung vom 10.12.2026 gelöscht“ (sonst unsichtbar), bleibt bis zur nächsten Aktion. Prüfer: nur eigene offene Prüfungen; Manager alle.

## 6. Smartphone (320 px) und Zugänglichkeit

- Einspaltig, Ziele mindestens 48 × 48 px, Abstand mindestens 8 px; Primärschaltfläche volle Breite, [Zurück][Weiter] je halbe Breite, Daumenreichweite unten im Inhalt. Mengenfeld und Felder mindestens 4 Ziffern breit; Beschriftungen umbrechen, nichts wird abgeschnitten (Namen bis 100 Zeichen). Desktop: gleiche Inhalte, breitere Spalte, Felder rechts neben der Beschriftung.
- Tastatur überdeckt Eingabe: kein angehefteter Fuß; beim Fokussieren `scroll-padding`/`scrollIntoView` mit Reserve für die Tastatur; Enter wechselt zum nächsten Feld, die Primärschaltfläche bleibt per Scrollen erreichbar.
- Nach Wechsel Fokus auf `h1` (Ansage „WC 2: Mülleimer“, Prüfmerkmal 1 von 2); Fortschritt per `progress`; Statuszeile `role="status"`, persistent; Fehler per `aria-describedby`; jedes Feld mit sichtbarer Beschriftung und zugänglichem Namen „bestückt, erfüllt, von 3“. Sichtbarer Fokus, Kontrast ≥ 4,5:1, Zustand (offen, Fehler, gespeichert) nie nur durch Farbe. Balken ohne Animation bei `prefers-reduced-motion`. Keine Gesten, kein Wischen.
- Offene, nicht verifizierte Punkte: echter Zahlenblock je Gerät, Tastaturverdeckung auf iOS und Android, Screenreader-Ansagen; alles im Browser-Rauchtest (320 px) und manuell nachzuprüfen.

## 7. Offene Fragen an den Auftraggeber (höchstens 3, einzeln zu stellen)

1. **Menge 0 und „fehlt“?** Beispiel: Der Kunde hat alle Mülleimer weggestellt, der Prüfer trägt Menge 0 ein. Variante A: Das zählt als „erledigt“ (Fortschritt steigt, taucht nicht unter „Es fehlen 4 Bewertungen“ auf). Variante B: Es bleibt „nicht bewertet“ und steht in der Fehlendenliste (wie „0 von 0 gilt als nicht bewertet“ wörtlich). Empfehlung: A, sonst warnt jede bewusste „0“ beim Abschließen unnötig (die Auswertung in E5 bleibt davon unberührt).
2. **Ein Klick für alle Qualitätsmerkmale?** Beispiel: Beim Prüfmerkmal „Mülleimer“ mit „bestückt“, „geleert“, „krümelfrei“ setzt „Alle 3 erfüllt, weiter“ alle drei leeren Felder auf „3 von 3“. Variante A: Sammelklick wie beschrieben (1 Klick je Prüfmerkmal). Variante B: nur je Zeile ein eigener Schalter „voll erfüllt“ (3 Klicks je Prüfmerkmal, jede Bewertung einzeln bewusst). Empfehlung: A (Leitziel „möglichst wenige Klicks“, die Beschriftung nennt die Wirkung, Zurücknehmen durch Leeren ist möglich).
3. **Reihenfolge der Prüfobjekte?** Beispiel: Der Prüfer geht durch das Gebäude (Flur, WC 1, WC 2, Küche); alphabetisch käme „Flur EG“ vor „Küche“, aber nach „WC 1“ vielleicht nicht in Laufreihenfolge. Variante A: alphabetisch, natürlich sortiert, plus Sprung über die Übersicht und „Nächste offene Bewertung“. Variante B: feste Rundgangreihenfolge, die der Manager am Prüfobjekt pflegt (neue Stammdaten, später). Empfehlung: A jetzt, B als Backlog, falls Prüfer über die Reihenfolge klagen.
