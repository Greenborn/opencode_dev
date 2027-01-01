import { mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { grabarAnimacion } from './grabador.js';
import { LIMITES_POR_DEFECTO, normalizarOpciones } from './opciones.js';
import { crearRouter } from './router.js';
import { crearTrabajos } from './trabajos.js';

const MAXIMO_TEMPORIZADOR = 2_147_483_647; // por encima, setTimeout dispara de inmediato
// Solo lo que genera este paquete: videos, parciales y capturas crudas.
const PROPIO = /^(?:[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.(?:mp4|webm|gif)|\.[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.(?:parcial\.(?:mp4|webm|gif)|captura\.webm))$/;

function entero(nombre, valor, minimo, maximo = Number.MAX_SAFE_INTEGER) {
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw new TypeError(`createCanvasRecorder: "${nombre}" debe ser un entero entre ${minimo} y ${maximo}`);
  }
}

function completarLimites(limites) {
  const finales = { ...LIMITES_POR_DEFECTO };
  for (const [clave, valor] of Object.entries(limites)) {
    if (!Object.hasOwn(LIMITES_POR_DEFECTO, clave)) {
      throw new TypeError(`createCanvasRecorder: límite desconocido "limites.${clave}"`);
    }
    if (valor === undefined) continue;
    const maximo = clave.endsWith('Ms') ? MAXIMO_TEMPORIZADOR : Number.MAX_VALUE;
    if (!Number.isFinite(valor) || valor <= 0 || valor > maximo) {
      throw new TypeError(`createCanvasRecorder: "limites.${clave}" debe ser un número mayor que 0 y hasta ${maximo}`);
    }
    finales[clave] = valor;
  }
  return finales;
}

/** Borra lo que dejaron ejecuciones anteriores y ya venció. */
async function borrarHuerfanos(carpeta, retencionMs, logger) {
  try {
    for (const nombre of await readdir(carpeta)) {
      if (!PROPIO.test(nombre)) continue;
      const ruta = join(carpeta, nombre);
      try {
        if (Date.now() - (await stat(ruta)).mtimeMs > retencionMs) await rm(ruta);
      } catch (error) {
        logger.error(`[canvas-recorder] No se pudo borrar ${ruta}:`, error);
      }
    }
  } catch (error) {
    logger.error(`[canvas-recorder] No se pudo revisar ${carpeta}:`, error);
  }
}

/**
 * Punto de entrada del paquete. Ver README para el contrato completo.
 *
 * @param {object} config
 * @param {string} config.directorio - carpeta raíz de las animaciones (requerido)
 * @param {string} [config.directorioSalida] - carpeta de los videos (por defecto, una temporal)
 * @param {string} [config.ffmpegPath='ffmpeg']
 * @param {object} [config.navegador] - opciones de chromium.launch de Playwright (executablePath, channel, args)
 * @param {string[]} [config.hostsPermitidos] - hosts externos que puede usar la animación (ej. una CDN)
 * @param {object} [config.limites]
 * @param {number} [config.concurrencia=1]
 * @param {number} [config.maximoEnCola=20]
 * @param {number} [config.retencionMs=3600000]
 * @param {number} [config.maximoPorUsuario] - requiere obtenerUsuarioId; sin límite por defecto
 * @param {Function} [config.authMiddleware]
 * @param {Function} [config.obtenerUsuarioId] - (req) => id; limita cada grabación a quien la creó
 * @param {boolean} [config.servirAnimaciones=true]
 * @param {object} [config.logger=console] - { warn, error }
 */
export function createCanvasRecorder(config = {}) {
  const {
    directorio,
    directorioSalida,
    ffmpegPath = 'ffmpeg',
    navegador = {},
    hostsPermitidos = [],
    limites = {},
    concurrencia = 1,
    maximoEnCola = 20,
    retencionMs = 3_600_000,
    maximoPorUsuario = null,
    authMiddleware,
    obtenerUsuarioId,
    servirAnimaciones = true,
    logger = console,
  } = config;

  if (typeof directorio !== 'string' || !directorio) {
    throw new TypeError('createCanvasRecorder: "directorio" es requerido');
  }
  if (hostsPermitidos.some((host) => !/^[a-z\d.-]+$/i.test(host))) {
    throw new TypeError('createCanvasRecorder: "hostsPermitidos" solo admite nombres de host, sin protocolo ni puerto');
  }

  entero('concurrencia', concurrencia, 1);
  entero('maximoEnCola', maximoEnCola, 0);
  entero('retencionMs', retencionMs, 1, MAXIMO_TEMPORIZADOR);
  if (maximoPorUsuario !== null) {
    entero('maximoPorUsuario', maximoPorUsuario, 1);
    if (!obtenerUsuarioId) {
      throw new TypeError('createCanvasRecorder: "maximoPorUsuario" requiere "obtenerUsuarioId"');
    }
  }

  const limitesFinales = completarLimites(limites);
  const base = {
    // URL.hostname siempre está en minúsculas.
    directorio: resolve(directorio), hostsPermitidos: hostsPermitidos.map((host) => host.toLowerCase()), navegador, ffmpegPath, limites: limitesFinales, logger,
  };
  const normalizar = (opciones) => normalizarOpciones(opciones, limitesFinales);

  let salida = null;
  const crearDirectorioSalida = async () => {
    if (!directorioSalida) return mkdtemp(join(tmpdir(), 'canvas-recorder-'));
    const carpeta = resolve(directorioSalida);
    await mkdir(carpeta, { recursive: true });
    await borrarHuerfanos(carpeta, retencionMs, logger);
    return carpeta;
  };
  const obtenerDirectorioSalida = async () => {
    salida ??= crearDirectorioSalida().catch((error) => {
      salida = null; // el próximo trabajo vuelve a intentarlo
      throw error;
    });
    const carpeta = await salida;
    // Pudo borrarse mientras el proceso seguía en marcha.
    await mkdir(carpeta, { recursive: true, ...(directorioSalida ? {} : { mode: 0o700 }) });
    return carpeta;
  };

  const trabajos = crearTrabajos({
    ejecutar: (opciones, contexto) => grabarAnimacion(base, opciones, contexto),
    obtenerDirectorioSalida, concurrencia, maximoEnCola, maximoPorUsuario, retencionMs, logger,
  });

  let router = null;

  return {
    /** Se crea al pedirlo: quien solo usa grabar() no recibe avisos del router. */
    get router() {
      router ??= crearRouter(
        { directorio: base.directorio, authMiddleware, obtenerUsuarioId, servirAnimaciones, logger },
        { trabajos, normalizar }
      );
      return router;
    },

    /** Graba directamente a un archivo, sin cola ni HTTP. */
    async grabar(opciones, { archivo, alProgresar, signal } = {}) {
      if (!archivo) throw new TypeError('grabar: "archivo" es requerido');
      const destino = resolve(archivo);
      const normalizadas = normalizar(opciones);
      await mkdir(dirname(destino), { recursive: true });
      return grabarAnimacion(base, normalizadas, { archivo: destino, alProgresar, signal });
    },

    /** Cancela lo pendiente y borra los videos generados por el router. */
    async cerrar() {
      await trabajos.cerrar();
      if (!salida || directorioSalida) return;
      let carpeta;
      try {
        carpeta = await salida;
      } catch (error) {
        logger.warn(`[canvas-recorder] No había carpeta temporal que borrar: ${error.message}`);
        return;
      }
      await rm(carpeta, { recursive: true, force: true });
    },
  };
}

export { ErrorGrabacion } from './errores.js';
export { FORMATOS, MODOS, LIMITES_POR_DEFECTO } from './opciones.js';
export default createCanvasRecorder;
