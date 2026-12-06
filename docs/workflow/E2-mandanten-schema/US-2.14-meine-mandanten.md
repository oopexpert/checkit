# US-2.14: Meine Mandanten und Mandantenkontext

- **Status:** Draft | **Etappe:** E2 Mandanten und Schema | **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Priorität:** Must – Zugangsweg zu allen Schema-Seiten und zur Prüfer-Zuordnung. **Abhängigkeiten:** US-2.5, US-2.12
- **Parallelisierbar mit:** US-2.13 (Konfliktstellen: Navigation, Routen, Sprachdatei)

## Story

Als Manager oder Prüfer möchte ich sehen, welchen Mandanten ich zugeordnet bin, und einen Mandanten als Arbeitskontext öffnen, damit ich nur dort arbeite, wo ich Rechte habe, und fremde Mandanten nicht wahrnehme.

## Scope

- IN: Navigationspunkt „Meine Mandanten“ (Manager, Prüfer), Liste mit Rolle je Mandant, Mandantenübersicht als Arbeitskontext mit Bereichen je Rolle; Verhalten bei fehlendem Recht. OUT: Inhalte der Bereiche (US-2.15, 2.17 ff.); Mandantenliste des Administrators (US-2.9); Prüfungen (spätere Etappen).

## Gilt

`S-AUTH` (Abweichung AC3), `S-CSRF` (n. p., nur Lesen), `S-FEHLER-SERVER`, `S-FOKUS-SEITENWECHSEL`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `CLIENT_NOT_FOUND`, Rückweg „Meine Mandanten“)

## Eigene Akzeptanzkriterien

- **AC1 – Liste:** Given ein Benutzer mit Zuordnungen, When er „Meine Mandanten“ öffnet, Then sieht er genau seine Mandanten alphabetisch mit Rolle als Text („Manager“ oder „Prüfer“; wer Manager ist, erscheint nur als „Manager“), die Zahl mit Bezugswort („3 Mandanten“), `h1` fokussiert, keine Kennungen; ohne Zuordnung: „Ihnen ist noch kein Mandant zugeordnet. Der Administrator oder ein Manager ordnet Sie zu.“
- **AC2 – Kontext:** Given die Liste, When ein Mandant gewählt wird (Link mit eigener Adresse aus dem Mandantennamen), Then zeigt die Übersicht `h1` mit dem Mandantennamen und für Manager die Bereiche „Prüfer“, „Kategorien“, „Prüfmerkmaltypen“, „Prüfobjekte“ (höchstens zwei Ebenen: Übersicht, Bereichsseite; Mandant ist kein Tab); jede Bereichsseite zeigt den Mandanten als Rücklink, der Wechsel zwischen Mandanten läuft über die Liste.
- **AC3 – Fremde Mandanten wirken nicht vorhanden:** Given ein Mandant existiert, der Benutzer ist nicht zugeordnet (oder wurde entzogen), When er dessen Adresse oder Bereichsadresse aufruft, Then ist die Antwort in Inhalt und Form dieselbe wie bei einem nie angelegten Mandanten (404 `CLIENT_NOT_FOUND`, „Dieser Mandant existiert nicht mehr.“ mit Rückweg); der Mandant fehlt in Liste, Auswahlen und Meldungen. Abweichung von S-AUTH: hier 404 statt 403, weil die Rechteprüfung am Mandanten hängt (design.md 2.4).
- **AC4 – Rolle begrenzt Bereiche:** Given ein Prüfer, When er die Übersicht öffnet, Then sieht er keine Manager-Bereiche, und die Bereichsadressen ergeben 403 `FORBIDDEN` („Keine Berechtigung“); der Administrator hat keinen Punkt „Meine Mandanten“ und sieht dort keine Fachdaten.
- **AC5 – Unvollständige Rechtegrundlage:** Given die Rechte-Grundausstattung fehlt, When „Meine Mandanten“ geöffnet wird, Then leere Liste statt Fehler und kein Zugriff auf Mandanten (nichts wird freigegeben).

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | `MyClientsApiIT.anonymousRefused`; `router.test › Navigationspunkt nur für Manager/Prüfer` | |
| S-CSRF | n. p. (keine Änderungsaktion) | |
| S-FEHLER-SERVER | `MyClientsPage.test › sichere Meldung bei 503` | |
| S-FOKUS-SEITENWECHSEL | `MyClientsPage.test › Fokus auf h1`; Rauchtest: Navigation Liste → Mandant → Bereich | |
| S-I18N, S-A11Y | `i18n.test`; `MyClientsPage.test › besteht axe`; Rauchtest 320 px | |
| S-SITZUNGSABLAUF | Rauchtest: Mandantenseite mit widerrufener Sitzung | |
| S-NICHT-MEHR-VORHANDEN | `MyClientsApiIT.unknownClientIsNotFound`; `ClientOverviewPage.test › Rückweg` | |
| AC1, AC2 | `MyClientsApiIT.listsOnlyOwnClientsWithRole`; `MyClientsPage.test › Rolle als Text, Leerzustand`; Rauchtest: Zwei Mandanten, zwei Benutzer | |
| AC3 | `MyClientsApiIT.foreignAndMissingClientAreIndistinguishable` (gleicher Status, gleiche Antwortform) | |
| AC4 | `MyClientsApiIT.inspectorRefusedOnManagerAreas`; `router.test › Prüfer sieht keine Manager-Bereiche` | |
| AC5 | `MyClientsApiIT.missingAuthorityRefEmptiesList` (fail-closed) | |

## Annahmen und offene Fragen

- Frage Auftraggeber/`@architect`: Was sieht ein Prüfer in E2 im Mandanten (Prüfungen kommen später)? Annahme: nur den Hinweis „Für Prüfer gibt es hier noch keine Bereiche.“; kein Lesezugriff aufs Schema.
- Frage UX: „Meine Mandanten“ heißt auch beim Benutzer mit nur einem Mandanten so (kein Direktsprung). Annahme: ja.
- Hinweis (K13, 2026-12-06): Die Leserolle „User Directory Reader“ des Managers (US-2.12) hat keinen Einfluss auf Liste, Rolle oder Bereiche dieser Story und erscheint hier nirgends.

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | schlank, Muster US-2.12 |

## Messung

| Zeit bis Commit | Zeilen | Eigene AC | Standardkriterien | Übergaben | Mängel im Browser |
|---|---|---|---|---|---|
| – | – | – | – | – | – |
