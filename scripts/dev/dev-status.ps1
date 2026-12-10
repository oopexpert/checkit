<#
.SYNOPSIS
  Zeigt den Zustand der Entwicklungsumgebung in einer Zeile je Teil (Datenbank, Backend, Frontend).

.DESCRIPTION
  DB: Container-Zustand und Port; Backend: PID und GET /api/health; Frontend: PID und HTTP-Status der Startseite.
  Nur lesend. Exit-Code 0, wenn alle drei laufen, sonst 1.

.PARAMETER BackendPort
  Backend-Port (Standard 38090).

.PARAMETER FrontendPort
  Frontend-Port (Standard 5173).
#>
param(
  [int]$BackendPort = 38090,
  [int]$FrontendPort = 5173
)
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'common.ps1')

$dbState = Get-DbState
$beProc = Read-PidFile 'backend'
$beAlive = Test-PidAlive $beProc
$beHealth = Get-HttpStatus "http://127.0.0.1:$BackendPort/api/health" 2
$feProc = Read-PidFile 'frontend'
$feAlive = Test-PidAlive $feProc
$feHttp = Get-HttpStatus "http://127.0.0.1:$FrontendPort/" 2

"DB:       $dbState, Container $($script:DevDbContainer), Port $($script:DevDbPort)"
"Backend:  PID $(if ($beAlive) { $beProc } else { '-' }) $(if ($beAlive) { 'laeuft' } else { 'nicht gestartet' }), health $beHealth, Port $BackendPort"
"Frontend: PID $(if ($feAlive) { $feProc } else { '-' }) $(if ($feAlive) { 'laeuft' } else { 'nicht gestartet' }), HTTP $feHttp, Port $FrontendPort"
if ($dbState -eq 'running/healthy' -and $beAlive -and $beHealth -eq 200 -and $feAlive -and $feHttp -eq 200) { exit 0 }
exit 1
