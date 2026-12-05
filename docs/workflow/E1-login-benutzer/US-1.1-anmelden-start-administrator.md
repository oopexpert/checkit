# US-1.1: Anmelden mit dem Start-Administrator

- **Status:** Ready
- **Etappe:** E1 Login & Benutzerverwaltung
- **Priorität:** Must (Sicherheitsdurchstich, Risiko R1)
- **Abhängigkeiten:** E0 komplett (insbesondere US-0.2 Migrationen/Koexistenz mit `sec_*`, US-0.3 Frontend-Gerüst)

## Story

Als Administrator möchte ich mich mit dem beim ersten Start angelegten Start-Administrator über eine Anmeldeseite anmelden, damit nur ich als berechtigter Betreiber Zugang zur Anwendung erhalte.

## INVEST-Begründung

Vertikaler Durchstich: Start-Administrator → Anmeldeseite → sichere Sitzung → minimale geschützte Startseite. Unabhängig von Abmelden/Passwortwechsel/Benutzerpflege prüfbar. Bündelt bewusst die sicherheitskritischen Grundlagen (Cookie, CSRF, Kontextbindung), damit alle Folge-Stories sie nur nutzen. Wert: erste geschützte Anwendung.

## Scope

- IN: Anlage des Start-Administrators beim ersten Start über oopsecurity; Anmeldeseite; Anmeldung mit Sitzung (HttpOnly-Cookie); CSRF-Schutz für alle Änderungsanfragen inkl. Anmeldung; Bindung und Lösen des Sicherheitskontexts je Anfrage; minimale geschützte Startseite („Start", zeigt den angemeldeten Benutzer); Umleitung nicht angemeldeter Zugriffe zur Anmeldeseite; verständliche Fehlermeldungen; i18n-Schlüssel.
- OUT: Abmelden, Anwendungsrahmen, Sitzungsablauf-Hinweis (US-1.2); Passwortwechsel und Erstlogin-Zwang (US-1.3); Benutzerverwaltung (US-1.4–1.6); Selbstregistrierung und „Passwort vergessen" (Annahme O7: nicht vorgesehen).

## Akzeptanzkriterien

### Start-Administrator

- **AC1 – Anlage beim ersten Start:** Given eine frisch migrierte Datenbank ohne Benutzer, When das Backend das erste Mal startet, Then existiert genau ein Administrator mit dem festen Anmeldenamen `security_admin` (nicht konfigurierbar) und einem Initialpasswort; nur das Passwort stammt aus der Konfiguration (`.env`). *(Integration)*
- **AC2 – Initialpasswort bleibt geheim:** Given der Start-Administrator wird angelegt, When Logs, HTTP-Antworten (inkl. Statusendpunkt) und Repository geprüft werden, Then erscheint das Initialpasswort nirgends dort; es erreicht den Betreiber nur auf dem in der README beschriebenen lokalen Weg. Für die Demo wird es über die Pflicht-Umgebungsvariable `SECURITY_ADMIN_PASSWORD` aus `.env` vorgegeben (nur sichtbar markierter Dummy-Wert in `.env.example`; Start bricht ohne gültigen Wert mit einer Meldung ab, die nur den Variablennamen nennt; Festlegung des Architekten, siehe Notizen).
- **AC3 – Idempotenz:** Given der Start-Administrator existiert, When das Backend erneut startet, Then entsteht kein zweiter Administrator, und ein bereits geänderter Passwortzustand wird nicht überschrieben.

### Anmelden

- **AC4 – Erfolgreiche Anmeldung:** Given die Anmeldeseite und gültige Zugangsdaten eines aktiven Benutzers, When „Anmelden" betätigt wird, Then erscheint die geschützte Startseite; der Fokus liegt auf deren Hauptüberschrift; es wird keine Erfolgsmeldung angezeigt (der Kontextwechsel ist selbsterklärend).
- **AC5 – Sitzung nur per HttpOnly-Cookie:** Given eine erfolgreiche Anmeldung, When die Antwort und der Browserzustand untersucht werden, Then wird die Sitzung über ein HttpOnly-Cookie (mit Same-Site-Schutz; `Secure`, sobald HTTPS genutzt wird) geführt; das Sitzungs-Token erscheint weder im Antworttext, noch in der Adresse, noch ist es für Skripte lesbar.
- **AC6 – Falsche Zugangsdaten:** Given ein falsches Passwort oder ein unbekannter Anmeldename, When „Anmelden" betätigt wird, Then erscheint dieselbe Meldung („Anmeldename oder Passwort ist falsch.") in beiden Fällen (keine Benutzer-Erkennung), der Anmeldename bleibt erhalten, das Passwortfeld wird geleert, der Fokus liegt auf dem Passwortfeld, und die Meldung ist programmatisch mit dem Formular verknüpft und wird angesagt.
- **AC7 – Vorübergehende Anmeldesperre:** Given ein Konto ist nach mehreren Fehlversuchen vorübergehend gesperrt, When der Benutzer korrekte Zugangsdaten eingibt, Then erscheint dieselbe Meldung wie bei falschen Zugangsdaten („Anmeldename oder Passwort ist falsch.", AC6), und es entsteht keine Sitzung. Die Anmeldeseite zeigt stets (nicht erst nach einem Fehlversuch) den statischen Hinweis „Nach mehreren Fehlversuchen wird das Konto vorübergehend gesperrt."; der Hinweis verrät nichts über die Existenz eines Kontos und ist programmatisch dem Formular zugeordnet. *(Integration; Schwelle und Dauer der Sperre liefert die Bibliothek mit Standardwerten, keine eigene Sperrlogik)*
- **AC8 – Fehler des Systems:** Given das Backend ist nicht erreichbar oder meldet einen Fehler, When „Anmelden" betätigt wird, Then erscheint eine verständliche Meldung („Die Anmeldung ist zurzeit nicht möglich. Versuchen Sie es später erneut."), nie Rohmeldung, Stacktrace oder technische IDs; Eingaben bleiben erhalten.
- **AC9 – Pflichtfelder:** Given leerer Anmeldename oder leeres Passwort, When „Anmelden" betätigt wird, Then erscheint am jeweiligen Feld eine Inline-Meldung („Anmeldenamen eingeben" / „Passwort eingeben"), der Fokus wandert auf das erste fehlerhafte Feld, es wird keine Anfrage gesendet.

### Schutz und Sicherheitskontext

- **AC10 – Geschützte Startseite:** Given keine gültige Sitzung, When die Adresse der Startseite oder eine Backend-Anfrage für geschützte Daten aufgerufen wird, Then wird im Browser zur Anmeldeseite geleitet, und das Backend antwortet „nicht angemeldet" ohne Fachdaten.
- **AC11 – Bereits angemeldet:** Given eine gültige Sitzung, When die Anmeldeseite aufgerufen wird, Then wird zur Startseite geleitet.
- **AC12 – CSRF bei Anmeldung:** Given eine Anmeldeanfrage ohne gültigen CSRF-Nachweis, When sie gesendet wird, Then wird sie abgelehnt (keine Sitzung entsteht); die Oberfläche zeigt eine verständliche Meldung und bietet an, es erneut zu versuchen. Anmeldung mit gültigem Nachweis gelingt. *(Integration)*
- **AC13 – Kontext je Anfrage (Risiko R1):** Given zwei Benutzer senden gleichzeitig und nacheinander Anfragen auf denselben Serverthreads, When jeweils die Identität im Sicherheitskontext geprüft wird, Then sieht jede Anfrage nur ihre eigene Identität; eine anonyme Anfrage nach einer angemeldeten sieht keine Identität; der Kontext wird auch bei Fehlern/Ausnahmen gelöst. *(Integrationstest; Erfolgssignal laut Roadmap)*
- **AC14 – Doppelklick:** Given ein laufender Anmeldevorgang, When „Anmelden" erneut betätigt wird, Then wird nicht doppelt gesendet.
- **AC15 – Statusendpunkt bleibt öffentlich:** Given kein Anmeldenachweis, When der Statusendpunkt aufgerufen wird, Then antwortet er weiterhin (E0-Verhalten bleibt erhalten, Statusseite weiter anonym).

## UX-Kriterien

- **UX1 – Aufgabe/Struktur:** Die Anmeldeseite hat eine Hauptüberschrift „Anmelden", die Felder „Anmeldename" und „Passwort" und genau eine Hauptaktion „Anmelden" (benannt nach dem Ergebnis); kein Eyebrow, kein umschreibender Text (einzige Ausnahme: der statische Hinweis zur Anmeldesperre aus AC7), keine Wiederholung des Begriffs über die Überschrift/Button-Kombination hinaus. Kein „Abbrechen" (kein sinnvolles Ziel).
- **UX2 – Formularverhalten:** Sichtbare Labels (kein Platzhalter als einziges Label); Passwortfeld verdeckt, mit `autocomplete` für Anmeldename und aktuelles Passwort; Einfügen ist nie blockiert; Enter sendet; „Anmelden" ist aktiv, solange kein Request läuft (nur der Absender wartet auf Vollständigkeit, Pflichtfeldfehler erscheinen beim Absenden).
- **UX3 – Rückmeldung:** Ladezustand während der Anmeldung sichtbar („Anmeldung läuft…") und angesagt; Fehlermeldungen als Text am Formular, nicht nur farblich.
- **UX4 – Tastatur/A11y:** Alle Funktionen per Tastatur in logischer Reihenfolge; sichtbarer Fokus; Skip-Link zum Hauptinhalt; Kontraste ≥ 4,5:1 / 3:1.
- **UX5 – Responsiv:** Von 320 px bis Desktop und bei 200 % Zoom bleiben Felder, Hinweise und Button vollständig erreichbar; kein horizontaler Scroll.
- **UX6 – Sprache:** Alle Texte über i18n-Schlüssel (de als Standard); keine technischen IDs oder Infrastrukturbegriffe; einheitliche Anrede (neutral, Sie-Form bei Sätzen).
- **UX7 – Startseite (minimal):** Hauptüberschrift „Start", ein Satz mit dem angemeldeten Anmeldenamen („Angemeldet als …"); sonst nichts Fachliches.

## Annahmen / Notizen

- **O7 (Annahme):** Keine Selbstregistrierung, kein „Passwort vergessen"; Benutzer legt nur der Administrator an (US-1.4); Passwortrücksetzen nur durch den Administrator (US-1.5).
- **Entschieden (Architekt, vom Auftraggeber akzeptiert; Weg Initialpasswort):** Die Bibliothek akzeptiert ein vorgegebenes Initialpasswort (wirkt nur beim ersten Anlegen). `SECURITY_ADMIN_PASSWORD` ist Pflicht (Compose bricht ohne Wert ab), das Konto ist als „Passwortwechsel erforderlich" markiert (siehe US-1.3), nichts wird ausgegeben oder geloggt. Details: `design.md`, Abschnitt 2.
- **Anmeldesperre (Architekt):** Es gibt keine administrative Sperre in der Bibliothek, nur die automatische vorübergehende Anmeldesperre je Konto (Standardwerte). Sie ist von „falsches Passwort" bewusst nicht unterscheidbar (Schutz vor Benutzer-Erkennung); deshalb gleiche Meldung (AC7) und statischer Hinweis. Eine administrative Sperre mit eigener Meldung ist als Backlog-Story US-1.7 vorgemerkt.
- Anmeldename- und Passwortregeln sowie CSRF-Auslieferung/Sitzungsdauer sind in `design.md` (Abschnitte 2 und 5) festgelegt.
- Der Anmeldename des Start-Administrators ist fest `security_admin` und kein Geheimnis; das Passwort dagegen schon (Konfiguration aus `.env`).

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
| 2026-12-05 | Ready (Rückfrage an PO) | Architekt: **AC7 ist mit `security:1.0.0` technisch nicht erfüllbar.** Die Bibliothek kennt keine administrative Sperre, nur die automatische Anmeldesperre (5 Fehlversuche/15 min ⇒ 15 min je Konto) und liefert bei falschem Passwort, unbekanntem Namen und gesperrtem Konto dieselbe `LoginException` (bewusst, kein Benutzer-Erkennen). Vorschlag zur Neufassung von AC7 und Begründung: `docs/workflow/E1-login-benutzer/design.md`, Abschnitte 1 und 3. AC1: Anmeldename des Start-Administrators ist fest `security_admin` (Bibliothek), nur das Passwort ist Konfiguration (`SECURITY_ADMIN_PASSWORD`). Übrige Kriterien erfüllbar. |
| 2026-12-05 | Ready | AC7/AC1 gemäß Architektur angepasst, Auftraggeber akzeptiert. AC7 jetzt „Vorübergehende Anmeldesperre" (gleiche Meldung wie AC6, keine Sitzung, statischer Hinweis „Nach mehreren Fehlversuchen wird das Konto vorübergehend gesperrt."); AC1: fester Anmeldename `security_admin`, nur Passwort aus `.env`; AC2, UX1 und Notizen konsistent nachgezogen (Architektur-Festlegungen zum Initialpasswort übernommen). Administrative Sperre mit eigener Meldung nach US-1.7 (Backlog) verschoben. |
