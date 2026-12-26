// Dueño: agente 4A. Firmas y contrato en CONTRATO.md.
import { randomBytes } from 'node:crypto';
import { conflicto, ErrorTienda, errorValidacion, noEncontrado } from '../errores.js';
import { estadoInicial } from '../dominio/estados.js';
import { formatear } from '../dominio/dinero.js';
import { normalizarCodigoPostal } from '../dominio/envios.js';
import { cotizacionPublica, exigirCantidad, ocultaPrecios, sinStock } from '../compra/comun.js';
import { pedidoPublico } from '../compra/presentacion.js';
import { ahoraIso, hashToken, sellar } from '../util/comun.js';

const CAMPOS_DOMICILIO = ['destinatario', 'telefono', 'calle', 'numero', 'piso', 'depto', 'codigo_postal', 'localidad', 'provincia', 'referencias'];
const OBLIGATORIOS_ZONA = ['calle', 'numero', 'codigo_postal', 'localidad', 'provincia'];

const nuevoCodigo = () => `P${randomBytes(6).toString('hex').toUpperCase()}`;
const vacio = (v) => v === undefined || v === null || v === '';

export function crearServicioCheckout(ctx) {
  const exigirComprador = (usuario_id) => {
    if (usuario_id) return;
    if (!ctx.config.clientes.invitado || ocultaPrecios(ctx.config, usuario_id)) {
      throw new ErrorTienda('SESION_REQUERIDA', 'Para comprar tenés que ingresar con tu cuenta', { http: 401 });
    }
  };

  const itemsDe = (db, carrito_id) => db('tienda_carrito_items').where({ carrito_id }).orderBy('id');

  /** Medio elegido; en modo WhatsApp no hay pago online. */
  function exigirMedioDelModo(medio) {
    if (ctx.config.venta.modo === 'whatsapp' && medio && medio.proveedor === 'mercado_pago') {
      throw conflicto('MEDIO_PAGO_INVALIDO', 'El medio de pago no está disponible');
    }
  }

  async function cotizar({ usuario_id = null, token = null, medio_pago_codigo, envio }) {
    exigirComprador(usuario_id);
    const carrito = await ctx.servicios.carrito.buscar({ usuario_id, token });
    if (!carrito) throw noEncontrado('El carrito no existe o venció');
    const email = usuario_id ? await ctx.servicios.clientes.emailDeUsuario({ usuario_id }) : null;
    const items = await itemsDe(ctx.knex, carrito.id);
    const cotizacion = await ctx.servicios.precios.cotizar({
      items: items.map(({ variante_id, cantidad, precio_visto_cent }) => ({ variante_id, cantidad, precio_visto_cent })),
      usuario_id,
      email,
      cupon_codigo: carrito.cupon_codigo,
      medio_pago_codigo,
      envio,
      estricto: false,
    });
    exigirMedioDelModo(cotizacion.medio_pago);
    return cotizacionPublica(cotizacion);
  }

  /** La entrega es obligatoria si el comercio tiene alguna forma de entrega habilitada. */
  async function exigeEnvio(db) {
    const tipos = Object.entries(ctx.config.envios).filter(([, activo]) => activo).map(([tipo]) => tipo);
    return Boolean(await db('tienda_envio_metodos').where({ activo: true }).whereIn('tipo', tipos).first('id'));
  }

  async function prepararEnvio(db, { usuario_id, envio, domicilio_id }) {
    if (!envio) {
      if (await exigeEnvio(db)) throw errorValidacion({ envio: 'Elegí una forma de entrega' });
      return null;
    }
    let datos = envio;
    if (domicilio_id !== undefined) {
      if (!usuario_id) throw errorValidacion({ domicilio_id: 'Solo con sesión' });
      const domicilio = await ctx.servicios.clientes.obtenerDomicilio({ usuario_id, id: domicilio_id }, { trx: db });
      datos = { ...Object.fromEntries(CAMPOS_DOMICILIO.map((c) => [c, domicilio[c]])), ...envio };
    }
    if (vacio(datos.codigo_postal)) return { ...datos, codigo_postal: null };
    const codigo_postal = normalizarCodigoPostal(datos.codigo_postal);
    if (codigo_postal === null) throw errorValidacion({ 'envio.codigo_postal': 'Código postal inválido' });
    return { ...datos, codigo_postal };
  }

  async function prepararFacturacion(db, { usuario_id, facturacion, perfil_facturacion_id, total_cent }) {
    let datos = facturacion;
    if (perfil_facturacion_id !== undefined) {
      if (!usuario_id) throw errorValidacion({ perfil_facturacion_id: 'Solo con sesión' });
      datos = await ctx.servicios.clientes.obtenerPerfilFacturacion({ usuario_id, id: perfil_facturacion_id }, { trx: db });
    }
    return ctx.servicios.facturacion.validar({ datos, total_cent });
  }

  async function datosComprador(db, { usuario_id, comprador }) {
    const cuenta = usuario_id ? await ctx.servicios.clientes.emailDeUsuario({ usuario_id }, { trx: db }) : null;
    const email = cuenta ?? comprador.email;
    if (!email) throw errorValidacion({ 'comprador.email': 'Es obligatorio' });
    return {
      email: email.toLowerCase(),
      nombre: comprador.nombre,
      apellido: comprador.apellido ?? null,
      telefono: comprador.telefono ?? null,
    };
  }

  /** Toda reserva vence: `horas_reserva` del medio o el plazo por defecto de su estado. */
  function vencimiento(medio, estado, venta) {
    const porDefecto = estado === 'pendiente_pago' ? venta.reservaMinutos : venta.reservaAConfirmarHoras * 60;
    const minutos = medio.horas_reserva === null ? porDefecto : medio.horas_reserva * 60;
    return new Date(ctx.reloj().getTime() + minutos * 60 * 1000).toISOString();
  }

  /** Todo el alta del pedido. Sin HTTP: se llama dentro de una transacción. */
  async function crearPedido(trx, emisiones, entrada) {
    const { usuario_id, token, medio_pago_codigo, total_esperado_cent, clave } = entrada;
    const carrito = await ctx.servicios.carrito.buscar({ usuario_id, token }, { trx });
    if (!carrito) throw noEncontrado('El carrito no existe o venció');
    const items = await itemsDe(trx, carrito.id);
    if (items.length === 0) throw conflicto('CARRITO_VACIO', 'El carrito está vacío');
    const { venta } = await ctx.servicios.configuracion.vigente({ trx });
    if (items.reduce((total, i) => total + i.cantidad, 0) > venta.maximoUnidadesPedido) {
      throw conflicto('MAXIMO_UNIDADES', `Un pedido admite hasta ${venta.maximoUnidadesPedido} unidades`);
    }

    const comprador = await datosComprador(trx, entrada);
    const envio = await prepararEnvio(trx, entrada);
    const cotizacion = await ctx.servicios.precios.cotizar({
      items: items.map(({ variante_id, cantidad, precio_visto_cent }) => ({ variante_id, cantidad, precio_visto_cent })),
      usuario_id,
      email: comprador.email,
      cupon_codigo: carrito.cupon_codigo,
      medio_pago_codigo,
      envio: envio ? { metodo_codigo: envio.metodo_codigo, codigo_postal: envio.codigo_postal } : undefined,
      estricto: true,
    }, { trx });
    const medio = cotizacion.medio_pago;
    exigirMedioDelModo(medio);

    const variantes = await ctx.servicios.catalogo.obtenerVariantes({ ids: items.map((i) => i.variante_id) }, { trx });
    for (const v of variantes) exigirCantidad(v, items.find((i) => i.variante_id === v.variante_id).cantidad);

    if (total_esperado_cent !== cotizacion.total_cent) {
      throw new ErrorTienda('TOTAL_CAMBIO', 'El total cambió, revisalo antes de confirmar', {
        http: 409, datos: cotizacionPublica(cotizacion),
      });
    }
    if (medio.proveedor === 'mercado_pago' && cotizacion.total_cent === 0) {
      throw conflicto('MEDIO_PAGO_INVALIDO', 'El total es cero: elegí otro medio de pago');
    }
    if (envio && cotizacion.envio.tipo === 'zona') {
      const faltan = OBLIGATORIOS_ZONA.filter((c) => vacio(envio[c]));
      if (faltan.length > 0) throw errorValidacion(Object.fromEntries(faltan.map((c) => [`envio.${c}`, 'Es obligatorio'])));
    }
    const facturacion = await prepararFacturacion(trx, { ...entrada, total_cent: cotizacion.total_cent });

    const estado = estadoInicial(medio);
    const reserva_vence_en = vencimiento(medio, estado, venta);
    const codigo = nuevoCodigo();
    const { moneda } = cotizacion;
    const [{ id }] = await trx('tienda_pedidos').insert(sellar(ctx, {
      codigo,
      usuario_id,
      token_acceso_hash: hashToken(ctx.tokens.derivarPedido(codigo)),
      ...comprador,
      estado,
      medio_pago_id: medio.id,
      medio_pago_nombre: medio.nombre,
      moneda,
      lista_precio_id: cotizacion.lista_id,
      subtotal_cent: cotizacion.subtotal_cent,
      descuento_promos_cent: cotizacion.descuento_promos_cent,
      descuento_cupon_cent: cotizacion.descuento_cupon_cent,
      ajuste_pago_cent: cotizacion.ajuste_pago_cent,
      envio_cent: cotizacion.envio_cent,
      total_cent: cotizacion.total_cent,
      iva_cent: cotizacion.iva_cent,
      sin_impuestos_cent: cotizacion.sin_impuestos_cent,
      cupon_codigo: cotizacion.cupon ? cotizacion.cupon.codigo : null,
      notas_cliente: entrada.notas ?? null,
      reserva_vence_en,
      stock_estado: 'reservado',
      version_politica: await ctx.servicios.legal.versionPolitica({ trx }),
      aceptado_en: ahoraIso(ctx),
    }, { nuevo: true })).returning('id');

    try {
      await ctx.servicios.stock.reservar({
        pedido_id: id, items: items.map(({ variante_id, cantidad }) => ({ variante_id, cantidad })), usuario_id,
      }, { trx });
    } catch (error) {
      if (error.codigo === 'SIN_STOCK') throw sinStock(error.errores);
      throw error;
    }
    if (cotizacion.cupon) {
      await ctx.servicios.precios.reservarCupon({ cupon_id: cotizacion.cupon.id, pedido_id: id, usuario_id, email: comprador.email }, { trx });
    }
    await trx('tienda_pedido_items').insert(cotizacion.lineas.map((l) => ({
      pedido_id: id,
      producto_id: l.producto_id,
      variante_id: l.variante_id,
      sku: l.sku,
      nombre: l.nombre,
      variante_texto: l.variante_texto,
      cantidad: l.cantidad,
      precio_lista_cent: l.precio_lista_cent,
      precio_unitario_cent: l.precio_unitario_cent,
      descuento_cent: l.descuento_cent,
      ajuste_cent: l.ajuste_cent,
      total_cent: l.total_cent,
      iva_bp: l.iva_bp,
      iva_cent: l.iva_cent,
      otros_impuestos_bp: l.otros_impuestos_bp,
      promocion_nombre: l.promocion_nombre,
    })));
    if (facturacion) await trx('tienda_pedido_facturacion').insert({ pedido_id: id, ...facturacion, estado: 'pendiente' });
    if (envio) {
      const domicilio = Object.fromEntries(CAMPOS_DOMICILIO.map((c) => [c, vacio(envio[c]) ? null : envio[c]]));
      const nombreCompleto = [comprador.nombre, comprador.apellido].filter(Boolean).join(' ');
      await trx('tienda_pedido_entrega').insert({
        pedido_id: id,
        metodo_codigo: cotizacion.envio.metodo_codigo,
        metodo_nombre: cotizacion.envio.metodo_nombre,
        tipo: cotizacion.envio.tipo,
        zona_nombre: cotizacion.envio.zona_nombre,
        ...domicilio,
        destinatario: domicilio.destinatario ?? nombreCompleto,
        telefono: domicilio.telefono ?? comprador.telefono,
      });
    }
    await ctx.servicios.pedidos.registrarEvento(trx, {
      pedido_id: id, tipo: 'creado', estado_nuevo: estado, actor: 'cliente', usuario_id, visible_cliente: true,
    });
    const pago = await ctx.servicios.pagos.crearIntento({
      pedido_id: id,
      medio_pago: medio,
      monto_cent: cotizacion.total_cent,
      moneda,
      clave_idempotencia: clave,
      // El intento solo vence con la reserva cuando hay pago previo.
      vence_en: estado === 'pendiente_pago' ? reserva_vence_en : null,
    }, { trx });
    if (usuario_id) {
      await ctx.servicios.clientes.asegurarCliente({ usuario_id, nombre: comprador.nombre, apellido: comprador.apellido, telefono: comprador.telefono }, { trx });
    }
    await ctx.servicios.carrito.convertir({ carrito_id: carrito.id }, { trx });
    const pedido = await trx('tienda_pedidos').where({ id }).first();
    await ctx.servicios.pedidos.anunciar(trx, pedido, 'pedido.creado', emisiones);
    return { pedido_id: id, pago_id: pago.id };
  }

  /** Pedido ya creado con esta clave (el proceso cayó antes de responder). Solo para su dueño. */
  async function recuperar({ usuario_id, token, comprador, clave }) {
    const pago = await ctx.knex('tienda_pagos').where({ clave_idempotencia: clave }).first();
    if (!pago) return null;
    const pedido = await ctx.servicios.pedidos.obtener({ id: pago.pedido_id });
    const carritoPropio = usuario_id || (token !== null
      && await ctx.knex('tienda_carritos').where({ token_hash: hashToken(token), estado: 'convertido' }).first('id'));
    const mismoEmail = usuario_id ? true : pedido.email === String(comprador.email).toLowerCase();
    if (pedido.usuario_id !== usuario_id || !carritoPropio || !mismoEmail) {
      throw conflicto('IDEMPOTENCIA_CONFLICTO', 'La clave ya se usó con otra petición');
    }
    return { pedido_id: pago.pedido_id, pago_id: pago.id };
  }

  /** Texto para `wa.me`: código y resumen, sin datos personales ni fiscales. */
  async function urlWhatsapp(pedido, items) {
    const { marca } = await ctx.servicios.configuracion.publica();
    if (!marca.contacto.whatsapp) return null;
    const importe = (cent) => formatear(cent, ctx.config.region);
    const lineas = items.map((i) => `- ${i.cantidad} x ${i.nombre}${i.variante_texto ? ` (${i.variante_texto})` : ''}`);
    const texto = [`Hola, hice el pedido ${pedido.codigo} en ${marca.nombre}.`, ...lineas, `Total: ${importe(pedido.total_cent)}`].join('\n');
    return `https://wa.me/${marca.contacto.whatsapp}?text=${encodeURIComponent(texto)}`;
  }

  /** Orden en el proveedor de pago. Si falla, el pedido queda y se reintenta con la misma clave. */
  async function iniciarPago(pedido, pago_id) {
    if (pedido.estado !== 'pendiente_pago') return { url_pago: null };
    try {
      const { url_pago } = await ctx.servicios.pagos.iniciar({ pago_id });
      return { url_pago };
    } catch (error) {
      ctx.logger.error(`[tienda] no se pudo iniciar el pago del pedido ${pedido.codigo}:`, error);
      return { url_pago: null };
    }
  }

  async function confirmar(entrada) {
    const { usuario_id = null, token = null, clave_idempotencia } = entrada;
    if (!clave_idempotencia) throw errorValidacion({ clave_idempotencia: 'Es obligatoria' });
    exigirComprador(usuario_id);
    const datos = { ...entrada, usuario_id, token, clave: `checkout:${clave_idempotencia}` };

    let creado = await recuperar(datos);
    if (!creado) {
      creado = await ctx.servicios.pedidos.conEventos(undefined, (trx, emisiones) => crearPedido(trx, emisiones, datos));
    }
    const pedido = await ctx.servicios.pedidos.obtener({ id: creado.pedido_id });
    const pago = await iniciarPago(pedido, creado.pago_id);
    const publico = await pedidoPublico(ctx.knex, pedido);
    return {
      pedido: publico,
      token: ctx.tokens.derivarPedido(pedido.codigo),
      pago,
      whatsapp_url: publico.medio_pago?.proveedor === 'whatsapp' ? await urlWhatsapp(pedido, publico.items) : null,
    };
  }

  return { cotizar, confirmar };
}
