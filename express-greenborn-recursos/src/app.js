import express from 'express';
import compression from 'compression';
import { readFileSync } from 'node:fs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { crearMuestreador, procesosPorCpu, procesosPorRam } from './metricas.js';
import { espacioDisco, validarRuta, escanearDirectorio } from './disco.js';
import { crearLectorSsh, MINUTOS_DEFECTO, LIMITE_EVENTOS_DEFECTO, TOP_IPS_DEFECTO } from './ssh.js';
import { crearLectorNginx, crearLectorNginxAccesos, MINUTOS_DEFECTO as MINUTOS_NGINX_DEFECTO, LIMITE_EVENTOS_DEFECTO as LIMITE_NGINX_DEFECTO, TOP_MENSAJES_DEFECTO } from './nginx.js';

export const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version;
export const PUERTO_DEFECTO = 4610;
const LARGO_MINIMO_KEY = 32;
const MAX_ESCANEOS = 4;

const hash = (v) => createHash('sha256').update(String(v)).digest();

// Cuenta solo los pedidos sin API key válida. Superado el límite, la IP queda
// bloqueada (429) durante `bloqueoMs`, incluso si después manda la key correcta.
function autenticacion({ apiKey, maxFallos, ventanaMs, bloqueoMs }) {
  const esperado = hash(apiKey);
  const registros = new Map();
  const limpieza = setInterval(() => {
    const ahora = Date.now();
    for (const [ip, r] of registros) if (r.expira <= ahora) registros.delete(ip);
  }, 60_000);
  limpieza.unref();

  return (req, res, next) => {
    const ahora = Date.now();
    let r = registros.get(req.ip);
    if (r && r.expira <= ahora) {
      registros.delete(req.ip);
      r = undefined;
    }
    const bloquear = () => {
      res.set('Retry-After', String(Math.ceil((r.expira - ahora) / 1000)));
      res.status(429).json({ status: false, error: 'Demasiados pedidos sin API key válida' });
    };
    if (r?.bloqueado) return bloquear();

    const recibida = req.get('x-api-key');
    if (recibida && timingSafeEqual(hash(recibida), esperado)) return next();

    if (!r) {
      r = { fallos: 0, expira: ahora + ventanaMs, bloqueado: false };
      registros.set(req.ip, r);
    }
    r.fallos += 1;
    if (r.fallos >= maxFallos) {
      r.bloqueado = true;
      r.expira = ahora + bloqueoMs;
      return bloquear();
    }
    return res.status(401).json({ status: false, error: 'API key requerida' });
  };
}

export function crearApp({
  apiKey,
  maxFallos = 5,
  ventanaMs = 60_000,
  bloqueoMs = 15 * 60_000,
  muestreador = crearMuestreador(),
  lectorSsh = crearLectorSsh(),
  lectorNginx = crearLectorNginx({ ruta: process.env.NGINX_ERROR_LOG || undefined }),
  lectorNginxAccesos = crearLectorNginxAccesos({ ruta: process.env.NGINX_ACCESS_LOG || undefined }),
} = {}) {
  if (!apiKey || apiKey.length < LARGO_MINIMO_KEY) {
    throw new Error(`API_KEY es obligatoria y debe tener al menos ${LARGO_MINIMO_KEY} caracteres`);
  }
  const app = express();
  app.disable('x-powered-by');
  // Detrás de nginx en el mismo host, req.ip es la IP real del cliente.
  app.set('trust proxy', 'loopback');
  // gzip para las respuestas JSON. El stream NDJSON del escaneo de disco queda sin comprimir
  // para que cada línea llegue a SGI a medida que se produce.
  app.use(compression({
    threshold: 1024,
    filter: (req, res) => !res.getHeader('Content-Type')?.toString().includes('application/x-ndjson') && compression.filter(req, res),
  }));
  app.use(autenticacion({ apiKey, maxFallos, ventanaMs, bloqueoMs }));

  const ok = (res, data) => res.json({ status: true, data });
  let escaneos = 0;

  app.get('/health', (req, res) => ok(res, { version: VERSION, timestamp: new Date().toISOString() }));
  app.get('/v1/metricas', async (req, res) => ok(res, await muestreador.obtener()));
  app.get('/v1/procesos', async (req, res) => {
    if (req.query.orden === 'cpu') return ok(res, await procesosPorCpu());
    return ok(res, procesosPorRam(await muestreador.obtener()));
  });
  app.get('/v1/disco', async (req, res) => ok(res, { filesystems: await espacioDisco() }));

  // Intentos SSH: conteo por minuto (gráfico) y detalle por intento (IP, usuario). Solo lectura del journal.
  app.get('/v1/ssh/intentos', async (req, res) => {
    const minutos = Number.parseInt(req.query.minutos, 10) || MINUTOS_DEFECTO;
    ok(res, await lectorSsh.intentosPorMinuto(minutos));
  });
  app.get('/v1/ssh/eventos', async (req, res) => {
    const minutos = Number.parseInt(req.query.minutos, 10) || MINUTOS_DEFECTO;
    const limite = Number.parseInt(req.query.limite, 10) || LIMITE_EVENTOS_DEFECTO;
    ok(res, await lectorSsh.eventos(minutos, limite));
  });
  // Ruido de bots y escáneres (sin autenticación): resumen por ventana, separado de /intentos y /eventos.
  app.get('/v1/ssh/escaneos', async (req, res) => {
    const minutos = Number.parseInt(req.query.minutos, 10) || MINUTOS_DEFECTO;
    const top = Number.parseInt(req.query.top, 10) || TOP_IPS_DEFECTO;
    ok(res, await lectorSsh.escaneos(minutos, top));
  });

  // Errores nuevos desde un cursor (incremental): SGI los guarda y avanza el cursor con la respuesta.
  app.get('/v1/nginx/nuevos', async (req, res) => {
    const max = Number.parseInt(req.query.max, 10) || undefined;
    ok(res, await lectorNginx.nuevos(req.query.cursor, max ?? undefined));
  });
  // Accesos nuevos del access.log de nginx desde un cursor (incremental, módulo >= 0.6.0).
  app.get('/v1/nginx/accesos/nuevos', async (req, res) => {
    const max = Number.parseInt(req.query.max, 10) || undefined;
    ok(res, await lectorNginxAccesos.nuevos(req.query.cursor, max ?? undefined));
  });
  // Errores del error_log de nginx: total, por nivel, por minuto, top de mensajes y últimos eventos.
  app.get('/v1/nginx/errores', async (req, res) => {
    const minutos = Number.parseInt(req.query.minutos, 10) || MINUTOS_NGINX_DEFECTO;
    const limite = Number.parseInt(req.query.limite, 10) || LIMITE_NGINX_DEFECTO;
    const top = Number.parseInt(req.query.top, 10) || TOP_MENSAJES_DEFECTO;
    ok(res, await lectorNginx.errores(minutos, { limite, top }));
  });

  // Uso por entrada de un directorio, en NDJSON a medida que `du` avanza.
  app.get('/v1/disco/directorio', async (req, res) => {
    const ruta = validarRuta(req.query.ruta);
    if (ruta === null) return res.status(400).json({ status: false, error: 'Ruta inválida' });
    if (escaneos >= MAX_ESCANEOS) {
      return res.status(503).json({ status: false, error: 'Hay demasiados escaneos en curso' });
    }
    escaneos += 1;
    const abortar = new AbortController();
    res.on('close', () => abortar.abort());
    res.type('application/x-ndjson');
    res.flushHeaders();
    try {
      let escaneados = 0;
      await escanearDirectorio(ruta, (hijo) => {
        escaneados += 1;
        res.write(`${JSON.stringify({ hijo })}\n`);
      }, abortar.signal);
      res.end(`${JSON.stringify({ fin: true, escaneados })}\n`);
    } catch (err) {
      console.error('[recursos] Error al escanear:', err.message);
      res.end(`${JSON.stringify({ fin: true, error: 'No se pudo escanear el directorio' })}\n`);
    } finally {
      escaneos -= 1;
    }
  });

  app.use((req, res) => res.status(404).json({ status: false, error: 'Ruta no encontrada' }));
  app.use((err, req, res, next) => {
    console.error('[recursos] Error:', err.message);
    if (res.headersSent) return next(err);
    res.status(500).json({ status: false, error: 'Error al obtener los datos' });
  });
  return app;
}

export function iniciarServidor({ port = PUERTO_DEFECTO, host = '127.0.0.1', ...opciones } = {}) {
  const app = crearApp(opciones);
  return new Promise((resolve, reject) => {
    const server = app.listen(port, host, (err) => (err ? reject(err) : resolve(server)));
  });
}
