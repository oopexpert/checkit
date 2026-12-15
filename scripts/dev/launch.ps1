<#
.SYNOPSIS
  Startet Dev-Backend oder Dev-Frontend und wartet auf dessen Ende (wird von backend-up.ps1/frontend-up.ps1 abgekoppelt gestartet).

.DESCRIPTION
  Warum es dieses Skript gibt: Ein per Start-Process aus einer Werkzeug-Shell gestarteter Prozess erbt deren Ein-/Ausgabe-Handles;
  die Shell (und jeder Agenten-Befehl) kehrt dann erst zurueck, wenn der Prozess endet (Beleg 2026-12-11: Befehl haengt, obwohl
  alles laeuft). backend-up.ps1/frontend-up.ps1 starten dieses Skript deshalb ueber WMI (Win32_Process.Create), das keine Handles
  vererbt. Dieses Skript setzt die Umgebung (Passwoerter aus der lokalen .env, nie auf der Kommandozeile), startet den
  eigentlichen Prozess mit Ausgabe in .dev\*.log, schreibt dessen PID nach .dev\<Kind>.pid und wartet.

.PARAMETER Kind
  backend oder frontend.
.PARAMETER Port
  Port des Dienstes.
.PARAMETER JavaExe
  Pfad zur java.exe (nur backend).
.PARAMETER ApiTarget
  Ziel des /api-Proxys (nur frontend).
#>
param(
  [Parameter(Mandatory)][ValidateSet('backend', 'frontend')][string]$Kind,
  [Parameter(Mandatory)][int]$Port,
  [string]$JavaExe = '',
  [string]$ApiTarget = 'http://127.0.0.1:38090'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
Initialize-DevDir
$log = Join-Path $script:DevDir "$Kind.log"
$errLog = Join-Path $script:DevDir "$Kind.err.log"

if ($Kind -eq 'backend') {
  $envMap = Read-DotEnv
  $dbName = if ($envMap['POSTGRES_DB']) { $envMap['POSTGRES_DB'] } else { 'checkit' }
  $dbUser = if ($envMap['POSTGRES_USER']) { $envMap['POSTGRES_USER'] } else { 'checkit' }
  $vars = [ordered]@{
    CHECKIT_DB_URL          = "jdbc:postgresql://127.0.0.1:$($script:DevDbPort)/${dbName}?connectTimeout=2&socketTimeout=30&ApplicationName=checkit-backend-dev"
    CHECKIT_DB_USER         = $dbUser
    CHECKIT_DB_PASSWORD     = $envMap['POSTGRES_PASSWORD']
    CHECKIT_HTTP_HOST       = '127.0.0.1'
    CHECKIT_HTTP_PORT       = "$Port"
    SECURITY_ADMIN_PASSWORD = $envMap['SECURITY_ADMIN_PASSWORD']
    CHECKIT_ALLOWED_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173'
    CHECKIT_COOKIE_SECURE   = 'false'
    # Nur Dev-/Rauchtest-Backend: schwaecht die Passwort-Hash-Staerke ab (Hash ca. 3 ms statt 0,5 s). Nie im Betrieb; das Backend lehnt die
    # Kombination mit CHECKIT_COOKIE_SECURE=true ab. Die Datenbasis (seed.ps1) entsteht ebenfalls so; der Standard-Hasher hebt solche Hashes
    # beim naechsten Login automatisch an.
    CHECKIT_PASSWORD_HASH_ITERATIONS = '1000'
  }
  if ($envMap['CHECKIT_CSRF_SECRET']) { $vars['CHECKIT_CSRF_SECRET'] = $envMap['CHECKIT_CSRF_SECRET'] }
  foreach ($k in $vars.Keys) { [Environment]::SetEnvironmentVariable($k, $vars[$k], 'Process') }
  $targetDir = Join-Path $script:RepoRoot 'backend\target'
  $classpath = "$(Join-Path $targetDir 'checkit-backend.jar');$(Join-Path $targetDir 'lib')\*"
  $proc = Start-Process -FilePath $JavaExe -ArgumentList @('-cp', "`"$classpath`"", 'de.oopexpert.checkit.bootstrap.Main') `
    -WorkingDirectory $script:RepoRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $log -RedirectStandardError $errLog
} else {
  [Environment]::SetEnvironmentVariable('CHECKIT_API_TARGET', $ApiTarget, 'Process')
  $npm = (Get-Command npm.cmd).Source
  $proc = Start-Process -FilePath $npm -ArgumentList @('run', 'dev', '--', '--port', "$Port", '--strictPort', '--host', '127.0.0.1') `
    -WorkingDirectory (Join-Path $script:RepoRoot 'frontend') -WindowStyle Hidden -PassThru -RedirectStandardOutput $log -RedirectStandardError $errLog
}
[System.IO.File]::WriteAllText((Join-Path $script:DevDir "$Kind.pid"), "$($proc.Id)")
$proc.WaitForExit()
