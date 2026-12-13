<#
.SYNOPSIS
  Richtet die Firewall (UFW) auf dem Strato-Server ein (Windows PowerShell 5.1, Posh-SSH): laedt
  deployment/server/server-firewall.sh per SFTP nach /tmp und fuehrt es per "sudo bash" aus.

.DESCRIPTION
  Eingehend erlaubt: der SSH-Port (wird auf dem Server aus sshd -T gelesen), 80/tcp und 443/tcp; alles andere eingehend
  wird verworfen. VORHER eine zweite SSH-Sitzung offen halten: ein Fehler in den Regeln kann den Zugang sperren. Das
  Skript ist wiederholbar und gibt kein Geheimnis aus; der Inhalt der Schluesseldatei wird nie gelesen oder ausgegeben.

.PARAMETER DryRun
  Nur lokale Pruefungen, KEINE Verbindung, keine Aenderung; gibt die geplanten Schritte aus.

.PARAMETER Check
  Verbindet sich und fuehrt server-firewall.sh mit --dry-run aus: zeigt den erkannten SSH-Port und die geplanten
  Regeln, ohne etwas zu aendern.
#>
[CmdletBinding()]
param(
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

function Write-Step([string]$Text) { Write-Host "[server-firewall] $Text" }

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
    $files = @((Join-Path $setupDir 'server-firewall.sh'))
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

    $serverArgs = if ($Check) { '--dry-run' } else { '' }

    if ($DryRun) {
        $keyState = if (Test-Path -LiteralPath $keyPath -PathType Leaf) { 'vorhanden' } else { 'FEHLT' }
        Write-Host ''
        Write-Host 'DRYRUN: Es wird keine Verbindung aufgebaut und nichts veraendert. Geplante Schritte:'
        Write-Host "  1. Verbindung: ${User}@${HostName} (Key-Auth, Schluesseldatei ${keyPath}: ${keyState})"
        Write-Host '  2. Temporaeres Verzeichnis auf dem Server: mktemp -d /tmp/checkit-firewall.XXXXXX (Modus 0700)'
        Write-Host '  3. Upload per SFTP: server-firewall.sh in dieses Verzeichnis'
        Write-Host '  4. Ausfuehren: sudo bash <Verzeichnis>/server-firewall.sh'
        Write-Host '     SSH-Port aus sshd -T lesen; ufw installieren (falls fehlt); eingehend deny, ausgehend allow;'
        Write-Host '     erlauben: SSH-Port/tcp, 80/tcp, 443/tcp; erst danach ufw --force enable; ufw status ausgeben'
        Write-Host '  5. Ausgabe anzeigen, temporaeres Verzeichnis loeschen, Exit-Code durchreichen'
        Write-Host '  VORHER eine zweite SSH-Sitzung offen halten (Aussperr-Gefahr bei falschem Port).'
        Write-Host '  Mit -Check statt -DryRun: verbindet sich, fuehrt auf dem Server nur die Pruefung aus (--dry-run).'
        Write-Host ''
        Write-Host 'DRYRUN beendet.'
        return
    }

    # --- Verbindung --------------------------------------------------------------------------------------------
    if (-not (Test-Path -LiteralPath $keyPath -PathType Leaf)) { throw "Key nicht gefunden: $keyPath" }
    Import-Module Posh-SSH -ErrorAction Stop
    $cred = [System.Management.Automation.PSCredential]::new($User, [System.Security.SecureString]::new())
    if (-not $Check) { Write-Host 'HINWEIS: Eine zweite SSH-Sitzung sollte offen sein (Aussperr-Gefahr bei falschem Port).' }
    Write-Step "Verbinde mit ${User}@${HostName} (Key $keyPath) ..."
    $script:Ssh = New-SSHSession -ComputerName $HostName -Credential $cred -KeyFile $keyPath -AcceptKey -ConnectionTimeout 20
    # Posh-SSH braucht fuer SFTP eine zweite Sitzung mit derselben Anmeldung; beide werden in finally geschlossen.
    $script:Sftp = New-SFTPSession -ComputerName $HostName -Credential $cred -KeyFile $keyPath -AcceptKey -ConnectionTimeout 20

    # --- Upload ------------------------------------------------------------------------------------------------
    $remoteTmp = ((@((Invoke-Remote 'mktemp -d /tmp/checkit-firewall.XXXXXX').Output) -join '')).Trim()
    if ($remoteTmp -notmatch '^/tmp/checkit-firewall\.[A-Za-z0-9]+$') { throw "Unerwarteter temporaerer Pfad: $remoteTmp" }
    Write-Step "Lade Dateien nach $remoteTmp hoch ..."
    foreach ($file in $files) {
        Set-SFTPItem -SessionId $script:Sftp.SessionId -Path $file -Destination $remoteTmp -Force
    }

    # --- Ausfuehren --------------------------------------------------------------------------------------------
    if ($Check) { Write-Step 'Fuehre server-firewall.sh im Pruefmodus aus (--dry-run, keine Aenderung) ...' }
    else { Write-Step 'Fuehre server-firewall.sh per sudo aus ...' }
    $result = Invoke-Remote -AllowFailure -TimeoutSeconds 600 -Command "sudo bash '$remoteTmp/server-firewall.sh' $serverArgs 2>&1"
    Write-Host '--- Ausgabe von server-firewall.sh ---'
    foreach ($line in @($result.Output)) { Write-Host $line }
    Write-Host '--- Ende der Ausgabe ---'
    if ($result.ExitStatus -ne 0) { throw "server-firewall.sh endete mit Exit-Status $($result.ExitStatus)." }

    Write-Host ''
    if ($Check) { Write-Host 'Pruefung abgeschlossen (nichts veraendert).' }
    else { Write-Host 'Firewall eingerichtet. Vor dem Schliessen der zweiten SSH-Sitzung eine NEUE Anmeldung testen.' }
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
