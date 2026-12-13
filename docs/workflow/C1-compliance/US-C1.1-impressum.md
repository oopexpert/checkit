# US-C1.1: Impressum erreichbar machen

- **Status:** Done
- **Etappe:** C1 Compliance
- **Prioritaet:** Must - die Seite ist oeffentlich erreichbar (Auftraggeber 2026-12-13: Impressum umsetzen)
- **Abhaengigkeiten:** keine
- **Groesse:** gross (neues Muster: Fussbereich auf jeder Seite; Frontend und Rauchtest-Abschnitt in einem Auftrag, Volllauf durch den Orchestrator)
- **Parallelisierbar mit:** keine (Routen, Sprachdatei, Rahmen)

## Story

Als Besucher (angemeldet oder nicht) moechte ich von jeder Seite aus das Impressum erreichen, damit ich weiss, wer die Anwendung betreibt und wie ich ihn kontaktiere.

## Scope

- IN: Route `/impressum` ohne Anmeldung; Fussbereich mit Link "Impressum" auf jeder Seite (Anmeldung, Status, Passwort, angemeldete Seiten, Nicht-gefunden, Keine Berechtigung); Anbieterangaben zentral an einer Stelle; Texte ueber i18n; Rauchtest-Abschnitt.
- OUT: Datenschutzerklaerung, Cookie-Hinweis (zurueckgestellt, C1); Telefonnummer, Registereintrag, USt-IdNr. (nicht vorhanden, Anbieter ist eine Privatperson, Variante A); Backend-Aenderungen.

## Angaben (vom Auftraggeber, 2026-12-13)

Anbieter: Arne Lewinski, St. Ingbert-Str. 6, 38116 Braunschweig; E-Mail: arne.lewinski@oop-expert.de. Ueberschrift "Impressum", Abschnitt "Angaben gemaess § 5 DDG" mit Name, Anschrift, Kontakt (E-Mail als `mailto:`-Link).

## Gilt

`S-I18N`, `S-A11Y`, `S-FOKUS-SEITENWECHSEL` (Fokus auf die `h1`, Seitentitel "Impressum"). `S-AUTH` gilt ausdruecklich NICHT: die Seite ist oeffentlich.

## Eigene Akzeptanzkriterien

- **AC1 - Anonym erreichbar:** Given ein nicht angemeldeter Besucher auf der Anmeldeseite, When er den Link "Impressum" im Fussbereich aktiviert, Then sieht er unter `/impressum` die Ueberschrift "Impressum" mit Name, Anschrift und E-Mail-Link, ohne zur Anmeldung geleitet zu werden.
- **AC2 - Angemeldet im Rahmen:** Given ein angemeldeter Benutzer, When er den Link im Fussbereich aktiviert, Then erscheint das Impressum im Anwendungsrahmen (Kopfzeile bleibt) und ein Zurueck fuehrt auf die vorige Seite.
- **AC3 - Fussbereich ueberall:** Given eine beliebige Seite (Anmeldung, Status, Passwort, angemeldete Seiten, Nicht-gefunden, Keine Berechtigung), When sie angezeigt wird, Then enthaelt sie genau einen Fussbereich mit genau einem Link "Impressum", der die Bedienung nicht verdeckt (auch bei 320 px und langen Seiten).
- **AC4 - Direktaufruf:** Given ein Besucher ruft `/impressum` direkt auf (neuer Tab, Neuladen), When die Seite laedt, Then wird das Impressum angezeigt (Server-Rueckfall auf die Anwendung).
- **AC5 - Zentrale Angaben:** Given die Anbieterangaben, When sie sich aendern, Then genuegt die Aenderung an EINER Stelle im Code (keine Kopie in Sprachdatei und Komponenten).
- **AC6 - Kein Datenabruf:** Given der Besucher oeffnet das Impressum, Then sendet die Seite keine Anfrage an das Backend.

## Pruefung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T1 | `router.test.tsx`: Impressum anonym per Footer-Link, ohne Login-Umleitung | `erreicht das Impressum anonym über den Footer ohne Umleitung zur Anmeldung` |
| AC2 | T1 | `router.test.tsx`: AppFrame, Kopfzeile und Zuruecknavigation | `stellt das öffentliche Impressum auch angemeldet im AppFrame dar` |
| AC3 | T1 | `router.test.tsx`: Footer genau einmal auf sieben Routen und verweigerter Route | `zeigt auf %s genau einen Fussbereich mit einem Impressumslink`; `zeigt auch auf einer verweigerten geschuetzten Route genau einen Fussbereich` |
| AC4 | T4 | Rauchtest: Direktaufruf `/impressum` | `C1-US-C1.1 Direktaufruf: Impressum ohne Anmeldung` |
| AC5 | T1 | `ImprintPage.test.tsx`: Werte aus `provider.ts` | `zeigt die zentralen Anbieterangaben und den E-Mail-Link` |
| AC6 | T1 | `ImprintPage.test.tsx`: kein Fetch beim Rendern | `zeigt die zentralen Anbieterangaben und den E-Mail-Link` |
| S-I18N | T1 | `i18n.test.ts`: Footer-/Impressumsschluessel, Nutzung aller deutschen Eintraege | `enthält alle Texte für Footer und Impressum`; `jeder Schluessel der deutschen Sprachdatei wird im Code verwendet` |
| S-A11Y | T1/T4 | `ImprintPage.test.tsx` axe; Rauchtest: Tab, Fokus, 320 px | `zeigt die zentralen Anbieterangaben und den E-Mail-Link`; `C1-US-C1.1 Tastatur: Footer-Link erreichbar`; `C1-US-C1.1 320 px: Footer ohne Ueberlauf oder Ueberdeckung` |
| S-FOKUS-SEITENWECHSEL | T4 | Rauchtest: Fokus und Titel nach Klick | `C1-US-C1.1 anonym: Footer-Link, Inhalt und Fokus` |

## Messung

- Zeit bis Abgabe: ca. 20 Minuten ab erster gemessener Pruefung (2026-12-13 14:44 bis 15:04; nicht als Commitzeit zu verstehen).
- Rauchtest-Teillaeufe: 6 (vier Diagnose-/Korrekturlaeufe und zwei gruene Laeufe; jeweils fuenf Story-Schritte).
- In der Sandbox gefundene Maengel: 0 (keine Sandbox-Szenarien in dieser Story).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-13 14:35 | Angaben vom Auftraggeber, Variante A (Privatperson) |
| In Progress (**Beginn**) | 2026-12-13 14:40 | Auftrag an Frontend-Entwickler |
| Done (**Commit**) | siehe `git log --grep="US-C1.1"` | Volllauf 286/286 (Altlauf 187, Datenabschnitte 92, davon 5 Schritte dieser Story); Frontend 839/839 |

## Befunde und Nachtrag

- **Volllauf 1 rot (Altlauf, `US-2.34`):** Der Fussbereich war ein `<nav>`; der Altlauf prueft beim Pflichtwechsel des Passworts "keine Navigation" (`nav a`) und fand den Impressumslink. Die Textsuche des Entwicklers nach Footer/Linkzaehlen hatte das nicht erfasst. Behebung: Fussbereich ohne `<nav>` (`<footer>` mit einem Link), Test `LegalFooter.test.tsx` (kein Navigationsbereich, ein Link). Ein Teillauf haette den Fehler nicht gezeigt, weil der Abschnitt dort nach `US-2.34` liegt.
- **Rauchtest-Abschnitt** laeuft im Volllauf als letzter Abschnitt (Administrator fuer den angemeldeten Schritt) und im Teillauf (`--only "C1-US-C1.1"`, Konto `ben`); die Vorbereitung steht im ersten Schritt, damit andere Teillaeufe nichts davon ausfuehren.
- **Mitgeliefert (Auftraggeber, 2026-12-13):** Mandant "umbenennen" heisst jetzt "bearbeiten" (Seitentitel, Ueberschrift, Link und Zugriffsname, Speichern-Knopf "Speichern", Wartetext "Mandant wird gespeichert..."; Markierung "Umbenannt" in der Liste und Code-Bezeichner `rename` bleiben). Altlauf-Abschnitt `einleitung-e2-mandanten.mjs` angepasst.
