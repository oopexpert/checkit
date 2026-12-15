<#
.SYNOPSIS
  Startet einen frischen Rauchtest-Stack im EIGENEN Compose-Projekt und den Rauchtest im Hintergrund.

.DESCRIPTION
  Laeuft parallel zu einer eigenen Instanz (Projekt "checkit", Ports 18080/18081/55440), ohne sie anzufassen:
  Projekt "checkitsmoke" mit den Ports 58441 (DB), 38080 (Backend) und 38081 (Frontend).
  1. verwirft den Stack des Projekts (down -v), baut ihn bei -Build neu und startet ihn,
  2. wartet auf "healthy" (hoechstens 8 Minuten),
  3. startet scripts/smoke/smoke.mjs im Hintergrund, Ausgabe in die Datei -Out (UTF-8),
  4. gibt die Prozess-ID aus und kehrt SOFORT zurueck (nicht blockierend).

  Fortschritt in kurzen Abfragen lesen, z. B.:  Get-Content <Out> -Encoding UTF8 | Select-Object -Last 3
  Ein Lauf ist fertig, wenn die Zeile "Ergebnis:" erscheint. Der Volllauf hat vier Phasen (Vortest, Altlauf ca. 7 Minuten,
  Datenbasis Restore ca. 20 s oder API-Seed ca. 80 s, datenbasierte Abschnitte ca. 2 Minuten; je Phase eine Zeile "PHASE ...");
  nach 14 Minuten ohne "Ergebnis:" abbrechen (scripts/smoke/README.md, Abschnitt "Volllauf in vier Phasen"). Danach Projekt entfernen:
  docker compose -p checkitsmoke down -v   (mit denselben CHECKIT_*-Variablen, siehe unten).

  Das Startpasswort wird aus .env gelesen und nie ausgegeben. Der Image-Name checkit-frontend:local ist
  projektuebergreifend gleich: Nach einer Probe mit manipulierter Kopie aus dem echten Stand neu bauen
  (docker compose build).

.PARAMETER Out
  Ausgabedatei des Laufs (UTF-8). Standard: Temp-Ordner.

.PARAMETER Build
  Baut die Images vor dem Start neu (noetig, wenn sich Quellen von Frontend oder Backend geaendert haben).

.PARAMETER Dir
  Repo-Wurzel (Standard: das Verzeichnis oberhalb von scripts/smoke).

.PARAMETER Project
  Compose-Projektname (Standard: checkitsmoke; nie "checkit" verwenden).

.PARAMETER Snapshot
  Name eines Datenbankabzugs. Der Lauf erzeugt ihn vor "Aufraeumen und Mandant loeschen" nach
  scripts/smoke/snapshots/<Name>.dump (mit festen Dummy-Passwoertern aus seed-accounts.json, siehe README,
  Abschnitt "Entwicklung mit Abzug"). Einspielen: scripts/smoke/restore-snapshot.ps1.

.PARAMETER Scope
  full (Standard): kompletter Volllauf mit Altlauf, Verhalten unveraendert.
  data: nur Datenbasis und Datenabschnitte (smoke.mjs --data-only; Vortest und Altlauf entfallen).
  auto: smoke-scope.ps1 entscheidet aus dem Git-Diff (siehe README, "Wann Altlauf?").
  Bei auto und data steht die Entscheidung samt Begruendung als ERSTE Zeile (SCOPE: ...) in der Ausgabedatei.
  data wird zu full (auto) bzw. abgelehnt (explizit, Exit 2), solange --data-only im Docker-Stack nicht lauffaehig ist
  (Pruefung Get-DataOnlyBlocker unten) oder -Snapshot gesetzt ist (der Abzug entsteht im Altlauf).
  Nach Aenderungen an Frontend-Quellen weiterhin -Build angeben.

.PARAMETER ScopeBase
  Git-Basis fuer -Scope auto (Standard HEAD).

.PARAMETER Release
  Mit -Scope auto: erzwingt full (Etappen-/Release-Abnahme).

.PARAMETER DryRun
  Nur Scope entscheiden, Kopfzeile schreiben und die geplante Smoke-Befehlszeile ausgeben; kein Docker, kein Rauchtest.
#>
param(
  [string]$Out = (Join-Path ([IO.Path]::GetTempPath()) 'checkit-smoke-run.txt'),
  [switch]$Build,
  [string]$Dir = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
  [string]$Project = 'checkitsmoke',
  [string]$Snapshot = '',
  [string]$Basis = 'basis',
  [ValidateSet('auto', 'full', 'data')][string]$Scope = 'full',
  [string]$ScopeBase = 'HEAD',
  [switch]$Release,
  [switch]$DryRun
)
$ErrorActionPreference = 'Continue'
if ($Project -eq 'checkit') { throw 'Das Projekt "checkit" ist die eigene Instanz und wird hier nie angefasst.' }
if (-not $Basis -or $Basis -notmatch '^[a-zA-Z0-9_-]+$') { throw 'Ungueltiger Basisname.' }

# --data-only im Docker-Stack: aufraeumen-datenbasis.mjs nutzt im Seedweg fest den Dev-Container checkitdev-db-1
# (statt <Projekt>-db-1). Ohne Korrektur wuerde der Abzug aus der falschen Datenbank gezogen. Solange das Muster im Code steht,
# ist data hier gesperrt. Liefert den Grund oder '' (= lauffaehig).
function Get-DataOnlyBlocker {
  $file = Join-Path $Dir 'scripts\smoke\sections\aufraeumen-datenbasis.mjs'
  if (-not (Test-Path -LiteralPath $file)) { return 'sections/aufraeumen-datenbasis.mjs nicht gefunden' }
  if ([IO.File]::ReadAllText($file) -match "dataOnly \? 'checkitdev-db-1'") {
    return '--data-only nutzt im Seedweg den Container checkitdev-db-1 statt <Projekt>-db-1 (sections/aufraeumen-datenbasis.mjs), im Docker-Stack nicht lauffaehig'
  }
  return ''
}

# Scope entscheiden (vor Docker: eine Ablehnung kostet keine Minute)
$resolved = 'full'
$scopeNote = 'Standard'
if ($Scope -ne 'full') {
  if ($Scope -eq 'auto') {
    $scopeArgs = @{ Base = $ScopeBase; Root = $Dir }
    if ($Release) { $scopeArgs.Release = $true }
    $decision = @(& (Join-Path $PSScriptRoot 'smoke-scope.ps1') @scopeArgs)
    $resolved = "$($decision[0])".Trim()
    if ($resolved -ne 'full' -and $resolved -ne 'data') { $resolved = 'full'; $scopeNote = 'smoke-scope lieferte keine gueltige Entscheidung' }
    else { $scopeNote = (@($decision | Select-Object -Skip 1) | ForEach-Object { "$_".Trim() } | Where-Object { $_ }) -join '; ' }
  } else {
    $resolved = 'data'; $scopeNote = 'explizit angefordert'
  }
  if ($resolved -eq 'data' -and $Snapshot) {
    $resolved = 'full'; $scopeNote = "-Snapshot $Snapshot entsteht im Altlauf; $scopeNote"
  }
  if ($resolved -eq 'data') {
    $blocker = Get-DataOnlyBlocker
    if ($blocker) {
      if ($Scope -eq 'data') {
        $msg = "SCOPE: data abgelehnt - $blocker"
        [IO.File]::WriteAllText($Out, $msg + "`n", (New-Object Text.UTF8Encoding $false))
        $msg; exit 2
      }
      $resolved = 'full'; $scopeNote = "data waere moeglich, aber gesperrt ($blocker); $scopeNote"
    }
  }
}
$header = if ($Scope -eq 'full') { '' } else {
  if ($scopeNote.Length -gt 400) { $scopeNote = $scopeNote.Substring(0, 400) + ' ...' }
  "SCOPE: $resolved (angefordert: $Scope) - $scopeNote"
}

$smokeArgs = @('scripts/smoke/smoke.mjs', '--base-url', 'http://127.0.0.1:38081', '--basis', $Basis)
if ($Snapshot) { $smokeArgs += @('--snapshot-dir', (Join-Path $Dir 'scripts\smoke\snapshots'), '--snapshot-name', $Snapshot, '--compose-project', $Project) }
if ($resolved -eq 'data') { $smokeArgs += '--data-only' }

if ($DryRun) {
  if ($header) { [IO.File]::WriteAllText($Out, $header + "`n", (New-Object Text.UTF8Encoding $false)); $header }
  "DRYRUN: node $($smokeArgs -join ' ')"
  exit 0
}

Set-Location -LiteralPath $Dir
$env:CHECKIT_DB_PORT = '58441'; $env:CHECKIT_BACKEND_PORT = '38080'; $env:CHECKIT_FRONTEND_PORT = '38081'
$env:CHECKIT_ALLOWED_ORIGINS = 'http://localhost:38081,http://127.0.0.1:38081'
# Nur dieser Rauchtest-Stack (Prozess-Umgebung, nicht dauerhaft): schwaechere Passwort-Hash-Staerke, siehe docker-compose.yml.
$env:CHECKIT_PASSWORD_HASH_ITERATIONS = '1000'
# Kopfzeile sofort schreiben (die Ausgabe des Rauchtests wird angehaengt, siehe unten)
if ($header) { [IO.File]::WriteAllText($Out, $header + "`n", (New-Object Text.UTF8Encoding $false)); $header }
docker compose -p $Project down -v 2>&1 | Out-Null
if ($Build) { docker compose -p $Project up -d --build 2>&1 | Out-Null } else { docker compose -p $Project up -d 2>&1 | Out-Null }
$deadline = (Get-Date).AddMinutes(8)
do { Start-Sleep 4; $s = docker compose -p $Project ps --format "{{.Name}} {{.Health}}" 2>$null; $ok = @($s | Where-Object { $_ -match 'healthy' -and $_ -notmatch 'unhealthy' }).Count } while ($ok -lt 3 -and (Get-Date) -lt $deadline)
if ($ok -lt 3) {
  if ($header) { Add-Content -LiteralPath $Out -Value 'STACK NICHT BEREIT' -Encoding UTF8 } else { 'STACK NICHT BEREIT' | Out-File $Out -Encoding UTF8 }
  exit 1
}
if (-not $header -and (Test-Path $Out)) { Remove-Item $Out -Force }
$env:SMOKE_ADMIN_START_PASSWORD = ((Get-Content (Join-Path $Dir '.env') | Where-Object { $_ -like 'SECURITY_ADMIN_PASSWORD=*' }) -replace '^[^=]*=', '')
if ($header) {
  # Mit Kopfzeile: Ausgabe ANHAENGEN (>>), damit die erste Zeile erhalten bleibt; Start ueber cmd (Start-Process kann nicht anhaengen).
  $quoted = $smokeArgs | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }
  $cmdLine = 'node ' + ($quoted -join ' ') + ' >> "' + $Out + '" 2> "' + $Out + '.err"'
  $p = Start-Process cmd -ArgumentList ('/c "' + $cmdLine + '"') -NoNewWindow -PassThru
} else {
  $p = Start-Process node -ArgumentList $smokeArgs -NoNewWindow -PassThru -RedirectStandardOutput $Out -RedirectStandardError "$Out.err"
}
Remove-Item Env:\SMOKE_ADMIN_START_PASSWORD
"gestartet PID $($p.Id) um $(Get-Date -Format 'HH:mm:ss'), Ausgabe: $Out"
