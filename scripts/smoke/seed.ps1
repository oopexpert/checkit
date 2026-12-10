<#
.SYNOPSIS
  Stellt die Datenbasis des Rauchtests her: leere Entwicklungs-Datenbank, Backend neu starten, Daten per API anlegen, Abzug erzeugen.

.DESCRIPTION
  Ablauf (Projekt checkitdev, Datenbank 58442, Backend 38090; die Projekte checkit und checkitsmoke bleiben unberuehrt):
    1. scripts\dev\db-up.ps1 -Fresh -AllowEmpty mit einem nicht vorhandenen Abzugsnamen (damit KEIN alter Abzug
       eingespielt wird, sondern eine leere Datenbank entsteht)
    2. scripts\dev\backend-up.ps1 (Flyway legt das Schema an, der Administrator wird angelegt)
    3. node scripts\smoke\seed.mjs --api http://127.0.0.1:38090 --dump <Name>
  Das Startpasswort (SECURITY_ADMIN_PASSWORD der lokalen .env) wird nur fuer den Node-Prozess in die Umgebungsvariable
  SMOKE_ADMIN_START_PASSWORD gesetzt und danach entfernt; es wird nie ausgegeben. Der Abzug liegt in
  scripts\smoke\snapshots\<Name>.dump (+ .json). Wiederherstellen: scripts\dev\db-up.ps1 -Fresh -Name <Name>
  und danach scripts\dev\backend-up.ps1. Exit-Code 0 = ok.

.PARAMETER Name
  Name des Abzugs (Standard: basis).

.PARAMETER Port
  Backend-Port (Standard 38090).
#>
param(
  [string]$Name = 'basis',
  [int]$Port = 38090
)
$ErrorActionPreference = 'Continue'
$scriptDir = $PSScriptRoot
$devScripts = Join-Path (Split-Path -Parent (Split-Path -Parent $scriptDir)) 'scripts\dev'
. (Join-Path $devScripts 'common.ps1')
$started = Get-Date

$envMap = Read-DotEnv
if (-not $envMap.ContainsKey('SECURITY_ADMIN_PASSWORD') -or [string]::IsNullOrEmpty($envMap['SECURITY_ADMIN_PASSWORD'])) {
  'FEHLER: SECURITY_ADMIN_PASSWORD fehlt in der lokalen .env.'
  exit 1
}

'1/3 Leere Datenbank herstellen ...'
& (Join-Path $devScripts 'db-up.ps1') -Fresh -AllowEmpty -Name '_leer_ohne_abzug_'
if ($LASTEXITCODE -ne 0) { 'FEHLER: db-up.ps1 fehlgeschlagen.'; exit 1 }

'2/3 Backend neu starten ...'
& (Join-Path $devScripts 'backend-up.ps1') -Port $Port
if ($LASTEXITCODE -ne 0) { 'FEHLER: backend-up.ps1 fehlgeschlagen.'; exit 1 }

'3/3 Datenbasis anlegen ...'
$code = 1
$env:SMOKE_ADMIN_START_PASSWORD = $envMap['SECURITY_ADMIN_PASSWORD']
try {
  & node (Join-Path $scriptDir 'seed.mjs') --api "http://127.0.0.1:$Port" --dump $Name --container $script:DevDbContainer
  $code = $LASTEXITCODE
} finally {
  Remove-Item Env:\SMOKE_ADMIN_START_PASSWORD -ErrorAction SilentlyContinue
}
"seed.ps1: Exit-Code $code, Dauer $([int]((Get-Date) - $started).TotalSeconds) s"
exit $code
