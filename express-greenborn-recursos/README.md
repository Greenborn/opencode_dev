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
| `NGINX_ERROR_LOG` | no | `/var/log/nginx/error.log` |
| `NGINX_ACCESS_LOG` | no | `/var/log/nginx/access.log` |

El proxy debe enviar `X-Forwarded-For $remote_addr`; solo se confía en él si el pedido llega por loopback.

## API

Todos los pedidos llevan el header `x-api-key`. Respuesta: `{ status, data | error }`.

| GET | Devuelve |
|---|---|
| `/health` | versión y hora |
| `/v1/metricas` | uptime, CPU, RAM, swap y red (tasas y contadores). `cpu.procesos_agregado` (top 15 por nombre, `pct` sobre la capacidad total del host; vacío en la primera muestra, desde 0.8.0) y `ram.procesos_agregado` (por nombre, `pct` sobre la RAM total según RSS). Desde 0.8.1 los nombres que el kernel recorta a 15 caracteres se completan desde `/proc/<pid>/cmdline` (sin argumentos) |
| `/v1/procesos?orden=cpu\|ram` | top 15 de procesos y agregado por nombre |
| `/v1/disco` | espacio usado por sistema de archivos |
| `/v1/disco/directorio?ruta=/var` | NDJSON: una línea `{hijo}` por entrada y una final `{fin, escaneados}` (máx. 4 simultáneos) |
| `/v1/ssh/intentos?minutos=60` | conteo por minuto de intentos SSH fallidos y aceptados (máx. 1440 min); minutos sin intentos incluidos |
| `/v1/ssh/eventos?minutos=60&limite=500` | detalle de cada intento (fecha, resultado, usuario, IP de origen), del más reciente al más antiguo (máx. 2000) |
| `/v1/ssh/escaneos?minutos=60&top=10` | ruido de bots y escáneres en la ventana (ver abajo): total, total por motivo, IPs distintas y top de IPs (máx. top 50) |
| `/v1/nginx/errores?minutos=60&limite=200&top=10` | errores del `error_log` de nginx (niveles `emerg`, `alert`, `crit` y `error`): total, por nivel, un punto por minuto, top de mensajes y últimos eventos (fecha, nivel, mensaje, IP del cliente y línea completa). Si el log no existe o no se puede leer, responde `disponible: false` con `motivo` |
| `/v1/nginx/nuevos?cursor=&max=1048576` | errores escritos desde `cursor` (incremental, para que SGI los persista). Sin cursor arranca en la cola del log. Devuelve `cursor` nuevo, `eventos`, `hayMas` y `reiniciado` (true si el log rotó). Solo entrega líneas completas
| `/v1/nginx/accesos/nuevos?cursor=&max=1048576` | accesos escritos desde `cursor` en el access log (formato combined), incremental igual que `/v1/nginx/nuevos`. Cada evento trae `fecha`, `ip`, `metodo`, `ruta` (sin query string), `estado`, `bytes` y `linea` (línea original completa del access.log) |

El ruido de escáneres (tipo `escaneo`) es lo que sshd registra sin llegar a autenticar. No se cuenta en `/intentos` ni en `/eventos`. Respuesta de `/v1/ssh/escaneos`:

```json
{ "status": true, "data": {
  "minutos": 60,
  "total": 7,
  "por_motivo": { "usuario_invalido": 2, "sin_identificacion": 3, "protocolo_invalido": 0, "demasiados_intentos": 2 },
  "ips_distintas": 4,
  "top_ips": [ { "ip": "203.0.113.5", "total": 3 } ]
} }
```

Motivos: `usuario_invalido` (`Connection closed` / `Disconnected from invalid user`), `sin_identificacion` (`Did not receive identification string`, escáner de puertos), `protocolo_invalido` (`Bad protocol version identification`), `demasiados_intentos` (`Too many authentication failures`, cliente que agotó sus intentos en una conexión).

Los intentos SSH se leen de `journalctl` (identificadores `sshd` y `sshd-session`), sin escribir nada. El usuario que corre el servicio debe poder leer el journal (grupo `adm` o `systemd-journal`). Si `journalctl` no está disponible o no puede leerse, la ruta responde error 500.

## Log de errores de nginx

`/v1/nginx/errores` lee el `error_log` de nginx. La ruta es `NGINX_ERROR_LOG` (defecto `/var/log/nginx/error.log`). Lee solo el final del archivo (hasta 16 MB). Cada evento trae la línea completa del log (`linea`), incluida la `request`; el endpoint es solo para ADMIN. El usuario del servicio debe poder leer el log (en Debian, grupo `adm`). `warn`, `notice`, `info` y `debug` no se cuentan.

## Rate limit

5 pedidos sin API key válida en 1 minuto bloquean la IP 15 minutos (`429`), aunque luego mande la key correcta. El contador es en memoria.

El proceso solo ve lo que su usuario del sistema puede leer.
