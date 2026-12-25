// Dueño: agente 3B. Firmas y contrato en CONTRATO.md.
import { conflicto, ErrorTienda, errorValidacion, noEncontrado } from '../errores.js';
import { porcentaje, desglosarImpuestos } from '../dominio/dinero.js';
import { estaVigente, mejorPromocion } from '../dominio/promociones.js';
import { calcularProductos, motivoCuponInvalido, normalizarCodigoCupon, precioFinal } from '../dominio/precios.js';
import { crearUsosCupon, usosDelCliente } from '../precios/cupones.js';
import { escribirPrecio } from '../precios/escritura.js';
import { ahoraIso, enTransaccion, avisarAlConfirmar } from '../util/comun.js';

/** Errores de otro dominio que en el carrito se informan como aviso en vez de cortar. */
const AVISABLES = ['MEDIO_PAGO_INVALIDO', 'ENVIO_NO_DISPONIBLE'];

export function crearServicioPrecios(ctx) {
  const db = (trx) => trx ?? ctx.knex;

  async function listaPredeterminada(datos = {}, { trx } = {}) {
    const lista = await db(trx)('tienda_listas_precios').where({ es_predeterminada: true }).first();
    if (!lista) throw noEncontrado('No hay una lista de precios predeterminada');
    return lista;
  }

  /** Lista asignada al cliente si está activa; si no, la predeterminada. */
  async function listaDe(usuario_id, trx) {
    if (usuario_id) {
      const id = await ctx.servicios.clientes.listaPrecioDe({ usuario_id }, { trx });
      if (id) {
        const lista = await db(trx)('tienda_listas_precios').where({ id, activa: true }).first();
        if (lista) return lista;
      }
    }
    return listaPredeterminada({}, { trx });
  }

  /** Mapa variante_id -> fila de precio. Un precio 0 o menor cuenta como "sin precio". */
  async function preciosDe(lista_id, ids, trx) {
    const filas = await db(trx)('tienda_precios').where({ lista_id }).whereIn('variante_id', ids).where('precio_cent', '>', 0);
    return new Map(filas.map((f) => [f.variante_id, f]));
  }

  async function promocionesVigentes(trx) {
    if (!ctx.config.modulos.promociones) return [];
    const ahora = ahoraIso(ctx);
    const promociones = (await db(trx)('tienda_promociones').where({ activa: true }).orderBy('id'))
      .filter((p) => estaVigente(p, ahora));
    if (promociones.length === 0) return [];
    const alcances = await db(trx)('tienda_promocion_alcances').whereIn('promocion_id', promociones.map((p) => p.id));
    return promociones.map((p) => ({ ...p, alcances: alcances.filter((a) => a.promocion_id === p.id) }));
  }

  const finalDe = (cent, variante) => precioFinal(cent, { incluyenIva: ctx.config.precios.incluyenIva, ...variante });

  /** Cupón utilizable para esta base, o el motivo por el que no lo es. */
  async function buscarCupon({ codigo, base_cent, usuario_id, email }, trx) {
    if (!ctx.config.modulos.cupones) return { motivo: 'Los cupones no están habilitados' };
    const cupon = await db(trx)('tienda_cupones').where({ codigo: normalizarCodigoCupon(codigo) }).first();
    const usos_cliente = cupon ? await usosDelCliente(db(trx), { cupon_id: cupon.id, usuario_id, email }) : 0;
    const motivo = motivoCuponInvalido(cupon, { ahora: ahoraIso(ctx), base_cent, usos_cliente });
    return motivo ? { motivo } : { cupon };
  }

  function agruparItems(items) {
    if (!Array.isArray(items)) throw errorValidacion({ items: 'Debe ser una lista' });
    const porVariante = new Map();
    for (const { variante_id, cantidad, precio_visto_cent } of items) {
      if (!Number.isSafeInteger(variante_id)) throw errorValidacion({ variante_id: 'Debe ser un entero' });
      if (!Number.isSafeInteger(cantidad) || cantidad <= 0) throw errorValidacion({ cantidad: 'Debe ser un entero mayor que cero' });
      const previo = porVariante.get(variante_id);
      porVariante.set(variante_id, { variante_id, cantidad: cantidad + (previo ? previo.cantidad : 0), precio_visto_cent });
    }
    return [...porVariante.values()];
  }

  async function cotizar(entrada, { trx } = {}) {
    const { usuario_id, email, cupon_codigo, medio_pago_codigo, envio, estricto } = entrada;
    if (typeof estricto !== 'boolean') throw errorValidacion({ estricto: 'Es obligatorio' });
    const items = agruparItems(entrada.items);
    const avisos = [];

    const lista = await listaDe(usuario_id, trx);
    const ids = items.map((i) => i.variante_id);
    const variantes = new Map(ids.length === 0 ? [] : (await ctx.servicios.catalogo.obtenerVariantes({ ids }, { trx })).map((v) => [v.variante_id, v]));
    const precios = await preciosDe(lista.id, ids, trx);
    const promociones = await promocionesVigentes(trx);

    const lineas = [];
    const excluidas = [];
    for (const { variante_id, cantidad, precio_visto_cent } of items) {
      const v = variantes.get(variante_id);
      if (!v || !v.vendible) {
        excluidas.push({ codigo: 'NO_VENDIBLE', mensaje: 'El producto ya no está a la venta', variante_id });
        continue;
      }
      const precio = precios.get(variante_id);
      if (!precio) {
        excluidas.push({ codigo: 'SIN_PRECIO', mensaje: 'El producto no tiene precio', variante_id });
        continue;
      }
      const precio_lista_cent = finalDe(precio.precio_cent, v);
      const { promocion, descuento_cent } = mejorPromocion({ promociones, variante: v, precio_cent: precio_lista_cent, cantidad });
      lineas.push({
        variante_id,
        producto_id: v.producto_id,
        sku: v.sku,
        nombre: v.nombre,
        variante_texto: v.variante_texto,
        cantidad,
        precio_lista_cent,
        descuento_cent,
        iva_bp: v.iva_bp,
        otros_impuestos_bp: v.otros_impuestos_bp,
        promocion_nombre: promocion ? promocion.nombre : null,
        peso_g: v.peso_g,
        precio_visto_cent,
      });
    }
    if (excluidas.length > 0) {
      if (estricto) throw conflicto(excluidas[0].codigo, excluidas[0].mensaje, { errores: excluidas });
      avisos.push(...excluidas);
    }

    /** En modo carrito, un medio o envío no disponible queda como aviso. */
    async function opcional(fn) {
      try {
        return await fn();
      } catch (error) {
        if (estricto || !(error instanceof ErrorTienda) || !AVISABLES.includes(error.codigo)) throw error;
        ctx.logger.log(`[tienda] cotización sin ${error.codigo}: ${error.message}`);
        avisos.push({ codigo: error.codigo, mensaje: error.message });
        return null;
      }
    }

    let cupon = null;
    if (cupon_codigo) {
      const base_cent = calcularProductos({ lineas, cupon: null, ajuste_bp: 0 }).productos_cent;
      const resultado = await buscarCupon({ codigo: cupon_codigo, base_cent, usuario_id, email }, trx);
      if (resultado.motivo) {
        if (estricto) throw conflicto('CUPON_INVALIDO', resultado.motivo);
        avisos.push({ codigo: 'CUPON_INVALIDO', mensaje: resultado.motivo });
      } else {
        cupon = resultado.cupon;
      }
    }

    let medio = medio_pago_codigo
      ? await opcional(() => ctx.servicios.mediosPago.obtenerActivo({ codigo: medio_pago_codigo }, { trx }))
      : null;
    const pesoTotal = lineas.reduce((total, l) => total + (l.peso_g === null ? 0 : l.peso_g * l.cantidad), 0);

    async function armar() {
      const productos = calcularProductos({ lineas, cupon, ajuste_bp: medio ? medio.ajuste_bp : 0 });
      const opcionEnvio = envio
        ? await opcional(() => ctx.servicios.envios.resolver({
          metodo_codigo: envio.metodo_codigo,
          codigo_postal: envio.codigo_postal,
          subtotal_cent: productos.productos_cent,
          peso_g: pesoTotal,
        }, { trx }))
        : null;
      const gratis = cupon !== null && cupon.tipo === 'envio_gratis';
      // Sin costo (a convenir) no se cobra envío.
      const envio_cent = opcionEnvio && !gratis && opcionEnvio.costo_cent !== null ? opcionEnvio.costo_cent : 0;
      return { productos, opcionEnvio, envio_cent, total_cent: productos.productos_cent + envio_cent };
    }

    let calculo = await armar();
    if (medio) {
      // Mínimo y máximo del medio se verifican contra el total ya calculado.
      const valido = await opcional(() => ctx.servicios.mediosPago.obtenerActivo({ codigo: medio_pago_codigo, total_cent: calculo.total_cent }, { trx }));
      if (!valido) {
        medio = null;
        calculo = await armar();
      }
    }

    const { productos, opcionEnvio, envio_cent, total_cent } = calculo;
    const salida = productos.lineas.map(({ peso_g, precio_visto_cent, ...linea }) => {
      if (precio_visto_cent !== undefined && precio_visto_cent !== null && precio_visto_cent !== linea.precio_unitario_cent) {
        avisos.push({ codigo: 'PRECIO_CAMBIO', mensaje: 'El precio cambió', variante_id: linea.variante_id });
      }
      return linea;
    });
    return {
      moneda: ctx.config.region.moneda,
      lista_id: lista.id,
      lineas: salida,
      subtotal_cent: productos.subtotal_cent,
      descuento_promos_cent: productos.descuento_promos_cent,
      descuento_cupon_cent: productos.descuento_cupon_cent,
      ajuste_pago_cent: productos.ajuste_pago_cent,
      envio_cent,
      total_cent,
      iva_cent: productos.iva_cent,
      sin_impuestos_cent: productos.sin_impuestos_cent,
      cupon: cupon ? { id: cupon.id, codigo: cupon.codigo, tipo: cupon.tipo } : null,
      medio_pago: medio,
      envio: opcionEnvio ? { ...opcionEnvio, peso_g: pesoTotal } : null,
      avisos,
    };
  }

  /** `lista_id` fija la lista (la caché del catálogo la usa para cada lista); sin él, la del usuario. */
  async function precioParaMostrar({ variante_ids, usuario_id, lista_id }, { trx } = {}) {
    const salida = new Map();
    if (variante_ids.length === 0) return salida;
    const lista = lista_id === undefined
      ? await listaDe(usuario_id, trx)
      : await db(trx)('tienda_listas_precios').where({ id: lista_id }).first();
    const precios = await preciosDe(lista.id, variante_ids, trx);
    if (precios.size === 0) return salida;
    const variantes = await ctx.servicios.catalogo.obtenerVariantes({ ids: [...precios.keys()] }, { trx });
    const promociones = await promocionesVigentes(trx);
    const medios = await ctx.servicios.mediosPago.listarActivos({}, { trx });

    for (const v of variantes) {
      const fila = precios.get(v.variante_id);
      const precio_lista_cent = finalDe(fila.precio_cent, v);
      const { promocion, descuento_cent } = mejorPromocion({ promociones, variante: v, precio_cent: precio_lista_cent, cantidad: 1 });
      const precio_cent = precio_lista_cent - descuento_cent;
      let tachado = fila.precio_tachado_cent === null ? null : finalDe(fila.precio_tachado_cent, v);
      if (promocion) tachado = tachado === null ? precio_lista_cent : Math.max(tachado, precio_lista_cent);
      salida.set(v.variante_id, {
        precio_cent,
        precio_tachado_cent: tachado !== null && tachado > precio_cent ? tachado : null,
        precio_lista_cent,
        promocion_nombre: promocion ? promocion.nombre : null,
        sin_impuestos_cent: desglosarImpuestos(precio_cent, v.iva_bp, v.otros_impuestos_bp).sin_impuestos_cent,
        por_medio: medios.map((m) => ({
          codigo: m.codigo,
          nombre: m.nombre,
          precio_cent: Math.max(0, precio_cent + porcentaje(precio_cent, m.ajuste_bp)),
          texto_cuotas: m.texto_cuotas,
        })),
      });
    }
    return salida;
  }

  async function fijarPrecio({ variante_id, lista_id, precio_cent, precio_tachado_cent, origen, lote_id = null, usuario_id = null }, { trx, sinAviso = false } = {}) {
    const positivo = (v) => Number.isSafeInteger(v) && v > 0;
    const errores = {};
    if (!positivo(precio_cent)) errores.precio_cent = 'Debe ser un entero mayor que cero';
    if (precio_tachado_cent !== undefined && precio_tachado_cent !== null && !positivo(precio_tachado_cent)) {
      errores.precio_tachado_cent = 'Debe ser un entero mayor que cero o nulo';
    }
    if (!origen) errores.origen = 'Es obligatorio';
    if (Object.keys(errores).length > 0) throw errorValidacion(errores);

    const fila = await enTransaccion(ctx, trx, async (t) => {
      const lista = lista_id
        ? await t('tienda_listas_precios').where({ id: lista_id }).first()
        : await listaPredeterminada({}, { trx: t });
      if (!lista) throw noEncontrado('La lista de precios no existe');
      if (!(await t('tienda_variantes').where({ id: variante_id }).first('id'))) throw noEncontrado('La variante no existe');
      return escribirPrecio(ctx, t, { lista_id: lista.id, variante_id, precio_cent, precio_tachado_cent, origen, lote_id, usuario_id });
    });
    // Con transacción ajena el aviso sale cuando esa transacción confirma.
    if (!sinAviso) {
      if (trx) avisarAlConfirmar(ctx, trx, 'precios.cambiados', [variante_id]);
      else await ctx.eventos.emitir('precios.cambiados', { variante_ids: [variante_id], ...(lote_id ? { lote_id } : {}) });
    }
    return fila;
  }

  return {
    cotizar,
    precioParaMostrar,
    listaPredeterminada,
    fijarPrecio,
    ...crearUsosCupon(ctx),
  };
}
