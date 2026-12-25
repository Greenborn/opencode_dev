// Dueño: agente 4B. Registrar acá las rutas del dominio (ver CONTRATO.md, "Rutas").
import express from 'express';
import { ErrorTienda, conflicto } from '../errores.js';
import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { ahoraIso, sellar } from '../util/comun.js';

const LIMITE_COMPROBANTE = '5mb';
const codigo = { codigo: { tipo: 'texto', requerido: true, max: 24 } };
const id = { id: { tipo: 'entero', requerido: true, min: 1 } };

export function registrarPagos({ publica, admin }, ctx) {
  const autorizar = (req) => ctx.servicios.pedidos.autorizar({
    codigo: req.datos.params.codigo,
    usuario_id: req.user ? req.user.id : undefined,
    token: req.get('X-Pedido-Token'),
  });
  const ultimoPago = (pedido_id) => ctx.knex('tienda_pagos').where({ pedido_id }).orderBy('intento', 'desc').first();

  function exigirPendiente(pedido) {
    if (pedido.estado !== 'pendiente_pago') throw conflicto('PAGO_NO_DISPONIBLE', 'El pedido no admite pagos en su estado actual');
    if (pedido.reserva_vence_en !== null && pedido.reserva_vence_en <= ahoraIso(ctx)) {
      throw conflicto('RESERVA_VENCIDA', 'La reserva del pedido venció');
    }
  }

  /** Crea o reanuda el pago en línea. */
  publica.post('/pedidos/:codigo/pago', ctx.limite('consultaPedido'), validar({ params: codigo, body: {} }),
    async (req, res, next) => {
      // Se autoriza antes de mirar la clave: una respuesta guardada no debe salir para quien no puede ver el pedido.
      req.pedido = await autorizar(req);
      next();
    },
    ctx.idempotencia('pago'),
    async (req, res) => {
      const pedido = req.pedido;
      exigirPendiente(pedido);
      let pago = await ultimoPago(pedido.id);
      if (!pago || pago.proveedor !== 'mercado_pago') throw conflicto('PAGO_NO_EN_LINEA', 'El pedido no se paga en línea');
      if (!['creando', 'pendiente'].includes(pago.estado)) {
        // Antes de otro intento: confirmar que no esté pagado y anular lo abierto.
        const { estado } = await ctx.servicios.pagos.consultar({ pedido_id: pedido.id });
        if (estado === 'aprobado') throw conflicto('PAGO_YA_APROBADO', 'El pedido ya está pagado');
        if (estado === 'sin_respuesta') throw new ErrorTienda('PAGO_SIN_RESPUESTA', 'No se pudo consultar el pago, probá en un momento', { http: 502 });
        await ctx.servicios.pagos.cancelarPendientes({ pedido_id: pedido.id });
        pago = await ctx.servicios.pagos.crearIntento({
          pedido_id: pedido.id,
          medio_pago: { proveedor: pago.proveedor },
          monto_cent: pedido.total_cent,
          moneda: pedido.moneda,
          clave_idempotencia: `pago:${pedido.codigo}:${req.idempotencia.clave}`,
          vence_en: pedido.reserva_vence_en,
        });
      }
      const { url_pago } = await ctx.servicios.pagos.iniciar({ pago_id: pago.id });
      // Sin URL no se guarda como éxito: reintentar con la misma clave vuelve a probar.
      if (url_pago === null) throw new ErrorTienda('PAGO_SIN_RESPUESTA', 'No se pudo iniciar el pago, probá en un momento', { http: 502 });
      ok(res, { url_pago });
    });

  /** Imagen del comprobante de una transferencia. Solo la puede ver quien confirma pagos. */
  publica.post('/pedidos/:codigo/comprobante', ctx.limite('consultaPedido'), validar({ params: codigo }),
    async (req, res, next) => {
      req.pedido = await autorizar(req);
      next();
    },
    express.raw({ type: ['image/*', 'application/octet-stream'], limit: LIMITE_COMPROBANTE }),
    async (req, res) => {
      const pedido = req.pedido;
      if (!ctx.imagenes) throw new ErrorTienda('IMAGENES_NO_DISPONIBLES', 'La tienda no tiene gestor de imágenes', { http: 501 });
      exigirPendiente(pedido);
      const pago = await ultimoPago(pedido.id);
      if (!pago || pago.proveedor !== 'manual') throw conflicto('COMPROBANTE_NO_CORRESPONDE', 'El pedido no admite comprobante');
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new ErrorTienda('CUERPO_INVALIDO', 'Falta la imagen del comprobante');

      let imagen;
      try {
        imagen = await ctx.imagenes.guardar(req.body, { acceso: { permisos: ['tienda_pagos.confirmar'] } });
      } catch (error) {
        if (!(error.http >= 400 && error.http < 500)) throw error;
        ctx.logger.log(`[tienda] comprobante rechazado: ${error.codigo}`);
        throw new ErrorTienda(error.codigo, error.message, { http: error.http });
      }
      const descartar = async (imagenId) => {
        try {
          await ctx.imagenes.eliminar(imagenId);
        } catch (error) {
          ctx.logger.error(`[tienda] no se pudo borrar un comprobante sin uso: ${error.message}`);
        }
      };
      try {
        await ctx.servicios.pedidos.informarPago({ pedido_id: pedido.id });
        await ctx.knex('tienda_pagos').where({ id: pago.id }).update(sellar(ctx, { comprobante_imagen_id: imagen.id }));
      } catch (error) {
        await descartar(imagen.id);
        throw error;
      }
      if (pago.comprobante_imagen_id !== null) await descartar(pago.comprobante_imagen_id);
      await ctx.eventos.emitir('pago.informado', { pedido_id: pedido.id, pago_id: pago.id, monto_cent: pago.monto_cent });
      ok(res, { estado_pago: 'informado' }, 201);
    });

  admin.post('/pedidos/:id/confirmar-pago', 'tienda_pagos.confirmar', validar({ params: id, body: {} }), async (req, res) => {
    const pedido_id = req.datos.params.id;
    const pago = await ctx.servicios.pagos.confirmarManual({ pedido_id, usuario_id: req.user.id });
    await ctx.servicios.auditoria.desdeReq(req, { accion: 'confirmar_pago', recurso: 'tienda_pedidos', recurso_id: pedido_id, cambios: { pago_id: pago.id, monto_cent: pago.monto_cent } });
    ok(res, { pago_id: pago.id, estado: pago.estado, monto_cent: pago.monto_cent });
  });

  admin.post('/pedidos/:id/reembolsos', 'tienda_pagos.reembolsar', validar({
    params: id,
    body: { monto_cent: { tipo: 'entero', requerido: true, min: 1 }, motivo: { tipo: 'texto', requerido: true, max: 255 } },
  }), ctx.idempotencia('reembolso'), async (req, res) => {
    const pedido_id = req.datos.params.id;
    const { monto_cent, motivo } = req.datos.body;
    const reembolso = await ctx.servicios.pagos.reembolsar({
      pedido_id, monto_cent, motivo, usuario_id: req.user.id, clave_idempotencia: `reembolso:${req.idempotencia.clave}`,
    });
    await ctx.servicios.auditoria.desdeReq(req, { accion: 'reembolsar', recurso: 'tienda_pedidos', recurso_id: pedido_id, cambios: { reembolso_id: reembolso.id, monto_cent } });
    ok(res, { reembolso_id: reembolso.id, estado: reembolso.estado, monto_cent: reembolso.monto_cent }, 201);
  });
}
