# @greenborn/express-greenborn-recursos

Servidor de estadísticas de consumo de recursos de un host **Linux**. Mide y responde; no guarda historial ni evalúa alarmas (eso lo hace quien lo consulta, por ejemplo SGI).

## Instalación

```bash
mkdir recursos && cd recursos
npm install @greenborn/express-greenborn-recursos
echo "API_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")" > .env
chmod 600 .env
npx greenborn-recursos
```

El `.env` se lee del directorio desde el que se ejecuta.

| Variable | Requerida | Defecto |
|---|---|---|
| `API_KEY` (32+ caracteres) | sí | - |
| `PORT` | no | `4610` |
| `HOST` | no | `127.0.0.1` (publicar con un proxy como nginx) |

El proxy debe enviar `X-Forwarded-For $remote_addr`; solo se confía en él si el pedido llega por loopback.

## API

Todos los pedidos llevan el header `x-api-key`. Respuesta: `{ status, data | error }`.

| GET | Devuelve |
|---|---|
| `/health` | versión y hora |
| `/v1/metricas` | uptime, CPU, RAM (con procesos), swap y red (tasas y contadores) |
| `/v1/procesos?orden=cpu\|ram` | top 15 de procesos y agregado por nombre |
| `/v1/disco` | espacio usado por sistema de archivos |
| `/v1/disco/directorio?ruta=/var` | NDJSON: una línea `{hijo}` por entrada y una final `{fin, escaneados}` (máx. 4 simultáneos) |
| `/v1/ssh/intentos?minutos=60` | conteo por minuto de intentos SSH fallidos y aceptados (máx. 1440 min); minutos sin intentos incluidos |
| `/v1/ssh/eventos?minutos=60&limite=500` | detalle de cada intento (fecha, resultado, usuario, IP de origen), del más reciente al más antiguo (máx. 2000) |

Los intentos SSH se leen de `journalctl` (identificadores `sshd` y `sshd-session`), sin escribir nada. El usuario que corre el servicio debe poder leer el journal (grupo `adm` o `systemd-journal`). Si `journalctl` no está disponible o no puede leerse, la ruta responde error 500.

## Rate limit

5 pedidos sin API key válida en 1 minuto bloquean la IP 15 minutos (`429`), aunque luego mande la key correcta. El contador es en memoria.

El proceso solo ve lo que su usuario del sistema puede leer.
