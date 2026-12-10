<#
.SYNOPSIS
  Zeigt die massgeblichen Ergebniszeilen aus Test-/Rauchtest-Ausgabedateien (Maven, npm/vitest, Rauchtest).
.DESCRIPTION
  Zweck: Entwicklerberichte ueber Laeufe schnell und billig am Beleg pruefen (Pflicht fuer den Orchestrator,
  siehe AGENTS.md "Lehren E4 Teil 1"). Gibt je Datei die letzten passenden Zeilen aus, nie die ganze Datei.
.EXAMPLE
  scripts\test-result.ps1 C:\Users\arnel\AppData\Local\Temp\opencode\us42-final-it.log
#>
param(
    [Parameter(Mandatory = $true, ValueFromRemainingArguments = $true)]
    [string[]] $Files
)
$pattern = 'Tests run:.*Skipped: \d+$|BUILD (SUCCESS|FAILURE)|^Ergebnis:|Test Files|^\s+Tests\s|FAIL |<<< (FAILURE|ERROR)'
foreach ($file in $Files) {
    Write-Output "== $file"
    if (-not (Test-Path -LiteralPath $file)) { Write-Output '   (Datei fehlt)'; continue }
    Write-Output ("   geaendert: " + (Get-Item -LiteralPath $file).LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss'))
    $hits = Select-String -LiteralPath $file -Pattern $pattern | Select-Object -Last 6
    if (-not $hits) { Write-Output '   (keine Ergebniszeile gefunden: Lauf unvollstaendig?)' }
    foreach ($hit in $hits) {
        $line = $hit.Line.Trim()
        if ($line.Length -gt 220) { $line = $line.Substring(0, 220) }
        Write-Output "   $line"
    }
}
