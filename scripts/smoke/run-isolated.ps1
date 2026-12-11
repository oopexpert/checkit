<#
.SYNOPSIS
  Startet einen frischen Rauchtest-Stack im EIGENEN Compose-Projekt und den Rauchtest im Hintergrund.

.DESCRIPTION
  Laeuft parallel zu einer eigenen Instanz (Projekt "checkit", Ports 18080/18081/55440), ohne sie anzufassen:
  Projekt "checkitsmoke" mit den Ports 58441 (DB), 38080 (Backend) und 38081 (Frontend).
  1. verwirft den Stack des Projekts (down -v), baut ihn bei -Build neu und startet ihn,
  2. wartet auf "healthy" (hoechstens 8 Minuten),
  3. startet scripts/smoke/smoke.mjs im Hintergrund, Ausgabe in die Datei -Out (UTF-8),
  4. gibt die Prozess-ID aus und kehrt SOFORT zurueck (nicht blockierend).

  Fortschritt in kurzen Abfragen lesen, z. B.:  Get-Content <Out> -Encoding UTF8 | Select-Object -Last 3
  Ein Lauf ist fertig, wenn die Zeile "Ergebnis:" erscheint. Der Volllauf hat vier Phasen (Vortest, Altlauf ca. 7 Minuten,
  Datenbasis Restore ca. 20 s oder API-Seed ca. 80 s, datenbasierte Abschnitte ca. 2 Minuten; je Phase eine Zeile "PHASE ...");
  nach 14 Minuten ohne "Ergebnis:" abbrechen (scripts/smoke/README.md, Abschnitt "Volllauf in vier Phasen"). Danach Projekt entfernen:
  docker compose -p checkitsmoke down -v   (mit denselben CHECKIT_*-Variablen, siehe unten).

  Das Startpasswort wird aus .env gelesen und nie ausgegeben. Der Image-Name checkit-frontend:local ist
  projektuebergreifend gleich: Nach einer Probe mit manipulierter Kopie aus dem echten Stand neu bauen
  (docker compose build).

.PARAMETER Out
  Ausgabedatei des Laufs (UTF-8). Standard: Temp-Ordner.

.PARAMETER Build
  Baut die Images vor dem Start neu (noetig, wenn sich Quellen von Frontend oder Backend geaendert haben).

.PARAMETER Dir
  Repo-Wurzel (Standard: das Verzeichnis oberhalb von scripts/smoke).

.PARAMETER Project
  Compose-Projektname (Standard: checkitsmoke; nie "checkit" verwenden).

.PARAMETER Snapshot
  Name eines Datenbankabzugs. Der Lauf erzeugt ihn vor "Aufraeumen und Mandant loeschen" nach
  scripts/smoke/snapshots/<Name>.dump (mit festen Dummy-Passwoertern aus seed-accounts.json, siehe README,
  Abschnitt "Entwicklung mit Abzug"). Einspielen: scripts/smoke/restore-snapshot.ps1.
#>
param(
  [string]$Out = (Join-Path ([IO.Path]::GetTempPath()) 'checkit-smoke-run.txt'),
  [switch]$Build,
  [string]$Dir = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
  [string]$Project = 'checkitsmoke',
  [string]$Snapshot = '',
  [string]$Basis = 'basis'
)
$ErrorActionPreference = 'Continue'
if ($Project -eq 'checkit') { throw 'Das Projekt "checkit" ist die eigene Instanz und wird hier nie angefasst.' }
Set-Location -LiteralPath $Dir
$env:CHECKIT_DB_PORT = '58441'; $env:CHECKIT_BACKEND_PORT = '38080'; $env:CHECKIT_FRONTEND_PORT = '38081'
$env:CHECKIT_ALLOWED_ORIGINS = 'http://localhost:38081,http://127.0.0.1:38081'
if (-not $Basis -or $Basis -notmatch '^[a-zA-Z0-9_-]+$') { throw 'Ungueltiger Basisname.' }
docker compose -p $Project down -v 2>&1 | Out-Null
if ($Build) { docker compose -p $Project up -d --build 2>&1 | Out-Null } else { docker compose -p $Project up -d 2>&1 | Out-Null }
$deadline = (Get-Date).AddMinutes(8)
do { Start-Sleep 4; $s = docker compose -p $Project ps --format "{{.Name}} {{.Health}}" 2>$null; $ok = @($s | Where-Object { $_ -match 'healthy' -and $_ -notmatch 'unhealthy' }).Count } while ($ok -lt 3 -and (Get-Date) -lt $deadline)
if ($ok -lt 3) { 'STACK NICHT BEREIT' | Out-File $Out -Encoding UTF8; exit 1 }
if (Test-Path $Out) { Remove-Item $Out -Force }
$env:SMOKE_ADMIN_START_PASSWORD = ((Get-Content (Join-Path $Dir '.env') | Where-Object { $_ -like 'SECURITY_ADMIN_PASSWORD=*' }) -replace '^[^=]*=', '')
$smokeArgs = @('scripts/smoke/smoke.mjs', '--base-url', 'http://127.0.0.1:38081', '--basis', $Basis)
if ($Snapshot) { $smokeArgs += @('--snapshot-dir', (Join-Path $Dir 'scripts\smoke\snapshots'), '--snapshot-name', $Snapshot, '--compose-project', $Project) }
$p = Start-Process node -ArgumentList $smokeArgs -NoNewWindow -PassThru -RedirectStandardOutput $Out -RedirectStandardError "$Out.err"
Remove-Item Env:\SMOKE_ADMIN_START_PASSWORD
"gestartet PID $($p.Id) um $(Get-Date -Format 'HH:mm:ss'), Ausgabe: $Out"
