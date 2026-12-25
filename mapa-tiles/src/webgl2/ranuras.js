import { CAPAS_MAXIMAS, LADO_DIRECTORIO } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';

const MASCARA_DIRECTORIO = LADO_DIRECTORIO - 1;
const ENTRADAS_POR_CAPA = LADO_DIRECTORIO * LADO_DIRECTORIO;

/**
 * Residencia de chunks en GPU (PLAN_MAPA_TILES.md, 6.2). Una ranura libre tiene `_indice = -1`; una ranura con
 * `_version = 0` todavía no se subió. Invariante: la única entrada del directorio que puede señalar a una ranura
 * es la de sus coordenadas actuales, y solo con contenido ya subido para ellas.
 */
class Ranuras {
  constructor(cantidad, capas) {
    const filas = capas * LADO_DIRECTORIO;
    /** Entrada de (capa, cx, cy): x = cx & 63, y = capa * 64 + (cy & 63). Vale ranura + 1, o 0 sin chunk. */
    this.directorio = new Uint16Array(capas * ENTRADAS_POR_CAPA);
    /** Filas modificadas: intervalo [filaSuciaDesde, filaSuciaHasta). Sin cambios si Desde >= Hasta. */
    this.filaSuciaDesde = filas;
    this.filaSuciaHasta = 0;
    /** Pares (ranura, indiceChunk) a subir en este cuadro. */
    this.subidas = new Int32Array(cantidad * 2);
    this.cantidadSubidas = 0;
    /** Ranuras ocupadas. */
    this.usadas = 0;

    this._filas = filas;
    this._cantidad = cantidad;
    this._cuadro = 0;
    this._reloj = 0;
    this._sinLugar = false;           // ya se recorrió todo el reloj en este cuadro sin encontrar lugar
    this._ranuraDeChunk = new Int32Array(cantidad).fill(-1);
    this._indice = new Int32Array(cantidad).fill(-1);
    this._capa = new Uint8Array(cantidad);
    this._cx = new Int32Array(cantidad);
    this._cy = new Int32Array(cantidad);
    this._version = new Uint32Array(cantidad);          // versión subida
    this._versionPedida = new Uint32Array(cantidad);    // versión de la subida encolada
    this._uso = new Int32Array(cantidad);               // último cuadro en que se pidió
    this._encolada = new Int32Array(cantidad);          // último cuadro en que se encoló
  }

  iniciarCuadro() {
    this._cuadro = (this._cuadro + 1) | 0;
    this._sinLugar = false;
    this.cantidadSubidas = 0;
  }

  /**
   * Se llama para toda posición visible, con `indiceChunk = -1` si no hay chunk.
   * @returns {0|1|-1} 0 lista, 1 encolada, -1 sin lugar. Sin chunk devuelve 0.
   */
  pedir(capa, cx, cy, indiceChunk, version) {
    const fila = capa * LADO_DIRECTORIO + (cy & MASCARA_DIRECTORIO);
    const entrada = fila * LADO_DIRECTORIO + (cx & MASCARA_DIRECTORIO);
    const senalada = this.directorio[entrada] - 1;
    if (indiceChunk < 0) {
      // También se borra si la ranura es de estas coordenadas: el chunk ya no existe.
      if (senalada >= 0) this._escribir(entrada, fila, 0);
      return 0;
    }
    // Un chunk que está 64 más lejos no debe verse mientras este espera su subida o no tiene lugar.
    if (senalada >= 0 && !this._esDe(senalada, capa, cx, cy)) this._escribir(entrada, fila, 0);

    if (indiceChunk >= this._ranuraDeChunk.length) this._crecer(indiceChunk);
    let r = this._ranuraDeChunk[indiceChunk];
    if (r < 0 || this._indice[r] !== indiceChunk) {
      r = this._tomar();
      if (r < 0) return -1;
      this._indice[r] = indiceChunk;
      this._ranuraDeChunk[indiceChunk] = r;
      this._asignar(r, capa, cx, cy);
    } else if (!this._esDe(r, capa, cx, cy)) {
      // Índice reciclado por el almacén: se reutiliza la ranura para las coordenadas nuevas.
      this._despublicar(r);
      this._asignar(r, capa, cx, cy);
    }
    this._uso[r] = this._cuadro;

    if (this._version[r] === version) {
      if (this.directorio[entrada] !== r + 1) this._escribir(entrada, fila, r + 1);
      return 0;
    }
    this._versionPedida[r] = version;
    if (this._encolada[r] !== this._cuadro) {
      this._encolada[r] = this._cuadro;
      const k = this.cantidadSubidas++;
      this.subidas[k * 2] = r;
      this.subidas[k * 2 + 1] = indiceChunk;
    }
    return 1;
  }

  /** La subida `k` (0 <= k < cantidadSubidas) se hizo: guarda la versión y publica en el directorio. */
  confirmar(k) {
    const r = this.subidas[k * 2];
    this._version[r] = this._versionPedida[r];
    const fila = this._capa[r] * LADO_DIRECTORIO + (this._cy[r] & MASCARA_DIRECTORIO);
    const entrada = fila * LADO_DIRECTORIO + (this._cx[r] & MASCARA_DIRECTORIO);
    if (this.directorio[entrada] !== r + 1) this._escribir(entrada, fila, r + 1);
  }

  limpiarSucias() {
    this.filaSuciaDesde = this._filas;
    this.filaSuciaHasta = 0;
  }

  /** Olvida todas las ranuras (contexto perdido). El directorio queda en cero y entero por subir. */
  vaciar() {
    this.directorio.fill(0);
    this.filaSuciaDesde = 0;
    this.filaSuciaHasta = this._filas;
    this._ranuraDeChunk.fill(-1);
    this._indice.fill(-1);
    this._version.fill(0);
    this._uso.fill(0);
    this._encolada.fill(0);
    this.cantidadSubidas = 0;
    this.usadas = 0;
    this._reloj = 0;
    this._sinLugar = false;
  }

  _esDe(r, capa, cx, cy) {
    return this._cx[r] === cx && this._cy[r] === cy && this._capa[r] === capa;
  }

  _asignar(r, capa, cx, cy) {
    this._capa[r] = capa;
    this._cx[r] = cx;
    this._cy[r] = cy;
    this._version[r] = 0;
  }

  _escribir(entrada, fila, valor) {
    this.directorio[entrada] = valor;
    if (fila < this.filaSuciaDesde) this.filaSuciaDesde = fila;
    if (fila >= this.filaSuciaHasta) this.filaSuciaHasta = fila + 1;
  }

  /** Borra la entrada de las coordenadas de la ranura, solo si todavía la señala. */
  _despublicar(r) {
    const fila = this._capa[r] * LADO_DIRECTORIO + (this._cy[r] & MASCARA_DIRECTORIO);
    const entrada = fila * LADO_DIRECTORIO + (this._cx[r] & MASCARA_DIRECTORIO);
    if (this.directorio[entrada] === r + 1) this._escribir(entrada, fila, 0);
  }

  /** Reloj circular: primera ranura libre o no usada en este cuadro ni en el anterior; -1 si no hay. */
  _tomar() {
    if (this._sinLugar) return -1;
    const cantidad = this._cantidad, mascara = cantidad - 1;
    for (let n = 0; n < cantidad; n++) {
      const r = this._reloj;
      this._reloj = (r + 1) & mascara;
      const anterior = this._indice[r];
      if (anterior < 0) {
        this.usadas++;
        return r;
      }
      if (((this._cuadro - this._uso[r]) | 0) >= 2) {
        this._despublicar(r);
        if (this._ranuraDeChunk[anterior] === r) this._ranuraDeChunk[anterior] = -1;
        return r;
      }
    }
    this._sinLugar = true;
    return -1;
  }

  _crecer(indice) {
    let largo = this._ranuraDeChunk.length;
    while (largo <= indice) largo *= 2;
    const nuevo = new Int32Array(largo).fill(-1);
    nuevo.set(this._ranuraDeChunk);
    this._ranuraDeChunk = nuevo;
  }
}

/**
 * Residencia de chunks en GPU: ranuras, LRU y directorio toroidal. Lógica pura, sin llamadas a gl. Interno.
 * @param {Object} opciones
 * @param {256|1024|4096} opciones.cantidad  ranuras
 * @param {number} opciones.capas  1 a CAPAS_MAXIMAS; fija el alto del directorio (64 * capas filas)
 */
export function crearRanuras({ cantidad, capas }) {
  if (cantidad !== 256 && cantidad !== 1024 && cantidad !== 4096) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `crearRanuras: "cantidad" debe ser 256, 1024 o 4096; se recibió ${cantidad}`);
  }
  if (!Number.isInteger(capas) || capas < 1 || capas > CAPAS_MAXIMAS) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `crearRanuras: "capas" debe ser un entero de 1 a ${CAPAS_MAXIMAS}; se recibió ${capas}`);
  }
  return new Ranuras(cantidad, capas);
}
