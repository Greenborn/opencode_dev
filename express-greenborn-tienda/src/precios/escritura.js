/** Único punto que escribe en `tienda_precios`: cada cambio de precio deja historial. */
import { ahoraIso, sellar } from '../util/comun.js';

async function historial(ctx, db, { lista_id, variante_id, anterior_cent, nuevo_cent, origen, lote_id, usuario_id }) {
  if (anterior_cent === nuevo_cent) return;
  await db('tienda_precios_historial').insert({
    lista_id, variante_id, anterior_cent, nuevo_cent, origen, lote_id, usuario_id, creado_en: ahoraIso(ctx),
  });
}

/** `precio_tachado_cent` indefinido conserva el actual; `null` lo quita. */
export async function escribirPrecio(ctx, db, { lista_id, variante_id, precio_cent, precio_tachado_cent, origen, lote_id = null, usuario_id = null }) {
  const actual = await db('tienda_precios').where({ lista_id, variante_id }).first();
  const datos = { precio_cent };
  if (precio_tachado_cent !== undefined) datos.precio_tachado_cent = precio_tachado_cent;
  if (actual) await db('tienda_precios').where({ id: actual.id }).update(sellar(ctx, datos));
  else await db('tienda_precios').insert(sellar(ctx, { lista_id, variante_id, ...datos }, { nuevo: true }));
  await historial(ctx, db, {
    lista_id, variante_id, anterior_cent: actual ? actual.precio_cent : null, nuevo_cent: precio_cent, origen, lote_id, usuario_id,
  });
  const fila = await db('tienda_precios').where({ lista_id, variante_id }).first();
  return { ...fila, anterior_cent: actual ? actual.precio_cent : null };
}

export async function borrarPrecio(ctx, db, { lista_id, variante_id, origen, lote_id = null, usuario_id = null }) {
  const actual = await db('tienda_precios').where({ lista_id, variante_id }).first();
  if (!actual) return false;
  await db('tienda_precios').where({ id: actual.id }).delete();
  await historial(ctx, db, { lista_id, variante_id, anterior_cent: actual.precio_cent, nuevo_cent: null, origen, lote_id, usuario_id });
  return { anterior_cent: actual.precio_cent };
}
