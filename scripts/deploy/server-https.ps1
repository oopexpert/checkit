<#
.SYNOPSIS
  Richtet HTTPS (Caddy, Let's Encrypt) auf dem Strato-Server ein (Windows PowerShell 5.1, Posh-SSH): laedt
  deployment/server/server-https.sh und deployment/server/checkit.service per SFTP nach /tmp und fuehrt das Skript per
  "sudo bash" aus.

.DESCRIPTION
  Reihenfolge: -Mode staging (Test-Zertifikate), danach -Mode production. Die Schutzvorrichtungen gegen die Limits von
  Let's Encrypt stehen im Skript auf dem Server (server-https.sh): DNS-Vorpruefung je Hostname, Produktion nur nach
  Staging-Beleg, Gesundheitspruefung der Anwendung, Validierung, Zeitlimit, Abkuehlzeit. Es gibt keinen Schalter, sie zu
  umgehen. Das Skript ist wiederholbar. Es gibt kein Geheimnis aus; der Pfad zur Schluesseldatei steht in der Ausgabe,
  ihr Inhalt wird nie gelesen oder ausgegeben.

.PARAMETER Mode
  staging oder production (Pflicht).

.PARAMETER Hosts
  Hostnamen, durch Leerzeichen getrennt; der erste, dessen DNS stimmt, ist der primaere (Anwendung), die uebrigen leiten
  dorthin um. Standard: checkit-professional.de h2738179.stratoserver.net

.PARAMETER DryRun
  Nur lokale Pruefungen, KEINE Verbindung, keine Aenderung; gibt die geplanten Schritte aus.

.PARAMETER Check
  Verbindet sich und fuehrt server-https.sh mit --dry-run aus: prueft DNS, Zertifikatszustand und die erzeugte
  Caddyfile auf dem Server, ohne etwas zu aendern und ohne ACME-Kontakt.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('staging', 'production')][string]$Mode,
    [string]$Hosts = 'checkit-professional.de h2738179.stratoserver.net',
    [string]$ServerDir = 'C:\Daten\Programmierung\server\h2738179.stratoserver.net',
    [string]$KeyFile = 'oopexpert.ppl.ppk',
    [string]$HostName = 'h2738179.stratoserver.net',
    [string]$User = 'oopexpert',
    [switch]$DryRun,
    [switch]$Check
)

$ErrorActionPreference = 'Stop'

$script:Ssh = $null
$script:Sftp = $null

function Write-Step([string]$Text) { Write-Host "[server-https] $Text" }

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
    # Hostnamen werden in einen Remote-Befehl eingesetzt: nur Buchstaben, Ziffern, Punkt, Bindestrich, Leerzeichen
    $Hosts = $Hosts.Trim()
    if ($Hosts -notmatch '^[A-Za-z0-9][A-Za-z0-9. -]*$') { throw "Ungueltige Hostnamen: '$Hosts'" }

    # Alle Pfade absolut: $PSScriptRoot ist das Verzeichnis dieses Skripts (scripts\deploy)
    $repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).ProviderPath
    $setupDir = Join-Path $repoRoot 'deployment\server'
    $files = @(
        (Join-Path $setupDir 'server-https.sh'),
        (Join-Path $setupDir 'checkit.service')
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

    $serverArgs = "--mode $Mode --hosts '$Hosts'"
    if ($Check) { $serverArgs += ' --dry-run' }

    if ($DryRun) {
        $keyState = if (Test-Path -LiteralPath $keyPath -PathType Leaf) { 'vorhanden' } else { 'FEHLT' }
        Write-Host ''
        Write-Host 'DRYRUN: Es wird keine Verbindung aufgebaut und nichts veraendert. Geplante Schritte:'
        Write-Host "  1. Verbindung: ${User}@${HostName} (Key-Auth, Schluesseldatei ${keyPath}: ${keyState})"
        Write-Host '  2. Temporaeres Verzeichnis auf dem Server: mktemp -d /tmp/checkit-https.XXXXXX (Modus 0700)'
        Write-Host '  3. Upload per SFTP: server-https.sh und checkit.service in dieses Verzeichnis'
        Write-Host "  4. Ausfuehren: sudo bash <Verzeichnis>/server-https.sh $serverArgs"
        Write-Host '     Auf dem Server: DNS-Vorpruefung je Hostname (A = Server-IPv4, AAAA leer oder lokal), Caddy installieren'
        Write-Host '     (falls fehlt), Anwendung auf 127.0.0.1:8080 und Cookie Secure umstellen (Sicherung checkit.env.bak),'
        Write-Host '     Caddyfile erzeugen, validieren, reload; bis 120 s auf Zertifikate warten'
        if ($Mode -eq 'production') {
            Write-Host '     production nur, wenn fuer ALLE aufgenommenen Hostnamen schon ein Staging-Zertifikat vorliegt (sonst Abbruch)'
        }
        else {
            Write-Host '     staging: Zertifikate von Browsern NICHT akzeptiert (curl -k); danach -Mode production'
        }
        Write-Host '  5. Ausgabe des Skripts anzeigen (ohne Geheimnisse), temporaeres Verzeichnis loeschen, Exit-Code durchreichen'
        Write-Host '  Mit -Check statt -DryRun: verbindet sich, fuehrt auf dem Server nur die Pruefungen aus (--dry-run).'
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
    $remoteTmp = ((@((Invoke-Remote 'mktemp -d /tmp/checkit-https.XXXXXX').Output) -join '')).Trim()
    if ($remoteTmp -notmatch '^/tmp/checkit-https\.[A-Za-z0-9]+$') { throw "Unerwarteter temporaerer Pfad: $remoteTmp" }
    Write-Step "Lade Dateien nach $remoteTmp hoch ..."
    foreach ($file in $files) {
        Set-SFTPItem -SessionId $script:Sftp.SessionId -Path $file -Destination $remoteTmp -Force
    }

    # --- Ausfuehren --------------------------------------------------------------------------------------------
    if ($Check) { Write-Step "Fuehre server-https.sh im Pruefmodus aus (--dry-run, keine Aenderung) ..." }
    else { Write-Step "Fuehre server-https.sh per sudo aus (Modus $Mode; kann mehrere Minuten dauern) ..." }
    $result = Invoke-Remote -AllowFailure -TimeoutSeconds 1800 -Command "sudo bash '$remoteTmp/server-https.sh' $serverArgs 2>&1"
    Write-Host '--- Ausgabe von server-https.sh ---'
    foreach ($line in @($result.Output)) { Write-Host $line }
    Write-Host '--- Ende der Ausgabe ---'
    if ($result.ExitStatus -ne 0) { throw "server-https.sh endete mit Exit-Status $($result.ExitStatus)." }

    Write-Host ''
    if ($Check) { Write-Host 'Pruefung abgeschlossen (nichts veraendert).' }
    elseif ($Mode -eq 'staging') {
        Write-Host 'Staging abgeschlossen. Die Zertifikate sind Test-Zertifikate: Browser warnen (Test mit curl -k).'
        Write-Host '  Naechster Schritt: scripts\deploy\server-https.ps1 -Mode production'
    }
    else {
        Write-Host 'HTTPS (Produktion) eingerichtet. Das Startpasswort des Administrators jetzt aendern.'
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
}
exit $exitCode
