# US-2.12: Manager einem Mandanten zuordnen, Liste der Manager

- **Status:** Draft
- **Etappe:** E2 Mandanten und Schema
- **Priorität:** Must – der Administrator pflegt keine Fachdaten; erst ein zugeordneter Manager macht einen Mandanten nutzbar.
- **Abhängigkeiten:** US-2.8 (Benutzerverzeichnis), US-2.9 (Mandantenliste als Einstieg), US-2.10 (Vergabe-Protokoll)
- **Größe:** groß (Backend, Frontend, Browser-Rauchtest getrennt)
- **Parallelisierbar mit:** US-2.11 (Konfliktstellen: Sprachdatei, Routen; Muster Zuordnung, danach US-2.13/2.15 schlank)

## Story

Als Administrator möchte ich einem Mandanten einen oder mehrere Benutzer als Manager zuordnen und die Manager des Mandanten sehen, damit jemand die Fachdaten des Mandanten pflegt, ohne dass ich selbst Fachdaten sehe.

## Scope

- IN: Seite „Manager“ je Mandant (Liste, Auswahl, Zuordnen); mehrere Manager je Mandant; Fachregel „Administrator nicht als Manager“; Protokolleinträge (Erfolg, Ablehnung); verweigerter Zugriff für alle Nicht-Administratoren.
- OUT: Entziehen (US-2.13); Prüfer (US-2.15); Einsicht in das Protokoll (später); Benutzerverwaltung (E1); Zusammenführung mit „Meine Mandanten“ (US-2.14).

## Gilt

`S-AUTH` (Recht: Manager zuordnen, nur Administrator), `S-CSRF`, `S-DOPPELKLICK`, `S-FEHLER-SERVER` (auch 503 `RIGHTS_SETUP_UNAVAILABLE`), `S-FOKUS-SEITENWECHSEL`, `S-FOKUS-FEHLER`, `S-I18N`, `S-A11Y`, `S-SITZUNGSABLAUF`, `S-NICHT-MEHR-VORHANDEN` (404 `CLIENT_NOT_FOUND`, Rückweg zur Mandantenliste)

## Eigene Akzeptanzkriterien

- **AC1 – Seite und Struktur:** Given der Administrator in der Mandantenliste (US-2.9), When er „Manager“ eines Mandanten öffnet (Link mit eigener Adresse aus dem Mandantennamen, Linkname nennt den Mandanten), Then zeigt die Seite die `h1` „Manager von <Mandant>“ (Fokus darauf), die Zahl mit Bezugswort („2 Manager“) und die Manager als Anmeldenamen in deutscher Sortierung; kein Eyebrow, keine zweite Überschrift mit demselben Begriff; ohne Manager steht dort „Dieser Mandant hat noch keinen Manager.“ mit Hinweis auf die Auswahl darüber; es gibt keinen Link zu Prüfschema-Bereichen.
- **AC2 – Auswahl ohne Kennungen:** Given die Seite, When der Administrator das Feld „Benutzer“ bedient (filterbare Auswahl, per Tastatur, sichtbares Label, Hinweis vor Fehler), Then bietet es nur Anmeldenamen aus dem Benutzerverzeichnis an, nicht technische Konten und nicht Benutzer, die schon Manager dieses Mandanten sind; es gibt Zustände Laden, „Kein passender Benutzer gefunden“ und Fehler; nirgends erscheint eine Zahl oder Kennung.
- **AC3 – Zuordnen:** Given ein gewählter Benutzer, When „Manager zuordnen“ ausgelöst wird, Then ist er sofort Manager (darf den Mandanten pflegen und prüfen), erscheint in der Liste mit dem Text „Neu zugeordnet“ (nicht nur farbig, vorübergehend; bei reduzierter Bewegung bleibt die Kennzeichnung bis zur nächsten Aktion), wird als Statustext für Hilfstechnik bereitgestellt, das Feld ist geleert und behält Fokus und Position (die Liste wächst darunter), und es erscheint keine Erfolgsmeldung zusätzlich.
- **AC4 – Mehrere Manager:** Given ein Mandant mit Manager „anna“, When „bob“ zugeordnet wird, Then sind beide Manager und „anna“ ist unverändert.
- **AC5 – Pflichtauswahl:** Given kein Benutzer gewählt, When „Manager zuordnen“ ausgelöst wird, Then steht am Feld „Wählen Sie einen Benutzer aus.“ (`USERNAME_REQUIRED`), der Fokus liegt im Feld, die Schaltfläche bleibt bedienbar, nichts wird zugeordnet.
- **AC6 – Administrator nicht Manager:** Given der gewählte Benutzer ist Administrator (auch das eigene Konto), When zugeordnet wird, Then 409 `ADMINISTRATOR_CANNOT_MANAGE`, am Feld „<Name> ist Administrator und kann nicht Manager eines Mandanten sein.“, Fokus im Feld, nichts verändert.
- **AC7 – Bereits zugeordnet, Benutzer weg:** Given zwischenzeitlich wurde der Benutzer zugeordnet oder gelöscht, When zugeordnet wird, Then 409 `ASSIGNMENT_ALREADY_EXISTS` („<Name> ist bereits Manager dieses Mandanten.“) bzw. 422 `USERNAME_UNKNOWN` („Dieser Benutzer existiert nicht mehr.“) am Feld, Liste und Auswahl sind aktualisiert, nichts doppelt.
- **AC8 – Rechte-Grundausstattung:** Given die Grundausstattung der Rechte ist unvollständig oder der Mandant ist nicht registriert, When zugeordnet wird, Then wird sie vor der Zuordnung vollständig hergestellt und die Zuordnung gelingt; schlägt das fehl, 503 `RIGHTS_SETUP_UNAVAILABLE`, nichts zugeordnet, und es wird nie vor Abschluss der Obergrenze etwas vergeben.
- **AC9 – Nur Administrator (API-Ebene):** Given ein Manager des Mandanten, ein Manager eines anderen Mandanten und ein Prüfer, When sie die Manager-Zuordnung oder -Liste aufrufen, Then 403 `FORBIDDEN`, nichts zugeordnet, kein Manager ernannt; Navigation und Bereich sind für sie ausgeblendet.
- **AC10 – Administrator ohne Fachdaten:** Given der Administrator hat Manager zugeordnet, When er Prüfschema-Adressen des Mandanten aufruft, Then 403 `FORBIDDEN` ohne Fachdaten; Listen und Antworten der Manager-Seite enthalten nur Anmeldenamen, keine Kennungen, Rechte oder Passwörter.
- **AC11 – Protokoll:** Given Zuordnung oder Ablehnung, When sie abgeschlossen ist, Then steht je Zuordnung ein Eintrag (Handelnder, Benutzer, Mandantenname, Rolle Manager, Zuordnen, Ergebnis `SUCCESS`), bei AC6 ein Eintrag `DENIED` mit Grund `ADMINISTRATOR_CANNOT_MANAGE`, bei AC8-Störung `FAILED`; AC5/AC7 erzeugen keinen Eintrag; die Einträge sind in der Oberfläche nicht einsehbar.

## Prüfung

| Kriterium | Test (Name) | Ergebnis |
|---|---|---|
| S-AUTH | `ManagerAssignmentApiIT.anonymousAndNonAdministratorsAreRefused` (401; 403 ohne Mandantenauskunft); `ManagersPage.test › zeigt ohne Recht „Keine Berechtigung“` | |
| S-CSRF | `ManagerAssignmentApiIT.assignWithoutProofIsRejected` | |
| S-DOPPELKLICK | `ManagersPage.test › sendet beim Doppelklick eine Anfrage`; Rauchtest: Zuordnen per Doppelklick | |
| S-FEHLER-SERVER | `ManagersPage.test › zeigt bei 503 eine sichere Meldung, Auswahl bleibt` | |
| S-FOKUS-SEITENWECHSEL | `ManagersPage.test › Fokus auf h1`; Rauchtest: Mandantenliste → Manager | |
| S-FOKUS-FEHLER | `ManagersPage.test › Fokus im Feld nach Fehler`; Rauchtest: Fehlzuordnung (Administrator) | |
| S-I18N, S-A11Y | `i18n.test` (Scan); `ManagersPage.test › besteht axe`; Rauchtest 320 px | |
| S-SITZUNGSABLAUF | Rauchtest: Zuordnen mit widerrufener Sitzung | |
| S-NICHT-MEHR-VORHANDEN | `ManagerAssignmentApiIT.unknownClientIsNotFound`; `ManagersPage.test › Mandant weg mit Rückweg` | |
| AC1, AC2 | `ManagersPage.test › Struktur, Leerzustand, Auswahl ohne Kennungen`; Rauchtest: Tastaturauswahl | |
| AC3, AC4 | `ManagerAssignmentApiIT.assignsSeveralManagers`; `ManagersPage.test › Neu-Kennzeichnung, Feld behält Fokus` | |
| AC5 bis AC7 | `ManagerAssignmentServiceTest` (Pflicht, Administrator, doppelt, unbekannt); `ManagersPage.test › Feldfehler` | |
| AC8 | `ManagerAssignmentApiIT.preparesRightsOrFailsBeforeAssigning` (Fake wirft) | |
| AC9 | `ManagerAssignmentApiIT.managerCannotAppointManager`, `…managerOfForeignClientRefused`, `…inspectorRefused` | |
| AC10 | `ManagerAssignmentApiIT.administratorHasNoClientDataRight` (Schema-Adresse 403 nach Zuordnung) | |
| AC11 | `AssignmentLogIT.recordsSuccessDeniedAndFailedWithoutOthers` | |

## Annahmen und offene Fragen

- Frage `@architect`: Ein Benutzer im Anfragekörper, der nicht existiert: 422 `USERNAME_UNKNOWN` am Feld (hier angenommen), `USER_NOT_FOUND` nur bei Benutzer in der Adresse (US-2.13). Bestätigen.
- Frage `@architect`: Nicht-Administratoren erhalten auf Manager-Zuordnung immer 403 (Funktion ist nicht objektbezogen; S-AUTH), auch bei fremdem Mandanten; das weicht von „fremder Mandant = 404“ (design.md 2.4) bewusst ab. Bestätigen.
- Frage Auftraggeber: Gilt „Administrator nicht Manager“ für jeden Administrator (Annahme, design.md) oder nur für das eigene Konto (Wortlaut der Entscheidung 4)? Erkennt das Verzeichnis Administratoren, damit sie nicht angeboten werden? Sonst bleibt AC6 der Weg.
- Welche Ablehnungen das Protokoll aufnimmt, legt US-2.10 fest; AC11 gleicht sich an.
- Annahme: Mandant ohne Manager ist erlaubt. Der Mandantenname in der Adresse ändert sich beim Umbenennen (US-2.11).

## Verlauf

| Status | Datum, Uhrzeit | Anmerkung |
|---|---|---|
| Draft | 2026-12-06 15:00 | Muster Zuordnung, ausführlich |

## Messung

| Messgröße | Wert |
|---|---|
| Zeit bis Commit (Commit − Beginn) | – |
| Zeilen der Story-Datei | – |
| Eigene AC | – |
| Standardkriterien | – |
| Agentenübergaben | – |
| Im Browser gefundene Mängel | – |
