<#
.SYNOPSIS
  Gemeinsame Hilfsfunktionen der Entwicklungsskripte (wird per Punkt-Aufruf eingebunden, nicht direkt ausgefuehrt).

.DESCRIPTION
  Stellt bereit: Repo-Wurzel, Arbeitsordner .dev (PID-Dateien und Logs), Lesen der lokalen .env (nie ausgeben),
  HTTP-Abfrage mit kurzem Zeitlimit, Prozesssteuerung ueber PID-Dateien (nur diese Prozesse, nie ueber Namensmuster)
  und Docker-Abfragen fuer das Compose-Projekt "checkitdev".
#>

$script:RepoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$script:DevDir = Join-Path $script:RepoRoot '.dev'
$script:DevProject = 'checkitdev'
$script:DevDbPort = 58442
$script:DevDbContainer = 'checkitdev-db-1'

function Initialize-DevDir {
  if (-not (Test-Path -LiteralPath $script:DevDir)) { New-Item -ItemType Directory -Path $script:DevDir | Out-Null }
}

# Liest die lokale .env als Hashtable. Werte werden nie ausgegeben.
function Read-DotEnv {
  $file = Join-Path $script:RepoRoot '.env'
  $result = @{}
  if (-not (Test-Path -LiteralPath $file)) { return $result }
  foreach ($line in [System.IO.File]::ReadAllLines($file)) {
    $t = $line.Trim()
    if ($t -eq '' -or $t.StartsWith('#')) { continue }
    $i = $t.IndexOf('=')
    if ($i -lt 1) { continue }
    $key = $t.Substring(0, $i).Trim()
    $value = $t.Substring($i + 1).Trim()
    if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'")))) {
      $value = $value.Substring(1, $value.Length - 2)
    }
    $result[$key] = $value
  }
  return $result
}

# Liefert den HTTP-Statuscode (0 = nicht erreichbar). Kurzes Zeitlimit, nie blockierend.
function Get-HttpStatus([string]$url, [int]$timeoutSec = 3) {
  try {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec $timeoutSec
    return [int]$r.StatusCode
  } catch {
    $resp = $_.Exception.Response
    if ($resp -ne $null) { return [int]$resp.StatusCode }
    return 0
  }
}

# Lauscht ein Prozess auf dem Port? Liefert die PID oder 0.
function Get-PortOwner([int]$port) {
  $c = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { return [int]$c.OwningProcess }
  return 0
}

function Read-PidFile([string]$name) {
  $file = Join-Path $script:DevDir "$name.pid"
  if (-not (Test-Path -LiteralPath $file)) { return 0 }
  $text = ([System.IO.File]::ReadAllText($file)).Trim()
  $n = 0
  if ([int]::TryParse($text, [ref]$n)) { return $n }
  return 0
}

function Test-PidAlive([int]$processId) {
  if ($processId -le 0) { return $false }
  return ($null -ne (Get-Process -Id $processId -ErrorAction SilentlyContinue))
}

# Beendet den in <Name>.pid gemerkten Prozess samt Prozessbaum (Windows: npm startet node als Kindprozess).
# Gibt $true zurueck, wenn ein Prozess beendet wurde.
function Stop-PidFileProcess([string]$name) {
  $file = Join-Path $script:DevDir "$name.pid"
  $processId = Read-PidFile $name
  $stopped = $false
  if (Test-PidAlive $processId) {
    & taskkill /PID $processId /T /F 2>&1 | Out-Null
    $deadline = (Get-Date).AddSeconds(10)
    while ((Test-PidAlive $processId) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 200 }
    $stopped = $true
  }
  if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file -Force }
  return $stopped
}

# Startet scripts\dev\launch.ps1 abgekoppelt (WMI vererbt keine Handles; sonst haengt der aufrufende Befehl, bis der Dienst endet).
# Liefert die PID des eigentlichen Dienstes (aus <Kind>.pid) oder 0, wenn sie nicht rechtzeitig erscheint.
function Start-DevService([string]$kind, [int]$port, [string]$javaExe = '', [string]$apiTarget = 'http://127.0.0.1:38090') {
  $pidFile = Join-Path $script:DevDir "$kind.pid"
  if (Test-Path -LiteralPath $pidFile) { Remove-Item -LiteralPath $pidFile -Force }
  $launcher = Join-Path $PSScriptRoot 'launch.ps1'
  $line = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$launcher`" -Kind $kind -Port $port"
  if ($kind -eq 'backend') { $line += " -JavaExe `"$javaExe`"" } else { $line += " -ApiTarget `"$apiTarget`"" }
  # ShowWindow = 0 (SW_HIDE): ohne Startinformation oeffnet WMI ein sichtbares Konsolenfenster fuer den Launcher.
  $startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
  $result = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $line; CurrentDirectory = $script:RepoRoot; ProcessStartupInformation = $startup }
  if ($result.ReturnValue -ne 0) { return 0 }
  $deadline = (Get-Date).AddSeconds(15)
  while (-not (Test-Path -LiteralPath $pidFile) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 200 }
  return (Read-PidFile $kind)
}

# Ende einer Logdatei (fuer Fehlermeldungen)
function Show-LogTail([string]$path, [int]$lines = 25) {
  if (Test-Path -LiteralPath $path) {
    "--- Ende von $path ---"
    Get-Content -LiteralPath $path -Tail $lines
  }
}

# Container-Zustand der Dev-Datenbank: "none", "exited", "running/<health>" usw.
function Get-DbState {
  $state = docker inspect -f "{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{else}}-{{end}}" $script:DevDbContainer 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $state) { return 'none' }
  return ($state | Select-Object -First 1).Trim()
}
