<#
.SYNOPSIS
  Startet SonarQube Community (Compose-Projekt "checkitsonar", http://127.0.0.1:39000) und legt beim ersten Start
  Admin-Passwort und Analyse-Token an. Geheimnisse landen nur in .dev\sonar.env (von Git ignoriert), nie in der Ausgabe.

.DESCRIPTION
  Voraussetzung: Docker Desktop laeuft. Beim ersten Start wird das Standardpasswort "admin" durch ein Zufallspasswort ersetzt.
  Der Server bleibt nach dem Skript laufen; Stopp: docker compose -f scripts\quality\sonar\docker-compose.yml stop
  (Daten bleiben; mit "down -v" wird alles geloescht).
#>
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$compose = Join-Path $PSScriptRoot 'sonar\docker-compose.yml'
$envFile = Join-Path $repo '.dev\sonar.env'
$base = 'http://127.0.0.1:39000'

docker compose -f $compose up -d | Out-Null
$end = (Get-Date).AddMinutes(4); $status = ''
while ((Get-Date) -lt $end) {
  try { $status = (Invoke-RestMethod "$base/api/system/status" -TimeoutSec 3).status } catch { $status = 'nicht erreichbar' }
  if ($status -eq 'UP') { break }
  Start-Sleep 3
}
if ($status -ne 'UP') { Write-Error "SonarQube nicht bereit (Status: $status)"; exit 1 }
if (Test-Path $envFile) { Write-Host "SonarQube bereit: $base (Zugang in .dev\sonar.env)"; exit 0 }

$bytes = New-Object byte[] 18
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$pw = 'Sq-' + [Convert]::ToBase64String($bytes).Replace('+', 'a').Replace('/', 'b').Replace('=', '') + '!9'
$basic = { param($u, $p) @{ Authorization = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("${u}:${p}")) } }
Invoke-RestMethod -Method Post -Uri "$base/api/users/change_password" -Headers (& $basic 'admin' 'admin') `
  -Body @{ login = 'admin'; previousPassword = 'admin'; password = $pw } | Out-Null
$token = Invoke-RestMethod -Method Post -Uri "$base/api/user_tokens/generate" -Headers (& $basic 'admin' $pw) `
  -Body @{ name = 'checkit-scan'; type = 'GLOBAL_ANALYSIS_TOKEN' }
New-Item -ItemType Directory -Force (Split-Path -Parent $envFile) | Out-Null
[IO.File]::WriteAllText($envFile, "SONAR_HOST_URL=$base`nSONAR_ADMIN_PASSWORD=$pw`nSONAR_TOKEN=$($token.token)`n", (New-Object Text.UTF8Encoding($false)))
Write-Host "SonarQube bereit: $base; Zugangsdaten in .dev\sonar.env gespeichert."
