<#
.SYNOPSIS
  Richtet den Strato-Server fuer CheckIt ein (Windows PowerShell 5.1, Posh-SSH): laedt deployment/server/server-setup.sh,
  deployment/server/checkit.service und deployment/server/checkit-deploy-gate.sh per SFTP nach /tmp und fuehrt das
  Skript per "sudo bash" aus (es installiert das Gate nach /usr/local/sbin und beschraenkt den Deploy-Schluessel darauf).

.DESCRIPTION
  Das Skript ist idempotent (mehrfaches Ausfuehren schadet nicht, bestehende Konfiguration und Passwoerter bleiben).
  Es gibt kein Geheimnis aus; das Startpasswort des Administrators liegt danach nur in
  /etc/checkit/initial-admin-password auf dem Server (Lesen: sudo cat). Der Pfad zur Schluesseldatei steht in der
  Ausgabe, ihr Inhalt wird nie gelesen oder ausgegeben.

.PARAMETER DryRun
  Fuehrt nur lokale Pruefungen aus, baut keine Verbindung auf, veraendert nichts und gibt die geplanten Schritte aus.
#>
[CmdletBinding()]
param(
    [string]$ServerDir = 'C:\Daten\Programmierung\server\h2738179.stratoserver.net',
    [string]$KeyFile = 'oopexpert.ppl.ppk',
    [string]$HostName = 'h2738179.stratoserver.net',
    [string]$User = 'oopexpert',
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

$script:Ssh = $null
$script:Sftp = $null

function Write-Step([string]$Text) { Write-Host "[server-setup] $Text" }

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

$exitCode = 0
$remoteTmp = $null

try {
    # Alle Pfade absolut: $PSScriptRoot ist das Verzeichnis dieses Skripts (scripts\deploy)
    $repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).ProviderPath
    $setupDir = Join-Path $repoRoot 'deployment\server'
    $files = @(
        (Join-Path $setupDir 'server-setup.sh'),
        (Join-Path $setupDir 'checkit.service'),
        (Join-Path $setupDir 'checkit-deploy-gate.sh')
    )
    $keyPath = Join-Path (Join-Path $ServerDir 'keys') $KeyFile

    # --- Lokale Pruefungen (auch im DryRun) --------------------------------------------------------------------
    foreach ($file in $files) {
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Datei fehlt: $file" }
        $bytes = [System.IO.File]::ReadAllBytes($file)
        if ($bytes -contains 13) {
            throw "Datei enthaelt CR-Zeichen (CRLF): $file. Auf dem Server braucht sie LF (siehe .gitattributes)."
        }
    }
    Write-Step 'Lokale Dateien geprueft (vorhanden, LF-Zeilenenden):'
    foreach ($file in $files) { Write-Step "  $file" }

    if ($DryRun) {
        $keyState = if (Test-Path -LiteralPath $keyPath -PathType Leaf) { 'vorhanden' } else { 'FEHLT' }
        Write-Host ''
        Write-Host 'DRYRUN: Es wird keine Verbindung aufgebaut und nichts veraendert. Geplante Schritte:'
        Write-Host "  1. Verbindung: ${User}@${HostName} (Key-Auth, Schluesseldatei ${keyPath}: ${keyState})"
        Write-Host '  2. Temporaeres Verzeichnis auf dem Server: mktemp -d /tmp/checkit-setup.XXXXXX (Modus 0700)'
        Write-Host '  3. Upload per SFTP: server-setup.sh, checkit.service und checkit-deploy-gate.sh in dieses Verzeichnis'
        Write-Host '  4. Ausfuehren: sudo bash <Verzeichnis>/server-setup.sh (Pakete, PostgreSQL, Rolle/Datenbank,'
        Write-Host '     /opt/checkit/releases, /etc/checkit/checkit.env, /etc/checkit/initial-admin-password, systemd-Unit,'
        Write-Host '     sudo-Regeln, Gate /usr/local/sbin/checkit-deploy-gate (root:root 0755), Deploy-Schluessel mit'
        Write-Host '     restrict,command="/usr/local/sbin/checkit-deploy-gate")'
        Write-Host '  5. Ausgabe des Skripts anzeigen (ohne Geheimnisse), temporaeres Verzeichnis loeschen'
        Write-Host ''
        Write-Host 'DRYRUN beendet.'
        return
    }

    # --- Verbindung --------------------------------------------------------------------------------------------
    if (-not (Test-Path -LiteralPath $keyPath -PathType Leaf)) { throw "Key nicht gefunden: $keyPath" }
    Import-Module Posh-SSH -ErrorAction Stop
    $cred = [System.Management.Automation.PSCredential]::new($User, [System.Security.SecureString]::new())
    Write-Step "Verbinde mit ${User}@${HostName} (Key $keyPath) ..."
    $script:Ssh = New-SSHSession -ComputerName $HostName -Credential $cred -KeyFile $keyPath -AcceptKey -ConnectionTimeout 20
    # Posh-SSH braucht fuer SFTP eine zweite Sitzung mit derselben Anmeldung; beide werden in finally geschlossen.
    $script:Sftp = New-SFTPSession -ComputerName $HostName -Credential $cred -KeyFile $keyPath -AcceptKey -ConnectionTimeout 20

    # --- Upload ------------------------------------------------------------------------------------------------
    $remoteTmp = ((@((Invoke-Remote 'mktemp -d /tmp/checkit-setup.XXXXXX').Output) -join '')).Trim()
    if ($remoteTmp -notmatch '^/tmp/checkit-setup\.[A-Za-z0-9]+$') { throw "Unerwarteter temporaerer Pfad: $remoteTmp" }
    Write-Step "Lade Dateien nach $remoteTmp hoch ..."
    foreach ($file in $files) {
        Set-SFTPItem -SessionId $script:Sftp.SessionId -Path $file -Destination $remoteTmp -Force
    }

    # --- Ausfuehren --------------------------------------------------------------------------------------------
    Write-Step 'Fuehre server-setup.sh per sudo aus (Paketinstallation, kann einige Minuten dauern) ...'
    $result = Invoke-Remote -AllowFailure -TimeoutSeconds 1800 -Command "sudo bash '$remoteTmp/server-setup.sh' 2>&1"
    Write-Host '--- Ausgabe von server-setup.sh ---'
    foreach ($line in @($result.Output)) { Write-Host $line }
    Write-Host '--- Ende der Ausgabe ---'
    if ($result.ExitStatus -ne 0) { throw "server-setup.sh endete mit Exit-Status $($result.ExitStatus)." }

    Write-Host ''
    Write-Host 'Server-Einrichtung abgeschlossen.'
    Write-Host '  Startpasswort des Administrators lesen (einmalig, per SSH auf dem Server): sudo cat /etc/checkit/initial-admin-password'
    Write-Host '  Naechster Schritt: scripts\deploy\deploy.ps1 -JarPath <checkit-<version>.jar> oder -Version <version>'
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
}
exit $exitCode
