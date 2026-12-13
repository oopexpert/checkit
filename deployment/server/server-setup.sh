#!/usr/bin/env bash
# Einmalige (und beliebig oft wiederholbare) Server-Einrichtung fuer CheckIt auf Ubuntu.
#
# Aufruf auf dem Server als root (z. B. "sudo bash server-setup.sh"); vom Arbeitsplatz aus normalerweise ueber
# scripts\deploy\server-setup.ps1, das dieses Skript und checkit.service nach /tmp hochlaedt und ausfuehrt.
#
# Was es tut (idempotent, bestehende Dinge bleiben unveraendert):
#   - installiert openjdk-21-jre-headless und postgresql per apt
#   - stellt sicher, dass PostgreSQL laeuft und beim Boot startet
#   - legt Datenbankrolle und Datenbank "checkit" an, NUR wenn sie fehlen
#   - legt /opt/checkit/releases an (Eigentuemer checkit)
#   - legt /etc/checkit/checkit.env an, NUR wenn sie fehlt (Zufallsgeheimnisse, Modus 0640 root:checkit)
#     und /etc/checkit/initial-admin-password (Modus 0600 root) mit dem Startpasswort des Administrators
#   - installiert und aktiviert (nicht: startet) die systemd-Unit checkit.service (bei bestehender Umgebungsdatei mit
#     Port unter 1024 bleibt die alte Unit, bis server-https.sh umgestellt hat)
#   - neue Umgebungsdatei: Betrieb hinter Caddy (CHECKIT_HTTP_HOST=127.0.0.1, CHECKIT_HTTP_PORT=8080); ohne Caddy
#     (server-https.sh) ist die Anwendung von aussen nicht erreichbar
#
# Geheimnisse: Dieses Skript gibt nie ein Geheimnis aus (kein "set -x", keine Passwoerter in Argumenten oder
# Logzeilen). Datenbankpasswort nur ueber stdin (Heredoc) an psql, Verbindungstest nur ueber die Umgebung des
# psql-Prozesses.
set -euo pipefail
set -o errtrace

trap 'echo "FEHLER: Abbruch in Zeile ${LINENO} von server-setup.sh (Befehl: ${BASH_COMMAND%% *})." >&2' ERR

export DEBIAN_FRONTEND=noninteractive
# Verhindert, dass needrestart nach apt eine interaktive Abfrage stellt
export NEEDRESTART_MODE=a

readonly APP_USER="checkit"
readonly APP_DB="checkit"
readonly APP_DIR="/opt/checkit"
readonly RELEASES_DIR="/opt/checkit/releases"
readonly ENV_DIR="/etc/checkit"
readonly ENV_FILE="/etc/checkit/checkit.env"
readonly ADMIN_PW_FILE="/etc/checkit/initial-admin-password"
readonly UNIT_TARGET="/etc/systemd/system/checkit.service"
readonly SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly UNIT_SOURCE="${SCRIPT_DIR}/checkit.service"

# Vorbelegung fuer neue Umgebungsdatei (anpassbar ueber die Umgebung des Aufrufs)
readonly ALLOWED_ORIGINS_DEFAULT="http://h2738179.stratoserver.net,http://85.214.149.200"

tmp_env=""
cleanup() {
  if [ -n "${tmp_env}" ]; then
    rm -f -- "${tmp_env}"
  fi
}
trap cleanup EXIT

log() {
  echo "[server-setup] $*"
}

die() {
  echo "FEHLER: $*" >&2
  exit 1
}

# Zufallswert aus einem Alphabet (Rejection Sampling ueber tr, daher ohne Verteilungsfehler). Kein Pipe-Abbruch
# durch "head", weil nur die Eingabe begrenzt wird.
gen_secret() {
  local alphabet="$1" length="$2" out=""
  while [ "${#out}" -lt "${length}" ]; do
    out+="$(head -c 512 /dev/urandom | LC_ALL=C tr -dc "${alphabet}")"
  done
  printf '%s' "${out:0:${length}}"
}

# Startpasswort: gut lesbares Alphabet (ohne 0 O 1 l I), 20 Zeichen, mit Gross-, Kleinbuchstaben und Ziffer
gen_admin_password() {
  local alphabet="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789" candidate
  while true; do
    candidate="$(gen_secret "${alphabet}" 20)"
    if [[ "${candidate}" == *[ABCDEFGHJKLMNPQRSTUVWXYZ]* \
       && "${candidate}" == *[abcdefghijkmnopqrstuvwxyz]* \
       && "${candidate}" == *[23456789]* ]]; then
      printf '%s' "${candidate}"
      return 0
    fi
  done
}

# psql als Systembenutzer postgres (Peer-Authentifizierung ueber den Unix-Socket); Arbeitsverzeichnis / ist lesbar
psql_admin() {
  (cd / && runuser -u postgres -- psql -X -q -v ON_ERROR_STOP=1 "$@")
}

# ---------------------------------------------------------------------------------------------------------------
# 0. Voraussetzungen
# ---------------------------------------------------------------------------------------------------------------
[ "$(id -u)" -eq 0 ] || die "Das Skript muss als root laufen (sudo bash server-setup.sh)."

os_id="$( . /etc/os-release && echo "${ID:-unbekannt}" )"
os_version="$( . /etc/os-release && echo "${VERSION_ID:-?}" )"
[ "${os_id}" = "ubuntu" ] || die "Dieses Skript ist fuer Ubuntu gedacht (gefunden: ${os_id})."

id "${APP_USER}" >/dev/null 2>&1 || die "Der Benutzer '${APP_USER}' existiert nicht (er muss vorab angelegt sein)."
[ -f "${UNIT_SOURCE}" ] || die "Datei fehlt: ${UNIT_SOURCE} (checkit.service muss neben dem Skript liegen)."
log "Ubuntu ${os_version}, Benutzer ${APP_USER} vorhanden."

# ---------------------------------------------------------------------------------------------------------------
# 1. Pakete
# ---------------------------------------------------------------------------------------------------------------
log "Installiere openjdk-21-jre-headless und postgresql (apt) ..."
APT_OPTS=(-o DPkg::Lock::Timeout=300 -o Dpkg::Options::=--force-confold -y -qq)
apt-get "${APT_OPTS[@]}" update
apt-get "${APT_OPTS[@]}" install --no-install-recommends openjdk-21-jre-headless postgresql

# ---------------------------------------------------------------------------------------------------------------
# 2. PostgreSQL laeuft und startet beim Boot
# ---------------------------------------------------------------------------------------------------------------
log "Stelle sicher, dass PostgreSQL laeuft und beim Boot startet ..."
systemctl enable --now postgresql
pg_ready=0
for _ in $(seq 1 30); do
  if pg_isready -q; then
    pg_ready=1
    break
  fi
  sleep 1
done
[ "${pg_ready}" -eq 1 ] || die "PostgreSQL ist nach 30 Sekunden nicht bereit (systemctl status postgresql)."

# ---------------------------------------------------------------------------------------------------------------
# 3. Verzeichnisse
# ---------------------------------------------------------------------------------------------------------------
log "Lege Verzeichnisse an ..."
install -d -o "${APP_USER}" -g "${APP_USER}" -m 0755 "${APP_DIR}"
install -d -o "${APP_USER}" -g "${APP_USER}" -m 0755 "${RELEASES_DIR}"
install -d -o root -g "${APP_USER}" -m 0750 "${ENV_DIR}"

# ---------------------------------------------------------------------------------------------------------------
# 4. Umgebungsdatei (nur wenn sie fehlt) und Startpasswort-Datei
# ---------------------------------------------------------------------------------------------------------------
env_created=0
if [ -f "${ENV_FILE}" ]; then
  log "Umgebungsdatei ${ENV_FILE} existiert bereits und bleibt unveraendert (Rechte werden nachgezogen)."
else
  log "Erzeuge Umgebungsdatei ${ENV_FILE} mit Zufallsgeheimnissen ..."
  db_password="$(gen_secret 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' 32)"
  admin_password="$(gen_admin_password)"
  csrf_secret="$(gen_secret 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' 48)"

  # Startpasswort-Datei: nur root. printf ist ein Shell-Builtin (das Passwort steht in keiner Prozessliste).
  ( umask 077; printf '%s\n' "${admin_password}" > "${ADMIN_PW_FILE}" )
  chown root:root "${ADMIN_PW_FILE}"
  chmod 0600 "${ADMIN_PW_FILE}"

  # Datei zuerst unter temporaerem Namen schreiben (mktemp: Modus 0600), dann Rechte setzen und atomar umbenennen
  tmp_env="$(mktemp "${ENV_DIR}/.checkit.env.XXXXXX")"
  cat > "${tmp_env}" <<EOF
# CheckIt-Konfiguration (systemd EnvironmentFile). Enthaelt Geheimnisse: Modus 0640 root:checkit, nie ausgeben.
# Von server-setup.sh einmalig erzeugt; Aenderungen von Hand, danach: systemctl restart checkit
CHECKIT_DB_URL=jdbc:postgresql://127.0.0.1:5432/${APP_DB}?connectTimeout=2&socketTimeout=30&ApplicationName=checkit
CHECKIT_DB_USER=${APP_USER}
CHECKIT_DB_PASSWORD=${db_password}
# Startpasswort des Administrators security_admin: wirkt nur beim ersten Start einer leeren Datenbank
SECURITY_ADMIN_PASSWORD=${admin_password}
# Betrieb hinter dem Reverse-Proxy Caddy (server-https.sh): die Anwendung lauscht nur lokal auf 8080
CHECKIT_HTTP_HOST=127.0.0.1
CHECKIT_HTTP_PORT=8080
CHECKIT_ALLOWED_ORIGINS=${ALLOWED_ORIGINS_DEFAULT}
# server-https.sh setzt true und stellt die Ursprungsadressen auf https:// um, sobald HTTPS steht
CHECKIT_COOKIE_SECURE=false
# Fester Wert, damit CSRF-Tokens einen Neustart ueberleben
CHECKIT_CSRF_SECRET=${csrf_secret}
EOF
  chown root:"${APP_USER}" "${tmp_env}"
  chmod 0640 "${tmp_env}"
  mv -f -- "${tmp_env}" "${ENV_FILE}"
  tmp_env=""
  unset db_password admin_password csrf_secret
  env_created=1
fi
chown root:"${APP_USER}" "${ENV_FILE}"
chmod 0640 "${ENV_FILE}"
[ ! -f "${ADMIN_PW_FILE}" ] || { chown root:root "${ADMIN_PW_FILE}"; chmod 0600 "${ADMIN_PW_FILE}"; }

# ---------------------------------------------------------------------------------------------------------------
# 5. Datenbankrolle und Datenbank (nur wenn sie fehlen; das Passwort einer bestehenden Rolle bleibt unveraendert)
# ---------------------------------------------------------------------------------------------------------------
role_exists="$(psql_admin -At -c "SELECT 1 FROM pg_roles WHERE rolname = '${APP_USER}'")"
if [ "${role_exists}" = "1" ]; then
  log "Datenbankrolle ${APP_USER} existiert bereits, Passwort bleibt unveraendert."
  if [ "${env_created}" -eq 1 ]; then
    echo "WARNUNG: Die Rolle existierte schon, die Umgebungsdatei wurde aber neu erzeugt: das Passwort in" >&2
    echo "         ${ENV_FILE} passt dann evtl. nicht zur Rolle (Verbindungstest unten zeigt es)." >&2
  fi
else
  log "Lege Datenbankrolle ${APP_USER} an ..."
  # Das Passwort kommt aus der Umgebungsdatei (einzige Quelle); es darf nur aus Buchstaben und Ziffern bestehen,
  # damit es sicher in das SQL-Literal eingesetzt werden kann.
  db_password="$(sed -n 's/^CHECKIT_DB_PASSWORD=//p' "${ENV_FILE}" | head -n 1)"
  [[ "${db_password}" =~ ^[A-Za-z0-9]+$ ]] || die "CHECKIT_DB_PASSWORD in ${ENV_FILE} fehlt oder enthaelt Sonderzeichen."
  psql_admin -c "CREATE ROLE ${APP_USER} LOGIN"
  # Passwort ueber stdin (Heredoc), nicht als Argument; Fehlerprotokoll ohne Anweisungstext
  psql_admin -f - <<SQL
SET log_min_error_statement = panic;
ALTER ROLE ${APP_USER} PASSWORD '${db_password}';
SQL
  unset db_password
fi

db_exists="$(psql_admin -At -c "SELECT 1 FROM pg_database WHERE datname = '${APP_DB}'")"
if [ "${db_exists}" = "1" ]; then
  log "Datenbank ${APP_DB} existiert bereits."
else
  log "Lege Datenbank ${APP_DB} an (Eigentuemer ${APP_USER}) ..."
  psql_admin -c "CREATE DATABASE ${APP_DB} OWNER ${APP_USER}"
fi

# Verbindungstest wie ihn die Anwendung ausfuehrt (TCP, Passwort); das Passwort steht nur in der Umgebung dieses
# einen Prozesses, nicht in seinen Argumenten.
db_password="$(sed -n 's/^CHECKIT_DB_PASSWORD=//p' "${ENV_FILE}" | head -n 1)"
if PGPASSWORD="${db_password}" psql -X -q -h 127.0.0.1 -U "${APP_USER}" -d "${APP_DB}" -At -c 'SELECT 1' >/dev/null 2>&1; then
  log "Verbindungstest zur Datenbank ${APP_DB} (TCP, Rolle ${APP_USER}) erfolgreich."
else
  unset db_password
  die "Verbindungstest zur Datenbank fehlgeschlagen (Passwort in ${ENV_FILE} passt nicht zur Rolle oder pg_hba.conf)."
fi
unset db_password

# ---------------------------------------------------------------------------------------------------------------
# 6. systemd-Unit
# ---------------------------------------------------------------------------------------------------------------
# Die Unit im Repository gehoert zu CHECKIT_HTTP_PORT=8080 (ohne Capability). Eine bestehende Installation, deren
# Umgebungsdatei noch auf einem Port unter 1024 (Port 80) lauscht, behaelt ihre alte Unit, bis server-https.sh die
# Umgebungsdatei umgestellt hat; sonst koennte die Anwendung beim naechsten Neustart nicht mehr an Port 80 binden.
env_port="$(sed -n 's/^CHECKIT_HTTP_PORT=//p' "${ENV_FILE}" | tail -n 1)"
if [[ "${env_port}" =~ ^[0-9]+$ ]] && [ "${env_port}" -lt 1024 ]; then
  if [ -f "${UNIT_TARGET}" ]; then
    log "Die Anwendung lauscht noch auf Port ${env_port}: bestehende Unit ${UNIT_TARGET} bleibt unveraendert (server-https.sh ersetzt sie)."
  else
    echo "WARNUNG: CHECKIT_HTTP_PORT=${env_port} liegt unter 1024, die neue Unit hat aber keine Capability CAP_NET_BIND_SERVICE:" >&2
    echo "         die Anwendung kann so nicht starten. Port auf 8080 setzen (Betrieb hinter Caddy) oder die Unit anpassen." >&2
    log "Installiere ${UNIT_TARGET} ..."
    install -m 0644 -o root -g root "${UNIT_SOURCE}" "${UNIT_TARGET}"
  fi
else
  log "Installiere ${UNIT_TARGET} ..."
  install -m 0644 -o root -g root "${UNIT_SOURCE}" "${UNIT_TARGET}"
fi
systemctl daemon-reload
# Nur aktivieren, nicht starten: ohne Jar startet der Dienst nicht (das erledigt scripts\deploy\deploy.ps1).
systemctl enable checkit.service

# ---------------------------------------------------------------------------------------------------------------
# 7. Zusammenfassung (ohne Geheimnisse)
# ---------------------------------------------------------------------------------------------------------------
java_output="$(java -version 2>&1 || true)"
java_line="${java_output%%$'\n'*}"
psql_line="$(psql --version)"
log "Fertig."
echo "  Java:                 ${java_line}"
echo "  PostgreSQL-Client:    ${psql_line}"
echo "  Datenbank / Rolle:    ${APP_DB} / ${APP_USER}"
echo "  Releases:             ${RELEASES_DIR}"
echo "  Umgebungsdatei:       ${ENV_FILE} (0640 root:${APP_USER})"
if [ -f "${ADMIN_PW_FILE}" ]; then
  echo "  Startpasswort-Datei:  ${ADMIN_PW_FILE} (0600 root; Lesen: sudo cat ${ADMIN_PW_FILE})"
fi
echo "  systemd-Unit:         ${UNIT_TARGET} ($(systemctl is-enabled checkit.service))"
echo "  Naechste Schritte:    1. scripts\\deploy\\deploy.ps1 (liefert das Jar aus und startet den Dienst)"
echo "                        2. scripts\\deploy\\server-https.ps1 -Mode staging   (Caddy, Test-Zertifikate)"
echo "                        3. scripts\\deploy\\server-https.ps1 -Mode production (echte Zertifikate)"
if [[ "${env_port}" =~ ^[0-9]+$ ]] && [ "${env_port}" -ge 1024 ]; then
  echo "  Hinweis:              Die Anwendung lauscht nur lokal auf 127.0.0.1:${env_port}. Ohne Caddy (Schritt 2) ist sie"
  echo "                        von aussen NICHT erreichbar. Optional: scripts\\deploy\\server-firewall.ps1 (UFW 22/80/443)."
else
  echo "  Hinweis:              Die Anwendung lauscht noch direkt auf Port ${env_port:-?} (alter Betrieb ueber HTTP);"
  echo "                        server-https.ps1 stellt sie auf den Betrieb hinter Caddy (127.0.0.1:8080) um."
fi
