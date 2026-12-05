# libs-repo: eingechecktes Maven-Dateirepository (ADR-11)

Dieses Verzeichnis ist ein Maven-Repository im Dateisystem (Layout `groupId/artifactId/version`). Das Backend-`pom.xml` bindet es ueber `<repository id="checkit-libs">` mit `file://${project.basedir}/libs-repo` ein. Damit bauen Host und (ab US-0.4) Docker-Build ohne GitHub-Zugangsdaten reproduzierbar.

Die Binaerdateien sind vom Auftraggeber freigegeben (ADR-11; eigene Bibliotheken, MIT-Lizenz, zusammen ca. 380 KB).

## Inhalt und Herkunft

| Artefakt | Datei | Herkunft | SHA-256 |
|---|---|---|---|
| `de.oopexpert.security:security:1.0.0` | `de/oopexpert/security/security/1.0.0/security-1.0.0.jar` | Lokaler Build von `oopexpert/oopsecurity` nach dem Release-Tag `security-v1.0.0` (Schema-Version 5, Java 17), aus dem lokalen Maven-Repository des Entwicklungsrechners kopiert | `DBA91BF08FA33BCC2E7D16165B538B527F243F349D3B56ED744C568ACB77BC34` |
| `de.oopexpert.oopdi:oopdi-core:2.0.0` | `de/oopexpert/oopdi/oopdi-core/2.0.0/oopdi-core-2.0.0.jar` | `oopexpert/oopdi` (GitHub Packages), aus dem lokalen Maven-Repository des Entwicklungsrechners kopiert | `E01BFEC477FA2AE14D16B49DB72F6A7E968511FE06CFD7BD6D91C5F79CEAD96F` |
| `security-1.0.0.pom` | `de/oopexpert/security/security/1.0.0/` | wie oben | `11B8957DA30B5A1731B7127E0C69A8F30363E77D1B06465FC6B0EEA057C30242` |
| `oopdi-core-2.0.0.pom` | `de/oopexpert/oopdi/oopdi-core/2.0.0/` | wie oben | `EFEE4084A1D71A6D8DAB89B98559DCC52B3D7D16BAA4A7AB8EC83921DE2D89E4` |

Zu jeder Datei liegt eine `.sha1`-Datei (Maven prueft damit die Integritaet; ohne sie warnt Maven).

Achtung zur Version: Das `security:1.0.0` hier ist **nicht** identisch mit dem unter dem Namen 1.0.0 in GitHub Packages veroeffentlichten Stand (Schema-Version 5 gegenueber 4; Risiko R9 in `docs/workflow/00-masterplan/architecture.md`). Die Jars duerfen nur bewusst und mit neuer Pruefsumme ausgetauscht werden.

## Pruefen

```powershell
Get-FileHash -Algorithm SHA256 backend\libs-repo\de\oopexpert\security\security\1.0.0\security-1.0.0.jar
Get-FileHash -Algorithm SHA256 backend\libs-repo\de\oopexpert\oopdi\oopdi-core\2.0.0\oopdi-core-2.0.0.jar
```

Nachweis, dass Maven die Artefakte aus diesem Repository aufloest (frisches lokales Repository, kein `~/.m2`):
`mvn "-Dmaven.repo.local=<leeres Verzeichnis>" dependency:resolve` im Verzeichnis `backend`; in `<leeres Verzeichnis>\de\oopexpert\...\_remote.repositories` steht `checkit-libs`.

## Spaetere Umstellung

Sobald die Bibliotheken in einem Repository mit Zugangsdaten (z. B. GitHub Packages) mit passender, eindeutiger Version vorliegen, wird `<repository id="checkit-libs">` im `pom.xml` durch dieses Repository ersetzt (Zugangsdaten nur ueber `settings.xml` bzw. BuildKit-Secret, nie im Repository) und `libs-repo` entfernt.
