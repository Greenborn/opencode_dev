// Lector de GBTM 1 (PLAN_MAPA_TILES.md, sección 5.10). El contenido es no confiable: todo se acota antes de reservar.
import { BITS_CHUNK, CELDAS_CHUNK } from '../nucleo/constantes.js';
import { ErrorMapaTiles } from '../nucleo/errores.js';
import { validarModelo } from '../nucleo/modelo.js';

const PROYECCIONES = ['ortogonal', 'isometrica', 'hexagonal'];
const RANGO_CHUNK = (1 << 24) >> BITS_CHUNK;

function fallar(mensaje) {
  throw new ErrorMapaTiles('BINARIO_INVALIDO', mensaje);
}
function exigir(condicion, mensaje, valor) {
  if (!condicion) fallar(`${mensaje} (${valor})`);
}

/** ArrayBuffer o vista → Uint8Array sin copiar. */
function bytesDe(buffer) {
  if (ArrayBuffer.isView(buffer)) return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  exigir(buffer instanceof ArrayBuffer, 'se esperaba un ArrayBuffer', buffer);
  return new Uint8Array(buffer);
}

/**
 * Solo cabecera e índice: permite pedir chunks sueltos con HTTP Range. `buffer` puede terminar al final del índice.
 * @returns {{proyeccion:Object, limites:Object|null, cantidadCapas:number, inicioDatos:number, inicioJson:number,
 *   largoJson:number, chunks:Array<{capa:number, cx:number, cy:number, desde:number, largo:number, codificacion:number}>}}
 *   `desde` es la posición en el archivo completo
 */
export function leerIndice(buffer) {
  const bytes = bytesDe(buffer);
  exigir(bytes.length >= 64, 'archivo más corto que la cabecera', bytes.length);
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = p => vista.getUint32(p, true), i32 = p => vista.getInt32(p, true), f32 = p => vista.getFloat32(p, true);

  exigir(u32(0) === 0x4D544247, 'no es un archivo GBTM', u32(0));
  exigir(vista.getUint16(4, true) === 1, 'versión no soportada', vista.getUint16(4, true));
  exigir(vista.getUint16(6, true) === 0 && u32(60) === 0, 'banderas o reservado distintos de 0', vista.getUint16(6, true));
  const tipo = bytes[8], eje = bytes[9], indice = bytes[10], cantidadCapas = bytes[11];
  exigir(tipo < 3 && eje < 2 && indice < 2, 'proyección desconocida', `${tipo}, ${eje}, ${indice}`);
  const proyeccion = {
    tipo: PROYECCIONES[tipo], anchoTile: f32(12), altoTile: f32(16), lado: f32(20),
    eje: eje === 1 ? 'y' : 'x', indice: indice === 1 ? 'impar' : 'par',
  };
  const limites = i32(32) === 0 ? null : { x: i32(24), y: i32(28), ancho: i32(32), alto: i32(36) };

  const cantidad = u32(40), inicioIndice = u32(44), inicioDatos = u32(48), inicioJson = u32(52), largoJson = u32(56);
  const finIndice = inicioIndice + cantidad * 16;
  exigir(inicioIndice >= 64 && finIndice <= bytes.length, 'índice fuera del archivo', cantidad);
  exigir(inicioDatos >= finIndice && inicioJson >= inicioDatos, 'secciones superpuestas', inicioDatos);

  const chunks = [];
  let anterior = null;
  for (let p = inicioIndice; p < finIndice; p += 16) {
    const cx = i32(p), cy = i32(p + 4), desde = inicioDatos + u32(p + 8), largo = vista.getUint16(p + 12, true);
    const capa = bytes[p + 14], codificacion = bytes[p + 15];
    exigir(Math.abs(cx) < RANGO_CHUNK && Math.abs(cy) < RANGO_CHUNK && capa < cantidadCapas, 'chunk fuera de rango', `${capa}, ${cx}, ${cy}`);
    exigir(codificacion === 0 ? largo === 2 : codificacion === 1 ? largo === CELDAS_CHUNK * 2
      : codificacion === 2 && largo > 0 && largo % 4 === 0, 'codificación o largo inválidos', `${codificacion}, ${largo}`);
    exigir(desde + largo <= inicioJson, 'chunk fuera de los datos', desde);
    // Orden estricto (capa, cy, cx): además descarta repetidos.
    exigir(anterior === null || (capa - anterior.capa || cy - anterior.cy || cx - anterior.cx) > 0, 'índice desordenado', p);
    anterior = { capa, cx, cy, desde, largo, codificacion };
    chunks.push(anterior);
  }
  return { proyeccion, limites, cantidadCapas, inicioDatos, inicioJson, largoJson, chunks };
}

/**
 * Decodifica un chunk en `destino` (Uint16Array de 1024) sin asignar memoria.
 * @param {Uint8Array} bytes @param {number} desde @param {number} codificacion 0 constante, 1 cruda, 2 RLE
 * @returns {number} posición siguiente al último byte leído
 */
export function leerChunk(bytes, desde, codificacion, destino) {
  const largo = bytes.length;
  let p = desde | 0;
  if (p >= 0 && codificacion === 0 && p + 2 <= largo) {
    destino.fill(bytes[p] | bytes[p + 1] << 8);
    return p + 2;
  }
  if (p >= 0 && codificacion === 1 && p + CELDAS_CHUNK * 2 <= largo) {
    for (let i = 0; i < CELDAS_CHUNK; i++, p += 2) destino[i] = bytes[p] | bytes[p + 1] << 8;
    return p;
  }
  if (p >= 0 && codificacion === 2) {
    for (let i = 0; i < CELDAS_CHUNK; p += 4) {
      if (p + 4 > largo) fallar('RLE incompleto');
      const n = bytes[p] | bytes[p + 1] << 8;
      if (n === 0 || i + n > CELDAS_CHUNK) fallar('RLE no suma 1024');
      destino.fill(bytes[p + 2] | bytes[p + 3] << 8, i, i + n);
      i += n;
    }
    return p;
  }
  return fallar(`chunk ilegible (codificación ${codificacion}, desde ${desde})`);
}

/** @param {ArrayBuffer|Uint8Array} buffer @returns {Object} ModeloMapa completo */
export function decodificarMapa(buffer) {
  const bytes = bytesDe(buffer);
  const { cantidadCapas, inicioJson, largoJson, chunks } = leerIndice(bytes);
  exigir(inicioJson + largoJson <= bytes.length, 'JSON fuera del archivo', largoJson);
  let modelo;
  try {
    modelo = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(inicioJson, inicioJson + largoJson)));
  } catch (error) {
    console.log('[mapa-tiles] JSON del binario inválido:', error.message);
    fallar(`JSON inválido (${error.message})`);
  }
  const capas = modelo?.capas, tilesets = modelo?.tilesets;
  exigir(Array.isArray(capas) && capas.length === cantidadCapas && capas.every(c => typeof c === 'object' && c !== null),
    'las capas del JSON no coinciden con la cabecera', cantidadCapas);
  for (const capa of capas) capa.chunks = [];
  if (Array.isArray(tilesets)) {
    for (const t of tilesets) {
      if (Array.isArray(t?.idsLocales) && t.idsLocales.every(id => id >>> 0 === id)) t.idsLocales = Uint32Array.from(t.idsLocales);
    }
  }
  for (const { capa, cx, cy, desde, largo, codificacion } of chunks) {
    const datos = new Uint16Array(CELDAS_CHUNK);
    exigir(leerChunk(bytes, desde, codificacion, datos) === desde + largo, 'el largo del chunk no coincide', largo);
    capas[capa].chunks.push({ cx, cy, datos });
  }
  try {
    return validarModelo(modelo);
  } catch (error) {
    console.log('[mapa-tiles] modelo del binario inválido:', error.message);
    if (error.codigo !== 'MODELO_INVALIDO') throw error;
    return fallar(error.message);
  }
}
