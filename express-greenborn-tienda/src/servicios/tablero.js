// Dueño: agente 4A. Firmas y contrato en CONTRATO.md.
import { ESTADOS } from '../dominio/estados.js';

/** Pagos con dinero cobrado: un reembolso total queda en cero y un contracargo no cuenta. */
const COBRADOS = ['aprobado', 'reembolso_parcial'];
/** Pedidos que no son una venta aunque tengan un cobro sin devolver. */
const SIN_VENTA = ['cancelado', 'expirado', 'en_revision'];
const DIA_MS = 24 * 60 * 60 * 1000;

export function crearServicioTablero(ctx) {
  async function contar(consulta) {
    const [{ n }] = await consulta.count({ n: '*' });
    return Number(n);
  }

  /** Cobros netos de reembolsos, por fecha de cobro. */
  async function ventas(desde) {
    const [fila] = await ctx.knex('tienda_pagos as g').join('tienda_pedidos as p', 'p.id', 'g.pedido_id')
      .whereIn('g.estado', COBRADOS).whereNotIn('p.estado', SIN_VENTA).andWhere('g.aprobado_en', '>=', desde)
      .countDistinct({ cantidad: 'g.pedido_id' }).select(ctx.knex.raw('sum(g.monto_cent - g.reembolsado_cent) as total_cent'));
    return { cantidad: Number(fila.cantidad), total_cent: fila.total_cent === null ? 0 : Number(fila.total_cent) };
  }

  return {
    /** Períodos móviles de 24 horas, 7 y 30 días. */
    async resumen() {
      const ahora = ctx.reloj().getTime();
      const desde = (dias) => new Date(ahora - dias * DIA_MS).toISOString();
      const porEstado = Object.fromEntries(ESTADOS.map((e) => [e, 0]));
      for (const fila of await ctx.knex('tienda_pedidos').select('estado').count({ n: '*' }).groupBy('estado')) {
        porEstado[fila.estado] = Number(fila.n);
      }
      const notificaciones = await ctx.knex.schema.hasTable('mp_notificaciones');
      return {
        moneda: ctx.config.region.moneda,
        ventas: { ultimas_24h: await ventas(desde(1)), ultimos_7_dias: await ventas(desde(7)), ultimos_30_dias: await ventas(desde(30)) },
        pedidos_por_estado: porEstado,
        comprobantes_por_revisar: await contar(ctx.knex('tienda_pedidos').where({ estado: 'pendiente_pago', estado_pago: 'informado' })),
        stock_bajo: await contar(ctx.knex('tienda_variantes as v').join('tienda_productos as p', 'p.id', 'v.producto_id')
          .where({ 'p.controla_stock': true, 'v.activa': true, 'p.estado': 'publicado' })
          .whereRaw('v.stock_fisico - v.stock_reservado <= v.stock_minimo')),
        solicitudes_nuevas: await contar(ctx.knex('tienda_solicitudes').whereIn('estado', ['recibida', 'en_verificacion', 'en_proceso'])),
        avisos_fallidos: await contar(ctx.knex('tienda_avisos').where({ estado: 'fallido' })),
        notificaciones_mp_fallidas: notificaciones ? await contar(ctx.knex('mp_notificaciones').where({ estado: 'fallida' })) : 0,
        ultimos_pedidos: await ctx.knex('tienda_pedidos').orderBy('id', 'desc').limit(10)
          .select('id', 'codigo', 'estado', 'estado_pago', 'total_cent', 'creado_en'),
      };
    },
  };
}
