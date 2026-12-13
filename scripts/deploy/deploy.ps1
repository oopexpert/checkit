<#
.SYNOPSIS
  Liefert eine CheckIt-Version auf den Strato-Server aus (Windows PowerShell 5.1, Posh-SSH).

.DESCRIPTION
  Ablauf:
    1. Artefakt beschaffen: lokale Datei (-JarPath) oder GitHub-Release (gh release download, -Version oder neueste).
    2. Artefakt pruefen: Dateiname checkit-<version>.jar, Groesse > 10 MB, META-INF/MANIFEST.MF mit
       Main-Class: de.oopexpert.checkit.bootstrap.Main, static/index.html.
    3. Per SFTP nach /tmp hochladen, mit sudo nach /opt/checkit/releases/ verschieben (Eigentuemer checkit, 0644).
    4. Symlink /opt/checkit/current.jar atomar auf die neue Datei umschalten (ln -sfn + mv -T), den Dienst neu starten.
    5. Bis zu 90 Sekunden auf http://127.0.0.1:<Port>/api/health (auf dem Server) mit "status":"ok" warten.
    6. Bei Fehlschlag: Journal-Ausschnitt ausgeben, Rollback auf das vorige Ziel von current.jar (kein Ziel beim
       ersten Mal: Fehlermeldung), Exit-Code 1. Bei Erfolg: aeltere Releases ausser den letzten 3 loeschen.

  Es wird kein Geheimnis ausgegeben; /etc/checkit/checkit.env wird nie gelesen. Der Pfad zur Schluesseldatei steht
  in der Ausgabe, ihr Inhalt wird nie gelesen oder ausgegeben (Posh-SSH liest die Datei selbst).

.PARAMETER Version
  Zu liefernde Version, z. B. 0.1.0 (mit oder ohne fuehrendes v). Standard: neueste Version des Repositories
  (gh release list). Entfaellt bei -JarPath (die Version steht im Dateinamen).

.PARAMETER JarPath
  Lokal gebaute Datei checkit-<version>.jar statt eines GitHub-Release (erste Auslieferung vor dem Release, Tests).

.PARAMETER HealthPort
  Port der Anwendung auf dem Server (Gesundheitstest gegen 127.0.0.1). Standard 8080: Betrieb hinter Caddy
  (server-https.sh). Ein Server, der noch direkt auf Port 80 lauscht (vor server-https.sh), braucht -HealthPort 80;
  mit dem Standard wuerde der Test dort scheitern und die Auslieferung zurueckgerollt.

.PARAMETER PublicUrl
  Adresse, die in der Erfolgsmeldung steht. Standard: https://<HostName>/ (der Strato-Name). Bei einem Domainwechsel
  (z. B. checkit-professional.de) hier die neue Adresse angeben.

.PARAMETER DryRun
  Fuehrt lokale Pruefungen aus, baut keine Verbindung auf, laedt nichts herunter und veraendert nichts; gibt die
  geplanten Schritte aus.
#>
[CmdletBinding()]
param(
    [string]$Version,
    [string]$JarPath,
    [string]$Repo = 'oopexpert/checkit',
    [string]$ServerDir = 'C:\Daten\Programmierung\server\h2738179.stratoserver.net',
    [string]$KeyFile = 'oopexpert.ppl.ppk',
    [string]$HostName = 'h2738179.stratoserver.net',
    [string]$User = 'oopexpert',
    [int]$HealthPort = 8080,
    [string]$PublicUrl,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

# --- Konstanten (Server-Layout, siehe deployment/server/README.md) ------------------------------------------------
$AppDir = '/opt/checkit'
$ReleasesDir = '/opt/checkit/releases'
$CurrentLink = '/opt/checkit/current.jar'
$KeepReleases = 3
$HealthWaitSeconds = 90
$MinJarBytes = 10MB
$ExpectedMainClass = 'de.oopexpert.checkit.bootstrap.Main'
$JarNamePattern = '^checkit-(?<version>\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?)\.jar$'
# Nur diese Zeichen werden in Remote-Befehle eingesetzt (kein Quoting-Risiko)
$SafeNamePattern = '^[0-9A-Za-z.\-]+$'

$script:Ssh = $null
$script:Sftp = $null

function Write-Step([string]$Text) { Write-Host "[deploy] $Text" }

# Fuehrt einen Befehl auf dem Server aus (Zeilenenden auf LF normalisiert); wirft bei Exit-Status ungleich 0.
function Invoke-Remote {
    param(
        [Parameter(Mandatory)][string]$Command,
        [int]$TimeoutSeconds = 120,
        [switch]$AllowFailure
    )
    $text = $Command -replace "`r`n", "`n"
    $result = Invoke-SSHCommand -SessionId $script:Ssh.SessionId -Command $text -TimeOut $TimeoutSeconds
    if (-not $AllowFailure -and $result.ExitStatus -ne 0) {
        $err = (@($result.Error) -join ' ').Trim()
        throw "Remote-Befehl fehlgeschlagen (Exit-Status $($result.ExitStatus)): $err"
    }
    return $result
}

function Get-RemoteText($Result) {
    return ((@($Result.Output) | ForEach-Object { "$_" }) -join "`n").Trim()
}

# Prueft das Artefakt lokal; liefert die Liste der Probleme (leer = in Ordnung).
function Test-ReleaseJar {
    param([Parameter(Mandatory)][string]$Path)
    $problems = New-Object System.Collections.Generic.List[string]
    $item = Get-Item -LiteralPath $Path
    if ($item.Name -notmatch $JarNamePattern) {
        $problems.Add("Dateiname '$($item.Name)' entspricht nicht checkit-<version>.jar")
    }
    if ($item.Length -le $MinJarBytes) {
        $problems.Add("Datei ist zu klein ($($item.Length) Bytes, erwartet mehr als 10 MB)")
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = $null
    try {
        $zip = [System.IO.Compression.ZipFile]::OpenRead($item.FullName)
        $manifest = $zip.GetEntry('META-INF/MANIFEST.MF')
        if ($null -eq $manifest) {
            $problems.Add('META-INF/MANIFEST.MF fehlt')
        }
        else {
            $reader = New-Object System.IO.StreamReader($manifest.Open(), [System.Text.Encoding]::UTF8)
            try { $manifestText = $reader.ReadToEnd() } finally { $reader.Dispose() }
            # Manifest-Zeilen werden bei 72 Bytes umgebrochen (Folgezeile beginnt mit einem Leerzeichen)
            $unfolded = $manifestText -replace "\r?\n ", ''
            if ($unfolded -match '(?m)^Main-Class:\s*(\S+)\s*$') {
                if ($Matches[1] -ne $ExpectedMainClass) {
                    $problems.Add("Main-Class ist '$($Matches[1])', erwartet '$ExpectedMainClass'")
                }
            }
            else {
                $problems.Add('Main-Class fehlt im Manifest')
            }
        }
        if ($null -eq $zip.GetEntry('static/index.html')) {
            $problems.Add('static/index.html fehlt (Frontend nicht im Jar)')
        }
    }
    catch {
        $problems.Add("Datei ist kein lesbares Jar (ZIP): $($_.Exception.Message)")
    }
    finally {
        if ($null -ne $zip) { $zip.Dispose() }
    }
    return @($problems)
}

$exitCode = 0
$tempDir = $null
$remoteTmp = $null

try {
    $keyPath = Join-Path (Join-Path $ServerDir 'keys') $KeyFile
    $versionExplicit = -not [string]::IsNullOrWhiteSpace($Version)
    if ($versionExplicit) { $Version = $Version.Trim().TrimStart('v') }

    # --- 1. Artefakt bestimmen --------------------------------------------------------------------------------
    $localJar = $null
    if (-not [string]::IsNullOrWhiteSpace($JarPath)) {
        if (-not (Test-Path -LiteralPath $JarPath -PathType Leaf)) { throw "Datei nicht gefunden: $JarPath" }
        $localJar = (Resolve-Path -LiteralPath $JarPath).ProviderPath
        $nameVersion = $null
        if ([System.IO.Path]::GetFileName($localJar) -match $JarNamePattern) { $nameVersion = $Matches['version'] }
        if ($null -eq $nameVersion) { throw "Dateiname muss checkit-<version>.jar lauten: $([System.IO.Path]::GetFileName($localJar))" }
        if ($versionExplicit -and $Version -ne $nameVersion) {
            throw "-Version $Version passt nicht zum Dateinamen (Version $nameVersion)."
        }
        $Version = $nameVersion
        Write-Step "Artefakt: lokale Datei $localJar"
    }
    elseif ($DryRun) {
        if ($versionExplicit) { Write-Step "Artefakt: GitHub-Release v$Version aus $Repo (im DryRun nicht heruntergeladen)" }
        else { Write-Step "Artefakt: neuestes GitHub-Release aus $Repo (gh release list; im DryRun nicht aufgeloest)" }
    }
    else {
        if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw 'gh (GitHub CLI) nicht gefunden.' }
        if (-not $versionExplicit) {
            Write-Step "Ermittle neueste Version in $Repo ..."
            $tag = & gh release list --repo $Repo --limit 1 --exclude-drafts --exclude-pre-releases --json tagName --jq '.[0].tagName'
            if ($LASTEXITCODE -ne 0) { throw "gh release list ist fehlgeschlagen (Exit-Code $LASTEXITCODE)." }
            $tag = ("$tag").Trim()
            if ([string]::IsNullOrWhiteSpace($tag) -or $tag -eq 'null') { throw "Kein Release in $Repo gefunden." }
            $Version = $tag.TrimStart('v')
        }
        $tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ('checkit-deploy-' + [guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $tempDir | Out-Null
        Write-Step "Lade checkit-$Version.jar aus Release v$Version ($Repo) ..."
        & gh release download "v$Version" --repo $Repo --pattern 'checkit-*.jar' --dir $tempDir
        if ($LASTEXITCODE -ne 0) { throw "gh release download ist fehlgeschlagen (Exit-Code $LASTEXITCODE)." }
        $downloaded = @(Get-ChildItem -LiteralPath $tempDir -Filter 'checkit-*.jar' -File)
        if ($downloaded.Count -ne 1) { throw "Erwartet genau eine Datei checkit-*.jar im Release, gefunden: $($downloaded.Count)." }
        $localJar = $downloaded[0].FullName
    }

    if ($Version -and $Version -notmatch $SafeNamePattern) { throw "Ungueltige Version: $Version" }

    # --- 2. Artefakt pruefen ----------------------------------------------------------------------------------
    if ($localJar) {
        $problems = @(Test-ReleaseJar -Path $localJar)
        if ($problems.Count -gt 0) {
            throw ("Artefakt ungueltig:`n  - " + ($problems -join "`n  - "))
        }
        $jarName = [System.IO.Path]::GetFileName($localJar)
        $jarLength = (Get-Item -LiteralPath $localJar).Length
        Write-Step "Artefakt geprueft: $jarName ($jarLength Bytes, Main-Class und static/index.html vorhanden)"
    }
    else {
        $jarName = if ($Version) { "checkit-$Version.jar" } else { 'checkit-<neueste Version>.jar' }
        $jarLength = 0
    }
    $target = "$ReleasesDir/$jarName"

    # --- DryRun: nur Plan ausgeben ----------------------------------------------------------------------------
    if ($DryRun) {
        $keyState = if (Test-Path -LiteralPath $keyPath -PathType Leaf) { 'vorhanden' } else { 'FEHLT' }
        Write-Host ''
        Write-Host 'DRYRUN: Es wird keine Verbindung aufgebaut und nichts veraendert. Geplante Schritte:'
        Write-Host "  1. Verbindung: ${User}@${HostName} (Key-Auth, Schluesseldatei ${keyPath}: ${keyState})"
        Write-Host "  2. Vorabpruefung: $ReleasesDir, Benutzer checkit und /etc/systemd/system/checkit.service vorhanden"
        Write-Host "  3. Upload per SFTP: $jarName -> /tmp/checkit-deploy.<zufall>/ (Verzeichnis per mktemp -d, Modus 0700)"
        Write-Host "  4. sudo install (checkit:checkit, 0644): -> $target (ueber .part-Datei und mv)"
        Write-Host "  5. Bisheriges Ziel von $CurrentLink merken (readlink)"
        Write-Host "  6. Symlink atomar umschalten: ln -sfn $target $CurrentLink.new; mv -T $CurrentLink.new $CurrentLink"
        Write-Host '  7. sudo systemctl restart checkit'
        Write-Host "  8. Bis zu $HealthWaitSeconds s warten auf http://127.0.0.1:$HealthPort/api/health (auf dem Server, status ok)"
        Write-Host '  9. Fehlschlag: Journal (letzte 30 Zeilen, Geheimnisse maskiert), Rollback auf das vorige Ziel, Exit-Code 1'
        Write-Host " 10. Erfolg: Releases ausser den letzten $KeepReleases (und current/vorigem) loeschen, Temp-Daten entfernen"
        Write-Host ''
        Write-Host 'DRYRUN beendet.'
        return
    }

    # --- 3. Verbindung ----------------------------------------------------------------------------------------
    if (-not (Test-Path -LiteralPath $keyPath -PathType Leaf)) { throw "Key nicht gefunden: $keyPath" }
    Import-Module Posh-SSH -ErrorAction Stop
    $cred = [System.Management.Automation.PSCredential]::new($User, [System.Security.SecureString]::new())
    Write-Step "Verbinde mit ${User}@${HostName} (Key $keyPath) ..."
    $script:Ssh = New-SSHSession -ComputerName $HostName -Credential $cred -KeyFile $keyPath -AcceptKey -ConnectionTimeout 20
    # Posh-SSH braucht fuer SFTP eine zweite Sitzung mit derselben Anmeldung; beide werden in finally geschlossen.
    $script:Sftp = New-SFTPSession -ComputerName $HostName -Credential $cred -KeyFile $keyPath -AcceptKey -ConnectionTimeout 20

    # --- 4. Vorabpruefung -------------------------------------------------------------------------------------
    Write-Step 'Pruefe Server-Einrichtung ...'
    $pre = Invoke-Remote -AllowFailure -Command @'
test -d /opt/checkit/releases && id checkit >/dev/null 2>&1 && test -f /etc/systemd/system/checkit.service && sudo test -f /etc/checkit/checkit.env
'@
    if ($pre.ExitStatus -ne 0) {
        throw 'Server ist nicht eingerichtet (Verzeichnis, Benutzer, Unit oder Umgebungsdatei fehlen). Zuerst scripts\deploy\server-setup.ps1 ausfuehren.'
    }

    $current = Get-RemoteText (Invoke-Remote "readlink $CurrentLink 2>/dev/null || true")
    $previous = $null
    if ($current) {
        if ($current -match '^/opt/checkit/releases/checkit-[0-9A-Za-z.\-]+\.jar$') { $previous = $current }
        else { Write-Warning "Unerwartetes Ziel von ${CurrentLink}: Rollback nicht moeglich." }
    }
    if ($previous -eq $target) {
        throw "Version $Version ist bereits aktiv ($target). Nichts zu tun."
    }
    if ($previous) { Write-Step "Bisherige Version: $(Split-Path -Leaf $previous)" }
    else { Write-Step 'Erste Auslieferung: kein Rollback-Ziel vorhanden.' }

    # --- 5. Upload und Ablage ---------------------------------------------------------------------------------
    $remoteTmp = Get-RemoteText (Invoke-Remote 'mktemp -d /tmp/checkit-deploy.XXXXXX')
    if ($remoteTmp -notmatch '^/tmp/checkit-deploy\.[A-Za-z0-9]+$') { throw "Unerwarteter temporaerer Pfad: $remoteTmp" }
    Write-Step "Lade $jarName nach $remoteTmp hoch ($jarLength Bytes) ..."
    Set-SFTPItem -SessionId $script:Sftp.SessionId -Path $localJar -Destination $remoteTmp -Force
    $remoteSize = Get-RemoteText (Invoke-Remote "stat -c %s '$remoteTmp/$jarName'")
    if ("$remoteSize" -ne "$jarLength") { throw "Upload unvollstaendig (Server: $remoteSize Bytes, lokal: $jarLength Bytes)." }

    Write-Step "Lege $target ab ..."
    Invoke-Remote @"
set -e
sudo install -o checkit -g checkit -m 0644 '$remoteTmp/$jarName' '$ReleasesDir/.$jarName.part'
sudo mv -f '$ReleasesDir/.$jarName.part' '$target'
"@ | Out-Null

    # --- 6. Umschalten, Neustart, Gesundheitspruefung ---------------------------------------------------------
    function Set-CurrentLink([string]$LinkTarget) {
        Invoke-Remote @"
set -e
sudo ln -sfn '$LinkTarget' '$CurrentLink.new'
sudo mv -T '$CurrentLink.new' '$CurrentLink'
sudo systemctl restart checkit
"@ | Out-Null
    }

    # Wartet auf dem Server (curl gegen 127.0.0.1) bis zu $Seconds Sekunden auf {"status":"ok",...}; der Endpunkt
    # antwortet mit JSON (HTTP 200 nur bei Gesamtstatus ok, sonst 503, was curl -f als Fehler wertet).
    function Wait-Healthy([int]$Seconds) {
        $attempts = [string][int]($Seconds / 2)
        $healthScript = @'
for i in $(seq 1 __ATTEMPTS__); do
  body=$(curl -fsS --max-time 3 http://127.0.0.1:__PORT__/api/health 2>/dev/null) && printf '%s' "$body" | grep -Eq '"status" *: *"ok"' && { echo ok; exit 0; }
  sleep 2
done
echo timeout
exit 1
'@
        $healthScript = $healthScript.Replace('__ATTEMPTS__', $attempts).Replace('__PORT__', [string]$HealthPort)
        $r = Invoke-Remote -AllowFailure -TimeoutSeconds ($Seconds + 60) -Command $healthScript
        return ($r.ExitStatus -eq 0)
    }

    Write-Step "Schalte $CurrentLink auf $jarName um und starte checkit neu ..."
    $healthy = $false
    $switchError = $null
    try {
        Set-CurrentLink $target
        Write-Step "Warte bis zu $HealthWaitSeconds s auf /api/health ..."
        $healthy = Wait-Healthy $HealthWaitSeconds
    }
    catch {
        $switchError = $_.Exception.Message
    }

    if (-not $healthy) {
        Write-Host ''
        Write-Host "FEHLER: Die neue Version wurde nicht gesund. $switchError"
        Write-Host '--- Journal (letzte 30 Zeilen, Geheimnisse maskiert) ---'
        $journal = Invoke-Remote -AllowFailure -Command @'
sudo systemctl is-active checkit 2>&1 || true
sudo journalctl -u checkit -n 30 --no-pager -o cat 2>&1 | sed -E 's/(password|passwort|secret|token)([=: ]+)[^ ,;]+/\1\2***/Ig'
'@
        Write-Host (Get-RemoteText $journal)
        Write-Host '--- Ende Journal ---'
        if ($previous) {
            Write-Step "Rollback auf $(Split-Path -Leaf $previous) ..."
            $rolledBack = $false
            try {
                Set-CurrentLink $previous
                $rolledBack = Wait-Healthy 60
            }
            catch {
                Write-Host "Rollback-Fehler: $($_.Exception.Message)"
            }
            if ($rolledBack) { Write-Host "Rollback erfolgreich: $(Split-Path -Leaf $previous) laeuft wieder." }
            else { Write-Host 'WARNUNG: Auch die vorige Version ist nicht gesund. Pruefen: sudo systemctl status checkit; sudo journalctl -u checkit -n 100' }
        }
        else {
            Write-Host 'Erste Auslieferung: kein Rollback-Ziel. Pruefen: sudo systemctl status checkit; sudo journalctl -u checkit -n 100'
        }
        $exitCode = 1
    }
    else {
        # --- 7. Aufraeumen ----------------------------------------------------------------------------------------
        $keepPrevious = if ($previous) { $previous } else { '-' }
        $cleanup = Invoke-Remote -AllowFailure @"
cur=`$(readlink $CurrentLink)
prev='$keepPrevious'
ls -1t $ReleasesDir | grep -E '^checkit-[0-9A-Za-z.-]+\.jar$' | tail -n +$($KeepReleases + 1) | while read -r f; do
  p="$ReleasesDir/`$f"
  if [ "`$p" != "`$cur" ] && [ "`$p" != "`$prev" ]; then sudo rm -f -- "`$p"; echo "geloescht: `$f"; fi
done
exit 0
"@
        $removed = Get-RemoteText $cleanup
        if ($removed) { Write-Host $removed }

        Write-Host ''
        Write-Host 'Auslieferung erfolgreich.'
        Write-Host "  Version:  $Version"
        Write-Host "  Adresse:  $(if ($PublicUrl) { $PublicUrl } else { "https://$HostName/" })"
        if (-not $PublicUrl) { Write-Host '            (Strato-Name; nach einem Domainwechsel mit -PublicUrl die neue Adresse angeben)' }
        if ($previous) { Write-Host "  Rollback: Symlink $CurrentLink zurueck auf $previous (siehe deployment/server/README.md)" }
    }
}
catch {
    Write-Host ''
    Write-Host "FEHLER: $($_.Exception.Message)"
    $exitCode = 1
}
finally {
    if ($remoteTmp -and $script:Ssh) {
        try { Invoke-Remote -AllowFailure "rm -rf -- '$remoteTmp'" | Out-Null } catch { }
    }
    if ($script:Sftp) { try { Remove-SFTPSession -SessionId $script:Sftp.SessionId | Out-Null } catch { } }
    if ($script:Ssh) { try { Remove-SSHSession -SessionId $script:Ssh.SessionId | Out-Null } catch { } }
    if ($tempDir -and (Test-Path -LiteralPath $tempDir)) {
        try { Remove-Item -LiteralPath $tempDir -Recurse -Force } catch { }
    }
}
exit $exitCode
