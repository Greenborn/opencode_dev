// Tablas de autotiling. Convención de bits en PLAN_MAPA_TILES.md, tarea T08.
import { ID_MAXIMO, MASCARA_ID } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';

/** Las 47 máscaras canónicas de 8 vecinos, en orden ascendente. Bits: N 1, NE 2, E 4, SE 8, S 16, SO 32, O 64, NO 128. */
export const BLOB_47 = /* @__PURE__ */ (() => {
  const lista = [];
  for (let m = 0; m < 256; m++) {
    const n = m & 1, e = m & 4, s = m & 16, o = m & 64;
    // Una esquina solo cuenta si sus dos lados están presentes.
    if ((m & 2 && !(n && e)) || (m & 8 && !(e && s)) || (m & 32 && !(s && o)) || (m & 128 && !(o && n))) continue;
    lista.push(m);
  }
  return Uint8Array.from(lista);
})();

const vecinosTile = /* @__PURE__ */ new Int32Array(16);
/** Desplazamientos (dx, dy) en el orden de los bits: modo 8 completo; modo 4 toma N, E, S y O. */
const RECTOS = /* @__PURE__ */ Int8Array.of(0, -1, 1, -1, 1, 0, 1, 1, 0, 1, -1, 1, -1, 0, -1, -1);

const opcionInvalida = mensaje => new ErrorMapaTiles('OPCION_INVALIDA', mensaje);

/**
 * Máscara de vecinos del mismo terreno. Fuera de los límites del mapa cuenta como mismo terreno.
 * Para recorrer zonas está `aplicarAutotile`, que no busca el chunk una vez por vecino.
 * @param {Object} mapa
 * @param {number} capa
 * @param {number} tx
 * @param {number} ty
 * @param {(celda:number) => boolean} pertenece  indica si una celda es del terreno
 * @param {4|6|8} modo  8, 4 (N 1, E 2, S 4, O 8) o 6 (hexagonal, en el orden de `proyeccion.vecinos`)
 * @returns {number} máscara sin reducir las esquinas
 */
export function mascaraVecinos(mapa, capa, tx, ty, pertenece, modo) {
  if (modo !== 4 && modo !== 6 && modo !== 8) throw opcionInvalida(`modo tiene que ser 4, 6 u 8 (${modo})`);
  if (modo === 6 && mapa.proyeccion.vecinos(tx, ty, vecinosTile) !== 6) {
    throw opcionInvalida(`el modo 6 necesita una proyección hexagonal (${mapa.proyeccion.topologia})`);
  }
  const limites = mapa.limites;
  let mascara = 0;
  for (let k = 0; k < modo; k++) {
    let x, y;
    if (modo === 6) {
      // `pertenece` podría volver a llamar acá y pisar el temporal.
      mapa.proyeccion.vecinos(tx, ty, vecinosTile);
      x = vecinosTile[2 * k]; y = vecinosTile[2 * k + 1];
    } else {
      const d = modo === 8 ? 2 * k : 4 * k;
      x = tx + RECTOS[d]; y = ty + RECTOS[d + 1];
    }
    const fuera = limites !== null
      && (x < limites.x || y < limites.y || x >= limites.x + limites.ancho || y >= limites.y + limites.alto);
    if (fuera || pertenece(mapa.obtenerCelda(capa, x, y))) mascara |= 1 << k;
  }
  return mascara;
}

const esId = id => Number.isInteger(id) && id >= 0 && id <= ID_MAXIMO;

/** Convierte `{ [id]: [{ id, peso }] }` en una lista indexada por máscara, lista para elegir sin asignar. */
function prepararVariantes(tabla, variantes) {
  if (variantes === undefined || variantes === null) return null;
  const porMascara = new Array(tabla.length).fill(null);
  for (const [clave, lista] of Object.entries(variantes)) {
    const base = Number(clave);
    if (!esId(base) || base === 0 || !tabla.includes(base)) throw opcionInvalida(`variantes: el id ${clave} no está en la tabla`);
    if (!Array.isArray(lista) || lista.length === 0) throw opcionInvalida(`variantes[${clave}] tiene que ser una lista no vacía (${lista})`);
    const ids = new Uint16Array(lista.length), acumulado = new Float64Array(lista.length);
    let total = 0;
    for (let i = 0; i < lista.length; i++) {
      const { id, peso } = lista[i];
      if (!esId(id) || id === 0) throw opcionInvalida(`variantes[${clave}]: id inválido (${id})`);
      if (!(Number.isFinite(peso) && peso > 0)) throw opcionInvalida(`variantes[${clave}]: peso inválido (${peso})`);
      total += peso;
      ids[i] = id;
      acumulado[i] = total;
    }
    const eleccion = { ids, acumulado };
    for (let m = 0; m < tabla.length; m++) if (tabla[m] === base) porMascara[m] = eleccion;
  }
  return porMascara;
}

/**
 * @param {number} cantidad  imágenes del juego de tiles
 * @param {Uint8Array|number[]} mascaras  máscara que corresponde a cada imagen
 */
function crearReglas(modo, largo, cantidad, mascaras, { terreno, primerId, ids, variantes }) {
  if (!esId(terreno) || terreno === 0) throw opcionInvalida(`terreno tiene que ser un id de 1 a ${ID_MAXIMO} (${terreno})`);
  if ((ids === undefined) === (primerId === undefined)) throw opcionInvalida(`hay que indicar primerId o ids, uno de los dos (${primerId}, ${ids})`);
  if (ids !== undefined && ids.length !== cantidad) throw opcionInvalida(`ids tiene que tener ${cantidad} elementos (${ids.length})`);
  const tabla = new Uint16Array(largo);
  for (let k = 0; k < cantidad; k++) {
    const id = ids === undefined ? primerId + k : ids[k];
    if (!esId(id)) throw opcionInvalida(`id de tile inválido (${id})`);
    tabla[mascaras === null ? k : mascaras[k]] = id;
  }
  return { terreno, modo, tabla, variantes: prepararVariantes(tabla, variantes), propios: null };
}

/** Marca los ids que escriben las reglas: son los únicos que `aplicarAutotile` borra. */
function marcarPropios(reglas) {
  const propios = new Uint8Array(MASCARA_ID + 1);
  for (let m = 0; m < reglas.tabla.length; m++) {
    propios[reglas.tabla[m]] = 1;
    const eleccion = reglas.variantes === null ? null : reglas.variantes[m];
    if (eleccion !== null) for (let i = 0; i < eleccion.ids.length; i++) propios[eleccion.ids[i]] = 1;
  }
  propios[0] = 0;
  reglas.propios = propios;
  return reglas;
}

/**
 * Blob de 47: `ids[k]` o `primerId + k`, con `k` la posición de la máscara en `BLOB_47`.
 * @param {{terreno:number, primerId?:number, ids?:ArrayLike<number>, variantes?:Object}} opciones
 *   `terreno`: id de la capa de origen; `variantes`: `{ [id]: [{ id, peso }] }`
 * @returns {{terreno:number, modo:8, tabla:Uint16Array, variantes:Array|null, propios:Uint8Array}}
 */
export function reglasBlob47({ terreno, primerId, ids, variantes }) {
  const reglas = crearReglas(8, 256, BLOB_47.length, BLOB_47, { terreno, primerId, ids, variantes });
  // Cada máscara toma el tile de su forma reducida (sin las esquinas que no tienen sus dos lados).
  const elecciones = reglas.variantes;
  for (let m = 0; m < 256; m++) {
    let r = m;
    if ((m & 5) !== 5) r &= ~2;
    if ((m & 20) !== 20) r &= ~8;
    if ((m & 80) !== 80) r &= ~32;
    if ((m & 65) !== 65) r &= ~128;
    reglas.tabla[m] = reglas.tabla[r];
    if (elecciones !== null) elecciones[m] = elecciones[r];
  }
  return marcarPropios(reglas);
}

/** 16 tiles según los lados (N 1, E 2, S 4, O 8): `ids[mascara]` o `primerId + mascara`. */
export function reglasAristas16({ terreno, primerId, ids, variantes }) {
  return marcarPropios(crearReglas(4, 16, 16, null, { terreno, primerId, ids, variantes }));
}

/**
 * Dual-grid: el tile de destino depende de las 4 celdas de terreno que tocan su esquina superior izquierda
 * ((x-1, y-1) 1, (x, y-1) 2, (x, y) 4, (x-1, y) 8). La capa de destino se dibuja corrida medio tile hacia
 * arriba y a la izquierda. Son 15 imágenes: la máscara `m` usa `ids[m - 1]` o `primerId + m - 1`; con 0 no hay tile.
 */
export function reglasEsquinas16({ terreno, primerId, ids, variantes }) {
  const mascaras = Uint8Array.from({ length: 15 }, (_, k) => k + 1);
  return marcarPropios(crearReglas('esquinas', 16, 15, mascaras, { terreno, primerId, ids, variantes }));
}

/** 64 tiles para mapas hexagonales: un bit por vecino en el orden de `proyeccion.vecinos`; `ids[mascara]` o `primerId + mascara`. */
export function reglasHex64({ terreno, primerId, ids, variantes }) {
  return marcarPropios(crearReglas(6, 64, 64, null, { terreno, primerId, ids, variantes }));
}
