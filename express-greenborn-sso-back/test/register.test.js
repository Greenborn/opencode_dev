import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { createSsoAuth } from '../src/index.js';
import { createFakeKnex } from './helpers/fakeKnex.js';

function ssoClientFor(user, { valid = true, error = null } = {}) {
  return {
    verifyToken: async () => {
      if (error) throw error;
      return { data: { success: true, data: { valid, user } } };
    },
    extendSession: async () => ({ data: { success: true, data: { user } } }),
    logout: async () => ({ data: { success: true } }),
  };
}

function build({ ssoUser = { id: 'sso-7', email: 'yo@x.com', name: 'Yo' }, store, ...options } = {}) {
  const knex = createFakeKnex(store || { user: [], profile: [], user_tokens: [] });
  const sso = createSsoAuth({
    knex,
    ssoClient: options.ssoClient || ssoClientFor(ssoUser),
    ssoBaseUrl: 'https://auth.greenborn.com.ar',
    defaultRoleId: 3,
    logger: { error: () => {}, warn: () => {}, log: () => {} },
    ...options,
  });
  const app = express();
  app.use(express.json());
  app.use('/api/user', sso.router);
  const post = (body, { token = 'tok' } = {}) => {
    const r = request(app).post('/api/user/register');
    if (token) r.set('Authorization', `Bearer ${token}`);
    return r.send(body);
  };
  return { app, knex, post };
}


test('sin token (con y sin sso) responde 401 y no crea', async () => {
  const { post, knex } = build();
  for (const sso of [true, undefined]) {
    const res = await post({ email: 'yo@x.com', username: 'yo', sso, unique_id: 'req_1' }, { token: null });
    assert.equal(res.status, 401);
  }
  const rows = await knex('user');
  assert.equal(rows.length, 0);
});

test('sin unique_id responde 400 y no crea', async () => {
  const { post, knex } = build();
  const res = await post({ username: 'yo' });
  assert.equal(res.status, 400);
  assert.equal((await knex('user')).length, 0);
});

test('token inválido responde 401', async () => {
  const { post, knex } = build({ ssoClient: ssoClientFor({ email: 'yo@x.com' }, { valid: false }) });
  const res = await post({ unique_id: 'req_1' });
  assert.equal(res.status, 401);
  assert.equal((await knex('user')).length, 0);
});

test('email del body distinto al del token: 403 EMAIL_MISMATCH y no crea', async () => {
  const { post, knex } = build();
  const res = await post({ email: 'victima@x.com', username: 'v', unique_id: 'req_1' });
  assert.equal(res.status, 403);
  assert.equal(res.body.error, 'EMAIL_MISMATCH');
  assert.equal((await knex('user')).length, 0);
});

test('email con otra caja y espacios se acepta y se usa el del SSO', async () => {
  const { post } = build();
  const res = await post({ email: '  YO@X.com ', username: 'yo', unique_id: 'req_1' });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.email, 'yo@x.com');
});

test('sin email en el body usa el del token', async () => {
  const { post } = build();
  const res = await post({ unique_id: 'req_1' });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.email, 'yo@x.com');
});

test('email del mapa de roles ajeno no se puede crear', async () => {
  const { post, knex } = build({ ssoRoleMap: { 'admin@x.com': 1 } });
  const res = await post({ email: 'admin@x.com', username: 'a', unique_id: 'req_1' });
  assert.equal(res.status, 403);
  assert.equal((await knex('user')).length, 0);
});

test('usuario existente: 409 solo con token válido', async () => {
  const store = { user: [{ id: 1, username: 'yo', email: 'yo@x.com', role_id: 3, profile_id: 1, status: 1 }], profile: [{ id: 1, name: 'Yo' }], user_tokens: [] };
  const sinToken = await build({ store: structuredClone(store) }).post({ email: 'yo@x.com', unique_id: 'req_1' }, { token: null });
  assert.equal(sinToken.status, 401);
  const invalido = await build({ store: structuredClone(store), ssoClient: ssoClientFor({ email: 'yo@x.com' }, { valid: false }) })
    .post({ email: 'yo@x.com', unique_id: 'req_1' });
  assert.equal(invalido.status, 401);
  const ok = await build({ store: structuredClone(store) }).post({ email: 'yo@x.com', unique_id: 'req_1' });
  assert.equal(ok.status, 409);
});

test('createUserFromSso recibe el usuario verificado con su id; rol e id del body se ignoran', async () => {
  let recibido = null;
  const { post } = build({
    createUserFromSso: async (ssoUser) => {
      recibido = ssoUser;
      return { id: 99, email: ssoUser.email, username: 'x' };
    },
  });
  const res = await post({ username: 'Visible', role_id: 1, id: 1, email: 'yo@x.com', unique_id: 'req_1' });
  assert.equal(res.status, 201);
  assert.equal(recibido.id, 'sso-7');
  assert.equal(recibido.email, 'yo@x.com');
  assert.equal(recibido.name, 'Visible');
  assert.equal(recibido.role_id, undefined);
});

test('unique_id por query también se acepta', async () => {
  const { app } = build();
  const res = await request(app).post('/api/user/register?unique_id=req_1').set('Authorization', 'Bearer tok').send({});
  assert.equal(res.status, 201);
});

test('SSO sin email y sin ssoIdLink: 401 SSO_USER_DATA_MISSING y no crea', async () => {
  const { post, knex } = build({ ssoUser: { id: 'sso-7' } });
  const res = await post({ email: 'yo@x.com', username: 'yo', unique_id: 'req_1' });
  assert.equal(res.status, 401);
  assert.equal(res.body.error, 'SSO_USER_DATA_MISSING');
  assert.equal((await knex('user')).length, 0);
});

test('SSO sin email con ssoIdLink.createUser crea con el id del SSO', async () => {
  let recibido = null;
  const { post } = build({
    ssoUser: { id: 'sso-7' },
    ssoIdLink: { field: 'sso_id', createUser: async (u) => { recibido = u; return { id: 5, sso_id: u.id }; } },
  });
  const res = await post({ username: 'yo', unique_id: 'req_1' });
  assert.equal(res.status, 201);
  assert.equal(recibido.id, 'sso-7');
});

test('register: false no monta la ruta', async () => {
  const { post } = build({ register: false });
  const res = await post({ unique_id: 'req_1' });
  assert.equal(res.status, 404);
});
