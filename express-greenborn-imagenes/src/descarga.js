import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { ErrorImagen } from './errores.js';

export const MAX_BYTES_DESCARGA = 15 * 1024 * 1024;
export const TIMEOUT_DESCARGA_MS = 10_000;
const MAX_REDIRECCIONES = 3;
const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

/** true si la IP apunta a la propia máquina, a una red privada o a un rango reservado. */
export function ipPrivada(ip) {
  const version = net.isIP(ip);
  if (version === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
      || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (version === 6) {
    const minusculas = ip.toLowerCase();
    // IPv4 embebida (::ffff:a.b.c.d): se valida como IPv4.
    const embebida = minusculas.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (embebida) return ipPrivada(embebida[1]);
    return minusculas === '::' || minusculas === '::1' || /^f[cd]/.test(minusculas)
      || /^fe[89ab]/.test(minusculas) || minusculas.startsWith('ff');
  }
  return true; // Formato desconocido: se rechaza.
}

// Resuelve el host y rechaza direcciones privadas en el mismo paso en que se conecta:
// así no hay ventana entre la validación y la conexión (DNS rebinding).
function crearBuscador(bloqueo) {
  return (hostname, opciones, callback) => buscarSeguro(hostname, opciones, callback, bloqueo);
}

function buscarSeguro(hostname, opciones, callback, bloqueo) {
  dns.lookup(hostname, { all: true, verbatim: true }, (error, direcciones) => {
    if (error) return callback(error);
    // Si alguna dirección del host es privada se rechaza todo el host (criterio estricto).
    if (direcciones.some((d) => ipPrivada(d.address))) {
      bloqueo.error = new ErrorImagen('URL_NO_PERMITIDA', 'La URL apunta a una dirección no pública', 400);
      return callback(bloqueo.error);
    }
    // Con `all` (autoSelectFamily de Node) el callback espera la lista completa.
    if (opciones?.all) return callback(null, direcciones);
    callback(null, direcciones[0].address, direcciones[0].family);
  });
}

function pedir(url, { timeoutMs }) {
  const bloqueo = {};
  return new Promise((resolve, reject) => {
    const modulo = url.protocol === 'https:' ? https : http;
    const pedido = modulo.get(url, { lookup: crearBuscador(bloqueo), timeout: timeoutMs, headers: { Accept: 'image/*' } }, resolve);
    pedido.on('timeout', () => pedido.destroy(new ErrorImagen('DESCARGA_LENTA', 'La descarga tardó demasiado', 504)));
    pedido.on('error', (error) => {
      // Node puede envolver el error del lookup: se busca el ErrorImagen original.
      const origen = bloqueo.error ?? [error, error?.cause].find((e) => e instanceof ErrorImagen);
      reject(origen ?? new ErrorImagen('DESCARGA_FALLIDA', 'No se pudo descargar la imagen', 502));
    });
  });
}

async function leerLimitado(respuesta, maxBytes) {
  const trozos = [];
  let total = 0;
  for await (const trozo of respuesta) {
    total += trozo.length;
    if (total > maxBytes) {
      respuesta.destroy();
      throw new ErrorImagen('IMAGEN_DEMASIADO_GRANDE', `La imagen supera los ${Math.round(maxBytes / 1048576)} MB`, 413);
    }
    trozos.push(trozo);
  }
  return Buffer.concat(trozos);
}

/**
 * Descarga una imagen desde una URL http(s) pública. Sigue hasta 3 redirecciones
 * (cada una vuelve a validarse), exige un tipo `image/*` permitido y corta por
 * tamaño y por tiempo. Devuelve un Buffer listo para `guardar()`.
 */
export async function descargarImagen(texto, { maxBytes = MAX_BYTES_DESCARGA, timeoutMs = TIMEOUT_DESCARGA_MS } = {}) {
  let url;
  try {
    url = new URL(String(texto ?? '').trim());
  } catch {
    throw new ErrorImagen('URL_INVALIDA', 'La URL no es válida', 400);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ErrorImagen('URL_INVALIDA', 'La URL debe empezar con http:// o https://', 400);
  }
  if (url.username || url.password) throw new ErrorImagen('URL_INVALIDA', 'La URL no puede llevar usuario ni contraseña', 400);

  for (let salto = 0; salto <= MAX_REDIRECCIONES; salto += 1) {
    // Node no consulta DNS si el host ya es una IP: se valida aquí directamente.
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) && ipPrivada(host)) {
      throw new ErrorImagen('URL_NO_PERMITIDA', 'La URL apunta a una dirección no pública', 400);
    }
    const respuesta = await pedir(url, { timeoutMs });
    const { statusCode, headers } = respuesta;

    if (statusCode >= 300 && statusCode < 400 && headers.location) {
      respuesta.resume();
      url = new URL(headers.location, url);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new ErrorImagen('URL_INVALIDA', 'La redirección sale de http/https', 400);
      }
      continue;
    }
    if (statusCode !== 200) {
      respuesta.resume();
      throw new ErrorImagen('DESCARGA_FALLIDA', `El sitio respondió ${statusCode}`, 502);
    }

    const tipo = String(headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!TIPOS_IMAGEN.includes(tipo)) {
      respuesta.resume();
      throw new ErrorImagen('FORMATO_NO_PERMITIDO', 'La URL no apunta a una imagen JPG, PNG, WebP, GIF o AVIF', 415);
    }
    const declarado = Number(headers['content-length']);
    if (Number.isFinite(declarado) && declarado > maxBytes) {
      respuesta.resume();
      throw new ErrorImagen('IMAGEN_DEMASIADO_GRANDE', `La imagen supera los ${Math.round(maxBytes / 1048576)} MB`, 413);
    }
    return leerLimitado(respuesta, maxBytes);
  }
  throw new ErrorImagen('DESCARGA_FALLIDA', 'Demasiadas redirecciones', 502);
}
