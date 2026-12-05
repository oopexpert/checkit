# US-1.7: Benutzer sperren und entsperren

- **Status:** Draft
- **Etappe:** Backlog (E1-Folge, benötigt Erweiterung von oopsecurity um administrative Sperre)
- **Priorität:** Should (Termin offen, abhängig von der Bibliothekserweiterung)
- **Abhängigkeiten:** US-1.5 (Benutzerdetail), US-1.4, US-1.1; **Voraussetzung:** Erweiterung von `oopsecurity` durch den Auftraggeber (Sperrstatus in der Benutzersicht, Sperren/Entsperren durch Administratoren, Beenden bestehender Sitzungen, unterscheidbare Anmeldemeldung bei administrativ gesperrtem Konto). Eine neue Bibliotheksversion wird nur auf ausdrückliche Anweisung des Auftraggebers eingebunden.

## Story

Als Administrator möchte ich einen Benutzer sperren und wieder entsperren können, damit ich Zugänge vorübergehend sperren kann, ohne das Konto zu löschen.

## INVEST-Begründung

Eigenständige Aktion am Benutzerdetail, unabhängig von Passwort-Reset (US-1.5) und Löschen (US-1.6). Klein: ein Status, zwei Aktionen. Entstanden aus dem Neuschnitt von US-1.5 (2026-12-05), weil `security:1.0.0` keine administrative Sperre kennt (nur die automatische Anmeldesperre, siehe US-1.1 AC7). Eine Sperre in der Anwendung nachzubauen (eigene Zugriffslogik neben der Bibliothek) ist ausgeschlossen. Noch nicht „Ready", bis die Bibliotheksfähigkeit besteht.

## Scope

- IN: Anzeige des Zugangsstatus „Aktiv/Gesperrt" im Benutzerdetail; Aktionen „Benutzer sperren"/„Benutzer entsperren"; Wirkung auf Anmeldung und bestehende Sitzungen; eigene Meldung bei Anmeldung eines administrativ gesperrten Kontos; Schutz vor Selbstaussperrung und Sperren des letzten Administrators.
- OUT: Zeitgesteuerte Sperren, Sperrgrund/-historie, Sammelaktionen, automatische Anmeldesperre (bleibt Bibliotheksstandard, US-1.1 AC7), Passwort zurücksetzen (US-1.5), Löschen (US-1.6).

## Akzeptanzkriterien

- **AC1 – Status sichtbar:** Given die Detailansicht eines Benutzers (US-1.5 AC1), Then zeigt sie den Zugangsstatus als Text („Aktiv"/„Gesperrt") und die dazu passende Aktion („Benutzer sperren" bzw. „Benutzer entsperren"); der Status wird nicht nur durch Farbe vermittelt.
- **AC2 – Sperren:** Given ein aktiver Benutzer (nicht der eigene), When „Benutzer sperren" betätigt wird, Then zeigt der Status „Gesperrt", die Aktion wechselt zu „Benutzer entsperren" (Fokus verbleibt am Auslöser/Folgeelement), und der Benutzer kann sich nicht mehr anmelden (AC4); eine bereits bestehende Sitzung wird bei der nächsten Anfrage abgewiesen. Eine zusätzliche Erfolgsmeldung erscheint nicht, weil der Status die Wirkung zeigt. *(Integration)*
- **AC3 – Entsperren:** Given ein gesperrter Benutzer, When „Benutzer entsperren" betätigt wird, Then zeigt der Status „Aktiv" und die Anmeldung mit gültigen Zugangsdaten gelingt wieder.
- **AC4 – Anmeldung eines gesperrten Benutzers:** Given ein administrativ gesperrter Benutzer gibt korrekte Zugangsdaten ein, When er sich anmeldet, Then erhält er eine verständliche Meldung („Dieses Konto ist gesperrt. Wenden Sie sich an Ihren Administrator."), aber keinen Zugang und keine Sitzung. Bei falschen Zugangsdaten erscheint weiterhin dieselbe Meldung wie in US-1.1 AC6 (keine Benutzer-Erkennung ohne korrektes Passwort). *(Reihenfolge Sperr-/Passwortprüfung gemäß Bibliotheksverhalten nach der Erweiterung; Architekt bestätigt.)*
- **AC5 – Administrative Sperre bleibt bestehen:** Given ein administrativ gesperrter Benutzer, When Zeit vergeht oder die automatische Anmeldesperre (US-1.1 AC7) abläuft, Then bleibt das Konto gesperrt, bis ein Administrator entsperrt.
- **AC6 – Kein Selbstaussperren:** Given der Administrator öffnet sein eigenes Konto in der Detailansicht, When er die Aktionen sucht, Then wird „Benutzer sperren" nicht angeboten (sichtbare Begründung als Text); ein direkter Aufruf der Schnittstelle zum Sperren des eigenen Kontos wird vom Backend abgelehnt. *(Integration)*
- **AC7 – Berechtigung und nicht mehr vorhanden:** Given ein Benutzer ohne Administratorrecht, When er die Sperr-/Entsperraktionen aufruft, Then → „verboten"/„Keine Berechtigung" ohne Datenpreisgabe (wie US-1.4 AC1); anonym → „nicht angemeldet". Given der Benutzer wurde zwischenzeitlich gelöscht, When eine Aktion ausgelöst wird, Then erscheint „Dieser Benutzer existiert nicht mehr." mit Link zur Liste; die Liste ist aktuell.
- **AC8 – Letzter Administrator:** Given der zu sperrende Benutzer ist der letzte aktive Administrator, When gesperrt werden soll, Then lehnt das Backend (durch das Bibliotheksverhalten) ab, und die Oberfläche zeigt verständlich „Der letzte Administrator kann nicht gesperrt werden."; der Zustand bleibt unverändert. *(Test auf Bibliotheksebene mit zusätzlichem Test-Administrator, da E1 selbst keinen zweiten Administrator anlegt)*
- **AC9 – Fehler/CSRF/Doppelklick:** Given Serverfehler, ungültiger CSRF-Nachweis oder erneute Betätigung während der Anfrage, Then gilt US-1.2 AC5/AC8; Aktion wird nicht doppelt ausgeführt.

## UX-Kriterien

- **UX1 – Master-Detail:** Sperrstatus und -aktion sind ein Aspekt des Benutzerdetails (US-1.5) als eigener Abschnitt mit Fachbegriff („Zugang"), keine Tabs (kleine Aspekte ohne gemeinsamen Submit); die Bezeichnung wiederholt weder „Benutzer" noch den Anmeldenamen.
- **UX2 – Aktionsgrenzen:** „Benutzer sperren/entsperren" wirkt sofort (ein Klick, Status sichtbar, keine Bestätigung, da leicht umkehrbar); Aktionsnamen enthalten den Gegenstand und sind zugänglich eindeutig („Benutzer sperren", nicht „Sperren").
- **UX3 – Deaktivierung:** Die Aktion ist nur ausgeblendet bzw. deaktiviert, wenn ihre eigene Voraussetzung nicht erfüllt ist (eigenes Konto); die Begründung steht als sichtbarer Text.
- **UX4 – Wahrnehmbarkeit:** Statuswechsel nicht nur durch Farbe, sondern durch Text; Änderung wird angesagt.
- **UX5 – Layout/Responsiv:** Alle Inhalte und Aktionen bleiben von 320 px bis Desktop und bei 200 % Zoom erreichbar; Abstand zwischen Überschrift und Folgeinhalt angemessen; keine überlagernden Negativabstände.
- **UX6 – Sprache:** Texte über i18n; Begriffe „Sperren/Entsperren" einheitlich; klare sprachliche Unterscheidung zwischen administrativer Sperre („Konto ist gesperrt") und vorübergehender Anmeldesperre nach Fehlversuchen (US-1.1).

## Annahmen / Notizen

- Sperren und Entsperren sind häufige Administrationsaufgaben und bleiben in der Arbeitsansicht „Benutzer" (nicht in einer separaten Einstellungsansicht).
- Die Kriterien stammen aus der ursprünglichen US-1.5 (AC1-Statusanteil, AC2, AC3, AC7-Sperranteil, AC8, Sperranteile aus AC9–AC11) und der ursprünglichen US-1.1 AC7 (Meldung für gesperrten Benutzer).
- Offen (Architekt/Auftraggeber): Umfang und Zeitpunkt der Bibliothekserweiterung (Sperrstatus in `UserView`, `lockUser/unlockUser`, Sitzungsende, unterscheidbare Anmeldemeldung); ob die unterscheidbare Meldung in AC4 sicherheitsfachlich gewünscht ist oder gleichlautend mit AC6 bleiben soll (Entscheidung vor „Ready").
- Nicht empfohlen (Architekt): Nachbau über „Zufallspasswort setzen + Sitzungen beenden" (kein sichtbarer Sperrstatus, Entsperren = neues Passwort).

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Draft | Story neu angelegt (Product Owner) aus dem Neuschnitt von US-1.5 und der Auslagerung von US-1.1 AC7; Backlog, benötigt Erweiterung von oopsecurity um administrative Sperre. Auftraggeber akzeptiert Architekturvorschlag (`design.md`, Abschnitt 3). |
