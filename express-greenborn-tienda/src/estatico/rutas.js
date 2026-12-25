/** Nombres y rutas seguras dentro de la carpeta pública. */
import { lstat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const SLUG_MAXIMO = 210;

export const slugValido = (slug) => typeof slug === 'string' && slug.length <= SLUG_MAXIMO && SLUG.test(slug);
export const imagenIdValido = (id) => typeof id === 'string' && UUID.test(id);

/** Rutas del front que no se indexan, además del panel: las atiende `_app.html` (nginx/ usa la misma lista). */
const PRIVADAS_FIJAS = ['carrito', 'checkout', 'pedido', 'cuenta', 'login', 'login-redirect', 'registro', 'solicitudes'];
/** Primer tramo de las rutas públicas: el panel no puede ocuparlas. */
const PUBLICAS = ['producto', 'productos', 'categoria', 'paginas', 'buscar', 'arrepentimiento', 'arco', 'privacidad', 'terminos-y-condiciones', 'derechos-arco', 'assets', 'compartir', 'api', 'pwa'];
export const BASE_PANEL = '/admin';

/** Lista de rutas privadas (sin la barra inicial) con la base del panel del front (`crearRutasAdmin({ base })`). */
export function rutasPrivadas(basePanel = BASE_PANEL) {
  if (typeof basePanel !== 'string' || !/^(\/[a-z0-9]+(-[a-z0-9]+)*)+$/.test(basePanel) || PUBLICAS.includes(basePanel.split('/')[1])) {
    throw new Error(`[tienda] estático: "basePanel" inválida (ej. "/admin"; minúsculas, números y guiones): ${basePanel}`);
  }
  return [...PRIVADAS_FIJAS, basePanel.slice(1)];
}

export const patronPrivado = (privadas) => new RegExp(`^/(${privadas.join('|')})(/|$)`);
export const RUTA_TERMINOS = '/terminos-de-uso-de-datos';

/**
 * Ruta absoluta de `relativa` dentro de `raiz`. Lanza si se sale o si algún tramo es un
 * enlace simbólico (la raíz sí puede serlo).
 */
export async function resolverDentro(raiz, relativa) {
  const base = resolve(raiz);
  const destino = resolve(base, relativa);
  if (!destino.startsWith(base + sep) || relativa.includes('\0')) throw new Error(`Ruta fuera de la carpeta pública: ${relativa}`);
  let actual = base;
  for (const tramo of destino.slice(base.length + 1).split(sep)) {
    actual = `${actual}${sep}${tramo}`;
    try {
      if ((await lstat(actual)).isSymbolicLink()) throw new Error(`Enlace simbólico en la carpeta pública: ${relativa}`);
    } catch (error) {
      // Lo que todavía no existe se va a crear: no hay nada que verificar de ahí en más.
      if (error.code === 'ENOENT') break;
      throw error;
    }
  }
  return destino;
}
