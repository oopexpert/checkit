<#
.SYNOPSIS
  Beendet Dev-Backend und Dev-Frontend (nur die Prozesse aus .dev/*.pid); die Datenbank laeuft weiter.

.DESCRIPTION
  Beendet das Frontend samt Prozessbaum (taskkill /T) und das Backend. Mit -WithDb wird auch das Compose-Projekt
  "checkitdev" heruntergefahren (down -v, das Volume und damit der Datenstand gehen verloren). Die Projekte
  "checkit" und "checkitsmoke" werden nie angefasst. Exit-Code 0.

.PARAMETER WithDb
  Datenbank-Container und Volume des Projekts checkitdev ebenfalls entfernen.
#>
param(
  [switch]$WithDb
)
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'common.ps1')

foreach ($name in 'frontend', 'backend') {
  $processId = Read-PidFile $name
  if (Stop-PidFileProcess $name) { "$name beendet (PID $processId, Prozessbaum)." } else { "$name lief nicht (keine lebende PID in .dev\$name.pid)." }
}
if ($WithDb) {
  Set-Location -LiteralPath $script:RepoRoot
  $env:CHECKIT_DB_PORT = "$($script:DevDbPort)"
  docker compose -p $script:DevProject down -v 2>&1 | Out-Null
  "Projekt $($script:DevProject) heruntergefahren (down -v)."
} else {
  "Datenbank bleibt laufen (Projekt $($script:DevProject)); mit -WithDb auch herunterfahren."
}
exit 0
