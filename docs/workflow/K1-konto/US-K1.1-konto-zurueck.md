# US-K1.1: Von "Mein Konto" zur vorigen Seite zurueckkehren

- **Status:** Done
- **Etappe:** K1 Konto
- **Prioritaet:** Should - "Mein Konto" ist eine Sackgasse; nur die Zurueck-Taste des Browsers hilft (Auftraggeber 2026-12-20)
- **Abhaengigkeiten:** US-C1.2 (Muster `BackLink`, vorige Seite per Browser-Verlauf)
- **Groesse:** klein (Musterwiederholung, kein neues Recht, keine neue SQL-Art; Frontend und Rauchtest-Abschnitt in einem Auftrag)
- **Parallelisierbar mit:** keine (Sprachdateien)

## Story

Als angemeldeter Benutzer moechte ich auf "Mein Konto" auf einem sichtbaren Weg dorthin zurueck, wo ich herkam, damit ich nicht auf die Zurueck-Taste des Browsers angewiesen bin.

## Scope

- IN: Link oberhalb der Ueberschrift von `/account` (Komponente `BackLink`): "Zurueck" fuehrt auf die vorige Seite der Anwendung, wenn es eine gibt; sonst (Direktaufruf, neuer Tab, Neuladen als erster Eintrag) "Zur Startseite" (`/`); Texte in `de.json` und `en.json`; die Logik "kam aus der Anwendung / Sonderklick nicht abfangen" wird aus `ImprintPage.tsx` in einen gemeinsamen Baustein gezogen und von beiden Seiten genutzt (Verhalten des Impressums unveraendert); Tests; Rauchtest-Abschnitt.
- OUT: Rueck-Link auf `/password` (erzwungener Passwortwechsel); Aenderung des Benutzermenues; weitere Seiten.

## Gilt

`S-I18N`, `S-A11Y`, `S-FOKUS-SEITENWECHSEL` (der Fokus bleibt auf der `h1`, der Link steht davor). `S-AUTH` unveraendert (keine neue Route, kein Backend).

## Eigene Akzeptanzkriterien

- **AC1 - Zurueck zur vorigen Seite:** Given ein angemeldeter Benutzer oeffnet "Mein Konto" ueber das Benutzermenue von einer Seite der Anwendung (z. B. einer Mandantenuebersicht), When er "Zurueck" waehlt, Then sieht er genau diese Seite wieder (nicht pauschal die Startseite).
- **AC2 - Direktaufruf:** Given `/account` wird direkt aufgerufen (keine vorige Seite der Anwendung), Then heisst der Link "Zur Startseite" und fuehrt zu `/`.
- **AC3 - Kein Abfangen bei Sonderklicks:** Given Strg-, Umschalt-, Alt- oder Mittelklick auf den Link, Then wird die Navigation nicht abgefangen (Verhalten wie beim Impressum).
- **AC4 - Sprache und Passwort stoeren nicht:** Given der Benutzer wechselt auf der Seite die Sprache (Abschnitt "Sprache") oder aendert sein Passwort, When er danach "Zurueck" waehlt, Then fuehrt der Link weiter auf die Seite vor "Mein Konto" (diese Aktionen erzeugen keinen eigenen Verlaufseintrag); der Linktext folgt der gewaehlten Sprache.
- **AC5 - Reihenfolge und 320 px:** Given `/account` bei 320 px und 1100 px, Then steht der Link ueber der Ueberschrift, ist mindestens 44 px hoch, liegt innerhalb des Fensters ohne waagerechten Ueberlauf und ist mit Tab als erstes Element des Seiteninhalts erreichbar (nach Kopfzeile und Navigation).
- **AC6 - Impressum unveraendert:** Given der Baustein ist ausgelagert, Then verhalten sich "Zurueck"/"Zur Startseite" auf dem Impressum wie vorher (bestehende Tests und Rauchtest `C1-US-C1.2` unveraendert gruen).

## Pruefung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T1 + T4 | `router.test.tsx` > `US-K1.1 AC1: fuehrt von Mein Konto mit "Zurueck" auf die Seite, von der das Kontomenue geoeffnet wurde`; Rauchtest `K1 ben US-K1.1 AC1 Zurueck fuehrt vom Kontomenue-Besuch genau auf Meine Mandanten` | geprueft |
| AC2 | T1 + T4 | `router.test.tsx` > `US-K1.1 AC2: bietet beim Direktaufruf von /account "Zur Startseite" an ...`; `HistoryBackLink.test.tsx` > `bietet beim Direktaufruf "Zur Startseite" an ...`; Rauchtest `... AC2 Direktaufruf von /account ...` | geprueft |
| AC2 (Randfall) | T1 + T4 | `router.test.tsx` > `US-K1.1: ein Klick auf Mein Konto im Kontomenue auf /account aendert den Verlaufseintrag nicht`; Gegenstueck `... von einer anderen Seite navigiert weiter normal`; Rauchtest `... AC2 Direktaufruf: erneuter Klick auf Mein Konto im Menue laesst den Link bei Zur Startseite` (inkl. Neuladen; der Mangel war vor der Korrektur in jsdom und im Browser rot) | geprueft |
| AC3 | T1 | `HistoryBackLink.test.tsx` > `it.each` Strg, Umschalt, Alt, Meta, Mittelklick werden nicht abgefangen; einfacher Klick wird abgefangen | geprueft |
| AC4 | T1 + T4 | `router.test.tsx` > `US-K1.1 AC4: Sprachwechsel ... "Back" fuehrt weiter auf die Seite davor`; `PasswordPages.test.tsx` > `US-K1.1 AC4: die Passwortaenderung erzeugt keinen Verlaufseintrag ...` (axe); Rauchtest `... AC4 English: Link heisst Back ...` | geprueft |
| AC5 | T4 | Rauchtest `... AC5 320 px: Rueck-Link ueber der Ueberschrift, mindestens 44 px, ohne Seitenscroll`, `... AC5 Tastatur: Tab erreicht den Rueck-Link als erstes im Seiteninhalt, Enter fuehrt zurueck` | geprueft |
| AC6 | T1 + T4 | `ImprintPage.test.tsx` und Impressum-Tests in `router.test.tsx` unveraendert gruen; Rauchtest `C1-US-C1.2 anonym` 3/3 | geprueft |
| S-I18N | T1 | `locales.test.tsx` (Schluesselgleichheit de/en), `i18n.test.ts` (alle Schluessel verwendet, kein Rohtext) | geprueft |
| S-A11Y | T1 + T4 | axe in `router.test.tsx` (Direktaufruf) und `PasswordPages.test.tsx`; Rauchtest Tastatur und 320 px | geprueft (Screenreader/Zoom/Kontrast: Auftraggeber einmal je Etappe) |

Gegenproben (Orchestrator, Wrapper mit Hash-Wiederherstellung): Frontend 4 Mutationen (`cameFromApp` immer `false`, `navigate(-1)` -> `navigate('/')`, Strg-Schutz entfernt, Korrektur in `AppFrame.tsx` entfernt), alle rot an der erwarteten Assertion, Typecheck mit Mutation Exit 0. Rauchtest 5 verfaelschte Sollwerte (AC1 Linktext, AC5 Hoehe, AC2 Ziel, AC4 Linktext, AC2 Randfall nach Neuladen) je rot an genau der Assertion und mit frischer Basis wieder gruen; Altstand (`counterproof-old-state.ps1`) 1/7 rot.
## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-20 16:38 | Muster aus US-C1.2 uebernommen, keine Rueckfrage noetig |
| In Progress (**Beginn**) | 2026-12-20 16:40 | Auftrag vergeben |
| Done (**Commit**) | 2026-12-20 17:47 | Zeit laut `git log` (bf76303); die Story-Messung wurde in einem Folgecommit nachgetragen (Hilfsskript fehlgeschlagen, kein Amend) |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Beginn 16:40, Commit 17:47) | ca. 67 Minuten, davon ca. 25 Minuten Basisvergleich zu einem fremden Rot (siehe Befund unten) |
| Eigene AC | 6 |
| Standardkriterien (Kennungen unter "Gilt") | 3 |
| Agentenuebergaben | 4 (Auftrag und Rueckgabe; Folgeauftrag und Rueckgabe zum Randfall) |
| Im Browser gefundene Maengel | 1: erneuter Klick auf "Mein Konto" bei Direktaufruf ersetzt den Verlaufseintrag (Link "Zurueck" statt "Zur Startseite", `navigate(-1)` verliesse die Anwendung); behoben in `AppFrame.tsx`, mit eigenem Schritt belegt (rot vor, gruen nach der Korrektur) |
| In Komponententests gefundene Maengel vor dem Browser | 1: derselbe Randfall (Test in `router.test.tsx` war vor der Korrektur rot an der Pruefung des Verlaufsschluessels `default`) |
| Zeit je Phase | Frontend + Rauchtest-Abschnitt ca. 13 Min., Randfall ca. 25 Min., Gegenproben des Orchestrators ca. 12 Min. (4 Frontend-Mutationen, 5 Rauchtest-Sollwerte, Altstand), Volllaeufe 2 x ca. 9 Min., Basisvergleich ca. 25 Min. |
| Laufzahlen | Entwickler 12 Rauchtest-Teillaeufe; Orchestrator 5 gueltige Rauchtest-Gegenproben (je rot und gruen; eine mit falschem Praefix 0/0 ungueltig und wiederholt) und Altstand `1/7` rot; Volllauf 1 `Ergebnis: 354/355` (Vortest 8/8, Datenbasis 1/1, Datenabschnitte 345/346); Volllauf 2 (`-Scope data`) `Ergebnis: 346/347`; Basisvergleich (Kopie von HEAD 3e2fa0d ohne US-K1.1) `Ergebnis: 339/340`, selber roter Schritt; Frontend-Gesamtlauf `Test Files 96 passed (96)`, `Tests 1061 passed (1061)`, `VERIFY: GRUEN` |

## Befund ausserhalb der Story (kein Mangel von US-K1.1)

Im Docker-Volllauf ist `US-3.8 Fokus nach Loeschen auf der h1` (`sections/e3-qualitaetstyp-loeschen.mjs`) rot (Zeitlimit 10 s). Alle 7 neuen K1-Schritte und alle anderen Schritte sind gruen. Beleg, dass es nicht an dieser Story liegt: dieselbe Rotstelle in einer Kopie von `HEAD` (3e2fa0d, ohne US-K1.1) im selben Docker-Stack, `Ergebnis: 339/340`. In den Docker-Volllaeufen am selben Tag vor dem Commit der Sprachwahl (348/348 und 332/332) war der Schritt gruen. Der Schritt ist in der README (Abschnitt US-3.8) bereits als Rennbedingung beschrieben (Fokus-Aufruf im `requestAnimationFrame`, waehrend der Bestaetigungsdialog noch modal ist; im Vite-Dev-Stack rot, im Docker-Build bisher gruen). Ursache nicht geklaert; Vorschlag: eigene Story, in der `DeleteEntityAction` den Fokus erst nach dem Schliessen des Dialogs setzt.
