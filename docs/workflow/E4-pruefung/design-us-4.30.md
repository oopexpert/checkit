# Design US-4.30: „Begründet nicht bewertet“ auf drei Ebenen (Zeile, Prüfmerkmal, Prüfobjekt)

Autor: Architekt, 2026-12-12. Grundlage: Story `US-4.30-erfassung-nicht-bewertet-und-erfuellt-knoepfe.md` (Abschnitte „Verhalten“, „Eigene Akzeptanzkriterien“, „Vorschlag zum Schnitt“), Code-Stand nach US-4.31/4.33 Teil 1. Nur Entscheidungen und Begründungen; Layout-Vorgaben der Story sind durch US-4.31 umgesetzt (Klassen `.check-capture__rating`, Ids `capture-rating-<i>` bleiben stabil, Rauchtests hängen daran).

**Begriffe im Code (Ergänzung zum Glossar `strategy.md`, Story-Annahme 6):** „Begründet nicht bewertet“ = Zustand `REASONED` mit Feld `reason`; die Ebene heißt `reasonLevel` ∈ `RATING` (Zeile), `ITEM` (Prüfmerkmal, Tabelle `check_item`), `UNIT` (Prüfobjekt). „Zeile“ = Qualitätsmerkmal je Prüfobjekt und Prüfmerkmal (`check_rating`). Keine ADR: Entscheidungen gelten für E4/E5 und stehen hier; Aufnahme in `architecture.md` nicht nötig.

## 0. Befund am Code, der das Design bestimmt

- Eine Zeile ist heute „kein Datensatz“ (fehlt) oder `check_rating` mit `value NOT NULL`. `CheckEntry(quantity, reason, ratings)` hält Werte in `Map.copyOf` (Null-Werte würden dort werfen).
- Alle vier Schreibpfade (`putQuantity/putRating/putRatings/putReason`) laufen im selben Muster: `lockCheck` (`SELECT … FOR UPDATE` auf `check_record`) → `requireOpen` → `load` → reine Regel (`CheckItemRules`) → Persistieren des Unterschieds, alles in `Transactions.run`. Die Regeln werden vom Fake (`FakeCheckEntryRepository`) mitbenutzt; Fachregeln lassen sich deshalb als T1 belegen. Dieses Muster wird beibehalten, nicht neu erfunden.
- Heute gilt `check_item.reason` NEBEN Menge und Werten (US-4.15 AC1: bewertete bleiben bewertet). Die Entscheidung des Auftraggebers kehrt das um: Begründung auf Prüfmerkmal entfernt Menge und Werte. Das ist eine Regeländerung mit Migration (Normalisierung von Altdaten, Abschnitt 1.3), keine reine Ergänzung.
- Die Antwortform kennt je Zeile `state ∈ {RATED, QUANTITY_ZERO, REASONED, MISSING}`; das Frontend (`checkProgress.ts`, Übersicht, `applyItemUpdate`) rechnet damit. Diese Zustände bleiben erhalten (siehe 3.3), damit Fortschritt und Übersicht ohne Umbau weiterlaufen.

## 1. Datenmodell (a)

### 1.1 Zeile: Entscheidung „Wert nullable plus Begründung in derselben Zeile“

Migration **V20** (`V20__check_rating_reason.sql`): `ALTER TABLE check_rating ALTER COLUMN value DROP NOT NULL; ADD COLUMN reason varchar(500);` plus

- `ck_check_rating_state CHECK ((value IS NULL) <> (reason IS NULL))` (genau eines von beiden: bewertet ODER begründet nicht bewertet; „weder noch“ ist die fehlende Zeile und hat keinen Datensatz),
- `ck_check_rating_reason CHECK (reason IS NULL OR length(btrim(reason)) BETWEEN 1 AND 500)`.
Der bestehende `ck_check_rating_value` bleibt (ein NULL-Wert besteht eine CHECK-Prüfung). Der Primärschlüssel (Prüfung, Prüfobjekt, Prüfmerkmal, Qualitätsmerkmal) und die Fremdschlüssel aus V19 bleiben unverändert (der Zeilen-Datensatz verweist weiter auf `check_item`; ein Prüfmerkmal-Datensatz entsteht dafür wie bisher ohne Menge).

| Variante | Für | Gegen | Entscheidung |
|---|---|---|---|
| **A: `value` nullable + `reason`, CHECK „genau eines“** | ein Datensatz je Zeile, Eindeutigkeit des Zustands per PK, Widerspruch (Wert UND Begründung) per CHECK unmöglich, keine neue Tabelle, Kaskaden (Prüfung/Mandant löschen) unverändert | `value` wird nullable: jeder Leser muss NULL kennen (Betrifft `load`, `persistRating`, Löschanweisungen; Abschnitt 1.2) | **gewählt** |
| B: zusätzliche Spalte `state` | explizit lesbar | redundant zu „value IS NULL“, braucht eigenen CHECK für Kombinationen, kein Gewinn | verworfen |
| C: eigene Tabelle `check_rating_reason` | `check_rating` bleibt unberührt | Ausschluss „Wert XOR Begründung“ nicht deklarativ (Trigger oder Doppel-Fremdschlüssel nötig), eine Tabelle mehr in Kaskade und Wächter | verworfen |

### 1.2 Folgen für den Zugriffscode (aus A)

- `load` liest `quality_element_type_id, value, reason`: `value ≠ NULL` → Map `ratings`, `reason ≠ NULL` → neue Map `notRated` (Qualitätsmerkmal → Begründung). `CheckEntry` bekommt `notRated` (Zeilenbegründungen); `isEmpty()` berücksichtigt sie; ein Convenience-Konstruktor mit den bisherigen drei Argumenten hält die Testfixtures stabil.
- `persistRating` (Wert setzen) schreibt im Upsert `reason = NULL` mit (Wert verdrängt Begründung). Wert LEEREN (`value = null`) löscht NUR eine Zeile mit Wert (`DELETE … AND value IS NOT NULL`), nie eine begründete Zeile (sonst löscht ein veraltetes „leeren“ eine Begründung).
- Neu `persistRatingReason`: `reason = null` löscht NUR die begründete Zeile (`… AND value IS NULL`, nie einen Wert); `reason ≠ null` ist ein Upsert mit `value = NULL` (Begründung verdrängt Wert).
- `deleteZeroRatings`/`deleteRatingsNotRetained` (`r.value = 0`) bleiben richtig (`NULL = 0` trifft nie). `deleteEmptyItem` (kein `check_rating` mehr) bleibt richtig: eine begründete Zeile hält den Prüfmerkmal-Datensatz am Leben, wie der Fremdschlüssel es verlangt.
- Der Prüfmerkmal-Datensatz wird beim Schreiben einer Zeilenbegründung ohne Menge angelegt (`quantity NULL`, wie V19 es erlaubt). Eine Zeile „nicht bewertet“ braucht keine Menge.

### 1.3 Prüfmerkmal: Migration **V21** (`V21__check_item_reason_exclusive.sql`)

Die Begründung bleibt in `check_item.reason`. Neue Regel „Begründung schließt Menge, Werte und Zeilenbegründungen aus“:

- innerhalb der Zeile deklarativ: `ck_check_item_reason_exclusive CHECK (reason IS NULL OR quantity IS NULL)`;
- zeilenübergreifend (`check_rating` unter dem Prüfmerkmal) nicht deklarativ, sondern durch Regel plus Transaktion unter der Prüfungssperre (siehe 1.5). Ein Doppel-Fremdschlüssel-Trick wurde verworfen (zweiter, überraschender Schutz mit eigenem Fehlercode 23503, kein Gewinn gegenüber der Sperre).
- **Altdaten:** Vor dem CHECK normalisiert V21 vorhandene Prüfmerkmale mit Begründung nach der neuen Regel (`DELETE FROM check_rating` zu solchen Prüfmerkmalen, dann `UPDATE check_item SET quantity = NULL WHERE reason IS NOT NULL`). Begründung: Greenfield ohne Produktivdaten (AGENTS.md), betroffen sind nur Entwicklungs- und Rauchtestdaten; ohne die Normalisierung würde die Migration an solchen Daten scheitern und den Start blockieren. Das ist dieselbe Entscheidung des Auftraggebers („höhere Ebene entfernt darunter“) auf Altbestand angewandt, kein stiller Verlust. Belegt per T3 mit Altdaten (Abschnitt 7).

### 1.4 Prüfobjekt: Migration **V22** (`V22__check_unit_exclusion.sql`)

Neue Tabelle `check_unit_exclusion(check_id, profile_release_id, schema_release_id, unit_id, reason varchar(500) NOT NULL)`; ein Datensatz = Prüfobjekt ist in dieser Prüfung aus der Wertung genommen.

- PK `(check_id, unit_id)`; Fremdschlüssel nach Muster V19: `(check_id, profile_release_id, schema_release_id) → check_record`, `(unit_id, schema_release_id) → release_unit_under_test`, beide `ON DELETE RESTRICT`; Index auf jeder FK-Spalte (`MigrationRulesTest` verlangt das); CHECK `length(btrim(reason)) BETWEEN 1 AND 500`.
- Warum Tabelle und nicht Spalte: das Prüfobjekt hat in der Prüfung sonst keinen Datensatz (`check_item` ist je Prüfmerkmal); eine Spalte dort wäre je Prüfmerkmal dupliziert.
- Wirkung auf **Löschen einer Prüfung**: `JdbcCheckRepository.delete` löscht zusätzlich `check_unit_exclusion` (vor `check_record`); `JdbcClientRepository` bekommt einen `CascadeStep("check_unit_exclusion", …)` vor `check_rating`/`check_item` oder danach (Reihenfolge ohne Bedeutung, nur vor `check_record`). Der Wächter `ClientRepositoryIT.cascadeCoversEveryTableWithClientPath` und der Rollback-Test in `CheckRepositoryIT` (Fehler der LETZTEN DELETE-Anweisung) müssen die neue Anweisung kennen; `FlywayMigrationsIT` (Tabellenliste) und `MigrationRulesTest` (exakte Liste V1…V22, FK-Indizes) werden angepasst.
- V20 und V21 legen keine Tabelle an: keine Kaskadenänderung in a und b.

### 1.5 Konsistenz zwischen den Ebenen

Deklarativ (DB): Zeile (XOR), Prüfmerkmal (Begründung XOR Menge). Durch Regel + Transaktion unter `lockCheck` (FOR UPDATE auf `check_record` als ERSTE Anweisung, serialisiert alle Schreibvorgänge einer Prüfung): Prüfmerkmal-Begründung vs. Zeilen darunter, Prüfobjekt-Ausschluss vs. alles darunter. Ein Datenbank-Trigger wird nicht gebaut (zweite, schwer prüfbare Schicht für ein Risiko, das die Sperre schon abdeckt).

## 2. Domänenregeln (b)

Alles reine Funktionen in `domain` (`CheckItemRules`, neu `UnitExclusionRules` für Normalisierung), vom Fake und vom JDBC-Adapter gemeinsam benutzt (Muster beibehalten):

1. **Vorrang** `UNIT > ITEM > RATING > Wert > Menge-0 > fehlt`. Gespeichert werden nie widersprüchliche Ebenen; der berechnete Zustand (`RatingStates.state`) hält diese Reihenfolge trotzdem ein (Absicherung beim Lesen, keine zweite Quelle der Wahrheit).
2. **Setzen einer höheren Ebene entfernt alle darunter** in EINER Transaktion: Prüfobjekt: alle `check_rating` und `check_item` des Prüfobjekts; Prüfmerkmal: Menge, alle Werte, alle Zeilenbegründungen. Zurücknehmen (Begründung `null`) löscht nur die Ebenenbegründung; entfernte Werte kommen nie zurück.
3. **Eine Zeile: zwei Facetten, nicht-null gewinnt.** `value ≠ null` entfernt die Zeilenbegründung derselben Zeile, `reason ≠ null` entfernt den Wert derselben Zeile (letzter Schreiber gewinnt; wichtig für die Wiederholung lokaler Entwürfe, Abschnitt 5). `value = null` und `reason = null` berühren nur die eigene Facette. „0 von 0“ (Menge 0, Wert 0) erzeugt weiter keinen Eintrag und verdrängt nichts.
4. **Unverändert:** `QUANTITY_BELOW_VALUES` (Menge nicht unter vorhandene Werte; Zeilenbegründungen zählen nicht als Werte), `VALUE_ABOVE_QUANTITY`, `QUANTITY_REQUIRED` (Wert ohne Menge), Menge 0 löscht Nullwerte. Eine Zeilenbegründung braucht keine Menge; bei Menge 0 ist sie erlaubt und gewinnt als Zustand gegen `QUANTITY_ZERO` (einfachste Lesart, keine Sonderregel).
5. **Schreiben auf eine ausgeschlossene Ebene** wird abgelehnt, nicht stillschweigend aufgehoben (ein veraltetes zweites Fenster darf eine Ausnahme des Prüfers nicht unbemerkt zurücknehmen):
   - Prüfobjekt ausgeschlossen, Schreiben von Menge/Wert/Zeilenbegründung/Prüfmerkmal-Begründung darin → **409 `UNIT_EXCLUDED`**;
   - Prüfmerkmal begründet, Schreiben von Menge/Wert/Zeilenbegründung darin → **409 `ITEM_NOT_RATED`**.
   Beide ohne Wirkung, gleiche Fehlerform wie `CHECK_COMPLETED` (`ExceptionMapper`, `{type,status,code,requestId}`); das Frontend behandelt sie beim Senden gesondert (Abschnitt 5.3). Ausgenommen (immer erlaubt): die Begründung der Ebene selbst setzen oder auf `null` zurücknehmen.
6. **Prüfreihenfolge je Schreibvorgang:** Mandant/Recht → Eigentum/Prüfung gefunden (404 `CHECK_NOT_FOUND`) → Eingabe syntaktisch (422: Zahl, Dezimalstellen, `REASON_REQUIRED`, `REASON_TOO_LONG`) → Pfad notwendig (404 `CHECK_ITEM_NOT_FOUND`) → unter der Sperre: Prüfung offen (409 `CHECK_COMPLETED`) → `UNIT_EXCLUDED` → `ITEM_NOT_RATED` → zustandsabhängige 422 (`VALUE_ABOVE_QUANTITY`, `QUANTITY_BELOW_VALUES`, `QUANTITY_REQUIRED`). Der Zustand der Ebenen wird nach der Sperre gelesen (`load`), nie davor.
7. **Begründung (alle drei Ebenen einheitlich):** `null` = Ebene zurücknehmen; Text wird getrimmt; leer/blank → 422 `VALIDATION_FAILED` Feld `reason` `REASON_REQUIRED`; über 500 → `REASON_TOO_LONG`. Hinweis: `CheckItemRules.setReason` behandelt heute blank als „löschen“; das wird angeglichen (kleine Änderung in b, Test anpassen; das Frontend sendet nie blank).
8. **E5-Annahme** bleibt: `REASONED` = aus der Wertung genommen, nicht 0. Das Backend liefert dafür den Zustand und die Ebene; die Formel gehört in E5.

## 3. API-Vertrag (c)

### 3.1 Neue Routen (Muster der idempotenten „setze auf Wert“-Schreiber, `RouteRole.SESSION_REQUIRED`, Rechte und Dienstweg wie `putReason`: `access(client, check, writing=true)`)

| Methode, Pfad (unter `/api/clients/{client}/checks/{check}`) | Körper | Antwort 200 | Teilstory |
|---|---|---|---|
| `PUT /units/{unit}/items/{item}/ratings/{quality}/reason` | `{"reason": string\|null}` | `{"item": ItemView}` | a |
| `PUT /units/{unit}/items/{item}/reason` (bestehend) | unverändert, neue Semantik: setzen entfernt Menge, Werte, Zeilenbegründungen | `{"item": ItemView}` | b |
| `PUT /units/{unit}/reason` | `{"reason": string\|null}` | `{"unit": UnitView}` | c |

Alle `PUT` sind wiederholbar (gleicher Körper → gleicher Zustand, 200, auch „zurücknehmen“ ohne vorhandene Begründung). Fehlendes Feld `reason` zählt wie `null` (wie heute am Prüfmerkmal). Pfadparameter sind Fachnamen, nie Ids; `{quality}` kann nicht mit der Wertroute `ratings/{quality}` kollidieren (eigene Pfadlänge). Es gibt bewusst keine Route „alles ok“ (reines Frontend, Wert = Menge über die vorhandene Wertroute).

**Rechte:** Prüfer nur eigene Prüfung, Manager alle des Mandanten, Administrator ohne Recht (403), Nicht-Mitglied/fremder Prüfer 404 `CHECK_NOT_FOUND`/`CLIENT_NOT_FOUND`: alles über den bestehenden Dienstweg (`ClientContextResolver.forMember`, Scope). Keine neue Rechteprüfung, kein neues Recht; Routenzeile in `RouteInventoryTest` und in der zentralen Routentabelle (Rolle je Route), Dienst-Test „Recht vor Suche“ je neuer Dienstmethode.

**Abgeschlossene Prüfung:** 409 `CHECK_COMPLETED` ohne Wirkung (über `access(…, true)` und `requireOpen` unter der Sperre, wie die anderen Schreiber). Wiederöffnen verändert Begründungen nicht.

**Fehlercodes (Frontend muss exakt gleich heißen):** `REASON_REQUIRED`, `REASON_TOO_LONG` (422, Feld `reason`), `ITEM_NOT_RATED`, `UNIT_EXCLUDED` (409), `CHECK_COMPLETED`, `CHECK_NOT_FOUND`, `CHECK_ITEM_NOT_FOUND`. Der Prüfer-ohne-Mitgliedschaft-Fall etc. sind zentral getestet.

### 3.2 Antwortformen (GET Struktur und Schreibantworten, nur Fachwerte)

- `ratings[]`: `{qualityElementType, value (null bei begründet), state, reason (wirksame Begründung der Ebene oder null), reasonLevel ("RATING"|"ITEM"|"UNIT"|null)}`.
- `items[]`: `reason` bleibt (Prüfmerkmal-Begründung), `quantity` ist bei Begründung `null`.
- `units[]`: neu `reason` (Prüfobjekt-Begründung oder `null`). Für ein ausgeschlossenes Prüfobjekt liefert die Struktur weiter alle Prüfmerkmale und Zeilen (Zustand `REASONED`, `reasonLevel UNIT`, ohne Werte), damit Übersicht und Direktaufruf der Erfassungsseite ohne Sonderfall funktionieren.
- `PUT …/units/{unit}/reason` liefert `{unit: {name, category, reason, items:[ItemView…]}}`: das Frontend ersetzt das Prüfobjekt und rechnet die Zusammenfassung lokal neu (wie `applyItemUpdate`), ohne Neuladen.

### 3.3 Zustände bleiben, Ebene kommt dazu

`state` bleibt `RATED | QUANTITY_ZERO | REASONED | MISSING`: „Erledigt“ (`isRatingDone`) und `findNextMissingItem` ändern sich nicht. Neue Ebenen sind kein neuer Zustand, sondern `REASONED` mit `reasonLevel`. Das hält Fortschritt, Weiter-Logik und Rauchtests der Altabschnitte stabil.

## 4. Zusammenfassung, Fortschritt, `missingRatings`, `recorded` (d)

`summary` (Backend zählt je Zeile genau EINEN Zustand):

| Feld | Bedeutung nach der Änderung |
|---|---|
| `total` | alle notwendigen Zeilen (unverändert, auch in ausgeschlossenen Prüfobjekten) |
| `rated` | „erledigt“ = `RATED + QUANTITY_ZERO + REASONED` (Name bleibt, Bedeutung ist der Fortschritt; Umbenennung ist Backlog) |
| `missing`, `missingRatings` | nur `MISSING`; begründete Zeilen und ausgeschlossene Prüfobjekte erscheinen nie |
| `recorded` | Zeilen mit Wert (`value ≠ null`) und bleibt die Zahl im Löschhinweis der Prüfung; begründete Zeilen zählen nicht |
| `reasonedItems` | Prüfmerkmale mit eigener Begründung (Ebene `ITEM`; früher „mit mindestens einer begründeten Zeile“) |
| `zeroQuantityItems` | unverändert |
| **neu** `notRatedRatings` | Zeilen mit eigener Begründung (Ebene `RATING`) |
| **neu** `excludedUnits` | Namen der ausgeschlossenen Prüfobjekte (natürlich sortiert; Länge = Zahl; AC6 verlangt die Nennung) |

Invarianten (T1-Test mit einem Bestand über alle Ebenen): `rated + missing = total`; `missingRatings.length = missing`; Summe der Zustände = `total`. Das Frontend darf die Zahlen nicht anders herleiten: `applyItemUpdate` wird zu einer reinen Funktion `summarize(structure)` (T1 gegen dieselben Fälle wie das Backend).

**Anzeige:** Prüfungsübersicht (offen): je Prüfobjekt „Nicht bewertet: <Begründung>“ und die Aktion **„Wieder in die Wertung nehmen“** (nur offene Prüfung; ohne Rückfrage; Fokus danach auf die `h2` des Prüfobjekts, weil die Aktion entfällt, S-LOESCHEN-DIALOG-Muster). Abgeschlossen: nur Text (Prüfobjekt, Prüfmerkmal, Zeilen mit Begründung im Aufklappbereich). Zusammenfassung (Abschlussseite): zusätzliche Zeilen „n Prüfobjekte komplett nicht bewertet“ (mit Namen und Link zur Übersicht), „n Prüfmerkmale …“ (bestehend), „n Zeilen begründet nicht bewertet“; keine Warnung, getrennt von „fehlend“. Fehlende-Liste und „Fehlende ausfüllen“ unverändert.

## 5. Frontend-Schnitt (e)

### 5.1 Struktur (Seite hat 606 Zeilen; Zuwachs ohne Zerlegung nicht beherrschbar)

Im ersten Frontend-Auftrag (a) wird die Zeile als Komponente `CaptureRatingRow` ausgelagert (Namen oben, Umschaltergruppe, Feld, „von y“, „Alles ok“, Begründungsfeld); `CheckCapturePage` behält Laden, Navigation, Speicherlogik. Reine Hilfsfunktionen in eigener Datei (`captureStructure.ts`): `summarize(structure)`, `applyDraft(structure, draft)` (spiegelt die Domänenregeln 2 und 3). Neue Bausteine entstehen nach AGENTS.md (d) zuerst als Szenarien in `sandbox/registry.tsx` mit Fake in `fakeCheckBackend.ts` (nur durch Slice-Tests belegte Formen), danach Tests, dünne Verdrahtung, zuletzt Rauchtest.

### 5.2 Bedienung

- **Zeile:** Gruppe `role="group"` (benannt nach dem Qualitätsmerkmal) mit zwei `<button type="button" aria-pressed>` „bewertet“/„nicht bewertet“, genau einer gedrückt; daneben/darunter (Platz aus US-4.31) „Alles ok“. Der Umschalter wird NIE `disabled` und ändert seine Position nicht; Fokus bleibt auf ihm. Während der Anfrage nur `aria-disabled` plus Schutz im Handler (`useSubmit`-Muster), nie `disabled` auf dem fokussierten Element. Feld x und „Alles ok“ werden bei „nicht bewertet“ `disabled` (nie fokussiert in diesem Moment, weil der Klick auf den Umschalter den Fokus trägt).
- **Auswahl lokal bis zur Begründung:** „nicht bewertet“ zeigt das Feld sofort deaktiviert und leer und das Begründungsfeld; gesendet wird ZUSTAND UND BEGRÜNDUNG in EINEM Schreibvorgang beim Verlassen des Begründungsfelds (Pflicht: leer → Fehlermeldung am Feld, Fokus bleibt, nichts gesendet). Wird zurück auf „bewertet“ gewechselt, bevor eine Begründung gespeichert ist, kehren die Serverwerte in die Anzeige zurück (nichts wurde gelöscht). Erst die gespeicherte Begründung löscht den Wert serverseitig (Regel 3). Ist sie gespeichert, sendet „bewertet“ `reason = null` (ohne Rückfrage, Zeile danach leer/fehlend).
- **„Alles ok“:** setzt x auf die Menge und läuft über die vorhandene Wertlogik (`commitRating`, inklusive Menge-zuerst und Fehlerfokus); ohne gültige Menge die vorhandene Meldung `quantityRequired` und Fokus ins Mengenfeld (kein totes Element). Bei „nicht bewertet“ `aria-disabled`/`disabled` wie das Feld.
- **Prüfmerkmal (b):** Die Checkbox wird eine Umschalt-Schaltfläche „Nicht bewertet: <Prüfobjekt> <Prüfmerkmal>“ (z. B. „WC 2 Sauberkeit“) mit derselben lokalen Auswahl und einem Schreibvorgang `reason`; gesetzt sind Menge, alle Zeilen und der Sammelklick `disabled` und leer. Der Sammelklick sendet nie Zeilen, die begründet sind; bei Prüfmerkmal-Begründung heißt die Hauptaktion „Weiter“.
- **Prüfobjekt (c):** Schaltfläche „<Prüfobjekt> komplett nicht bewerten“ öffnet einen modalen Dialog (neue Komponente `ReasonDialog` auf Basis des vorhandenen nativen `<dialog>`-Musters von `ConfirmDialog`: Fokus ins Begründungsfeld, Escape und „Abbrechen“ schließen ohne Änderung und geben den Fokus an den Auslöser zurück, Hinweis „… fällt komplett aus allen Bewertungen heraus“, keine Zahl). Nach Bestätigung (ein `PUT`, `useSubmit`) springt die Erfassung zum nächsten Prüfobjekt, das Ziel überspringt ausgeschlossene Prüfobjekte; ist keines übrig, zur Zusammenfassung. Der Direktaufruf einer Erfassungsseite eines ausgeschlossenen Prüfobjekts zeigt statt Eingaben den Hinweis mit Begründung und den Link zur Übersicht (dort wird wieder aktiviert).

### 5.3 Erweiterung des lokalen Entwurfs (`LocalDraft`)

- Neue `DraftKind`: `ratingReason` (Schlüssel Prüfobjekt, Prüfmerkmal, Art, Qualitätsmerkmal) und `unitReason` (Prüfmerkmal-Feld leer `''`); `value: string | null`. Der IndexedDB-Speicher (Version 1, Schlüssel `id`, Index `ownerCheck`) ändert sich nicht (Daten, kein Schema). `sendDraft` und `useCheckAutosave` bekommen zwei Zweige; Rückgabe der Antwort (`item` bzw. `unit`) geht über `onConfirmed` in den Zustand.
- **Verdrängen beim Setzen einer Ebene:** Wer eine Begründung auf Prüfmerkmal- oder Prüfobjekt-Ebene lokal speichert, entfernt vorher die lokalen Entwürfe darunter (Menge, Werte, Zeilenbegründungen des Bereichs) aus dem Speicher; spiegelt Regel 2 und vermeidet sinnlose Anfragen.
- **Wiederholbarkeit:** Alle Schreibvorgänge sind „setze auf Wert“ (idempotent, mehrfach gesendet = gleicher Zustand). Die Sendereihenfolge ändert sich: statt „Menge immer zuerst“ gilt `enteredAt` (kausale Reihenfolge), wobei ein Mengen-Entwurf höchstens auf die Zeit des frühesten Werte-Entwurfs desselben Prüfmerkmals vorrückt (so bleibt „Menge vor Werten“ erhalten). Grund: Mit Ebenenbegründungen führt die starre Regel „Menge zuerst“ zu `ITEM_NOT_RATED`, wenn der Prüfer offline die Begründung zurücknahm und danach eine Menge eingab. Test-Fälle dafür sind Pflicht (Abschnitt 7).
- **Empfehlung: lokaler Entwurf mit Werten einer inzwischen ausgeschlossenen Ebene** (Antwort 409 `UNIT_EXCLUDED` bzw. `ITEM_NOT_RATED` beim Senden): NICHT als „abgelehnt“ behalten (würde nie gelingen, bis die Ebene zurückgenommen ist, und dann entfernte Werte wiederbeleben), sondern die betroffenen lokalen Entwürfe dieses Bereichs entfernen, die Struktur neu laden und melden: „<Prüfobjekt> wurde in der Zwischenzeit aus der Wertung genommen. n Eingaben wurden nicht übernommen.“ (Zahl benannt, wie AC8 von US-4.20). Der Rest der Warteschlange wird weiter gesendet; der Zustand ist nicht terminal für die Prüfung (anders als `CHECK_COMPLETED`). Das ist die Auslegung von AC9 „geht nicht verloren, sondern wird mit Meldung verworfen“.

### 5.4 Weitere Frontend-Folgen

`applyLocalDrafts` (Anzeige aus lokalen Entwürfen) wird zu einer Folge von `applyDraft` nach `enteredAt`; `findNextMissingItem` und `flattenCheckItems` bleiben (ausgeschlossene Zeilen sind nicht `MISSING`), die Weiter-Ziele überspringen ausgeschlossene Prüfobjekte. i18n: neue Schlüssel in `de.json`, nicht mehr benutzte entfernen (`notRatedAction`, `reasonDescription`, `rateAnyway` je nach Umsetzung; S-I18N prüft ungenutzte Schlüssel). Frontend-Fehlercodes exakt wie Abschnitt 3.1; Tests bilden die reale Fehlerform nach.

## 6. Risiken und Gegenmaßnahmen (f)

| Risiko | Gegenmaßnahme |
|---|---|
| **Nebenläufigkeit zwei Fenster:** Ausschluss gegen gleichzeitiges Wertschreiben | Alle neuen Pfade nehmen `lockCheck` als erste Anweisung (serialisiert pro Prüfung); Ebenenzustand wird nach der Sperre gelesen. Ergebnis immer „Wert dann gelöscht“ oder „Wert abgelehnt (409)“, nie ein Wert in einem ausgeschlossenen Prüfobjekt. T3-Beleg (Sperre in beiden Richtungen) in c. |
| **Datenverlust durch Löschen der unteren Ebenen** | Fachlich gewollt (Entscheidung des Auftraggebers), keine Rückfrage auf Zeile/Prüfmerkmal; auf Prüfobjekt-Ebene zeigt der Dialog den Hinweis. Technisch: Löschen und Setzen in EINER Transaktion, Rollback bei Fehler; die Auswahl „nicht bewertet“ löscht serverseitig erst mit gespeicherter Begründung (Abbruch ohne Begründung verliert nichts). |
| **Veraltetes Wiederholen verdrängt neuere Eingaben** (Fenster A offline mit Ausschluss, Fenster B hat inzwischen wieder aktiviert und neue Werte erfasst; A sendet später) | Bekannte Grenze der US-4.20-Regel „letzter Stand gewinnt“; Versionsprüfung wurde erwogen und verworfen (Aufwand, Vertragsbruch gegenüber allen Schreibern). Als Annahme dokumentiert (Abschnitt 9), Backlog-Eintrag. |
| **Idempotenz** | Alle `PUT` „setze auf Wert“; T1 für Wiederholung je Ebene, T2 `replayOfSameWritesChangesNothing` um die neuen Routen erweitert (bestehender Test, keine neue Klasse). |
| **Migration ohne Datenverlust** | V20 und V22 additiv. V21 normalisiert Altdaten (nur Entwicklungs-/Rauchtestdaten, siehe 1.3), belegt per T3 mit Altdaten; `MigrationFailureIT`-Muster bleibt: eine fehlschlagende Migration blockiert den Start sichtbar (fail-closed). |
| **`value` nullable: Leser, die NULL nicht kennen** | Liste 1.2; `CheckEntry` trennt `ratings` und `notRated`, nie `null` in einer `Map.copyOf`; Review a prüft alle Leser von `check_rating`. Es gibt nur diese Leser: `JdbcCheckEntryRepository` (`load`, Lösch-/Upsert-Anweisungen), Kaskaden löschen nur. |
| **Altlauf des Rauchtests bricht** (Checkbox „Nicht bewertet“, `capture-reason`, Reason+Wert nebeneinander in `abschluss.mjs`, 10 Treffer in `e4-pruefung.mjs`, 3 in `e4-abschluss.mjs`) | Lehre Abnahme (2): vor „Done“ von b Textsuche nach altem Text/Selektor in `scripts/smoke/sections/` und Anpassung der Altabschnitte; Datenbasis: `abschluss.mjs` Eintrag `{quantity: 1, reason}` wird `{reason}` (sonst Zustand ≠ Erwartung nach der Regel), Abzug neu erzeugen und `verify-dataset.mjs` grün. `.check-capture__rating label` zählt 3 (Rauchtest US-4.31): in `.check-capture__rating` kein weiteres `<label>` im Ruhezustand. |
| **Gleiche Dateien wie US-4.33** (`CheckCapturePage.tsx`, `useCheckAutosave.ts`) | US-4.33 (Browserbeleg offen) vor Frontend-a abschließen und committen; keine Parallelarbeit. |
| **Zeitbudget** (Seite mit 606 Zeilen, Hook mit 306) | Auslagerung in a (5.1) macht b und c klein; sprengt Frontend-a das Budget zweimal, Abbruchregel: Zuschnitt ändern (Zerlegung in F-a1 Hilfsfunktionen/Typen/API und F-a2 Seite). |

## 7. Teststrategie je Paket (g)

Nach AGENTS.md „Teststrategie und Tore“. Nie per IT: Statuscodes/Fehlerform, Rechte, Validierung, Erfolgsfall mit Body (T1/T2).

**T1 (Backend, `CheckItemRulesTest`, `RatingStatesTest`, `CheckEntryServiceTest`, `ExceptionMapperTest`):** Vorrang und Verdrängen je Ebene (nicht-null gewinnt, Leeren berührt nur die eigene Facette, „0 von 0“ verdrängt nichts, `QUANTITY_BELOW_VALUES` ignoriert Zeilenbegründungen), Begründungsvalidierung, Prüfreihenfolge per Rekorder-Fake (Recht vor Suche für jede neue Dienstmethode; Zustand `UNIT_EXCLUDED`/`ITEM_NOT_RATED` erst nach `CHECK_COMPLETED`), Summary-Invarianten, Fehlerabbildung der neuen 409.
**T2 (`CheckEntryHttpSliceTest` / `CheckHttpSliceTest`, Tag `server`, hoechstens zwei Server-Läufe):** reale Fehlerform von `REASON_REQUIRED`, `ITEM_NOT_RATED`, `UNIT_EXCLUDED`, `CHECK_COMPLETED` an den neuen Routen; Antwortform mit `reason`/`reasonLevel`/`units[].reason`/`summary`-Feldern; Wiederholung ändert nichts; Routenzeilen in `RouteInventoryTest` und der zentralen Rollentabelle (Administrator 403, fremder Prüfer 404, CSRF zentral).
**T3 (nur Datenbankverhalten):** je Teilstory höchstens eine neue/erweiterte IT-Klasse mit ≤ 3 Methoden unter 15 s; Javadoc nennt das Integrationsrisiko.
- **a:** `CheckEntryRepositoryIT` +1 Methode: Zeilenbegründung ersetzt Wert und umgekehrt über den echten Upsert; Rundlauf `load` mit NULL-Wert; ein direktes `INSERT` mit Wert UND Begründung und eines mit keinem von beiden scheitert mit `23514` (Constraint ohne die Regel, direkt gegen die Datenbank). `MigrationRulesTest` (T1, Datei-/Textregeln) und `FlywayMigrationsIT` (bestehend, einmal gezielt) an V20 angepasst.
- **b:** `FlywayMigrationsIT` +1 Methode: Migration bis V20, Altdaten (Prüfmerkmal mit Begründung UND Menge UND Werten), weiter bis V21, Normalisierung belegt; direktes `INSERT` Begründung+Menge scheitert `23514`.
- **c:** `CheckEntryRepositoryIT` +2 Methoden: (1) Ausschluss löscht Werte, Prüfmerkmale und setzt den Datensatz in einer Transaktion (Muster mit Trigger, der den zweiten Schritt scheitern lässt, wie `CheckEntryRepositoryIT` es für `putRatings` schon tut: danach ist nichts verändert); (2) Sperre in beiden Richtungen (Muster `completeWaitsForConcurrentWriteAndRejectsLaterWrites`): Ausschluss wartet auf einen laufenden Schreiber, und ein auf die Sperre wartender Schreiber wird danach mit `UnitExcludedException` abgewiesen (belegt auch, dass `load` den Ausschluss liest). Bestehende Tests: Mandanten-Wächter und Rollback-Test in `CheckRepositoryIT` um die neue Tabelle erweitert (keine neue Methode).
**Startup-Tests:** nicht nötig (keine neue verwaltete Klasse, kein `bootstrap`-/Verdrahtungs-/`pom`-Diff; neue Routen belegen Slice-Test und `RouteInventoryTest`); Migrationen allein sind kein Grund.
**T1 (Frontend):** `captureStructure.test.ts` (`summarize`, `applyDraft`: dieselben Fälle wie die Backend-Regeln), Zeilen-/Dialog-Szenarien in `registry.test.tsx` (axe, Zustände), Entwurfstests (Reihenfolge `enteredAt`, Verdrängen, 409 `UNIT_EXCLUDED`/`ITEM_NOT_RATED` verwirft mit Zahl und sendet den Rest, abgelehnt bleibt für 422), Seitentests mit realer Fehlerform, Fokustests (Umschalter behält den Fokus), Guard-Test bestehend.
**T4:** je Teilstory ein Rauchtest-Abschnitt mit eigenen Objekten (Abschnitt 8); ein Volllauf einmal am Ende der Welle (Orchestrator).

**Gegenproben (nur Schutzmechanismen, ≤ 2 je Teilstory, an der ERWARTETEN Assertion, Meldung lesen; redundante Schichten werden getrennt belegt, damit keine die andere maskiert):**
- **a (2):** (1) `ck_check_rating_state` aus V20 (Kopie) entfernen → T3 „direktes INSERT mit Wert und Begründung“ rot (der Test geht an der Regel vorbei direkt in SQL, sonst würde die Domänenregel den Schutz maskieren); (2) Umschalter nach dem Klick `disabled` setzen → Rauchtest „Fokus bleibt auf dem Umschalter“ rot (Fokusverlust des deaktivierten Elements nur im echten Browser sichtbar, vgl. `useSubmit`).
- **b (1):** Sperre `ITEM_NOT_RATED` in `CheckItemRules.setQuantity` entfernen → `CheckItemRulesTest.quantityOnReasonedItemIsRefused` rot (Test gegen den Fake: DB-CHECK greift dort nicht, also kein Maskieren). Der DB-CHECK `ck_check_item_reason_exclusive` hat seinen eigenen T3-Beleg (direktes INSERT), keine Gegenprobe nötig.
- **c (2):** (1) `lockCheck` im Ausschlusspfad entfernen → T3 „Sperre“ rot („Ausschluss muss auf den Schreiber warten“); (2) Ausschluss auf zwei `Transactions.run` aufteilen (Löschen / Eintragen) → T3 „eine Transaktion“ rot („Werte nach Fehlschlag des Eintragens noch vorhanden“). Nicht gewählt: Pool-Rollback/`setAutoCommit` (redundant, Lehre E2).
Nach jeder Gegenprobe: Original per Hash prüfen, `LastWriteTime` neu setzen, abschließender Lauf derselben Klasse mit wörtlicher Ergebniszeile, `Get-ChildItem scripts\smoke -Filter "_*"` leer.

## 8. Arbeitspakete (h)

### 8.1 Schnitt und Reihenfolge — Entscheidung

Schnitt a → b → c bleibt (unabhängig committbar, jede Stufe lauffähig). Geprüft und verworfen:
- **Eine Migration für alles (V20 für alle drei Ebenen):** nicht möglich ohne Code der Folgestufen (V21-CHECK bricht den Bestand, solange der Code Menge UND Begründung erlaubt; ungenutzte Tabelle in a). Das Datenmodell ist aber JETZT gemeinsam entschieden (Abschnitt 1, `CheckEntry` mit `notRated`, Ebene als `reasonLevel`), sodass b und c nur noch ergänzen, nichts umbauen.
- **c vor b / b mit a zusammenlegen:** bringt kein Ersparnis: b hängt für das Löschen der Zeilenbegründungen an a; c ist unabhängig, aber die Vorrangregeln (Abschnitt 2) lassen sich bottom-up am einfachsten testen. Backend-b ist nur ein halber Auftrag (Regeländerung + V21); gemeinsam mit Frontend-b nach Muster „kleine Story“ geht es trotzdem nicht in EINEM Auftrag (Migration = Review-Thema), also getrennt halten.
- **Datenbasis einmal statt dreimal:** alle acht neuen Rauchtest-Objekte (leere Prüfungen) werden in der Datenbasis-Erweiterung von a angelegt, Abzug einmal neu; nur b ändert vorhandene Daten (`abschluss.mjs`) und braucht einen zweiten Abzug, c eine Seed-Erweiterung (Prüfobjekt vorab ausgeschlossen) und einen dritten.
- Backend nacheinander (nie zwei Maven-Läufe im selben Ordner); Frontend je Teilstory erst, wenn der Backend-Vertrag per Slice-Test steht; Rauchtest-Abschnitt getrennt vom Frontend (Teilstory ist „groß“); Frontend und Backend verschiedener Teilstories dürfen sich nicht überlappen (gleiche Dateien).

Vorbedingung: US-4.33 abschließen und committen (gleiche Frontend-Dateien).

### 8.2 Pakete

| Paket | Inhalt | Abh. | Dauer (Schätzung) | Review |
|---|---|---|---|---|
| **US-4.30a-B1** Backend Persistenz/Regeln | V20; `CheckEntry.notRated`, `CheckItemRules.setRatingReason` und Facettenregel (nicht-null gewinnt) in `setRating`, `RatingStates` (Zustand + Ebene), Port `putRatingReason`, `JdbcCheckEntryRepository` (`load`, `persistRating` mit `reason = NULL`, `persistRatingReason`, löschende Anweisungen mit `value IS [NOT] NULL`), Fake, T1, `MigrationRulesTest`, T3 +1 Methode | Vorbedingung | 30 min | – |
| **US-4.30a-B2** Backend Dienst/HTTP | `CheckEntryService.setRatingReason`, `RatingView`/Summary-Felder (`reason`, `reasonLevel`, `notRatedRatings`), Controller, Route in `HttpServer`, `RouteInventoryTest`/Rollentabelle, Slice-Tests, Dienst-Test (Recht vor Suche); 1 gezielter Server-Lauf | B1 | 25 min | **ja** (Datenmodell, NULL-Leser, erste Berührung Migration; nur Backend-Diff, eine Runde, ca. 20 min) |
| **US-4.30a-F** Frontend | Auslagerung `CaptureRatingRow`, `captureStructure.ts`, Umschaltergruppe, „Alles ok“, Zeilenbegründung, Fokus, API-Funktion, Entwurfsarten `ratingReason`, i18n, Szenarien/Tests (Zusammenfassung zeigt `notRatedRatings` mit) | B2 (Slice grün), US-4.33 committed | 40 min (Risiko, ggf. F-a1/F-a2 teilen) | – |
| **US-4.30a-R** Rauchtest | Datenbasis (8 Objekte `a4c20000-…015`–`022`, `expectedChecks ben 22`), Abzug neu, Abschnitt `US-4.30a` (Happy: nicht bewertet + Begründung; Fehlerpfad leere Begründung; Alles ok; zurück auf bewertet; 320 px; Fokus auf Umschalter); Gegenprobe Fokus | F | 30 min (+ Seed 160 s) | – |
| **US-4.30b-B** Backend | V21 (Normalisierung + CHECK), Regel „Begründung verdrängt Menge/Werte/Zeilen“ und `ITEM_NOT_RATED` in `CheckItemRules`, `JdbcCheckEntryRepository.mutate` (Zeilen nach Entwurf synchronisieren: nicht beibehaltene Werte UND Zeilenbegründungen löschen), `ExceptionMapper` (409), blank → `REASON_REQUIRED`, Slice-Tests, T3 in `FlywayMigrationsIT` | a fertig | 25 min | Verzicht (keine neue Art; Migration durch T3 mit Altdaten belegt) |
| **US-4.30b-F** Frontend | Checkbox → Umschalt-Schaltfläche mit Bezug „WC 2 Sauberkeit“, Sperren/Leeren der Zeilen und des Sammelklicks, Verdrängen lokaler Entwürfe, Sendereihenfolge nach `enteredAt`, 409-Verwerfen mit Zahl, i18n | b-B | 30 min | – |
| **US-4.30b-R** Rauchtest | zwei Objekte, Anpassung der Altabschnitte `e4-pruefung.mjs`/`e4-abschluss.mjs` und `abschluss.mjs`, Abzug neu; Gegenprobe Regel | b-F | 35 min | – |
| **US-4.30c-B1** Backend Persistenz/Regeln | V22, Port (`resolveUnit`, `putUnitReason`), Lade-Erweiterung (Ausschluss in `CheckEntry`), Regel `UNIT_EXCLUDED`, Löschanweisungen der Ebene in EINER Transaktion unter `lockCheck`, Löschen der Prüfung und Mandanten-Kaskade, Fake, T1, T3 +2 Methoden, Wächter/Rollback-Test/`MigrationRulesTest`/`FlywayMigrationsIT` angepasst | b fertig | 30 min | – |
| **US-4.30c-B2** Backend Dienst/HTTP | `CheckEntryService.setUnitReason`, `UnitView.reason`, `summary.excludedUnits`, Controller, Route, `UNIT_EXCLUDED` im `ExceptionMapper`, Slice-Tests, `RouteInventoryTest`; 1 Server-Lauf | c-B1 | 25 min | **ja** (Sperre, Transaktion, Kaskade; Diff Backend, eine Runde, ca. 20 min) |
| **US-4.30c-F** Frontend | `ReasonDialog`, Schaltfläche und Sprung, Erfassungsseite eines ausgeschlossenen Prüfobjekts, Übersicht („Nicht bewertet: …“, „Wieder in die Wertung nehmen“, Fokus auf `h2`), Zusammenfassung mit Namen, `unitReason`-Entwurf und 409-Verwerfen, i18n | c-B2 | 40 min | – |
| **US-4.30c-R** Rauchtest | Seed-Erweiterung (vorab ausgeschlossenes Prüfobjekt), drei Objekte: Dialog abbrechen/leer/bestätigen und Sprung zu WC 10, Zusammenfassung nennt WC 2, Wieder aktivieren in der Übersicht; Abzug neu; Gegenproben (Backend) laufen im Backend-Paket | c-F | 30 min | – |
| **Volllauf Welle** | `run-isolated.ps1` einmal, `smoke.mjs` neu erzeugter Abzug; Gesamtprüfung Etappenprotokoll | alle | 10 min (Orchestrator) | – |

Zeit je Teilstory (Schätzung, nicht gemessen): a ca. 2 h 25 min inkl. Review, b ca. 1 h 30 min, c ca. 2 h 25 min inkl. Review. Auftraggeber-Vorgabe Orchestrierung: je größere Story höchstens vier Aufträge bis zum Review (a: drei bis zum Review, c: drei). Jeder Auftrag nennt „entscheide selbst und implementiere“, die Gegenproben als Pflicht („Bericht ohne sie wird zurückgegeben“) mit dem verbleibenden Kontingent und verlangt nach der Probe Wiederherstellung (Hash, `LastWriteTime`) und einen Abschlusslauf mit wörtlicher Ergebniszeile.

## 9. Offene Punkte (i)

**Keine Frage an den Auftraggeber.** Annahmen (bei Widerspruch bitte melden, sie kosten sonst nichts):
1. Eine Zeilenbegründung ist ohne Menge erlaubt und bei Menge 0 ebenfalls; sie gewinnt dort als Zustand gegen „Menge 0“.
2. Ausgeschlossene Prüfobjekte zählen weiter in `total` und als erledigt im Fortschritt („x von total“), getrennt als „n Prüfobjekte komplett nicht bewertet“ ausgewiesen.
3. Schreiben in ein ausgeschlossenes Prüfobjekt oder begründetes Prüfmerkmal wird mit 409 abgelehnt, nicht stillschweigend aufgehoben; Entwürfe der Wiederholung werden verworfen und gemeldet (5.3).
4. Prüfer (eigene Prüfung) und Manager dürfen alle drei Ebenen setzen und zurücknehmen; ausschließlich bei offener Prüfung.
5. Ein veraltetes Wiederholen aus einem offline gewesenen Fenster kann eine inzwischen geänderte Ebene überschreiben („letzter Stand gewinnt“, US-4.20 AC5); keine Versionsprüfung (Backlog).
6. Altdaten mit Prüfmerkmal-Begründung neben Menge/Werten werden in V21 nach der neuen Regel bereinigt (nur Entwicklungs-/Rauchtestdaten).
7. Das Feld `rated` der Zusammenfassung behält seinen Namen („erledigt“); eine Umbenennung ist Backlog (Vertragsänderung, kein Nutzen für US-4.30).
