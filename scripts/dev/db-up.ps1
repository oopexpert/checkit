<#
.SYNOPSIS
  Startet die Entwicklungs-Datenbank (nur der Dienst "db" im Compose-Projekt "checkitdev", Port 58442, kein Build).

.DESCRIPTION
  Ohne -Fresh: laeuft die Datenbank schon und ist gesund, passiert nichts; sonst wird sie gestartet (vorhandenes
  Volume bleibt erhalten). Mit -Fresh: Volume verwerfen (down -v), Datenbank starten und den Abzug
  scripts/smoke/snapshots/<Name>.dump per docker cp und pg_restore einspielen (wie restore-snapshot.ps1, aber ohne
  Backend und Frontend zu starten). Fehlt der Abzug, bricht -Fresh VOR dem Verwerfen ab (Meldung); mit -AllowEmpty
  wird stattdessen eine leere Datenbank bereitgestellt (das Backend legt das Schema per Flyway an).
  Das Passwort kommt aus POSTGRES_PASSWORD der lokalen .env und wird nie ausgegeben. Die Projekte "checkit"
  (Auftraggeber) und "checkitsmoke" (Volllauf) werden nie angefasst. Uebriggebliebene Anwendungs-Container des
  Projekts "checkitdev" (Backend/Frontend aus restore-snapshot.ps1) werden entfernt, weil sie Port 38090 belegen.
  Exit-Code 0 = Datenbank bereit, 1 = Fehler.

.PARAMETER Name
  Name des Abzugs (Standard: basis), Datei scripts/smoke/snapshots/<Name>.dump.

.PARAMETER Fresh
  Volume verwerfen und Abzug einspielen.

.PARAMETER AllowEmpty
  Mit -Fresh: fehlt der Abzug, leere Datenbank bereitstellen statt abzubrechen.
#>
param(
  [string]$Name = 'basis',
  [switch]$Fresh,
  [switch]$AllowEmpty
)
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'common.ps1')

$envMap = Read-DotEnv
if (-not $envMap.ContainsKey('POSTGRES_PASSWORD') -or [string]::IsNullOrEmpty($envMap['POSTGRES_PASSWORD'])) {
  'FEHLER: POSTGRES_PASSWORD fehlt in der lokalen .env (Abhilfe: Copy-Item .env.example .env und Wert setzen).'
  exit 1
}
$dump = Join-Path $PSScriptRoot '..\smoke\snapshots'
$dump = Join-Path ([System.IO.Path]::GetFullPath($dump)) "$Name.dump"

if ($Fresh -and -not (Test-Path -LiteralPath $dump) -and -not $AllowEmpty) {
  "FEHLER: Abzug nicht gefunden: $dump"
  'Das Datenbasis-Skript (scripts/smoke/seed.mjs) kommt in einem Folgepaket; bis dahin: -AllowEmpty (leere Datenbank) oder Abzug per scripts\smoke\run-isolated.ps1 -Snapshot <Name> erzeugen.'
  'Die Datenbank wurde nicht veraendert.'
  exit 1
}

Set-Location -LiteralPath $script:RepoRoot
$env:CHECKIT_DB_PORT = "$($script:DevDbPort)"
$env:CHECKIT_BIND_ADDRESS = '127.0.0.1'
$project = $script:DevProject
if ($project -eq 'checkit' -or $project -eq 'checkitsmoke') { throw 'Falsches Projekt.' }
$started = Get-Date

function Wait-DbHealthy([int]$seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  do {
    if ((Get-DbState) -eq 'running/healthy') { return $true }
    Start-Sleep -Seconds 1
  } while ((Get-Date) -lt $deadline)
  return $false
}

# Anwendungs-Container von restore-snapshot.ps1 belegen Port 38090 und halten Verbindungen zur Datenbank.
$appContainers = docker ps -a --filter "name=^checkitdev-(backend|frontend)-1$" --format "{{.Names}}" 2>$null
$hasApp = [bool]$appContainers

if (-not $Fresh) {
  if ($hasApp) {
    'Entferne Anwendungs-Container des Projekts checkitdev (belegen Port 38090) ...'
    docker compose -p $project rm -sf backend frontend 2>&1 | Out-Null
  }
  $state = Get-DbState
  if ($state -eq 'running/healthy') {
    "Datenbank laeuft bereits (Container $($script:DevDbContainer), Port $($script:DevDbPort)). Nichts zu tun."
    exit 0
  }
  'Starte Datenbank (vorhandenes Volume bleibt erhalten) ...'
  docker compose -p $project up -d db 2>&1 | Out-Null
  if (-not (Wait-DbHealthy 90)) { 'FEHLER: Datenbank wurde nicht gesund (docker compose -p checkitdev logs db).'; exit 1 }
  "Datenbank bereit (Port $($script:DevDbPort)), $([int]((Get-Date) - $started).TotalSeconds) s."
  exit 0
}

'Verwerfe Projekt checkitdev samt Volume (down -v) ...'
docker compose -p $project down -v 2>&1 | Out-Null
docker compose -p $project up -d db 2>&1 | Out-Null
if (-not (Wait-DbHealthy 90)) { 'FEHLER: Datenbank wurde nicht gesund (docker compose -p checkitdev logs db).'; exit 1 }

if (Test-Path -LiteralPath $dump) {
  docker cp $dump "$($script:DevDbContainer):/tmp/restore.dump" 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { 'FEHLER: Abzug konnte nicht in den Container kopiert werden.'; exit 1 }
  $restoreOut = docker exec $script:DevDbContainer sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error /tmp/restore.dump' 2>&1
  if ($LASTEXITCODE -ne 0) { "FEHLER: Abzug defekt oder nicht einspielbar (pg_restore): $($restoreOut | Select-Object -First 5)"; exit 1 }
  docker exec $script:DevDbContainer rm -f /tmp/restore.dump | Out-Null
  "Datenbank bereit mit Abzug '$Name' (Port $($script:DevDbPort)), $([int]((Get-Date) - $started).TotalSeconds) s."
} else {
  "HINWEIS: Abzug '$Name' nicht vorhanden, leere Datenbank bereitgestellt (-AllowEmpty). Das Backend legt das Schema beim Start an."
  "Datenbank bereit (Port $($script:DevDbPort)), $([int]((Get-Date) - $started).TotalSeconds) s."
}
exit 0
