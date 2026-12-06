# Fallstudie: unabhängig erzeugter Stand E0/E1 (Freund des Auftraggebers)

Stand: 2026-12-06. Teil der Retrospektive R1 (`retrospektive.md`). Zweck dieses Dokuments: die Befunde festhalten, aus denen die Ergebnisse (Projekt und Agenten-Setup) abgeleitet sind.

## Was untersucht wurde

Die Fallstudie ist **informelles Feedback** eines Freundes des Auftraggebers. Die Quelldateien werden **nicht aufbewahrt**; dieses Dokument mit seinen Befunden ist der alleinige Beleg.

| Quelle (nicht aufbewahrt) | Inhalt |
|---|---|
| `CheckIt-E0-E1-Quellcode.md` (außerhalb des Repos, 129 Dateien in einer Markdown-Datei) | Ein Dritter hat mit einem Chat-Assistenten (ohne Agenten, ohne Repo, ohne Compiler) aus unseren 18 Planungsdokumenten und den öffentlichen Bibliotheksquellen einen Stand E0 bis US-1.6 erzeugt |
| `message.txt` (außerhalb des Repos) | Chat-Verlauf dazu: Dokumente gelesen, Rückfragen, Quellen von oopdi, oopsecurity und Javalin gelesen, Datei erzeugt, ehrliche Einschränkungen |

## Wie geprüft wurde (nachvollziehbar, nichts davon im Repo)

Auspacken mit dem beigelegten Skript in ein Temp-Verzeichnis, unser `libs-repo` ergänzt, dann:

| Prüfung | Ergebnis |
|---|---|
| Auspacken | 129 von 129 Dateien |
| Backend `mvn test` | kompiliert, 45 Tests grün (9 Testklassen; ArchUnit, Unit, Wiring; keine HTTP- oder Datenbanktests) |
| Frontend `npm install`, `typecheck`, `npm test`, `npm run build` | grün; 20 Tests in 3 Dateien |
| Docker-Build und Start (eigenes Compose-Projekt, andere Ports) | drei Container gesund; `/api/health` auch über den Frontend-Proxy ok |
| API-Funktionstest | 401 bei falschem Passwort, Zwang zum Passwortwechsel, anlegen 201, doppelt 409, zu kurz 422, eigenes Konto löschen 409, löschen 204, nach Abmelden 401; CSRF ohne/falsches Token oder fremder Origin 403 |
| Browser (Chrome headless, echte Mausklicks, 13 Schritte) | Umleitung, Passwortwechsel, Feldfehler, Anlegen, doppelter Name, Reset, Löschdialog, Abmelden: funktioniert; **Fokus geht nach fehlgeschlagener Anmeldung und nach Passwort-Reset verloren** (`disabled` während der Anfrage ohne Fokusrückgabe) |
| Zwei Code-Reviews (Backend, Frontend) | Backend Note 3 (Produktivcode 2, Tests 4), Frontend Note 2,5 |

Kennzahlen: Backend-Produktivcode 2085 gegen 1935 Zeilen (Fremdstand gegen unseren), Tests 485 gegen 2400 Zeilen, Frontend-Tests 235 gegen 1669 Zeilen, axe-Zugänglichkeitstests an 3 gegen 22 Stellen.

Messartefakt: Eine erste Messung zu CSRF zeigte fälschlich „ohne Token erlaubt“. Ursache war Windows PowerShell 5.1 (Header bleiben in der Sitzung), nicht die Anwendung; mit `curl.exe` korrekt reproduziert. Lehre: ein überraschender Befund wird mit einem zweiten, unabhängigen Werkzeug gegengeprüft, bevor er gemeldet wird.

## Befunde

### Was die Fallstudie über unsere Dokumentation sagt
Unsere Planungsdokumente (Stories, Designs, Architektur) genügen, damit ein Dritter ohne Agenten und ohne Compiler in einem Zug einen funktional gleichwertigen Stand erzeugt, der baut und dessen Tests grün sind. Die Unterschiede liegen dort, wo die Dokumente nur das Ziel, aber nicht die Nachweise vorgeben:
- Fokus-Falle (aus E1 bekannt) trat im Fremdstand wieder auf, obwohl sie in `AGENTS.md` und US-1.5 steht. Erst der Browser-Rauchtest findet sie; ein Dokument allein verhindert sie nicht.
- Integrationstests mit echter Datenbank (Kontextisolation, Seed-Administrator, Selbstheilung) fehlen vollständig.

### Besser im Fremdstand (Anlass für Verbesserungen bei uns)
- Zugriffsrollen je Route typisiert und sicher by default (statt Pfad-Strings).
- Zentrales strenges JSON-Lesen; `SessionToken` als Wertobjekt mit maskiertem `toString`.
- Formularbausteine (`FormField`, `useFocusFirstError`, Meldungsabbildung mit Fallback-Kette) und strengeres Rückkehrziel mit Test.
- Layout als verschachtelte Routen.

### Schwächer im Fremdstand
Fokusverlust, kein Request-Timeout und kein Abbruch, Race-Fälle beim Laden, stille Feldfehler bei unbekanntem Feldnamen, Eingaberahmen mit 2,1:1 Kontrast, Auth-Zustand ohne Union, Kompensationslücken, nur Testausschnitt.

### Korrekturen an den Reviews (Reviewer irrten über **unseren** Code)
- „CSRF-Prüfung steht bei uns in jedem Handler einzeln, ein vergessener Aufruf sei eine Lücke“: falsch. `OriginGuard.before` erzwingt sie zentral für alle Änderungsaufrufe unter `/api/` außer dem Login. Die Aufrufe in den Controllern sind redundant. Richtig war nur: Rollen werden über Pfad-Strings ermittelt.
- „Wir haben keinen Dialog bei ungespeicherten Eingaben“: falsch. `UserCreatePage` nutzt `useBlocker` samt `beforeunload`.
- Bestätigt wurden dagegen Timeout (`AbortSignal.timeout`), Kontrast und Auth-Union bei uns.
Lehre: Aussagen eines Reviewers über den eigenen Code werden vor jeder Planung nachgeprüft.

### Aus dem Chat-Verlauf (`message.txt`)
- Der Chat-Assistent nannte als Stärken unseres Prozesses Spikes vor dem Design und den Browser-Rauchtest, als Schwächen den Aufwand pro Mini-Story, den offenen Trockenlauf der README und die Häufung manueller Prüfpunkte. Das deckt sich mit unseren eigenen Einträgen in `orchestration-summary.md`.
- Gut gelöst im Fremdprozess: Die Lieferung nennt vorn ehrlich, was **nicht** geprüft wurde (nichts gebaut, Tests nie gelaufen, `libs-repo` fehlt), und enthält einen statischen Prüfbericht. Das ist als Muster für Übergaben übernehmenswert.
- Die Quellen von oopsecurity sind öffentlich lesbar; der Assistent las sie, unser Spike stützte sich zunächst nur auf Bytecode. Daraus entstand die Regel in `AGENTS.md` und der Quellenabgleich der E2-Anfrage an die Bibliothek.
- Prompt-Lehre des Assistenten: Ein Satz, ob Tests mitgeliefert werden sollen, hätte Unklarheit vermieden.

## Zuordnung der Ergebnisse

Die Ergebnisse stehen in `retrospektive.md` in zwei Listen: **Projekt** (dieses Repo) und **Agenten-Setup** (projektübergreifend). Die Erweiterung von oopsecurity (E2-Anfrage an die Bibliothek) gehört **nicht** zur Retrospektive, sondern zu E2.
