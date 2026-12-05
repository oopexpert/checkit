# US-0.3: Statusseite im Frontend mit Sprachdateien (i18n)

- **Status:** Done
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

## Verifikation

Stand 2026-12-05. Befehle (je im Ordner `frontend/`): `npm ci` (0 Schwachstellen), `npm run typecheck`, `npm test` (`vitest run`: **66 Tests in 4 Dateien grün** – `StatusPage.test.tsx` 25, `health.test.ts` 15, `styles.test.ts` 22, `i18n.test.ts` 4; keine Warnungen auf stderr), `npm run build` (grün, `dist/` ca. 382 kB JS / 3,6 kB CSS).

Rauchtest im echten Browser (nicht Teil der Testsuite): Compose-DB (`docker compose up -d --wait db`), Backend-Jar im Hintergrund (Port 18080), Vite-Dev (Port 5173, Proxy `/api`), Chrome headless per DevTools-Protokoll mit Viewport 1280/640/320/160 px. Alle Prozesse wurden danach beendet, `docker compose down` (ohne `-v`) lief, fremde Container (`aitest-db-1`) blieben unberührt. Die Messwerte stammen aus den Läufen mit allen drei Zuständen.

| AC | Beleg | Ergebnis |
|---|---|---|
| AC1 | Test „zeigt Hauptüberschrift sowie Backend und Datenbank mit ok" (h1 „Systemstatus", „Backend: ok", „Datenbank: ok"). Browser gegen echten Stack über den Vite-Proxy: `GET /api/health` → 200 `{"status":"ok",…}`; Seite zeigte beide Zeilen auf Deutsch. | **Erfüllt** |
| AC2 | Test mit 503-Antwort: „Datenbank: nicht erreichbar", SVG-Symbol `data-symbol="unreachable"` (`aria-hidden`) neben anderem Symbol der ok-Zeile, Text ohne „503/exception/stack/error". Browser mit echt gestoppter DB: Proxy 503, Seite zeigte „Backend: ok" und „Datenbank: nicht erreichbar" (Screenshot gesichtet: rotes Kreuz plus Text). | **Erfüllt** |
| AC3 | Tests: Netzwerkfehler, 502 mit HTML-Körper, Zeitüberschreitung (Fake-Timer, 8 s) → „Backend: nicht erreichbar", „Datenbank: unbekannt", Fragezeichen-Symbol, kein technischer Text. `health.test.ts` prüft Parser (ungültige Körper, andere Statuscodes, Abbruch). Browser mit gestopptem Backend (Proxy liefert 502): beide Zeilen wie gefordert. | **Erfüllt** |
| AC4 | Tests: „Status wird geladen…" während des Abrufs, `aria-busy`, Live-Region `role="status"`/`aria-live="polite"` leer, danach „Status aktualisiert. Backend: ok. Datenbank: ok."; Ergebniscontainer bleibt dasselbe Element. Browser-Messung: Höhe von `.status-results` im Ladezustand und im Ergebniszustand jeweils 168 px (Breiten 320–1280 px), Button-Position unverändert (Lauf mit DB-Ausfall: Ladezustand erfasst, Layout identisch). Grenze: bei 160 px (extremer Zoom) umbrechen die Texte so stark, dass der reservierte Platz überschritten wird (200–296 px). **Die tatsächliche Ansage durch einen Screenreader wurde nicht geprüft** (durch Auftraggeber zu bestätigen). | **Erfüllt** (Screenreader offen) |
| AC5 | Tests: Klick löst genau einen weiteren Abruf aus, Button währenddessen `disabled`, zweiter Klick löst nichts aus, `document.activeElement` bleibt der Button (auch wenn der Browser den Fokus beim Sperren verliert: Fokus-Rückgabe getestet); Folge 503 → 200 zeigt „Datenbank: ok" ohne Neuladen und mit Ansage; Position des Buttons vor den Ergebnissen in jedem Zustand. Der Klick im echten Browser samt DB-Neustart wurde nicht durchgespielt (nur Mock-Tests plus Einzelabrufe im Browser); gehört zur Demo in US-0.4. | **Erfüllt** (automatisch) |
| AC6 | `i18n.test.ts`: in allen `.tsx`/`.ts` kein JSX-Text und keine festen Textattribute, jeder Schlüssel von `de.json` wird verwendet. `StatusPage.test.tsx`: zusätzliche Testsprache `xx` wirkt ohne Komponentenänderung (Überschrift, Zustände, `document.title`, `lang="xx"`, Rückfall auf Deutsch für fehlende Schlüssel); Standard `de` (`Systemstatus – CheckIt`, `lang="de"`); unbekannte Browsersprache (fr) fällt auf Deutsch zurück; Browsersprache wird erkannt. `index.html` trägt `lang="de"` und Titel „CheckIt" als Vorbelegung bis zum Rendern. | **Erfüllt** |
| AC7 | Browser-Messung (Chrome headless): `scrollWidth == clientWidth` bei 1280, 640, 320 und 160 px Viewportbreite in allen drei Zuständen, also kein horizontaler Seitenscroll; 320 CSS-px entsprechen 400 % Zoom auf 1280 px, 160 px gehen darüber hinaus. Alle Inhalte (Überschrift, Button, Zeilen, Zeitangabe) vorhanden und umbrechend. Button 44 px hoch (Soll ≥ 24 px, Ziel 44 px, auch `styles.test.ts`). Bei 160 px wird mitten im Wort umgebrochen (`overflow-wrap: anywhere`; nur extremer Grenzfall). Echte Geräte, Touch und Zoom über Browseroberfläche nicht geprüft. | **Erfüllt** (Gerätetest durch Auftraggeber zu bestätigen) |
| AC8 | Tests: genau eine `h1` in allen Zuständen, Landmarke `main`, Button per `Tab` erster Fokus und per Enter bedienbar, `axe-core` ohne Verstöße in Laden/ok/Datenbank/Backend-Ausfall (Kontrastregel in jsdom nicht möglich). `styles.test.ts`: Fokusring über `:focus-visible` (3 px, kein `outline: none`), `prefers-reduced-motion` beachtet. **Kontraste rechnerisch** (WCAG-Formel, aus `tokens.css` gelesen): Text/Hintergrund 15,96:1; Text/Fläche 14,47:1; Hinweistext 8,15:1 bzw. 7,39:1 (auch deaktivierter Button); Buttontext 6,67:1 (Hover 9,58:1); Button-Rand 6,67:1; Rand deaktivierter Button 4,56:1; Fokusring 10,84:1 bzw. 9,83:1; Symbole auf Fläche 6,14/5,93/5,76:1; Haken/Kreuz in Symbolen 6,78/6,54/6,36:1. Alle über 4,5:1 (Text) bzw. 3:1 (Bedienelemente). Nicht geprüft: sichtbarer Fokusring am echten Bildschirm, Bildschirmleser, Systemmodus „Hoher Kontrast". | **Erfüllt** (Sichtprüfung des Fokus durch Auftraggeber zu bestätigen) |
| AC9 | Test: „Systemstatus" kommt im sichtbaren Inhalt genau einmal vor (Live-Region ausgenommen, da nur für Hilfstechnologien); jede Zeile beginnt mit Bezugswort („Backend: …"/„Datenbank: …"); kein freistehendes „ok/nicht erreichbar/unbekannt". Es gibt keine Eyebrow, keinen Untertitel und keine zweite Überschrift. | **Erfüllt** |
| AC10 | `npm ci`, `npm run typecheck`, `npm test`, `npm run build` ohne Fehler (siehe oben); Beispieltests für Laden, ok, Datenbank ausgefallen, Backend nicht erreichbar mit ersetztem `fetch`. | **Erfüllt** |
| AC11 | Tests: „Zuletzt geprüft: {{time}}" über `Intl.DateTimeFormat(navigator.language, { timeStyle: 'medium' })`; mit `en-US` (PM-Format) und `de-DE` (15:04:05) unterschiedliche Ergebnisse, keine festen Muster. | **Erfüllt** |

Abweichungen und Hinweise:
- Zusätzlich zum Design: Zeile „Zuletzt geprüft" (optional laut Design 5.2), Live-Ansage „Status aktualisiert. …" (Schlüssel `status.announcement`), `useDocumentTitle`, `formatTime`.
- Die Routen `/` und `*` leiten per `<Navigate replace>` statt per Loader auf `/status` (Loader ohne Element erzeugte Warnungen in React Router).
- Fremdbezeichner „Backend"/„Datenbank" stehen nur hier (dokumentierte Produktentscheidung, siehe Annahmen).
- Nicht geprüft (ehrlich): Bildschirmleser-Ausgabe, echte Geräte/Touch, Firefox/Safari, Sichtprüfung der Fokusdarstellung, vollständiger Klick-Durchlauf mit DB-Neustart im Browser, Docker-Image/nginx des Frontends (US-0.4).

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
| 2026-12-05 | Done | Umgesetzt (Frontend-Entwickler): `frontend/` (Vite, React 19, TypeScript 7, i18next) mit Statusseite, de.json, Tokens-CSS und 66 Tests; `npm ci`/`typecheck`/`test`/`build` grün; Rauchtest mit echtem Stack und Chrome headless (Layout 160–1280 px); AC1–AC11 belegt, manuelle Restpunkte (Screenreader, Gerätetest, Fokus-Sichtprüfung) beim Auftraggeber zu bestätigen; Commit durch den Orchestrator |
