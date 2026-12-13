# C1: Compliance (Impressum und Datenschutz)

## Auftrag

Auftraggeber, 2026-12-13: „Ich möchte jetzt das Thema Compliance angehen, bevor wir wieder auf die Roadmap schauen. Insbesondere Impressum und Datenschutz. Plane das bitte aus.“

Die Etappe wird als **C1** vor E5 eingeschoben. E5 (Auswertung und Excel-Export) bleibt unverändert danach geplant. Die Roadmap wird nach Abschluss der Planung um C1 ergänzt, damit der Einschub auffindbar bleibt.

## Ausgangslage (belegt)

- CheckIt ist seit D1 öffentlich erreichbar: `https://h2738179.stratoserver.net/`, vorgesehene Domain `checkit-professional.de` (A-Eintrag noch offen). Es gibt einen Release- und Deployment-Weg auf einen Strato-Server mit PostgreSQL und Caddy; die Anwendung lauscht nur lokal auf `127.0.0.1:8080` (`docs/workflow/D1-release-und-deployment/orchestration-summary.md`).
- Es gibt **keine** Impressums- oder Datenschutzseite, keinen Footer und keinen Cookie-Hinweis. Öffentliche Routen sind derzeit `/login`, `/status`, `/forbidden` und die Nicht-gefunden-Seite (`frontend/src/router.tsx`).
- Die Anmeldung ist der einzige öffentliche Einstieg; der Anwendungsrahmen (`AppFrame`) hat eine Kopfzeile, aber keinen Fußbereich (`frontend/src/components/AppFrame.tsx`).
- Benutzertexte laufen über i18n (`frontend/src/i18n/locales/de.json`); Deutsch ist Ausgangssprache.
- Personenbezogene Daten in der Anwendung: Anmeldename und Passwort-Hash der Benutzer, Anlege-/Änderungsstempel mit Benutzernamen, Prüfungen mit Ersteller und Anlegezeitpunkt, sicherheitsrelevantes Audit der Bibliothek. Prüfungen selbst enthalten keine Kundendaten, aber den Namen des Prüfers.
- Cookies: nur technisch notwendige Sitzungs- und CSRF-Cookies (HttpOnly, SameSite); kein Tracking, keine Analyse, keine Marketing-Dienste.

## Annahmen (korrigierbar)

| # | Annahme | Begründung |
|---|---|---|
| A1 | Betreiber und Anbieter ist der Auftraggeber (oopexpert); die öffentliche Instanz ist der Produktivbetrieb, nicht nur eine Demo. | D1: Release, Deployment, HTTPS und Domain sind Produktivbetrieb. |
| A2 | CheckIt ist eine B2B-Anwendung für Mandanten. Für Anmeldung und Nutzung ist der Betreiber Verantwortlicher; für die Prüfdaten der Mandanten ist er Auftragsverarbeiter. | Rollenmodell und Mandantentrennung (`strategy.md`); Kunden sind Reinigungsdienstleister bzw. deren Kunden. |
| A3 | Es gibt keine Tracking-, Analyse- oder Marketing-Cookies; damit ist nach § 25 TDDDG keine Einwilligung nötig. Die Information erfolgt in der Datenschutzerklärung. | Widmung des Systems; nur Sitzung/CSRF technisch notwendig. |
| A4 | Gehostet wird auf einem Strato-Server in Deutschland; Server-Logs entstehen im Betrieb. Fristen und ein AVV mit Strato sind zu belegen. | D1: Strato-Server, Caddy, systemd, PostgreSQL. |
| A5 | Rechtliche Texte werden vom Auftraggeber bzw. anwaltlich geprüft. Die Etappe liefert Struktur, Platzhalter und technische Umsetzung, keine Rechtsberatung. | Verantwortung des Betreibers; Agenten sind keine Juristen. |
| A6 | Deutsch ist Ausgangssprache; die Seiten laufen über i18n und sind um weitere Sprachen erweiterbar. | Projektvorgabe. |
| A7 | Impressum und Datenschutz müssen ohne Anmeldung erreichbar sein und von jeder Seite aus (Fußbereich), auch mobil und per Tastatur. | Gesetzliche Erreichbarkeit; UI-Standards. |

## Offene Angaben (Inhalt, kein Planungsblocker)

Diese Angaben liefert der Auftraggeber; bis dahin bleiben sie als klar markierte Platzhalter stehen:

1. Anbieter: Firma/Name, Rechtsform, Anschrift, Vertretungsberechtigte, Kontakt (E-Mail, Telefon), Registereintrag, USt-IdNr., ggf. Aufsichtsbehörde/Berufsrecht.
2. Datenschutz-Kontakt (E-Mail-Adresse), benannter Datenschutzbeauftragter (falls vorhanden).
3. Hosting: Rechenzentrumsstandort, AVV mit Strato, Aufbewahrungsfrist für Server-Logs.
4. Löschfristen: Benutzerkonten, Prüfungen, Audit- und Änderungsstempel, Backups.
5. Ob CheckIt auch Verbrauchern angeboten wird (dann zusätzliche Pflichten, z. B. BFSG/Verbraucherstreitbeilegung). Annahme: B2B.

## Geplante Phasen

| Phase | Ergebnis | Rolle |
|---|---|---|
| 1. Strategie | `strategie.md`: Scope, rechtliche Pflichten als Prüfliste, Rollen, Datenarten, Qualitätsziele, Risiken, offene Entscheidungen | `@strategist` |
| 2. Anforderungen | `story-schnitt.md` und Stories `US-C1.n-*.md` nach `docs/stories/_vorlage.md`, mit Prüftabelle und Ebene (T1/T2/T3/T4) | `@product-owner` |
| 3. Design | `design.md`: Routen, Inhaltsstruktur, zentrale Anbieterangaben, Footer, i18n, Tests, Dokumentationspaket, Löschkonzept | `@architect` |
| 4. Umsetzung | Rechtsseiten und Footer (Frontend), ggf. Backend für Betroffenenrechte/Löschkonzept, Doku (Verzeichnis der Verarbeitungstätigkeiten, TOM, AVV-Muster) | Entwickler |
| 5. Verifikation | Frontend-Tests, Backend-Tests (falls betroffen), Rauchtest (öffentlich und angemeldet, mobil, Tastatur), Abnahme durch Auftraggeber | Orchestrator |

## Status

- 2026-12-13: Etappe angelegt, Ausgangslage geprüft, Annahmen festgehalten. Strategiephase beauftragt. Nächste Schritte: Strategie prüfen, dann Stories und Design. Offene Angaben oben; die erste Rückfrage an den Auftraggeber steht noch aus und wird einzeln gestellt.
- 2026-12-13 (Entscheidung Auftraggeber): **C1 ist zurückgestellt.** Begründung: Benutzer legt der Auftraggeber selbst an (keine öffentliche Registrierung), die Nutzer sind ein kleiner eingeweihter Kreis, aktuell keine Vermarktung. Es wird bis auf Weiteres kein Impressum, keine Datenschutzerklärung und kein Footer umgesetzt; die Strategiephase wird nicht gestartet. Hinweis des Orchestrators (keine Rechtsberatung): Die Impressumspflicht knüpft an ein geschäftsmäßiges, öffentlich erreichbares Angebot an, nicht an die Zahl der Nutzer; das Restrisiko (Abmahnung) wurde dem Auftraggeber genannt und bewusst in Kauf genommen. Auslöser zum Wiederaufnehmen: erste Nutzer außerhalb des bekannten Kreises, Vermarktung, Kundenvertrag mit Mandanten. Erste Frage bei Wiederaufnahme (noch offen): Anbieter als Privatperson (A), Gewerbe/Firma (B) oder Privatperson mit Adresse eines Impressumsdienstes (C).
- 2026-12-13 14:35 (Korrektur durch den Auftraggeber): Die Zurückstellung gilt NICHT für das Impressum. Variante A (Privatperson): Arne Lewinski, St. Ingbert-Str. 6, 38116 Braunschweig, arne.lewinski@oop-expert.de. Umfang jetzt: nur US-C1.1 (Impressum und Fußbereich); Datenschutzerklärung und Cookie-Hinweis bleiben zurückgestellt, Strategie-/Design-Phase entfällt (kleiner, klar umrissener Umfang). Zeit: Beginn 14:40 (Zeiten per Get-Date).
- 2026-12-13 15:25: **US-C1.1 Done** (Impressum `/impressum`, Fußbereich auf jeder Seite, Anbieterangaben zentral in `frontend/src/legal/provider.ts`). Frontend 839/839, Volllauf 286/286 (erster Volllauf rot: `<nav>` im Fußbereich brach den Altlauf-Schritt US-2.34, behoben). Mitgeliefert: Mandant "bearbeiten" statt "umbenennen". Offen in C1: Datenschutzerklärung und Cookie-Hinweis (zurückgestellt, Entscheidung des Auftraggebers: später). Hinweis: Das Impressum nennt nur die E-Mail als Kontaktweg (kein Telefon); üblicherweise genügt das bei zeitnaher Antwort, die rechtliche Prüfung liegt beim Auftraggeber.
