#!/usr/bin/env bash
# Publica la versión actual de este paquete (tag + GitHub Actions). Ver docs/PUBLICACION.md
AQUI="$(dirname "$(readlink -f "$0")")"
exec "$AQUI/../scripts/publicar-paquete.sh" "$AQUI" "$@"
