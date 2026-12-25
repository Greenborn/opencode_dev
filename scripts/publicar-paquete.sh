#!/usr/bin/env bash
# Crea y sube el tag de la versión actual de un paquete para que GitHub Actions lo publique.
# Uso: scripts/publicar-paquete.sh <carpeta> [--dry-run] [--si] [--no-esperar]
set -euo pipefail

RAIZ="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
[ $# -ge 1 ] || { echo "Uso: $0 <carpeta> [--dry-run] [--si] [--no-esperar]" >&2; exit 2; }
DIR="$(basename "$1")"; shift
SIMULAR=0; CONFIRMADO=0; ESPERAR=1
for opcion in "$@"; do
  case "$opcion" in
    --dry-run) SIMULAR=1 ;;
    --si) CONFIRMADO=1 ;;
    --no-esperar) ESPERAR=0 ;;
    *) echo "Opción desconocida: $opcion" >&2; exit 2 ;;
  esac
done

cd "$RAIZ"
fallar() { echo "ERROR: $*" >&2; exit 1; }
# En --dry-run los problemas se listan todos; en modo real el primero corta.
PROBLEMAS=0
problema() { [ "$SIMULAR" = 1 ] || fallar "$*"; echo "PROBLEMA: $*"; PROBLEMAS=$((PROBLEMAS + 1)); }

[ -f "$DIR/package.json" ] || fallar "no existe $DIR/package.json"
NOMBRE="$(node -p "require('./$DIR/package.json').name")"
VERSION="$(node -p "require('./$DIR/package.json').version")"
PREFIJO="$(node scripts/publicaciones.mjs prefijo "$DIR")"
TAG="$PREFIJO$VERSION"
ACTIONS="https://github.com/Greenborn/opencode_dev/actions"

echo "Paquete: $NOMBRE $VERSION"
echo "Tag:     $TAG"
echo "Commit:  $(git log -1 --format='%h %s' | cut -c1-70) (rama $(git rev-parse --abbrev-ref HEAD))"

[ -z "$(git status --porcelain -- "$DIR" .github/workflows)" ] \
  || problema "hay cambios sin commitear en $DIR o en .github/workflows"
git ls-files --error-unmatch "$DIR/package-lock.json" >/dev/null \
  || problema "$DIR/package-lock.json no está versionado y el workflow usa npm ci"

# Un E404 significa que el paquete no existe; cualquier otro error corta.
if SALIDA="$(npm view "$NOMBRE" versions --json 2>&1)"; then
  if node -e 'process.exit([JSON.parse(process.argv[1])].flat().includes(process.argv[2]) ? 0 : 1)' "$SALIDA" "$VERSION"; then
    problema "$NOMBRE@$VERSION ya está publicada: subir la versión en $DIR/package.json"
  fi
elif grep -q E404 <<<"$SALIDA"; then
  problema "$NOMBRE no existe en npm: la primera publicación es manual (ver AGENTS.md)"
else
  fallar "no se pudo consultar npm: $SALIDA"
fi

REMOTO="$(git ls-remote --tags origin "refs/tags/$TAG")" || fallar "no se pudo consultar origin"
[ -z "$REMOTO" ] || problema "el tag $TAG ya está en origin; si el workflow falló, revisarlo en $ACTIONS"

TAG_LOCAL=0
if [ -z "$REMOTO" ] && git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
  TAG_LOCAL=1
  [ "$(git rev-parse "$TAG^{commit}")" = "$(git rev-parse HEAD)" ] \
    || problema "el tag local $TAG apunta a otro commit"
fi

if [ "$SIMULAR" = 1 ]; then
  echo "Simulación: no se creó ni se subió nada. Problemas: $PROBLEMAS"
  [ "$PROBLEMAS" = 0 ]; exit
fi

if [ "$CONFIRMADO" = 0 ]; then
  read -r -p "¿Publicar $NOMBRE@$VERSION? [s/N] " RESPUESTA
  [ "$RESPUESTA" = s ] || fallar "publicación cancelada"
fi

[ "$TAG_LOCAL" = 1 ] || git tag "$TAG"
if ! git push origin "refs/tags/$TAG"; then
  [ "$TAG_LOCAL" = 1 ] || git tag -d "$TAG"
  fallar "no se pudo subir el tag"
fi
echo "Tag subido. Workflow: $ACTIONS"
[ "$ESPERAR" = 1 ] || exit 0

echo "Esperando que $NOMBRE@$VERSION aparezca en npm (hasta 10 minutos)..."
for _ in $(seq 40); do
  sleep 15
  # Mientras no esté publicada, npm view falla o no devuelve nada.
  if [ "$(npm view "$NOMBRE@$VERSION" version --prefer-online 2>&1)" = "$VERSION" ]; then
    echo "Publicada: $NOMBRE@$VERSION"
    exit 0
  fi
done
fallar "la versión no apareció en npm; revisar el workflow en $ACTIONS"
