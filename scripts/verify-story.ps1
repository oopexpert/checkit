<#
.SYNOPSIS
  Ein Aufruf, eine Belegdatei: Frontend typecheck + Tests, optional Backend-Unit-Suite und Rauchtest-Teillauf.

.DESCRIPTION
  Schreibt eine UTF-8-Datei (-Out) mit den WOERTLICHEN Ergebniszeilen der Laeufe und am Ende genau eine Zeile
    VERIFY: GRUEN            (Exit 0)
    VERIFY: ROT (<Schritt>)  (Exit 1; mehrere Schritte komma-getrennt)
  Fortschritt steht schon waehrend des Laufs in der Datei (je Schritt "BEGINN"/Ergebnis), der Lauf ist fertig, wenn die
  Zeile "VERIFY:" erscheint. Die vollstaendigen Rohausgaben liegen neben der Belegdatei (<Out>.<Schritt>.log) fuer die
  Fehlersuche; die Belegdatei selbst nennt bei Rot die letzten Zeilen des roten Schritts.

  Schritte (keiner wird abgeschwaecht oder uebersprungen; Schalter fuegen nur Schritte HINZU):
    typecheck   npm run typecheck (frontend)          Ergebnis: Exitcode
    tests       npm test (frontend, vitest run)       Zeilen "Test Files", "Tests", "Duration"
    backend     nur mit -Backend: mvn test "-DexcludedGroups=integration,server,startup" (Umgebung
                java-maven.ps1 im selben Prozess)       Zeilen "Tests run:" (Summe) und "BUILD"
    smoke       nur mit -SmokeOnly "<Praefix>" -Login <ben|anna|admin>: node scripts/smoke/smoke.mjs
                --base-url http://127.0.0.1:5173 --only <Praefix> --login <Konto>; nur wenn
                scripts\dev\dev-status.ps1 Exit 0 meldet, sonst "UEBERSPRUNGEN: Dev-Stack laeuft nicht"
                (das ist KEIN Gruen des Rauchtests, aber auch kein Rot: der Schritt gilt als nicht gelaufen und
                steht in der Belegdatei; wer den Rauchtest braucht, startet scripts\dev\dev-up.ps1 und wiederholt).

  Server-/Startup-/Integrationstests des Backends bleiben bewusst ausgeschlossen (AGENTS.md "Teststrategie und Tore");
  sie laufen gezielt bzw. zum Etappenende. Das Skript ersetzt weder den Volllauf noch Gegenproben.
  Maven laeuft im Ordner backend, NIE an der Wurzel: das Wurzel-pom enthaelt das Modul frontend, dessen
  frontend-maven-plugin "npm ci" ausfuehrt und bei laufendem Vite-Server node_modules halb loescht (EPERM; Beleg 2026-12-15).

  Lange Laeufe (Backend, Rauchtest) nie blockierend aus der Werkzeug-Shell und nie per Start-Process, sondern abgekoppelt:
    powershell -NoProfile -File scripts\dev\run-detached.ps1 -File scripts\verify-story.ps1
  (run-detached.ps1 nimmt keine Argumente fuer das Zielskript: fuer Schalter ein kleines Wrapper-Skript unter
  %TEMP%\opencode\ anlegen, das scripts\verify-story.ps1 -Backend -Out <Datei> aufruft, und DIESES uebergeben.)
  Danach in kurzen Abfragen lesen:  Get-Content <Out> -Encoding UTF8 | Select-Object -Last 5

  Das Startpasswort (SMOKE_ADMIN_START_PASSWORD) wird nie gelesen oder ausgegeben; der Teillauf braucht es nicht.

.PARAMETER Out
  Belegdatei (UTF-8 ohne BOM). Standard: %TEMP%\opencode\verify-<Zeitstempel>.txt. Existiert die Datei schon, bricht das
  Skript mit Exit 2 ab (jede Datei nur einmal verwenden).

.PARAMETER Backend
  Zusaetzlich die Backend-Unit-Suite (ohne integration, server, startup).

.PARAMETER SmokeOnly
  Praefix fuer den Rauchtest-Teillauf (z. B. "US-4.12 "), zusammen mit -Login.

.PARAMETER Login
  ben, anna oder admin (Pflicht mit -SmokeOnly).

.PARAMETER Dir
  Repo-Wurzel (Standard: Verzeichnis oberhalb von scripts).
#>
param(
  [string]$Out = '',
  [switch]$Backend,
  [string]$SmokeOnly = '',
  [ValidateSet('', 'ben', 'anna', 'admin')][string]$Login = '',
  [string]$Dir = (Split-Path -Parent $PSScriptRoot)
)
$ErrorActionPreference = 'Continue'
$utf8 = New-Object Text.UTF8Encoding $false

if (-not $Out) {
  $tmp = Join-Path ([IO.Path]::GetTempPath()) 'opencode'
  if (-not (Test-Path -LiteralPath $tmp)) { New-Item -ItemType Directory -Path $tmp | Out-Null }
  $Out = Join-Path $tmp ("verify-{0}.txt" -f (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
}
if (Test-Path -LiteralPath $Out) { Write-Output "FEHLER: Belegdatei existiert schon (nur einmal verwenden): $Out"; exit 2 }
if ($SmokeOnly -and -not $Login) { Write-Output 'FEHLER: -SmokeOnly braucht -Login <ben|anna|admin>.'; exit 2 }
if ($Login -and -not $SmokeOnly) { Write-Output 'FEHLER: -Login ohne -SmokeOnly hat keine Wirkung.'; exit 2 }
$Out = [IO.Path]::GetFullPath($Out)
[IO.File]::WriteAllText($Out, '', $utf8)

function Add-Line([string]$text) { [IO.File]::AppendAllText($Out, $text + "`r`n", $utf8) }
function Remove-Ansi([string]$text) { return ($text -replace "\x1B\[[0-9;?]*[A-Za-z]", '') }

$failed = New-Object System.Collections.Generic.List[string]
$skippedSmoke = $false
Add-Line ("VERIFY-BELEG {0}  Stand: {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Dir)
$head = & git -C $Dir rev-parse --short HEAD 2>$null
Add-Line "HEAD: $head"

# Fuehrt einen Schritt aus: $Block liefert die Ausgabezeilen, $LASTEXITCODE gilt danach. Rohausgabe -> <Out>.<Name>.log.
# $Pick filtert die Ergebniszeilen; $Needs = Regexe, die mindestens einmal vorkommen muessen (fehlt eine Ergebniszeile,
# ist der Schritt rot, auch bei Exitcode 0).
function Invoke-Step([string]$Name, [scriptblock]$Block, [string]$Pick, [string[]]$Needs) {
  Add-Line "BEGINN $Name $(Get-Date -Format 'HH:mm:ss')"
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $raw = "$Out.$Name.log"
  $lines = @(& $Block 2>&1 | ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { Remove-Ansi $_.Exception.Message } else { Remove-Ansi ("$_") } })
  $code = $LASTEXITCODE
  $watch.Stop()
  [IO.File]::WriteAllLines($raw, [string[]]$lines, $utf8)
  $hits = @($lines | Where-Object { $_ -match $Pick })
  $missing = @($Needs | Where-Object { $needle = $_; -not ($hits | Where-Object { $_ -match $needle }) })
  foreach ($hit in $hits) { Add-Line ("  " + $hit.Trim()) }
  Add-Line ("ENDE {0}: Exitcode {1}, {2:N0} s, Rohlog {3}" -f $Name, $code, $watch.Elapsed.TotalSeconds, $raw)
  $ok = ($code -eq 0 -and $missing.Count -eq 0)
  if ($missing.Count -gt 0) { Add-Line ("  FEHLT Ergebniszeile: " + ($missing -join ', ')) }
  if (-not $ok) {
    $failed.Add($Name)
    Add-Line "  --- letzte Zeilen von $Name ---"
    foreach ($tail in ($lines | Select-Object -Last 15)) { Add-Line ("  " + $tail) }
  }
  return $ok
}

# 1) Frontend typecheck
Push-Location (Join-Path $Dir 'frontend')
try {
  $env:NO_COLOR = '1'; $env:FORCE_COLOR = '0'
  [void](Invoke-Step 'typecheck' { & npm run typecheck } '(?!)' @())
  # Ergebniszeile des Typechecks ist der Exitcode ("ENDE typecheck: Exitcode n"); 2) Frontend Tests
  [void](Invoke-Step 'tests' { & npm test } '^\s*(Test Files|Tests|Duration)\s' @('^\s*Test Files\s', '^\s*Tests\s', '^\s*Duration\s'))
} finally { Pop-Location }

# 3) Backend (nur mit -Backend)
if ($Backend) {
  Push-Location (Join-Path $Dir 'backend')
  try {
    . (Join-Path $env:USERPROFILE '.agent-env\java-maven.ps1')
    # Summenzeile "Tests run: n, Failures: ..., Skipped: n" (ohne "- in <Klasse>") und BUILD-Zeile
    [void](Invoke-Step 'backend' { & mvn test '-DexcludedGroups=integration,server,startup' } '^(\[[A-Z]+\]\s+)?(Tests run:.*Skipped: \d+\s*$|BUILD (SUCCESS|FAILURE))' @('Tests run:', 'BUILD SUCCESS'))
  } finally { Pop-Location }
}

# 4) Rauchtest-Teillauf (nur mit -SmokeOnly, nur bei laufendem Dev-Stack)
if ($SmokeOnly) {
  Add-Line "PRUEFE Dev-Stack fuer smoke (Praefix '$SmokeOnly', Login $Login)"
  $status = @(& powershell -NoProfile -File (Join-Path $Dir 'scripts\dev\dev-status.ps1') 2>&1)
  $statusCode = $LASTEXITCODE
  if ($statusCode -ne 0) {
    foreach ($line in $status) { Add-Line ("  " + "$line") }
    Add-Line 'UEBERSPRUNGEN: Dev-Stack laeuft nicht'
    $skippedSmoke = $true
  } else {
    Push-Location $Dir
    try {
      [void](Invoke-Step 'smoke' { & node 'scripts/smoke/smoke.mjs' '--base-url' 'http://127.0.0.1:5173' '--only' $SmokeOnly '--login' $Login } '^(Ergebnis:|FAIL |ABBRUCH|HINWEIS)' @('^Ergebnis:'))
    } finally { Pop-Location }
  }
}

if ($skippedSmoke) {
  # Kein Rot, aber auch kein Beleg: nicht still als vollstaendig durchgehen lassen.
  Add-Line 'HINWEIS: Rauchtest-Teillauf wurde NICHT ausgefuehrt (kein Beleg); VERIFY betrifft nur die uebrigen Schritte.'
  Write-Output 'UEBERSPRUNGEN: Dev-Stack laeuft nicht'
}
if ($failed.Count -eq 0) { Add-Line 'VERIFY: GRUEN'; Write-Output "VERIFY: GRUEN ($Out)"; exit 0 }
$names = $failed -join ', '
Add-Line "VERIFY: ROT ($names)"
Write-Output "VERIFY: ROT ($names) ($Out)"
exit 1
