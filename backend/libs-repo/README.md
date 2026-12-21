# libs-repo: eingechecktes Maven-Dateirepository (ADR-11)

Dieses Verzeichnis ist ein Maven-Repository im Dateisystem (Layout `groupId/artifactId/version`). Das Backend-`pom.xml` bindet es ueber `<repository id="checkit-libs">` mit `file://${project.basedir}/libs-repo` ein. Damit bauen Host und (ab US-0.4) Docker-Build ohne GitHub-Zugangsdaten reproduzierbar.

Die Binaerdateien sind vom Auftraggeber freigegeben (ADR-11; eigene Bibliotheken, MIT-Lizenz, zusammen ca. 380 KB).

## Inhalt und Herkunft

| Artefakt | Datei | Herkunft | SHA-256 |
|---|---|---|---|
| `de.oopexpert.security:security:1.1.0` | `de/oopexpert/security/security/1.1.0/security-1.1.0.jar` | Lokaler Build von `oopexpert/oopsecurity` (Release `security-v1.1.0`, zielbezogene Delegation, PostgreSQL-Schema-Version 6, Java 17), aus dem lokalen Maven-Repository des Entwicklungsrechners kopiert (`mvn install`, kein Download) | `F37E0B13DA7D1525B5F3A7A1DD12E300075EBABEEBF94A061E03602BC1AFD0BC` |
| `de.oopexpert.oopdi:oopdi-core:2.1.0` | `de/oopexpert/oopdi/oopdi-core/2.1.0/oopdi-core-2.1.0.jar` | Release `v2.1.0` von `oopexpert/oopdi` (GitHub-Release-Anhang, 2026-12-21; Sha-256 gegen die vom Release veroeffentlichte Pruefsumme geprueft; billigerer Klassenpfad-Scan: Paket-Cache, Jar-Index, Scope `oopdi.scan.packages`). Vorgaenger 2.0.0 entfernt | `215E3D3F7F2967C0DF18312679AB489E77192F2247A9F979946D03F7E68B5680` |
| `security-1.1.0.pom` | `de/oopexpert/security/security/1.1.0/` | wie oben | `F5BC00AF72F802197EFDFA2EB6131302754B344E5447AA07BFE6116E3769DB99` |
| `oopdi-core-2.1.0.pom` | `de/oopexpert/oopdi/oopdi-core/2.1.0/` | `oopdi/pom.xml` im Tag `v2.1.0` (unveraendert, wie schon bei 2.0.0 geprueft) | `06FC1CFE9FDA7C54DCEA8B05406BAD25D4BA8BD55DBBED0248B77289D393F8F7` |

Zu jeder Datei liegt eine `.sha1`-Datei (Maven prueft damit die Integritaet; ohne sie warnt Maven).

Achtung zur Version: Das fruehere lokale `security:1.0.0` (Schema-Version 5) war **nicht** identisch mit dem unter 1.0.0 in GitHub Packages veroeffentlichten Stand (Risiko R9 in `docs/workflow/00-masterplan/architecture.md`); es wurde am 2026-12-06 durch 1.1.0 ersetzt. Das PostgreSQL-Schema wird beim Start automatisch von 5 auf 6 migriert, ein Rueckweg existiert nicht; bestehende Entwicklungs-Volumes mit `docker compose down -v` neu aufsetzen. Ob das lokale 1.1.0 bytegleich zum Paket in GitHub Packages ist, wurde nicht geprueft. Die Jars duerfen nur bewusst und mit neuer Pruefsumme ausgetauscht werden.

## Pruefen

```powershell
Get-FileHash -Algorithm SHA256 backend\libs-repo\de\oopexpert\security\security\1.1.0\security-1.1.0.jar
Get-FileHash -Algorithm SHA256 backend\libs-repo\de\oopexpert\oopdi\oopdi-core\2.1.0\oopdi-core-2.1.0.jar
```

Nachweis, dass Maven die Artefakte aus diesem Repository aufloest (frisches lokales Repository, kein `~/.m2`):
`mvn "-Dmaven.repo.local=<leeres Verzeichnis>" dependency:resolve` im Verzeichnis `backend`; in `<leeres Verzeichnis>\de\oopexpert\...\_remote.repositories` steht `checkit-libs`.

## Spaetere Umstellung

Sobald die Bibliotheken in einem Repository mit Zugangsdaten (z. B. GitHub Packages) mit passender, eindeutiger Version vorliegen, wird `<repository id="checkit-libs">` im `pom.xml` durch dieses Repository ersetzt (Zugangsdaten nur ueber `settings.xml` bzw. BuildKit-Secret, nie im Repository) und `libs-repo` entfernt.
