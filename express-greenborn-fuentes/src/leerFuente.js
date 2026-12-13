// Lee los metadatos de un archivo TTF, OTF o WOFF (tablas name, OS/2 y head), sin dependencias.
import { inflateSync } from 'node:zlib';
import { ErrorFuentes } from './errores.js';

const FORMATOS = { 0x00010000: 'ttf', 0x74727565: 'ttf', 0x4f54544f: 'otf', 0x774f4646: 'woff' };
const TABLA_MAX = 5 * 1024 * 1024;

const invalida = (motivo) => new ErrorFuentes('FUENTE_INVALIDA', `Archivo de fuente inválido: ${motivo}`);

function leerTablas(buffer, formato) {
  const tablas = new Map();
  const esWoff = formato === 'woff';
  const cantidad = buffer.readUInt16BE(esWoff ? 12 : 4);
  for (let i = 0; i < cantidad; i += 1) {
    const base = esWoff ? 44 + i * 20 : 12 + i * 16;
    const etiqueta = buffer.toString('latin1', base, base + 4);
    const inicio = buffer.readUInt32BE(base + (esWoff ? 4 : 8));
    const largo = buffer.readUInt32BE(base + (esWoff ? 8 : 12));
    if (inicio + largo > buffer.length) throw invalida(`la tabla ${etiqueta} está truncada`);
    tablas.set(etiqueta, { inicio, largo, original: esWoff ? buffer.readUInt32BE(base + 12) : largo });
  }
  return (etiqueta) => {
    const t = tablas.get(etiqueta);
    if (!t) return null;
    const datos = buffer.subarray(t.inicio, t.inicio + t.largo);
    return t.original === t.largo ? datos : inflateSync(datos, { maxOutputLength: TABLA_MAX });
  };
}

/** Nombres por id. Prefiere Windows en inglés, que es el que usan los programas de escritorio. */
function leerNombres(tabla) {
  const mejores = new Map();
  const cantidad = tabla.readUInt16BE(2);
  const textos = tabla.readUInt16BE(4);
  for (let i = 0; i < cantidad; i += 1) {
    const base = 6 + i * 12;
    const plataforma = tabla.readUInt16BE(base);
    const idioma = tabla.readUInt16BE(base + 4);
    const id = tabla.readUInt16BE(base + 6);
    const largo = tabla.readUInt16BE(base + 8);
    const inicio = textos + tabla.readUInt16BE(base + 10);
    const crudo = tabla.subarray(inicio, inicio + largo);
    const puntaje = plataforma === 3 ? (idioma === 0x409 ? 3 : 2) : plataforma === 0 ? 1 : 0;
    const texto = (plataforma === 1
      ? crudo.toString('latin1')
      : Buffer.from(crudo.subarray(0, crudo.length & ~1)).swap16().toString('utf16le')
    // eslint-disable-next-line no-control-regex
    ).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
    const anterior = mejores.get(id);
    if (texto && (!anterior || puntaje > anterior.puntaje)) mejores.set(id, { puntaje, texto });
  }
  return (id) => mejores.get(id)?.texto ?? null;
}

function resolverPeso(declarado, subfamilia) {
  let peso = declarado;
  if (peso > 0 && peso < 10) peso *= 100; // escala 1-9 de fuentes antiguas
  if (peso < 1 || peso > 1000) peso = 400;
  // Muchas fuentes gratuitas declaran 400 también en el archivo Bold.
  if (peso === 400 && /\bbold\b/i.test(subfamilia) && !/semi|demi/i.test(subfamilia)) peso = 700;
  return peso;
}

/**
 * @param {Buffer} buffer
 * @returns {{formato:string, familia:string, variante:string, nombreCompleto:string, peso:number,
 *   estilo:'normal'|'italic', autor:string|null, licencia:string|null}}
 */
export function leerFuente(buffer) {
  if (buffer.length < 12) throw invalida('está vacío o truncado');
  const formato = FORMATOS[buffer.readUInt32BE(0)];
  if (!formato) throw invalida('no es TTF, OTF ni WOFF');
  try {
    const tabla = leerTablas(buffer, formato);
    const name = tabla('name');
    const head = tabla('head');
    if (!head || !tabla('cmap')) throw invalida('faltan tablas obligatorias');
    const nombre = name ? leerNombres(name) : () => null;
    const os2 = tabla('OS/2');

    const familia = nombre(16) ?? nombre(1);
    if (!familia) throw invalida('no declara el nombre de la familia');
    const variante = nombre(17) ?? nombre(2) ?? 'Regular';
    const inclinada = (os2 && (os2.readUInt16BE(62) & 0x201) !== 0) // ITALIC u OBLIQUE
      || (head.readUInt16BE(44) & 2) !== 0
      || /italic|oblique/i.test(variante);
    return {
      formato,
      familia: familia.slice(0, 120),
      variante: variante.slice(0, 120),
      nombreCompleto: (nombre(4) ?? `${familia} ${variante}`).slice(0, 180),
      peso: resolverPeso(os2 ? os2.readUInt16BE(4) : 400, variante),
      estilo: inclinada ? 'italic' : 'normal',
      autor: nombre(9) ?? nombre(8),
      licencia: nombre(13),
    };
  } catch (error) {
    if (error instanceof ErrorFuentes) throw error;
    throw invalida(error.message); // lecturas fuera de rango o zlib: archivo corrupto
  }
}
