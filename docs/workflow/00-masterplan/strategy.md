# Strategiebrief CheckIt (Neuaufbau)

Status: Entwurf zur Übergabe an `@product-owner` / `@agile-manager`
Geltungsbereich: Gesamtprodukt (Masterplan). Detailplanung erfolgt je Etappe (siehe `roadmap.md`).

## 1. Kontext

CheckIt ist eine Anwendung zur Qualitätsprüfung im Reinigungsgewerbe. Ein Mandant (z. B. ein Dienstleister bzw. ein Kunde/Objekt eines Dienstleisters) definiert, **was** geprüft wird (Prüfschema), **welche Anforderungen** davon gelten (Prüfprofil) und führt **Prüfungen** durch, deren **Bewertungen** ausgewertet werden.

Dieses Repository ist ein Greenfield-Neuaufbau. Das Altsystem (`../checkit`, Branch `develop`) dient ausschließlich als fachliche Referenz. Es gibt keine Datenmigration und keine produktiven Altdaten. Android-App und REST-Schnittstelle des Altsystems entfallen und werden durch eine responsive Web-Oberfläche ersetzt.

Bekannte Fakten (aus Altsystem-Recherche und `AGENTS.md`):
- Rollen im Altsystem: Administrator (Systemadmin), Manager, Prüfer.
- Fachmodell (siehe Glossar): Mandant besitzt Prüfschemata, Prüfprofile und Prüfungen.
- Fachregeln im Altsystem: Löschen nur mit Referenzintegrität, Namen eindeutig je Elternobjekt, Feldvalidierung mit feldbezogenen Fehlermeldungen (inkl. Min-/Max-Länge), fehlende Bewertungen werden aus Schema × Profil berechnet, Schema kopieren und einseitig abgleichen.
- Excel-Berichte (Qualitätsmerkmale, ausführlicher Bericht) existierten.
- Zielstack und Betriebsform sind vom Auftraggeber entschieden (`AGENTS.md`); sie sind hier nicht Gegenstand der Strategie, nur Randbedingung.

## 2. Zielgruppe und Problem

| Rolle | Aufgabe | Kernproblem heute (Hypothese aus Altsystem) |
|---|---|---|
| Administrator | Betreibt das System, legt Benutzer und Mandanten an | Altsystem an veralteten Stack und eine native App gebunden; Pflege aufwendig |
| Manager | Pflegt je Mandant Schemata und Profile, wertet Prüfungen aus | Prüfvorgaben konsistent halten, Ergebnisse nachvollziehbar auswerten/exportieren |
| Prüfer | Führt Prüfungen vor Ort durch, meist mobil | Bewertungen schnell und fehlerarm erfassen, ohne native App |

Problem: Qualitätsprüfungen im Reinigungsgewerbe müssen vor Ort schnell, vollständig und vergleichbar erfasst werden. Die Vorgaben (was wird mit welchem Gewicht geprüft) müssen pflegbar und nachvollziehbar sein, die Ergebnisse auswertbar. Das Altsystem ist technisch nicht mehr zukunftsfähig; die mobile Erfassung hing an einer eigenen App.

## 3. Nutzenhypothese

Wenn Prüfer Prüfungen in einer responsiven Web-Anwendung auf Smartphone/Tablet durchführen und Manager Vorgaben sowie Auswertungen in derselben Anwendung pflegen, dann
- entfällt die Pflege einer separaten Native-App und einer Schnittstelle,
- werden Prüfungen vollständiger erfasst (die Anwendung zeigt, welche Bewertungen noch fehlen),
- sind Ergebnisse je Mandant nachvollziehbar und exportierbar,
- ist die Anwendung lokal wie beim Kunden leicht zu betreiben.

Dies sind Hypothesen; sie werden an den Erfolgssignalen (Abschnitt 7) überprüft. Es werden bewusst keine Zahlenziele erfunden.

## 4. Domänengrenzen

Zwei fachliche Kontexte mit klarer Verantwortung:

### 4.1 Identität und Zugriff (Identity & Access)
Verantwortung: Wer ist der Benutzer, was darf er? Benutzer, Gruppen, Rollen, Rechte, objektbezogene Berechtigungen, Anmeldung/Sitzung, Schutz des Administratorzugangs, Audit sicherheitsrelevanter Vorgänge.
- Wird vollständig von der Bibliothek oopsecurity bereitgestellt; die Anwendung baut **kein zweites Autorisierungssystem** daneben (kein Cerbos, Active Directory o. Ä.; die finale Rechtepruefung liegt immer in oopsecurity). Fachregeln der Anwendung, wer was delegieren darf, sind Fachlichkeit und erlaubt (Klarstellung Auftraggeber, 2026-12-06).
- Kennt keine Prüfungsfachlichkeit. Der Mandant erscheint hier nur als schützbares Objekt, auf dem Berechtigungen (Manager, Prüfer) vergeben werden (ab E6).

### 4.2 Qualitätsdomäne (Quality)
Verantwortung: Mandanten und deren Prüffachlichkeit.
- **Vorgaben:** Prüfschema (Kategorien, Prüfmerkmaltypen, Prüfobjekte, Prüfmerkmale mit Gewichtung/Standardmenge) und Prüfprofil (Qualitätsmerkmaltypen, Qualitätsmerkmale).
- **Durchführung:** Prüfung mit Bewertungen; Berechnung fehlender Bewertungen aus Schema × Profil.
- **Auswertung:** Ergebnisse und Berichte (Excel).
- Fachliche Querschnittsregeln: Referenzintegrität beim Löschen, Eindeutigkeit von Namen je Elternobjekt, Feldvalidierung mit feldbezogenen Fehlern, Änderungsstempel (Nachvollziehbarkeit). Diese Regeln werden in der Anwendung neu und sauber umgesetzt (kein Code-Transfer aus dem Altprojekt `general`).

### 4.3 Beziehung
Identity & Access entscheidet über Zugriff; Quality fragt dort an („darf dieser Benutzer auf diesem Mandanten Prüfschemata ändern / Prüfungen durchführen?"). Quality speichert keine Benutzer- oder Rechtefachlichkeit. Der Rollenbegriff Manager/Prüfer ist ein Quality-Begriff, der auf Berechtigungen abgebildet wird, nicht umgekehrt.

## 5. Scope

### IN
- Anmeldung, Passwortwechsel beim Erstlogin, Benutzerverwaltung (Administrator).
- Mandanten und deren Stammdaten: Prüfschema (Kategorien, Prüfmerkmaltypen, Prüfobjekte, Gewichtung, Standardmengen), Prüfprofil (Qualitätsmerkmaltypen, Qualitätsmerkmale), Vorschau notwendiger Bewertungen.
- Prüfung durchführen (mobil-first), fehlende Bewertungen sichtbar machen, Menge je Prüfmerkmal und Prüfung erfassen.
- Auswertung und Excel-Export (Qualitätsmerkmale, ausführlicher Bericht).
- Rollen je Mandant (Manager, Prüfer), Prüfschema kopieren und einseitig abgleichen.
- Mehrsprachigkeit von Anfang an (Oberfläche Deutsch, weitere Sprachen ergänzbar).
- Lokaler Betrieb mit Docker Compose; reproduzierbarer Build; Härtung und Packaging (E7).

### OUT
- Datenmigration aus dem Altsystem; Weiterbetrieb der Android-App; die alte REST-Schnittstelle.
- Offline-Betrieb/Synchronisation der mobilen Erfassung (siehe offene Entscheidungen).
- Andere Datenbanken als PostgreSQL (MySQL verworfen).
- Eigene Benutzer-/Rechteverwaltung neben oopsecurity; externe Identity-Provider (SSO/OIDC), solange nicht ausdrücklich gefordert.
- Abrechnung, Vertragsverwaltung, Terminplanung/Einsatzplanung, Foto-/Dateianhänge an Prüfungen (nicht im Altsystem belegt; bei Bedarf eigene Strategiebewertung).
- Produktiver Cloud-Betrieb, Hochverfügbarkeit, Mehr-Instanz-Betrieb (E7 klärt höchstens das Packaging).

## 6. Fachliche Qualitätsziele

- **Bedienbarkeit mobil:** Prüfer können eine Prüfung auf einem Smartphone mit Touch-Bedienung zügig und fehlerarm durchführen; Desktop bleibt für Pflege und Auswertung gut nutzbar. Es gelten die UI/UX-Standards des Projekts (keine technischen IDs in Formularen, verständliche Feldfehler).
- **Sicherheit:** Nur angemeldete Benutzer mit passender Berechtigung greifen auf Mandantendaten zu; Mandanten sind voneinander getrennt. Schutz vor typischen Web-Angriffen bei Anmeldung und Änderungen. Erstanmeldung erzwingt Passwortwechsel.
- **Datenschutz:** Personenbezogene Daten beschränken sich auf Benutzerdaten und das Nötigste; keine Zugangsdaten in Repos/Logs.
- **Nachvollziehbarkeit:** Änderungen an Vorgaben und Prüfungen sind (wer/wann) erkennbar; sicherheitsrelevante Vorgänge sind auditierbar.
- **Datenkonsistenz:** Löschen nur ohne abhängige Daten, Namen eindeutig je Elternobjekt, klare feldbezogene Rückmeldungen.
- **Internationalisierung:** Alle Benutzertexte sind übersetzbar; Deutsch ist Ausgangssprache; weitere Sprachen ohne Fachänderung ergänzbar.
- **Betreibbarkeit:** Lokaler Start mit einem Befehl, reproduzierbar; Zustand von Anwendung und Datenbank ist einsehbar.
- **Zugänglichkeit:** Grundlegende Barrierefreiheit (Tastatur, Kontrast, Beschriftungen) gemäß UI/UX-Standards.

## 7. Erfolgssignale

Je Etappe zählt das ausprobierbare Ergebnis (Demo-Anleitung in `roadmap.md`). Produktweit:
- Ein Prüfer kann ohne Schulung am Smartphone eine vollständige Prüfung erfassen (beobachtet in Demo/Usability-Check).
- Eine Prüfung zeigt verlässlich, welche Bewertungen fehlen; das Ergebnis deckt sich mit den Berechnungsregeln des Altsystems (Stichprobenvergleich an fachlichen Beispielen).
- Der Excel-Export liefert inhaltlich die Kernaussagen der Altberichte (fachliche Abnahme durch Auftraggeber).
- Mandantentrennung und Rollenrechte sind durch Tests nachweisbar (kein Zugriff über Mandantengrenzen).
- Frischer Checkout startet mit `docker compose up` und `npm ci`/Build ohne manuelle Zusatzschritte.
- Jede Etappe wurde vom Auftraggeber anhand der Demo-Anleitung abgenommen.

## 8. Annahmen

- A1: Das Altsystem ist fachliche Referenz, aber nicht bindend; Abweichungen werden bewusst entschieden und dokumentiert.
- A2: Rollen Administrator/Manager/Prüfer sind ausreichend; Manager/Prüfer gelten je Mandant, Administrator systemweit. Rollenzuschnitt siehe Abschnitt „Rollenmodell (Entscheidung des Auftraggebers)“.
- A3: Ein Benutzer kann mehreren Mandanten angehören (ggf. mit unterschiedlicher Rolle).
- A4: oopsecurity 1.0.0 deckt Benutzer-, Rollen-, Berechtigungs- und Sitzungsbedarf ab, ohne dass die Bibliothek erweitert werden muss.
- A5: Prüfungen werden online erfasst (Netzverbindung vor Ort vorhanden).
- A6: Eine einzelne Anwendungsinstanz mit einer Datenbank genügt.

## 9. Risiken

| # | Risiko | Wirkung | Gegenmaßnahme (fachlich/organisatorisch) |
|---|---|---|---|
| R1 | Security-Sitzungskontext (Thread-Kontext) muss je Anfrage gebunden und sicher gelöst werden | Rechteverwechslung zwischen Anfragen, Sicherheitslücke | Früh in E1 als Spike/Nachweis mit Test; Regel in `AGENTS.md` |
| R2 | oopdi-Proxy-Regeln (ein Konstruktor, nicht-final, Selbstaufrufe umgehen Proxy) | Schwer auffindbare Fehler, z. B. fehlende Transaktions-/Security-Wirkung | Früh in E0 kleinen Durchstich mit den Regeln absichern; Regeln im Review prüfen |
| R3 | Zusammenspiel Javalin und oopdi (Lebenszyklus, Anfrage-Scope) ungeprüft | Verzögerung im Fundament | E0 als Durchstich; Ergebnis in `architecture.md` festhalten |
| R4 | Security-Bibliothek ist für Java 17 gebaut, Anwendung läuft auf Java 21 | Laufzeit-/Kompatibilitätsprobleme | Kompatibilität in E0/E1 durch Integrationstest belegen |
| R5 | Bibliothek kennt nur InMemory/PostgreSQL | Bindung an PostgreSQL | Akzeptiert (Entscheidung des Auftraggebers) |
| R6 | Fachliche Berechnung (fehlende Bewertungen, Gewichtung) wird anders als im Altsystem verstanden | Falsche Auswertungen | Altsystem gezielt bei der jeweiligen Story als Referenz lesen; Beispiele mit Auftraggeber abnehmen |
| R7 | Mobile Bedienung wird erst spät erprobt | Teure Nacharbeit an E4 | Mobil-first-Standards ab E2 in allen Masken; frühe Demo auf echtem Gerät |
| R8 | Umfang der Excel-Berichte unklar | Aufwand in E5 | Berichtsumfang vor E5 mit Auftraggeber festlegen |
| R9 | Mandanten-Rollenmodell (Abbildung auf Security-Permissions) war für E6 vorgesehen | Zugriffsprüfung der Schema-Stammdaten hängt davon ab | **Entschieden:** Manager-Zuordnung je Mandant kommt mit E2; E6 verengt sich (siehe Roadmap) |

## 10. Offene Entscheidungen

| # | Frage | Relevanz / Termin |
|---|---|---|
| O1 | Genaue Berichtsinhalte und -layout der Excel-Exporte (Altberichte als Vorlage?) | vor E5 |
| O2 | ~~Offline-Fähigkeit für Prüfer erforderlich?~~ **Entschieden (2026-12-09): Offline wird vertagt.** Begründung des Auftraggebers: Prüfer haben nur sehr selten Orte ohne Netz und suchen bei Funkloch selbst Empfang. E4 wird **online-first, aber offlinefähig vorbereitet** geplant: eine Prüfung wird zuerst als lokaler Entwurf im Browser gehalten (schützt die Eingabe bei kurzem Netzausfall) und dann gesendet; Schreibvorgänge sind eindeutig erkennbar (wiederholtes Senden erzeugt keine zweite Bewertung). Echtes Offline (Service Worker, Vorab-Laden der Prüfung, Nachsendewarteschlange) ist eine spätere Folge-Story. Zu beachten, wenn sie kommt: HTTPS für Service Worker, Löschverhalten von iOS Safari, Sitzungsablauf während der Offline-Zeit (unversendete Daten bleiben lokal, Umgang beim Abmelden), Vorab-Laden und Änderungen am Profil in der Zwischenzeit | erledigt |
| O3 | ~~Wie wird der Zugriff in E2–E5 bis zur Rollenabbildung in E6 geregelt?~~ **Entschieden (2026-12-06):** Das Rollenmodell steht fachlich fest (siehe „Rollenmodell“); die Mandantenrollen werden ab E2 gebraucht und nicht erst in E6 | erledigt |
| O4 | ~~Dürfen Benutzer mehreren Mandanten mit unterschiedlichen Rollen angehören?~~ **Entschieden (2026-12-06):** Ja, keine Ausschlüsse; die höhere Instanz entscheidet über die Rollenvergabe (siehe O10–O13) | erledigt |
| O5 | Soll ein Prüfer Prüfungen nachträglich ändern/löschen dürfen, und wer darf abgeschlossene Prüfungen korrigieren? **Teilweise entschieden (2026-12-09):** Eine Prüfung kann **abgeschlossen** werden (das Altsystem kannte keinen Abschluss: jede Prüfung war jederzeit änderbar, Bewertungen und Prüfungen löschbar; Beleg: `Check`, `JpaCheck`, Suche im Quellcode). Eine abgeschlossene Prüfung ist nur lesbar; **der Manager kann sie wieder öffnen** (Auftraggeber). Der Abschluss darf **unvollständige** Prüfungen zulassen: der Prüfer sieht beim Abschließen, was noch fehlt, und bestätigt es (Standard des Orchestrators, vom Auftraggeber nicht ausdrücklich bestätigt). **Offen:** darf der Prüfer eine noch offene Prüfung löschen (und nur seine eigene?), darf er einzelne Bewertungen zurücknehmen, wer darf eine abgeschlossene Prüfung löschen. „Lokal gespeichert“ (Browser, nicht am Server) ist etwas anderes als „offen“ und wird nicht „Entwurf“ genannt | Rest vor E4-Detailplanung |
| O6 | ~~Bedeutung und Berechnungsvorschrift von Gewichtung/Maximalwert/Ad-hoc-Maximalwert~~ **Geklärt für E2 (2026-12-06):** Altsystem ausgewertet (`docs/workflow/E2-mandanten-schema/altsystem-schema-modell.md`); für E2 zählen nur Stammdaten (Gewichtung ganzzahlig 1 bis 10, Maximalwert ganzzahlig ≥ 1, optional, als Vorbelegung des Ad-hoc-Maximalwerts). Die **Ergebnisformel** (Q-Index; fehlende Bewertungen im Altsystem als erfüllt gezählt) bleibt offen | Formel vor E4/E5
| O7 | Selbstregistrierung/Passwort-vergessen nötig oder nur Administrator-getriebene Benutzeranlage? (Annahme: nur Administrator) | vor E1 |
| O8 | ~~Zusätzliche UI-Sprachen jenseits Deutsch (z. B. Englisch) in welcher Etappe?~~ **Teilweise entschieden (2026-12-20):** Englisch (`en.json`) ist als zweite Sprache eingebunden; die Sprache folgt der Browsersprache (`en-*` = Englisch, `de-*` und alle anderen = Deutsch, Rückfall Deutsch). **Offen:** ein Sprachumschalter in der Oberfläche (UI-Entscheidung, Varianten vorher zeigen) und die sprachabhängige Mengeneingabe (`lib/quantity.ts` akzeptiert nur das Dezimalkomma; die englischen Texte beschreiben deshalb ebenfalls das Komma, Backlog) | Umschalter und Mengenformat vor E7 |
| O9 | Soll das Prüfschema-Abgleichen (einseitig) auch bestehende Prüfprofile/Prüfungen beeinflussen dürfen? | vor E6 |

## 11. Glossar (Deutsch UI → Englisch Code)

Verbindlich für UI-Texte (Deutsch) und Code-Bezeichner (Englisch). Nicht abweichend benennen. Neue Begriffe hier ergänzen.

| DE (UI) | EN (Code) | Bedeutung |
|---|---|---|
| Mandant | `Client` | Organisationseinheit/Kunde, dem alle Prüffachdaten gehören; Zugriffs- und Datentrennungsgrenze |
| Prüfschema | `CheckSchema` | Vorgaben, was in welcher Struktur geprüft wird; gehört einem Mandanten |
| Kategorie | `Category` | Gliederungsebene eines Prüfschemas: fasst gleichartige Prüfobjekte zusammen (z. B. „Sanitär“ für alle Badezimmer) |
| Prüfmerkmaltyp | `CheckElementType` | Ding, das in den Prüfobjekten einer Kategorie geprüft wird (z. B. Waschbecken, Toilette, Seifenspender, Toilettenpapierhalterung, Fußboden); mit Einheit. Nicht der Qualitätsaspekt („sauber“ ist ein Qualitätsmerkmaltyp) |
| Einheit | `unit` | Maßeinheit eines Prüfmerkmaltyps (z. B. Stück, m²) |
| Prüfobjekt | `UnitUnderTest` | Konkreter Raum bzw. konkrete Anlage, in dem/der geprüft wird (z. B. „Badezimmer 1“); gehört zu einer Kategorie |
| Kategorisierter Prüfmerkmaltyp | `CategorizedCheckElementType` | Zuordnung Kategorie ↔ Prüfmerkmaltyp mit Gewichtung: legt fest, dass das Ding in den Prüfobjekten der Kategorie geprüft wird |
| Gewichtung | `importance` | Bedeutung eines kategorisierten Prüfmerkmaltyps in der Auswertung (nicht die Reihenfolge der Abfrage: das ist die Ebene) |
| Ebene | `level` | Eigenschaft des kategorisierten Prüfmerkmaltyps (ganzzahlig 1 bis 10, Startwert 5): bestimmt die Reihenfolge, in der die Prüfmerkmale eines Prüfobjekts in einer Prüfung abgefragt werden (niedrige Ebene zuerst, bei gleicher Ebene nach Name). Teil der Version. Nicht mit Gewichtung oder Priorität verwechseln |
| Prüfmerkmal | `CheckElement` | Prüfobjekt × kategorisierter Prüfmerkmaltyp: das konkret zu prüfende Ding in einem Prüfobjekt (z. B. das Waschbecken in „Badezimmer 1“), mit optionaler Standardmenge |
| Standardmenge | `defaultQuantity` | Vorgabe der Menge am Prüfmerkmal (Eingabekomfort: die Menge ist in der nächsten Prüfung schon eingetragen). Der Manager kann sie pflegen; zusätzlich führt jede in einer Prüfung eingegebene Menge sie nach (F1, Entscheidung 2026-12-23). Nicht Teil der Version, löst keine Änderungserkennung aus |
| Prüfprofil | `CheckProfile` | Anforderungsprofil auf Basis eines Prüfschemas; legt fest, was bei Prüfungen verlangt wird |
| Qualitätsmerkmaltyp | `QualityElementType` | Aspekt, unter dem die geprüften Dinge innerhalb eines Prüfprofils bewertet werden (z. B. „sichtbar sauber“, „intakt“, „geruchsfrei“) |
| Qualitätsmerkmal | `QualityElement` | Qualitätsanforderung eines Prüfprofils: welcher Qualitätsmerkmaltyp bei einem kategorisierten Prüfmerkmaltyp bewertet wird (z. B. Sanitär / Waschbecken / „sichtbar sauber“) |
| Prüfung | `Check` | Durchführung einer Qualitätsprüfung (Datum, Prüfprofil, Bewertungen) |
| Prüfdatum | `date` | Datum der Prüfung |
| Bewertung | `Rating` | Erfasster Wert für Qualitätsmerkmal, Prüfmerkmaltyp und Prüfobjekt innerhalb einer Prüfung |
| Kommentar | `comment` | Optionaler Freitext (höchstens 500 Zeichen) je Bewertung; bei „nicht bewertet“ derselbe Text als Pflicht-Begründung |
| Menge | `quantity` | Anzahl der Gegenstände eines Prüfmerkmals in einer Prüfung, einmal je Prüfmerkmal und Prüfung |
| Bewertungswert | `value` | Der erfasste Zahlenwert einer Bewertung |
| erfüllt | `fulfilled` | Anzahl der Gegenstände, die das jeweilige Qualitätsmerkmal erfüllen |
| Fehlende Bewertung | `MissingRating` | Aus Prüfschema × Prüfprofil berechnete, noch nicht erfasste Bewertung (E4: notwendige minus erfasste Bewertungen) |
| Notwendige Bewertung | `RequiredRating` | Aus Prüfschema × Prüfprofil berechnete Bewertung (Prüfobjekt, Prüfmerkmaltyp, Qualitätsmerkmaltyp), die eine Prüfung verlangt; nur Vorschau (E3), nie gespeichert |
| Nicht abgedecktes Prüfobjekt | `UncoveredUnit` | Prüfobjekt, für das ein Prüfprofil keine notwendige Bewertung ergibt |
| Version | `ProfileRelease` (Schema-Stand: `SchemaRelease`) | Unveraenderliche, eingefrorene Kopie von Pruefschema-Stand und Pruefprofil, entsteht durch "Pruefprofil freigeben"; Fachnummer `releaseNumber` je Pruefprofil ab 1. Nicht zu verwechseln mit `version` (Zaehler der optimistischen Sperre) |
| Entwurf | – | Arbeitsstand der Pflegeseiten (E2/E3), immer vorhanden; aendert sich weiter, ohne vorhandene Versionen zu beruehren |
| Schema abgleichen (einseitig) | `synchronizeOneWay` | Änderungen eines Quellschemas auf ein Zielschema übertragen |
| Schema kopieren | `copy` | Neues Prüfschema als Kopie eines bestehenden |
| Benutzer | `User` | Anmeldekonto (Identity & Access, oopsecurity) |
| Administrator | `Administrator` | Systemweite Rolle: Benutzer, Mandanten, Systemeinstellungen |
| Manager | `Manager` | Rolle je Mandant: pflegt Vorgaben, wertet aus |
| Prüfer | `Inspector` | Rolle je Mandant: führt Prüfungen durch |
| Zugehöriger | `ClientAssociate` | Rolle je Mandant (seit Z1): gehört dem Mandanten an und sieht ihn, sonst nichts; Voraussetzung für die Prüferrolle |
| Berechtigung | `permission` | Recht eines Benutzers auf ein Objekt (z. B. Mandant) |
| Referenzintegritätsfehler | `DeleteReferenceIntegrityException` | Löschen verweigert, weil abhängige Daten existieren |
| Existiert bereits | `AlreadyExists` | Name im Elternobjekt nicht eindeutig |
| Feldfehler | `FieldError` | Feldbezogene Validierungsmeldung (z. B. Mindest-/Maximallänge) |
| Änderungsstempel | `ChangeStamp` | Wer/wann zuletzt angelegt oder geändert |

Hinweise:
- UI-Wort „Prüfung" = `Check`; das Verb „prüfen" im Code nicht mit `Check` verwechseln (Validierung heißt `validate`/`FieldError`).
- Rollenbezeichnung im Code: `Inspector` für „Prüfer" (Altsystemname „Pruefer"); Abweichung ist bewusst, da Code-Bezeichner Englisch sind. Falls der Auftraggeber `Checker` bevorzugt, hier entscheiden und festschreiben.
- Technische IDs werden in der UI nie angezeigt (siehe UI/UX-Standards).

## Rollenmodell (Entscheidung des Auftraggebers, 2026-12-06)

Das Altsystem gab dem Administrator Sicht auf alle Mandanten und deren Profile. Für den Neuaufbau gilt bewusst ein engerer Zuschnitt:

| Rolle | Gilt | Darf |
|---|---|---|
| Administrator | systemweit | Mandanten anlegen, Benutzer verwalten, Manager verwalten (Manager einem Mandanten zuordnen). Keine Fachdaten eines Mandanten (Schemata, Profile, Prüfungen). |
| Manager | je Mandant | Innerhalb seines Mandanten grundsätzlich alles: Schemata, Profile, Prüfungen, Auswertung. |
| Prüfer | je Mandant | Prüfungen durchführen. Ist immer auch Zugehöriger (ausdrückliche Zuordnung). |
| Zugehöriger | je Mandant | Seit Z1: den Mandanten sehen („Meine Mandanten“), sonst nichts. Vom Administrator zugeordnet. |

**Komposition:** Die Rolle Manager enthält die Rollen Prüfer und Zugehöriger. Ein Manager kann deshalb ebenfalls Prüfungen durchführen und sieht seinen Mandanten, ohne dass ihm diese Rollen zusätzlich zugewiesen werden. In oopsecurity wird das als Rolle aus Rolle abgebildet (Rolle „Manager“ enthält die Rollen „Prüfer“ und „Zugehöriger“); keine eigene Rechtelogik daneben. Die Rolle Prüfer enthält die Rolle Zugehöriger bewusst **nicht** (siehe Z3).

Folgen für den Plan: Weil der Administrator keine Fachdaten pflegt, braucht schon E2 (Schema-Stammdaten) die Zuordnung eines Managers zu einem Mandanten. Offene Fragen dazu stehen in der Roadmap.

### Entscheidungen zum Rollenmodell (Auftraggeber, 2026-12-06)

**Leitprinzip:** Die Rechtevergabe ist hierarchisch. Die höhere Instanz entscheidet, wer welche Rolle erhält. „Benutzer sind Benutzer": Es gibt keine Ausschlüsse aufgrund anderer Rollenzugehörigkeiten eines Benutzers.

| Nr. | Frage | Entscheidung |
|---|---|---|
| O10 | Wer weist Prüfer einem Mandanten zu? | **Nur der Manager des Mandanten.** Der Administrator weist Manager zu, der Manager die Prüfer (Kette Administrator → Manager → Prüfer). Der Administrator weist keine Prüfer zu. |
| O11 | Wer legt Benutzer an? | **Ausschließlich der Administrator**, für alle Benutzer (auch spätere Manager und Prüfer). Der Manager legt keine Benutzer an, er wählt Prüfer aus vorhandenen Benutzern. |
| O12 | Darf ein Benutzer bei Mandant A Manager und bei Mandant B Prüfer sein? (= O4) | **Ja**, keine Ausschlüsse; die Zuordnung je Mandant entscheidet die höhere Instanz, unabhängig von bestehenden Rollen des Benutzers. |
| O13 | Darf ein Mandant mehrere Manager haben? | **Ja** (abgeleitet aus „keine Ausschlüsse“; vom Auftraggeber nicht gesondert bestätigt). |

Folgen:
- Der Manager sieht bei der Prüfer-Zuordnung nur die **Zugehörigen seines Mandanten** (Anmeldenamen, keine technischen IDs); **überholt durch Z1 (2026-12-19):** früher alle Benutzer des Systems über die Leserolle „User Directory Reader“ (Klärung K13); diese Wurzelrolle ist zurückgebaut.
- O4 ist damit entschieden (Roadmap: Vor E6 nur noch O9).

### Zugehörige je Mandant (Z1, Auftraggeber 2026-12-19)

| Nr. | Thema | Entscheidung |
|---|---|---|
| Z1 | Wer ordnet Benutzer einem Mandanten zu? | **Nur der Administrator.** Er ordnet Benutzer als **Zugehörige** (`ClientAssociate`) zu und entzieht sie. |
| Z2 | Bedeutung | Der Zugehörige hat das Recht „Mandant sehen“ (`CHECKIT_CLIENT_VIEW`): Anmeldung, „Meine Mandanten“, Mandantenübersicht ohne Bereiche. Sonst nichts. |
| Z3 | Prüfer | Nur der **Manager** weist die Prüferrolle zu, **nur an Zugehörige seines Mandanten**. Keine Rollenkomposition Prüfer enthält Zugehöriger; wird die Zugehörigkeit entzogen, entfällt die Prüferrolle mit (Kaskade, Lesepfad verlangt Prüfrecht und Sicht-Recht). |
| Z4 | Manager | Ein Manager ist **immer** zugehörig (Rolle Manager enthält Rolle Zugehöriger); er kann nicht zusätzlich ausdrücklich Zugehöriger werden; der Entzug der Managerrolle entzieht den Mandanten vollständig. |
| Z5 | Leserolle | „User Directory Reader“ entfällt (Rückbau im Rechte-Bootstrap); der Manager sieht keine Benutzer außerhalb seiner Mandanten. |

Einzelheiten und Belege: `docs/workflow/Z1-zugehoerige/` (Spike, Stories, Design).

Technisch für den Architekten zu klären: Kann ein Manager (kein Bibliotheks-Administrator) die Prüferrolle auf seinem Mandanten vergeben, oder braucht er dafür ein zusätzliches Recht auf Systemebene (`SecuritySystem`)? Ein Spike gegen `security:1.0.0` klärt das, bevor Stories für E2 geschrieben werden.
