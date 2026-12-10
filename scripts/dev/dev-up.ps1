<#
.SYNOPSIS
  Startet die Entwicklungsumgebung ohne Docker fuer die Anwendung: Datenbank (Container), Backend (Java), Frontend (Vite).

.DESCRIPTION
  Ruft db-up.ps1, backend-up.ps1 und frontend-up.ps1 in dieser Reihenfolge auf und bricht beim ersten Fehler mit
  dessen Exit-Code ab. Am Ende werden die URLs ausgegeben. Typischer Ablauf: einmal "dev-up.ps1 -Fresh" (Abzug
  einspielen), danach brauchen Frontend-Aenderungen keinen Neustart (Hot Reload); nach Backend-Aenderungen
  "backend-up.ps1 -Rebuild". Die Projekte "checkit" und "checkitsmoke" werden nie angefasst.

.PARAMETER Fresh
  Datenbank neu aufsetzen und Abzug einspielen (db-up.ps1 -Fresh).

.PARAMETER Rebuild
  Backend neu bauen (backend-up.ps1 -Rebuild).

.PARAMETER Name
  Name des Abzugs (Standard: basis).

.PARAMETER AllowEmpty
  Fehlt der Abzug, mit leerer Datenbank fortfahren (nur mit -Fresh wirksam).
#>
param(
  [switch]$Fresh,
  [switch]$Rebuild,
  [string]$Name = 'basis',
  [switch]$AllowEmpty
)
$ErrorActionPreference = 'Continue'
$t = Get-Date

& (Join-Path $PSScriptRoot 'db-up.ps1') -Name $Name -Fresh:$Fresh -AllowEmpty:$AllowEmpty
if ($LASTEXITCODE -ne 0) { 'dev-up abgebrochen (Datenbank).'; exit $LASTEXITCODE }

& (Join-Path $PSScriptRoot 'backend-up.ps1') -Rebuild:$Rebuild
if ($LASTEXITCODE -ne 0) { 'dev-up abgebrochen (Backend).'; exit $LASTEXITCODE }

& (Join-Path $PSScriptRoot 'frontend-up.ps1')
if ($LASTEXITCODE -ne 0) { 'dev-up abgebrochen (Frontend).'; exit $LASTEXITCODE }

''
"Entwicklungsumgebung bereit nach $([int]((Get-Date) - $t).TotalSeconds) s:"
'  Frontend: http://127.0.0.1:5173'
'  Backend:  http://127.0.0.1:38090'
'  Status:   scripts\dev\dev-status.ps1, Beenden: scripts\dev\dev-down.ps1'
exit 0
