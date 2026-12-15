<#
.SYNOPSIS
  Test fuer smoke-scope.ps1 (reines PowerShell, ohne Pester). Aufruf: powershell -NoProfile -File scripts\smoke\smoke-scope.tests.ps1
  Letzte Zeile: "Ergebnis: n/m Faelle OK"; Exit-Code 1 bei Abweichung.
#>
$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'smoke-scope.ps1'

# Pfade -> erwarteter Scope (Name, Pfade, Erwartung)
$cases = @(
  @('leerer Diff', @(), 'data'),
  @('gemeinsame CSS-Datei', @('frontend/src/styles/app.css'), 'full'),
  @('E4-Datenabschnitt', @('scripts/smoke/sections/e4-pruefung.mjs'), 'data'),
  @('Mischung E4-Abschnitt und Backend', @('scripts/smoke/sections/e4-pruefung.mjs', 'backend/src/main/java/de/oopexpert/checkit/Foo.java'), 'full'),
  @('Backend-Test allein', @('backend/src/test/java/de/oopexpert/checkit/FooTest.java'), 'data'),
  @('Backend-Hauptcode', @('backend/src/main/java/de/oopexpert/checkit/Foo.java'), 'full'),
  @('Migration', @('backend/src/main/resources/db/migration/V99__x.sql'), 'full'),
  @('Seite im E4-Bereich checks plus Test', @('frontend/src/features/checks/CheckSummaryPage.tsx', 'frontend/src/features/checks/CheckSummaryPage.test.tsx'), 'data'),
  @('Seite ausserhalb E4 (Altlauf befaehrt sie)', @('frontend/src/features/clients/ClientListPage.tsx'), 'full'),
  @('i18n-Datei', @('frontend/src/i18n/de.json'), 'full'),
  @('Komponente', @('frontend/src/components/Button.tsx'), 'full'),
  @('Frontend-Test in gemeinsamem Ordner', @('frontend/src/components/Button.test.tsx'), 'data'),
  @('package-lock', @('frontend/package-lock.json'), 'full'),
  @('Altlauf-Abschnitt e3', @('scripts/smoke/sections/e3-profile-1-5.mjs'), 'full'),
  @('Rauchtest-Bibliothek', @('scripts/smoke/lib/ui.mjs'), 'full'),
  @('smoke.mjs', @('scripts/smoke/smoke.mjs'), 'full'),
  @('Dockerfile im Frontend', @('frontend/Dockerfile'), 'full'),
  @('docker-compose', @('docker-compose.yml'), 'full'),
  @('Doku und Story', @('docs/stories/INDEX.md', 'AGENTS.md'), 'data'),
  @('Datenbasis-Dateien', @('scripts/smoke/dataset/freigabe.mjs', 'scripts/smoke/seed.mjs'), 'data'),
  @('Windows-Pfadtrenner', @('frontend\src\styles\app.css'), 'full')
)

$total = 0; $ok = 0
function Report([string]$name, [bool]$pass, [string]$detail) {
  $script:total++
  if ($pass) { $script:ok++; "OK   $name" } else { "FAIL $name -- $detail" }
}

foreach ($case in $cases) {
  $out = @(& $script -Paths $case[1])
  Report $case[0] ($out[0] -eq $case[2]) "erwartet $($case[2]), erhalten '$($out[0])'"
}

# -Release erzwingt full, auch bei leerem Diff
$out = @(& $script -Paths @() -Release)
Report '-Release erzwingt full' ($out[0] -eq 'full') "erhalten '$($out[0])'"

# Begruendung nennt den ausloesenden Pfad
$out = @(& $script -Paths @('frontend/src/styles/app.css', 'docs/x.md'))
Report 'Begruendung nennt ausloesenden Pfad' (($out | Where-Object { $_ -like '*frontend/src/styles/app.css*' }).Count -eq 1 -and ($out | Where-Object { $_ -like '*docs/x.md*' }).Count -eq 0) ($out -join ' | ')

# Git-Anbindung in einem Wegwerf-Repository: geaenderte, ungetrackte und geloeschte Dateien
$repo = Join-Path ([IO.Path]::GetTempPath()) ("smoke-scope-test-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $repo | Out-Null
try {
  $git = { param($a) $ErrorActionPreference = 'Continue'; & git -C $repo -c user.name=t -c user.email=t@example.invalid -c core.autocrlf=false @a 2>&1 | Out-Null }
  New-Item -ItemType Directory -Path (Join-Path $repo 'docs'), (Join-Path $repo 'frontend\src\styles') | Out-Null
  [IO.File]::WriteAllText((Join-Path $repo 'docs\a.md'), 'a')
  [IO.File]::WriteAllText((Join-Path $repo 'frontend\src\styles\app.css'), 'a')
  & $git @('init', '-q'); & $git @('add', '-A'); & $git @('commit', '-q', '-m', 'init')

  $out = @(& $script -Root $repo)
  Report 'Git: sauberer Stand = data' ($out[0] -eq 'data') ($out -join ' | ')

  [IO.File]::WriteAllText((Join-Path $repo 'docs\a.md'), 'b')
  $out = @(& $script -Root $repo)
  Report 'Git: geaenderte Doku = data' ($out[0] -eq 'data') ($out -join ' | ')

  [IO.File]::WriteAllText((Join-Path $repo 'frontend\src\styles\neu.css'), 'x')
  $out = @(& $script -Root $repo)
  Report 'Git: ungetrackte CSS-Datei = full' ($out[0] -eq 'full') ($out -join ' | ')
  Remove-Item (Join-Path $repo 'frontend\src\styles\neu.css')

  Remove-Item (Join-Path $repo 'frontend\src\styles\app.css')
  $out = @(& $script -Root $repo)
  Report 'Git: geloeschte CSS-Datei = full' ($out[0] -eq 'full') ($out -join ' | ')

  $out = @(& $script -Root $repo -Base 'gibt-es-nicht')
  Report 'Git: unbekannte Basis = full (fail-closed)' ($out[0] -eq 'full') ($out -join ' | ')
} finally {
  Remove-Item -LiteralPath $repo -Recurse -Force -ErrorAction SilentlyContinue
}

"Ergebnis: $ok/$total Faelle OK"
if ($ok -ne $total) { exit 1 }
exit 0
