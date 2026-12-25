/**
 * Sirve la carpeta pública con las mismas reglas que `nginx/tienda.conf`, usando solo
 * `node:`. Para el servidor de Vite (`modo: 'vite'`) o un hosting sin nginx.
 */
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { BASE_PANEL, patronPrivado, resolverDentro, rutasPrivadas } from './rutas.js';

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
};
/** Rutas que atiende Node: nunca se buscan en la carpeta. */
const DEL_BACK = /^\/(api\/|(sw\.js|manifest\.webmanifest|offline\.html)$|pwa\/)/;
const CACHE = [
  [/^\/assets\//, 'public, max-age=31536000, immutable'],
  [/^\/compartir\//, 'public, max-age=2592000'],
];

async function archivo(directorio, relativa) {
  let ruta;
  try {
    ruta = await resolverDentro(directorio, relativa);
    const datos = await stat(ruta);
    return datos.isFile() ? { ruta, datos } : null;
  } catch (error) {
    // No existir (o un nombre imposible) es un 404 normal; lo demás se registra.
    if (!['ENOENT', 'ENOTDIR', 'ENAMETOOLONG'].includes(error.code)) console.log(`[tienda] estático: ${error.message}`);
    return null;
  }
}

/** `/a//b` decodificada, o `null` si no es una ruta aceptable. */
function normalizar(camino) {
  let decodificada;
  try {
    decodificada = decodeURIComponent(camino);
  } catch (error) {
    console.log(`[tienda] estático: URL mal codificada: ${error.message}`);
    return null;
  }
  const limpia = decodificada.replace(/\/{2,}/g, '/');
  const oculta = limpia.split('/').some((t) => t.startsWith('.') && t !== '.well-known');
  return oculta || /[\0\\]/.test(limpia) || !limpia.startsWith('/') ? null : limpia;
}

/**
 * `transformar(url, html)` (desarrollo): pasa el HTML por Vite. En `modo: 'vite'` lo que no es
 * una página ni está en la carpeta sigue al servidor de Vite (módulos fuente).
 */
export function crearMiddleware({ directorio, basePanel = BASE_PANEL, modo = 'produccion', transformar = null, logger = console }) {
  if (typeof directorio !== 'string' || directorio === '') throw new Error('[tienda] estático: "directorio" es obligatorio');
  const privada = patronPrivado(rutasPrivadas(basePanel));
  let avisado = false;

  async function enviar(req, res, encontrado, { http = 200, camino }) {
    const { ruta } = encontrado;
    const extension = extname(ruta);
    const tipo = TIPOS[extension] ?? 'application/octet-stream';
    res.setHeader('Content-Type', tipo);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', CACHE.find(([patron]) => patron.test(camino))?.[1] ?? 'no-cache');

    if (transformar && extension === '.html') {
      const html = await transformar(req.url, await readFile(ruta, 'utf8'));
      res.statusCode = http;
      res.setHeader('Content-Length', Buffer.byteLength(html));
      return res.end(req.method === 'HEAD' ? undefined : html);
    }

    let elegido = encontrado;
    const acepta = String(req.headers['accept-encoding'] ?? '');
    res.setHeader('Vary', 'Accept-Encoding');
    for (const [codificacion, sufijo] of [['br', '.br'], ['gzip', '.gz']]) {
      if (!new RegExp(`(^|,)\\s*${codificacion}\\s*(,|;(?!\\s*q=0(\\.0*)?\\s*(,|$))|$)`).test(acepta)) continue;
      const comprimido = await archivo(directorio, `${ruta.slice(directorio.length + 1)}${sufijo}`);
      if (!comprimido) continue;
      elegido = comprimido;
      res.setHeader('Content-Encoding', codificacion);
      break;
    }

    const { size, mtime, mtimeMs } = elegido.datos;
    const etag = `"${size.toString(16)}-${Math.floor(mtimeMs).toString(16)}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Last-Modified', mtime.toUTCString());
    if (http === 200) {
      const sinCambios = req.headers['if-none-match'] !== undefined
        ? req.headers['if-none-match'] === etag
        : Math.floor(mtimeMs / 1000) * 1000 <= Date.parse(req.headers['if-modified-since']);
      if (sinCambios) {
        res.statusCode = 304;
        return res.end();
      }
    }
    res.statusCode = http;
    res.setHeader('Content-Length', size);
    if (req.method === 'HEAD') return res.end();
    const flujo = createReadStream(elegido.ruta);
    flujo.on('error', (error) => {
      logger.error(`[tienda] estático: falló el envío de ${camino}:`, error);
      res.destroy(error);
    });
    return flujo.pipe(res);
  }

  async function noEncontrado(req, res, camino) {
    const pagina = await archivo(directorio, '404.html');
    if (pagina) return enviar(req, res, pagina, { http: 404, camino });
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end('No encontrado');
  }

  async function atender(req, res, next) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const [crudo, ...resto] = req.url.split('?');
    const consulta = resto.length > 0 ? `?${resto.join('?')}` : '';
    const camino = normalizar(crudo);
    if (camino !== null && DEL_BACK.test(camino)) return next();

    if (modo === 'vite') {
      if (!(await archivo(directorio, 'index.html'))) {
        if (!avisado) logger.warn(`[tienda] estático: "${directorio}" todavía no tiene páginas generadas`);
        avisado = true;
        return next();
      }
      const esPagina = camino !== null && extname(camino) === '' && !camino.startsWith('/@')
        && String(req.headers.accept ?? '').includes('text/html');
      const enCarpeta = camino !== null && (camino === '/' || await archivo(directorio, camino.slice(1)));
      // Módulos fuente y recursos de Vite: no son de esta carpeta.
      if (!esPagina && !enCarpeta) return next();
    }
    if (camino === null) return noEncontrado(req, res, '/');

    const servir = async (relativa) => {
      const encontrado = await archivo(directorio, relativa);
      return encontrado ? enviar(req, res, encontrado, { camino }) : noEncontrado(req, res, camino);
    };
    if (/^\/(assets|compartir)\//.test(camino)) return servir(camino.slice(1));
    if (camino === '/') return servir('index.html');
    if (privada.test(camino)) return servir('_app.html');
    if (camino.endsWith('.html')) return noEncontrado(req, res, camino);
    if (camino.endsWith('/')) {
      res.statusCode = 301;
      res.setHeader('Location', `${encodeURI(camino.replace(/\/+$/, ''))}${consulta}`);
      return res.end();
    }
    const pagina = await archivo(directorio, `${camino.slice(1)}.html`);
    return pagina ? enviar(req, res, pagina, { camino }) : servir(join('.', camino));
  }

  return function estatico(req, res, next) {
    atender(req, res, next).catch((error) => {
      logger.error(`[tienda] estático: error al servir ${req.url}:`, error);
      next(error);
    });
  };
}
