<#
.SYNOPSIS
  Gegenprobe fuer einen Rauchtest-Abschnitt: Sollwert per Regex verfaelschen, Teillauf (muss rot werden), Original wiederherstellen, frische Basis, Teillauf (muss gruen sein).
.DESCRIPTION
  Aufruf (abgekoppelt, siehe kette.ps1): & scripts\smoke\tools\gegenprobe.ps1 -File scripts\smoke\sections\x.mjs -Pattern '<Regex>' -Replace '<Ersatz>' -Only '<Praefix>' -Login anna -Out <Pfadpraefix>
  Ausgaben: <Out>.red (erwartet FAIL an der verfaelschten Assertion: Meldung lesen), <Out>.green (erwartet Ergebnis n/n), <Out>.log mit HASH_ORIG und HASH_NACH (muessen gleich sein);
  steht im Log NICHT ERSETZT, hat das Muster nichts getroffen: Gegenprobe ungueltig. Umlaute im Muster als `.`, Gruppen-Ersatz `${1}` in einfachen Anfuehrungszeichen.
  Die Datei wird in jedem Fall wiederhergestellt (LastWriteTime neu gesetzt, sonst haelt Maven/Vite die verfaelschte Fassung fuer aktuell).
#>
param([Parameter(Mandatory)][string]$File, [Parameter(Mandatory)][string]$Pattern, [Parameter(Mandatory)][string]$Replace,
      [Parameter(Mandatory)][string]$Only, [Parameter(Mandatory)][string]$Login, [Parameter(Mandatory)][string]$Out)
$root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
Set-Location -LiteralPath $root
$f = (Resolve-Path $File).Path
$bak = "$Out.orig"
Copy-Item $f $bak -Force
"HASH_ORIG " + (Get-FileHash $f).Hash | Out-File "$Out.log" -Append
try {
  & scripts\dev\db-up.ps1 -Fresh -Name basis *> "$Out.prep"; & scripts\dev\backend-up.ps1 *>> "$Out.prep"
  $t = [IO.File]::ReadAllText($f)
  $n = [regex]::Replace($t, $Pattern, $Replace)
  if ($n -eq $t) { "NICHT ERSETZT" | Out-File "$Out.log" -Append }
  [IO.File]::WriteAllText($f, $n, (New-Object Text.UTF8Encoding $false))
  node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only $Only --login $Login *> "$Out.red"
} finally {
  Copy-Item $bak $f -Force; (Get-Item $f).LastWriteTime = Get-Date
  "HASH_NACH " + (Get-FileHash $f).Hash | Out-File "$Out.log" -Append
}
& scripts\dev\db-up.ps1 -Fresh -Name basis *> "$Out.prep2"; & scripts\dev\backend-up.ps1 *>> "$Out.prep2"
node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only $Only --login $Login *> "$Out.green"
"FERTIG" | Out-File "$Out.log" -Append