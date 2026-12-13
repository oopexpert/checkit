#!/usr/bin/env bash
# Gate fuer die automatische Auslieferung (GitHub Actions): das EINZIGE Programm, das der Deploy-Schluessel auf dem
# Server ausfuehren darf. Installiert von deployment/server/server-setup.sh nach /usr/local/sbin/checkit-deploy-gate
# (root:root, 0755; der Benutzer checkit kann es nicht aendern) und in ~checkit/.ssh/authorized_keys erzwungen:
#   restrict,command="/usr/local/sbin/checkit-deploy-gate" ssh-ed25519 ... checkit-github-deploy
# sshd startet dann bei JEDER Verbindung dieses Schluessels nur das Gate; was der Client angefragt hat, steht in
# SSH_ORIGINAL_COMMAND und wird hier NICHT von einer Shell interpretiert (kein eval, keine Weitergabe der Eingabe),
# sondern exakt gegen drei feste Muster geprueft. Alles andere: Meldung auf stderr, Exit-Code 2, nichts wird ausgefuehrt.
#
# Erlaubte Befehle (Gegenstueck: scripts/deploy/deploy-remote.sh):
#   status                    aktives Release, Dienststatus, Gesundheit (curl auf 127.0.0.1:8080), Einrichtung und
#                             beide sudo-Regeln pruefen. Ausgabe als Zeilen "schluessel=wert" auf stdout, Probleme als
#                             "FEHLER: ..." auf stderr; Exit 0 nur, wenn alles stimmt, sonst 1.
#   upload <X.Y.Z> <bytes>    liest GENAU <bytes> Bytes von stdin (Jar-Datenstrom; scp funktioniert mit erzwungenem
#                             Befehl nicht) nach releases/.checkit-<X.Y.Z>.jar.part, prueft Groesse (mehr als 10 MB, hoechstens
#                             200 MB) und Jar (Zip-Kennung PK, Main-Class de.oopexpert.checkit.bootstrap.Main,
#                             static/index.html; per unzip, sonst python3) und benennt atomar in checkit-<X.Y.Z>.jar um.
#                             Bei jedem Fehler wird die .part-Datei geloescht. Das aktive Release wird nie ueberschrieben.
#   activate <X.Y.Z>          schaltet current.jar atomar auf releases/checkit-<X.Y.Z>.jar (ln -sfn + mv -T), startet den
#                             Dienst per sudo neu und wartet bis zu 90 s auf /api/health. Misslingt das: Journal (30
#                             Zeilen, Geheimnisse maskiert) auf stdout, Rollback auf das vorige Ziel, Exit 1. Ist die
#                             Version schon aktiv: nur Gesundheitspruefung (kein Neustart). Nach Erfolg bleiben die
#                             letzten 3 Releases sowie aktuelle und vorige Version; nur Dateien checkit-X.Y.Z.jar in
#                             releases/ werden je geloescht.
# Eine Sperre (flock auf /opt/checkit/.deploy.lock) verhindert gleichzeitige Laeufe von upload und activate.
#
# Exit-Codes: 0 Erfolg, 1 Fehler bei einem erlaubten Befehl, 2 Befehl abgelehnt (unbekannt oder ungueltig).
#
# Testmodus: NUR mit CHECKIT_GATE_TEST=1 werden die Variablen CHECKIT_GATE_ROOT, _SUDO, _SYSTEMCTL, _CURL, _UNIT_FILE,
# _HEALTH_PORT, _HEALTH_WAIT, _ROLLBACK_WAIT, _MIN_BYTES, _MAX_BYTES und _PATH_EXTRA ausgewertet (lokale Pruefung gegen ein
# Temp-Verzeichnis). Ohne CHECKIT_GATE_TEST=1 werden sie ignoriert; sshd gibt bei erzwungenem Befehl keine Umgebung des
# Clients weiter. Im Betrieb gelten die festen Pfade unten.
#
# Geheimnisse: kein "set -x"; es wird nichts aus Schluesseln, der Umgebungsdatei der Anwendung oder dem Environment
# ausgegeben (Journalzeilen mit password/passwort/secret/token werden ab dem Stichwort maskiert).
set -euo pipefail
umask 022
PATH=/usr/bin:/bin
export PATH

# --- Feste Pfade und Grenzen (siehe deployment/server/README.md) --------------------------------------------------
ROOT="/opt/checkit"
SUDO="/usr/bin/sudo"
SYSTEMCTL="/usr/bin/systemctl"
CURL="/usr/bin/curl"
UNIT_FILE="/etc/systemd/system/checkit.service"
HEALTH_PORT="8080"
HEALTH_WAIT=90
ROLLBACK_WAIT=60
MIN_BYTES=$((10 * 1024 * 1024))
MAX_BYTES=$((200 * 1024 * 1024))
STREAM_TIMEOUT=900

TEST_MODE=0
if [ "${CHECKIT_GATE_TEST:-}" = "1" ]; then
  TEST_MODE=1
  ROOT="${CHECKIT_GATE_ROOT:-${ROOT}}"
  SUDO="${CHECKIT_GATE_SUDO:-${SUDO}}"
  SYSTEMCTL="${CHECKIT_GATE_SYSTEMCTL:-${SYSTEMCTL}}"
  CURL="${CHECKIT_GATE_CURL:-${CURL}}"
  UNIT_FILE="${CHECKIT_GATE_UNIT_FILE:-${UNIT_FILE}}"
  HEALTH_PORT="${CHECKIT_GATE_HEALTH_PORT:-${HEALTH_PORT}}"
  HEALTH_WAIT="${CHECKIT_GATE_HEALTH_WAIT:-${HEALTH_WAIT}}"
  ROLLBACK_WAIT="${CHECKIT_GATE_ROLLBACK_WAIT:-${ROLLBACK_WAIT}}"
  MIN_BYTES="${CHECKIT_GATE_MIN_BYTES:-${MIN_BYTES}}"
  MAX_BYTES="${CHECKIT_GATE_MAX_BYTES:-${MAX_BYTES}}"
  PATH="${PATH}:${CHECKIT_GATE_PATH_EXTRA:-}"
fi
readonly ROOT SUDO SYSTEMCTL CURL UNIT_FILE HEALTH_PORT HEALTH_WAIT ROLLBACK_WAIT MIN_BYTES MAX_BYTES STREAM_TIMEOUT TEST_MODE

readonly RELEASES_DIR="${ROOT}/releases"
readonly CURRENT_LINK="${ROOT}/current.jar"
readonly CURRENT_LINK_NEW="${ROOT}/current.jar.new"
readonly LOCK_FILE="${ROOT}/.deploy.lock"
readonly KEEP_RELEASES=3
readonly EXPECTED_MAIN_CLASS="de.oopexpert.checkit.bootstrap.Main"
readonly STATUS_RE='^status$'
readonly UPLOAD_RE='^upload ([0-9]+\.[0-9]+\.[0-9]+) ([0-9]{1,12})$'
readonly ACTIVATE_RE='^activate ([0-9]+\.[0-9]+\.[0-9]+)$'
readonly RELEASE_FILE_RE='^checkit-[0-9]+\.[0-9]+\.[0-9]+\.jar$'
readonly MAX_COMMAND_LENGTH=64

log() { echo "[checkit-deploy-gate] $*"; }
die() { echo "FEHLER: $*" >&2; exit 1; }
reject() {
  echo "FEHLER: Befehl abgelehnt. Erlaubt sind nur: status | upload <X.Y.Z> <bytes> | activate <X.Y.Z>" >&2
  [ -z "${1:-}" ] || echo "         Grund: $1" >&2
  exit 2
}

# Maskiert alles ab einem Stichwort, das ein Geheimnis ankuendigen koennte (Journal-Ausschnitt)
mask() {
  sed -E 's/(password|passwort|secret|token).*/\1 *** (Rest der Zeile maskiert)/I'
}

# --- Hilfsfunktionen -------------------------------------------------------------------------------------------------
acquire_lock() {
  if ! command -v flock >/dev/null 2>&1; then
    if [ "${TEST_MODE}" -eq 1 ]; then
      echo "HINWEIS (Testmodus): flock fehlt, die Sperre wird uebersprungen." >&2
      return 0
    fi
    die "flock fehlt (Paket util-linux): ohne Sperre wird nicht ausgeliefert."
  fi
  exec 9>>"${LOCK_FILE}" || die "Sperrdatei ${LOCK_FILE} nicht beschreibbar."
  flock -n 9 || die "Eine andere Auslieferung laeuft bereits (Sperre ${LOCK_FILE})."
}

# Gesund = /api/health antwortet (HTTP 200) mit "status":"ok" (bei Gesamtstatus nicht ok antwortet der Server mit 503)
health_ok() {
  local body
  body="$("${CURL}" -fsS --max-time 3 "http://127.0.0.1:${HEALTH_PORT}/api/health" 2>/dev/null)" || return 1
  printf '%s' "${body}" | grep -Eq '"status" *: *"ok"'
}

# Wartet bis zu $1 Sekunden (Takt 2 s) auf Gesundheit
wait_healthy() {
  local seconds="$1" attempts i
  attempts=$(( seconds / 2 ))
  [ "${attempts}" -ge 1 ] || attempts=1
  for ((i = 0; i < attempts; i++)); do
    if health_ok; then
      return 0
    fi
    sleep 2
  done
  return 1
}

# Aktuelles Symlink-Ziel (leer, wenn es fehlt)
current_target() {
  readlink "${CURRENT_LINK}" 2>/dev/null || true
}

# Schaltet current.jar atomar auf $1 und startet den Dienst neu (Pfad wurde vorher aus einer geprueften Version gebaut)
switch_and_restart() {
  local link_target="$1"
  ln -sfn -- "${link_target}" "${CURRENT_LINK_NEW}" \
    && mv -fT -- "${CURRENT_LINK_NEW}" "${CURRENT_LINK}" \
    && "${SUDO}" -n /usr/bin/systemctl restart checkit
}

print_journal() {
  echo "--- Dienststatus und Journal (letzte 30 Zeilen, Geheimnisse maskiert) ---"
  { "${SYSTEMCTL}" is-active checkit 2>&1 || true; "${SUDO}" -n /usr/bin/journalctl -u checkit -n 30 --no-pager 2>&1 || true; } | mask
  echo "--- Ende Journal ---"
}

# --- Jar pruefen (Argument: Datei) -----------------------------------------------------------------------------------
readonly PY_ZIP='import sys, zipfile
try:
    z = zipfile.ZipFile(sys.argv[2])
    if sys.argv[1] == "manifest":
        sys.stdout.write(z.read("META-INF/MANIFEST.MF").decode("utf-8", "replace"))
    else:
        sys.stdout.write("\n".join(z.namelist()) + "\n")
except Exception:
    sys.exit(1)'

jar_manifest() {
  if command -v unzip >/dev/null 2>&1; then
    unzip -p "$1" META-INF/MANIFEST.MF 2>/dev/null
  else
    python3 -c "${PY_ZIP}" manifest "$1" 2>/dev/null
  fi
}

jar_entries() {
  if command -v unzip >/dev/null 2>&1; then
    unzip -Z1 "$1" 2>/dev/null
  else
    python3 -c "${PY_ZIP}" entries "$1" 2>/dev/null
  fi
}

# Gibt Probleme auf stderr aus; Rueckgabewert 0 = Jar plausibel
verify_jar() {
  local file="$1" magic manifest unfolded main_class entries problems=0
  magic="$(head -c 2 -- "${file}" 2>/dev/null || true)"
  if [ "${magic}" != "PK" ]; then
    echo "  - keine Zip-Kennung (PK) am Dateianfang" >&2
    return 1
  fi
  if ! command -v unzip >/dev/null 2>&1 && ! command -v python3 >/dev/null 2>&1; then
    echo "  - weder unzip noch python3 auf dem Server: Jar kann nicht geprueft werden (apt install unzip)" >&2
    return 1
  fi
  manifest="$(jar_manifest "${file}" || true)"
  if [ -z "${manifest}" ]; then
    echo "  - META-INF/MANIFEST.MF fehlt oder die Datei ist kein lesbares Jar" >&2
    problems=1
  else
    # Manifest-Zeilen werden bei 72 Bytes umgebrochen (Folgezeile beginnt mit einem Leerzeichen)
    unfolded="$(printf '%s' "${manifest}" | tr -d '\r' | sed -e ':a' -e 'N' -e '$!ba' -e 's/\n //g')"
    main_class="$(printf '%s\n' "${unfolded}" | sed -n 's/^Main-Class:[[:space:]]*\([^[:space:]]*\)[[:space:]]*$/\1/p' | head -n 1)"
    if [ -z "${main_class}" ]; then
      echo "  - Main-Class fehlt im Manifest" >&2
      problems=1
    elif [ "${main_class}" != "${EXPECTED_MAIN_CLASS}" ]; then
      echo "  - Main-Class ist '${main_class}', erwartet '${EXPECTED_MAIN_CLASS}'" >&2
      problems=1
    fi
  fi
  entries="$(jar_entries "${file}" || true)"
  if ! grep -qx 'static/index.html' <<< "${entries}"; then
    echo "  - static/index.html fehlt (Frontend nicht im Jar)" >&2
    problems=1
  fi
  [ "${problems}" -eq 0 ]
}

# --- Befehl status ---------------------------------------------------------------------------------------------------
cmd_status() {
  local current service ok=1 setup=1

  current="$(current_target)"
  echo "current=${current}"
  if [ -z "${current}" ]; then
    echo "FEHLER: ${CURRENT_LINK} fehlt (noch keine Auslieferung oder Symlink entfernt)." >&2
    ok=0
  fi

  service="$("${SYSTEMCTL}" is-active checkit 2>/dev/null || true)"
  echo "service=${service:-unbekannt}"
  if [ "${service}" != "active" ]; then
    echo "FEHLER: Dienst checkit ist nicht aktiv (systemctl is-active: ${service:-keine Ausgabe})." >&2
    ok=0
  fi

  if health_ok; then
    echo "health=ok"
  else
    echo "health=fehlt"
    echo "FEHLER: http://127.0.0.1:${HEALTH_PORT}/api/health meldet nicht \"status\":\"ok\"." >&2
    ok=0
  fi

  if [ -d "${RELEASES_DIR}" ] && [ -w "${RELEASES_DIR}" ] && [ -w "${ROOT}" ] && [ -f "${UNIT_FILE}" ]; then
    echo "directories=ok"
  else
    echo "directories=fehlt"
    echo "FEHLER: ${RELEASES_DIR} oder ${ROOT} nicht beschreibbar bzw. ${UNIT_FILE} fehlt (server-setup.sh erneut ausfuehren)." >&2
    ok=0
    setup=0
  fi

  if "${SUDO}" -n -l /usr/bin/systemctl restart checkit >/dev/null 2>&1; then
    echo "sudo_restart=ok"
  else
    echo "sudo_restart=fehlt"
    echo "FEHLER: sudo-Regel fuer 'systemctl restart checkit' fehlt (server-setup.sh erneut ausfuehren)." >&2
    ok=0
    setup=0
  fi

  if "${SUDO}" -n -l /usr/bin/journalctl -u checkit -n 30 --no-pager >/dev/null 2>&1; then
    echo "sudo_journal=ok"
  else
    echo "sudo_journal=fehlt"
    echo "FEHLER: sudo-Regel fuer 'journalctl -u checkit -n 30 --no-pager' fehlt (server-setup.sh erneut ausfuehren)." >&2
    ok=0
    setup=0
  fi

  if [ "${setup}" -eq 1 ]; then
    echo "setup=ok"
  else
    echo "setup=fehlt"
  fi
  [ "${ok}" -eq 1 ]
}

# --- Befehl upload ---------------------------------------------------------------------------------------------------
part_to_remove=""
remove_part() {
  if [ -n "${part_to_remove}" ]; then
    rm -f -- "${part_to_remove}"
  fi
}

cmd_upload() {
  local version="$1" bytes_text="$2" bytes jar_name part_file final_file received active
  bytes=$((10#${bytes_text}))
  jar_name="checkit-${version}.jar"
  part_file="${RELEASES_DIR}/.${jar_name}.part"
  final_file="${RELEASES_DIR}/${jar_name}"

  if [ "${bytes}" -le "${MIN_BYTES}" ]; then
    die "Angekuendigte Groesse ${bytes} Bytes ist zu klein (erwartet mehr als ${MIN_BYTES} Bytes)."
  fi
  if [ "${bytes}" -gt "${MAX_BYTES}" ]; then
    die "Angekuendigte Groesse ${bytes} Bytes ist zu gross (hoechstens ${MAX_BYTES} Bytes)."
  fi
  [ -d "${RELEASES_DIR}" ] && [ -w "${RELEASES_DIR}" ] || die "${RELEASES_DIR} fehlt oder ist nicht beschreibbar."

  acquire_lock
  active="$(current_target)"
  if [ "${active}" = "${final_file}" ]; then
    die "Version ${version} ist bereits aktiv und wird nicht ueberschrieben."
  fi

  part_to_remove="${part_file}"
  trap remove_part EXIT
  rm -f -- "${part_file}"

  log "Lese ${bytes} Bytes von stdin nach ${part_file} ..."
  if command -v timeout >/dev/null 2>&1; then
    timeout "${STREAM_TIMEOUT}" head -c "${bytes}" > "${part_file}" || true
  else
    head -c "${bytes}" > "${part_file}" || true
  fi
  received="$(wc -c < "${part_file}" | tr -d '[:space:]')"
  [ "${received}" = "${bytes}" ] || die "Datenstrom unvollstaendig (empfangen ${received} von ${bytes} Bytes)."

  if ! verify_jar "${part_file}"; then
    die "Jar ungueltig (siehe oben); ${jar_name} wurde nicht abgelegt."
  fi

  chmod 0644 -- "${part_file}"
  mv -fT -- "${part_file}" "${final_file}"
  part_to_remove=""
  log "Abgelegt: ${final_file} (${bytes} Bytes, Main-Class und static/index.html vorhanden)."
}

# --- Befehl activate -------------------------------------------------------------------------------------------------
cleanup_releases() {
  local previous="$1" current f path
  current="$(current_target)"
  while IFS= read -r f; do
    path="${RELEASES_DIR}/${f}"
    if [ "${path}" = "${current}" ] || [ "${path}" = "${previous}" ]; then
      continue
    fi
    if [ -f "${path}" ] && [ ! -L "${path}" ]; then
      rm -f -- "${path}" && echo "geloescht: ${f}"
    fi
  done < <(ls -1t -- "${RELEASES_DIR}" 2>/dev/null | grep -E "${RELEASE_FILE_RE}" | tail -n +$(( KEEP_RELEASES + 1 )) || true)
  return 0
}

cmd_activate() {
  local version="$1" jar_name target current previous="" healthy=0 switched=0
  jar_name="checkit-${version}.jar"
  target="${RELEASES_DIR}/${jar_name}"

  [ -f "${target}" ] && [ ! -L "${target}" ] || die "${target} existiert nicht (zuerst 'upload ${version} <bytes>')."

  acquire_lock
  current="$(current_target)"
  if [ -n "${current}" ]; then
    if [ "${current%/*}" = "${RELEASES_DIR}" ] && [[ "${current##*/}" =~ ${RELEASE_FILE_RE} ]]; then
      previous="${current}"
      log "Bisherige Version: $(basename -- "${previous}")"
    else
      echo "WARNUNG: Unerwartetes Ziel von ${CURRENT_LINK}: Rollback nicht moeglich." >&2
    fi
  else
    log "Erste Auslieferung: kein Rollback-Ziel vorhanden."
  fi

  if [ "${previous}" = "${target}" ]; then
    log "Version ${version} ist bereits aktiv: kein Neustart, pruefe nur die Gesundheit."
    if wait_healthy "${HEALTH_WAIT}"; then
      log "Gesund."
      return 0
    fi
    echo "FEHLER: Version ${version} ist aktiv, aber nicht gesund."
    print_journal
    return 1
  fi

  log "Schalte ${CURRENT_LINK} auf ${jar_name} um und starte checkit neu ..."
  if switch_and_restart "${target}"; then
    switched=1
    log "Warte bis zu ${HEALTH_WAIT} s auf /api/health ..."
    if wait_healthy "${HEALTH_WAIT}"; then
      healthy=1
    fi
  fi

  if [ "${healthy}" -ne 1 ]; then
    echo
    if [ "${switched}" -eq 1 ]; then
      echo "FEHLER: Die neue Version wurde nicht gesund."
    else
      echo "FEHLER: Umschalten oder Neustart sind fehlgeschlagen."
    fi
    print_journal
    if [ -n "${previous}" ]; then
      log "Rollback auf $(basename -- "${previous}") ..."
      if switch_and_restart "${previous}" && wait_healthy "${ROLLBACK_WAIT}"; then
        echo "Rollback erfolgreich: $(basename -- "${previous}") laeuft wieder."
      else
        echo "WARNUNG: Auch die vorige Version ist nicht gesund. Pruefen: sudo systemctl status checkit; sudo journalctl -u checkit -n 100"
      fi
    else
      echo "Erste Auslieferung: kein Rollback-Ziel. Pruefen auf dem Server: sudo systemctl status checkit"
    fi
    return 1
  fi

  log "Version ${version} ist aktiv und gesund."
  cleanup_releases "${previous}"
  return 0
}

# --- Eingabe pruefen und verteilen -----------------------------------------------------------------------------------
original_command="${SSH_ORIGINAL_COMMAND:-}"
[ -n "${original_command}" ] || reject "Kein Befehl (eine Anmeldung mit Shell ist mit diesem Schluessel nicht moeglich)."
[ "${#original_command}" -le "${MAX_COMMAND_LENGTH}" ] || reject "Befehl zu lang."

if [[ "${original_command}" =~ ${STATUS_RE} ]]; then
  exec </dev/null
  cmd_status
elif [[ "${original_command}" =~ ${UPLOAD_RE} ]]; then
  cmd_upload "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}"
elif [[ "${original_command}" =~ ${ACTIVATE_RE} ]]; then
  exec </dev/null
  cmd_activate "${BASH_REMATCH[1]}"
else
  reject "Befehl entspricht keinem erlaubten Muster."
fi
