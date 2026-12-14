<#
.SYNOPSIS
  Scannt das Backend mit SonarQube (Projekt "checkit-backend"). Voraussetzung: scripts\quality\sonar-up.ps1 lief.

.DESCRIPTION
  Kompiliert das Backend (ohne Tests) und ruft das Sonar-Maven-Plugin auf; Token aus .dev\sonar.env (nie ausgegeben).
  Dauer ca. 1 bis 2 Minuten. Ergebnis im Browser: http://127.0.0.1:39000/dashboard?id=checkit-backend
  Aus einer Werkzeug-Shell ueber scripts\dev\run-detached.ps1 starten (kein Dauerprozess im Vordergrund).
#>
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $repo
$envFile = Join-Path $repo '.dev\sonar.env'
if (-not (Test-Path $envFile)) { Write-Error 'Zugang fehlt: zuerst scripts\quality\sonar-up.ps1 ausfuehren.'; exit 1 }
foreach ($line in (Get-Content $envFile)) { $k, $v = $line -split '=', 2; Set-Item -Path "Env:$k" -Value $v }
. $env:USERPROFILE\.agent-env\java-maven.ps1
mvn -B -ntp -f backend\pom.xml "-Drevision=0.0.0-local" compile org.sonarsource.scanner.maven:sonar-maven-plugin:sonar `
  "-Dsonar.host.url=$env:SONAR_HOST_URL" "-Dsonar.projectKey=checkit-backend" "-Dsonar.projectName=CheckIt Backend"
exit $LASTEXITCODE
