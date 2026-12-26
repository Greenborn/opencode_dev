// Dueño: agente 4B. Firmas y contrato en CONTRATO.md.
import { ErrorTienda, conflicto, errorValidacion, noEncontrado } from '../errores.js';
import { ahoraIso, enTransaccion, sellar } from '../util/comun.js';
import { crearProveedorManual } from '../pagos/proveedorManual.js';
import { crearProveedorMercadoPago, interpretarOrden } from '../pagos/proveedorMercadoPago.js';

const MP = 'mercado_pago';
// Estados que ya se aplicaron al pedido como cobrados.
const APLICADOS = ['aprobado', 'reembolso_parcial', 'reembolsado', 'contracargo'];
// Límites de la conciliación contra la API: por pasada y entre consultas de una misma orden.
const CONCILIAR_POR_CICLO = 50;
const CONCILIAR_CADA_MS = 6 * 60 * 60 * 1000;

const mensajeError = (error) => (error.response ? `HTTP ${error.response.status}` : error.message);

export function crearServicioPagos(ctx) {
  const manual = crearProveedorManual();
  const mercadoPago = crearProveedorMercadoPago(ctx);
  const proveedor = (pago) => {
    if (pago.proveedor !== MP) return manual;
    if (!ctx.mercadoPago) throw new ErrorTienda('MERCADO_PAGO_NO_CONFIGURADO', 'Mercado Pago no está configurado', { http: 501 });
    return mercadoPago;
  };

  const tabla = (db = ctx.knex) => db('tienda_pagos');
  const porId = (id, db) => tabla(db).where({ id }).first();
  const delPedido = (pedido_id) => tabla().where({ pedido_id }).orderBy('intento');
  const pedidoFila = (id) => ctx.knex('tienda_pedidos').where({ id }).first();
  const cambiar = (id, datos, filtro = (q) => q) => filtro(tabla().where({ id })).update(sellar(ctx, datos));
  const evento = (nombre, pago, monto_cent) => ctx.eventos.emitir(nombre, { pedido_id: pago.pedido_id, pago_id: pago.id, monto_cent });

  // `aplicarPago` es idempotente y va primero: si el proceso cae antes de marcar
  // el pago, el reintento lo repite. El evento sale solo del que logra marcarlo.
  const aplicarAlPedido = (pago, resultado, { monto_cent, moneda, actor }) => ctx.servicios.pedidos.aplicarPago({
    pedido_id: pago.pedido_id, pago_id: pago.id, resultado, monto_cent, moneda, actor,
  });

  async function registrarAprobado(pago, { monto_cent, moneda, actor, pago_externo_id = null, estado_detalle = null }) {
    const actual = await porId(pago.id);
    if (APLICADOS.includes(actual.estado)) return;
    const otro = await delPedido(actual.pedido_id).whereIn('estado', APLICADOS).whereNot({ id: actual.id }).first();
    if (otro) ctx.logger.warn(`[tienda] el pedido ${actual.pedido_id} tiene más de un pago cobrado (${otro.id} y ${actual.id}): revisar`);
    await aplicarAlPedido(actual, 'aprobado', { monto_cent, moneda, actor });
    const marcados = await cambiar(actual.id, { estado: 'aprobado', estado_detalle, pago_externo_id, aprobado_en: ahoraIso(ctx) }, (q) => q.whereNotIn('estado', APLICADOS));
    if (marcados === 1) await evento('pago.aprobado', actual, monto_cent);
  }

  /** `total_cent` es lo devuelto acumulado del pago. */
  async function registrarReembolsado(pago, total_cent, actor) {
    const actual = await porId(pago.id);
    if (actual.estado === 'contracargo' || total_cent <= actual.reembolsado_cent) return;
    const resultado = total_cent >= actual.monto_cent ? 'reembolsado' : 'reembolso_parcial';
    await aplicarAlPedido(actual, resultado, { monto_cent: total_cent, moneda: actual.moneda, actor });
    const marcados = await cambiar(actual.id, { estado: resultado, reembolsado_cent: total_cent }, (q) => q.where('reembolsado_cent', actual.reembolsado_cent));
    if (marcados === 1) await evento('pago.reembolsado', actual, total_cent - actual.reembolsado_cent);
  }

  async function registrarContracargo(pago, { monto_cent, moneda, actor }) {
    const actual = await porId(pago.id);
    if (actual.estado === 'contracargo') return;
    await aplicarAlPedido(actual, 'contracargo', { monto_cent, moneda, actor });
    const marcados = await cambiar(actual.id, { estado: 'contracargo' }, (q) => q.whereNot('estado', 'contracargo'));
    if (marcados === 1) await evento('pago.contracargo', actual, monto_cent);
  }

  async function registrarSinCobro(pago, estado, estado_detalle) {
    const actual = await porId(pago.id);
    if (APLICADOS.includes(actual.estado) || actual.estado === estado) return;
    let marcar = true;
    if (estado === 'rechazado') {
      // Un rechazo viejo no puede pisar un cobro ni un intento posterior.
      const posterior = await delPedido(actual.pedido_id)
        .where((q) => q.where('intento', '>', actual.intento).orWhereIn('estado', APLICADOS)).first();
      if (!posterior) await aplicarAlPedido(actual, 'rechazado', { monto_cent: actual.monto_cent, moneda: actual.moneda, actor: MP });
    } else if (actual.estado === 'rechazado') {
      marcar = false;
    }
    if (!marcar) return;
    const marcados = await cambiar(actual.id, { estado, estado_detalle }, (q) => q.where('estado', actual.estado));
    if (marcados === 1 && estado === 'rechazado') await evento('pago.rechazado', actual, actual.monto_cent);
  }

  /** Aplica lo que dice la orden ya verificada. Repetirlo no cambia nada. */
  async function aplicarOrden(pago, orden) {
    const r = interpretarOrden(pago, orden);
    if (r.situacion === 'pendiente') return r.situacion;
    if (['rechazado', 'cancelado', 'vencido'].includes(r.situacion)) {
      await registrarSinCobro(pago, r.situacion, r.estado_detalle);
      return r.situacion;
    }
    const cobro = { monto_cent: r.monto_cent, moneda: r.moneda, actor: MP, pago_externo_id: r.pago_externo_id, estado_detalle: r.estado_detalle };
    await registrarAprobado(pago, cobro);
    if (r.situacion === 'contracargo') await registrarContracargo(pago, cobro);
    else if (r.reembolsado_cent !== undefined) {
      await registrarReembolsado(pago, r.reembolsado_cent, MP);
      await conciliarReembolsos(pago.id);
    }
    return r.situacion;
  }

  /** Reembolsos que quedaron sin respuesta y la orden muestra como hechos. */
  async function conciliarReembolsos(pago_id) {
    const pago = await porId(pago_id);
    const filas = await ctx.knex('tienda_reembolsos').where({ pago_id }).orderBy('id');
    let cubierto = filas.filter((f) => f.estado === 'aprobado').reduce((s, f) => s + f.monto_cent, 0);
    for (const fila of filas.filter((f) => f.estado === 'pendiente')) {
      if (cubierto + fila.monto_cent > pago.reembolsado_cent) continue;
      cubierto += fila.monto_cent;
      await ctx.knex('tienda_reembolsos').where({ id: fila.id }).update(sellar(ctx, { estado: 'aprobado' }));
    }
  }

  /** Consulta la orden y aplica lo que diga, con la misma lógica idempotente del webhook. */
  async function conciliarPago(pago) {
    const orden = await proveedor(pago).consultar(pago);
    await aplicarOrden(pago, orden);
  }

  /** `pago_id -> última consulta`. En memoria: tras un reinicio se vuelve a empezar. */
  const conciliados = new Map();

  async function conciliarRecientes() {
    const salida = { consultados: 0, fallidos: 0 };
    if (!ctx.mercadoPago) return salida;
    const { venta } = await ctx.servicios.configuracion.vigente();
    const ahora = ctx.reloj().getTime();
    const desde = new Date(ahora - venta.conciliacionDias * 24 * 60 * 60 * 1000).toISOString();
    const filas = await tabla().where({ proveedor: MP }).whereNotNull('orden_externa_id')
      // Contracargo y reembolso total son finales.
      .whereNotIn('estado', ['reembolsado', 'contracargo'])
      .where('creado_en', '>=', desde).orderBy('id');
    const vigentes = new Set(filas.map((p) => p.id));
    for (const id of conciliados.keys()) if (!vigentes.has(id)) conciliados.delete(id);
    const ultima = (p) => (conciliados.has(p.id) ? conciliados.get(p.id) : 0);
    const lote = filas.filter((p) => !conciliados.has(p.id) || ahora - ultima(p) >= CONCILIAR_CADA_MS)
      .sort((a, b) => ultima(a) - ultima(b)).slice(0, CONCILIAR_POR_CICLO);
    for (const pago of lote) {
      conciliados.set(pago.id, ahora);
      try {
        await conciliarPago(pago);
        salida.consultados += 1;
      } catch (error) {
        salida.fallidos += 1;
        ctx.logger.error(`[tienda] no se pudo conciliar el pago ${pago.id}: ${mensajeError(error)}`);
        if (error.response?.status === 429) {
          ctx.logger.warn('[tienda] Mercado Pago limitó las consultas; se sigue en la próxima pasada');
          conciliados.delete(pago.id);
          break;
        }
      }
    }
    return salida;
  }

  async function cancelarAbiertas(pedido_id, excepto) {
    const salida = { canceladas: 0, fallidas: 0 };
    const abiertos = await delPedido(pedido_id).where({ proveedor: MP }).whereIn('estado', ['creando', 'pendiente', 'rechazado']);
    for (const pago of abiertos) {
      if (pago.id === excepto) continue;
      if (pago.orden_externa_id === null) {
        await cambiar(pago.id, { estado: 'cancelado' }, (q) => q.where('estado', pago.estado));
        continue;
      }
      // Una orden rechazada ya es final en Mercado Pago.
      if (pago.estado === 'rechazado') continue;
      try {
        await proveedor(pago).cancelar(pago);
        await cambiar(pago.id, { estado: 'cancelado' }, (q) => q.where('estado', 'pendiente'));
        salida.canceladas += 1;
      } catch (error) {
        ctx.logger.error(`[tienda] no se pudo cancelar la orden del pago ${pago.id}: ${mensajeError(error)}`);
        salida.fallidas += 1;
      }
    }
    return salida;
  }

  return {
    /** Dentro de la transacción del checkout: solo escribe en la base. */
    async crearIntento({ pedido_id, medio_pago, monto_cent, moneda, clave_idempotencia, vence_en = null }, { trx } = {}) {
      if (typeof medio_pago?.proveedor !== 'string') throw errorValidacion({ medio_pago: 'Es obligatorio' });
      if (!Number.isSafeInteger(monto_cent) || monto_cent < 0) throw errorValidacion({ monto_cent: 'Importe inválido' });
      if (typeof moneda !== 'string' || moneda === '') throw errorValidacion({ moneda: 'Es obligatoria' });
      if (typeof clave_idempotencia !== 'string' || clave_idempotencia === '') throw errorValidacion({ clave_idempotencia: 'Es obligatoria' });
      return enTransaccion(ctx, trx, async (db) => {
        const previo = await tabla(db).where({ clave_idempotencia }).first();
        if (previo) {
          if (previo.pedido_id !== pedido_id) throw conflicto('IDEMPOTENCIA_CONFLICTO', 'La clave ya se usó en otro pedido');
          return previo;
        }
        const pedido = await db('tienda_pedidos').where({ id: pedido_id }).first('codigo');
        if (!pedido) throw noEncontrado('El pedido no existe');
        const [{ ultimo }] = await tabla(db).where({ pedido_id }).max({ ultimo: 'intento' });
        const intento = ultimo === null ? 1 : Number(ultimo) + 1;
        const esMp = medio_pago.proveedor === MP;
        const [{ id }] = await tabla(db).insert(sellar(ctx, {
          pedido_id,
          proveedor: medio_pago.proveedor,
          intento,
          clave_idempotencia,
          referencia_externa: `${pedido.codigo}-${intento}`,
          estado: esMp ? 'creando' : 'pendiente',
          monto_cent,
          moneda,
          vence_en,
        }, { nuevo: true })).returning('id');
        return porId(id, db);
      });
    },

    /** Crea la orden en el proveedor. Reintentar usa la misma clave. Nunca dentro de una transacción. */
    async iniciar({ pago_id }) {
      const pago = await porId(pago_id);
      if (!pago) throw noEncontrado('El pago no existe');
      if (pago.proveedor !== MP) return proveedor(pago).iniciar(null, pago);
      if (pago.estado === 'pendiente') return { url_pago: pago.url_pago };
      if (pago.estado !== 'creando') return { url_pago: null };
      if (pago.vence_en !== null && pago.vence_en <= ahoraIso(ctx)) return { url_pago: null };
      const mp = proveedor(pago);
      let orden;
      try {
        orden = await mp.iniciar(await pedidoFila(pago.pedido_id), pago);
      } catch (error) {
        ctx.logger.error(`[tienda] no se pudo crear la orden del pago ${pago.id}: ${mensajeError(error)}`);
        return { url_pago: null };
      }
      const marcados = await cambiar(pago.id, { ...orden, estado: 'pendiente' }, (q) => q.where('estado', 'creando'));
      if (marcados === 1) return { url_pago: orden.url_pago };
      const actual = await porId(pago.id);
      if (actual.estado === 'pendiente') return { url_pago: actual.url_pago };
      // Se canceló mientras se creaba: se guarda la orden para seguirla y se la anula.
      await cambiar(pago.id, { orden_externa_id: orden.orden_externa_id });
      try {
        await mp.cancelar({ ...actual, orden_externa_id: orden.orden_externa_id });
      } catch (error) {
        ctx.logger.error(`[tienda] no se pudo anular la orden del pago ${pago.id}: ${mensajeError(error)}`);
      }
      return { url_pago: null };
    },

    /** Pregunta al proveedor por los intentos del pedido y aplica lo que encuentre. */
    async consultar({ pedido_id }) {
      const pagos = await delPedido(pedido_id);
      let sinRespuesta = false;
      for (const pago of pagos) {
        if (pago.proveedor !== MP || pago.orden_externa_id === null || APLICADOS.includes(pago.estado)) continue;
        let orden;
        try {
          orden = await proveedor(pago).consultar(pago);
          interpretarOrden(pago, orden);
        } catch (error) {
          ctx.logger.error(`[tienda] no se pudo consultar el pago ${pago.id}: ${mensajeError(error)}`);
          sinRespuesta = true;
          continue;
        }
        await aplicarOrden(pago, orden);
      }
      const estados = (await delPedido(pedido_id)).map((p) => p.estado);
      if (estados.some((e) => e === 'aprobado' || e === 'reembolso_parcial')) return { estado: 'aprobado' };
      if (sinRespuesta) return { estado: 'sin_respuesta' };
      if (estados.length === 0 || estados.some((e) => e === 'pendiente' || e === 'creando')) return { estado: 'pendiente' };
      return { estado: 'rechazado' };
    },

    conciliarRecientes,

    /** Consulta a pedido del comercio: todas las órdenes del pedido, también las ya cobradas. */
    async conciliar({ pedido_id }) {
      if (!(await pedidoFila(pedido_id))) throw noEncontrado('El pedido no existe');
      const pagos = await delPedido(pedido_id).where({ proveedor: MP }).whereNotNull('orden_externa_id');
      if (pagos.length === 0) throw conflicto('PAGO_NO_EN_LINEA', 'El pedido no tiene órdenes de Mercado Pago para consultar');
      let fallidos = 0;
      for (const pago of pagos) {
        try {
          await conciliarPago(pago);
        } catch (error) {
          fallidos += 1;
          ctx.logger.error(`[tienda] no se pudo conciliar el pago ${pago.id}: ${mensajeError(error)}`);
        }
      }
      if (fallidos > 0) {
        throw new ErrorTienda('PAGO_SIN_RESPUESTA', 'No se pudo consultar a Mercado Pago, probá en un momento', { http: 502 });
      }
      return { consultados: pagos.length };
    },

    /** `excepto`: intento que sigue vigente. */
    async cancelarPendientes({ pedido_id, excepto }) {
      return cancelarAbiertas(pedido_id, excepto);
    },

    async confirmarManual({ pedido_id, usuario_id }) {
      if (usuario_id === undefined) throw errorValidacion({ usuario_id: 'Es obligatorio' });
      const pedido = await pedidoFila(pedido_id);
      if (!pedido) throw noEncontrado('El pedido no existe');
      const pago = await delPedido(pedido_id).whereNot({ proveedor: MP }).clearOrder().orderBy('intento', 'desc').first();
      if (!pago) throw conflicto('PAGO_NO_MANUAL', 'El pedido no tiene un pago para confirmar a mano');
      if (APLICADOS.includes(pago.estado)) return pago;
      await registrarAprobado(pago, { monto_cent: pago.monto_cent, moneda: pago.moneda, actor: 'admin' });
      return porId(pago.id);
    },

    async reembolsar({ pedido_id, monto_cent, motivo, usuario_id, clave_idempotencia }) {
      if (!Number.isSafeInteger(monto_cent) || monto_cent <= 0) throw errorValidacion({ monto_cent: 'Debe ser un entero mayor que cero' });
      if (typeof motivo !== 'string' || motivo === '') throw errorValidacion({ motivo: 'Es obligatorio' });
      if (typeof clave_idempotencia !== 'string' || clave_idempotencia === '') throw errorValidacion({ clave_idempotencia: 'Es obligatoria' });
      if (usuario_id === undefined) throw errorValidacion({ usuario_id: 'Es obligatorio' });

      // Primero se anota el reembolso como pendiente: así el importe queda tomado.
      const fila = await ctx.knex.transaction(async (db) => {
        const previa = await db('tienda_reembolsos').where({ clave_idempotencia }).first();
        if (previa) {
          const pago = await porId(previa.pago_id, db);
          if (pago.pedido_id !== pedido_id || previa.monto_cent !== monto_cent) {
            throw conflicto('IDEMPOTENCIA_CONFLICTO', 'La clave ya se usó con otro reembolso');
          }
          if (previa.estado === 'rechazado') throw conflicto('REEMBOLSO_RECHAZADO', 'El reembolso fue rechazado; usá una clave nueva');
          return previa;
        }
        const cobrados = await tabla(db).where({ pedido_id }).whereIn('estado', ['aprobado', 'reembolso_parcial']).orderBy('intento');
        if (cobrados.length === 0) throw conflicto('SIN_PAGO_APROBADO', 'El pedido no tiene un pago para reembolsar');
        let disponible = 0;
        for (const pago of cobrados) {
          const [{ pendiente }] = await db('tienda_reembolsos').where({ pago_id: pago.id, estado: 'pendiente' }).sum({ pendiente: 'monto_cent' });
          const libre = pago.monto_cent - pago.reembolsado_cent - Number(pendiente);
          disponible = Math.max(disponible, libre);
          if (libre < monto_cent) continue;
          const [{ id }] = await db('tienda_reembolsos').insert(sellar(ctx, {
            pago_id: pago.id, clave_idempotencia, monto_cent, estado: 'pendiente', motivo, usuario_id,
          }, { nuevo: true })).returning('id');
          return db('tienda_reembolsos').where({ id }).first();
        }
        throw conflicto('REEMBOLSO_EXCEDE', 'El importe supera lo que queda por reembolsar', { errores: { monto_cent: `Máximo ${disponible}` } });
      });
      if (fila.estado === 'aprobado') return fila;

      const pago = await porId(fila.pago_id);
      let respuesta;
      try {
        respuesta = await proveedor(pago).reembolsar(pago, { monto_cent, clave_idempotencia });
      } catch (error) {
        ctx.logger.error(`[tienda] falló el reembolso ${fila.id}: ${mensajeError(error)}`);
        const estado = error.response?.status;
        // 409, 423 y 429 se pueden reintentar con la misma clave.
        if (estado >= 400 && estado < 500 && ![408, 409, 423, 429].includes(estado)) {
          await ctx.knex('tienda_reembolsos').where({ id: fila.id }).update(sellar(ctx, { estado: 'rechazado' }));
          throw conflicto('REEMBOLSO_RECHAZADO', 'El proveedor rechazó el reembolso');
        }
        throw new ErrorTienda('REEMBOLSO_SIN_RESPUESTA', 'El proveedor no respondió; reintentá con la misma clave', { http: 502 });
      }
      // El aviso del proveedor puede haberlo registrado antes: el acumulado sale de las filas.
      await ctx.knex('tienda_reembolsos').where({ id: fila.id }).update(sellar(ctx, { estado: 'aprobado', externo_id: respuesta.externo_id }));
      const [{ devuelto }] = await ctx.knex('tienda_reembolsos').where({ pago_id: pago.id, estado: 'aprobado' }).sum({ devuelto: 'monto_cent' });
      await registrarReembolsado(pago, Number(devuelto), 'admin');
      return ctx.knex('tienda_reembolsos').where({ id: fila.id }).first();
    },

    /** `procesar` del receptor de avisos. Lanzar un error hace que se reintente. */
    async procesarNotificacion({ tipo, recursoId }) {
      if (tipo !== 'order') {
        ctx.logger.log(`[tienda] aviso de Mercado Pago ignorado (tipo ${tipo})`);
        return;
      }
      let pago = await tabla().where({ proveedor: MP, orden_externa_id: recursoId }).first();
      let orden;
      if (pago) {
        orden = await proveedor(pago).consultar(pago);
      } else {
        // Orden creada pero no guardada (caída entre la respuesta y la escritura).
        orden = await ctx.mercadoPago.cliente.getOrder(recursoId);
        if (orden?.id === recursoId && typeof orden.external_reference === 'string') {
          pago = await tabla().where({ proveedor: MP, referencia_externa: orden.external_reference }).whereNull('orden_externa_id').first();
        }
        if (!pago) {
          ctx.logger.warn(`[tienda] aviso de una orden que no es de la tienda: ${recursoId}`);
          return;
        }
        mercadoPago.verificar(pago, orden);
        await cambiar(pago.id, { orden_externa_id: recursoId }, (q) => q.whereNull('orden_externa_id'));
        await cambiar(pago.id, { estado: 'pendiente' }, (q) => q.where('estado', 'creando'));
        pago = await porId(pago.id);
      }
      await aplicarOrden(pago, orden);
    },
  };
}
