# US-I1.1: Sprache auf der Seite "Mein Konto" waehlen

- **Status:** Done
- **Etappe:** I1 Sprache (Folge von O8, Englisch ist als zweite Sprache eingebunden)
- **Prioritaet:** Should - Englisch ist seit Commit `39c9ad2` vorhanden, aber nur ueber die Browsersprache erreichbar; der Auftraggeber will die Sprache selbst waehlen (2026-12-20)
- **Abhaengigkeiten:** keine (Englisch, Sprachdateien, `textCompare` sind committet)
- **Groesse:** mittel (neues Muster: gespeicherte Sprachwahl; Frontend und Rauchtest-Abschnitt in getrennten Auftraegen, Volllauf durch den Orchestrator)
- **Parallelisierbar mit:** keine (Sprachdatei, Spracherkennung `i18n/index.ts`)

## Story

Als angemeldeter Benutzer moechte ich auf der Seite "Mein Konto" die Sprache der Oberflaeche waehlen (Deutsch oder English), damit ich die Anwendung unabhaengig von der Sprache meines Browsers in meiner Sprache nutze.

## Entscheidungen des Auftraggebers (2026-12-20)

| Entscheidung | Wert |
|---|---|
| Ort | Seite "Mein Konto" (nicht das Benutzermenue): Abschnitt "Sprache" zwischen Anmeldename und Passwort |
| Darstellung | Radioknoepfe, Sprachnamen in der eigenen Sprache ("Deutsch", "English") |
| Wirkung | sofort beim Waehlen, kein Speichern-Knopf |
| Speicherort (Annahme, vom Auftraggeber bestaetigt durch "Umsetzen") | Browser (`localStorage`), pro Geraet; kein Backend |
| Vorrang (Annahme) | gespeicherte Wahl, sonst Browsersprache (en-* = English), sonst Deutsch |

## Scope

- IN: Abschnitt "Sprache" auf `/account`; Sprachwechsel ohne Neuladen; Speicherung und Wiederherstellung der Wahl; Ansage des Wechsels fuer Screenreader; Texte in `de.json` und `en.json`.
- OUT: Umschalter auf Anmeldeseite, Impressum und beim erzwungenen Passwortwechsel (dort gilt Browsersprache bzw. gespeicherte Wahl); Speicherung am Server/Benutzerprofil; Abgleich zwischen mehreren Browser-Tabs; weitere Sprachen; sprachabhaengige Mengeneingabe (`lib/quantity.ts` akzeptiert nur das Dezimalkomma, Backlog O8); Aenderung des Benutzermenues.

## Gilt

`S-I18N` (beide Sprachdateien, Vollstaendigkeitstest `locales.test.tsx`), `S-A11Y` (axe, Tastatur, 320 px), `S-AUTH` (die Seite bleibt hinter der Anmeldung; keine Aenderung), `S-FOKUS-SEITENWECHSEL` (kein Ortswechsel: der Fokus bleibt auf dem gewaehlten Knopf).

## Eigene Akzeptanzkriterien

- **AC1 - Abschnitt sichtbar:** Given ein angemeldeter Benutzer auf `/account`, When die Seite erscheint, Then zeigt sie zwischen Anmeldename und Passwortabschnitt einen Abschnitt mit der Ueberschrift "Sprache" (Ebene h2) und einer Radiogruppe mit "Deutsch" und "English"; die aktuell aktive Sprache ist gewaehlt; die Gruppe hat einen sichtbaren Namen und einen kurzen Erklaertext.
- **AC2 - Sofortiger Wechsel:** Given die Oberflaeche ist Deutsch, When der Benutzer "English" waehlt (Mausklick oder Pfeiltaste), Then erscheinen ohne Neuladen und ohne Speichern-Knopf Ueberschrift, Beschriftungen und Menue auf Englisch ("My account"), der Dokumenttitel folgt, `lang` des Dokuments wird `en`, und der Fokus bleibt auf dem gewaehlten Radioknopf.
- **AC3 - Ansage:** Given ein Sprachwechsel, When er geschehen ist, Then meldet ein Statusbereich (`role=status`, in der NEUEN Sprache) "Sprache gewechselt zu English" bzw. "Sprache gewechselt zu Deutsch"; der Hinweis verschwindet nicht durch Fokuswechsel, er ist keine Fehlerzeile und kein Toast.
- **AC4 - Wahl bleibt:** Given der Benutzer hat English gewaehlt, When er die Seite neu laedt, sich abmeldet und wieder anmeldet oder den Browser neu startet (gleiches Browserprofil), Then ist die Oberflaeche weiter English, auch auf Anmeldeseite und Impressum.
- **AC5 - Vorrang und Rueckfall:** Given keine gespeicherte Wahl, When die Seite startet, Then gilt die Browsersprache (`en-*` = English, `de-*` und jede andere = Deutsch); Given eine gespeicherte Wahl, Then hat sie Vorrang vor der Browsersprache; Given ein ungueltiger gespeicherter Wert (z. B. `fr` oder Text ohne Bedeutung), Then wird er ignoriert und die Browsersprache bzw. Deutsch gilt, ohne Fehlermeldung.
- **AC6 - Speicher nicht verfuegbar:** Given der Browser verweigert den Speicher (Datenschutzmodus, Fehler beim Lesen oder Schreiben), When der Benutzer die Sprache wechselt, Then wechselt die Oberflaeche trotzdem fuer die laufende Sitzung, es erscheint keine Fehlermeldung und kein Absturz.
- **AC7 - Layout und Bedienung:** Given `/account` bei 320 px und bei 1100 px, Then gibt es keinen horizontalen Seitenscroll; die Radioknoepfe sind mit Tab erreichbar (eine Tabstopp-Stelle fuer die Gruppe), Pfeiltasten wechseln die Auswahl und damit die Sprache, der sichtbare Fokus ist erkennbar; beide Sprachnamen stehen in ihrer eigenen Sprache und wechseln nicht mit der Sprache.
- **AC8 - Sprachabhaengige Darstellung:** Given der Wechsel nach English, Then folgen Datumsangaben, Zahlen-/Pluralformen und Sortierung der aktiven Sprache (bestehende Mechanik `Intl`/`textCompare`; keine neue Logik, aber durch einen Test an einer Stelle belegt).

## Pruefung

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| AC1 | T1 + T4 | `LanguageSection.test.tsx` > Abschnitt, h2, Radiogruppe mit Namen und Beschreibung, aktive Sprache gewaehlt, axe; Rauchtest: `I1 ben US-I1.1 Mein Konto ueber das Kontomenue ...` | geprueft |
| AC2 | T1 + T4 | `LanguageSection.test.tsx` > AC2 Mausklick und AC2/AC7 Pfeiltasten (ohne Neuladen, Titel, `lang`, Fokus); Rauchtest: `... Klick auf English wechselt ohne Neuladen ...` | geprueft |
| AC3 | T1 + T4 | `LanguageSection.test.tsx` > AC3 dauerhafter Statusbereich in der neuen Sprache; Rauchtest: gleicher Schritt (Status "Language changed to English") | geprueft |
| AC4 | T1 + T4 | `LanguageSection.test.tsx` > AC4 Wahl wird geschrieben, neue Instanz startet in der Sprache; Rauchtest: `... Wahl bleibt nach Neuladen, Abmelden, Anmeldeseite, Impressum und erneuter Anmeldung` | geprueft |
| AC5 | T1 + T4 | `languageChoice.test.ts` > Vorrang gespeichert > Browser > Deutsch, acht ungueltige Werte; Rauchtest: `... ungueltiger Speichereintrag fr ...`, `... gespeicherte Wahl en hat Vorrang ...` | geprueft |
| AC6 | T1 | `LanguageSection.test.tsx` > AC6 Speicher wirft beim Lesen und Schreiben; `languageChoice.test.ts` > Lesen/Schreiben bei werfendem Speicher | geprueft |
| AC7 | T1 + T4 | `LanguageSection.test.tsx` > AC2/AC7 Tabstopp und Pfeiltasten, Eigennamen wechseln nicht; Rauchtest: `... Pfeiltaste links ...`, `... 320 px ...` | geprueft |
| AC8 | T1 | `LanguageSection.test.tsx` > AC8 Datum `20.12.2026` -> `12/20/2026`, Plural `2 Benutzer` -> `2 users` | geprueft |
| S-I18N | T1 | `locales.test.tsx` (Schluesselgleichheit de/en), `i18n.test.ts` (kein Rohtext, alle Schluessel verwendet) | geprueft |
| S-A11Y | T1 + T4 | axe in `LanguageSection.test.tsx`; Rauchtest Tastatur und 320 px | geprueft (Screenreader/Zoom/Kontrast: vom Auftraggeber einmal je Etappe) |
| S-AUTH | n. p. | unveraendert (keine neue Route, keine Backend-Aenderung) | n. p. |

## Annahmen und offene Fragen

- Die Sprachwahl liegt nur im Browser. Ein Wechsel des Geraets oder Browsers setzt auf Browsersprache zurueck. Ein Benutzerprofil am Server waere eine eigene Story.
- Der Speicher gilt als technisch notwendige, vom Benutzer gewollte Einstellung (kein Hinweis-Banner). Der Auftraggeber hat Datenschutzerklaerung/Cookie-Hinweis in C1 zurueckgestellt; die Einstellung enthaelt keine personenbezogenen Daten.
- Der Rauchtest-Browser ist fest `de-DE` (Commit `39c9ad2`); der neue Abschnitt stellt die Sprache am Ende auf Deutsch zurueck, damit folgende Abschnitte deutsch bleiben.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Ready | 2026-12-20 15:24 | Entscheidungen des Auftraggebers eingetragen |
| In Progress (**Beginn**) | 2026-12-20 15:27 | Frontend-Auftrag vergeben |
| Done (**Commit**) | 2026-12-20 16:03 | Zeit unmittelbar vor dem Commit (Story-Datei steht im Commit); Messung unten ausgefuellt |

## Messung

| Messgroesse | Wert |
|---|---|
| Zeit bis Commit (Beginn 15:25 Auftrag Frontend, Commit 16:03) | ca. 38 Minuten (ohne Unterbrechung) |
| Eigene AC | 8 |
| Standardkriterien (Kennungen unter "Gilt") | 4 |
| Agentenuebergaben | 4 (Frontend: Auftrag und Rueckgabe, Rauchtest-Abschnitt: Auftrag und Rueckgabe) |
| Im Browser gefundene Maengel | 0 |
| In Komponententests gefundene Maengel vor dem Browser | 0 (Entwicklerbericht; Mutationen des Orchestrators: 7 von 7 rot an der erwarteten Assertion) |
| Zeit je Phase | Frontend 8 Min. (15:25 bis 15:33), Rauchtest-Abschnitt 6 Min. (15:36 bis 15:42), Gegenproben des Orchestrators 7 Min. (15:43 bis 15:50), Volllauf 8 Min. (15:51 bis 16:00, Laufzeit 461864 ms) |
| Laufzahlen: Rauchtest-Teillaeufe, Volllauf | Entwickler 6 Teillaeufe (alle gruen); Orchestrator 5 Gegenproben je rot und gruen, 1 Vergleich mit altem Frontend-Stand (0/8, rot); 1 Volllauf `Ergebnis: 348/348 Schritte OK` (Vortest 8/8, Datenbasis 1/1, Datenabschnitte 339/339) |
| Frontend-Gesamtlauf | `Test Files 95 passed (95)`, `Tests 1046 passed (1046)`, `VERIFY: GRUEN` (Entwicklerlauf `beleg-i11.txt`) |
