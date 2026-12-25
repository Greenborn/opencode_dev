// Dueño: agente 4A. Firmas y contrato en CONTRATO.md.
import { conflicto, errorValidacion, noEncontrado } from '../errores.js';
import { puedeCambiarPago, puedeTransicionar, validarTransicion } from '../dominio/estados.js';
import { ahoraIso, compararSeguro, despuesDelCommit, hashToken, sellar } from '../util/comun.js';

/** Con estos estados de pago ya entró dinero: no se libera el cupón ni se vuelve a aprobar. */
const PAGADOS = ['aprobado', 'reembolso_parcial', 'reembolsado', 'contracargo'];
const RESULTADOS = ['aprobado', 'rechazado', 'reembolso_parcial', 'reembolsado', 'contracargo'];
/** Estados en los que el pedido todavía admite un comprobante de pago. */
const ADMITE_COMPROBANTE = ['pendiente_pago', 'a_confirmar'];

export function crearServicioPedidos(ctx) {
  const db = (trx) => trx ?? ctx.knex;

  async function obtener({ id }, { trx } = {}) {
    const fila = await db(trx)('tienda_pedidos').where({ id }).first();
    if (!fila) throw noEncontrado('El pedido no existe');
    return fila;
  }

  async function obtenerPorCodigo({ codigo }, { trx } = {}) {
    const fila = await db(trx)('tienda_pedidos').where({ codigo }).first();
    if (!fila) throw noEncontrado('El pedido no existe');
    return fila;
  }

  async function autorizar({ codigo, usuario_id = null, token = null }, { trx } = {}) {
    const fila = await obtenerPorCodigo({ codigo }, { trx });
    const propio = Boolean(usuario_id) && fila.usuario_id === usuario_id;
    const conToken = typeof token === 'string' && compararSeguro(hashToken(token), fila.token_acceso_hash);
    if (!propio && !conToken) throw noEncontrado('El pedido no existe');
    return fila;
  }

  async function registrarEvento(t, { pedido_id, tipo, estado_anterior = null, estado_nuevo = null, actor, usuario_id = null, visible_cliente = false, detalle = null }) {
    await t('tienda_pedido_eventos').insert({
      pedido_id, tipo, estado_anterior, estado_nuevo, actor, usuario_id, visible_cliente,
      detalle: detalle === null ? null : detalle.slice(0, 1000),
      creado_en: ahoraIso(ctx),
    });
  }

  /** Ejecuta `fn(trx, emisiones)` y emite los eventos solo después del commit. */
  async function conEventos(trx, fn) {
    const emisiones = [];
    const emitir = async () => {
      for (const [evento, datos] of emisiones) await ctx.eventos.emitir(evento, datos);
    };
    if (trx) {
      const resultado = await fn(trx, emisiones);
      despuesDelCommit(ctx, trx, emitir);
      return resultado;
    }
    const resultado = await ctx.knex.transaction((t) => fn(t, emisiones));
    await emitir();
    return resultado;
  }

  /** Datos de `pedido.<estado>`; la confirmación (compra efectuada) lleva además importes. */
  async function datosEvento(t, pedido, evento) {
    const datos = { pedido_id: pedido.id, codigo: pedido.codigo };
    if (evento !== 'pedido.confirmado') return datos;
    const medio = pedido.medio_pago_id === null ? null : await t('tienda_medios_pago').where({ id: pedido.medio_pago_id }).first('codigo');
    const [{ unidades }] = await t('tienda_pedido_items').where({ pedido_id: pedido.id }).sum({ unidades: 'cantidad' });
    return {
      ...datos,
      total_cent: pedido.total_cent,
      moneda: pedido.moneda,
      medio_pago: medio ? medio.codigo : null,
      estado_pago: pedido.estado_pago,
      unidades: Number(unidades),
    };
  }

  /** Deja en la bandeja el aviso y anota el evento a emitir. Llamar con el pedido ya actualizado. */
  async function anunciar(t, pedido, evento, emisiones) {
    await ctx.servicios.notificaciones.encolarPedido({ evento, pedido }, { trx: t });
    emisiones.push([evento, await datosEvento(t, pedido, evento)]);
  }

  /** Actualización con control de versión: dos cambios simultáneos no se pisan. */
  async function actualizar(t, pedido, cambios) {
    const afectadas = await t('tienda_pedidos').where({ id: pedido.id, version: pedido.version })
      .update(sellar(ctx, { ...cambios, version: pedido.version + 1 }));
    if (afectadas !== 1) throw conflicto('CONFLICTO_VERSION', 'El pedido cambió mientras se procesaba, reintentá');
    return t('tienda_pedidos').where({ id: pedido.id }).first();
  }

  /** La venta descuenta stock una sola vez; si la reserva se había liberado, se intenta de nuevo. */
  async function consumirStock(t, pedido) {
    if (pedido.stock_estado === 'consumido') return;
    if (pedido.stock_estado === 'liberado') await reservarDeNuevo(t, pedido);
    await ctx.servicios.stock.consumir({ pedido_id: pedido.id }, { trx: t });
  }

  async function reservarDeNuevo(t, pedido) {
    const items = await t('tienda_pedido_items').where({ pedido_id: pedido.id }).whereNotNull('variante_id').select('variante_id', 'cantidad');
    await ctx.servicios.stock.reservar({ pedido_id: pedido.id, items }, { trx: t });
  }

  /** Devuelve al stock físico lo vendido (cancelación con reposición pedida por el comercio). */
  async function reponer(t, pedido, usuario_id) {
    const ventas = await t('tienda_stock_movimientos').where({ pedido_id: pedido.id, tipo: 'venta' })
      .groupBy('variante_id').select('variante_id').sum({ cantidad: 'cantidad' });
    for (const { variante_id, cantidad } of ventas) {
      await ctx.servicios.stock.ajustar(
        { variante_id, cantidad: -Number(cantidad), tipo: 'devolucion', motivo: `Cancelación del pedido ${pedido.codigo}`, usuario_id },
        { trx: t },
      );
    }
  }

  async function cambiarEstado(t, pedido, hacia, { actor, usuario_id = null, detalle = null, reponer_stock = false, cambios = {} }, emisiones) {
    const entrega = await t('tienda_pedido_entrega').where({ pedido_id: pedido.id }).first('tipo');
    validarTransicion(pedido.estado, hacia, { actor, tipoEntrega: entrega?.tipo });
    const extra = { ...cambios, estado: hacia };
    if (hacia === 'confirmado') {
      await consumirStock(t, pedido);
      if (pedido.cupon_codigo !== null) await ctx.servicios.precios.confirmarCupon({ pedido_id: pedido.id }, { trx: t });
      Object.assign(extra, { stock_estado: 'consumido', confirmado_en: ahoraIso(ctx), reserva_vence_en: null, motivo_revision: null });
    }
    if (hacia === 'cancelado' || hacia === 'expirado') {
      if (pedido.stock_estado === 'reservado') {
        await ctx.servicios.stock.liberar({ pedido_id: pedido.id }, { trx: t });
        extra.stock_estado = 'liberado';
      } else if (pedido.stock_estado === 'consumido' && reponer_stock) {
        await reponer(t, pedido, usuario_id);
        extra.stock_estado = 'liberado';
      }
      if (!PAGADOS.includes(pedido.estado_pago)) await ctx.servicios.precios.liberarCupon({ pedido_id: pedido.id }, { trx: t });
      extra.reserva_vence_en = null;
      if (hacia === 'cancelado') extra.cancelado_en = ahoraIso(ctx);
    }
    const nuevo = await actualizar(t, pedido, extra);
    await registrarEvento(t, {
      pedido_id: pedido.id, tipo: 'estado', estado_anterior: pedido.estado, estado_nuevo: hacia, actor, usuario_id, visible_cliente: true, detalle,
    });
    await anunciar(t, nuevo, `pedido.${hacia}`, emisiones);
    return nuevo;
  }

  async function transicionar({ pedido_id, hacia, actor, usuario_id = null, detalle = null, reponer_stock = false, seguimiento_codigo, seguimiento_url }, { trx } = {}) {
    const nuevo = await conEventos(trx, async (t, emisiones) => {
      const pedido = await obtener({ id: pedido_id }, { trx: t });
      const fila = await cambiarEstado(t, pedido, hacia, { actor, usuario_id, detalle, reponer_stock }, emisiones);
      const seguimiento = Object.fromEntries(Object.entries({ seguimiento_codigo, seguimiento_url }).filter(([, v]) => v !== undefined));
      if (Object.keys(seguimiento).length > 0) await t('tienda_pedido_entrega').where({ pedido_id }).update(seguimiento);
      return fila;
    });
    // Las órdenes abiertas en Mercado Pago se anulan fuera de la transacción.
    if (!trx && (hacia === 'cancelado' || hacia === 'expirado')) await anularOrdenes(pedido_id);
    return nuevo;
  }

  async function anularOrdenes(pedido_id) {
    try {
      await ctx.servicios.pagos.cancelarPendientes({ pedido_id });
    } catch (error) {
      // El pedido ya quedó anulado; si la orden se paga igual, entra en revisión.
      ctx.logger.error(`[tienda] no se pudieron anular los pagos del pedido ${pedido_id}: ${error.message}`);
    }
  }

  /** Las transiciones a revisión son siempre del sistema; `actor` queda en el registro. */
  async function enRevision(t, pedido, { actor, motivo, estado_pago }, emisiones) {
    const cambios = { motivo_revision: motivo, estado_pago };
    if (puedeTransicionar(pedido.estado, 'en_revision', { actor: 'sistema' })) {
      return cambiarEstado(t, pedido, 'en_revision', { actor: 'sistema', detalle: motivo, cambios }, emisiones);
    }
    // El estado no admite revisión (p. ej. ya confirmado): queda el motivo y se avisa al comercio.
    const nuevo = await actualizar(t, pedido, cambios);
    await registrarEvento(t, { pedido_id: pedido.id, tipo: 'revision', actor, detalle: motivo });
    await anunciar(t, nuevo, 'pedido.en_revision', emisiones);
    return nuevo;
  }

  /** Pago de un pedido vencido: si todavía hay stock se confirma; si no, queda en revisión. */
  async function pagoTardio(t, pedido, { actor, estado_pago }, emisiones) {
    try {
      await t.transaction((punto) => reservarDeNuevo(punto, pedido));
    } catch (error) {
      if (error.codigo !== 'SIN_STOCK') throw error;
      ctx.logger.log(`[tienda] pedido ${pedido.codigo}: pago tardío sin stock, queda en revisión`);
      return enRevision(t, pedido, { actor, motivo: 'Pago tardío sin stock disponible', estado_pago }, emisiones);
    }
    // Paso obligado por revisión (ver dominio/estados.js), sin avisar: se confirma enseguida.
    const revisado = await actualizar(t, pedido, { estado: 'en_revision', estado_pago, stock_estado: 'reservado' });
    await registrarEvento(t, {
      pedido_id: pedido.id, tipo: 'estado', estado_anterior: pedido.estado, estado_nuevo: 'en_revision', actor,
      detalle: 'Llegó un pago después del vencimiento',
    });
    return cambiarEstado(t, revisado, 'confirmado', { actor: 'sistema', detalle: 'Pago recibido después del vencimiento' }, emisiones);
  }

  async function aprobar(t, pedido, { actor, monto_cent, moneda }, emisiones) {
    const yaPagado = PAGADOS.includes(pedido.estado_pago);
    const estado_pago = yaPagado ? pedido.estado_pago : 'aprobado';
    if (yaPagado) {
      return enRevision(t, pedido, { actor, motivo: 'Se aprobó un segundo pago de un pedido ya pagado', estado_pago }, emisiones);
    }
    if (monto_cent !== pedido.total_cent || moneda !== pedido.moneda) {
      return enRevision(t, pedido, { actor, motivo: `El pago (${monto_cent} ${moneda}) no coincide con el pedido (${pedido.total_cent} ${pedido.moneda})`, estado_pago }, emisiones);
    }
    if (pedido.estado === 'pendiente_pago' || (pedido.estado === 'a_confirmar' && actor === 'admin')) {
      return cambiarEstado(t, pedido, 'confirmado', { actor, cambios: { estado_pago } }, emisiones);
    }
    if (pedido.estado === 'expirado') return pagoTardio(t, pedido, { actor, estado_pago }, emisiones);
    if (pedido.estado === 'cancelado' || pedido.estado === 'a_confirmar' || pedido.estado === 'en_revision') {
      return enRevision(t, pedido, { actor, motivo: `Llegó un pago con el pedido en "${pedido.estado}"`, estado_pago }, emisiones);
    }
    // Cobro al entregar: el pedido ya está confirmado o en camino.
    return actualizar(t, pedido, { estado_pago });
  }

  /** Aplicar dos veces el mismo resultado de un pago no cambia nada. */
  async function aplicarPago({ pedido_id, pago_id, resultado, monto_cent, moneda, actor }, { trx } = {}) {
    if (!RESULTADOS.includes(resultado)) throw errorValidacion({ resultado: `Debe ser uno de: ${RESULTADOS.join(', ')}` });
    return conEventos(trx, async (t, emisiones) => {
      const pedido = await obtener({ id: pedido_id }, { trx: t });
      const marca = `pago:${pago_id}:${resultado}`;
      const tipo = `pago_${resultado}`;
      const repetido = await t('tienda_pedido_eventos').where({ pedido_id, tipo, detalle: marca }).first('id');
      if (repetido) return pedido;

      let nuevo = pedido;
      if (resultado === 'aprobado') {
        nuevo = await aprobar(t, pedido, { actor, monto_cent, moneda }, emisiones);
      } else if (puedeCambiarPago(pedido.estado_pago, resultado)) {
        nuevo = await actualizar(t, pedido, { estado_pago: resultado });
      } else {
        ctx.logger.log(`[tienda] pedido ${pedido.codigo}: se ignora "${resultado}" con estado de pago "${pedido.estado_pago}"`);
        return pedido;
      }
      await registrarEvento(t, { pedido_id, tipo, actor, detalle: marca });
      return nuevo;
    });
  }

  async function informarPago({ pedido_id }, { trx } = {}) {
    return conEventos(trx, async (t) => {
      const pedido = await obtener({ id: pedido_id }, { trx: t });
      if (pedido.estado_pago === 'informado') return pedido;
      if (!ADMITE_COMPROBANTE.includes(pedido.estado) || !puedeCambiarPago(pedido.estado_pago, 'informado')) {
        throw conflicto('PEDIDO_NO_ADMITE_PAGO', 'El pedido ya no admite un comprobante');
      }
      const nuevo = await actualizar(t, pedido, { estado_pago: 'informado' });
      await registrarEvento(t, { pedido_id, tipo: 'comprobante', actor: 'cliente', visible_cliente: true, detalle: 'Comprobante de pago recibido' });
      return nuevo;
    });
  }

  /**
   * Antes de expirar se consulta el proveedor: si está pagado se confirma y si no
   * responde se espera al ciclo siguiente. Un comprobante informado no vence solo.
   */
  async function expirarVencidos() {
    const vencidos = await ctx.knex('tienda_pedidos')
      .where({ estado: 'pendiente_pago' })
      .whereNot({ estado_pago: 'informado' })
      .whereNotNull('reserva_vence_en')
      .andWhere('reserva_vence_en', '<=', ahoraIso(ctx))
      .orderBy('id').limit(100);
    let expirados = 0;
    for (const { id, codigo } of vencidos) {
      try {
        const { estado } = await ctx.servicios.pagos.consultar({ pedido_id: id });
        if (estado === 'aprobado' || estado === 'sin_respuesta') continue;
        const actual = await obtener({ id });
        if (actual.estado !== 'pendiente_pago' || actual.estado_pago === 'informado') continue;
        await transicionar({ pedido_id: id, hacia: 'expirado', actor: 'sistema', detalle: 'Venció el plazo de pago' });
        expirados += 1;
      } catch (error) {
        ctx.logger.error(`[tienda] no se pudo expirar el pedido ${codigo}:`, error);
      }
    }
    return { expirados };
  }

  async function agregarNota({ pedido_id, nota, visible_cliente, usuario_id }, { trx } = {}) {
    await obtener({ id: pedido_id }, { trx });
    await registrarEvento(db(trx), { pedido_id, tipo: 'nota', actor: 'admin', usuario_id, visible_cliente, detalle: nota });
  }

  return {
    obtener,
    obtenerPorCodigo,
    autorizar,
    aplicarPago,
    informarPago,
    transicionar,
    expirarVencidos,
    agregarNota,
    registrarEvento,
    anunciar,
    conEventos,
  };
}
