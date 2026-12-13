# US-4.34: Logo ersetzt Markentext und Navigationspunkt „Start“, Anmeldeseite mit Logo

> Wunsch des Auftraggebers (2026-12-13). Nur Frontend, klein. Logo-Datei: `frontend/checkit-logo.webp` (2048 × 512 Pixel, 401 KB, Seitenverhältnis 4:1).

- **Status:** Done
- **Etappe:** E4 Prüfung durchführen, Nachlauf (Bedienung)
- **Priorität:** Should - Wiedererkennbare Marke, ein Navigationspunkt weniger.
- **Abhängigkeiten:** keine
- **Größe:** klein (nur Frontend, Muster-Anpassung vorhandener Bildschirme, kein neues Recht, kein neues Interaktionsmuster; Rauchtest: bestehende Schritte anpassen plus ein kurzer Zusatzschritt; Budget 30 Minuten)
- **Parallelisierbar mit:** keine (Konfliktstellen: Sprachdatei, `AppFrame.tsx`, `smoke`-Abschnitte)

## Story

Als Benutzer möchte ich das CheckIt-Logo oben links sehen und darüber zur Startseite gelangen, und auf der Anmeldeseite das Logo über dem Formular sehen, damit die Oberfläche übersichtlicher und wiedererkennbar ist.

## Scope

- IN:
  - Das Logo ersetzt den Text „CheckIt“ (`app.name`) im Kopfbereich (`AppFrame.tsx`, `.app-brand`). Es ist der Link zur Startseite `/`.
  - Der Navigationspunkt „Start“ (mit Haus-Symbol) entfällt; der Schlüssel `app.start` entfällt.
  - Anmeldeseite: Das Logo steht zentriert über dem Formular (kein Link, weil `/` anonym nicht erreichbar ist).
  - Anmeldeseite: Die sichtbare Überschrift „Anmelden“ entfällt (bleibt als visuell verborgene `h1` bestehen, siehe AC4) und der Hinweis zur zeitweisen Sperre (`auth.login.lockoutHint`, `#login-lockout`, `aria-describedby`-Bezug darauf) entfällt ersatzlos.
  - Das Logo wird auf Anzeigegröße verkleinert (Höhe im Kopfbereich ca. 40 px, 2×-Variante für hochauflösende Bildschirme); die Originaldatei mit 401 KB wird nicht ausgeliefert. Ablage unter `frontend/src/assets/`, Import über Vite.
  - Rauchtest-Skript: alte Texte und Selektoren („Start“ in `nav a`, sichtbare Anmelde-Überschrift) anpassen (siehe `AGENTS.md`, Lehren E4 Abnahme (2)).
- OUT: Favicon, Seitentitel (`index.html`, `documentTitle`) und Titel der Startseite („Willkommen bei CheckIt“) bleiben unverändert.

## Gilt

`S-I18N` (neue Schlüssel für den zugänglichen Namen des Logo-Links), `S-A11Y` (Logo mit Textalternative, Tastaturbedienung, Fokussichtbarkeit), `S-FOKUS-SEITENWECHSEL` (Fokus nach Anmeldung auf `h1`; Anmeldeseite behält `h1`).

## Eigene Akzeptanzkriterien

- **AC1 - Logo als Start:** Given ein angemeldeter Benutzer, When er den Kopfbereich ansieht, Then sieht er das Logo links, keinen Text „CheckIt“ und keinen Navigationspunkt „Start“; Then führt ein Klick oder Enter auf das Logo zur Startseite `/`.
- **AC2 - Zugänglicher Name:** Given das Logo im Kopfbereich, Then hat der Link einen zugänglichen Namen aus der Sprachdatei (z. B. „CheckIt – zur Startseite“), das Bild selbst hat ein leeres `alt`, und der Link trägt `aria-current="page"` auf der Startseite.
- **AC3 - Anmeldeseite:** Given die Anmeldeseite, Then steht das Logo zentriert über dem Formular, ist kein Link, und hat als Bild den zugänglichen Namen „CheckIt“; der Hinweis zur zeitweisen Sperre ist nicht mehr vorhanden.
- **AC4 - Überschrift bleibt für Hilfstechnik:** Given die Anmeldeseite, Then existiert weiterhin genau eine `h1` „Anmelden“, visuell verborgen (vorhandene Klasse `visually-hidden`), und erhält beim Laden den Fokus; Then steht in der Oberfläche kein sichtbarer Text „Anmelden“ außer der Schaltfläche.
- **AC5 - Keine Layoutverschiebung, 320 px:** Given eine Breite von 320 px, Then passen Logo und Konto-Menü in den Kopfbereich ohne horizontales Scrollen; das Bild reserviert seine Größe (Breite und Höhe gesetzt), damit beim Laden nichts springt.
- **AC6 - Leere Navigation:** Given ein Benutzer ohne Rechte außer Startseite (z. B. Prüfer), Then enthält die Navigation nur seine Punkte; ein leeres `nav` wird nicht ausgegeben, wenn kein Punkt übrig ist.
- **AC7 - Erzwungener Passwortwechsel:** Given `passwordChangeRequired`, Then bleibt der Kopfbereich ohne Logo-Link und Navigation wie bisher (nur Konto-Menü); die Seite zeigt weiterhin keinen Weg zur Startseite.

## Prüfung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1, AC2, AC7 | T1 | `AppFrame.test.tsx` (Logo-Link `href="/"`, kein „Start“, `aria-current`, Fall `passwordChangeRequired`) | geprüft |
| AC3, AC4 | T1 | `LoginPage.test.tsx` (Bild mit Namen, kein Link, kein Sperrhinweis, `h1` verborgen und fokussiert) | geprüft |
| AC5 | T4 | Rauchtest: Schritt „Logo 320 px“ (kein horizontales Scrollen, Anmeldeseite und Kopfbereich) | geprüft |
| AC1, AC3 | T4 | Rauchtest: Schritt „Logo als Start“ (echter Mausklick auf das Logo von `/account` zur Startseite) | geprüft |
| AC6 | T1 | `AppFrame.test.tsx` (Navigation ohne Punkte) | geprüft |
| S-I18N | T1 | bestehender Sprachdatei-Test (keine ungenutzten/fehlenden Schlüssel) | geprüft |
| S-A11Y | T1 | `AppFrame.test.tsx`/`LoginPage.test.tsx` (Textalternative, leeres `alt`, Linkname; kein eigener axe-Lauf für die Anmeldeseite) | geprüft |
| S-FOKUS-SEITENWECHSEL | T1 | `LoginPage.test.tsx` > Fokus auf `h1` nach Laden | geprüft |

## Annahmen und offene Fragen

- Annahme: Die `h1` der Anmeldeseite bleibt visuell verborgen bestehen (Auftraggeber wünscht keinen sichtbaren Text „Anmelden“); Fokusziel nach Seitenwechsel und Hilfstechnik sind damit unverändert.
- Annahme: Der Hinweis zur Sperre entfällt vollständig (kein Ersatz, keine Verlagerung in die Fehlermeldung). Die fachliche Sperre selbst bleibt unberührt.
- Annahme: Die Verkleinerung kann mit dem Werkzeug erfolgen, das der Entwickler vorfindet (z. B. `sharp` über `npx` ohne Aufnahme in `package.json`, oder Chrome headless/Canvas); Ergebnis als `.webp` in `src/assets/`.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-13 11:37 | Auftrag des Auftraggebers |
| In Progress (**Beginn**) | 2026-12-13 11:38 | Entwicklerauftrag Frontend und Rauchtest in einem (Größe klein) |
| Done (**Commit**) | 2026-12-13 12:28 | Zeit laut `git log` (Zeit vor dem Commit gemessen); Volllauf 281/281 (`us434-volllauf-4.txt`) |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Beginn 11:38) | ca. 50 Minuten (davon ca. 15 Minuten Entwickler, ca. 35 Minuten Volllaufdiagnose) |
| Eigene AC | 7 |
| Standardkriterien (Kennungen unter "Gilt") | 3 |
| Agentenübergaben | 1 (ein Entwicklerauftrag, Frontend und Rauchtest) |
| Im Browser gefundene Mängel | 1: Rauchtest-Gesamtlauf rot wegen `process.exit` im Gesundheitsabfrage-Aufruf (Node 24 auf Windows stürzt mit 0xC0000409 ab); Fehler stand schon vorher in `scripts/smoke/lib/data.mjs`, nicht in der Story; behoben (`process.exitCode`) |
| In der Sandbox/Komponententests gefundene Mängel vor dem Browser | 2: veraltete „Start“-Assertions in Tests; zu weite Formular-Assertion |
| Läufe | Frontend komplett 822/822 (`us434-full-tests-final.log`); Rauchtest-Teillauf 2/2; Volllauf 4 (3 rot wegen Gesundheitsabfrage bzw. Job-Umgebung, 1 grün 281/281) |
| Nicht committet | Original `frontend/checkit-logo.webp` (401 KB) bleibt ungetrackt; abgeleitete Varianten liegen in `frontend/src/assets/` |