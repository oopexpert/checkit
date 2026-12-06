# US-2.17: Kategorien anlegen und auflisten (Schema je Mandant)

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – ohne Kategorien gibt es weder Prüfobjekte noch Gewichtung; erste Schema-Pflegeseite, setzt das Muster für 2.18 bis 2.28.
- **Abhängigkeiten:** US-2.14 (Mandantenkontext; transitiv 2.2 Formularbausteine, 2.9 Mandant mit Prüfschema), Migration `V6__category`
- **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Parallelisierbar mit:** US-2.15 (Konfliktstellen: Sprachdatei, Routen, Navigation im Mandantenkontext)

## Story

Als Manager eines Mandanten möchte ich die Kategorien meines Mandanten sehen und neue anlegen, damit ich gleichartige Prüfobjekte (z. B. Räume gleicher Art) gemeinsam einordnen und später gewichten kann.

## Scope

- IN: Bereich „Kategorien“ im Mandantenkontext (nur Manager); Liste (Name); Anlegen (Name); Namenseindeutigkeit je Mandant ohne Beachtung der Groß-/Kleinschreibung; Feldfehler; Lade-/Leer-/Fehlerzustand; Tabelle `category` mit Änderungsstempel; Adressierung über den Namen (design 2.4), keine ID sichtbar.
- OUT: Umbenennen (2.18), Zuordnung Prüfmerkmaltypen und Gewichtung (2.23), Löschen (2.27), Lesezugriff für Prüfer (nicht in E2), Beschreibung/weitere Felder, manuelle Sortierung.

## Gilt

`S-AUTH` (Abweichung: AC1, AC2), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-DOPPELTER-NAME` (Code `CATEGORY_ALREADY_EXISTS`, Feldcode `NAME_TAKEN`; Fachtext AC8). Formularfeld, Fehlerfokus und Meldungsabbildung nutzen die Bausteine aus US-2.2.

## Eigene Akzeptanzkriterien

- **AC1 – Recht Manager:** Given ein Manager des Mandanten, When er den Mandanten öffnet, Then enthält dessen Navigation „Kategorien“. Given ein Prüfer oder der Administrator (kein Fachrecht auf Schema-Daten), When er die Kategorien-Adresse aufruft, Then 403 `FORBIDDEN` ohne Daten, Navigationspunkt und „Kategorie anlegen“ fehlen, Direktaufruf zeigt „Keine Berechtigung“; nichts wird angelegt. Die Rechtefrage entscheidet die Sicherheitsbibliothek.
- **AC2 – Mandantengrenze:** Given ein Benutzer ohne Recht auf Mandant B (oder B existiert nicht, auch nach Löschen während der Ansicht), When er Liste oder Anlegen für B aufruft, Then 404 `CLIENT_NOT_FOUND`, Oberfläche „Dieser Mandant existiert nicht mehr.“ mit Link zurück zu „Meine Mandanten“; die Antwort ist von der für einen nie vorhandenen Mandanten nicht unterscheidbar, es entsteht nichts. (Abweichung von S-AUTH: Existenzschutz hat hier Vorrang vor 403; design 2.4.)
- **AC3 – Liste:** Given Kategorien, When „Kategorien“ geöffnet wird, Then erscheint eine Tabelle mit Spalte „Name“, sortiert deutsch ohne Beachtung der Groß-/Kleinschreibung, daneben „3 Kategorien“ („1 Kategorie“); Seitenüberschrift „Kategorien“ ist die einzige Nennung (kein Eyebrow, keine Listenüberschrift, kein Präfix an Einträgen); der Mandantenname steht als Kontext; nirgends eine technische ID, auch nicht in Adresse oder Tooltip.
- **AC4 – Zustände:** Given Laden, Fehler oder keine Kategorien, When die Seite erscheint, Then „Kategorien werden geladen…“ mit reserviertem Platz, bzw. verständliche Meldung mit „Erneut versuchen“, bzw. „Noch keine Kategorien.“ mit Hinweis auf „Kategorie anlegen“ statt „0 Kategorien“; angesagt, nie Rohmeldung.
- **AC5 – Aufgabe Anlegen:** Given die Liste, When „Kategorie anlegen“ betätigt wird, Then erscheint das Formular (Dialog oder eigene Adresse, Architekt) mit Feld „Name“, Hilfetext vor dem Fehler („Höchstens 100 Zeichen, ohne / und \. Groß- und Kleinschreibung unterscheidet Kategorien nicht.“), Hauptaktion „Kategorie anlegen“, Nebenaktion „Abbrechen“; Fokus im Feld. Der Auslöser steht stets an derselben Stelle oberhalb der Liste, unabhängig von deren Länge.
- **AC6 – Erfolg:** Given ein gültiger Name, When „Kategorie anlegen“ betätigt wird, Then Rückkehr zur Liste, der Eintrag steht an seiner Sortierposition (so gespeichert, d. h. getrimmt) mit Textzusatz „Neu angelegt“ (nicht nur farblich, vorübergehend, bei reduzierter Bewegung bis zur nächsten Aktion; Assistenztext bleibt), Fokus auf dem Eintrag, Zählung aktualisiert, keine Erfolgsmeldung.
- **AC7 – Namensregeln:** Given leerer oder nur aus Leerzeichen bestehender Name, Name über 100 Zeichen, Name mit `/`, `\` oder Steuerzeichen, When gesendet wird, Then 422 mit Feldcode `NAME_REQUIRED`, `NAME_TOO_LONG` (max 100) bzw. `NAME_INVALID`; am Feld „Namen eingeben“, „Der Name darf höchstens 100 Zeichen lang sein“, „Der Name darf weder / noch \ noch Steuerzeichen enthalten“; Eingabe bleibt, Fokus im Feld, nichts angelegt.
- **AC8 – Name vergeben:** Given in diesem Mandanten existiert „Büro“, When „BÜRO“ oder „ büro “ angelegt wird (Vergleich nach Trimmen, Unicode-Normalisierung, Kleinschreibung), Then 409 `CATEGORY_ALREADY_EXISTS` mit `NAME_TAKEN`, am Feld „Dieser Name ist bereits vergeben.“; in einem anderen Mandanten, oder als Name eines Prüfmerkmaltyps oder Prüfobjekts, ist „Büro“ dagegen zulässig.
- **AC9 – Abbrechen:** Given ein Formular mit Eingabe, When „Abbrechen“ oder Navigation betätigt wird, Then Rückfrage „Eingaben verwerfen?“ („Die Angaben für die neue Kategorie gehen verloren.“) mit sicherer Voreinstellung „Weiter bearbeiten“; ohne Eingabe keine Rückfrage, nichts wird gespeichert.
- **AC10 – Struktur:** Given der Mandantenkontext, When die Navigation geprüft wird, Then ist „Kategorien“ ein Ort mit eigener Adresse (Tiefe: Mandant → Bereich, höchstens zwei Ebenen); Anlegen ist eine Aufgabe mit eindeutiger Speicher-/Abbruchgrenze; einzelne Kategorien sind weder Navigationspunkt noch Tab; Bereichsnamen im Mandanten sind eindeutig.
- **AC11 – Persistenz und Wettlauf:** Given Migration `V6__category` und zwei gleichzeitige Anlegeversuche desselben Namens, When beide eintreffen, Then entsteht genau eine Kategorie, der zweite erhält `CATEGORY_ALREADY_EXISTS` (nie 500); `UNIQUE (check_schema_id, name_key)` und `UNIQUE (id, check_schema_id)` sind einzeln provoziert (SQLSTATE `23505`/`23503`); Änderungsstempel (Anmeldename, Zeit) und `version` sind gesetzt, die Antwort enthält Name und `version`, keine `id`.
- **AC12 – Robustheit:** Given 0, 1 und 200 Kategorien, ein Name mit 100 Zeichen und 320 px Breite, When die Liste angezeigt wird, Then kein horizontales Scrollen der Seite, kein Überlauf, alle Inhalte, Funktionen und Hinweise bleiben erreichbar (nur Umbruch oder Tabellen-Scrollen).

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | `CategoryApiIT.anonymousInspectorAndAdministratorAreRejected` (401/403); `CategoryServiceTest.checksPermissionBeforeClientLookup`; `guards.test › zeigt Kategorien ohne Fachrecht als Keine Berechtigung`; Rauchtest: Prüfer sieht keinen Punkt | |
| S-CSRF | `CategoryApiIT.createWithoutCsrfProofIsForbiddenAndCreatesNothing`; `client.test › sendet Nachweis bei Anlegen` | |
| S-DOPPELKLICK | `CategoryCreateForm.test › sendet bei wiederholtem Klick höchstens eine Anfrage`; Rauchtest: Doppelklick zählt ein `POST` | |
| S-FEHLER-SERVER | `CategoryCreateForm.test › zeigt bei 503 ein Banner und behält den Namen`; Rauchtest: erzwungener Netzwerkfehler | |
| S-FOKUS-SEITENWECHSEL | `CategoryListPage.test › fokussiert die h1 nach Rückkehr und setzt den Titel`; Rauchtest: Fokus auf `h1` | |
| S-FOKUS-FEHLER | `CategoryCreateForm.test › fokussiert nach Feldfehler das Namensfeld, auch nach Fokusverlust`; Rauchtest: Fokus nach Fehler | |
| S-I18N, S-A11Y | `i18n.test` (alle Schlüssel genutzt, kein fester Text); `CategoryListPage.test › besteht axe in allen Zuständen`; Rauchtest: Tastatur, 320 px | |
| S-SITZUNGSABLAUF | `CategoryApiIT.revokedSessionYieldsSessionExpired`; Rauchtest: widerrufene Sitzung beim Anlegen | |
| S-DOPPELTER-NAME | `CategoryServiceTest.translatesDuplicateToConflictFieldError`; `CategoryApiIT` („BÜRO“ bei „Büro“: 409, `NAME_TAKEN`); `CategoryCreateForm.test › zeigt Duplikatfehler am Feld`; Rauchtest | |
| AC1, AC2 | `CategoryApiIT.nonManagerGets403AndForeignClientGets404LikeMissing`; `CategoryListPage.test › zeigt Mandant nicht mehr vorhanden mit Rückweg`; Rauchtest: zwei Konten | |
| AC3, AC4 | `CategoryServiceTest.sortsGermanCaseInsensitive`; `CategoryListPage.test › Tabelle, Zählung mit Bezugswort, Zustände`; Rauchtest: Liste | |
| AC5, AC6 | `CategoryCreateForm.test › Aufbau und Hilfetext`; `CategoryListPage.test › markiert neuen Eintrag, Fokus, keine Erfolgsmeldung`; Rauchtest: Anlegen | |
| AC7 | `CategoryServiceTest.validatesNameRules` (je Feldcode); `CategoryCreateForm.test › zeigt Meldung je Namenscode` | |
| AC8 | `CategoryServiceTest.nameIsUniquePerClientOnly`; `CategoryApiIT.sameNameInOtherClientIsAllowed` | |
| AC9, AC10 | `CategoryCreateForm.test › fragt beim Verwerfen`; `AppFrame.test › Mandantennavigation: zwei Ebenen, eindeutige Namen` | |
| AC11 | `CategoryRepositoryIT.constraintsMapToDomainErrors`, `CategoryApiIT.concurrentCreateYieldsOneWinner`, `MigrationRulesTest` | |
| AC12 | `CategoryListPage.test › 100-Zeichen-Name ohne Überlauf`; Rauchtest: 320 px | |

## Annahmen und offene Fragen

- Annahme: In E2 sieht nur der Manager Kategorien; Lesezugriff für Prüfer entscheidet E3. Frage `@architect`: Adresse des Bereichs und Form des Anlegens (Dialog oder Seite).
- Hinweis zum Katalog: Der Wortlaut von S-AUTH („403 ohne Hinweis auf Existenz“) ist für die Mandantengrenze durch AC2 (404) konkretisiert; Katalogtext bei Gelegenheit angleichen. Unbekannte Mandanten für den Administrator ergeben 403 (Rechteprüfung vor Suche).
- Rauchtest: Gegenprobe mit eingebautem Fehler vor Abschluss; Screenreader und 200-%-Zoom einmal je Etappe.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt E2 und design.md |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
