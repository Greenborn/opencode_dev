import { separarPath } from './archivos.js';
import { ErrorGrabacion } from './errores.js';

export const FORMATOS = ['mp4', 'webm', 'gif'];
export const MODOS = ['cuadros', 'captura'];

export const LIMITES_POR_DEFECTO = {
  duracionMaxima: 60, // segundos de video
  fpsMaximo: 60,
  ladoMaximo: 1920, // px: el video se reduce en proporción si el canvas es mayor
  tiempoCargaMs: 30_000, // carga del HTML y aparición del canvas
  tiempoCuadroMs: 15_000, // máximo que puede tardar un cuadro
  tiempoTotalMs: 1_800_000, // máximo de toda la grabación, incluida la codificación
};

const invalida = (mensaje) => new ErrorGrabacion('OPCION_INVALIDA', mensaje, 400);

function numero(nombre, valor, minimo, maximo, { entero = false } = {}) {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || (entero && !Number.isInteger(valor))) {
    throw invalida(`${nombre} debe ser un número${entero ? ' entero' : ''}`);
  }
  if (valor < minimo || valor > maximo) {
    throw invalida(`${nombre} debe estar entre ${minimo} y ${maximo}`);
  }
  return valor;
}

/** Valida las opciones de una grabación y completa los valores por defecto documentados. */
export function normalizarOpciones(opciones, limites) {
  if (!opciones || typeof opciones !== 'object') throw invalida('Faltan las opciones de grabación');
  const {
    path,
    duracion,
    fps = 30,
    formato = 'mp4',
    selector = 'canvas',
    ancho = 1280,
    alto = 720,
    refresco = 60,
    esperarSenal = false,
    fondo = null,
    modo = 'cuadros',
  } = opciones;

  if (typeof path !== 'string' || !path.trim()) throw invalida('path es requerido');
  if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(path)) {
    throw invalida('path debe ser relativo al directorio de animaciones, no una URL');
  }
  if (!/\.html?$/i.test(separarPath(path).ruta)) throw invalida('path debe apuntar a un archivo .html');
  if (duracion === undefined || duracion === null) throw invalida('duracion (segundos) es requerida');
  if (!FORMATOS.includes(formato)) throw invalida(`formato debe ser uno de: ${FORMATOS.join(', ')}`);
  if (!MODOS.includes(modo)) throw invalida(`modo debe ser uno de: ${MODOS.join(', ')}`);
  if (modo === 'captura' && formato === 'gif') throw invalida('el modo captura no admite gif');
  if (typeof selector !== 'string' || !selector.trim()) throw invalida('selector debe ser un selector CSS');
  if (typeof esperarSenal !== 'boolean') throw invalida('esperarSenal debe ser booleano');
  if (fondo !== null && typeof fondo !== 'string') throw invalida('fondo debe ser un color CSS');

  return {
    path: path.replace(/^\/+/, ''),
    duracion: numero('duracion', duracion, 0.1, limites.duracionMaxima),
    // Un GIF no representa más de 50 cuadros por segundo (retardo mínimo de 2 centésimas).
    fps: numero('fps', fps, 1, formato === 'gif' ? Math.min(50, limites.fpsMaximo) : limites.fpsMaximo, { entero: true }),
    formato,
    selector,
    ancho: numero('ancho', ancho, 16, 3840, { entero: true }),
    alto: numero('alto', alto, 16, 3840, { entero: true }),
    refresco: numero('refresco', refresco, 1, 240, { entero: true }),
    esperarSenal,
    fondo,
    modo,
  };
}
