// Decodificación de los datos de capa de Tiled. El contenido es no confiable: se acota todo antes de reservar memoria.
import { ErrorMapaTiles } from '../nucleo/errores.js';

/** Máximo de celdas de un bloque (capa finita o chunk de Tiled): 4096 x 4096. Interno. */
export const CELDAS_MAXIMAS_BLOQUE = 1 << 24;

const invalido = mensaje => new ErrorMapaTiles('TILED_INVALIDO', mensaje);
const FORMATOS = { gzip: 'gzip', zlib: 'deflate' };

function leerCsv(texto, cantidad) {
  // Cada celda ocupa a lo sumo 10 dígitos más separadores y saltos de línea.
  if (texto.length > cantidad * 16 + 64) throw invalido(`datos csv demasiado largos (${texto.length} caracteres para ${cantidad} celdas)`);
  const partes = texto.trim() === '' ? [] : texto.split(',');
  if (partes.length > 0 && partes[partes.length - 1].trim() === '') partes.pop();
  return partes.map(parte => {
    const limpia = parte.trim();
    if (!/^\d+$/.test(limpia)) throw invalido(`valor csv no numérico (${limpia.slice(0, 20)})`);
    return Number(limpia);
  });
}

function leerBase64(texto, cantidad) {
  if (texto.length > cantidad * 16 + 4096) throw invalido(`datos base64 demasiado largos (${texto.length} caracteres para ${cantidad} celdas)`);
  let binario;
  try {
    binario = atob(texto.replace(/\s+/g, ''));
  } catch (error) {
    console.log('[mapa-tiles] base64 inválido:', error.message);
    throw invalido(`base64 inválido (${error.message})`);
  }
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

/** Descomprime sin pasar de `largo` bytes: corta las bombas de compresión apenas se exceden. */
async function descomprimir(bytes, formato, largo) {
  const salida = new Uint8Array(largo);
  let escritos = 0;
  try {
    const lector = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(formato)).getReader();
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      if (escritos + value.length > largo) {
        await lector.cancel();
        throw new Error(`el resultado supera los ${largo} bytes esperados`);
      }
      salida.set(value, escritos);
      escritos += value.length;
    }
  } catch (error) {
    console.log('[mapa-tiles] no se pudo descomprimir:', error.message);
    throw invalido(`no se pudieron descomprimir los datos ${formato} (${error.message})`);
  }
  return salida.subarray(0, escritos);
}

/** Decodifica los datos de una capa (arreglo, csv o base64 con gzip o zlib) a Uint32Array de gids. Interno. */
export async function decodificarGids(datos, { codificacion, compresion, cantidad }) {
  if (!Number.isInteger(cantidad) || cantidad < 0 || cantidad > CELDAS_MAXIMAS_BLOQUE) {
    throw invalido(`cantidad de celdas fuera de rango (${cantidad})`);
  }
  if (compresion === 'zstd') throw new ErrorMapaTiles('TILED_NO_SOPORTADO', 'la compresión zstd no está soportada: usar gzip, zlib o ninguna');
  if (compresion !== undefined && compresion !== '' && !Object.hasOwn(FORMATOS, compresion)) {
    throw new ErrorMapaTiles('TILED_NO_SOPORTADO', `compresión desconocida (${compresion})`);
  }
  if (codificacion === 'base64') {
    if (typeof datos !== 'string') throw invalido(`los datos base64 deben ser texto (${typeof datos})`);
    let bytes = leerBase64(datos, cantidad);
    if (Object.hasOwn(FORMATOS, compresion)) bytes = await descomprimir(bytes, FORMATOS[compresion], cantidad * 4);
    if (bytes.length !== cantidad * 4) throw invalido(`los datos miden ${bytes.length} bytes y se esperaban ${cantidad * 4}`);
    const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const gids = new Uint32Array(cantidad);
    for (let i = 0; i < cantidad; i++) gids[i] = vista.getUint32(i * 4, true);
    return gids;
  }
  if (codificacion !== undefined && codificacion !== 'csv') {
    throw new ErrorMapaTiles('TILED_NO_SOPORTADO', `codificación desconocida (${codificacion})`);
  }
  const valores = typeof datos === 'string' && codificacion === 'csv' ? leerCsv(datos, cantidad) : datos;
  if (!Array.isArray(valores)) throw invalido(`datos de capa ausentes o con formato desconocido (${typeof valores})`);
  if (valores.length !== cantidad) throw invalido(`la capa tiene ${valores.length} celdas y se esperaban ${cantidad}`);
  const gids = new Uint32Array(cantidad);
  for (let i = 0; i < cantidad; i++) {
    const v = valores[i];
    if (!Number.isInteger(v) || v < 0 || v > 0xffffffff) throw invalido(`gid fuera de rango (${v})`);
    gids[i] = v;
  }
  return gids;
}
