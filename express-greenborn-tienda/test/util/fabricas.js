/**
 * Datos de prueba insertados directamente (no dependen de servicios de otros
 * agentes). Todas reciben `knex` y devuelven la fila creada.
 */
let secuencia = 0;
const siguiente = () => { secuencia += 1; return secuencia; };
const sellos = () => { const ahora = new Date().toISOString(); return { creado_en: ahora, actualizado_en: ahora }; };

export async function insertar(knex, tabla, datos) {
  const [{ id }] = await knex(tabla).insert(datos).returning('id');
  return knex(tabla).where({ id }).first();
}

export function crearMarca(knex, datos = {}) {
  const n = siguiente();
  return insertar(knex, 'tienda_marcas', { nombre: `Marca ${n}`, slug: `marca-${n}`, ...sellos(), ...datos });
}

export function crearCategoria(knex, datos = {}) {
  const n = siguiente();
  return insertar(knex, 'tienda_categorias', { nombre: `Categoría ${n}`, slug: `categoria-${n}`, ...sellos(), ...datos });
}

export async function listaPredeterminada(knex) {
  return knex('tienda_listas_precios').where({ es_predeterminada: true }).first();
}

/**
 * Producto publicado con sus variantes. `variantes` es una lista de filas parciales;
 * cada una puede llevar `precio_cent` (lista predeterminada; `null` para dejarla sin precio).
 */
export async function crearProducto(knex, { variantes = [{}], categorias = [], ...datos } = {}) {
  const n = siguiente();
  const producto = await insertar(knex, 'tienda_productos', {
    nombre: `Producto ${n}`, slug: `producto-${n}`, estado: 'publicado', iva_bp: 2100,
    publicado_en: new Date().toISOString(), ...sellos(), ...datos,
  });
  for (const categoria_id of categorias) await knex('tienda_producto_categorias').insert({ producto_id: producto.id, categoria_id });
  const lista = await listaPredeterminada(knex);
  const creadas = [];
  for (const [i, { precio_cent = 100000, ...variante }] of variantes.entries()) {
    const fila = await insertar(knex, 'tienda_variantes', {
      producto_id: producto.id,
      sku: `SKU-${n}-${i}`,
      clave_combinacion: variantes.length === 1 ? '' : `v:${i}`,
      es_predeterminada: variantes.length === 1,
      stock_fisico: 10,
      ...sellos(),
      ...variante,
    });
    if (precio_cent !== null) {
      await knex('tienda_precios').insert({ lista_id: lista.id, variante_id: fila.id, precio_cent, ...sellos() });
    }
    creadas.push(fila);
  }
  return { ...producto, variantes: creadas };
}

export function crearMedioPago(knex, datos = {}) {
  const n = siguiente();
  return insertar(knex, 'tienda_medios_pago', {
    codigo: `medio-${n}`, proveedor: 'manual', nombre: `Medio ${n}`, requiere_pago_previo: true, ...sellos(), ...datos,
  });
}

/** Método de envío por zona con una zona que cubre los códigos postales dados. */
export async function crearEnvio(knex, { metodo = {}, zona = {}, rangos = [['1000', '9999']] } = {}) {
  const n = siguiente();
  const m = await insertar(knex, 'tienda_envio_metodos', { codigo: `envio-${n}`, nombre: `Envío ${n}`, tipo: 'zona', ...sellos(), ...metodo });
  if (m.tipo !== 'zona') return { metodo: m, zona: null };
  const z = await insertar(knex, 'tienda_envio_zonas', { metodo_id: m.id, nombre: `Zona ${n}`, costo_cent: 50000, ...sellos(), ...zona });
  for (const [cp_desde, cp_hasta] of rangos) await knex('tienda_envio_zona_cp').insert({ zona_id: z.id, cp_desde, cp_hasta });
  return { metodo: m, zona: z };
}

export function crearCupon(knex, datos = {}) {
  return insertar(knex, 'tienda_cupones', { codigo: `CUPON${siguiente()}`, tipo: 'porcentaje', valor: 1000, ...sellos(), ...datos });
}

export async function crearPromocion(knex, { alcances = [{ tipo: 'todo' }], ...datos } = {}) {
  const promocion = await insertar(knex, 'tienda_promociones', { nombre: `Promo ${siguiente()}`, tipo: 'porcentaje', valor: 1000, ...sellos(), ...datos });
  for (const a of alcances) await knex('tienda_promocion_alcances').insert({ promocion_id: promocion.id, ...a });
  return promocion;
}

export function crearCliente(knex, usuario_id, datos = {}) {
  return insertar(knex, 'tienda_clientes', { usuario_id, email_verificado_en: new Date().toISOString(), ...sellos(), ...datos });
}

/** Pedido mínimo (para probar pagos, avisos y tablero sin pasar por el checkout). */
export function crearPedido(knex, datos = {}) {
  const n = siguiente();
  return insertar(knex, 'tienda_pedidos', {
    codigo: `T${String(n).padStart(8, '0')}`, token_acceso_hash: 'x'.repeat(64), email: 'comprador@example.com', nombre: 'Comprador',
    estado: 'pendiente_pago', stock_estado: 'reservado', medio_pago_nombre: 'Prueba', moneda: 'ARS',
    subtotal_cent: 100000, total_cent: 100000, ...sellos(), ...datos,
  });
}
