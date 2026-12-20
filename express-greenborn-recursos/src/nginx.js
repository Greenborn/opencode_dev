import { open } from 'node:fs/promises';

const MAX_CHUNK_DEFECTO = 1024 * 1024;
export const MAX_CHUNK_MAX = 4 * 1024 * 1024;

// Errores de nginx leídos de su error_log. Solo lectura. nginx registra en hora local, sin zona.
export const RUTA_DEFECTO = '/var/log/nginx/error.log';
export const MINUTOS_DEFECTO = 60;
export const MINUTOS_MAX = 1440;
export const LIMITE_EVENTOS_DEFECTO = 200;
export const LIMITE_EVENTOS_MAX = 1000;
export const TOP_MENSAJES_DEFECTO = 10;
export const TOP_MENSAJES_MAX = 50;
// Lectura acotada: solo el final del archivo, para que un log grande no consuma memoria.
export const BYTES_MAX_LECTURA = 16 * 1024 * 1024;
const CACHE_MS = 30_000;

// Solo cuentan los niveles de error. warn/notice/info/debug se ignoran (son ruido de operación).
export const NIVELES_ERROR = ['emerg', 'alert', 'crit', 'error'];

// Formato de error_log: 2026/12/20 10:00:00 [error] 123#0: *45 mensaje, client: 1.2.3.4, server: x, request: "..."
const RE_LINEA = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):(\d{2}) \[(\w+)\] (\d+)#(\d+): (?:\*(\d+) )?(.*)$/;
const RE_CLIENTE = /, client: ([^,]+)/;
const SEPARADOR_CLIENTE = ', client: ';

// Convierte una línea del error_log en un evento. Null si no es un error de nivel relevante.
// Se conserva la línea completa (`linea`), incluida la `request`, para poder depurar ataques y errores.
export function parsearLineaNginx(linea) {
  const m = RE_LINEA.exec(String(linea).trimEnd());
  if (!m) return null;
  const nivel = m[7];
  if (!NIVELES_ERROR.includes(nivel)) return null;
  const ms = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])).getTime();
  if (Number.isNaN(ms)) return null;
  const resto = m[11];
  const corte = resto.indexOf(SEPARADOR_CLIENTE);
  const mensaje = corte >= 0 ? resto.slice(0, corte) : resto;
  const cliente = RE_CLIENTE.exec(resto);
  return { ms, nivel, mensaje, ip: cliente ? cliente[1] : null, linea: String(linea).trimEnd() };
}

// Lee solo el final del archivo (hasta BYTES_MAX_LECTURA). Si quedó algo cortado, descarta la línea parcial.
async function leerCola(ruta) {
  const fh = await open(ruta, 'r');
  try {
    const { size } = await fh.stat();
    const largo = Math.min(size, BYTES_MAX_LECTURA);
    const buf = Buffer.alloc(largo);
    const { bytesRead } = await fh.read(buf, 0, largo, size - largo);
    let texto = buf.subarray(0, bytesRead).toString('utf8');
    const truncado = size > largo;
    if (truncado) texto = texto.slice(texto.indexOf('\n') + 1);
    return { texto, truncado };
  } finally {
    await fh.close();
  }
}

// Cursor opaco "inode:offset". Identifica hasta dónde se entregó el log y en qué archivo (rotación).
function parsearCursor(cursor) {
  const m = /^(\d+):(\d+)$/.exec(String(cursor ?? ''));
  return m ? { ino: Number(m[1]), off: Number(m[2]) } : null;
}

// Devuelve los errores escritos desde `cursor` (solo líneas completas). Sin cursor, arranca en la cola del
// archivo (hasta BYTES_MAX_LECTURA). Si el archivo rotó (otro inode) o se truncó, vuelve a leer desde 0.
async function leerNuevos(ruta, cursor, maxBytes, parsear = parsearLineaNginx) {
  let fh;
  try {
    fh = await open(ruta, 'r');
  } catch (err) {
    if (err.code !== 'ENOENT' && err.code !== 'EACCES') throw err;
    return { disponible: false, motivo: err.code === 'ENOENT' ? 'no_existe' : 'sin_permiso', cursor: cursor ?? null, eventos: [], hayMas: false, reiniciado: false };
  }
  try {
    const st = await fh.stat();
    const previo = parsearCursor(cursor);
    let off;
    let reiniciado = false;
    if (!previo) off = Math.max(0, st.size - BYTES_MAX_LECTURA);
    else if (previo.ino !== st.ino || previo.off > st.size) {
      off = 0;
      reiniciado = true;
    } else off = previo.off;

    const largo = Math.min(st.size - off, maxBytes);
    const buf = Buffer.alloc(largo);
    const { bytesRead } = largo > 0 ? await fh.read(buf, 0, largo, off) : { bytesRead: 0 };
    let util = buf.subarray(0, bytesRead);
    // Arranque en la cola: la primera línea puede estar cortada, se descarta.
    if (!previo && off > 0) {
      const primera = util.indexOf(0x0a);
      util = primera >= 0 ? util.subarray(primera + 1) : util.subarray(util.length);
      off += primera >= 0 ? primera + 1 : bytesRead;
    }
    // Solo se consumen líneas completas; la última parcial queda para la próxima lectura.
    const ultimoFin = util.lastIndexOf(0x0a);
    let consumido;
    if (ultimoFin >= 0) consumido = ultimoFin + 1;
    else consumido = bytesRead >= maxBytes ? util.length : 0; // línea gigante: se corta para no trabarse
    const eventos = [];
    for (const linea of util.subarray(0, consumido).toString('utf8').split('\n')) {
      const ev = parsear(linea);
      if (ev) eventos.push(ev);
    }
    const nuevoOff = off + consumido;
    return { disponible: true, cursor: `${st.ino}:${nuevoOff}`, eventos, hayMas: nuevoOff < st.size, reiniciado };
  } finally {
    await fh.close();
  }
}

// access.log de nginx (formato combined por defecto). Se envían los campos útiles para resumir y la línea completa.
// La ruta sin query string sigue siendo el campo de resumen; la línea completa incluye todo lo que nginx registró.
export const RUTA_ACCESO_DEFECTO = '/var/log/nginx/access.log';
const MESES = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const RE_ACCESO = /^(\S+) \S+ \S+ \[(\d{2})\/(\w{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) [^\]]*\] "(\S+) (\S+)[^"]*" (\d{3}) (\d+|-)/;

// Convierte una línea del access.log en un evento (incluye la línea original completa). Null si no tiene el formato esperado.
export function parsearLineaAcceso(linea) {
  const original = String(linea).trimEnd();
  const m = RE_ACCESO.exec(original);
  if (!m || MESES[m[3]] === undefined) return null;
  const ms = new Date(Number(m[4]), MESES[m[3]], Number(m[2]), Number(m[5]), Number(m[6]), Number(m[7])).getTime();
  if (Number.isNaN(ms)) return null;
  const ruta = m[9].split('?')[0].slice(0, 512);
  return { ms, ip: m[1], metodo: m[8].slice(0, 10), ruta, estado: Number(m[10]), bytes: m[11] === '-' ? 0 : Number(m[11]), linea: original };
}

// Lector incremental del access.log (para que SGI lo persista). Mismo cursor que el de errores.
export function crearLectorNginxAccesos({ ruta = RUTA_ACCESO_DEFECTO, leerDesde = leerNuevos } = {}) {
  async function nuevos(cursor, maxBytes = MAX_CHUNK_DEFECTO) {
    const tope = Math.min(MAX_CHUNK_MAX, Math.max(1, maxBytes));
    return leerDesde(ruta, cursor, tope, parsearLineaAcceso);
  }
  return { nuevos };
}

export function crearLectorNginx({ ruta = RUTA_DEFECTO, leer = leerCola, ahora = () => Date.now(), leerDesde = leerNuevos } = {}) {
  const cache = new Map();

  // Errores dentro de la ventana. Si el archivo no existe o no se puede leer, lo informa sin fallar.
  async function leerVentana(minutos) {
    const t = ahora();
    const clave = String(minutos);
    const previo = cache.get(clave);
    if (previo && previo.expira > t) return previo.datos;

    let datos;
    try {
      const { texto, truncado } = await leer(ruta);
      const desde = t - minutos * 60_000;
      const eventos = [];
      for (const linea of texto.split('\n')) {
        const ev = parsearLineaNginx(linea);
        if (ev && ev.ms >= desde) eventos.push(ev);
      }
      datos = { disponible: true, truncado, eventos };
    } catch (err) {
      if (err.code !== 'ENOENT' && err.code !== 'EACCES') throw err;
      datos = { disponible: false, motivo: err.code === 'ENOENT' ? 'no_existe' : 'sin_permiso', eventos: [] };
    }
    cache.set(clave, { datos, expira: t + CACHE_MS });
    return datos;
  }

  // Resumen de la ventana: total, por nivel, un punto por minuto, top de mensajes y últimos eventos.
  async function errores(minutos = MINUTOS_DEFECTO, { limite = LIMITE_EVENTOS_DEFECTO, top = TOP_MENSAJES_DEFECTO } = {}) {
    const n = Math.min(MINUTOS_MAX, Math.max(1, minutos));
    const tope = Math.min(LIMITE_EVENTOS_MAX, Math.max(1, limite));
    const topN = Math.min(TOP_MENSAJES_MAX, Math.max(1, top));
    const datos = await leerVentana(n);
    if (!datos.disponible) {
      return { disponible: false, motivo: datos.motivo, minutos: n };
    }

    const inicio = Math.floor(ahora() / 60_000) - (n - 1);
    const puntos = Array.from({ length: n }, (_, i) => ({ minuto: new Date((inicio + i) * 60_000).toISOString(), errores: 0 }));
    const porNivel = Object.fromEntries(NIVELES_ERROR.map((nv) => [nv, 0]));
    const porMensaje = new Map();
    for (const ev of datos.eventos) {
      porNivel[ev.nivel] += 1;
      porMensaje.set(ev.mensaje, (porMensaje.get(ev.mensaje) ?? 0) + 1);
      const i = Math.floor(ev.ms / 60_000) - inicio;
      if (i >= 0 && i < n) puntos[i].errores += 1;
    }
    const topMensajes = [...porMensaje]
      .sort((a, b) => b[1] - a[1])
      .slice(0, topN)
      .map(([mensaje, total]) => ({ mensaje, total }));
    const recientes = [...datos.eventos].sort((a, b) => b.ms - a.ms).slice(0, tope);

    return {
      disponible: true,
      minutos: n,
      truncado: datos.truncado,
      total_errores: datos.eventos.length,
      por_nivel: porNivel,
      puntos,
      top_mensajes: topMensajes,
      eventos: recientes.map((ev) => ({ fecha: new Date(ev.ms).toISOString(), nivel: ev.nivel, mensaje: ev.mensaje, ip: ev.ip, linea: ev.linea })),
    };
  }

  // Errores nuevos desde el cursor (para que SGI los persista). Ver leerNuevos.
  async function nuevos(cursor, maxBytes = MAX_CHUNK_DEFECTO) {
    const tope = Math.min(MAX_CHUNK_MAX, Math.max(1, maxBytes));
    return leerDesde(ruta, cursor, tope);
  }

  return { errores, nuevos };
}
