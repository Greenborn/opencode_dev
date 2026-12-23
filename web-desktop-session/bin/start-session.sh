#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")/.." && pwd)"
cd "$APP_DIR"

SESSION_NAME=""
RAW_ARGS=("$@")
ARGS=()
i=0
while [ "$i" -lt "${#RAW_ARGS[@]}" ]; do
  arg="${RAW_ARGS[$i]}"
  case "$arg" in
    --session)
      if [ $((i + 1)) -ge "${#RAW_ARGS[@]}" ]; then
        printf 'error: falta el nombre después de --session\n' >&2
        exit 2
      fi
      SESSION_NAME="${RAW_ARGS[$((i + 1))]}"
      i=$((i + 2))
      ;;
    --session=*)
      SESSION_NAME="${arg#*=}"
      i=$((i + 1))
      ;;
    *)
      ARGS+=("$arg")
      i=$((i + 1))
      ;;
  esac
done
set -- "${ARGS[@]}"

if [ -n "$SESSION_NAME" ]; then
  if ! [[ "$SESSION_NAME" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]]; then
    printf 'error: nombre de sesión inválido: %s\n' "$SESSION_NAME" >&2
    exit 2
  fi
  SESSION_DIR="$APP_DIR/.emuladores/sessions/$SESSION_NAME"
  CONFIG="${CONFIG:-$SESSION_DIR/config.json}"
  RUN_DIR="${RUN_DIR:-$SESSION_DIR/run}"
else
  CONFIG="${CONFIG:-$APP_DIR/config.json}"
  RUN_DIR="${RUN_DIR:-$APP_DIR/.run}"
fi
case "$CONFIG" in
  /*) ;;
  *) CONFIG="$APP_DIR/$CONFIG" ;;
esac
EXAMPLE="$APP_DIR/config.example.json"
PID_FILE="$RUN_DIR/pids"
NOVNC_MIN_VERSION="1.3"

CLEANUP_DONE=0

log()  { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
err()  { printf '[%s] error: %s\n' "$(date +%H:%M:%S)" "$*" >&2; }
usage() {
  cat <<'EOF'
Uso: ./start-session.sh [start] [--no-browser]
     ./start-session.sh stop
     ./start-session.sh status
     ./start-session.sh [--session <nombre>] start|stop|status [--no-browser]

Opciones:
  --session <nombre>   Opera sobre una sesión con nombre en
                       .emuladores/sessions/<nombre>/ (config.json, .run,
                       logs y PIDs propios). Sin esta opción usa config.json
                       y .run/ como siempre.

Variables:
  CONFIG=/ruta/config.json   Ruta alternativa de configuración.
  RUN_DIR=/ruta             Directorio de runtime/PIDs alternativo.
EOF
}

json_get() {
  node -e '
    const fs = require("fs");
    const cfg = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    let value = cfg;
    for (const key of process.argv[2].split(".")) {
      if (value == null) break;
      value = value[key];
    }
    if (value === undefined || value === null) process.exit(3);
    process.stdout.write(Array.isArray(value) ? value.join("\n") : String(value));
  ' "$CONFIG" "$1"
}

get() {
  local value
  value="$(json_get "$1")" || value="$2"
  printf '%s' "$value"
}

pid_starttime() {
  sed 's/^[^)]*) //' "/proc/$1/stat" 2>/dev/null | awk '{print $20}'
}

alive_verified() {
  local pid="$1" starttime="$2"
  [ -n "$pid" ] && [ -n "$starttime" ] || return 1
  [ -d "/proc/$pid" ] || return 1
  [ "$(pid_starttime "$pid")" = "$starttime" ]
}

add_pid() {
  printf '%s %s %s\n' "$1" "$2" "$(pid_starttime "$2")" >> "$PID_FILE"
}

session_alive() {
  [ -f "$PID_FILE" ] || return 1
  local label pid starttime
  while read -r label pid starttime; do
    if alive_verified "$pid" "$starttime"; then
      return 0
    fi
  done < "$PID_FILE"
  return 1
}

port_open() {
  (exec 3<>"/dev/tcp/$1/$2") >/dev/null 2>&1
}

wait_port() {
  local host="$1" port="$2" timeout="$3" i
  for ((i = 0; i < timeout * 5; i++)); do
    port_open "$host" "$port" && return 0
    sleep 0.2
  done
  return 1
}

wait_x_socket() {
  local display="$1" timeout="$2" i
  for ((i = 0; i < timeout * 5; i++)); do
    [ -S "/tmp/.X11-unix/X$display" ] && return 0
    sleep 0.2
  done
  return 1
}

wait_path() {
  local path="$1" timeout="$2" i
  for ((i = 0; i < timeout * 5; i++)); do
    [ -S "$path" ] && return 0
    sleep 0.2
  done
  return 1
}

x_display_active() {
  node -e '
    const net = require("node:net");
    const socket = net.connect(process.argv[1]);
    const done = (code) => {
      try { socket.destroy(); } catch {}
      process.exit(code);
    };
    socket.on("connect", () => done(0));
    socket.on("error", () => done(1));
    setTimeout(() => done(1), 500);
  ' "/tmp/.X11-unix/X$1"
}

cleanup_x_display() {
  local display="$1"
  local socket="/tmp/.X11-unix/X$display"
  local lock="/tmp/.X${display}-lock"
  if [ -S "$socket" ] && [ -O "$socket" ] && ! x_display_active "$display"; then
    rm -f "$socket"
    if [ -O "$lock" ]; then
      rm -f "$lock"
    fi
  fi
  return 0
}

session_members() {
  local sid="$1"
  awk -v sid="$sid" '
    {
      line = $0
      sub(/^[^)]*\) /, "", line)
      split(line, f, " ")
      if (f[1] != "Z" && f[4] == sid) {
        name = FILENAME
        sub(/^\/proc\//, "", name)
        sub(/\/stat$/, "", name)
        print name
      }
    }
  ' /proc/[0-9]*/stat 2>/dev/null
}

kill_session_members() {
  local sig="$1" sid="$2" member
  while read -r member; do
    [ -n "$member" ] || continue
    kill "-$sig" "$member" 2>/dev/null || true
  done < <(session_members "$sid")
}

any_session_alive() {
  local sids=" $* "
  awk -v sids="$sids" '
    {
      line = $0
      sub(/^[^)]*\) /, "", line)
      split(line, f, " ")
      if (f[1] != "Z" && index(sids, " " f[4] " ") > 0) {
        found = 1
        exit
      }
    }
    END { exit(found ? 0 : 1) }
  ' /proc/[0-9]*/stat 2>/dev/null
}

LAST_PID=""
spawn() {
  local label="$1" logfile="$2"
  shift 2
  setsid "$@" >> "$logfile" 2>&1 &
  LAST_PID=$!
  add_pid "$label" "$LAST_PID"
}

stop_session() {
  local wait_first="${1:-5}"
  [ "$CLEANUP_DONE" = 1 ] && return 0
  CLEANUP_DONE=1
  trap - INT TERM HUP EXIT

  if [ ! -f "$PID_FILE" ]; then
    return 0
  fi

  local entries=()
  mapfile -t entries < "$PID_FILE"
  if [ "${#entries[@]}" -eq 0 ]; then
    rm -f "$PID_FILE" "$RUN_DIR/dbus.sock"
    return 0
  fi

  local i label pid starttime entry
  local -a sids=()
  for entry in "${entries[@]}"; do
    read -r label pid starttime <<< "$entry"
    if alive_verified "$pid" "$starttime"; then
      sids+=("$pid")
    fi
  done

  if [ "${#sids[@]}" -eq 0 ]; then
    rm -f "$PID_FILE" "$RUN_DIR/dbus.sock"
    log "No quedaban procesos de la sesión."
  else
    log "Deteniendo servicios de la sesión…"

    for ((i = ${#sids[@]} - 1; i >= 0; i--)); do
      kill_session_members TERM "${sids[$i]}"
    done

    local deadline=$((SECONDS + wait_first))
    while (( SECONDS < deadline )); do
      any_session_alive "${sids[@]}" || break
      sleep 0.2
    done

    for ((i = ${#entries[@]} - 1; i >= 0; i--)); do
      read -r label pid starttime <<< "${entries[$i]}"
      if alive_verified "$pid" "$starttime"; then
        kill_session_members KILL "$pid"
      fi
    done

    rm -f "$PID_FILE" "$RUN_DIR/dbus.sock"
    log "Sesión detenida."
  fi

  if [ -f "$CONFIG" ]; then
    cleanup_x_display "$(get display 99)"
  fi
}

cmd_status() {
  if session_alive; then
    log "Sesión activa:"
    local label pid starttime
    while read -r label pid starttime; do
      if alive_verified "$pid" "$starttime"; then
        printf '  %-12s pid %s\n' "$label" "$pid"
      fi
    done < "$PID_FILE"
    return 0
  fi
  log "No hay ninguna sesión activa."
  return 1
}

cmd_stop() {
  if [ ! -f "$PID_FILE" ] || ! session_alive; then
    log "No hay ninguna sesión activa."
    rm -f "$PID_FILE"
    return 0
  fi
  stop_session 10
}

cmd_start() {
  local host_display="${DISPLAY:-}"
  local host_wayland="${WAYLAND_DISPLAY:-}"
  local host_runtime_dir="${XDG_RUNTIME_DIR:-}"
  local open_browser_override=""
  local arg
  for arg in "$@"; do
    case "$arg" in
      start) ;;
      --no-browser) open_browser_override="false" ;;
      -h|--help) usage; return 0 ;;
      *) err "Argumento desconocido: $arg"; usage; return 1 ;;
    esac
  done

  if [ ! -f "$CONFIG" ]; then
    if [ -n "$SESSION_NAME" ]; then
      err "No existe $CONFIG. Creá la sesión con: ./emuladores sesion crear $SESSION_NAME"
      return 1
    fi
    if [ -f "$EXAMPLE" ]; then
      cp "$EXAMPLE" "$CONFIG"
      chmod 600 "$CONFIG"
      err "Se creó $CONFIG a partir del ejemplo."
      err "Edita el usuario y la contraseña antes de volver a ejecutar."
      return 1
    fi
    err "No existe $CONFIG"
    return 1
  fi

  if session_alive; then
    err "Ya hay una sesión activa. Usa './start-session.sh stop' primero."
    CLEANUP_DONE=1
    return 1
  fi
  rm -f "$PID_FILE" "$RUN_DIR/xvfb.log" "$RUN_DIR/x11vnc.log" \
        "$RUN_DIR/apps.log" "$RUN_DIR/server.log"

  local display geometry depth vnc_port vnc_host http_port bind
  local novnc_dir start_cmds=() open_browser session_runtime
  display="$(get display 99)"
  geometry="$(get geometry 1600x900)"
  depth="$(get depth 24)"
  vnc_port="$(get vncPort 5971)"
  vnc_host="$(get vncHost 127.0.0.1)"
  http_port="$(get port 8080)"
  bind="$(get bind 127.0.0.1)"
  novnc_dir="$(get novncDir /usr/share/novnc)"
  open_browser="$(get openBrowser true)"
  [ -n "$open_browser_override" ] && open_browser="$open_browser_override"
  mapfile -t start_cmds < <(json_get startCommand || true)
  if [ "${#start_cmds[@]}" -eq 0 ]; then
    start_cmds=("openbox" "xterm")
  fi

  local missing=() cmd
  for cmd in node Xvfb x11vnc; do
    command -v "$cmd" >/dev/null 2>&1 || missing+=("$cmd")
  done
  if ! command -v openbox >/dev/null 2>&1; then
    log "[aviso] openbox no está instalado; la sesión no tendrá gestor de ventanas."
  fi
  if [ "${#missing[@]}" -gt 0 ]; then
    err "Faltan dependencias: ${missing[*]}"
    err "Instálalas con:  sudo apt install xvfb x11vnc novnc"
    return 1
  fi
  if [ ! -f "$novnc_dir/core/rfb.js" ]; then
    err "No se encuentra noVNC en '$novnc_dir' (falta core/rfb.js)."
    err "Instálalo con:  sudo apt install novnc"
    err "O ajusta 'novncDir' en config.json."
    return 1
  fi
  if [ ! -f "$APP_DIR/server.js" ] || [ ! -f "$APP_DIR/web/index.html" ]; then
    err "Faltan server.js o web/index.html en $APP_DIR"
    return 1
  fi
  if [ -S "/tmp/.X11-unix/X$display" ]; then
    if x_display_active "$display"; then
      err "El display :$display ya está en uso. Cambia 'display' en config.json."
      return 1
    fi
    if [ -O "/tmp/.X11-unix/X$display" ]; then
      log "Eliminando restos del display :$display inactivo…"
      cleanup_x_display "$display"
    else
      err "Hay restos de ':${display}' de otro usuario en /tmp/.X11-unix."
      return 1
    fi
  fi
  if port_open 127.0.0.1 "$vnc_port"; then
    err "El puerto VNC $vnc_port ya está ocupado."
    return 1
  fi
  local check_host="$bind"
  case "$check_host" in
    0.0.0.0|::) check_host="127.0.0.1" ;;
  esac
  if port_open "$check_host" "$http_port"; then
    err "El puerto HTTP $http_port ya está ocupado."
    return 1
  fi

  mkdir -p "$RUN_DIR"
  chmod 700 "$RUN_DIR"
  : > "$PID_FILE"

  trap 'stop_session 8' INT TERM HUP EXIT

  log "Iniciando Xvfb en :$display (${geometry}x${depth})…"
  spawn xvfb "$RUN_DIR/xvfb.log" \
    Xvfb ":$display" -screen 0 "${geometry}x${depth}" -nolisten tcp -noreset
  if ! wait_x_socket "$display" 10; then
    err "Xvfb no arrancó. Revisa $RUN_DIR/xvfb.log"
    return 1
  fi

  session_runtime="$RUN_DIR/runtime"
  mkdir -p "$session_runtime"
  chmod 700 "$session_runtime"

  local -a session_env=(
    env
    -u WAYLAND_DISPLAY
    -u DBUS_SESSION_BUS_ADDRESS
    -u DBUS_STARTER_ADDRESS
    -u DBUS_STARTER_BUS_TYPE
    -u XDG_SESSION_TYPE
    -u XDG_ACTIVATION_TOKEN
    -u SESSION_MANAGER
    DISPLAY=":$display"
    XDG_RUNTIME_DIR="$session_runtime"
    XDG_SESSION_TYPE=x11
    GDK_BACKEND=x11
    QT_QPA_PLATFORM=xcb
    NO_AT_BRIDGE=0
    QT_ACCESSIBILITY=1
    QT_LINUX_ACCESSIBILITY_ALWAYS_ON=1
  )

  local dbus_addr=""
  if command -v dbus-daemon >/dev/null 2>&1; then
    rm -f "$RUN_DIR/dbus.sock"
    dbus_addr="unix:path=$RUN_DIR/dbus.sock"
    spawn dbus "$RUN_DIR/apps.log" \
      dbus-daemon --session --address="$dbus_addr" --nofork
    if wait_path "$RUN_DIR/dbus.sock" 5; then
      session_env+=(DBUS_SESSION_BUS_ADDRESS="$dbus_addr")
      log "Sesión D-Bus privada iniciada (unix:path=$RUN_DIR/dbus.sock)."
    else
      dbus_addr=""
      log "[aviso] No se pudo iniciar D-Bus privado; apps con instancia única podrían abrirse en el host."
    fi
  else
    log "[aviso] dbus-daemon no está instalado; apps con instancia única podrían abrirse en el host."
  fi

  for cmd in "${start_cmds[@]}"; do
    [ -n "$cmd" ] || continue
    local bin="${cmd%% *}"
    if ! command -v "$bin" >/dev/null 2>&1; then
      log "[aviso] '$bin' no está instalado; se omite: $cmd"
      continue
    fi
    log "Abriendo: $cmd"
    spawn "app" "$RUN_DIR/apps.log" "${session_env[@]}" bash -c "$cmd"
  done

  local clipboard_sync
  clipboard_sync="$(get clipboardSync true)"
  case "$clipboard_sync" in
    false|False|FALSE|0|no|off) clipboard_sync="false" ;;
    *) clipboard_sync="true" ;;
  esac
  if [ "$clipboard_sync" != "false" ]; then
    if [ -z "$host_display" ] && [ -z "$host_wayland" ]; then
      log "[aviso] No se detectó la sesión gráfica principal (DISPLAY/WAYLAND_DISPLAY); el portapapeles no se compartirá."
    elif [ -n "$host_display" ] && [ "${host_display#:}" = "$display" ]; then
      log "[aviso] La sesión principal usa el mismo display ($host_display); el portapapeles no se compartirá."
    else
      local -a clip_cmd=(
        env "DISPLAY=:$display" "XDG_RUNTIME_DIR=$session_runtime"
        node "$APP_DIR/lib/clipboard-sync.js"
          --virtual-display ":$display"
          --interval 400
      )
      if [ -n "$host_display" ]; then
        clip_cmd+=(--host-display "$host_display")
      fi
      if [ -n "$host_wayland" ]; then
        clip_cmd+=(--host-wayland "$host_wayland")
      fi
      if [ -n "$host_runtime_dir" ]; then
        clip_cmd+=(--host-runtime-dir "$host_runtime_dir")
      fi
      log "Compartiendo portapapeles con la sesión principal…"
      spawn clipboard "$RUN_DIR/clipboard.log" "${clip_cmd[@]}"
    fi
  fi

  log "Iniciando x11vnc en 127.0.0.1:$vnc_port…"
  spawn x11vnc "$RUN_DIR/x11vnc.log" \
    x11vnc -display ":$display" -rfbport "$vnc_port" -localhost -nopw \
      -forever -shared -repeat -noxdamage -norc
  if ! wait_port 127.0.0.1 "$vnc_port" 10; then
    err "x11vnc no abrió el puerto $vnc_port. Revisa $RUN_DIR/x11vnc.log"
    return 1
  fi

  log "Iniciando servidor web en $bind:$http_port…"
  spawn server "$RUN_DIR/server.log" \
    "${session_env[@]}" CONFIG="$CONFIG" node "$APP_DIR/server.js"
  local server_pid="$LAST_PID"
  if ! wait_port "$check_host" "$http_port" 10; then
    err "El servidor Node no respondió en el puerto $http_port."
    tail -n 20 "$RUN_DIR/server.log" >&2 || true
    return 1
  fi

  local host_display="$bind"
  case "$bind" in
    0.0.0.0) host_display="127.0.0.1" ;;
    ::) host_display="[::1]" ;;
  esac
  local url="http://$host_display:$http_port/"
  local user
  user="$(node -e '
    const fs = require("fs");
    const cfg = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const list = Array.isArray(cfg.users) ? cfg.users : [];
    if (list.length && list[0] && list[0].user) process.stdout.write(String(list[0].user));
    else if (cfg.user) process.stdout.write(String(cfg.user));
  ' "$CONFIG" 2>/dev/null || true)"

  printf '\n'
  log "Sesión lista: $url"
  log "Usuario: ${user:-ver config.json}   (contraseña: config.json)"
  log "Display :$display   VNC 127.0.0.1:$vnc_port   Node PID $server_pid"
  log "Ctrl+C para detener la sesión."

  if [ "$open_browser" = "true" ] && [ -n "${DISPLAY:-}" ] \
     && command -v xdg-open >/dev/null 2>&1; then
    log "Abriendo el navegador…"
    (xdg-open "$url" >/dev/null 2>&1 &) || true
  fi

  wait "$server_pid" 2>/dev/null || true
}

case "${1:-start}" in
  start|--no-browser) cmd_start "$@" ;;
  stop) cmd_stop ;;
  status) cmd_status ;;
  -h|--help|help) usage ;;
  *) usage; exit 1 ;;
esac
