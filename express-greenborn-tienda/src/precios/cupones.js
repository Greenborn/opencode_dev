/** Reserva, confirmación y liberación de usos de cupón. Todas idempotentes por pedido. */
import { conflicto, errorValidacion } from '../errores.js';
import { normalizarEmail } from '../dominio/precios.js';
import { ahoraIso, enTransaccion, sellar } from '../util/comun.js';

const EN_USO = ['reservado', 'usado'];

/** Usos vigentes de un cliente (por usuario o por email). Sin ninguno de los dos no se puede saber: 0. */
export async function usosDelCliente(db, { cupon_id, usuario_id, email }) {
  if (!usuario_id && !email) return 0;
  const [{ n }] = await db('tienda_cupon_usos')
    .where({ cupon_id })
    .whereIn('estado', EN_USO)
    .where((q) => {
      if (usuario_id) q.orWhere({ usuario_id });
      if (email) q.orWhere({ email_normalizado: normalizarEmail(email) });
    })
    .count({ n: '*' });
  return Number(n);
}

export function crearUsosCupon(ctx) {
  const agotado = (mensaje) => conflicto('CUPON_AGOTADO', mensaje);
  const cambiarUsos = (db, cuponId, delta) => db('tienda_cupones').where({ id: cuponId })
    .update({ usos: db.raw('usos + ?', [delta]), actualizado_en: ahoraIso(ctx) });

  async function cambiarEstado({ pedido_id }, trx, desde, estado, delta) {
    return enTransaccion(ctx, trx, async (db) => {
      const usos = await db('tienda_cupon_usos').where({ pedido_id }).whereIn('estado', desde);
      for (const uso of usos) {
        await db('tienda_cupon_usos').where({ id: uso.id }).update(sellar(ctx, { estado }));
        const cambio = delta(uso);
        if (cambio !== 0) await cambiarUsos(db, uso.cupon_id, cambio);
      }
    });
  }

  return {
    async reservarCupon({ cupon_id, pedido_id, usuario_id = null, email }, { trx } = {}) {
      if (!email) throw errorValidacion({ email: 'Es obligatorio' });
      return enTransaccion(ctx, trx, async (db) => {
        const previo = await db('tienda_cupon_usos').where({ cupon_id, pedido_id }).first();
        if (previo && EN_USO.includes(previo.estado)) return;
        const cupon = await db('tienda_cupones').where({ id: cupon_id }).first();
        if (!cupon) throw agotado('El cupón ya no existe');
        if (cupon.usos_por_cliente !== null && (await usosDelCliente(db, { cupon_id, usuario_id, email })) >= cupon.usos_por_cliente) {
          throw agotado('Ya usaste este cupón');
        }
        const ahora = ahoraIso(ctx);
        // Actualización condicional: dos pedidos no pueden quedarse con el último uso.
        const afectadas = await db('tienda_cupones')
          .where({ id: cupon_id, activo: true })
          .where((q) => q.whereNull('usos_maximos').orWhereRaw('usos < usos_maximos'))
          .where((q) => q.whereNull('desde').orWhere('desde', '<=', ahora))
          .where((q) => q.whereNull('hasta').orWhere('hasta', '>=', ahora))
          .update({ usos: db.raw('usos + 1'), actualizado_en: ahora });
        if (afectadas !== 1) throw agotado('El cupón se agotó o dejó de estar vigente');
        const fila = { usuario_id, email_normalizado: normalizarEmail(email), estado: 'reservado' };
        if (previo) await db('tienda_cupon_usos').where({ id: previo.id }).update(sellar(ctx, fila));
        else await db('tienda_cupon_usos').insert(sellar(ctx, { cupon_id, pedido_id, ...fila }, { nuevo: true }));
      });
    },

    /** Un uso liberado que vuelve a confirmarse (pago tardío) se cuenta de nuevo. */
    confirmarCupon: (datos, { trx } = {}) => cambiarEstado(datos, trx, ['reservado', 'liberado'], 'usado', (uso) => (uso.estado === 'liberado' ? 1 : 0)),

    liberarCupon: (datos, { trx } = {}) => cambiarEstado(datos, trx, EN_USO, 'liberado', () => -1),
  };
}
