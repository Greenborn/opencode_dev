import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { crearEntorno, mercadoPagoFalso } from './util/app.js';
import * as f from './util/fabricas.js';
import {
  API, COMPRADOR, carritoCon, claveNueva, comprar, contar, medioEfectivo, medioMp, medioTransferencia,
  pedidoPorCodigo, sinFacturacion, variante,
} from './compra/util.js';

async function preparar(opciones = {}, stock = 10) {
  const e = await crearEntorno({ config: sinFacturacion, ...opciones });
  const { variantes: [v] } = await f.crearProducto(e.knex, { variantes: [{ stock_fisico: stock }] });
  await medioTransferencia(e.knex);
  return { e, v };
}

const enTemporal = async (fn) => {
  const carpeta = mkdtempSync(join(tmpdir(), 'tienda-compra-'));
  try {
    await fn(join(carpeta, 'tienda.db'));
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
};

test('50 compras simultáneas de la última unidad generan un solo pedido', async () => {
  await enTemporal(async (archivo) => {
    const { e, v } = await preparar({ archivo }, 1);
    try {
      const carritos = [];
      for (let i = 0; i < 50; i += 1) carritos.push(await carritoCon(e.app, v.id));
      const respuestas = await Promise.all(carritos.map((cabeceras) => comprar(e.app, cabeceras)));
      assert.equal(respuestas.filter((r) => r.status === 201).length, 1);
      const rechazadas = respuestas.filter((r) => r.status !== 201);
      assert.ok(rechazadas.every((r) => r.status === 409 && r.body.codigo === 'SIN_STOCK'), JSON.stringify(rechazadas[0].body));
      assert.deepEqual(rechazadas[0].body.errors, [{ variante_id: v.id, pedido: 1 }]);
      for (const tabla of ['tienda_pedidos', 'tienda_pedido_items', 'tienda_pagos']) assert.equal(await contar(e.knex, tabla), 1, tabla);
      assert.deepEqual(await variante(e.knex, v.id), { stock_fisico: 1, stock_reservado: 1 });
    } finally {
      await e.cerrar();
    }
  });
});

test('repetir el checkout con la misma clave no crea otro pedido', async () => {
  const { e, v } = await preparar();
  try {
    const cabeceras = await carritoCon(e.app, v.id);
    const clave = claveNueva();
    const primera = await comprar(e.app, cabeceras, {}, clave);
    assert.equal(primera.status, 201, JSON.stringify(primera.body));
    const segunda = await comprar(e.app, cabeceras, {}, clave);
    assert.equal(segunda.status, 201);
    assert.deepEqual(segunda.body, primera.body);
    assert.equal(await contar(e.knex, 'tienda_pedidos'), 1);
    // El token no queda guardado con la respuesta.
    const guardada = await e.knex('tienda_idempotencia').first('respuesta_json');
    assert.ok(!guardada.respuesta_json.includes(primera.body.data.token));
    const otra = await comprar(e.app, cabeceras, { total_esperado_cent: 1 }, clave);
    assert.equal(otra.body.codigo, 'IDEMPOTENCIA_CONFLICTO');
    assert.equal((await request(e.app).post(`${API}/checkout`).set(cabeceras).send({})).body.codigo, 'IDEMPOTENCIA_REQUERIDA');
  } finally {
    await e.cerrar();
  }
});

test('un precio o total alterado por el cliente no cambia lo que se cobra', async () => {
  const { e, v } = await preparar();
  try {
    const cabeceras = await carritoCon(e.app, v.id, 2);
    const conPrecio = await request(e.app).post(`${API}/carrito/items`).set(cabeceras).send({ variante_id: v.id, cantidad: 1, precio_unitario_cent: 1 });
    assert.equal(conPrecio.status, 400);
    const conImporte = await comprar(e.app, cabeceras, { total_cent: 1, total_esperado_cent: 200000 });
    assert.equal(conImporte.status, 400);
    const barato = await comprar(e.app, cabeceras, { total_esperado_cent: 1 });
    assert.equal(barato.status, 409);
    assert.equal(barato.body.codigo, 'TOTAL_CAMBIO');
    assert.equal(barato.body.data.total_cent, 200000);
    assert.equal(await contar(e.knex, 'tienda_pedidos'), 0);
    assert.equal((await variante(e.knex, v.id)).stock_reservado, 0);
    const bien = await comprar(e.app, cabeceras, { total_esperado_cent: 200000 });
    assert.equal(bien.body.data.pedido.total_cent, 200000);
  } finally {
    await e.cerrar();
  }
});

test('si el proceso cae entre la transacción y MP, el pedido se recupera', async () => {
  await enTemporal(async (archivo) => {
    const opciones = { archivo, mercadoPago: mercadoPagoFalso(), config: sinFacturacion };
    let e = await crearEntorno(opciones);
    let v;
    let cabeceras;
    try {
      ({ variantes: [v] } = await f.crearProducto(e.knex));
      await medioMp(e.knex);
      cabeceras = await carritoCon(e.app, v.id);
    } finally {
      await e.cerrar();
    }
    const clave = claveNueva();
    const codigoSalida = await new Promise((resolve) => {
      execFile(process.execPath, [fileURLToPath(new URL('./compra/caida.js', import.meta.url))],
        { env: { ...process.env, ARCHIVO: archivo, CARRITO: cabeceras['X-Carrito-Token'], CLAVE: clave }, timeout: 60000 },
        (error) => resolve(error ? error.code : 0));
    });
    assert.equal(codigoSalida, 7);

    const mercadoPago = mercadoPagoFalso();
    e = await crearEntorno({ ...opciones, mercadoPago, reloj: () => new Date(Date.now() + 6 * 60 * 1000) });
    try {
      const antes = await e.knex('tienda_pedidos').first();
      assert.equal(antes.estado, 'pendiente_pago');
      assert.equal((await e.knex('tienda_pagos').first()).estado, 'creando');
      const reintento = await comprar(e.app, cabeceras, { medio_pago_codigo: 'mp' }, clave);
      assert.equal(reintento.status, 201, JSON.stringify(reintento.body));
      assert.equal(reintento.body.data.pedido.codigo, antes.codigo);
      assert.equal(reintento.body.data.pago.url_pago, 'https://mp.example/pagar');
      assert.equal(await contar(e.knex, 'tienda_pedidos'), 1);
      assert.equal(await contar(e.knex, 'tienda_pagos'), 1);
      assert.equal((await variante(e.knex, v.id)).stock_reservado, 1);
    } finally {
      await e.cerrar();
    }
  });
});

test('carrito: cantidades, stock, cupón, propiedad y fusión', async () => {
  const { e, v } = await preparar({}, 5);
  try {
    const { variantes: [b] } = await f.crearProducto(e.knex, { multiplo: 2 });
    const cupon = await f.crearCupon(e.knex, { codigo: 'DIEZ' });
    const cabeceras = await carritoCon(e.app, v.id, 2);
    const items = `${API}/carrito/items`;

    assert.equal((await request(e.app).get(`${API}/carrito`)).status, 404);
    assert.equal((await request(e.app).post(items).set(cabeceras).send({ variante_id: v.id, cantidad: 4 })).body.codigo, 'SIN_STOCK');
    assert.equal((await request(e.app).post(items).set(cabeceras).send({ variante_id: b.id, cantidad: 3 })).body.codigo, 'CANTIDAD_INVALIDA');
    assert.equal((await request(e.app).put(`${API}/carrito/cupon`).set(cabeceras).send({ codigo: 'nada' })).body.codigo, 'CUPON_INVALIDO');
    const conCupon = await request(e.app).put(`${API}/carrito/cupon`).set(cabeceras).send({ codigo: ' diez ' });
    assert.equal(conCupon.body.data.totales.total_cent, 180000);
    assert.equal(conCupon.body.data.cupon.codigo, cupon.codigo);

    const otro = await carritoCon(e.app, b.id, 2);
    const ajeno = conCupon.body.data.items[0].id;
    assert.equal((await request(e.app).delete(`${items}/${ajeno}`).set(otro)).status, 404);

    const usuario = await e.crearUsuario({ roles: ['CLIENTE'] });
    await request(e.app).post(items).set(usuario.cabeceras).send({ variante_id: v.id, cantidad: 1 }).expect(200);
    const fusion = () => request(e.app).post(`${API}/mi/carrito/fusionar`).set(usuario.cabeceras).set(cabeceras);
    const fusionado = await fusion();
    assert.equal(fusionado.body.data.items[0].cantidad, 3);
    assert.equal(fusionado.body.data.cupon_codigo, 'DIEZ');
    assert.equal((await fusion()).body.data.items[0].cantidad, 3);
    assert.equal((await request(e.app).get(`${API}/carrito`).set(cabeceras)).status, 404);
    const quitado = await request(e.app).delete(`${items}/${fusionado.body.data.items[0].id}`).set(usuario.cabeceras);
    assert.deepEqual(quitado.body.data.items, []);
    assert.equal((await comprar(e.app, usuario.cabeceras)).body.codigo, 'CARRITO_VACIO');
  } finally {
    await e.cerrar();
  }
});

test('transferencia: pedido, comprobante, confirmación única, evento y avisos', async () => {
  const { e, v } = await preparar();
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const cabeceras = await carritoCon(e.app, v.id, 3);
    const compra = await comprar(e.app, cabeceras, { total_esperado_cent: 300000 });
    const { pedido, token, pago } = compra.body.data;
    assert.equal(pedido.estado, 'pendiente_pago');
    assert.equal(pago.url_pago, null);
    assert.ok(pedido.reserva_vence_en);

    const url = `${API}/pedidos/${pedido.codigo}`;
    assert.equal((await request(e.app).get(url)).status, 404);
    assert.equal((await request(e.app).get(url).set('X-Pedido-Token', 'x')).status, 404);
    assert.equal((await request(e.app).get(url).set('X-Pedido-Token', token)).body.data.items[0].cantidad, 3);

    const { id } = await pedidoPorCodigo(e.knex, pedido.codigo);
    await e.ctx.servicios.pedidos.informarPago({ pedido_id: id });
    const confirmar = () => request(e.app).post(`${API}/admin/pedidos/${id}/confirmar-pago`).set(admin.cabeceras);
    assert.equal((await confirmar()).status, 200);
    assert.equal((await confirmar()).status, 200);

    assert.deepEqual(await variante(e.knex, v.id), { stock_fisico: 7, stock_reservado: 0 });
    const confirmados = e.eventos.filter((x) => x.evento === 'pedido.confirmado');
    assert.equal(confirmados.length, 1);
    assert.deepEqual(confirmados[0].datos, {
      pedido_id: id, codigo: pedido.codigo, total_cent: 300000, moneda: 'ARS', medio_pago: 'transferencia', estado_pago: 'aprobado', unidades: 3,
    });

    for (const hacia of ['en_preparacion', 'enviado', 'entregado']) {
      const r = await request(e.app).post(`${API}/admin/pedidos/${id}/transicion`).set(admin.cabeceras)
        .send(hacia === 'enviado' ? { hacia, seguimiento_codigo: 'AR123' } : { hacia });
      assert.equal(r.body.data.estado, hacia, JSON.stringify(r.body));
    }
    const invalida = await request(e.app).post(`${API}/admin/pedidos/${id}/transicion`).set(admin.cabeceras).send({ hacia: 'cancelado' });
    assert.equal(invalida.body.codigo, 'TRANSICION_INVALIDA');
    const lista = await request(e.app).get(`${API}/admin/pedidos?estado=entregado&q=comprador`).set(admin.cabeceras);
    assert.equal(lista.body.data.total, 1);
    const tablero = await request(e.app).get(`${API}/admin/tablero`).set(admin.cabeceras);
    assert.equal(tablero.body.data.ventas.ultimas_24h.total_cent, 300000);

    await e.tienda.tareas.ejecutar('procesarBandeja');
    const alComprador = e.emails.filter((m) => m.para === COMPRADOR.email);
    assert.ok(alComprador.some((m) => m.asunto.startsWith('Pedido confirmado')));
    assert.ok(alComprador[0].texto.includes(`/pedido/${pedido.codigo}#t=${token}`));
    assert.ok(e.emails.some((m) => m.para === 'ventas@tienda.example' && m.asunto.startsWith('Nuevo pedido')));
    const avisos = await e.knex('tienda_avisos');
    assert.ok(avisos.every((a) => a.estado === 'enviado' && !a.datos_json.includes(token)));
  } finally {
    await e.cerrar();
  }
});

test('vencimiento: libera stock y cupón; un pago tardío confirma con stock y sin stock queda en revisión', async () => {
  let ahora = Date.now();
  const { e, v } = await preparar({ reloj: () => new Date(ahora) }, 2);
  try {
    const { pedidos, pagos } = e.ctx.servicios;
    await f.crearCupon(e.knex, { codigo: 'DIEZ', usos_maximos: 1 });
    const comprarUno = async () => {
      const cabeceras = await carritoCon(e.app, v.id);
      const r = await comprar(e.app, cabeceras);
      assert.equal(r.status, 201, JSON.stringify(r.body));
      return pedidoPorCodigo(e.knex, r.body.data.pedido.codigo);
    };
    const conCupon = await carritoCon(e.app, v.id);
    await request(e.app).put(`${API}/carrito/cupon`).set(conCupon).send({ codigo: 'DIEZ' }).expect(200);
    const r = await comprar(e.app, conCupon, { total_esperado_cent: 90000 });
    const primero = await pedidoPorCodigo(e.knex, r.body.data.pedido.codigo);
    const informado = await comprarUno();
    await pedidos.informarPago({ pedido_id: informado.id });

    assert.deepEqual(await pedidos.expirarVencidos(), { expirados: 0 });
    ahora += 61 * 60 * 1000;
    const consultar = pagos.consultar;
    pagos.consultar = async () => ({ estado: 'sin_respuesta' });
    assert.deepEqual(await pedidos.expirarVencidos(), { expirados: 0 });
    pagos.consultar = consultar;
    await e.tienda.tareas.ejecutar('expirarPedidos');
    assert.equal((await pedidos.obtener({ id: primero.id })).estado, 'expirado');
    assert.equal((await pedidos.obtener({ id: informado.id })).estado, 'pendiente_pago');
    assert.equal((await variante(e.knex, v.id)).stock_reservado, 1);
    assert.equal((await e.knex('tienda_cupones').first()).usos, 0);

    const aplicar = (pedido) => pedidos.aplicarPago({
      pedido_id: pedido.id, pago_id: 9000 + pedido.id, resultado: 'aprobado', monto_cent: pedido.total_cent, moneda: 'ARS', actor: 'mercado_pago',
    });
    await aplicar(primero);
    await aplicar(primero);
    const tardio = await pedidos.obtener({ id: primero.id });
    assert.equal(tardio.estado, 'confirmado');
    assert.equal(tardio.stock_estado, 'consumido');
    assert.equal((await e.knex('tienda_cupones').first()).usos, 1);
    assert.deepEqual(await variante(e.knex, v.id), { stock_fisico: 1, stock_reservado: 1 });
    assert.equal(e.eventos.filter((x) => x.evento === 'pedido.confirmado').length, 1);
    assert.equal(e.eventos.filter((x) => x.evento === 'pedido.en_revision').length, 0);

    // Sin stock al llegar el pago.
    await pedidos.transicionar({ pedido_id: informado.id, hacia: 'cancelado', actor: 'admin' });
    const otro = await comprarUno();
    ahora += 61 * 60 * 1000;
    await pedidos.expirarVencidos();
    await comprarUno();
    await aplicar(await pedidos.obtener({ id: otro.id }));
    const revision = await pedidos.obtener({ id: otro.id });
    assert.equal(revision.estado, 'en_revision');
    assert.equal(revision.estado_pago, 'aprobado');
    assert.match(revision.motivo_revision, /sin stock/);
  } finally {
    await e.cerrar();
  }
});

test('monto distinto queda en revisión y la confirmación revertida no emite', async () => {
  const { e, v } = await preparar();
  try {
    const r = await comprar(e.app, await carritoCon(e.app, v.id));
    const pedido = await pedidoPorCodigo(e.knex, r.body.data.pedido.codigo);
    const { pedidos } = e.ctx.servicios;
    await assert.rejects(e.knex.transaction(async (trx) => {
      await pedidos.transicionar({ pedido_id: pedido.id, hacia: 'confirmado', actor: 'sistema' }, { trx });
      throw new Error('revertir');
    }), /revertir/);
    assert.equal(e.eventos.filter((x) => x.evento === 'pedido.confirmado').length, 0);
    await pedidos.aplicarPago({ pedido_id: pedido.id, pago_id: 1, resultado: 'aprobado', monto_cent: 1, moneda: 'ARS', actor: 'mercado_pago' });
    assert.equal((await pedidos.obtener({ id: pedido.id })).estado, 'en_revision');
    assert.equal((await variante(e.knex, v.id)).stock_fisico, 10);
  } finally {
    await e.cerrar();
  }
});

test('efectivo, entrega y facturación; el cliente ve y cancela solo lo suyo', async () => {
  const e = await crearEntorno({ config: { limites: sinFacturacion.limites } });
  try {
    const { variantes: [v] } = await f.crearProducto(e.knex);
    await medioEfectivo(e.knex);
    const { metodo } = await f.crearEnvio(e.knex);
    const usuario = await e.crearUsuario({ roles: ['CLIENTE'] });
    const ajeno = await e.crearUsuario({ roles: ['CLIENTE'] });
    await request(e.app).post(`${API}/carrito/items`).set(usuario.cabeceras).send({ variante_id: v.id, cantidad: 1 }).expect(200);

    const envio = { metodo_codigo: metodo.codigo, codigo_postal: 'B7000ABC' };
    const facturacion = {
      tipo_persona: 'fisica', razon_social: 'Ana Prueba', tipo_documento: 'DNI', numero_documento: '30.111.222', condicion_iva: 'consumidor_final',
    };
    const cotizado = await request(e.app).post(`${API}/checkout/cotizar`).set(usuario.cabeceras).send({ medio_pago_codigo: 'efectivo', envio });
    assert.equal(cotizado.body.data.total_cent, 150000);
    const base = { medio_pago_codigo: 'efectivo', total_esperado_cent: 150000 };
    assert.ok((await comprar(e.app, usuario.cabeceras, base)).body.errors.envio);
    assert.ok((await comprar(e.app, usuario.cabeceras, { ...base, envio, facturacion })).body.errors['envio.calle']);
    const completo = { ...envio, calle: 'Calle', numero: '1', localidad: 'Tandil', provincia: 'Buenos Aires' };
    assert.ok((await comprar(e.app, usuario.cabeceras, { ...base, envio: completo })).body.errors.facturacion);
    const r = await comprar(e.app, usuario.cabeceras, { ...base, envio: completo, facturacion });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const { pedido } = r.body.data;
    assert.equal(pedido.estado, 'a_confirmar');
    assert.ok(pedido.reserva_vence_en > new Date().toISOString());
    assert.equal(pedido.email, usuario.email);
    assert.equal(pedido.entrega.codigo_postal, '7000');
    assert.equal(pedido.entrega.destinatario, 'Ana Prueba');
    assert.equal(pedido.facturacion.numero_documento, '30111222');

    assert.equal((await request(e.app).get(`${API}/mi/pedidos`).set(usuario.cabeceras)).body.data.total, 1);
    assert.equal((await request(e.app).get(`${API}/mi/pedidos`).set(ajeno.cabeceras)).body.data.total, 0);
    const cancelar = `${API}/mi/pedidos/${pedido.codigo}/cancelar`;
    assert.equal((await request(e.app).post(cancelar).set(ajeno.cabeceras)).status, 404);
    assert.equal((await request(e.app).post(cancelar).set(usuario.cabeceras)).body.data.estado, 'cancelado');
    assert.equal((await variante(e.knex, v.id)).stock_reservado, 0);
  } finally {
    await e.cerrar();
  }
});

test('WhatsApp: el pedido existe antes de abrir wa.me y el texto no lleva datos personales', async () => {
  const e = await crearEntorno({ config: { ...sinFacturacion, venta: { modo: 'whatsapp' } }, mercadoPago: mercadoPagoFalso() });
  try {
    const { variantes: [v] } = await f.crearProducto(e.knex);
    await f.crearMedioPago(e.knex, { codigo: 'whatsapp', proveedor: 'whatsapp', requiere_pago_previo: false });
    await medioMp(e.knex);
    const cabeceras = await carritoCon(e.app, v.id);
    assert.equal((await comprar(e.app, cabeceras, { medio_pago_codigo: 'mp' })).body.codigo, 'MEDIO_PAGO_INVALIDO');
    const r = await comprar(e.app, cabeceras, { medio_pago_codigo: 'whatsapp' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const url = new URL(r.body.data.whatsapp_url);
    assert.equal(url.pathname, '/5492490000000');
    const texto = url.searchParams.get('text');
    assert.ok(texto.includes(r.body.data.pedido.codigo));
    for (const dato of Object.values(COMPRADOR)) assert.ok(!texto.includes(dato), dato);
    assert.equal(r.body.data.pedido.estado, 'a_confirmar');
  } finally {
    await e.cerrar();
  }
});

test('avisos: reintentos con espera y marca de fallido', async () => {
  let ahora = Date.now();
  const e = await crearEntorno({ reloj: () => new Date(ahora) });
  try {
    const { notificaciones } = e.ctx.servicios;
    e.ctx.enviarEmail = async () => { throw new Error('sin servidor'); };
    await e.ctx.servicios.solicitudes.crear({ tipo: 'contacto', nombre: 'Ana', email: 'a@example.com' });
    for (let i = 0; i < 6; i += 1) {
      assert.deepEqual(await notificaciones.procesar(), { enviados: 0, fallados: 2 });
      assert.deepEqual(await notificaciones.procesar(), { enviados: 0, fallados: 0 });
      ahora += 7 * 60 * 60 * 1000;
    }
    const aviso = await e.knex('tienda_avisos').first();
    assert.equal(aviso.estado, 'fallido');
    assert.equal(aviso.intentos, 6);
  } finally {
    await e.cerrar();
  }
});

test('gestionar pedidos no alcanza para confirmar uno pendiente de pago sin registrar el cobro', async () => {
  const { e, v } = await preparar();
  try {
    const [{ id: rol_id }] = await e.knex('roles').insert({ nombre: 'SOLO_GESTION' }).returning('id');
    const { id: permiso_id } = await e.knex('permisos').where({ nombre: 'tienda_pedidos.gestionar' }).first('id');
    await e.knex('roles_permisos').insert({ rol_id, permiso_id });
    const gestor = await e.crearUsuario({ roles: ['SOLO_GESTION'] });
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const compra = await comprar(e.app, await carritoCon(e.app, v.id, 2), { total_esperado_cent: 200000 });
    const { id } = await pedidoPorCodigo(e.knex, compra.body.data.pedido.codigo);
    const ruta = `${API}/admin/pedidos/${id}`;

    assert.equal((await request(e.app).post(`${ruta}/confirmar-pago`).set(gestor.cabeceras)).status, 403);
    const r = await request(e.app).post(`${ruta}/transicion`).set(gestor.cabeceras).send({ hacia: 'confirmado' });
    assert.equal(r.status, 409, JSON.stringify(r.body));
    assert.equal(r.body.codigo, 'TRANSICION_INVALIDA');
    assert.deepEqual(await variante(e.knex, v.id), { stock_fisico: 10, stock_reservado: 2 });
    const detalle = await request(e.app).get(ruta).set(admin.cabeceras);
    assert.deepEqual(detalle.body.data.transiciones, ['cancelado']);

    // El camino con cobro sigue disponible para quien tiene tienda_pagos.confirmar.
    assert.equal((await request(e.app).post(`${ruta}/confirmar-pago`).set(admin.cabeceras)).status, 200);
    const pedido = await e.ctx.servicios.pedidos.obtener({ id });
    assert.deepEqual([pedido.estado, pedido.estado_pago], ['confirmado', 'aprobado']);
  } finally {
    await e.cerrar();
  }
});

test('cancelar, recibir un segundo pago y volver a cancelar no repone el stock dos veces', async () => {
  const { e, v } = await preparar();
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const compra = await comprar(e.app, await carritoCon(e.app, v.id, 2), { total_esperado_cent: 200000 });
    const { id } = await pedidoPorCodigo(e.knex, compra.body.data.pedido.codigo);
    const ruta = `${API}/admin/pedidos/${id}`;
    const transicion = (body) => request(e.app).post(`${ruta}/transicion`).set(admin.cabeceras).send(body).expect(200);
    const cancelar = () => transicion({ hacia: 'cancelado', reponer_stock: true });
    await request(e.app).post(`${ruta}/confirmar-pago`).set(admin.cabeceras).expect(200);
    await cancelar();
    assert.deepEqual(await variante(e.knex, v.id), { stock_fisico: 10, stock_reservado: 0 });

    const { total_cent, moneda } = await e.ctx.servicios.pedidos.obtener({ id });
    await e.ctx.servicios.pedidos.aplicarPago({ pedido_id: id, pago_id: 999, resultado: 'aprobado', monto_cent: total_cent, moneda, actor: 'mercado_pago' });
    await transicion({ hacia: 'confirmado' });
    assert.deepEqual(await variante(e.knex, v.id), { stock_fisico: 8, stock_reservado: 0 });
    await cancelar();
    assert.deepEqual(await variante(e.knex, v.id), { stock_fisico: 10, stock_reservado: 0 });

    const devoluciones = await e.knex('tienda_stock_movimientos').where({ tipo: 'devolucion' }).select('pedido_id', 'cantidad');
    assert.deepEqual(devoluciones, [{ pedido_id: id, cantidad: 2 }, { pedido_id: id, cantidad: 2 }]);
  } finally {
    await e.cerrar();
  }
});
