# US-2.34: Kopfzeile – Navigation mit Symbolen, Kontomenü, Anmeldename

- **Status:** Done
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
| AC1, AC2 | T1 | `AppFrame.test › zeigt Navigation, angemeldeten Namen, Skip-Link und semantische Hauptregion`, `… zeigt Benutzer-Navigation nur mit manageUsers`, `… zeigt Mandanten-Navigation nur mit manageClients und markiert den aktuellen Bereich`, `… zeigt Meine Mandanten nur mit myClients und nie zusammen mit Mandanten`; Regeltests und Kontraste in `styles.test` | geprüft |
| AC3, AC4, AC5, AC6 | T1 | `AccountMenu.test` (13 Tests): Öffnen per Maus/Enter/Leertaste mit aria-Attributen und Fokus am Auslöser, Escape mit Fokusrückgabe, Klick außerhalb, **Zeigerdruck außerhalb ohne Fokuswechsel** und **Zeigerdruck innen bleibt offen** (nachgetragen nach der Gegenprobe), Tab aus dem Bereich, Auswahl „Mein Konto“, Abmelden bei Doppelklick genau einmal, Passwortwechsel-Zustand, `aria-current`, zugänglicher Name, axe; Sandbox-Szenarien (geschlossen, geöffnet, Passwortwechsel, Konto aktiv, langer Name) | geprüft |
| AC7, AC1–AC6 | T4 | Rauchtest: „US-2.34 Passwortwechsel: Kontomenue nur mit Abmelden“, „US-2.34 Kopfzeile: Navigation und Symbole“ (Navigation Start, Benutzer, Mandanten; Start fett 600; Hover Hintergrund transparent → rgb(241, 244, 248), Schrift → rgb(11, 92, 173); Anmeldename fett 700), „US-2.34 Kontomenue: Öffnen, Escape, Klick außerhalb, Mein Konto“, „US-2.34 Kopfzeile bei 320 px“ (Menü 27,1 bis 304,0 von 320 px, kein Seitenscroll); Hilfsbaustein `logout` ersetzt alle direkten Klicks auf „Abmelden“ (0 verbleibende) | geprüft (3 × 133/133 mit dem Endstand des Skripts) |
| AC8 | T1/T4 | bestehende Tests angepasst (`AppFrame.test › meldet ab, fokussiert die Folgeseite und blockiert Doppelklick-Anfragen` u. a.); Rauchtest-Schritte mit Abmelden grün | geprüft |
| S-A11Y | T1 | axe im geöffneten Zustand, Kontraste der Tokens (`styles.test`) | geprüft |
| S-I18N | T1 | Sprachdatei-Vollständigkeitstest | geprüft |

## Annahmen und offene Fragen

- Entscheidung des Auftraggebers: Symbole als SVG, keine Symbolschrift. Annahme: Bibliothek **Lucide** (`lucide-react`), weil E3 bis E5 viele weitere Symbole brauchen. Vor der Aufnahme prüft der Entwickler Lizenz, Version und das Standardverhalten `aria-hidden`, nimmt nur die benutzten Symbole in den Build (Import einzelner Symbole) und hält `npm ci` und `package-lock.json` konsistent. Lizenz nicht kompatibel oder Bundle unverhältnismäßig: eigene SVGs und Rückmeldung.
- Bedienmuster: Aufklappbereich (Disclosure), nicht `role="menu"` (keine Pfeiltastensteuerung nötig).
- Rauchtest: ein Hilfsbaustein `logout(label)` ersetzt alle 29 direkten Klicks auf „Abmelden“ (Menü öffnen, auf `aria-expanded=true` warten, klicken).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-08 18:52 | Aus Wünschen 5 bis 8 der Abnahme |
| In Progress (**Beginn**) | 2026-12-08 19:40 | Auftrag A1 (Komponente, Sandbox, Lucide) |
| Done (**Commit**) | siehe `git log` | A1, A2, B (B abgebrochen und vom Orchestrator zu Ende geführt); Rauchtest 133/133 (3 × mit dem Endstand des Skripts); beide Gegenproben rot, eine davon deckte „Schutz ohne Test“ auf |

## Backlog

- **Anwendung (belegt, nicht behoben):** Das Kontomenü schließt sich, wenn die Seite den Fokus verschiebt (z. B. `PageHeading focusOnMount` beim Seitenladen); öffnet der Benutzer es genau im Ladefenster, geht der nächste Klick ins Leere. Beleg: Zielgröße 0 × 0 beim Klick auf „Abmelden“, zweiter Versuch erfolgreich. Abhilfe: Fokusverlust durch die Seite nicht als Schließgrund werten (nur Tab und Klick außerhalb).
- **Tests:** Drei Frontend-Tests sind unter Last selten instabil (je einzeln stabil, im Gesamtlauf meist grün): `CheckElementsSection` (Suche nach dem Button „Maximalwert von ‚Sauberkeit‘ ändern“), ein `ManagersPage`-Titeltest, `LoginPage › AC4/AC11 nach Login Start, Fokus auf h1` (1 von 4 Läufen rot, 10 von 10 danach grün). Ursache nicht untersucht; nicht von dieser Story verändert.
- **Rauchtest:** Der Sprung „Abmelden ohne Wirkung“ wird vom Skript per Wiederholung aufgefangen; ein echter Nachweis der Anwendungsursache (welche Seite den Fokus verschiebt) steht aus.
- **Lucide:** `lucide-react` 1.89.0 (ISC), Build +0,07 kB JavaScript (gzip +0,02 kB), CSS +2,05 kB.

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 19:40, Commit siehe `git log` (rund 3 Stunden, davon A1 bis 19:47, A2 bis 19:58, B abgebrochen gegen 20:32; danach Diagnose des Rauchtest-Verhaltens und Gegenproben durch den Orchestrator bis 22:30) |
| Zeilen der Story-Datei | ca. 85 |
| Eigene AC | 8 |
| Standardkriterien | 3 |
| Agentenübergaben | 3 Aufträge (A1, A2, B; B abgebrochen) |
| Im Browser gefundene Mängel | 1 Anwendungspunkt (Menü schließt bei Fokusverschiebung der Seite, Backlog); mehrere Skriptwettläufe (Layout springt nach dem Messen, `beforeunload`-Dialog, Menü schließt zwischen Erkennen und Klick), siehe Etappenprotokoll Welle 23 Teil 2; 1 „Schutz ohne Test“ (`pointerdown`-Listener des Menüs durch kein Test belegt, durch Gegenprobe gefunden und mit zwei Komponententests behoben) |
| Laufzahlen | A1 npm 9 (Grenze 4), A2 npm 9 (Grenze 4), B Rauchtest 4 (Grenze 4, davon 1 mit 18 Minuten Stille); Orchestrator: Gesamtläufe Rauchtest ca. 14 (frischer Stack je Lauf), Gegenproben 2 im Browser (Klick außerhalb: grün = redundant im Chromium; Tab-Verlassen: rot an der erwarteten Assertion „Tab nach Abmelden verlässt Bereich und schließt Menü“) und 1 Komponententest-Probe (rot) |
