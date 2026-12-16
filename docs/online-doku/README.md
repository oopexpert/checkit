# CheckIt Online-Doku

Statische Anwender-Hilfe zu den Fachobjekten von CheckIt (Deutsch). Reines HTML und CSS, **ohne Skript, ohne Build-Schritt, ohne externe Ressourcen**.

**Die Seiten liegen in [`frontend/public/hilfe/`](../../frontend/public/hilfe/)** (einzige Kopie). Vite liefert `public/` im Dev-Server aus und kopiert es beim Build nach `frontend/dist/`; von dort gelangt es in das nginx-Image und über `deployment/pom.xml` als `static/hilfe/` in das Jar. In der Anwendung erreichen Sie die Doku über den Link **„Online-Doku“** im Fußbereich (neben „Impressum“, auch auf der Anmeldeseite); er öffnet `/hilfe/index.html` in einem neuen Tab. Ohne laufende Anwendung genügt ein Doppelklick auf `frontend/public/hilfe/index.html`.

Farben, Schrift, Abstände und Formen folgen den Design-Tokens der Anwendung (`frontend/src/styles/tokens.css`), das Logo ist das der Anwendung (`checkit-logo-160.webp` und `-320.webp`). Links oben das Logo, links die Navigation, rechts die Erklärung; auf schmalen Bildschirmen klappt die Navigation über die Schaltfläche „Menü“ auf.

## Seiten und Fachobjekte

Jedes Fachobjekt hat eine eigene, dauerhaft gültige Adresse unter `/hilfe/`. Die Dateinamen sind ASCII und klein geschrieben und ändern sich nicht; die Anwendung kann direkt darauf verlinken (zum Beispiel `/hilfe/pruefprofil.html`).

| Seite | Fachobjekt (UI) | Code-Bezeichner |
|---|---|---|
| `index.html` | Überblick, Zusammenhänge | – |
| `rollen.html` | Rollen und Rechte | `Administrator`, `Manager`, `Inspector` |
| `benutzer.html` | Benutzer | `User` |
| `mandant.html` | Mandant | `Client` |
| `pruefschema.html` | Prüfschema | `CheckSchema` |
| `kategorie.html` | Kategorie | `Category` |
| `pruefmerkmaltyp.html` | Prüfmerkmaltyp, Einheit | `CheckElementType`, `unit` |
| `pruefobjekt.html` | Prüfobjekt | `UnitUnderTest` |
| `zuordnung-gewichtung.html` | Zuordnung und Gewichtung | `CategorizedCheckElementType`, `importance` |
| `pruefmerkmal.html` | Prüfmerkmal, Standardmenge | `CheckElement`, `defaultQuantity` |
| `pruefprofil.html` | Prüfprofil | `CheckProfile` |
| `qualitaetsmerkmaltyp.html` | Qualitätsmerkmaltyp | `QualityElementType` |
| `qualitaetsmerkmal.html` | Qualitätsmerkmal | `QualityElement` |
| `notwendige-bewertungen.html` | Notwendige Bewertung, Nicht abgedecktes Prüfobjekt | `RequiredRating`, `UncoveredUnit` |
| `version-freigabe.html` | Version, Entwurf, Freigabe | `ProfileRelease` |
| `pruefung.html` | Prüfung | `Check` |
| `bewertung.html` | Bewertung, Menge, fehlende Bewertung | `Rating`, `quantity`, `MissingRating` |

Innerhalb einer Seite gibt es feste Anker: `#was` (Was ist das?), `#zusammenhang`, `#regeln`, `#wo` (Wo finde ich das in CheckIt?). Die Startseite hat `#weg`, `#aufbau`, `#einstieg`, `#themen`.

## Verlinken aus der Anwendung

- Als **normalen Link** (`<a href="/hilfe/pruefprofil.html" target="_blank" rel="noopener">`), nicht über den React-Router (`Link`), sonst behandelt der Router `/hilfe/...` als App-Route. Die Adresse des Fußbereich-Links steht als `DOCUMENTATION_URL` in `frontend/src/components/LegalFooter.tsx`.
- Immer auf eine **Datei** verlinken (`/hilfe/index.html`, `/hilfe/<seite>.html`), nicht auf `/hilfe/`: nginx (`try_files $uri /index.html`) und Javalin (SPA-Fallback in `StaticFrontend`) liefern für ein Verzeichnis ohne Dateinamen die App-Startseite. Soll `/hilfe/` funktionieren, braucht es dort eine Weiterleitung auf `/hilfe/index.html`.
- **Nicht einbetten:** Beide Server senden `frame-ancestors 'none'`. Die Doku lässt sich daher nicht in einem `iframe` der Anwendung anzeigen, nur als eigene Seite oder neuer Tab.
- Alle Verweise innerhalb der Doku sind relativ, kein Inline-Skript, kein Inline-Stil, keine `data:`-URLs, keine externen Hosts; das passt zur Content-Security-Policy (`default-src 'self'; img-src 'self' data:`).

## Pflege

- Neue Seite: Datei in `frontend/public/hilfe/` anlegen, in die Navigation **aller** Seiten aufnehmen (Markup ist je Seite wiederholt), `aria-current="page"` nur auf der eigenen Seite setzen, Eintrag in der Tabelle oben und auf der Startseite (`#themen`) ergänzen.
- Begriffe und Schaltflächentexte so schreiben wie in der Oberfläche (`frontend/src/i18n/locales/de.json`) und im Glossar (`docs/workflow/00-masterplan/strategy.md`, Abschnitt 11). Prüfmerkmaltypen sind die **Dinge**, die geprüft werden (Waschbecken, Toilette …), Qualitätsmerkmaltypen die **Aspekte** der Bewertung („sichtbar sauber“, „intakt“).
- Stand: Beschrieben ist das Verhalten nach Etappe E4 (Prüfung durchführen). Die Auswertung (Ergebnisformel, Excel-Berichte) gibt es noch nicht und ist deshalb nicht erklärt.
