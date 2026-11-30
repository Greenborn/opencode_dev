import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import request from 'supertest';
import { io as createClient } from 'socket.io-client';
import { createSsoAuth } from '../src/index.js';
import { createFakeKnex } from './helpers/fakeKnex.js';

const FULL = { id: 77, email: 'sso@x.com', name: 'SSO' };
const ID_ONLY = { id: 77 };

function ssoError(status, error) {
  const err = new Error(error);
  err.response = { status, data: { success: false, error, require_reauth: false } };
  return err;
}

// Cliente SSO falso: state.verify / state.extend son el usuario devuelto o un Error
function fakeClient(state) {
  const run = (value) => {
    if (value instanceof Error) throw value;
    return value;
  };
  return {
    verifyToken: async () => ({ data: { success: true, data: { valid: true, user: run(state.verify) } } }),
    extendSession: async (token) => {
      state.extends = (state.extends || 0) + 1;
      return { data: { success: true, data: { bearer_token: token, user: run(state.extend) } } };
    },
    logout: async () => ({ data: { success: true } }),
  };
}

function build(state, options = {}) {
  const store = {
    user: [
      { id: 1, username: 'otro', email: 'otro@x.com' },
      { id: 2, username: 'sso', email: 'sso@x.com', sso_id: 77 },
      { id: 77, username: 'local77', email: 'local77@x.com' },
    ],
    user_tokens: [],
    profile: [],
  };
  const sso = createSsoAuth({
    knex: createFakeKnex(store),
    ssoClient: fakeClient(state),
    logger: { error: () => {}, warn: () => {}, log: () => {} },
    ...options,
  });
  const app = express();
  app.use(express.json());
  app.use('/api', sso.router);
  const get = (path = '/api/me?unique_id=u1') => request(app).get(path).set('Authorization', 'Bearer t1');
  return { app, sso, store, get };
}

test('{id} sin caché ni ssoIdLink: 401 require_reauth, sin crear usuarios ni bloquear la IP', async () => {
  let hooks = 0;
  const { get, store } = build({ verify: ID_ONLY }, { createUserFromSso: async () => { hooks += 1; return {}; } });
  for (let i = 0; i < 5; i += 1) {
    const res = await get();
    assert.equal(res.status, 401);
    assert.equal(res.body.require_reauth, true);
    assert.equal(res.body.error, 'SSO_USER_DATA_MISSING');
  }
  assert.equal(hooks, 0);
  assert.equal(store.user.length, 3);
});

test('{id} en extend no pisa el usuario completo cacheado', async () => {
  const state = { verify: FULL, extend: ID_ONLY };
  const { get } = build(state);
  for (let i = 0; i < 3; i += 1) {
    const res = await get();
    assert.equal(res.status, 200);
    assert.equal(res.body.user.id, 2);
  }
  assert.equal(state.extends, 2);
});

test('{id} tras extender un JWT vencido usa los datos cacheados solo con el mismo unique_id', async () => {
  const state = { verify: ssoError(401, 'TOKEN_EXPIRED'), extend: ID_ONLY };
  const { get } = build(state);
  const res = await get();
  assert.equal(res.status, 401);
  assert.equal(res.body.require_reauth, true);
});

test('ssoIdLink vincula por id del SSO y no por id local', async () => {
  const { get } = build({ verify: ID_ONLY, extend: ID_ONLY }, { ssoIdLink: true });
  for (let i = 0; i < 2; i += 1) {
    const res = await get();
    assert.equal(res.status, 200);
    assert.equal(res.body.user.id, 2);
  }
  const profile = await get('/api/sso-profile?unique_id=u1');
  assert.equal(profile.body.user.id, 2);
});

test('ssoIdLink sin usuario vinculado: 403, o alta con createUser', async () => {
  const state = { verify: { id: 500 } };
  const sinAlta = await build(state, { ssoIdLink: true }).get();
  assert.equal(sinAlta.status, 403);
  assert.equal(sinAlta.body.error, 'SSO_USER_NOT_LINKED');

  const conAlta = await build(state, {
    ssoIdLink: { createUser: async (u) => ({ id: 9, sso_id: u.id }) },
  }).get();
  assert.equal(conAlta.status, 200);
  assert.equal(conAlta.body.user.sso_id, 500);
});

test('ssoIdLink no admite la clave primaria local', () => {
  assert.throws(() => build({}, { ssoIdLink: { field: 'id' } }), /clave primaria/);
});

test('/sso-profile con {id} sin ssoIdLink responde 401 y con caché completa responde el usuario', async () => {
  const state = { verify: ID_ONLY, extend: ID_ONLY };
  const { get } = build(state);
  const sinCache = await get('/api/sso-profile?unique_id=u1');
  assert.equal(sinCache.status, 401);
  assert.equal(sinCache.body.require_reauth, true);

  state.verify = FULL;
  await get();
  state.verify = ID_ONLY;
  const conCache = await get('/api/sso-profile?unique_id=u1');
  assert.equal(conCache.body.user.id, 2);
});

for (const code of ['SESSION_EXPIRED', 'SESSION_NOT_FOUND']) {
  test(`caché: extend ${code} responde 401 y borra la entrada`, async () => {
    const state = { verify: FULL, extend: ssoError(401, code) };
    const { get } = build(state);
    assert.equal((await get()).status, 200);
    const res = await get();
    assert.equal(res.status, 401);
    assert.equal(res.body.require_reauth, true);
    assert.equal(res.body.error, code);
    state.verify = ssoError(401, code);
    const after = await get();
    assert.equal(after.status, 401);
    assert.equal(state.extends, 1, 'verify con sesión cerrada no intenta extender');
  });
}

test('caché: falla transitoria del extend mantiene el acceso', async () => {
  const { get } = build({ verify: FULL, extend: ssoError(500, 'X') });
  await get();
  assert.equal((await get()).status, 200);
});

test('caché: otro unique_id no usa la caché ni la borra', async () => {
  const state = { verify: FULL, extend: FULL };
  const { get } = build(state);
  await get();
  state.verify = ssoError(401, 'UNIQUE_ID_MISMATCH');
  state.extend = ssoError(401, 'UNIQUE_ID_MISMATCH');
  assert.equal((await get('/api/me?unique_id=ajeno')).status, 401);
  assert.equal((await get('/api/me')).status, 400);
  state.extend = ID_ONLY;
  assert.equal((await get()).status, 200);
});

test('/logout borra la caché', async () => {
  const state = { verify: FULL, extend: FULL };
  const { app, get } = build(state);
  await get();
  const out = await request(app).post('/api/logout?unique_id=u1').set('Authorization', 'Bearer t1');
  assert.equal(out.status, 200);
  state.verify = ssoError(401, 'SESSION_NOT_FOUND');
  assert.equal((await get()).status, 401);
});

async function withSocket(sso, fn) {
  const server = http.createServer();
  const socket = sso.attachSocket(server);
  await new Promise((resolve) => server.listen(0, resolve));
  const connect = () => new Promise((resolve) => {
    const client = createClient(`http://localhost:${server.address().port}`, {
      auth: { token: 't1', unique_id: 'u1' }, reconnection: false, transports: ['websocket'],
    });
    client.on('connect', () => { client.close(); resolve(null); });
    client.on('connect_error', (err) => { client.close(); resolve(err); });
  });
  try {
    await fn(connect);
  } finally {
    socket.close();
    server.close();
  }
}

test('socket con {id}: usa la caché completa o ssoIdLink; si no, pide reautenticación', async () => {
  const state = { verify: ID_ONLY };
  const { sso, get } = build(state);
  await withSocket(sso, async (connect) => {
    const err = await connect();
    assert.equal(err.data.require_reauth, true);
    state.verify = FULL;
    await get();
    state.verify = ID_ONLY;
    assert.equal(await connect(), null);
  });
  await withSocket(build({ verify: ID_ONLY }, { ssoIdLink: true }).sso, async (connect) => {
    assert.equal(await connect(), null);
  });
});
