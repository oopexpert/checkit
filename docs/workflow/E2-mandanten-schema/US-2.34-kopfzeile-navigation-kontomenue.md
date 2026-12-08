# US-2.34: Kopfzeile – Navigation mit Symbolen, Kontomenü, Anmeldename

- **Status:** Ready
- **Etappe:** E2 Mandanten und Schema (Nachtrag aus der Abnahme)
- **Priorität:** Should – die Kopfzeile wirkt „verstaubt“ (Unterstreichungen), „Mein Konto“, „Angemeldet als“ und „Abmelden“ liegen verstreut (Abnahme 2026-12-08).
- **Abhängigkeiten:** US-2.33 (Link- und Hover-Sprache), US-1.2 (Anwendungsrahmen)
- **Größe:** groß (neues Bedienmuster, neue Abhängigkeit, Auswirkung auf 29 Rauchtest-Stellen; Sandbox zuerst; Gegenprobe erlaubt; mindestens vier Rauchtest-Gesamtläufe einplanen)
- **Parallelisierbar mit:** US-2.32 Backend; nicht mit anderen Frontend-Stories (`AppFrame`, `base.css`, `smoke.mjs`, Sprachdatei)

## Story

Als angemeldeter Benutzer möchte ich eine ruhige Kopfzeile mit Symbolen vor den Navigationspunkten und ein Kontomenü mit meinem Namen, damit ich mich schneller orientiere und Konto und Abmelden an einer erwartbaren Stelle finde.

## Scope

- IN: Navigation ohne Unterstreichung mit Hover- und Aktiv-Darstellung; Symbole (SVG, Bibliothek Lucide) vor den Navigationspunkten; Kontomenü (Aufklappbereich) mit Benutzersymbol, **fettem** Anmeldenamen, Zeile „Angemeldet als …“, Link „Mein Konto“ und Knopf „Abmelden“; Entfernen von „Mein Konto“ aus der Hauptnavigation; Anpassung von Tests und Rauchtest (Hilfsbaustein `logout`).
- OUT: Logo in der Kopfzeile (zurückgestellt); Symbole an den Bereichslinks der Mandantenübersicht; Sprachwechsel.

## Gilt

`S-A11Y` (Tastaturbedienung, Fokus sichtbar, Zielgröße mindestens 44 px, Kontrast, Symbole nie ohne Text, `aria-hidden`), `S-I18N`, `S-FOKUS-SEITENWECHSEL`.

## Eigene Akzeptanzkriterien

- **AC1 – Navigation:** Given ein angemeldeter Benutzer, When die Kopfzeile angezeigt wird, Then stehen darin nur die Punkte der Rolle aus „Start“, „Benutzer“, „Mandanten“, „Meine Mandanten“ (kein „Mein Konto“), ohne Unterstreichung, in der Textfarbe; When der Mauszeiger über einem Punkt steht, Then erscheint eine helle Fläche und die Farbe wechselt zur Aktionsfarbe; der aktuelle Punkt ist fett mit kräftigem Balken darunter und trägt `aria-current="page"`.
- **AC2 – Symbole:** Given die Navigation, When sie angezeigt wird, Then steht vor jedem Punkt ein Symbol (Start: Haus; Benutzer: zwei Personen; Mandanten: Gebäude; Meine Mandanten: ein vom Gebäude klar unterscheidbares Symbol), in der Textfarbe, einheitlicher Stärke und Größe, für Screenreader ausgeblendet; der Link behält seinen Namen („Start“ usw., kein `<title>` im SVG), Symbol und Text bilden eine Zielfläche.
- **AC3 – Kontomenü:** Given ein angemeldeter Benutzer, When die Kopfzeile angezeigt wird, Then erscheint rechts ein Knopf mit Benutzersymbol, **fettem** Anmeldenamen und Pfeil; der Bereich darunter ist zunächst geschlossen; When der Knopf per Maus, Enter oder Leertaste betätigt wird, Then öffnet sich ein Bereich mit der Zeile „Angemeldet als <Name>“, dem Link „Mein Konto“ und dem Knopf „Abmelden“; `aria-expanded` und `aria-controls` sind gesetzt.
- **AC4 – Schließen:** Given das Kontomenü ist offen, When Escape gedrückt wird, Then schließt es und der Fokus liegt auf dem Auslöser; When außerhalb geklickt wird oder der Fokus den Bereich verlässt (Tab nach dem letzten Eintrag), Then schließt es ebenfalls; When ein Eintrag gewählt wird („Mein Konto“, „Abmelden“), Then schließt es und die Aktion läuft (bei „Abmelden“ wie bisher mit Weiterleitung zur Anmeldung).
- **AC5 – Aktueller Zustand:** Given die Seite „Mein Konto“ ist geöffnet, When die Kopfzeile angezeigt wird, Then ist der Auslöser als aktuell gekennzeichnet und der Eintrag „Mein Konto“ im Menü trägt `aria-current="page"`.
- **AC6 – Passwortwechsel ausstehend:** Given der Benutzer muss das Passwort ändern (Navigation gesperrt), When er die Kopfzeile sieht, Then enthält das Kontomenü nur „Abmelden“ (und die Zeile „Angemeldet als …“), keinen Link „Mein Konto“; die Navigation zeigt wie bisher keine Punkte.
- **AC7 – Schmale Fenster:** Given Breite 320 px, When die Kopfzeile angezeigt wird, Then gibt es keinen horizontalen Seitenscroll; die Navigation darf umbrechen; der Kontoknopf darf den Namen kürzen (Auslassungspunkte) oder nur das Symbol zeigen, sein zugänglicher Name nennt immer den Anmeldenamen; das geöffnete Menü bleibt im sichtbaren Bereich.
- **AC8 – Bestehende Funktion:** Given alle bisherigen Abläufe, When der Benutzer sich abmeldet oder die Sitzung abläuft, Then verhalten sie sich unverändert (Fokus auf der Überschrift der Anmeldeseite, Schutz der Seiten); `div.app-account` enthält weiterhin den Anmeldenamen als Text.

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1, AC2 | T1 | `AppFrame.test › Navigation je Rolle ohne „Mein Konto“, Symbole ausgeblendet, Linknamen unverändert` | |
| AC3, AC4, AC5, AC6 | T1 | `AccountMenu.test` (Öffnen per Maus/Tastatur, Escape-Fokus, Klick außerhalb, Fokusverlust, Eintragswahl, aria-Attribute, Passwortwechsel-Zustand, axe) und Sandbox-Szenarien | |
| AC7, AC1–AC6 | T4 | Rauchtest: „US-2.34 Kopfzeile: Navigation und Symbole“, „US-2.34 Kontomenü: Öffnen, Escape, Klick außerhalb, Abmelden“, „US-2.34 Kopfzeile bei 320 px“; Hilfsbaustein `logout` | |
| AC8 | T1/T4 | bestehende Tests (3 Dateien mit „Abmelden“, 10 Stellen mit „Mein Konto“) angepasst; Rauchtest-Schritte mit Abmelden grün | |
| S-A11Y | T1 | axe, Kontrast der Tokens (`styles.test`) | |
| S-I18N | T1 | Sprachdatei-Vollständigkeitstest | |

## Annahmen und offene Fragen

- Entscheidung des Auftraggebers: Symbole als SVG, keine Symbolschrift. Annahme: Bibliothek **Lucide** (`lucide-react`), weil E3 bis E5 viele weitere Symbole brauchen. Vor der Aufnahme prüft der Entwickler Lizenz, Version und das Standardverhalten `aria-hidden`, nimmt nur die benutzten Symbole in den Build (Import einzelner Symbole) und hält `npm ci` und `package-lock.json` konsistent. Lizenz nicht kompatibel oder Bundle unverhältnismäßig: eigene SVGs und Rückmeldung.
- Bedienmuster: Aufklappbereich (Disclosure), nicht `role="menu"` (keine Pfeiltastensteuerung nötig).
- Rauchtest: ein Hilfsbaustein `logout(label)` ersetzt alle 29 direkten Klicks auf „Abmelden“ (Menü öffnen, auf `aria-expanded=true` warten, klicken).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 18:52 | Aus Wünschen 5 bis 8 der Abnahme |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | – |
| Zeilen der Story-Datei | – |
| Eigene AC | 8 |
| Standardkriterien | 3 |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
