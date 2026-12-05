# US-1.4: Benutzerliste und Benutzer anlegen

- **Status:** Ready
- **Etappe:** E1 Login & Benutzerverwaltung
- **Priorität:** Must
- **Abhängigkeiten:** US-1.2 (Rahmen, Berechtigungsfehler), US-1.3 (Erstlogin-Zwang für neue Benutzer)

## Story

Als Administrator möchte ich die vorhandenen Benutzer sehen und neue Benutzer mit Initialpasswort anlegen, damit Kolleginnen und Kollegen sich anmelden können, ohne dass sie sich selbst registrieren.

## INVEST-Begründung

Liefert die Kernfunktion der Benutzerverwaltung (Liste + Anlegen) unabhängig von Ändern/Löschen. Wert: Demo-Schritt „Benutzer anlegen → als neuer Benutzer anmelden".

## Scope

- IN: Navigationspunkt „Benutzer" (nur Administrator); Benutzerliste (Anmeldename); Benutzer anlegen (Anmeldename + Initialpasswort); Berechtigungsschutz im Backend und in der Oberfläche; Lade-/Leer-/Fehlerzustand; neuer Benutzer muss beim ersten Login das Passwort ändern.
- OUT: Ändern/Zurücksetzen (US-1.5), Sperren/Entsperren (US-1.7, Backlog), Löschen (US-1.6), weitere Stammdaten wie Anzeigename/E-Mail (nur bei fachlichem Bedarf), Suche/Filter/Paginierung (Annahme: kleine Benutzerzahl), Gruppen-, Rollen-, Rechteverwaltung, Mandantenzuordnung (später: E2/E6; Manager/Prüfer je Mandant, Gruppen/Rollen/Rechte-Feinverwaltung).

## Akzeptanzkriterien

### Zugriff

- **AC1 – Nur Administrator:** Given ein Administrator, When er angemeldet ist, Then enthält die Navigation „Benutzer", und die Seite ist erreichbar. Given ein Benutzer ohne Administratorrecht, When er angemeldet ist, Then fehlt der Navigationspunkt; ruft er die Adresse direkt auf, erscheint „Keine Berechtigung" (US-1.2 AC6), und das Backend liefert weder Liste noch Details und legt nichts an (Aufruf der Listen- und Anlege-Schnittstelle → „verboten"). Anonym → „nicht angemeldet". *(Integration; Entscheidung über die Bibliothek, keine eigene Rechtelogik)*

### Liste

- **AC2 – Liste:** Given Benutzer existieren, When der Administrator „Benutzer" öffnet, Then erscheint eine Tabelle mit allen Benutzern, alphabetisch (ohne Beachtung der Groß-/Kleinschreibung) nach Anmeldename sortiert, mit Spaltenüberschrift „Anmeldename"; der eigene Eintrag ist als „(Sie)" gekennzeichnet; nirgends erscheint eine technische ID.
- **AC3 – Zählung mit Bezugswort:** Given die Liste, When sie angezeigt wird, Then steht neben ihr die Angabe „3 Benutzer" (Numeral + Bezugswort, Singular „1 Benutzer"), nicht als freistehende Zahl und nicht als Überschrift.
- **AC4 – Zustände:** Given die Liste wird geladen / ist nicht ladbar, When die Seite angezeigt wird, Then erscheint „Benutzer werden geladen…" mit reserviertem Platz bzw. eine verständliche Fehlermeldung mit „Erneut versuchen" (nie Rohmeldung); beides wird angesagt.

### Anlegen

- **AC5 – Aufruf der Aufgabe:** Given die Benutzerliste, When „Benutzer anlegen" betätigt wird, Then erscheint ein Formular mit „Anmeldename" und „Initialpasswort", Hauptaktion „Benutzer anlegen" und Nebenaktion „Abbrechen"; Fokus liegt auf der Überschrift/dem ersten Feld.
- **AC6 – Erfolg:** Given gültige Eingaben, When „Benutzer anlegen" betätigt wird, Then kehrt der Administrator zur Liste zurück, der neue Benutzer ist dort enthalten (Sortierung wie AC2), mit dem Textzusatz „Neu angelegt" markiert (nicht nur farblich), der Fokus liegt auf dem neuen Eintrag, die Zählung ist aktualisiert; die Markierung ist vorübergehend (nur in dieser Ansicht, bei reduzierter Bewegung bleibt sie bis zur nächsten Aktion), und es gibt keine zusätzliche Erfolgsmeldung (das Ergebnis ist in der Liste sichtbar).
- **AC7 – Anmeldename Pflicht/Form:** Given leerer, zu kurzer/langer oder unzulässiger Anmeldename, When gesendet wird, Then erscheint am Feld eine verständliche Meldung („Anmeldenamen eingeben" / „Der Anmeldename muss … Zeichen lang sein" / „… enthält unzulässige Zeichen"); Werte bleiben erhalten, Fokus auf dem ersten fehlerhaften Feld; Regeln vorab als Hilfetext sichtbar.
- **AC8 – Name bereits vergeben:** Given ein Benutzer mit gleichem Anmeldenamen existiert, When angelegt werden soll, Then erscheint am Feld „Dieser Anmeldename ist bereits vergeben."; nichts wird angelegt. (Groß-/Kleinschreibung gemäß Bibliotheksverhalten, siehe Notizen.)
- **AC9 – Passwortrichtlinie:** Given ein Initialpasswort verletzt die Richtlinie, When gesendet wird, Then erscheint am Feld die konkrete Regel (Hilfetext vorab); die Passwortfelder werden nach serverseitigem Fehler geleert, der Anmeldename bleibt.
- **AC10 – Hinweis zur Folge:** Given das Formular, Then steht als Hilfetext sichtbar: „Der Benutzer muss das Initialpasswort bei der ersten Anmeldung ändern." (Konsequenz vor der Aktion).
- **AC11 – Erstlogin des neuen Benutzers:** Given ein neu angelegter Benutzer, When er sich mit dem Initialpasswort anmeldet, Then gilt US-1.3 AC1–AC4; er sieht „Start" und „Mein Konto", aber nicht „Benutzer", und hat keinerlei weitere Rechte (Annahme, siehe Notizen). *(Demo-Schritt)*
- **AC12 – Abbrechen:** Given ein ausgefülltes Formular, When „Abbrechen" betätigt wird, Then kehrt der Administrator ohne Speichern zur Liste zurück; bei bereits eingegebenen Werten fragt eine gezielte Rückfrage „Eingaben verwerfen?" (Eingaben nennen: „Die Angaben für den neuen Benutzer gehen verloren.") mit sicherer Voreinstellung „Weiter bearbeiten"; ohne Eingaben keine Rückfrage. Das Verlassen per Navigation löst dieselbe Rückfrage aus.
- **AC13 – Doppelklick und Fehler:** Given ein laufender Anlegevorgang, When erneut betätigt wird, Then entsteht kein zweiter Benutzer; Serverfehler/CSRF folgen US-1.2 (AC5/AC8) und erhalten die Eingaben.
- **AC14 – Passwort nicht preisgeben:** Given das Anlegen, When Antworten, Logs und die Liste geprüft werden, Then erscheint das Initialpasswort nirgends außer im Eingabefeld des Administrators (kein Passwort in Antwort, Liste, Log, Adresse).

## UX-Kriterien

- **UX1 – Struktur:** Navigationspunkt „Benutzer" und Seitenüberschrift „Benutzer" werden nicht durch Eyebrow, Beschreibung oder weitere Listenüberschrift „Benutzer" wiederholt; Listeneinträge tragen kein Präfix „Benutzer:". Die Zählung „n Benutzer" steht am Listenanfang als Nebeninformation.
- **UX2 – Ebene:** Die Benutzerliste ist ein Ort mit eigener Adresse (Navigation); das Formular zum Anlegen ist eine Aufgabe mit eindeutiger Speicher-/Abbruchgrenze (eigene Adresse oder Dialog, Entscheidung beim Architekten); Instanzen (einzelne Benutzer) sind nicht Navigationspunkte oder Tabs.
- **UX3 – Layoutstabilität:** „Benutzer anlegen" steht an gleicher Stelle oberhalb der Liste; Änderung der Listenlänge verschiebt sie nicht.
- **UX4 – Tabelle/Responsiv:** Echte Tabellensemantik; auf schmalen Viewports bleibt jede Information und Funktion erreichbar (Umbruch/horizontales Scrollen der Tabelle erlaubt, Seite nicht); Aktionen haben eindeutige zugängliche Namen.
- **UX5 – Tastatur/A11y:** Alle Funktionen per Tastatur; Dialog (falls genutzt) fängt den Fokus, stellt ihn zurück; sichtbarer Fokus; Kontraste.
- **UX6 – Sprache:** Alle Texte über i18n; „Anmeldename" und „Benutzer" konsistent; keine technischen IDs, auch nicht in Adresse oder Tooltips, soweit sie sichtbar sind.
- **UX7 – Randfälle:** Anmeldenamen mit 200 Zeichen/ohne Zeichen führen nicht zu Überlauf oder Layoutbruch.

## Annahmen / Notizen

- **Annahme:** In E1 gibt es genau eine Administratorrolle; neue Benutzer sind einfache Benutzer ohne Verwaltungs- und Mandantenrechte. Rechte-/Rollen-/Gruppenzuordnung folgt später (E6), nicht in E1.
- **Annahme (O7):** Der Administrator vergibt das Initialpasswort selbst und teilt es außerhalb des Systems mit; kein E-Mail-Versand, keine Anzeige eines generierten Passworts.
- Zu klären (Architekt, Bibliotheksverhalten): Anmeldename-Regeln (Länge/Zeichen/Groß-Kleinschreibung); wie das Recht „Benutzer verwalten" in oopsecurity abgebildet wird; welche weiteren Benutzerattribute die Bibliothek kennt; Aussehen der Adresse einzelner Benutzer ohne technische ID (z. B. Anmeldename).
- Hinweis UX: Die Benutzerliste erfordert noch keine Suche; ab ca. 20 Benutzern neu bewerten.

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
| 2026-12-05 | Ready | Scope OUT nach Neuschnitt von US-1.5 angepasst (Zurücksetzen: US-1.5; Sperren/Entsperren: US-1.7, Backlog). Kriterien unverändert. |
