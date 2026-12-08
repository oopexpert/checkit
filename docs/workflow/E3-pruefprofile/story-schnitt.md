# E3 Story-Schnitt (Product Owner)

Stand: 2026-12-08. Status: Vorschlag zur Abnahme durch Architekt und Agile Manager; **IDs sind fest**. Grundlage: `roadmap.md` (E3-Zeile), [altsystem-profil-modell.md](altsystem-profil-modell.md) (alle Empfehlungen F-E3-1 bis F-E3-13 vom Auftraggeber als Standardentscheidung übernommen), `AGENTS.md` (Abschnitte „Arbeitsweise“, „Teststrategie und Tore“), Muster aus E2 (US-2.17, 2.18, 2.20, 2.23, 2.25, 2.26, 2.29). Dateiname je Story: `US-3.<n>-<slug>.md` in diesem Ordner; das technische Design schreibt der Architekt parallel (`design.md`); Fehlercodes und Adressen in den Stories sind **Arbeitsstand**, abweichende Namen aus `design.md` gelten.

## Legende

- Größe: **klein** = Backend und Frontend in einem Auftrag, Budget 30 Minuten; **mittel** = ein Backend-Auftrag und ein Frontend-Auftrag mit Rauchtest-Abschnitt; **groß** = Backend 1 und 2, Frontend, Rauchtest-Abschnitt getrennt (je höchstens ca. 25 Minuten).
- Rollen: B = Backend, F = Frontend, R = Rauchtest-Abschnitt, B+F = gemeinsam (nur klein).
- Kennungen aus [`standard-kriterien.md`](../../stories/standard-kriterien.md); nur die geltenden stehen in der Story, Abweichungen als eigene Kriterien.

## Stories

| ID | Slug | Titel | Größe | Rolle | Abhängig von | Migration | Review | T3 (Integrationsrisiko) | Eigene AC |
|---|---|---|---|---|---|---|---|---|---|
| US-3.1 | pruefprofil-anlegen-liste | Prüfprofil anlegen und auflisten (Muster „Profil“, ausführlich) | groß | B, F, R | E2 (2.14, 2.17) | `V11__check_profile` | nach B2 (neues Muster, Migration) | `ProfileRepositoryIT` neu, 3 Methoden (Unique je Schema, zusammengesetzter Schlüssel, Wettlauf, Mandantenfilter) | 13 |
| US-3.2 | pruefprofil-umbenennen | Prüfprofil umbenennen | klein | B+F | 3.1 | – | nein | keine neue Methode (Race-Erweiterung in 3.1-Methode) | 5 |
| US-3.3 | qualitaetsmerkmaltypen-anlegen-liste | Qualitätsmerkmaltypen eines Prüfprofils anlegen und auflisten; Detailseite des Prüfprofils | groß | B, F, R | 3.1, (3.2) | `V12__quality_element_type` | nein (gleiche SQL-Art wie 3.1) | 1 neue Methode in `ProfileRepositoryIT` | 9 |
| US-3.4 | qualitaetsmerkmaltyp-umbenennen | Qualitätsmerkmaltyp umbenennen | klein | B+F | 3.3 | – | nein | keine neue Methode (Erweiterung) | 5 |
| US-3.5 | qualitaetsmerkmale-matrix | Qualitätsmerkmale setzen und entfernen (Matrix je Kategorie, Tabs auf der Detailseite) | groß | B, F, R | 3.3, E2 (2.23) | `V13__quality_element` | nach B2 (Migration, Kontextzwang, Wettlauf) | `QualityElementRepositoryIT` neu, 3 Methoden (zusammengesetzte Schlüssel, Wettlauf, `RESTRICT`/Mandantenfilter) | 13 |
| US-3.6 | loeschblockaden-profile | Löschblockaden aus E2 um Prüfprofile und Qualitätsmerkmale ergänzen (Zuordnung, Kategorie, Mandant) | mittel | B, F (+R-Abschnitt) | 3.5, E2 (2.25, 2.27, 2.29) | – | nein | 3 erweiterte vorhandene Methoden (`CategoryTypeRepositoryIT`, `CategoryRepositoryIT`, `ClientRepositoryIT`) | 7 |
| US-3.7 | vorschau-notwendige-bewertungen | Vorschau der notwendigen Bewertungen (Berechnung bei jedem Aufruf, nicht abgedeckte Prüfobjekte) | groß | B, F, R | 3.5, E2 (2.21, 2.24) | – | nein (nur lesend) | keiner (reine Funktion, T1); bei Sammel-SQL genau 1 Methode | 10 |
| US-3.8 | qualitaetsmerkmaltyp-loeschen | Qualitätsmerkmaltyp löschen (blockiert durch Qualitätsmerkmale) | klein | B+F | 3.4, 3.5, E2 (2.28) | – | nein | 1 erweiterte Methode in `QualityElementRepositoryIT` | 6 |
| US-3.9 | pruefprofil-loeschen | Prüfprofil löschen (Kaskade in einer Transaktion, Bestätigung mit Anzahlen) | mittel | B, F (+R-Abschnitt) | 3.5, E2 (2.26, 2.27) | – | nein (zweite Anwendung von `Transactions`) | 2 neue Methoden in `ProfileRepositoryIT` (Transaktion, Sperre) | 8 |
| US-3.10 | rauchtest-demo-e3 | Rauchtest und Demo-Anleitung für E3 (Gegenproben Löschblockade und Mandantengrenze) | mittel (nicht klein: mindestens vier Gesamtläufe) | R + Doku | 3.1 bis 3.9 | – | nein | – | 8 |

Anzahl: **10 Stories** (4 groß, 3 mittel, 3 klein), zusammen 84 eigene Kriterien. Alle Stories haben die Rolle „Manager des Mandanten“ (Administrator und Prüfer: 403 bzw. 404 `CLIENT_NOT_FOUND` laut Klärung K1 aus E2; keine Rechte-Änderung, kein neues gesichertes Objekt: Prüfprofile hängen am Mandanten).

## Wellen und Reihenfolge

Backend-Stories laufen **nacheinander** (zwei Maven-Läufe im selben `backend`-Ordner stören sich im `target`; gemeinsame Dateien). Frontend n darf parallel zu Backend n+1 laufen, sobald der Vertrag von Backend n per Slice-Test steht.

| Welle | Inhalt | Parallel |
|---|---|---|
| W1 | 3.1 (B1, B2, Review, F, R) | – |
| W2 | 3.2 (B+F) | Backend 3.3 beginnt nach Backend 3.2, parallel zum Frontend 3.2 |
| W3 | 3.3 Frontend und Rauchtest-Abschnitt | Backend 3.4 |
| W4 | 3.4 Frontend | Backend 3.5 (B1, B2, Review) |
| W5 | 3.5 Frontend und Rauchtest-Abschnitt | Backend 3.6 |
| W6 | 3.6 Frontend und Rauchtest-Abschnitt | Backend 3.7 |
| W7 | 3.7 Frontend und Rauchtest-Abschnitt | Backend 3.8 |
| W8 | 3.8 Frontend | Backend 3.9 |
| W9 | 3.9 Frontend und Rauchtest-Abschnitt | – |
| W10 | 3.10 | – |

Der Rauchtest-**Lauf** (Docker-Build, `scripts/smoke/run-isolated.ps1`) findet nur statt, wenn gerade kein Backend-Auftrag Quelldateien ändert (Regel (c) in `AGENTS.md`); der Abschnitt im Skript darf vorher geschrieben werden. Wer das nicht einhalten will, fährt die Wellen seriell (zusätzlich etwa die Dauer der Frontend-Aufträge). Kritische Reihenfolge: 3.1 → 3.3 → 3.5 → 3.6/3.7 → 3.9 → 3.10; 3.2, 3.4 und 3.8 sind kleine Anhänge ihrer Muster.

## Konfliktstellen (deshalb keine weitere Parallelität)

- **Migrationen:** `V11` (3.1), `V12` (3.3), `V13` (3.5) in dieser Reihenfolge, Nummern fest vorab vergeben (V3 bleibt die bekannte Lücke aus E2); die Stories 3.2, 3.4 und 3.6 bis 3.10 brauchen keine Migration (die `RESTRICT`-Fremdschlüssel aus V12/V13 tragen die Blockaden).
- **Sprachdatei `de.json`:** alle UI-Stories ergänzen Schlüssel (Vorschlag Präfixe `profiles.*`, `qualityElementTypes.*`, `qualityElements.*`, `requiredRatings.*`); der Test „jeder Schlüssel wird genutzt“ trifft Schlüssel, die durch den Umbau in 3.5 (Abschnitt wird Tab) entfallen. Frontend-Aufträge laufen deshalb nie gleichzeitig.
- **Routen:** `HttpServer`, `RouteInventoryTest`, `ExceptionMapper` (3.1 bis 3.9) und das Frontend-Routing (`/profiles/new` vor der Detailroute reservieren); Namen `new`, `.`, `..` bleiben reserviert.
- **`ProfileDetailPage`:** 3.3 legt sie an, 3.5 baut sie zu Tabs um, 3.7 ergänzt den dritten Tab, 3.9 die Löschaktion; `ProfilesPage`: 3.1 (Liste), 3.2 (Umbenennen-Auslöser), 3.3 (Namenslink).
- **E2-Klassen in 3.6:** `CategoryTypeService`, `CategoryService`, `ClientDeletionService`, `ReferenceConflicts`, `ReferenceConflictNotice`, `DeleteEntityAction`, bestehende Slice- und Seitentests (einzige geänderte Erwartung: Schlüssel `profiles` in `counts`).
- **`scripts/smoke/smoke.mjs`:** jede UI-Story fügt einen Abschnitt „US-3.x …“ hinzu, nur dort einsortiert, wo der Folgeschritt den Anmeldezustand vorfindet (Zustand am Abschnittsende im Kommentar); 3.10 ordnet um und passt die E2-Aufräumschritte an (Prüfprofil vor Kategorie und Typen).
- **Glossar** (`strategy.md`): „Notwendige Bewertung“ (`RequiredRating`) mit US-3.7 ergänzen (Aufgabe des Orchestrators beim Commit).

## Begründung des Schnitts

1. Je Entität nach dem E2-Muster: Anlegen/Liste (erste Story je Muster ausführlich, Folgestories schlank), Umbenennen als kleine Folge, Löschen hinter den Stories, die die abhängigen Daten erzeugen.
2. Die Detailseite entsteht mit den Qualitätsmerkmaltypen (3.3), weil sie dort zum ersten Mal gebraucht wird; die Tab-Leiste kommt erst mit der zweiten Facette (3.5), damit es nie einen Tab-Satz mit nur einem Eintrag gibt.
3. Die Blockaden der E2-Löschstories (3.6) stehen vor der Vorschau und dem Löschen von Typ und Prüfprofil, weil sie die Referenzintegrität der neuen Daten gegenüber dem bestehenden Schema schließen; sie sind eine eigene Story, weil sie E2-Verhalten additiv ändern und deshalb eine Regressionsprüfung brauchen.
4. Die Vorschau (3.7) ist bewusst eine eigene große Story: neue abgeleitete Daten, Abnahmefall 5/7/7/10, Leerzustände und Gruppierung; die Berechnung ist eine reine Funktion und braucht kein T3.
5. 3.9 (Prüfprofil löschen) steht nach 3.8, weil die Kaskade Typen und Qualitätsmerkmale voraussetzt, die dann beide vollständig pflegbar sind; ab E4 kommt die Blockade durch Prüfungen als eigene Story.

## Annahmen des Product Owners (korrigierbar)

- Das Prüfschema hat keinen eigenen Namen; „Prüfschema von ‚Klinik Nord‘“ im Anlegen-Formular leitet sich vom Mandantennamen ab (3.1 AC5).
- Ein Qualitätsmerkmal hat keine eigenen Felder; Sofort-Speichern je Zelle der Matrix, Entfernen ohne Dialog (umkehrbar, keine eigenen Daten) – ab E4 mit Bewertungen neu zu bewerten (3.5).
- Bei mehreren gleichzeitigen Blockaden nennt die Antwort zuerst die bisherige Art (Prüfmerkmale/Prüfobjekte), dann die Prüfprofile (3.6 AC4).
- Die Menge der notwendigen Bewertungen hängt nicht vom Vorhandensein der Prüfmerkmale ab (Altsystem); Rückfrage an den Auftraggeber in 3.7.
- Prüfer sehen in E3 weder Prüfprofile noch Vorschau (K6: Lesezugriff für Prüfer kommt mit E4).

## Fragen an `@architect` (max. 8)

1. Adressen und API-Namen (Arbeitsstand: `profiles`, `quality-element-types`, `quality-elements`, `required-ratings`) und die Identität einer Matrixzelle ohne technische IDs (3.5).
2. Tabellenschnitt und zusammengesetzte Schlüssel `V11` bis `V13` (Profil und Typ gleiches Schema/Profil, Qualitätsmerkmal passend zu Zuordnung, Typ, Profil); Eindeutigkeit je Schema (`check_schema_id, name_key`), später ggf. je Mandant (E6).
3. `ReferenceConflict`-Arten `PROFILE` und `QUALITY_ELEMENT`, Zähler `profiles` in `CLIENT_NOT_EMPTY`; Behandlung mehrerer Arten in einer Antwort (3.6 AC4, Arbeitsstand: eine Art je Antwort).
4. Fehlercodes für unbekannte Zuordnung oder fremden Typ beim Setzen (Arbeitsstand 422 `CATEGORY_TYPE_UNKNOWN`/`QUALITY_ELEMENT_TYPE_UNKNOWN`, Muster US-2.23).
5. Lesemodell der Matrix (eine Anfrage je Prüfprofil) und Obergrenzen; Vorschau als reine Funktion über Leseports (T1) oder Sammel-SQL (dann genau eine T3-Methode).
6. Tab-Wahl in der Adresse (3.5 AC1: bleibt beim Neuladen erhalten); bei Abweichung Konflikt dokumentieren.
7. Reihenfolge und Sperre der Profil-Kaskade (Qualitätsmerkmale, Typen, Prüfprofil; Zeilensperre des Prüfprofils) und Wiederverwendung von `Transactions`.
8. Gemeinsamer Wertobjekt-Baustein für Namensregeln (1 bis 100, getrimmt, reserviert), damit Profil und Qualitätsmerkmaltyp nicht eine weitere Kopie von `CategoryName` bekommen.
