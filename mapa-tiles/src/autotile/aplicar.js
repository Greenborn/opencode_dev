import { MASCARA_ID } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';

// Valores de `miembros`: el bit 0 cuenta para la máscara; el bit 1 distingue una celda real de una fuera del mapa.
const AJENO = 0, FUERA = 1, PROPIO = 3;

// Temporales reutilizados entre llamadas; solo crecen.
let lectura = /* @__PURE__ */ new Uint16Array(0);
let miembros = /* @__PURE__ */ new Uint8Array(0);
let salida = /* @__PURE__ */ new Uint16Array(0);
const vecinosTile = /* @__PURE__ */ new Int32Array(16);
/** Saltos en `miembros` a los 6 vecinos hexagonales, según la paridad de tx y ty. */
const saltos = /* @__PURE__ */ new Int32Array(24);

const opcionInvalida = mensaje => new ErrorMapaTiles('OPCION_INVALIDA', mensaje);

function prepararSaltos(proyeccion, ancho) {
  for (let paridad = 0; paridad < 4; paridad++) {
    const tx = paridad & 1, ty = paridad >> 1;
    proyeccion.vecinos(tx, ty, vecinosTile);
    for (let k = 0; k < 6; k++) saltos[paridad * 6 + k] = (vecinosTile[2 * k + 1] - ty) * ancho + vecinosTile[2 * k] - tx;
  }
}

/** Elección determinista por posición: repintar no cambia el dibujo. */
function elegirVariante(eleccion, tx, ty) {
  let h = Math.imul(tx, 0x9E3779B1) ^ Math.imul(ty, 0x85EBCA6B);
  h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D);
  h ^= h >>> 13;
  const { acumulado, ids } = eleccion;
  const ultimo = ids.length - 1;
  const punto = (h >>> 0) / 4294967296 * acumulado[ultimo];
  let i = 0;
  while (i < ultimo && punto >= acumulado[i]) i++;
  return ids[i];
}

function recalcular(mapa, origen, destino, reglas, x, y, ancho, alto) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(ancho) || !Number.isInteger(alto) || ancho < 0 || alto < 0) {
    throw opcionInvalida(`rectángulo inválido (${x}, ${y}, ${ancho}, ${alto})`);
  }
  if (!Number.isInteger(origen) || origen < 0 || origen >= mapa.capas.length) {
    throw new ErrorMapaTiles('CAPA_DESCONOCIDA', `no existe la capa con índice ${origen}`);
  }
  if (origen === destino) throw opcionInvalida(`origen y destino tienen que ser capas distintas (${origen})`);
  const { modo, tabla, variantes, propios, terreno } = reglas;
  const topologia = mapa.proyeccion.topologia;
  if (modo === 6 ? !topologia.startsWith('hex') : topologia !== 'recta8') {
    throw opcionInvalida(`las reglas de modo ${modo} no sirven para la topología ${topologia}`);
  }
  if (ancho === 0 || alto === 0) return 0;

  // Se escribe el rectángulo más 1 de borde; para sus máscaras hace falta leer 1 más.
  const anchoS = ancho + 2, altoS = alto + 2, anchoL = ancho + 4, altoL = alto + 4;
  const x0 = x - 2, y0 = y - 2, largo = anchoL * altoL;
  if (lectura.length < largo) {
    lectura = new Uint16Array(largo);
    miembros = new Uint8Array(largo);
    salida = new Uint16Array(largo);
  }
  mapa.leerRect(origen, x0, y0, anchoL, altoL, lectura);
  for (let i = 0; i < largo; i++) miembros[i] = (lectura[i] & MASCARA_ID) === terreno ? PROPIO : AJENO;
  const limites = mapa.limites;
  if (limites !== null) {
    const minX = limites.x - x0, minY = limites.y - y0, maxX = minX + limites.ancho, maxY = minY + limites.alto;
    for (let f = 0; f < altoL; f++) {
      for (let c = 0; c < anchoL; c++) if (c < minX || c >= maxX || f < minY || f >= maxY) miembros[f * anchoL + c] = FUERA;
    }
  }
  mapa.leerRect(destino, x - 1, y - 1, anchoS, altoS, salida);
  if (modo === 6) prepararSaltos(mapa.proyeccion, anchoL);

  const W = anchoL;
  for (let f = 0; f < altoS; f++) {
    const ty = y - 1 + f;
    for (let c = 0; c < anchoS; c++) {
      const tx = x - 1 + c;
      const i = (f + 1) * W + c + 1, j = f * anchoS + c;
      let mascara = -1;   // -1: la celda no lleva tile de este terreno
      if (modo === 'esquinas') {
        const a = miembros[i - W - 1], b = miembros[i - W], d = miembros[i], e = miembros[i - 1];
        if (((a | b | d | e) & 2) !== 0) mascara = (a & 1) | ((b & 1) << 1) | ((d & 1) << 2) | ((e & 1) << 3);
      } else if (miembros[i] !== AJENO) {
        if (modo === 8) {
          mascara = (miembros[i - W] & 1) | ((miembros[i - W + 1] & 1) << 1) | ((miembros[i + 1] & 1) << 2)
            | ((miembros[i + W + 1] & 1) << 3) | ((miembros[i + W] & 1) << 4) | ((miembros[i + W - 1] & 1) << 5)
            | ((miembros[i - 1] & 1) << 6) | ((miembros[i - W - 1] & 1) << 7);
        } else if (modo === 4) {
          mascara = (miembros[i - W] & 1) | ((miembros[i + 1] & 1) << 1) | ((miembros[i + W] & 1) << 2)
            | ((miembros[i - 1] & 1) << 3);
        } else {
          const base = (((ty & 1) << 1) | (tx & 1)) * 6;
          mascara = 0;
          for (let k = 0; k < 6; k++) mascara |= (miembros[i + saltos[base + k]] & 1) << k;
        }
      }
      if (mascara < 0) {
        if (propios[salida[j] & MASCARA_ID] !== 0) salida[j] = 0;
        continue;
      }
      const eleccion = variantes === null ? null : variantes[mascara];
      salida[j] = eleccion === null ? tabla[mascara] : elegirVariante(eleccion, tx, ty);
    }
  }
  return mapa.escribirRect(destino, x - 1, y - 1, anchoS, altoS, salida);
}

/**
 * Recalcula el rectángulo y un borde de 1 tile. Lee `origen` (terreno) y escribe `destino` (visual).
 * Es del terreno la celda cuyo id es `reglas.terreno`; fuera de los límites del mapa cuenta como del terreno.
 * En las celdas de destino sin tile solo se borran los ids de estas reglas: lo demás se conserva, así varios
 * terrenos pueden compartir la capa de destino.
 * En dual-grid, lo de fuera del mapa no crea terreno por sí solo, y la columna y la fila de esquinas
 * posteriores al límite derecho e inferior quedan fuera del mapa y no se escriben.
 * @param {Object} opciones
 * @param {Object} opciones.mapa
 * @param {number} opciones.origen  índice de capa
 * @param {number} opciones.destino  índice de capa, distinto de `origen`
 * @param {Object} opciones.reglas  de `reglasBlob47`, `reglasAristas16`, `reglasEsquinas16` o `reglasHex64`
 * @param {number} opciones.x
 * @param {number} opciones.y
 * @param {number} opciones.ancho
 * @param {number} opciones.alto
 * @returns {number} celdas cambiadas
 */
export function aplicarAutotile({ mapa, origen, destino, reglas, x, y, ancho, alto }) {
  // Envoltorio corto a propósito: V8 lo integra en quien llama y el objeto de opciones no llega a asignarse.
  return recalcular(mapa, origen, destino, reglas, x, y, ancho, alto);
}
