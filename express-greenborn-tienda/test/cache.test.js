import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { crearEntorno } from './util/app.js';
import * as f from './util/fabricas.js';

const API = '/api/tienda';

async function conEntorno(fn, opciones) {
  const e = await crearEntorno(opciones);
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const http = (metodo, url, cuerpo) => {
      const r = request(e.app)[metodo](`${API}${url}`).set(admin.cabeceras);
      return cuerpo === undefined ? r : r.send(cuerpo);
    };
    const publico = (url) => request(e.app).get(`${API}${url}`);
    await fn({ e, http, publico });
  } finally {
    await e.cerrar();
  }
}

/** Catálogo base: una marca, una categoría y un producto con una variante de stock 5. */
async function catalogoBase(e) {
  const marca = await f.crearMarca(e.knex, { nombre: 'Andes', slug: 'andes' });
  const categoria = await f.crearCategoria(e.knex, { nombre: 'Ropa', slug: 'ropa' });
  const producto = await f.crearProducto(e.knex, {
    nombre: 'Campera', slug: 'campera', marca_id: marca.id, categorias: [categoria.id],
    variantes: [{ precio_cent: 100000, stock_fisico: 5 }],
  });
  const lista = await f.listaPredeterminada(e.knex);
  return { marca, categoria, producto, variante: producto.variantes[0], lista };
}

test('las consultas públicas se responden desde la caché, sin leer tablas de la tienda', () => conEntorno(async ({ e, publico }) => {
  await catalogoBase(e);
  const primera = await publico('/productos');
  assert.equal(primera.status, 200);
  assert.equal(primera.body.data.total, 1);

  const consultas = [];
  e.knex.on('query', (datos) => consultas.push(datos.sql));
  const rutas = [
    '/productos', '/productos?q=campera', '/productos?orden=precio_asc', '/productos?categoria=ropa',
    '/productos?marca=andes&disponible=true', '/productos/sugerencias?q=camp', '/productos/campera',
    '/categorias', '/marcas', '/atributos', '/productos?q=campera&orden=precio_desc',
  ];
  for (const ruta of rutas) {
    const r = await publico(ruta);
    assert.equal(r.status, 200, `${ruta}: ${JSON.stringify(r.body)}`);
  }
  assert.deepEqual(consultas.filter((sql) => /tienda_/.test(sql)), [], 'una consulta pública leyó la base');

  // Un cambio hecho directo en la base (sin pasar por la tienda) no llega a la caché:
  // por eso todas las escrituras de la tienda avisan.
  await e.knex('tienda_productos').where({ slug: 'campera' }).update({ nombre: 'Cambio directo' });
  assert.equal((await publico('/productos/campera')).body.data.nombre, 'Campera');
}));

test('cada tipo de escritura se refleja en la respuesta pública de inmediato', () => conEntorno(async ({ e, http, publico }) => {
  const { producto, variante, lista, marca } = await catalogoBase(e);
  await publico('/productos'); // primera carga

  // Producto: nombre y estado.
  const editado = await http('put', `/admin/productos/${producto.id}`, { nombre: 'Campera nueva' });
  assert.equal(editado.status, 200, JSON.stringify(editado.body));
  assert.equal((await publico('/productos/campera')).body.data.nombre, 'Campera nueva');
  await http('put', `/admin/productos/${producto.id}`, { estado: 'archivado' });
  assert.equal((await publico('/productos/campera')).status, 404);
  await http('put', `/admin/productos/${producto.id}`, { estado: 'publicado' });
  assert.equal((await publico('/productos/campera')).status, 200);

  // Stock: el ajuste cambia la disponibilidad pública (nunca el número exacto).
  await http('post', '/admin/stock/ajustes', { variante_id: variante.id, nuevo_fisico: 0, motivo: 'prueba' });
  assert.equal((await publico('/productos/campera')).body.data.disponibilidad, 'sin_stock');
  await http('post', '/admin/stock/ajustes', { variante_id: variante.id, nuevo_fisico: 2, motivo: 'prueba' });
  assert.equal((await publico('/productos/campera')).body.data.disponibilidad, 'ultimas_unidades');

  // Precio: el precio nuevo aparece en la ficha.
  const precio = await http('put', `/admin/precios/${variante.id}`, { lista_id: lista.id, precio_cent: 123400 });
  assert.equal(precio.status, 200, JSON.stringify(precio.body));
  assert.equal((await publico('/productos/campera')).body.data.precio.precio_cent, 123400);

  // Marca: el nombre nuevo aparece en el listado de marcas y en el producto.
  await http('put', `/admin/marcas/${marca.id}`, { nombre: 'Andes Norte' });
  assert.ok((await publico('/marcas')).body.data.some((m) => m.nombre === 'Andes Norte'));
  assert.equal((await publico('/productos?q=campera')).body.data.items[0].marca.nombre, 'Andes Norte');

  // Categoría nueva: aparece en el árbol público.
  const nueva = await http('post', '/admin/categorias', { nombre: 'Ofertas' });
  assert.equal(nueva.status, 201, JSON.stringify(nueva.body));
  assert.ok((await publico('/categorias')).body.data.some((c) => c.slug === 'ofertas'));
}));

test('una reserva de stock se refleja solo después del commit', () => conEntorno(async ({ e, publico }) => {
  const { producto, variante } = await catalogoBase(e);
  const pedido = await f.crearPedido(e.knex);
  assert.equal((await publico(`/productos/${producto.slug}`)).body.data.disponibilidad, 'disponible');

  await e.knex.transaction(async (trx) => {
    await e.ctx.servicios.stock.reservar({ pedido_id: pedido.id, items: [{ variante_id: variante.id, cantidad: 3 }] }, { trx });
    // Dentro de la transacción no está confirmado: la respuesta pública sigue igual.
    assert.equal((await publico(`/productos/${producto.slug}`)).body.data.disponibilidad, 'disponible');
  });

  // Después del commit, la caché se recarga desde la base.
  let disponibilidad = null;
  for (let intento = 0; intento < 50 && disponibilidad !== 'ultimas_unidades'; intento += 1) {
    await new Promise((resolver) => setImmediate(resolver));
    disponibilidad = (await publico(`/productos/${producto.slug}`)).body.data.disponibilidad;
  }
  assert.equal(disponibilidad, 'ultimas_unidades');
}));

test('una promoción cambia el precio público cuando empieza su vigencia, sin escrituras', async () => {
  let ahora = new Date('2027-01-01T00:00:00.000Z');
  await conEntorno(async ({ e, publico }) => {
    const { producto } = await catalogoBase(e);
    await f.crearPromocion(e.knex, { nombre: 'Verano', desde: '2027-01-02T00:00:00.000Z', tipo: 'porcentaje', valor: 1000 });
    const antes = (await publico(`/productos/${producto.slug}`)).body.data.precio;
    assert.equal(antes.promocion_nombre, null);

    ahora = new Date('2027-01-03T00:00:00.000Z');
    const despues = (await publico(`/productos/${producto.slug}`)).body.data.precio;
    assert.equal(despues.promocion_nombre, 'Verano');
    assert.equal(despues.precio_cent, 90000);
  }, { reloj: () => ahora });
});

test('si la recarga falla, se registra el error, se reintenta y la respuesta queda al día', async () => {
  const errores = [];
  const logger = { log() {}, info() {}, warn() {}, debug() {}, error: (...args) => errores.push(args) };
  await conEntorno(async ({ e, publico }) => {
    const { variante } = await catalogoBase(e);
    await publico('/productos');

    const original = e.ctx.servicios.precios.precioParaMostrar;
    let fallar = true;
    e.ctx.servicios.precios.precioParaMostrar = async (datos, opciones) => {
      if (fallar) {
        fallar = false;
        throw new Error('fallo simulado de la base');
      }
      return original(datos, opciones);
    };

    await e.knex('tienda_variantes').where({ id: variante.id }).update({ stock_fisico: 1 });
    await e.ctx.eventos.emitir('catalogo.cambiado', {});
    assert.equal(errores.length, 1);
    assert.match(String(errores[0][0]), /recargar la caché/);
    assert.equal((await publico('/productos/campera')).body.data.disponibilidad, 'ultimas_unidades');
  }, { logger });
});

/** Espera a que la ficha muestre la disponibilidad esperada (el aviso sale tras el commit). */
async function esperarDisponibilidad(publico, slug, esperada) {
  let actual = null;
  for (let intento = 0; intento < 50 && actual !== esperada; intento += 1) {
    await new Promise((resolver) => setImmediate(resolver));
    actual = (await publico(`/productos/${slug}`)).body.data.disponibilidad;
  }
  assert.equal(actual, esperada);
}

test('cancelar una venta reponiendo stock actualiza la disponibilidad pública', () => conEntorno(async ({ e, publico }) => {
  const { producto, variante } = await catalogoBase(e);
  const pedido = await f.crearPedido(e.knex);
  await e.ctx.servicios.stock.reservar({ pedido_id: pedido.id, items: [{ variante_id: variante.id, cantidad: 5 }] });
  await e.ctx.servicios.pedidos.transicionar({ pedido_id: pedido.id, hacia: 'confirmado', actor: 'sistema' });
  await esperarDisponibilidad(publico, producto.slug, 'sin_stock');
  await e.ctx.servicios.pedidos.transicionar({ pedido_id: pedido.id, hacia: 'cancelado', actor: 'admin', reponer_stock: true });
  await esperarDisponibilidad(publico, producto.slug, 'disponible');
}));

test('las escrituras hechas con los servicios (con o sin transacción) actualizan la caché', () => conEntorno(async ({ e, publico }) => {
  const { producto, variante } = await catalogoBase(e);
  await publico('/productos');

  await e.ctx.servicios.stock.ajustar({ variante_id: variante.id, nuevo_fisico: 0 });
  await esperarDisponibilidad(publico, producto.slug, 'sin_stock');

  await e.knex.transaction(async (trx) => {
    await trx.transaction((punto) => e.ctx.servicios.precios.fijarPrecio({ variante_id: variante.id, precio_cent: 4321, origen: 'manual' }, { trx: punto }));
  });
  let precio = null;
  for (let intento = 0; intento < 50 && precio !== 4321; intento += 1) {
    await new Promise((resolver) => setImmediate(resolver));
    precio = (await publico(`/productos/${producto.slug}`)).body.data.precio.precio_cent;
  }
  assert.equal(precio, 4321);
}));

test('dar de alta una lista predeterminada cambia los precios públicos', () => conEntorno(async ({ e, http, publico }) => {
  const { producto } = await catalogoBase(e);
  assert.equal((await publico(`/productos/${producto.slug}`)).body.data.precio.precio_cent, 100000);
  const nueva = await http('post', '/admin/listas-precios', { codigo: 'nueva', nombre: 'Nueva', es_predeterminada: true });
  assert.equal(nueva.status, 201, JSON.stringify(nueva.body));
  assert.equal((await publico(`/productos/${producto.slug}`)).body.data.precio, null);
}));

test('si falla la auditoría, la caché igual refleja lo ya confirmado', () => conEntorno(async ({ e, http, publico }) => {
  const { producto } = await catalogoBase(e);
  await publico('/productos');
  e.ctx.servicios.auditoria.desdeReq = async () => { throw new Error('auditoría caída (simulada)'); };
  const r = await http('put', `/admin/productos/${producto.id}`, { nombre: 'Campera auditada' });
  assert.equal(r.status, 500);
  assert.equal((await publico(`/productos/${producto.slug}`)).body.data.nombre, 'Campera auditada');
}));

test('una carga fallida no queda compartida: la próxima consulta vuelve a leer la base', () => conEntorno(async ({ e, publico }) => {
  const { producto } = await catalogoBase(e);
  const original = e.ctx.servicios.precios.precioParaMostrar;
  e.ctx.servicios.precios.precioParaMostrar = async () => { throw new Error('base caída (simulada)'); };
  await e.ctx.eventos.emitir('catalogo.cambiado', {}); // recarga y reintento fallan
  assert.equal((await publico(`/productos/${producto.slug}`)).status, 500);
  e.ctx.servicios.precios.precioParaMostrar = original;
  assert.equal((await publico(`/productos/${producto.slug}`)).status, 200);
}));

test('una promoción deja de aplicarse pasado el instante final, que está incluido', async () => {
  let ahora = new Date('2027-01-01T00:00:00.000Z');
  await conEntorno(async ({ e, publico }) => {
    const { producto } = await catalogoBase(e);
    await f.crearPromocion(e.knex, { nombre: 'Verano', hasta: '2027-01-02T00:00:00.000Z', tipo: 'porcentaje', valor: 1000 });
    const precio = async () => (await publico(`/productos/${producto.slug}`)).body.data.precio.precio_cent;
    ahora = new Date('2027-01-02T00:00:00.000Z');
    assert.equal(await precio(), 90000); // carga justo en el último instante
    ahora = new Date('2027-01-02T00:00:00.001Z');
    assert.equal(await precio(), 100000);
  }, { reloj: () => ahora });
});

/** El snapshot actualizado de a partes debe ser igual al que sale de leer todo de nuevo. */
async function exigirCoherencia(e) {
  const { cache } = e.ctx.servicios.catalogo.publico;
  const datos = (s) => ({
    variantes: [...s.variantesPorProducto].sort(([a], [b]) => a - b),
    productos: s.productos,
    precios: [...s.precios].map(([lista, mapa]) => [lista, [...mapa]]),
    valores: s.valoresPublicos,
  });
  const incremental = datos(await cache.leer());
  await cache.recargar();
  assert.deepEqual(incremental, datos(await cache.leer()));
}

/** Catálogo con dos productos y tres variantes, ya cargado en la caché. */
async function dosProductos(e, publico) {
  const base = await catalogoBase(e);
  const otro = await f.crearProducto(e.knex, { slug: 'gorro', variantes: [{ stock_fisico: 8 }, { stock_fisico: 4 }] });
  await publico('/productos');
  return { ...base, otro, ids: [base.variante.id, ...otro.variantes.map((v) => v.id)] };
}

/** Cuenta las lecturas completas del catálogo. */
function contarCargas(e) {
  const cargas = { total: 0 };
  e.knex.on('query', ({ sql }) => { if (/from `tienda_productos` as `p` left join/.test(sql)) cargas.total += 1; });
  return cargas;
}

test('cada movimiento de stock deja la caché igual a una recarga completa, sin releer el catálogo', () => conEntorno(async ({ e, http, publico }) => {
  const { ids, variante } = await dosProductos(e, publico);
  const { stock, pedidos } = e.ctx.servicios;
  const cargas = contarCargas(e);
  const venta = await f.crearPedido(e.knex);
  const anulado = await f.crearPedido(e.knex);
  const items = ids.map((variante_id) => ({ variante_id, cantidad: 2 }));
  const movimientos = [
    () => stock.ajustar({ variante_id: ids[1], cantidad: -3 }),
    () => http('post', '/admin/stock/ajustes', { variante_id: ids[2], nuevo_fisico: 20, motivo: 'prueba' }),
    () => stock.reservar({ pedido_id: venta.id, items }),
    () => stock.reservar({ pedido_id: anulado.id, items: [{ variante_id: variante.id, cantidad: 1 }] }),
    () => stock.liberar({ pedido_id: anulado.id }),
    () => pedidos.transicionar({ pedido_id: venta.id, hacia: 'confirmado', actor: 'sistema' }),
    () => pedidos.transicionar({ pedido_id: venta.id, hacia: 'cancelado', actor: 'admin', reponer_stock: true }),
  ];
  for (const mover of movimientos) {
    const antes = cargas.total;
    await mover();
    for (let i = 0; i < 20; i += 1) await new Promise((resolver) => setImmediate(resolver));
    assert.equal(cargas.total, antes, 'un movimiento de stock releyó el catálogo');
    await exigirCoherencia(e);
  }
}));

test('los avisos de stock simultáneos se agrupan y ninguno se pierde', () => conEntorno(async ({ e, publico }) => {
  const { ids } = await dosProductos(e, publico);
  let lecturas = 0;
  e.knex.on('query', ({ sql }) => { if (/^select `id`, `stock_fisico`, `stock_reservado`/.test(sql)) lecturas += 1; });
  await Promise.all(Array.from({ length: 12 }, (_, i) => e.ctx.servicios.stock.ajustar({ variante_id: ids[i % 3], cantidad: 1 })));
  assert.ok(lecturas >= 1 && lecturas < 12, `lecturas: ${lecturas}`);
  await exigirCoherencia(e);
}));

test('un cambio de stock durante una recarga completa queda incluido', () => conEntorno(async ({ e, publico }) => {
  const { variante, producto } = await dosProductos(e, publico);
  const original = e.ctx.servicios.precios.precioParaMostrar;
  let seguir;
  let llegar;
  const pausa = new Promise((resolver) => { seguir = resolver; });
  const enPrecios = new Promise((resolver) => { llegar = resolver; });
  e.ctx.servicios.precios.precioParaMostrar = async (datos, opciones) => {
    llegar();
    await pausa;
    return original(datos, opciones);
  };
  const recarga = e.ctx.eventos.emitir('precios.cambiados', {});
  await enPrecios; // las variantes ya se leyeron, con el stock anterior
  const cargas = contarCargas(e);
  const ajuste = e.ctx.servicios.stock.ajustar({ variante_id: variante.id, nuevo_fisico: 0 });
  await new Promise((resolver) => setTimeout(resolver, 20));
  seguir();
  await Promise.all([recarga, ajuste]);
  e.ctx.servicios.precios.precioParaMostrar = original;
  assert.equal(cargas.total, 0, 'el aviso de stock inició otra recarga');
  assert.equal((await publico(`/productos/${producto.slug}`)).body.data.disponibilidad, 'sin_stock');
  await exigirCoherencia(e);
}));

test('si falla la lectura del stock, se registra y se recarga el catálogo completo', async () => {
  const errores = [];
  const logger = { log() {}, info() {}, warn() {}, debug() {}, error: (...args) => errores.push(args) };
  await conEntorno(async ({ e, publico }) => {
    const { producto, variante } = await dosProductos(e, publico);
    await e.knex('tienda_variantes').where({ id: variante.id }).update({ stock_fisico: 0 });
    const original = e.ctx.knex;
    let fallar = true;
    e.ctx.knex = new Proxy(original, {
      apply(destino, yo, args) {
        if (fallar && args[0] === 'tienda_variantes') {
          fallar = false;
          throw new Error('fallo simulado de la base');
        }
        return Reflect.apply(destino, yo, args);
      },
    });
    await e.ctx.eventos.emitir('catalogo.cambiado', { variante_ids: [variante.id] });
    e.ctx.knex = original;
    assert.equal(errores.length, 1);
    assert.match(String(errores[0][0]), /actualizar el stock en la caché/);
    assert.equal((await publico(`/productos/${producto.slug}`)).body.data.disponibilidad, 'sin_stock');
  }, { logger });
});
