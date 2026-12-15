<#
.SYNOPSIS
  Entscheidet aus dem Git-Diff, ob ein Rauchtest-Volllauf MIT Altlauf (full) oder nur die Datenabschnitte (data) noetig sind.

.DESCRIPTION
  Liest `git diff --name-only --no-renames <Base>` und die ungetrackten Dateien (`git ls-files --others --exclude-standard`)
  und wertet sie gegen die Regeltabelle unten aus. Erste passende Regel gewinnt; die Regeln sind bewusst konservativ:
  im Zweifel `full`. Ausgabe: erste Zeile `full` oder `data`, danach Begruendungszeilen. Exit-Code immer 0
  (auch bei Git-Fehler: dann `full`, fail-closed).

  Dieselbe Tabelle steht in scripts/smoke/README.md, Abschnitt "Wann Altlauf?". Beide gemeinsam pflegen.
  Test: scripts/smoke/smoke-scope.tests.ps1

  REGELTABELLE (Reihenfolge = Prioritaet, erste Zeile gewinnt)
  Nr  Wirkung  Pfadmuster (Regex auf Pfad mit /)                                     Grund
  --  -------  ----------------------------------------------------------------------  -------------------------------------
  1   data     *.test.ts|tsx|mjs|js, backend/src/test/, frontend/src/test/, sandbox/  Tests/Sandbox, kein Laufzeitcode
  2   data     docs/, *.md                                                              Doku
  3   data     scripts/smoke/sections/e4-*, frontend/src/features/checks/               E4-Bereich (Pruefungen), nur Datenabschnitte
  4   full     backend/ (ohne backend/src/test/), Migrationen, pom.xml                  Backend-Verhalten und Schema
  5   full     frontend/src/{api,auth,components,styles,i18n,lib,hooks}/                gemeinsamer Frontend-Code
  6   full     frontend/index.html, package*.json, vite.config.*, tsconfig*.json,       Frontend-Bau und -Auslieferung
               nginx.conf
  7   full     scripts/smoke/lib/, scripts/smoke/smoke.mjs                              Rauchtest-Grundlage
  8   full     scripts/smoke/sections/ ausser e4-* (einleitung-, e2-, e3-, aufraeumen-, c1-)  Altlauf-Abschnitte
  9   full     docker-compose*, Dockerfile*                                             Container-Aufbau
  10  full     frontend/src/ sonst (main.tsx, router.tsx, features/<ausser checks>/,    Seiten, die der Altlauf (E2/E3) befaehrt,
               legal/, assets/)                                                         und globale Dateien
  11  data     alles andere (z. B. scripts/smoke/dataset/, seed.mjs, *.ps1)             kein Altlauf-Bezug; Abzug ggf. neu erzeugen

  Abweichung von der Grundregel (bewusst konservativ): Regel 10 stuft Feature-Ordner ausser `checks` als full ein, weil
  der Altlauf deren Seiten befaehrt (E2/E3: clients, users, categories, ... profiles). Soll ein weiterer Bereich seitenlokal
  `data` sein, wird er hier in Regel 3 UND in der README-Tabelle ergaenzt.

.PARAMETER Base
  Git-Basis fuer den Diff (Standard HEAD).

.PARAMETER Release
  Erzwingt `full` (Release-/Etappenabnahme).

.PARAMETER Paths
  Testhilfe: Pfadliste statt Git-Abfrage (leere Liste = leerer Diff).

.PARAMETER Root
  Repo-Wurzel (Standard: zwei Ebenen ueber diesem Skript).
#>
param(
  [string]$Base = 'HEAD',
  [switch]$Release,
  [string[]]$Paths,
  [string]$Root = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
)
$ErrorActionPreference = 'Continue'

# Regeltabelle: erste passende Regel gewinnt. Pattern = Regex auf den Pfad mit Schraegstrichen.
$Rules = @(
  @{ Scope = 'data'; Pattern = '\.test\.(tsx?|mjs|js)$';                          Why = 'Testdatei' },
  @{ Scope = 'data'; Pattern = '^backend/src/test/';                              Why = 'Backend-Test' },
  @{ Scope = 'data'; Pattern = '^frontend/src/(test|sandbox)/';                   Why = 'Test-/Sandbox-Code' },
  @{ Scope = 'data'; Pattern = '^docs/|\.md$';                                    Why = 'Doku' },
  @{ Scope = 'data'; Pattern = '^scripts/smoke/sections/e4-';                     Why = 'E4-Datenabschnitt' },
  @{ Scope = 'data'; Pattern = '^frontend/src/features/checks/';                  Why = 'seitenlokal im E4-Bereich checks' },
  @{ Scope = 'full'; Pattern = '^backend/';                                       Why = 'Backend (Verhalten/Migrationen)' },
  @{ Scope = 'full'; Pattern = '(^|/)pom\.xml$';                                  Why = 'Maven-Bau' },
  @{ Scope = 'full'; Pattern = '^frontend/src/(api|auth|components|styles|i18n|lib|hooks)/'; Why = 'gemeinsamer Frontend-Code' },
  @{ Scope = 'full'; Pattern = '^frontend/(index\.html|package(-lock)?\.json|vite\.config\.[^/]*|tsconfig[^/]*\.json|nginx\.conf)$'; Why = 'Frontend-Bau/Auslieferung' },
  @{ Scope = 'full'; Pattern = '^scripts/smoke/(lib/|smoke\.mjs$)';               Why = 'Rauchtest-Grundlage' },
  @{ Scope = 'full'; Pattern = '^scripts/smoke/sections/';                        Why = 'Altlauf-Abschnitt' },
  @{ Scope = 'full'; Pattern = '(^|/)(docker-compose[^/]*|Dockerfile[^/]*)$';     Why = 'Container-Aufbau' },
  @{ Scope = 'full'; Pattern = '^frontend/src/';                                  Why = 'Frontend ausserhalb eines E4-Bereichs (Altlauf befaehrt die Seiten)' }
)
$DefaultScope = 'data'
$DefaultWhy = 'kein Altlauf-Bezug'

function Get-ScopeOfPath([string]$path) {
  $p = ($path -replace '\\', '/').Trim()
  while ($p.StartsWith('./')) { $p = $p.Substring(2) }
  foreach ($rule in $Rules) {
    if ($p -match $rule.Pattern) { return @{ Path = $p; Scope = $rule.Scope; Why = $rule.Why } }
  }
  return @{ Path = $p; Scope = $DefaultScope; Why = $DefaultWhy }
}

$changed = @()
$gitError = $null
if ($PSBoundParameters.ContainsKey('Paths')) {
  $changed = @($Paths | Where-Object { $_ })
} else {
  # Warnungen auf stderr (z. B. "LF will be replaced by CRLF") sind ErrorRecords und gehoeren nicht in die Pfadliste
  $trackedRaw = @(& git -C $Root -c core.quotepath=false diff --name-only --no-renames $Base 2>&1)
  $diffCode = $LASTEXITCODE
  $tracked = @($trackedRaw | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] })
  if ($diffCode -ne 0) { $gitError = "git diff gegen $Base fehlgeschlagen: $(($trackedRaw | Out-String).Trim())" }
  $untrackedRaw = @(& git -C $Root -c core.quotepath=false ls-files --others --exclude-standard 2>&1)
  $lsCode = $LASTEXITCODE
  $untracked = @($untrackedRaw | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] })
  if ($lsCode -ne 0 -and -not $gitError) { $gitError = "git ls-files fehlgeschlagen: $(($untrackedRaw | Out-String).Trim())" }
  if (-not $gitError) { $changed = @(@($tracked) + @($untracked) | Where-Object { $_ } | ForEach-Object { "$_" } | Sort-Object -Unique) }
}

$results = @($changed | ForEach-Object { Get-ScopeOfPath $_ })
$fullHits = @($results | Where-Object { $_.Scope -eq 'full' })

$scope = 'data'
$lines = @()
if ($Release) {
  $scope = 'full'; $lines += '  Grund: -Release erzwingt full'
} elseif ($gitError) {
  $scope = 'full'; $lines += "  Grund: $gitError (fail-closed)"
} elseif ($fullHits.Count -gt 0) {
  $scope = 'full'
  foreach ($hit in ($fullHits | Select-Object -First 15)) { $lines += "  Grund: $($hit.Path) -> $($hit.Why)" }
  if ($fullHits.Count -gt 15) { $lines += "  Grund: ... und $($fullHits.Count - 15) weitere Datei(en)" }
} elseif ($results.Count -eq 0) {
  $lines += '  Grund: kein Diff gegen ' + $Base
} else {
  $lines += "  Grund: $($results.Count) Datei(en) ohne Altlauf-Bezug"
  foreach ($hit in ($results | Select-Object -First 10)) { $lines += "  Datei: $($hit.Path) -> $($hit.Why)" }
}
$scope
$lines
exit 0
