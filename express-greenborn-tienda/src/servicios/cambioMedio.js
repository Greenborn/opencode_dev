/**
 * Cambio del medio de pago de un pedido todavía sin pago. Los precios, promociones y
 * cupón quedan congelados: solo se recalcula lo que depende del medio.
 */
import { calcularProductos } from '../dominio/precios.js';
import { estadoInicial } from '../dominio/estados.js';
import { formatear } from '../dominio/dinero.js';
import { soloTotales } from '../compra/comun.js';
import { conflicto, ErrorTienda } from '../errores.js';
import { ahoraIso, sellar } from '../util/comun.js';

const ESTADOS_ADMITEN = ['pendiente_pago', 'a_confirmar'];
const PAGOS_ADMITEN = ['pendiente', 'rechazado'];
const MAXIMO_CAMBIOS = 10;
const MP = 'mercado_pago';

/** Sin mirar el vencimiento: eso lo decide el servidor al cambiar. */
export const admiteCambioMedio = (pedido) => ESTADOS_ADMITEN.includes(pedido.estado) && PAGOS_ADMITEN.includes(pedido.estado_pago);

export function crearServicioCambioMedio(ctx) {
  function exigirAdmite(pedido) {
    if (!admiteCambioMedio(pedido)) throw conflicto('CAMBIO_MEDIO_NO_DISPONIBLE', 'El pedido ya no admite cambiar el medio de pago');
    if (pedido.reserva_vence_en !== null && pedido.reserva_vence_en <= ahoraIso(ctx)) {
      throw conflicto('RESERVA_VENCIDA', 'La reserva del pedido venció');
    }
  }

  async function medioDisponible(db, codigo, total_cent) {
    const medio = await ctx.servicios.mediosPago.obtenerActivo({ codigo, total_cent }, { trx: db });
    if (ctx.config.venta.modo === 'whatsapp' && medio.proveedor === MP) {
      throw conflicto('MEDIO_PAGO_INVALIDO', 'El medio de pago no está disponible');
    }
    return medio;
  }

  /**
   * El envío solo cambia si el medio mueve el subtotal de tramo (p. ej. envío gratis desde un
   * importe): las tarifas modificadas después de la compra no afectan al pedido.
   */
  async function envioNuevo(db, pedido, items, productosAntes, productosDespues) {
    const entrega = await db('tienda_pedido_entrega').where({ pedido_id: pedido.id }).first();
    if (!entrega || productosAntes === productosDespues) return pedido.envio_cent;
    if (pedido.cupon_codigo !== null) {
      const cupon = await db('tienda_cupones').where({ codigo: pedido.cupon_codigo }).first('tipo');
      if (cupon?.tipo === 'envio_gratis') return pedido.envio_cent;
    }
    const ids = items.map((i) => i.variante_id).filter((id) => id !== null);
    const variantes = ids.length === 0 ? [] : await ctx.servicios.catalogo.obtenerVariantes({ ids }, { trx: db });
    const peso_g = items.reduce((total, i) => {
      const v = variantes.find((x) => x.variante_id === i.variante_id);
      return v && v.peso_g !== null ? total + v.peso_g * i.cantidad : total;
    }, 0);
    const costo = async (subtotal_cent) => {
      const opcion = await ctx.servicios.envios.resolver({
        metodo_codigo: entrega.metodo_codigo, codigo_postal: entrega.codigo_postal, subtotal_cent, peso_g,
      }, { trx: db });
      return opcion.costo_cent === null ? 0 : opcion.costo_cent;
    };
    try {
      const antes = await costo(productosAntes);
      const despues = await costo(productosDespues);
      return antes === despues ? pedido.envio_cent : despues;
    } catch (error) {
      if (error.codigo !== 'ENVIO_NO_DISPONIBLE') throw error;
      // La forma de entrega cambió desde la compra: se respeta el costo ya acordado.
      ctx.logger.log(`[tienda] pedido ${pedido.codigo}: se mantiene el costo de envío (${error.message})`);
      return pedido.envio_cent;
    }
  }

  async function calcular(db, pedido, codigo) {
    const items = await db('tienda_pedido_items').where({ pedido_id: pedido.id }).orderBy('id');
    const elegido = await medioDisponible(db, codigo);
    if (elegido.id === pedido.medio_pago_id) return { medio: elegido, sinCambio: true, items: [], totales: soloTotales(pedido) };

    const productos = calcularProductos({
      lineas: items,
      cupon: { tipo: 'monto', valor: pedido.descuento_cupon_cent, tope_cent: null },
      ajuste_bp: elegido.ajuste_bp,
    });
    const envio_cent = await envioNuevo(db, pedido, items, pedido.total_cent - pedido.envio_cent, productos.productos_cent);
    const total_cent = productos.productos_cent + envio_cent;
    const medio = await medioDisponible(db, codigo, total_cent);
    if (medio.proveedor === MP && total_cent === 0) throw conflicto('MEDIO_PAGO_INVALIDO', 'El total es cero: elegí otro medio de pago');
    if (total_cent > pedido.total_cent) {
      // Un total mayor puede superar el importe desde el que se exige identificar al comprador.
      const fila = await db('tienda_pedido_facturacion').where({ pedido_id: pedido.id }).first();
      let datos = null;
      if (fila) {
        const { pedido_id, estado, comprobante_numero, ...resto } = fila;
        datos = resto;
      }
      await ctx.servicios.facturacion.validar({ datos, total_cent });
    }
    return {
      medio,
      sinCambio: false,
      items: productos.lineas,
      totales: {
        ...soloTotales(pedido),
        ajuste_pago_cent: productos.ajuste_pago_cent,
        envio_cent,
        total_cent,
        iva_cent: productos.iva_cent,
        sin_impuestos_cent: productos.sin_impuestos_cent,
      },
    };
  }

  /**
   * El plazo se cuenta desde el alta del pedido, así alternar medios no lo corre. Si ya pasó,
   * queda el plazo del medio desde ahora sin superar la reserva vigente.
   */
  async function vencimiento(db, pedido, medio, estado) {
    const { venta } = await ctx.servicios.configuracion.vigente({ trx: db });
    const porDefecto = estado === 'pendiente_pago' ? venta.reservaMinutos : venta.reservaAConfirmarHoras * 60;
    const ms = (medio.horas_reserva === null ? porDefecto : medio.horas_reserva * 60) * 60 * 1000;
    const desdeAlta = new Date(Date.parse(pedido.creado_en) + ms).toISOString();
    let desdeAhora = new Date(ctx.reloj().getTime() + ms).toISOString();
    if (pedido.reserva_vence_en !== null && pedido.reserva_vence_en < desdeAhora) desdeAhora = pedido.reserva_vence_en;
    return desdeAlta > desdeAhora ? desdeAlta : desdeAhora;
  }

  function vista(pedido, { medio, totales }) {
    return {
      ...totales,
      total_actual_cent: pedido.total_cent,
      medio_pago: {
        codigo: medio.codigo, proveedor: medio.proveedor, nombre: medio.nombre, ajuste_bp: medio.ajuste_bp, texto_cuotas: medio.texto_cuotas,
      },
    };
  }

  async function cotizar({ pedido, medio_pago_codigo }) {
    exigirAdmite(pedido);
    return vista(pedido, await calcular(ctx.knex, pedido, medio_pago_codigo));
  }

  function exigirTotal(pedido, calculo, total_esperado_cent) {
    if (total_esperado_cent !== calculo.totales.total_cent) {
      throw new ErrorTienda('TOTAL_CAMBIO', 'El total cambió, revisalo antes de confirmar', { http: 409, datos: vista(pedido, calculo) });
    }
  }

  async function aplicar(trx, { pedido_id, medio_pago_codigo, total_esperado_cent, usuario_id }) {
    const pedido = await ctx.servicios.pedidos.obtener({ id: pedido_id }, { trx });
    exigirAdmite(pedido);
    const calculo = await calcular(trx, pedido, medio_pago_codigo);
    exigirTotal(pedido, calculo, total_esperado_cent);
    if (calculo.sinCambio) return null;
    const [{ n }] = await trx('tienda_pedido_eventos').where({ pedido_id, tipo: 'medio_pago' }).count({ n: '*' });
    if (Number(n) >= MAXIMO_CAMBIOS) throw conflicto('MAXIMO_CAMBIOS_MEDIO', 'El pedido ya no admite más cambios de medio de pago');

    const { medio, totales, items } = calculo;
    const estado = estadoInicial(medio);
    const reserva_vence_en = await vencimiento(trx, pedido, medio, estado);
    const afectadas = await trx('tienda_pedidos').where({ id: pedido_id, version: pedido.version }).update(sellar(ctx, {
      ...totales,
      estado,
      estado_pago: 'pendiente',
      medio_pago_id: medio.id,
      medio_pago_nombre: medio.nombre,
      reserva_vence_en,
      version: pedido.version + 1,
    }));
    if (afectadas !== 1) throw conflicto('CONFLICTO_VERSION', 'El pedido cambió mientras se procesaba, reintentá');
    for (const { id, ajuste_cent, total_cent, iva_cent } of items) {
      await trx('tienda_pedido_items').where({ id }).update({ ajuste_cent, total_cent, iva_cent });
    }
    // Las órdenes de Mercado Pago se anulan después del commit (es HTTP).
    await trx('tienda_pagos').where({ pedido_id, estado: 'pendiente' }).whereNot({ proveedor: MP })
      .update(sellar(ctx, { estado: 'cancelado' }));
    const pago = await ctx.servicios.pagos.crearIntento({
      pedido_id,
      medio_pago: medio,
      monto_cent: totales.total_cent,
      moneda: pedido.moneda,
      clave_idempotencia: `medio:${pedido.codigo}:${pedido.version}`,
      vence_en: estado === 'pendiente_pago' ? reserva_vence_en : null,
    }, { trx });
    const importe = (cent) => formatear(cent, ctx.config.region);
    await ctx.servicios.pedidos.registrarEvento(trx, {
      pedido_id,
      tipo: 'medio_pago',
      estado_anterior: pedido.estado,
      estado_nuevo: estado,
      actor: 'cliente',
      usuario_id,
      visible_cliente: true,
      detalle: `Medio de pago: ${pedido.medio_pago_nombre} → ${medio.nombre}. Total: ${importe(pedido.total_cent)} → ${importe(totales.total_cent)}`,
    });
    return pago.id;
  }

  /** `pedido` ya autorizado. Repetir el cambio al medio actual no modifica nada. */
  async function cambiar({ pedido, medio_pago_codigo, total_esperado_cent, usuario_id = null }) {
    exigirAdmite(pedido);
    // Se valida antes de tocar nada en el proveedor.
    const previo = await calcular(ctx.knex, pedido, medio_pago_codigo);
    exigirTotal(pedido, previo, total_esperado_cent);
    if (previo.sinCambio) return { pago_id: null };

    // Si ya está pagado en Mercado Pago no se cambia nada.
    const { estado } = await ctx.servicios.pagos.consultar({ pedido_id: pedido.id });
    if (estado === 'aprobado') throw conflicto('PAGO_YA_APROBADO', 'El pedido ya está pagado');
    if (estado === 'sin_respuesta') throw new ErrorTienda('PAGO_SIN_RESPUESTA', 'No se pudo consultar el pago, probá en un momento', { http: 502 });

    const pago_id = await ctx.knex.transaction((trx) => aplicar(trx, {
      pedido_id: pedido.id, medio_pago_codigo, total_esperado_cent, usuario_id,
    }));
    if (pago_id !== null) {
      // Si no se puede anular y se paga igual, `aplicarPago` compara importes: no se pierde.
      try {
        await ctx.servicios.pagos.cancelarPendientes({ pedido_id: pedido.id, excepto: pago_id });
      } catch (error) {
        ctx.logger.error(`[tienda] no se pudieron anular los pagos anteriores del pedido ${pedido.codigo}: ${error.message}`);
      }
    }
    return { pago_id };
  }

  return { cotizar, cambiar };
}
