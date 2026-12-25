/** ABM de promociones con sus alcances (se reemplazan completos). */
import { errorValidacion, noEncontrado } from '../errores.js';
import { paginar, sellar } from '../util/comun.js';

const REFERENCIAS = { producto: 'tienda_productos', categoria: 'tienda_categorias', marca: 'tienda_marcas' };

/** ISO-8601 con zona -> ISO UTC; `null` se conserva. */
export function normalizarFecha(valor) {
  if (valor === null || valor === undefined) return valor;
  const conZona = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(valor);
  const fecha = new Date(valor);
  return conZona && !Number.isNaN(fecha.getTime()) ? fecha.toISOString() : null;
}

export function validarFechas(datos, errores) {
  const salida = {};
  for (const campo of ['desde', 'hasta']) {
    if (datos[campo] === undefined) continue;
    salida[campo] = datos[campo] === null || datos[campo] === '' ? null : normalizarFecha(datos[campo]);
    if (salida[campo] === null && datos[campo] !== null && datos[campo] !== '') errores[campo] = 'Fecha ISO-8601 con zona horaria';
  }
  return salida;
}

export function crearPromociones(ctx) {
  const salida = (p, alcances) => ({
    ...p,
    activa: Boolean(p.activa),
    alcances: alcances.filter((a) => a.promocion_id === p.id).map(({ tipo, referencia_id }) => ({ tipo, referencia_id })),
  });

  async function obtener(id, db = ctx.knex) {
    const promocion = await db('tienda_promociones').where({ id }).first();
    if (!promocion) throw noEncontrado('La promoción no existe');
    return salida(promocion, await db('tienda_promocion_alcances').where({ promocion_id: id }).orderBy('id'));
  }

  async function listar({ pagina, por_pagina }) {
    const pag = await paginar(ctx.knex('tienda_promociones').orderBy('id', 'desc'), { pagina, por_pagina });
    const alcances = await ctx.knex('tienda_promocion_alcances').whereIn('promocion_id', pag.items.map((p) => p.id)).orderBy('id');
    return { ...pag, items: pag.items.map((p) => salida(p, alcances)) };
  }

  async function validarAlcances(db, alcances) {
    for (const [i, { tipo, referencia_id }] of alcances.entries()) {
      const tabla = REFERENCIAS[tipo];
      if (!tabla) continue;
      const existe = referencia_id ? await db(tabla).where({ id: referencia_id }).first('id') : null;
      if (!existe) throw errorValidacion({ [`alcances.${i}.referencia_id`]: 'No existe' });
    }
  }

  /** `id` ausente: alta. `datos` es la promoción completa. */
  async function guardar(id, { alcances, ...datos }) {
    const errores = {};
    const fechas = validarFechas(datos, errores);
    if (datos.tipo !== 'monto' && datos.valor > 10000) errores.valor = 'Máximo 10000 (100 %)';
    if (fechas.desde && fechas.hasta && fechas.desde > fechas.hasta) errores.hasta = 'Debe ser posterior a "desde"';
    if (Object.keys(errores).length > 0) throw errorValidacion(errores);

    const guardada = await ctx.knex.transaction(async (trx) => {
      if (id) await obtener(id, trx);
      await validarAlcances(trx, alcances);
      const fila = { ...datos, ...fechas };
      let promocion_id = id;
      if (id) {
        await trx('tienda_promociones').where({ id }).update(sellar(ctx, fila));
        await trx('tienda_promocion_alcances').where({ promocion_id }).delete();
      } else {
        [{ id: promocion_id }] = await trx('tienda_promociones').insert(sellar(ctx, fila, { nuevo: true })).returning('id');
      }
      await trx('tienda_promocion_alcances').insert(alcances.map(({ tipo, referencia_id }) => ({
        promocion_id, tipo, referencia_id: tipo === 'todo' ? null : referencia_id,
      })));
      return obtener(promocion_id, trx);
    });
    await ctx.eventos.emitir('precios.cambiados', {});
    return guardada;
  }

  async function eliminar(id) {
    await obtener(id);
    await ctx.knex('tienda_promociones').where({ id }).delete();
    await ctx.eventos.emitir('precios.cambiados', {});
  }

  return { listar, obtener, guardar, eliminar };
}
