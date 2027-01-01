import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

/**
 * Resuelve una ruta relativa (ya decodificada) dentro de `raiz`.
 * Devuelve la ruta real del archivo, o null si no existe, no es un archivo,
 * es un archivo oculto o queda fuera de la raíz (incluso a través de symlinks).
 */
export async function resolverArchivo(raiz, ruta) {
  if (ruta.includes('\0')) return null;
  // "." es la carpeta actual, no un archivo oculto; ".." sigue rechazado por empezar con punto.
  const partes = ruta.split(/[\\/]+/).filter((parte) => parte && parte !== '.');
  if (partes.some((parte) => parte.startsWith('.'))) return null;

  try {
    const raizReal = await realpath(raiz);
    const archivo = await realpath(resolve(raizReal, ...partes));
    const rel = relative(raizReal, archivo);
    if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null;
    return (await stat(archivo)).isFile() ? archivo : null;
  } catch (error) {
    // No encontrado es un resultado esperado (null); cualquier otro error se propaga.
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

/** Separa `carpeta/anim.html?color=rojo#x` en ruta y sufijo (query y hash). */
export function separarPath(path) {
  const corte = path.search(/[?#]/);
  return corte === -1
    ? { ruta: path, sufijo: '' }
    : { ruta: path.slice(0, corte), sufijo: path.slice(corte) };
}
