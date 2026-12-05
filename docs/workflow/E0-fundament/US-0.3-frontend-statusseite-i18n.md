# US-0.3: Statusseite im Frontend mit Sprachdateien (i18n)

- **Status:** Ready
- **Etappe:** E0 Fundament
- **Priorität:** Must
- **Abhängigkeiten:** US-0.2 (Statusendpunkt)

## Story

Als Entwickler oder Betreiber möchte ich im Browser eine Statusseite sehen, die den Zustand von Backend und Datenbank auf Deutsch anzeigt, damit ich auf einen Blick erkenne, ob das System läuft, und das Frontend-Gerüst (responsiv, i18n, Tests, Build) für alle späteren Seiten steht.

## INVEST-Begründung

Nutzt nur den Statusendpunkt; ein sichtbares, einzeln abnehmbares Ergebnis. Klein: eine Seite, ein Datenabruf, ein Sprachpaket. Wert: legt UI-Standards, i18n und Frontend-Build fest.

## Scope

- IN: React/TypeScript-Frontend (Vite); eine Statusseite; Abruf des Status; Anzeige von Lade-, Erfolgs-, Fehler- und „Backend nicht erreichbar"-Zustand; manuelles Aktualisieren; i18n-Grundgerüst mit deutscher Sprachdatei als Standard; responsives Grundlayout; Frontend-Skripte `npm ci`, `typecheck`, `test`, `build`; Beispieltests je Zustand.
- OUT: Navigation, Anmeldung (E1), automatisches Polling, sichtbare Sprachumschaltung, weitere Sprachen, Docker-Image des Frontends (US-0.4).

## Akzeptanzkriterien

- **AC1 – Status ok:** Given Backend und Datenbank laufen, When die Seite geöffnet wird, Then zeigt sie eine Hauptüberschrift „Systemstatus" sowie die Zeilen „Backend: ok" und „Datenbank: ok" in Deutsch.
- **AC2 – Datenbank ausgefallen:** Given die Datenbank ist gestoppt, When die Seite den Status abruft, Then zeigt sie „Backend: ok" und „Datenbank: nicht erreichbar" als Text mit zusätzlichem Symbol (nicht nur durch Farbe unterscheidbar); es erscheinen keine Roh-Fehlermeldungen oder Stacktraces.
- **AC3 – Backend nicht erreichbar:** Given das Backend antwortet nicht, When die Seite den Status abruft, Then zeigt sie „Backend: nicht erreichbar" und „Datenbank: unbekannt" in verständlichem Deutsch ohne technische Details.
- **AC4 – Ladezustand:** Given der Abruf läuft, When die Seite sichtbar ist, Then zeigt sie „Status wird geladen…" (Ellipse, da in Arbeit), reserviert den Platz der Statuszeilen, sodass sich das Layout beim Eintreffen des Ergebnisses nicht verschiebt, und das Ergebnis wird Hilfstechnologien über einen Live-Bereich mitgeteilt.
- **AC5 – Aktualisieren:** Given die Seite zeigt einen Status, When „Status aktualisieren" (Button, Position vor den Ergebnissen, unverändert bei jedem Ergebnis) betätigt wird, Then wird der Status neu abgerufen, der Button ist während der Abfrage nicht erneut auslösbar, der Fokus bleibt am Button, und das neue Ergebnis wird angezeigt und angesagt. Wechselt der Status von „Fehler" auf „ok" (nach Datenbank-Neustart), wird das ohne Neuladen der Seite sichtbar.
- **AC6 – i18n:** Given alle sichtbaren Texte (inkl. Dokumenttitel, Button, Zustände, Fehlertexte), When die Seite gerendert wird, Then stammen sie aus der deutschen Sprachdatei über Schlüssel; ein Test belegt, dass keine hartkodierten Benutzertexte vorkommen bzw. dass eine zusätzlich abgelegte Testsprache ohne Änderung der Komponenten wirkt. Deutsch ist Standard und Rückfallsprache; `lang` des Dokuments ist gesetzt.
- **AC11 – Datum/Zahlen:** Given die Seite zeigt Zeitangaben (falls vorhanden, z. B. „Zuletzt geprüft"), When sie gerendert wird, Then erfolgt die Formatierung über die Locale des Browsers, nicht über feste Muster.
- **AC7 – Responsiv:** Given Viewportbreiten von 320 px bis Desktop sowie 200 % Zoom, When die Seite angezeigt wird, Then bleiben alle Inhalte, der Button und alle Hinweise erhalten und erreichbar; es entsteht kein horizontaler Seitenscroll; nur Anordnung/Umbruch ändert sich; Bedienelemente sind mindestens 24 px groß (Touch größer).
- **AC8 – Tastatur und Barrierefreiheit:** Given nur Tastaturbedienung, When die Seite bedient wird, Then ist der Button in logischer Reihenfolge erreichbar, der Fokus ist sichtbar, es gibt genau eine `h1`, und Text-/Bedienelementkontraste erfüllen 4,5:1 bzw. 3:1 (manuelle Prüfung dokumentieren).
- **AC9 – Struktur ohne Wiederholung:** Given die Seite, When sie von oben nach unten gelesen wird, Then wiederholt sich kein Begriff als Überschrift/Eyebrow/Beschreibung („Systemstatus" steht einmal), und jeder Status trägt sein Bezugswort („Datenbank: ok", nicht freistehend „ok").
- **AC10 – Frontend-Build und -Tests:** Given ein frischer Checkout, When `npm ci`, `npm run typecheck`, `npm test` und `npm run build` ausgeführt werden, Then laufen alle ohne Fehler; Beispieltests decken Laden, ok, Datenbank ausgefallen und Backend nicht erreichbar ab (Statusabruf im Test ersetzt).

## Annahmen / Notizen

- **Dokumentierte Produktentscheidung (UX-Konflikt):** Die UI/UX-Standards verbieten Infrastrukturbegriffe in der UI. Die Statusseite ist eine Betreiberseite, und Demo-Anleitung/Roadmap benennen „Backend" und „Datenbank" ausdrücklich. Die Begriffe bleiben daher **nur auf dieser Statusseite** erhalten; keine Verallgemeinerung auf Fachseiten.
- Der Zugriff auf den Status ohne Anmeldung ist bewusst (E1 bleibt dabei: Statusseite/-endpunkt bleiben anonym).
- Keine technischen IDs in der UI (hier ohnehin nicht vorhanden).
- Für den Architekten: Wie ruft das Frontend das Backend auf (Proxy/Same-Origin), wie sind Frontend-Ordner und i18n-Bibliothek gewählt; im Entwicklungsmodus soll kein CORS-Sonderweg nötig sein, der später bleibt.

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
