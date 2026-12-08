# US-2.24: Prüfmerkmale eines Prüfobjekts anlegen, Maximalwert ändern, entfernen

- **Status:** Done
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – das Prüfmerkmal (Prüfobjekt × Typ) ist der Gegenstand der späteren Bewertung.
- **Abhängigkeiten:** US-2.21 (Prüfobjekte), US-2.23 (Zuordnung); Migration `V10__check_element`; Design: [design-pruefmerkmale.md](design-pruefmerkmale.md) (gilt bei Abweichungen vor `design.md`)
- **Größe:** groß (Backend 1, Backend 2, Frontend mit Rauchtest-Abschnitt getrennt; Review nach Backend 2)
- **Parallelisierbar mit:** keine (gemeinsame Dateien: `HttpServer`, Sprachdatei, Routen, `UnitUnderTest`)

## Story

Als Manager eines Mandanten möchte ich einem Prüfobjekt Prüfmerkmale aus den Typen seiner Kategorie geben, optional mit Maximalwert, und sie ändern oder entfernen, damit festliegt, was am Prüfobjekt geprüft wird.

## Scope

- IN: Neue Detailseite des Prüfobjekts (die frühere Annahme „Detailansicht des Prüfobjekts“ traf nicht zu: es gab nur Liste, Anlegen, Umbenennen) mit Abschnitt „Prüfmerkmale (n)“: Liste, Anlegen, Maximalwert ändern oder leeren, Entfernen mit Bestätigung; Link vom Prüfobjektnamen in der Liste.
- OUT: Zuordnung entfernen (US-2.25); Prüfobjekt löschen mit Kaskade (US-2.26); Bedeutung des Maximalwerts in Bewertungen (E4); Kategoriewechsel des Prüfobjekts (nicht vorgesehen).

## Gilt

`S-AUTH` (Recht „Fachdaten des Mandanten pflegen“; Prüfer und Administrator 403 `FORBIDDEN`, fremder Mandant 404 `CLIENT_NOT_FOUND`), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (`UNIT_UNDER_TEST_NOT_FOUND`: „Dieses Prüfobjekt existiert nicht mehr.“; `CHECK_ELEMENT_NOT_FOUND`: „Dieses Prüfmerkmal existiert nicht mehr.“)

## Eigene Akzeptanzkriterien

- **AC1 – Liste:** Given ein Prüfobjekt, When der Manager die Detailseite öffnet, Then zeigt „Prüfmerkmale (3)“ die Einträge alphabetisch als „Sauberkeit (Stück) – Maximalwert 12“ bzw. „… – ohne Maximalwert“; ohne Einträge: „Dieses Prüfobjekt hat noch kein Prüfmerkmal.“; hat die Kategorie keine zugeordneten Typen, weist der Hinweis mit Link auf die Kategorie-Detailseite (Zuordnung, Ortswechsel, Fokus auf `h1`); sind alle Typen der Kategorie bereits verwendet, steht ein Text ohne Link und das Formular entfällt; keine technischen IDs.
- **AC2 – Anlegen:** Given das Formular „Prüfmerkmal anlegen“ mit „Prüfmerkmaltyp“ (Auswahl „Name (Einheit)“, nur Typen der Kategorie des Prüfobjekts, die es noch nicht hat) und „Maximalwert (optional)“ (Hilfetext: „Ganze Zahl ab 1, zum Beispiel die Anzahl der Fenster im Raum. Leer lassen, wenn es keinen Höchstwert gibt.“), When „Prüfmerkmal anlegen“ betätigt wird, Then erscheint der Eintrag mit „Neu angelegt“ bis zur nächsten Aktion, das Formular ist leer, der Fokus liegt im Feld „Prüfmerkmaltyp“, wenn noch ein anlegbarer Typ übrig ist; war es der letzte, verschwindet das Formular (AC1) und der Fokus liegt auf dem neuen Eintrag (zugänglicher Name nennt Typ und „Neu angelegt“), nie auf `body`; keine Erfolgsmeldung; ohne Maximalwert ist der Eintrag gültig.
- **AC3 – Pflicht und Maximalwert prüfen:** Given 0, −3, 2,5, Text oder mehr als 1.000.000, Then Feldfehler „Der Maximalwert muss eine ganze Zahl von 1 bis 1.000.000 sein.“ (`MAX_VALUE_OUT_OF_RANGE`, `min` 1, `max` 1000000 am Feld `maxValue`), Fokus auf dem Feld, Eingabe bleibt; ohne Typ: „Wählen Sie einen Prüfmerkmaltyp.“ (`CHECK_ELEMENT_TYPE_REQUIRED` am Feld `checkElementType`); fehlen Typ und gültiger Maximalwert, kommen beide Fehler in einer Antwort.
- **AC4 – Bereits vorhanden:** Given das Prüfobjekt hat den Typ schon (zweites Fenster), Then 409 `CHECK_ELEMENT_ALREADY_EXISTS` mit Feldcode `CHECK_ELEMENT_ALREADY_PRESENT` am Feld `checkElementType`, Meldung „‚WC‘ hat das Prüfmerkmal ‚Sauberkeit‘ bereits.“, Bestand unverändert.
- **AC5 – Typ passt nicht:** Given der Typ ist der Kategorie des Prüfobjekts nicht (mehr) zugeordnet, gehört einer anderen Kategorie oder einem anderen Mandanten, Then 422 `CHECK_ELEMENT_TYPE_UNKNOWN` am Feld `checkElementType`, Feldmeldung „Dieser Prüfmerkmaltyp gehört nicht mehr zur Kategorie ‚Sanitär‘.“, Auswahl neu geladen; kein Prüfmerkmal entsteht.
- **AC6 – Maximalwert ändern:** Given ein Prüfmerkmal, When „Maximalwert von ‚Sauberkeit‘ ändern“ betätigt wird, Then Zahlenfeld mit „Maximalwert speichern“/„Abbrechen“ (Escape bricht ab); Speichern mit leerem Feld setzt „ohne Maximalwert“ (die Schnittstelle bekommt `null`; fehlt das Feld ganz, antwortet sie 422 `MAX_VALUE_REQUIRED`, nie in der Oberfläche sichtbar); ein unveränderter Wert ist kein Fehler (kein Schreiben); danach Fokus auf dem Auslöser; Prüfung wie AC3; veraltete Version: 409 `VERSION_CONFLICT`, „Zwischenzeitlich geändert, bitte neu laden.“
- **AC7 – Entfernen:** Given „Prüfmerkmal ‚Sauberkeit‘ entfernen“, When betätigt, Then Bestätigung nach US-1.6 (AC1/AC2): „Prüfmerkmal ‚Sauberkeit‘ von ‚WC‘ entfernen?“, Text „Das Prüfmerkmal und sein Maximalwert werden endgültig entfernt. Der Prüfmerkmaltyp bleibt der Kategorie zugeordnet.“, Aktionen „Prüfmerkmal entfernen“/„Abbrechen“, Fokus zuerst „Abbrechen“; nach Bestätigung fehlt der Eintrag, Zähler aktuell, Fokus auf der Abschnittsüberschrift, keine Erfolgsmeldung; es gibt keine Blockade. Die Schnittstelle löscht ohne `version` (204); ein zweites Löschen ergibt 404 `CHECK_ELEMENT_NOT_FOUND`.
- **AC8 – Absicherung in der Datenbank:** Given `V10`, Then sind Eindeutigkeit (Prüfobjekt, Zuordnung), Bereich 1 bis 1.000.000 und Passung zur Kategorie (zusammengesetzte Fremdschlüssel) je einzeln provoziert und auf Fachfehler abgebildet (`23505`/`23514`/`23503`); `DELETE` von Prüfobjekt oder Zuordnung mit Prüfmerkmal scheitert (`RESTRICT`, SQLSTATE `23001`).
- **AC9 – Detailseite:** Given die Prüfobjektliste, When der Prüfobjektname betätigt wird, Then öffnet die Detailseite `/my-clients/:client/units-under-test/:unit` mit `h1` „Prüfobjekt ‚X‘“, Zeile „Kategorie: Y“ (Link auf die Kategorie-Detailseite), Link „Umbenennen“ und Rückweg „Zurück zu den Prüfobjekten“; Fokus auf der `h1`; nicht (mehr) vorhanden: „Dieses Prüfobjekt existiert nicht mehr.“ mit Link zur Liste, Fokus auf der `h1`; `/units-under-test/new` öffnet weiter das Anlegen; Marker und Umbenennen-Link der Liste bleiben.
- **AC10 – Zahlenform:** Given die Schnittstelle, When `maxValue` als `2.5`, `1e1`, `"5"` oder `true` gesendet wird, Then 422 `MAX_VALUE_OUT_OF_RANGE`, nie eine stille Kürzung; `null` oder fehlend beim Anlegen ist gültig (kein Maximalwert).

## Prüfung

Ebenen nach `AGENTS.md`. Größe `groß`: B1 (Persistenz), B2 (Dienst, HTTP), F (Frontend, Sandbox, Rauchtest-Abschnitt), Review nach B2 (neue Migration, Mandantenfilter ohne eigene `check_schema_id`). **T3:** nur `CheckElementRepositoryIT` mit höchstens 3 Methoden (kein `CheckElementApiIT`; Statuscodes, Rechte, Zahlenregeln nie per IT). Der Mandantenfilter von UPDATE und DELETE wird mit der AKTUELLEN Version geprüft (Lehre H1 aus US-2.23).

| Kriterium | Ebene | Test (Name) | Ergebnis |
|---|---|---|---|
| S-AUTH, S-CSRF | T2, T1 (Frontend) | `CheckElementHttpSliceTest` (GET/POST/PUT/DELETE: 401, 403 Administrator/nur Prüfer, Passwortwechsel-Pflicht, fremd == fehlend, Rechte vor Body und Suche per Rekorder, CSRF); `RouteInventoryTest`; `UnitUnderTestDetailPage.test › Prüfer und Administrator sehen Forbidden` | ✔ |
| S-SITZUNGSABLAUF | – | zentral | n. p. (zentral) |
| S-DOPPELKLICK, S-FEHLER-SERVER, S-FOKUS-FEHLER | T1 (Frontend) | `CheckElementsSection.test › anlegen, Neu-Marker, Fokus und genau eine Anfrage`, `› Fokus auf erstes Fehlerfeld und Feldfehler für vorhanden/unpassend`, `› Banner bei 503` | ✔ |
| S-I18N, S-A11Y, S-FOKUS-SEITENWECHSEL | T1 (Frontend), T4 | `i18n.test`; axe in `sandbox/registry.test` (alle Szenarien); `UnitUnderTestDetailPage.test › Rückweg fokussiert h1`; Rauchtest: Tastatur, 320 px | ✔ |
| S-NICHT-MEHR-VORHANDEN | T2, T1 (Frontend) | `CheckElementHttpSliceTest` (404 `UNIT_UNDER_TEST_NOT_FOUND`, `CHECK_ELEMENT_NOT_FOUND`); `UnitUnderTestDetailPage.test › Prüfobjekt nicht mehr vorhanden`; `CheckElementsSection.test › Prüfmerkmal nicht mehr vorhanden` | ✔ |
| AC1 | T1 (Frontend), T4 | `CheckElementsSection.test › Liste alphabetisch, Leerzustände, Hinweise mit und ohne Link`; Rauchtest „Prüfmerkmal anlegen“ | ✔ |
| AC2, AC3 | T1, T2, T1 (Frontend), T4 | `CheckElementServiceTest` (formal vor Suche, beide Feldfehler gemeinsam); `MaxValueTest`; `CheckElementHttpSliceTest` (422-Fehlerform mit `min`/`max`); `CheckElementsSection.test › anlegen, Neu-Marker, Fokus und genau eine Anfrage`, `› fokussiert bei letztem Typ den markierten Eintrag und blendet das Formular aus`, `› Fokus auf erstes Fehlerfeld und Feldfehler für vorhanden/unpassend`; Rauchtest „Prüfmerkmal anlegen“ (letzter Typ: Eintrag fokussiert), „Maximalwert 0“ | ✔ |
| AC4, AC5 | T1, T2, T1 (Frontend) | `CheckElementServiceTest` (409, 422 unbekannt/fremd/andere Kategorie); `CheckElementHttpSliceTest` (Mandantengrenze, Typ anderer Kategorie = 422); `CheckElementsSection.test › Fokus auf erstes Fehlerfeld und Feldfehler für vorhanden/unpassend` | ✔ |
| AC6 | T1, T2, T3, T1 (Frontend), T4 | `CheckElementServiceTest` (unveränderter Wert, leeren, `VERSION_CONFLICT`); `CheckElementHttpSliceTest` (`MAX_VALUE_REQUIRED`); `CheckElementRepositoryIT.versionedWritesAreAtomicAndClientScoped`; `CheckElementsSection.test › ändert, leert, bricht ab und fokussiert zurück`, `› Versionskonflikt bleibt im Inline-Editor und erlaubt Neu laden`; Rauchtest „Maximalwert ändern“ | ✔ |
| AC7 | T1, T2, T3, T1 (Frontend), T4 | `CheckElementServiceTest` (Löschen, zweites Löschen 404); `CheckElementHttpSliceTest` (204, 404); `CheckElementRepositoryIT.versionedWritesAreAtomicAndClientScoped` (Mandantenfilter im DELETE); `CheckElementsSection.test › bestätigt mit Fokus auf Abbrechen und fokussiert die Überschrift`, `› behandelt 404 beim Entfernen als nicht mehr vorhanden und lädt die Liste neu`; Rauchtest „Prüfmerkmal entfernen“ | ✔ |
| AC8 | T3 | `CheckElementRepositoryIT.constraintsMapToDomainErrors`, `…coupledForeignKeysMapToDomainErrors`; `MigrationRulesTest`; `FlywayMigrationsIT` | ✔ |
| AC9 | T1 (Frontend), T4 | `UnitUnderTestDetailPage.test › lädt mit Router-State, zeigt Prüfobjekt und erreicht Umbenennen`, `› Prüfobjekt nicht mehr vorhanden`, `› Rückweg fokussiert h1`; `router.test › reserviert categories/new und units-under-test/new vor Detailrouten`; `UnitsUnderTest.test` / `UnitsUnderTestPage.test` (Namens-Link `href` auf die Detailseite); Rauchtest „Prüfobjekt über Namenslink öffnen“, „Detailseite bei 320 px und Rückweg“ | ✔ |
| AC10 | T1, T2 | `MaxValueTest`; `JsonSupportTest` (`numberOrNaN`); `CheckElementHttpSliceTest` | ✔ |

## Annahmen und offene Fragen

- Entscheidung Architekt: Codes, Feldnamen, `DELETE` ohne `version`, Detailseite und Ladeweg laut [design-pruefmerkmale.md](design-pruefmerkmale.md); `UnitUnderTest` erhält intern `categoryId` (nie nach außen).
- Frage Auftraggeber (nicht blockierend): Der Maximalwert wird im Altsystem nur gespeichert; der Hilfetext nennt nur das Beispiel, die Verwendung (Vorgabe für die Prüfung) klärt E4.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 16:00 | Aus Story-Schnitt, Design (V10) und Altsystem-Modell Abschnitt 3 |
| In Progress (**Beginn**) | 2026-12-08 01:09 | Design durch Architekt (Detailseite statt unterstellter Detailansicht, Codes); Story auf Ebenen und Vorlage umgestellt |
| Done (**Commit**) | siehe `git log` | Review nach Backend 2 (0 kritisch/hoch, 1 mittel behoben); Rauchtest 87/87 |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit | Beginn 01:09, Commit siehe `git log` (rund eine Stunde bis zum Gesamtlauf; Aufträge nicht einzeln gestoppt); Orchestrator-Läufe: Backend-Suite 142 s (mit IT), Frontend 34 bis 38 s, Stack 16 s, Rauchtest 50 bis 62 s (sechs Läufe zur Diagnose, davon drei vom Orchestrator) |
| Zeilen der Story-Datei | ca. 90 |
| Eigene AC | 10 |
| Standardkriterien | 10 |
| Agentenübergaben | 8 Aufträge (Architekt, B1, B2, Review, Frontend, Frontend-Fortsetzung 1 und 2, Backend-Handgriff) |
| Im Browser gefundene Mängel | 1 Anwendungsmangel: Fokus ging verloren, wenn das Anlegen den letzten anlegbaren Typ verbrauchte (Formular verschwindet, AC1/AC2 widersprachen sich); 3 Skriptfehler: Klick auf die Mitte eines umbrechenden Inline-Links, Wartebedingung vor geladener Liste, Fehlerpfad ohne gewählten Typ |
| Laufzahlen | B1 Maven 3, B2 Maven 3 (+1 Slice-Lauf des Orchestrators), Backend-Handgriff 3, Frontend npm 3 + 2 + 2 (Grenzen 3/2/2 eingehalten), Rauchtest des Entwicklers 3 + 1 (Grenzen 3/2), Orchestrator 4 |

## Prüfergebnis

Backend-Unit-Suite inklusive Server-Tests 284 Tests, 0 Fehler, 1 begründeter Skip (Lauf des Orchestrators); `CheckElementRepositoryIT` 3/3 und `FlywayMigrationsIT` 1/1 (Orchestrator); Frontend Typecheck, 413 Tests in 49 Dateien und Build grün; Rauchtest 87/87 gegen frischen Stack. Keine Gegenprobe im Rauchtest (Inline-Muster aus 2.23, Dialog aus 1.6). Backend-Gegenprobe (Mandantenfilter in `findByTypeNameKey` entfernt) wurde rot.

## Review-Ergebnis und Backlog

- **M1 (mittel, „Schutz ohne Test“, behoben):** Der Mandantenfilter der Lese-SQL und des INSERT war im IT nicht unabhängig belegt (die Leerprüfung stand nach dem Löschen); jetzt vor dem Löschen geprüft, Gegenprobe rot.
- **N1 (Stil, erledigt als Handgriff):** voll qualifizierte Namen durch Importe ersetzt.
- **N2 bis N5 (niedrig, offen):** überflüssiges `row.close()` in `changeMaxValue`; fehlendes `version` im PUT wird zu 0 (`long` statt `Long`, gilt ebenso in `CategoryTypeController`: später in beiden Controllern `VERSION_REQUIRED`); „fehlend gegen `null`“ bei PUT hängt am Jackson-Verhalten (nur im Slice-Test belegt, `JsonSupportTest` prüft es nicht); `ix_check_element_category` vermutlich ohne Nutzen.
- **Spezifikationskonflikt AC1/AC2 gelöst:** Fokus auf den neuen Eintrag, wenn das Formular nach dem letzten Typ verschwindet (Regel jetzt in AC2). Prüfen, ob dieselbe Lücke in US-2.23 besteht (Zuordnungsformular bei „alle Typen zugeordnet“): dort bleibt das Formular laut Rauchtest erhalten, nicht untersucht.
- **Lehre Rauchtest:** Klicks auf Inline-Links mit langem Namen treffen bei Zeilenumbruch die Lücke der umschließenden Box (`clickFirstLine` im Skript); Fehlerpfade müssen den Rest des Formulars gültig füllen, sonst folgt der Fokus korrekt dem ersten Fehlerfeld.