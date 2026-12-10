# Analyse: Laufzeit des Rauchtest-Volllaufs (E4 Teil 2, Stand Welle 2, 2026-12-10)

Gemessen am Volllauf 232/232 (Laufzeit 488 s) mit dem Audit-Log des Backends (`docker logs checkitsmoke-backend-1`, 1385 Audit-Zeilen) und den Schrittzeiten der Ausgabedatei.

| Befund | Wert |
|---|---|
| Schritte | 232, Summe der Schrittzeiten 489 s |
| Vorbereitungs- und Aufraeumschritte (eigener Mandant, Benutzer anlegen/loeschen) | 40 Schritte, 197 s (40 %) |
| Neue Abschnitte US-4.8 bis 4.16 | 27 Schritte, 177 s; jeder legt eigenen Mandanten samt Benutzern an (je ca. 15 s) |
| Anmeldungen (`LOGIN`) | 97, Median 1,43 s je Anmeldung, zusammen ca. 110 s |
| `CHANGE_OWN_PASSWORD` | 30, Median 1,57 s, zusammen ca. 48 s |
| `USER_CREATE` / `USER_UPDATE` / `USER_DELETE` | 35 / 35 / 34, Median 1,17 / 0,60 / 0,85 s, zusammen ca. 84 s |
| Summe Passwort-/Benutzeraktionen | ca. 240 s von 489 s (rund die Haelfte) |

Ursache: Jede Anmeldung und jede Passwortvergabe kostet eine Passwort-Hash-Berechnung der Sicherheitsbibliothek (ca. 0,6 bis 1,5 s; im Testprofil ersetzt ein schneller `TestPasswordHasher` sie, im Rauchtest-Stack nicht). Jeder neue Abschnitt legt nach dem Muster aus AGENTS.md (Lehren E4 Teil 1 (4)) eigene Benutzer an, meldet sich mehrfach an und aendert Passwoerter. Nicht der Browser oder das Warten (`settle` kostet nichts ohne Netzwerkaktivitaet) bestimmen die Zeit.

Weitere Zeitfresser der Welle 2 (nicht Laufzeit des Laufs, sondern Gesamtdauer): drei Volllaeufe statt einem (Reihenfolge-Regression aus US-4.12, danach Skriptabschnitte, die gegen die falsche Reihenfolge gruen geschrieben waren); Maven-Suite und Smoke-Stack gleichzeitig (Verbindungsabbrueche der Slice-Tests unter Last, allein gefahren 460/460 gruen).

Moegliche Hebel (Schaetzung, nicht umgesetzt): (a) Benutzer einmal anlegen und in mehreren Abschnitten wiederverwenden (viele `USER_*`/`CHANGE_OWN_PASSWORD` entfallen, ca. 100 s); (b) im Rauchtest-Stack eine schwaechere, konfigurierbare Hash-Staerke (ca. 200 s); (c) weniger Wechsel zwischen Rollen je Abschnitt.