// Regresiones de ANALISIS_SEGURIDAD_SSO.md: SSO-005 a SSO-008.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import knexFactory from 'knex';
import { createSsoAuth } from '../src/index.js';
import { createFakeKnex } from './helpers/fakeKnex.js';

const silent = { error: () => {}, warn: () => {}, log: () => {} };
const SSO_USER = { id: 77, email: 'sso@x.com', name: 'Sso' };

function ssoError(status, body) {
  const err = new Error(`SSO ${status}`);
  err.response = { status, data: body };
  return err;
}

const run = (value) => {
  if (value instanceof Error) throw value;
  return value;
};

// state.verify / state.extend: respuesta completa del SSO o un Error
function fakeSsoClient(state) {
  return {
    verifyToken: async () => run(state.verify),
    extendSession: async () => run(state.extend),
    logout: async () => ({ data: { success: true } }),
  };
}

const VERIFY_OK = { data: { success: true, data: { valid: true, user: SSO_USER } } };
const extendOk = (token) => ({ data: { success: true, data: { bearer_token: token, user: SSO_USER } } });

function buildCached(options = {}) {
  const state = { verify: VERIFY_OK, extend: extendOk('tok') };
  const knex = createFakeKnex({ user: [], profile: [], user_tokens: [] });
  const sso = createSsoAuth({ knex, ssoClient: fakeSsoClient(state), logger: silent, ...options });
  const app = express();
  app.get('/p', sso.authMiddleware, (req, res) => res.json({ ok: true }));
  const get = () => request(app).get('/p?unique_id=u1').set('Authorization', 'Bearer tok');
  return { state, get, sso };
}

// ---- SSO-005 ----

const RECHAZOS = {
  '200 con success: false': { data: { success: false, error: 'SESSION_NOT_FOUND' } },
  '200 con success: false sin código': { data: { success: false } },
  '404 SESSION_NOT_FOUND': ssoError(404, { error: 'SESSION_NOT_FOUND' }),
  '400 sin código': ssoError(400, {}),
  '410': ssoError(410, { error: 'GONE' }),
  '500 con require_reauth': ssoError(500, { require_reauth: true }),
};

for (const [nombre, extend] of Object.entries(RECHAZOS)) {
  test(`SSO-005: caché y extend ${nombre} → 401 con require_reauth`, async () => {
    const { state, get } = buildCached();
    assert.equal((await get()).status, 200);
    state.extend = extend;
    state.verify = ssoError(503, {});
    const res = await get();
    assert.equal(res.status, 401);
    assert.equal(res.body.require_reauth, true);
    // La entrada se descartó: ya no hay datos cacheados con los que entrar
    assert.notEqual((await get()).status, 200);
  });
}

for (const status of [408, 429, 500, 502]) {
  test(`SSO-005: extend ${status} es transitorio y mantiene el acceso`, async () => {
    const { state, get } = buildCached();
    await get();
    state.extend = ssoError(status, {});
    assert.equal((await get()).status, 200);
  });
}

test('SSO-005: con cacheStaleMaxMs, con el SSO caído se acepta solo dentro del plazo', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const { state, get } = buildCached({ cacheStaleMaxMs: 60_000 });
  assert.equal((await get()).status, 200);
  state.extend = new Error('ECONNREFUSED');
  state.verify = new Error('ECONNREFUSED');

  t.mock.timers.tick(40_000);
  assert.equal((await get()).status, 200);
  t.mock.timers.tick(40_000);
  // El acceso anterior no renovó el plazo
  assert.equal((await get()).status, 500);

  // Al volver el SSO se valida de nuevo, sin haber cerrado la sesión
  state.verify = VERIFY_OK;
  assert.equal((await get()).status, 200);
  state.verify = new Error('ECONNREFUSED');
  assert.equal((await get()).status, 200);
});

test('SSO-005: sin cacheStaleMaxMs no hay plazo máximo (comportamiento por defecto)', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const { state, get } = buildCached();
  await get();
  state.extend = new Error('ECONNREFUSED');
  t.mock.timers.tick(3_600_000);
  assert.equal((await get()).status, 200);
});

test('SSO-005: cacheStaleMaxMs inválido lanza error', () => {
  for (const cacheStaleMaxMs of [-1, '60000', NaN]) {
    assert.throws(() => buildCached({ cacheStaleMaxMs }), /cacheStaleMaxMs/);
  }
});

// ---- SSO-006 ----

function rbacStore() {
  return {
    user: [],
    profile: [],
    user_tokens: [],
    roles: [{ id: 1, nombre: 'ADMIN' }, { id: 3, nombre: 'usuario' }],
    usuarios_roles: [],
    roles_permisos: [],
    permisos: [],
  };
}

function buildRbac(options = {}) {
  const store = rbacStore();
  const sso = createSsoAuth({
    knex: createFakeKnex(store),
    rbac: true,
    adminRoles: ['ADMIN'],
    ssoRoleMap: { 'sso@x.com': 1 },
    logger: silent,
    ...options,
  });
  return { sso, store };
}

test('SSO-006: con roleSync "on-create" el rol se asigna al crear y no reaparece al quitarlo', async () => {
  const { sso, store } = buildRbac({ roleSync: 'on-create' });
  const creado = await sso.syncSsoUser(SSO_USER);
  assert.deepEqual(creado.roles, ['ADMIN']);

  store.usuarios_roles.length = 0;
  const despues = await sso.syncSsoUser(SSO_USER);
  assert.deepEqual(despues.roles, []);
  assert.equal(store.usuarios_roles.length, 0);
});

test('SSO-006: por defecto el rol del mapa se vuelve a asignar (comportamiento actual)', async () => {
  const { sso, store } = buildRbac();
  await sso.syncSsoUser(SSO_USER);
  store.usuarios_roles.length = 0;
  assert.deepEqual((await sso.syncSsoUser(SSO_USER)).roles, ['ADMIN']);
});

test('SSO-006: roleSync inválido lanza error', () => {
  assert.throws(() => buildRbac({ roleSync: 'oncreate' }), /roleSync/);
});

// ---- SSO-007 ----

test('SSO-007: con autoProvision false un usuario eliminado recibe 403 y no se inserta nada', async () => {
  const store = {
    user: [{ id: 1, email: 'admin@x.com' }, { id: 2, email: 'sso@x.com' }],
    profile: [],
    user_tokens: [{ id: 1, user_id: 2, token: 'local', is_active: true }],
  };
  const sso = createSsoAuth({
    knex: createFakeKnex(store),
    ssoClient: fakeSsoClient({ verify: VERIFY_OK, extend: extendOk('tok') }),
    isUserAdmin: () => true,
    autoProvision: false,
    logger: silent,
  });
  const app = express();
  app.use('/u', sso.router);
  app.get('/p', sso.authMiddleware, (req, res) => res.json({ ok: true }));
  app.get('/o', sso.authMiddlewareOptional, (req, res) => res.json({ user: req.user ? req.user : null }));
  const get = (path) => request(app).get(`${path}?unique_id=u1`).set('Authorization', 'Bearer tok');

  assert.equal((await get('/p')).status, 200);
  await sso.deleteUser(2, { actorId: 1 });
  assert.equal(store.user_tokens[0].is_active, false);

  const res = await get('/p');
  assert.equal(res.status, 403);
  assert.equal(res.body.error, 'SSO_USER_NOT_LINKED');
  assert.equal((await get('/o')).body.user, null);
  const reg = await request(app).post('/u/register?unique_id=u1').set('Authorization', 'Bearer tok');
  assert.equal(reg.status, 403);
  assert.equal(store.user.length, 1);
  assert.equal(store.profile.length, 0);
});

test('SSO-007: con autoProvision false no se llama a createUserFromSso ni ssoIdLink.createUser sin usuario', async () => {
  let llamadas = 0;
  const crear = async () => { llamadas += 1; return { id: 9 }; };
  const store = { user: [{ id: 1, email: 'ya@x.com' }] };
  const sso = createSsoAuth({
    knex: createFakeKnex(store),
    autoProvision: false,
    createUserFromSso: crear,
    ssoIdLink: { createUser: crear },
    logger: silent,
  });
  await assert.rejects(() => sso.syncSsoUser(SSO_USER), { code: 'SSO_USER_NOT_LINKED' });
  await assert.rejects(() => sso.syncSsoUser({ id: 55 }), { code: 'SSO_USER_NOT_LINKED' });
  assert.equal(llamadas, 0);
  await sso.syncSsoUser({ email: 'ya@x.com' });
  assert.equal(llamadas, 1);
});

test('SSO-007: autoProvision no booleano lanza error', () => {
  assert.throws(() => createSsoAuth({ knex: createFakeKnex(), autoProvision: 'false' }), /autoProvision/);
});

async function sqliteDb({ withTokens }) {
  const knex = knexFactory({ client: 'better-sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true });
  await knex.schema.createTable('user', (t) => { t.increments('id'); t.string('email'); });
  if (withTokens) {
    await knex.schema.createTable('user_tokens', (t) => {
      t.increments('id'); t.integer('user_id'); t.string('token'); t.boolean('is_active');
    });
  }
  await knex('user').insert([{ id: 1, email: 'admin@x.com' }, { id: 2, email: 'b@x.com' }]);
  return knex;
}

test('SSO-007: deleteUser sin tabla de tokens sigue borrando (sqlite real)', async () => {
  const knex = await sqliteDb({ withTokens: false });
  const sso = createSsoAuth({ knex, isUserAdmin: () => true, logger: silent });
  await sso.deleteUser(2, { actorId: 1 });
  assert.equal(await knex('user').where({ id: 2 }).first(), undefined);
  await knex.destroy();
});

test('SSO-007: deleteUser es atómico: si falla el borrado, los tokens no cambian (sqlite real)', async () => {
  const knex = await sqliteDb({ withTokens: true });
  await knex('user_tokens').insert({ user_id: 2, token: 't', is_active: true });
  await knex.raw('CREATE TRIGGER no_borrar BEFORE DELETE ON user BEGIN SELECT RAISE(ABORT, \'bloqueado\'); END');
  const sso = createSsoAuth({ knex, isUserAdmin: () => true, logger: silent });
  await assert.rejects(() => sso.deleteUser(2, { actorId: 1 }), /bloqueado/);
  assert.equal((await knex('user_tokens').first()).is_active, 1);
  await knex.raw('DROP TRIGGER no_borrar');
  await sso.deleteUser(2, { actorId: 1 });
  assert.equal((await knex('user_tokens').first()).is_active, 0);
  await knex.destroy();
});

// ---- SSO-008 ----

test('SSO-008: un error de base en requireRole, requirePermission y GET /me responde 500', async (t) => {
  const rechazos = [];
  const onRejection = (reason) => rechazos.push(reason);
  process.on('unhandledRejection', onRejection);
  t.after(() => process.off('unhandledRejection', onRejection));

  const fake = createFakeKnex({ user: [{ id: 1, email: 'a@x.com' }], user_tokens: [{ id: 1, user_id: 1, token: 'local', is_active: true }] });
  const knex = (table) => {
    if (table === 'usuarios_roles') throw new Error('pool agotado');
    return fake(table);
  };
  const registrados = [];
  const sso = createSsoAuth({ knex, rbac: true, logger: { ...silent, error: (m) => registrados.push(m) } });
  const app = express();
  app.use('/u', sso.router);
  let alcanzado = false;
  const handler = (req, res) => { alcanzado = true; res.json({ ok: true }); };
  app.get('/rol', sso.authMiddleware, sso.requireRole('ADMIN'), handler);
  app.get('/permiso', sso.authMiddleware, sso.requirePermission('x.ver'), handler);

  for (const path of ['/rol', '/permiso', '/u/me']) {
    const res = await request(app).get(path).set('Authorization', 'Bearer local').timeout(1000);
    assert.equal(res.status, 500, path);
    assert.equal(res.body.success, false);
  }
  assert.equal(alcanzado, false);
  assert.equal(registrados.length, 3);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(rechazos, []);
});
