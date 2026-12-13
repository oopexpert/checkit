#!/usr/bin/env bash
# Einmalige (und beliebig oft wiederholbare) Server-Einrichtung fuer CheckIt auf Ubuntu.
#
# Aufruf auf dem Server als root (z. B. "sudo bash server-setup.sh"); vom Arbeitsplatz aus normalerweise ueber
# scripts\deploy\server-setup.ps1, das dieses Skript und checkit.service nach /tmp hochlaedt und ausfuehrt.
#
# Was es tut (idempotent, bestehende Dinge bleiben unveraendert):
#   - installiert openjdk-21-jre-headless, postgresql und unzip per apt
#   - stellt sicher, dass PostgreSQL laeuft und beim Boot startet
#   - legt Datenbankrolle und Datenbank "checkit" an, NUR wenn sie fehlen
#   - legt /opt/checkit/releases an (Eigentuemer checkit)
#   - legt /etc/checkit/checkit.env an, NUR wenn sie fehlt (Zufallsgeheimnisse, Modus 0640 root:checkit)
#     und /etc/checkit/initial-admin-password (Modus 0600 root) mit dem Startpasswort des Administrators
#   - installiert und aktiviert (nicht: startet) die systemd-Unit checkit.service (bei bestehender Umgebungsdatei mit
#     Port unter 1024 bleibt die alte Unit, bis server-https.sh umgestellt hat)
#   - neue Umgebungsdatei: Betrieb hinter Caddy (CHECKIT_HTTP_HOST=127.0.0.1, CHECKIT_HTTP_PORT=8080); ohne Caddy
#     (server-https.sh) ist die Anwendung von aussen nicht erreichbar
#   - automatische Auslieferung aus GitHub Actions (scripts/deploy/deploy-remote.sh):
#       * /etc/sudoers.d/checkit-deploy (0440 root:root, vor dem Aktivieren mit visudo -cf geprueft): der Benutzer
#         checkit darf OHNE Passwort genau "systemctl restart checkit" und "journalctl -u checkit -n 30 --no-pager"
#         ausfuehren (keine Platzhalter, kein weiteres Recht)
#       * installiert das Gate checkit-deploy-gate.sh (liegt neben diesem Skript) atomar nach
#         /usr/local/sbin/checkit-deploy-gate (root:root, 0755; checkit kann es nicht aendern): das einzige Programm,
#         das der Deploy-Schluessel ausfuehren darf (nur status, upload <X.Y.Z> <bytes>, activate <X.Y.Z>)
#       * traegt den OEFFENTLICHEN Deploy-Schluessel (checkit-github-deploy) mit den Optionen
#         restrict,command="/usr/local/sbin/checkit-deploy-gate" (keine Shell, kein Terminal, keine Weiterleitungen,
#         kein scp) in ~checkit/.ssh/authorized_keys ein; vorhandene Schluessel bleiben, eine Zeile mit demselben
#         Schluessel und anderen Optionen wird ersetzt (der private Teil liegt nur als GitHub-Secret DEPLOY_SSH_KEY
#         in der Umgebung "production")
#   - installiert unzip (das Gate prueft damit das hochgeladene Jar; ohne unzip nutzt es python3)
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
readonly SUDOERS_DIR="/etc/sudoers.d"
readonly SUDOERS_FILE="/etc/sudoers.d/checkit-deploy"
readonly GATE_SOURCE="${SCRIPT_DIR}/checkit-deploy-gate.sh"
readonly GATE_DIR="/usr/local/sbin"
readonly GATE_TARGET="/usr/local/sbin/checkit-deploy-gate"

# Oeffentlicher Teil des Deploy-Schluessels fuer GitHub Actions (nicht geheim; der private Teil ist das GitHub-Secret
# DEPLOY_SSH_KEY). Eine Aenderung hier nimmt der naechste Lauf auf (die alte Zeile mit demselben Schluessel wird ersetzt).
readonly DEPLOY_PUBLIC_KEY="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIH3nyCKm1k+4reFMkUCwyRULyWhoccfp/5xr07mvW6wR checkit-github-deploy"

# Vorbelegung fuer neue Umgebungsdatei (anpassbar ueber die Umgebung des Aufrufs)
readonly ALLOWED_ORIGINS_DEFAULT="http://h2738179.stratoserver.net,http://85.214.149.200"

tmp_env=""
tmp_sudoers=""
tmp_keys=""
tmp_gate=""
cleanup() {
  if [ -n "${tmp_gate}" ]; then
    rm -f -- "${tmp_gate}"
  fi
  if [ -n "${tmp_env}" ]; then
    rm -f -- "${tmp_env}"
  fi
  if [ -n "${tmp_sudoers}" ]; then
    rm -f -- "${tmp_sudoers}"
  fi
  if [ -n "${tmp_keys}" ]; then
    rm -f -- "${tmp_keys}"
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
[ -f "${GATE_SOURCE}" ] || die "Datei fehlt: ${GATE_SOURCE} (checkit-deploy-gate.sh muss neben dem Skript liegen)."
log "Ubuntu ${os_version}, Benutzer ${APP_USER} vorhanden."

# ---------------------------------------------------------------------------------------------------------------
# 1. Pakete
# ---------------------------------------------------------------------------------------------------------------
log "Installiere openjdk-21-jre-headless, postgresql und unzip (apt) ..."
APT_OPTS=(-o DPkg::Lock::Timeout=300 -o Dpkg::Options::=--force-confold -y -qq)
apt-get "${APT_OPTS[@]}" update
apt-get "${APT_OPTS[@]}" install --no-install-recommends openjdk-21-jre-headless postgresql unzip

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
# 7. Automatische Auslieferung aus GitHub Actions: sudo-Regeln und Deploy-Schluessel
# ---------------------------------------------------------------------------------------------------------------
# 7a. /etc/sudoers.d/checkit-deploy: genau zwei Befehle ohne Passwort, ohne Platzhalter. Die Programmpfade werden auf
# dem Server ermittelt; sudoers vergleicht den vollen Pfad, und das Gate (checkit-deploy-gate.sh) ruft sie mit genau
# diesen Pfaden auf (Ubuntu: /usr/bin). Jede Abweichung bricht ab, statt eine unpassende Regel zu schreiben.
systemctl_bin="$(command -v systemctl || true)"
journalctl_bin="$(command -v journalctl || true)"
[ "${systemctl_bin}" = "/usr/bin/systemctl" ] \
  || die "systemctl liegt unter '${systemctl_bin:-<nicht gefunden>}', erwartet /usr/bin/systemctl (sudoers-Regel und checkit-deploy-gate.sh anpassen)."
[ "${journalctl_bin}" = "/usr/bin/journalctl" ] \
  || die "journalctl liegt unter '${journalctl_bin:-<nicht gefunden>}', erwartet /usr/bin/journalctl (sudoers-Regel und checkit-deploy-gate.sh anpassen)."
command -v visudo >/dev/null 2>&1 || die "visudo fehlt (Paket sudo installieren), die sudoers-Regel kann nicht geprueft werden."
[ -d "${SUDOERS_DIR}" ] || die "${SUDOERS_DIR} fehlt (Paket sudo installieren)."

log "Pruefe und installiere ${SUDOERS_FILE} ..."
# Temporaere Datei im selben Verzeichnis (atomares mv); der Name beginnt mit einem Punkt, sudo ignoriert ihn.
tmp_sudoers="$(mktemp "${SUDOERS_DIR}/.checkit-deploy.XXXXXX")"
cat > "${tmp_sudoers}" <<EOF
# Von server-setup.sh erzeugt (Auslieferung aus GitHub Actions, scripts/deploy/deploy-remote.sh).
# Genau diese beiden Befehle, ohne Passwort und ohne Platzhalter; mehr darf ${APP_USER} nicht als root ausfuehren.
${APP_USER} ALL=(root) NOPASSWD: ${systemctl_bin} restart ${APP_USER}, ${journalctl_bin} -u ${APP_USER} -n 30 --no-pager
EOF
chown root:root "${tmp_sudoers}"
chmod 0440 "${tmp_sudoers}"
if ! visudo -cf "${tmp_sudoers}" >/dev/null 2>&1; then
  die "visudo lehnt die erzeugte sudoers-Regel ab; ${SUDOERS_FILE} wurde nicht veraendert."
fi
if [ -f "${SUDOERS_FILE}" ] && cmp -s "${tmp_sudoers}" "${SUDOERS_FILE}"; then
  log "${SUDOERS_FILE} ist bereits aktuell."
  rm -f -- "${tmp_sudoers}"
else
  mv -f -- "${tmp_sudoers}" "${SUDOERS_FILE}"
  log "${SUDOERS_FILE} geschrieben (0440 root:root)."
fi
tmp_sudoers=""
chown root:root "${SUDOERS_FILE}"
chmod 0440 "${SUDOERS_FILE}"
# Gesamtkonfiguration nach dem Aktivieren erneut pruefen; ein Fehler hier waere schwerwiegend (sudo gesperrt)
visudo -c >/dev/null 2>&1 || die "visudo -c meldet nach dem Aktivieren einen Fehler: ${SUDOERS_FILE} pruefen oder entfernen."

# 7b. Gate: das einzige Programm, das der Deploy-Schluessel ausfuehren darf. Eigentuemer root, Modus 0755, Ablage in
# /usr/local/sbin (root-eigenes Verzeichnis): der Benutzer checkit kann es weder aendern noch ersetzen. Zuerst Syntaxpruefung
# der Quelle, dann atomar (Temp-Datei im selben Verzeichnis + mv); unveraendert, wenn der Inhalt schon stimmt.
log "Pruefe und installiere ${GATE_TARGET} ..."
bash -n "${GATE_SOURCE}" || die "${GATE_SOURCE} hat einen Syntaxfehler; ${GATE_TARGET} wurde nicht veraendert."
install -d -o root -g root -m 0755 "${GATE_DIR}"
tmp_gate="$(mktemp "${GATE_DIR}/.checkit-deploy-gate.XXXXXX")"
install -m 0755 -o root -g root "${GATE_SOURCE}" "${tmp_gate}"
if [ -f "${GATE_TARGET}" ] && [ ! -L "${GATE_TARGET}" ] && cmp -s "${tmp_gate}" "${GATE_TARGET}"; then
  log "${GATE_TARGET} ist bereits aktuell."
  rm -f -- "${tmp_gate}"
else
  mv -f -- "${tmp_gate}" "${GATE_TARGET}"
  log "${GATE_TARGET} geschrieben (0755 root:root)."
fi
tmp_gate=""
chown root:root "${GATE_TARGET}"
chmod 0755 "${GATE_TARGET}"

# 7c. Oeffentlicher Deploy-Schluessel in ~checkit/.ssh/authorized_keys, mit restrict (kein pty, keine Weiterleitungen,
# kein X11/Agent) und erzwungenem Befehl command="<Gate>": sshd fuehrt bei jeder Verbindung dieses Schluessels nur das Gate
# aus (keine Shell; auch scp und sftp gehen damit nicht). Vorhandene andere Schluessel bleiben unveraendert.
app_home="$(getent passwd "${APP_USER}" | cut -d: -f6)"
{ [ -n "${app_home}" ] && [ -d "${app_home}" ]; } || die "Das Home-Verzeichnis von ${APP_USER} fehlt (getent passwd ${APP_USER})."
ssh_dir="${app_home}/.ssh"
keys_file="${ssh_dir}/authorized_keys"
[[ "${DEPLOY_PUBLIC_KEY}" =~ ^ssh-ed25519\ [A-Za-z0-9+/]+=*\ [A-Za-z0-9._-]+$ ]] || die "DEPLOY_PUBLIC_KEY hat ein unerwartetes Format."
deploy_key_line="restrict,command=\"${GATE_TARGET}\" ${DEPLOY_PUBLIC_KEY}"
deploy_key_blob="$(printf '%s' "${DEPLOY_PUBLIC_KEY}" | cut -d' ' -f2)"

install -d -o "${APP_USER}" -g "${APP_USER}" -m 0700 "${ssh_dir}"
[ -f "${keys_file}" ] || install -m 0600 -o "${APP_USER}" -g "${APP_USER}" /dev/null "${keys_file}"
# "Identisch" heisst: die Zeile mit allen Optionen steht exakt so in der Datei UND der Schluessel kommt in keiner
# weiteren Zeile vor (eine zweite, unbeschraenkte Zeile mit demselben Schluessel wuerde das Gate umgehen).
key_lines="$(grep -cF -- "${deploy_key_blob}" "${keys_file}" || true)"
if grep -qxF -- "${deploy_key_line}" "${keys_file}" && [ "${key_lines}" = "1" ]; then
  log "Deploy-Schluessel ist bereits mit Gate in ${keys_file} eingetragen."
else
  log "Trage den Deploy-Schluessel (restrict, erzwungener Befehl ${GATE_TARGET}) in ${keys_file} ein ..."
  tmp_keys="$(mktemp "${ssh_dir}/.authorized_keys.XXXXXX")"
  # Eine fruehere Zeile mit demselben Schluessel (z. B. andere Optionen) wird ersetzt, alle anderen Zeilen bleiben.
  grep -vF -- "${deploy_key_blob}" "${keys_file}" > "${tmp_keys}" || true
  printf '%s\n' "${deploy_key_line}" >> "${tmp_keys}"
  chown "${APP_USER}:${APP_USER}" "${tmp_keys}"
  chmod 0600 "${tmp_keys}"
  mv -f -- "${tmp_keys}" "${keys_file}"
  tmp_keys=""
fi
chown "${APP_USER}:${APP_USER}" "${keys_file}"
chmod 0600 "${keys_file}"

# ---------------------------------------------------------------------------------------------------------------
# 8. Zusammenfassung (ohne Geheimnisse)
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
echo "  Auto-Deployment:      ${SUDOERS_FILE} (0440 root:root), Gate ${GATE_TARGET} (0755 root:root),"
echo "                        Deploy-Schluessel (restrict, nur das Gate) in ${keys_file}"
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
