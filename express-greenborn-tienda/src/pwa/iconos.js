/** Íconos PNG generados al pedirlos desde la imagen configurada, con caché por versión. */
import { readFile } from 'node:fs/promises';

export const TIPOS = Object.freeze(['192', '512', '192-maskable', '512-maskable', 'apple-180']);

export function crearIconos(ctx) {
  const cache = new Map(); // tipo -> Promise del PNG de la versión vigente.
  let vigente = null;

  async function generar(estado, tipo) {
    const { generarIcono } = await import('@greenborn/vue-greenborn-pwa/iconos');
    const { archivo } = await ctx.imagenes.guardada(estado.imagen_id);
    const { buffer } = await generarIcono({ entrada: await readFile(archivo), tipo, fondo: estado.color_fondo });
    return buffer;
  }

  return async function icono(estado, tipo) {
    if (estado.version !== vigente) {
      cache.clear();
      vigente = estado.version;
    }
    let tarea = cache.get(tipo);
    if (!tarea) {
      tarea = generar(estado, tipo);
      cache.set(tipo, tarea);
    }
    try {
      return await tarea;
    } catch (error) {
      cache.delete(tipo); // Un fallo no queda guardado; el error llega al manejador.
      throw error;
    }
  };
}
