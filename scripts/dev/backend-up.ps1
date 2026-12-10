<#
.SYNOPSIS
  Baut (bei Bedarf) und startet das Backend als lokalen Java-Hintergrundprozess gegen die Entwicklungs-Datenbank.

.DESCRIPTION
  Mit -Rebuild oder fehlendem Jar: "mvn package -DskipTests" (JDK 21/Maven per java-maven.ps1; die Build-Ausgabe
  steht in .dev/backend-build.log, ausgegeben wird nur die Ergebniszeile). Danach wird ein bereits laufender
  Dev-Backend-Prozess (.dev/backend.pid) beendet (nur dieser, nie ueber Namensmuster) und
    java -cp backend/target/checkit-backend.jar;backend/target/lib/* de.oopexpert.checkit.bootstrap.Main
  gestartet (wie die Docker-Datei; der Launcher expandiert "lib/*"). Konfiguration per Umgebungsvariablen:
  CHECKIT_DB_URL (127.0.0.1:58442, Datenbankname POSTGRES_DB der .env, Standard checkit), CHECKIT_DB_USER/PASSWORD
  und SECURITY_ADMIN_PASSWORD aus der lokalen .env (nie ausgegeben), CHECKIT_HTTP_HOST=127.0.0.1, CHECKIT_HTTP_PORT,
  CHECKIT_ALLOWED_ORIGINS fuer den Vite-Dev-Server (5173). Wartet bis GET /api/health 200 liefert (90 s); sonst
  Ende des Logs und Exit-Code 1. PID/Log: .dev/backend.pid, .dev/backend.log (stdout), .dev/backend.err.log (stderr).
  Voraussetzung: Datenbank laeuft (db-up.ps1).

.PARAMETER Rebuild
  Backend neu bauen (noetig nach jeder Backend-Aenderung; es gibt keinen Hot Reload).

.PARAMETER Port
  HTTP-Port des Backends (Standard 38090).
#>
param(
  [switch]$Rebuild,
  [int]$Port = 38090
)
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'common.ps1')
Initialize-DevDir

$envMap = Read-DotEnv
foreach ($k in 'POSTGRES_PASSWORD', 'SECURITY_ADMIN_PASSWORD') {
  if (-not $envMap.ContainsKey($k) -or [string]::IsNullOrEmpty($envMap[$k])) {
    "FEHLER: $k fehlt in der lokalen .env (Abhilfe: Copy-Item .env.example .env und Wert setzen)."
    exit 1
  }
}
if ((Get-DbState) -ne 'running/healthy') {
  'FEHLER: Die Entwicklungs-Datenbank laeuft nicht oder ist nicht gesund. Abhilfe: scripts\dev\db-up.ps1'
  exit 1
}

$backendDir = Join-Path $script:RepoRoot 'backend'
$jar = Join-Path $backendDir 'target\checkit-backend.jar'
$libDir = Join-Path $backendDir 'target\lib'

if ($Rebuild -or -not (Test-Path -LiteralPath $jar) -or -not (Test-Path -LiteralPath $libDir)) {
  . (Join-Path $env:USERPROFILE '.agent-env\java-maven.ps1')
  $buildLog = Join-Path $script:DevDir 'backend-build.log'
  $t = Get-Date
  'Baue Backend (mvn package -DskipTests) ...'
  Push-Location -LiteralPath $backendDir
  try { cmd /c "mvn -B -ntp package -DskipTests > `"$buildLog`" 2>&1" } finally { Pop-Location }
  $result = Select-String -LiteralPath $buildLog -Pattern 'BUILD (SUCCESS|FAILURE)' | Select-Object -Last 1
  $secs = [int]((Get-Date) - $t).TotalSeconds
  if (-not $result -or $result.Line -notmatch 'SUCCESS') {
    "FEHLER: Build fehlgeschlagen nach $secs s (Log: $buildLog)."
    Show-LogTail $buildLog 25
    exit 1
  }
  "Build: $($result.Line.Trim()) nach $secs s."
} else {
  $newest = Get-ChildItem -LiteralPath (Join-Path $backendDir 'src\main') -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($newest -and $newest.LastWriteTime -gt (Get-Item -LiteralPath $jar).LastWriteTime) {
    'HINWEIS: Quellen sind neuer als das Jar. Fuer die Aenderung: backend-up.ps1 -Rebuild.'
  }
}
if (-not (Test-Path -LiteralPath $jar) -or -not (Test-Path -LiteralPath $libDir)) { "FEHLER: Jar oder lib-Ordner fehlt unter $backendDir\target."; exit 1 }

# Java: aus PATH; fehlt es (kein Build gelaufen), JDK per java-maven.ps1 setzen
if (-not (Get-Command java -ErrorAction SilentlyContinue) -or ((& java -version 2>&1 | Out-String) -notmatch '"21')) {
  . (Join-Path $env:USERPROFILE '.agent-env\java-maven.ps1')
}

if (Stop-PidFileProcess 'backend') { 'Vorheriger Dev-Backend-Prozess beendet.' }
$owner = Get-PortOwner $Port
if ($owner -ne 0) {
  "FEHLER: Port $Port ist von einem fremden Prozess belegt (PID $owner). Anderen Port waehlen (-Port) oder den Prozess selbst beenden."
  exit 1
}

$dbName = if ($envMap.ContainsKey('POSTGRES_DB') -and $envMap['POSTGRES_DB']) { $envMap['POSTGRES_DB'] } else { 'checkit' }
$dbUser = if ($envMap.ContainsKey('POSTGRES_USER') -and $envMap['POSTGRES_USER']) { $envMap['POSTGRES_USER'] } else { 'checkit' }
$vars = [ordered]@{
  CHECKIT_DB_URL          = "jdbc:postgresql://127.0.0.1:$($script:DevDbPort)/${dbName}?connectTimeout=2&socketTimeout=30&ApplicationName=checkit-backend-dev"
  CHECKIT_DB_USER         = $dbUser
  CHECKIT_DB_PASSWORD     = $envMap['POSTGRES_PASSWORD']
  CHECKIT_HTTP_HOST       = '127.0.0.1'
  CHECKIT_HTTP_PORT       = "$Port"
  SECURITY_ADMIN_PASSWORD = $envMap['SECURITY_ADMIN_PASSWORD']
  CHECKIT_ALLOWED_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173'
  CHECKIT_COOKIE_SECURE   = 'false'
}
if ($envMap.ContainsKey('CHECKIT_CSRF_SECRET') -and $envMap['CHECKIT_CSRF_SECRET']) { $vars['CHECKIT_CSRF_SECRET'] = $envMap['CHECKIT_CSRF_SECRET'] }

$log = Join-Path $script:DevDir 'backend.log'
$errLog = Join-Path $script:DevDir 'backend.err.log'
$t = Get-Date
$backendPid = Start-DevService 'backend' $Port (Get-Command java).Source
if ($backendPid -le 0) { 'FEHLER: Backend-Prozess konnte nicht gestartet werden (keine PID).'; exit 1 }
$proc = Get-Process -Id $backendPid -ErrorAction SilentlyContinue
"Backend gestartet (PID $backendPid, Port $Port), warte auf /api/health ..."

$deadline = (Get-Date).AddSeconds(90)
$status = 0
while ((Get-Date) -lt $deadline) {
  if (-not (Test-PidAlive $backendPid)) { break }
  $status = Get-HttpStatus "http://127.0.0.1:$Port/api/health" 2
  if ($status -eq 200) { break }
  Start-Sleep -Milliseconds 500
}
if ($status -ne 200) {
  if (-not (Test-PidAlive $backendPid)) { 'FEHLER: Backend-Prozess ist beendet.' } else { 'FEHLER: Backend nach 90 s nicht gesund (letzter Status: ' + $status + ').'; Stop-PidFileProcess 'backend' | Out-Null }
  Show-LogTail $log 25
  Show-LogTail $errLog 15
  exit 1
}
"Backend bereit: http://127.0.0.1:$Port (health 200 nach $([math]::Round(((Get-Date) - $t).TotalSeconds, 1)) s)."
exit 0
