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

  Datenbasis (Standard): Liegt der Abzug scripts\smoke\snapshots\<Snapshot>.dump vor (lokal erzeugt mit
  scripts\smoke\seed.ps1, nicht versioniert) und ist sein Flyway-Stand nicht neuer als der Code, wird er nach dem
  Start der Datenbank und VOR dem Start des Backends eingespielt. Dann enthaelt die Umgebung die Testdaten
  (Mandant "Klinik Nord", Konten security_admin, anna, ben, cora mit den Dummy-Passwoertern aus
  scripts\smoke\seed-accounts.json) statt eines zufaelligen Passworts. Fehlt oder passt der Abzug nicht, startet
  das Skript mit leerer Datenbank und nennt den Grund.

.PARAMETER Open
  Oeffnet danach die Anwendung im Standardbrowser.

.PARAMETER Leer
  Keine Datenbasis einspielen: leere Datenbank mit zufaelligem Start-Passwort (wie frueher).

.PARAMETER Snapshot
  Name des Abzugs unter scripts\smoke\snapshots (Standard: basis).
#>
[CmdletBinding()]
param([switch]$Open, [switch]$Leer, [string]$Snapshot = 'basis')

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

# --- Datenbasis (optional) -------------------------------------------------------------------------
# Rueckgabe: $null = nicht einspielen (Grund wurde ausgegeben), sonst Pfad der Abzugsdatei.
function Get-UsableSnapshot([string]$Name) {
    $dumpFile = Join-Path $PSScriptRoot "smoke\snapshots\$Name.dump"
    $metaFile = Join-Path $PSScriptRoot "smoke\snapshots\$Name.json"
    if (-not (Test-Path -LiteralPath $dumpFile) -or -not (Test-Path -LiteralPath $metaFile)) {
        Write-Host "Hinweis: Kein Abzug '$Name' vorhanden (scripts\smoke\seed.ps1 erzeugt ihn); starte mit leerer Datenbank." -ForegroundColor Yellow
        return $null
    }
    $meta = Get-Content -LiteralPath $metaFile -Raw | ConvertFrom-Json
    $latest = (Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot '..\backend\src\main\resources\db\migration') -Filter 'V*__*.sql' |
        ForEach-Object { [int](($_.Name -replace '^V(\d+)__.*$', '$1')) } | Measure-Object -Maximum).Maximum
    if ([int]$meta.flywayVersion -gt $latest) {
        Write-Host "Hinweis: Abzug '$Name' hat Flyway-Stand $($meta.flywayVersion), der Code nur $latest; starte mit leerer Datenbank." -ForegroundColor Yellow
        return $null
    }
    if ([int]$meta.flywayVersion -lt $latest) {
        Write-Host "Hinweis: Abzug '$Name' ist aelter (Flyway $($meta.flywayVersion), Code $latest); das Backend migriert beim Start nach." -ForegroundColor Yellow
    }
    return $dumpFile
}

$dumpFile = $null
if (-not $Leer) { $dumpFile = Get-UsableSnapshot $Snapshot }

if ($dumpFile) {
    Write-Host "Starte Datenbank und spiele Abzug '$Snapshot' ein ..."
    & docker compose up -d db
    if ($LASTEXITCODE -ne 0) { Remove-Item Env:\SECURITY_ADMIN_PASSWORD -ErrorAction SilentlyContinue; Stop-WithError 'Die Datenbank konnte nicht gestartet werden (belegte Ports? Ports in .env aenderbar).' }
    $dbId = (& docker compose ps -q db | Select-Object -First 1)
    $dbDeadline = (Get-Date).AddSeconds(90)
    do {
        Start-Sleep -Seconds 2
        $dbState = (& docker inspect -f '{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{end}}' $dbId)
    } while ($dbState -ne 'running/healthy' -and (Get-Date) -lt $dbDeadline)
    if ($dbState -ne 'running/healthy') { Remove-Item Env:\SECURITY_ADMIN_PASSWORD -ErrorAction SilentlyContinue; Stop-WithError 'Die Datenbank wurde nicht gesund (docker compose logs db).' }
    & docker cp $dumpFile "${dbId}:/tmp/restore.dump" *> $null
    if ($LASTEXITCODE -ne 0) { Remove-Item Env:\SECURITY_ADMIN_PASSWORD -ErrorAction SilentlyContinue; Stop-WithError 'Der Abzug konnte nicht in den Datenbank-Container kopiert werden.' }
    $restoreOut = & docker exec $dbId sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error /tmp/restore.dump' 2>&1
    $restoreCode = $LASTEXITCODE
    & docker exec $dbId rm -f /tmp/restore.dump *> $null
    if ($restoreCode -ne 0) {
        Remove-Item Env:\SECURITY_ADMIN_PASSWORD -ErrorAction SilentlyContinue
        Stop-WithError "Der Abzug ist defekt oder nicht einspielbar (pg_restore): $($restoreOut | Select-Object -First 3)"
    }
    Write-Host 'Abzug eingespielt.'
}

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
if ($dumpFile) {
    $accountsFile = Join-Path $PSScriptRoot 'smoke\seed-accounts.json'
    Write-Host "  Datenbasis:   Abzug '$Snapshot' eingespielt (Mandant Klinik Nord u. a.)"
    Write-Host '  Konten (Dummy-Passwoerter, nur lokal):'
    if (Test-Path -LiteralPath $accountsFile) {
        $accounts = Get-Content -LiteralPath $accountsFile -Raw | ConvertFrom-Json
        foreach ($key in 'admin', 'anna', 'ben', 'cora') {
            if ($accounts.$key) { Write-Host ('    {0,-16} {1}' -f $accounts.$key.username, $accounts.$key.password) -ForegroundColor Yellow }
        }
    }
    Write-Host ''
    Write-Host '  Ohne Daten starten: scripts\start.ps1 -Leer'
} else {
    Write-Host '  Anmeldename:  security_admin'
    Write-Host "  Passwort:     $adminPassword" -ForegroundColor Yellow
    Write-Host ''
    Write-Host '  Das Passwort ist nur fuer diesen Start gueltig und wird beim ersten Login zum Wechsel verlangt.'
}
Write-Host '  Logs:         docker compose logs -f backend'
Write-Host '  Stoppen:      docker compose down       (Daten behalten)'
Write-Host '  Neu starten:  scripts\start.ps1         (verwirft alle Daten, spielt die Datenbasis neu ein)'
Write-Host ''

if ($Open) { Start-Process $frontendUrl }
