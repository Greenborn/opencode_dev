/** Escritura atómica, precompresión, borrado y bloqueo de la carpeta pública. */
import { randomUUID } from 'node:crypto';
import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, brotliDecompress, gunzip, gzip } from 'node:zlib';
import { resolverDentro } from './rutas.js';

// Un bloqueo sin PID es de un proceso que cayó al crearlo, pasado este margen.
const MARGEN_SIN_PID_MS = 10000;
const comprimirGz = promisify(gzip);
const comprimirBr = promisify(brotliCompress);
const abrirGz = promisify(gunzip);
const abrirBr = promisify(brotliDecompress);
const PRECOMPRIMIBLES = /\.(html|xml|txt|js|mjs|css|json|svg)$/;
export const MARCA = '.tienda-estatico';

async function leer(archivo) {
  try {
    return await readFile(archivo);
  } catch (error) {
    // Todavía no existe: es lo esperado la primera vez.
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** Temporal en la misma carpeta y `rename`: nadie lee un archivo a medio escribir. */
export async function escribirAtomico(destino, datos) {
  const temporal = join(dirname(destino), `.${randomUUID()}.tmp`);
  try {
    await writeFile(temporal, datos);
    await rename(temporal, destino);
  } catch (error) {
    await rm(temporal, { force: true });
    throw error;
  }
}

async function copiaVigente(archivo, datos, abrir) {
  const comprimido = await leer(archivo);
  if (comprimido === null) return false;
  try {
    return (await abrir(comprimido)).equals(datos);
  } catch (error) {
    console.log(`[tienda] copia comprimida dañada (${archivo}), se reescribe: ${error.message}`);
    return false;
  }
}

/**
 * La carpeta pública es exclusiva de la tienda: con contenido y sin la marca se rechaza,
 * para no borrar datos ajenos por un error de configuración.
 */
export async function prepararCarpeta(directorio) {
  await mkdir(directorio, { recursive: true });
  const contenido = await readdir(directorio);
  if (contenido.includes(MARCA)) return;
  if (contenido.length > 0) {
    throw new Error(`[tienda] estático: "${directorio}" tiene contenido y no es una carpeta generada por la tienda (falta ${MARCA})`);
  }
  await writeFile(join(directorio, MARCA), 'Carpeta generada por @greenborn/express-greenborn-tienda. Se puede borrar entera.\n');
}

export function crearEscritor(raiz) {
  return {
    /** `true` si escribió; `false` si ya estaba igual (se conservan fecha y ETag). */
    async escribir(relativa, contenido) {
      const destino = await resolverDentro(raiz, relativa);
      const datos = Buffer.from(contenido);
      const comprimir = PRECOMPRIMIBLES.test(relativa);
      const actual = await leer(destino);
      if (actual !== null && actual.equals(datos)
        && (!comprimir || (await copiaVigente(`${destino}.gz`, datos, abrirGz) && await copiaVigente(`${destino}.br`, datos, abrirBr)))) {
        return false;
      }
      await mkdir(dirname(destino), { recursive: true });
      // Primero las copias; el original al final.
      if (comprimir) {
        await escribirAtomico(`${destino}.gz`, await comprimirGz(datos, { level: 9 }));
        await escribirAtomico(`${destino}.br`, await comprimirBr(datos));
      }
      await escribirAtomico(destino, datos);
      return true;
    },

    /** Borra el archivo y sus copias, el original primero. `true` si existía. */
    async borrar(relativa) {
      const destino = await resolverDentro(raiz, relativa);
      const existia = (await leer(destino)) !== null;
      for (const sufijo of ['', '.gz', '.br']) await rm(`${destino}${sufijo}`, { force: true });
      return existia;
    },

    /** Nombres de archivo de una carpeta (`''` es la raíz). */
    async listar(carpeta) {
      const destino = carpeta === '' ? raiz : await resolverDentro(raiz, carpeta);
      try {
        return (await readdir(destino, { withFileTypes: true })).filter((e) => !e.isDirectory()).map((e) => e.name);
      } catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error;
      }
    },

    async existe(relativa) {
      return (await leer(await resolverDentro(raiz, relativa))) !== null;
    },
  };
}

const propios = new Set();

function procesoVivo(pid) {
  try {
    process.kill(pid, 0); // Señal 0: solo consulta, no afecta al proceso.
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    if (error.code === 'EPERM') return true;
    throw error;
  }
}

async function antiguo(archivo) {
  try {
    return new Date().getTime() - (await stat(archivo)).mtimeMs > MARGEN_SIN_PID_MS;
  } catch (error) {
    // Lo liberaron entretanto: se vuelve a intentar.
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

/** Bloqueo entre procesos (script y servidor) con el PID. Devuelve la función que libera. */
export async function bloquear(archivo, { esperaMs = 30000 } = {}) {
  await mkdir(dirname(archivo), { recursive: true });
  const limite = new Date().getTime() + esperaMs;
  for (;;) {
    try {
      const manejador = await open(archivo, 'wx');
      propios.add(archivo);
      await manejador.writeFile(String(process.pid));
      await manejador.close();
      return async () => {
        propios.delete(archivo);
        await rm(archivo, { force: true });
      };
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    const contenido = await leer(archivo);
    if (contenido === null) continue;
    const pid = Number(contenido.toString());
    const huerfano = Number.isInteger(pid) && pid > 0
      ? (pid === process.pid ? !propios.has(archivo) : !procesoVivo(pid))
      : await antiguo(archivo);
    if (huerfano) {
      console.log(`[tienda] estático: se descarta el bloqueo de un proceso que ya no existe (${contenido.toString()})`);
      await rm(archivo, { force: true });
      continue;
    }
    if (new Date().getTime() >= limite) throw new Error(`[tienda] estático: otro proceso está generando (${archivo})`);
    await new Promise((seguir) => { setTimeout(seguir, 100); });
  }
}
