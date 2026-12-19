import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import request from 'supertest';
import { io as createClient } from 'socket.io-client';
import { createSsoAuth } from '../src/index.js';
import { createRateLimiter, normalizeRateLimitConfig, getClientIp } from '../src/rateLimit.js';
import { createFakeKnex } from './helpers/fakeKnex.js';

const noopLogger = { error: () => {}, warn: () => {}, log: () => {} };

function loginStore() {
  return {
    user: [{ id: 1, username: 'lucho', email: 'lucho@x.com', password_hash: 'h', status: 1 }],
    user_tokens: [],
    profile: [],
  };
}

function buildLoginApp(rateLimit) {
  const store = loginStore();
  const knex = createFakeKnex(store);
  const sso = createSsoAuth({
    knex,
    rateLimit,
    localLogin: {
      endpoint: '/login',
      handler: async (username, password) => {
        const user = store.user.find((u) => u.username === username);
        if (!user || password !== 'correcta') return null;
        return user;
      },
    },
    logger: noopLogger,
  });
  const app = express();
  app.use(express.json());
  app.use('/api/user', sso.router);
  return { app, sso, store };
}

const DEFAULT_STORE = {
  user: [{ id: 1, username: 'lucho', email: 'lucho@x.com', role_id: 3, profile_id: 1, status: 1 }],
  user_tokens: [{ id: 1, user_id: 1, token: 'local-token', is_active: true, expires_at: null, last_used_at: null }],
  profile: [{ id: 1, name: 'Lucho', last_name: '', fotoclub_id: null }],
};

function rejectingSsoClient() {
  return {
    verifyToken: async () => {
      const err = new Error('INVALID_TOKEN');
      err.response = { status: 401, data: { error: 'INVALID_TOKEN' } };
      throw err;
    },
    extendSession: async () => {
      const err = new Error('INVALID_TOKEN');
      err.response = { status: 401, data: { error: 'INVALID_TOKEN' } };
      throw err;
    },
    logout: async () => ({ data: { success: true } }),
  };
}

function rbacStore() {
  return {
    user: [{ id: 1, username: 'lucho', email: 'lucho@x.com', status: 1 }],
    user_tokens: [{ id: 1, user_id: 1, token: 'local-token', is_active: true, expires_at: null, last_used_at: null }],
    profile: [{ id: 1, name: 'Lucho', last_name: '', fotoclub_id: null }],
    roles: [{ id: 2, nombre: 'USUARIO' }],
    permisos: [{ id: 3, nombre: 'roles.ver' }],
    usuarios_roles: [{ usuario_id: 1, rol_id: 2 }],
    roles_permisos: [],
  };
}

function buildTokenApp(rateLimit, overrides = {}) {
  const knex = createFakeKnex(structuredClone(overrides.store || DEFAULT_STORE));
  const sso = createSsoAuth({
    knex,
    rateLimit,
    ssoClient: rejectingSsoClient(),
    ssoBaseUrl: 'https://auth.greenborn.com.ar',
    defaultRoleId: 3,
    logger: noopLogger,
  });
  const app = express();
  app.use(express.json());
  app.use('/api/user', sso.router);
  app.get('/protected', sso.authMiddleware, (req, res) => res.json({ ok: true, user: req.user }));
  return { app, sso, knex };
}

function login(app, password, headers = {}) {
  return request(app).post('/api/user/login').set(headers).send({ username: 'lucho', password });
}

test('normalizeRateLimitConfig aplica defaults y desactiva con false', () => {
  const defaults = normalizeRateLimitConfig(true);
  assert.equal(defaults.enabled, true);
  assert.equal(defaults.maxAttempts, 3);
  assert.equal(defaults.windowMs, 5 * 60 * 1000);
  assert.equal(defaults.blockMs, 5 * 60 * 1000);

  const custom = normalizeRateLimitConfig({ maxAttempts: 5, windowMs: 1000, blockMs: 2000, trustProxy: true });
  assert.equal(custom.maxAttempts, 5);
  assert.equal(custom.blockMs, 2000);
  assert.equal(custom.trustProxy, 1);

  assert.equal(normalizeRateLimitConfig(false).enabled, false);
});

test('getClientIp normaliza IPv4 mapeada y respeta trustProxy', () => {
  const req = { ip: '::ffff:1.2.3.4', headers: {}, socket: { remoteAddress: '::1' } };
  assert.equal(getClientIp(req), '1.2.3.4');
  const proxied = { ip: '10.0.0.1', headers: { 'x-forwarded-for': '9.9.9.9, 8.8.8.8' } };
  assert.equal(getClientIp(proxied, 1), '8.8.8.8');
});

test('login: 3 fallos → 401, 4to intento → 429', async () => {
  const { app } = buildLoginApp(true);
  for (let i = 0; i < 3; i += 1) {
    const res = await login(app, 'mala');
    assert.equal(res.status, 401);
  }
  const blocked = await login(app, 'mala');
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error, 'RATE_LIMITED');
  assert.ok(Number(blocked.headers['retry-after']) >= 1);

  const validButBlocked = await login(app, 'correcta');
  assert.equal(validButBlocked.status, 429);
});

test('login: el éxito resetea los fallos previos', async () => {
  const { app } = buildLoginApp(true);
  await login(app, 'mala');
  await login(app, 'mala');
  assert.equal((await login(app, 'correcta')).status, 200);
  await login(app, 'mala');
  assert.equal((await login(app, 'mala')).status, 401);
});

test('login: el bloqueo se libera al vencer blockMs', async () => {
  const { app } = buildLoginApp({ maxAttempts: 2, windowMs: 150, blockMs: 150 });
  await login(app, 'mala');
  await login(app, 'mala');
  assert.equal((await login(app, 'mala')).status, 429);
  await new Promise((resolve) => setTimeout(resolve, 220));
  assert.equal((await login(app, 'correcta')).status, 200);
});

test('login: IPs distintas no comparten el límite', async () => {
  const { app } = buildLoginApp({ trustProxy: true });
  for (let i = 0; i < 3; i += 1) {
    await login(app, 'mala', { 'X-Forwarded-For': '1.1.1.1' });
  }
  assert.equal((await login(app, 'mala', { 'X-Forwarded-For': '1.1.1.1' })).status, 429);
  assert.equal((await login(app, 'mala', { 'X-Forwarded-For': '2.2.2.2' })).status, 401);
});

test('login: rateLimit false desactiva el límite', async () => {
  const { app } = buildLoginApp(false);
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await login(app, 'mala')).status, 401);
  }
});

test('rutas protegidas: 3 tokens inválidos bloquean → token inválido 429', async () => {
  const { app } = buildTokenApp(true);
  for (let i = 0; i < 3; i += 1) {
    const res = await request(app)
      .get('/protected?unique_id=req_1')
      .set('Authorization', `Bearer invalido-${i}`);
    assert.equal(res.status, 401);
  }
  const blocked = await request(app)
    .get('/protected?unique_id=req_1')
    .set('Authorization', 'Bearer invalido-x');
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers['retry-after']) >= 1);
});

test('rutas protegidas: IP bloqueada rechaza también un token válido (429)', async () => {
  const { app } = buildTokenApp(true);
  for (let i = 0; i < 3; i += 1) {
    await request(app).get('/protected?unique_id=r').set('Authorization', `Bearer invalido-${i}`);
  }
  // Token válido desde la IP bloqueada: no debe pasar.
  const validWhileBlocked = await request(app)
    .get('/protected')
    .set('Authorization', 'Bearer local-token');
  assert.equal(validWhileBlocked.status, 429);
  assert.ok(Number(validWhileBlocked.headers['retry-after']) >= 1);
  // Sin token: 429 también.
  assert.equal((await request(app).get('/protected')).status, 429);
});

test('rutas protegidas: el token válido resetea los fallos', async () => {
  const { app } = buildTokenApp(true);
  await request(app).get('/protected?unique_id=r').set('Authorization', 'Bearer x1');
  await request(app).get('/protected?unique_id=r').set('Authorization', 'Bearer x2');
  assert.equal((await request(app).get('/protected').set('Authorization', 'Bearer local-token')).status, 200);
  await request(app).get('/protected?unique_id=r').set('Authorization', 'Bearer x3');
  assert.equal((await request(app).get('/protected?unique_id=r').set('Authorization', 'Bearer x4')).status, 401);
});

test('sin token no se cuentan intentos', async () => {
  const { app } = buildTokenApp(true);
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await request(app).get('/protected')).status, 401);
  }
  assert.equal((await request(app).get('/protected').set('Authorization', 'Bearer local-token')).status, 200);
});

test('400 por unique_id faltante no cuenta como fallo de token', async () => {
  const { app } = buildTokenApp(true);
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await request(app).get('/protected').set('Authorization', 'Bearer x')).status, 400);
  }
  assert.equal((await request(app).get('/protected').set('Authorization', 'Bearer local-token')).status, 200);
});

test('403 por permisos no cuenta como fallo de token', async () => {
  const knex = createFakeKnex(rbacStore());
  const sso = createSsoAuth({
    knex,
    rateLimit: true,
    ssoClient: rejectingSsoClient(),
    rbac: true,
    defaultRoleId: 2,
    logger: noopLogger,
  });
  const app = express();
  app.use(express.json());
  app.get('/solo-roles', sso.authMiddleware, sso.requirePermission('roles.ver'), (req, res) => res.json({ ok: true }));
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await request(app).get('/solo-roles').set('Authorization', 'Bearer local-token')).status, 403);
  }
  assert.equal((await request(app).get('/solo-roles').set('Authorization', 'Bearer local-token')).status, 403);
});

test('/sso-profile queda limitado por token', async () => {
  const { app } = buildTokenApp(true);
  for (let i = 0; i < 3; i += 1) {
    const res = await request(app)
      .get('/api/user/sso-profile?unique_id=r')
      .set('Authorization', `Bearer malo-${i}`);
    assert.equal(res.status, 401);
  }
  const blocked = await request(app)
    .get('/api/user/sso-profile?unique_id=r')
    .set('Authorization', 'Bearer malo');
  assert.equal(blocked.status, 429);
});

test('middlewares expuestos funcionan en rutas custom', async () => {
  const limiter = createRateLimiter({ maxAttempts: 2 });
  const app = express();
  app.use(express.json());
  app.post('/mi-login', limiter.loginMiddleware, (req, res) => res.status(401).json({ ok: false }));
  app.get('/mi-token', limiter.tokenMiddleware, (req, res) => res.status(401).json({ ok: false }));

  await request(app).post('/mi-login').send({});
  await request(app).post('/mi-login').send({});
  assert.equal((await request(app).post('/mi-login').send({})).status, 429);

  await request(app).get('/mi-token').set('Authorization', 'Bearer a');
  await request(app).get('/mi-token').set('Authorization', 'Bearer b');
  assert.equal((await request(app).get('/mi-token').set('Authorization', 'Bearer c')).status, 429);
});

test('rateLimiter expone check/recordFailure/reset/clear', () => {
  const limiter = createRateLimiter({ maxAttempts: 2 });
  const req = { ip: '3.3.3.3', headers: {} };
  assert.equal(limiter.check('login', req).blocked, false);
  limiter.recordFailure('login', req);
  limiter.recordFailure('login', req);
  assert.equal(limiter.check('login', req).blocked, true);
  limiter.reset('login', req);
  assert.equal(limiter.check('login', req).blocked, false);
  limiter.recordFailure('login', req);
  limiter.clear();
  assert.equal(limiter.size, 0);
});

test('socket: 3 handshakes inválidos bloquean la IP', async () => {
  const knex = createFakeKnex(structuredClone(DEFAULT_STORE));
  const sso = createSsoAuth({
    knex,
    rateLimit: true,
    ssoClient: rejectingSsoClient(),
    ssoBaseUrl: 'https://auth.greenborn.com.ar',
    logger: noopLogger,
  });
  const httpServer = http.createServer();
  sso.attachSocket(httpServer, { path: '/socket.io', corsOrigin: '*' });

  await new Promise((resolve) => httpServer.listen(0, resolve));
  const url = `http://localhost:${httpServer.address().port}`;

  const connect = (auth) =>
    new Promise((resolve, reject) => {
      const client = createClient(url, { auth, reconnection: false, transports: ['websocket'] });
      client.on('connect', () => resolve(client));
      client.on('connect_error', (err) => reject(err));
    });

  try {
    for (let i = 0; i < 3; i += 1) {
      await assert.rejects(() => connect({ token: `malo-${i}`, unique_id: 'r' }));
    }
    // Token inválido desde la IP bloqueada: sigue rechazado con el mensaje de bloqueo.
    await assert.rejects(
      () => connect({ token: 'malo-x', unique_id: 'r' }),
      /demasiados intentos/,
    );
    // Sesión válida desde la IP bloqueada: también se rechaza (no hay excepción por token).
    await assert.rejects(
      () => connect({ token: 'local-token', unique_id: 'r' }),
      /demasiados intentos/,
    );
  } finally {
    httpServer.close();
  }
});

// ---------- Login: reserva de intentos, éxito acotado y límite por cuenta ----------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Ruta de login propia protegida con sso.loginRateLimit. `evaluate(req)` devuelve el status.
function buildCustomLogin(rateLimit, evaluate, { parseBody = true } = {}) {
  const sso = createSsoAuth({ knex: createFakeKnex(loginStore()), rateLimit, logger: noopLogger });
  const app = express();
  if (parseBody) app.use(express.json());
  app.set('trust proxy', true);
  const stats = { evaluated: 0, byUser: {} };
  app.post('/l', sso.loginRateLimit, async (req, res) => {
    stats.evaluated += 1;
    const name = req.body?.username;
    stats.byUser[name] = (stats.byUser[name] || 0) + 1;
    const status = await evaluate(req);
    return res.status(status).json({ status });
  });
  return { app, sso, stats };
}

// Contraseña correcta solo para 'mia'; el resto falla con 401.
const evalMia = (req) => (req.body?.username === 'mia' && req.body?.password === 'ok' ? 200 : 401);
const attempt = (app, username, password = 'mala', ip = null) => {
  const r = request(app).post('/l');
  if (ip) r.set('X-Forwarded-For', ip);
  return r.send({ username, password });
};

test('login: éxito intercalado propio no borra los fallos hacia otra cuenta', async () => {
  const { app, stats } = buildCustomLogin(true, evalMia);
  const statuses = [];
  for (let i = 0; i < 12; i += 1) {
    const res = i % 3 === 2 ? await attempt(app, 'mia', 'ok') : await attempt(app, 'victima');
    statuses.push(res.status);
  }
  assert.ok(statuses.includes(429), `debía bloquear: ${statuses.join(',')}`);
  assert.ok((stats.byUser.victima || 0) <= 3, `victima evaluada ${stats.byUser.victima} veces`);
});

test('login: el éxito quita solo los fallos de su usuario', async () => {
  const { app } = buildCustomLogin({ maxAttempts: 4 }, evalMia);
  assert.equal((await attempt(app, 'victima')).status, 401);
  assert.equal((await attempt(app, 'victima')).status, 401);
  assert.equal((await attempt(app, 'mia')).status, 401); // fallo propio
  assert.equal((await attempt(app, 'mia', 'ok')).status, 200); // limpia solo el de mia
  // Quedan 2 fallos hacia victima: con el 4.º la IP se bloquea.
  assert.equal((await attempt(app, 'victima')).status, 401);
  assert.equal((await attempt(app, 'victima')).status, 401);
  assert.equal((await attempt(app, 'victima')).status, 429);
});

test('login: ráfaga paralela de 50 no evalúa más de maxAttempts contraseñas', async () => {
  const { app, stats } = buildCustomLogin(true, async () => {
    await sleep(40);
    return 401;
  });
  const results = await Promise.all(Array.from({ length: 50 }, () => attempt(app, 'victima')));
  const bloqueados = results.filter((r) => r.status === 429);
  assert.ok(stats.evaluated <= 3, `contraseñas evaluadas: ${stats.evaluated}`);
  assert.equal(bloqueados.length, 50 - stats.evaluated);
  // El 429 por intentos en curso es corto; el bloqueo real viene de los 3 fallos.
  assert.ok(Number(bloqueados[0].headers['retry-after']) >= 1);
});

test('login: 429 por intentos en curso no deja un bloqueo propio', async () => {
  const { app, sso } = buildCustomLogin({ maxAttempts: 3, blockMs: 60000, maxAttemptsPerUser: false }, async () => {
    await sleep(40);
    return 200;
  });
  const results = await Promise.all(Array.from({ length: 10 }, () => attempt(app, 'mia', 'ok')));
  const rechazados = results.filter((r) => r.status === 429);
  assert.ok(rechazados.length > 0);
  assert.ok(Number(rechazados[0].headers['retry-after']) <= 2);
  assert.equal(sso.rateLimiter.size, 0);
  assert.equal((await attempt(app, 'mia', 'ok')).status, 200);
});

test('login: límite por cuenta entre IPs distintas', async () => {
  const { app } = buildCustomLogin({ trustProxy: 1, maxAttempts: 3, maxAttemptsPerUser: 5 }, () => 401);
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await attempt(app, 'victima', 'mala', `10.0.0.${i + 1}`)).status, 401);
  }
  const blocked = await attempt(app, 'victima', 'mala', '10.0.0.99');
  assert.equal(blocked.status, 429);
  // La clave se normaliza (mayúsculas y espacios).
  assert.equal((await attempt(app, '  VICTIMA ', 'mala', '10.0.0.98')).status, 429);
  // Otra cuenta desde una IP nueva sigue pasando.
  assert.equal((await attempt(app, 'otra', 'mala', '10.0.0.97')).status, 401);
});

test('login: el 429 es igual para cuenta existente e inexistente', async () => {
  const { app } = buildCustomLogin({ trustProxy: 1, maxAttempts: 3, maxAttemptsPerUser: 4 }, () => 401);
  for (const name of ['mia', 'fantasma']) {
    for (let i = 0; i < 4; i += 1) await attempt(app, name, 'mala', `10.1.${name.length}.${i}`);
  }
  const a = await attempt(app, 'mia', 'mala', '10.2.0.1');
  const b = await attempt(app, 'fantasma', 'mala', '10.2.0.2');
  assert.equal(a.status, 429);
  assert.equal(b.status, 429);
  assert.deepEqual(
    { ...a.body, retry_after_ms: 0 },
    { ...b.body, retry_after_ms: 0 },
  );
  assert.ok(Math.abs(a.body.retry_after_ms - b.body.retry_after_ms) < 2000);
});

test('login: maxAttemptsPerUser false desactiva el límite por cuenta', async () => {
  const off = buildCustomLogin({ trustProxy: 1, maxAttempts: 3, maxAttemptsPerUser: false }, () => 401);
  for (let i = 0; i < 15; i += 1) {
    assert.equal((await attempt(off.app, 'victima', 'mala', `10.3.0.${i}`)).status, 401);
  }
  const on = buildCustomLogin({ trustProxy: 1, maxAttempts: 3 }, () => 401);
  const statuses = [];
  for (let i = 0; i < 12; i += 1) statuses.push((await attempt(on.app, 'victima', 'mala', `10.4.0.${i}`)).status);
  assert.equal(statuses.indexOf(429), 10);
});

test('normalizeRateLimitConfig: opciones del límite por cuenta', () => {
  assert.equal(normalizeRateLimitConfig(true).maxAttemptsPerUser, 10);
  assert.equal(normalizeRateLimitConfig({ maxAttempts: 20 }).maxAttemptsPerUser, 20);
  assert.equal(normalizeRateLimitConfig({ maxAttemptsPerUser: 7 }).maxAttemptsPerUser, 7);
  assert.equal(normalizeRateLimitConfig({ maxAttemptsPerUser: false }).maxAttemptsPerUser, false);
  assert.equal(normalizeRateLimitConfig({ maxAttemptsPerUser: -3 }).maxAttemptsPerUser, 10);
  assert.equal(normalizeRateLimitConfig({ maxAttemptsPerUser: 'x' }).maxAttemptsPerUser, 10);
  const fn = () => 'a';
  assert.equal(normalizeRateLimitConfig({ usernameFrom: fn }).usernameFrom, fn);
  assert.equal(normalizeRateLimitConfig({ usernameFrom: 'x' }).usernameFrom, null);
});

test('login: usernameFrom personalizado alimenta el límite por cuenta', async () => {
  const sso = createSsoAuth({
    knex: createFakeKnex(loginStore()),
    rateLimit: { trustProxy: 1, maxAttemptsPerUser: 2, usernameFrom: (req) => req.body?.email },
    logger: noopLogger,
  });
  const app = express();
  app.use(express.json());
  app.post('/l', sso.loginRateLimit, (req, res) => res.status(401).json({}));
  const go = (ip) => request(app).post('/l').set('X-Forwarded-For', ip).send({ email: 'A@x.com' });
  assert.equal((await go('1.1.1.1')).status, 401);
  assert.equal((await go('1.1.1.2')).status, 401);
  assert.equal((await go('1.1.1.3')).status, 429);
});

test('login: usuario no string, ausente o sin body parseado → solo límite por IP', async () => {
  const cfg = { maxAttempts: 50, maxAttemptsPerUser: 1, trustProxy: 1 };
  const { app } = buildCustomLogin(cfg, () => 401);
  const bodies = [{ username: 5 }, { username: { a: 1 } }, { username: ['x'] }, {}, { username: '   ' }, { username: null }];
  for (const body of bodies) {
    for (let i = 0; i < 3; i += 1) {
      const res = await request(app).post('/l').send(body);
      assert.equal(res.status, 401, JSON.stringify(body));
    }
  }
  const sinParser = buildCustomLogin(cfg, () => 401, { parseBody: false });
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await request(sinParser.app).post('/l')).status, 401);
  }
  // El límite por IP sigue vigente sin usuario.
  const ip = buildCustomLogin({ maxAttempts: 2 }, () => 401);
  await request(ip.app).post('/l').send({});
  await request(ip.app).post('/l').send({});
  assert.equal((await request(ip.app).post('/l').send({})).status, 429);
});

for (const status of [200, 400, 403, 500]) {
  test(`login: la reserva se libera tras un ${status}`, async () => {
    const { app } = buildCustomLogin({ maxAttempts: 2, maxAttemptsPerUser: 2 }, () => status);
    for (let i = 0; i < 6; i += 1) {
      assert.equal((await attempt(app, 'mia', 'ok')).status, status);
    }
    const par = await Promise.all([attempt(app, 'mia', 'ok'), attempt(app, 'mia', 'ok')]);
    assert.deepEqual(par.map((r) => r.status), [status, status]);
  });
}

test('login: la reserva se libera si el cliente corta la conexión', async () => {
  const { app } = buildCustomLogin({ maxAttempts: 2, maxAttemptsPerUser: false }, async () => {
    await sleep(80);
    return 200;
  });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    for (let i = 0; i < 6; i += 1) {
      await new Promise((resolve) => {
        const req = http.request(
          { host: '127.0.0.1', port, path: '/l', method: 'POST', headers: { 'content-type': 'application/json' } },
          () => {},
        );
        req.on('error', (err) => {
          console.log('[test] cliente cortado:', err.code);
          resolve();
        });
        req.end(JSON.stringify({ username: 'mia', password: 'ok' }));
        setTimeout(() => req.destroy(), 20);
      });
    }
    await sleep(150);
    const res = await request(`http://127.0.0.1:${port}`).post('/l').send({ username: 'mia', password: 'ok' });
    assert.equal(res.status, 200);
  } finally {
    server.close();
  }
});

test('token: una ráfaga paralela con token válido no se bloquea', async () => {
  const { app } = buildTokenApp(true);
  const results = await Promise.all(
    Array.from({ length: 50 }, () => request(app).get('/protected').set('Authorization', 'Bearer local-token')),
  );
  assert.deepEqual([...new Set(results.map((r) => r.status))], [200]);
});

test('login: clear() limpia también el contador por cuenta', async () => {
  const { app, sso } = buildCustomLogin({ trustProxy: 1, maxAttemptsPerUser: 2, maxAttempts: 50 }, () => 401);
  await attempt(app, 'victima', 'mala', '9.9.9.1');
  await attempt(app, 'victima', 'mala', '9.9.9.2');
  assert.equal((await attempt(app, 'victima', 'mala', '9.9.9.3')).status, 429);
  sso.rateLimiter.clear();
  assert.equal(sso.rateLimiter.size, 0);
  assert.equal((await attempt(app, 'victima', 'mala', '9.9.9.4')).status, 401);
});

test('login: con maxAttemptsPerUser false, el éxito limpia igual los fallos propios de la IP', async () => {
  const limiter = createRateLimiter({ maxAttempts: 3, maxAttemptsPerUser: false });
  const app = express();
  app.use(express.json());
  app.post('/login', limiter.loginMiddleware, (req, res) => res.status(req.body.ok ? 200 : 401).json({}));
  const login = (ok) => request(app).post('/login').send({ username: 'ana', ok });
  for (const ok of [false, false, true, false, false]) {
    assert.equal((await login(ok)).status, ok ? 200 : 401);
  }
  limiter.clear();
});

test('login: las variantes con tildes o mayúsculas cuentan como la misma cuenta', async () => {
  let ip = 0;
  const limiter = createRateLimiter({ maxAttempts: 2, maxAttemptsPerUser: 3, keyGenerator: () => `ip${ip += 1}` });
  const app = express();
  app.use(express.json());
  app.post('/login', limiter.loginMiddleware, (req, res) => res.status(401).json({}));
  const estados = [];
  for (const username of ['víctima', 'VICTIMA', 'victíma', 'victima']) {
    estados.push((await request(app).post('/login').send({ username })).status);
  }
  assert.deepEqual(estados, [401, 401, 401, 429]);
  limiter.clear();
});
