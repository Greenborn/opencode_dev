import { fromBufferPromise, openPromise } from 'yauzl';
import { ErrorFuentes } from './errores.js';

const ENTRADAS_MAX = 200_000;
const OPCIONES = { autoClose: false };

/**
 * Abre un ZIP (ruta o Buffer) con acceso directo a sus entradas, sin extraerlo a disco.
 * yauzl rechaza rutas absolutas o con `..` y corta si una entrada descomprime más de lo declarado.
 */
export async function abrirZip(origen) {
  let zip;
  try {
    zip = Buffer.isBuffer(origen) ? await fromBufferPromise(origen, OPCIONES) : await openPromise(origen, OPCIONES);
    if (zip.entryCount > ENTRADAS_MAX) throw new Error(`tiene más de ${ENTRADAS_MAX} archivos`);
    const entradas = new Map();
    for await (const entrada of zip.eachEntry()) {
      if (!entrada.fileName.endsWith('/')) entradas.set(entrada.fileName, entrada);
    }
    return {
      rutas: [...entradas.keys()],
      tiene: (ruta) => entradas.has(ruta),
      bytes: (ruta) => entradas.get(ruta).uncompressedSize,
      async leer(ruta, maximo) {
        const entrada = entradas.get(ruta);
        if (!entrada) throw new ErrorFuentes('ENTRADA_INEXISTENTE', `El ZIP no contiene "${ruta}"`);
        if (entrada.uncompressedSize > maximo) {
          throw new ErrorFuentes('ENTRADA_MUY_GRANDE', `"${ruta}" supera el máximo de ${maximo} bytes`, 413);
        }
        const partes = [];
        for await (const parte of await zip.openReadStreamPromise(entrada)) partes.push(parte);
        return Buffer.concat(partes);
      },
      cerrar: () => zip.close(),
    };
  } catch (error) {
    zip?.close();
    throw new ErrorFuentes('ZIP_INVALIDO', `No se pudo leer el ZIP: ${error.message}`);
  }
}

const ES_FUENTE = /\.(ttf|otf|woff)$/i;
const ES_BASURA = /(^|\/)(__MACOSX\/|\._)/;

/** Extrae los archivos tipográficos de un ZIP: [{ nombre, buffer }]. */
export async function extraerFuentes(origen, { maxArchivo, maxVariantes }) {
  const zip = await abrirZip(origen);
  try {
    const rutas = zip.rutas.filter((r) => ES_FUENTE.test(r) && !ES_BASURA.test(r));
    if (rutas.length > maxVariantes) {
      throw new ErrorFuentes('DEMASIADOS_ARCHIVOS', `El ZIP contiene ${rutas.length} fuentes (máximo ${maxVariantes})`, 413);
    }
    const archivos = [];
    for (const ruta of rutas) {
      archivos.push({ nombre: ruta.split('/').pop(), buffer: await zip.leer(ruta, maxArchivo) });
    }
    return archivos;
  } finally {
    zip.cerrar();
  }
}
