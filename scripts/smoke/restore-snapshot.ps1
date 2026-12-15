<#
.SYNOPSIS
  Spielt einen Rauchtest-Datenbankabzug in einen frischen Entwicklungsstack ein (eigenes Compose-Projekt "checkitdev").

.DESCRIPTION
  Gedacht fuer die Arbeit an einem Teilbereich: Statt den ganzen Rauchtest zu fahren, wird der Zustand
  eingespielt, den ein Volllauf mit -Snapshot erzeugt hat (scripts/smoke/snapshots/<Name>.dump), und danach nur
  der gerade bearbeitete Abschnitt ausgefuehrt:
    node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:38091 --only "US-3.2" --login anna

  Ablauf: 1. Projekt verwerfen (down -v), 2. nur die Datenbank starten, 3. Abzug per docker cp und pg_restore
  einspielen, 4. Backend und Frontend starten (Flyway migriert die Datenbank beim Start auf den Stand des Codes,
  auch mit neuen Migrationen), 5. auf "healthy" warten. Wird das Backend nicht gesund, bricht das Skript mit dem
  Ende des Backend-Logs ab (z. B. Pruefsummenfehler einer nachtraeglich geaenderten Migration); es gibt keinen
  stillen Fallback.

  Ports (eigene, kollidieren weder mit "checkit" 18080/18081/55440 noch mit "checkitsmoke" 58441/38080/38081):
  DB 58442, Backend 38090, Frontend 38091. Die Images (checkit-backend:local, checkit-frontend:local) heissen
  projektuebergreifend gleich: -Build ersetzt sie auch fuer die Instanz "checkit" beim naechsten Neustart.

.PARAMETER Name
  Name des Abzugs (Standard: vor-aufraeumen), Datei <SnapshotDir>/<Name>.dump.

.PARAMETER Build
  Baut Backend- und Frontend-Image neu (noetig, wenn sich Quellen geaendert haben).

.PARAMETER SnapshotDir
  Ordner der Abzuege (Standard: scripts/smoke/snapshots).

.PARAMETER Dir
  Repo-Wurzel (Standard: das Verzeichnis oberhalb von scripts/smoke).

.PARAMETER Project
  Compose-Projektname (Standard: checkitdev; "checkit" ist die eigene Instanz des Auftraggebers und wird nie angefasst).
#>
param(
  [string]$Name = 'vor-aufraeumen',
  [switch]$Build,
  [string]$Dir = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
  [string]$SnapshotDir = (Join-Path $PSScriptRoot 'snapshots'),
  [string]$Project = 'checkitdev'
)
$ErrorActionPreference = 'Continue'
if ($Project -eq 'checkit') { throw 'Das Projekt "checkit" ist die eigene Instanz und wird hier nie angefasst.' }
if ($Project -eq 'checkitsmoke') { throw 'Das Projekt "checkitsmoke" gehoert dem Rauchtest-Volllauf (run-isolated.ps1).' }
$dump = Join-Path $SnapshotDir "$Name.dump"
if (-not (Test-Path -LiteralPath $dump)) { throw "Abzug nicht gefunden: $dump (Volllauf: scripts/smoke/run-isolated.ps1 -Snapshot $Name)" }
$metaFile = Join-Path $SnapshotDir "$Name.json"
if (Test-Path -LiteralPath $metaFile) {
  $meta = Get-Content -LiteralPath $metaFile -Raw -Encoding UTF8 | ConvertFrom-Json
  "Abzug: $($meta.name), erzeugt $($meta.createdAt), Commit $($meta.commit), Flyway-Stand $($meta.flywayVersion)"
}
Set-Location -LiteralPath $Dir
$env:CHECKIT_DB_PORT = '58442'; $env:CHECKIT_BACKEND_PORT = '38090'; $env:CHECKIT_FRONTEND_PORT = '38091'
$env:CHECKIT_ALLOWED_ORIGINS = 'http://localhost:38091,http://127.0.0.1:38091'
$db = "$Project-db-1"
function Wait-Healthy([string]$service, [int]$minutes, [string]$failPattern = '') {
  $deadline = (Get-Date).AddMinutes($minutes)
  do {
    Start-Sleep 3
    $state = docker compose -p $Project ps --format "{{.Service}} {{.Health}}" 2>$null | Where-Object { $_ -like "$service *" }
    if ($failPattern -and ($state -notmatch ' healthy$') -and (docker compose -p $Project logs $service 2>&1 | Select-String -Pattern $failPattern -Quiet)) { return $false }
  } while ($state -notmatch ' healthy$' -and (Get-Date) -lt $deadline)
  return ($state -match ' healthy$')
}

docker compose -p $Project down -v 2>&1 | Out-Null
docker compose -p $Project up -d db 2>&1 | Out-Null
if (-not (Wait-Healthy 'db' 2)) { 'DATENBANK NICHT BEREIT'; exit 1 }

docker cp $dump "${db}:/tmp/restore.dump" | Out-Null
if ($LASTEXITCODE -ne 0) { 'ABZUG KONNTE NICHT IN DEN CONTAINER KOPIERT WERDEN'; exit 1 }
$restoreOut = docker exec $db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error /tmp/restore.dump' 2>&1
if ($LASTEXITCODE -ne 0) { "ABZUG DEFEKT ODER NICHT EINSPIELBAR (pg_restore): $($restoreOut | Select-Object -First 5)"; exit 1 }
docker exec $db rm -f /tmp/restore.dump | Out-Null

if ($Build) { $upOut = docker compose -p $Project up -d --build 2>&1 } else { $upOut = docker compose -p $Project up -d 2>&1 }
if ($LASTEXITCODE -ne 0) { "STACK-START FEHLGESCHLAGEN (z. B. Build-Fehler). Ende der Ausgabe:"; $upOut | Select-Object -Last 15; exit 1 }
if (-not (Wait-Healthy 'backend' 6 'Start abgebrochen')) {
  'BACKEND NICHT GESUND NACH DEM EINSPIELEN (z. B. Migrationsfehler oder Pruefsummenabweichung). Ende des Logs:'
  docker compose -p $Project logs backend 2>&1 | Select-String -Pattern 'ERROR|Start abgebrochen' | Select-Object -Last 4 | ForEach-Object { $_.Line }
  exit 1
}
if (-not (Wait-Healthy 'frontend' 3)) { 'FRONTEND NICHT BEREIT'; exit 1 }
"Bereit: Frontend http://127.0.0.1:38091, Backend http://127.0.0.1:38090, Datenbank 127.0.0.1:58442 (Projekt $Project)"
"Konten und Passwoerter: scripts/smoke/seed-accounts.json (Admin, angemeldete Seed-Konten und neu1; passive Konten haben zufaellige Initialpasswoerter)"
"Beenden: docker compose -p $Project down -v (mit gesetzten CHECKIT_*-Variablen)"
