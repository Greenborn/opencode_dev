#!/usr/bin/env bash
# Instala o actualiza el módulo de recursos desde npm en <proyecto>/recursos-servicio
# y configura sgi-backend/.env. Idempotente: nunca regenera una key existente.
# Uso: instalar.sh <ruta del proyecto (sistema-gestion-interno)>
set -euo pipefail

[ -n "${1:-}" ] || { echo "Uso: $0 <ruta del proyecto sistema-gestion-interno>" >&2; exit 1; }
PROYECTO="$(cd "$1" && pwd)"
DIR="$PROYECTO/recursos-servicio"
BACK_ENV="$PROYECTO/sgi-backend/.env"
PAQUETE=@greenborn/express-greenborn-recursos
[ -f "$BACK_ENV" ] || { echo "No existe $BACK_ENV" >&2; exit 1; }

# Ni la instalación ni su .env deben verse en git, aun antes de actualizar .gitignore.
if [ -d "$PROYECTO/.git" ] && ! grep -qx 'recursos-servicio/' "$PROYECTO/.git/info/exclude" 2>/dev/null; then
  echo 'recursos-servicio/' >> "$PROYECTO/.git/info/exclude"
fi

mkdir -p "$DIR"
cd "$DIR"
[ -f package.json ] || echo '{ "name": "recursos-servicio", "private": true }' > package.json
npm install "$PAQUETE@latest" --no-audit --no-fund

if ! grep -q '^API_KEY=.' .env 2>/dev/null; then
  (umask 077; printf 'API_KEY=%s\n' "$(openssl rand -hex 32)" >> .env)
fi
chmod 600 .env

# SGI usa la misma key que el módulo.
KEY="$(grep '^API_KEY=' .env | tail -n1 | cut -d= -f2-)"
PUERTO="$(grep '^PORT=' .env | tail -n1 | cut -d= -f2- || true)"
sed -i '/^RECURSOS_API_KEY=/d' "$BACK_ENV"
[ -z "$(tail -c1 "$BACK_ENV")" ] || echo >> "$BACK_ENV"
printf 'RECURSOS_API_KEY=%s\n' "$KEY" >> "$BACK_ENV"
grep -q '^RECURSOS_API_URL=' "$BACK_ENV" || printf 'RECURSOS_API_URL=http://127.0.0.1:%s\n' "${PUERTO:-4610}" >> "$BACK_ENV"

SCRIPT="$DIR/node_modules/$PAQUETE/bin/greenborn-recursos.js"
if pm2 describe sgi-recursos >/dev/null 2>&1; then
  pm2 restart sgi-recursos
else
  env -u PORT -u HOST -u API_KEY pm2 start "$SCRIPT" --name sgi-recursos --cwd "$DIR"
fi
pm2 save

URL="$(grep '^RECURSOS_API_URL=' "$BACK_ENV" | tail -n1 | cut -d= -f2-)"
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS -H @- "$URL/health" <<< "x-api-key: $KEY"; then echo; exit 0; fi
  sleep 1
done
echo "El módulo no responde en $URL (ver: pm2 logs sgi-recursos)" >&2
exit 1
