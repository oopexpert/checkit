#!/usr/bin/env bash
# Liefert eine CheckIt-Version vom Linux-Runner (GitHub Actions) auf den Strato-Server aus.
# Gegenstueck zu scripts/deploy/deploy.ps1 (Handweg von Windows aus, Benutzer oopexpert mit sudo). Dieses Skript meldet sich
# als Benutzer "checkit" mit dem Deploy-Schluessel an. Der Schluessel darf auf dem Server KEINE Shell starten: in
# authorized_keys steht restrict,command="/usr/local/sbin/checkit-deploy-gate" (deployment/server/server-setup.sh,
# Programm deployment/server/checkit-deploy-gate.sh). Das Gate kennt nur drei Befehle, deshalb gibt es hier keine freien
# Remote-Befehle und kein scp; der Jar-Upload laeuft als Datenstrom ueber stdin des Befehls "upload".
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
#   DEPLOY_HEALTH_PORT           nur noch zur Kompatibilitaet akzeptiert: das Gate prueft fest 127.0.0.1:8080 (hinter Caddy);
#                                ein abweichender Wert wird gemeldet, aber nicht an den Server gegeben
#   DEPLOY_HEALTH_WAIT_SECONDS   wie oben: das Gate wartet fest 90 s auf /api/health nach dem Neustart
#
# Ablauf: Artefakt pruefen (Name, Groesse > 10 MB, Main-Class, static/index.html) ->
#   1. ssh ... status                       Vorabpruefung (Einrichtung, sudo-Regeln, aktives Release)
#   2. ssh ... upload <version> <bytes> < jar   Jar als Datenstrom; das Gate prueft und legt atomar ab
#   3. ssh ... activate <version>           Symlink umschalten, Neustart, Gesundheit, bei Fehler Journal und Rollback,
#                                           bei Erfolg Aufraeumen (letzte 3 Releases plus aktuelle und vorige Version)
# Die Ausgabe des Gate wird durchgereicht, sein Exit-Code uebernommen. Ist die Version schon aktiv, entfaellt der Upload
# (activate prueft dann nur die Gesundheit).
#
# Geheimnisse: kein "set -x"; es wird nichts aus dem Schluessel, der Umgebungsdatei der Anwendung oder dem Environment
# ausgegeben. Werte, die in Remote-Befehle eingehen, werden vorher gegen ^[0-9]+\.[0-9]+\.[0-9]+$ bzw. ^[0-9]+$ geprueft.
set -euo pipefail

readonly DEPLOY_HOST="${DEPLOY_HOST:-h2738179.stratoserver.net}"
readonly DEPLOY_USER="${DEPLOY_USER:-checkit}"
readonly DEPLOY_SSH_PORT="${DEPLOY_SSH_PORT:-22}"
readonly DEPLOY_SSH_KEY_FILE="${DEPLOY_SSH_KEY_FILE:-}"
readonly DEPLOY_KNOWN_HOSTS_FILE="${DEPLOY_KNOWN_HOSTS_FILE:-}"
readonly HEALTH_PORT="${DEPLOY_HEALTH_PORT:-8080}"
readonly HEALTH_WAIT_SECONDS="${DEPLOY_HEALTH_WAIT_SECONDS:-90}"

# Server-Layout und feste Werte des Gate (siehe deployment/server/README.md)
readonly RELEASES_DIR="/opt/checkit/releases"
readonly CURRENT_LINK="/opt/checkit/current.jar"
readonly GATE_PATH="/usr/local/sbin/checkit-deploy-gate"
readonly GATE_HEALTH_PORT="8080"
readonly GATE_HEALTH_WAIT_SECONDS="90"
readonly KEEP_RELEASES=3
readonly MIN_JAR_BYTES=$((10 * 1024 * 1024))
readonly EXPECTED_MAIN_CLASS="de.oopexpert.checkit.bootstrap.Main"
readonly SAFE_PATTERN='^[0-9A-Za-z.-]+$'
readonly VERSION_PATTERN='^[0-9]+\.[0-9]+\.[0-9]+$'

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
[[ "${jar_name}" =~ ${SAFE_PATTERN} ]] || die "Ungueltiger Jar-Name."

# --- 1. Artefakt lokal pruefen ----------------------------------------------------------------------------------
[ -f "${jar_path}" ] || die "Datei nicht gefunden: ${jar_path}"
[ "$(basename -- "${jar_path}")" = "${jar_name}" ] \
  || die "Dateiname '$(basename -- "${jar_path}")' passt nicht zur Version (erwartet ${jar_name})."
jar_bytes="$(wc -c < "${jar_path}" | tr -d '[:space:]')"
[[ "${jar_bytes}" =~ ^[0-9]{1,12}$ ]] || die "Ungueltige Dateigroesse '${jar_bytes}'."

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
  if ! grep -qx 'static/index.html' <<< "${jar_listing}"; then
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

if [ "${HEALTH_PORT}" != "${GATE_HEALTH_PORT}" ] || [ "${HEALTH_WAIT_SECONDS}" != "${GATE_HEALTH_WAIT_SECONDS}" ]; then
  echo "WARNUNG: DEPLOY_HEALTH_PORT und DEPLOY_HEALTH_WAIT_SECONDS werden nicht an den Server gegeben (das Gate prueft fest" >&2
  echo "         127.0.0.1:${GATE_HEALTH_PORT} und wartet ${GATE_HEALTH_WAIT_SECONDS} s); die abweichenden Werte haben keine Wirkung." >&2
fi

# --- SSH-Optionen -----------------------------------------------------------------------------------------------
ssh_common=(
  -T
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
  echo "     ssh -T: BatchMode=yes, StrictHostKeyChecking=yes, nur der Host-Schluessel aus der known_hosts-Datei (ed25519), IdentitiesOnly=yes"
  echo "     Der Schluessel fuehrt auf dem Server nur ${GATE_PATH} aus (erzwungener Befehl); kein scp, keine freien Befehle."
  echo "  2. ssh ... status"
  echo "     Vorabpruefung: ${RELEASES_DIR} beschreibbar, Unit vorhanden, beide sudo-Regeln erlaubt; bisheriges Ziel von ${CURRENT_LINK}"
  echo "     (Dienst oder Gesundheit vor der Auslieferung nicht in Ordnung ist nur ein Hinweis, die Einrichtung muss stimmen)"
  echo "  3. ssh ... upload ${version} ${jar_bytes} < ${jar_name}   (entfaellt, wenn ${version} schon aktiv ist)"
  echo "     Datenstrom ueber stdin: genau ${jar_bytes} Bytes nach ${RELEASES_DIR}/.${jar_name}.part; Groesse, Zip-Kennung, Main-Class und"
  echo "     static/index.html pruefen; atomar nach ${target} umbenennen (bei Fehler wird die .part-Datei geloescht)"
  echo "  4. ssh ... activate ${version}"
  echo "     Symlink atomar umschalten: ln -sfn ${target} ${CURRENT_LINK}.new; mv -T ${CURRENT_LINK}.new ${CURRENT_LINK};"
  echo "     sudo -n /usr/bin/systemctl restart checkit; bis zu ${GATE_HEALTH_WAIT_SECONDS} s auf http://127.0.0.1:${GATE_HEALTH_PORT}/api/health warten (\"status\":\"ok\")"
  echo "  5. Fehlschlag: sudo -n /usr/bin/journalctl -u checkit -n 30 --no-pager (Geheimnisse maskiert) auf stdout, Rollback auf das vorige"
  echo "     Ziel mit Neustart und Gesundheitspruefung, Exit-Code 1"
  echo "  6. Erfolg: Releases ausser den letzten ${KEEP_RELEASES} (und aktueller/voriger Version) loeschen (nur checkit-X.Y.Z.jar in releases/)"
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

# Ruft das Gate auf dem Server auf. $1 ist der gesamte Gate-Befehl (nur aus den oben geprueften Werten gebaut); stdin
# gehoert dem Aufrufer (Jar-Datenstrom bei "upload", sonst /dev/null).
gate() {
  ssh "${ssh_common[@]}" -p "${DEPLOY_SSH_PORT}" "${DEPLOY_USER}@${DEPLOY_HOST}" "$1"
}

# --- 2. Vorabpruefung -------------------------------------------------------------------------------------------
log "Verbinde mit ${DEPLOY_USER}@${DEPLOY_HOST} und pruefe die Server-Einrichtung (status) ..."
status_rc=0
status_output="$(gate "status" </dev/null)" || status_rc=$?
if ! grep -qx 'setup=ok' <<< "${status_output}"; then
  echo "${status_output}"
  die "Vorabpruefung auf dem Server fehlgeschlagen (Exit-Code ${status_rc}: Verbindung, Host-Schluessel, Gate nicht installiert oder Einrichtung unvollstaendig; siehe Meldung oben). Gegebenenfalls scripts\\deploy\\server-setup.ps1 ausfuehren."
fi
if [ "${status_rc}" -ne 0 ]; then
  log "HINWEIS: Der Dienst ist vor dieser Auslieferung nicht vollstaendig in Ordnung (siehe Meldungen oben); die Einrichtung stimmt, die Auslieferung geht weiter."
fi

current="$(printf '%s\n' "${status_output}" | sed -n 's/^current=//p' | head -n 1)"
if [ -n "${current}" ]; then
  log "Bisheriges Ziel: $(basename -- "${current}")"
else
  log "Erste Auslieferung: kein Rollback-Ziel vorhanden."
fi

# --- 3. Upload --------------------------------------------------------------------------------------------------
if [ -n "${current}" ] && [ "$(basename -- "${current}")" = "${jar_name}" ]; then
  log "Version ${version} ist bereits aktiv (${target}): kein Upload, kein Neustart; das Gate prueft nur die Gesundheit."
else
  log "Lade ${jar_name} (${jar_bytes} Bytes) als Datenstrom hoch (upload) ..."
  upload_rc=0
  gate "upload ${version} ${jar_bytes}" < "${jar_path}" || upload_rc=$?
  if [ "${upload_rc}" -ne 0 ]; then
    echo "FEHLER: Upload fehlgeschlagen (Exit-Code ${upload_rc}); siehe Meldung des Gate oben." >&2
    exit "${upload_rc}"
  fi
fi

# --- 4. Aktivieren (Umschalten, Neustart, Gesundheit, Rollback, Aufraeumen: alles im Gate) -----------------------
log "Aktiviere ${version} (activate) ..."
activate_rc=0
gate "activate ${version}" </dev/null || activate_rc=$?
if [ "${activate_rc}" -ne 0 ]; then
  echo "FEHLER: Aktivierung fehlgeschlagen (Exit-Code ${activate_rc}); siehe Ausgabe des Gate oben (Journal, Rollback)." >&2
  exit "${activate_rc}"
fi

echo
echo "Auslieferung erfolgreich."
echo "  Version:  ${version}"
echo "  Server:   ${DEPLOY_HOST}"
if [ -n "${current}" ] && [ "$(basename -- "${current}")" != "${jar_name}" ]; then
  echo "  Rollback: Symlink ${CURRENT_LINK} zurueck auf ${current} (oder Workflow Deploy mit der alten Version)"
fi
