<#
.SYNOPSIS
  Startet ein PowerShell-Skript abgekoppelt UND ohne sichtbares Fenster (WMI, ShowWindow = 0) und kehrt sofort zurueck.

.DESCRIPTION
  Fuer lange Laeufe (Rauchtest, Seed, Maven) aus einer Werkzeug-Shell: Start-Process haengt, weil der Kindprozess die
  Ein-/Ausgabe-Handles erbt (Beleg 2026-12-11); WMI vererbt sie nicht. Ohne Startinformation oeffnet WMI aber ein sichtbares
  Konsolenfenster; hier wird es mit ShowWindow = 0 versteckt. Die Ausgabe schreibt das gestartete Skript selbst in eine Datei.

.PARAMETER File
  Pfad des PowerShell-Skripts (.ps1), das ausgefuehrt wird.

.PARAMETER WorkDir
  Arbeitsverzeichnis (Standard: Repo-Wurzel).

.EXAMPLE
  powershell -NoProfile -File scripts\dev\run-detached.ps1 -File $env:TEMP\opencode\mein-lauf.ps1
  Ausgabe: PID des gestarteten Prozesses (0 bei Fehler). Fortschritt aus der Ausgabedatei des Skripts lesen.
#>
param(
  [Parameter(Mandatory)][string]$File,
  [string]$WorkDir = ''
)
$ErrorActionPreference = 'Stop'
if (-not $WorkDir) { $WorkDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot) }
$full = (Resolve-Path -LiteralPath $File).Path
$startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
$line = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$full`""
$result = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $line; CurrentDirectory = $WorkDir; ProcessStartupInformation = $startup }
if ($result.ReturnValue -ne 0) { Write-Output 0; exit 1 }
Write-Output $result.ProcessId
