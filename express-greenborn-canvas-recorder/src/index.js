import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { grabarAnimacion } from './grabador.js';
import { LIMITES_POR_DEFECTO, normalizarOpciones } from './opciones.js';
import { crearRouter } from './router.js';
import { crearTrabajos } from './trabajos.js';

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

  const limitesFinales = { ...LIMITES_POR_DEFECTO, ...limites };
  const base = {
    directorio: resolve(directorio), hostsPermitidos, navegador, ffmpegPath, limites: limitesFinales, logger,
  };
  const normalizar = (opciones) => normalizarOpciones(opciones, limitesFinales);

  let salida = null;
  const obtenerDirectorioSalida = () => {
    salida ??= directorioSalida
      ? mkdir(directorioSalida, { recursive: true }).then(() => resolve(directorioSalida))
      : mkdtemp(join(tmpdir(), 'canvas-recorder-'));
    return salida;
  };

  const trabajos = crearTrabajos({
    ejecutar: (opciones, contexto) => grabarAnimacion(base, opciones, contexto),
    obtenerDirectorioSalida, concurrencia, maximoEnCola, retencionMs, logger,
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
      if (salida && !directorioSalida) await rm(await salida, { recursive: true, force: true });
    },
  };
}

export { ErrorGrabacion } from './errores.js';
export { FORMATOS, MODOS, LIMITES_POR_DEFECTO } from './opciones.js';
export default createCanvasRecorder;
