#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")/.." && pwd)"
EMU_DIR="$APP_DIR/.emuladores"
WAYDROID_DIR="$EMU_DIR/waydroid"
WAYDROID_USER_DIR="$EMU_DIR/waydroid-user"
SYSTEM_WAYDROID="/var/lib/waydroid"
SYSTEM_WAYDROID_USER="$HOME/.local/share/waydroid"
BINDER_NODES=(/dev/anbox-binder /dev/anbox-vndbinder /dev/anbox-hwbinder)

PACKAGES=(xvfb x11vnc novnc openbox xterm weston x11-utils imagemagick python3-gi gir1.2-atspi-2.0 xclip wl-clipboard)
WAYDROID_PACKAGES=(waydroid/trixie-backports python3-gbinder/trixie-backports)

SUDO=()
if [ "$(id -u)" -ne 0 ]; then
  SUDO=(sudo)
fi

log() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
warn() { printf '[%s] aviso: %s\n' "$(date +%H:%M:%S)" "$*" >&2; }

link_dir() {
  local system_path="$1"
  local local_path="$2"
  local label="$3"
  local as_root="$4"
  local runner=()
  if [ "$as_root" = "1" ]; then
    runner=("${SUDO[@]}")
  fi

  if [ -L "$system_path" ]; then
    local current
    current="$(readlink -f "$system_path" || true)"
    if [ "$current" = "$local_path" ]; then
      log "$label ya usa $local_path"
      return
    fi
    log "$label apunta a $current; redirigiendo a $local_path"
    "${runner[@]}" rm -f "$system_path"
    "${runner[@]}" ln -s "$local_path" "$system_path"
    return
  fi

  if [ -d "$system_path" ]; then
    if [ -z "$(ls -A "$system_path" 2>/dev/null)" ]; then
      "${runner[@]}" rmdir "$system_path"
      "${runner[@]}" ln -s "$local_path" "$system_path"
      log "$label enlazado a $local_path"
      return
    fi
    if [ -z "$(ls -A "$local_path" 2>/dev/null)" ]; then
      log "Migrando $system_path -> $local_path ..."
      "${SUDO[@]}" cp -a "$system_path/." "$local_path/"
      "${SUDO[@]}" rm -rf "$system_path"
      "${runner[@]}" ln -s "$local_path" "$system_path"
      log "$label migrado y enlazado a $local_path"
      return
    fi
    printf 'Error: existen datos en %s y en %s. Vaciá uno de los dos antes de continuar.\n' \
      "$system_path" "$local_path" >&2
    exit 1
  fi

  "${runner[@]}" mkdir -p "$(dirname -- "$system_path")"
  "${runner[@]}" ln -s "$local_path" "$system_path"
  log "$label enlazado a $local_path"
}

setup_local_storage() {
  mkdir -p "$EMU_DIR" "$WAYDROID_DIR" "$WAYDROID_USER_DIR"
  link_dir "$SYSTEM_WAYDROID" "$WAYDROID_DIR" "Waydroid (/var/lib)" 1
  link_dir "$SYSTEM_WAYDROID_USER" "$WAYDROID_USER_DIR" "Waydroid (datos de usuario)" 0
}

setup_binder() {
  local node missing=0
  for node in "${BINDER_NODES[@]}"; do
    [ -e "$node" ] || missing=1
  done
  if [ "$missing" = "0" ]; then
    log "Nodos binder ya disponibles"
    return
  fi

  if lsmod 2>/dev/null | grep -q '^binder_linux'; then
    log "Recargando binder_linux con los nodos de Waydroid..."
    "${SUDO[@]}" modprobe -r binder_linux 2>/dev/null || true
  fi

  if ! "${SUDO[@]}" modprobe binder_linux devices="anbox-binder,anbox-vndbinder,anbox-hwbinder"; then
    warn "no se pudo cargar binder_linux (¿virtualización/BIOS o kernel sin módulo?)"
    return
  fi
  "${SUDO[@]}" chmod 666 "${BINDER_NODES[@]}" 2>/dev/null || true
  log "binder_linux cargado (${BINDER_NODES[*]})"
}

log "Preparando almacenamiento local de emuladores en $EMU_DIR"
setup_local_storage

log "Instalando dependencias: ${PACKAGES[*]} ${WAYDROID_PACKAGES[*]}"
"${SUDO[@]}" apt-get update || {
  echo "Aviso: apt-get update falló (repos de terceros con errores); se continúa con los índices existentes." >&2
}
"${SUDO[@]}" apt-get install -y "${PACKAGES[@]}"
"${SUDO[@]}" apt-get install -y "${WAYDROID_PACKAGES[@]}"

setup_binder

if command -v systemctl >/dev/null 2>&1; then
  "${SUDO[@]}" systemctl disable --now waydroid-container >/dev/null 2>&1 || true
fi

echo
echo "Dependencias instaladas: ${PACKAGES[*]} ${WAYDROID_PACKAGES[*]}"
echo "Datos de emuladores en: $EMU_DIR"
echo "Waydroid: /var/lib/waydroid -> $WAYDROID_DIR"
echo "Waydroid usuario: $SYSTEM_WAYDROID_USER -> $WAYDROID_USER_DIR"
echo "Para la sesión Waydroid se requiere un compositor Wayland (weston instalado)."
