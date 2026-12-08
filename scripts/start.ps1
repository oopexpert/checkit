<#
.SYNOPSIS
  Startet CheckIt in einer sauberen Umgebung (frische Datenbank, zufaelliges Start-Passwort).

.DESCRIPTION
  1. verwirft den eigenen Compose-Stack "checkit" samt Datenbank-Volume (docker compose down -v),
  2. erzeugt ein zufaelliges Initialpasswort fuer den Start-Administrator und uebergibt es
     nur ueber die Umgebung dieses Prozesses (es wird in keine Datei geschrieben),
  3. baut und startet den Stack, wartet bis alle Dienste "healthy" sind,
  4. gibt Adresse, Anmeldename und Initialpasswort aus.

  Das Passwort gilt nur fuer diesen Start. Beim ersten Login verlangt die Anwendung einen Wechsel.
  Alle bisherigen Daten gehen verloren (gewollt: "saubere Umgebung").

.PARAMETER Open
  Oeffnet danach die Anwendung im Standardbrowser.
#>
[CmdletBinding()]
param([switch]$Open)

# Native Programme (docker) schreiben Fortschritt nach stderr; das ist kein Fehler.
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)

function Stop-WithError([string]$Message) {
    Write-Host ''
    Write-Host "FEHLER: $Message" -ForegroundColor Red
    exit 1
}

# Nicht geheime Einstellungen: Prozessumgebung vor .env vor Standardwert (wie docker compose).
function Get-Setting([string]$Name, [string]$Default) {
    $fromEnvironment = [Environment]::GetEnvironmentVariable($Name)
    if ($fromEnvironment) { return $fromEnvironment }
    if (Test-Path -LiteralPath '.env') {
        $line = Get-Content -LiteralPath '.env' | Where-Object { $_ -match "^\s*$Name=(.*)$" } | Select-Object -Last 1
        if ($line -and $Matches[1].Trim()) { return $Matches[1].Trim() }
    }
    return $Default
}

# 20 Zeichen aus gut lesbarem Alphabet (ohne 0/O, 1/l/I), kryptografisch zufaellig, per Doppelklick markierbar.
function New-RandomPassword {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    $limit = 256 - (256 % $alphabet.Length)
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $byte = New-Object byte[] 1
    $result = ''
    while ($result.Length -lt 20) {
        $rng.GetBytes($byte)
        if ($byte[0] -lt $limit) { $result += $alphabet[$byte[0] % $alphabet.Length] }
    }
    $rng.Dispose()
    return $result
}

# --- Voraussetzungen ---------------------------------------------------------------------------
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Stop-WithError 'docker wurde nicht gefunden. Bitte Docker Desktop installieren und starten.' }
& docker info *> $null
if ($LASTEXITCODE -ne 0) { Stop-WithError 'Der Docker-Dienst antwortet nicht. Bitte Docker Desktop starten und erneut versuchen.' }

if (-not (Test-Path -LiteralPath '.env')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env'
    Write-Host '.env fehlte und wurde aus .env.example angelegt (nur Dummy-Werte fuer die lokale Entwicklung).'
}

$bind = Get-Setting 'CHECKIT_BIND_ADDRESS' '127.0.0.1'
$hostName = if ($bind -eq '0.0.0.0') { '127.0.0.1' } else { $bind }
$frontendUrl = 'http://{0}:{1}' -f $hostName, (Get-Setting 'CHECKIT_FRONTEND_PORT' '18081')
$backendHealthUrl = 'http://{0}:{1}/api/health' -f $hostName, (Get-Setting 'CHECKIT_BACKEND_PORT' '18080')

# --- Saubere Umgebung ----------------------------------------------------------------------------
Write-Host 'Verwerfe bisherigen CheckIt-Stack samt Datenbank (docker compose down -v) ...'
& docker compose down -v --remove-orphans
if ($LASTEXITCODE -ne 0) { Stop-WithError 'docker compose down ist fehlgeschlagen.' }

$adminPassword = New-RandomPassword
$env:SECURITY_ADMIN_PASSWORD = $adminPassword

Write-Host 'Baue und starte CheckIt (der erste Build dauert einige Minuten) ...'
& docker compose up -d --build
if ($LASTEXITCODE -ne 0) {
    Remove-Item Env:\SECURITY_ADMIN_PASSWORD -ErrorAction SilentlyContinue
    Stop-WithError 'docker compose up ist fehlgeschlagen (belegte Ports? Siehe Meldung oben, Ports in .env aenderbar).'
}

# --- Warten auf Bereitschaft ---------------------------------------------------------------------
Write-Host 'Warte auf Datenbank, Backend und Frontend ...'
$deadline = (Get-Date).AddMinutes(5)
$ready = $false
do {
    Start-Sleep -Seconds 3
    $ids = @(& docker compose ps -q)
    $states = @($ids | ForEach-Object { (& docker inspect -f '{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{end}}' $_) })
    if ($ids.Count -eq 3 -and @($states | Where-Object { $_ -eq 'running/healthy' }).Count -eq 3) { $ready = $true; break }
    if (@($states | Where-Object { $_ -match '^(exited|dead)/|/unhealthy$' }).Count -gt 0) { break }
} while ((Get-Date) -lt $deadline)

Remove-Item Env:\SECURITY_ADMIN_PASSWORD -ErrorAction SilentlyContinue

if (-not $ready) {
    Write-Host ''
    Write-Host 'Letzte Backend-Logzeilen:' -ForegroundColor Yellow
    & docker compose logs --tail 30 backend
    Stop-WithError 'CheckIt ist nicht bereit geworden (siehe Logzeilen oben und "docker compose ps").'
}

# --- Ausgabe -------------------------------------------------------------------------------------
Write-Host ''
Write-Host '  CheckIt laeuft.' -ForegroundColor Green
Write-Host ''
Write-Host "  Anwendung:    $frontendUrl"
Write-Host "  Status:       $frontendUrl/status   (Backend: $backendHealthUrl)"
Write-Host '  Anmeldename:  security_admin'
Write-Host "  Passwort:     $adminPassword" -ForegroundColor Yellow
Write-Host ''
Write-Host '  Das Passwort ist nur fuer diesen Start gueltig und wird beim ersten Login zum Wechsel verlangt.'
Write-Host '  Logs:         docker compose logs -f backend'
Write-Host '  Stoppen:      docker compose down       (Daten behalten)'
Write-Host '  Neu starten:  scripts\start.ps1         (verwirft alle Daten, neues Passwort)'
Write-Host ''

if ($Open) { Start-Process $frontendUrl }
