import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import express from 'express';
import knexFactory from 'knex';
import {
  verificarFirma, crearReceptorNotificaciones, MercadoPagoClient, createMercadoPago,
  MIGRACIONES_NOTIFICACIONES,
} from '../src/index.js';

const V1_VECTOR = '1c6fe30d443a360e6cb186268d717a6f190f398dbd4a343f1f6f3c68111221d2';
const SECRETO = 'secreto-de-prueba';
const ORDEN = 'ORD01JQ4S4KY8HWQ6NA5PXB65B3D3';
const REQUEST_ID = 'bb56a2f1-6aae-46ac-982e-9dcd3581d08e';
const silencioso = { info() {}, warn() {}, error() {}, debug() {}, log() {} };

function firmar(dataId, requestId, ts, secreto = SECRETO) {
  const v1 = createHmac('sha256', secreto).update(`id:${dataId};request-id:${requestId};ts:${ts};`).digest('hex');
  return `ts=${ts},v1=${v1}`;
}

test('verificarFirma: vector de prueba', () => {
  const base = { xRequestId: REQUEST_ID, dataId: ORDEN, secreto: SECRETO };
  assert.deepEqual(verificarFirma({ ...base, xSignature: `ts=1742505638683,v1=${V1_VECTOR}` }), { valida: true });
});

test('verificarFirma: válida (data.id tal cual), alterada, ausente y mal formada', () => {
  const base = { xRequestId: REQUEST_ID, dataId: ORDEN, secreto: SECRETO };
  const buena = firmar(ORDEN, REQUEST_ID, '1742505638');
  assert.equal(verificarFirma({ ...base, xSignature: buena }).valida, true);
  assert.equal(verificarFirma({ ...base, xSignature: buena, dataId: 'ORD02' }).motivo, 'firma_invalida');
  assert.equal(verificarFirma({ ...base, xSignature: buena, secreto: 'otro' }).motivo, 'firma_invalida');
  assert.equal(verificarFirma(base).motivo, 'firma_ausente');
  assert.equal(verificarFirma({ ...base, xSignature: 'ts=1,v1=abc' }).motivo, 'firma_mal_formada');
  assert.throws(() => verificarFirma({ ...base, secreto: '' }), /secreto/);
});

test('verificarFirma: tolerancia con ts en segundos y en milisegundos', () => {
  const base = { xRequestId: REQUEST_ID, dataId: '1', secreto: SECRETO, toleranciaMs: 60000 };
  for (const ts of [String(Math.floor(Date.now() / 1000)), String(Date.now())]) {
    assert.equal(verificarFirma({ ...base, xSignature: firmar('1', REQUEST_ID, ts) }).valida, true);
  }
  assert.equal(verificarFirma({ ...base, xSignature: firmar('1', REQUEST_ID, '1000') }).motivo, 'fuera_de_tolerancia');
});

async function escuchar(manejador) {
  const servidor = createServer(manejador);
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${servidor.address().port}`, cerrar: () => new Promise((r) => servidor.close(r)) };
}

async function montar(t, { procesar, ...extra } = {}) {
  const db = knexFactory({ client: 'better-sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true });
  await db.migrate.latest({ directory: MIGRACIONES_NOTIFICACIONES, tableName: 'knex_migrations_mp' });
  const procesadas = [];
  const receptor = crearReceptorNotificaciones({
    knex: db,
    secreto: SECRETO,
    logger: silencioso,
    procesar: procesar === undefined ? (n) => { procesadas.push(n); } : procesar,
    ...extra,
  });
  const app = express();
  app.use('/hook', receptor.router);
  const servidor = await escuchar(app);
  t.after(async () => {
    await receptor.detener();
    await servidor.cerrar();
    await db.destroy();
  });
  const enviar = async (cuerpo, { firma, requestId = REQUEST_ID, consulta = `data.id=${ORDEN}&type=order` } = {}) => {
    const headers = { 'content-type': 'application/json', 'x-request-id': requestId };
    const cabecera = firma === undefined ? firmar(ORDEN.toLowerCase(), requestId, '1742505638') : firma;
    if (cabecera !== null) headers['x-signature'] = cabecera;
    const r = await fetch(`${servidor.url}/hook?${consulta}`, { method: 'POST', headers, body: JSON.stringify(cuerpo) });
    await receptor.procesarPendientes();
    return { status: r.status, body: await r.json() };
  };
  const filas = () => db('mp_notificaciones').orderBy('id');
  return { db, receptor, enviar, filas, procesadas };
}

const AVISO = { action: 'order.created', type: 'order', date_created: '2026-12-25T10:00:00Z', data: { id: ORDEN } };

test('receptor: firma válida guarda, responde 200 y procesa', async (t) => {
  const { enviar, filas, procesadas } = await montar(t);
  const r = await enviar(AVISO);
  assert.equal(r.status, 200);
  assert.equal(procesadas.length, 1);
  assert.equal(procesadas[0].recursoId, ORDEN);
  assert.equal(procesadas[0].accion, 'order.created');
  const [fila] = await filas();
  assert.equal(fila.estado, 'procesada');
  assert.ok(fila.procesada_en);
});

test('receptor: firma alterada o ausente responde 401 y no guarda', async (t) => {
  const { enviar, filas, procesadas } = await montar(t);
  assert.equal((await enviar(AVISO, { firma: firmar('otro', REQUEST_ID, '1') })).status, 401);
  assert.equal((await enviar(AVISO, { firma: null })).status, 401);
  assert.equal((await filas()).length, 0);
  assert.equal(procesadas.length, 0);
});

test('receptor: sin type responde 400', async (t) => {
  const { enviar } = await montar(t);
  assert.equal((await enviar(AVISO, { consulta: `data.id=${ORDEN}` })).status, 400);
});

test('receptor: aviso repetido no duplica, aunque cambie el request-id', async (t) => {
  const { enviar, filas, procesadas } = await montar(t);
  await enviar(AVISO);
  const repetido = await enviar(AVISO, { requestId: 'otro-request' });
  assert.equal(repetido.status, 200);
  assert.equal(repetido.body.duplicada, true);
  assert.equal((await filas()).length, 1);
  assert.equal(procesadas.length, 1);
});

test('receptor: created y updated del mismo recurso se procesan ambos', async (t) => {
  const { enviar, procesadas } = await montar(t);
  await enviar({ action: 'payment.created', data: { id: ORDEN } });
  await enviar({ action: 'payment.updated', data: { id: ORDEN } });
  assert.deepEqual(procesadas.map((n) => n.accion), ['payment.created', 'payment.updated']);
});

test('receptor: un fallo se reintenta hasta procesarse', async (t) => {
  let llamadas = 0;
  const { enviar, filas, receptor } = await montar(t, {
    esperaBaseMs: 0,
    procesar: () => { llamadas += 1; if (llamadas === 1) throw new Error('caída temporal'); },
  });
  await enviar(AVISO);
  await receptor.procesarPendientes();
  const [fila] = await filas();
  assert.equal(llamadas, 2);
  assert.equal(fila.estado, 'procesada');
  assert.equal(fila.intentos, 2);
});

test('receptor: respeta la espera, marca fallida al máximo y el reenvío la revive', async (t) => {
  let fallar = true;
  const { enviar, filas, receptor, db } = await montar(t, {
    maxIntentos: 2,
    procesar: () => { if (fallar) throw new Error('sin servicio'); },
  });
  await enviar(AVISO);
  assert.equal(await receptor.procesarPendientes(), 0);
  await db('mp_notificaciones').update({ proximo_intento_en: 0 });
  await receptor.procesarPendientes();
  let [fila] = await filas();
  assert.equal(fila.estado, 'fallida');
  assert.equal(fila.ultimo_error, 'sin servicio');
  fallar = false;
  await enviar(AVISO);
  [fila] = await filas();
  assert.equal(fila.estado, 'procesada');
});

test('receptor: iniciar reintenta solo', async (t) => {
  let llamadas = 0;
  const { enviar, receptor } = await montar(t, {
    esperaBaseMs: 20,
    intervaloMs: 10,
    procesar: () => { llamadas += 1; if (llamadas === 1) throw new Error('x'); },
  });
  receptor.iniciar();
  await enviar(AVISO);
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(llamadas, 2);
});

test('receptor: si no puede guardar responde 500', async (t) => {
  const { enviar, db, receptor } = await montar(t);
  await db.schema.dropTable('mp_notificaciones');
  receptor.procesarPendientes = async () => 0;
  const res = { codigo: 0, status(c) { this.codigo = c; return this; }, json() { return this; } };
  await receptor.handler({
    query: { 'data.id': '1', type: 'order' },
    headers: { 'x-request-id': 'r', 'x-signature': firmar('1', 'r', '1') },
    body: {},
  }, res);
  assert.equal(res.codigo, 500);
});

test('receptor: exige sus dependencias', () => {
  assert.throws(() => crearReceptorNotificaciones({ knex: {}, procesar() {}, logger: silencioso }), /secreto/);
  assert.throws(() => crearReceptorNotificaciones({ knex: {}, secreto: 's', logger: silencioso }), /procesar/);
  assert.throws(() => crearReceptorNotificaciones({ knex: {}, secreto: 's', procesar() {} }), /logger/);
});

test('client: órdenes contra una base URL inyectada, con clave de idempotencia', async (t) => {
  const pedidos = [];
  const servidor = await escuchar((req, res) => {
    let cuerpo = '';
    req.on('data', (c) => { cuerpo += c; });
    req.on('end', () => {
      pedidos.push({ metodo: req.method, url: req.url, clave: req.headers['x-idempotency-key'], auth: req.headers.authorization, cuerpo });
      res.writeHead(201, { 'content-type': 'application/json' });
      res.end('{"id":"ORD1"}');
    });
  });
  t.after(() => servidor.cerrar());
  const client = new MercadoPagoClient({ baseUrl: servidor.url, accessToken: 'TEST-1' });

  assert.deepEqual(await client.crearOrden({ type: 'online' }, 'k1'), { id: 'ORD1' });
  await client.cancelarOrden('ORD1', 'k2');
  await client.reembolsarOrden('ORD1', null, 'k3');
  await client.reembolsarOrden('ORD1', { transactions: [{ id: 'PAY1', amount: '10.00' }] }, 'k4');

  assert.deepEqual(pedidos.map((p) => [p.metodo, p.url, p.clave]), [
    ['POST', '/v1/orders', 'k1'],
    ['POST', '/v1/orders/ORD1/cancel', 'k2'],
    ['POST', '/v1/orders/ORD1/refund', 'k3'],
    ['POST', '/v1/orders/ORD1/refund', 'k4'],
  ]);
  assert.equal(pedidos[0].auth, 'Bearer TEST-1');
  assert.equal(pedidos[2].cuerpo, '');
  assert.match(pedidos[3].cuerpo, /PAY1/);
  await assert.rejects(client.crearOrden({}), /claveIdempotencia/);
  await assert.rejects(client.cancelarOrden('', 'k'), /id/);
});

test('webhook anterior en SQLite: inserta una vez y reconoce el duplicado', async (t) => {
  const db = knexFactory({ client: 'better-sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true });
  t.after(() => db.destroy());
  await db.migrate.latest({ directory: new URL('../migrations', import.meta.url).pathname });
  let avisos = 0;
  const mp = createMercadoPago({ knex: db, accessToken: 'TEST-1', logger: silencioso, onNewWebhook: () => { avisos += 1; } });
  for (let i = 0; i < 2; i += 1) {
    const res = { codigo: 200, status(c) { this.codigo = c; return this; }, json() { return this; } };
    await mp.webhookHandler({ body: { id: '5', data: { id: '5', status: 'approved' } } }, res);
    assert.equal(res.codigo, 200);
  }
  await new Promise((r) => setImmediate(r));
  assert.equal(avisos, 1);
  assert.equal((await db('evento_mercado_pago')).length, 1);
});

test('dist: ESM y CJS exponen la ruta de la migración', async (t) => {
  if (!existsSync(new URL('../dist/index.cjs', import.meta.url))) return t.skip('sin compilar');
  const cjs = createRequire(import.meta.url)('../dist/index.cjs');
  const esm = await import('../dist/index.js');
  assert.equal(cjs.MIGRACIONES_NOTIFICACIONES, MIGRACIONES_NOTIFICACIONES);
  assert.equal(esm.MIGRACIONES_NOTIFICACIONES, MIGRACIONES_NOTIFICACIONES);
  return undefined;
});
