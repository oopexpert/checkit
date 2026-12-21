# CheckIt Online-Doku

Statische Anwender-Hilfe zu den Fachobjekten von CheckIt, auf **Deutsch und Englisch**. Reines HTML und CSS, **ohne Skript, ohne Build-Schritt, ohne externe Ressourcen**.

**Die Seiten liegen in [`frontend/public/hilfe/`](../../frontend/public/hilfe/)**: Deutsch direkt dort, Englisch im Unterordner [`en/`](../../frontend/public/hilfe/en/). Gemeinsame Assets (CSS, Logo) liegen in `hilfe/assets/`. Vite liefert `public/` im Dev-Server aus und kopiert es beim Build nach `frontend/dist/`; von dort gelangt es in das nginx-Image und über `deployment/pom.xml` als `static/hilfe/` in das Jar. In der Anwendung erreichen Sie die Doku über den Link **„Online-Doku“** (englisch **„Online documentation“**) im Fußbereich (neben „Impressum“, auch auf der Anmeldeseite); er öffnet `/hilfe/index.html` bzw. `/hilfe/en/index.html` in einem neuen Tab. Ohne laufende Anwendung genügt ein Doppelklick auf `frontend/public/hilfe/index.html`.

Die Sprachfassung des Fußbereich-Links folgt der Oberflächensprache (`frontend/src/components/LegalFooter.tsx`, `documentationUrl`); jede Doku-Seite hat einen Sprachumschalter in der Seitenleiste und im `<head>` die Alternates `hreflang="de"`, `hreflang="en"` und `hreflang="x-default"` (Deutsch).

Farben, Schrift, Abstände und Formen folgen den Design-Tokens der Anwendung (`frontend/src/styles/tokens.css`), das Logo ist das der Anwendung (`checkit-logo-160.webp` und `-320.webp`). Links oben das Logo, links die Navigation, rechts die Erklärung; auf schmalen Bildschirmen klappt die Navigation über die Schaltfläche „Menü“ (englisch „Menu“) auf.

## Seiten und Fachobjekte

Jedes Fachobjekt hat eine eigene, dauerhaft gültige Adresse unter `/hilfe/` (Deutsch) bzw. `/hilfe/en/` (Englisch). Die Dateinamen sind ASCII und klein geschrieben und ändern sich nicht; die Anwendung kann direkt darauf verlinken (zum Beispiel `/hilfe/pruefprofil.html` oder `/hilfe/en/check-profile.html`).

| Deutsch | Englisch | Fachobjekt (UI) | Code-Bezeichner |
|---|---|---|---|
| `index.html` | `en/index.html` | Überblick, Zusammenhänge | – |
| `rollen.html` | `en/roles.html` | Rollen und Rechte | `Administrator`, `Manager`, `Inspector` |
| `benutzer.html` | `en/users.html` | Benutzer | `User` |
| `mandant.html` | `en/clients.html` | Mandant | `Client` |
| `pruefschema.html` | `en/check-schema.html` | Prüfschema | `CheckSchema` |
| `kategorie.html` | `en/category.html` | Kategorie | `Category` |
| `pruefmerkmaltyp.html` | `en/check-element-type.html` | Prüfmerkmaltyp, Einheit | `CheckElementType`, `unit` |
| `pruefobjekt.html` | `en/unit-under-test.html` | Prüfobjekt | `UnitUnderTest` |
| `zuordnung-gewichtung.html` | `en/assignment-weighting.html` | Zuordnung und Gewichtung | `CategorizedCheckElementType`, `importance` |
| `pruefmerkmal.html` | `en/check-element.html` | Prüfmerkmal, Standardmenge | `CheckElement`, `defaultQuantity` |
| `pruefprofil.html` | `en/check-profile.html` | Prüfprofil | `CheckProfile` |
| `qualitaetsmerkmaltyp.html` | `en/quality-element-type.html` | Qualitätsmerkmaltyp | `QualityElementType` |
| `qualitaetsmerkmal.html` | `en/quality-element.html` | Qualitätsmerkmal | `QualityElement` |
| `notwendige-bewertungen.html` | `en/required-ratings.html` | Notwendige Bewertung, Nicht abgedecktes Prüfobjekt | `RequiredRating`, `UncoveredUnit` |
| `version-freigabe.html` | `en/release-version.html` | Version, Entwurf, Freigabe | `ProfileRelease` |
| `pruefung.html` | `en/check.html` | Prüfung | `Check` |
| `bewertung.html` | `en/rating.html` | Bewertung, Menge, fehlende Bewertung | `Rating`, `quantity`, `MissingRating` |

Innerhalb einer Seite gibt es feste Anker: `#was` (Was ist das?), `#zusammenhang`, `#regeln`, `#wo` (Wo finde ich das in CheckIt?); englisch `#what`, `#context`, `#rules`, `#where`. Die Startseite hat `#weg`, `#aufbau`, `#einstieg`, `#themen`; englisch `#path`, `#structure`, `#start`, `#topics`. Der Hauptinhalt heißt deutsch `#inhalt`, englisch `#content`.

## Verlinken aus der Anwendung

- Als **normalen Link** (`<a href="/hilfe/pruefprofil.html" target="_blank" rel="noopener">`), nicht über den React-Router (`Link`), sonst behandelt der Router `/hilfe/...` als App-Route. Die Adressen je Sprache stehen in `documentationUrl` in `frontend/src/components/LegalFooter.tsx`.
- Immer auf eine **Datei** verlinken (`/hilfe/index.html`, `/hilfe/en/index.html`, `/hilfe/<seite>.html`), nicht auf `/hilfe/` oder `/hilfe/en/`: nginx (`try_files $uri /index.html`) und Javalin (SPA-Fallback in `StaticFrontend`) liefern für ein Verzeichnis ohne Dateinamen die App-Startseite. Soll das funktionieren, braucht es dort eine Weiterleitung auf die jeweilige `index.html`.
- **Nicht einbetten:** Beide Server senden `frame-ancestors 'none'`. Die Doku lässt sich daher nicht in einem `iframe` der Anwendung anzeigen, nur als eigene Seite oder neuer Tab.
- Alle Verweise innerhalb der Doku sind relativ, kein Inline-Skript, kein Inline-Stil, keine `data:`-URLs, keine externen Hosts; das passt zur Content-Security-Policy (`default-src 'self'; img-src 'self' data:`). Die englischen Seiten binden CSS und Logo über `../assets/` ein.

## Pflege

- Neue Seite: Datei in `frontend/public/hilfe/` anlegen, in die Navigation **aller** deutschen Seiten aufnehmen (Markup ist je Seite wiederholt), `aria-current="page"` nur auf der eigenen Seite setzen, Eintrag in der Tabelle oben und auf der Startseite (`#themen`) ergänzen; danach die englische Seite in `frontend/public/hilfe/en/` anlegen und in die Navigation **aller** englischen Seiten, die Seite in der Tabelle oben und in der englischen Startseite (`#topics`) ergänzen. Sprachumschalter (`<nav class="doku-lang">`) und `<link rel="alternate">` beider Sprachen auf die neuen Dateien erweitern. Die Zuordnung deutscher/englischer Dateiname steht in der Tabelle oben, im Sprachumschalter jeder Seite und in den `hreflang`-Alternates.
- Begriffe und Schaltflächentexte so schreiben wie in der Oberfläche (`frontend/src/i18n/locales/de.json` bzw. `en.json`) und im Glossar (`docs/workflow/00-masterplan/strategy.md`, Abschnitt 11). Englische Fachbegriffe: Client (Mandant), Check schema, Category, Check element type, Unit under test, Check element, Check profile, Quality element type, Quality element, Required ratings, Release, Check, Rating, Manager, Inspector, Associate. Prüfmerkmaltypen sind die **Dinge**, die geprüft werden (Waschbecken, Toilette …), Qualitätsmerkmaltypen die **Aspekte** der Bewertung („sichtbar sauber“, „intakt“).
- Stand: Beschrieben ist das Verhalten nach Etappe E4 (Prüfung durchführen). Die Auswertung (Ergebnisformel, Excel-Berichte) gibt es noch nicht und ist deshalb nicht erklärt.
