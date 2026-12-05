# US-0.2: Backend mit Statusabfrage (inkl. Datenbankstatus) und versionierten Migrationen

- **Status:** Ready
- **Etappe:** E0 Fundament
- **Priorität:** Must
- **Abhängigkeiten:** US-0.1 (Datenbank läuft)

## Story

Als Entwickler möchte ich ein Backend, das beim Start die Datenbank per versionierter Migration auf den erwarteten Stand bringt und eine Statusabfrage mit Datenbankprüfung anbietet, damit ich sicher weiß, dass der technische Durchstich (Webserver, Dependency Injection, Datenbank) funktioniert, und spätere Stories darauf aufsetzen können.

## INVEST-Begründung

Baut nur auf der Datenbank auf; liefert ein einzeln prüfbares Ergebnis (Statusantwort, Migrationshistorie, grüner `mvn test`). Klein gehalten: eine technische Migration, ein Endpunkt. Wert: Absicherung der Risiken R2–R4 (oopdi-Regeln, Javalin+oopdi, Java 17/21).

## Scope

- IN: Webserver-Start; Statusendpunkt (anonym erreichbar) mit Gesamt-, Anwendungs- und Datenbankstatus; Datenbankprüfung mit Zeitbegrenzung; automatisches Einspielen versionierter Migrationen beim Start mit genau einer ersten technischen Migration; Aufbau der Fachlogik nach oopdi-Regeln (verwaltete Klassen, ein Konstruktor, nicht `final`, keine `new`-Konstruktion verwalteter Klassen); Schichtenstruktur `adapters`/`bootstrap` → `application` → `domain`; Beispieltests; Kompatibilitätsnachweis der Sicherheitsbibliothek unter Java 21.
- OUT: Anmeldung/Sicherheitsfunktionen (E1), Fachdaten, Docker-Image des Backends (US-0.4), weitere Migrationen, Observability über den Statusendpunkt hinaus.

## Akzeptanzkriterien

- **AC1 – Status ok:** Given Datenbank und Backend laufen, When der Statusendpunkt aufgerufen wird, Then antwortet er erfolgreich mit Gesamtstatus „ok" sowie getrennten Statuswerten für Backend und Datenbank („ok"). *(Integration)*
- **AC2 – Datenbank ausgefallen:** Given das Backend läuft, die Datenbank ist gestoppt, When der Statusendpunkt aufgerufen wird, Then antwortet er innerhalb einer begrenzten Zeit (Zeitlimit legt der Architekt fest, keine Endloswartezeit) mit einem Fehlerstatus: Backend „ok", Datenbank „nicht erreichbar", Gesamtstatus „Fehler" (nicht-erfolgreicher HTTP-Status). *(Integration)*
- **AC3 – Selbstheilung:** Given die Datenbank war ausgefallen und wird wieder gestartet, When der Statusendpunkt erneut aufgerufen wird, Then meldet er wieder „ok", ohne dass das Backend neu gestartet wurde.
- **AC4 – Keine Preisgabe interner Details:** Given ein Ausfall der Datenbank, When der Statusendpunkt antwortet, Then enthalten Antwort und Logzeile weder Zugangsdaten, Verbindungszeichenfolge noch Stacktrace in der Antwort an den Aufrufer.
- **AC5 – Anonym erreichbar:** Given kein Anmeldenachweis, When der Statusendpunkt aufgerufen wird, Then wird er beantwortet (er enthält nur Statuswerte, keine Fachdaten).
- **AC6 – Migration beim Start:** Given eine leere Datenbank, When das Backend startet, Then wird die erste versionierte Migration eingespielt und ist in der Migrationshistorie sichtbar; bei erneutem Start wird sie nicht wiederholt; das Schema wird ausschließlich über Migrationen verändert. *(Integration)*
- **AC7 – Start ohne Datenbank:** Given die Datenbank ist beim Start nicht erreichbar, When das Backend startet, Then startet es nicht in einem halb migrierten Zustand, sondern bricht mit einer verständlichen Logmeldung (ohne Zugangsdaten) ab oder wartet kontrolliert (Verhalten legt der Architekt fest, muss in US-0.4 zum Compose-Start passen).
- **AC8 – DI-Durchstich:** Given die Statusprüfung ist über Dependency Injection aufgebaut, When ein automatisierter Test die Prüfung mit einer austauschbaren Datenbankprüfung (ok/ausgefallen) ausführt, Then liefert sie je Fall das erwartete Ergebnis; die oopdi-Regeln sind durch Test oder dokumentierte Prüfung nachweisbar (Risiken R2, R3).
- **AC9 – Java-21-Kompatibilität der Sicherheitsbibliothek:** Given `security:1.0.0` (Java 17) ist als Abhängigkeit eingebunden, When `mvn test` unter JDK 21 läuft, Then belegt mindestens ein Test, dass die Bibliothek unter Java 21 geladen und grundlegend (z. B. In-Memory-Konfiguration) genutzt werden kann (Risiko R4; Umfang entscheidet der Architekt).
- **AC10 – Testbefehl:** Given der Umgebungs-Setup aus `AGENTS.md`, When `mvn test` ausgeführt wird, Then laufen alle Tests grün, mindestens je ein Test für AC1/AC2 (Status) und AC8.

## Annahmen / Notizen

- Keine UI; UX-Kriterien entfallen. Pfad und Antwortformat des Statusendpunkts legt der Architekt fest (Vorschlag: `/api/health`, JSON).
- **Für den Architekten – Koexistenz Migrationen und `sec_*`:** Die Bibliothek oopsecurity verwaltet ihr PostgreSQL-Schema (`sec_*`) selbst. Zu klären: Wer legt es an (Bibliothek beim Start oder durch Anwendungsmigration), wie vermeiden die eigenen versionierten Migrationen Konflikte, in welcher Reihenfolge wird gestartet, und wie wird dies getestet? Entscheidung in `architecture.md` festhalten (spätestens relevant für US-1.1).
- Die erste Migration ist bewusst rein technisch (z. B. Anwendungs-Metadaten); es gibt keine Fachtabellen.

## Verlauf

| Datum | Status | Anmerkung |
|---|---|---|
| 2026-12-05 | Ready | Story erstellt (Product Owner) |
