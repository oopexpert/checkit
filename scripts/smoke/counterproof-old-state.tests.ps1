<#
.SYNOPSIS
  Test der Dateihandhabung von counterproof-old-state.ps1 im Trockenlauf (-DryRun) gegen ein Wegwerf-Repository unter %TEMP%.
  Aufruf: powershell -NoProfile -File scripts\smoke\counterproof-old-state.tests.ps1
  Letzte Zeile: "Ergebnis: n/m Faelle OK"; Exit-Code 1 bei Abweichung. Kein Dev-Stack, kein Docker, kein Rauchtest.
#>
$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'counterproof-old-state.ps1'
$utf8 = New-Object Text.UTF8Encoding $false
$total = 0; $ok = 0
function Report([string]$name, [bool]$pass, [string]$detail) {
  $script:total++
  if ($pass) { $script:ok++; "OK   $name" } else { "FAIL $name -- $detail" }
}
function Sha([string]$p) { (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash }

$repo = Join-Path ([IO.Path]::GetTempPath()) ("cp-test-" + [guid]::NewGuid().ToString('N'))
$backups = Join-Path $repo '_backups'
New-Item -ItemType Directory -Path (Join-Path $repo 'frontend\src\features\x') | Out-Null
try {
  $a = Join-Path $repo 'frontend\src\features\x\A.tsx'
  $b = Join-Path $repo 'frontend\src\features\x\B.tsx'
  $t = Join-Path $repo 'frontend\src\features\x\A.test.tsx'
  $c = Join-Path $repo 'frontend\src\features\x\Unveraendert.tsx'
  [IO.File]::WriteAllText($a, "alt A aeoeue`n", $utf8)
  [IO.File]::WriteAllText($b, "alt B`n", $utf8)
  [IO.File]::WriteAllText($t, "alt Test`n", $utf8)
  [IO.File]::WriteAllText($c, "gleich`n", $utf8)
  $g = { param($a) $ErrorActionPreference = 'Continue'; & git -C $repo -c user.name=t -c user.email=t@example.invalid -c core.autocrlf=false @a 2>&1 | Out-Null }
  & $g @('init', '-q'); & $g @('add', '-A'); & $g @('commit', '-q', '-m', 'init')

  # Arbeitskopie: A, B und Test geaendert, neue Datei N (ungetrackt)
  [IO.File]::WriteAllText($a, "neu A mit Umlauten aeoeue`n", $utf8)
  [IO.File]::WriteAllText($b, "neu B`n", $utf8)
  [IO.File]::WriteAllText($t, "neu Test`n", $utf8)
  [IO.File]::WriteAllText((Join-Path $repo 'frontend\src\features\x\N.tsx'), "neu N`n", $utf8)
  (Get-Item $a).LastWriteTime = (Get-Date).AddHours(-2)
  $shaA = Sha $a; $shaB = Sha $b; $shaT = Sha $t

  # 1) Standard-Dateiliste, Marker "rot": Ergebnis Teillauf rot -> BESTANDEN, Dateien wiederhergestellt
  $seen = @{}
  $block = {
    $seen.A = [IO.File]::ReadAllText($a); $seen.B = [IO.File]::ReadAllText($b); $seen.T = [IO.File]::ReadAllText($t)
    'FAIL Schritt X'; 'Ergebnis: 0/1 Schritte OK'; cmd /c exit 1
  }
  $out = @(& $script -Only 'US-x ' -Login ben -DryRun -Root $repo -BackupRoot $backups -SmokeBlock $block)
  $text = $out -join "`n"
  Report 'rot -> BESTANDEN' ($text -match 'GEGENPROBE: BESTANDEN \(Teillauf war rot\)') $text
  Report 'Dateien waehrend des Laufs zurueckgesetzt (A, B)' ($seen.A -like '*DRYRUN-MARKER*' -and $seen.B -like '*DRYRUN-MARKER*') "$($seen.A) / $($seen.B)"
  Report 'Testdatei wird nie zurueckgesetzt' ($seen.T -eq "neu Test`n") "$($seen.T)"
  Report 'Wiederhergestellt: ja (Hash gleich)' ($text -match 'Wiederhergestellt: ja \(Hash gleich\)') $text
  Report 'Hash A nach Wiederherstellung gleich' ((Sha $a) -eq $shaA) 'Hash A weicht ab'
  Report 'Hash B nach Wiederherstellung gleich' ((Sha $b) -eq $shaB) 'Hash B weicht ab'
  Report 'Hash Testdatei unveraendert' ((Sha $t) -eq $shaT) 'Hash Test weicht ab'
  Report 'LastWriteTime neu gesetzt' (((Get-Date) - (Get-Item $a).LastWriteTime).TotalMinutes -lt 5) "$((Get-Item $a).LastWriteTime)"
  Report 'Standardliste enthaelt nur geaenderte Nicht-Testdateien' (($text -match 'Zurueckgesetzt auf HEAD : frontend/src/features/x/A\.tsx') -and ($text -notmatch 'A\.test\.tsx') -and ($text -notmatch 'Zurueckgesetzt auf HEAD : frontend/src/features/x/N\.tsx')) $text
  $cp = @(Get-ChildItem $backups -Directory)
  Report 'Sicherung mit SHA256.txt angelegt' ($cp.Count -eq 1 -and (Test-Path (Join-Path $cp[0].FullName 'SHA256.txt')) -and ((Get-Content (Join-Path $cp[0].FullName 'SHA256.txt') -Raw) -match $shaA)) "$($cp.Count)"

  # 1b) explizite -Files: neue (ungetrackte) und unveraenderte Datei werden uebersprungen und gemeldet
  $out = @(& $script -Only 'US-x ' -Login ben -DryRun -Root $repo -BackupRoot $backups -SmokeBlock { 'Ergebnis: 0/1 Schritte OK'; cmd /c exit 1 } -Files 'features/x/A.tsx', 'features/x/N.tsx', 'features/x/Unveraendert.tsx')
  $text = $out -join "`n"
  Report 'neue und unveraenderte Datei uebersprungen gemeldet' (($text -match 'UEBERSPRUNGEN: features/x/N\.tsx.*neue Datei') -and ($text -match 'UEBERSPRUNGEN: features/x/Unveraendert\.tsx.*unveraendert') -and ($text -match 'Zurueckgesetzt auf HEAD : frontend/src/features/x/A\.tsx')) $text
  Report 'nach -Files-Lauf Hash A gleich' ((Sha $a) -eq $shaA) 'Hash A weicht ab'

  # 2) Teillauf gruen -> NICHT ROT (Exit 1), Dateien trotzdem wiederhergestellt
  $out = @(& $script -Only 'US-x ' -Login ben -DryRun -Root $repo -BackupRoot $backups -SmokeBlock { 'Ergebnis: 3/3 Schritte OK'; cmd /c exit 0 })
  $text = $out -join "`n"
  Report 'gruen -> NICHT ROT' (($text -match 'GEGENPROBE: NICHT ROT \(Schutz ohne Test\?\)') -and $LASTEXITCODE -eq 1) "exit=$LASTEXITCODE $text"
  Report 'nach NICHT ROT Hash A gleich' ((Sha $a) -eq $shaA) 'Hash A weicht ab'

  # 3) Fehler im Ablauf (Skriptblock wirft) -> Dateien wiederhergestellt, Gegenprobe ungueltig, Exit 2
  $out = @(& $script -Only 'US-x ' -Login ben -DryRun -Root $repo -BackupRoot $backups -SmokeBlock { throw 'simulierter Abbruch' })
  $text = $out -join "`n"
  Report 'Ablaufabbruch -> ungueltig, Hash gleich' (($text -match 'GEGENPROBE: UNGUELTIG') -and $LASTEXITCODE -eq 2 -and (Sha $a) -eq $shaA -and (Sha $b) -eq $shaB) "exit=$LASTEXITCODE $text"

  # 4) Wiederherstellung nicht moeglich (Datei gesperrt) -> Exit 3 und Hinweis auf Sicherung
  $held = @{}
  $out = @(& $script -Only 'US-x ' -Login ben -DryRun -Root $repo -BackupRoot $backups -SmokeBlock {
      $held.lock = [IO.File]::Open($a, 'Open', 'ReadWrite', 'None'); 'Ergebnis: 0/1 Schritte OK'; cmd /c exit 1 })
  $code = $LASTEXITCODE
  $text = $out -join "`n"
  if ($held.lock) { $held.lock.Dispose() }
  Report 'gesperrte Datei -> Wiederherstellung NEIN, Exit 3' (($text -match 'Wiederhergestellt: NEIN') -and ($text -match 'Sicherung in') -and $code -eq 3) "exit=$code $text"
  # Manuelle Wiederherstellung aus der Sicherung moeglich und Hash stimmt
  $latest = Get-ChildItem $backups -Directory | Sort-Object Name | Select-Object -Last 1
  $saved = Join-Path $latest.FullName 'features__x__A.tsx'
  Report 'Sicherung hat Original-Hash' ((Sha $saved) -eq $shaA) 'Sicherung weicht ab'
  Copy-Item $saved $a -Force

  # 5) Eingaben: Testdatei und Pfad ausserhalb werden abgelehnt (Exit 2), nichts veraendert
  $out = @(& $script -Only 'US-x ' -Login ben -DryRun -Root $repo -BackupRoot $backups -Files 'features/x/A.test.tsx')
  Report 'Testdatei in -Files abgelehnt' ($LASTEXITCODE -eq 2 -and (Sha $t) -eq $shaT) "exit=$LASTEXITCODE"
  $out = @(& $script -Only 'US-x ' -Login ben -DryRun -Root $repo -BackupRoot $backups -Files '../../package.json')
  Report 'Pfad mit .. abgelehnt' ($LASTEXITCODE -eq 2) "exit=$LASTEXITCODE"

  # 6) Ohne laufenden Dev-Stack (kein -DryRun): klare Meldung, Exit 2, keine Datei veraendert
  New-Item -ItemType Directory -Path (Join-Path $repo 'scripts\dev') -Force | Out-Null
  [IO.File]::WriteAllText((Join-Path $repo 'scripts\dev\dev-status.ps1'), "'Dev-Stack: nicht bereit'; exit 1`n", $utf8)
  $before = Sha $a
  $out = @(& $script -Only 'US-x ' -Login ben -Root $repo -BackupRoot $backups)
  $text = $out -join "`n"
  Report 'ohne Dev-Stack: Exit 2 und Meldung, Datei unveraendert' ($LASTEXITCODE -eq 2 -and ($text -match 'Dev-Stack laeuft nicht') -and (Sha $a) -eq $before) "exit=$LASTEXITCODE $text"
} finally {
  Remove-Item -LiteralPath $repo -Recurse -Force -ErrorAction SilentlyContinue
}
"Ergebnis: $ok/$total Faelle OK"
if ($ok -ne $total) { exit 1 }
exit 0
