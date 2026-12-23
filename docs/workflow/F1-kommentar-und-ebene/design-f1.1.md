# Design US-F1.1: Kommentar je Zeile

Autor: Architekt, 2026-12-23. Grundlage: Story `US-F1.1-kommentar-je-zeile.md`, `entscheidungen.md` (F1-1, F1-2, A2, A3 nicht neu aufgeworfen), `docs/workflow/E4-pruefung/design-us-4.30.md`, Code-Stand `main` (HEAD `be7eee7`). Keine Code-Aenderung durch dieses Dokument. Keine ADR (gilt nur fuer die Pruefung; Entscheidungen stehen hier).

## 0. Befund am Code, der das Design bestimmt

- **Die Migrationsnummer der Story ist nicht "V21+":** hoechste vorhandene Migration ist `V24__assignment_log_role_associate.sql` (`backend/src/main/resources/db/migration/`), also ist die naechste freie **V25**. (V20 `V20__check_rating_reason.sql:1-6` fuehrt `check_rating.reason` + `ck_check_rating_state CHECK ((value IS NULL) <> (reason IS NULL))` ein; V21 Pruefmerkmal-Begruendung, V22 `check_unit_exclusion`, V23 Menge 0 -> Begruendung "Menge 0".)
- **Zeilenbegruendung existiert bereits samt Route:** `PUT .../units/{unit}/items/{item}/ratings/{quality}/reason` (`HttpServer.java:335`, `CheckController.putRatingReason` `CheckController.java:109`, `CheckEntryService.setRatingReason` `CheckEntryService.java:74`, `CheckEntryRepositoryPort.putRatingReason`, `JdbcCheckEntryRepository.java:72`). Die Zeile ist heute Wert XOR Begruendung; "nicht bewertet" = Zeile mit `value IS NULL` (`JdbcCheckEntryRepository.load` `:277-282`, `RatingStates.state` `:10`). Das ist genau der Zustand, der "aus Wert und Text allein nicht ableitbar" ist (Story, Annahmen): **ohne neue Spalte geht "bewertet, nur Kommentar, x noch leer" nicht.**
- **Domaene hat die Bausteine schon:** `CheckEntry(quantity, reason, ratings, notRated, unitReason)` (`domain/check/CheckEntry.java:7-22`), `CheckItemRules.setRatingReason` (`:55-68`, Wert verdraengt Begruendung `:43-44`, Begruendung verdraengt Wert `:64-65`), `requireItemRated`/`requireUnitIncluded` (409 `ITEM_NOT_RATED`/`UNIT_EXCLUDED`, `:78-84`), `setReason` loescht `ratings`+`notRated` (`:52`).
- **Alle Leser/Schreiber von `check_rating`** (Suche `check_rating` in `backend/src/main`): `JdbcCheckEntryRepository` (`load` :271, `deleteUnitRatings` :352, `persistRating` :388/:396, `persistRatingReason` :410/:419, `deleteAllRatings` :433, `deleteEmptyItem` :446), `JdbcCheckRepository.java:125` (Loeschen der Pruefung), `JdbcClientRepository.java:33/296` (Kaskade). Die beiden letzten loeschen nur; es gibt KEINEN weiteren lesenden Konsumenten (E5-Auswertung existiert noch nicht).
- **Zustaende sind schon konsistent gerechnet** (`CheckEntryService.get` :128-164): `rated` = RATED+REASONED, `missing` = MISSING, `notRatedRatings` = `reasonLevel RATING`. Eine Zeile mit Wert + Kommentar bleibt `RATED`, eine mit Kommentar ohne Wert bleibt `MISSING`: **die Zusammenfassungszahlen aendern sich NICHT** (AC10).
- **Frontend:** `CaptureRatingRow.tsx` (109 Zeilen, Props `reasonText/reasonError/onReasonChange/onReasonBlur/onModeChange`), `CheckCapturePage.tsx` ist inzwischen **1123 Zeilen** (nicht mehr 606 wie in design-us-4.30): `setRatingMode` :484-507, `saveRatingReason` :509-535, `sendDraft` :1015-1022, `applyLocalDrafts` :1024-1059. Lokaler Entwurf: `localDraft/LocalDraftStore.ts:1` (`DraftKind` enthaelt `'ratingReason'`), Aufzaehlungen der Arten in `useCheckAutosave.ts:135,150,260,326,332`; API `api/checks.ts:107-109` (`updateCheckRatingReason`).
- **Der Zustand "nicht bewertet" darf nie aus dem Kommentar abgeleitet werden** (AC10): deshalb eigene Spalte (Abschnitt 1).

## 1. Datenmodell und Migration

### 1.1 Entscheidung (Variante A): Spalte `reason` -> `comment` umbenennen, neue Spalte `not_rated boolean NOT NULL`

Migration **`V25__check_rating_comment.sql`** (naechste freie Nummer, geprueft: hoechste ist V24):

```sql
ALTER TABLE check_rating RENAME COLUMN reason TO comment;
ALTER TABLE check_rating ADD COLUMN not_rated boolean NOT NULL DEFAULT false;
-- Bestand: Zeile ohne Wert = "begruendet nicht bewertet" (Bedeutung unveraendert, AC15)
UPDATE check_rating SET not_rated = true WHERE value IS NULL;
ALTER TABLE check_rating ALTER COLUMN not_rated DROP DEFAULT;
ALTER TABLE check_rating DROP CONSTRAINT ck_check_rating_state;
ALTER TABLE check_rating ADD CONSTRAINT ck_check_rating_state CHECK (
       (NOT not_rated AND (value IS NOT NULL OR comment IS NOT NULL))
    OR (not_rated AND value IS NULL AND comment IS NOT NULL));
```

- `ck_check_rating_reason` (V20: Laenge 1..500 nach `btrim`, `reason IS NULL OR ...`) und `ck_check_rating_value` bleiben; PostgreSQL schreibt die Spaltenumbenennung in die Constraints fort (kein Neuanlegen noetig, im IT belegen). `comment` ist in PostgreSQL ein nicht reserviertes Schluesselwort und als Spaltenname unmaskiert zulaessig (vom Entwickler mit der Migration im IT zu bestaetigen; Rueckfall: `comment_text`).
- **Regeln der Datenhaltung (AC15):** zulaessig sind (Wert), (Wert + Kommentar), (nur Kommentar, bewertet), (nicht bewertet + Kommentar); unzulaessig (`23514`): nicht bewertet MIT Wert, nicht bewertet OHNE Kommentar, Zeile ganz leer (die "leere" Zeile ist der fehlende Datensatz).
- **`DROP DEFAULT` ist Absicht (fail-closed):** ein altes Schreibmuster ohne `not_rated` scheitert laut (NOT NULL), statt einen Kommentar-Datensatz mit falscher Bedeutung anzulegen (`INSERT ... reason` ohne Wert wuerde sonst still "bewertet, nur Kommentar" werden). Folge: SQL-Fixtures in Tests (`CheckEntryRepositoryIT.java:68,81,94,97` Altzustand vor V25 bleibt gueltig, weil dort vor der Migration; `:337`, `:736` `insertRawRating`, `:753` und `CheckRepositoryIT.java:140`) nennen nach V25 `comment, not_rated` explizit (siehe 7).
- **Datenmigration ohne Informationsverlust:** jede Bestandszeile mit Wert bleibt `not_rated=false` (Wert bleibt); jede Bestandszeile ohne Wert hat `reason NOT NULL` (V20-CHECK) und wird `not_rated=true` mit demselben Text (jetzt `comment`). Nichts wird geloescht, keine Zahl in `summary` aendert sich (T3 belegt es mit Altzustand im echten Store, Abschnitt 7).

| Variante | Fuer | Gegen | Entscheidung |
|---|---|---|---|
| **A: `comment` + `not_rated`** | ein Datensatz je Zeile, Zustand ausdruecklich, Regel als CHECK, nur eine Datei liest die Spalte (`JdbcCheckEntryRepository`) | Umbenennung beruehrt die SQL-Texte in genau einer Klasse + Test-SQL | **gewaehlt** |
| B: Spalte `reason` behalten, nur `not_rated` ergaenzen | kleinere Diff | Spalte heisst "reason", haelt aber auch Kommentare bewerteter Zeilen: dauerhaft irrefuehrend; Glossar (`strategy.md`) sagt `comment` | verworfen |
| C: zweite Tabelle `check_rating_comment` | `check_rating` unberuehrt | "nicht bewertet => Kommentar vorhanden" nicht deklarativ, Kaskaden-Liste (`JdbcClientRepository`, `JdbcCheckRepository`, Waechter `cascadeCoversEveryTableWithClientPath`) waechst | verworfen |

### 1.2 Domaenenmodell (minimale Aenderung)

`CheckEntry` bekommt EINE neue Map `comments` (Qualitaetsmerkmal -> Text) fuer **Kommentare an Zeilen, die nicht "nicht bewertet" sind**; `notRated` (Map Qualitaetsmerkmal -> Text) bleibt unveraendert die Begruendung nicht bewerteter Zeilen. Invariante (per T1 erzwungen, im Kompaktkonstruktor oder als Test): die Schluesselmengen von `notRated` und `ratings` sind disjunkt, ebenso `notRated` und `comments`; `ratings` und `comments` duerfen sich ueberschneiden (Wert + Kommentar). Die bestehenden Convenience-Konstruktoren (3-, 4-Argument) setzen `comments = Map.of()`, damit Fixtures stabil bleiben; `isEmpty()` beruecksichtigt `comments`. Ein eigener Zustand fuer `RatingStates` ist NICHT noetig: `state`/`reasonLevel` bleiben (`RATING` nur bei `notRated`), neu `RatingStates.comment(entry, q)` = `notRated.get(q)` sonst `comments.get(q)`.

Persistenz-Abbildung (`load`): `not_rated=true` -> `notRated[q]=comment`; sonst `value` -> `ratings[q]`, `comment` -> `comments[q]` (beides moeglich).

### 1.3 Schreibweg: eine Funktion fuer die ganze Zeile

Das heutige "nur-eine-Facette"-Muster (`persistRating` loescht nur `value IS NOT NULL`, `persistRatingReason` nur `value IS NULL`, `:388-:412`) entfaellt: es gibt Zeilen mit Wert UND Text, die Teilloeschung ist dann falsch. **Neu `persistLine(connection, ..., qualityId, version, entry)`:** liest aus dem unter `lockCheck` geladenen und durch die Regel veraenderten `CheckEntry` die drei Facetten der Zeile (`value`, `text`, `notRated`):
- alle leer -> `DELETE` der Zeile (ohne Zusatzbedingung);
- sonst `INSERT ... ON CONFLICT (check_id,unit_id,categorized_check_element_type_id,quality_element_type_id) DO UPDATE SET value=EXCLUDED.value, comment=EXCLUDED.comment, not_rated=EXCLUDED.not_rated` (Volluebernahme, nicht inkrementell).
Das ist korrekt, weil jeder Schreibweg als ERSTE Anweisung `lockCheck` (`FOR UPDATE`, `:170`/`:81`) nimmt und `load` erst danach liest; es gibt keinen "veralteten" Zustand mehr, gegen den eine Teilbedingung schuetzen muesste. Aufrufer: `mutate` (ersetzt die zwei `persistRating`/`persistRatingReason`-Bloecke `:181-187` durch einen Vergleich der Zeilenfacetten `current` gegen `changed` und einen `persistLine`-Aufruf), `putRatings` (Schleife `:97-100`). `deleteEmptyItem` (`NOT EXISTS check_rating`, `:446`) bleibt richtig: eine Kommentarzeile haelt den `check_item`-Datensatz (FK aus V19), Menge `NULL` ist erlaubt (V23).

## 2. Fachregeln (`CheckItemRules`, rein, vom Fake und JDBC gemeinsam benutzt)

Neue Funktion `setRatingNote(CheckEntry current, long qualityId, boolean notRated, String comment)`; ersetzt `setRatingReason` (`:55-68`, Aufrufer nur Service/Repo/Fake/Tests):

1. `text = normalizeComment(comment)`: trim; `null` oder leer -> `null`; Laenge > 500 -> 422 `VALIDATION_FAILED`, Feld `comment`, Code **`REASON_TOO_LONG`** (bestehender Code, Frontend 1:1). Leerer/blanker Text ist bei `notRated=false` KEIN Fehler (AC5).
2. `notRated == true && text == null` -> 422 Feld `comment`, Code **`REASON_REQUIRED`** (bestehender Code). So bildet sich "nicht bewertet ohne Kommentar = 422" ab, ohne neuen Code. Die Pflicht-Abbildung geschieht im Dienst VOR dem Zugriff (Syntax) und nochmal in der Regel (Fake/JDBC teilen sie).
3. Zustandsuebergaenge (Text bleibt erhalten, A2/AC8/AC9):
   - `notRated=true`: `ratings.remove(q)`, `comments.remove(q)`, `notRated.put(q, text)` (Wert wird entfernt, Text wird Begruendung);
   - `notRated=false`: `notRated.remove(q)`; `text == null` -> `comments.remove(q)`, sonst `comments.put(q, text)`; `ratings` unveraendert.
4. `setRating` aendert sich minimal: bei `value != null` wird ein vorhandenes `notRated[q]` **nicht verworfen, sondern als Kommentar behalten** (`comments.put(q, notRatedText)`); `value == null` loescht nur den Wert (Kommentar bleibt, AC3: "Kommentar unabhaengig von x").
5. `setQuantity` und die Mengenregeln (`QUANTITY_BELOW_VALUES`, `QUANTITY_REQUIRED`, `VALUE_ABOVE_QUANTITY`) zaehlen nur `ratings`, nie `comments`/`notRated` (unveraendert).
6. **Hoehere Ebenen (AC11):** `setReason` (Pruefmerkmal) liefert `new CheckEntry(null, normalized, Map.of(), Map.of(), Map.of() /*comments*/, unitReason)` (`:52` bekommt die neue leere Map); `UnitExclusionRules.setReason` + `deleteUnitRatings`/`deleteUnitItems` (`:351-369`) loeschen Zeilen komplett, also samt Kommentar (kein Code noetig, nur Test). Schreiben in gesperrte Zeilen: 409 `ITEM_NOT_RATED`/`UNIT_EXCLUDED` ueber `requireItemRated`/`requireUnitIncluded` (auch fuer Kommentare, AC11).
7. **Pruefreihenfolge** (unveraendert nach design-us-4.30 §2.6): Recht/Mandant -> Pruefung gefunden (404 `CHECK_NOT_FOUND`) -> Eingabe syntaktisch (422 `REASON_TOO_LONG`/`REASON_REQUIRED`, ein fehlendes oder nicht-boolesches `notRated` 422 Feld `notRated`, Code `NOT_RATED_REQUIRED`, nur Fail-closed-Netz, das Frontend sendet es immer) -> Pfad (404 `CHECK_ITEM_NOT_FOUND`) -> unter der Sperre: 409 `CHECK_COMPLETED` -> `UNIT_EXCLUDED` -> `ITEM_NOT_RATED`. Hinweis: die Story-Annahme "dann 409, dann 422" ist hier KEIN Widerspruch, sondern entspricht dem bestehenden Ablauf (422 Syntax vor Sperre, zustandsabhaengige 422 danach; hier gibt es keine zustandsabhaengige 422 mehr).

## 3. Routen und Vertrag (eine Route)

**Entscheidung: EINE neue Route mit Zustand und Text, die alte bleibt als Alias.** Begruendung: zwei Routen (Zustand, Text) liessen bei Wiederholung/zwei Fenstern Kombinationen entstehen, die nie gewollt waren (z. B. Kommentar-Entwurf trifft eine inzwischen nicht bewertete Zeile -> 422 `REASON_REQUIRED` fuer einen Entwurf, der nie gelingt). Mit einer Route ist jeder Schreibvorgang der VOLLSTAENDIGE Zustand der Zeilennotiz ("setze auf Wert", idempotent, letzter Stand gewinnt je Zeile, AC14); "Zustand vor Text" (Story) ist damit gegenstandslos.

| Methode, Pfad (unter `/api/clients/{client}/checks/{check}`) | Request | Response 200 | Rolle |
|---|---|---|---|
| **neu** `PUT /units/{unit}/items/{item}/ratings/{quality}/comment` | `{"notRated": boolean, "comment": string\|null}` | `{"item": ItemView}` (wie die anderen Zeilen-Schreiber) | `SESSION_REQUIRED` |
| `PUT /units/{unit}/items/{item}/ratings/{quality}/reason` (**bestehend, Alias, deprecated**) | `{"reason": string\|null}` unveraendert | `{"item": ItemView}` | `SESSION_REQUIRED` |

- Alias-Abbildung im Controller auf dieselbe Dienstmethode `setRatingNote`: `reason != null` -> `(notRated=true, comment=reason)`; `reason == null` -> `(notRated=false, comment=null)` (= bisheriges Verhalten "Begruendung entfaellt"; der Text wird NICHT erhalten, weil der Altaufrufer ihn bewusst verwirft). Zweck: veraltete Browser-Fenster, lokal gesicherte Altentwuerfe (AC14) und die Rauchtest-Schritte `waitForWrite(..., '/reason')` (`e4-zeilenbewertung.mjs:95-116`) laufen weiter. **Entfernen des Alias = Backlog** (eigene Story, nach einem Release).
- **Rechte:** unveraendert `CheckController.putRatingNote` -> `entries.authorizeWrite` (`access(client, check, writing=true)`, `ClientContextResolver.forInspector`, Pruefer nur eigene, Manager alle, Administrator 403, fremder Pruefer 404). Kein neues Recht, keine neue Rechtepruefung, kein Rollen-Konsument hinzugekommen (keine neue Rollenstufe).
- **Fehlercodes (Frontend exakt gleich):** 422 `VALIDATION_FAILED` Feld `comment` mit `REASON_REQUIRED`/`REASON_TOO_LONG`; 409 `CHECK_COMPLETED`, `ITEM_NOT_RATED`, `UNIT_EXCLUDED`; 404 `CHECK_NOT_FOUND`/`CHECK_ITEM_NOT_FOUND`. (Alias: Feld bleibt `reason`.)
- **Idempotenz:** `(notRated, comment)` zweimal gesendet -> gleicher Zustand, 200, auch `(false, null)` ohne vorhandenen Kommentar (kein Datensatz, kein Fehler). Es entsteht hoechstens eine Zeile je Qualitaetsmerkmal (PK + `ON CONFLICT`).
- Nur Strukturfelder, nie Ids in der Antwort.

## 4. Wirkung auf Zusammenfassung, `missingRatings`, `notRatedRatings`, Fortschritt

Keine Aenderung der Zahlenformeln (`CheckEntryService.get` :128-164): `rated`/`missing`/`missingRatings`/`recorded`/`notRatedRatings`/`reasonedItems`/`excludedUnits` zaehlen nach `state`/`reasonLevel`/`value` und nicht nach Kommentar. Invarianten (T1, `summaryCountsIgnoreCommentsForState`): `rated + missing = total`; Zeile mit Wert + Kommentar -> `RATED`; Kommentar ohne Wert (bewertet) -> `MISSING` und steht in `missingRatings`; `notRatedRatings` zaehlt nur `reasonLevel RATING` (also `not_rated`). Frontend `summarize`-Logik in `CheckCapturePage.tsx:967-968,983-984`/`CheckOverviewPlaceholder.tsx:333-334` bleibt unveraendert. **Kein neues Summary-Feld** (die Liste "Kommentare (n)" wird aus der Struktur abgeleitet, Story-Annahme bestaetigt).

## 5. Struktur-/Detailantwort

`ratings[]` bekommt ein neues Feld **`comment`** (`string|null`): der eigene Zeilentext, egal ob Kommentar (`not_rated=false`) oder Begruendung (`not_rated=true`); fuer Zeilen unter hoeherer Ebene (`reasonLevel ITEM/UNIT`) `null`. `reason` und `reasonLevel` behalten ihre Bedeutung (wirksame Begruendung der Ebene; `RATING` = nicht bewertet), damit alle Altleser (Uebersicht `CheckOverviewPlaceholder.tsx:274-275`, Rauchtests `rating.reason===null`) unveraendert bleiben. Aenderungen: `CheckEntryService.RatingView` (`:268`) + `CheckController.java:74-76,153-155` (`ratingView.put("comment", ...)`) + `RatingStates.comment`. Das Frontend setzt den Text beim Laden aus `comment` (nicht mehr aus `reason`), Typ `CheckStructureRating.comment?: string | null` (`api/checks.ts:36-37`; optional, damit Altfixtures kompilieren).

## 6. Frontend

### 6.1 Zeile (`CaptureRatingRow.tsx`) - EIN Textfeld, zwei Darstellungen

- Das bestehende Textfeld (`id ${id}-reason`, bleibt fuer Rauchtests stabil, `CaptureRatingRow.tsx:100-107`) wird zum gemeinsamen Notizfeld: im Zustand *nicht bewertet* wie heute (sichtbar, Label "Begruendung", Pflicht); im Zustand *bewertet* nur im **Aufklappbereich** (Label "Kommentar (optional)", `maxLength 500`, Hinweis vor dem Feld).
- Schalter: `<button type="button" aria-expanded aria-controls="${id}-reason-panel">` mit zugaenglichem Namen "Kommentar zu {quality}" (+ Status "eingetragen" per sichtbarem Text bei nicht leerem Text, AC4). Eingeklappt, ausser `commentText.trim() !== ''` oder `rating.comment` vorhanden (Initialzustand), oder nicht bewertet. Zustand `commentOpen[quality]` in der Seite (Ref, wie `ratingReasonRefs`); Toggle verschiebt den Fokus nicht ausser beim Aufklappen (Fokus ins Feld, AC2), Einklappen laesst den Fokus am Schalter, Text bleibt. Der Bereich steht in der Zeilenstruktur UNTER `.check-capture__rating-controls` (Position oben/Feld x unveraendert, AC1/AC2).
- Neue Props: `commentOpen`, `onCommentToggle()`; vorhandene `reasonText/reasonError/onReasonChange/onReasonBlur/reasonRef` werden fuer beide Zustaende benutzt (kein zweites Feld, keine zweite Fehlerzeile). Das Label des Felds haengt an `evaluated` (`text('checks.capture.ratingReasonHeading')` vs. `commentHeading`). `onModeChange` bleibt.
- **Seite (`CheckCapturePage.tsx`):** `ratingReasonTexts` bleibt der Zeilentext (umbenennen NICHT, spart Diff); `setRatingMode` (:484-507) aendern: Wechsel zu *nicht bewertet* mit vorhandenem Text sendet sofort `{notRated:true, comment:text}` (Text bleibt, AC8); ohne Text nur lokal (wie heute). Wechsel zu *bewertet* sendet `{notRated:false, comment:text||null}` und behaelt den Text im Feld (heute :501/:505 leeren ihn - das wird entfernt, AC9); Bereich danach aufgeklappt. `saveRatingReason` (:509-535) wird `saveRatingNote(quality, notRated, comment)` mit den zwei Validierungen (Pflicht nur bei `notRated`; Laenge `REASON_TOO_LONG`, Fokus ins Feld, Text bleibt, AC6). Blur im Zustand *bewertet* sendet `{notRated:false, comment}`; leer = `null` ohne Fehler (AC5).
- Tabulatorfolge/Fokus: Fokus bleibt bei Fehlern im Feld (`S-FOKUS-FEHLER`); das Aufklappen verschiebt nichts oberhalb.

### 6.2 Lokaler Entwurf (US-4.20)

- Neue Art **`ratingNote`**, `value: { notRated: boolean; comment: string | null }` (`LocalDraft.value`-Union in `LocalDraftStore.ts:12` erweitern). IndexedDB-Schema unveraendert (Daten, kein Schema).
- **Altbestand `ratingReason` bleibt lesbar und sendbar** (AC14): `sendDraft` (:1019) mappt `ratingReason` auf `updateCheckRatingNote(client, check, unit, item, quality, { notRated: v !== null, comment: v })` - identisch zum Alias (Wert `null` = Begruendung weg, kein Datenverlust, gleiche Bedeutung). Neue Eintraege schreibt die Seite nur noch als `ratingNote`. `applyLocalDrafts` (:1045-1053) behandelt `ratingNote` nach `enteredAt` zusammen mit `rating`: `notRated=true` -> Wert weg, `reason=comment`, `reasonLevel 'RATING'`, `state 'REASONED'`; `notRated=false` -> `comment` gesetzt, `state` unveraendert (RATED/MISSING; hat die Zeile den Wert noch, bleibt `RATED`).
- Alle Stellen, die Arten aufzaehlen (`useCheckAutosave.ts:135,150,260,326,332`; `CheckCapturePage.tsx` :489,:513,:1045,:1070), bekommen `ratingNote` neben `ratingReason`; vorher EINE Hilfsfunktion `isRatingNoteKind(kind)` (beide Arten) einfuehren, damit keine Stelle vergessen wird (Beleg: Suche `'ratingReason'` findet nur noch die Hilfsfunktion und den `sendDraft`-Alt-Zweig).
- **Reihenfolge beim Senden:** `enteredAt` (kausal) wie bisher; Mengen-Entwurf vor Werten (design-us-4.30 §5.3) unveraendert. Eine `ratingNote` auf einer Zeile, deren Pruefmerkmal inzwischen begruendet ist, scheitert mit 409 `ITEM_NOT_RATED`/`UNIT_EXCLUDED` und wird nach der bestehenden Regel (Entwuerfe des Bereichs verwerfen, Zahl melden) behandelt - keine neue Sonderbehandlung.
- `CHECK_COMPLETED` verwirft die Notiz wie jeden Entwurf (AC13, bestehender Zweig).

### 6.3 Zusammenfassung "Kommentare (n)" und Lesesicht

- `CheckSummaryPage.tsx`: Abschnitt (nur wenn n > 0) aus `structure.units[].items[].ratings[]`, Filter `comment` nicht leer UND `reasonLevel !== 'RATING'` (bei *nicht bewertet* steht der Text bereits als Begruendung in der Zeile/Uebersicht - Story AC12 nennt "Kommentare" nur fuer die Kommentare bewerteter Zeilen; nicht bewertete Zeilen bleiben bei `notRatedRatings`). Eintrag: Pruefobjekt, Pruefmerkmal, Qualitaetsmerkmal, Text (reiner Text, nie `dangerouslySetInnerHTML`). Reihenfolge der Struktur, kein Sortieren.
- Lesesicht (`CaptureRatingRow` mit `readOnly`, `viewOnly`): nur wenn `comment` vorhanden und `state !== 'REASONED'`: schreibgeschuetzter Absatz "Kommentar: {{comment}}" (kein Aufklappbereich, kein Schalter); *nicht bewertet* bleibt "Nicht bewertet: ..." (`readOnlyReasoned`, `de.json:406`).

### 6.4 i18n-Schluessel (Vorschlag, `de.json` und `en.json`, Namensraum `checks.capture.`)

`commentToggle` ("Kommentar zu {{quality}}"), `commentToggleFilled` ("Kommentar zu {{quality}}, Kommentar eingetragen"), `commentHeading` ("Kommentar (optional)"), `commentHint` ("Hoechstens 500 Zeichen."), `commentReadOnly` ("Kommentar: {{comment}}"), `commentsHeading` ("Kommentare ({{count}})", Summary), `commentEntry` ("{{unit}} / {{item}} / {{quality}}: {{comment}}"). Wiederverwendet: `reasonRequired`, `reasonTooLong`, `ratingReasonHeading`, `readOnlyReasoned`. Keine Fehlercode-Schluessel mit neuem Namen (Codes `REASON_REQUIRED`/`REASON_TOO_LONG` 1:1). Sprachtext "Hoechstens 500 Zeichen." mit korrekter Umlautschreibung in den Sprachdateien (nicht in diesem Dokument). Wegfallende Schluessel: keine (ungenutzte Schluessel prueft `S-I18N`).

### 6.5 Sandbox

Neue Szenarien in `frontend/src/sandbox/registry.tsx` (Gruppe `checkCaptureScenarios`, `:164`): `comment-collapsed`, `comment-open-with-text`, `comment-on-not-rated` (Text bleibt nach Moduswechsel), `comment-too-long`; `fakeCheckBackend.ts` bekommt `updateCheckRatingNote` mit der Form der Slice-Tests (Response `item.ratings[].comment`); jedes Szenario einer Gruppe in `registryTestUtils.tsx` zuordnen (Abdeckungswaechter `registry.test.tsx`), axe in `registry-capture.test.tsx`.

## 7. Teststrategie je Paket

| Ebene | Test | Was |
|---|---|---|
| T1 | `CheckItemRulesTest` (+: `commentIsIndependentOfValueAndTrimmed`, `refusesCommentAbove500`, `notRatedWithoutCommentIsRefused`, `notRatedKeepsTextAsCommentOnSwitchBack`, `valueOverNotRatedKeepsTextAsComment`, `itemReasonRemovesRowCommentsAndRatings`) | Fachregeln Abschnitt 2 |
| T1 | `RatingStatesTest.commentWithoutValueIsMissingNotReasoned` | AC10 |
| T1 | `CheckEntryServiceTest` (+: `commentChecksPermissionAndOwnershipBeforeLookup` Rekorder-Fake "Recht vor Suche", `summaryCountsIgnoreCommentsForState`, `refusesCommentOnCompletedCheck`, `itemAndUnitReasonRemoveRowCommentsAndRefuseWrites`) | Dienst |
| T1 | `FakeCheckEntryRepository` (`putRatingNote`), `CheckEntry`-Invarianten-Test | Fake spiegelt die Regeln |
| T2 (Tag `server`) | `CheckEntryHttpSliceTest` (+: `commentRouteRequiresMembershipOwnershipAndCsrf`, `commentErrorCodesUseRealFieldErrorForm` (`REASON_REQUIRED`/`REASON_TOO_LONG`, Feld `comment`), `replayOfCommentWritesChangesNothing`, `commentOnLockedRowReturnsConflict`, `completedCheckReturns409OnCommentRoute`, `unknownCheckReturns404OnCommentRoute`, `legacyReasonRouteStillWorks`; Antwortform mit `comment`), `RouteInventoryTest` (Zeile `.../ratings/{quality}/comment` + Alias `/reason` `RouteInventoryTest.java:33`) und zentrale Rollentabelle (Administrator 403, fremder Pruefer 404) | Vertrag |
| T3 | **`CheckEntryRepositoryIT`** (bestehende Klasse, NEUE Methode `v25MigratesRatingRowsToExplicitNotRatedStateAndEnforcesRule`, danach 6 Methoden, davon EINE neu; "hoechstens drei Methoden" gilt je Story fuer die NEUEN) | Risiko: Migration mit Altzustand + CHECK der Datenhaltung + `ON CONFLICT`-Volluebernahme im echten Store. Pruefffrage "Wuerde ein Fake dasselbe belegen?" - nein. |
| T1 (Frontend) | `CaptureRatingRow.test` (eingeklappt/aufklappen/aria-expanded/Fokus/Lesesicht), `CheckCapturePage.test` (Wechsel erhaelt Text, 503 beh. Text, `REASON_TOO_LONG` am Feld, Fehlerform real), `localDraft.test` (Altentwurf `ratingReason` wird als `{notRated:...}` gesendet; `CHECK_COMPLETED` verwirft Notiz; Sitzungsablauf), `CheckSummaryPage.test` (Abschnitt nur n>0), `i18n.test`, `registry-capture.test` (axe) | |
| T4 | Rauchtest (Abschnitt 8) | |

**T3-Detail (`CheckEntryRepositoryIT`):** Die Klasse migriert schon schrittweise (`@BeforeAll` `target("20")` `:51`, erster Test `Order(1)` `:60` `target("21")` `:77` und anschliessend `migrate()` auf den Hoechststand `:111`). Anpassung: `:111` auf `.target("24")` begrenzen und das Voll-`migrate()` an den Anfang der neuen Methode (`@Order(2)`) legen; die bestehenden Altzeilen aus Methode 1 (`:68-108`: Zeile mit Wert, Zeile mit `reason` ohne Wert `'Zeilengrund'`) dienen als V24-Altzustand im ECHTEN Store - kein zusaetzliches Fixture. Die neue Methode prueft: (a) Wertzeile -> `not_rated=false`, `comment IS NULL`; Zeile `'Zeilengrund'` -> `not_rated=true`, `comment='Zeilengrund'`; (b) direkte SQL-`INSERT`s: `not_rated=true` mit Wert -> `23514`, `not_rated=true` ohne Kommentar -> `23514`, Zeile ohne Wert/ohne Kommentar -> `23514`, Wert + Kommentar -> ok, nur Kommentar bewertet -> ok (`assertConstraintViolation` `:730`); (c) Echt-Pfad: `entries.putRatingNote(...)` (Wert+Kommentar, dann Zustandswechsel) und `load` zeigt `ratings` UND `comments`. Die folgenden Methoden (`Order` 3 ff., aktuell ohne eindeutige Ordnung - dem Entwickler: ihnen explizit `@Order(3..)` geben) laufen auf dem V25-Stand; deren SQL-Helfer (`insertRawRating :734`, `:753`, `:337`, `CheckRepositoryIT:140`) auf `comment, not_rated` umstellen (Pflicht, sonst NOT NULL-Fehler). `FlywayMigrationsIT:51,59,65` (Versionsliste `V1..V24` -> `..V25`) und `MigrationRulesTest:48-53` (exakte Dateiliste) werden angepasst (T1-Text/Listenpruefungen, keine neue IT-Methode).
**Javadoc der neuen IT-Methode:** "Risiko: Migration V25 mit Bestandszeilen im echten Store und CHECK-Regel der Datenhaltung."
**Tag `startup`:** nicht noetig (kein `bootstrap/`, keine DI-Konfiguration, keine neue verwaltete Klasse, kein `pom.xml`; die Routenzeile in `HttpServer.java` allein ist laut AGENTS.md kein Grund; Migrationen allein auch nicht). **Tag `server`:** beruehrt (`CheckEntryHttpSliceTest`, `RouteInventoryTest`): gezielt ein Lauf bei Beruehrung (`B2`), ein Lauf final mit der Unit-Suite.
**Volllauf Docker (alle ITs):** nein; nur `CheckEntryRepositoryIT` und `FlywayMigrationsIT` (nachgewiesene Migrations-/Persistenzaenderung), laut Z1-Lehre selbst vom Orchestrator gefahren (Altzustand im JEWEILIGEN Store, nicht InMemory).

## 8. Rauchtest

### 8.1 Betroffene bestehende Abschnitte (Textsuche in `scripts/smoke`, Stand HEAD)

| Abschnitt (Datei) | Betroffen? | Grund |
|---|---|---|
| `US-4.30a ...zurueck auf bewertet setzen` (`e4-zeilenbewertung.mjs:95-116`) | **JA, anpassen** | AC9 aendert das Verhalten: nach dem Wechsel zu *bewertet* bleibt der Text als Kommentar; die Schritte erwarten `rating.reason===null && value===null` (bleibt wahr: `reason` meint nur nicht bewertet) UND dass kein Begruendungsfeld mehr sichtbar sei (`:112` Zeile mit `!document...`) - das Feld ist jetzt der aufgeklappte Kommentar. Die Wartebedingung `waitForWrite(..., '/reason')` bleibt gueltig, solange die Frontend-Schreibroute nicht mehr `/reason` ist: **der Alias macht das nicht mehr belastbar**; Pfad im Skript auf `/comment` umstellen. |
| `US-4.30a Zeile begruendet nicht bewertet speichern ...` (:43), `Leere Zeilenbegruendung ...` (:62), `Alles ok ...` (:82), `Zeilenbedienung bei 320 px` (:117), `Fokus bleibt auf dem Umschalter` (:132) | pruefen, voraussichtlich Pfadkonstante `/reason` -> `/comment` | Schreibroute des Frontends |
| `UX1 E8 ...leere Zeilenbegruendung ...` (:153, :174, `e4-zeilenbewertung.mjs`) | pruefen | Uebersicht fragt bei leerer Zeilenbegruendung nach (Pfad *nicht bewertet*, unveraendert) |
| `US-4.17 Begruendungshinweis ...` (`e4-abschluss.mjs:155`), `US-4.17 Abgeschlossen: nur lesbar ...` (:68, Zeile :79 zaehlt `.check-capture__rating--reasoned`, Label endet ` (nicht bewertet)`, `hints===0`, `counters===0`) | pruefen | Lesesicht: neuer Kommentarabsatz erscheint nur bei Zeilen mit Kommentar und Zustand *bewertet*; Dataset-Zeilen haben keinen -> voraussichtlich unveraendert gruen; Zaehler `counters===0` darf nicht durch den Kommentarabsatz kippen |
| `US-4.18 ...` (`e4-abschluss.mjs:323` Treffer) | pruefen | Wiederoeffnen-Zeilen mit `reason` |
| `US-4.31 ...` (`e4-erfassung-layout.mjs`: :28 Name oberhalb Feld bei 320 px, :37 200 % Zoom, :111 Desktop Feld+Knoepfe in einer Zeile, :142, :198 `Rest erfuellt ... ohne begruendet nicht bewertete Zeile`, :274 Alles ok 2x) | **JA, pruefen** | Layoutmessungen (Position/Groesse Feld x, "Alles ok", Umschalter; Zaehlung `.check-capture__rating label` = 3 laut `design-us-4.30` §6): die neue Schaltflaeche "Kommentar" in der Zeile darf Position/Hoehe-Annahmen nicht kippen; `label` im Ruhezustand NICHT neu (Kommentarfeld nur aufgeklappt, Label nur dann) |
| `US-4.20 ...` (`e4-abschluss.mjs:521-754`) | pruefen | Offline-/Entwurfsschritte, Wiederholung; Hauptpfad unveraendert |
| `US-4.15 ...` (`e4-pruefung.mjs:305-326`) | NEIN | betrifft die Pruefmerkmal-Begruendung (`#capture-reason`, `#capture-item-not-rated`); eine andere Id als das Zeilenfeld `capture-rating-<i>-reason`; kurz per Textsuche bestaetigen |
| `US-4.30b ...` (`e4-pruefmerkmal-nicht-bewertet.mjs`), `US-4.30c ...` (`e4-pruefobjekt-nicht-bewertet.mjs`) | pruefen | hoehere Ebenen: Zeilenkommentar wird mitgeloescht (AC11) - im Datenabzug stehen keine Zeilenkommentare, also nur Regressionsschutz |
| Dataset `abschluss.mjs:35,37` (Zeilen `reason`), `erfassung.mjs` (`begruendung` u.a.) | NEIN | reine Begruendungen, Bedeutung unveraendert (V25-Migration traegt sie; die Datenbasis wird per API erzeugt, nicht per SQL) |

### 8.2 Neuer Abschnitt `US-F1.1` und Datenbasis

- Praefix `US-F1.1 ` in `lib/config.mjs` `DATA_SECTIONS` (Konto `ben`, Gruppe `checks-ben`), eigene Pruefung in `dataset/erfassung.mjs` (neue Konstante in `dataset/schema.mjs`, KEIN Literal), **Datenbasis-Erweiterung: ja, eine neue leere Pruefung** (der Abschnitt legt keine Daten an), danach Abzug neu (`scripts\smoke\seed.ps1`), `verify-dataset.mjs` (`expectedChecks` +1), `check-prefixes.mjs` (0 Verstoesse). Die Kommentare selbst entstehen im Schritt per UI (Happy Path), nicht im Seed.
- Schritte (je Reise eigene Zeile, Gesamtzaehlungen nie): (1) `US-F1.1 Kommentar aufklappen und speichern` (echter Klick, `aria-expanded`, Fokus im Feld, Blur speichert, Server zeigt `comment`, `state` bleibt MISSING/RATED), (2) `... nach Neuladen wiedersehen` (ausgeklappt, Text da), (3) `... Fehlerpfad: Kommentar zu lang` (501 Zeichen -> Feldfehler, Fokus im Feld), (4) `... Wechsel erhaelt Text` (bewertet -> nicht bewertet -> bewertet), (5) `... Zusammenfassung zeigt Kommentar` (Abschnitt "Kommentare (n)"), (6) `... 320 px`. Gegenprobe nur bei neuem Interaktionsmuster: Aufklappbereich ist ein neues Muster -> `counterproof-old-state.ps1` (Frontend zurueck, Teillauf muss rot werden).
- Volllauf (Orchestrator, einmal je Welle): `smoke-scope.ps1` entscheidet; wegen Migration und Datenbasis: `full`.

## 9. Arbeitspakete

Reihenfolge: **B1 -> B2 -> (Review) -> F -> S**; Backend nacheinander (nie zwei Maven-Laeufe im selben `target`). F erst nach Slice-Test-Vertrag (B2). Frontend-Dateien kollidieren mit US-4.33-Rest nicht mehr (laut `git status` keine offenen Arbeiten in `frontend/`); F1.2/F1.3 NICHT parallel (gleiche Dateien, siehe Story).

### F1.1-B1 Persistenz und Fachregeln (ca. 30 min)
Dateien: `db/migration/V25__check_rating_comment.sql`; `domain/check/CheckEntry.java` (+`comments`, Invarianten, Konstruktoren); `domain/check/CheckItemRules.java` (`setRatingNote`, `normalizeComment`, `setRating`/`setReason` anpassen, `setRatingReason` entfernen); `domain/check/RatingStates.java` (+`comment`); `CheckEntryRepositoryPort.java` (`putRatingNote`, ersetzt `putRatingReason`); `adapters/outbound/persistence/JdbcCheckEntryRepository.java` (`load` :271-285, `persistLine` ersetzt `persistRating`/`persistRatingReason`, `mutate` :181-187, `putRatings` :97-100); Tests: `FakeCheckEntryRepository`, `CheckItemRulesTest`, `RatingStatesTest`, `MigrationRulesTest`, `FlywayMigrationsIT`-Versionsliste, `CheckEntryRepositoryIT` (Abschnitt 7), SQL-Helfer in `CheckEntryRepositoryIT`/`CheckRepositoryIT`. Abhaengigkeit: keine. Gezielter Lauf: `mvn test "-DexcludedGroups=integration,server" -Dtest=CheckItemRulesTest+RatingStatesTest+MigrationRulesTest`; danach die neue IT-Methode und `FlywayMigrationsIT` (nur nachgewiesene Persistenzaenderung, Docker, `run-detached.ps1`). Kein Review davor.

### F1.1-B2 Dienst und HTTP (ca. 25 min)
Dateien: `application/CheckEntryService.java` (`setRatingNote` ersetzt `setRatingReason` :74-81; `RatingView` + `comment` :268; Alias-Abbildung), `adapters/inbound/http/check/CheckController.java` (`putRatingNote`, Alias `putRatingReason` :109, `ratingView.put("comment", ...)` :74-76/:153-155, Request-Record `NoteRequest(Boolean notRated, String comment)` neben `ReasonRequest :201`), `adapters/inbound/http/HttpServer.java` (Route neben :335, `RouteRole.SESSION_REQUIRED`), `domain/shared/ErrorCodes.java` (`NOT_RATED_REQUIRED`), Tests: `CheckEntryServiceTest`, `CheckEntryHttpSliceTest`, `RouteInventoryTest`, zentrale Rollentabelle. Abhaengigkeit: B1. Ein gezielter Server-Lauf, ein finaler mit Suite. **Review: ja** (Begruendung unten), nur Backend-Diff B1+B2, eine Runde.

### F1.1-F Frontend und Sandbox (ca. 40 min; bei doppelter Ueberschreitung teilen: F-a1 `api/checks.ts` + `LocalDraftStore` + Hilfsfunktion + `applyLocalDrafts`, F-a2 Zeile/Seite/Zusammenfassung)
Dateien: `api/checks.ts` (`updateCheckRatingNote`, Typ `comment`), `features/checks/CaptureRatingRow.tsx`, `features/checks/CheckCapturePage.tsx` (:484-535, :1015-1022, :1024-1059), `features/checks/localDraft/LocalDraftStore.ts`, `useCheckAutosave.ts`, `features/checks/CheckSummaryPage.tsx`, `i18n/locales/de.json` + `en.json`, `sandbox/registry.tsx` + `fakeCheckBackend.ts` + `registryTestUtils.tsx` + `registry-capture.test.tsx`, Tests (Abschnitt 7). Abhaengigkeit: B2 (Slice-Vertrag steht). Gezielt `npm test -- <Datei>`, `npm run typecheck`; Gesamtlauf `verify-story.ps1` durch den Orchestrator. Kein Review.

### F1.1-S Rauchtest-Abschnitt (ca. 30 min + Seed ca. 160 s)
Dateien: `scripts/smoke/lib/config.mjs` (`DATA_SECTIONS`), neuer `sections/e4-kommentar.mjs` (oder Anhaengen an `e4-zeilenbewertung.mjs`, Entscheidung beim Einsortieren), `dataset/erfassung.mjs` + `dataset/schema.mjs`, Anpassung der Altschritte (8.1: `e4-zeilenbewertung.mjs` Pfad `/reason`->`/comment`, Schritt `:95-116`; `e4-erfassung-layout.mjs`-Messungen pruefen), Abzug neu. Abhaengigkeit: F. Teillauf `--only "US-F1.1 " --login ben` und `--only "US-4.30a "`, `--only "US-4.31 "`; Volllauf einmal durch den Orchestrator.

### Gegenproben-Kandidaten (Schutz; hoechstens zwei je Story vom Orchestrator; Spezifikation fuer den Wrapper, Suchtext vor Ausfuehrung auf genau 1 Treffer pruefen)

| Nr | Schutz | Datei | Suchtext (Stand HEAD, Zeile) | Ersatz | Test | erwartete rote Assertion |
|---|---|---|---|---|---|---|
| G1 | Datenhaltung verbietet *nicht bewertet* mit Wert (AC15) | Kopie von `V25__check_rating_comment.sql` (in `target/classes/db/migration` nach Build; Original per Hash wiederherstellen) | `OR (not_rated AND value IS NULL AND comment IS NOT NULL)` | `OR (not_rated AND comment IS NOT NULL)` | `CheckEntryRepositoryIT.v25MigratesRatingRowsToExplicitNotRatedStateAndEnforcesRule` | `assertConstraintViolation`: "nicht bewertet mit Wert muss 23514 liefern" (der Test geht per direktem SQL an der Regel vorbei, damit die Fachregel den Schutz nicht maskiert) |
| G2 | Hoehere Ebene loescht Zeilenkommentare (AC11) | `domain/check/CheckItemRules.java` | im Rumpf von `setReason` der Rueckgabeaufruf `new CheckEntry(null, normalized, Map.of(), Map.of(), Map.of(),` (aktuell `:52`, nach B1 mit der dritten neuen Map; genau 1 Treffer) | dritte neue `Map.of()` -> `current.comments()` | `CheckItemRulesTest.itemReasonRemovesRowCommentsAndRatings` | "Kommentare muessen nach Begruendung am Pruefmerkmal leer sein" |
| G3 | Pflicht der Begruendung bei *nicht bewertet* (AC7/AC15) | `domain/check/CheckItemRules.java` | die neue Zeile `if (notRated && text == null)` in `setRatingNote` (1 Treffer) | `if (false && text == null)` | `CheckItemRulesTest.notRatedWithoutCommentIsRefused` | Erwartung `ValidationException` mit `REASON_REQUIRED` bleibt aus ("expected: ValidationException") |
| G4 | Text bleibt beim Wechsel erhalten (AC8/AC9) | `domain/check/CheckItemRules.java` | die Zeile `comments.put(q...)`-Zweig bei `notRated=false` in `setRatingNote` (1 Treffer) | `comments.remove(...)` | `CheckItemRulesTest.notRatedKeepsTextAsCommentOnSwitchBack` | "Text muss als Kommentar erhalten bleiben" |
Empfehlung: G1 und G2 (Schutz in verschiedenen Schichten: Datenhaltung / Kaskadenregel); G3/G4 sind Fachregeln, durch T1 ohnehin rot-pruefbar. Wiederherstellen: Hash + `LastWriteTime`, danach derselbe Test mit woertlicher Ergebniszeile.

## 10. "Story-Aenderung noetig" und Review-Bedarf

1. **Fehlende Fakten in der Story (Korrektur, keine Abweichung vom Ziel):** Die Zeilenbegruendungs-Route besteht schon (`PUT .../ratings/{quality}/reason`); die Story spricht von "Route(n) neu"/"Vertragsform offen". Entscheidung: EINE neue Route `.../comment`, Alias bleibt (Abschnitt 3). Bitte in der Story "Annahmen und offene Fragen" Punkt 1 und 4 als **entschieden** markieren (nicht "offen"); AC14 erwaehnt "Zustand vor Text" - **gegenstandslos** (eine Route traegt beides).
2. **Migrationsnummer:** Story/Pruefzeile nennen keine Nummer; `V20` (Story-Text "ersetzt `ck_check_rating_state`, V20") ist korrekt als Vorgaenger, die neue ist **V25**.
3. **Kriterium AC12 praezisieren (kleine Story-Aenderung):** "Kommentare (n)" enthaelt nur Kommentare an Zeilen im Zustand *bewertet* (`comment` vorhanden, `reasonLevel` nicht `RATING`); nicht bewertete Zeilen zeigen ihren Text als Begruendung in ihrer Zeile und zaehlen bei "nicht bewertet". Sonst waeren dieselben Texte doppelt in der Zusammenfassung.
4. **AC6 Fehlercode:** `REASON_TOO_LONG` ist haltbar (bestehender Code), Feldname im neuen Vertrag **`comment`** (nicht `reason`); AC6 sollte "Feld `comment`" nennen.
5. **Pruefreihenfolge-Satz der Story** ("dann 409, dann 422") entspricht nicht ganz dem bestehenden Ablauf (422 Syntax VOR der Sperre; es gibt keine zustandsabhaengige 422 mehr): in der Story als "Syntax-422 vor 409, wie bisher" lesen; keine Verhaltensaenderung.
6. **Soft-Hinweis (Backlog, kein Blocker):** `summary.recorded` zaehlt nur Zeilen mit Wert; beim Loeschen einer Pruefung (US-4.19-Hinweis) gehen Kommentare ohne Wert unbemerkt verloren. Kein Story-Kriterium betroffen; falls gewuenscht, `summary.commentedRatings` in einer Folge-Story.
7. **Alias und Entfernen:** Entfernen der alten Route `/reason` ist Backlog (nach einem Release, wenn kein Altclient mehr kommt).

**Review: ja, eine Runde nur Backend-Diff (B1+B2), ca. 20 min**, Begruendung: Migration/Datenmodell (V25 mit `DROP DEFAULT`, Umbenennung), erste Story des Musters "Zeile mit mehreren Facetten", Schreibweg wechselt von Teil- auf Volluebernahme (Risiko: Datenverlust bei falscher Facette), Schutz in der Datenhaltung. Pruefschwerpunkte: alle Leser/Schreiber der Spalte (Abschnitt 0), `persistLine` gegen alle Aufrufer, `ON CONFLICT`-Volluebernahme gegen die Sperrreihenfolge, Test-SQL ohne `not_rated`. Frontend und Rauchtest ohne Review (keine neuen Rechte, kein Sitzungs-/CSRF-Bezug); die Sicherheitsrelevanz ist durch die bestehenden Standardkriterien (`S-AUTH`, `S-CSRF`) zentral getestet; die Story fuegt Routenzeilen + Dienst-Test hinzu.
