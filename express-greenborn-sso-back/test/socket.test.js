import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { io as createClient } from 'socket.io-client';
import { createSsoAuth } from '../src/index.js';
import { createFakeKnex } from './helpers/fakeKnex.js';

function validSsoClient() {
  return {
    verifyToken: async () => ({
      data: { success: true, data: { valid: true, user: { email: 'sso@greenborn.com.ar', name: 'SSO User' } } },
    }),
    extendSession: async (token) => ({
      data: { success: true, data: { bearer_token: `extended-${token}`, user: { email: 'sso@greenborn.com.ar', name: 'SSO User' } } },
    }),
  };
}

const DEFAULT_STORE = {
  user: [{ id: 1, username: 'lucho', email: 'lucho@x.com', role_id: 3, profile_id: 1, status: 1 }],
  user_tokens: [{ id: 1, user_id: 1, token: 'local-token', is_active: true, expires_at: null, last_used_at: null }],
  profile: [{ id: 1, name: 'Lucho', last_name: '', fotoclub_id: null }],
};

function buildSocket(overrides = {}) {
  const knex = createFakeKnex(structuredClone(overrides.store || DEFAULT_STORE));
  const sso = createSsoAuth({
    knex,
    ssoClient: overrides.ssoClient || validSsoClient(),
    ssoBaseUrl: 'https://auth.greenborn.com.ar',
    defaultRoleId: 3,
    logger: { error: () => {}, warn: () => {}, log: () => {} },
    ...overrides.options,
  });

  const httpServer = http.createServer();
  const socket = sso.attachSocket(httpServer, { path: '/socket.io', corsOrigin: '*' });
  return new Promise((resolve) => {
    httpServer.listen(0, () => {
      const port = httpServer.address().port;
      resolve({ httpServer, socket, sso, knex, url: `http://localhost:${port}` });
    });
  });
}

function connect(url, auth) {
  return new Promise((resolve, reject) => {
    const client = createClient(url, { auth, reconnection: false, transports: ['websocket'] });
    client.on('connect', () => resolve(client));
    client.on('connect_error', (err) => reject(err));
  });
}

test('socket: conexión sin token es rechazada', async () => {
  const { httpServer, url } = await buildSocket();
  try {
    await connect(url, {});
    assert.fail('no debería conectar');
  } catch (err) {
    assert.match(err.message, /unauthorized/);
  } finally {
    httpServer.close();
  }
});

test('socket: conexión con token local y llamada con ack', async () => {
  const { httpServer, socket, url } = await buildSocket();
  socket.onFunction('echo', ({ payload, ack, user }) => {
    ack({ success: true, echo: payload, user: user?.id });
  });

  try {
    const client = await connect(url, { token: 'local-token', unique_id: 'req_1' });
    const res = await new Promise((resolve) => client.emit('echo', { hola: 1 }, resolve));
    assert.equal(res.success, true);
    assert.deepEqual(res.echo, { hola: 1 });
    assert.equal(res.user, 1);
    client.close();
  } finally {
    httpServer.close();
  }
});

test('socket: broadcast llega al cliente autenticado', async () => {
  const { httpServer, socket, url } = await buildSocket();
  try {
    const client = await connect(url, { token: 'local-token', unique_id: 'req_1' });
    const received = new Promise((resolve) => client.on('ping', resolve));
    socket.broadcast('ping', { ts: 123 });
    const data = await received;
    assert.equal(data.ts, 123);
    client.close();
  } finally {
    httpServer.close();
  }
});

test('socket: onConnection recibe ip y onDisconnect se dispara al cerrar', async () => {
  const { httpServer, socket, url } = await buildSocket();
  const conectados = [];
  const desconectados = [];
  socket.onConnection((s) => conectados.push({ ip: s.data.ip, userId: s.data.user?.id, at: s.data.connectedAt }));
  socket.onDisconnect((s, reason) => desconectados.push({ id: s.id, reason }));

  try {
    const client = await connect(url, { token: 'local-token', unique_id: 'req_ip' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(conectados.length, 1);
    assert.equal(conectados[0].userId, 1);
    assert.ok(conectados[0].ip, 'la IP de origen debe informarse');
    assert.ok(conectados[0].at instanceof Date);

    const clientId = client.id;
    client.close();
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(desconectados.length, 1);
    assert.equal(desconectados[0].id, clientId);
    assert.equal(typeof desconectados[0].reason, 'string');
  } finally {
    httpServer.close();
  }
});

test('socket: onDisconnect y onConnection rechazan valores que no son funciones', async () => {
  const { httpServer, socket } = await buildSocket();
  try {
    assert.throws(() => socket.onDisconnect('no'), TypeError);
    assert.throws(() => socket.onConnection(null), TypeError);
  } finally {
    httpServer.close();
  }
});

const TOKENS_INVALIDOS = [
  ['número', 1],
  ['cero', 0],
  ['booleano true', true],
  ['booleano false', false],
  ['array', ['x']],
  ['objeto', { a: 1 }],
  ['solo espacios', '   '],
  ['string vacío', ''],
];

for (const [nombre, valor] of TOKENS_INVALIDOS) {
  test(`socket: token inválido (${nombre}) se rechaza sin consultar la base ni el SSO`, async () => {
    let llamadasLocal = 0;
    let llamadasSso = 0;
    const { httpServer, url } = await buildSocket({
      options: {
        findLocalUserByToken: async () => { llamadasLocal += 1; return { id: 1 }; },
      },
      ssoClient: {
        ...validSsoClient(),
        verifyToken: async () => { llamadasSso += 1; return validSsoClient().verifyToken(); },
      },
    });
    try {
      await assert.rejects(connect(url, { token: valor, unique_id: 'u1' }), /unauthorized/);
      assert.equal(llamadasLocal, 0);
      assert.equal(llamadasSso, 0);
    } finally {
      httpServer.close();
    }
  });
}

test("socket: token '' (cliente sin sesión) se rechaza sin contar para el rate limit", async () => {
  const { httpServer, url } = await buildSocket({ options: { rateLimit: { maxAttempts: 2, windowMs: 60000, blockMs: 60000 } } });
  try {
    for (let i = 0; i < 3; i += 1) {
      await assert.rejects(connect(url, { token: '' }), /token requerido/);
    }
  } finally {
    httpServer.close();
  }
});

test('socket: token de tipo inválido cuenta para el rate limit', async () => {
  const { httpServer, url } = await buildSocket({ options: { rateLimit: { maxAttempts: 2, windowMs: 60000, blockMs: 60000 } } });
  try {
    await assert.rejects(connect(url, { token: 1 }), /token inválido/);
    await assert.rejects(connect(url, { token: true }), /token inválido/);
    await assert.rejects(connect(url, { token: 'local-token' }), /demasiados intentos/);
  } finally {
    httpServer.close();
  }
});

test('socket: token string válido sigue conectando', async () => {
  const { httpServer, url } = await buildSocket();
  const client = await connect(url, { token: 'local-token' });
  try {
    assert.equal(client.connected, true);
  } finally {
    client.close();
    httpServer.close();
  }
});

test('service: findLocalUserByToken devuelve null sin llamar a la implementación inyectada si el token no es string', async () => {
  let llamadas = 0;
  const sso = createSsoAuth({
    knex: createFakeKnex(structuredClone(DEFAULT_STORE)),
    ssoClient: validSsoClient(),
    ssoBaseUrl: 'https://auth.greenborn.com.ar',
    defaultRoleId: 3,
    logger: { error: () => {}, warn: () => {}, log: () => {} },
    findLocalUserByToken: async () => { llamadas += 1; return { id: 1 }; },
  });
  for (const v of [1, 0, true, ['x'], { a: 1 }, '', '  ', null, undefined]) {
    assert.equal(await sso.findLocalUserByToken(v), null);
  }
  assert.equal(llamadas, 0);
  assert.deepEqual(await sso.findLocalUserByToken('abc'), { id: 1 });
  assert.equal(llamadas, 1);
});
