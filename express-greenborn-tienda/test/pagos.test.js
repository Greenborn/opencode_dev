import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createRequire } from 'node:module';
import { MercadoPagoClient } from '@greenborn/express-greenborn-mercado-pago';
import { createImagenes } from '@greenborn/express-greenborn-imagenes';
import { crearSimuladorMercadoPago } from '../simulador/mercadoPago.js';
import { aCentavos, aDecimal } from '../src/pagos/importes.js';
import { hashToken } from '../src/util/comun.js';
import { crearEntorno, SILENCIO } from './util/app.js';
import { carritoCon, comprar, medioMp, sinFacturacion, variante } from './compra/util.js';
import { crearProducto, crearPedido, crearMedioPago, insertar } from './util/fabricas.js';

const SECRETO_WEBHOOK = 'secreto-webhook-de-prueba';
// sharp es dependencia del paquete de imágenes, no de la tienda.
const sharp = createRequire(import.meta.resolve('@greenborn/express-greenborn-imagenes'))('sharp');
const escuchar = (servidor) => new Promise((listo) => servidor.listen(0, '127.0.0.1', () => listo(`http://127.0.0.1:${servidor.address().port}`)));
const cerrarServidor = (servidor) => new Promise((listo) => { servidor.closeAllConnections(); servidor.close(listo); });

async function montar(t, { imagenes = null, comprobantes, config, reloj } = {}) {
  const tiendaHttp = createServer();
  const urlTienda = await escuchar(tiendaHttp);
  const simulador = crearSimuladorMercadoPago({
    secretoWebhook: SECRETO_WEBHOOK,
    urlWebhook: `${urlTienda}/api/tienda/webhooks/mercadopago`,
    urlRetorno: 'http://localhost:5175',
    logger: SILENCIO,
  });
  const red = { caida: false };
  const mpHttp = createServer((req, res) => (red.caida ? undefined : simulador(req, res)));
  const urlMp = await escuchar(mpHttp);
  const cliente = new MercadoPagoClient({ baseUrl: urlMp, accessToken: 'TEST-simulador', apiTimeoutMs: 400 });
  const e = await crearEntorno({ mercadoPago: { cliente, secretoWebhook: SECRETO_WEBHOOK }, imagenes, comprobantes, config, reloj });
  tiendaHttp.on('request', e.app);
  const pagos = e.ctx.servicios.pagos;
  const medio = await crearMedioPago(e.knex, { codigo: 'mp', proveedor: 'mercado_pago' });

  /** Pedido de 2 unidades con stock reservado y su primer intento de pago. */
  async function preparar({ medioPago = medio, iniciar = true } = {}) {
    const producto = await crearProducto(e.knex);
    const variante_id = producto.variantes[0].id;
    const token = `token-${variante_id}`;
    const vence_en = new Date(Date.now() + 3600000).toISOString();
    const pedido = await crearPedido(e.knex, {
      total_cent: 200050, subtotal_cent: 200050, reserva_vence_en: vence_en, token_acceso_hash: hashToken(token), medio_pago_id: medioPago.id,
  });
    await insertar(e.knex, 'tienda_pedido_items', {
      pedido_id: pedido.id, producto_id: producto.id, variante_id, sku: producto.variantes[0].sku, nombre: producto.nombre,
      cantidad: 2, precio_lista_cent: 100025, precio_unitario_cent: 100025, total_cent: 200050, iva_bp: 2100, iva_cent: 0,
  });
    await e.ctx.servicios.stock.reservar({ pedido_id: pedido.id, items: [{ variante_id, cantidad: 2 }] });
    let pago = await pagos.crearIntento({
      pedido_id: pedido.id, medio_pago: medioPago, monto_cent: 200050, moneda: 'ARS', clave_idempotencia: `checkout:clave-${pedido.id}`, vence_en,
  });
    let url_pago = null;
    if (iniciar) ({ url_pago } = await pagos.iniciar({ pago_id: pago.id }));
    pago = await e.knex('tienda_pagos').where({ id: pago.id }).first();
    return { pedido, pago, url_pago, variante_id, token, cabecera: { 'X-Pedido-Token': token } };
  }

  const leer = async ({ pedido, pago, variante_id }) => ({
    pedido: await e.knex('tienda_pedidos').where({ id: pedido.id }).first(),
    pago: await e.knex('tienda_pagos').where({ id: pago.id }).first(),
    variante: await e.knex('tienda_variantes').where({ id: variante_id }).first(),
  });

  t.after(async () => {
    await cerrarServidor(tiendaHttp);
    await cerrarServidor(mpHttp);
    await e.cerrar();
  });

  return {
    ...e, simulador, red, pagos, medio, preparar, leer, urlTienda,
    /** Espera a que el receptor termine de procesar los avisos recibidos. */
    procesado: () => e.ctx.receptorMp.detener(),
    eventosDe: (nombre) => e.eventos.filter((x) => x.evento === nombre),
  };
}

test('importes sin errores de coma flotante', () => {
  assert.equal(aDecimal(200050), '2000.50');
  assert.equal(aCentavos('2000.5'), 200050);
  assert.equal(aCentavos('0.07'), 7);
  assert.throws(() => aCentavos('1,5'), TypeError);
});

test('aprobado: checkout simulado, aviso firmado, stock descontado una sola vez aunque se procese 5 veces', async (t) => {
  const e = await montar(t);
  const s = await e.preparar();
  assert.equal(s.pago.estado, 'pendiente');
  assert.equal(s.pago.referencia_externa, `${s.pedido.codigo}-1`);
  assert.match(s.url_pago, /\/checkout\/ORDSIM/);

  // Iniciar otra vez no crea otra orden.
  assert.equal((await e.pagos.iniciar({ pago_id: s.pago.id })).url_pago, s.url_pago);
  assert.equal(e.simulador.simulador.ordenes.size, 1);

  const ruta = new URL(s.url_pago).pathname;
  const pagina = await request(e.simulador).get(ruta);
  assert.match(pagina.text, /Aprobar[\s\S]*Rechazar[\s\S]*Abandonar/);
  const vuelta = await request(e.simulador).post(`${ruta}/aprobar`);
  assert.equal(vuelta.status, 303);
  assert.equal(vuelta.headers.location, `http://localhost:5175/pedido/${s.pedido.codigo}`);
  await e.procesado();

  let r = await e.leer(s);
  assert.equal(r.pedido.estado, 'confirmado');
  assert.equal(r.pago.estado, 'aprobado');
  assert.ok(r.pago.pago_externo_id);
  assert.equal(r.variante.stock_fisico, 8);
  assert.equal(r.variante.stock_reservado, 0);

  for (let i = 0; i < 5; i += 1) {
    await e.pagos.procesarNotificacion({ tipo: 'order', recursoId: s.pago.orden_externa_id });
    await e.pagos.consultar({ pedido_id: s.pedido.id });
  }
  await Promise.all(Array.from({ length: 5 }, () => e.pagos.procesarNotificacion({ tipo: 'order', recursoId: s.pago.orden_externa_id })));
  r = await e.leer(s);
  assert.equal(r.variante.stock_fisico, 8);
  assert.equal(e.eventosDe('pago.aprobado').length, 1);
});

test('aviso con firma inválida: 401 y nada cambia', async (t) => {
  const e = await montar(t);
  const s = await e.preparar();
  const res = await request(e.app)
    .post(`/api/tienda/webhooks/mercadopago?data.id=${s.pago.orden_externa_id}&type=order`)
    .set('x-signature', `ts=${Date.now()},v1=${'0'.repeat(64)}`).set('x-request-id', 'abc')
    .send({ action: 'order.processed' });
  assert.equal(res.status, 401);
  assert.equal((await e.leer(s)).pedido.estado, 'pendiente_pago');
});

test('rechazado: el pedido sigue pendiente y se puede volver a intentar', async (t) => {
  const e = await montar(t);
  const s = await e.preparar();
  await e.simulador.simulador.resolver(s.pago.orden_externa_id, 'rechazar');
  await e.procesado();
  let r = await e.leer(s);
  assert.equal(r.pago.estado, 'rechazado');
  assert.equal(r.pedido.estado, 'pendiente_pago');
  assert.equal(r.pedido.estado_pago, 'rechazado');
  assert.equal(r.variante.stock_reservado, 2);
  assert.equal(e.eventosDe('pago.rechazado').length, 1);
  assert.deepEqual(await e.pagos.consultar({ pedido_id: s.pedido.id }), { estado: 'rechazado' });

  const url = `/api/tienda/pedidos/${s.pedido.codigo}/pago`;
  assert.equal((await request(e.app).post(url).set(s.cabecera)).status, 400); // sin Idempotency-Key
  assert.equal((await request(e.app).post(url).set('Idempotency-Key', 'reintento-1')).status, 404); // sin token
  const res = await request(e.app).post(url).set(s.cabecera).set('Idempotency-Key', 'reintento-1');
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const repetida = await request(e.app).post(url).set(s.cabecera).set('Idempotency-Key', 'reintento-1');
  assert.equal(repetida.body.data.url_pago, res.body.data.url_pago);
  const intentos = await e.knex('tienda_pagos').where({ pedido_id: s.pedido.id }).orderBy('intento');
  assert.deepEqual(intentos.map((p) => p.estado), ['rechazado', 'pendiente']);

  await e.simulador.simulador.resolver(intentos[1].orden_externa_id, 'aprobar');
  await e.procesado();
  r = await e.leer(s);
  assert.equal(r.pedido.estado, 'confirmado');
  assert.equal(r.variante.stock_fisico, 8);
});

test('abandonado y vencido: consultar no confirma nada', async (t) => {
  const e = await montar(t);
  const s = await e.preparar();
  await e.simulador.simulador.resolver(s.pago.orden_externa_id, 'abandonar');
  assert.deepEqual(await e.pagos.consultar({ pedido_id: s.pedido.id }), { estado: 'pendiente' });
  e.simulador.simulador.ordenes.get(s.pago.orden_externa_id).vence = Date.now() - 1;
  assert.deepEqual(await e.pagos.consultar({ pedido_id: s.pedido.id }), { estado: 'rechazado' });
  const r = await e.leer(s);
  assert.equal(r.pago.estado, 'vencido');
  assert.equal(r.pedido.estado, 'pendiente_pago');
  assert.equal(r.variante.stock_fisico, 10);
});

test('cancelarPendientes anula la orden abierta', async (t) => {
  const e = await montar(t);
  const s = await e.preparar();
  assert.deepEqual(await e.pagos.cancelarPendientes({ pedido_id: s.pedido.id }), { canceladas: 1, fallidas: 0 });
  await e.procesado();
  assert.equal((await e.leer(s)).pago.estado, 'cancelado');
  assert.equal(e.simulador.simulador.ordenes.get(s.pago.orden_externa_id).status, 'canceled');
});

test('pago tardío sobre un pedido expirado: a revisión', async (t) => {
  const e = await montar(t);
  const s = await e.preparar();
  await e.ctx.servicios.stock.liberar({ pedido_id: s.pedido.id });
  await e.knex('tienda_variantes').where({ id: s.variante_id }).update({ stock_fisico: 0 });
  await e.knex('tienda_pedidos').where({ id: s.pedido.id }).update({ estado: 'expirado', stock_estado: 'liberado' });
  await e.simulador.simulador.resolver(s.pago.orden_externa_id, 'aprobar');
  await e.procesado();
  const r = await e.leer(s);
  assert.equal(r.pedido.estado, 'en_revision');
  assert.equal(r.pago.estado, 'aprobado');
  assert.equal(r.variante.stock_fisico, 0);
});

test('monto distinto: a revisión sin descontar stock', async (t) => {
  const e = await montar(t);
  const s = await e.preparar();
  e.simulador.simulador.ordenes.get(s.pago.orden_externa_id).total_amount = '1.00';
  await e.simulador.simulador.resolver(s.pago.orden_externa_id, 'aprobar');
  await e.procesado();
  const r = await e.leer(s);
  assert.equal(r.pedido.estado, 'en_revision');
  assert.equal(r.variante.stock_fisico, 10);
});

test('referencia distinta: no se aplica', async (t) => {
  const e = await montar(t);
  const s = await e.preparar();
  e.simulador.simulador.ordenes.get(s.pago.orden_externa_id).external_reference = 'OTRA-1';
  await assert.rejects(e.pagos.procesarNotificacion({ tipo: 'order', recursoId: s.pago.orden_externa_id }), /referencia/);
  assert.equal((await e.leer(s)).pedido.estado, 'pendiente_pago');
});

test('sin respuesta de Mercado Pago: no lanza, avisa y el reintento completa', async (t) => {
  const e = await montar(t);
  e.red.caida = true;
  const s = await e.preparar();
  assert.equal(s.url_pago, null);
  assert.equal(s.pago.estado, 'creando');
  e.red.caida = false;
  const { url_pago } = await e.pagos.iniciar({ pago_id: s.pago.id });
  assert.match(url_pago, /checkout/);
  s.pago = await e.knex('tienda_pagos').where({ id: s.pago.id }).first();

  e.red.caida = true;
  assert.deepEqual(await e.pagos.consultar({ pedido_id: s.pedido.id }), { estado: 'sin_respuesta' });
  // El aviso se guarda igual y queda para reintentar.
  await e.simulador.simulador.resolver(s.pago.orden_externa_id, 'aprobar');
  await e.procesado();
  assert.equal((await e.leer(s)).pedido.estado, 'pendiente_pago');
  const aviso = await e.knex('mp_notificaciones').first();
  assert.equal(aviso.estado, 'pendiente');
  assert.equal(aviso.intentos, 1);

  e.red.caida = false;
  await e.knex('mp_notificaciones').update({ proximo_intento_en: 0 });
  await e.ctx.receptorMp.procesarPendientes();
  assert.equal((await e.leer(s)).pedido.estado, 'confirmado');
});

test('orden creada pero no guardada: el aviso la recupera por la referencia', async (t) => {
  const e = await montar(t);
  const s = await e.preparar();
  const ordenId = s.pago.orden_externa_id;
  await e.knex('tienda_pagos').where({ id: s.pago.id }).update({ orden_externa_id: null, url_pago: null, estado: 'creando' });
  await e.simulador.simulador.resolver(ordenId, 'aprobar');
  await e.procesado();
  const r = await e.leer(s);
  assert.equal(r.pago.orden_externa_id, ordenId);
  assert.equal(r.pedido.estado, 'confirmado');
});

test('reembolsos parciales y total, con permisos, idempotencia y tope', async (t) => {
  const e = await montar(t);
  const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
  const pedidos = await e.crearUsuario({ roles: ['TIENDA_PEDIDOS'] });
  const s = await e.preparar();
  await e.simulador.simulador.resolver(s.pago.orden_externa_id, 'aprobar');
  await e.procesado();
  const url = `/api/tienda/admin/pedidos/${s.pedido.id}/reembolsos`;
  const pedir = (usuario, clave, monto_cent) => request(e.app).post(url).set(usuario.cabeceras).set('Idempotency-Key', clave).send({ monto_cent, motivo: 'devolución' });

  assert.equal((await pedir(pedidos, 'reembolso-0', 100)).status, 403);
  assert.equal((await pedir(admin, 'reembolso-1', 999999)).body.codigo, 'REEMBOLSO_EXCEDE');

  const parcial = await pedir(admin, 'reembolso-2', 50);
  assert.equal(parcial.status, 201, JSON.stringify(parcial.body));
  assert.equal((await pedir(admin, 'reembolso-2', 50)).body.data.reembolso_id, parcial.body.data.reembolso_id);
  await e.procesado();
  let r = await e.leer(s);
  assert.equal(r.pago.estado, 'reembolso_parcial');
  assert.equal(r.pago.reembolsado_cent, 50);

  e.red.caida = true;
  const caido = await pedir(admin, 'reembolso-3', 200000);
  assert.equal(caido.status, 502);
  e.red.caida = false;
  assert.equal((await pedir(admin, 'reembolso-4', 1)).body.codigo, 'REEMBOLSO_EXCEDE'); // el importe quedó tomado
  const resto = await pedir(admin, 'reembolso-3', 200000);
  assert.equal(resto.status, 201, JSON.stringify(resto.body));
  await e.procesado();
  await e.pagos.procesarNotificacion({ tipo: 'order', recursoId: s.pago.orden_externa_id });
  r = await e.leer(s);
  assert.equal(r.pago.estado, 'reembolsado');
  assert.equal(r.pago.reembolsado_cent, 200050);
  assert.equal(r.pedido.estado_pago, 'reembolsado');
  assert.deepEqual(e.eventosDe('pago.reembolsado').map((x) => x.datos.monto_cent), [50, 200000]);
  assert.equal(e.simulador.simulador.ordenes.get(s.pago.orden_externa_id).status, 'refunded');
});

test('reembolso hecho desde Mercado Pago: llega por el aviso', async (t) => {
  const e = await montar(t);
  const s = await e.preparar();
  await e.simulador.simulador.resolver(s.pago.orden_externa_id, 'aprobar');
  await e.procesado();
  await e.ctx.mercadoPago.cliente.reembolsarOrden(s.pago.orden_externa_id, null, 'desde-el-panel');
  await new Promise((listo) => setTimeout(listo, 200));
  await e.procesado();
  const r = await e.leer(s);
  assert.equal(r.pago.estado, 'reembolsado');
  assert.equal(r.pedido.estado_pago, 'reembolsado');
});

test('transferencia: comprobante restringido, confirmación manual y reembolso', async (t) => {
  const carpeta = await mkdtemp(join(tmpdir(), 'tienda-comprobantes-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const sinAcceso = (req, res) => res.sendStatus(401);
  const imagenes = createImagenes({
    directorio: carpeta, guardado: { ancho: 800, alto: 800 }, sso: { authMiddleware: sinAcceso, requirePermission: () => sinAcceso }, logger: SILENCIO,
  });
  const e = await montar(t, { imagenes });
  const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
  const transferencia = await crearMedioPago(e.knex, { proveedor: 'manual' });
  const s = await e.preparar({ medioPago: transferencia });
  assert.equal(s.url_pago, null);
  assert.equal(s.pago.estado, 'pendiente');

  const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#fff' } }).png().toBuffer();
  const url = `/api/tienda/pedidos/${s.pedido.codigo}/comprobante`;
  const malo = await request(e.app).post(url).set(s.cabecera).set('Content-Type', 'image/png').send(Buffer.from('no es una imagen'));
  assert.ok(malo.status >= 400 && malo.status < 500, JSON.stringify(malo.body));
  const res = await request(e.app).post(url).set(s.cabecera).set('Content-Type', 'image/png').send(png);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  let r = await e.leer(s);
  assert.equal(r.pedido.estado_pago, 'informado');
  assert.deepEqual((await imagenes.obtener(r.pago.comprobante_imagen_id)).permisos, ['tienda_pagos.confirmar']);

  const confirmar = () => request(e.app).post(`/api/tienda/admin/pedidos/${s.pedido.id}/confirmar-pago`).set(admin.cabeceras);
  assert.equal((await confirmar()).status, 200);
  assert.equal((await confirmar()).status, 200);
  r = await e.leer(s);
  assert.equal(r.pedido.estado, 'confirmado');
  assert.equal(r.variante.stock_fisico, 8);
  assert.equal(e.eventosDe('pago.aprobado').length, 1);

  const devolucion = await e.pagos.reembolsar({ pedido_id: s.pedido.id, monto_cent: 200050, motivo: 'x', usuario_id: admin.id, clave_idempotencia: 'manual-1' });
  assert.equal(devolucion.estado, 'aprobado');
  assert.equal((await e.leer(s)).pago.estado, 'reembolsado');
});

test('transferencia: comprobante en PDF privado, descarga restringida y reemplazo', async (t) => {
  const carpeta = await mkdtemp(join(tmpdir(), 'tienda-pdf-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const privada = join(carpeta, 'comprobantes');
  const sinAcceso = (req, res) => res.sendStatus(401);
  const imagenes = createImagenes({
    directorio: join(carpeta, 'imagenes'), guardado: { ancho: 800, alto: 800 }, sso: { authMiddleware: sinAcceso, requirePermission: () => sinAcceso }, logger: SILENCIO,
  });
  const e = await montar(t, { imagenes, comprobantes: { directorio: privada } });
  const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
  const cliente = await e.crearUsuario();
  const s = await e.preparar({ medioPago: await crearMedioPago(e.knex, { proveedor: 'manual' }) });
  const url = `/api/tienda/pedidos/${s.pedido.codigo}/comprobante`;
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  const subir = (cuerpo, tipo = 'application/pdf') => request(e.app).post(url).set(s.cabecera).set('Content-Type', tipo).send(cuerpo);
  const archivos = () => readdir(privada);

  assert.equal((await subir(Buffer.from('<html>no es un pdf</html>'))).status, 415);
  assert.equal((await subir(Buffer.from('%PDF-1.4 truncado'))).status, 415);
  assert.equal((await subir(Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)]))).status, 413);

  assert.equal((await subir(pdf)).status, 201);
  const [primero] = await archivos();
  assert.match(primero, /^[0-9a-f]{48}\.pdf$/);
  assert.equal((await e.leer(s)).pago.comprobante_archivo, primero);

  const detalle = (await request(e.app).get(`/api/tienda/admin/pedidos/${s.pedido.id}`).set(admin.cabeceras)).body.data;
  assert.equal(detalle.pagos[0].comprobante_pdf, true);
  assert.equal(detalle.pagos[0].comprobante_archivo, undefined);

  const descarga = `/api/tienda/admin/pedidos/${s.pedido.id}/pagos/${s.pago.id}/comprobante`;
  assert.equal((await request(e.app).get(descarga)).status, 401);
  assert.equal((await request(e.app).get(descarga).set(cliente.cabeceras)).status, 403);
  const res = await request(e.app).get(descarga).set(admin.cabeceras).buffer(true).parse((r, fin) => {
    const partes = [];
    r.on('data', (parte) => partes.push(parte));
    r.on('end', () => fin(null, Buffer.concat(partes)));
  });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, pdf);
  assert.match(res.headers['content-disposition'], /^attachment; filename="comprobante-\d+-1\.pdf"$/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');

  // Se decide por el contenido, aunque se declare como imagen.
  assert.equal((await subir(pdf, 'image/png')).status, 201);
  assert.equal((await archivos()).length, 1);
  assert.notEqual((await archivos())[0], primero);

  const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#fff' } }).png().toBuffer();
  assert.equal((await subir(png, 'image/png')).status, 201);
  assert.deepEqual(await archivos(), []);
  const { comprobante_imagen_id } = (await e.leer(s)).pago;
  assert.ok(comprobante_imagen_id);
  assert.equal((await request(e.app).get(descarga).set(admin.cabeceras)).status, 404);

  assert.equal((await subir(pdf)).status, 201);
  await assert.rejects(imagenes.obtener(comprobante_imagen_id));
  assert.equal((await e.leer(s)).pago.comprobante_imagen_id, null);

  assert.throws(() => e.tienda.estatico({ directorio: carpeta, trabajo: join(carpeta, 'trabajo') }), /comprobantes\.directorio/);
});

test('sin carpeta de comprobantes no se admite PDF', async (t) => {
  const e = await montar(t);
  const s = await e.preparar({ medioPago: await crearMedioPago(e.knex, { proveedor: 'manual' }) });
  const res = await request(e.app).post(`/api/tienda/pedidos/${s.pedido.codigo}/comprobante`)
    .set(s.cabecera).set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4\n%%EOF'));
  assert.equal(res.status, 501);
});

test('el simulador respeta la idempotencia', async () => {
  const app = crearSimuladorMercadoPago({ secretoWebhook: 'x', urlWebhook: 'http://127.0.0.1:1/x', logger: SILENCIO });
  const crear = (cuerpo, clave) => request(app).post('/v1/orders').set('Authorization', 'Bearer T').set('X-Idempotency-Key', clave).send(cuerpo);
  const cuerpo = { type: 'online', processing_mode: 'manual', total_amount: '10.00', external_reference: 'A-1', items: [{ title: 'x', quantity: 1, unit_price: '10.00' }] };
  const una = await crear(cuerpo, 'k1');
  assert.equal(una.status, 201);
  assert.equal((await crear(cuerpo, 'k1')).body.id, una.body.id);
  assert.equal((await crear({ ...cuerpo, external_reference: 'A-2' }, 'k1')).status, 409);
  assert.equal((await crear({ ...cuerpo, total_amount: '11.00' }, 'k2')).status, 400);
});

test('de punta a punta con el checkout: comprar, pagar en el simulador y confirmar', async (t) => {
  const e = await montar(t, { config: sinFacturacion });
  const { variantes: [v] } = await crearProducto(e.knex, { variantes: [{ stock_fisico: 3 }] });
  await e.knex('tienda_medios_pago').where({ id: e.medio.id }).del();
  await medioMp(e.knex);
  const compra = await comprar(e.app, await carritoCon(e.app, v.id), { medio_pago_codigo: 'mp' });
  assert.equal(compra.status, 201, JSON.stringify(compra.body));
  const { url_pago } = compra.body.data.pago;
  assert.match(url_pago, /\/checkout\/ORDSIM/);
  assert.equal((await request(e.simulador).post(`${new URL(url_pago).pathname}/aprobar`)).status, 303);
  await e.procesado();
  const pedido = await e.knex('tienda_pedidos').where({ codigo: compra.body.data.pedido.codigo }).first();
  assert.equal(pedido.estado, 'confirmado');
  assert.deepEqual(await variante(e.knex, v.id), { stock_fisico: 2, stock_reservado: 0 });
  assert.equal(e.eventosDe('pedido.confirmado').length, 1);
});

test('vencimiento: el pagado sin aviso se confirma, el impago expira y se anula la orden, sin respuesta espera', async (t) => {
  let adelanto = 0;
  const e = await montar(t, { reloj: () => new Date(Date.now() + adelanto) });
  const pagado = await e.preparar();
  const impago = await e.preparar();
  // Pago hecho cuyo aviso se perdió.
  Object.assign(e.simulador.simulador.ordenes.get(pagado.pago.orden_externa_id), { status: 'processed', status_detail: 'accredited', total_paid_amount: '2000.50' });
  adelanto = 2 * 3600000;
  e.red.caida = true;
  assert.deepEqual(await e.ctx.servicios.pedidos.expirarVencidos(), { expirados: 0 });
  e.red.caida = false;
  assert.deepEqual(await e.ctx.servicios.pedidos.expirarVencidos(), { expirados: 1 });
  await e.procesado();
  assert.equal((await e.leer(pagado)).pedido.estado, 'confirmado');
  const r = await e.leer(impago);
  assert.equal(r.pedido.estado, 'expirado');
  assert.equal(r.pago.estado, 'cancelado');
  assert.equal(r.variante.stock_reservado, 0);
  assert.equal(e.simulador.simulador.ordenes.get(impago.pago.orden_externa_id).status, 'canceled');
});
