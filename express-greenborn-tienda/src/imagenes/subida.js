/** Subida de imágenes del panel: cuerpo binario y recorte opcional en la query. */
import express from 'express';
import { ErrorTienda, errorValidacion } from '../errores.js';

/** `?x=&y=&ancho=&alto=`, en píxeles del original ya orientado según EXIF. */
export const reglasRecorte = Object.freeze({
  x: { tipo: 'entero', min: 0 },
  y: { tipo: 'entero', min: 0 },
  ancho: { tipo: 'entero', min: 1 },
  alto: { tipo: 'entero', min: 1 },
});

/** Los cuatro o ninguno: devuelve `{ x, y, ancho, alto }` o `null`. */
export function leerRecorte({ x, y, ancho, alto }) {
  const recorte = { x, y, ancho, alto };
  const presentes = Object.values(recorte).filter((v) => v !== undefined).length;
  if (presentes === 0) return null;
  if (presentes !== 4) throw errorValidacion({ recorte: 'Enviá x, y, ancho y alto, o ninguno' });
  return recorte;
}

export const cuerpoImagen = (limite) => express.raw({ type: () => true, limit: limite });

/** Guarda una imagen pública en el gestor inyectado; los errores del archivo conservan su código. */
export async function guardarImagen(ctx, cuerpo, { nombre = null, recorte = null } = {}) {
  if (!ctx.imagenes) throw new ErrorTienda('IMAGENES_NO_DISPONIBLES', 'La tienda no tiene gestor de imágenes', { http: 501 });
  if (!Buffer.isBuffer(cuerpo) || cuerpo.length === 0) throw errorValidacion({ archivo: 'Enviá la imagen como cuerpo binario' });
  try {
    return await ctx.imagenes.guardar(cuerpo, { nombre, recorte, acceso: 'publico' });
  } catch (error) {
    if (error.name !== 'ErrorImagen' || error.http >= 500) throw error;
    ctx.logger.log(`[tienda] imagen rechazada: ${error.message}`);
    throw new ErrorTienda(error.codigo, error.message, { http: error.http });
  }
}
