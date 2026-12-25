// Dueño: agente 4A. Firmas y contrato en CONTRATO.md.
import { conflicto, noEncontrado } from '../errores.js';
import { normalizarCodigoCupon } from '../dominio/precios.js';
import { exigirCantidad, hayStock, motivoCantidad, ocultaPrecios, sinStock, soloTotales } from '../compra/comun.js';
import { ahoraIso, enTransaccion, generarToken, hashToken, sellar } from '../util/comun.js';

const VIGENCIA_MS = 30 * 24 * 60 * 60 * 1000;
const CANTIDAD_MAXIMA = 100000;

export function crearServicioCarrito(ctx) {
  const db = (trx) => trx ?? ctx.knex;
  const venceEn = () => new Date(ctx.reloj().getTime() + VIGENCIA_MS).toISOString();

  /** Carrito activo del usuario o, sin sesión, el del token de invitado. `null` si no hay. */
  async function buscar({ usuario_id, token }, { trx } = {}) {
    const consulta = db(trx)('tienda_carritos').where({ estado: 'activo' }).andWhere('vence_en', '>', ahoraIso(ctx));
    if (usuario_id) consulta.where({ usuario_id });
    else if (token) consulta.where({ token_hash: hashToken(token) }).whereNull('usuario_id');
    else return null;
    return (await consulta.first()) ?? null;
  }

  async function insertar(trx, { usuario_id = null, token_hash = null }) {
    // Un carrito vencido del usuario ocuparía el índice único de "activo".
    if (usuario_id) {
      await trx('tienda_carritos').where({ usuario_id, estado: 'activo' }).update(sellar(ctx, { estado: 'abandonado' }));
    }
    const [{ id }] = await trx('tienda_carritos')
      .insert(sellar(ctx, { usuario_id, token_hash, estado: 'activo', vence_en: venceEn() }, { nuevo: true }))
      .returning('id');
    return trx('tienda_carritos').where({ id }).first();
  }

  /** El carrito sobre el que se escribe: el del usuario se crea solo; el de invitado, con `crear`. */
  async function paraEscribir(trx, identidad) {
    const actual = await buscar(identidad, { trx });
    if (actual) return actual;
    if (identidad.usuario_id) return insertar(trx, { usuario_id: identidad.usuario_id });
    throw noEncontrado('El carrito no existe o venció');
  }

  const tocar = (trx, carrito, cambios = {}) => trx('tienda_carritos').where({ id: carrito.id })
    .update(sellar(ctx, { ...cambios, version: carrito.version + 1, vence_en: venceEn() }));

  const itemsDe = (trx, carrito_id) => db(trx)('tienda_carrito_items').where({ carrito_id }).orderBy('id');

  async function variante(trx, variante_id) {
    const [v] = await ctx.servicios.catalogo.obtenerVariantes({ ids: [variante_id] }, { trx });
    return v;
  }

  const emailDe = async (usuario_id, trx) => (usuario_id ? ctx.servicios.clientes.emailDeUsuario({ usuario_id }, { trx }) : null);

  /** Guarda un ítem validando venta, cantidades y stock; recuerda el precio visto. */
  async function guardarItem(trx, carrito, { variante_id, cantidad, item }) {
    const v = await variante(trx, variante_id);
    if (!v || !v.vendible) throw conflicto('NO_VENDIBLE', 'El producto no está a la venta', { errores: [{ variante_id }] });
    exigirCantidad(v, cantidad);
    if (!hayStock(v, cantidad)) throw sinStock([{ variante_id, pedido: cantidad }]);
    const { lineas } = await ctx.servicios.precios.cotizar(
      { items: [{ variante_id, cantidad }], usuario_id: carrito.usuario_id, estricto: false }, { trx },
    );
    if (lineas.length === 0) throw conflicto('SIN_PRECIO', 'El producto no tiene precio', { errores: [{ variante_id }] });
    const datos = { cantidad, precio_visto_cent: lineas[0].precio_unitario_cent };
    if (item) await trx('tienda_carrito_items').where({ id: item.id }).update(sellar(ctx, datos));
    else await trx('tienda_carrito_items').insert(sellar(ctx, { carrito_id: carrito.id, variante_id, ...datos }, { nuevo: true }));
  }

  async function presentar(carrito, { usuario_id, medio_pago_codigo }) {
    const items = carrito ? await itemsDe(undefined, carrito.id) : [];
    const cotizacion = await ctx.servicios.precios.cotizar({
      items: items.map(({ variante_id, cantidad, precio_visto_cent }) => ({ variante_id, cantidad, precio_visto_cent })),
      usuario_id,
      email: await emailDe(usuario_id),
      cupon_codigo: carrito ? carrito.cupon_codigo : null,
      medio_pago_codigo,
      estricto: false,
    });
    const variantes = new Map((await ctx.servicios.catalogo.obtenerVariantes({ ids: items.map((i) => i.variante_id) }))
      .map((v) => [v.variante_id, v]));
    const lineas = new Map(cotizacion.lineas.map((l) => [l.variante_id, l]));
    const oculto = ocultaPrecios(ctx.config, usuario_id);
    const importes = ['precio_lista_cent', 'precio_unitario_cent', 'descuento_cent', 'ajuste_cent', 'total_cent'];
    const avisos = cotizacion.avisos.filter((a) => !oculto || a.codigo !== 'PRECIO_CAMBIO');

    const salida = items.map((item) => {
      const v = variantes.get(item.variante_id);
      const linea = lineas.get(item.variante_id);
      const disponible = Boolean(v) && v.vendible && hayStock(v, item.cantidad);
      if (v && v.vendible && !disponible) avisos.push({ codigo: 'SIN_STOCK', mensaje: 'No hay stock para esa cantidad', variante_id: item.variante_id });
      const motivo = v ? motivoCantidad(v, item.cantidad) : null;
      if (motivo) avisos.push({ codigo: 'CANTIDAD_INVALIDA', mensaje: motivo, variante_id: item.variante_id });
      return {
        id: item.id,
        variante_id: item.variante_id,
        producto_id: v ? v.producto_id : null,
        slug: v ? v.slug : null,
        sku: v ? v.sku : null,
        nombre: v ? v.nombre : null,
        variante_texto: v ? v.variante_texto : null,
        imagen_id: v ? v.imagen_id : null,
        cantidad: item.cantidad,
        cantidad_minima: v ? v.cantidad_minima : null,
        cantidad_maxima: v ? v.cantidad_maxima : null,
        multiplo: v ? v.multiplo : null,
        disponible,
        promocion_nombre: linea ? linea.promocion_nombre : null,
        ...Object.fromEntries(importes.map((c) => [c, linea && !oculto ? linea[c] : null])),
      };
    });
    return {
      items: salida,
      unidades: salida.reduce((total, i) => total + i.cantidad, 0),
      cupon: cotizacion.cupon ? { codigo: cotizacion.cupon.codigo, tipo: cotizacion.cupon.tipo } : null,
      cupon_codigo: carrito ? carrito.cupon_codigo : null,
      totales: oculto ? null : soloTotales(cotizacion),
      avisos,
    };
  }

  const ver = async (identidad, { medio_pago_codigo } = {}) => presentar(await buscar(identidad), { usuario_id: identidad.usuario_id, medio_pago_codigo });

  return {
    buscar,

    /** Con sesión devuelve el carrito del usuario; sin sesión crea uno y entrega el token una sola vez. */
    async crear({ usuario_id = null } = {}) {
      if (usuario_id) {
        await ctx.knex.transaction((trx) => paraEscribir(trx, { usuario_id }));
        return { carrito: await ver({ usuario_id }) };
      }
      const token = generarToken();
      await ctx.knex.transaction((trx) => insertar(trx, { token_hash: hashToken(token) }));
      return { token, carrito: await ver({ usuario_id: null, token }) };
    },

    async obtener({ usuario_id = null, token = null, medio_pago_codigo } = {}) {
      const carrito = await buscar({ usuario_id, token });
      if (!carrito && !usuario_id) throw noEncontrado('El carrito no existe o venció');
      return presentar(carrito, { usuario_id, medio_pago_codigo });
    },

    async agregarItem({ usuario_id = null, token = null, variante_id, cantidad }) {
      await ctx.knex.transaction(async (trx) => {
        const carrito = await paraEscribir(trx, { usuario_id, token });
        const items = await itemsDe(trx, carrito.id);
        const item = items.find((i) => i.variante_id === variante_id);
        if (!item && items.length >= ctx.config.venta.maximoItemsCarrito) {
          throw conflicto('CARRITO_LLENO', `El carrito admite hasta ${ctx.config.venta.maximoItemsCarrito} productos distintos`);
        }
        const total = item ? item.cantidad + cantidad : cantidad;
        await guardarItem(trx, carrito, { variante_id, cantidad: total, item });
        await tocar(trx, carrito);
      });
      return ver({ usuario_id, token });
    },

    async cambiarItem({ usuario_id = null, token = null, id, cantidad }) {
      await ctx.knex.transaction(async (trx) => {
        const carrito = await paraEscribir(trx, { usuario_id, token });
        const item = await trx('tienda_carrito_items').where({ id, carrito_id: carrito.id }).first();
        if (!item) throw noEncontrado('El ítem no existe');
        await guardarItem(trx, carrito, { variante_id: item.variante_id, cantidad, item });
        await tocar(trx, carrito);
      });
      return ver({ usuario_id, token });
    },

    async quitarItem({ usuario_id = null, token = null, id }) {
      await ctx.knex.transaction(async (trx) => {
        const carrito = await paraEscribir(trx, { usuario_id, token });
        if ((await trx('tienda_carrito_items').where({ id, carrito_id: carrito.id }).del()) === 0) throw noEncontrado('El ítem no existe');
        await tocar(trx, carrito);
      });
      return ver({ usuario_id, token });
    },

    async ponerCupon({ usuario_id = null, token = null, codigo }) {
      await ctx.knex.transaction(async (trx) => {
        const carrito = await paraEscribir(trx, { usuario_id, token });
        const items = await itemsDe(trx, carrito.id);
        const cotizacion = await ctx.servicios.precios.cotizar({
          items: items.map(({ variante_id, cantidad }) => ({ variante_id, cantidad })),
          usuario_id,
          email: await emailDe(usuario_id, trx),
          cupon_codigo: codigo,
          estricto: false,
        }, { trx });
        const aviso = cotizacion.avisos.find((a) => a.codigo === 'CUPON_INVALIDO');
        if (aviso) throw conflicto('CUPON_INVALIDO', aviso.mensaje);
        await tocar(trx, carrito, { cupon_codigo: normalizarCodigoCupon(codigo) });
      });
      return ver({ usuario_id, token });
    },

    async quitarCupon({ usuario_id = null, token = null }) {
      await ctx.knex.transaction(async (trx) => {
        await tocar(trx, await paraEscribir(trx, { usuario_id, token }), { cupon_codigo: null });
      });
      return ver({ usuario_id, token });
    },

    /**
     * Pasa el carrito de invitado al del usuario sumando cantidades. Se recortan
     * al máximo del producto y lo que ya no se vende se descarta. Idempotente.
     */
    async fusionar({ usuario_id, token = null }) {
      await ctx.knex.transaction(async (trx) => {
        const invitado = await buscar({ usuario_id: null, token }, { trx });
        if (!invitado) return;
        const propio = await paraEscribir(trx, { usuario_id });
        const actuales = await itemsDe(trx, propio.id);
        let cantidadItems = actuales.length;
        for (const origen of await itemsDe(trx, invitado.id)) {
          const item = actuales.find((i) => i.variante_id === origen.variante_id);
          const v = await variante(trx, origen.variante_id);
          if (!v || !v.vendible || (!item && cantidadItems >= ctx.config.venta.maximoItemsCarrito)) continue;
          let cantidad = Math.min(origen.cantidad + (item ? item.cantidad : 0), CANTIDAD_MAXIMA);
          if (v.cantidad_maxima !== null) cantidad = Math.min(cantidad, v.cantidad_maxima);
          const datos = sellar(ctx, { cantidad, precio_visto_cent: origen.precio_visto_cent });
          if (item) await trx('tienda_carrito_items').where({ id: item.id }).update(datos);
          else {
            await trx('tienda_carrito_items').insert(sellar(ctx, { carrito_id: propio.id, variante_id: origen.variante_id, ...datos }, { nuevo: true }));
            cantidadItems += 1;
          }
        }
        const cupon_codigo = propio.cupon_codigo === null ? invitado.cupon_codigo : propio.cupon_codigo;
        await tocar(trx, propio, { cupon_codigo });
        await trx('tienda_carritos').where({ id: invitado.id }).update(sellar(ctx, { estado: 'abandonado' }));
      });
      return ver({ usuario_id });
    },

    /** Marca el carrito como usado por un pedido. */
    async convertir({ carrito_id }, { trx } = {}) {
      await enTransaccion(ctx, trx, async (t) => {
        await t('tienda_carritos').where({ id: carrito_id, estado: 'activo' }).update(sellar(ctx, { estado: 'convertido' }));
      });
    },
  };
}
