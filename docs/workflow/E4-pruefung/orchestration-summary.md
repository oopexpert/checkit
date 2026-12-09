# E4 Orchestrierungsprotokoll (Planungsphase)

| Zeit (2026-12-09) | Schritt | Ergebnis |
|---|---|---|
| bis 21:33 | Fachrecherche, Entscheidungen F-E4-1 bis 9, Reihenfolge (Versionierung zuerst) | [altsystem-pruefung-modell.md](altsystem-pruefung-modell.md), [entscheidungen.md](entscheidungen.md) |
| 21:33 bis ca. 21:42 | Auftrag an `@architect`: Entwurf Versionierung | abgebrochen („Tool execution aborted“), nichts geliefert |
| 21:42 bis 21:51 | zweiter Auftrag, enger geschnitten | wieder abgebrochen, nichts geliefert; Abbruchregel: Auftraggeber informiert |
| nach 21:51 | Auftraggeber wählt Option A: Orchestrator schreibt den Entwurf selbst (reine Doku) | [versionierung-entwurf.md](versionierung-entwurf.md) (Entwurf, vom Architekten noch nicht geprüft) |

Einschränkung: Der Entwurf stammt vom Orchestrator, nicht vom Architekten; die Prüfung durch `@architect` steht aus (kleine Einzelaufträge, siehe Abschnitt 10 des Entwurfs).

Fragen 1 bis 9 des Entwurfs vom Auftraggeber beantwortet (V-E4-1 bis 9 in entscheidungen.md, Entwurf angepasst: keine Bemerkung, keine Versionsuebersicht in Teil 1, US-4.3 entfaellt).

Offen: Pruefung des Entwurfs durch @architect (kleine Auftraege), Profil loeschen mit Versionen (Annahme), danach Stories (PO); F-E4-10 bis 12 (vor Teil 2).

Story-Schnitt Teil 1 nach den Antworten: US-4.1 Erstfreigabe, US-4.2 Aenderungen erkennen/erneut freigeben, US-4.3 Mandant und Profil loeschen mit Versionen, US-4.4 Rauchtest/Demo (Ansicht einer Version entfaellt).

## Stories US-4.1 bis 4.4 (Product Owner, 2026-12-09 22:10 bis ca. 22:15, Auftrag @product-owner lieferte)

Dateien: US-4.1-pruefprofil-erstmals-freigeben.md (gross), US-4.2-aenderungen-erkennen-erneut-freigeben.md, US-4.3-mandant-und-profil-loeschen-mit-versionen.md, US-4.4-rauchtest-demo-versionierung.md; Status Ready.

Entscheidungen des Orchestrators zu den Rueckfragen des PO (2026-12-09, bei Bedarf vom Auftraggeber zu korrigieren):
- **Ausfuehrungsreihenfolge: US-4.1, US-4.3, US-4.2, US-4.4** (US-4.3 haengt nur von 4.1 ab; so bleibt "Mandant loeschen" nie mit Versionen ohne Aufraeumen haengen, E3-Befund B3). Nummern bleiben.
- Leeres Profil (ohne Qualitaetsmerkmale, leeres Schema) ist freigebbar; kein Mindestinhalt (die leere Pruefung ist F-E4-12, Teil 2).
- Kein Location-Header beim 201 der Freigabe (keine Adresse einer einzelnen Version in Teil 1).
- Uebergangsregel AC9 in US-4.1 (zweite Freigabe = 409 NOTHING_TO_RELEASE, bis US-4.2 den Vergleich bringt) bleibt; der Vergleich wird nicht vorgezogen.
- US-4.3: T3 in zwei bestehenden Klassen (CheckProfileRepositoryIT, ClientRepositoryIT, drei Methoden) bewusst abweichend von "eine Klasse", Begruendung in der Story (zwei Loeschwege plus Wettlauf); vom Orchestrator akzeptiert.
- Wettlauf Freigabe gegen Profil loeschen: Zeilensperre des Profils in der Freigabe (Design US-4.1), Beleg in US-4.3.
- Glossar-Ergaenzung "Version"/"Entwurf" im Masterplan: bei Umsetzung von US-4.1 durch den Orchestrator.
- Name des Profils zaehlt in US-4.2 zur Aenderungserkennung (Annahme des PO, nicht bestaetigt).

Naechster Schritt: technisches Design US-4.1 (@architect, kleine Auftraege), danach Umsetzung.