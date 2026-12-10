# E4: Entscheidungen des Auftraggebers zu den Fragen F-E4-1 bis F-E4-12

Quelle der Fragen: [altsystem-pruefung-modell.md](altsystem-pruefung-modell.md), Abschnitt „Fragen an den Auftraggeber“. Die Fragen werden einzeln mit dem Auftraggeber durchgegangen (Beginn 2026-12-09); eine Frage gilt erst als entschieden, wenn der Auftraggeber geantwortet hat. Empfehlungen des Rechercheurs sind keine Entscheidungen.

| Nr. | Thema | Entscheidung | Datum |
|---|---|---|---|
| F-E4-1 | Prüfdatum | Das Prüfdatum ist der **Anlegezeitpunkt** der Prüfung (Tag und Uhrzeit), automatisch vom System gesetzt, wie im Altsystem; der Prüfer gibt ihn nicht ein und ändert ihn nicht. Es gibt keine zweite, abweichende Prüfungszeit (verworfen). Folge: wer eine Prüfung nachträgt, erhält den Zeitpunkt des Nachtragens. Der Zeitpunkt wird als genauer Moment gespeichert (Zeitzone des Anzeigegeräts, bei Mandanten in mehreren Zeitzonen später zu klären). | 2026-12-09 |
| F-E4-2 | Mehrere Prüfungen je Profil am selben Tag | **Erlaubt, beliebig viele** (Auftraggeber: „Prüfungen darf man sooft anlegen wie man möchte“). Keine Eindeutigkeit, keine Meldung „gibt es schon“. | 2026-12-09 |
| F-E4-3 | Prüfer an der Prüfung, Sichtbarkeit fremder Prüfungen | **Möglichkeit A (Auftraggeber: „A“):** Die Prüfung speichert ihren **Ersteller**. Ein Prüfer sieht und bearbeitet nur seine **eigenen** Prüfungen (offene bearbeitbar, abgeschlossene nur lesbar); der Manager sieht und bearbeitet alle Prüfungen des Mandanten. Ein Kollege kann eine angefangene Prüfung nicht übernehmen (das macht der Manager). | 2026-12-09 |
| F-E4-4 | Prüfer löscht eigene offene Prüfung | **Ja (Auftraggeber: „ja“):** Der Prüfer darf seine **eigenen offenen** Prüfungen löschen, mit Rückfrage und Anzahl der erfassten Bewertungen („Prüfung mit n erfassten Bewertungen endgültig löschen?“). Der Manager darf jede offene Prüfung löschen. | 2026-12-09 |
| F-E4-5 | Einzelne Bewertungen zurücknehmen | **Ja (Auftraggeber: „ja, das ist möglich“):** Solange die Prüfung offen ist, kann der Prüfer eine Bewertung zurücknehmen, **durch Leeren der Eingabe** (= „nicht bewertet“), ohne eigenen Löschknopf und ohne Rückfrage. In einer abgeschlossenen Prüfung nicht (nur lesbar). Die **Menge** eines Prüfmerkmals bleibt stehen, auch wenn alle seine Bewertungen zurückgenommen werden (sie ist der Zählwert der Prüfung, nicht Teil einer Bewertung). | 2026-12-09 |
| F-E4-6 | Abgeschlossene Prüfung löschen | **Empfehlung angenommen (Auftraggeber: „ja, passt“):** Nur der **Manager** löscht eine abgeschlossene Prüfung direkt, mit Rückfrage und Anzahl der Bewertungen. Der **Prüfer** löscht abgeschlossene Prüfungen nie (auch nicht seine eigenen) und öffnet sie nicht wieder. Der Umweg „wieder öffnen, dann löschen“ (Manager) bleibt daneben möglich. | 2026-12-09 |
| F-E4-7 | Wertebereich von x, Menge nachträglich kleiner | **Empfehlung angenommen (Auftraggeber: „ja“):** **x muss zwischen 0 und y liegen** (Dezimalwerte erlaubt, negative nicht). Eine Eingabe über y wird mit Meldung abgelehnt („Höchstens 3 möglich, die Menge ist 3.“). Wird die **Menge nachträglich kleiner** als ein schon erfasstes x, wird das **abgelehnt**, bis der Prüfer das x korrigiert hat; **keine stille Korrektur** der erfassten Werte. Menge 0 mit x gleich 0 erzeugt keinen Eintrag (früher entschieden). | 2026-12-09 |
| F-E4-8 | Abschluss mit fehlenden Bewertungen | **Möglichkeit A (Auftraggeber: „A“):** Eine Prüfung darf mit fehlenden Bewertungen abgeschlossen werden. Beim Abschließen zeigt das System, wie viele und welche Bewertungen fehlen („Es fehlen 4 Bewertungen“, mit Liste); der Prüfer bestätigt oder kehrt zurück. Abgeschlossene Prüfungen können Lücken haben. Wie „fehlend“ in der Auswertung zählt, wird in E5 entschieden (O6). | 2026-12-09 |
| F-E4-9 | Vorgaben ändern, während Prüfungen offen sind | **Durch die Versionierung beantwortet (Auftraggeber, 2026-12-09, siehe „Versionierung durch Freigabe des Prüfprofils“ in `roadmap.md`):** Prüfungen laufen auf einer eingefrorenen, freigegebenen Version und ändern sich nie; Änderungen am Entwurf wirken erst mit der nächsten Freigabe. Die vom Rechercheur empfohlenen **Löschblockaden durch Prüfungen entfallen**. Offen bleibt nur die **Reihenfolge** (Versionierung als erster Teil von E4 oder als eigene Etappe davor). | 2026-12-09 |
| F-E4-10 | Begriffe „Menge“, „Standardmenge“, „erfüllt“ | **Entschieden (Auftraggeber, 2026-12-10):** Die Zahl der Gegenstände in der Prüfung (y) heißt **„Menge“** (Feld oben am Prüfmerkmal), die erfüllte Anzahl (x) heißt **„erfüllt“**, Anzeige „2 von 3 erfüllt“; der Glossareintrag „Ad-hoc-Maximalwert“ entfällt. **Standardmenge (Auftraggeber „ja“):** Der Vorgabewert am Prüfmerkmal heißt **„Standardmenge“** (statt „Maximalwert“). Umsetzung als eigene kleine Story vor Teil 2 (Texte E2/E3, Glossar, Code `max_value` zu `default_quantity` in Entwurf und Kopie per Migration). | 2026-12-10 |
| F-E4-11 | Bedienmuster auf dem Handy | offen | |
| F-E4-12 | Leere Prüfung am Server | offen | |

## Reihenfolge (Auftraggeber, 2026-12-09)

**Die Versionierung (Freigabe des Prüfprofils, siehe `../00-masterplan/roadmap.md`) ist der erste Teil von E4**: zuerst Freigabe und Versionen, danach die Prüfungen darauf (Teil 2). Eine Prüfung braucht eine freigegebene Version; eine Blockade durch Prüfungen wird nicht gebaut. F-E4-10 bis F-E4-12 betreffen die Prüfung selbst und werden vor Teil 2 mit dem Auftraggeber geklärt.

## Entscheidungen zur Versionierung (Auftraggeber, 2026-12-09; Details: [versionierung-entwurf.md](versionierung-entwurf.md), Abschnitt "Entscheidungen des Auftraggebers")

| Nr. | Entscheidung |
|---|---|
| V-E4-1 | Der Administrator darf einen Mandanten mit Versionen loeschen (Versionen werden mitgeloescht). Profil loeschen: Annahme des Orchestrators (Versionen mit loeschen, solange keine Pruefung darauf existiert), nicht vom Auftraggeber bestaetigt. |
| V-E4-2 | Jeder Manager des Mandanten darf freigeben. |
| V-E4-3 | Keine Liste der Unterschiede ("nicht umsetzen"). Ja/Nein "geaendert" (getrennt nach Pruefschema und Pruefprofil) bleibt als Annahme des Orchestrators, weil "Freigabe nur bei Aenderung" sie braucht (nicht ausdruecklich bestaetigt). |
| V-E4-4 | Keine Bemerkung zur Freigabe. |
| V-E4-5 | POC, keine Daten: keine Datenmigration; Profile beginnen ohne Version. |
| V-E4-6 | Eine Version wird nur ersetzt (neue Version), nie zurueckgezogen. |
| V-E4-7 | Kein Zuruecksetzen des Entwurfs auf eine Version. |
| V-E4-8 | Alte Versionen sind nur relevant, wo eine Pruefung darauf basiert (Teil 2); keine Versionsuebersicht und keine eigene Ansicht einer Version in Teil 1 ("erst einmal keine spezielle Ansicht"). |
| V-E4-9 | Die Kopie nutzt max_value; die Umbenennung "Standardmenge" (F-E4-10) spaeter fuer Entwurf und Kopie gemeinsam. |