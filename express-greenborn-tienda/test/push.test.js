import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createImagenes } from '@greenborn/express-greenborn-imagenes';
import { createNotificaciones, createPushSubscriptionsMigration } from '@greenborn/express-greenborn-notificaciones';
import { validarConfig } from '../src/config/validar.js';
import { configBase, crearEntorno, SILENCIO } from './util/app.js';
import { crearPedido } from './util/fabricas.js';

const webpush = createRequire(import.meta.resolve('@greenborn/express-greenborn-notificaciones'))('web-push');
const sharp = createRequire(import.meta.resolve('@greenborn/express-greenborn-imagenes'))('sharp');
const SUSCRIPCION = { endpoint: 'https://push.example.com/abc', keys: { p256dh: 'p', auth: 'a' } };

function fabrica(enviados) {
  return async ({ knex, sso }) => {
    await createPushSubscriptionsMigration({ userTable: 'user' }).up(knex);
    const real = createNotificaciones({
      knex, vapid: { ...webpush.generateVAPIDKeys(), subject: 'mailto:a@example.com' },
      authMiddleware: sso.authMiddleware, userField: 'user', logger: SILENCIO,
    });
    return { ...real, enviarPushAUsuario: async (usuarioId, payload) => { enviados.push({ usuarioId, payload }); return { enviados: 1, fallidos: 0 }; } };
  };
}

test('apagado por defecto: sin rutas', async () => {
  const e = await crearEntorno();
  try {
    const cliente = await e.crearUsuario({ roles: ['CLIENTE'] });
    assert.equal((await request(e.app).get('/api/tienda/mi/push/vapid-public-key').set(cliente.cabeceras)).status, 404);
  } finally {
    await e.cerrar();
  }
});

test('encendido sin adaptador o sin módulo PWA no arranca', () => {
  const enviarEmail = async () => {};
  assert.throws(() => validarConfig(configBase({ pwa: { push: true } }), { enviarEmail }), { codigo: 'CONFIG_INVALIDA' });
  const sinClaves = { router() {}, estaConfigurado: () => false, enviarPushAUsuario() {} };
  assert.throws(() => validarConfig(configBase({ pwa: { push: true } }), { enviarEmail, notificaciones: sinClaves }), /VAPID/);
  assert.throws(() => validarConfig(configBase({ modulos: { pwa: false }, pwa: { push: true } }), { enviarEmail }), /modulos\.pwa/);
});

test('suscripción del cliente y aviso del pedido sin datos personales', async (t) => {
  const directorio = await mkdtemp(join(tmpdir(), 'tienda-push-'));
  const imagenes = createImagenes({ directorio, guardado: { ancho: 600, alto: 600 }, logger: SILENCIO });
  const logo = await imagenes.guardar(await sharp({ create: { width: 32, height: 32, channels: 3, background: '#000' } }).png().toBuffer(), { acceso: 'publico' });
  const enviados = [];
  const e = await crearEntorno({
    imagenes,
    notificaciones: fabrica(enviados),
    config: { marca: { logoImagenId: logo.id }, pwa: { activa: true, push: true } },
  });
  t.after(async () => {
    await e.cerrar();
    await rm(directorio, { recursive: true, force: true });
  });
  const cliente = await e.crearUsuario({ roles: ['CLIENTE'] });
  const url = '/api/tienda/mi/push';
  assert.equal((await request(e.app).post(`${url}/suscripcion`).send(SUSCRIPCION)).status, 401);
  assert.equal((await request(e.app).post(`${url}/prueba`).set(cliente.cabeceras)).status, 404);
  assert.equal((await request(e.app).post(`${url}/Prueba/`).set(cliente.cabeceras)).status, 404);
  for (const endpoint of ['http://push.example.com/a', 'https://localhost/a', 'https://127.0.0.1/a']) {
    assert.equal((await request(e.app).post(`${url}/suscripcion`).set(cliente.cabeceras).send({ ...SUSCRIPCION, endpoint })).status, 400, endpoint);
  }
  const alta = await request(e.app).post(`${url}/suscripcion`).set(cliente.cabeceras).send(SUSCRIPCION);
  assert.equal(alta.body.status, true, JSON.stringify(alta.body));
  assert.equal((await e.knex('push_subscriptions').first()).usuario_id, cliente.id);
  assert.equal((await request(e.app).get('/api/tienda/config')).body.data.pwa.push, true);

  const pedido = await crearPedido(e.knex, { usuario_id: cliente.id, codigo: 'ABC123' });
  await e.ctx.eventos.emitir('pedido.enviado', { pedido_id: pedido.id, codigo: pedido.codigo });
  // El envío no se espera al emitir.
  for (let i = 0; enviados.length === 0 && i < 100; i += 1) await new Promise((resolver) => setTimeout(resolver, 10));
  assert.deepEqual(enviados, [{ usuarioId: cliente.id, payload: { titulo: 'Tienda de prueba', mensaje: 'Tu pedido ABC123 fue enviado' } }]);

  const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
  await request(e.app).put('/api/tienda/admin/configuracion/pwa.activa').set(admin.cabeceras).send({ valor: false });
  assert.equal((await request(e.app).get(`${url}/vapid-public-key`).set(cliente.cabeceras)).status, 404);
  assert.equal((await request(e.app).delete(`${url}/suscripcion`).set(cliente.cabeceras).send(SUSCRIPCION)).body.status, true);
  assert.equal((await e.knex('push_subscriptions')).length, 0);
});
