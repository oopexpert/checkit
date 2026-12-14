<#
.SYNOPSIS
  Scannt das Frontend mit SonarQube (Projekt "checkit-frontend"). Voraussetzung: scripts\quality\sonar-up.ps1 lief.

.DESCRIPTION
  Nutzt den npm-Scanner (@sonar/scan) ohne Installation im Projekt; Einstellungen in frontend\sonar-project.properties,
  Token aus .dev\sonar.env (nie ausgegeben). Ergebnis: http://127.0.0.1:39000/dashboard?id=checkit-frontend
  Aus einer Werkzeug-Shell ueber scripts\dev\run-detached.ps1 starten.
#>
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$envFile = Join-Path $repo '.dev\sonar.env'
if (-not (Test-Path $envFile)) { Write-Error 'Zugang fehlt: zuerst scripts\quality\sonar-up.ps1 ausfuehren.'; exit 1 }
foreach ($line in (Get-Content $envFile)) { $k, $v = $line -split '=', 2; Set-Item -Path "Env:$k" -Value $v }
Set-Location (Join-Path $repo 'frontend')
npx --yes @sonar/scan "-Dsonar.host.url=$env:SONAR_HOST_URL"
exit $LASTEXITCODE
