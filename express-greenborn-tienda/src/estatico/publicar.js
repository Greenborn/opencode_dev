/** Publica la compilación del front: copia archivos, guarda la plantilla y limpia assets viejos. */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { join, posix, resolve, sep } from 'node:path';
import { escribirAtomico } from './escribir.js';
import { validarPlantilla } from './metatags.js';

const DIAS_ASSETS = 30;
export const archivoPlantilla = (trabajo) => join(trabajo, 'plantilla.html');
const archivoAssets = (trabajo) => join(trabajo, 'assets.json');

// Lo que atiende el back (PWA) o genera la tienda: nunca se copia.
const RESERVADOS = /^(sw\.js|manifest\.webmanifest|offline\.html|robots\.txt|llms\.txt|sitemap[^/]*\.xml)$|^(pwa|compartir|producto|categoria|paginas)\/|\.(html|gz|br)$|(^|\/)\./;

async function leerSiExiste(archivo) {
  try {
    return await readFile(archivo, 'utf8');
  } catch (error) {
    // Primera publicación: todavía no existe.
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function recorrer(raiz) {
  const entradas = await readdir(raiz, { withFileTypes: true, recursive: true });
  // Los enlaces simbólicos no son `isFile()`: quedan fuera.
  return entradas.filter((e) => e.isFile())
    .map((e) => resolve(e.parentPath, e.name).slice(resolve(raiz).length + 1).split(sep).join(posix.sep));
}

/** Plantilla validada: `compilado/index.html` o la que se indique (desarrollo). */
export async function leerOrigen({ compilado = null, plantilla = null }) {
  if ((compilado === null) === (plantilla === null)) {
    throw new Error('[tienda] estático: publicar() exige "compilado" (carpeta) o "plantilla" (index.html fuente), solo uno');
  }
  const contenido = await readFile(compilado === null ? plantilla : join(compilado, 'index.html'), 'utf8');
  validarPlantilla(contenido);
  return contenido;
}

/** Copia la compilación sin borrar los assets anteriores y guarda la plantilla. */
export async function copiarCompilacion({ compilado, contenido, escritor, trabajo, ahora }) {
  await mkdir(trabajo, { recursive: true });
  if (compilado !== null) {
    const registroPrevio = await leerSiExiste(archivoAssets(trabajo));
    const registro = registroPrevio === null ? {} : JSON.parse(registroPrevio);
    const archivos = (await recorrer(compilado)).filter((a) => !RESERVADOS.test(a));
    for (const archivo of archivos) {
      await escritor.escribir(archivo, await readFile(join(compilado, archivo)));
      if (archivo.startsWith('assets/')) registro[archivo] = ahora.toISOString();
    }
    if (!archivos.includes('version.json')) {
      const version = createHash('sha256').update(contenido).digest('hex').slice(0, 12);
      await escritor.escribir('version.json', JSON.stringify({ version }));
    }
    await escribirAtomico(archivoAssets(trabajo), JSON.stringify(registro, null, 2));
  }
  // La plantilla va al final: el servidor nunca usa una compilación a medio copiar.
  await escribirAtomico(archivoPlantilla(trabajo), contenido);
}

/** Borra los assets que ninguna compilación de los últimos 30 días usó. */
export async function limpiarAssets({ escritor, trabajo, ahora }) {
  const previo = await leerSiExiste(archivoAssets(trabajo));
  if (previo === null) return 0;
  const registro = JSON.parse(previo);
  const limite = new Date(ahora.getTime() - DIAS_ASSETS * 24 * 60 * 60 * 1000).toISOString();
  let borrados = 0;
  for (const [archivo, usado] of Object.entries(registro)) {
    if (usado >= limite) continue;
    if (await escritor.borrar(archivo)) borrados += 1;
    delete registro[archivo];
  }
  await escribirAtomico(archivoAssets(trabajo), JSON.stringify(registro, null, 2));
  return borrados;
}

export const leerPlantilla = (trabajo) => leerSiExiste(archivoPlantilla(trabajo));
