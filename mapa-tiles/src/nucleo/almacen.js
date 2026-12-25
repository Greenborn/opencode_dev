// Almacén de chunks: arenas Uint16Array, metadatos SoA y tabla hash abierta. Interno (no se exporta).
// Layout de memoria en PLAN_MAPA_TILES.md, sección 5.2.
import { CELDAS_CHUNK } from './constantes.js';
import { ErrorMapaTiles } from './errores.js';

const BITS_PAGINA = 6;                      // 64 chunks por página
const CHUNKS_PAGINA = 1 << BITS_PAGINA;
const MASCARA_PAGINA = CHUNKS_PAGINA - 1;
const BITS_DESPLAZAMIENTO = 10;             // 1024 celdas por chunk

const dispersar = (capa, cx, cy) => {
  const h = Math.imul(cx, 0x9E3779B1) ^ Math.imul(cy, 0x85EBCA6B) ^ Math.imul(capa, 0xC2B2AE35);
  return h ^ (h >>> 15);
};

/**
 * Los arreglos de metadatos se reemplazan al crecer: leerlos del almacén cada vez, sin guardarlos.
 * Las páginas no se mueven nunca.
 * @returns {Object} { cx, cy, capa, version, llenas, banderas, paginas, buscar, crear, liberar, desplazamiento, cantidad, bytes }
 */
export function crearAlmacen({ chunksIniciales }) {
  if (!Number.isInteger(chunksIniciales) || chunksIniciales < 1) {
    throw new ErrorMapaTiles('OPCION_INVALIDA', `chunksIniciales debe ser un entero mayor que 0 (${chunksIniciales})`);
  }
  let capacidad = chunksIniciales;
  let usados = 0;           // índices entregados alguna vez
  let cantidadLibres = 0;
  let libres = new Int32Array(capacidad);
  let tabla = null;         // valor i + 1; 0 = vacío
  let mascara = 0;
  // Memoria del último chunk encontrado.
  let ultimoI = -1, ultimaCapa = 0, ultimoCx = 0, ultimoCy = 0;

  function insertar(i) {
    let k = dispersar(almacen.capa[i], almacen.cx[i], almacen.cy[i]) & mascara;
    while (tabla[k] !== 0) k = (k + 1) & mascara;
    tabla[k] = i + 1;
  }

  /** La tabla queda con al menos el doble de entradas que la capacidad: carga máxima 50 %. */
  function crearTabla() {
    let lado = 2;
    while (lado < capacidad * 2) lado *= 2;
    tabla = new Int32Array(lado);
    mascara = lado - 1;
  }

  function contarBytes() {
    // Por chunk: cx, cy, version y libres (4 cada uno), llenas (2), capa y banderas (1 cada uno).
    almacen.bytes = almacen.paginas.length * CHUNKS_PAGINA * CELDAS_CHUNK * 2 + capacidad * 20 + tabla.byteLength;
  }

  function agregarPagina() {
    almacen.paginas.push(new Uint16Array(CHUNKS_PAGINA * CELDAS_CHUNK));
    contarBytes();
  }

  function ampliar(arreglo) {
    const nuevo = new arreglo.constructor(capacidad);
    nuevo.set(arreglo);
    return nuevo;
  }

  // Solo se llama sin índices libres: todos los i < usados están ocupados.
  function crecer() {
    capacidad *= 2;
    almacen.cx = ampliar(almacen.cx);
    almacen.cy = ampliar(almacen.cy);
    almacen.capa = ampliar(almacen.capa);
    almacen.version = ampliar(almacen.version);
    almacen.llenas = ampliar(almacen.llenas);
    almacen.banderas = ampliar(almacen.banderas);
    libres = ampliar(libres);
    crearTabla();
    for (let i = 0; i < usados; i++) insertar(i);
    contarBytes();
  }

  const almacen = {
    cx: new Int32Array(capacidad),
    cy: new Int32Array(capacidad),
    capa: new Uint8Array(capacidad),
    version: new Uint32Array(capacidad),    // la escribe el mapa; 0 = libre
    llenas: new Uint16Array(capacidad),
    banderas: new Uint8Array(capacidad),
    paginas: [],
    cantidad: 0,
    bytes: 0,       // propiedad simple: un getter en el literal deja el objeto en modo diccionario (lento)

    /** @returns {number} índice del chunk, o -1 */
    buscar(capa, cx, cy) {
      if (cx === ultimoCx && cy === ultimoCy && capa === ultimaCapa && ultimoI >= 0) return ultimoI;
      let k = dispersar(capa, cx, cy) & mascara;
      for (let v = tabla[k]; v !== 0; v = tabla[k]) {
        const i = v - 1;
        if (almacen.cx[i] === cx && almacen.cy[i] === cy && almacen.capa[i] === capa) {
          ultimoI = i; ultimaCapa = capa; ultimoCx = cx; ultimoCy = cy;
          return i;
        }
        k = (k + 1) & mascara;
      }
      return -1;
    },

    /** El chunk no debe existir. @returns {number} índice, con las celdas en cero y version 0 */
    crear(capa, cx, cy) {
      let i;
      if (cantidadLibres > 0) i = libres[--cantidadLibres];
      else {
        if (usados === capacidad) crecer();
        i = usados++;
      }
      while ((i >> BITS_PAGINA) >= almacen.paginas.length) agregarPagina();
      const desde = almacen.desplazamiento(i);
      almacen.paginas[i >> BITS_PAGINA].fill(0, desde, desde + CELDAS_CHUNK);
      almacen.cx[i] = cx;
      almacen.cy[i] = cy;
      almacen.capa[i] = capa;
      almacen.version[i] = 0;
      almacen.llenas[i] = 0;
      almacen.banderas[i] = 0;
      insertar(i);
      almacen.cantidad++;
      return i;
    },

    /** Borrado con corrimiento hacia atrás, sin marcas. `i` debe estar en uso. */
    liberar(i) {
      let hueco = dispersar(almacen.capa[i], almacen.cx[i], almacen.cy[i]) & mascara;
      while (tabla[hueco] !== i + 1) hueco = (hueco + 1) & mascara;
      for (let k = (hueco + 1) & mascara; tabla[k] !== 0; k = (k + 1) & mascara) {
        const j = tabla[k] - 1;
        const origen = dispersar(almacen.capa[j], almacen.cx[j], almacen.cy[j]) & mascara;
        // Se puede mover al hueco si su posición natural no está después del hueco.
        if (((k - origen) & mascara) >= ((k - hueco) & mascara)) {
          tabla[hueco] = tabla[k];
          hueco = k;
        }
      }
      tabla[hueco] = 0;
      ultimoI = -1;
      almacen.version[i] = 0;
      almacen.llenas[i] = 0;
      almacen.banderas[i] = 0;
      libres[cantidadLibres++] = i;
      almacen.cantidad--;
    },

    /** Posición de la primera celda del chunk dentro de `paginas[i >> 6]`. */
    desplazamiento(i) {
      return (i & MASCARA_PAGINA) << BITS_DESPLAZAMIENTO;
    },
  };

  crearTabla();
  for (let p = Math.ceil(capacidad / CHUNKS_PAGINA); p > 0; p--) agregarPagina();
  return almacen;
}
