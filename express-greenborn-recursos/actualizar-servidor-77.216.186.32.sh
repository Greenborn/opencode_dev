#!/usr/bin/env bash
# Actualiza SOLO el servicio de monitoreo de recursos (@greenborn/express-greenborn-recursos)
# en el servidor 77.216.186.32. No toca sgi-backend ni otras instalaciones del servidor.
# Credenciales: servidor-77.216.186.32.credenciales.json (gitignored; ver el .example).
# Uso: actualizar-servidor-77.216.186.32.sh [ruta/al/credenciales.json]
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
CRED="${1:-$HERE/servidor-77.216.186.32.credenciales.json}"
[ -f "$CRED" ] || { echo "No existe $CRED (copiar desde el .example y completar)" >&2; exit 1; }
chmod 600 "$CRED"

leer() { python3 -I -c 'import json,sys; v=json.load(open(sys.argv[1])).get(sys.argv[2], ""); print(v)' "$CRED" "$1"; }
HOST="$(leer host)"
PUERTO_SSH="$(leer puerto_ssh)"
USUARIO="$(leer usuario)"
CLAVE_SSH="$(leer clave_ssh)"
PASSWORD="$(leer password)"
RUTA_REMOTA="$(leer ruta_remota)"
PUERTO_RECURSOS="$(leer puerto_recursos)"
[ -n "$HOST" ] && [ -n "$USUARIO" ] && [ -n "$RUTA_REMOTA" ] || { echo "Faltan campos en $CRED" >&2; exit 1; }

OPCIONES_SSH=(-p "${PUERTO_SSH:-22}" -o ConnectTimeout=10)
[ -n "$CLAVE_SSH" ] && OPCIONES_SSH+=(-i "$CLAVE_SSH")

# Con contraseña: sshpass lee la clave de SSHPASS (variable de entorno, no visible en la lista de procesos).
PREFIJO=()
if [ -n "$PASSWORD" ]; then
  command -v sshpass >/dev/null || { echo "Hace falta sshpass para usar contraseña" >&2; exit 1; }
  export SSHPASS="$PASSWORD"
  PREFIJO=(sshpass -e)
fi
unset PASSWORD

# Todo lo que corre en el servidor va por stdin; la ruta se pasa como argumento.
"${PREFIJO[@]}" ssh "${OPCIONES_SSH[@]}" "$USUARIO@$HOST" "bash -s -- '$RUTA_REMOTA' '${PUERTO_RECURSOS:-4610}'" <<'REMOTO'
set -euo pipefail
DIR="$1"
PUERTO="$2"
cd "$DIR"
npm install @greenborn/express-greenborn-recursos@latest --no-audit --no-fund
npm ls @greenborn/express-greenborn-recursos --depth=0 || true
pm2 restart sgi-recursos
KEY="$(grep '^API_KEY=' .env | tail -n1 | cut -d= -f2-)"
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS -H "x-api-key: $KEY" "http://127.0.0.1:$PUERTO/health"; then echo; exit 0; fi
  sleep 1
done
echo "El módulo no responde en el puerto $PUERTO (ver: pm2 logs sgi-recursos)" >&2
exit 1
REMOTO
