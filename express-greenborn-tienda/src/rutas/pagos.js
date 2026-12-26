// Dueño: agente 4B. Registrar acá las rutas del dominio (ver CONTRATO.md, "Rutas").
import express from 'express';
import { ErrorTienda, conflicto } from '../errores.js';
import { ok } from '../respuesta.js';
import { validar } from '../middlewares/validar.js';
import { ahoraIso, sellar } from '../util/comun.js';
import { empiezaComoPdf, tieneFirmaPdf } from '../pagos/comprobantes.js';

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
        const { proveedor } = pago;
        pago = await ctx.knex.transaction(async (trx) => {
          // El medio de pago pudo cambiar mientras se consultaba.
          const actual = await ctx.servicios.pedidos.obtener({ id: pedido.id }, { trx });
          if (actual.medio_pago_id !== pedido.medio_pago_id || actual.total_cent !== pedido.total_cent) {
            throw conflicto('CONFLICTO_VERSION', 'El pedido cambió mientras se procesaba, reintentá');
          }
          return ctx.servicios.pagos.crearIntento({
            pedido_id: pedido.id,
            medio_pago: { proveedor },
            monto_cent: pedido.total_cent,
            moneda: pedido.moneda,
            clave_idempotencia: `pago:${pedido.codigo}:${req.idempotencia.clave}`,
            vence_en: pedido.reserva_vence_en,
          }, { trx });
        });
      }
      const { url_pago } = await ctx.servicios.pagos.iniciar({ pago_id: pago.id });
      // Sin URL no se guarda como éxito: reintentar con la misma clave vuelve a probar.
      if (url_pago === null) throw new ErrorTienda('PAGO_SIN_RESPUESTA', 'No se pudo iniciar el pago, probá en un momento', { http: 502 });
      ok(res, { url_pago });
    });

  /** Guarda el archivo según su contenido: PDF en la carpeta privada, el resto como imagen restringida. */
  async function guardarComprobante(cuerpo, declaraPdf) {
    if (declaraPdf || empiezaComoPdf(cuerpo)) {
      if (!ctx.comprobantes) throw new ErrorTienda('PDF_NO_DISPONIBLE', 'La tienda no admite PDF, enviá una imagen', { http: 501 });
      if (!tieneFirmaPdf(cuerpo)) throw new ErrorTienda('ARCHIVO_NO_VALIDO', 'El archivo no es un PDF válido', { http: 415 });
      return { comprobante_imagen_id: null, comprobante_archivo: await ctx.comprobantes.guardar(cuerpo) };
    }
    if (!ctx.imagenes) throw new ErrorTienda('IMAGENES_NO_DISPONIBLES', 'La tienda no tiene gestor de imágenes', { http: 501 });
    try {
      const imagen = await ctx.imagenes.guardar(cuerpo, { acceso: { permisos: ['tienda_pagos.confirmar'] } });
      return { comprobante_imagen_id: imagen.id, comprobante_archivo: null };
    } catch (error) {
      if (!(error.http >= 400 && error.http < 500)) throw error;
      ctx.logger.log(`[tienda] comprobante rechazado: ${error.codigo}`);
      throw new ErrorTienda(error.codigo, error.message, { http: error.http });
    }
  }

  /** Borra el archivo de un comprobante sin uso; un fallo se registra y no corta la petición. */
  async function descartar({ comprobante_imagen_id, comprobante_archivo }) {
    try {
      if (comprobante_imagen_id !== null) {
        if (ctx.imagenes) await ctx.imagenes.eliminar(comprobante_imagen_id);
        else ctx.logger.error(`[tienda] sin gestor de imágenes, queda sin borrar el comprobante ${comprobante_imagen_id}`);
      }
      if (comprobante_archivo !== null) {
        if (ctx.comprobantes) await ctx.comprobantes.eliminar(comprobante_archivo);
        else ctx.logger.error(`[tienda] sin carpeta de comprobantes, queda sin borrar ${comprobante_archivo}`);
      }
    } catch (error) {
      ctx.logger.error(`[tienda] no se pudo borrar un comprobante sin uso: ${error.message}`);
    }
  }

  /** Comprobante de una transferencia (imagen o PDF). Solo lo puede ver quien confirma pagos. */
  publica.post('/pedidos/:codigo/comprobante', ctx.limite('consultaPedido'), validar({ params: codigo }),
    async (req, res, next) => {
      req.pedido = await autorizar(req);
      next();
    },
    express.raw({ type: ['image/*', 'application/pdf', 'application/octet-stream'], limit: LIMITE_COMPROBANTE }),
    async (req, res) => {
      const pedido = req.pedido;
      if (!ctx.imagenes && !ctx.comprobantes) throw new ErrorTienda('IMAGENES_NO_DISPONIBLES', 'La tienda no tiene gestor de imágenes', { http: 501 });
      exigirPendiente(pedido);
      const pago = await ultimoPago(pedido.id);
      if (!pago || pago.proveedor !== 'manual') throw conflicto('COMPROBANTE_NO_CORRESPONDE', 'El pedido no admite comprobante');
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new ErrorTienda('CUERPO_INVALIDO', 'Falta el archivo del comprobante');

      const nuevo = await guardarComprobante(req.body, Boolean(req.is('application/pdf')));
      let anterior;
      try {
        await ctx.servicios.pedidos.informarPago({ pedido_id: pedido.id, pago_id: pago.id });
        // Lectura y escritura juntas: dos subidas a la vez no dejan archivos huérfanos.
        anterior = await ctx.knex.transaction(async (trx) => {
          const fila = await trx('tienda_pagos').where({ id: pago.id }).first('comprobante_imagen_id', 'comprobante_archivo');
          await trx('tienda_pagos').where({ id: pago.id }).update(sellar(ctx, nuevo));
          return fila;
        });
      } catch (error) {
        await descartar(nuevo);
        throw error;
      }
      await descartar(anterior);
      await ctx.eventos.emitir('pago.informado', { pedido_id: pedido.id, pago_id: pago.id, monto_cent: pago.monto_cent });
      ok(res, { estado_pago: 'informado' }, 201);
    });

  /** Descarga del comprobante en PDF, siempre como adjunto. */
  admin.get('/pedidos/:id/pagos/:pago_id/comprobante', 'tienda_pagos.confirmar', validar({
    params: { ...id, pago_id: { tipo: 'entero', requerido: true, min: 1 } },
  }), async (req, res) => {
    const { id: pedido_id, pago_id } = req.datos.params;
    const pago = await ctx.knex('tienda_pagos').where({ id: pago_id, pedido_id }).first('intento', 'comprobante_archivo');
    const noEncontrado = () => new ErrorTienda('NO_ENCONTRADO', 'Comprobante no encontrado', { http: 404 });
    if (!pago || pago.comprobante_archivo === null) throw noEncontrado();
    if (!ctx.comprobantes) throw new ErrorTienda('PDF_NO_DISPONIBLE', 'La tienda no tiene carpeta de comprobantes', { http: 501 });
    let contenido;
    try {
      contenido = await ctx.comprobantes.leer(pago.comprobante_archivo);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      ctx.logger.error(`[tienda] falta el archivo de comprobante del pago ${pago_id}: ${error.message}`);
      throw noEncontrado();
    }
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="comprobante-${pedido_id}-${pago.intento}.pdf"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    res.send(contenido);
  });

  admin.post('/pedidos/:id/confirmar-pago', 'tienda_pagos.confirmar', validar({ params: id, body: {} }), async (req, res) => {
    const pedido_id = req.datos.params.id;
    const pago = await ctx.servicios.pagos.confirmarManual({ pedido_id, usuario_id: req.user.id });
    await ctx.servicios.auditoria.desdeReq(req, { accion: 'confirmar_pago', recurso: 'tienda_pedidos', recurso_id: pedido_id, cambios: { pago_id: pago.id, monto_cent: pago.monto_cent } });
    ok(res, { pago_id: pago.id, estado: pago.estado, monto_cent: pago.monto_cent });
  });

  admin.post('/pedidos/:id/consultar-pago', 'tienda_pagos.confirmar', validar({ params: id, body: {} }), async (req, res) => {
    const pedido_id = req.datos.params.id;
    const resultado = await ctx.servicios.pagos.conciliar({ pedido_id });
    await ctx.servicios.auditoria.desdeReq(req, { accion: 'consultar_pago', recurso: 'tienda_pedidos', recurso_id: pedido_id, cambios: resultado });
    ok(res, resultado);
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
