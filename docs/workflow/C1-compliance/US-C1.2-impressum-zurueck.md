# US-C1.2: Vom Impressum zurueckkehren

- **Status:** Done
- **Etappe:** C1 Compliance
- **Prioritaet:** Should - Auftraggeber 2026-12-16: Von der Anmeldeseite fuehrt das Impressum in eine Sackgasse, nur die Zurueck-Taste des Browsers hilft.
- **Abhaengigkeiten:** US-C1.1
- **Groesse:** klein (Musterwiederholung `BackLink`, kein neues Recht, keine neue SQL-Art; Frontend und Rauchtest in einem Auftrag)
- **Parallelisierbar mit:** keine (Sprachdatei, `c1-impressum.mjs`)

## Story

Als Besucher (angemeldet oder nicht) moechte ich vom Impressum auf einem sichtbaren Weg dorthin zurueck, wo ich herkam, damit ich nicht auf die Zurueck-Taste des Browsers angewiesen bin.

## Scope

- IN: Link oberhalb der Ueberschrift der Impressumsseite (Komponente `BackLink`): "Zurück" fuehrt auf die vorige Seite der Anwendung, wenn es eine gibt; sonst (Direktaufruf, neuer Tab, Neuladen als erster Eintrag) "Zur Startseite" (`/`, abgemeldet weiter zur Anmeldung); Texte per i18n; Tests; Rauchtest-Schritte.
- OUT: Kopfzeile oder Logo fuer Abgemeldete auf dem Impressum; Rueck-Link in der Online-Doku (eigener Tab, bewusst nicht Teil dieser Story).

## Gilt

`S-I18N`, `S-A11Y`, `S-FOKUS-SEITENWECHSEL` (Fokus bleibt auf der `h1`, der Link steht davor). `S-AUTH` gilt nicht (oeffentliche Seite).

## Eigene Akzeptanzkriterien (nur Abweichungen und Fachverhalten)

- **AC1 - Zurueck zur Anmeldung:** Given ein Besucher oeffnet das Impressum ueber den Fussbereich der Anmeldeseite, When er "Zurück" waehlt, Then sieht er wieder die Anmeldeseite (`/login`).
- **AC2 - Zurueck angemeldet:** Given ein angemeldeter Benutzer oeffnet das Impressum von "Mein Konto" aus, When er "Zurück" waehlt, Then sieht er wieder "Mein Konto".
- **AC3 - Direktaufruf:** Given ein Besucher ruft `/impressum` direkt auf (keine vorige Seite der Anwendung), Then heisst der Link "Zur Startseite" (nicht "Zurück") und fuehrt abgemeldet zur Anmeldung.
- **AC4 - Kein Abfangen bei Sonderklicks:** Given Strg-, Umschalt- oder Mittelklick auf den Link, Then wird die Navigation nicht abgefangen (neuer Tab zeigt `/`).
- **AC5 - 320 px:** Given ein Fenster von 320 px Breite, Then steht der Link innerhalb des Fensters, mindestens 44 px hoch, ueber der Ueberschrift, ohne waagerechten Ueberlauf.

## Pruefung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T1 | `router.test.tsx › fuehrt anonym vom Impressum mit "Zurück" wieder zur Anmeldung` | ✔ |
| AC1, AC2 (Browser) | T4 | Rauchtest: `C1-US-C1.2 anonym Zurueck vom Impressum fuehrt zur Anmeldung` | ✔ |
| AC2 | T1 | `router.test.tsx › fuehrt angemeldet vom Impressum mit "Zurück" auf die vorige Seite` | ✔ |
| AC3 | T1, T4 | `ImprintPage.test.tsx › bietet beim Direktaufruf ... Zur Startseite`; `router.test.tsx › bietet beim anonymen Direktaufruf "Zur Startseite" an ...`; Rauchtest: `C1-US-C1.2 anonym Direktaufruf bietet Zur Startseite an` | ✔ |
| AC4 | n. p. | Sonderklicks leitet React Router nicht um, der Code laesst sie unberuehrt (`plainClick`); kein eigener Test | n. p. |
| AC5 | T4 | Rauchtest: `C1-US-C1.2 anonym 320 px: Rueck-Link sichtbar ohne Ueberlauf` | ✔ |
| S-I18N | T1 | `i18n.test.ts › enthält alle Texte für Footer und Impressum` (feste Schluessel `back`, `toStart`; JSX ohne Klartext) | ✔ |
| S-A11Y | T1 | `ImprintPage.test.tsx › zeigt die zentralen Anbieterangaben ...` (axe) | ✔ |

Gegenprobe (Schutz = die Erkennung "kam aus der Anwendung"): `cameFromApp` fest auf `false` gesetzt, `router.test.tsx` rot an `Unable to find an accessible element with the role "link" and name "Zurück"` (beide Zurueck-Tests); Original per Hash wiederhergestellt.

## Annahmen und offene Fragen

- Die Erkennung "gibt es eine vorige Seite der Anwendung" nutzt den Schluessel des Router-Eintrags (`location.key !== 'default'`). Nach Neuladen innerhalb derselben Browsersitzung bleibt der Schluessel erhalten; "Zurück" springt dann zur vorigen Seite derselben Sitzung.
- Verlinkung im Fussbereich unveraendert; kein Rueck-Link fuer die Online-Doku (Entscheidung Auftraggeber 2026-12-16: nur Impressum).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| In Progress (**Beginn**) | 2026-12-16 | Auftrag des Auftraggebers |
| Done (**Commit**) | 2026-12-16 | Tests: Frontend 908/908; Rauchtest-Teillauf C1-US-C1.2 anonym 3/3, C1-US-C1.1 angemeldet 1/1; Gegenprobe belegt; Volllauf einmal je Welle (steht aus) |
