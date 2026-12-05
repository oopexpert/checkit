# US-1.6: Benutzer löschen

- **Status:** Ready
- **Etappe:** E1 Login & Benutzerverwaltung
- **Priorität:** Should
- **Abhängigkeiten:** US-1.5 (Detailansicht), US-1.4

## Story

Als Administrator möchte ich einen nicht mehr benötigten Benutzer löschen, damit ausgeschiedene Personen keinen Zugang behalten und die Benutzerliste aktuell bleibt.

## INVEST-Begründung

Eigenständige destruktive Aktion mit eigener Bestätigung und Schutzregeln; klein und einzeln prüfbar.

## Scope

- IN: Aktion „Benutzer löschen" in der Detailansicht mit gezielter Bestätigung; Folgen für Sitzungen und Anmeldung; Schutz des eigenen Kontos und des letzten Administrators.
- OUT: Papierkorb/Rückgängig, Archivierung, Löschen mit Mandanten-/Rechte-Abhängigkeiten (kommt erst mit E2/E6: Verhalten dann klären, Referenzintegrität), Sammellöschen.

## Akzeptanzkriterien

- **AC1 – Bestätigung benennt Gegenstand und Folge:** Given die Detailansicht eines anderen Benutzers, When „Benutzer löschen" betätigt wird, Then erscheint eine Bestätigung: Überschrift „Benutzer „anna" löschen?" (Anmeldename), Text „Das Konto wird endgültig entfernt, der Benutzer kann sich nicht mehr anmelden. Das lässt sich nicht rückgängig machen.", Aktionen „Benutzer löschen" (Hauptaktion, benennt das Ergebnis) und „Abbrechen".
- **AC2 – Sichere Voreinstellung/Fokus:** Given die Bestätigung, Then liegt der Fokus zuerst auf „Abbrechen", der Fokus ist gefangen, Escape bricht ab, nach dem Schließen kehrt der Fokus zum Auslöser zurück; kein generisches „Sind Sie sicher?".
- **AC3 – Abbrechen:** Given die Bestätigung, When „Abbrechen" betätigt wird, Then bleibt der Benutzer unverändert.
- **AC4 – Löschen:** Given die Bestätigung, When „Benutzer löschen" betätigt wird, Then kehrt der Administrator zur Benutzerliste zurück, der Eintrag fehlt, die Zählung („n Benutzer") ist aktualisiert, und der Fokus liegt auf der Hauptüberschrift; es erscheint keine zusätzliche Erfolgsmeldung (der Eintrag ist verschwunden, die Liste zeigt es). *(Integration)*
- **AC5 – Folgen für den gelöschten Benutzer:** Given der gelöschte Benutzer hatte eine Sitzung bzw. versucht sich anzumelden, When er danach eine Anfrage sendet/sich anmeldet, Then wird die Anfrage abgewiesen („nicht angemeldet") bzw. erscheint die generische Meldung „Anmeldename oder Passwort ist falsch." (US-1.1 AC6). Der Anmeldename kann danach neu vergeben werden (Annahme, Bibliotheksverhalten bestätigen).
- **AC6 – Kein Löschen des eigenen Kontos:** Given der Administrator öffnet sein eigenes Konto, When er die Aktionen sucht, Then wird „Benutzer löschen" nicht angeboten (sichtbare Erklärung, wie US-1.5 AC5); das Backend lehnt den direkten Aufruf zum Löschen des eigenen Kontos ab.
- **AC7 – Letzter Administrator:** Given der Benutzer ist der letzte Administrator, When gelöscht werden soll, Then lehnt das Backend (Bibliotheksverhalten) ab, die Oberfläche zeigt „Der letzte Administrator kann nicht gelöscht werden." in der Bestätigung/nahe der Aktion, und der Zustand ist unverändert. *(Test auf Bibliotheksebene mit zusätzlichem Test-Administrator)*
- **AC8 – Berechtigung:** Given ein Benutzer ohne Administratorrecht oder anonym, When die Löschfunktion aufgerufen wird, Then → „verboten" bzw. „nicht angemeldet" ohne Datenpreisgabe; es wird nichts gelöscht.
- **AC9 – Bereits gelöscht:** Given der Benutzer wurde zwischenzeitlich gelöscht, When bestätigt wird, Then erscheint „Dieser Benutzer existiert nicht mehr."; die Liste wird aktualisiert, es entsteht kein Fehler.
- **AC10 – Fehler/CSRF/Doppelklick:** Given Serverfehler, ungültiger CSRF-Nachweis oder doppelte Betätigung, Then gilt US-1.2 AC5/AC8; es wird höchstens einmal gelöscht; der Dialog bleibt bei Fehlern offen mit Meldung nahe der Aktion.

## UX-Kriterien

- **UX1 – Platzierung:** „Benutzer löschen" ist eine bewusst abgesetzte Aktion im Detail (nicht als Zeilenaktion der Liste, nicht neben Alltagsaktionen wie „Passwort zurücksetzen" (US-1.5; später „Benutzer sperren/entsperren", US-1.7)), aber in der Arbeitsansicht „Benutzer" (nicht in Systemeinstellungen), da Benutzerpflege häufige Administration ist; Bestätigung bleibt erhalten.
- **UX2 – Wahrnehmbarkeit/A11y:** Dialog mit Rolle und Namen (Überschrift), Fokus gefangen und zurückgesetzt, Aktionsnamen zugänglich eindeutig; Kontraste; destruktive Aktion nicht nur farblich erkennbar.
- **UX3 – Responsiv:** Dialog und Detailansicht von 320 px bis Desktop vollständig bedienbar; 200 % Zoom ohne Funktionsverlust.
- **UX4 – Sprache:** Texte über i18n; Aktion heißt in Auslöser, Bestätigung und Ergebnis „Benutzer löschen" (eine Namensgebung); Anführungszeichen typografisch („…").
- **UX5 – Robustheit:** Lange Anmeldenamen (200 Zeichen) brechen im Dialogtitel um, ohne zu überlaufen.

## Annahmen / Notizen

- Löschen ist endgültig; Rückgängig-Fenster ist nicht möglich bzw. nicht vorgesehen (Bibliothek löscht das Konto).
- Zu klären (Architekt): Was löscht oopsecurity mit (Sitzungen, Berechtigungen, Gruppenmitgliedschaften), Auditverhalten (läuft in der Bibliothek, keine UI in E1).
- Später: Sobald Benutzer Mandanten-/Rollenzuordnungen haben (E6), Löschverhalten und Referenzintegrität erneut prüfen.

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
| 2026-12-05 | Ready | Querverweise nach Neuschnitt von US-1.5 aktualisiert (Selbstschutz jetzt „US-1.5 AC5"; UX1 ohne Sperraktionen). Inhalt unverändert. |
