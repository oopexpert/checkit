#!/usr/bin/env bash
# Liefert eine CheckIt-Version vom Linux-Runner (GitHub Actions) auf den Strato-Server aus.
# Gegenstueck zu scripts/deploy/deploy.ps1 (Handweg von Windows aus); gleicher Ablauf, aber ohne Posh-SSH: Der Benutzer
# "checkit" (kein sudo, nur zwei sudo-Regeln, siehe deployment/server/server-setup.sh) verbindet sich per Schluessel.
#
# Aufruf:  deploy-remote.sh [--dry-run] <version> <pfad/zu/checkit-<version>.jar>
#   <version>   X.Y.Z (ohne fuehrendes v); muss zum Dateinamen des Jars passen
#   --dry-run   nur lokale Pruefungen und Ausgabe der Schritte: keine Verbindung, keine Aenderung
#
# Umgebungsvariablen:
#   DEPLOY_HOST                  Server (Standard h2738179.stratoserver.net)
#   DEPLOY_USER                  Benutzer auf dem Server (Standard checkit)
#   DEPLOY_SSH_PORT              SSH-Port (Standard 22)
#   DEPLOY_SSH_KEY_FILE          Datei mit dem privaten Schluessel (Pflicht ausser bei --dry-run; Inhalt wird nie gelesen
#                                oder ausgegeben, nur ssh liest die Datei)
#   DEPLOY_KNOWN_HOSTS_FILE      known_hosts-Datei mit dem geprueften Host-Schluessel (Pflicht ausser bei --dry-run);
#                                StrictHostKeyChecking=yes: ein anderer Host-Schluessel bricht die Verbindung ab
#   DEPLOY_HEALTH_PORT           Port der Anwendung auf dem Server (Standard 8080, hinter Caddy)
#   DEPLOY_HEALTH_WAIT_SECONDS   Wartezeit auf /api/health nach dem Neustart (Standard 90)
#
# Ablauf: Artefakt pruefen (Name, Groesse > 10 MB, Main-Class, static/index.html) -> Vorabpruefung auf dem Server ->
# Upload als .part-Datei und atomares mv nach /opt/checkit/releases -> Symlink /opt/checkit/current.jar atomar umschalten
# (ln -sfn + mv -T) -> sudo systemctl restart checkit -> bis zu 90 s auf http://127.0.0.1:8080/api/health warten.
# Misslingt das: Journal (30 Zeilen, Geheimnisse maskiert), Rollback auf das vorige Ziel, Exit-Code 1.
# Erfolg: Releases ausser den letzten 3 sowie der aktuellen und vorigen Version loeschen.
#
# Geheimnisse: kein "set -x"; es wird nichts aus dem Schluessel, der Umgebungsdatei der Anwendung oder dem Environment
# ausgegeben. Werte, die in Remote-Befehle eingehen, werden vorher gegen ^[0-9A-Za-z.-]+$ geprueft.
set -euo pipefail

readonly DEPLOY_HOST="${DEPLOY_HOST:-h2738179.stratoserver.net}"
readonly DEPLOY_USER="${DEPLOY_USER:-checkit}"
readonly DEPLOY_SSH_PORT="${DEPLOY_SSH_PORT:-22}"
readonly DEPLOY_SSH_KEY_FILE="${DEPLOY_SSH_KEY_FILE:-}"
readonly DEPLOY_KNOWN_HOSTS_FILE="${DEPLOY_KNOWN_HOSTS_FILE:-}"
readonly HEALTH_PORT="${DEPLOY_HEALTH_PORT:-8080}"
readonly HEALTH_WAIT_SECONDS="${DEPLOY_HEALTH_WAIT_SECONDS:-90}"

# Server-Layout (siehe deployment/server/README.md)
readonly RELEASES_DIR="/opt/checkit/releases"
readonly CURRENT_LINK="/opt/checkit/current.jar"
readonly KEEP_RELEASES=3
readonly MIN_JAR_BYTES=$((10 * 1024 * 1024))
readonly EXPECTED_MAIN_CLASS="de.oopexpert.checkit.bootstrap.Main"
readonly SAFE_PATTERN='^[0-9A-Za-z.-]+$'
readonly VERSION_PATTERN='^[0-9]+\.[0-9]+\.[0-9]+$'
readonly TARGET_PATTERN='^/opt/checkit/releases/checkit-[0-9A-Za-z.-]+\.jar$'

log() { echo "[deploy-remote] $*"; }
die() { echo "FEHLER: $*" >&2; exit 1; }

usage() {
  echo "Aufruf: $0 [--dry-run] <version X.Y.Z> <pfad/zu/checkit-<version>.jar>" >&2
  exit 2
}

# --- Argumente --------------------------------------------------------------------------------------------------
dry_run=0
positional=()
for arg in "$@"; do
  case "${arg}" in
    --dry-run) dry_run=1 ;;
    -h|--help) usage ;;
    -*) echo "Unbekannte Option: ${arg}" >&2; usage ;;
    *) positional+=("${arg}") ;;
  esac
done
[ "${#positional[@]}" -eq 2 ] || usage
version="${positional[0]}"
jar_path="${positional[1]}"

[[ "${version}" =~ ${VERSION_PATTERN} ]] || die "Ungueltige Version '${version}' (erwartet X.Y.Z)."
[[ "${DEPLOY_HOST}" =~ ${SAFE_PATTERN} ]] || die "Ungueltiger DEPLOY_HOST."
[[ "${DEPLOY_USER}" =~ ${SAFE_PATTERN} ]] || die "Ungueltiger DEPLOY_USER."
[[ "${DEPLOY_SSH_PORT}" =~ ^[0-9]+$ ]] || die "Ungueltiger DEPLOY_SSH_PORT."
[[ "${HEALTH_PORT}" =~ ^[0-9]+$ ]] || die "Ungueltiger DEPLOY_HEALTH_PORT."
[[ "${HEALTH_WAIT_SECONDS}" =~ ^[0-9]+$ ]] || die "Ungueltige DEPLOY_HEALTH_WAIT_SECONDS."

jar_name="checkit-${version}.jar"
target="${RELEASES_DIR}/${jar_name}"
part_file="${RELEASES_DIR}/.${jar_name}.part"
[[ "${jar_name}" =~ ${SAFE_PATTERN} ]] || die "Ungueltiger Jar-Name."

# --- 1. Artefakt lokal pruefen ----------------------------------------------------------------------------------
[ -f "${jar_path}" ] || die "Datei nicht gefunden: ${jar_path}"
[ "$(basename -- "${jar_path}")" = "${jar_name}" ] \
  || die "Dateiname '$(basename -- "${jar_path}")' passt nicht zur Version (erwartet ${jar_name})."
jar_bytes="$(wc -c < "${jar_path}" | tr -d '[:space:]')"

problems=()
size_note=""
if [ "${jar_bytes}" -le "${MIN_JAR_BYTES}" ]; then
  if [ "${dry_run}" -eq 1 ]; then
    size_note=" (HINWEIS: im Echtlauf waere das ein Fehler, erwartet mehr als 10 MB)"
  else
    problems+=("Datei ist zu klein (${jar_bytes} Bytes, erwartet mehr als 10 MB)")
  fi
fi

if command -v unzip >/dev/null 2>&1; then
  # Erst in Variablen lesen (kein Pipe-Abbruch durch grep -q unter pipefail)
  manifest="$(unzip -p "${jar_path}" META-INF/MANIFEST.MF 2>/dev/null || true)"
  if [ -z "${manifest}" ]; then
    problems+=("META-INF/MANIFEST.MF fehlt oder die Datei ist kein lesbares Jar")
  else
    # Manifest-Zeilen werden bei 72 Bytes umgebrochen (Folgezeile beginnt mit einem Leerzeichen)
    unfolded="$(printf '%s' "${manifest}" | tr -d '\r' | sed -e ':a' -e 'N' -e '$!ba' -e 's/\n //g')"
    main_class="$(printf '%s\n' "${unfolded}" | sed -n 's/^Main-Class:[[:space:]]*\([^[:space:]]*\)[[:space:]]*$/\1/p' | head -n 1)"
    if [ -z "${main_class}" ]; then
      problems+=("Main-Class fehlt im Manifest")
    elif [ "${main_class}" != "${EXPECTED_MAIN_CLASS}" ]; then
      problems+=("Main-Class ist '${main_class}', erwartet '${EXPECTED_MAIN_CLASS}'")
    fi
  fi
  jar_listing="$(unzip -Z1 "${jar_path}" 2>/dev/null || true)"
  if ! printf '%s\n' "${jar_listing}" | grep -qx 'static/index.html'; then
    problems+=("static/index.html fehlt (Frontend nicht im Jar)")
  fi
else
  problems+=("unzip fehlt: Manifest und static/index.html koennen nicht geprueft werden")
fi

if [ "${#problems[@]}" -gt 0 ]; then
  echo "FEHLER: Artefakt ungueltig:" >&2
  for p in "${problems[@]}"; do echo "  - ${p}" >&2; done
  exit 1
fi
log "Artefakt geprueft: ${jar_name}, ${jar_bytes} Bytes, Main-Class und static/index.html vorhanden${size_note}"

# --- SSH-Optionen -----------------------------------------------------------------------------------------------
ssh_common=(
  -o BatchMode=yes
  -o StrictHostKeyChecking=yes
  -o "UserKnownHostsFile=${DEPLOY_KNOWN_HOSTS_FILE:-<DEPLOY_KNOWN_HOSTS_FILE>}"
  -o GlobalKnownHostsFile=/dev/null
  -o HostKeyAlgorithms=ssh-ed25519
  -o IdentitiesOnly=yes
  -o ConnectTimeout=20
  -o ServerAliveInterval=15
  -o ServerAliveCountMax=8
  -i "${DEPLOY_SSH_KEY_FILE:-<DEPLOY_SSH_KEY_FILE>}"
)

# --- DryRun: nur Plan ausgeben ----------------------------------------------------------------------------------
if [ "${dry_run}" -eq 1 ]; then
  key_state="gesetzt"; [ -n "${DEPLOY_SSH_KEY_FILE}" ] || key_state="nicht gesetzt (im Echtlauf Pflicht)"
  kh_state="gesetzt"; [ -n "${DEPLOY_KNOWN_HOSTS_FILE}" ] || kh_state="nicht gesetzt (im Echtlauf Pflicht)"
  echo
  echo "DRYRUN: Es wird keine Verbindung aufgebaut und nichts veraendert. Geplante Schritte:"
  echo "  1. Verbindung: ${DEPLOY_USER}@${DEPLOY_HOST}:${DEPLOY_SSH_PORT} (Schluesseldatei ${key_state}, known_hosts-Datei ${kh_state})"
  echo "     ssh/scp: BatchMode=yes, StrictHostKeyChecking=yes, nur der Host-Schluessel aus der known_hosts-Datei (ed25519), IdentitiesOnly=yes"
  echo "  2. Vorabpruefung auf dem Server: ${RELEASES_DIR} beschreibbar, Unit vorhanden, sudo-Regeln (systemctl restart, journalctl) erlaubt; bisheriges Ziel von ${CURRENT_LINK} merken (readlink)"
  echo "  3. Upload per scp: ${jar_name} (${jar_bytes} Bytes) -> ${part_file}; Groesse pruefen; mv -f -> ${target}"
  echo "  4. Symlink atomar umschalten: ln -sfn ${target} ${CURRENT_LINK}.new; mv -T ${CURRENT_LINK}.new ${CURRENT_LINK}"
  echo "  5. sudo -n /usr/bin/systemctl restart checkit"
  echo "  6. Bis zu ${HEALTH_WAIT_SECONDS} s warten auf http://127.0.0.1:${HEALTH_PORT}/api/health (curl auf dem Server, \"status\":\"ok\")"
  echo "  7. Fehlschlag: sudo -n /usr/bin/journalctl -u checkit -n 30 --no-pager (Geheimnisse maskiert), Rollback auf das vorige Ziel mit Neustart und Gesundheitspruefung, Exit-Code 1"
  echo "  8. Erfolg: Releases ausser den letzten ${KEEP_RELEASES} (und aktueller/voriger Version) loeschen"
  echo
  echo "DRYRUN beendet."
  exit 0
fi

# --- Echtlauf: Voraussetzungen ----------------------------------------------------------------------------------
[ -n "${DEPLOY_SSH_KEY_FILE}" ] || die "DEPLOY_SSH_KEY_FILE ist nicht gesetzt."
[ -n "${DEPLOY_KNOWN_HOSTS_FILE}" ] || die "DEPLOY_KNOWN_HOSTS_FILE ist nicht gesetzt."
[ -r "${DEPLOY_SSH_KEY_FILE}" ] || die "Schluesseldatei nicht lesbar: ${DEPLOY_SSH_KEY_FILE}"
[ -r "${DEPLOY_KNOWN_HOSTS_FILE}" ] || die "known_hosts-Datei nicht lesbar: ${DEPLOY_KNOWN_HOSTS_FILE}"
command -v ssh >/dev/null 2>&1 || die "ssh nicht gefunden."
command -v scp >/dev/null 2>&1 || die "scp nicht gefunden."

# ssh ruft den Remote-Befehl ueber die Login-Shell auf; das Skript kommt ueber stdin, die (geprueften) Werte als Argumente.
remote() {
  ssh "${ssh_common[@]}" -p "${DEPLOY_SSH_PORT}" "${DEPLOY_USER}@${DEPLOY_HOST}" "$@"
}

# Maskiert Zeilen, die ein Geheimnis enthalten koennten (Journal-Ausschnitt)
mask() {
  sed -E 's/(password|passwort|secret|token)([=: ]+)[^ ,;]+/\1\2***/Ig'
}

part_uploaded=0
cleanup() {
  if [ "${part_uploaded}" -eq 1 ]; then
    remote "rm -f -- '${part_file}'" </dev/null >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

# --- 2. Vorabpruefung -------------------------------------------------------------------------------------------
log "Verbinde mit ${DEPLOY_USER}@${DEPLOY_HOST} und pruefe die Server-Einrichtung ..."
pre_output="$(remote 'bash -s' <<'REMOTE'
set -eu
fail() { echo "FEHLT: $1" >&2; exit 10; }
[ -d /opt/checkit/releases ] || fail "/opt/checkit/releases"
[ -w /opt/checkit/releases ] || fail "Schreibrecht auf /opt/checkit/releases"
[ -w /opt/checkit ] || fail "Schreibrecht auf /opt/checkit (Symlink-Tausch)"
[ -f /etc/systemd/system/checkit.service ] || fail "/etc/systemd/system/checkit.service"
sudo -n -l /usr/bin/systemctl restart checkit >/dev/null 2>&1 || fail "sudo-Regel fuer 'systemctl restart checkit' (server-setup.sh erneut ausfuehren)"
sudo -n -l /usr/bin/journalctl -u checkit -n 30 --no-pager >/dev/null 2>&1 || fail "sudo-Regel fuer 'journalctl -u checkit -n 30 --no-pager' (server-setup.sh erneut ausfuehren)"
echo "CURRENT=$(readlink /opt/checkit/current.jar 2>/dev/null || true)"
REMOTE
)" || die "Vorabpruefung auf dem Server fehlgeschlagen (Verbindung, Host-Schluessel oder Einrichtung; siehe Meldung oben)."

current="$(printf '%s\n' "${pre_output}" | sed -n 's/^CURRENT=//p' | head -n 1)"
previous=""
if [ -n "${current}" ]; then
  if [[ "${current}" =~ ${TARGET_PATTERN} ]]; then
    previous="${current}"
    log "Bisherige Version: $(basename -- "${previous}")"
  else
    echo "WARNUNG: Unerwartetes Ziel von ${CURRENT_LINK}: Rollback nicht moeglich." >&2
  fi
else
  log "Erste Auslieferung: kein Rollback-Ziel vorhanden."
fi

# Fuehrt auf dem Server Wartung des Symlinks und Neustart aus (Argument: Ziel-Pfad, vorher geprueft)
set_current() {
  local link_target="$1"
  [[ "${link_target}" =~ ${TARGET_PATTERN} ]] || die "Unzulaessiges Symlink-Ziel: ${link_target}"
  remote "bash -s -- '${link_target}'" <<'REMOTE'
set -eu
ln -sfn "$1" /opt/checkit/current.jar.new
mv -T /opt/checkit/current.jar.new /opt/checkit/current.jar
sudo -n /usr/bin/systemctl restart checkit
REMOTE
}

# Wartet auf dem Server (curl gegen 127.0.0.1) bis zu $1 Sekunden auf {"status":"ok",...}. Der Endpunkt antwortet mit
# JSON (HTTP 200 nur bei Gesamtstatus ok, sonst 503, was curl -f als Fehler wertet).
wait_healthy() {
  local seconds="$1" attempts
  attempts=$(( seconds / 2 ))
  [ "${attempts}" -ge 1 ] || attempts=1
  remote "bash -s -- '${attempts}' '${HEALTH_PORT}'" <<'REMOTE'
for _ in $(seq 1 "$1"); do
  body=$(curl -fsS --max-time 3 "http://127.0.0.1:$2/api/health" 2>/dev/null) && printf '%s' "$body" | grep -Eq '"status" *: *"ok"' && { echo ok; exit 0; }
  sleep 2
done
echo timeout
exit 1
REMOTE
}

healthy=0
if [ "${previous}" = "${target}" ]; then
  log "Version ${version} ist bereits aktiv (${target}): kein Upload, kein Neustart; pruefe nur die Gesundheit."
  if wait_healthy "${HEALTH_WAIT_SECONDS}" >/dev/null; then
    healthy=1
  else
    echo "FEHLER: Version ${version} ist aktiv, aber nicht gesund." >&2
    remote 'bash -s' <<'REMOTE' 2>&1 | mask || true
systemctl is-active checkit 2>&1 || true
sudo -n /usr/bin/journalctl -u checkit -n 30 --no-pager 2>&1
REMOTE
    exit 1
  fi
else
  # --- 3. Upload und Ablage -------------------------------------------------------------------------------------
  log "Lade ${jar_name} (${jar_bytes} Bytes) nach ${part_file} hoch ..."
  part_uploaded=1
  scp -q "${ssh_common[@]}" -P "${DEPLOY_SSH_PORT}" -- "${jar_path}" "${DEPLOY_USER}@${DEPLOY_HOST}:${part_file}"
  remote_size="$(remote "bash -s -- '${part_file}'" <<'REMOTE'
set -eu
stat -c %s -- "$1"
REMOTE
)" || die "Upload konnte nicht geprueft werden."
  remote_size="$(printf '%s' "${remote_size}" | tr -d '[:space:]')"
  [ "${remote_size}" = "${jar_bytes}" ] || die "Upload unvollstaendig (Server: ${remote_size} Bytes, lokal: ${jar_bytes} Bytes)."

  log "Lege ${target} ab ..."
  remote "bash -s -- '${part_file}' '${target}'" <<'REMOTE'
set -eu
chmod 0644 -- "$1"
mv -f -- "$1" "$2"
REMOTE
  part_uploaded=0

  # --- 4. Umschalten, Neustart, Gesundheitspruefung -------------------------------------------------------------
  log "Schalte ${CURRENT_LINK} auf ${jar_name} um und starte checkit neu ..."
  switch_ok=0
  if set_current "${target}"; then
    switch_ok=1
    log "Warte bis zu ${HEALTH_WAIT_SECONDS} s auf /api/health ..."
    if wait_healthy "${HEALTH_WAIT_SECONDS}" >/dev/null; then
      healthy=1
    fi
  fi

  if [ "${healthy}" -ne 1 ]; then
    echo
    if [ "${switch_ok}" -eq 1 ]; then
      echo "FEHLER: Die neue Version wurde nicht gesund."
    else
      echo "FEHLER: Umschalten oder Neustart sind fehlgeschlagen."
    fi
    echo "--- Journal (letzte 30 Zeilen, Geheimnisse maskiert) ---"
    remote 'bash -s' <<'REMOTE' 2>&1 | mask || true
systemctl is-active checkit 2>&1 || true
sudo -n /usr/bin/journalctl -u checkit -n 30 --no-pager 2>&1
REMOTE
    echo "--- Ende Journal ---"
    if [ -n "${previous}" ]; then
      log "Rollback auf $(basename -- "${previous}") ..."
      rolled_back=0
      if set_current "${previous}" && wait_healthy 60 >/dev/null; then
        rolled_back=1
      fi
      if [ "${rolled_back}" -eq 1 ]; then
        echo "Rollback erfolgreich: $(basename -- "${previous}") laeuft wieder."
      else
        echo "WARNUNG: Auch die vorige Version ist nicht gesund. Pruefen: sudo systemctl status checkit; sudo journalctl -u checkit -n 100"
      fi
    else
      echo "Erste Auslieferung: kein Rollback-Ziel. Pruefen auf dem Server: sudo systemctl status checkit"
    fi
    exit 1
  fi
fi

# --- 5. Aufraeumen (nur nach Erfolg; Fehler hier sind nicht kritisch) -------------------------------------------
keep_previous="${previous:--}"
removed="$(remote "bash -s -- '${KEEP_RELEASES}' '${keep_previous}'" <<'REMOTE' || true
cur=$(readlink /opt/checkit/current.jar || true)
prev="$2"
ls -1t /opt/checkit/releases | grep -E '^checkit-[0-9A-Za-z.-]+\.jar$' | tail -n +"$(( $1 + 1 ))" | while read -r f; do
  p="/opt/checkit/releases/$f"
  if [ "$p" != "$cur" ] && [ "$p" != "$prev" ]; then rm -f -- "$p"; echo "geloescht: $f"; fi
done
exit 0
REMOTE
)"
[ -z "${removed}" ] || echo "${removed}"

echo
echo "Auslieferung erfolgreich."
echo "  Version:  ${version}"
echo "  Server:   ${DEPLOY_HOST}"
if [ -n "${previous}" ] && [ "${previous}" != "${target}" ]; then
  echo "  Rollback: Symlink ${CURRENT_LINK} zurueck auf ${previous} (oder Workflow Deploy mit der alten Version)"
fi
