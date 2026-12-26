import { ErrorTienda, errorValidacion, noEncontrado } from '../errores.js';
import { ahoraIso, avisarAlConfirmar } from '../util/comun.js';

const TIPOS_AJUSTE = ['ajuste', 'importacion', 'devolucion'];

/**
 * Cambio de stock que afecta la disponibilidad pública. Con transacción ajena, avisa a la
 * caché cuando confirma la transacción que la contiene (nunca antes). Sin transacción, al
 * terminar. `sinAviso` es para quien emite `catalogo.cambiado` por su cuenta después del commit.
 */
async function cambiarStock(ctx, { trx, sinAviso = false }, operacion) {
  const tocadas = new Set(); // variantes modificadas: el aviso las lleva
  if (!trx) {
    const resultado = await ctx.knex.transaction((db) => operacion(db, tocadas));
    if (!sinAviso) await ctx.eventos.emitir('catalogo.cambiado', { variante_ids: [...tocadas] });
    return resultado;
  }
  const resultado = await operacion(trx, tocadas);
  if (!sinAviso) avisarAlConfirmar(ctx, trx, 'catalogo.cambiado', [...tocadas]);
  return resultado;
}

/**
 * Stock físico y reservado por variante. Toda variación deja un movimiento; la
 * reserva pendiente de un pedido se deduce de ellos, así liberar y consumir son
 * idempotentes. Los productos con `controla_stock = false` no mueven stock.
 */
export function crearServicioStock(ctx) {
  const variante = (db, id) => db('tienda_variantes as v')
    .join('tienda_productos as p', 'p.id', 'v.producto_id')
    .where('v.id', id)
    .first('v.id', 'v.activa', 'v.stock_fisico', 'v.stock_reservado', 'p.controla_stock', 'p.permite_sin_stock');

  async function movimiento(db, { variante_id, tipo, cantidad, pedido_id = null, usuario_id = null, motivo = null }) {
    const v = await db('tienda_variantes').where({ id: variante_id }).first('stock_fisico', 'stock_reservado');
    await db('tienda_stock_movimientos').insert({
      variante_id,
      tipo,
      cantidad,
      pedido_id,
      usuario_id,
      motivo,
      fisico_resultante: v.stock_fisico,
      reservado_resultante: v.stock_reservado,
      creado_en: ahoraIso(ctx),
    });
  }

  async function pendientes(db, pedidoId) {
    const filas = await db('tienda_stock_movimientos')
      .where({ pedido_id: pedidoId })
      .whereIn('tipo', ['reserva', 'liberacion', 'venta'])
      .groupBy('variante_id')
      .select('variante_id')
      .sum({ cantidad: 'cantidad' });
    return filas.filter((f) => f.cantidad > 0).map((f) => ({ variante_id: f.variante_id, cantidad: Number(f.cantidad) }));
  }

  /** Pedidos que todavía tienen reservada la variante. */
  async function reservasDe(db, variante_id) {
    const filas = await db('tienda_stock_movimientos as m')
      .leftJoin('tienda_pedidos as p', 'p.id', 'm.pedido_id')
      .where('m.variante_id', variante_id)
      .whereNotNull('m.pedido_id')
      .whereIn('m.tipo', ['reserva', 'liberacion', 'venta'])
      .groupBy('m.pedido_id', 'p.codigo')
      .havingRaw('sum(m.cantidad) > 0')
      .orderBy('m.pedido_id')
      .select('m.pedido_id', 'p.codigo')
      .sum({ cantidad: 'm.cantidad' });
    return filas.map((f) => ({ pedido_id: f.pedido_id, codigo: f.codigo, cantidad: Number(f.cantidad) }));
  }

  async function errorReservado(db, variante_id, nuevo, reservado) {
    const pedidos = await reservasDe(db, variante_id);
    const lista = pedidos.map((p) => `${p.codigo === null ? `id ${p.pedido_id}` : p.codigo} (${p.cantidad})`).join(', ');
    return new ErrorTienda(
      'STOCK_RESERVADO',
      `El stock físico no puede quedar en ${nuevo}: hay ${reservado} unidades reservadas por los pedidos ${lista}`,
      { http: 409, datos: { stock_reservado: reservado, pedidos } },
    );
  }

  return {
    /**
     * `cantidad` suma o resta; `nuevo_fisico` fija el valor. Solo una de las dos.
     * Sin `permite_sin_stock`, bajar el físico de lo reservado lanza STOCK_RESERVADO.
     */
    async ajustar({ variante_id, cantidad, nuevo_fisico, tipo = 'ajuste', motivo = null, usuario_id = null, pedido_id = null }, { trx, sinAviso } = {}) {
      if (!TIPOS_AJUSTE.includes(tipo)) throw errorValidacion({ tipo: `Debe ser uno de: ${TIPOS_AJUSTE.join(', ')}` });
      if ((cantidad === undefined) === (nuevo_fisico === undefined)) throw errorValidacion({ cantidad: 'Indicá cantidad o nuevo_fisico' });
      if (!Number.isSafeInteger(cantidad ?? nuevo_fisico)) throw errorValidacion({ cantidad: 'Debe ser un entero' });
      return cambiarStock(ctx, { trx, sinAviso }, async (db, tocadas) => {
        const actual = await variante(db, variante_id);
        if (!actual) throw noEncontrado('La variante no existe');
        const delta = cantidad ?? nuevo_fisico - actual.stock_fisico;
        const nuevo = actual.stock_fisico + delta;
        if (delta < 0 && actual.stock_reservado > 0 && nuevo < actual.stock_reservado && !actual.permite_sin_stock) {
          throw await errorReservado(db, variante_id, nuevo, actual.stock_reservado);
        }
        if (nuevo < 0 && !actual.permite_sin_stock) {
          throw new ErrorTienda('STOCK_NEGATIVO', 'El stock no puede quedar negativo', { http: 409 });
        }
        await db('tienda_variantes').where({ id: variante_id }).update({ stock_fisico: nuevo, actualizado_en: ahoraIso(ctx) });
        await movimiento(db, { variante_id, tipo, cantidad: delta, motivo, usuario_id, pedido_id });
        tocadas.add(variante_id);
        return { variante_id, stock_fisico: nuevo, stock_reservado: actual.stock_reservado };
      });
    },

    /**
     * Reserva atómica para un pedido. Si algo no alcanza lanza SIN_STOCK (409)
     * con el detalle y se revierte todo. Si el pedido ya tiene reserva, no repite.
     */
    async reservar({ pedido_id, items, usuario_id = null }, { trx } = {}) {
      return cambiarStock(ctx, { trx }, (externa, tocadas) => externa.transaction(async (db) => {
        if ((await pendientes(db, pedido_id)).length > 0) return;
        const faltantes = [];
        for (const { variante_id, cantidad } of items) {
          if (!Number.isSafeInteger(cantidad) || cantidad <= 0) throw errorValidacion({ cantidad: 'Debe ser un entero mayor que cero' });
          const v = await variante(db, variante_id);
          if (v && v.activa && !v.controla_stock) continue;
          const consulta = db('tienda_variantes').where({ id: variante_id, activa: true });
          if (v && !v.permite_sin_stock) consulta.whereRaw('stock_fisico - stock_reservado >= ?', [cantidad]);
          const afectadas = v ? await consulta.update({ stock_reservado: db.raw('stock_reservado + ?', [cantidad]) }) : 0;
          if (afectadas !== 1) {
            const disponible = v && v.activa ? Math.max(0, v.stock_fisico - v.stock_reservado) : 0;
            faltantes.push({ variante_id, pedido: cantidad, disponible });
            continue;
          }
          await movimiento(db, { variante_id, tipo: 'reserva', cantidad, pedido_id, usuario_id });
          tocadas.add(variante_id);
        }
        if (faltantes.length > 0) throw new ErrorTienda('SIN_STOCK', 'No hay stock suficiente', { http: 409, errores: faltantes });
      }));
    },

    /** Devuelve al disponible lo que el pedido todavía tiene reservado. */
    async liberar({ pedido_id, usuario_id = null }, { trx } = {}) {
      return cambiarStock(ctx, { trx }, async (db, tocadas) => {
        for (const { variante_id, cantidad } of await pendientes(db, pedido_id)) {
          await db('tienda_variantes').where({ id: variante_id }).update({ stock_reservado: db.raw('stock_reservado - ?', [cantidad]) });
          await movimiento(db, { variante_id, tipo: 'liberacion', cantidad: -cantidad, pedido_id, usuario_id });
          tocadas.add(variante_id);
        }
      });
    },

    /** Convierte la reserva en venta: baja el físico y el reservado. */
    async consumir({ pedido_id, usuario_id = null }, { trx } = {}) {
      return cambiarStock(ctx, { trx }, async (db, tocadas) => {
        for (const { variante_id, cantidad } of await pendientes(db, pedido_id)) {
          await db('tienda_variantes').where({ id: variante_id }).update({
            stock_fisico: db.raw('stock_fisico - ?', [cantidad]),
            stock_reservado: db.raw('stock_reservado - ?', [cantidad]),
          });
          await movimiento(db, { variante_id, tipo: 'venta', cantidad: -cantidad, pedido_id, usuario_id });
          tocadas.add(variante_id);
        }
      });
    },

    async movimientos({ variante_id, pedido_id } = {}, { trx } = {}) {
      const consulta = (trx ?? ctx.knex)('tienda_stock_movimientos').orderBy('id', 'desc').limit(200);
      if (variante_id !== undefined) consulta.where({ variante_id });
      if (pedido_id !== undefined) consulta.where({ pedido_id });
      return consulta;
    },
  };
}
