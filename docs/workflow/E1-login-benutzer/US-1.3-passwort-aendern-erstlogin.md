# US-1.3: Passwort ändern (Pflicht beim Erstlogin, freiwillig unter „Mein Konto")

- **Status:** Ready
- **Etappe:** E1 Login & Benutzerverwaltung
- **Priorität:** Must (Erstlogin muss Passwortwechsel erzwingen, siehe Strategie Abschnitt 6)
- **Abhängigkeiten:** US-1.1, US-1.2

## Story

Als angemeldeter Benutzer möchte ich mein Passwort ändern können, und beim ersten Anmelden mit einem Initialpasswort dazu verpflichtet werden, damit nur ich mein Passwort kenne und ein weitergegebenes Initialpasswort nicht dauerhaft gilt.

## INVEST-Begründung

Baut auf Anmeldung/Rahmen auf; vorführbar mit dem Start-Administrator allein (Erstlogin), ohne Benutzerverwaltung. Klein: ein Formular, zwei Einstiege (Pflicht und freiwillig).

## Scope

- IN: Erzwungener Passwortwechsel nach Anmeldung mit Initialpasswort (Start-Administrator; später jeder neu angelegte oder zurückgesetzte Benutzer); freiwilliger Passwortwechsel auf der Seite „Mein Konto"; Passwortrichtlinie der Bibliothek mit verständlichen Feldfehlern.
- OUT: Passwort vergessen/E-Mail-Rücksetzung (O7), Passwort-Stärkeanzeige, Zurücksetzen durch Administrator (US-1.5), Passwort-Historie.

## Akzeptanzkriterien

### Erstlogin (Pflicht)

- **AC1 – Zwang nach Anmeldung:** Given ein Benutzer meldet sich mit einem Initialpasswort an, When die Anmeldung gelingt, Then erscheint statt der Startseite die Aufgabe „Neues Passwort festlegen" (eigene Adresse) mit dem Hinweis „Aus Sicherheitsgründen müssen Sie Ihr Initialpasswort ändern, bevor Sie fortfahren." und dem Fokus auf der Hauptüberschrift.
- **AC2 – Keine Umgehung:** Given der Passwortwechsel steht aus, When der Benutzer eine andere Adresse der Anwendung aufruft oder eine andere geschützte Backend-Anfrage sendet, Then wird er zum Passwortwechsel geleitet bzw. das Backend lehnt ab (nur Passwortwechsel und Abmelden sind erlaubt). *(Integration)*
- **AC3 – Abmelden bleibt möglich:** Given der Passwortwechsel steht aus, When „Abmelden" betätigt wird, Then wird der Benutzer abgemeldet; der Zwang besteht bei der nächsten Anmeldung weiter. Es gibt kein „Abbrechen", das zur Startseite führt.
- **AC4 – Erfolg im Erstlogin:** Given gültige Eingaben, When „Passwort ändern" betätigt wird, Then erscheint die Startseite (Fokus auf Hauptüberschrift, keine Erfolgsmeldung), der Zwang entfällt, eine spätere Anmeldung gelingt mit dem neuen Passwort, und das alte Passwort wird abgewiesen.

### Freiwillig unter „Mein Konto"

- **AC5 – Eigener Ort:** Given ein angemeldeter Benutzer ohne ausstehenden Zwang, When er in der Navigation „Mein Konto" öffnet, Then erscheint eine Seite (eigene Adresse) mit Überschrift „Mein Konto", dem Anmeldenamen (nur lesend) und dem Formular zum Ändern des Passworts. Der Navigationspunkt „Mein Konto" ist für jeden angemeldeten Benutzer vorhanden.
- **AC6 – Erfolg freiwillig:** Given gültige Eingaben, When „Passwort ändern" betätigt wird, Then erscheint nahe der Schaltfläche die Meldung „Passwort geändert" (die Wirkung wäre sonst unsichtbar), die Passwortfelder sind geleert, die Meldung wird angesagt und bleibt bis zur nächsten Aktion bestehen (auch bei reduzierter Bewegung; kein automatisches Ausblenden). Der Benutzer bleibt angemeldet.
- **AC7 – Abbrechen:** Given die Seite „Mein Konto" mit teilweise eingegebenen Werten, When der Benutzer zu einer anderen Seite navigiert, Then gehen die Eingaben ohne Rückfrage verloren (Passwortfelder, bewusste Entscheidung, siehe Notizen); es gibt keine Meldung.

### Validierung (beide Einstiege)

- **AC8 – Pflichtfelder:** Given ein leeres Feld, When „Passwort ändern" betätigt wird, Then erscheint am Feld eine Inline-Meldung („Aktuelles Passwort eingeben" usw.), der Fokus liegt auf dem ersten fehlerhaften Feld, es wird nichts gesendet.
- **AC9 – Aktuelles Passwort falsch:** Given ein falsches aktuelles Passwort, When gesendet wird, Then erscheint am Feld „Aktuelles Passwort" „Das aktuelle Passwort ist nicht korrekt."; das Passwort wird nicht geändert.
- **AC10 – Wiederholung ungleich:** Given „Neues Passwort" und „Neues Passwort wiederholen" unterscheiden sich, When gesendet wird, Then erscheint am Wiederholungsfeld „Die Passwörter stimmen nicht überein."; Prüfung kann schon vor dem Senden erfolgen.
- **AC11 – Neues gleich altes:** Given das neue Passwort ist gleich dem aktuellen, When gesendet wird, Then erscheint am Feld „Neues Passwort" „Das neue Passwort muss sich vom aktuellen unterscheiden."
- **AC12 – Passwortrichtlinie:** Given ein neues Passwort verletzt die Richtlinie (Länge/Komplexität laut Bibliothek/Architekt), When gesendet wird, Then nennt der Feldfehler die verletzte Regel konkret („Mindestens … Zeichen" o. ä.); die Regel steht bereits vorab als Hilfetext am Feld (Hilfetext vor dem Fehler).
- **AC13 – Fehlerverhalten:** Given Serverfehler oder abgelehnter CSRF-Nachweis, When gesendet wird, Then gilt das Verhalten aus US-1.2 AC5/AC8; Passwortfelder werden geleert, der Hinweis bleibt am Formular.
- **AC14 – Keine Preisgabe:** Given Passwortänderungen, When Adresse, Logs, Antworten und Browser-Verlauf geprüft werden, Then erscheint kein Passwort in URL, Logs oder Antworten.
- **AC15 – Doppelklick:** Given ein laufender Änderungsvorgang, When erneut betätigt wird, Then wird nicht doppelt gesendet.

## UX-Kriterien

- **UX1 – Aufgabe:** Das Formular (Felder „Aktuelles Passwort", „Neues Passwort", „Neues Passwort wiederholen"; Hauptaktion „Passwort ändern") steht unter „Mein Konto" unter einer Gruppenbeschriftung „Passwort ändern", die näher an den Feldern steht als am Anmeldenamen darüber (auch bei Umbruch). Auf der Pflicht-Seite heißt die Überschrift „Neues Passwort festlegen"; dort kein Eyebrow/keine Wiederholung.
- **UX2 – Felder:** Sichtbare Labels, Passwortfelder mit passendem `autocomplete` (aktuelles/neues Passwort), Einfügen nie blockiert; Hilfetext vor Fehler; Fehler am Feld, programmatisch verknüpft, Fokus auf erstem fehlerhaften Feld.
- **UX3 – Tastatur/A11y:** Reihenfolge logisch, Enter sendet, Fokus sichtbar; Pflichtseite zeigt „Abmelden" im Rahmen erreichbar.
- **UX4 – Responsiv:** Alle Felder, Hinweise und Aktionen bleiben von 320 px bis Desktop und bei 200 % Zoom vollständig erreichbar.
- **UX5 – Sprache:** Alle Texte als i18n-Schlüssel; „Passwort ändern" heißt Aktion und Gruppe gleich (eine Namensgebung).
- **UX6 – Rückmeldung:** Erfolg freiwillig als angesagter Text nahe der Schaltfläche; im Erstlogin nur Kontextwechsel.

## Annahmen / Notizen

- **Bewusste Abweichung:** Standard „eingegebene Werte bleiben nach Fehler erhalten" gilt für das Passwort nicht nach serverseitigen Fehlern (Sicherheit; Passwortfelder werden geleert). Clientseitige Fehler behalten die Werte.
- Zu klären (Architekt): Markiert die Bibliothek ein Initialpasswort als „Wechsel erforderlich" (Flag/Ablauf)? Falls nein, wie wird der Zwang gesichert (nur in Anwendungsschicht, nicht daneben eigene Rechtelogik)? Werden andere Sitzungen desselben Benutzers nach Passwortwechsel beendet? Passwortrichtlinie der Bibliothek.
- Wenn die Bibliothek den Zwang nicht kennt, bitte `@product-owner` rückfragen (Umfang der Story).

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
