/**
 * Actualización masiva de precios: previsualizar, aplicar y revertir. La foto de
 * cada lote (incluido el tachado, que el historial no guarda) va a la auditoría.
 */
import { randomUUID } from 'node:crypto';
import { conflicto, noEncontrado } from '../errores.js';
import { aplicarOperacion } from '../dominio/precios.js';
import { hashToken, paginar } from '../util/comun.js';
import { borrarPrecio, escribirPrecio } from './escritura.js';

const RECURSO = 'precios_lote';
const APLICADO = 'precios.lote';
const REVERTIDO = 'precios.lote.revertido';

export function crearMasivo(ctx) {
  async function buscarLista(lista_id, trx) {
    const lista = lista_id
      ? await (trx ?? ctx.knex)('tienda_listas_precios').where({ id: lista_id }).first()
      : await ctx.servicios.precios.listaPredeterminada({}, { trx });
    if (!lista) throw noEncontrado('La lista de precios no existe');
    return lista;
  }

  async function calcular({ lista_id, filtro, operacion }, { trx } = {}) {
    const db = trx ?? ctx.knex;
    const lista = await buscarLista(lista_id, trx);
    const variantes = await ctx.servicios.catalogo.buscarVariantes(filtro, { trx });
    const filas = await db('tienda_precios').where({ lista_id: lista.id }).whereIn('variante_id', variantes.map((v) => v.variante_id));
    const precios = new Map(filas.map((f) => [f.variante_id, f]));

    const cambios = [];
    const omitidos = [];
    for (const v of variantes) {
      const actual = precios.get(v.variante_id);
      const anterior_cent = actual ? actual.precio_cent : null;
      const anterior_tachado_cent = actual ? actual.precio_tachado_cent : null;
      const nuevo_cent = aplicarOperacion(anterior_cent, operacion);
      const base = { variante_id: v.variante_id, sku: v.sku, nombre: v.nombre, variante_texto: v.variante_texto, anterior_cent };
      if (nuevo_cent === null) {
        omitidos.push({ ...base, motivo: 'SIN_PRECIO' });
        continue;
      }
      if (nuevo_cent <= 0) {
        omitidos.push({ ...base, motivo: 'PRECIO_INVALIDO' });
        continue;
      }
      let nuevo_tachado_cent = anterior_tachado_cent;
      if (operacion.tachado === 'borrar') nuevo_tachado_cent = null;
      if (operacion.tachado === 'anterior') nuevo_tachado_cent = anterior_cent !== null && anterior_cent > nuevo_cent ? anterior_cent : null;
      if (nuevo_cent === anterior_cent && nuevo_tachado_cent === anterior_tachado_cent) {
        omitidos.push({ ...base, motivo: 'SIN_CAMBIOS' });
        continue;
      }
      cambios.push({ ...base, nuevo_cent, anterior_tachado_cent, nuevo_tachado_cent });
    }
    const huella = hashToken(JSON.stringify([lista.id, cambios.map((c) => [c.variante_id, c.anterior_cent, c.nuevo_cent, c.anterior_tachado_cent, c.nuevo_tachado_cent])]));
    return { lista_id: lista.id, items: cambios, omitidos, total: cambios.length, huella };
  }

  /** `huella` es la de la previsualización: si algo cambió desde entonces no se aplica nada. */
  async function aplicar({ lista_id, filtro, operacion, huella, usuario_id, ip }) {
    const lote_id = randomUUID();
    const { total, aplicada } = await ctx.knex.transaction(async (trx) => {
      const plan = await calcular({ lista_id, filtro, operacion }, { trx });
      if (plan.huella !== huella) throw conflicto('PREVISUALIZACION_VENCIDA', 'Los precios o productos cambiaron: volvé a previsualizar');
      if (plan.total === 0) throw conflicto('SIN_CAMBIOS', 'No hay precios para cambiar');
      for (const c of plan.items) {
        await escribirPrecio(ctx, trx, {
          lista_id: plan.lista_id,
          variante_id: c.variante_id,
          precio_cent: c.nuevo_cent,
          precio_tachado_cent: c.nuevo_tachado_cent,
          origen: 'masivo',
          lote_id,
          usuario_id,
        });
      }
      const foto = plan.items.map(({ variante_id, anterior_cent, nuevo_cent, anterior_tachado_cent, nuevo_tachado_cent }) =>
        ({ variante_id, anterior_cent, nuevo_cent, anterior_tachado_cent, nuevo_tachado_cent }));
      await ctx.servicios.auditoria.registrar({
        usuario_id, ip, accion: APLICADO, recurso: RECURSO, recurso_id: lote_id,
        cambios: { lista_id: plan.lista_id, filtro, operacion, items: foto },
      }, { trx });
      return { total: plan.total, aplicada: plan.lista_id };
    });
    await ctx.eventos.emitir('precios.cambiados', { lote_id });
    await ctx.eventos.emitir('precios.lote_aplicado', {
      lote_id, lista_id: aplicada, accion: 'aplicar', tipo: operacion.tipo, valor: operacion.valor, total,
    });
    return { lote_id, total };
  }

  async function revertir({ lote_id, omitir_modificados, usuario_id, ip }) {
    const { resultado, aviso } = await ctx.knex.transaction(async (trx) => {
      const registros = await trx('tienda_auditoria').where({ recurso: RECURSO, recurso_id: lote_id });
      const lote = registros.find((r) => r.accion === APLICADO);
      if (!lote) throw noEncontrado('El lote no existe');
      if (registros.some((r) => r.accion === REVERTIDO)) throw conflicto('LOTE_REVERTIDO', 'El lote ya fue revertido');
      const { lista_id, operacion, items } = JSON.parse(lote.cambios_json);

      const vigentes = [];
      const modificados = [];
      for (const c of items) {
        const actual = await trx('tienda_precios').where({ lista_id, variante_id: c.variante_id }).first();
        if (actual && actual.precio_cent === c.nuevo_cent && actual.precio_tachado_cent === c.nuevo_tachado_cent) vigentes.push(c);
        else modificados.push({ variante_id: c.variante_id, actual_cent: actual ? actual.precio_cent : null, lote_cent: c.nuevo_cent });
      }
      if (modificados.length > 0 && !omitir_modificados) {
        throw conflicto('LOTE_MODIFICADO', 'Hay precios que cambiaron después del lote', { errores: modificados });
      }
      for (const c of vigentes) {
        const datos = { lista_id, variante_id: c.variante_id, origen: 'reversion', lote_id, usuario_id };
        if (c.anterior_cent === null) await borrarPrecio(ctx, trx, datos);
        else await escribirPrecio(ctx, trx, { ...datos, precio_cent: c.anterior_cent, precio_tachado_cent: c.anterior_tachado_cent });
      }
      await ctx.servicios.auditoria.registrar({
        usuario_id, ip, accion: REVERTIDO, recurso: RECURSO, recurso_id: lote_id,
        cambios: { revertidos: vigentes.length, omitidos: modificados.length },
      }, { trx });
      return {
        resultado: { lote_id, revertidos: vigentes.length, omitidos: modificados },
        aviso: { lote_id, lista_id, accion: 'revertir', tipo: operacion.tipo, valor: operacion.valor, total: vigentes.length },
      };
    });
    await ctx.eventos.emitir('precios.cambiados', { lote_id });
    if (aviso.total > 0) await ctx.eventos.emitir('precios.lote_revertido', aviso);
    return resultado;
  }

  async function lotes({ pagina, por_pagina }) {
    const consulta = ctx.knex('tienda_auditoria').where({ recurso: RECURSO, accion: APLICADO }).orderBy('id', 'desc');
    const pag = await paginar(consulta, { pagina, por_pagina });
    const revertidos = await ctx.knex('tienda_auditoria')
      .where({ recurso: RECURSO, accion: REVERTIDO })
      .whereIn('recurso_id', pag.items.map((r) => r.recurso_id));
    const cuando = new Map(revertidos.map((r) => [r.recurso_id, r.creado_en]));
    return {
      ...pag,
      items: pag.items.map((r) => {
        const { lista_id, filtro, operacion, items } = JSON.parse(r.cambios_json);
        return {
          lote_id: r.recurso_id, lista_id, filtro, operacion, total: items.length,
          usuario_id: r.usuario_id, creado_en: r.creado_en,
          revertido_en: cuando.has(r.recurso_id) ? cuando.get(r.recurso_id) : null,
        };
      }),
    };
  }

  return { previsualizar: calcular, aplicar, revertir, lotes };
}
