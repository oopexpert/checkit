# R9: Sind die Rauchtest-Datenabschnitte voneinander unabhaengig? (Analyse fuer parallelen Lauf)

Stand: Analyse am Code (nur lesend), keine Rauchtest-/Maven-/npm-/Docker-Laeufe. Dauerdaten aus `C:\Users\arnel\AppData\Local\Temp\opencode\orch-smoke-ds.txt` (ein Lauf, `SCOPE: full`: `PHASE Vortest: 8/8 OK, 5 s`, `PHASE Datenbasis: 1/1 OK, 9 s`, `PHASE Datenabschnitte: 346/346 OK, 464 s`, `Ergebnis: 355/355 Schritte OK; Laufzeit 476611 ms.`).

## 1 Fazit

Die Auffassung des Auftraggebers ist **fuer die Datenebene zu etwa zwei Dritteln belegt, als Gesamtaussage widerlegt**:

| Aussage | Befund | Beleg |
|---|---|---|
| "Jeder Abschnitt arbeitet nur auf eigenen benannten Objekten" | **Ueberwiegend ja.** 57 von 90 Praefixen (199 Schritte, 268.9 s) sind **A**: exklusive Mandanten/Pruefungen, keine Vorgaenger. Die Konstanten der Datensaetze sind je Abschnittsdatei exklusiv (Abschnitt 4); von 47 benutzten Pruefungs-Schluesseln (CHECK_IDS/CAPTURE_IDS/INSPECTION_IDS) haengen 43 an genau einem Praefix, 4 an mehreren (layout, begruendungLeer, nichtBewertetFokus, abgeschlossen). | Abschnitt 3, 4 |
| "Die Abschnitte sind voneinander unabhaengig" | **Nein, nicht ueberall.** 32 Praefixe (184.1 s) sind **B** (unabhaengig nur mit Auflage: gekoppelte Folgen, geteilter Mandant mit je eigenen Objekten, Reihenfolge), **1 Praefix ist C**: `E2 admin E1 ` loescht das Konto `emil` und setzt dessen Passwort zurueck, waehrend `Z1 admin ` und `Z1 anna US-Z1.5 ` emil voraussetzen (e1-benutzer.mjs:49-66, z1-zugehoerige.mjs:95-134, z1-pruefer-manager.mjs:26). | Abschnitt 5.1 |
| "Sie lassen sich mit mehreren Prozessen gegen EIN Backend/EINE Datenbank starten" | **Heute nicht ohne Umbau.** `smoke.mjs` startet pro Prozess die Datenbasis-Pruefung (`verify-dataset.mjs`, meldet u. a. neu1 mit Initialpasswort an), `--only` ist ein einzelnes `startsWith`-Praefix ohne Abschnitts-Anmeldung und ueberspringt `US-4.5`; ohne `S.dataPhase` laufen Datenschritte gar nicht. Die Prozesse selbst sind sonst entkoppelt (eigenes Chrome-Profil, zufaelliger Debug-Port, kein gemeinsames Schreibziel). | Abschnitt 7 |
| "Gemeinsame Konten stoeren sich nicht" | **Ja, fuer Sitzungen belegt:** Abmelden/Anmelden betrifft nur das eigene Token (AuthController.java:66-69,95-100; LibraryAuthentication.java:155-157); `revokeUserCliSessions` nur beim Admin-Passwort-Reset (emil). Anmeldesperre (5 Fehlversuche/15 min je Konto) trifft nur falsche Passwoerter; die Datenabschnitte machen keine. | Abschnitt 6 |

Urteilsverteilung (90 Praefixe, 346 Schritte, 463.5 s): **A 57 / B 32 / C 1**.

Erwartete Wanduhrzeit (Rechenmodell, kein Messwert; Formel: max. Last je Worker + 20 s Anlauf, davor einmalig 13 s Vortest/Datenbasis): 3 Worker ca. 175 s (188 s), 4 Worker ca. 136 s (149 s), 6 Worker ca. 98 s (111 s), gegen 477 s seriell. Mit "Gruppen unteilbar" (Vorgabe aus dem Auftrag) bleibt es bei 6 Workern bei 129 s (142 s), weil die Gruppe `checks-ben` allein 109 s dauert. Details Abschnitt 9.

## 2 Zuordnung Praefix, Datei, Konto, Gruppe, Dauer (Auftragspunkt 1)

Quelle der Praefixe: `lib/config.mjs:43-95` (`DATA_SECTIONS`: 42 Eintraege in Zeile 43 plus 48 per `unshift`, zusammen 90). Zuordnung der Schritte aus der Ausgabedatei per **laengstem** passenden Praefix (355 Schritte: 346 Datenabschnitte + 8 Vortest + 1 Datenbasis). Reihenfolge im Lauf = Reihenfolge der `run()`-Aufrufe in `smoke.mjs:95-146`; Spalte "Lauf-Nr." = erste Ausfuehrung. `Gruppe` leer = kein `group` gesetzt; `step()` nimmt dann das Praefix als Gruppe (step.mjs:21), d. h. jede Ausfuehrung meldet neu an. Die Dauer eines Praefixes enthaelt die Abschnittsvorbereitung (Abmelden/Anmelden, `prepareDataSection`, datenbasis.mjs:42-57) im ersten Schritt.

Vortest/Datenbasis (separat): 8 Schritte `vortest.mjs:10-82` = 4522 ms, 1 Schritt `datenbasis.mjs:19` = 8583 ms (Abzug einspielen), zusammen 13105 ms.

| Lauf-Nr. | Praefix | Login | Gruppe | smoke.mjs-Zeile (Funktion) | Datei:Zeilen | Schritte | ms |
|---|---|---|---|---|---|---|---|
| 1 | `E2 admin E1 ` | admin | e2-admin | 97 runManagerUserCreation + 137 runE1Users | e2-manager.mjs:9-28 (runUserCreation) + e1-benutzer.mjs:10-90 | 9 | 10530 |
| 2 | `E2 admin US-2.12 ` | admin | e2-admin | 98 runManager | e2-manager.mjs:47-125 | 5 | 4696 |
| 3 | `E2 admin US-2.35 ` | admin | e2-admin | 98 runManager | e2-manager.mjs:61 | 1 | 310 |
| 4 | `E2 admin US-2.13 ` | admin | e2-admin | 98 runManager | e2-manager.mjs:151-163 | 2 | 1520 |
| 5 | `E2 anna US-2.17 ` | anna | e2-anna | 99 runSchemaCategoriesTypes | e2-kategorien-typen.mjs:18-104 | 7 | 8294 |
| 6 | `E2 anna US-2.18 ` | anna | e2-anna | 99 runSchemaCategoriesTypes | e2-kategorien-typen.mjs:114-128 | 2 | 3486 |
| 7 | `E2 anna US-2.19 ` | anna | e2-anna | 99 runSchemaCategoriesTypes | e2-kategorien-typen.mjs:148-241 | 7 | 7714 |
| 8 | `E2 anna US-2.20 ` | anna | e2-anna | 99 runSchemaCategoriesTypes | e2-kategorien-typen.mjs:251-270 | 2 | 6185 |
| 9 | `E2 admin E2-Demo ` | admin | e2-admin | 100 runDemo | e2-demo.mjs:20 | 1 | 2234 |
| 10 | `E2 anna E2-Demo Reise ` | anna | e2-anna | 100 runDemo | e2-demo.mjs:34-67 | 2 | 7927 |
| 11 | `E2 anna E2-Demo Fertig ` | anna | e2-anna | 100 runDemo | e2-demo.mjs:99-130 | 3 | 7291 |
| 12 | `E2 admin Mandant mit Inhalt ` | admin | e2-admin | 101 runClientContent | e2-mandant-mit-inhalt.mjs:7 | 1 | 1541 |
| 13 | `US-4.6 ` | admin |  | 102 runH | e4-versionierung.mjs:7-38 | 3 | 3202 |
| 14 | `US-4.5 ` | anna |  | 102 runH | e4-versionierung.mjs:59,233 | 1 | 2965 |
| 15 | `US-4.1 ` | anna |  | 102 runH | e4-versionierung.mjs:80-130 | 4 | 8049 |
| 16 | `US-4.3 ` | anna |  | 102 runH | e4-versionierung.mjs:174-218 | 5 | 5540 |
| 17 | `US-4.2 ` | anna |  | 102 runH | e4-versionierung.mjs:267-336 | 4 | 11373 |
| 18 | `US-4.4 ` | anna |  | 102 runH | e4-versionierung.mjs:367-399 | 3 | 9017 |
| 19 | `US-4.17 ` | ben |  | 103 runI | e4-abschluss.mjs:7-239 | 15 | 17184 |
| 20 | `US-4.18 ` | anna |  | 103 runI | e4-abschluss.mjs:256-344 | 6 | 10839 |
| 21 | `US-4.19 ` | ben | checks-ben | 103 runI | e4-abschluss.mjs:381-472 | 6 | 10838 |
| 22 | `US-4.20 ` | ben | checks-ben | 103 runI | e4-abschluss.mjs:522-716 | 7 | 13150 |
| 23 | `US-4.21 ` | ben | checks-ben | 103 runI | e4-abschluss.mjs:754-820 | 2 | 5974 |
| 24 | `C1-US-C1.1 anonym ` | none | c1-anonym | 104 runQ | c1-impressum.mjs:6-55 | 5 | 1565 |
| 25 | `C1-US-C1.2 anonym ` | none | c1-anonym | 104 runQ | c1-impressum.mjs:67-89 | 3 | 1236 |
| 26 | `C1-US-C1.1 angemeldet ` | ben | checks-ben | 104 runQ | c1-impressum.mjs:104 | 1 | 1002 |
| 27 | `I1 ben US-I1.1 ` | ben | checks-ben | 105 runI1Sprache | i1-sprache.mjs:35-166 | 8 | 3707 |
| 28 | `K1 ben US-K1.1 ` | ben | checks-ben | 106 runK1Konto | k1-konto.mjs:49-131 | 7 | 3464 |
| 29 | `UX1 ` | anna |  | 107 runJ + 110 runN | e4-pruefung.mjs:17-26 + e4-zeilenbewertung.mjs:153-174 | 7 | 6504 |
| 30 | `US-4.8 ` | ben | checks-ben | 107 runJ | e4-pruefung.mjs:29-47 | 3 | 3965 |
| 31 | `US-4.11 ` | ben | checks-ben | 107 runJ | e4-pruefung.mjs:62-71 | 2 | 1276 |
| 32 | `US-4.9 ` | ben | checks-ben | 107 runJ | e4-pruefung.mjs:102-121 | 2 | 4535 |
| 33 | `US-4.10 ` | admin |  | 107 runJ | e4-pruefung.mjs:153-172 | 2 | 2512 |
| 34 | `US-4.12 ` | ben | checks-ben | 107 runJ | e4-pruefung.mjs:196 | 1 | 1428 |
| 35 | `US-4.13 ` | ben | checks-ben | 107 runJ | e4-pruefung.mjs:212-250 | 3 | 3574 |
| 36 | `US-4.14 ` | ben | checks-ben | 107 runJ | e4-pruefung.mjs:263-278 | 2 | 2406 |
| 37 | `US-4.15 ` | ben | checks-ben | 107 runJ | e4-pruefung.mjs:305-329 | 2 | 2402 |
| 38 | `US-4.16 ` | ben | checks-ben | 107 runJ | e4-pruefung.mjs:350-378 | 2 | 4195 |
| 39 | `US-4.34 ` | ben | checks-ben | 107 runJ | e4-pruefung.mjs:392-408 | 2 | 2222 |
| 40 | `US-4.31 ` | ben | checks-ben | 108 runL | e4-erfassung-layout.mjs:28-302 | 16 | 21459 |
| 41 | `US-4.35 ` | ben | checks-ben | 108 runL | e4-erfassung-layout.mjs:223 | 1 | 3565 |
| 42 | `US-4.33 ` | ben | checks-ben | 109 runM | e4-auto-senden.mjs:63-78 | 2 | 2437 |
| 43 | `US-4.30a ` | ben | checks-ben | 110 runN | e4-zeilenbewertung.mjs:43-132 | 6 | 6257 |
| 44 | `US-4.30b ` | ben | checks-ben | 111 runO | e4-pruefmerkmal-nicht-bewertet.mjs:47-134 | 5 | 5847 |
| 45 | `US-4.30c ` | ben | checks-ben | 112 runP | e4-pruefobjekt-nicht-bewertet.mjs:93-215 | 6 | 5775 |
| 46 | `US-3.10 Mandantengrenze` | anna | rollen-anna | 113 runR | e3-mandantengrenze.mjs:16-28 | 2 | 2142 |
| 47 | `US-3.6 ` | anna | rollen-anna | 114 runT | e3-profilsperre.mjs:33-71 | 3 | 4204 |
| 48 | `US-3.11 ` | anna | rollen-anna | 115 runU | e3-dezimal.mjs:41-84 | 5 | 5799 |
| 49 | `US-3.9 ` | anna | rollen-anna | 116 runV | e3-profil-loeschen.mjs:38-85 | 4 | 6842 |
| 50 | `US-3.8 ` | anna | rollen-anna | 117 runW | e3-qualitaetstyp-loeschen.mjs:22-56 | 2 | 1929 |
| 51 | `US-3.7 ` | anna | rollen-anna | 118 runX | e3-vorschau.mjs:23-33 | 2 | 3445 |
| 52 | `US-3.5 ` | anna | rollen-anna | 119 runY | e3-matrix.mjs:26-62 | 2 | 4118 |
| 53 | `US-3.4 ` | anna | rollen-anna | 120 runZ1 | e3-typ-umbenennen.mjs:24-40 | 2 | 6081 |
| 54 | `US-3.3 ` | anna | rollen-anna | 121 runZ2 | e3-typ-anlegen.mjs:24-55 | 2 | 3811 |
| 55 | `US-3.10 Reise Erstanlage ` | anna | rollen-anna | 122 runReiseErstanlage | e3-reise-erstanlage.mjs:19-36 | 3 | 4132 |
| 56 | `US-3.10 Reise Haken ` | anna | rollen-anna | 123 runReiseHaken | e3-reise-haken.mjs:22-34 | 2 | 6407 |
| 57 | `US-3.10 Reise Abnahme ` | anna | rollen-anna | 124 runReiseAbnahme | e3-reise-abnahme.mjs:25-43 | 2 | 7902 |
| 58 | `US-3.10 Reise Lesen ` | anna | rollen-anna | 125 runReiseLesen | e3-reise-lesen.mjs:38-142 | 7 | 15767 |
| 59 | `Rollen anna ` | anna | rollen-anna | 126 runS | e3-rollen.mjs:33-56 | 4 | 2584 |
| 60 | `Rollen ben ` | ben |  | 126 runS | e3-rollen.mjs:64-87 | 4 | 1867 |
| 61 | `Rollen admin ` | admin |  | 126 runS | e3-rollen.mjs:96-109 | 3 | 1731 |
| 62 | `US-3.1 ` | anna | rollen-anna | 127 runProfilAnlegen | e3-profil-anlegen.mjs:17-81 | 6 | 8118 |
| 63 | `US-3.2 ` | anna | rollen-anna | 128 runProfilAendern | e3-profil-aendern.mjs:16-45 | 3 | 5249 |
| 64 | `E2 admin US-2.29 ` | admin | e2-admin | 129 runClientDeleteAdmin | e2-mandant-loeschen.mjs:16-77 | 4 | 4288 |
| 65 | `Z1 admin ` | admin | z1-admin | 130 runZ1AssociatesAdmin | z1-zugehoerige.mjs:19-123 | 9 | 7140 |
| 66 | `Z1 mira ` | mira | z1-mira | 131 runZ1AssociateMember | z1-zugehoerige.mjs:144-171 | 5 | 1914 |
| 67 | `Z1 anna US-Z1.5 ` | anna | z1-us-z1-5-anna | 132 runZ1InspectorManager | z1-pruefer-manager.mjs:19-150 | 12 | 13264 |
| 68 | `Z1 toni US-Z1.5 ` | toni | z1-us-z1-5-toni | 133 runZ1InspectorRevokeMember | z1-pruefer-manager.mjs:167 | 1 | 1442 |
| 69 | `Z1 admin US-Z1.6 ` | admin | z1-us-z1-6-admin | 134 runZ1AdminManager | z1-pruefer-manager.mjs:185-246 | 4 | 4913 |
| 70 | `Z1 toni US-Z1.6 ` | toni | z1-us-z1-6-toni | 134 runZ1AdminManager + 135 runZ1RevokedManager | z1-pruefer-manager.mjs:224-271 | 3 | 2841 |
| 71 | `E2 admin US-2.31 ` | admin | e2-admin | 136 runE2Mandanten | e2-mandanten.mjs:12 | 1 | 1357 |
| 72 | `E2 admin US-2.32 ` | admin | e2-admin | 136 runE2Mandanten | e2-mandanten.mjs:25 | 1 | 404 |
| 73 | `E2 admin US-2.34 ` | admin | e2-admin | 136 runE2Mandanten | e2-mandanten.mjs:32 | 1 | 1242 |
| 74 | `E2 admin US-2.33 ` | admin | e2-admin | 136 runE2Mandanten | e2-mandanten.mjs:85-97 | 2 | 1178 |
| 75 | `E2 admin US-2.9 ` | admin | e2-admin | 136 runE2Mandanten | e2-mandanten.mjs:110-189 | 7 | 4586 |
| 76 | `E2 admin US-2.11 ` | admin | e2-admin | 136 runE2Mandanten | e2-mandanten.mjs:205-281 | 7 | 3722 |
| 77 | `E2 anna US-2.29 ` | anna | e2-anna | 138 runClientDeleteAnna | e2-mandant-loeschen.mjs:99 | 1 | 1303 |
| 78 | `E2 anna US-2.25 ` | anna | e2-anna | 139 runSchemaDelete | e2-schema-loeschen.mjs:19-45 | 2 | 5519 |
| 79 | `E2 anna US-2.26 ` | anna | e2-anna | 139 runSchemaDelete | e2-schema-loeschen.mjs:98-158 | 3 | 4911 |
| 80 | `E2 anna US-2.27 ` | anna | e2-anna | 140 runSchemaDeleteFollowup | e2-schema-loeschen.mjs:180-258 | 4 | 9778 |
| 81 | `E2 anna US-2.28 ` | anna | e2-anna | 140 runSchemaDeleteFollowup | e2-schema-loeschen.mjs:295-379 | 4 | 7811 |
| 82 | `E2 anna US-2.15 ` | anna | e2-anna | 141 runPruefer | e2-pruefer.mjs:12-72 | 6 | 5677 |
| 83 | `E2 anna US-2.16 ` | anna | e2-anna | 141 runPruefer | e2-pruefer.mjs:89 | 1 | 2433 |
| 84 | `E2 anna US-2.21 ` | anna | e2-anna | 142 runObjekte | e2-objekte.mjs:30-54 | 3 | 6017 |
| 85 | `E2 anna US-2.22 ` | anna | e2-anna | 142 runObjekte | e2-objekte.mjs:92-110 | 2 | 4222 |
| 86 | `E2 anna US-2.23 ` | anna | e2-anna | 143 runDetail | e2-detail.mjs:53-107 | 5 | 8339 |
| 87 | `E2 anna US-2.24 ` | anna | e2-anna | 143 runDetail | e2-detail.mjs:121-199 | 6 | 10315 |
| 88 | `E2 lena US-2.29 ` | lena | e2-lena | 144 runClientDeleteLena | e2-mandant-loeschen.mjs:112 | 1 | 1267 |
| 89 | `E2 zoe US-2.32 ` | zoe | e2-zoe | 145 runRecentlyUpdated | e2-mandant-loeschen.mjs:128 | 1 | 1392 |
| 90 | `E2 neu1 ` | none | e2-neu1 | 146 runNeu1 | e2-neu1.mjs:13-78 | 6 | 2911 |

Summe: 346 Schritte, 463506 ms (Phase "Datenabschnitte" laut Ausgabedatei 464 s).

Summe je Anmeldegruppe (Gruppe, sonst Praefix als Gruppe; nur Gruppen mit mehr als einem Praefix):

| Gruppe | Login | Praefixe | Schritte | Dauer s |
|---|---|---|---|---|
| checks-ben | ben | 21 | 86 | 109.5 |
| e2-anna | anna | 17 | 60 | 107.2 |
| rollen-anna | anna | 16 | 51 | 88.5 |
| e2-admin | admin | 13 | 42 | 37.6 |
| c1-anonym | none | 2 | 8 | 2.8 |

Die uebrigen 21 Gruppen bestehen aus einem Praefix (Praefix = Gruppe). Wichtig: `group` ist **nur** eine Optimierung der Anmeldung (Wiederverwendung per `alreadyLoggedIn`, datenbasis.mjs:47-51, step.mjs:24-29), **keine Datenabhaengigkeit**; die Gruppen `e2-admin` und `e2-anna` sind im Lauf nicht zusammenhaengend (sie wechseln ab, Lauf-Nr. 3-15 und 69-98 der Segmentliste).

Summe je Startkonto (laut `DATA_SECTIONS`): anna 41 Praefixe/153 Schritte/263,3 s; ben 23/105/128,5 s; admin 18/63/57,1 s; none 3/14/5,7 s; toni 2/4/4,3 s; mira 1/5/1,9 s; lena 1/1/1,3 s; zoe 1/1/1,4 s. (Der Auftrag nannte "1-2" fuer mira/toni/lena/zoe; tatsaechlich toni 2, die anderen 1.)

**Auffaellig:** `step()` sucht den Abschnitt mit `DATA_SECTIONS.find(startsWith)` (step.mjs:20) und nimmt den ERSTEN Treffer, nicht den laengsten. `Z1 admin ` steht vor `Z1 admin US-Z1.6 `: die Schritte `Z1 admin US-Z1.6 ...` laufen im Volllauf unter dem Abschnitt `Z1 admin ` (group `z1-admin`). Fuer die Tabelle gilt der laengste Praefix (wie im Auftrag verlangt).

## 3 Eigene Objekte und Urteil je Praefix (Auftragspunkte 2 und 7)

Urteil: **A** beweisbar unabhaengig (exklusive Objekte, keine Vorgaenger, keine kritische Kontoaenderung); **B** unabhaengig mit Auflage; **C** nicht parallel (zu den genannten Partnern). Grundlage der A-Urteile: (1) Konstantenzaehlung (Abschnitt 4), (2) Risiko-Suchen nach Konto-/Sitzungs-/Loesch-/Zaehleraktionen (Abschnitte 5 und 6), (3) Kommentare "Folgezustand/Position". Kein Abschnittsbody wurde Zeile fuer Zeile gelesen (siehe Abschnitt 11).

| Lauf-Nr. | Praefix | Urteil | Objekte (Mandanten/Pruefungen/Konten; lesend/schreibend) | Beleg / Auflage |
|---|---|---|---|---|
| 1 | `E2 admin E1 ` | **C** | Benutzerliste, neuer Benutzer rauchtest-<Zeit>-<Zufall>, Konto emil (Passwort-Reset + LOESCHEN), Konto anna (Duplikatpruefung), eigenes Konto security_admin | loescht emil (e1-benutzer.mjs:49-66) und setzt emil-Passwort zurueck (:40-42 -> revokeUserCliSessions, LibraryUserAdministration.java:51); emil wird von Z1 admin (z1-zugehoerige.mjs:95,110-134) und Z1 anna US-Z1.5 (z1-pruefer-manager.mjs:26) VORAUSGESETZT |
| 2 | `E2 admin US-2.12 ` | **A** | Mandanten E2_MANAGER.empty/keyboard/doubleClick; dora (als Manager zugeordnet) | E2_MANAGER nur in e2-manager.mjs; dora nur als Kandidat (keine Kontenaenderung); Auswahl filtert per Tippen (:97-100) |
| 3 | `E2 admin US-2.35 ` | **A** | Mandant E2_MANAGER.empty (lesend) | e2-manager.mjs:61 (im Lauf zwischen US-2.12-Schritten) |
| 4 | `E2 admin US-2.13 ` | **A** | Mandant E2_MANAGER.revoke (dora entziehen) | nur hier |
| 5 | `E2 anna US-2.17 ` | **A** | Mandanten E2_SCHEMA.categories (schreibend), E2_SCHEMA.empty (nur Kategorienliste lesend, :19) | Schema Leer wird nur in Teillisten GELESEN (kategorien-typen.mjs:19,149; objekte.mjs:4,7), nirgends beschrieben |
| 6 | `E2 anna US-2.18 ` | **B** | Mandant E2_SCHEMA.change (Kategorien Quelle/Ziel) | Mandant `Schema Aendern` auch in US-2.20 und US-2.22 (je eigene Objekte/Teillisten); Zaehler/Uebersichten nicht Zeile fuer Zeile geprueft |
| 7 | `E2 anna US-2.19 ` | **A** | Mandanten E2_SCHEMA.types (schreibend), .empty (Typenliste lesend, :149) | wie US-2.17 |
| 8 | `E2 anna US-2.20 ` | **B** | Mandant E2_SCHEMA.change (Einheit Aendern/Leeren, Typ Ziel) | wie US-2.18 |
| 9 | `E2 admin E2-Demo ` | **B** | Mandant E2_DEMO.empty (anna als Manager zuordnen) | Kette: anna-Schritte `Reise` setzen die Zuordnung voraus (e2-demo.mjs:4 "gekoppelt"; README Z.276-277) |
| 10 | `E2 anna E2-Demo Reise ` | **B** | Mandant E2_DEMO.empty (Demo Leer): legt Schema an | Kette nach E2 admin E2-Demo (anna muss zugeordnet sein) |
| 11 | `E2 anna E2-Demo Fertig ` | **B** | Mandant E2_DEMO.ready (Demo Fertig) | e2-demo.mjs:4: drei anna-Schritte gekoppelt |
| 12 | `E2 admin Mandant mit Inhalt ` | **A** | Klinik Nord (lesend; UI-Zaehlung gegen API, :8-16) | Dialog per Escape geschlossen; keine Schreibzugriffe; Klinik Nord in keinem Abschnitt veraendert |
| 13 | `US-4.6 ` | **B** | Mandant FREIGABE.allesLoeschen (paths.mjs:27, nur dort referenziert); Mandantenliste | loescht Mandant; prueft Abwesenheit der eigenen Zeile (e4-versionierung.mjs:45); teilt die globale Mandantenliste (Klickverschiebung, siehe Abschnitt 5.4) |
| 14 | `US-4.5 ` | **B** | Mandant FREIGABE.loeschen (Freigabe Loeschen), freigegebenes Profil `release` | teilt Mandant mit US-4.3 (anderes Profil `draft`); Kommentar e4-versionierung.mjs:159-161 "Reihenfolge unerheblich"; Schritt laeuft nur bei `!onlyPrefix` (e4-versionierung.mjs:232, step.mjs:12) -> mit --only 0 Schritte |
| 15 | `US-4.1 ` | **A** | Mandant FREIGABE.erst | FREIGABE.erst nur in e4-versionierung.mjs (Zaehlung Abschnitt 4); kein Vorgaenger |
| 16 | `US-4.3 ` | **B** | Mandant FREIGABE.loeschen: Profil `draft` (loeschen + neu anlegen) | teilt Mandant mit US-4.5 (e4-versionierung.mjs:159-161); beide in EINEM Worker |
| 17 | `US-4.2 ` | **A** | Mandant FREIGABE.aendern; zweite Sitzung cora (apiSession, :307) | cora nur als zusaetzliche Sitzung (kein Konto-Eingriff); Mandant exklusiv |
| 18 | `US-4.4 ` | **A** | Mandant FREIGABE.profile (schreibend per API :382,:389) und FREIGABE.fremd (nur lesend) | FREIGABE.fremd wird nur gelesen (e3-mandantengrenze.mjs, e2-neu1.mjs: nur Abwesenheitspruefung); keine Schreibzugriffe anderer Abschnitte |
| 19 | `US-4.17 ` | **A** | Mandant Abschluss: Pruefungen luecken, komplett, leer, doppelklick, parallel (schreibend), abgeschlossen (lesend) | je Pruefung eigener Schluessel (Zaehlung Abschnitt 4); `abgeschlossen` wird von 4.17/4.18/4.19 nur gelesen (e4-abschluss.mjs:69-115,258-263,383-388); Kontowechsel im Abschnitt per K.inspectLogin (paths.mjs:16) |
| 20 | `US-4.18 ` | **A** | Mandant Abschluss: wiederoeffnen, bereitsOffen (schreibend), abgeschlossen (lesend) | e4-abschluss.mjs:249-251 Voraussetzung "Datenbasis frisch"; sonst eigene Pruefungen |
| 21 | `US-4.19 ` | **A** | Mandant Abschluss: loeschenPruefer, loeschenManager, schonGeloescht (loeschend), abgeschlossen (lesend/403) | e4-abschluss.mjs:364-367; Listenpruefung nur per href der eigenen Pruefung (:446) |
| 22 | `US-4.20 ` | **A** | Mandant Abschluss: netzAus, neuladen, sitzung, abgelehnt, ohneSpeicher, abschlussOffline; IndexedDB des Browserprofils | Sitzungsablauf per POST /api/auth/logout mit EIGENEM Cookie (e4-abschluss.mjs:634-638) -> beendet nur das eigene Token; Browser-lokale Entwuerfe (:640,:662) haengen am Profil des Workers |
| 23 | `US-4.21 ` | **A** | legt eigene Pruefung in Abschluss an und loescht sie per anna-API (e4-abschluss.mjs:750) | eigenes, kurzlebiges Objekt; setzt K.* ausserhalb von step() (:840-844) |
| 24 | `C1-US-C1.1 anonym ` | **A** | keine Serverdaten (abgemeldet, Impressum) | c1-impressum.mjs:5-6,65-66: ohne Datenaenderung; Start abgemeldet |
| 25 | `C1-US-C1.2 anonym ` | **A** | keine Serverdaten | c1-impressum.mjs:65-66; Zeile 98 stellt Anmeldeseite fuer Folgeschritt her, prepareDataSection (datenbasis.mjs:42-57) macht das ohnehin selbst |
| 26 | `C1-US-C1.1 angemeldet ` | **A** | Konto ben, Seite /account | c1-impressum.mjs:5: startet als ben, keine Datenaenderung |
| 27 | `I1 ben US-I1.1 ` | **A** | nur localStorage `checkit.language` des eigenen Browsers | i1-sprache.mjs:1-2 (keine Serverdaten), Aufraeumschritt :166 stellt Deutsch her |
| 28 | `K1 ben US-K1.1 ` | **B** | nur localStorage, Konto ben | schwache Auflage: k1-konto.mjs:4 nennt "Startzustand ... Endzustand des I1-Abschnitts", Schritte oeffnen aber ihre Seite selbst (Z.4-5); empfohlen im Worker hinter I1 |
| 29 | `UX1 ` | **B** | Teil 1: keine Daten (Ruecklinks, anna); Teil 2: Erfassung begruendungLeer + nichtBewertetFokus (lesend, lokale Eingaben) | Teil 2 liest Pruefungen von US-4.30a/4.30b (e4-zeilenbewertung.mjs:153,175-184); Praefix tritt an zwei Lauf-Positionen auf (Nr. 32 und 48) |
| 30 | `US-4.8 ` | **A** | Mandant Pruefung Anzeige (lesend) | K.inspectionClientPath (e4-abschluss.mjs:840) wird immer gesetzt |
| 31 | `US-4.11 ` | **A** | Mandant Pruefung Anzeige (lesend) | e4-pruefung.mjs:82-85 |
| 32 | `US-4.9 ` | **A** | Mandant Pruefung Beginnen: legt Pruefung an; cora (loginAs :127) | e4-pruefung.mjs:82-85: verbraucht nur "Pruefung Beginnen" |
| 33 | `US-4.10 ` | **B** | Mandant Pruefung Loeschen (Admin loescht Mandant) | Mandantenliste des Admin (Klickverschiebung); sonst exklusiv (e4-pruefung.mjs:84) |
| 34 | `US-4.12 ` | **A** | Erfassung-Pruefung CAPTURE_IDS.api | Pruefung exklusiv je Schluessel (Zaehlung Abschnitt 4) |
| 35 | `US-4.13 ` | **A** | Erfassung-Pruefung dezimal | exklusiv |
| 36 | `US-4.14 ` | **A** | Erfassung: sammelBestand, sammelTypisch | exklusiv |
| 37 | `US-4.15 ` | **A** | Erfassung: begruendung, eingabe0 | exklusiv |
| 38 | `US-4.16 ` | **A** | Erfassung: fortschritt, fremd; Kontowechsel cora (:379) | e4-pruefung.mjs:300-301: Kontowechsel explizit, Folgeabschnitte bereiten sich selbst vor |
| 39 | `US-4.34 ` | **A** | Konto ben, 320 px (Logout/Login :416) | keine geteilte Pruefungs-Konstante gefunden (Zaehlung Abschnitt 4); Tiefenlesung nicht erfolgt |
| 40 | `US-4.31 ` | **B** | Erfassung: layout, toast, offline, layoutError (schreibend) | im Lauf mit US-4.35 verschraenkt (Lauf-Nr. 43-45); Schrittfolge toast/WC 10 gekoppelt (e4-erfassung-layout.mjs:143,272-273,300-301); `layout` auch in US-4.35 (:233-249) |
| 41 | `US-4.35 ` | **B** | Erfassung: layout (:233-249) | Pruefung `layout` gemeinsam mit US-4.31 (CAPTURE_IDS.layout: 29,38,112 und 233,237,249) |
| 42 | `US-4.33 ` | **A** | Erfassung: autoSenden, fruehesNetz | e4-auto-senden.mjs:61-62: eigenstaendige Pruefungen |
| 43 | `US-4.30a ` | **B** | Erfassung: nichtBewertet, allesOk, bewertetZurueck (schreibend); begruendungLeer, error/layout/focus (lesend) | `begruendungLeer` wird auch von UX1 gelesen (e4-zeilenbewertung.mjs:154-168); UX1 im selben Worker |
| 44 | `US-4.30b ` | **B** | Erfassung: pruefmerkmal, zurueck (schreibend); nichtBewertetFokus (:135, lesend) | `nichtBewertetFokus` auch in UX1; UX1 im selben Worker |
| 45 | `US-4.30c ` | **A** | Erfassung: pruefobjektDialogAbbrechen, -Leer, -Speichern, -Reaktivieren, -Zusammenfassung, -Layout | e4-pruefobjekt-nicht-bewertet.mjs:88-92: jedes Setzen eigene Pruefung |
| 46 | `US-3.10 Mandantengrenze` | **A** | Klinik Nord (lesend), FREIGABE.fremd (lesend) | e3-mandantengrenze.mjs:35-36: keine Daten geaendert; Klinik Nord wird in keinem Abschnitt veraendert (Suche "Klinik Nord\|klinikNord": nur e2-mandanten, e2-mandant-mit-inhalt, e3-mandantengrenze, e3-rollen, lesend) |
| 47 | `US-3.6 ` | **A** | Mandant PROFILE_SPERRE (nur lesend) | dataset/profilkette.mjs-Zweck "nur lesend"; PROFILE_SPERRE nur in dieser Datei |
| 48 | `US-3.11 ` | **A** | Mandant PROFILE_DEZIMAL (verbraucht Pruefobjekt A/B) | PROFILE_DEZIMAL nur hier; Schritt 3 setzt Schritt 2 voraus (e3-dezimal.mjs:11,69) = innerhalb des Praefixes |
| 49 | `US-3.9 ` | **A** | Mandant PROFILE_LOESCHEN | nur hier; Kette Schritt 2 -> 3 innerhalb (e3-profil-loeschen.mjs:13,71) |
| 50 | `US-3.8 ` | **A** | Mandant PROFILE_TYP_LOESCHEN | nur hier; Z.50: Schritt liest Seitenzustand des Vorschritts (innerhalb des Praefixes) |
| 51 | `US-3.7 ` | **A** | Mandant PROFILE_VORSCHAU | nur hier |
| 52 | `US-3.5 ` | **A** | Mandant PROFILE_MATRIX | nur hier; e3-matrix.mjs:13 "Matrix Konflikt VERBRAUCHT" |
| 53 | `US-3.4 ` | **A** | Mandant PROFILE_TYP_UMBENENNEN | nur hier |
| 54 | `US-3.3 ` | **A** | Mandant PROFILE_DETAIL | nur hier; e3-typ-anlegen.mjs:11-12 |
| 55 | `US-3.10 Reise Erstanlage ` | **A** | Mandant PROFILE_REISE.nameFirst | je Reise eigener Mandant (nameFirst/nameHooks/nameAcceptance/nameJourney, Zaehlung Abschnitt 4); e3-reise-erstanlage.mjs:6-7 |
| 56 | `US-3.10 Reise Haken ` | **A** | Mandant PROFILE_REISE.nameHooks | e3-reise-haken.mjs:5-6 |
| 57 | `US-3.10 Reise Abnahme ` | **A** | Mandant PROFILE_REISE.nameAcceptance | e3-reise-abnahme.mjs:6-7 |
| 58 | `US-3.10 Reise Lesen ` | **A** | Mandant PROFILE_REISE.nameJourney (lesend) | e3-reise-lesen.mjs:6-7: "keine Daten verbraucht" |
| 59 | `Rollen anna ` | **A** | Klinik Nord (lesend) | e3-rollen.mjs:6: "legt nichts an, veraendert nichts" |
| 60 | `Rollen ben ` | **A** | Klinik Nord (lesend) | e3-rollen.mjs:6 |
| 61 | `Rollen admin ` | **A** | Benutzerliste (lesend: Zeile anna, :111) | nur Zeile `anna` geprueft, keine Gesamtzahl |
| 62 | `US-3.1 ` | **A** | Mandanten PROFILE_ANLEGEN.nameEmpty (lesend), nameCreate, nameForm (verbrauchen Profil) | dataset/profilanlegen.mjs-Zwecke; Mandanten exklusiv |
| 63 | `US-3.2 ` | **A** | Mandant PROFILE_ANLEGEN.nameChange | e3-profil-aendern.mjs:60-61 |
| 64 | `E2 admin US-2.29 ` | **B** | Mandanten E2_LOESCHEN.noContent (Loeschen Leer, wird geloescht) und .content | Kette admin -> anna -> lena (README Z.266 "Reihenfolge erforderlich"; e2-mandant-loeschen.mjs:99-104,116) |
| 65 | `Z1 admin ` | **B** | Mandanten Z1_ZUGEHOERIGE.view/assign/revoke/empty; Konten dora (zuordnen), emil (entziehen, MUSS existieren) | muss VOR E2 admin E1 laufen (emil, z1-zugehoerige.mjs:95,110-134); sonst exklusiv (Z1_ZUGEHOERIGE nur hier) |
| 66 | `Z1 mira ` | **A** | Mandant Z1_ZUGEHOERIGE.associateOnly (lesend, mira) | mira nur hier; lesend |
| 67 | `Z1 anna US-Z1.5 ` | **B** | Mandanten Z1_PRUEFER.assign/noAssociates/allAssigned/revoke; Konten dora, emil (Kandidaten, :26) | Kandidatenliste erwartet exakt dora\|emil (z1-pruefer-manager.mjs:26) -> vor E2 admin E1; `revoke`-Mandant wird danach von Z1 toni US-Z1.5 gelesen |
| 68 | `Z1 toni US-Z1.5 ` | **B** | Mandant Z1_PRUEFER.revoke (lesend aus Sicht toni) | setzt Entzug aus Z1 anna US-Z1.5 voraus (z1-pruefer-manager.mjs:116-143 -> 167-178) |
| 69 | `Z1 admin US-Z1.6 ` | **B** | Mandanten Z1_PRUEFER.promotion/managerRevoke (Rollenaenderung an toni) | Kette admin <-> toni abwechselnd (Lauf-Nr. 74-77); im Lauf wird der Praefix per `find` dem Abschnitt `Z1 admin ` zugeordnet (step.mjs:20) |
| 70 | `Z1 toni US-Z1.6 ` | **B** | Mandanten Z1_PRUEFER.promotion/managerRevoke (Sicht toni) | setzt Befoerderung/Entzug des Admin-Schritts voraus (z1-pruefer-manager.mjs:224,235,271) |
| 71 | `E2 admin US-2.31 ` | **A** | Navigation/Darstellung (lesend) | e2-mandanten.mjs:12; keine Objekte |
| 72 | `E2 admin US-2.32 ` | **A** | Navigation/Darstellung (lesend) | e2-mandanten.mjs:25 |
| 73 | `E2 admin US-2.34 ` | **A** | Navigationssymbole (lesend) | e2-mandanten.mjs:32-38 |
| 74 | `E2 admin US-2.33 ` | **A** | Hover/Kontrast eines Links (lesend) | e2-mandanten.mjs:92-105 |
| 75 | `E2 admin US-2.9 ` | **B** | legt E2_MANDANTEN.createUmlaut/createDoubleClick/createLong an; liest Klinik Nord (:137-145) | Mandantenliste wird von anderen Admin-Abschnitten veraendert (US-4.6, US-4.10, US-2.29 loeschen); E2_MANDANTEN nur hier (Zaehlung Abschnitt 4) |
| 76 | `E2 admin US-2.11 ` | **B** | Mandanten E2_MANDANTEN.spelling/doubleClick/conflict (umbenennen); Klinik Nord (lesend :228-240) | wie US-2.9 (Mandantenliste); Versionskonflikt per API mit eigener Sitzung (:262) |
| 77 | `E2 anna US-2.29 ` | **B** | E2_LOESCHEN.content/noContent (lesend, Sicht von anna) | setzt Loeschung durch E2 admin US-2.29 voraus (e2-mandant-loeschen.mjs:102-104) |
| 78 | `E2 anna US-2.25 ` | **B** | Mandant E2_LOESCHEN.schema (LZ-Objekte) | Mandant `Schema Loeschen` gemeinsam mit US-2.26..2.28; eigene Objekte je Praefix (LZ/LO/LK/LT), gekoppelte Folgen (e2-schema-loeschen.mjs:12-13,156) |
| 79 | `E2 anna US-2.26 ` | **B** | Mandant E2_LOESCHEN.schema (LO-Objekte) | wie US-2.25 |
| 80 | `E2 anna US-2.27 ` | **B** | Mandant E2_LOESCHEN.schema (LK-Objekte); API-Loeschung per eigener Sitzung (:247) | wie US-2.25 |
| 81 | `E2 anna US-2.28 ` | **B** | Mandant E2_LOESCHEN.schema (LT-Objekte) | wie US-2.25 |
| 82 | `E2 anna US-2.15 ` | **A** | Mandanten E2_PRUEFER.view/assign (dora als Zugehoerige, wird Pruefer) | E2_PRUEFER nur hier; dora nur Kandidat |
| 83 | `E2 anna US-2.16 ` | **A** | Mandant E2_PRUEFER.revoke | nur hier |
| 84 | `E2 anna US-2.21 ` | **A** | Mandanten E2_SCHEMA.objects (schreibend), .empty (Pruefobjektliste lesend) | e2-objekte.mjs:4,7 |
| 85 | `E2 anna US-2.22 ` | **B** | Mandant E2_SCHEMA.change (objekt schreibweise, Quelle/Ziel) | wie US-2.18 (`Schema Aendern`) |
| 86 | `E2 anna US-2.23 ` | **B** | Mandant E2_SCHEMA.detail (assign/weight) | Mandant `Schema Detail` gemeinsam mit US-2.24; eigene Kategorien/Typen; im selben Worker |
| 87 | `E2 anna US-2.24 ` | **B** | Mandant E2_SCHEMA.detail (unitCreate/Change/Remove/Error) | wie US-2.23 |
| 88 | `E2 lena US-2.29 ` | **B** | E2_LOESCHEN.noContent (Konto lena, nur dort Managerin: dataset/e2loeschen.mjs) | setzt Loeschung voraus (e2-mandant-loeschen.mjs:116) |
| 89 | `E2 zoe US-2.32 ` | **A** | Mandant E2_ZULETZT (zoe einzige Managerin; Zaehlung: E2_ZULETZT nur in dieser Datei) | e2-mandant-loeschen.mjs:131-138: Eintraege dieses einen Mandanten; lesend |
| 90 | `E2 neu1 ` | **A** | Konto neu1, Mandant E2_MANAGER.login | s. oben; Start abgemeldet (config.mjs:91-92, e2-neu1.mjs:12) |

Summen: A 57 Praefixe/199 Schritte/268.9 s; B 32/138/184.1 s; C 1/9/10.5 s.

**Muessen zusammen und in Reihenfolge laufen (unteilbare Einheiten, Reihenfolge wie `smoke.mjs`):**

| Einheit | Praefixe in Reihenfolge | Grund | Dauer s |
|---|---|---|---|
| EMIL-KETTE | `Z1 admin ` (130) -> `Z1 anna US-Z1.5 ` (132) -> `Z1 toni US-Z1.5 ` (133) -> `E2 admin E1 ` (97 + 137) | emil muss existieren, bis die Z1-Abschnitte fertig sind | 32,4 |
| Z1.6 | `Z1 admin US-Z1.6 ` <-> `Z1 toni US-Z1.6 ` (abwechselnd, Segmente 74-77) | Befoerderung/Entzug, toni sieht Folgen | 7,8 |
| US-2.29 | `E2 admin US-2.29 ` -> `E2 anna US-2.29 ` -> `E2 lena US-2.29 ` | README Z.266: Reihenfolge erforderlich | 6,9 |
| DEMO | `E2 admin E2-Demo ` -> `E2 anna E2-Demo Reise ` -> `E2 anna E2-Demo Fertig ` | anna wird erst im Admin-Schritt zugeordnet; e2-demo.mjs:4 | 17,5 |
| LAYOUT | `US-4.31 ` + `US-4.35 ` (verschraenkt) | Pruefung `layout` gemeinsam; Schrittfolge toast | 25,0 |
| ZEILE | `US-4.30a ` + `US-4.30b ` + `UX1 ` | begruendungLeer / nichtBewertetFokus gemeinsam gelesen | 18,6 |
| SCHEMA-LOESCHEN | `E2 anna US-2.25 ` .. `2.28 ` | gleicher Mandant `Schema Loeschen`, gekoppelte Folgen (vorsichtige Zusammenlegung, nicht bewiesen noetig) | 28,0 |
| SCHEMA-DETAIL | `E2 anna US-2.23 ` + `2.24 ` | Mandant `Schema Detail` (vorsichtig) | 18,7 |
| SCHEMA-AENDERN | `E2 anna US-2.18 `, `2.20 `, `2.22 ` | Mandant `Schema Aendern` (3 Teillisten; vorsichtig) | 13,9 |
| FREIGABE-LOESCHEN | `US-4.3 ` + `US-4.5 ` | Mandant `Freigabe Loeschen` | 8,5 |
| SPRACHE | `I1 ben US-I1.1 ` -> `K1 ben US-K1.1 ` | schwache Auflage (Kommentar k1-konto.mjs:4) | 7,2 |

Die Schema-Einheiten (SCHEMA-LOESCHEN/-DETAIL/-AENDERN) sind **vorsichtige** Zusammenlegungen: gleicher Mandant, aber je Praefix eigene benannte Objekte; ob sie auch getrennt laufen, ist nur per Wiederholungslauf belegbar (Abschnitt 10). Die harten Ketten (EMIL, Z1.6, US-2.29, DEMO, LAYOUT, ZEILE) folgen aus Code/Kommentaren.

## 4 Konstantenzaehlung `dataset/schema.mjs` (Beleg fuer "exklusiv")

Methode: je Konstante die Abschnittsdateien, in denen sie aus `../dataset.mjs` importiert bzw. aus `ctx` destrukturiert UND ausserhalb der Deklaration benutzt wird (Skript unter `%TEMP%\r9`, 36 Abschnittsdateien ohne `vortest`/`datenbasis`). `schema.mjs` selbst wird nur von `dataset/abschluss.mjs`, `basis.mjs`, `erfassung.mjs`, `pruefung.mjs` importiert, von keiner Abschnittsdatei direkt.

| Konstante (schema.mjs) | Abschnittsdateien | Dateien (nur wenn mehr als 1) |
|---|---|---|
| `category` | 1 | e4-versionierung.mjs |
| `profile` | 3 | e3-mandantengrenze.mjs, e4-abschluss.mjs, e4-pruefung.mjs |
| `sinkType` | 2 | e4-abschluss.mjs, e4-versionierung.mjs |
| `doorType` | 1 | e4-abschluss.mjs |
| `draftProfile` | 1 | e4-pruefung.mjs |
| `captureType` | 6 | e4-auto-senden.mjs, e4-erfassung-layout.mjs, e4-pruefmerkmal-nicht-bewertet.mjs, e4-pruefobjekt-nicht-bewertet.mjs, e4-pruefung.mjs, e4-zeilenbewertung.mjs |
| `wc2Unit` | 8 | e4-abschluss.mjs, e4-auto-senden.mjs, e4-erfassung-layout.mjs, e4-pruefmerkmal-nicht-bewertet.mjs, e4-pruefobjekt-nicht-bewertet.mjs, e4-pruefung.mjs, e4-versionierung.mjs, e4-zeilenbewertung.mjs |
| `wc10Unit` | 4 | e4-abschluss.mjs, e4-erfassung-layout.mjs, e4-pruefobjekt-nicht-bewertet.mjs, e4-pruefung.mjs |
| `visuallyCleanQuality` | 2 | e4-erfassung-layout.mjs, e4-pruefung.mjs |
| `odorFreeQuality` | 7 | e4-abschluss.mjs, e4-auto-senden.mjs, e4-erfassung-layout.mjs, e4-pruefmerkmal-nicht-bewertet.mjs, e4-pruefobjekt-nicht-bewertet.mjs, e4-pruefung.mjs, e4-zeilenbewertung.mjs |
| `completeQuality` | 3 | e4-abschluss.mjs, e4-erfassung-layout.mjs, e4-pruefung.mjs |
| `checkElementTypes`, `unitsUnderTest`, `qualityElementTypes`, `structure`, `structureWithDraft`, `captureProfile`, `clients` | 0 | in keiner Abschnittsdatei benutzt |

**Einordnung:** Diese Konstanten sind **Namen** (Pruefmerkmaltyp, Pruefobjekt, Qualitaetsmerkmaltyp, Profil), keine Objekte. Dasselbe Schema wird absichtlich in mehreren Mandanten angelegt (schema.mjs:3 "gleiche Namen in Klinik Nord und Abschluss"; Erfassung, Abschluss, Pruefung *, Freigabe *). Eine Mehrfachnutzung des Namens in mehreren Dateien belegt daher **keine** geteilten Objekte. Massgeblich ist der Mandant: die e4-Dateien arbeiten auf den Mandanten `Abschluss` (e4-abschluss.mjs, paths.mjs:4), `Erfassung` (e4-auto-senden.mjs:9, e4-erfassung-layout.mjs:6, e4-pruefmerkmal-nicht-bewertet.mjs:6, e4-pruefobjekt-nicht-bewertet.mjs:6, e4-pruefung.mjs:189, e4-zeilenbewertung.mjs:7,182) und `Pruefung *`. In `Erfassung` und `Abschluss` ist das Objekt die einzelne **Pruefung** (feste ID je Interaktion). Die Pruefungslisten dieser Mandanten werden nur ueber href/ID einzelner Pruefungen gelesen (`checks-list` nur e4-abschluss.mjs:127,333,334,439,446,461 und e4-pruefung.mjs:125-143).

Zaehlung der Objekt-Konstanten der uebrigen Datensaetze (gleiche Methode):

| Konstante | Abschnittsdateien | Ergebnis |
|---|---|---|
| `E2_MANDANTEN`, `E2_MANAGER`, `E2_ZULETZT`, `E2_PRUEFER`, `E2_DEMO`, `Z1_ZUGEHOERIGE`, `Z1_PRUEFER`, `PROFILE_SPERRE`, `PROFILE_DEZIMAL`, `PROFILE_LOESCHEN`, `PROFILE_TYP_LOESCHEN`, `PROFILE_VORSCHAU`, `PROFILE_MATRIX`, `PROFILE_TYP_UMBENENNEN`, `PROFILE_DETAIL`, `INSPECTION_IDS`, `CHECK_IDS` | je 1 | exklusiv je Datei |
| `PROFILE_REISE` | 4 (e3-reise-abnahme/-erstanlage/-haken/-lesen) | je Datei ein eigener Mandant: nameAcceptance / nameFirst / nameHooks / nameJourney |
| `PROFILE_ANLEGEN` | 2 (e3-profil-anlegen, e3-profil-aendern) | nameEmpty/nameCreate/nameForm (3.1) vs. nameChange (3.2) laut dataset/profilanlegen.mjs-Zwecken; Member-Zugriff per Zaehlung nicht aufloesbar (destrukturiert) |
| `E2_LOESCHEN` | 2 | e2-mandant-loeschen.mjs nutzt nur `noContent`, e2-schema-loeschen.mjs nur `schema` und LZ/LO/LK/LT-Objekte: verschiedene Mandanten |
| `E2_SCHEMA` | 3 | e2-kategorien-typen.mjs, e2-objekte.mjs, e2-detail.mjs: **geteilt** sind die Mandanten `Schema Leer` (`empty`; nur lesend in 3 Teillisten: kategorien-typen.mjs:19,149; objekte.mjs:4,7) und `Schema Aendern` (`change`: US-2.18, 2.20, 2.22 mit je eigenen Objekten); `detail` nur e2-detail.mjs |
| `FREIGABE` | 3 (e2-neu1, e3-mandantengrenze, e4-versionierung) | `fremd.name` nur gelesen (e2-neu1: Abwesenheitspruefung); `erst/aendern/loeschen/profile` nur e4-versionierung.mjs |
| `CAPTURE_IDS` | 6 | Schluessel nur in e4-Erfassungsdateien; **Ausnahmen:** `layout` (US-4.31 :29,38,112 und US-4.35 :233,237,249), `begruendungLeer` (US-4.30a :63-75 und UX1 :154-168), `nichtBewertetFokus` (US-4.30b :135 und UX1 :175-184); `offline` in e4-pruefung.mjs:107,109 ist ein Fehltreffer (`offline: false`, Netzwerkemulation) |
| `CHECK_IDS` | 1 (e4-abschluss.mjs) | **Ausnahme:** `abgeschlossen` in US-4.17 (:69,70,73), 4.18 (:258-263), 4.19 (:383-388) nur gelesen/abgelehnt, nicht veraendert (der Treffer bei US-4.20 :716 ist ein Schrittname) |

Gesamt: 43 von 47 benutzten Pruefungs-Schluesseln (CHECK/CAPTURE/INSPECTION) haengen an genau einem Praefix; 4 an zwei bis vier Praefixen (layout, begruendungLeer, nichtBewertetFokus, abgeschlossen); 2 Schluessel sind ungenutzt. Skript `a5.mjs` unter `%TEMP%\r9` (zeilenweise Zuordnung zum letzten `step()`-Praefix, daher naeherungsweise; Dateigrenzen stimmen).

## 5 Abhaengigkeiten zwischen Abschnitten (Auftragspunkt 3)

### 5.1 (a) Zustand frueherer Abschnitte (Treffer Datei:Zeile)

| Abhaengigkeit | Fundstelle | Art |
|---|---|---|
| E2 admin E1 loescht emil; Z1 admin entzieht emil und erwartet ihn als Zugehoerigen | e1-benutzer.mjs:5,28-67 (Reset, Loeschen); z1-zugehoerige.mjs:95,110-134; z1-pruefer-manager.mjs:26 (Kandidaten exakt `dora\|emil`) | **C** gegen Z1 admin, Z1 anna US-Z1.5 |
| Mandant loeschen: admin -> anna -> lena | e2-mandant-loeschen.mjs:54-62,99-104,112-116; README Z.266 | Kette |
| Demo: Admin ordnet anna zu, danach anna-Schritte | e2-demo.mjs:4,20-34; README Z.276-278 | Kette |
| Z1.5: Entzug (anna) vor toni-Sicht | z1-pruefer-manager.mjs:116-143 -> 167-178 | Kette |
| Z1.6: Befoerderung/Entzug (admin) vor toni-Sicht | z1-pruefer-manager.mjs:185-246 / 224,235,271 | Kette |
| US-4.31: toast/WC 10 aufeinander aufbauend; `layout` auch in US-4.35 | e4-erfassung-layout.mjs:143,272-273,300-301,223-249 | Kette (Praefixe verschraenkt) |
| UX1 liest Pruefungen von US-4.30a/b | e4-zeilenbewertung.mjs:153-184; e4-pruefmerkmal-nicht-bewertet.mjs:135 | lesend, lokale Eingaben |
| Innerhalb eines Praefixes: Schritt 3 setzt Schritt 2 voraus | e3-dezimal.mjs:11,69; e3-profil-loeschen.mjs:13,71; e3-qualitaetstyp-loeschen.mjs:50; e2-schema-loeschen.mjs:12-13,156 | intern, bleibt im selben Worker |
| Kommentar "Folgezustand ... naechster Abschnitt erwartet Anmeldeseite" | c1-impressum.mjs:98 | durch `prepareDataSection` ueberholt (datenbasis.mjs:42-57) |
| K-Werte (Pfade) entstehen ausserhalb von `step()` | paths.mjs:4-27 (`installPaths`, smoke.mjs:94, vor allen Abschnitten); e4-abschluss.mjs:840-844 (`K.inspectionClientPath` u. a.) fuer e4-pruefung.mjs:30,49,55 | gilt in jedem Prozess, auch bei Filterung (alle `run()` werden immer aufgerufen, nur `step()` filtert, step.mjs:14-16) |
| Datenbasis frisch | e4-abschluss.mjs:249,364,490,749; e4-pruefung.mjs:82-85,186-188,298-300; e4-erfassung-layout.mjs:25-26 u. a. | jeder Lauf braucht frische Basis (Verbrauch) |

### 5.2 (b) Erster/letzter einer Anmeldegruppe, `S.loggedIn`

Der Mechanismus ist zentral: `step()` ruft `S.prepareDataSection(section, sameGroup)` nur beim Wechsel des Abschnitts (step.mjs:24-29); `prepareDataSection` setzt Netz/Viewport zurueck, navigiert nach `/`, bleibt bei gleicher Gruppe und gleichem Konto angemeldet (`alreadyLoggedIn`), sonst Abmelden und Anmelden (datenbasis.mjs:42-57). Kein Abschnitt verlaesst sich fuer die Anmeldung auf einen Vorgaenger ausser per Kommentar: e3-* "Position ... gleiche Gruppe, keine Neuanmeldung" (e3-dezimal.mjs:96, e3-matrix.mjs:73, e3-profil-aendern.mjs:60, e3-profil-loeschen.mjs:97, e3-profilsperre.mjs:92, e3-qualitaetstyp-loeschen.mjs:61, e3-typ-anlegen.mjs:67, e3-typ-umbenennen.mjs:64, e3-vorschau.mjs:51, e3-reise-*.mjs:5-7, e3-rollen.mjs:115) beschreiben die Wiederverwendung, sind keine Voraussetzung. Schwach: k1-konto.mjs:4 ("Startzustand ben auf /account, Endzustand des I1-Abschnitts"), laut Z.4-5 oeffnet jeder Schritt seine Seite selbst. **Konsequenz:** Ein Worker muss denselben `prepareDataSection`-Mechanismus fahren (nicht `--only`, siehe 7.2); dann ist die Reihenfolge innerhalb einer Gruppe fuer die Anmeldung unerheblich, nur der Zeitgewinn der Wiederverwendung geht bei Trennung verloren (je Trennung ein Abmelden/Anmelden, vermutlich 0,5-1,5 s; nicht gemessen).

### 5.3 (c) Globale Zaehlungen/Listen

Suche in e1-, e2-, e3-rollen, e4-versionierung (`.length`, `clients-count`, `tbody tr`, `Noch keine`, Reihenfolge): **keine Pruefung der Gesamtzahl aller Mandanten oder Benutzer in einem Datenabschnitt.** Gefunden:

| Pruefung | Fundstelle | Reichweite |
|---|---|---|
| "Noch keine Mandanten." | vortest.mjs:82-91 | nur Vortest auf leerer DB (Phase 1) |
| genau 1 Zeile fuer eigenen Namen | e2-mandanten.mjs:168,252 | nur die eigenen Zeilen (`Doppelklick E2`, `Umbenennen Doppelklick Neu`) |
| `managerRows.length === 1` | e2-neu1.mjs:41 | Sicht des Kontos neu1 (nur ein Mandant) |
| genau 3 Eintraege "Zuletzt bearbeitet" | e2-mandant-loeschen.mjs:131-138 | Sicht von zoe, nur Mandant E2_ZULETZT |
| Manager-/Zugehoerigen-/Pruefer-Zaehler | e2-manager.mjs:71,107,128,140,146,155,159,167,174; e2-pruefer.mjs:94; z1-zugehoerige.mjs:29,116 | je eigener Mandant |
| Benutzerliste `some(row ...)` | e1-benutzer.mjs:13,35,64,73; e3-rollen.mjs:111 | einzelne Zeilen (anna, security_admin, emil) |
| Listenzeilen per href/Name | e4-abschluss.mjs:333,446,461; e4-versionierung.mjs:45,121,124,224,300 | einzelne eigene Zeilen |

Die Lehre Z1 (5) ("Gesamtzaehlungen nie pruefen") ist damit im Code eingehalten, soweit gesucht (nicht jede e3-/e4-/z1-Datei wurde nach `.length` durchsucht, siehe Abschnitt 11).

### 5.4 (d) Geteilte Admin-Listen als Stoerquelle (Vermutung, nicht gemessen)

Admin-Abschnitte klicken in der Mandantenliste (`rowFor`, e2-mandanten.mjs:137,232) und lesen die Benutzerliste, waehrend andere Admin-Abschnitte Mandanten anlegen/loeschen (US-2.9, US-2.29 admin, US-4.6, US-4.10) bzw. Benutzer anlegen/loeschen (E1). Der Klick-Helfer misst bei verschobenem Ziel bis zu dreimal neu und schreibt `HINWEIS Layout hat sich vor dem Klick verschoben` (README "Robustheit"; die Ausgabedatei enthaelt solche Hinweise schon im seriellen Lauf). Parallel steigt diese Wahrscheinlichkeit. Paginierung/Sortierung der Listen wurde nicht geprueft. Deshalb sind US-2.9, US-2.11, US-2.29 (admin), US-4.6, US-4.10 als **B** eingestuft.

## 6 Gemeinsame Konten und Sitzungen (Auftragspunkt 4)

| Aktion | Abschnitt | Wirkung auf gleichzeitig angemeldete andere Prozesse | Beleg |
|---|---|---|---|
| Abmelden | alle (`logout`, auth.mjs:8-22) | nur eigenes Token: `auth.logout(cookies.sessionCookie(context))` -> `authentication.revoke(token)` + Thread-Logout; Cookies/CSRF des eigenen Browsers | AuthController.java:95-100; AuthService.java:84-88; LibraryAuthentication.java:155-157 |
| Anmelden | alle | ersetzt nur das Token des eigenen Cookies (`previousToken`); weitere Sitzungen desselben Kontos bleiben | AuthController.java:63-70; docs/workflow/E1-login-benutzer/design.md:31,51 ("andere Sitzungen desselben Benutzers bleiben gueltig") |
| Mehrere Sitzungen je Konto im seriellen Lauf | US-4.17..4.20 | ApiClient-Sitzungen von anna/ben parallel zur Browser-Sitzung des Kontos (e4-abschluss.mjs:230,311,350,411,448,571,605,653): der Fall ist heute schon Alltag | s. Fundstellen |
| Sitzungsablauf erzwingen (`SESSION_EXPIRED`) | US-4.20 `Sitzung abgelaufen` | POST /api/auth/logout mit dem eigenen Browser-Cookie (e4-abschluss.mjs:634-638): nur dieses Token; IndexedDB des eigenen Profils | e4-abschluss.mjs:613-662 |
| Passwortwechsel | nur `Vortest` (admin, vortest.mjs:74-77) und `E2 neu1` (neu1, e2-neu1.mjs:23-28) | kein anderes Konto betroffen; Bibliothek: andere Sitzungen bleiben nach Eigenwechsel gueltig (design.md:31) | s. Fundstellen |
| Admin-Passwort-Reset | `E2 admin E1` fuer **emil** (e1-benutzer.mjs:40-42) | `updateUser` + `revokeUserCliSessions` (LibraryUserAdministration.java:50-51) beendet alle Sitzungen von emil. Kein Rauchtest-Prozess meldet sich als emil an (Suche `accounts.emil`: nur e1-benutzer.mjs:5, z1-zugehoerige.mjs, z1-pruefer-manager.mjs, immer als Datenobjekt) | s. Fundstellen |
| Benutzer anlegen | `E2 admin E1` (rauchtest-<Zeit>-<Zufall>) | Name je Prozess eindeutig (`Date.now` + 3 Zufallsbytes) | e2-manager.mjs:7,28-36 |
| Benutzer loeschen | `E2 admin E1` (emil) | emil als Datenobjekt fuer Z1 (siehe C) | e1-benutzer.mjs:49-66 |
| Rollen-/Zuordnungsaenderungen an Konten | dora (US-2.12/2.13/2.15/2.16, je eigener Mandant), toni (Z1.5/Z1.6), emil (Z1.4), neu1 | betreffen nur Mandantenrollen; Sicht der Konten ausserhalb der Abschnitte wird nicht ausgewertet (Ausnahme emil) | dataset/e2manager.mjs, e2pruefer.mjs, z1*.mjs |
| CSRF-Token | jeder Login/Logout rotiert (`csrf.rotateAndIssue`); Cookie `checkit_csrf` je Browserprofil | je Browser getrennt; Cookie-Verwaltung von `ApiClient` (lib/api.mjs) nicht gelesen | AuthController.java |
| Rechte-Bootstrap | jede Admin-Anmeldung ruft `access.ensureAuthorities()` | AGENTS.md: laeuft auch bei Mandanten-/Zuordnungsaktionen; gleichzeitige Admin-Anmeldungen/Zuordnungen mehrerer Prozesse sind **nicht auf Race-Freiheit geprueft** | AuthService.java:37,67-79 |

**Anmeldesperre/Rate-Limit:** Die Bibliothek sperrt "5 Fehlversuche in 15 min -> 15 min Sperre je Konto" (docs/workflow/E1-login-benutzer/design.md:10); im Anwendungscode gibt es kein eigenes Rate-Limit (Suche `throttl|rate.?limit|lockout|failedAttempt|TOO_MANY` in backend/src/main: nur `TOO_MANY_DECIMALS`). In den Rauchtest-Abschnitten gibt es **keinen** Anmeldeversuch mit falschem Passwort (Suche `falsch|unbekannt|wrong`: einziger Fehlversuch vortest.mjs:17 mit nicht existierendem Namen `unbekannt-smoke`, Phase 1). Parallele Laeufe loesen daher keine Sperre aus; ein kuenftiger Test mit falschem Passwort auf einem Seed-Konto wuerde **alle** Worker dieses Kontos treffen (Auflage fuer neue Abschnitte).

**Datenbasis-Verifikation:** `verify-dataset.mjs` meldet Seed-Konten per API an und nutzt fuer neu1 das **Initialpasswort** (verify-dataset.mjs:17,36). Laeuft sie nach dem Beginn des neu1-Abschnitts (e2-neu1.mjs:13-28 aendert das Passwort), ist sie rot.

## 7 Gemeinsame Ressourcen und Prozessstart (Auftragspunkt 5)

### 7.1 Ressourcen je Prozess

| Ressource | Befund | Beleg |
|---|---|---|
| Laufzustand `S` | Modul-Singleton je Node-Prozess | lib/state.mjs:2-19 |
| Chrome-Profil | `mkdtemp(tmpdir()/checkit-smoke-)` je Prozess, im `finally` geloescht | browser.mjs:326, smoke.mjs:169 |
| Debug-Port | **zufaellig**: `19000 + randomBytes(2).readUInt16BE() % 40000`, keine Pruefung auf Belegung; Kollision zweier Prozesse ca. 1:40000 je Paar (6 Worker: 15 Paare, ca. 0,04 %), Kollision mit fremdem Listener nicht abgefangen | browser.mjs:37,328 |
| Ausgabe/Screenshots | nur stdout; kein Screenshot, keine Datei (Suche `writeFileSync\|screenshot` in lib/sections/smoke.mjs: nur snapshot.mjs fuer Abzug-Metadaten, nicht im Datenlauf) | Suche |
| `localStorage`/IndexedDB | je Browserprofil (Schluessel `checkit.language` in i1-sprache.mjs/k1-konto.mjs, IndexedDB-Entwuerfe in US-4.20) | i1-sprache.mjs:1-2; e4-abschluss.mjs:640,662 |
| Browser-Sprache | `--lang=de-DE` fest | browser.mjs:323,328 |
| Request-Zaehler (`clientDeleteRequests`, `userDeleteRequests` u. a.) | Modul-Arrays je Prozess, gespeist aus den CDP-Ereignissen des EIGENEN Browsers | browser.mjs:45-91 |
| Zufallsnamen/Passwoerter | `rauchtest-<Zeit>-<Zufall>`, `Mg-<Zufall>` je Prozess | e2-manager.mjs:7,32 |
| `newPassword`, Seed-Konten | fest aus `seed-accounts.json` (Seed-Modus) | config.mjs:114-118 |
| Beenden | `finally`: nur eigener Chrome-Baum (`taskkill /PID <S.chrome.pid> /T /F`) und eigenes Profil; **kein** Datenbank-/Stack-Cleanup | smoke.mjs:157-170 |

### 7.2 Ablauf bei `--data-only --basis-restored` (ohne `--only`)

1. **Phase 1 (Vortest):** `vortest.mjs:6` startet den Browser; `inLoginPretest = !onlyPrefix && !dataOnly` = false (vortest.mjs:8); alle Vortest-Schritte kehren in `step()` sofort zurueck (`!onlyPrefix && dataOnly && !dataStep && !Datenbasis`, step.mjs:15; `US-2.9 Leerzustand` zusaetzlich step.mjs:11). Kein Passwortwechsel.
2. **Phase 2 (Datenbasis):** `dataOnly && basisRestored` -> Schritt `Datenbasis: eingespielten Abzug verifizieren` fuehrt `verify-dataset.mjs` aus (datenbasis.mjs:6-17, Zeitlimit 120 s) und setzt erst bei Erfolg `S.dataPhase = true`. Der Abzug wird NICHT erneut eingespielt. Das passiert **pro Prozess**: Worker 2..n wuerden einen bereits veraenderten Zustand pruefen (neu1-Initialpasswort geaendert, Mandanten geloescht) -> rot, und ohne `S.dataPhase` ueberspringt `step()` jeden Datenschritt stillschweigend (step.mjs:16; zusaetzlich ein FAIL-Eintrag `Datenabschnitte uebersprungen`, datenbasis.mjs:59-62).
3. **Phase 3:** alle 90 Praefixe in der Reihenfolge der `run()`-Aufrufe; es gibt **keinen** Filter fuer eine Praefixliste.
4. **`--only <Praefix> --login <Konto>`:** ein Praefix (`name.startsWith(onlyPrefix)`, step.mjs:14), eine einmalige Anmeldung (`loginForPartialRun`, vortest.mjs:7, data.mjs:37-51), **kein** `prepareDataSection` je Abschnitt; Abschnitte mit Kontowechsel funktionieren nur, wenn sie selbst wechseln (K.inspectLogin, loginAs). `US-4.5` liefert 0 Schritte (e4-versionierung.mjs:232 `if (!onlyPrefix)`, step.mjs:12). `Z1 admin ` trifft auch `Z1 admin US-Z1.6 ` (startsWith). Start ohne `SMOKE_ADMIN_START_PASSWORD` ist bei `onlyPrefix` oder `dataOnly && basisRestored` erlaubt (config.mjs:128).
5. **Ende:** `printResults()` (step.mjs:57-68): je Prozess `PHASE ...` (nur ohne `--only`) und `Ergebnis: n/m Schritte OK; Laufzeit ... ms.`, Exitcode 1 bei einem FAIL; keine Aggregation ueber Prozesse.

Fazit: Ein Worker muss ohne `--only` laufen (damit `S.dataPhase`, `prepareDataSection` und Kontowechsel greifen), aber mit einer **Allow-Liste** statt "alle Datenabschnitte" und **ohne** eigene Verifikation.

### 7.3 Neue Argumente (Vorschlag)

| Argument | Zweck |
|---|---|
| `--sections <Liste>` (oder `--sections-file`) | Allow-Liste von DATA_SECTIONS-Praefixen; Filter in `step()` nach **laengstem** Praefix; Reihenfolge bleibt die der `run()`-Aufrufe |
| `--skip-verify` / `--basis-verified` | setzt `S.dataPhase = true` ohne `verify-dataset.mjs` (Verifikation einmal im Starter) |
| `--debug-port <n>` oder freien Port per `listen(0)` bestimmen | Kollisionsfreiheit (browser.mjs:37) |
| `--worker <Name>` | Praefix fuer Ausgabedatei/Zeilen, maschinenlesbare Endzeile (`RESULT worker=... ok=n total=m`) |
| Sonderfall `US-4.5` | `if (!onlyPrefix)` (e4-versionierung.mjs:232) durch Allow-Listen-Logik ersetzen |

## 8 Vortest und Aufbau (Auftragspunkt 6)

- Phase-1-Zustand (Erstanmeldung Administrator mit Startpasswort, Passwortwechsel auf `seed.admin.password`) setzen **nur** die 8 Vortest-Schritte voraus bzw. erzeugen ihn (vortest.mjs:10-82). Alle Datenabschnitte nutzen das Seed-Passwort (`seed-accounts.json`, config.mjs:118) und die Datenbasis (`seed.mjs --admin-changed`, datenbasis.mjs:30); kein Datenabschnitt ruft `ensureAdministrator` mit Startpasswort auf (auth.mjs:45-59 nutzt `newPassword`).
- `E2 neu1` (neu1 Pflichtwechsel, Start abgemeldet, config.mjs:91-92) ist ein eigener Aufbau-Fall, aber unabhaengig vom Admin-Vortest: A.
- Datenbasis (Abzug einspielen, Backend-Neustart, `/api/health`, datenbasis.mjs:19-39; data.mjs:12-35) **stoppt das Backend**; ausserhalb der Parallelisierung, davor einmalig (8,6 s in der Ausgabedatei im Docker-Stack; im Dev-Stack `db-up.ps1 -Fresh -Name basis` + `backend-up.ps1`).
- Vortest (nur Volllauf), Datenbasis und `verify-dataset.mjs` bleiben seriell **vor** den Workern (Summe 13,1 s plus Verifikation; deren Dauer steht nicht separat in der Ausgabedatei).

## 9 Gruppen, Aufteilung auf 3, 4 und 6 Worker (Auftragspunkt 7)

Rechenmodell: Einheiten nach Dauer absteigend (LPT/greedy), jeweils dem am wenigsten belasteten Worker; Wanduhr = max. Summe je Worker + 20 s Anlauf (Klammer: + 13 s Vortest/Datenbasis davor). **Nicht** modelliert: CPU-Konkurrenz (Rechner mit 6 logischen Prozessoren laut `Win32_Processor`), Backend-Pool (HikariCP `MAX_POOL_SIZE = 10`, HikariDatabaseAccess.java:27), Vite-Dev-Server unter mehreren Browsern, zusaetzliche Anmeldungen durch aufgebrochene Gruppen. Die Zeiten stammen aus **einem** Lauf; Schwankung unbekannt.

| Modell | Einheiten | Groesste Einheit | 3 Worker | 4 Worker | 6 Worker |
|---|---|---|---|---|---|
| 1 Gruppen unteilbar (Vorgabe) | 26 (21 Einzelpraefixe, 5 Mehrpraefix-Gruppen) | `checks-ben` 109,5 s | 155,0 s -> **175 s** (188 s) | 116,3 s -> **136 s** (149 s) | 109,5 s -> **129 s** (142 s) |
| 2 harte Ketten + Schema-Einheiten unteilbar | 71 | EMIL-KETTE 32,4 s | 154,6 s -> **175 s** (188 s) | 116,3 s -> **136 s** (149 s) | 77,6 s -> **98 s** (111 s) |
| 3 nur harte Ketten unteilbar | 79 | EMIL-KETTE 32,4 s | 154,6 s -> **175 s** (188 s) | 116,3 s -> **136 s** (149 s) | 77,9 s -> **98 s** (111 s) |

Obergrenze mit unteilbaren Gruppen: `checks-ben` (21 Praefixe, 86 Schritte, 109,5 s), `e2-anna` (17, 60, 107,2 s) und `rollen-anna` (16, 51, 88,5 s) lassen mehr als 4 Worker nicht sinnvoll skalieren. Mit Dateneinheiten (Modell 2/3) skaliert 6 Worker annaehernd linear (463,5 s / 6 = 77,3 s); die Untergrenze je Einheit ist EMIL-KETTE mit 32,4 s. Bei 3 und 4 Workern bestimmt die Gesamtlast (463,5 s / k), nicht die Gruppierung.

**Modell 2, 6 Worker (Beispielverteilung, Last in s; Reihenfolge innerhalb einer Einheit wie `smoke.mjs`):**

| Worker | Last s | Einheiten |
|---|---|---|
| W1 | 77 | LAYOUT (US-4.31+4.35), US-4.20, E2 anna US-2.17, SPRACHE (I1+K1), US-4.21, E2 admin US-2.9, US-4.8, E2 neu1, US-4.15, C1 anonym 1.1, E2 admin US-2.31, US-2.35 |
| W2 | 77 | SCHEMA-DETAIL, SCHEMA-AENDERN, US-4.19, Z1.6, US-3.4, E2 anna US-2.15, US-3.10 Reise Erstanlage, US-3.7, US-4.33, US-3.8, E2 admin Mandant mit Inhalt, E2 admin US-2.32 |
| W3 | 77 | ZEILE (4.30a+4.30b+UX1), US-3.10 Reise Lesen, US-4.4, E2 anna US-2.19, US-3.9, E2 admin US-2.12, US-3.6, E2 admin US-2.11, US-4.14, Rollen ben, E2 admin US-2.13, C1 angemeldet |
| W4 | 78 | DEMO, US-4.17, FREIGABE-LOESCHEN, US-4.1, E2 anna US-2.21, US-4.30c, US-3.5, US-4.6, US-4.10, US-3.10 Mandantengrenze, E2 zoe, E2 admin US-2.33 |
| W5 | 78 | EMIL-KETTE (Z1 admin -> Z1 anna US-Z1.5 -> Z1 toni US-Z1.5 -> E2 admin E1), US-4.18, US-3.10 Reise Abnahme/Haken, US-3.2, US-4.16, US-4.13, E2 anna US-2.16, Z1 mira, US-4.12, E2 admin US-2.34 |
| W6 | 78 | SCHEMA-LOESCHEN, US-4.2, US-3.1, US-2.29-Kette, US-3.11, US-4.9, US-3.3, Rollen anna, US-4.34, Rollen admin, US-4.11, C1 anonym 1.2 |

Zwei Hinweise: (1) `E2 admin E1` (C) steht im Worker der EMIL-KETTE **hinter** den Z1-Abschnitten; alternativ als serieller Nachlauf (10,5 s + 20 s Anlauf) nach dem Join. (2) US-4.17..4.21 und alle `Erfassung`-Pruefungen duerfen auf verschiedene Worker verteilt werden (Beleg Abschnitt 4); `UX1` bleibt hinter 4.30a/4.30b.

**Anteil, der seriell bleiben muss:** Vortest + Datenbasis 13,1 s (2,7 % von 476,6 s) plus Starter-Verifikation und 20 s Anlauf; zusaetzlich 1 C-Praefix (`E2 admin E1`, 10,5 s = 2,2 %) mit Reihenfolge nach Z1 admin und Z1 anna US-Z1.5. Innerhalb der Worker bleiben die genannten Ketten seriell (zusammen ca. 184 s = 40 % der Datenabschnitte, aber nicht gegeneinander). Der **zwingend serielle** Anteil liegt damit unter 10 %; das Wanduhr-Limit setzen Last und Anlauf, nicht die Abhaengigkeiten. Nicht eingerechnet: Wiederverwendungsverlust der Anmeldung (vermutlich je 0,5-1,5 s pro zusaetzlichem Anmelden, bei bis zu ca. 70 Einheiten je Lauf hoechstens einige Sekunden je Worker; Vermutung).

## 10 Empfohlenes Vorgehen und Risiken (Auftragspunkt 8)

### Groesste Risiken (zuerst)

1. **Starter/Argumente fehlen (Code belegt):** pro Prozess `verify-dataset.mjs` (datenbasis.mjs:6-17, neu1-Initialpasswort verify-dataset.mjs:36), `--only` nur einzelnes Praefix ohne Abschnitts-Anmeldung, `US-4.5` entfaellt, `step()` nimmt den ersten statt laengsten Praefix (step.mjs:20). Ohne Umbau scheitert ein Parallelstart oder liefert zu wenige Schritte.
2. **emil (C):** `E2 admin E1` loescht emil; wird der Abschnitt parallel zu `Z1 admin`/`Z1 anna US-Z1.5` gestartet, werden diese rot (z1-zugehoerige.mjs:95,110-134; z1-pruefer-manager.mjs:26). Loesung: Kette im selben Worker, E1 hinten.
3. **Geteilte Admin-Listen und Layout-Verschiebungen (Vermutung):** Mandanten-/Benutzerliste werden von mehreren Admin-Abschnitten veraendert; Klickziele wandern; sporadisch Rot (HINWEIS-Zeilen schon im seriellen Lauf). Unbewiesen: gleichzeitige Admin-Anmeldungen/Zuordnungen und der lazy Rechte-Bootstrap (AuthService.java:37,67-79) im Backend, Pool 10, 6 logische Prozessoren, Vite-Dev-Server unter 6 Browsern.
4. **Gekoppelte Folgen ueber Praefixgrenzen (belegt):** DEMO, US-2.29, Z1.5, Z1.6, LAYOUT, ZEILE; Praefixe teils verschraenkt (US-4.31/4.35, UX1 an zwei Stellen, `E2 admin E1` an zwei Stellen). Bei Filterung nach Praefix gehen Reihenfolge und Zwischenschritte verloren, wenn die Einheiten nicht beisammen bleiben.
5. **Browser-lokaler Zustand und Zufallsport:** IndexedDB-Entwuerfe/localStorage haengen am Worker-Profil (US-4.20 "anna sah keinen lokalen Eintrag", e4-abschluss.mjs:656-662; Sprache i1/k1); die Aufteilung aendert, welche lokalen Daten vorhanden sind. Debug-Port zufaellig ohne Pruefung (browser.mjs:37).

### Was ein Entwickler bauen muss

1. `smoke.mjs`/`lib/config.mjs`/`lib/step.mjs`: `--sections`, `--skip-verify`, `--worker`, `--debug-port` (Abschnitt 7.3); `step()`-Filter mit laengstem Praefix; Sonderfall `US-4.5`; maschinenlesbare Endzeile.
2. Parallel-Starter (PowerShell oder Node): einmal Abzug einspielen + Backend + `verify-dataset.mjs`; dann N Prozesse starten (nur ueber `scripts\dev\run-detached.ps1`, nie `Start-Process`), je Worker eine Ausgabedatei (Einmalnamen); die Einheiten-/Reihenfolgetabelle aus Abschnitt 3 und 9 als Konfiguration neben `config.mjs`, Quelle der Wahrheit bleibt `DATA_SECTIONS`.
3. Konsolidierung: Zeilen `OK|FAIL <Schritt> (<n> ms)` aus allen Dateien vereinigen; `Ergebnis: <ok>/<gesamt> Schritte OK ...` = Summe; Exitcode = Maximum der Worker (0/1/2); `PHASE`-Zeilen je Worker mit Name; `HINWEIS`-Zeilen weiterreichen; Worker ohne Endzeile oder mehr als 7 min ohne `Ergebnis:` = Abbruch.
4. Sicherung: Schrittmenge (355 minus Vortest 8 minus Datenbasis 1 = 346 Datenabschnitts-Schritte) muss **exakt** der des seriellen Laufs entsprechen (Namensliste vergleichen, nicht nur die Zahl).
5. `tools/check-prefixes.mjs` (0 Verstoesse) und TS-Check erweitern: jede Einheit/Allow-Liste nennt nur existierende Praefixe, jedes Praefix liegt in genau einer Einheit.

### Pruefungen, die die Stabilitaet belegen

- 6 Wiederholungen des Parallellaufs mit je frischer Basis (vgl. AGENTS.md "Sporadisches Rot"); Erwartung: jedes Mal 346/346 und identische Schrittmenge; HINWEIS-Zaehlung (Layout-Verschiebung) gegen den seriellen Lauf vergleichen.
- **Gegenprobe der Unabhaengigkeit:** C-Beleg erzwingen (E1 parallel zu Z1 starten: Z1 muss rot werden an z1-pruefer-manager.mjs:26 bzw. z1-zugehoerige.mjs:95-134); Split-Test der Schema-Einheiten (SCHEMA-LOESCHEN auf 4 Worker, 6 Laeufe) zeigt, ob die Zusammenlegung noetig ist.
- Lauf mit absichtlich verfaelschtem Sollwert in einem Nicht-Ketten-Abschnitt: muss genau dort rot werden und das Gesamtergebnis/den Exitcode rot setzen (prueft die Konsolidierung).
- Belastungsmessung: Wanduhr und HINWEIS-Zahl fuer 3/4/6 Worker; Backend-Log (Poolwartezeit, `Rechte-Bootstrap ... Dauer`, AuthService.java:74-76) und CPU waehrend der Laeufe. Empfehlung (Vermutung): mit 3-4 Workern beginnen, da der Rechner 6 logische Prozessoren hat.
- Gleichzeitigen zweiten Start desselben Worker-Satzes verhindern (Abzug-Verbrauch): Starter prueft `scripts\dev\dev-status.ps1` und laesst nur einen Lauf zu.

## 11 Nicht geprueft

- **Kein Abschnittsbody wurde Zeile fuer Zeile gelesen.** Vollstaendig gelesen: smoke.mjs, lib/config.mjs, step.mjs, state.mjs, data.mjs, auth.mjs, paths.mjs, sections/datenbasis.mjs, vortest.mjs, dataset/schema.mjs, dataset.mjs, seed-accounts.json, mehrere dataset/e2*.mjs. Teilweise/gezielt: e1-benutzer, e2-manager, e2-neu1, z1-pruefer-manager (Geruest), e4-versionierung (Anfang/Auszuege), e4-zeilenbewertung (UX1-Teil), i1/k1 (Kopf), README (Anfang, "Volllauf in drei Phasen", "Wann Vortest?"). Alle anderen Urteile (A) beruhen auf Konstantenzaehlung, Suchmustern und Kommentaren.
- Suchmuster fuer globale Zaehlungen (Abschnitt 5.3) wurden nur auf e1-, e2-, e3-rollen, e4-versionierung, e2-neu1, e2-mandant-*, e2-demo angewandt, nicht auf alle e3-/e4-/z1-Dateien.
- Bibliotheksquelle (`oopsecurity`) zu Token/Logout nicht im Quelltext gelesen: belegt nur durch Anwendungscode (`AuthController`, `AuthService`, `LibraryAuthentication`), `docs/workflow/E1-login-benutzer/design.md` und die AGENTS.md der Bibliothek.
- Backend-Nebenlaeufigkeit (lazy Rechte-Bootstrap, Schreibsperre der Bibliothek, Hikari-Pool 10) nicht untersucht; keine Last-/CPU-/Vite-Messung; Wanduhrzeiten sind Rechenmodell aus **einem** Lauf, keine Messung, Schwankung unbekannt.
- Paginierung/Sortierung der Mandanten- und Benutzerliste, `lib/ui.mjs` (Klick-Trefferpruefung), `lib/api.mjs` (Cookie-/CSRF-Verwaltung von `ApiClient`), `seed.mjs`, `snapshot.mjs`, `verify-dataset.mjs` (nur Kopf/Treffer) nicht gelesen.
- Der Verlust durch aufgebrochene Anmeldegruppen (0,5-1,5 s je zusaetzlichem Anmelden) ist Vermutung.
- Ob die Schema-Einheiten (SCHEMA-LOESCHEN/-DETAIL/-AENDERN) getrennt laufen duerfen, ist unbelegt (nur Mandant geteilt, Objekte je Praefix getrennt); Gegenprobe vorgeschlagen.
- Verhalten in `--only`-Teillaeufen gleicht dem Volllauf nur teilweise (AGENTS.md: "Teillauf ersetzt den Volllauf nicht"); keine Rueckschluesse aus Teillaeufen auf Parallelitaet gezogen.
- Hilfsskripte der Analyse liegen unter `%TEMP%\r9` (ausserhalb des Repositories); im Repository wurde nur diese Datei angelegt.
