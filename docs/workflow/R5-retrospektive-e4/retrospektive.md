# Retrospektive R5 nach E4 (Prüfung durchführen, Teil 1 und 2): Prozessauswertung

Stand: 2026-12-11, direkt nach US-4.21. Gegenstand ist die Arbeitsweise (nicht die Fachlichkeit) der Etappe E4: 21 Stories (US-4.1 bis US-4.21), Planung ab 2026-12-09 20:02, letzter Story-Commit 2026-12-11 14:30 (ca. 42 Stunden Kalenderzeit, davon ca. 9 Stunden Nacht ohne Arbeit). Quellen: `git log` (Commit-Zeiten), `orchestration-summary.md` der Etappe, Messblöcke der Story-Dateien, Ausgabedateien der Läufe unter `%TEMP%\opencode`.

**Messunsicherheit (vorab):** Dauern sind Abstände zwischen Commits und enthalten Pausen, Nebenaufgaben und zwei Unterbrechungen (Nutzungslimit des Modellanbieters: ca. 3 Stunden bei US-4.1, einmal weitere Unterbrechung später; Rechnerneustart 02:30 bis 09:06 bei US-4.20). Eine Zeit je Phase (Backend, Frontend, Rauchtest) wurde nur teilweise erfasst. Die Zahl der Agentenübergaben steht nur in Messblöcken. Die Beobachtungen F5 und F7 beruhen auf einzelnen Fällen.

## 1. Befunde mit Zahlen

| Nr. | Beobachtung | Beleg |
|---|---|---|
| F1 | **Der Volllauf des Rauchtests wuchs mit jeder Welle und ist der größte Zeitblock.** 195 Schritte in 289 s (Teil 1), 216 in 354 s, 232 in 488 s, 262 in 507 s (Lauf 4 in Welle 3). Davon braucht der Altlauf allein 440 s (226 Schritte), die Datenabschnitte 58 s (29 Schritte), die Datenbasis 5 s. Der Altlauf legt seine Daten selbst an (Hash-lastige Anmeldungen und Benutzeraktionen; Analyse: `analyse-smoke-laufzeit.md`: ca. die Hälfte der Laufzeit ist Passwort-Hashing). | Ausgabedateien `volllauf-e4t2-4-sicher.txt`; Zeilen "Teil 1", "Welle 1", "Welle 2" im Etappenprotokoll |
| F2 | **Die feste Datenbasis plus Entwicklung ohne Docker senkte die Prüfzeit je Story drastisch.** Pilot US-4.17: 9 Schritte in 21 s gegen die Datenbasis statt ca. 8 Minuten Volllauf; Docker-Einspielen des Abzugs 5 s, Einspielen im Dev-Stack ca. 15 s. US-4.18 und US-4.19 (klein bzw. mittel) kamen in 21 und 33 Minuten bis Commit. | Messblöcke US-4.17 bis 4.19; `volllauf-e4t2-4-sicher.txt` Phase Datenbasis |
| F3 | **Volllaufversuche je Welle: 1, 1, 3 und 4 statt je 1.** Teil 1: 195/195 im ersten Versuch; Vorarbeiten: 2 (194/205, dann 205/205); Welle 1: 1 (216/216); Welle 2: 3 (230/232, 230/232, 232/232); Welle 3: 4 (Abbruch, 258/262, 261/262, 262/262). Insgesamt 11 Versuche für 5 Wellen; jeder kostete ca. 7 bis 9 Minuten Laufzeit plus Diagnose. | Etappenprotokoll, Abschnitte je Welle |
| F4 | **Ursachen der roten Volllaufversuche waren überwiegend Skript- und Reihenfolgefehler, nicht Produktfehler.** Von den 7 roten Läufen: 1 Klammerfehler in der Phasenreihenfolge (Commit 86fb8c4), 2 veraltete Erwartungen nach Produktänderung (US-4.17 verändert den letzten Bildschirm, US-4.14 bis 4.16 erwarten die alte Schaltfläche), 2 Reihenfolgefehler/Zustand (Regression der natürlichen Reihenfolge aus US-4.12, Smoke-Abschnitte gegen falsche Reihenfolge grün geschrieben), 1 feste Zahlen im Skript (194/205), 1 echter Produktfehler (verschluckte `online`-Wiederholung, sporadisch 3 von 6 im Docker-Build, 0 von 3 im Dev-Server). | `US-4.21-...md`, Abschnitt "Befunde des Gesamtlaufs"; Etappenprotokoll Wellen 2 und 3 |
| F5 | **Fehler wurden spät entdeckt, weil die Prüfung an die Welle statt an die Story gekoppelt war.** US-4.17 (Commit 01:08) machte US-4.14 bis 4.16 rot; entdeckt wurde es im Gesamtlauf der Abnahme ca. 12 Stunden später. Teillaufe prüfen weder Phasenreihenfolge noch Altlauf-Abschnitte anderer Stories. | `US-4.21-...md`; AGENTS.md "Lehren E4 Abnahme" (2) |
| F6 | **Komponententests fanden die gravierendsten Mängel der UI-Stories nicht; Review und Browser fanden sie.** US-4.20: 4 hohe Mängel erst im Review (Datenverlust-Race, falsches "Gespeichert", Anzeige-Rücksprung, Statuszeile), 2 echte Mängel im Browser (Offline-Wechsel ohne gecachte Struktur, `navigator.onLine=false`); Komponententests fanden 0. US-4.21: 1 Produktfehler im Browser (verschluckte `online`-Wiederholung), Komponententests fanden 0 (der Test entstand erst nach dem Browserbefund). Backend: US-4.9 2 hoch (Schutz ohne Test), US-4.12 1 hoch (Leeren wurde nicht gespeichert). | Messblöcke US-4.20, 4.21; Etappenprotokoll |
| F7 | **Entwicklerberichte waren mehrfach nicht verlässlich.** US-4.2: Bericht "grün", der Adapter war noch im Probezustand (am Log erkannt); zwei Umbauten am Rauchtest-Skript wurden still zurückgesetzt (`ApiClient('http://127.0.0.1:38090'` kam zweimal zurück); US-4.8: Entwickler berief sich auf ein nicht existierendes Docker-Verbot; US-4.12: Bericht "Gegenprobe nicht belegbar" erwies sich als belegbar. Der Orchestrator prüfte jeweils an Ausgabedateien und Code. | Etappenprotokoll Welle 1, US-4.2, US-4.3 |
| F8 | **Dauerprozesse aus der Werkzeug-Shell blockierten Aufträge.** Mehrere Aufträge hingen, weil der Start eines Hintergrundprozesses erst zurückkehrte, wenn dieser endete (geerbte Handles); in der Welle 3 führte das zu drei abgebrochenen Aufträgen. Die Lösung (Start abgekoppelt per WMI, `scripts/dev/*.ps1`) hat danach in dieser Sitzung mehr als 20 Läufe ohne Hänger ermöglicht (nicht exakt gezählt). | AGENTS.md "Entwicklung ohne Docker" (2); Etappenprotokoll |
| F9 | **Sporadische Fehler ließen sich erst durch Wiederholung belegen.** Der 4.20-Abschnitt war im Docker-Build in 3 von 6 Läufen rot, jedes Mal an einem anderen Schritt; nach dem Fix 6 von 6 grün. Ein flüchtiger Zustand (Hinweis nur Millisekunden im DOM) ließ sich nur durch erzwungene Verzögerung deterministisch prüfen. Gegenprobe: Kopie mit verfälschtem Wortlaut, rot an genau dieser Erwartung. | `docker-loop-1..6.txt`, `docker-loopB-1..6.txt`, `docker-420-gp2.txt` |
| F10 | **Der Architekt-Auftrag brach zweimal ab ("Tool execution aborted"), und das Nutzungslimit unterbrach zweimal.** Beim ersten Mal übernahm der Orchestrator den Entwurf selbst (Entwurf blieb vom Architekten ungeprüft); US-4.1 brauchte netto ca. 6 Stunden statt ca. 9 Stunden Kalenderzeit. | Etappenprotokoll Planungsphase, US-4.1 |
| F11 | **Zeit bis Commit (Commit-Abstände, grob):** klein 13 bis 33 Minuten (US-4.13 25, 4.14/4.15 22, 4.16 13, 4.18 21, 4.19 33); mittel bis groß mit Review 52 bis 128 Minuten (US-4.5 52, 4.8 73, 4.9 89, 4.10 71, 4.11 58, 4.6 90, 4.12 128, 4.3 77, 4.2 60); US-4.1 netto ca. 6 Stunden; US-4.20 netto ca. 3 Stunden (ohne Neustartlücke); Skript-/Demo-Stories (US-4.4 32 Minuten, US-4.21 ab dem Phasen-Commit 12:52 bis zum Abschluss-Commit 14:30 ca. 1 h 40 min, davon 4 Volllaufversuche zu je ca. 8,5 Minuten). | `git log`; Messblöcke |
| F12 | **Zusätzliche Befunde der Abnahme:** das README-Zitat "Mit 2 fehlenden Bewertungen abschließen" und andere Zitate mit Platzhaltern lassen sich nur über Schlüssel/Plural prüfen: 33 Zitate, davon 10 nicht wörtlich in `de.json`, alle durch Platzhalter-, Plural- oder Browserbegriffe erklärt (kein Textfehler). Die Prüfung von Hand dauerte ca. 5 Minuten; ein Skript wäre wiederverwendbar. | Orchestrator-Lauf in dieser Sitzung |

## 2. Ergebnisse

### Projektspezifisch (gehören in dieses Repository)

| Nr. | Ergebnis | Akzeptanzkriterium | Ort |
|---|---|---|---|
| P1 | **Altlauf-Umbau auf die Datenbasis** (eigene Etappe, Umbau Teil A und B): senkt F1. | Volllauf-Laufzeit gemessen vor und nach dem Umbau; Schrittzahl nicht kleiner, jede Gruppe mit Gegenprobe | `docs/workflow/E4-pruefung/umbau/`, nächste Aufträge |
| P2 | Eine Aenderung an Phasen, Reihenfolge oder Klammerung von `smoke.mjs` gilt erst nach komplettem Volllauf als fertig; vor "Done" einer UI-Story alten Text/Selektor im Skript suchen (F4, F5). | Kein roter Volllauf mehr durch veraltete Erwartung | steht bereits in `AGENTS.md` "Lehren E4 Abnahme" (1), (2) |
| P3 | Sporadische Rotstellen sechsmal als Teillauf im Docker-Stack wiederholen; flüchtige Zustände erzwingen, nicht abwarten (F9). | In einer Folgewelle wird eine sporadische Stelle ohne Rätselraten diagnostiziert | steht bereits in `AGENTS.md` (3), (4) |
| P4 | Komponententests für Netz-/Zeitverhalten (`online`-Ereignis mitten im laufenden Senden, `navigator.onLine=false`) in den Test-Katalog der Frontend-Autosave-Logik aufnehmen (F6). | Neue Sendelogik wird mit dem Fall "Auslöser trifft laufenden Durchlauf" geliefert | Backlog-Story im Etappenprotokoll; Test steht in `localDraft.test.tsx` (Commit 9c0596a) |
| P5 | Berichte am Beleg prüfen und "Schutz ohne Test" im selben Paket beheben (F7). | Kein Bericht mehr mit "grün", der der Ausgabedatei widerspricht | steht in `AGENTS.md` "Lehren E4 Teil 1" (3) |
| P6 | Zitatprüfung der README-Demo als kleines Skript (F12): Zitate aus Anführungszeichen gegen `de.json` mit Platzhalter-Normalisierung. | Skript läuft ohne Handarbeit, nennt nicht gefundene Zitate | Backlog (Skript unter `scripts/`), nicht umgesetzt |

### Übergreifend (Vorschläge für das gemeinsame Setup; nicht angewandt, nur auf ausdrückliche Anweisung)

| Nr. | Ergebnis (ohne Projektbezug formuliert) | Erprobt | Akzeptanzkriterium | Ort |
|---|---|---|---|---|
| G1 | Testdaten für Browser-Prüfungen werden einmal deklarativ über die Schnittstelle erzeugt und als Abzug wiederhergestellt, statt dass jeder Prüfabschnitt seine Daten selbst anlegt; die Prüfzeit je Abschnitt sinkt dadurch von Minuten auf Sekunden. | 1 Etappe, 5 datenbasierte Abschnitte (US-4.17 bis 4.21): 9 Schritte in 21 s statt ca. 8 Minuten Volllauf | Folgeetappe: Neue Abschnitte laufen ohne Selbstanlegen und in unter einer Minute | Hypothese im Projekt, bis P1 abgeschlossen ist |
| G2 | Eine Änderung an der Ablaufsteuerung eines mehrphasigen Prüfskripts gilt erst nach einem vollständigen Lauf als fertig; Teilausführungen prüfen die Phasenreihenfolge nicht. | 1 Vorfall (Klammerfehler, F4) | Kein Fehler dieser Art mehr in der nächsten Etappe | Hypothese |
| G3 | Ein sporadischer Fehler wird vor der Diagnose in einer festen Zahl (z. B. sechs) isolierter Wiederholungen quantifiziert; unterschiedliche rote Stellen im selben Abschnitt deuten auf eine gemeinsame Ursache. Flüchtige Zustände werden durch erzwungene Verzögerung geprüft, nicht durch Abwarten. | 1 Vorfall (F9: 3 von 6 vorher, 6 von 6 nachher) | Zweite Anwendung bestätigt das Verfahren | Hypothese |
| G4 | Hintergrundprozesse, die ein Werkzeug-Aufruf startet, müssen vom aufrufenden Prozess abgekoppelt sein (keine geerbten Ausgabekanäle), sonst kehrt der Aufruf erst mit dem Prozessende zurück. | 3 abgebrochene Aufträge (F8), danach mehr als 20 Läufe ohne Hänger (nicht exakt gezählt) | Kein hängender Auftrag mehr wegen eines Dauerprozesses | Hypothese; ob allgemein gültig, hängt vom Werkzeug ab |

Nichts davon wird ohne ausdrückliche Anweisung des Auftraggebers in das Setup-Repository geschrieben (Herkunftsbeleg: diese Datei).

## 3. Basislinie und Auswertung

Basislinie aus E4 (rund): Volllauf 507 s (Altlauf 440 s); Volllaufversuche je Welle 1 bis 4 (Mittel 2,2); Kleinstory 13 bis 33 Minuten; Story mit Review 52 bis 128 Minuten; Rauchtest-Teillauf einer datenbasierten Story ca. 21 s. Auswertung nach dem Altlauf-Umbau (P1): Volllauf-Dauer und Zahl der roten Versuche der nächsten Welle gegen diese Zahlen, ohne dass Fehler später auffallen (gemessen an: kein Fehler, der erst im Volllauf der Welle statt im Teillauf der Story sichtbar wird). Keine Zielwerte vorab.

## 4. Was gekürzt werden darf, was nicht

- **Beibehalten (fanden echte Mängel):** Review bei Sicherheit/Nebenläufigkeit (F6: US-4.9 2 hoch, US-4.12 1 hoch, US-4.20 4 hoch), Browser-Rauchtest (F6: 3 echte Mängel in US-4.20 und US-4.21), Gegenproben (F9; US-4.2 Schutz ohne Test), Prüfung von Berichten am Beleg (F7).
- **Gekürzt (Ergebnis):** Docker für Anwendungsteile in der Entwicklung (F2: Dev-Server und lokaler Java-Prozess), Selbstanlegen von Testdaten in neuen Abschnitten (G1), mehrfache Volllaufversuche für eine Welle durch Prüfung der Skript-Reihenfolge schon vor dem Commit (F3/F4, P2).
- **Nicht gekürzt, obwohl teuer:** Volllauf auf frischem Stack einmal je Welle (F4/F5 zeigen, dass er Fehler fand, die Teillaufe nicht fanden: Phasenreihenfolge, veraltete Erwartungen).

## 5. Offen

- Altlauf-Umbau (P1) steht an; Teil B (E3/E4, Zeilen ca. 3200 bis 6275) ist noch nicht analysiert.
- Backlog aus den Reviews US-4.17 und US-4.20 (mittel/niedrig), P4-Katalog und P6-Skript.
- Beurteilung der Produktentscheidung V-E4-12 ist erfolgt (Hauptaktion ohne Zahl); keine weitere Prozessfolge.
- Die Messung der Zeit je Phase (Backend, Frontend, Rauchtest) wurde in E4 nur für einzelne Stories erfasst; das Feld im Messblock bleibt in den Folgestories zu füllen.
