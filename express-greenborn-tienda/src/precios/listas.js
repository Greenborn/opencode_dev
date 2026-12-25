/** ABM de listas de precios. Siempre hay exactamente una predeterminada y activa. */
import { conflicto, errorValidacion, noEncontrado } from '../errores.js';
import { sellar } from '../util/comun.js';

export function crearListas(ctx) {
  const salida = (l) => ({ ...l, es_predeterminada: Boolean(l.es_predeterminada), activa: Boolean(l.activa) });

  async function obtener(db, id) {
    const lista = await db('tienda_listas_precios').where({ id }).first();
    if (!lista) throw noEncontrado('La lista de precios no existe');
    return lista;
  }

  async function exigirCodigoLibre(db, codigo, id) {
    const otra = await db('tienda_listas_precios').where({ codigo }).first('id');
    if (otra && otra.id !== id) throw conflicto('DUPLICADO', 'Ya existe una lista con ese código');
  }

  /** `id` ausente: alta. */
  async function guardar(id, datos) {
    return ctx.knex.transaction(async (trx) => {
      const actual = id ? await obtener(trx, id) : null;
      const final = { ...(actual ? salida(actual) : {}), ...datos };
      if (actual && actual.es_predeterminada && datos.es_predeterminada === false) {
        throw errorValidacion({ es_predeterminada: 'Marcá otra lista como predeterminada' });
      }
      if (final.es_predeterminada && !final.activa) throw errorValidacion({ activa: 'La predeterminada tiene que estar activa' });
      if (datos.codigo !== undefined) await exigirCodigoLibre(trx, datos.codigo, id);
      if (datos.es_predeterminada) {
        await trx('tienda_listas_precios').where({ es_predeterminada: true }).update(sellar(ctx, { es_predeterminada: false }));
      }
      if (actual) {
        await trx('tienda_listas_precios').where({ id }).update(sellar(ctx, datos));
        return salida(await obtener(trx, id));
      }
      const [{ id: nuevo }] = await trx('tienda_listas_precios').insert(sellar(ctx, datos, { nuevo: true })).returning('id');
      return salida(await obtener(trx, nuevo));
    });
  }

  return {
    listar: async () => (await ctx.knex('tienda_listas_precios').orderBy('id')).map(salida),
    guardar,
    async eliminar(id) {
      await ctx.knex.transaction(async (trx) => {
        if ((await obtener(trx, id)).es_predeterminada) throw conflicto('LISTA_PREDETERMINADA', 'No se puede eliminar la lista predeterminada');
        await trx('tienda_listas_precios').where({ id }).delete();
      });
    },
  };
}
