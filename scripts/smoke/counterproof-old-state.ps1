<#
.SYNOPSIS
  Gegenprobe gegen den ALTEN Stand: Frontend-Dateien auf den Stand von <Base> zuruecksetzen, Rauchtest-Teillauf fahren,
  Dateien IMMER wiederherstellen. Erwartung: der Teillauf wird ROT (dann schuetzt der Rauchtest die Aenderung).

.DESCRIPTION
  Ablauf:
   1. Voraussetzungen: Dev-Stack laeuft (scripts\dev\dev-status.ps1 Exit 0), sonst Meldung und Exit 2 (nicht im -DryRun).
   2. Sicherung der aktuellen Dateien nach %TEMP%\opencode\cp-<Zeitstempel>\ mit SHA-256.
   3. `git show <Base>:<Datei>` je Datei in die Arbeitskopie schreiben (UTF-8 ohne BOM, Bytes unveraendert).
      Nur Dateien, die der Diff gegen <Base> wirklich geaendert hat und die unter frontend/src liegen (keine Tests).
      Ungetrackte (neue) Dateien gibt es im alten Stand nicht: sie werden uebersprungen und gemeldet.
   4. Wartezeit, bis der Vite-Dev-Server wieder Status 200 liefert (HMR/Neuladen), danach kurze Beruhigungszeit.
   5. node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only <Praefix> --login <Konto>, Ergebniszeile sichern.
   6. `finally`: Originale zurueckschreiben, SHA-256 gegen die Sicherung pruefen, LastWriteTime = Get-Date.
  Ausgabe am Ende:
    GEGENPROBE: BESTANDEN (Teillauf war rot)  |  GEGENPROBE: NICHT ROT (Schutz ohne Test?)
    Wiederhergestellt: ja (Hash gleich)       |  Wiederhergestellt: NEIN (<Datei>) -> Sicherung in <Ordner>
  Exit-Codes: 0 bestanden, 1 nicht rot, 2 Voraussetzung/Eingabe, 3 Wiederherstellung fehlgeschlagen.

  GRENZEN (wichtig): Das Skript ersetzt NICHT die Handgegenprobe fuer Backend-Schutzmechanismen (Rechte, Sperren,
  fail-closed): es betrifft nur Frontend-Quelldateien. "Rot" beweist nur, dass der Teillauf irgendwo rot wird; ob er an
  der ERWARTETEN Assertion rot wird, muss der Aufrufer in der Ausgabe lesen (AGENTS.md "Lehren E2"). Ein Teillauf
  veraendert Daten: vor einem weiteren Lauf frische Datenbasis einspielen (README "Rauchtest gegen die Datenbasis").
  Nach der Gegenprobe KEINEN Teillauf auf dem alten Stand als Beleg werten; die Dateien stehen wieder im Ausgangszustand.

.PARAMETER Only
  Rauchtest-Praefix (--only), z. B. "US-4.12 " (Leerzeichen beachten).

.PARAMETER Login
  ben, anna oder admin (--login).

.PARAMETER Files
  Frontend-Quelldateien relativ zu frontend/src (z. B. features/checks/CheckSummaryPage.tsx). Standard: alle laut
  `git diff --name-only <Base> -- frontend/src` ohne Tests (*.test.*, test/, sandbox/).

.PARAMETER Base
  Git-Basis (Standard HEAD).

.PARAMETER DryRun
  Dateihandhabung (Sicherung, Zuruecksetzen, Wiederherstellung, Hash) ohne Dev-Stack und ohne Rauchtest; die
  "Zuruecksetzen"-Stufe ersetzt dabei den Inhalt durch einen Marker. Mit -Root auf ein Wegwerf-Repository zeigen.

.PARAMETER Root
  Repo-Wurzel (Standard: Verzeichnis oberhalb von scripts). Fuer Tests auf ein Wegwerf-Repository richten.

.PARAMETER SmokeBlock
  Testhilfe: Skriptblock statt des Rauchtests (liefert Ergebniszeilen, setzt $LASTEXITCODE); nur mit -DryRun sinnvoll.
#>
param(
  [Parameter(Mandatory)][string]$Only,
  [Parameter(Mandatory)][ValidateSet('ben', 'anna', 'admin')][string]$Login,
  [string[]]$Files,
  [string]$Base = 'HEAD',
  [switch]$DryRun,
  [string]$Root = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
  [scriptblock]$SmokeBlock,
  [string]$BackupRoot = ''
)
$ErrorActionPreference = 'Continue'
$utf8 = New-Object Text.UTF8Encoding $false
$srcRel = 'frontend/src'

function Get-Sha([string]$path) { return (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash }

# --- Dateiliste bestimmen ---
$skipped = @()
if (-not $Files -or $Files.Count -eq 0) {
  $diffRaw = @(& git -C $Root -c core.quotepath=false diff --name-only --no-renames $Base -- $srcRel 2>&1)
  $diffCode = $LASTEXITCODE
  $diff = @($diffRaw | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] })
  if ($diffCode -ne 0) { Write-Output "FEHLER: git diff gegen $Base fehlgeschlagen: $($diffRaw -join ' ')"; exit 2 }
  $Files = @($diff | Where-Object { $_ -and $_ -notmatch '\.test\.(tsx?|mjs|js)$' -and $_ -notmatch '^frontend/src/(test|sandbox)/' } |
    ForEach-Object { $_.Substring($srcRel.Length + 1) })
}
$list = @()
foreach ($f in $Files) {
  $rel = ($f -replace '\\', '/').TrimStart('/')
  if ($rel.StartsWith("$srcRel/")) { $rel = $rel.Substring($srcRel.Length + 1) }
  if ($rel -match '(^|/)\.\.(/|$)') { Write-Output "FEHLER: Pfad ausserhalb frontend/src: $f"; exit 2 }
  if ($rel -match '\.test\.(tsx?|mjs|js)$') { Write-Output "FEHLER: Testdateien werden nie zurueckgesetzt: $f"; exit 2 }
  $full = Join-Path $Root ("$srcRel/$rel")
  if (-not (Test-Path -LiteralPath $full)) { $skipped += "$rel (nicht in der Arbeitskopie)"; continue }
  # Nur Dateien, die der Diff wirklich geaendert hat (und die in Base existieren)
  & git -C $Root cat-file -e "${Base}:$srcRel/$rel" 2>$null
  if ($LASTEXITCODE -ne 0) { $skipped += "$rel (im Stand $Base nicht vorhanden: neue Datei)"; continue }
  & git -C $Root diff --quiet $Base -- "$srcRel/$rel" 2>$null
  if ($LASTEXITCODE -eq 0) { $skipped += "$rel (unveraendert gegenueber $Base)"; continue }
  $list += [pscustomobject]@{ Rel = $rel; Full = $full }
}
foreach ($s in $skipped) { Write-Output "UEBERSPRUNGEN: $s" }
if ($list.Count -eq 0) { Write-Output 'FEHLER: keine Datei mit Aenderung gegenueber der Basis; nichts zu pruefen.'; exit 2 }

# --- Voraussetzung Dev-Stack ---
if (-not $DryRun) {
  $status = @(& powershell -NoProfile -File (Join-Path $Root 'scripts\dev\dev-status.ps1') 2>&1)
  if ($LASTEXITCODE -ne 0) {
    $status | ForEach-Object { Write-Output "$_" }
    Write-Output 'FEHLER: Dev-Stack laeuft nicht (scripts\dev\dev-up.ps1 starten); keine Datei wurde veraendert.'
    exit 2
  }
}

# --- Sicherung ---
if (-not $BackupRoot) { $BackupRoot = Join-Path ([IO.Path]::GetTempPath()) 'opencode' }
$backupDir = Join-Path $BackupRoot ("cp-{0}" -f (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
$manifest = @()
foreach ($item in $list) {
  $safe = $item.Rel -replace '[\\/]', '__'
  $copy = Join-Path $backupDir $safe
  Copy-Item -LiteralPath $item.Full -Destination $copy
  $item | Add-Member -NotePropertyName Backup -NotePropertyValue $copy
  $item | Add-Member -NotePropertyName Sha -NotePropertyValue (Get-Sha $item.Full)
  $manifest += "$($item.Sha)  $($item.Rel)"
}
[IO.File]::WriteAllLines((Join-Path $backupDir 'SHA256.txt'), [string[]]$manifest, $utf8)
Write-Output "Sicherung: $backupDir ($($list.Count) Datei(en), SHA-256 in SHA256.txt)"

$smokeRed = $null
$smokeLine = ''
$restoreFailed = @()
try {
  # --- Zuruecksetzen auf den alten Stand ---
  foreach ($item in $list) {
    if ($DryRun) {
      [IO.File]::WriteAllText($item.Full, "// DRYRUN-MARKER alter Stand`n", $utf8)
    } else {
      # git show liefert die Bytes des Blobs; per Ausgabeumleitung von .NET lesen, damit PowerShell nichts umkodiert
      $psi = New-Object Diagnostics.ProcessStartInfo 'git'
      $psi.Arguments = "-C `"$Root`" show ${Base}:$srcRel/$($item.Rel)"
      $psi.RedirectStandardOutput = $true; $psi.UseShellExecute = $false
      $proc = [Diagnostics.Process]::Start($psi)
      $ms = New-Object IO.MemoryStream
      $proc.StandardOutput.BaseStream.CopyTo($ms)
      $proc.WaitForExit()
      if ($proc.ExitCode -ne 0) { throw "git show fehlgeschlagen fuer $($item.Rel)" }
      [IO.File]::WriteAllBytes($item.Full, $ms.ToArray())
    }
    Write-Output "Zurueckgesetzt auf $Base : $srcRel/$($item.Rel)"
  }

  # --- Dev-Server neu geladen? ---
  if (-not $DryRun) {
    . (Join-Path $Root 'scripts\dev\common.ps1')
    $deadline = (Get-Date).AddSeconds(30)
    $code = 0
    do { Start-Sleep -Milliseconds 500; $code = Get-HttpStatus 'http://127.0.0.1:5173/' 3 } while ($code -ne 200 -and (Get-Date) -lt $deadline)
    if ($code -ne 200) { throw "Vite-Dev-Server antwortet nach dem Zuruecksetzen nicht mit 200 (zuletzt $code)" }
    Start-Sleep -Seconds 3   # Beruhigung: HMR/Neuladen abwarten
  }

  # --- Rauchtest-Teillauf ---
  Write-Output "Teillauf: --only `"$Only`" --login $Login"
  if ($SmokeBlock) {
    $lines = @(& $SmokeBlock 2>&1 | ForEach-Object { "$_" })
  } elseif ($DryRun) {
    $lines = @('Ergebnis: (DryRun, Rauchtest nicht gestartet)'); $global:LASTEXITCODE = 0
  } else {
    Push-Location $Root
    try { $lines = @(& node 'scripts/smoke/smoke.mjs' '--base-url' 'http://127.0.0.1:5173' '--only' $Only '--login' $Login 2>&1 | ForEach-Object { "$_" }) } finally { Pop-Location }
  }
  $smokeExit = $LASTEXITCODE
  $result = @($lines | Where-Object { $_ -match '^Ergebnis:' } | Select-Object -Last 1)
  $failLines = @($lines | Where-Object { $_ -match '^(FAIL |ABBRUCH)' } | Select-Object -First 5)
  $smokeLine = if ($result) { $result[0] } else { '(keine Ergebniszeile: Lauf unvollstaendig)' }
  $smokeRed = ($smokeExit -ne 0) -or (-not $result)
  Write-Output "Teillauf-Ergebnis: $smokeLine (Exitcode $smokeExit)"
  foreach ($l in $failLines) { Write-Output ("  " + $l.Substring(0, [Math]::Min(300, $l.Length))) }
} catch {
  Write-Output "FEHLER im Ablauf: $($_.Exception.Message)"
  $smokeRed = $null
} finally {
  # --- IMMER wiederherstellen ---
  foreach ($item in $list) {
    try {
      Copy-Item -LiteralPath $item.Backup -Destination $item.Full -Force
      if ((Get-Sha $item.Full) -ne $item.Sha) { throw 'Hash weicht ab' }
      (Get-Item -LiteralPath $item.Full).LastWriteTime = Get-Date
    } catch { $restoreFailed += $item.Rel }
  }
}

# --- Ergebnis ---
if ($restoreFailed.Count -gt 0) {
  Write-Output "Wiederhergestellt: NEIN ($($restoreFailed -join ', ')) -> Sicherung in $backupDir (SHA256.txt)"
  Write-Output 'GEGENPROBE: UNGUELTIG (Wiederherstellung fehlgeschlagen)'
  exit 3
}
Write-Output 'Wiederhergestellt: ja (Hash gleich)'
if ($null -eq $smokeRed) { Write-Output 'GEGENPROBE: UNGUELTIG (Ablauf abgebrochen, Teillauf lief nicht)'; exit 2 }
if ($smokeRed) {
  Write-Output 'GEGENPROBE: BESTANDEN (Teillauf war rot)'
  Write-Output 'Hinweis: Meldung lesen - der Teillauf muss an der ERWARTETEN Assertion rot sein; vor dem naechsten Lauf frische Datenbasis einspielen.'
  exit 0
}
Write-Output 'GEGENPROBE: NICHT ROT (Schutz ohne Test?)'
exit 1
