import { ErrorMapaTiles } from '../nucleo/errores.js';
import { ordenarPorClave } from './orden.js';

const CAPACIDAD_MAXIMA = 65535;
const ACTIVO = 1;
const OCULTO = 2;

// Estado de cada id respecto de `orden`.
const FUERA = 0;
const EN_ORDEN = 1;
const VENCIDO = 2; // se quitó estando en `orden`: su entrada se descarta aunque el id se haya reutilizado

/**
 * Sprites en arreglos paralelos (SoA) de capacidad fija. Contrato en PLAN_MAPA_TILES.md, sección 5.9.
 *
 * Los arreglos se escriben directamente por id; quien lo hace debe subir `version`. `agregar`, `quitar` y `vaciar`
 * la suben solos. `ordenar()` deja en `orden[0..devuelto)` los ids activos y no ocultos, de menor a mayor `claveY`.
 * @param {{capacidad:number}} opciones capacidad entera de 1 a 65.535
 * @returns {Object} { x, y, claveY, escala, rotacion, marco, tinte, banderas, cantidad, limite, version,
 *   agregar, quitar, vaciar, orden, ordenar }
 */
export function crearLoteSprites({ capacidad }) {
  if (!Number.isInteger(capacidad) || capacidad < 1 || capacidad > CAPACIDAD_MAXIMA) {
    throw new ErrorMapaTiles('ARGUMENTO_INVALIDO',
      `crearLoteSprites: "capacidad" debe ser un entero de 1 a ${CAPACIDAD_MAXIMA} (se recibió ${capacidad})`);
  }
  const ocupados = new Uint8Array(capacidad);
  const estados = new Uint8Array(capacidad);
  const auxiliar = new Uint16Array(capacidad);
  // Pila de ids libres: el tope es libres[cantidadLibres - 1]; al principio salen 0, 1, 2...
  const libres = new Uint16Array(capacidad);
  let cantidadLibres = 0;
  let ordenados = 0;

  function llenarPila() {
    for (let i = 0; i < capacidad; i++) libres[i] = capacidad - 1 - i;
    cantidadLibres = capacidad;
  }
  llenarPila();

  const lote = {
    x: new Float32Array(capacidad),
    y: new Float32Array(capacidad),
    claveY: new Float32Array(capacidad),
    escala: new Float32Array(capacidad),
    rotacion: new Float32Array(capacidad),
    marco: new Uint16Array(capacidad),
    tinte: new Uint32Array(capacidad),
    banderas: new Uint8Array(capacidad),
    orden: new Uint16Array(capacidad),
    cantidad: 0,
    limite: 0,
    version: 0,

    /** @returns {number} id estable hasta `quitar`, o -1 si el lote está lleno */
    agregar(marco, x, y, claveY = y) {
      if (cantidadLibres === 0) return -1;
      const id = libres[--cantidadLibres];
      ocupados[id] = 1;
      lote.marco[id] = marco;
      lote.x[id] = x;
      lote.y[id] = y;
      lote.claveY[id] = claveY;
      lote.escala[id] = 1;
      lote.rotacion[id] = 0;
      lote.tinte[id] = 0xffffffff;
      lote.banderas[id] = ACTIVO;
      lote.cantidad++;
      if (id >= lote.limite) lote.limite = id + 1;
      lote.version++;
      return id;
    },

    /** @returns {boolean} false si el id no estaba en uso */
    quitar(id) {
      if (ocupados[id] !== 1) return false;
      ocupados[id] = 0;
      lote.banderas[id] = 0;
      if (estados[id] === EN_ORDEN) estados[id] = VENCIDO;
      libres[cantidadLibres++] = id;
      lote.cantidad--;
      while (lote.limite > 0 && ocupados[lote.limite - 1] === 0) lote.limite--;
      lote.version++;
      return true;
    },

    vaciar() {
      ocupados.fill(0);
      estados.fill(FUERA);
      lote.banderas.fill(0);
      llenarPila();
      ordenados = 0;
      lote.cantidad = 0;
      lote.limite = 0;
      lote.version++;
    },

    /** Actualiza `orden` sin asignar memoria. @returns {number} cantidad de sprites visibles */
    ordenar() {
      const orden = lote.orden, banderas = lote.banderas;
      // Conserva el orden anterior de los que siguen visibles.
      let n = 0;
      for (let i = 0; i < ordenados; i++) {
        const id = orden[i];
        if (estados[id] === EN_ORDEN && (banderas[id] & (ACTIVO | OCULTO)) === ACTIVO) orden[n++] = id;
        else estados[id] = FUERA;
      }
      // Los nuevos (o vueltos a mostrar) van al final.
      const limite = lote.limite;
      for (let id = 0; id < limite; id++) {
        if (estados[id] === FUERA && ocupados[id] === 1 && (banderas[id] & (ACTIVO | OCULTO)) === ACTIVO) {
          estados[id] = EN_ORDEN;
          orden[n++] = id;
        }
      }
      ordenados = n;
      ordenarPorClave(orden, lote.claveY, n, auxiliar);
      return n;
    },
  };
  return lote;
}
