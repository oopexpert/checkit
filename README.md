# CheckIt

CheckIt ist eine Anwendung zur Qualitätsprüfung im Reinigungsgewerbe (Mandanten, Prüfschemata, Prüfprofile, Prüfungen, Bewertungen). Dieses Repository ist der Neuaufbau auf neuem Stack (React/TypeScript, Java 21 mit Javalin und oopdi, PostgreSQL, Docker Compose).

**Stand: Etappe E0 „Fundament“.** Das System besteht aus Datenbank, Backend und einer Statusseite, die den Zustand von Backend und Datenbank anzeigt. Fachfunktionen folgen in späteren Etappen (Plan: `docs/workflow/00-masterplan/`).

## Voraussetzungen

| Zweck | Voraussetzung |
|---|---|
| System starten | Docker mit Compose v2 (`docker compose version`), laufender Docker-Dienst. Getestet mit Docker 29.4.1. Internetzugang beim ersten Build (Images und Pakete werden geladen). |
| Backend-Tests | JDK 21, Maven 3.9, laufendes Docker (die Integrationstests starten PostgreSQL per Testcontainers) |
| Frontend-Tests | Node.js ≥ 22.22.2 (oder ≥ 24.15.0), npm |

Zum reinen Starten und Ausprobieren genügen Git und Docker; JDK, Maven und Node sind nicht nötig.

## Konfiguration (`.env`)

Die Konfiguration steht in der Datei `.env` im Repo-Wurzelverzeichnis. Sie ist nicht versioniert. Eine Vorlage mit Dummy-Werten liegt in `.env.example`:

```powershell
Copy-Item .env.example .env        # Windows PowerShell
# cp .env.example .env             # Linux/macOS
```

Für den lokalen Test genügen die Dummy-Werte. Wichtigste Einstellungen:

| Variable | Bedeutung | Standard |
|---|---|---|
| `POSTGRES_PASSWORD` | Passwort der Datenbank (Pflicht; ohne Wert bricht `docker compose` mit einer Meldung ab) | – |
| `POSTGRES_DB`, `POSTGRES_USER` | Name von Datenbank und Benutzer | `checkit` |
| `CHECKIT_BIND_ADDRESS` | Netzadresse der veröffentlichten Ports (`127.0.0.1` = nur dieser Rechner, `0.0.0.0` = auch im LAN) | `127.0.0.1` |
| `CHECKIT_DB_PORT`, `CHECKIT_BACKEND_PORT`, `CHECKIT_FRONTEND_PORT` | Host-Ports | `55440`, `18080`, `18081` |
| `SECURITY_ADMIN_PASSWORD` | Initialpasswort des Start-Administrators `security_admin` (Pflicht, mindestens 12 Zeichen; wirkt nur beim ersten Start einer leeren Datenbank; wird nie ausgegeben oder geloggt) | – |
| `CHECKIT_COOKIE_SECURE` | `true`, sobald die Anwendung über HTTPS ausgeliefert wird | `false` |

Die übrigen Einträge der Vorlage (`CHECKIT_ALLOWED_ORIGINS`, `CHECKIT_CSRF_SECRET`, …) haben sinnvolle Standardwerte.

## URLs und Ports

| Dienst | Adresse auf dem Host | Zweck |
|---|---|---|
| Frontend | <http://127.0.0.1:18081> | Anwendung (Anmeldung, Benutzerverwaltung); `/status` zeigt den Systemstatus ohne Anmeldung; leitet `/api/…` an das Backend weiter |
| Backend | <http://127.0.0.1:18080/api/health> | Statusabfrage als JSON (`200` = ok, `503` = Datenbank nicht erreichbar) |
| Datenbank | `127.0.0.1:55440` (PostgreSQL) | nur für Werkzeuge/Fehlersuche |

Die Ports sind so gewählt, dass sie 5432, 3306, 55433, 8080 und 5173 nicht belegen. Der Compose-Projektname ist `checkit` (Container `checkit-db-1`, `checkit-backend-1`, `checkit-frontend-1`).

## Start

### Schnellstart mit einem Klick (saubere Umgebung)

Doppelklick auf **`start.cmd`** (oder in PowerShell `scripts\start.ps1`, mit `-Open` öffnet sich zusätzlich der Browser). Das Skript

1. verwirft den bisherigen CheckIt-Stack samt Datenbank (`docker compose down -v`; fremde Container bleiben unberührt),
2. erzeugt ein **zufälliges Initialpasswort** für `security_admin` und übergibt es nur über die Umgebung des Prozesses (keine Datei, auch nicht `.env`),
3. baut und startet alles und wartet, bis Datenbank, Backend und Frontend `healthy` sind,
4. gibt am Ende Adresse, Anmeldename und Passwort aus, ähnlich wie Vite seine URL:

```text
  CheckIt laeuft.

  Anwendung:    http://127.0.0.1:18081
  Anmeldename:  security_admin
  Passwort:     <zufälliger Wert dieses Starts>
```

Beim ersten Login verlangt die Anwendung einen Passwortwechsel. Alle bisherigen Daten gehen bei jedem Aufruf verloren; für einen Neustart ohne Datenverlust `docker compose down` und `docker compose up -d` verwenden. Fehlt `.env`, legt das Skript sie aus `.env.example` an (nur Dummy-Werte). Ports und Adresse folgen `.env`.

**Mit Datenbasis (Standard, wenn ein Abzug vorliegt):** Liegt lokal der Abzug `scripts/smoke/snapshots/basis.dump` vor (nicht versioniert, erzeugt mit `scripts\smoke\seed.ps1`) und passt sein Flyway-Stand zum Code, spielt das Skript ihn nach dem Start der Datenbank und vor dem Start des Backends ein. Statt des Zufallspasswortes gelten dann die Dummy-Konten `security_admin`, `anna`, `ben`, `cora` aus `scripts/smoke/seed-accounts.json`; das Skript gibt sie am Ende aus. Mit `scripts\start.ps1 -Leer` startet die Umgebung wie oben beschrieben leer; `-Snapshot <Name>` wählt einen anderen Abzug.

### Start von Hand

Im Repo-Wurzelverzeichnis (nach dem Anlegen der `.env`):

```powershell
docker compose up -d --build
```

Der erste Lauf baut die Images für Backend und Frontend und dauert einige Minuten. Compose startet die Dienste in der richtigen Reihenfolge: Datenbank, dann Backend (führt die Datenbankmigration aus), dann Frontend. Wenn `docker compose ps` für alle drei Dienste `healthy` zeigt, ist das System bereit:

```powershell
docker compose ps
```

Danach <http://127.0.0.1:18081> im Browser öffnen: Ohne Anmeldung führt die Adresse zur Anmeldeseite (siehe Demo Anmeldung und Benutzerverwaltung). Die Seite „Systemstatus“ unter <http://127.0.0.1:18081/status> ist auch ohne Anmeldung erreichbar und zeigt **„Backend: ok“** und **„Datenbank: ok“**.

## Demo: Anmeldung und Benutzerverwaltung (Etappe E1)

Voraussetzung: frischer Start mit leerer Datenbank (`docker compose down -v`, dann `docker compose up -d --build`), `SECURITY_ADMIN_PASSWORD` in `.env` gesetzt.

1. <http://127.0.0.1:18081> öffnen. Es erscheint die Anmeldeseite.
2. Mit Anmeldename `security_admin` und dem Wert von `SECURITY_ADMIN_PASSWORD` aus `.env` anmelden. Es erscheint **„Neues Passwort festlegen“**: Aus Sicherheitsgründen muss das Initialpasswort geändert werden, andere Seiten sind bis dahin gesperrt (nur „Abmelden“ geht).
3. Neues Passwort (mindestens 8 Zeichen) vergeben. Es erscheint die Startseite „Start“ mit „Angemeldet als security_admin“.
4. In der Navigation **„Benutzer“** öffnen: Die Liste zeigt `security_admin (Sie)`. Mit **„Benutzer anlegen“** z. B. `anna` mit einem Initialpasswort anlegen; die Liste markiert den neuen Eintrag.
5. Auf `anna` klicken: Mit **„Passwort zurücksetzen“** lässt sich ein neues Initialpasswort setzen (bestehende Sitzungen von `anna` enden, sie muss das Passwort bei der nächsten Anmeldung ändern). Mit **„Benutzer löschen“** (Bestätigungsdialog) wird der Benutzer entfernt.
6. **„Mein Konto“** erlaubt das freiwillige Ändern des eigenen Passworts. **„Abmelden“** beendet die Sitzung.
7. Als `anna` (nach dem ersten Passwortwechsel) anmelden: Der Navigationspunkt „Benutzer“ fehlt, `/users` zeigt „Keine Berechtigung“.

Hinweise: Nach fünf falschen Anmeldeversuchen wird ein Konto vorübergehend gesperrt (Bibliotheksverhalten, 15 Minuten). Eine administrative Sperre mit eigener Meldung ist als Backlog-Story US-1.7 vorgemerkt. Das Passwort des Start-Administrators lässt sich nach dem ersten Wechsel in `.env` durch einen beliebigen nichtleeren Dummy-Wert ersetzen.

Ohne `-d` läuft Compose im Vordergrund und zeigt die Logs; beenden mit Strg+C. Logs eines laufenden Systems: `docker compose logs --tail 50 backend`.

## Demo: Mandanten und Schema (Etappe E2)

Voraussetzung: frischer Start mit leerer Datenbank (`docker compose down -v`, dann `docker compose up -d --build`); `SECURITY_ADMIN_PASSWORD` in `.env` gesetzt. Die Roadmap baut auf der E1-Demo auf: Der Administrator legt einen Mandanten an, ordnet anna als Manager zu; anna pflegt Kategorie, Prüfmerkmaltyp, Prüfobjekt, Gewichtung und Prüfmerkmal. Danach werden Fehler und Rollengrenzen geprüft und die Daten wieder entfernt.

1. Als `security_admin` anmelden und das Passwort wie in der E1-Demo wechseln. Unter **„Mandanten“** **„Mandant anlegen“** wählen und den Namen `Klinik Nord` speichern. Erwartet: **„Klinik Nord“** erscheint in der Mandantenliste.
2. In der Zeile von **„Klinik Nord“** **„Manager“** öffnen und unter **„Benutzer“** `anna` auswählen, dann **„Manager zuordnen“**. Erwartet: anna erscheint in der Liste als Manager.
3. Abmelden und als `anna` anmelden; beim ersten Login ein neues Passwort vergeben. Unter **„Meine Mandanten“** **„Klinik Nord“** öffnen. **„Kategorien“** wählen, **„Kategorie anlegen“** und `Sanitär` speichern. Erwartet: die Kategorie erscheint in der Liste.
4. **„Prüfmerkmaltypen“** öffnen, **„Prüfmerkmaltyp anlegen“** wählen, `Fußboden` als **„Name“** und `m²` als **„Einheit“** eintragen und speichern. Erwartet: Fußboden wird mit der Einheit m² angezeigt.
5. Unter **„Prüfobjekte“** **„Prüfobjekt anlegen“** wählen, `WC` als **„Name“** eingeben und bei **„Kategorie“** `Sanitär` auswählen. Erwartet: WC erscheint mit der Kategorie Sanitär.
6. Zurück zu **„Kategorien“**, `Sanitär` öffnen und Fußboden mit **„Gewichtung“** `5` zuordnen. Danach WC öffnen, im Abschnitt **„Prüfmerkmale (0)“** Fußboden auswählen und als **„Standardmenge (optional)“** `3` eintragen. Erwartet: die Zuordnung zeigt **„Gewichtung 5“**, das Prüfmerkmal **„Standardmenge 3“**.
7. Erneut **„Kategorie anlegen“** wählen und `sanitär` eingeben. Erwartet am Feld **„Name“** die Meldung **„Dieser Name ist bereits vergeben.“**; Eingabe und Feldfokus bleiben erhalten.
8. Auf der Detailseite von WC das Prüfmerkmal über **„Prüfmerkmal entfernen“** entfernen. Zurück bei Sanitär **„Zuordnung von ‚Fußboden‘ entfernen“** und bestätigen. Danach **„Kategorie ‚Sanitär‘ löschen“** versuchen. Erwartet: die Zuordnung lässt sich nach Entfernen des Prüfmerkmals löschen; beim Kategorienlöschen bleibt der Dialog offen und nennt WC.
9. Abmelden und als Administrator unter **„Benutzer“** `ben` mit einem Initialpasswort `<Passwort>` anlegen. In der Zeile von **„Klinik Nord“** **„Zugehörige“** öffnen, `ben` auswählen und **„Zugehörigen zuordnen“**. Danach als `anna` bei **„Prüfer“** des Mandanten ben zuordnen (nur Zugehörige stehen zur Auswahl). Abmelden, als `ben` anmelden und das Passwort wechseln. Erwartet: ein Pflegebereich wie **„Kategorien“** zeigt **„Keine Berechtigung“**.
10. Als Administrator (abmelden, mit `security_admin` anmelden) die Adresse <http://127.0.0.1:18081/my-clients/Klinik%20Nord/categories> direkt im Browser öffnen. Erwartet ebenfalls **„Keine Berechtigung“**: Der Administrator pflegt keine Fachdaten. Als `anna` die Seite **„Manager“** des Mandanten (<http://127.0.0.1:18081/clients/Klinik%20Nord/managers>) öffnen. Erwartet **„Keine Berechtigung“**: Ein Manager ernennt keinen weiteren Manager, die Aktion wird nicht angeboten (ein direkter Aufruf der Programmierschnittstelle würde mit `403 FORBIDDEN` abgelehnt; das prüft der Rauchtest).
11. Als Administrator in der Zeile von **„Klinik Nord“** **„Umbenennen“** wählen und **„Mandant löschen“** öffnen. Der Dialog nennt die gezählten Inhalte und die endgültige Löschung; mit **„Abbrechen“** schließen.
12. Als Administrator den Mandanten **„Klinik Nord“** samt allen Daten löschen. Die Einzellöschfunktionen bleiben verfügbar; es ist aber nicht erforderlich, den Mandanten zuvor zu leeren. Erwartet: Rückkehr zur Mandantenliste mit Fokus auf der Hauptüberschrift; bei einem erneuten Zugriff durch anna erscheint **„Dieser Mandant existiert nicht mehr.“**.

Initialpasswörter für neu angelegte Benutzer sind jeweils ein eigener Wert `<Passwort>`; sie werden nicht in dieser Anleitung hinterlegt. Zum automatisierten Browser-Rauchtest und zur Bereinigung siehe [`scripts/smoke/README.md`](scripts/smoke/README.md).

## Demo: Prüfprofile (Etappe E3)

Voraussetzung: Die E2-Demo ist durchlaufen oder ein frischer Stack ist mit den E2-Daten gestartet. Für einen frischen Stack E1 und E2 bis einschließlich der Zuordnung von `anna` als Managerin von `Klinik Nord` ausführen. Für neu angelegte Benutzer jeweils ein eigenes Initialpasswort `<Passwort>` verwenden; echte Passwörter gehören nicht in diese Anleitung. Die Roadmap-Reise lautet: Profil zu Schema anlegen → Qualitätsmerkmale wählen → Vorschau listet die daraus folgenden notwendigen Bewertungen.

1. Als `anna` anmelden und unter **„Meine Mandanten“** den E2-Mandanten `Klinik Nord` öffnen. Erwartet: Die Mandantenübersicht ist geöffnet.
2. Unter **„Prüfprofile“** **„Prüfprofil anlegen“** wählen und als Name `Standard` (Eingabe) speichern. Erwartet: Im Formular steht der Hinweis **„Das Prüfprofil gehört zum Prüfschema von ‚Klinik Nord‘ und lässt sich später nicht einem anderen Prüfschema zuordnen.“**; es gibt kein Schemafeld. Das Prüfprofil erscheint in der Liste.
3. Das Profil `Standard` (Eingabe) öffnen und unter **„Qualitätsmerkmaltypen“** die Namen `sichtbar sauber` und `intakt` (Eingaben) anlegen. Erwartet: Beide Qualitätsmerkmaltypen erscheinen im Profil; der Tab zeigt **„Qualitätsmerkmaltypen (2)“**.
4. Unter **„Kategorien“** die Kategorien `Sanitär` und `Flur` anlegen (Eingaben). Unter **„Prüfmerkmaltypen“** zusätzlich `Toilette` mit Einheit `Stück` und `Fenster` mit Einheit `m²` anlegen (Eingaben). Die Kategorie `Sanitär` erhält die Zuordnungen `Fußboden` mit Gewichtung `5` und `Toilette` mit Gewichtung `3`; `Flur` erhält `Fußboden` mit Gewichtung `5`. Erwartet: Jede Kategorie zeigt ihre Zuordnungen und die jeweilige Gewichtung.
5. Unter **„Prüfobjekte“** `WC 1` und `WC 2` der Kategorie `Sanitär` sowie `Flur EG` der Kategorie `Flur` zuordnen (Eingaben). Für `WC 1` das Prüfmerkmal `Fußboden` mit Standardmenge `5` anlegen. Erwartet: Die drei Prüfobjekte erscheinen jeweils mit ihrer Kategorie; bei `WC 1` werden **„Standardmenge 5“** und die Einheit `m²` (Eingabe) angezeigt.
6. Im Profil `Standard` (Eingabe) den Tab **„Qualitätsmerkmale“** öffnen. In der Matrix genau diese Kästchen setzen: `Sanitär` / `Fußboden` / `sichtbar sauber`; `Sanitär` / `Toilette` / `intakt`; `Flur` / `Fußboden` / `sichtbar sauber`. Erwartet: Die drei Auswahlen bleiben nach erneutem Laden erhalten.
7. Den Tab **„Notwendige Bewertungen“** öffnen. Erwartet: Die Zusammenfassung zeigt 5 notwendige Bewertungen für 3 Prüfobjekte; die Gruppen erscheinen alphabetisch als `Flur EG`, `WC 1`, `WC 2`.
8. Den Abnahmefall in derselben Reihenfolge durchführen: `WC 3` (Eingabe) in `Sanitär` anlegen; danach die Zuordnung `Fenster` mit Gewichtung `2` in `Sanitär` anlegen, ohne ein Kästchen in der Matrix zu setzen; zuletzt in der Matrix für `Sanitär` / `Fenster` / `intakt` das Kästchen setzen. Erwartet: Die Vorschau zeigt nach `WC 3` 7 notwendige Bewertungen für 4 Prüfobjekte, nach der neuen Zuordnung weiterhin 7 notwendige Bewertungen für 4 Prüfobjekte und nach dem Haken 10 notwendige Bewertungen für 4 Prüfobjekte.
9. Die Vorschau zeigt außerdem das Prüfobjekt `Büro 1` (Eingabe) in der Kategorie `Büro` (Eingabe), ohne Qualitätsmerkmal. Erwartet: Der Abschnitt zählt einen nicht abgedeckten Eintrag; darunter steht `Büro 1` mit Kategorie Büro und der Erklärung **„Für diese Prüfobjekte verlangt das Prüfprofil keine Bewertung.“**
10. Zurück im Tab **„Qualitätsmerkmale“** den Haken für `Sanitär` / `Fenster` / `intakt` wieder setzen, falls er durch den Tastaturtest entfernt wurde. Erwartet: Die Vorschau bleibt bei zehn notwendigen Bewertungen.
11. Die Blockaden prüfen und die Dialoge jeweils mit **„Abbrechen“** schließen: die Zuordnung `Fußboden` aus `Sanitär` entfernen, `Sanitär` löschen und den Qualitätsmerkmaltyp `sichtbar sauber` löschen. Erwartet: Die Zuordnungsblockade nennt `Standard`, die Kategorielöschung nennt `Standard`, und die Typblockade nennt die betroffenen Beziehungen, darunter `Sanitär / Fußboden` und `Flur / Fußboden`. Die Dialoge bleiben offen und die Daten bestehen.
12. Als Administrator den Dialog **„Mandant löschen“** für Klinik Nord (Eingabe aus E2) öffnen. Erwartet: Die Inhaltszahlen werden genannt; mit **„Abbrechen“** schließen. Danach als `anna` die Prüfprofiladresse eines zweiten, fremden Mandanten öffnen. Erwartet: Die Meldung **„Dieser Mandant existiert nicht mehr.“** erscheint.
13. Zum Prüfprofil zurückkehren und `Standard` (Eingabe) über **„Umbenennen“** in `Standard E3` (Eingabe) ändern. Erwartet: Der Marker **„Umbenannt“** erscheint. Danach den Namen wieder auf `Standard` zurücksetzen, damit die folgende Bestätigung denselben Namen wie die Blockademeldungen verwendet.
14. Bei `Standard` ist **„Prüfprofil löschen“** nach der Freigabe nicht mehr verfügbar; der Hinweis erklärt, dass ein freigegebenes Prüfprofil zusammen mit dem Mandanten vom Administrator entfernt wird. Die Einzellöschfunktion für nie freigegebene Prüfprofile bleibt verfügbar.
15. Als Administrator den Mandanten `Klinik Nord` (Eingabe aus E2) über **„Mandant löschen“** samt allen Daten entfernen. Die Einzellöschfunktionen für Prüfmerkmale, Prüfobjekte, Zuordnungen, Kategorien und Prüfmerkmaltypen bleiben verfügbar, müssen aber nicht zur Bereinigung des Mandanten verwendet werden. Erwartet: Der Mandant ist aus der Liste entfernt. Benutzerkonten können wie in der E2-Demo separat bereinigt werden.

Für die automatisierte E3-Reise, Abzugserzeugung und Teilausführung siehe [`scripts/smoke/README.md`](scripts/smoke/README.md). Der Rauchtest stellt die Daten in einem frischen Stack her und bereinigt anschließend den E3-Hilfsmandanten sowie die Demodaten.

## Demo: Versionierung (Etappe E4, Teil 1)

Voraussetzung: Die E3-Demo ist bis einschließlich Schritt 13 durchlaufen: Mandant `Klinik Nord` mit `anna` als Managerin und `ben` als Prüfer, Prüfprofil `Standard` mit seinen Qualitätsmerkmalen (Vorschau 10 notwendige Bewertungen). Die Löschschritte 14 und 15 der E3-Demo werden hier erst am Ende nachgeholt (Schritte 11 bis 15), weil sie jetzt Versionen mitlöschen. Alternativ ist ein frischer Stack mit den E3-Daten aufzusetzen (E1, E2 bis zur Zuordnung von `anna` und `ben`, E3 bis Schritt 13). Anmeldungen erfolgen mit den in E1 und E2 vergebenen Passwörtern `<Passwort>`; Passwörter stehen nicht in dieser Anleitung. Für die Fehlerfälle (Schritte 5 und 9) wird ein zweites Browserfenster gebraucht (zum Beispiel ein privates Fenster), in dem `anna` ebenfalls angemeldet ist; damit stellt man einen Kollegen nach, der gleichzeitig arbeitet.

Begriffe: Das Prüfprofil hat einen **Entwurf** (der Stand, den Manager laufend pflegen: Prüfobjekte, Kategorien, Qualitätsmerkmale …) und **Versionen** (unveränderliche, nummerierte Stände, die ein Manager bewusst freigibt). Eine Änderung verändert immer nur den Entwurf; die zuletzt freigegebene Version bleibt, wie sie war. Das **Prüfschema** (Kategorien, Prüfmerkmaltypen, Prüfobjekte) gilt für alle Prüfprofile eines Mandanten; deshalb meldet eine Änderung dort bei jedem Prüfprofil dieses Mandanten eine Änderung. **In Teil 1 gibt es keine Ansicht einer Version und keine Versionsübersicht:** Die Anwendung zeigt nur die aktuelle Version (Abschnitt „Freigabe“ und Prüfprofil-Liste). Prüfungen auf Basis einer Version folgen in Teil 2.

1. Als `anna` anmelden, unter **„Meine Mandanten“** `Klinik Nord` öffnen und **„Prüfprofile“** wählen. Erwartet: In der Spalte **„Freigabestand“** steht bei `Standard` **„Nicht freigegeben“**.
2. `Standard` öffnen. Erwartet: Unter dem Seitentitel steht der Abschnitt **„Freigabe“** (über den Tabs) mit dem Text **„Noch nicht freigegeben“** und der Schaltfläche **„Prüfprofil freigeben“**.
3. **„Prüfprofil freigeben“** wählen. Erwartet: Es öffnet sich ein Dialog mit dem Titel **Prüfprofil „Standard“ freigeben?**. Der Fokus liegt auf **„Abbrechen“**. Der Text beginnt mit **Der aktuelle Stand des Prüfschemas und dieses Prüfprofils wird als Version 1 festgehalten.** und weist darauf hin, dass sich eine Version nicht zurücknehmen lässt (**Korrekturen erfolgen über eine neue Version.**). Dialog mit **„Abbrechen“** schließen, erneut öffnen und mit der Taste Escape schließen. Erwartet: Nichts hat sich verändert, der Abschnitt zeigt weiter **„Noch nicht freigegeben“**, der Fokus liegt wieder auf der Schaltfläche **„Prüfprofil freigeben“**.
4. Erneut öffnen und im Dialog **„Prüfprofil freigeben“** bestätigen. Erwartet: Der Dialog schließt, der Abschnitt zeigt **Aktuell freigegeben: Version 1 (am <Datum>, von anna)** (`<Datum>` im Format TT.MM.JJJJ), die Schaltfläche ist verschwunden, der Fokus liegt auf der Überschrift **„Freigabe“**. Nach dem Neuladen der Seite steht weiter Version 1 da. Zurück in der Liste **„Prüfprofile“** zeigt `Standard` bei **„Freigabestand“** den Eintrag **„Version 1“**. Im Abschnitt steht jetzt außerdem **Keine Änderungen seit Version 1**.
5. Zweites Prüfprofil und Fehlerfall „keine Änderungen“: **„Prüfprofil anlegen“**, Name `Reserve` (Eingabe), speichern. Erwartet: `Reserve` erscheint in der Liste mit **„Nicht freigegeben“**. `Reserve` öffnen, **„Prüfprofil freigeben“** wählen und den Dialog offen lassen. Im zweiten Fenster `Reserve` öffnen und dort freigeben. Im ersten Fenster den Dialog bestätigen. Erwartet: Der Dialog bleibt offen und meldet **Seit Version 1 gibt es keine Änderungen.**; der Fokus liegt auf **„Prüfprofil freigeben“**. Mit **„Abbrechen“** schließen. Erwartet: Der Abschnitt lädt neu und zeigt **Aktuell freigegeben: Version 1 (am <Datum>, von anna)** ohne Schaltfläche; in der Liste zeigen `Standard` und `Reserve` je **„Version 1“**.
6. Änderung am Prüfschema: Unter **„Prüfobjekte“** `WC 4` der Kategorie `Sanitär` anlegen (Eingabe). Danach `Standard` öffnen. Erwartet: Im Abschnitt **„Freigabe“** steht **Seit Version 1 geändert: Prüfschema** mit dem Zusatz **Das Prüfschema gilt für alle Prüfprofile dieses Mandanten.** und der Schaltfläche **„Prüfprofil freigeben“**. `Reserve` öffnen. Erwartet: ebenfalls **Seit Version 1 geändert: Prüfschema**, weil beide Prüfprofile dasselbe Prüfschema nutzen. Der Tab **„Notwendige Bewertungen“** zeigt die Vorschau auf dem Entwurf, sie wächst durch `WC 4` unabhängig von den Versionen.
7. Änderung am Prüfprofil: In `Standard` im Tab **„Qualitätsmerkmale“** in der Matrix das Kästchen `Flur` / `Fußboden` / `intakt` setzen. Erwartet: Der Abschnitt **„Freigabe“** zeigt jetzt **Seit Version 1 geändert: Prüfschema, Prüfprofil**. Bei `Reserve` steht weiter nur **Seit Version 1 geändert: Prüfschema**, denn die Matrix gehört allein zu `Standard`.
8. In `Standard` **„Prüfprofil freigeben“** wählen. Erwartet im Dialog: **Seit Version 1 geändert: Prüfschema, Prüfprofil.** und die Ankündigung **als Version 2 festgehalten**. Bestätigen. Erwartet: **Aktuell freigegeben: Version 2 (am <Datum>, von anna)** und **Keine Änderungen seit Version 2** ohne Schaltfläche; die Liste zeigt bei `Standard` **„Version 2“**, bei `Reserve` weiter **„Version 1“**.
9. Fehlerfall „inzwischen geändert“: In `Standard` im Tab **„Qualitätsmerkmaltypen“** **„Qualitätsmerkmaltyp anlegen“** wählen und `staubfrei` anlegen (Eingabe). Erwartet: **Seit Version 2 geändert: Prüfprofil**. **„Prüfprofil freigeben“** wählen und den Dialog offen lassen. Im zweiten Fenster bei `Standard` einen weiteren Qualitätsmerkmaltyp `fleckenfrei` anlegen (Eingabe). Im ersten Fenster den Dialog bestätigen. Erwartet: Der Dialog bleibt offen mit der Meldung **Das Prüfprofil wurde inzwischen geändert. Prüfen Sie den aktuellen Stand und bestätigen Sie erneut.**; der Fokus liegt auf **„Prüfprofil freigeben“**. Erneut bestätigen. Erwartet: **Aktuell freigegeben: Version 3 (am <Datum>, von anna)**; die Version enthält beide neuen Typen.
10. Zweites Fenster schließen. Rollen und Mandantengrenze: Als `ben` (Prüfer) anmelden und <http://127.0.0.1:18081/my-clients/Klinik%20Nord/profiles/Standard> direkt öffnen. Erwartet: **„Keine Berechtigung“**, der Abschnitt „Freigabe“ ist nicht zu sehen. Als `security_admin` dieselbe Adresse öffnen. Erwartet ebenfalls **„Keine Berechtigung“**. Als Administrator den Dialog **„Mandant löschen“** für `Klinik Nord` öffnen. Er zählt die Inhalte, darunter **2 Prüfprofile**; mit **„Abbrechen“** schließen. Unter **„Mandanten“** den Mandanten `Fremd` anlegen (Eingabe, ohne Manager). Als `anna` <http://127.0.0.1:18081/my-clients/Fremd/profiles> öffnen. Erwartet: **„Dieser Mandant existiert nicht mehr.“**; Prüfprofile und Freigaben anderer Mandanten sind für `anna` weder sichtbar noch freigebbar.
11. Als `anna` ein nie freigegebenes Profil über **„Prüfprofil löschen“** entfernen; freigegebene Prüfprofile lassen sich nicht einzeln löschen. Die Einzellöschfunktion für Entwürfe bleibt verfügbar.
12. Als `security_admin` `Klinik Nord` und `Fremd` über **„Mandant löschen“** samt allen Daten entfernen. Erwartet: Beide Mandanten sind aus der Liste entfernt; ein vorheriges Leeren oder einzelnes Löschen der freigegebenen Profile ist nicht nötig. Benutzerkonten wie in der E2-Demo separat bereinigen.

Hinweise: Die Rechte entsprechen E3: nur Manager des Mandanten geben frei und löschen. Zum automatisierten Ablauf der Reise im echten Browser siehe [`scripts/smoke/README.md`](scripts/smoke/README.md), Abschnitte `US-4.1` bis `US-4.4`.

## Demo: Prüfung durchführen (Etappe E4, Teil 2)

Voraussetzung: Die E3-Demo bis einschließlich Schritt 13 durchlaufen: `Klinik Nord` mit `anna` als Managerin, `ben` als Prüfer und dem Profil `Standard`. Für einen frischen Stack die E1-, E2- und E3-Daten wie in der Demo „Versionierung (Etappe E4, Teil 1)“ beschrieben herstellen. Die Freigabe aus Teil 1, Schritte 1 bis 4, wird in Schritt 1 dieser Demo durchgeführt; spätere Versionsänderungen und Löschschritte aus Teil 1 bis danach aufschieben. Anmeldedaten sind die dort vergebenen Passwörter `<Passwort>`; echte Passwörter gehören nicht in diese Anleitung.

1. Als `anna` anmelden und über **„Meine Mandanten“** den Mandanten `Klinik Nord` öffnen. **„Prüfprofile“** → `Standard` wählen und das Profil wie in Teil 1, Schritte 2 bis 4, freigeben. Erwartet: Der Freigabestand ist **„Version 1“**; Prüfungen entstehen auf diesem freigegebenen Stand.
2. Abmelden und als `ben` anmelden. Erneut **„Meine Mandanten“** → `Klinik Nord` → **„Prüfungen“** öffnen und **„Neue Prüfung“** wählen.
3. Auf der Seite **„Neue Prüfung“** beim Profil `Standard` **„Mit Standard beginnen“** wählen. Erwartet: Die neue Prüfung öffnet sich in der Prüfungsübersicht; die Profilversion ist festgehalten.
4. In der Übersicht **„Fortsetzen: Weiter mit WC 1“** wählen. Auf der Erfassungsseite stehen Prüfobjekt, Prüfmerkmal, Menge und Qualitätsmerkmale; der Anfangsfortschritt lautet **„0 von 10 bewertet“**.
5. Beim Prüfmerkmal `Fußboden` die vorgeschlagene Menge `5` beibehalten und **„Alle 5 erfüllt, weiter“** wählen. Der Sammelklick erfasst die angezeigte Menge für das Qualitätsmerkmal und öffnet die nächste offene Bewertung.
6. Bei einem weiteren Prüfmerkmal im Feld **„Menge (Stück)“** eine von der vorgeschlagenen Menge abweichende Zahl eintragen, beispielsweise `2`; bei mindestens einem Qualitätsmerkmal ebenfalls `2` eintragen. Erwartet: Der Fortschritt wird aktualisiert und die Statuszeile zeigt nach dem Speichern **„Gespeichert“**.
7. Bei einem anderen Prüfmerkmal **„Nicht bewertet“** markieren; der Hinweis **„Gilt für alle noch leeren Merkmale dieses Prüfmerkmals.“** erklärt die Wirkung. Als **„Begründung“** `Kein Zutritt` eintragen und das Feld verlassen. Erwartet: Die Begründung wird gespeichert und in der Bewertung angezeigt.
8. Bei einem weiteren Prüfmerkmal als Menge `0` eintragen. Der Hinweis lautet **„Menge 0: Die Merkmale gelten als begründet nicht bewertet. Eine Begründung ist nicht nötig.“**; mit **„Keine Gegenstände, weiter“** fortfahren.
9. In der Erfassung zeigt **„Nächste offene Bewertung“** jeweils die nächste noch fehlende Bewertung. Fortschritt und Status werden während der Eingabe aktualisiert. Im Browser-Tab mit der Prüfung in den Entwicklerwerkzeugen unter **„Netzwerk“** **„Offline“** aktivieren und eine weitere Bewertung ändern. Erwartet: Nicht gesendete Eingaben bleiben lokal sichtbar; die Statuszeile lautet **„Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.“**. **„Offline“** wieder deaktivieren und **„Jetzt senden“** wählen.
10. Einen zweiten Browser-Tab mit der Erfassungsseite öffnen und dort über das Kontomenü **„Abmelden“** wählen. Im ersten Tab eine weitere Eingabe auslösen. Erwartet: **„Sitzung abgelaufen. Melden Sie sich an, die Eingaben bleiben erhalten.“** erscheint. Über **„Anmelden“** erneut als `ben` anmelden; die Eingabe bleibt erhalten und kann gesendet werden.
11. Zur Erfassung zurückkehren und **„Nächste offene Bewertung“** wählen, um zur nächsten fehlenden Bewertung zu springen. Alle bis auf genau zwei Bewertungen erfassen und auf der letzten Erfassungsseite **„Weiter zur Zusammenfassung“** wählen.
12. In der Zusammenfassung die fehlenden, begründet nicht bewerteten und mit Menge 0 erfassten Bewertungen prüfen. Für Prüfer steht dort **„Danach ist die Prüfung nur noch lesbar. Nur ein Manager kann sie wieder öffnen.“**. Bei zwei offenen Bewertungen lautet die Schaltfläche **„Mit 2 fehlenden Bewertungen abschließen“**. Abschließen und zurück zur Prüfung wechseln.
13. Als `anna` anmelden, unter **„Meine Mandanten“** → `Klinik Nord` → **„Prüfungen“** die abgeschlossene Prüfung öffnen. Erwartet: Der Zustand ist **„Abgeschlossen“**; **„Wieder öffnen“** steht nur der Managerin zur Verfügung. Die Aktion wählen; die Prüfung ist danach wieder offen.
14. In der Prüfungsübersicht **„Prüfung löschen“** wählen. Der Dialogtitel lautet **„Prüfung löschen?“**; bei vorhandenen Bewertungen nennt die Beschreibung Profil, Datum und die konkrete Zahl gespeicherter Bewertungen (Schlüssel `checks.delete.descriptionWithCount_other`, bei einer Bewertung `checks.delete.descriptionWithCount_one`). **„Abbrechen“** schließt den Dialog ohne Änderung; erneut öffnen und mit **„Prüfung löschen“** bestätigen.

### Von Hand abzunehmen (nicht automatisierbar)

- Auf echten Android- und iOS-Geräten im Zahlenblock Dezimalwerte mit Komma eingeben und prüfen, dass sie angenommen und korrekt angezeigt werden.
- Bei geöffneter Bildschirmtastatur die Mengen- und Bewertungsfelder bedienen und prüfen, dass das aktive Eingabefeld nicht verdeckt wird.
- Mit einem Screenreader durch die Erfassung navigieren und die Ansagen für Fokus, Fortschritt und Statuszeile prüfen.
- Die Erfassungsseite auf 200 % zoomen und prüfen, dass alle Felder, Aktionen und Hinweise erreichbar bleiben.
- Den Kontrast von Text, Status und Bedienelementen direkt am Bildschirm prüfen.
- Auf einem Gerät im Gelände die Netzverbindung tatsächlich unterbrechen, eine Eingabe erfassen und nach Wiederherstellung prüfen, dass sie gesendet wird.

Für die Entwicklung ohne Docker siehe [`scripts/dev/`](scripts/dev/) (lokales Frontend und Backend, Docker nur für die Datenbank); der Browser-Rauchtest und seine feste Datenbasis sind in [`scripts/smoke/README.md`](scripts/smoke/README.md) beschrieben.

## Demo: Zugehörige je Mandant (Etappe Z1)

Voraussetzung: laufendes System mit einem Mandanten `Klinik Nord`, dem Manager `anna` und den Benutzern `ben` und `carla` (Anlage wie in der E1- und E2-Demo; die Initialpasswörter `<Passwort>` stehen nicht in dieser Anleitung). Neu seit Z1: Ein Benutzer gehört einem Mandanten als **„Zugehöriger“** an, bevor er dort Prüfer werden kann; der Manager sieht nur noch die Zugehörigen seines Mandanten.

1. Als `security_admin` anmelden, unter **„Mandanten“** in der Zeile von **„Klinik Nord“** **„Zugehörige“** öffnen. Erwartet: Überschrift **„Zugehörige von Klinik Nord“**, der Hinweis **„Manager gehören automatisch zum Mandanten.“**; ein Manager (anna) und das technische Konto erscheinen nicht in der Auswahl.
2. Ohne Auswahl **„Zugehörigen zuordnen“** wählen: Erwartet **„Wählen Sie einen Benutzer aus.“** am Feld. Dann `ben` auswählen und zuordnen. Erwartet: ben steht mit der Kennzeichnung **„Neu zugeordnet“** in der Liste, das Feld ist leer, der Zähler zeigt **„1 Zugehöriger“**.
3. Abmelden, als `ben` anmelden. Erwartet: **„Meine Mandanten“** zeigt „Klinik Nord“ mit der Rolle **„Zugehöriger“**; die Mandantenübersicht nennt **„Für Zugehörige gibt es hier keine Bereiche.“**; ein Direktaufruf von <http://127.0.0.1:18081/my-clients/Klinik%20Nord/checks> zeigt **„Keine Berechtigung“**.
4. Als `anna` anmelden, bei „Klinik Nord“ den Bereich **„Prüfer“** öffnen. Erwartet: in der Auswahl steht nur `ben`; `carla` (keine Zugehörige), anna selbst und technische Konten fehlen. ben als Prüfer zuordnen: ben bleibt Zugehöriger und steht mit der Rolle **„Prüfer“** in der Liste. Hat ein Mandant keine Zugehörigen, nennt die Seite das ausdrücklich.
5. Weiter als `anna`: ben die Prüferrolle entziehen. Der Dialog sagt **„… Der Zugriff als Zugehöriger bleibt bestehen.“**. Erwartet: ben ist wieder Kandidat und sieht den Mandanten weiter als **„Zugehöriger“**.
6. Wieder als Administrator: ben erneut als Prüfer eintragen lassen (anna), dann bei **„Zugehörige“** die Zugehörigkeit von ben entziehen (der Dialog nennt, dass eine Prüferrolle mit entfällt). Erwartet: ben ist weder Zugehöriger noch Prüfer; der Mandant ist für ben nicht mehr sichtbar.
7. Unter **„Manager“** `ben` zuerst als Zugehörigen zuordnen, dann als Manager eintragen (Beförderung): ben steht in der Managerliste und nicht mehr in der Zugehörigenliste. Manager entziehen: der Dialog sagt **„… verliert den Zugriff … vollständig, auch als Prüfer. …“**; danach ist der Mandant für ben nicht mehr sichtbar.

Betrieb und Aktualisierung: Die Migration bestehender Prüfer zu Zugehörigen und der Rückbau der früheren Leserolle für Manager laufen im Rechte-Bootstrap in der Administratorsitzung, **spätestens bei der ersten Anmeldung des Administrators nach dem Update**; bis dahin verhält sich die Anwendung wie die Vorversion (niemand wird ausgesperrt, die Prüferauswahl des Managers ist leer). Der Betriebslog belegt es mit den Zeilen `Zugehoerigkeit migriert: Mandanten=…, Pruefer=…, Dauer=…ms` und `Wurzel-Reader-Berechtigungen entfernt: Benutzer=…` (ohne Namen). **Vor dem Update einen Datenbankabzug ziehen:** der Rückbau ist nicht rückgängig, ein Zurück auf die Vorversion braucht den Abzug (oder die erneute Zuordnung der Manager).

Von Hand abzunehmen (nicht automatisierbar): Screenreader, 200 %-Zoom, Kontrast am Bildschirm.

## Demo: Ausfall und Erholung der Datenbank

1. **Normalzustand:** <http://127.0.0.1:18081/status> öffnen. Es erscheinen „Backend: ok“ und „Datenbank: ok“.
2. **Datenbank stoppen:**
   ```powershell
   docker compose stop db
   ```
3. Auf der Seite **„Status aktualisieren“** betätigen. Es erscheint **„Backend: ok“** und **„Datenbank: nicht erreichbar“** (nach etwa 2 bis 3 Sekunden). Das Backend läuft weiter.
4. **Datenbank wieder starten:**
   ```powershell
   docker compose start db
   ```
   Etwa 10 Sekunden warten, bis `docker compose ps` die Datenbank als `healthy` zeigt.
5. Erneut **„Status aktualisieren“** betätigen. Es erscheint wieder **„Datenbank: ok“**. Backend und Frontend wurden dabei nicht neu gestartet (Spalte `STATUS` in `docker compose ps` zeigt unveränderte Laufzeiten).

Optional – Backend nicht erreichbar: `docker compose stop backend`, dann „Status aktualisieren“ zeigt „Backend: nicht erreichbar“ und „Datenbank: unbekannt“; `docker compose start backend` stellt den Normalzustand wieder her (das Backend braucht etwa 5 Sekunden zum Starten).

## Tests

**Backend** (JDK 21, Maven 3.9, Docker nötig):

```powershell
cd backend
mvn test
```

Das führt alle Tests aus (53 Tests, rund 1 Minute, die Integrationstests starten kurzlebige PostgreSQL-Container auf zufälligen Ports). Ohne Docker nur die schnellen Tests: `mvn test "-DexcludedGroups=integration"`.

**Frontend** (Node ≥ 22.22.2):

```powershell
cd frontend
npm ci
npm run typecheck
npm test
npm run build
```

Für die Frontend-Entwicklung mit automatischem Neuladen: Backend und Datenbank per Compose laufen lassen (`docker compose up -d db backend`), dann `npm run dev` im Ordner `frontend` und <http://127.0.0.1:5173> öffnen. Der Dev-Server leitet `/api` an `http://127.0.0.1:18080` weiter (anderes Ziel über die Umgebungsvariable `CHECKIT_API_TARGET`).

## Stoppen und Zurücksetzen

| Ziel | Befehl | Wirkung |
|---|---|---|
| Stoppen und Container entfernen | `docker compose down` | Daten der Datenbank bleiben im Volume `checkit_db-data` erhalten |
| Nur anhalten | `docker compose stop` | Container bleiben bestehen; `docker compose start` startet sie wieder |
| **Zurücksetzen (löscht Daten)** | `docker compose down -v` | Entfernt zusätzlich das Datenbank-Volume. **Alle Daten der Datenbank gehen unwiderruflich verloren;** der nächste Start legt das Schema neu an. |

Alle Befehle betreffen nur das Compose-Projekt `checkit`; andere Container auf dem Rechner bleiben unberührt.

## Fehlerbehebung

- **`required variable POSTGRES_PASSWORD is missing a value …`:** Die Datei `.env` fehlt oder `POSTGRES_PASSWORD` ist leer. `Copy-Item .env.example .env` ausführen (oder Wert eintragen) und den Befehl wiederholen.
- **`Bind for 127.0.0.1:18081 failed: port is already allocated`** (oder 18080/55440): Der Host-Port ist belegt. In `.env` `CHECKIT_FRONTEND_PORT` (bzw. `CHECKIT_BACKEND_PORT`, `CHECKIT_DB_PORT`) auf einen freien Port ändern und `docker compose up -d` wiederholen. Die URL in der Anleitung entsprechend anpassen.
- **Die Seite zeigt „Backend: nicht erreichbar“:** Das Backend startet noch (es wartet auf die Datenbank, bis zu 60 Sekunden) oder ist beendet. `docker compose ps` und `docker compose logs --tail 50 backend` prüfen. Bei einem Startfehler startet Compose das Backend automatisch neu (`restart: on-failure`).
- **Backend meldet einen Fehler bei der Anmeldung an der Datenbank, nachdem `POSTGRES_PASSWORD` geändert wurde:** Die Datenbank übernimmt das Passwort nur bei der ersten Initialisierung des Volumes. Entweder das alte Passwort wieder eintragen oder – wenn die Daten nicht gebraucht werden – `docker compose down -v` und neu starten.
- **`docker compose up` bricht mit Verbindungsfehlern zu Docker ab:** Docker-Dienst (Docker Desktop) starten und `docker version` prüfen.
- **Build schlägt wegen fehlender Netzverbindung fehl:** Beim ersten Build werden Images (Docker Hub) und Pakete (Maven Central, npm) geladen; die beiden Bibliotheken `oopdi-core` und `security` liegen im Repository (`backend/libs-repo`) und brauchen keinen Zugang.
- **`mvn test` meldet Docker-/Testcontainers-Fehler:** Docker muss laufen; ohne Docker `mvn test "-DexcludedGroups=integration"` verwenden.

## Release und Deployment

Das Repository ist ein Maven-Monorepo: Die Wurzel-`pom.xml` ist Aggregator und **einzige Versionsquelle** (`<revision>`, Startwert `0.0.0`; alle Module erben sie). Module: `frontend` (React, Node wird vom `frontend-maven-plugin` geladen), `backend` (Javalin, wie bisher) und `deployment` (erzeugt das Deployment-Artefakt). Der Maven-Wrapper (`mvnw`, `mvnw.cmd`) lädt Maven 3.9.15 selbst; nötig sind nur JDK 21 und Internetzugang.

**Das Artefakt:** genau eine ausführbare Datei `checkit-<version>.jar` mit Backend, allen Abhängigkeiten und dem gebauten Frontend (Javalin liefert das Frontend aus dem Klassenpfad aus: `static/index.html`, `static/assets/...`).

**Release auslösen (GitHub Actions):** Im Repository unter *Actions* den Workflow **Release** auf `main` per *Run workflow* starten. Er liest die Commit-Betreffs seit dem letzten Tag `v*` (Conventional Commits): `feat!:`/`fix!:` oder `BREAKING CHANGE:` im Text = Hauptversion, `feat:` = Nebenversion, `fix:` = Patch; alle anderen Betreffe (`docs:`, `chore:`, `test:`, `ci:`, `refactor:` und Story-Betreffe wie `US-4.30: …`) lösen **kein** Release aus (dann endet der Lauf ohne Änderung). Sonst erhöht er `<revision>` in der Wurzel-`pom.xml`, ergänzt `CHANGELOG.md`, committet `chore(release): vX.Y.Z`, setzt den Tag `vX.Y.Z`, pusht beides auf `main`, baut den getaggten Stand mit allen Tests und legt das GitHub-Release mit `checkit-X.Y.Z.jar` an. Der Workflow **Build** (`build.yml`) führt bei jedem Push und Pull Request auf `main` `./mvnw -B verify` mit allen Tests aus (inklusive Testcontainers; Docker ist auf `ubuntu-latest` vorhanden).

**Automatisches Deployment:** Nach einem erfolgreichen Release liefert der Workflow **Deploy** (`deploy.yml`, Umgebung `production`) die neue Version auf den Strato-Server aus (Artefakt aus dem GitHub-Release, Anmeldung per Deploy-Schlüssel als Benutzer `checkit`, der Schlüssel darf auf dem Server nur ein festes Programm („Gate“) mit drei Befehlen ausführen, keine Shell; Gesundheitsprüfung und automatischer Rollback). Ein Fehler dort lässt das Release bestehen; wiederholen oder auf eine ältere Version zurückrollen: `gh workflow run deploy.yml -f version=<X.Y.Z>`. Handweg ohne GitHub: `scripts/deploy/deploy.ps1`. Voraussetzungen (Secret `DEPLOY_SSH_KEY` in der Umgebung `production`, `server-setup`): `deployment/server/README.md`, Abschnitt „Auslieferung“.

**Starten:**

```
java -jar checkit-<version>.jar
```

Die Konfiguration kommt ausschließlich aus Umgebungsvariablen; Pflicht sind `CHECKIT_DB_URL` (`jdbc:postgresql://<host>:<port>/<datenbank>`), `CHECKIT_DB_USER`, `CHECKIT_DB_PASSWORD` und `SECURITY_ADMIN_PASSWORD` (mindestens 12 Zeichen, wirkt nur beim ersten Start einer leeren Datenbank). Optional: `CHECKIT_HTTP_HOST` (Standard `0.0.0.0`), `CHECKIT_HTTP_PORT` (Standard `8080`), `CHECKIT_ALLOWED_ORIGINS` (Komma-getrennte Origins der Seite, z. B. `http://127.0.0.1:8080`; der Standard passt nur zur lokalen Entwicklung), `CHECKIT_COOKIE_SECURE` (`true` nur bei HTTPS, siehe Tabelle oben), `CHECKIT_CSRF_SECRET`, `CHECKIT_DB_STARTUP_TIMEOUT_SECONDS`. Das Schema legt Flyway beim Start an. Die Anwendung ist danach unter `http://<host>:<port>/` erreichbar (Gesundheit: `/api/health`).

**Lokal bauen:**

```powershell
.\mvnw.cmd -B -DskipTests package      # Windows; Linux/macOS: ./mvnw -B -DskipTests package
```

Ergebnis: `deployment/target/checkit-<version>.jar` (neben `original-checkit-<version>.jar`, dem unvollständigen Zwischenstand; ausgeliefert wird nur das große Jar). Ohne `-DskipTests` laufen alle Tests (Frontend, Backend inklusive Docker-Tests; ohne Docker zusätzlich `"-DexcludedGroups=integration"`). Ein erster Lauf lädt Maven, Node und alle Abhängigkeiten (einige Minuten).

Der Entwicklungsablauf bleibt unverändert: `mvn package` im Ordner `backend` erzeugt weiter `backend/target/checkit-backend.jar` mit `backend/target/lib/` (Dev-Skripte, `backend/Dockerfile`); das Modul `deployment` wird dabei nicht gebaut. Docker Compose und der nginx-Container des Frontends bleiben für Entwicklung und Rauchtest bestehen.

**Server-Einrichtung und Auslieferung (Strato-Server):** siehe [`deployment/server/README.md`](deployment/server/README.md) (`scripts/deploy/server-setup.ps1`, `scripts/deploy/deploy.ps1`, `scripts/deploy/deploy-remote.sh`). **HTTPS** (Caddy, Let's Encrypt, mit Schutz vor den Limits der Zertifizierungsstelle) und Firewall: Abschnitt „HTTPS (Caddy)“ dort; Reihenfolge `server-setup` → `deploy` → `server-https -Mode staging` → `server-https -Mode production` (`scripts/deploy/server-https.ps1`, `scripts/deploy/server-firewall.ps1`).

## Projektstruktur

```
pom.xml              Wurzel-pom: Aggregator und einzige Versionsquelle (<revision>)
mvnw, mvnw.cmd       Maven-Wrapper (.mvn/wrapper)
.github/workflows/   build.yml (Build und Tests), release-version.yml (Release), deploy.yml (Deployment auf den Server)
docker-compose.yml   Dienste db, backend, frontend (Projektname checkit)
.env.example         Konfigurationsvorlage (nur Dummy-Werte)
backend/             Java 21, Javalin, oopdi, Flyway (Dockerfile, libs-repo, src)
frontend/            React, TypeScript, Vite (pom.xml, Dockerfile, nginx.conf, src)
deployment/          Maven-Modul: fasst Backend, Abhaengigkeiten und Frontend zu checkit-<version>.jar zusammen
docs/                Masterplan, Architektur, Stories (docs/stories/INDEX.md)
```

Architektur und Konventionen: `docs/workflow/00-masterplan/architecture.md`; Regeln für die Zusammenarbeit: `AGENTS.md`.
