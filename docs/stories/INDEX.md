# Story-Index CheckIt (Neuaufbau)

Gesamtindex aller Stories. Story-Dateien werden fortgeschrieben, nie gelöscht. Status: Draft / Ready / In Progress / Done.

| ID | Titel | Etappe | Status | Datei |
|---|---|---|---|---|
| US-0.1 | Lokale Datenbank per Docker Compose mit Konfiguration ohne Geheimnisse | E0 Fundament | Done | [US-0.1](../workflow/E0-fundament/US-0.1-datenbank-docker-compose.md) |
| US-0.2 | Backend mit Statusabfrage (inkl. Datenbankstatus) und versionierten Migrationen | E0 Fundament | Done | [US-0.2](../workflow/E0-fundament/US-0.2-backend-status-migrationen.md) |
| US-0.3 | Statusseite im Frontend mit Sprachdateien (i18n) | E0 Fundament | Done | [US-0.3](../workflow/E0-fundament/US-0.3-frontend-statusseite-i18n.md) |
| US-0.4 | Gesamtstart mit einem Befehl, Testbefehle und README mit Demo-Anleitung | E0 Fundament | Done | [US-0.4](../workflow/E0-fundament/US-0.4-gesamtstart-readme-demo.md) |
| US-1.1 | Anmelden mit dem Start-Administrator | E1 Login & Benutzerverwaltung | Done | [US-1.1](../workflow/E1-login-benutzer/US-1.1-anmelden-start-administrator.md) |
| US-1.2 | Abmelden, Anwendungsrahmen und Sitzungs-/Fehlerverhalten | E1 Login & Benutzerverwaltung | Done | [US-1.2](../workflow/E1-login-benutzer/US-1.2-abmelden-rahmen-fehlerverhalten.md) |
| US-1.3 | Passwort ändern (Pflicht beim Erstlogin, freiwillig unter „Mein Konto") | E1 Login & Benutzerverwaltung | Done | [US-1.3](../workflow/E1-login-benutzer/US-1.3-passwort-aendern-erstlogin.md) |
| US-1.4 | Benutzerliste und Benutzer anlegen | E1 Login & Benutzerverwaltung | Done | [US-1.4](../workflow/E1-login-benutzer/US-1.4-benutzerliste-anlegen.md) |
| US-1.5 | Benutzer-Passwort zurücksetzen | E1 Login & Benutzerverwaltung | Done | [US-1.5](../workflow/E1-login-benutzer/US-1.5-passwort-zuruecksetzen.md) |
| US-1.6 | Benutzer löschen | E1 Login & Benutzerverwaltung | Done | [US-1.6](../workflow/E1-login-benutzer/US-1.6-benutzer-loeschen.md) |
| US-1.7 | Benutzer sperren und entsperren | Backlog (E1-Folge, benötigt Erweiterung von oopsecurity um administrative Sperre) | Draft | [US-1.7](../workflow/E1-login-benutzer/US-1.7-benutzer-sperren-entsperren.md) |

Spätere Etappen (E2–E7) werden erst kurz vor ihrem Beginn in Stories zerlegt (siehe `docs/workflow/00-masterplan/roadmap.md`).

## Geplante Vorarbeiten für E2 (noch keine Stories)

Sieben technische Kandidaten (T-B1 bis T-B4, T-F1 bis T-F3), Abnahme und Reihenfolge in [vorarbeiten-aus-vergleich.md](../workflow/R1-retrospektive-e0-e1/vorarbeiten-aus-vergleich.md) (Ergebnis A4 der Retrospektive R1). Der Product Owner schneidet sie beim E2-Story-Schnitt zu Stories (`US-2.x`) und trägt sie dann in die Tabelle oben ein.

Weitere Projekt-Ergebnisse der Retrospektive R1 (Standardkriterien-Katalog, Story-Vorlage, Rauchtest-Skript, Auftragszuschnitt) und die projektübergreifenden Ergebnisse für das Agenten-Setup: [retrospektive.md](../workflow/R1-retrospektive-e0-e1/retrospektive.md). Katalog und Vorlage liegen als `docs/stories/standard-kriterien.md` und `docs/stories/_vorlage.md` vor.

Vorlage und Katalog für neue Stories: [_vorlage.md](_vorlage.md), [standard-kriterien.md](standard-kriterien.md). Browser-Rauchtest: scripts/smoke/.
