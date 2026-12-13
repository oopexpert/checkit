#!/usr/bin/env bash
# Firewall (UFW) fuer den CheckIt-Server auf Ubuntu: eingehend nur SSH, 80 und 443.
#
# Aufruf auf dem Server als root; vom Arbeitsplatz aus normalerweise ueber scripts\deploy\server-firewall.ps1:
#   sudo bash server-firewall.sh [--dry-run]
#
# VORHER eine zweite SSH-Sitzung offen halten: Ein Fehler in den Regeln kann den Zugang sperren. Das Skript liest den
# tatsaechlichen SSH-Port (sshd -T, ssh.socket, lauschender sshd) und erlaubt ihn, bevor die Firewall eingeschaltet wird;
# findet es keinen, bricht es ab, ohne etwas zu aktivieren.
#
# Idempotent: Standardrichtlinien eingehend deny, ausgehend allow; Regeln fuer SSH-Port(s), 80/tcp, 443/tcp; erst danach
# "ufw --force enable". Andere, schon vorhandene UFW-Regeln und andere Dienste werden nicht angefasst.
set -euo pipefail
set -o errtrace

trap 'echo "FEHLER: Abbruch in Zeile ${LINENO} von server-firewall.sh (Befehl: ${BASH_COMMAND%% *})." >&2' ERR

export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a

DRY_RUN=0

log() { echo "[server-firewall] $*"; }
die() {
  echo "FEHLER: $*" >&2
  exit 1
}

for arg in "$@"; do
  case "${arg}" in
    --dry-run) DRY_RUN=1 ;;
    -h | --help)
      echo "Aufruf: sudo bash server-firewall.sh [--dry-run]"
      exit 0
      ;;
    *) die "Unbekannter Parameter: ${arg}" ;;
  esac
done

[ "$(id -u)" -eq 0 ] || die "Das Skript muss als root laufen (sudo bash server-firewall.sh)."
os_id="$( . /etc/os-release && echo "${ID:-unbekannt}" )"
[ "${os_id}" = "ubuntu" ] || die "Dieses Skript ist fuer Ubuntu gedacht (gefunden: ${os_id})."

# ---------------------------------------------------------------------------------------------------------------
# SSH-Ports bestimmen (Vereinigung aller Quellen, damit kein tatsaechlich benutzter Port gesperrt wird)
# ---------------------------------------------------------------------------------------------------------------
ssh_ports=""

if command -v sshd >/dev/null 2>&1; then
  from_config="$(sshd -T 2>/dev/null | awk '$1 == "port" {print $2}' || true)"
  ssh_ports+="${from_config}"$'\n'
fi

# Ubuntu 24.04 und neuer: ssh.socket bestimmt den Port (Zeilen wie "Listen=0.0.0.0:22 (Stream)")
if command -v systemctl >/dev/null 2>&1; then
  from_socket="$(systemctl show ssh.socket -p Listen 2>/dev/null | grep -oE ':[0-9]+ \(Stream\)' | grep -oE '[0-9]+' || true)"
  ssh_ports+="${from_socket}"$'\n'
fi

# Lauschender sshd-Prozess
from_ss="$(ss -Hltnp 2>/dev/null | grep -E '"sshd' | awk '{print $4}' | grep -oE '[0-9]+$' || true)"
ssh_ports+="${from_ss}"$'\n'

ssh_ports="$(printf '%s\n' "${ssh_ports}" | grep -E '^[0-9]+$' | sort -un || true)"
[ -n "${ssh_ports}" ] || die "Der SSH-Port ist nicht ermittelbar (sshd -T, ssh.socket, ss). Es wurde nichts veraendert und die Firewall nicht aktiviert."
for p in ${ssh_ports}; do
  if [ "${p}" -lt 1 ] || [ "${p}" -gt 65535 ]; then
    die "Unplausibler SSH-Port '${p}'. Es wurde nichts veraendert."
  fi
done
log "SSH-Port(s): $(echo ${ssh_ports})"

if [ "${DRY_RUN}" -eq 1 ]; then
  echo
  echo "DRY-RUN: Es wurde nichts veraendert. Geplant waere:"
  command -v ufw >/dev/null 2>&1 || echo "  - ufw installieren (apt-get install ufw)"
  echo "  - ufw default deny incoming; ufw default allow outgoing"
  for p in ${ssh_ports}; do echo "  - ufw allow ${p}/tcp (SSH)"; done
  echo "  - ufw allow 80/tcp; ufw allow 443/tcp"
  echo "  - ufw --force enable (erst nach den Regeln); ufw status verbose"
  if command -v ufw >/dev/null 2>&1; then
    echo "  Aktueller Stand:"
    ufw status verbose 2>&1 | sed 's/^/    /' || true
  fi
  exit 0
fi

# ---------------------------------------------------------------------------------------------------------------
# UFW installieren, Regeln setzen, dann einschalten
# ---------------------------------------------------------------------------------------------------------------
if ! command -v ufw >/dev/null 2>&1; then
  log "Installiere ufw ..."
  apt-get -o DPkg::Lock::Timeout=300 -o Dpkg::Options::=--force-confold -y -qq update
  apt-get -o DPkg::Lock::Timeout=300 -o Dpkg::Options::=--force-confold -y -qq install --no-install-recommends ufw
fi

log "Setze Standardrichtlinien (eingehend deny, ausgehend allow) ..."
ufw default deny incoming
ufw default allow outgoing

for p in ${ssh_ports}; do
  log "Erlaube SSH auf ${p}/tcp ..."
  ufw allow "${p}/tcp" comment 'SSH'
done
log "Erlaube 80/tcp und 443/tcp ..."
ufw allow 80/tcp comment 'HTTP (Caddy)'
ufw allow 443/tcp comment 'HTTPS (Caddy)'

log "Schalte die Firewall ein (ufw --force enable) ..."
ufw --force enable

echo
ufw status verbose
