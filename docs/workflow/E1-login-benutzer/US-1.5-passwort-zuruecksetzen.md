# US-1.5: Benutzer-Passwort zurücksetzen

- **Status:** Ready
- **Etappe:** E1 Login & Benutzerverwaltung
- **Priorität:** Should
- **Abhängigkeiten:** US-1.4, US-1.3

## Story

Als Administrator möchte ich das Passwort eines Benutzers neu vergeben können, damit Benutzer ohne „Passwort vergessen"-Funktion wieder Zugang erhalten.

## INVEST-Begründung

Ändern der vorhandenen Benutzer, unabhängig von Löschen und Sperren. Klein: Detailansicht mit einer Aktion. Wert: Betrieb ohne Selbstbedienung (O7). Nach dem Neuschnitt (2026-12-05) vollständig mit `security:1.0.0` umsetzbar; der Sperr-/Entsperr-Anteil liegt in US-1.7 (Backlog).

## Scope

- IN: Detailansicht eines Benutzers (Master-Detail aus der Liste): Anmeldename (nur lesend), Passwortzustand als Text („Passwortwechsel ausstehend"/„Passwort gesetzt"), Aktion „Passwort zurücksetzen" (neues Initialpasswort, Erstlogin-Zwang, bestehende Sitzungen enden); Schutz des eigenen Kontos.
- OUT: Umbenennen des Anmeldenamens (Annahme: unveränderlich), weitere Stammdaten, Sperren/Entsperren (US-1.7), Löschen (US-1.6), Rollen/Gruppen.

## Akzeptanzkriterien

- **AC1 – Detail öffnen:** Given die Benutzerliste, When der Administrator einen Eintrag wählt (Link auf den Anmeldenamen), Then erscheint die Detailansicht (eigene Adresse, ohne technische ID in Text/Feldern) mit Überschrift = Anmeldename, dem Passwortzustand als Text („Passwortwechsel ausstehend" bzw. „Passwort gesetzt") sowie der Aktion „Passwort zurücksetzen"; ein Link „Zur Benutzerliste" führt zurück. Der Anmeldename steht als Überschrift und wird im Detail nicht nochmals als Feld/Beschriftung wiederholt.
- **AC2 – Passwort zurücksetzen:** Given die Detailansicht eines anderen Benutzers, When „Passwort zurücksetzen" geöffnet, ein neues Initialpasswort eingegeben und „Passwort zurücksetzen" bestätigt wird, Then gilt es sofort als neues Passwort (altes ungültig), bestehende Sitzungen dieses Benutzers enden (seine nächste Anfrage wird als „nicht angemeldet" abgewiesen), der Benutzer muss das Passwort bei der nächsten Anmeldung ändern (US-1.3), der Passwortzustand zeigt „Passwortwechsel ausstehend", und nahe der Aktion erscheint „Passwort zurückgesetzt. Der Benutzer muss es bei der nächsten Anmeldung ändern." (angesagt, bleibt bis zur nächsten Aktion, bei reduzierter Bewegung bleibend). *(Integration)*
- **AC3 – Validierung beim Zurücksetzen:** Given eine leere oder unzulässige Eingabe, When gesendet wird, Then erscheint ein Feldfehler wie in US-1.4 AC9 (Richtlinie vorab als Hilfetext, Fokus auf dem Feld, Feld nach serverseitigem Fehler geleert).
- **AC4 – Hinweis vor der Aktion:** Given das Zurücksetzen-Formular, Then steht sichtbar vor der Aktion, dass der Benutzer das Passwort bei der Anmeldung ändern muss und bestehende Sitzungen enden.
- **AC5 – Kein Zurücksetzen des eigenen Kontos:** Given der Administrator öffnet sein eigenes Konto in der Detailansicht, When er die Aktionen sucht, Then wird „Passwort zurücksetzen" nicht angeboten (stattdessen Text „Ihr eigenes Passwort ändern Sie unter Mein Konto." mit Link); ein direkter Aufruf der Schnittstelle zum Zurücksetzen des eigenen Kontos wird vom Backend abgelehnt. *(Integration)*
- **AC6 – Nicht administrierbar:** Given ein Benutzer ohne Administratorrecht, When er die Detailaktionen aufruft, Then → „verboten"/„Keine Berechtigung" ohne Datenpreisgabe (wie US-1.4 AC1); anonym → „nicht angemeldet".
- **AC7 – Benutzer existiert nicht mehr:** Given der Benutzer wurde zwischenzeitlich gelöscht, When eine Aktion ausgelöst wird, Then erscheint „Dieser Benutzer existiert nicht mehr." mit Link zur Liste; die Liste ist aktuell.
- **AC8 – Fehler/CSRF/Doppelklick:** Given Serverfehler, ungültiger CSRF-Nachweis oder erneute Betätigung während der Anfrage, Then gilt US-1.2 AC5/AC8; Aktion wird nicht doppelt ausgeführt.

## UX-Kriterien

- **UX1 – Master-Detail:** Der einzelne Benutzer ist Detail unter „Benutzer" (keine Navigation, kein Tab pro Benutzer); die Passwortaktion ist ein Aspekt des Details ohne eigene Tab-Struktur (nur ein Aspekt, kein gemeinsamer Submit); eine etwaige Abschnittsbezeichnung ist ein Fachbegriff („Passwort") und wiederholt weder „Benutzer" noch den Anmeldenamen.
- **UX2 – Aktionsgrenzen:** „Passwort zurücksetzen" ist ein eigenes kleines Formular mit eindeutiger Hauptaktion und „Abbrechen"; der Aktionsname enthält den Gegenstand und ist zugänglich eindeutig („Passwort zurücksetzen", nicht „Zurücksetzen").
- **UX3 – Deaktivierung:** Die Aktion ist nur ausgeblendet bzw. deaktiviert, wenn ihre eigene Voraussetzung nicht erfüllt ist (eigenes Konto); die Begründung steht als sichtbarer Text.
- **UX4 – Wahrnehmbarkeit:** Der Passwortzustand wird nicht nur durch Farbe, sondern durch Text vermittelt; seine Änderung wird angesagt.
- **UX5 – Layout/Responsiv:** Alle Inhalte und Aktionen bleiben von 320 px bis Desktop und bei 200 % Zoom erreichbar; Abstand zwischen Überschrift und Folgeinhalt angemessen; keine überlagernden Negativabstände.
- **UX6 – Sprache:** Texte über i18n; Begriffe „Passwort zurücksetzen" und „Passwortwechsel ausstehend" einheitlich.

## Annahmen / Notizen

- Passwort zurücksetzen ist keine „rare systemweite Aktion", sondern eine häufige Administrationsaufgabe und bleibt in der Arbeitsansicht „Benutzer".
- Beantwortet (Architekt, `design.md` Abschnitte 2 und 6): Passwortwechsel-Flag wird beim Zurücksetzen gesetzt, bestehende Sitzungen des Benutzers werden beendet, Selbstschutz ist eine Anwendungsregel (`OWN_ACCOUNT_PROTECTED`).
- Sperren/Entsperren (frühere AC2, AC3, AC8, Statusanzeige „Aktiv/Gesperrt") ist in US-1.7 (Backlog) ausgelagert, weil `security:1.0.0` keine administrative Sperre bietet.

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
| 2026-12-05 | Ready (Neuschnitt durch PO nötig) | Architekt: **Sperren/Entsperren ist mit `security:1.0.0` technisch nicht erfüllbar** (betrifft AC2, AC3, AC8, den Status „Aktiv/Gesperrt“ in AC1, die Sperraktion in AC7 sowie Teile von AC9–AC11). Die Bibliothek hat weder `lockUser/unlockUser` noch einen Sperrstatus in `UserView`; ein Nachbau in der Anwendung wäre eine eigene Zugriffslogik neben der Bibliothek (ausgeschlossen). „Passwort zurücksetzen“ (AC4–AC7 ohne Sperrbezug, AC9–AC11) ist erfüllbar (`updateUser` durch Administrator setzt das Wechsel-Flag; Sitzungen werden mit `revokeUserCliSessions` beendet). Vorschlag: Story teilen in „Passwort zurücksetzen“ (sofort) und „Benutzer sperren/entsperren“ (Backlog, benötigt Bibliothekserweiterung); Details: `docs/workflow/E1-login-benutzer/design.md`, Abschnitte 1 und 3. |
| 2026-12-05 | Ready | **Neuschnitt umgesetzt (Auftraggeber akzeptiert Architekturvorschlag).** Datei umbenannt von `US-1.5-benutzer-sperren-passwort-zuruecksetzen.md` zu `US-1.5-passwort-zuruecksetzen.md`; Titel „Benutzer-Passwort zurücksetzen"; alle Sperr-/Entsperr-Anteile entfernt und inhaltlich nach US-1.7 übernommen; Kriterien neu nummeriert. Zuordnung alte AC → neue AC: AC1 → AC1 (ohne Status „Aktiv/Gesperrt", jetzt Passwortzustand); AC2, AC3 → US-1.7 AC2/AC3; AC4 → AC2 (ergänzt um Sitzungsende und Passwortzustand); AC5 → AC3; AC6 → AC4; AC7 → AC5 (ohne Sperraktion; Sperranteil → US-1.7 AC6); AC8 → US-1.7 AC8; AC9 → AC6; AC10 → AC7; AC11 → AC8. UX1–UX6 ohne Sperranteile fortgeschrieben. Querverweise in `design.md` und US-1.6 aktualisiert. |
