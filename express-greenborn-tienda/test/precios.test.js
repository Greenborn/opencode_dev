import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { calcularProductos } from '../src/dominio/precios.js';
import { mejorPromocion } from '../src/dominio/promociones.js';
import { conflicto } from '../src/errores.js';
import { crearEntorno } from './util/app.js';
import * as f from './util/fabricas.js';

/** Generador reproducible (mulberry32): los casos "aleatorios" se pueden repetir. */
function azar(semilla) {
  let a = semilla;
  const r = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { entero: (min, max) => min + Math.floor(r() * (max - min + 1)), uno: (lista) => lista[Math.floor(r() * lista.length)] };
}

const suma = (lista, campo) => lista.reduce((t, x) => t + x[campo], 0);

function verificarCotizacion(c) {
  for (const l of c.lineas) {
    assert.equal(l.total_cent, l.precio_lista_cent * l.cantidad - l.descuento_cent + l.ajuste_cent);
    assert.equal(l.total_cent, l.sin_impuestos_cent + l.iva_cent + l.otros_impuestos_cent);
    assert.ok(l.total_cent >= 0 && l.descuento_cent >= 0);
  }
  assert.equal(suma(c.lineas, 'total_cent') + c.envio_cent, c.total_cent);
  assert.equal(c.subtotal_cent - c.descuento_promos_cent - c.descuento_cupon_cent + c.ajuste_pago_cent + c.envio_cent, c.total_cent);
  assert.equal(suma(c.lineas, 'iva_cent'), c.iva_cent);
  assert.equal(suma(c.lineas, 'sin_impuestos_cent'), c.sin_impuestos_cent);
}

/** Dobles de los dominios ajenos: el catálogo lee la base; envíos y medios son fijos. */
function dobles(e, { listaDeCliente = null } = {}) {
  const variantes = async (db, ids) => {
    const consulta = db('tienda_variantes as v').join('tienda_productos as p', 'p.id', 'v.producto_id')
      .select('v.id as variante_id', 'p.id as producto_id', 'v.sku', 'p.nombre', 'p.estado', 'p.modo_venta', 'v.activa', 'p.iva_bp',
        'p.otros_impuestos_bp', 'p.marca_id', 'v.peso_g').orderBy('v.id');
    if (ids) consulta.whereIn('v.id', ids);
    const filas = await consulta;
    const categorias = await db('tienda_producto_categorias');
    return filas.map((v) => ({
      ...v,
      variante_texto: '',
      vendible: v.estado === 'publicado' && Boolean(v.activa) && v.modo_venta === 'online',
      categoria_ids: categorias.filter((c) => c.producto_id === v.producto_id).map((c) => c.categoria_id),
    }));
  };
  const s = e.ctx.servicios;
  s.catalogo.obtenerVariantes = async ({ ids }, { trx } = {}) => variantes(trx ?? e.knex, ids);
  s.catalogo.buscarVariantes = async (filtro, { trx } = {}) => {
    const todas = await variantes(trx ?? e.knex);
    return todas.filter((v) => (!filtro.producto_ids || filtro.producto_ids.includes(v.producto_id))
      && (filtro.marca_id === undefined || v.marca_id === filtro.marca_id));
  };
  s.clientes.listaPrecioDe = async () => listaDeCliente;
  const medios = {
    efectivo: { codigo: 'efectivo', nombre: 'Efectivo', ajuste_bp: -1000, texto_cuotas: null, maximo_cent: null },
    tarjeta: { codigo: 'tarjeta', nombre: 'Tarjeta', ajuste_bp: 750, texto_cuotas: '3 cuotas', maximo_cent: null },
    chico: { codigo: 'chico', nombre: 'Hasta $100', ajuste_bp: -500, texto_cuotas: null, maximo_cent: 10000 },
  };
  s.mediosPago.listarActivos = async () => [medios.efectivo, medios.tarjeta];
  s.mediosPago.obtenerActivo = async ({ codigo, total_cent }) => {
    const medio = medios[codigo];
    if (!medio || (medio.maximo_cent !== null && total_cent > medio.maximo_cent)) {
      throw conflicto('MEDIO_PAGO_INVALIDO', 'Medio no disponible');
    }
    return medio;
  };
  s.envios.resolver = async ({ metodo_codigo, subtotal_cent }) => {
    if (metodo_codigo === 'no') throw conflicto('ENVIO_NO_DISPONIBLE', 'Sin envío');
    const costo_cent = metodo_codigo === 'convenir' ? null : (subtotal_cent >= 5000000 ? 0 : 350000);
    return { metodo_codigo, costo_cent };
  };
}

async function entorno(opciones, extra) {
  const e = await crearEntorno(opciones);
  dobles(e, extra);
  return e;
}

test('dominio: la suma de líneas es igual al total en casos aleatorios', () => {
  const r = azar(1);
  for (let caso = 0; caso < 3000; caso += 1) {
    const lineas = Array.from({ length: r.entero(1, 8) }, () => {
      const precio_lista_cent = r.entero(1, r.uno([10, 1000, 10000000]));
      const cantidad = r.entero(1, 9);
      return { precio_lista_cent, cantidad, descuento_cent: r.entero(0, precio_lista_cent * cantidad), iva_bp: r.uno([0, 1050, 2100, 2700]), otros_impuestos_bp: r.uno([0, 350]) };
    });
    const tipo = r.uno(['porcentaje', 'monto', null]);
    const cupon = tipo && { tipo, valor: tipo === 'porcentaje' ? r.entero(1, 10000) : r.entero(1, 2000000), tope_cent: r.uno([null, 500]) };
    const p = calcularProductos({ lineas, cupon, ajuste_bp: r.uno([-10000, -1500, -333, 0, 799, 10000]) });
    for (const l of p.lineas) {
      assert.ok(l.total_cent >= 0, `caso ${caso}`);
      assert.equal(l.total_cent, l.precio_lista_cent * l.cantidad - l.descuento_cent + l.ajuste_cent);
      assert.equal(l.total_cent, l.sin_impuestos_cent + l.iva_cent + l.otros_impuestos_cent);
    }
    assert.equal(p.productos_cent, p.subtotal_cent - p.descuento_promos_cent - p.descuento_cupon_cent + p.ajuste_pago_cent, `caso ${caso}`);
  }
});

test('dominio: una sola promoción por línea, la de mayor descuento', () => {
  const variante = { producto_id: 1, categoria_ids: [5], marca_id: 2 };
  const promo = (id, datos) => ({ id, prioridad: 0, cantidad_minima: 1, alcances: [{ tipo: 'todo' }], ...datos });
  const promociones = [
    promo(1, { tipo: 'porcentaje', valor: 1000 }),
    promo(2, { tipo: 'monto', valor: 150, alcances: [{ tipo: 'categoria', referencia_id: 5 }] }),
    promo(3, { tipo: 'cantidad', valor: 3000, cantidad_minima: 3 }),
    promo(4, { tipo: 'porcentaje', valor: 9000, alcances: [{ tipo: 'marca', referencia_id: 99 }] }),
  ];
  const elegir = (cantidad) => mejorPromocion({ promociones, variante, precio_cent: 1000, cantidad });
  assert.deepEqual([elegir(1).promocion.id, elegir(1).descuento_cent], [2, 150]);
  assert.deepEqual([elegir(3).promocion.id, elegir(3).descuento_cent], [3, 900]);
});

test('cotizar: invariantes en carritos aleatorios, con y sin IVA incluido', async () => {
  for (const incluyenIva of [true, false]) {
    const e = await entorno({ config: { precios: { incluyenIva } } });
    try {
      const r = azar(incluyenIva ? 7 : 8);
      const marca = await f.crearMarca(e.knex);
      const ids = [];
      for (let i = 0; i < 8; i += 1) {
        const p = await f.crearProducto(e.knex, {
          iva_bp: r.uno([1050, 2100]), otros_impuestos_bp: r.uno([0, 500]), marca_id: i % 2 ? marca.id : null,
          variantes: [{ precio_cent: r.entero(1, 9999999), peso_g: r.uno([null, 250]) }],
        });
        ids.push(p.variantes[0].id);
      }
      await f.crearPromocion(e.knex, { tipo: 'porcentaje', valor: 1333, alcances: [{ tipo: 'marca', referencia_id: marca.id }] });
      await f.crearPromocion(e.knex, { tipo: 'cantidad', valor: 2000, cantidad_minima: 3 });
      await f.crearCupon(e.knex, { codigo: 'PCT', valor: 1234 });
      await f.crearCupon(e.knex, { codigo: 'MONTO', tipo: 'monto', valor: 777777 });
      await f.crearCupon(e.knex, { codigo: 'ENVIO', tipo: 'envio_gratis', valor: 0 });
      for (let caso = 0; caso < 60; caso += 1) {
        const c = await e.ctx.servicios.precios.cotizar({
          items: Array.from({ length: r.entero(1, 6) }, () => ({ variante_id: r.uno(ids), cantidad: r.entero(1, 5) })),
          cupon_codigo: r.uno([undefined, 'pct', 'MONTO', 'ENVIO']),
          medio_pago_codigo: r.uno([undefined, 'efectivo', 'tarjeta']),
          envio: r.uno([undefined, { metodo_codigo: 'zona', codigo_postal: '7000' }, { metodo_codigo: 'convenir' }]),
          estricto: true,
        });
        verificarCotizacion(c);
        if (c.cupon && c.cupon.tipo === 'envio_gratis') assert.equal(c.envio_cent, 0);
      }
    } finally {
      await e.cerrar();
    }
  }
});

test('cotizar: sin precio o no vendible no se vende', async () => {
  const e = await entorno();
  try {
    const ok = await f.crearProducto(e.knex, { variantes: [{ precio_cent: 1000 }] });
    const sin = await f.crearProducto(e.knex, { variantes: [{ precio_cent: null }] });
    const cero = await f.crearProducto(e.knex, { variantes: [{ precio_cent: 0 }] });
    const borrador = await f.crearProducto(e.knex, { estado: 'borrador' });
    const item = (p) => ({ variante_id: p.variantes[0].id, cantidad: 1 });
    const { precios } = e.ctx.servicios;
    for (const [p, codigo] of [[sin, 'SIN_PRECIO'], [cero, 'SIN_PRECIO'], [borrador, 'NO_VENDIBLE']]) {
      await assert.rejects(precios.cotizar({ items: [item(ok), item(p)], estricto: true }), { codigo, http: 409 });
    }
    const c = await precios.cotizar({ items: [item(ok), item(sin), item(borrador), { variante_id: 9999, cantidad: 1 }], estricto: false });
    assert.equal(c.total_cent, 1000);
    assert.deepEqual(c.avisos.map((a) => a.codigo), ['SIN_PRECIO', 'NO_VENDIBLE', 'NO_VENDIBLE']);
    assert.equal((await precios.precioParaMostrar({ variante_ids: [sin.variantes[0].id, cero.variantes[0].id] })).size, 0);
    await assert.rejects(precios.cotizar({ items: [{ variante_id: ok.variantes[0].id, cantidad: 0 }], estricto: false }), { codigo: 'VALIDACION' });
  } finally {
    await e.cerrar();
  }
});

test('cotizar: cupón, medio de pago, envío y avisos', async () => {
  const e = await entorno();
  try {
    const p = await f.crearProducto(e.knex, { variantes: [{ precio_cent: 100000 }] });
    const items = [{ variante_id: p.variantes[0].id, cantidad: 2, precio_visto_cent: 90000 }];
    await f.crearCupon(e.knex, { codigo: 'TOPE', valor: 5000, tope_cent: 30000, minimo_cent: 150000 });
    await f.crearCupon(e.knex, { codigo: 'ALTO', minimo_cent: 900000 });
    await f.crearCupon(e.knex, { codigo: 'VIEJO', hasta: '2000-01-01T00:00:00.000Z' });
    const { precios } = e.ctx.servicios;
    const base = { items, estricto: false };
    const c = await precios.cotizar({ ...base, cupon_codigo: ' tope ', medio_pago_codigo: 'efectivo', envio: { metodo_codigo: 'zona' } });
    verificarCotizacion(c);
    assert.deepEqual([c.descuento_cupon_cent, c.ajuste_pago_cent, c.envio_cent, c.total_cent], [30000, -17000, 350000, 503000]);
    assert.deepEqual(c.avisos.map((a) => a.codigo), ['PRECIO_CAMBIO']);

    for (const cupon_codigo of ['ALTO', 'VIEJO', 'NADA']) {
      const sin = await precios.cotizar({ ...base, cupon_codigo });
      assert.equal(sin.cupon, null);
      assert.ok(sin.avisos.some((a) => a.codigo === 'CUPON_INVALIDO'));
      await assert.rejects(precios.cotizar({ items, cupon_codigo, estricto: true }), { codigo: 'CUPON_INVALIDO' });
    }
    const excedido = await precios.cotizar({ ...base, medio_pago_codigo: 'chico', envio: { metodo_codigo: 'no' } });
    assert.deepEqual([excedido.medio_pago, excedido.envio, excedido.total_cent], [null, null, 200000]);
    assert.ok(['MEDIO_PAGO_INVALIDO', 'ENVIO_NO_DISPONIBLE'].every((x) => excedido.avisos.some((a) => a.codigo === x)));
    await assert.rejects(precios.cotizar({ items, medio_pago_codigo: 'chico', estricto: true }), { codigo: 'MEDIO_PAGO_INVALIDO' });
  } finally {
    await e.cerrar();
  }
});

test('lista del cliente y precio para mostrar', async () => {
  const listaRef = {};
  const e = await crearEntorno();
  try {
    const p = await f.crearProducto(e.knex, { variantes: [{ precio_cent: 12100 }] });
    const [{ id }] = await e.knex('tienda_listas_precios')
      .insert({ codigo: 'mayorista', nombre: 'Mayorista', creado_en: 'x', actualizado_en: 'x' }).returning('id');
    listaRef.id = id;
    dobles(e, { listaDeCliente: id });
    const { precios } = e.ctx.servicios;
    const variante_id = p.variantes[0].id;
    await precios.fijarPrecio({ variante_id, lista_id: id, precio_cent: 10000, origen: 'manual' });
    await f.crearPromocion(e.knex, { valor: 1000, nombre: 'Diez' });

    const publico = (await precios.precioParaMostrar({ variante_ids: [variante_id] })).get(variante_id);
    assert.deepEqual([publico.precio_cent, publico.precio_tachado_cent, publico.promocion_nombre, publico.sin_impuestos_cent], [10890, 12100, 'Diez', 9000]);
    assert.deepEqual(publico.por_medio.map((m) => m.precio_cent), [9801, 11707]);
    const mayorista = (await precios.precioParaMostrar({ variante_ids: [variante_id], usuario_id: 1 })).get(variante_id);
    assert.equal(mayorista.precio_cent, 9000);

    await precios.fijarPrecio({ variante_id, precio_cent: 13000, precio_tachado_cent: 15000, origen: 'manual' });
    assert.equal((await e.knex('tienda_precios_historial').where({ variante_id })).length, 2);
    await assert.rejects(precios.fijarPrecio({ variante_id, precio_cent: 0, origen: 'manual' }), { codigo: 'VALIDACION' });
    assert.ok(e.eventos.some((x) => x.evento === 'precios.cambiados'));
  } finally {
    await e.cerrar();
  }
});

test('cupones: reserva idempotente, último uso y límite por cliente', async () => {
  const e = await entorno();
  try {
    const { precios } = e.ctx.servicios;
    const cupon = await f.crearCupon(e.knex, { usos_maximos: 1 });
    const usos = async () => (await e.knex('tienda_cupones').where({ id: cupon.id }).first()).usos;
    const resultados = await Promise.allSettled(Array.from({ length: 10 }, (_, i) =>
      precios.reservarCupon({ cupon_id: cupon.id, pedido_id: i + 1, email: `a${i}@x.com` })));
    assert.equal(resultados.filter((x) => x.status === 'fulfilled').length, 1);
    assert.equal(resultados.find((x) => x.status === 'rejected').reason.codigo, 'CUPON_AGOTADO');
    const [{ pedido_id }] = await e.knex('tienda_cupon_usos');
    await precios.reservarCupon({ cupon_id: cupon.id, pedido_id, email: 'a@x.com' });
    assert.equal(await usos(), 1);
    await precios.liberarCupon({ pedido_id });
    await precios.liberarCupon({ pedido_id });
    assert.equal(await usos(), 0);
    await precios.reservarCupon({ cupon_id: cupon.id, pedido_id: 50, email: 'b@x.com' });
    await precios.confirmarCupon({ pedido_id: 50 });
    await precios.confirmarCupon({ pedido_id: 50 });
    assert.equal(await usos(), 1);

    const unoPorCliente = await f.crearCupon(e.knex, { usos_por_cliente: 1 });
    await precios.reservarCupon({ cupon_id: unoPorCliente.id, pedido_id: 60, email: 'C@x.com' });
    await assert.rejects(precios.reservarCupon({ cupon_id: unoPorCliente.id, pedido_id: 61, email: 'c@x.com ' }), { codigo: 'CUPON_AGOTADO' });
    const p = await f.crearProducto(e.knex);
    await assert.rejects(precios.cotizar({
      items: [{ variante_id: p.variantes[0].id, cantidad: 1 }], cupon_codigo: unoPorCliente.codigo, email: 'c@x.com', estricto: true,
    }), { codigo: 'CUPON_INVALIDO' });
  } finally {
    await e.cerrar();
  }
});

test('masivo: previsualizar, aplicar y revertir exacto', async () => {
  const e = await entorno();
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_CATALOGO'] });
    const a = await f.crearProducto(e.knex, { variantes: [{ precio_cent: 100050 }, { precio_cent: 99999 }, { precio_cent: null }] });
    await e.knex('tienda_precios').where({ variante_id: a.variantes[1].id }).update({ precio_tachado_cent: 150000 });
    const foto = () => e.knex('tienda_precios').orderBy('variante_id').select('lista_id', 'variante_id', 'precio_cent', 'precio_tachado_cent');
    const antes = await foto();
    const post = (ruta, body) => request(e.app).post(`/api/tienda/admin/precios/masivo${ruta}`).set(admin.cabeceras).send(body);

    const cuerpo = { filtro: {}, operacion: { tipo: 'porcentaje', valor: 1000, redondeo_cent: 100, tachado: 'anterior' } };
    const vista = (await post('/previsualizar', cuerpo)).body.data;
    assert.deepEqual(vista.items.map((i) => i.nuevo_cent), [110100, 110000]);
    assert.deepEqual(vista.omitidos.map((i) => i.motivo), ['SIN_PRECIO']);
    assert.deepEqual(await foto(), antes);

    const aplicado = (await post('/aplicar', { ...cuerpo, huella: vista.huella })).body.data;
    assert.equal(aplicado.total, 2);
    assert.equal((await post('/aplicar', { ...cuerpo, huella: vista.huella })).body.codigo, 'PREVISUALIZACION_VENCIDA');
    assert.equal((await post(`/lotes/${aplicado.lote_id}/revertir`, {})).body.data.revertidos, 2);
    assert.deepEqual(await foto(), antes);
    assert.equal((await post(`/lotes/${aplicado.lote_id}/revertir`, {})).body.codigo, 'LOTE_REVERTIDO');

    // "fijar" crea precios donde no había: revertir los borra.
    const fijar = { filtro: { producto_ids: [a.id] }, operacion: { tipo: 'fijar', valor: 500 } };
    const v2 = (await post('/previsualizar', fijar)).body.data;
    const lote = (await post('/aplicar', { ...fijar, huella: v2.huella })).body.data;
    assert.equal((await foto()).length, 3);

    await e.ctx.servicios.precios.fijarPrecio({ variante_id: a.variantes[0].id, precio_cent: 777, origen: 'manual' });
    const conflictivo = await post(`/lotes/${lote.lote_id}/revertir`, {});
    assert.equal(conflictivo.body.codigo, 'LOTE_MODIFICADO');
    assert.equal(conflictivo.body.errors[0].actual_cent, 777);
    const parcial = (await post(`/lotes/${lote.lote_id}/revertir`, { omitir_modificados: true })).body.data;
    assert.deepEqual([parcial.revertidos, parcial.omitidos.length], [2, 1]);
    assert.equal((await foto()).length, 2);

    const lotes = await request(e.app).get('/api/tienda/admin/precios/masivo/lotes').set(admin.cabeceras);
    assert.equal(lotes.body.data.total, 2);
    assert.ok(lotes.body.data.items.every((l) => l.revertido_en));
  } finally {
    await e.cerrar();
  }
});

test('panel: listas, precios, promociones y cupones', async () => {
  const e = await entorno();
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const pedidos = await e.crearUsuario({ roles: ['TIENDA_PEDIDOS'] });
    const api = (metodo, ruta, body) => request(e.app)[metodo](`/api/tienda/admin${ruta}`).set(admin.cabeceras).send(body);
    const p = await f.crearProducto(e.knex, { variantes: [{ precio_cent: null }] });
    const variante_id = p.variantes[0].id;
    assert.equal((await request(e.app).get('/api/tienda/admin/precios').set(pedidos.cabeceras)).status, 403);

    const lista = (await api('post', '/listas-precios', { codigo: 'mayorista', nombre: 'Mayorista' })).body.data;
    assert.equal((await api('post', '/listas-precios', { codigo: 'mayorista', nombre: 'x' })).status, 409);
    assert.equal((await api('put', `/listas-precios/${lista.id}`, { es_predeterminada: true })).body.data.es_predeterminada, true);
    assert.equal((await api('delete', `/listas-precios/${lista.id}`)).body.codigo, 'LISTA_PREDETERMINADA');
    await api('put', '/listas-precios/1', { es_predeterminada: true });
    assert.equal((await api('delete', `/listas-precios/${lista.id}`)).status, 200);

    assert.equal((await api('put', `/precios/${variante_id}`, { precio_cent: 5000 })).status, 200);
    const listado = (await api('get', '/precios')).body.data;
    assert.deepEqual([listado.total, listado.items[0].precio_cent], [1, 5000]);
    assert.equal((await api('get', `/precios/${variante_id}/historial`)).body.data.total, 1);
    assert.equal((await api('delete', `/precios/${variante_id}`)).status, 200);
    assert.equal((await api('delete', `/precios/${variante_id}`)).status, 404);

    const promo = { nombre: 'Verano', tipo: 'porcentaje', valor: 1500, desde: '2027-01-01T00:00:00-03:00', alcances: [{ tipo: 'producto', referencia_id: p.id }] };
    const creada = await api('post', '/promociones', promo);
    assert.equal(creada.status, 201);
    assert.equal(creada.body.data.desde, '2027-01-01T03:00:00.000Z');
    assert.equal((await api('post', '/promociones', { ...promo, valor: 20000 })).status, 400);
    assert.equal((await api('post', '/promociones', { ...promo, alcances: [{ tipo: 'marca', referencia_id: 99 }] })).status, 400);
    const editada = await api('put', `/promociones/${creada.body.data.id}`, { ...promo, alcances: [{ tipo: 'todo' }] });
    assert.deepEqual(editada.body.data.alcances, [{ tipo: 'todo', referencia_id: null }]);
    assert.equal((await api('get', '/promociones')).body.data.total, 1);
    assert.equal((await api('delete', `/promociones/${creada.body.data.id}`)).status, 200);

    const cupon = await api('post', '/cupones', { codigo: ' hola 10 ', tipo: 'porcentaje', valor: 1000, usos: 9 });
    assert.equal(cupon.status, 201);
    assert.deepEqual([cupon.body.data.codigo, cupon.body.data.usos], ['HOLA10', 0]);
    assert.equal((await api('post', '/cupones', { codigo: 'HOLA10', tipo: 'envio_gratis' })).status, 409);
    assert.equal((await api('put', `/cupones/${cupon.body.data.id}`, { valor: 20000 })).status, 400);
    assert.equal((await api('put', `/cupones/${cupon.body.data.id}`, { activo: false })).status, 200);
    assert.equal((await api('get', '/cupones/list')).body.data.totalRecords, 1);
    assert.equal((await api('delete', `/cupones/${cupon.body.data.id}`)).status, 200);
  } finally {
    await e.cerrar();
  }
});
