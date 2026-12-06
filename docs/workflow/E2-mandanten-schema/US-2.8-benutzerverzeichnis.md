# US-2.8: Benutzerverzeichnis der Anwendung (ENTFALLEN)

- **Status:** Entfallen
- **Etappe:** E2 Mandanten und Schema
- **Hinweis:** Diese Story entfällt durch **Auftraggeberentscheidung vom 2026-12-06** (Klärung K13 in [`story-schnitt.md`](story-schnitt.md)). Statt eines eigenen Benutzerverzeichnisses der Anwendung (Tabelle `user_directory`, `V3__user_directory`, Abgleich, Kompensation) erhält **jeder Manager auf der Wurzel (SecuritySystem) die schmale Rolle „User Directory Reader“** (nur Recht `SECURITY_USER_READ`; der Fachbegriff erscheint nie in der Oberfläche). Die Bibliothek `security:1.1.0` (`UserGroupHandler.getUsers`/`getUser`) liefert dem Manager dann alle Benutzer; die Anwendung gibt nur Anmeldenamen weiter und blendet technische Konten (z. B. `security_admin`) aus. Hintergrund: [`spike-rollenvergabe.md`](spike-rollenvergabe.md) Abschnitt 8, Pflicht 6 („keine schmale Benutzerabfrage“) war der Anlass für das Verzeichnis; die Rolle löst es ohne zweite Datenhaltung. Technische Umsetzung: [`design.md`](design.md) (Abschnitt 1 Tabelle `user_directory` und Abschnitt 2.2 sind durch diese Entscheidung überholt; Anpassung durch `@architect`).
- **Größe/Priorität/Abhängigkeiten:** entfallen (frühere Welle 4, abhängig von US-2.6)

## Begründung

Ein zweites Verzeichnis neben der Bibliothek hätte Konsistenzfragen erzeugt (Teilausfall beim Anlegen/Löschen, Bestand, Abgleich in der Administratorsitzung). Die Rolle „User Directory Reader“ nutzt die Leserechte der Bibliothek selbst, braucht keine Migration und keinen Abgleich und verlangt nur, dass die Rolle zusammen mit der Manager-Berechtigung vergeben und entzogen wird.

## Entfallene Akzeptanzkriterien und neuer Ort

| Frühere AC | Entscheidung | Neuer Ort |
|---|---|---|
| AC1 Anlegen (Eintrag im Verzeichnis) | entfällt, kein Verzeichnis | – |
| AC2 Kompensation beim Anlegen | entfällt; Teilausfall betrifft jetzt Manager-Berechtigung und Rolle | US-2.12 AC13 (erst Berechtigung, dann Rolle, Wiederanlauf) |
| AC3 Löschen (Eintrag entfernen) | entfällt | – |
| AC4 Abgleich/Bestand/Seed | entfällt; die Bibliothek kennt alle Benutzer | – |
| AC5 Technische Konten ausblenden | wandert | US-2.12 AC2 (Administrator-Auswahl), US-2.15 AC7 (Manager-Auswahl) |
| AC6 Auflösung Anmeldename → Benutzerbezug | wandert; 422 `USERNAME_UNKNOWN` | US-2.12 AC7, US-2.15 AC4 |
| AC7 Nur Administrator, keine Geheimnisse | wandert: Antworten enthalten nur Anmeldenamen | US-2.12 AC10, US-2.15 AC7 |
| AC8 Migration `V3__user_directory` | entfällt; Flyway-Nummer V3 bleibt unbesetzt (V4/V5 bleiben fest vergeben, Lücke ist zulässig, Bestätigung `@architect`) | – |
| (neu) Rolle „User Directory Reader“ einrichten und begrenzen | | US-2.7 AC1, AC10 |
| (neu) Rolle mit Manager-Berechtigung vergeben, entziehen, zählen | | US-2.12 AC12/AC13, US-2.13 AC6/AC7, US-2.29 AC8 |

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:30 | Aus Story-Schnitt, Entscheidung 2 der Zusammenfassung, `design.md` Abschnitt 2.2 |
| Entfallen | 2026-12-06 | Auftraggeberentscheidung: Rolle „User Directory Reader“ statt Benutzerverzeichnis (K13); nie begonnen, kein Commit |
