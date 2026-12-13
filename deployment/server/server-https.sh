#!/usr/bin/env bash
# HTTPS fuer CheckIt auf Ubuntu: Caddy als Reverse-Proxy mit Zertifikaten von Let's Encrypt (automatische Erneuerung).
#
# Aufruf auf dem Server als root; vom Arbeitsplatz aus normalerweise ueber scripts\deploy\server-https.ps1, das dieses
# Skript und checkit.service nach /tmp hochlaedt und ausfuehrt:
#   sudo bash server-https.sh --mode staging|production [--hosts "h1 h2"] [--dry-run]
#
#   --mode      staging     Zertifikate vom ACME-Staging-Verzeichnis von Let's Encrypt (Browser vertrauen ihnen NICHT,
#                           eigene, grosszuegige Limits). IMMER zuerst.
#               production  echte Zertifikate. Nur, wenn fuer ALLE aufgenommenen Hostnamen bereits ein gueltiges
#                           Staging- oder Produktionszertifikat vorliegt; es gibt keinen Schalter, das zu umgehen.
#   --hosts     Hostnamen, Standard "checkit-professional.de h2738179.stratoserver.net". Der ERSTE aufgenommene Name
#               ist der primaere (Anwendung); alle weiteren leiten nur dorthin um (302).
#   --dry-run   nur pruefen und ausgeben, was geschehen wuerde: kein ACME-Kontakt, keine Aenderung am System.
#
# SCHUTZ VOR DEN LIMITS VON LET'S ENCRYPT (5 fehlgeschlagene Validierungen je Hostname und Stunde, 5 identische
# Zertifikate je Woche, 50 Zertifikate je registrierter Domain und Woche):
#   1. Staging zuerst, Produktion nur nach Staging-Beleg           -> gate_mode, cert_state
#   2. DNS-Vorpruefung je Hostname (A genau die Server-IPv4, AAAA leer oder lokal) -> select_hosts
#   3. Anwendung muss auf 127.0.0.1:8080 gesund sein, vor Start/Reload von Caddy   -> require_app_healthy
#   4. Konfiguration validieren, nur reload (nie restart), /var/lib/caddy nie anfassen, Sicherung .bak
#                                                                   -> validate_caddyfile, apply_caddy
#   5. Hoechstens 120 s auf Zertifikate warten, danach Abbruch ohne Neustart von Caddy; nach einem fehlgeschlagenen
#      Produktionsversuch 60 Minuten Pause bevor ein neuer Produktionsversuch zugelassen wird   -> wait_for_certs
#   6. Je Hostname ein eigener Site-Block mit eigenem Zertifikat; Nebennamen leiten nur um     -> render_caddyfile
# Eine unveraenderte Caddyfile wird nicht neu geladen (ein Reload kann sonst neue Bestellungen anstossen).
#
# Geheimnisse: Das Skript gibt nie ein Geheimnis aus (kein "set -x"). /etc/checkit/checkit.env wird nur in den vier
# Schluesseln CHECKIT_HTTP_HOST, CHECKIT_HTTP_PORT, CHECKIT_COOKIE_SECURE und CHECKIT_ALLOWED_ORIGINS geaendert, alle
# anderen Zeilen bleiben unveraendert und werden nie ausgegeben.
set -euo pipefail
set -o errtrace

trap 'echo "FEHLER: Abbruch in Zeile ${LINENO} von server-https.sh (Befehl: ${BASH_COMMAND%% *})." >&2' ERR

export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a

readonly ACME_STAGING_URL="https://acme-staging-v02.api.letsencrypt.org/directory"
readonly DEFAULT_HOSTS="checkit-professional.de h2738179.stratoserver.net"
readonly APP_BACKEND_HOST="127.0.0.1"
readonly APP_BACKEND_PORT="8080"
readonly CADDYFILE="/etc/caddy/Caddyfile"
readonly CADDY_KEYRING="/usr/share/keyrings/caddy-stable-archive-keyring.gpg"
readonly CADDY_LIST="/etc/apt/sources.list.d/caddy-stable.list"
readonly APP_USER="checkit"
readonly ENV_DIR="/etc/checkit"
readonly ENV_FILE="/etc/checkit/checkit.env"
readonly ENV_BACKUP="/etc/checkit/checkit.env.bak"
readonly UNIT_TARGET="/etc/systemd/system/checkit.service"
readonly UNIT_BACKUP="/etc/checkit/checkit.service.bak"
readonly JAR_LINK="/opt/checkit/current.jar"
readonly STATE_DIR="/var/lib/checkit-https"
readonly FAILED_FILE="/var/lib/checkit-https/production-failed-at"
readonly COOLDOWN_SECONDS=3600
readonly CERT_WAIT_SECONDS=120
readonly CERT_POLL_SECONDS=5
readonly APP_HEALTH_WAIT_SECONDS=90
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly SCRIPT_DIR
readonly UNIT_SOURCE="${SCRIPT_DIR}/checkit.service"

MODE=""
HOSTS_ARG=""
DRY_RUN=0
PUBLIC_IP=""
APT_UPDATED=0
CADDY_SOURCE="bereits installiert"
CADDY_WAS_ACTIVE=0
HOSTS=()
VALID_HOSTS=()
SKIPPED=()
declare -A STATE=()
declare -A TARGET=()
TMP_FILES=()
POLICY_RC_CREATED=0

cleanup() {
  local f
  for f in "${TMP_FILES[@]+"${TMP_FILES[@]}"}"; do
    rm -f -- "${f}"
  done
  if [ "${POLICY_RC_CREATED}" -eq 1 ]; then
    rm -f -- /usr/sbin/policy-rc.d
  fi
}
trap cleanup EXIT

log() { echo "[server-https] $*"; }
warn() { echo "WARNUNG: $*" >&2; }
die() {
  echo "FEHLER: $*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Aufruf: sudo bash server-https.sh --mode staging|production [--hosts "h1 h2"] [--dry-run]
  --mode     staging (Test-Zertifikate, zuerst) oder production (echte Zertifikate, nur nach Staging)
  --hosts    Hostnamen, durch Leerzeichen getrennt; der erste gueltige ist der primaere
             (Standard: checkit-professional.de h2738179.stratoserver.net)
  --dry-run  nur pruefen und ausgeben, nichts veraendern
EOF
}

parse_args() {
  HOSTS_ARG="${DEFAULT_HOSTS}"
  while [ $# -gt 0 ]; do
    case "$1" in
      --mode)
        [ $# -ge 2 ] || die "--mode braucht einen Wert (staging oder production)."
        MODE="$2"
        shift 2
        ;;
      --hosts)
        [ $# -ge 2 ] || die "--hosts braucht einen Wert."
        HOSTS_ARG="$2"
        shift 2
        ;;
      --dry-run)
        DRY_RUN=1
        shift
        ;;
      -h | --help)
        usage
        exit 0
        ;;
      *)
        usage >&2
        die "Unbekannter Parameter: $1"
        ;;
    esac
  done
  case "${MODE}" in
    staging | production) ;;
    *) usage >&2; die "--mode staging oder --mode production ist Pflicht (gefunden: '${MODE}')." ;;
  esac

  # Hostnamen: nur Kleinbuchstaben, Ziffern, Bindestriche, Punkte (kein Wildcard); landen in Caddyfile und Origins
  local host seen=" " raw=()
  HOSTS=()
  read -r -a raw <<<"${HOSTS_ARG}"
  for host in "${raw[@]+"${raw[@]}"}"; do
    host="${host,,}"
    [[ "${host}" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] \
      || die "Ungueltiger Hostname: '${host}'."
    if [[ "${seen}" != *" ${host} "* ]]; then
      HOSTS+=("${host}")
      seen+="${host} "
    fi
  done
  [ "${#HOSTS[@]}" -gt 0 ] || die "--hosts enthaelt keinen Hostnamen."
}

# ---------------------------------------------------------------------------------------------------------------
# Voraussetzungen und Werkzeuge
# ---------------------------------------------------------------------------------------------------------------
require_prerequisites() {
  [ "$(id -u)" -eq 0 ] || die "Das Skript muss als root laufen (sudo bash server-https.sh ...)."
  local os_id
  os_id="$( . /etc/os-release && echo "${ID:-unbekannt}" )"
  [ "${os_id}" = "ubuntu" ] || die "Dieses Skript ist fuer Ubuntu gedacht (gefunden: ${os_id})."
  id "${APP_USER}" >/dev/null 2>&1 || die "Der Benutzer '${APP_USER}' existiert nicht (server-setup.sh ausfuehren)."
  [ -f "${JAR_LINK}" ] || die "Die Anwendung fehlt: ${JAR_LINK} (zuerst scripts\\deploy\\deploy.ps1 ausfuehren)."
  [ -f "${ENV_FILE}" ] || die "Umgebungsdatei fehlt: ${ENV_FILE} (server-setup.sh ausfuehren)."
  [ -f "${UNIT_SOURCE}" ] || die "Datei fehlt: ${UNIT_SOURCE} (checkit.service muss neben dem Skript liegen)."
  command -v systemctl >/dev/null 2>&1 || die "systemctl fehlt."
  command -v ip >/dev/null 2>&1 || die "ip (iproute2) fehlt."
  command -v ss >/dev/null 2>&1 || die "ss (iproute2) fehlt."
}

apt_get() {
  apt-get -o DPkg::Lock::Timeout=300 -o Dpkg::Options::=--force-confold -y -qq "$@"
}

apt_update_once() {
  if [ "${APT_UPDATED}" -eq 0 ]; then
    apt_get update
    APT_UPDATED=1
  fi
}

# Werkzeuge fuer die Pruefungen: curl, openssl, dig. Im Dry-Run wird nichts installiert.
ensure_tools() {
  local missing=() cmd pkg
  for cmd in curl openssl dig; do
    command -v "${cmd}" >/dev/null 2>&1 || missing+=("${cmd}")
  done
  [ "${#missing[@]}" -gt 0 ] || return 0
  if [ "${DRY_RUN}" -eq 1 ]; then
    die "Dry-Run: Werkzeug fehlt (${missing[*]}); er installiert nichts. Vorab: apt-get install -y curl openssl bind9-dnsutils"
  fi
  local pkgs=()
  for cmd in "${missing[@]}"; do
    case "${cmd}" in
      dig) pkg="bind9-dnsutils" ;;
      *) pkg="${cmd}" ;;
    esac
    pkgs+=("${pkg}")
  done
  log "Installiere fehlende Werkzeuge (${pkgs[*]}) ..."
  apt_update_once
  apt_get install --no-install-recommends "${pkgs[@]}"
}

# ---------------------------------------------------------------------------------------------------------------
# Pruefschritte (eigene Funktionen, damit ein lokaler Test sie ersetzen kann; im Produktionspfad gibt es keinen Schalter)
# ---------------------------------------------------------------------------------------------------------------
# Oeffentliche IPv4 dieses Servers
public_ipv4() {
  local ip url
  for url in https://api.ipify.org https://ifconfig.me; do
    if ip="$(curl -fsS --max-time 10 "${url}" 2>/dev/null)"; then
      ip="${ip//[[:space:]]/}"
      if [[ "${ip}" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]]; then
        printf '%s' "${ip}"
        return 0
      fi
    fi
  done
  return 1
}

# Globale IPv6-Adressen dieses Servers, eine je Zeile
local_ipv6_addresses() {
  ip -6 -o addr show scope global 2>/dev/null | awk '{print $4}' | cut -d/ -f1 || true
}

# DNS-Abfrage; Rueckgabe 1 bei Fehler/Zeitueberschreitung (dann gilt der Hostname als NICHT gueltig, auch bei AAAA)
dns_query() {
  local type="$1" host="$2" out
  out="$(dig +short +time=5 +tries=2 "${type}" "${host}" 2>/dev/null)" || return 1
  printf '%s\n' "${out}"
}

dns_a() {
  local out
  out="$(dns_query A "$1")" || return 1
  printf '%s\n' "${out}" | grep -E '^[0-9]{1,3}(\.[0-9]{1,3}){3}$' || true
}

dns_aaaa() {
  local out
  out="$(dns_query AAAA "$1")" || return 1
  printf '%s\n' "${out}" | grep -E '^[0-9A-Fa-f:]*:[0-9A-Fa-f:]*$' || true
}

# Zustand des Zertifikats, das Caddy lokal fuer den Hostnamen ausliefert:
# none (keins), expired, other (fremder Aussteller oder falscher Name), staging, production
cert_state() {
  local host="$1" pem issuer hostcheck
  pem="$(timeout 10 openssl s_client -connect 127.0.0.1:443 -servername "${host}" </dev/null 2>/dev/null | openssl x509 2>/dev/null || true)"
  if [ -z "${pem}" ]; then
    echo none
    return 0
  fi
  if ! printf '%s\n' "${pem}" | openssl x509 -noout -checkend 0 >/dev/null 2>&1; then
    echo expired
    return 0
  fi
  hostcheck="$(printf '%s\n' "${pem}" | openssl x509 -noout -checkhost "${host}" 2>/dev/null || true)"
  if [[ "${hostcheck}" != *"does match"* ]]; then
    echo other
    return 0
  fi
  issuer="$(printf '%s\n' "${pem}" | openssl x509 -noout -issuer 2>/dev/null || true)"
  case "${issuer}" in
    *STAGING* | *Staging*) echo staging ;;
    *"Let's Encrypt"* | *ZeroSSL*) echo production ;;
    *) echo other ;;
  esac
}

# Aussteller und Ablaufdatum des ausgelieferten Zertifikats, eine Zeile
cert_summary() {
  local host="$1" pem issuer enddate
  pem="$(timeout 10 openssl s_client -connect 127.0.0.1:443 -servername "${host}" </dev/null 2>/dev/null | openssl x509 2>/dev/null || true)"
  if [ -z "${pem}" ]; then
    echo "kein Zertifikat"
    return 0
  fi
  issuer="$(printf '%s\n' "${pem}" | openssl x509 -noout -issuer 2>/dev/null | sed 's/^issuer= *//' || true)"
  enddate="$(printf '%s\n' "${pem}" | openssl x509 -noout -enddate 2>/dev/null | sed 's/^notAfter=//' || true)"
  echo "Aussteller: ${issuer}; gueltig bis: ${enddate}"
}

# ---------------------------------------------------------------------------------------------------------------
# Schutzvorrichtung 2: DNS-Vorpruefung je Hostname
# ---------------------------------------------------------------------------------------------------------------
detect_public_ip() {
  PUBLIC_IP="$(public_ipv4)" || die "Die oeffentliche IPv4 des Servers ist nicht ermittelbar (api.ipify.org und ifconfig.me nicht erreichbar). Nichts veraendert."
  log "Oeffentliche IPv4 dieses Servers: ${PUBLIC_IP}"
}

# Fuellt VALID_HOSTS (in der Reihenfolge von --hosts) und SKIPPED ("host: Grund"). Bricht ab, wenn keiner gueltig ist.
select_hosts() {
  local host a aaaa local6 line reason
  VALID_HOSTS=()
  SKIPPED=()
  for host in "${HOSTS[@]}"; do
    reason=""
    if ! a="$(dns_a "${host}")"; then
      reason="DNS-Abfrage (A) fehlgeschlagen"
    elif [ -z "${a}" ]; then
      reason="kein A-Eintrag (der Name loest nicht auf)"
    elif [ "$(printf '%s\n' "${a}" | sort -u)" != "${PUBLIC_IP}" ]; then
      reason="A-Eintrag (${a//$'\n'/, }) ist nicht genau die Server-Adresse ${PUBLIC_IP}"
    elif ! aaaa="$(dns_aaaa "${host}")"; then
      reason="DNS-Abfrage (AAAA) fehlgeschlagen"
    elif [ -n "${aaaa}" ]; then
      local6="$(local_ipv6_addresses)"
      while IFS= read -r line; do
        [ -n "${line}" ] || continue
        if ! grep -Fxqi -- "${line}" <<<"${local6}"; then
          reason="AAAA-Eintrag ${line} gehoert nicht zu diesem Server (Let's Encrypt wuerde ueber IPv6 pruefen)"
          break
        fi
      done <<<"${aaaa}"
    fi
    if [ -z "${reason}" ]; then
      VALID_HOSTS+=("${host}")
      log "Hostname ${host}: DNS in Ordnung."
    else
      SKIPPED+=("${host}: ${reason}")
      warn "Hostname ${host} wird NICHT aufgenommen: ${reason}."
    fi
  done
  [ "${#VALID_HOSTS[@]}" -gt 0 ] || die "Kein Hostname hat gueltiges DNS. Nichts veraendert (Pruefen: dig +short A <host>)."
  log "Primaerer Hostname: ${VALID_HOSTS[0]}"
}

# ---------------------------------------------------------------------------------------------------------------
# Schutzvorrichtung 1: Staging zuerst, Produktion nur nach Staging-Beleg
# ---------------------------------------------------------------------------------------------------------------
compute_states() {
  local host
  STATE=()
  for host in "${VALID_HOSTS[@]}"; do
    STATE["${host}"]="$(cert_state "${host}")"
    log "Zertifikat von ${host} (lokal, Port 443): ${STATE[${host}]}"
  done
}

# Setzt TARGET (Zielzustand je Hostname) und prueft die Zulaessigkeit des Modus. Beendet das Skript mit Exit 0, wenn
# nichts zu tun ist, und mit Exit 1 bei Verstoss. Im Dry-Run (DRY_RUN=1) wird nur gemeldet, DRY_ABORT gesetzt.
DRY_ABORT=0
# Gesetzt, wenn Staging-Zertifikate aus dem Speicher entfernt wurden: dann reicht ein Reload nicht (Caddy haelt das
# Staging-Zertifikat im Arbeitsspeicher und wuerde es weiter ausliefern); ein einmaliger Neustart bestellt genau einmal neu.
NEED_CADDY_RESTART=0
gate_mode() {
  local host state need=0 problems=() now failed_at age
  TARGET=()
  for host in "${VALID_HOSTS[@]}"; do
    state="${STATE[${host}]}"
    if [ "${MODE}" = "staging" ]; then
      # Ein vorhandenes Produktionszertifikat bleibt unangetastet (Staging wuerde es ersetzen)
      if [ "${state}" = "production" ]; then
        TARGET["${host}"]="production"
      else
        TARGET["${host}"]="staging"
        need=$((need + 1))
      fi
    else
      case "${state}" in
        production)
          TARGET["${host}"]="production"
          ;;
        staging)
          TARGET["${host}"]="production"
          need=$((need + 1))
          ;;
        *)
          TARGET["${host}"]="production"
          problems+=("${host}: kein gueltiges Staging-Zertifikat (Zustand: ${state})")
          ;;
      esac
    fi
  done

  if [ "${#problems[@]}" -gt 0 ]; then
    echo "FEHLER: Produktion abgelehnt. Fuer alle aufgenommenen Hostnamen muss zuerst ein Staging-Zertifikat erfolgreich" >&2
    echo "        ausgestellt sein (Schutz vor den Limits von Let's Encrypt). Betroffen:" >&2
    for host in "${problems[@]}"; do echo "          - ${host}" >&2; done
    echo "        Vorgehen: zuerst --mode staging ausfuehren und abwarten, bis es erfolgreich endet." >&2
    if [ "${DRY_RUN}" -eq 1 ]; then DRY_ABORT=1; return 0; fi
    exit 1
  fi

  if [ "${need}" -eq 0 ]; then
    if [ "${MODE}" = "staging" ]; then
      log "Alle aufgenommenen Hostnamen haben bereits ein Produktionszertifikat. Staging wuerde es ersetzen: nichts zu tun."
    else
      log "Alle aufgenommenen Hostnamen haben bereits ein Produktionszertifikat: nichts zu tun."
    fi
    exit 0
  fi

  # Abkuehlzeit nach einem fehlgeschlagenen Produktionsversuch
  if [ "${MODE}" = "production" ] && [ -f "${FAILED_FILE}" ]; then
    failed_at="$(cat "${FAILED_FILE}" 2>/dev/null || true)"
    if [[ "${failed_at}" =~ ^[0-9]+$ ]]; then
      now="$(date +%s)"
      age=$((now - failed_at))
      if [ "${age}" -lt "${COOLDOWN_SECONDS}" ]; then
        echo "FEHLER: Der letzte Produktionsversuch ist vor $((age / 60)) Minuten fehlgeschlagen. Neuer Versuch erst nach" >&2
        echo "        $((COOLDOWN_SECONDS / 60)) Minuten (noch $(((COOLDOWN_SECONDS - age) / 60 + 1)) Minuten), um das Limit fehlgeschlagener Validierungen" >&2
        echo "        (5 je Hostname und Stunde) nicht zu erreichen. Ursache klaeren: journalctl -u caddy -n 100 --no-pager" >&2
        if [ "${DRY_RUN}" -eq 1 ]; then DRY_ABORT=1; return 0; fi
        exit 1
      fi
    fi
  fi
}

# ---------------------------------------------------------------------------------------------------------------
# Caddyfile erzeugen (Schutzvorrichtung 6)
# ---------------------------------------------------------------------------------------------------------------
host_uses_staging() {
  [ "${MODE}" = "staging" ] && [ "${STATE[$1]:-none}" != "production" ]
}

# Schreibt die Caddyfile auf stdout. Eingaben: MODE, VALID_HOSTS (erster = primaer), STATE.
# Staging: sind ALLE Hostnamen betroffen, steht acme_ca in den globalen Optionen; hat ein Name schon ein
# Produktionszertifikat (Domainwechsel), bekommen nur die uebrigen Namen ein "tls { ca ... }" im Site-Block, damit das
# gueltige Zertifikat nicht durch ein Staging-Zertifikat ersetzt wird.
# Bewusst NICHT enthalten: email (keine freigegebene Adresse), auto_https off, HSTS.
# HSTS (header Strict-Transport-Security "max-age=31536000") erst ergaenzen, wenn die Produktion stabil laeuft
# (Browser merken sich die Vorgabe lange; ein Fehler waere dann nicht mehr per Klick umgehbar), zuerst mit kleinem
# max-age (z. B. 300), spaeter hoeher.
# Die Antworten sind temporaere Weiterleitungen (302), keine permanenten (301), solange alles neu ist.
# Zugriffsprotokoll: Standardverhalten von Caddy (journald, ueber die Unit), keine log-Direktive noetig.
render_caddyfile() {
  local primary="${VALID_HOSTS[0]}" host staging_hosts=0 global_staging=0
  for host in "${VALID_HOSTS[@]}"; do
    if host_uses_staging "${host}"; then
      staging_hosts=$((staging_hosts + 1))
    fi
  done
  if [ "${MODE}" = "staging" ] && [ "${staging_hosts}" -eq "${#VALID_HOSTS[@]}" ]; then
    global_staging=1
  fi

  printf '# Von server-https.sh erzeugt (Modus: %s). Nicht von Hand bearbeiten: der naechste Lauf ueberschreibt die Datei.\n' "${MODE}"
  printf '# Primaerer Hostname: %s (Anwendung auf %s:%s); alle anderen leiten dorthin um.\n\n' "${primary}" "${APP_BACKEND_HOST}" "${APP_BACKEND_PORT}"
  if [ "${global_staging}" -eq 1 ]; then
    printf '{\n'
    printf '\t# Staging: Test-Zertifikate, von Browsern NICHT akzeptiert\n'
    printf '\tacme_ca %s\n' "${ACME_STAGING_URL}"
    printf '}\n\n'
  fi
  for host in "${VALID_HOSTS[@]}"; do
    printf '%s {\n' "${host}"
    if [ "${global_staging}" -eq 0 ] && host_uses_staging "${host}"; then
      printf '\ttls {\n'
      printf '\t\tca %s\n' "${ACME_STAGING_URL}"
      printf '\t}\n'
    fi
    if [ "${host}" = "${primary}" ]; then
      printf '\tencode zstd gzip\n'
      printf '\treverse_proxy %s:%s\n' "${APP_BACKEND_HOST}" "${APP_BACKEND_PORT}"
    else
      printf '\tredir https://%s{uri} 302\n' "${primary}"
    fi
    printf '}\n\n'
  done
}

allowed_origins_value() {
  local host out=""
  for host in "${VALID_HOSTS[@]}"; do
    out+="${out:+,}https://${host}"
  done
  printf '%s' "${out}"
}

# ---------------------------------------------------------------------------------------------------------------
# Caddy installieren (Schutzvorrichtung 4: nie /var/lib/caddy anfassen)
# ---------------------------------------------------------------------------------------------------------------
policy_rc_block() {
  # Das Paket startet Caddy bei der Installation mit der Willkommensseite auf Port 80: das verhindert policy-rc.d
  # (die Anwendung belegt Port 80 noch, Caddy soll erst mit unserer Caddyfile starten).
  if [ ! -e /usr/sbin/policy-rc.d ]; then
    printf '#!/bin/sh\nexit 101\n' >/usr/sbin/policy-rc.d
    chmod 0755 /usr/sbin/policy-rc.d
    POLICY_RC_CREATED=1
  fi
}

policy_rc_unblock() {
  if [ "${POLICY_RC_CREATED}" -eq 1 ]; then
    rm -f -- /usr/sbin/policy-rc.d
    POLICY_RC_CREATED=0
  fi
}

install_caddy_official() {
  apt_get install --no-install-recommends ca-certificates curl gnupg || return 1
  curl -fsSL --max-time 60 https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --batch --yes --dearmor -o "${CADDY_KEYRING}" || return 1
  curl -fsSL --max-time 60 https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o "${CADDY_LIST}" || return 1
  chmod 0644 "${CADDY_KEYRING}" "${CADDY_LIST}" || return 1
  apt_get update || return 1
  APT_UPDATED=1
  apt_get install --no-install-recommends caddy || return 1
  command -v caddy >/dev/null 2>&1
}

install_caddy() {
  if command -v caddy >/dev/null 2>&1; then
    log "Caddy ist bereits installiert: $(caddy version 2>/dev/null | head -n 1)"
    return 0
  fi
  log "Installiere Caddy ..."
  policy_rc_block
  if install_caddy_official; then
    CADDY_SOURCE="offizielles Caddy-Repository (cloudsmith)"
  else
    warn "Installation aus dem offiziellen Caddy-Repository fehlgeschlagen; Rueckfall auf das Paket aus dem Ubuntu-Archiv."
    rm -f -- "${CADDY_LIST}" "${CADDY_KEYRING}"
    APT_UPDATED=0
    apt_update_once
    apt_get install --no-install-recommends caddy
    CADDY_SOURCE="Ubuntu-Archiv (Abweichung: evtl. aeltere Version)"
  fi
  policy_rc_unblock
  command -v caddy >/dev/null 2>&1 || die "Caddy ist nach der Installation nicht verfuegbar."
  id caddy >/dev/null 2>&1 || die "Der Benutzer 'caddy' fehlt nach der Installation."
  log "Caddy installiert: $(caddy version 2>/dev/null | head -n 1) (Quelle: ${CADDY_SOURCE})"
}

# Prueft eine Caddyfile (Dateipfad, fuer den Benutzer caddy lesbar) mit dem Adapter caddyfile. Als Benutzer caddy, damit
# keine root-Dateien in /var/lib/caddy entstehen.
validate_caddyfile() {
  local file="$1"
  runuser -u caddy -- env HOME=/var/lib/caddy caddy validate --config "${file}" --adapter caddyfile
}

# ---------------------------------------------------------------------------------------------------------------
# Port-Pruefung: 443 darf nur Caddy gehoeren, 80 nur Caddy oder der Anwendung (java), die gleich umzieht
# ---------------------------------------------------------------------------------------------------------------
check_ports() {
  local port allowed lines names name
  for port in 80 443; do
    allowed="caddy"
    [ "${port}" -ne 80 ] || allowed="caddy java"
    lines="$(ss -Hltnp "( sport = :${port} )" 2>/dev/null || true)"
    names="$(printf '%s\n' "${lines}" | grep -oE '\(\("[^"]+"' | sed 's/((\"//; s/\"//g' | sort -u || true)"
    for name in ${names}; do
      if [[ " ${allowed} " != *" ${name} "* ]]; then
        die "Port ${port} ist von '${name}' belegt; Caddy braucht 80 und 443. Nichts veraendert."
      fi
    done
  done
}

# ---------------------------------------------------------------------------------------------------------------
# Anwendung umstellen (127.0.0.1:8080, Cookie Secure, https-Origins)
# ---------------------------------------------------------------------------------------------------------------
app_healthy() {
  local port="$1" body
  body="$(curl -fsS --max-time 3 "http://127.0.0.1:${port}/api/health" 2>/dev/null)" || return 1
  grep -Eq '"status" *: *"ok"' <<<"${body}"
}

wait_app_healthy() {
  local port="$1" seconds="$2" deadline
  deadline=$((SECONDS + seconds))
  while [ "${SECONDS}" -lt "${deadline}" ]; do
    if app_healthy "${port}"; then
      return 0
    fi
    sleep 2
  done
  return 1
}

# Schutzvorrichtung 3: vor Start/Reload von Caddy muss die Anwendung auf 127.0.0.1:8080 gesund antworten
require_app_healthy() {
  app_healthy "${APP_BACKEND_PORT}" \
    || die "Die Anwendung antwortet auf ${APP_BACKEND_HOST}:${APP_BACKEND_PORT} nicht gesund (curl -fsS http://127.0.0.1:${APP_BACKEND_PORT}/api/health). Caddy wird nicht gestartet/neu geladen."
}

env_value() {
  grep -E "^$1=" "${ENV_FILE}" 2>/dev/null | tail -n 1 | cut -d= -f2- || true
}

# Erzeugt die neue Umgebungsdatei (nur die vier Schluessel werden gesetzt) unter dem Namen $1; Rechte 0640 root:checkit.
# Gibt keine Zeile der Datei aus.
build_new_env() {
  local out="$1"
  ( umask 077
    : >"${out}"
    NEW_CHECKIT_HTTP_HOST="${APP_BACKEND_HOST}" \
    NEW_CHECKIT_HTTP_PORT="${APP_BACKEND_PORT}" \
    NEW_CHECKIT_COOKIE_SECURE="true" \
    NEW_CHECKIT_ALLOWED_ORIGINS="$(allowed_origins_value)" \
    awk '
      BEGIN {
        n = split("CHECKIT_HTTP_HOST CHECKIT_HTTP_PORT CHECKIT_COOKIE_SECURE CHECKIT_ALLOWED_ORIGINS", keys, " ")
        for (i = 1; i <= n; i++) want[keys[i]] = ENVIRON["NEW_" keys[i]]
      }
      {
        if (match($0, /^[A-Za-z_][A-Za-z0-9_]*=/)) {
          k = substr($0, 1, RLENGTH - 1)
          if (k in want) {
            if (!(k in done)) { print k "=" want[k]; done[k] = 1 }
            next
          }
        }
        print
      }
      END {
        for (i = 1; i <= n; i++) if (!(keys[i] in done)) print keys[i] "=" want[keys[i]]
      }
    ' "${ENV_FILE}" >"${out}"
  )
  chown root:"${APP_USER}" "${out}"
  chmod 0640 "${out}"
}

# Stellt Umgebungsdatei und Unit auf den Zustand vor dem Umstellen zurueck und startet die Anwendung neu
rollback_app() {
  warn "Stelle die vorige Konfiguration der Anwendung wieder her (Umgebungsdatei und Unit) ..."
  local old_port
  if [ -f "${ENV_BACKUP}" ]; then
    ( umask 077; install -m 0640 -o root -g "${APP_USER}" "${ENV_BACKUP}" "${ENV_FILE}" )
  fi
  if [ -f "${UNIT_BACKUP}" ]; then
    install -m 0644 -o root -g root "${UNIT_BACKUP}" "${UNIT_TARGET}"
  fi
  systemctl daemon-reload
  systemctl restart "${APP_USER}" || true
  old_port="$(env_value CHECKIT_HTTP_PORT)"
  [[ "${old_port}" =~ ^[0-9]+$ ]] || old_port=80
  if wait_app_healthy "${old_port}" 60; then
    warn "Rollback erfolgreich: die Anwendung laeuft wieder auf Port ${old_port}."
  else
    warn "Auch nach dem Rollback antwortet die Anwendung nicht (Port ${old_port}). Pruefen: systemctl status checkit; journalctl -u checkit -n 100 --no-pager"
  fi
}

# Erst Umgebungsdatei, dann Unit, dann daemon-reload, DANN restart (die neue Unit ohne Capability passt nur zu Port 8080)
switch_app() {
  # Hinweis: Die Funktion laeuft im Kontext "switch_app || ..." (set -e ist dort wirkungslos); jeder Schritt vor der
  # eigentlichen Umstellung prueft sein Ergebnis deshalb ausdruecklich.
  local new_env env_changed=0 unit_changed=0
  new_env="$(mktemp "${ENV_DIR}/.checkit.env.XXXXXX")" || return 1
  TMP_FILES+=("${new_env}")
  build_new_env "${new_env}" || return 1
  if ! cmp -s "${new_env}" "${ENV_FILE}"; then
    env_changed=1
  fi
  if ! cmp -s "${UNIT_SOURCE}" "${UNIT_TARGET}" 2>/dev/null; then
    unit_changed=1
  fi

  if [ "${env_changed}" -eq 0 ] && [ "${unit_changed}" -eq 0 ]; then
    log "Die Anwendung ist bereits umgestellt (Umgebungsdatei und Unit unveraendert), kein Neustart."
    return 0
  fi

  log "Sichere ${ENV_FILE} nach ${ENV_BACKUP} (0640 root:${APP_USER})."
  ( umask 077; cp -p -- "${ENV_FILE}" "${ENV_BACKUP}" ) || return 1
  chown root:"${APP_USER}" "${ENV_BACKUP}" || return 1
  chmod 0640 "${ENV_BACKUP}" || return 1
  if [ -f "${UNIT_TARGET}" ]; then
    cp -p -- "${UNIT_TARGET}" "${UNIT_BACKUP}" || return 1
  else
    rm -f -- "${UNIT_BACKUP}"
  fi

  log "Stelle die Anwendung um: ${APP_BACKEND_HOST}:${APP_BACKEND_PORT}, CHECKIT_COOKIE_SECURE=true, Origins $(allowed_origins_value)."
  mv -f -- "${new_env}" "${ENV_FILE}" || { rollback_app; return 1; }
  install -m 0644 -o root -g root "${UNIT_SOURCE}" "${UNIT_TARGET}" || { rollback_app; return 1; }
  systemctl daemon-reload || { rollback_app; return 1; }
  systemctl restart "${APP_USER}" || { rollback_app; return 1; }
  log "Warte bis zu ${APP_HEALTH_WAIT_SECONDS} s auf ${APP_BACKEND_HOST}:${APP_BACKEND_PORT}/api/health ..."
  if ! wait_app_healthy "${APP_BACKEND_PORT}" "${APP_HEALTH_WAIT_SECONDS}"; then
    echo "--- Journal checkit (letzte 30 Zeilen, Geheimnisse maskiert) ---" >&2
    journalctl -u "${APP_USER}" -n 30 --no-pager -o cat 2>&1 | mask_secrets >&2 || true
    echo "--- Ende Journal ---" >&2
    rollback_app
    return 1
  fi
  log "Die Anwendung laeuft gesund auf ${APP_BACKEND_HOST}:${APP_BACKEND_PORT}."
}

mask_secrets() {
  sed -E 's/(password|passwort|secret|token)([=: ]+)[^ ,;]+/\1\2***/Ig'
}

# ---------------------------------------------------------------------------------------------------------------
# Caddy anwenden (Schutzvorrichtung 4) und auf Zertifikate warten (Schutzvorrichtung 5)
# ---------------------------------------------------------------------------------------------------------------
apply_caddy() {
  local candidate="$1" changed=1
  install -d -m 0755 -o root -g root "$(dirname "${CADDYFILE}")"
  if [ -f "${CADDYFILE}" ]; then
    if cmp -s "${candidate}" "${CADDYFILE}"; then
      changed=0
    fi
  fi
  if [ "${changed}" -eq 1 ]; then
    if [ -f "${CADDYFILE}" ]; then
      cp -p -- "${CADDYFILE}" "${CADDYFILE}.bak"
      log "Alte Caddyfile gesichert: ${CADDYFILE}.bak"
    fi
    install -m 0644 -o root -g root "${candidate}" "${CADDYFILE}"
    validate_caddyfile "${CADDYFILE}" \
      || { [ ! -f "${CADDYFILE}.bak" ] || cp -p -- "${CADDYFILE}.bak" "${CADDYFILE}"; die "caddy validate meldet einen Fehler in ${CADDYFILE}; alte Datei wiederhergestellt."; }
  else
    log "Die Caddyfile ist unveraendert."
  fi

  if systemctl is-active --quiet caddy; then
    CADDY_WAS_ACTIVE=1
    if [ "${NEED_CADDY_RESTART}" -eq 1 ]; then
      log "Staging-Zertifikate wurden entfernt: einmaliger Neustart von Caddy (bestellt genau einmal neu; Datenverzeichnis bleibt erhalten) ..."
      if ! systemctl restart caddy; then
        journalctl -u caddy -n 40 --no-pager -o cat 2>&1 | mask_secrets >&2 || true
        die "systemctl restart caddy ist fehlgeschlagen."
      fi
    elif [ "${changed}" -eq 1 ]; then
      log "Lade die Konfiguration neu (systemctl reload caddy, kein Neustart) ..."
      if ! systemctl reload caddy; then
        [ ! -f "${CADDYFILE}.bak" ] || cp -p -- "${CADDYFILE}.bak" "${CADDYFILE}"
        journalctl -u caddy -n 40 --no-pager -o cat 2>&1 | mask_secrets >&2 || true
        die "systemctl reload caddy ist fehlgeschlagen; die laufende Konfiguration blieb erhalten, die alte Caddyfile ist wiederhergestellt."
      fi
    else
      log "Kein Reload noetig (Caddyfile unveraendert, Caddy laeuft)."
    fi
  else
    log "Aktiviere und starte Caddy (systemctl enable --now caddy) ..."
    if ! systemctl enable --now caddy; then
      journalctl -u caddy -n 40 --no-pager -o cat 2>&1 | mask_secrets >&2 || true
      die "Caddy startet nicht. Die Anwendung laeuft weiter auf ${APP_BACKEND_HOST}:${APP_BACKEND_PORT} (von aussen nicht erreichbar)."
    fi
  fi
}

# Staging -> Produktion: Caddy (CertMagic) laedt Zertifikate eines Namens aus dem Speicher ueber ALLE Aussteller hinweg
# und bevorzugt das mit dem spaetesten Ablauf. Ein noch gueltiges Staging-Zertifikat wuerde deshalb weiterverwendet und
# nie durch ein Produktionszertifikat ersetzt. Vor der Produktionsbestellung werden daher NUR die Staging-Zertifikate der
# betroffenen Hostnamen entfernt (sie sind wertlos und nicht auf Let's Encrypt anrechenbar). Produktionszertifikate,
# das ACME-Konto und alles andere in /var/lib/caddy bleiben unberuehrt.
purge_staging_certs() {
  local host dir
  [ "${MODE}" = "production" ] || return 0
  for host in "${VALID_HOSTS[@]}"; do
    [ "${STATE[${host}]:-none}" = "staging" ] || continue
    while IFS= read -r dir; do
      [ -n "${dir}" ] || continue
      log "Entferne das Staging-Zertifikat von ${host} aus dem Caddy-Speicher: ${dir}"
      rm -rf -- "${dir}"
      NEED_CADDY_RESTART=1
    done < <(find /var/lib/caddy -maxdepth 8 -type d -path '*/certificates/acme-staging-*' -name "${host}" 2>/dev/null || true)
  done
}
# Zustand, den der Hostname erreichen muss, damit das Zertifikat als ausgestellt gilt
cert_ready() {
  [ "${STATE[$1]:-none}" = "${TARGET[$1]}" ]
}

wait_for_certs() {
  local deadline host pending
  log "Warte bis zu ${CERT_WAIT_SECONDS} s auf die Zertifikate (Abfrage alle ${CERT_POLL_SECONDS} s) ..."
  deadline=$((SECONDS + CERT_WAIT_SECONDS))
  while :; do
    pending=()
    for host in "${VALID_HOSTS[@]}"; do
      STATE["${host}"]="$(cert_state "${host}")"
      if ! cert_ready "${host}"; then
        pending+=("${host}")
      fi
    done
    if [ "${#pending[@]}" -eq 0 ]; then
      return 0
    fi
    if [ "${SECONDS}" -ge "${deadline}" ]; then
      break
    fi
    sleep "${CERT_POLL_SECONDS}"
  done

  echo "FEHLER: Nach ${CERT_WAIT_SECONDS} s liegt noch nicht fuer alle Hostnamen ein Zertifikat vor:" >&2
  for host in "${pending[@]}"; do
    echo "          - ${host}: ${STATE[${host}]} (erwartet: ${TARGET[${host}]})" >&2
  done
  echo "--- Journal caddy (letzte 40 Zeilen, Geheimnisse maskiert) ---" >&2
  journalctl -u caddy -n 40 --no-pager -o cat 2>&1 | mask_secrets >&2 || true
  echo "--- Ende Journal ---" >&2
  echo "Caddy wird NICHT neu gestartet. Caddy versucht die Bestellung selbst mit zunehmenden Pausen weiter." >&2
  echo "Ursache klaeren (journalctl -u caddy -f, dig +short A <host>, Port 80/443 von aussen erreichbar?);" >&2
  echo "soll Caddy waehrenddessen nichts mehr versuchen: systemctl stop caddy (Daten in /var/lib/caddy bleiben)." >&2
  if [ "${MODE}" = "production" ]; then
    mkdir -p "${STATE_DIR}"
    date +%s >"${FAILED_FILE}"
    echo "Ein neuer Produktionsversuch ist fruehestens in $((COOLDOWN_SECONDS / 60)) Minuten zugelassen." >&2
  fi
  return 1
}

# ---------------------------------------------------------------------------------------------------------------
# Abschlusspruefungen und Zusammenfassung
# ---------------------------------------------------------------------------------------------------------------
final_checks() {
  local host primary="${VALID_HOSTS[0]}" out code location insecure=() rc=0 state health
  if [ "${MODE}" = "staging" ]; then
    insecure=(-k)
  fi
  for host in "${VALID_HOSTS[@]}"; do
    state="${STATE[${host}]:-none}"
    if [ "${MODE}" = "production" ] && [ "${state}" != "production" ]; then
      echo "FEHLER: ${host}: Das Zertifikat stammt nicht aus der Produktion (Zustand: ${state})." >&2
      rc=1
    fi
    out="$(curl -sS -o /dev/null --max-time 10 --resolve "${host}:80:127.0.0.1" -w '%{http_code} %{redirect_url}' "http://${host}/" 2>&1 || true)"
    code="${out%% *}"
    location="${out#* }"
    if [[ "${code}" =~ ^30[1278]$ ]] && [[ "${location}" == https://* ]]; then
      log "http://${host}/ leitet um: ${code} -> ${location}"
    else
      echo "FEHLER: http://${host}/ leitet nicht auf https:// um (Antwort: ${out})." >&2
      rc=1
    fi
    if [ "${host}" = "${primary}" ]; then
      health="$(curl -fsS "${insecure[@]+"${insecure[@]}"}" --max-time 10 --resolve "${host}:443:127.0.0.1" "https://${host}/api/health" 2>/dev/null || true)"
      if grep -Eq '"status" *: *"ok"' <<<"${health}"; then
        log "https://${host}/api/health ist gesund (ueber Caddy)."
      else
        echo "FEHLER: https://${host}/api/health antwortet nicht gesund (Caddy -> Anwendung)." >&2
        rc=1
      fi
    else
      out="$(curl -sS -k -o /dev/null --max-time 10 --resolve "${host}:443:127.0.0.1" -w '%{http_code} %{redirect_url}' "https://${host}/" 2>&1 || true)"
      if [[ "${out}" == "302 https://${primary}/"* ]]; then
        log "https://${host}/ leitet um: ${out}"
      else
        echo "FEHLER: https://${host}/ leitet nicht auf https://${primary}/ um (Antwort: ${out})." >&2
        rc=1
      fi
    fi
  done
  return "${rc}"
}

print_summary() {
  local host entry
  echo
  echo "Zusammenfassung (Modus: ${MODE})"
  echo "  Caddy:                 $(caddy version 2>/dev/null | head -n 1) (Quelle: ${CADDY_SOURCE})"
  echo "  Primaerer Hostname:    ${VALID_HOSTS[0]}"
  echo "  Aufgenommen:"
  for host in "${VALID_HOSTS[@]}"; do
    echo "    - ${host} ($( [ "${host}" = "${VALID_HOSTS[0]}" ] && echo "Anwendung" || echo "Weiterleitung auf ${VALID_HOSTS[0]}" )): $(cert_summary "${host}")"
  done
  if [ "${#SKIPPED[@]}" -gt 0 ]; then
    echo "  Uebersprungen (DNS):"
    for entry in "${SKIPPED[@]}"; do echo "    - ${entry}"; done
  fi
  if [ "${MODE}" = "staging" ]; then
    echo
    echo "Staging-Zertifikate werden von Browsern NICHT akzeptiert; fuer Tests curl -k (z. B. curl -kI https://${VALID_HOSTS[0]}/); danach --mode production."
    echo "Naechster Schritt: scripts\\deploy\\server-https.ps1 -Mode production"
  else
    echo
    echo "HTTPS ist eingerichtet. Zertifikate erneuert Caddy automatisch. Das Startpasswort des Administrators jetzt aendern."
    echo "Spaeter pruefen (stabiler Betrieb): HSTS-Header in der Caddyfile ergaenzen (siehe Kommentar in render_caddyfile)."
  fi
}

# ---------------------------------------------------------------------------------------------------------------
# Dry-Run
# ---------------------------------------------------------------------------------------------------------------
dry_run_report() {
  local candidate="$1" host tmp
  echo
  echo "DRY-RUN: Es wurde nichts veraendert und kein ACME-Server kontaktiert. Geplant waere:"
  if command -v caddy >/dev/null 2>&1; then
    echo "  1. Caddy ist installiert: $(caddy version 2>/dev/null | head -n 1)"
  else
    echo "  1. Caddy installieren (offizielles Repository cloudsmith, Rueckfall: Ubuntu-Archiv)"
  fi
  echo "  2. Anwendung umstellen (Sicherung ${ENV_BACKUP}, nur diese Schluessel in ${ENV_FILE}):"
  echo "       CHECKIT_HTTP_HOST:      '$(env_value CHECKIT_HTTP_HOST)' -> '${APP_BACKEND_HOST}'"
  echo "       CHECKIT_HTTP_PORT:      '$(env_value CHECKIT_HTTP_PORT)' -> '${APP_BACKEND_PORT}'"
  echo "       CHECKIT_COOKIE_SECURE:  '$(env_value CHECKIT_COOKIE_SECURE)' -> 'true'"
  echo "       CHECKIT_ALLOWED_ORIGINS:'$(env_value CHECKIT_ALLOWED_ORIGINS)' -> '$(allowed_origins_value)'"
  if cmp -s "${UNIT_SOURCE}" "${UNIT_TARGET}" 2>/dev/null; then
    echo "     Unit ${UNIT_TARGET}: unveraendert"
  else
    echo "     Unit ${UNIT_TARGET}: wird ersetzt (ohne Capability), danach daemon-reload und restart checkit"
  fi
  echo "  3. Caddyfile ${CADDYFILE} (Sicherung .bak), validieren, enable --now bzw. reload, bis ${CERT_WAIT_SECONDS} s auf Zertifikate warten:"
  echo "-----8<----- Caddyfile -----8<-----"
  cat "${candidate}"
  echo "-----8<----------------------8<-----"
  if command -v caddy >/dev/null 2>&1 && id caddy >/dev/null 2>&1; then
    tmp="$(mktemp /tmp/Caddyfile.dryrun.XXXXXX)"
    TMP_FILES+=("${tmp}")
    cp -- "${candidate}" "${tmp}"
    chmod 0644 "${tmp}"
    if validate_caddyfile "${tmp}" >/dev/null 2>&1; then
      echo "  caddy validate: Konfiguration gueltig."
    else
      echo "  caddy validate: FEHLER in der erzeugten Konfiguration (Ausfuehrung ohne --dry-run bricht ab)."
      DRY_ABORT=1
    fi
  else
    echo "  caddy validate: erst nach der Installation von Caddy moeglich."
  fi
  if [ "${MODE}" = "production" ]; then
    echo "  4. Danach: Aussteller je Hostname pruefen (nicht Staging) und http:// -> https:// Umleitung pruefen."
  fi
  for host in "${SKIPPED[@]+"${SKIPPED[@]}"}"; do
    echo "  Uebersprungen (DNS): ${host}"
  done
  echo
  if [ "${DRY_ABORT}" -eq 1 ]; then
    echo "DRY-RUN beendet: der echte Lauf wuerde ABBRECHEN (siehe Meldungen oben)."
    return 1
  fi
  echo "DRY-RUN beendet: der echte Lauf wuerde laufen."
}

# ---------------------------------------------------------------------------------------------------------------
main() {
  local candidate
  parse_args "$@"
  require_prerequisites
  ensure_tools
  detect_public_ip
  select_hosts
  check_ports
  compute_states
  gate_mode

  candidate="$(mktemp /tmp/Caddyfile.candidate.XXXXXX)"
  TMP_FILES+=("${candidate}")
  render_caddyfile >"${candidate}"
  chmod 0644 "${candidate}"

  if [ "${DRY_RUN}" -eq 1 ]; then
    if dry_run_report "${candidate}"; then
      exit 0
    fi
    exit 1
  fi

  install_caddy
  # Die Kandidaten-Datei fuer die Pruefung neben die Caddyfile legen (Benutzer caddy muss sie lesen koennen)
  local checked
  checked="$(mktemp "$(dirname "${CADDYFILE}")/.Caddyfile.candidate.XXXXXX")"
  TMP_FILES+=("${checked}")
  cp -- "${candidate}" "${checked}"
  chmod 0644 "${checked}"
  validate_caddyfile "${checked}" || die "Die erzeugte Caddyfile ist ungueltig (caddy validate). Nichts veraendert (ausser der Installation von Caddy)."

  switch_app || die "Umstellen der Anwendung fehlgeschlagen; die vorige Konfiguration wurde wiederhergestellt. Caddy wurde nicht gestartet."
  require_app_healthy
  purge_staging_certs
  apply_caddy "${checked}"
  if ! wait_for_certs; then
    exit 1
  fi
  rm -f -- "${FAILED_FILE}"
  local rc=0
  final_checks || rc=1
  print_summary
  [ "${rc}" -eq 0 ] || die "Abschlusspruefungen fehlgeschlagen (siehe oben)."
}

if [ "${BASH_SOURCE[0]}" = "${0}" ]; then
  main "$@"
fi
