import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import knexLib from 'knex';
import { createSsoAuth } from '../src/index.js';
import { SSO_MIGRATIONS_DIR } from '../src/migrations.js';

const HORA = 60 * 60 * 1000;

async function preparar(t, opciones = {}) {
  const knex = knexLib({ client: 'better-sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true });
  t.after(() => knex.destroy());
  await knex.migrate.latest({ directory: SSO_MIGRATIONS_DIR });
  await knex('user').insert({ id: 1, username: 'ana', email: 'ana@x.com', password_hash: 'hash' });
  const errores = [];
  const sso = createSsoAuth({
    knex,
    localLogin: { tokenTtlMs: HORA, verifyPassword: (password, hash) => password === 'clave' && hash === 'hash' },
    logger: { error: (...a) => errores.push(a.join(' ')), warn: () => {}, log: () => {} },
    ...opciones,
  });
  const app = express();
  app.use(express.json());
  app.use('/api/user', sso.router);
  app.get('/x', sso.authMiddleware, (req, res) => res.json({ id: req.user.id, origen: req.authSource }));
  const ingresar = async () => {
    const res = await request(app).post('/api/user/login').send({ username: 'ana', password: 'clave' });
    assert.equal(res.status, 200);
    return res.body.data.token;
  };
  return { knex, sso, app, errores, ingresar };
}

test('SQLite: el token local recién emitido vale', async (t) => {
  const { app, sso, errores, ingresar } = await preparar(t);
  const token = await ingresar();
  assert.equal((await sso.findLocalUserByToken(token)).id, 1);
  const res = await request(app).get('/x').set('Authorization', `Bearer ${token}`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { id: 1, origen: 'local' });
  assert.deepEqual(errores, []);
});

test('SQLite: el token local vence', async (t) => {
  const { knex, sso, errores, ingresar } = await preparar(t);
  const token = await ingresar();
  await knex('user_tokens').where({ token }).update({ expires_at: new Date(Date.now() - 1000) });
  assert.equal(await sso.findLocalUserByToken(token), null);
  assert.deepEqual(errores, []);
});

test('SQLite: sin vencimiento (null) vale; un vencimiento en texto se rechaza', async (t) => {
  const { knex, sso, ingresar } = await preparar(t);
  const token = await ingresar();
  await knex('user_tokens').where({ token }).update({ expires_at: null });
  assert.equal((await sso.findLocalUserByToken(token)).id, 1);
  await knex('user_tokens').where({ token }).update({ expires_at: '2000-01-01 00:00:00' });
  assert.equal(await sso.findLocalUserByToken(token), null);
});

test('SQLite: el token local se revoca (logout)', async (t) => {
  const { app, sso, ingresar } = await preparar(t);
  const token = await ingresar();
  const res = await request(app).post('/api/user/logout').set('Authorization', `Bearer ${token}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.data.local, true);
  assert.equal(await sso.findLocalUserByToken(token), null);
});

test('el error de la consulta de tokens se registra sin exponer el token', async (t) => {
  const { knex, sso, errores } = await preparar(t);
  await knex.schema.dropTable('user_tokens');
  await knex('user').where({ id: 1 }).update({ access_token: 'token-legacy-secreto' });
  assert.equal((await sso.findLocalUserByToken('token-legacy-secreto')).id, 1);
  assert.equal(errores.length, 1);
  assert.match(errores[0], /no such table/);
  assert.doesNotMatch(errores[0], /token-legacy-secreto/);
});

test('createUserFromSso inyectado anula contraseña y sesiones de un email sin verificar', async (t) => {
  const { knex, app, sso, ingresar } = await preparar(t, {
    createUserFromSso: async (ssoUser, ctx) => {
      const user = await ctx.knex('user').where({ email: ssoUser.email }).first();
      if (!user.email_verified_at) {
        await ctx.knex('user').where({ id: user.id }).update({ password_hash: null, email_verified_at: new Date() });
        await ctx.knex('user_tokens').where({ user_id: user.id }).update({ is_active: false });
      }
      return ctx.knex('user').where({ id: user.id }).first();
    },
    ssoClient: { verifyToken: async () => ({ data: { success: true, data: { valid: true, user: { id: 9, email: 'ana@x.com' } } } }) },
  });
  await knex.schema.alterTable('user', (tabla) => tabla.timestamp('email_verified_at').nullable());
  const previo = await ingresar();

  const res = await request(app).get('/x?unique_id=abc').set('Authorization', 'Bearer token-sso');
  assert.equal(res.status, 200);
  assert.equal(res.body.origen, 'sso');
  assert.equal(await sso.findLocalUserByToken(previo), null);
  assert.equal((await knex('user').where({ id: 1 }).first()).password_hash, null);
  const login = await request(app).post('/api/user/login').send({ username: 'ana', password: 'clave' });
  assert.equal(login.status, 401);
});

test('en los demás motores la consulta sigue usando NOW()', async () => {
  const crudas = [];
  const consulta = {
    where: () => consulta,
    whereRaw: (sql) => { crudas.push(sql); return consulta; },
    first: async () => undefined,
  };
  const knex = () => consulta;
  knex.client = { dialect: 'mysql' };
  const sso = createSsoAuth({ knex, logger: { error: () => {}, warn: () => {}, log: () => {} } });
  assert.equal(await sso.findLocalUserByToken('abc'), null);
  assert.deepEqual(crudas, ['(expires_at IS NULL OR expires_at > NOW())']);
});
