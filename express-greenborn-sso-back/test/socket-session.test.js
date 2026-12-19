import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { io as createClient } from 'socket.io-client';
import { createSsoAuth } from '../src/index.js';
import { createSsoSocket } from '../src/socket.js';
import { createFakeKnex } from './helpers/fakeKnex.js';

const SSO_USER = { email: 'sso@greenborn.com.ar', name: 'SSO User' };

function ssoClient() {
  return {
    verifyToken: async () => ({ data: { success: true, data: { valid: true, user: SSO_USER } } }),
    extendSession: async (token) => ({ data: { success: true, data: { bearer_token: token, user: SSO_USER } } }),
    logout: async () => ({ data: { success: true } }),
  };
}

function baseStore() {
  return {
    user: [
      { id: 1, username: 'a', email: 'a@x.com', role_id: 3, profile_id: 1, status: 1, suspended_at: null },
      { id: 2, username: 'b', email: 'b@x.com', role_id: 3, profile_id: 2, status: 1, suspended_at: null },
      { id: 3, username: 'c', email: 'sso@greenborn.com.ar', role_id: 3, profile_id: 3, status: 1, suspended_at: null },
    ],
    user_tokens: [
      { id: 1, user_id: 1, token: 'tok-a1', is_active: true, expires_at: null, last_used_at: null },
      { id: 2, user_id: 1, token: 'tok-a2', is_active: true, expires_at: null, last_used_at: null },
      { id: 3, user_id: 2, token: 'tok-b', is_active: true, expires_at: null, last_used_at: null },
    ],
    profile: [{ id: 1, name: 'A', last_name: '' }, { id: 2, name: 'B', last_name: '' }, { id: 3, name: 'C', last_name: '' }],
  };
}

const quiet = { error: () => {}, warn: () => {}, log: () => {} };
const opened = [];

async function build({ store = baseStore(), options = {}, socketOptions = {}, app = false, wrapKnex } = {}) {
  const base = createFakeKnex(structuredClone(store));
  const knex = wrapKnex ? wrapKnex(base) : base;
  const sso = createSsoAuth({
    knex, ssoClient: ssoClient(), defaultRoleId: 3, logger: quiet,
    suspension: { field: 'suspended_at', onSuspended: () => ({ contacto: 'admin@x.com' }) },
    isUserAdmin: () => true,
    ...options,
  });
  let httpServer;
  if (app) {
    const a = express();
    a.use(express.json());
    a.use(sso.router);
    httpServer = http.createServer(a);
  } else {
    httpServer = http.createServer();
  }
  const manager = sso.attachSocket(httpServer, socketOptions);
  await new Promise((r) => httpServer.listen(0, r));
  const url = `http://localhost:${httpServer.address().port}`;
  const ctx = { httpServer, manager, sso, knex, url };
  opened.push(ctx);
  return ctx;
}

function connect(url, auth) {
  return new Promise((resolve, reject) => {
    const client = createClient(url, { auth, reconnection: false, transports: ['websocket'], forceNew: true });
    opened.push({ client });
    client.on('connect', () => resolve(client));
    client.on('connect_error', reject);
  });
}

const waitDisconnect = (client) => new Promise((r) => (client.connected ? client.once('disconnect', r) : r()));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test.afterEach(() => {
  for (const o of opened.splice(0)) {
    if (o.client) o.client.close();
    else { o.manager.close(); o.httpServer.close(); }
  }
});

test('handshake: suspendido por token local se rechaza con ACCOUNT_SUSPENDED y datos extra', async () => {
  const store = baseStore();
  store.user[0].suspended_at = new Date();
  const { url } = await build({ store });
  await assert.rejects(connect(url, { token: 'tok-a1' }), (err) => {
    assert.match(err.message, /^unauthorized: /);
    assert.equal(err.data.code, 'ACCOUNT_SUSPENDED');
    assert.equal(err.data.contacto, 'admin@x.com');
    return true;
  });
});

test('handshake: suspendido por SSO se rechaza con ACCOUNT_SUSPENDED', async () => {
  const store = baseStore();
  store.user[2].suspended_at = new Date();
  const { url } = await build({ store });
  await assert.rejects(connect(url, { token: 'sso-tok', unique_id: 'req_1' }), (err) => {
    assert.match(err.message, /^unauthorized: /);
    assert.equal(err.data.code, 'ACCOUNT_SUSPENDED');
    assert.equal(err.data.contacto, 'admin@x.com');
    return true;
  });
});

test('handshake: suspendido no suma intentos fallidos al rate limit', async () => {
  const store = baseStore();
  store.user[0].suspended_at = new Date();
  const { url } = await build({ store, options: { rateLimit: { maxAttempts: 2 } } });
  for (let i = 0; i < 5; i++) {
    await assert.rejects(connect(url, { token: 'tok-a1' }), (err) => err.data?.code === 'ACCOUNT_SUSPENDED');
  }
  const c = await connect(url, { token: 'tok-b' });
  assert.ok(c.connected);
});

test('handshake: usuario activo conecta con suspension activa, y sin la opción también', async () => {
  const { url } = await build();
  assert.ok((await connect(url, { token: 'tok-a1' })).connected);
  assert.ok((await connect(url, { token: 'sso-tok', unique_id: 'req_1' })).connected);

  const store = baseStore();
  store.user[0].suspended_at = new Date();
  const b = await build({ store, options: { suspension: null } });
  assert.ok((await connect(b.url, { token: 'tok-a1' })).connected);
});

test('handshake: si getSuspension falla se rechaza la conexión', async () => {
  const { url } = await build({ options: { suspension: { field: 'suspended_at', onSuspended: () => { throw new Error('boom'); } } } });
  const store = baseStore();
  store.user[0].suspended_at = new Date();
  const b = await build({ store, options: { suspension: { field: 'suspended_at', onSuspended: () => { throw new Error('boom'); } } } });
  await assert.rejects(connect(b.url, { token: 'tok-a1' }), /unauthorized/);
  assert.ok((await connect(url, { token: 'tok-a1' })).connected);
});

test('handshake: usuario SSO resuelto nulo no conecta', async () => {
  const real = createSsoAuth({ knex: createFakeKnex(baseStore()), ssoClient: ssoClient(), logger: quiet, suspension: true });
  const httpServer = http.createServer();
  const manager = createSsoSocket({ sso: { ...real, resolveSsoSession: async () => null }, httpServer });
  await new Promise((r) => httpServer.listen(0, r));
  opened.push({ httpServer, manager });
  await assert.rejects(connect(`http://localhost:${httpServer.address().port}`, { token: 'x', unique_id: 'u1' }), /^Error: unauthorized: /);
});

test('suspendUser corta todos los sockets del usuario y no los de otros', async () => {
  const { url, sso } = await build();
  const a1 = await connect(url, { token: 'tok-a1' });
  const a2 = await connect(url, { token: 'tok-a2' });
  const b = await connect(url, { token: 'tok-b' });
  const avisos = [];
  a1.on('session:revoked', (m) => avisos.push(m));
  await sso.suspendUser(1, { actorId: 2 });
  await Promise.all([waitDisconnect(a1), waitDisconnect(a2)]);
  assert.equal(a1.connected, false);
  assert.equal(a2.connected, false);
  assert.equal(b.connected, true);
  assert.equal(avisos[0]?.code, 'ACCOUNT_SUSPENDED');
});

test('deleteUser corta los sockets del usuario eliminado', async () => {
  const { url, sso } = await build();
  const a1 = await connect(url, { token: 'tok-a1' });
  const b = await connect(url, { token: 'tok-b' });
  await sso.deleteUser(1, { actorId: 2 });
  await waitDisconnect(a1);
  assert.equal(a1.connected, false);
  assert.equal(b.connected, true);
});

test('suspendUser que falla en la base no corta sockets', async () => {
  const { url, sso } = await build();
  const a1 = await connect(url, { token: 'tok-a1' });
  await assert.rejects(sso.suspendUser(1, { actorId: 1 }), /propia cuenta/);
  await wait(100);
  assert.equal(a1.connected, true);
});

test('POST /logout corta solo los sockets de ese token', async () => {
  const { url, manager } = await build({ app: true });
  const a1 = await connect(url, { token: 'tok-a1' });
  const a2 = await connect(url, { token: 'tok-a2' });
  const res = await fetch(`${url}/logout`, { method: 'POST', headers: { Authorization: 'Bearer tok-a1' } });
  assert.equal(res.status, 200);
  await waitDisconnect(a1);
  assert.equal(a1.connected, false);
  assert.equal(a2.connected, true);
  assert.ok(manager);
});

test('disconnectUser / disconnectToken sin socket adjunto no hacen nada', async () => {
  const sso = createSsoAuth({ knex: createFakeKnex(baseStore()), ssoClient: ssoClient(), logger: quiet });
  assert.equal(sso.disconnectUser(1), 0);
  assert.equal(sso.disconnectToken('x'), 0);
});

test('disconnectUser con dos attachSocket y close() quita el manager', async () => {
  const knex = createFakeKnex(baseStore());
  const sso = createSsoAuth({ knex, ssoClient: ssoClient(), logger: quiet });
  const s1 = http.createServer(); const s2 = http.createServer();
  const m1 = sso.attachSocket(s1); const m2 = sso.attachSocket(s2);
  await Promise.all([new Promise((r) => s1.listen(0, r)), new Promise((r) => s2.listen(0, r))]);
  const c1 = await connect(`http://localhost:${s1.address().port}`, { token: 'tok-a1' });
  const c2 = await connect(`http://localhost:${s2.address().port}`, { token: 'tok-a1' });
  assert.equal(sso.disconnectUser(1), 2);
  await Promise.all([waitDisconnect(c1), waitDisconnect(c2)]);
  assert.equal(m1.disconnectUser(1), 0);
  m1.close();
  assert.equal(sso.disconnectToken('tok-a1'), 0);
  m2.close();
  s1.close(); s2.close();
});

test('PK personalizada: se identifica con tables.userPkField y también con id', async () => {
  const store = {
    usuarios: [{ id_usuario: 7, id: 7, username: 'a', suspended_at: null }, { id_usuario: 8, id: 8, username: 'b', suspended_at: null }],
    user_tokens: [{ id: 1, user_id: 7, token: 'p7', is_active: true, expires_at: null }, { id: 2, user_id: 8, token: 'p8', is_active: true, expires_at: null }],
    profile: [],
  };
  const { url, sso } = await build({ store, options: { tables: { user: 'usuarios', userPkField: 'id_usuario' } } });
  const c7 = await connect(url, { token: 'p7' });
  const c8 = await connect(url, { token: 'p8' });
  assert.equal(sso.disconnectUser('7'), 1);
  await waitDisconnect(c7);
  assert.equal(c7.connected, false);
  assert.equal(c8.connected, true);
});

test('carrera: suspensión durante el handshake no deja el socket conectado', async () => {
  const store = baseStore();
  let ready;
  const gate = new Promise((r) => { ready = r; });
  let entered;
  const inGetSusp = new Promise((r) => { entered = r; });
  const { url, sso, knex } = await build({
    store,
    options: { suspension: { field: 'suspended_at', onSuspended: async () => ({}) } },
  });
  // Se simula la suspensión escribiendo en la base entre la lectura del usuario y el fin del handshake
  const original = sso.getSuspension;
  let first = true;
  sso.getSuspension = async (u) => {
    const r = await original(u);
    if (first) { first = false; entered(); await gate; }
    return r;
  };
  const p = connect(url, { token: 'tok-a1' }).then((c) => c, (e) => e);
  await inGetSusp;
  await sso.suspendUser(1, { actorId: 2 });
  ready();
  const c = await p;
  if (c.connected) await waitDisconnect(c);
  assert.ok(!c.connected, 'no debe quedar conectado');
  assert.ok(knex);
});

test('revalidación periódica: corta sockets suspendidos directo en la base y tokens revocados', async () => {
  const { url, knex } = await build({ socketOptions: { revalidateMs: 50 } });
  const a1 = await connect(url, { token: 'tok-a1' });
  const a2 = await connect(url, { token: 'tok-a2' });
  const b = await connect(url, { token: 'tok-b' });
  await knex('user').where({ id: 1 }).update({ suspended_at: new Date() });
  await knex('user_tokens').where({ token: 'tok-b' }).update({ is_active: false });
  await Promise.all([waitDisconnect(a1), waitDisconnect(a2), waitDisconnect(b)]);
  assert.equal(a1.connected, false);
  assert.equal(b.connected, false);
});

test('revalidación: un error de base no desconecta y se registra', async () => {
  const errores = [];
  let roto = false;
  const { url } = await build({
    socketOptions: { revalidateMs: 30 },
    options: { logger: { ...quiet, error: (m) => errores.push(m) } },
    wrapKnex: (base) => new Proxy(base, { apply: (t, th, args) => { if (roto) throw new Error('db caída'); return t(...args); } }),
  });
  const a = await connect(url, { token: 'tok-a1' });
  roto = true;
  await wait(150);
  assert.equal(a.connected, true);
  assert.ok(errores.some((m) => /db caída/.test(m)));
  assert.ok(!errores.some((m) => m.includes('tok-a1')));
});
