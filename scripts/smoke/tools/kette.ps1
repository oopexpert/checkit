<#
.SYNOPSIS
  Frische Datenbasis (Dev-Stack) und danach Teillaeufe nacheinander, je Teillauf eine Ausgabedatei.
.DESCRIPTION
  Aufruf (lang, daher abgekoppelt): powershell -NoProfile -File scripts\dev\run-detached.ps1 -File <Wrapper.ps1>, Wrapper:
    & scripts\smoke\tools\kette.ps1 -Out <Pfadpraefix> -Specs 'E2 anna US-2.15 |anna','E2 anna US-2.16 |anna'
  Ausgaben: <Out>.prep (Vorbereitung), <Out>.1, <Out>.2 ... (je Spec). Spec = "<--only Praefix>|<--login Konto>" (Konto none = abgemeldet).
  Ergebnis lesen: Select-String "FAIL|Ergebnis" <Out>.1. Vorher scripts\dev\dev-status.ps1; Ausgabedateien nur einmal verwenden.
#>
param([Parameter(Mandatory)][string]$Out, [Parameter(Mandatory)][string[]]$Specs)
$root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
Set-Location -LiteralPath $root
& scripts\dev\db-up.ps1 -Fresh -Name basis *> "$Out.prep"
& scripts\dev\backend-up.ps1 *>> "$Out.prep"
$i = 0
foreach ($s in $Specs) {
  $i++
  $parts = $s -split '\|'
  node scripts/smoke/smoke.mjs --base-url http://127.0.0.1:5173 --only $parts[0] --login $parts[1] *> "$Out.$i"
}