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
| US-2.1 | Typisierte Routenrollen, sicher per Vorgabe, zentrale CSRF-Prüfung (T-B1) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.1](../workflow/E2-mandanten-schema/US-2.1-routenrollen-csrf.md) |
| US-2.2 | Formularbausteine (Feld, Fokus auf ersten Fehler, Meldungsabbildung) (T-F1) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.2](../workflow/E2-mandanten-schema/US-2.2-formularbausteine.md) |
| US-2.3 | Strengeres Rückkehrziel nach Anmeldung (T-F2) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.3](../workflow/E2-mandanten-schema/US-2.3-rueckkehrziel.md) |
| US-2.4 | JSON-Lesen zentral und streng, Feldmapping im Übersetzer (T-B2 + T-B4) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.4](../workflow/E2-mandanten-schema/US-2.4-json-lesen-feldmapping.md) |
| US-2.5 | Layout-Routen (angemeldet, Benutzerverwaltung) (T-F3) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.5](../workflow/E2-mandanten-schema/US-2.5-layout-routen.md) |
| US-2.6 | `SessionToken` als Wertobjekt mit maskiertem `toString` (T-B3) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.6](../workflow/E2-mandanten-schema/US-2.6-session-token.md) |
| US-2.7 | Rollen Prüfer und Manager einrichten, Obergrenze absichern (Rechte-Bootstrap) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.7](../workflow/E2-mandanten-schema/US-2.7-rechte-bootstrap.md) |
| US-2.8 | Benutzerverzeichnis der Anwendung (entfallen: ersetzt durch Leserolle für Manager, K13) | E2 Mandanten & Schema-Stammdaten | Entfallen | [US-2.8](../workflow/E2-mandanten-schema/US-2.8-benutzerverzeichnis.md) |
| US-2.9 | Mandant anlegen und auflisten (Muster Pflegeseite) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.9](../workflow/E2-mandanten-schema/US-2.9-mandant-anlegen-liste.md) |
| US-2.10 | Vergabe-Protokoll (Zuordnung, Entzug, Ablehnung) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.10](../workflow/E2-mandanten-schema/US-2.10-vergabe-protokoll.md) |
| US-2.11 | Mandant umbenennen | E2 Mandanten & Schema-Stammdaten | Done | [US-2.11](../workflow/E2-mandanten-schema/US-2.11-mandant-umbenennen.md) |
| US-2.12 | Manager einem Mandanten zuordnen, Liste der Manager | E2 Mandanten & Schema-Stammdaten | Done | [US-2.12](../workflow/E2-mandanten-schema/US-2.12-manager-zuordnen.md) |
| US-2.13 | Manager entziehen | E2 Mandanten & Schema-Stammdaten | Done | [US-2.13](../workflow/E2-mandanten-schema/US-2.13-manager-entziehen.md) |
| US-2.14 | Meine Mandanten und Mandantenkontext | E2 Mandanten & Schema-Stammdaten | Done | [US-2.14](../workflow/E2-mandanten-schema/US-2.14-meine-mandanten.md) |
| US-2.15 | Prüfer zuordnen, Liste der Prüfer | E2 Mandanten & Schema-Stammdaten | Done | [US-2.15](../workflow/E2-mandanten-schema/US-2.15-pruefer-zuordnen.md) |
| US-2.16 | Prüfer entziehen | E2 Mandanten & Schema-Stammdaten | Done | [US-2.16](../workflow/E2-mandanten-schema/US-2.16-pruefer-entziehen.md) |
| US-2.17 | Kategorien anlegen und auflisten (Schema je Mandant) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.17](../workflow/E2-mandanten-schema/US-2.17-kategorien-anlegen-liste.md) |
| US-2.18 | Kategorie umbenennen | E2 Mandanten & Schema-Stammdaten | Done | [US-2.18](../workflow/E2-mandanten-schema/US-2.18-kategorie-umbenennen.md) |
| US-2.19 | Prüfmerkmaltypen anlegen und auflisten | E2 Mandanten & Schema-Stammdaten | Done | [US-2.19](../workflow/E2-mandanten-schema/US-2.19-pruefmerkmaltypen-anlegen-liste.md) |
| US-2.20 | Prüfmerkmaltyp ändern (Name und Einheit) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.20](../workflow/E2-mandanten-schema/US-2.20-pruefmerkmaltyp-aendern.md) |
| US-2.21 | Prüfobjekte anlegen und auflisten | E2 Mandanten & Schema-Stammdaten | Done | [US-2.21](../workflow/E2-mandanten-schema/US-2.21-pruefobjekte-anlegen-liste.md) |
| US-2.22 | Prüfobjekt umbenennen | E2 Mandanten & Schema-Stammdaten | Done | [US-2.22](../workflow/E2-mandanten-schema/US-2.22-pruefobjekt-umbenennen.md) |
| US-2.23 | Prüfmerkmaltyp einer Kategorie zuordnen, Gewichtung 1 bis 10 setzen und ändern | E2 Mandanten & Schema-Stammdaten | Done | [US-2.23](../workflow/E2-mandanten-schema/US-2.23-zuordnung-gewichtung.md) |
| US-2.24 | Prüfmerkmale eines Prüfobjekts anlegen, Maximalwert ändern, entfernen | E2 Mandanten & Schema-Stammdaten | Done | [US-2.24](../workflow/E2-mandanten-schema/US-2.24-pruefmerkmale.md) |
| US-2.25 | Zuordnung Prüfmerkmaltyp–Kategorie entfernen (erster Beleg für Löschen mit Abhängigkeit) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.25](../workflow/E2-mandanten-schema/US-2.25-zuordnung-entfernen.md) |
| US-2.26 | Prüfobjekt löschen (Fachkaskade auf seine Prüfmerkmale) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.26](../workflow/E2-mandanten-schema/US-2.26-pruefobjekt-loeschen.md) |
| US-2.27 | Kategorie löschen (blockiert durch Prüfobjekte, Zuordnungen werden mitgelöscht) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.27](../workflow/E2-mandanten-schema/US-2.27-kategorie-loeschen.md) |
| US-2.28 | Prüfmerkmaltyp löschen (blockiert durch Zuordnungen) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.28](../workflow/E2-mandanten-schema/US-2.28-pruefmerkmaltyp-loeschen.md) |
| US-2.29 | Mandant löschen (nur wenn leer, Zuordnungen werden aufgeräumt) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.29](../workflow/E2-mandanten-schema/US-2.29-mandant-loeschen.md) |
| US-2.30 | Rauchtest und Demo-Anleitung für E2 | E2 Mandanten & Schema-Stammdaten | Done | [US-2.30](../workflow/E2-mandanten-schema/US-2.30-rauchtest-demo-e2.md) |
| US-2.31 | Willkommensseite statt leerer Startseite (Nachtrag aus der E2-Abnahme) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.31](../workflow/E2-mandanten-schema/US-2.31-willkommensseite.md) |
| US-2.32 | Zuletzt bearbeitete Objekte auf der Startseite (Nachtrag aus der E2-Abnahme) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.32](../workflow/E2-mandanten-schema/US-2.32-zuletzt-bearbeitet.md) |
| US-2.33 | Knöpfe und Links: Hover, Unterstreichung, Lesbarkeit (Nachtrag aus der E2-Abnahme) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.33](../workflow/E2-mandanten-schema/US-2.33-knoepfe-und-links.md) |
| US-2.34 | Kopfzeile: Navigation mit Symbolen, Kontomenü, Anmeldename (Nachtrag aus der E2-Abnahme) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.34](../workflow/E2-mandanten-schema/US-2.34-kopfzeile-navigation-kontomenue.md) |
| US-2.35 | Layout-Feinschliff: Mandantenliste, Zuordnungsliste, Überschrift (Nachtrag aus der E2-Abnahme) | E2 Mandanten & Schema-Stammdaten | Done | [US-2.35](../workflow/E2-mandanten-schema/US-2.35-layout-feinschliff.md) |
| US-3.1 | Prüfprofil anlegen und auflisten (Schema des Mandanten) | E3 Prüfprofile & Qualitätsmerkmale | Done | [US-3.1](../workflow/E3-pruefprofile/US-3.1-pruefprofil-anlegen-liste.md) |
| US-3.2 | Prüfprofil umbenennen | E3 Prüfprofile & Qualitätsmerkmale | Done | [US-3.2](../workflow/E3-pruefprofile/US-3.2-pruefprofil-umbenennen.md) |
| US-3.3 | Qualitätsmerkmaltypen eines Prüfprofils anlegen und auflisten (Detailseite des Prüfprofils) | E3 Prüfprofile & Qualitätsmerkmale | Done | [US-3.3](../workflow/E3-pruefprofile/US-3.3-qualitaetsmerkmaltypen-anlegen-liste.md) |
| US-3.4 | Qualitätsmerkmaltyp umbenennen | E3 Prüfprofile & Qualitätsmerkmale | Done | [US-3.4](../workflow/E3-pruefprofile/US-3.4-qualitaetsmerkmaltyp-umbenennen.md) |
| US-3.5 | Qualitätsmerkmale setzen und entfernen (Matrix je Kategorie) | E3 Prüfprofile & Qualitätsmerkmale | Done | [US-3.5](../workflow/E3-pruefprofile/US-3.5-qualitaetsmerkmale-matrix.md) |
| US-3.6 | Löschblockaden aus E2 um Prüfprofile und Qualitätsmerkmale ergänzen | E3 Prüfprofile & Qualitätsmerkmale | Done | [US-3.6](../workflow/E3-pruefprofile/US-3.6-loeschblockaden-profile.md) |
| US-3.7 | Vorschau der notwendigen Bewertungen eines Prüfprofils | E3 Prüfprofile & Qualitätsmerkmale | Done | [US-3.7](../workflow/E3-pruefprofile/US-3.7-vorschau-notwendige-bewertungen.md) |
| US-3.8 | Qualitätsmerkmaltyp löschen (blockiert durch Qualitätsmerkmale) | E3 Prüfprofile & Qualitätsmerkmale | Done | [US-3.8](../workflow/E3-pruefprofile/US-3.8-qualitaetsmerkmaltyp-loeschen.md) |
| US-3.9 | Prüfprofil löschen (Kaskade in einer Transaktion mit Bestätigung) | E3 Prüfprofile & Qualitätsmerkmale | Done | [US-3.9](../workflow/E3-pruefprofile/US-3.9-pruefprofil-loeschen.md) |
| US-3.10 | Rauchtest und Demo-Anleitung für E3 | E3 Prüfprofile & Qualitätsmerkmale | Done | [US-3.10](../workflow/E3-pruefprofile/US-3.10-rauchtest-demo-e3.md) |
| US-3.11 | Maximalwert als Dezimalzahl (Vorarbeit vor E4, Nachtrag) | E3 Prüfprofile & Qualitätsmerkmale | Done | [US-3.11](../workflow/E3-pruefprofile/US-3.11-maximalwert-dezimal.md) |
| US-4.1 | Prüfprofil erstmals freigeben (eingefrorene Version 1 von Prüfschema und Prüfprofil) | E4 Prüfung durchführen, Teil 1 Versionierung | Done | [US-4.1](../workflow/E4-pruefung/US-4.1-pruefprofil-erstmals-freigeben.md) |
| US-4.2 | Änderungen erkennen und erneut freigeben (Version 2 und folgende) | E4 Prüfung durchführen, Teil 1 Versionierung | Done | [US-4.2](../workflow/E4-pruefung/US-4.2-aenderungen-erkennen-erneut-freigeben.md) |
| US-4.3 | Mandant (Administrator) und Prüfprofil löschen, auch mit Versionen | E4 Prüfung durchführen, Teil 1 Versionierung | Done | [US-4.3](../workflow/E4-pruefung/US-4.3-mandant-und-profil-loeschen-mit-versionen.md) |
| US-4.4 | Rauchtest und Demo-Anleitung für E4 Teil 1 (Versionierung) | E4 Prüfung durchführen, Teil 1 Versionierung | Done | [US-4.4](../workflow/E4-pruefung/US-4.4-rauchtest-demo-versionierung.md) |
| US-4.5 | Prüfprofil nach der Freigabe nicht mehr löschbar (V-E4-10) | E4 Prüfung durchführen, Vorarbeit Teil 2 | Done | [US-4.5](../workflow/E4-pruefung/US-4.5-pruefprofil-nach-freigabe-nicht-loeschbar.md) |
| US-4.6 | Mandant löschen löscht alles (Administrator, V-E4-11) | E4 Prüfung durchführen, Vorarbeit Teil 2 | Done | [US-4.6](../workflow/E4-pruefung/US-4.6-mandant-loeschen-alles.md) |
| US-4.7 | „Standardmenge“ statt „Maximalwert“ (F-E4-10) | E4 Prüfung durchführen, Vorarbeit Teil 2 | Done | [US-4.7](../workflow/E4-pruefung/US-4.7-standardmenge-statt-maximalwert.md) |
| US-4.8 | Prüfer sieht die freigegebenen Prüfprofile (Bereich „Prüfungen“, Seite „Neue Prüfung“) | E4 Prüfung durchführen, Teil 2 | Done | [US-4.8](../workflow/E4-pruefung/US-4.8-pruefer-sieht-freigegebene-pruefprofile.md) |
| US-4.9 | Prüfung anlegen und Prüfungsliste (Ersteller, Version, Anlegezeitpunkt, offen) | E4 Prüfung durchführen, Teil 2 | Done | [US-4.9](../workflow/E4-pruefung/US-4.9-pruefung-anlegen-liste.md) |
| US-4.10 | Mandant löschen entfernt auch die Prüfungen (Wächter über alle Tabellen mit Mandantenbezug) | E4 Prüfung durchführen, Teil 2 | Done | [US-4.10](../workflow/E4-pruefung/US-4.10-mandant-loeschen-entfernt-pruefungen.md) |
| US-4.11 | Übersicht der Prüfung: Prüfobjekte und Prüfmerkmale aus der Version | E4 Prüfung durchführen, Teil 2 | Done | [US-4.11](../workflow/E4-pruefung/US-4.11-pruefung-uebersicht-struktur.md) |
| US-4.12 | Menge und Bewertung „x von y“ speichern (Backend: Regeln, Grenzen, Zurücknehmen) | E4 Prüfung durchführen, Teil 2 | Done | [US-4.12](../workflow/E4-pruefung/US-4.12-menge-bewertung-speichern.md) |
| US-4.13 | Erfassungsbildschirm je Prüfobjekt und Prüfmerkmal (Menge, Felder, Speichern ohne Speichernknopf) | E4 Prüfung durchführen, Teil 2 | Done | [US-4.13](../workflow/E4-pruefung/US-4.13-erfassungsbildschirm.md) |
| US-4.14 | Sammelklick „Alle n erfüllt, weiter“ und „Übrige m erfüllt, weiter“ | E4 Prüfung durchführen, Teil 2 | Done | [US-4.14](../workflow/E4-pruefung/US-4.14-sammelklick.md) |
| US-4.15 | „Nicht bewertet“ mit Begründung am Prüfmerkmal; Menge 0 gilt als begründet unbewertet | E4 Prüfung durchführen, Teil 2 | Done | [US-4.15](../workflow/E4-pruefung/US-4.15-begruendet-unbewertet-menge-null.md) |
| US-4.16 | Fortschrittsbalken, „Nächste offene Bewertung“, Fortsetzen an der letzten Position | E4 Prüfung durchführen, Teil 2 | Done | [US-4.16](../workflow/E4-pruefung/US-4.16-fortschritt-sprung.md) |
| US-4.17 | Prüfung abschließen mit Hinweis; abgeschlossene Prüfung nur lesbar | E4 Prüfung durchführen, Teil 2 | Done | [US-4.17](../workflow/E4-pruefung/US-4.17-pruefung-abschliessen.md) |
| US-4.18 | Manager öffnet eine abgeschlossene Prüfung wieder | E4 Prüfung durchführen, Teil 2 | Done | [US-4.18](../workflow/E4-pruefung/US-4.18-pruefung-wieder-oeffnen.md) |
| US-4.19 | Prüfung löschen (Prüfer eigene offene, Manager jede) mit Rückfrage und Zahl | E4 Prüfung durchführen, Teil 2 | Done | [US-4.19](../workflow/E4-pruefung/US-4.19-pruefung-loeschen.md) |
| US-4.20 | Lokaler Entwurf im Browser (IndexedDB), wiederholbares Senden, Sitzungsablauf ohne Datenverlust | E4 Prüfung durchführen, Teil 2 | Done | [US-4.20](../workflow/E4-pruefung/US-4.20-lokaler-entwurf-wiederholbares-senden.md) |
| US-4.21 | Gesamtlauf, Demo-Anleitung und Abnahme E4 Teil 2 | E4 Prüfung durchführen, Teil 2 | Done | [US-4.21](../workflow/E4-pruefung/US-4.21-rauchtest-demo-pruefung.md) |
| US-4.22 | Umbau Grundlage (cora, Profile, group, loginAs) und US-4.8/4.11 datenbasiert | E4 Nachlauf Altlauf-Umbau | Done | [US-4.22](../workflow/E4-pruefung/US-4.22-umbau-grundlage-anzeige.md) |
| US-4.23 | Umbau US-4.9 und US-4.10 datenbasiert | E4 Nachlauf Altlauf-Umbau | Done | [US-4.23](../workflow/E4-pruefung/US-4.23-umbau-beginnen-loeschen.md) |
| US-4.24 | Umbau US-4.12 bis US-4.14 datenbasiert | E4 Nachlauf Altlauf-Umbau | Done | [US-4.24](../workflow/E4-pruefung/US-4.24-umbau-erfassung-1.md) |
| US-4.25 | Umbau US-4.15, US-4.16 datenbasiert; alte Hilfen entfernen | E4 Nachlauf Altlauf-Umbau | Done | [US-4.25](../workflow/E4-pruefung/US-4.25-umbau-erfassung-2.md) |
| US-4.26 | Volllauf Welle 1 des Altlauf-Umbaus | E4 Nachlauf Altlauf-Umbau | Done | [US-4.26](../workflow/E4-pruefung/US-4.26-umbau-volllauf-welle-1.md) |
| US-4.27 | Umbau US-4.6, US-4.5, US-4.1 datenbasiert | E4 Nachlauf Altlauf-Umbau | Done | [US-4.27](../workflow/E4-pruefung/US-4.27-umbau-loeschen-freigabe-1.md) |
| US-4.28 | Umbau US-4.3, US-4.2, US-4.4 datenbasiert; Volllauf Welle 2 | E4 Nachlauf Altlauf-Umbau | Done | [US-4.28](../workflow/E4-pruefung/US-4.28-umbau-freigabe-2.md) |
| US-4.29 | smoke.mjs grob in Themen-Dateien schneiden | E4 Nachlauf Skript-Pflege | Done | [US-4.29](../workflow/E4-pruefung/US-4.29-smoke-in-themen-schneiden.md) |
| US-4.30 | Erfassung: Bewertungsart je Zeile (bewertet, nicht bewertet), Alles ok und Nicht bewertet auf Zeile, Prüfmerkmal, Prüfobjekt | E4 Nachlauf Bedienung | Done | [US-4.30](../workflow/E4-pruefung/US-4.30-erfassung-nicht-bewertet-und-erfuellt-knoepfe.md) |
| US-4.31 | Erfassung: Zeilenlayout (Name oben), Hinweise oberhalb des Feldes, Toast beim Speichern | E4 Nachlauf Bedienung | Done | [US-4.31](../workflow/E4-pruefung/US-4.31-erfassung-zeilenlayout-und-toast.md) |
| US-4.32 | Fehlermeldung "Menge zu klein" nennt richtigen Wert und richtige Zeile | E4 Nachlauf Bedienung | Done | [US-4.32](../workflow/E4-pruefung/US-4.32-fehlermeldung-menge-zu-klein.md) |
| US-4.33 | Automatisches Senden nach Rückkehr des Netzes | E4 Nachlauf Offline | Done | [US-4.33](../workflow/E4-pruefung/US-4.33-automatisches-senden.md) |
| US-4.34 | Logo ersetzt Markentext und Navigationspunkt „Start“, schlanke Anmeldeseite | E4 Nachlauf Bedienung | Done | [US-4.34](../workflow/E4-pruefung/US-4.34-logo-statt-start-und-schlanke-anmeldung.md) |
| US-C1.1 | Impressum und Fußbereich auf jeder Seite | C1 Compliance | Done | [US-C1.1](../workflow/C1-compliance/US-C1.1-impressum.md) |
| US-C1.2 | Vom Impressum zurückkehren („Zurück“ bzw. „Zur Startseite“) | C1 Compliance | Done | [US-C1.2](../workflow/C1-compliance/US-C1.2-impressum-zurueck.md) |
| US-I1.1 | Sprache auf der Seite „Mein Konto“ wählen (Deutsch/English, sofort, im Browser gespeichert) | I1 Sprache | Done | [US-I1.1](../workflow/I1-sprache/US-I1.1-sprache-mein-konto.md) |
| US-K1.1 | Von „Mein Konto“ zur vorigen Seite zurückkehren („Zurück“ bzw. „Zur Startseite“) | K1 Konto | Done | [US-K1.1](../workflow/K1-konto/US-K1.1-konto-zurueck.md) |
| US-Z1.1 | Rolle „Zugehöriger“ mit Recht „Mandant sehen“, Manager enthält Zugehöriger, „Meine Mandanten“ zeigt Zugehörige | Z1 Zugehörige je Mandant | Done | [US-Z1.1](../workflow/Z1-zugehoerige/US-Z1.1-rolle-zugehoeriger-meine-mandanten.md) |
| US-Z1.2 | Bestandsmigration der Prüfer im Bootstrap (Übergangsmodus); Lesepfad „Prüfrecht UND Sicht-Recht“ | Z1 Zugehörige je Mandant | Done | [US-Z1.2](../workflow/Z1-zugehoerige/US-Z1.2-bestandsmigration-pruefer-lesepfad.md) |
| US-Z1.3 | Administrator ordnet Zugehörige einem Mandanten zu, Liste der Zugehörigen | Z1 Zugehörige je Mandant | Done | [US-Z1.3](../workflow/Z1-zugehoerige/US-Z1.3-zugehoerige-zuordnen.md) |
| US-Z1.4 | Administrator entzieht Zugehörige (Kaskade auf die Prüferrolle, Benutzer löschen) | Z1 Zugehörige je Mandant | Done | [US-Z1.4](../workflow/Z1-zugehoerige/US-Z1.4-zugehoerige-entziehen.md) |
| US-Z1.5 | Manager vergibt die Prüferrolle nur an Zugehörige seines Mandanten | Z1 Zugehörige je Mandant | Done | [US-Z1.5](../workflow/Z1-zugehoerige/US-Z1.5-pruefer-nur-aus-zugehoerigen.md) |
| US-Z1.6 | Manager und Zugehörigkeit; Rückbau der Wurzelrolle „User Directory Reader“ | Z1 Zugehörige je Mandant | Done | [US-Z1.6](../workflow/Z1-zugehoerige/US-Z1.6-manager-zugehoerigkeit-rueckbau-leserolle.md) |
| US-Z1.7 | Rauchtest, Datenbasis und Demo-Anleitung für Z1 (Abnahme) | Z1 Zugehörige je Mandant | Done | [US-Z1.7](../workflow/Z1-zugehoerige/US-Z1.7-rauchtest-daten-demo-z1.md) |
| US-F1.1 | Kommentar je Zeile (auch bei bewerteten Qualitätsmerkmalen; bei „nicht bewertet“ weiter Pflicht-Begründung im selben Feld) | F1 Kundenfeedback Kommentar und Ebene | Ready | [US-F1.1](../workflow/F1-kommentar-und-ebene/US-F1.1-kommentar-je-zeile.md) |
| US-F1.2 | Ebene am kategorisierten Prüfmerkmaltyp (Reihenfolge der Abfrage in der Prüfung, versionsrelevant, nicht die Gewichtung) | F1 Kundenfeedback Kommentar und Ebene | Ready | [US-F1.2](../workflow/F1-kommentar-und-ebene/US-F1.2-ebene-am-pruefmerkmaltyp.md) |
| US-F1.3 | Standardmenge implizit aus der Prüfung nachführen (nicht versionsrelevant; ändert Entscheidung vom 2026-12-09) | F1 Kundenfeedback Kommentar und Ebene | Ready | [US-F1.3](../workflow/F1-kommentar-und-ebene/US-F1.3-standardmenge-implizit-nachfuehren.md) |

E2 ist in 30 Stories geschnitten (Übersicht, Wellen: [story-schnitt.md](../workflow/E2-mandanten-schema/story-schnitt.md)). E3 ist in 10 Stories geschnitten, dazu der Nachtrag US-3.11 (Schnitt, Wellen: [story-schnitt.md](../workflow/E3-pruefprofile/story-schnitt.md)). E4 Teil 1 (Versionierung durch Freigabe des Prüfprofils) ist in vier Stories geschnitten: US-4.1 Erstfreigabe, US-4.2 Änderungen erkennen und erneut freigeben, US-4.3 Mandant und Prüfprofil löschen mit Versionen, US-4.4 Rauchtest und Demo; maßgeblich ist der Abschnitt „Entscheidungen des Auftraggebers“ in [versionierung-entwurf.md](../workflow/E4-pruefung/versionierung-entwurf.md) (dessen Abschnitt 7 ist teilweise überholt: Versionsübersicht und „Version ansehen“ entfallen). E4 Teil 2 (Prüfungen und Bewertungen erfassen) ist in 14 Stories geschnitten, US-4.8 bis US-4.21 (Übersicht, Wellen, Annahmen: [story-schnitt-teil2.md](../workflow/E4-pruefung/story-schnitt-teil2.md)); E5–E7 werden erst kurz vor ihrem Beginn zerlegt (siehe `docs/workflow/00-masterplan/roadmap.md`).

## Vorarbeiten und Prozess (Retrospektive R1)

Die technischen Vorarbeiten aus der Fallstudie (T-B1 bis T-B4, T-F1 bis T-F3) sind als Enabler-Stories US-2.1 bis US-2.6 geschnitten (Quelle: [vorarbeiten-aus-vergleich.md](../workflow/R1-retrospektive-e0-e1/vorarbeiten-aus-vergleich.md)).

Weitere Projekt-Ergebnisse der Retrospektive R1 (Standardkriterien-Katalog, Story-Vorlage, Rauchtest-Skript, Auftragszuschnitt) und die projektübergreifenden Ergebnisse für das Agenten-Setup: [retrospektive.md](../workflow/R1-retrospektive-e0-e1/retrospektive.md). Katalog und Vorlage liegen als `docs/stories/standard-kriterien.md` und `docs/stories/_vorlage.md` vor.

Vorlage und Katalog für neue Stories: [_vorlage.md](_vorlage.md), [standard-kriterien.md](standard-kriterien.md). Browser-Rauchtest: scripts/smoke/.

## Z1 Zugehörige je Mandant (Entwurf)

Z1 (Rolle „Zugehöriger“ je Mandant, der Manager sieht nur noch Benutzer seiner Mandanten, Rückbau der Wurzelrolle „User Directory Reader“) ist in sieben Stories geschnitten, US-Z1.1 bis US-Z1.7 (Übersicht, Wellen, Annahmen P1 bis P14, vom Vorhaben überholte E2-Kriterien: [story-schnitt.md](../workflow/Z1-zugehoerige/story-schnitt.md); Entscheidungen: [orchestration-summary.md](../workflow/Z1-zugehoerige/orchestration-summary.md)).

## F1 Kundenfeedback Kommentar und Ebene

F1 setzt drei Kundenwünsche um: ein optionaler Kommentar je Zeile auch bei bewerteten Qualitätsmerkmalen (US-F1.1), eine Ebene (1 bis 10) am kategorisierten Prüfmerkmaltyp als Reihenfolge der Abfrage in der Prüfung, getrennt von der Gewichtung und Teil der Version (US-F1.2), und die implizite Nachführung der Standardmenge aus der in der Prüfung eingegebenen Menge, die nicht versionsrelevant ist und die Entscheidung vom 2026-12-09 ändert (US-F1.3). Entscheidungen F1-0 bis F1-7 und Annahmen A1 bis A6: [entscheidungen.md](../workflow/F1-kommentar-und-ebene/entscheidungen.md); technische Designs: [design-f1.1.md](../workflow/F1-kommentar-und-ebene/design-f1.1.md), [design-f1.2-f1.3.md](../workflow/F1-kommentar-und-ebene/design-f1.2-f1.3.md) (Migrationen V25 bis V27; die Standardmenge-Nachführung legt das Prüfmerkmal bei Bedarf an, A6). Alle drei Stories sind groß und berühren dieselben Dateien (Erfassungsseite, Prüfungsdienst, Inhaltsvergleich, Sprachdateien); Reihenfolge ohne Parallelisierung: US-F1.1 → US-F1.2 → US-F1.3 (US-F1.2 und US-F1.3 ändern beide den Inhaltsvergleich der Freigabe und sollen denselben Mechanismus für die Prüfsummen der Bestandsfreigaben nutzen).

- [US-F1.1](../workflow/F1-kommentar-und-ebene/US-F1.1-kommentar-je-zeile.md)
- [US-F1.2](../workflow/F1-kommentar-und-ebene/US-F1.2-ebene-am-pruefmerkmaltyp.md)
- [US-F1.3](../workflow/F1-kommentar-und-ebene/US-F1.3-standardmenge-implizit-nachfuehren.md)

