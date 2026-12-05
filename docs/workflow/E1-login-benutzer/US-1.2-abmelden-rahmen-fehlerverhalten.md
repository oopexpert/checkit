# US-1.2: Abmelden, Anwendungsrahmen und Sitzungs-/Fehlerverhalten

- **Status:** Ready
- **Etappe:** E1 Login & Benutzerverwaltung
- **Priorität:** Must
- **Abhängigkeiten:** US-1.1

## Story

Als angemeldeter Benutzer möchte ich mich abmelden können und jederzeit sehen, als wer ich angemeldet bin, damit ich ein gemeinsam genutztes Gerät sicher verlassen kann und bei Sitzungsende, fehlender Berechtigung oder Fehlern verständlich geführt werde.

## INVEST-Begründung

Setzt nur auf der Anmeldung auf; einzeln prüfbar (Abmelden, Rahmen, Fehlerseiten). Liefert den gemeinsamen Anwendungsrahmen für alle weiteren Seiten.

## Scope

- IN: Anwendungsrahmen (Kopfbereich mit Anwendungsname, Navigation „Start", Anzeige „Angemeldet als …", Aktion „Abmelden"); Abmelden; Rückkehr zur ursprünglich angeforderten Adresse nach Anmeldung; verständlicher Hinweis bei abgelaufener/ungültiger Sitzung; allgemeine Seiten „Seite nicht gefunden" und „Keine Berechtigung"; verständlicher Umgang mit CSRF-Ablehnung und Serverfehlern in allen Änderungsaktionen.
- OUT: „Mein Konto"/Passwortwechsel (US-1.3), Navigationseintrag „Benutzer" (US-1.4), Gruppen/Rollen.

## Akzeptanzkriterien

- **AC1 – Abmelden:** Given ein angemeldeter Benutzer, When „Abmelden" betätigt wird, Then wird die Sitzung serverseitig beendet, das Cookie entfernt, die Anmeldeseite angezeigt und der Fokus auf deren Hauptüberschrift gesetzt; es erscheint keine Erfolgsmeldung. *(Integration)*
- **AC2 – Alte Sitzung unbrauchbar:** Given ein abgemeldeter Benutzer, When mit dem früheren Sitzungsnachweis geschützte Daten angefragt werden, Then antwortet das Backend „nicht angemeldet"; When die Browser-Zurück-Taste betätigt wird, Then werden keine geschützten Daten mehr angezeigt (Umleitung zur Anmeldung).
- **AC3 – Zugriff ohne Anmeldung mit Rückkehr:** Given nicht angemeldet, When eine geschützte Adresse der Anwendung direkt aufgerufen wird, Then erscheint die Anmeldeseite; nach erfolgreicher Anmeldung wird die ursprüngliche Adresse geöffnet. Eine externe oder fremde Zieladresse wird dabei nie übernommen (stattdessen Start).
- **AC4 – Sitzung abgelaufen:** Given eine ungültig gewordene Sitzung (abgelaufen oder serverseitig beendet), When der Benutzer eine Aktion ausführt, Then wird er zur Anmeldeseite geleitet mit dem Hinweis „Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an."; nach der Anmeldung wird die zuletzt geöffnete Seite angezeigt (Nicht gespeicherte Eingaben gehen verloren; der Hinweis erwähnt das nicht, ist aber bekannt).
- **AC5 – CSRF bei Änderungen:** Given eine Änderungsanfrage (z. B. Abmelden, später Benutzer anlegen) ohne oder mit falschem CSRF-Nachweis, When sie gesendet wird, Then wird sie abgelehnt und hat keine Wirkung; die Oberfläche zeigt „Die Aktion konnte nicht ausgeführt werden. Laden Sie die Seite neu und versuchen Sie es erneut." Lesende Anfragen ändern nie Zustand. Mit gültigem Nachweis gelingt die Aktion. *(Integration; Erfolgssignal laut Roadmap)*
- **AC6 – Keine Berechtigung:** Given ein angemeldeter Benutzer ohne Recht auf eine Adresse oder Aktion, When er sie aufruft, Then zeigt die Oberfläche eine Seite „Keine Berechtigung" mit Hauptüberschrift, kurzer Erklärung und Link „Zur Startseite"; das Backend antwortet „verboten" und gibt keine Daten oder Hinweise zur Existenz der Ressource preis.
- **AC7 – Seite nicht gefunden:** Given eine unbekannte Adresse, When sie aufgerufen wird, Then zeigt die Anwendung eine Seite „Seite nicht gefunden" mit Link zur Startseite (im angemeldeten wie im abgemeldeten Zustand sinnvoll geführt).
- **AC8 – Serverfehler:** Given das Backend meldet bei einer Aktion einen unerwarteten Fehler, When die Antwort eintrifft, Then erscheint eine verständliche, nicht technische Meldung nahe der Aktion („Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut."); keine Stacktraces, SQL oder Rohmeldungen; eingegebene Daten bleiben erhalten.
- **AC9 – Angemeldeten Benutzer sehen:** Given ein angemeldeter Benutzer, When eine beliebige Seite angezeigt wird, Then ist der Anmeldename im Rahmen sichtbar („Angemeldet als …"), nie eine technische ID.
- **AC10 – Doppelklick Abmelden:** Given ein laufender Abmeldevorgang, When „Abmelden" erneut betätigt wird, Then entsteht keine zweite Anfrage und keine Fehlermeldung.

## UX-Kriterien

- **UX1 – Struktur ohne Wiederholung:** Der Navigationspunkt „Start" und die Seitenüberschrift „Start" erscheinen ohne Eyebrow, Beschreibung oder erneute Überschrift in der Ebene darunter; solange nur ein Navigationspunkt existiert, ist die Navigation dennoch als Navigationsbereich erkennbar (Landmark) und wächst mit späteren Stories (max. zwei Ebenen).
- **UX2 – Aktionen vs. Navigation:** „Abmelden" ist eine Aktion (Button), keine Navigationsverknüpfung, und visuell von der Navigation unterscheidbar; Navigation nutzt echte Links.
- **UX3 – Responsiv:** Auf schmalen Viewports bleiben Navigation, „Angemeldet als …" und „Abmelden" vollständig erreichbar (Umbruch oder Scrollen), nur Anordnung ändert sich; Ziele ≥ 24 px, auf Touch größer.
- **UX4 – Tastatur/A11y:** Skip-Link, sichtbarer Fokus, logische Reihenfolge; Aktuelle Seite in der Navigation ist erkennbar und für Hilfstechnologien markiert; jede Seite hat genau eine `h1`; Fokus wird nach Seitenwechsel auf die Hauptüberschrift gesetzt.
- **UX5 – Rückmeldung:** Hinweise (Sitzung abgelaufen, Fehler) sind Text, werden angesagt, sind nicht nur farblich unterschieden.
- **UX6 – Sprache:** Alle Texte über i18n-Schlüssel; Aktionsnamen bleiben über den Ablauf gleich („Abmelden" – nicht „Logout").

## Annahmen / Notizen

- Gesamte Nutzerführung für Fehler ist hier einmal definiert; spätere Stories verweisen darauf.
- Zu klären (Architekt): Sitzungsdauer, Verlängerung bei Nutzung, CSRF-Token-Erneuerung nach Anmeldung/Abmeldung.
- Ob „nicht angemeldet" und „abgelaufen" vom Frontend unterscheidbar sein müssen, entscheidet der Architekt (Anforderung: AC4-Hinweis nur nach vorher bestehender Sitzung).

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
