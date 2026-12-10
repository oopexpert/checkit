<#
.SYNOPSIS
  Startet den Vite-Dev-Server (Hot Reload) als Hintergrundprozess mit Proxy /api auf das Backend.

.DESCRIPTION
  Startet "npm run dev -- --port <Port> --strictPort --host 127.0.0.1" im Ordner frontend mit CHECKIT_API_TARGET
  (siehe frontend/vite.config.ts). PID/Log: .dev/frontend.pid, .dev/frontend.log (stdout), .dev/frontend.err.log.
  Wartet bis http://127.0.0.1:<Port>/ antwortet (60 s). Laeuft der Dev-Server schon (PID-Datei, Port antwortet),
  passiert nichts: Frontend-Aenderungen brauchen keinen Neustart (Hot Reload). Antwortet der Port, gehoert aber
  nicht zu dieser PID-Datei, bricht das Skript ab (fremder Prozess). Stoppen: dev-down.ps1 (beendet den
  Prozessbaum, weil npm unter Windows node als Kindprozess startet). Voraussetzung: "npm ci" im Ordner frontend.
  Exit-Code 0 = bereit, 1 = Fehler.

.PARAMETER Port
  Port des Dev-Servers (Standard 5173; das Backend erlaubt als Origin nur 5173).

.PARAMETER ApiTarget
  Ziel des /api-Proxys (Standard http://127.0.0.1:38090, das Dev-Backend).
#>
param(
  [int]$Port = 5173,
  [string]$ApiTarget = 'http://127.0.0.1:38090'
)
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'common.ps1')
Initialize-DevDir

$frontendDir = Join-Path $script:RepoRoot 'frontend'
if (-not (Test-Path -LiteralPath (Join-Path $frontendDir 'node_modules'))) {
  'FEHLER: frontend\node_modules fehlt. Abhilfe: im Ordner frontend "npm ci" ausfuehren.'
  exit 1
}

$existing = Read-PidFile 'frontend'
$status = Get-HttpStatus "http://127.0.0.1:$Port/" 2
if ((Test-PidAlive $existing) -and $status -eq 200) {
  "Frontend laeuft bereits (PID $existing, http://127.0.0.1:$Port, HTTP $status). Nichts zu tun (Hot Reload)."
  exit 0
}
if (Test-PidAlive $existing) {
  "Frontend-Prozess (PID $existing) antwortet nicht; beende ihn und starte neu."
  Stop-PidFileProcess 'frontend' | Out-Null
}
$owner = Get-PortOwner $Port
if ($owner -ne 0) {
  "FEHLER: Port $Port ist von einem fremden Prozess belegt (PID $owner, nicht aus .dev/frontend.pid). Den Prozess selbst beenden."
  exit 1
}

$log = Join-Path $script:DevDir 'frontend.log'
$errLog = Join-Path $script:DevDir 'frontend.err.log'
$t = Get-Date
$frontendPid = Start-DevService 'frontend' $Port '' $ApiTarget
if ($frontendPid -le 0) { 'FEHLER: Frontend-Prozess konnte nicht gestartet werden (keine PID).'; exit 1 }
"Frontend gestartet (PID $frontendPid, Port $Port, Proxy /api -> $ApiTarget), warte auf Antwort ..."

$deadline = (Get-Date).AddSeconds(60)
$status = 0
while ((Get-Date) -lt $deadline) {
  if (-not (Test-PidAlive $frontendPid)) { break }
  $status = Get-HttpStatus "http://127.0.0.1:$Port/" 2
  if ($status -eq 200) { break }
  Start-Sleep -Milliseconds 500
}
if ($status -ne 200) {
  if (-not (Test-PidAlive $frontendPid)) { 'FEHLER: Frontend-Prozess ist beendet.' } else { 'FEHLER: Frontend nach 60 s nicht bereit (letzter Status: ' + $status + ').'; Stop-PidFileProcess 'frontend' | Out-Null }
  Show-LogTail $log 20
  Show-LogTail $errLog 20
  exit 1
}
"Frontend bereit: http://127.0.0.1:$Port (HTTP 200 nach $([math]::Round(((Get-Date) - $t).TotalSeconds, 1)) s)."
exit 0
