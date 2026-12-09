import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import express from 'express';
import { createGoogle, DEFAULT_SCOPES } from '../src/index.js';
import { buildMime } from '../src/mime.js';

const dir = mkdtempSync(join(tmpdir(), 'gb-google-'));
const dbPath = join(dir, 'g.db');
const clientJson = { web: { client_id: 'id.apps', client_secret: 'secreto-cliente', redirect_uris: [] } };
const idToken = `x.${Buffer.from(JSON.stringify({ email: 'a@b.com' })).toString('base64url')}.y`;

class FakeOAuth extends EventEmitter {
  generateAuthUrl({ state }) { return `https://accounts.example/auth?state=${state}`; }
  async getToken() { return { tokens: { access_token: 'acceso', refresh_token: 'refresco', id_token: idToken, scope: 'email' } }; }
  setCredentials(c) { this.credentials = c; }
  async revokeToken() {}
}

const llamadas = [];
const llamadasCalendar = [];
const apis = {
  gmail: () => ({}),
  drive: () => ({}),
  calendar: () => ({ events: { insert: async (p) => {
    llamadasCalendar.push(p);
    return { data: { id: 'evento-1', summary: p.requestBody.summary } };
  } } }),
  sheets: (client) => ({ spreadsheets: { values: { update: async (p) => {
    llamadas.push(p);
    client.emit('tokens', { access_token: 'nuevo' });
    return { data: { updatedCells: 1 } };
  } } } }),
};

const crear = (extra = {}) => createGoogle({
  mode: 'multi', encryptionKey: 'k'.repeat(32), sqlitePath: dbPath, apis,
  createOAuthClient: () => new FakeOAuth(), logger: { error: () => {} }, ...extra,
});

let google;
before(() => { google = crear(); });
after(async () => { await google.close(); rmSync(dir, { recursive: true, force: true }); });

test('valida las opciones obligatorias', () => {
  assert.throws(() => createGoogle({ encryptionKey: 'k'.repeat(32) }), /mode/);
  assert.throws(() => createGoogle({ mode: 'multi', encryptionKey: 'corta' }), /encryptionKey/);
});

test('importa el cliente, inicia sesión, opera y cierra', async () => {
  await assert.rejects(google.getAuthUrl({ redirectUri: 'http://x/cb', userId: 1 }), { code: 'CLIENTE_NO_CONFIGURADO' });
  await assert.rejects(google.importClient('{no'), { code: 'CLIENTE_INVALIDO' });
  await google.importClient(JSON.stringify(clientJson));
  await assert.rejects(google.getAuthUrl({ userId: 1 }), { code: 'PARAMETRO_REQUERIDO' });

  const { state } = await google.getAuthUrl({ redirectUri: 'http://x/cb', userId: 1 });
  await assert.rejects(google.handleCallback({ code: 'c', state, userId: 2 }), { code: 'STATE_INVALIDO' });
  assert.equal((await google.handleCallback({ code: 'c', state })).email, 'a@b.com');
  await assert.rejects(google.handleCallback({ code: 'c', state }), { code: 'STATE_INVALIDO' });
  assert.equal((await google.getStatus(1)).connected, true);
  assert.equal((await google.getStatus(2)).connected, false);

  await google.forUser(1).sheets.write('hoja', 'A1', [['=1+1']]);
  assert.equal(llamadas[0].valueInputOption, 'RAW');
  await assert.rejects(google.forUser(2).sheets.write('hoja', 'A1', [[1]]), { code: 'SIN_SESION' });

  const crudo = readFileSync(dbPath).toString('latin1');
  for (const secreto of ['secreto-cliente', 'refresco', 'a@b.com']) assert.ok(!crudo.includes(secreto));

  assert.equal((await google.logout(1)).revoked, true);
  assert.equal((await google.getStatus(1)).connected, false);
});

test('calendar: createEvent llama a events.insert con el calendario y el evento', async () => {
  await google.importClient(JSON.stringify(clientJson));
  const { state } = await google.getAuthUrl({ redirectUri: 'http://x/cb', userId: 3 });
  await google.handleCallback({ code: 'c', state, userId: 3 });
  const evento = { summary: 'Reunión', start: { dateTime: '2026-12-10T10:00:00-03:00' }, end: { dateTime: '2026-12-10T11:00:00-03:00' } };
  const creado = await google.forUser(3).calendar.createEvent('calendario-x', evento);
  assert.equal(creado.id, 'evento-1');
  assert.deepEqual(llamadasCalendar[0], { calendarId: 'calendario-x', requestBody: evento });
  await assert.rejects(google.forUser(3).calendar.createEvent('', evento), { code: 'PARAMETRO_REQUERIDO' });
  await google.logout(3);
});

test('el correo conserva Bcc y no lee archivos del servidor', async () => {
  const mime = (await buildMime({ to: 'a@b.com', bcc: 'oculto@b.com', subject: 'Año', text: 'hola' })).toString();
  assert.match(mime, /Bcc: oculto@b\.com/);
  await assert.rejects(buildMime({ to: 'a@b.com', attachments: [{ path: '/etc/hostname' }] }), { code: 'MENSAJE_INVALIDO' });
});

test('router: el callback exige la cookie del navegador que pidió la URL', async () => {
  const app = express();
  const authMiddleware = (req, _res, next) => { req.user = { id: 7 }; next(); };
  app.use('/g', google.createRouter({ authMiddleware }));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/g`;
  try {
    assert.equal((await fetch(`${base}/client`, { method: 'POST' })).status, 404);
    const res = await fetch(`${base}/auth-url?redirectUri=http://x/cb`);
    const cookie = res.headers.get('set-cookie').split(';')[0];
    const state = new URL((await res.json()).url).searchParams.get('state');
    assert.equal((await fetch(`${base}/callback?code=c&state=${state}`)).status, 400);
    assert.equal((await fetch(`${base}/callback?code=c&state=${state}`, { headers: { cookie } })).status, 200);
    assert.equal((await (await fetch(`${base}/status`)).json()).connected, true);
  } finally {
    server.close();
  }
});

test('modo single exige adminMiddleware y no usa userId', async () => {
  const single = crear({ mode: 'single', clientJson, tablePrefix: 's_' });
  assert.throws(() => single.createRouter({ authMiddleware: () => {} }), /adminMiddleware/);
  assert.equal((await single.getStatus()).connected, false);
  await single.close();
});

test('getAuthUrl: scopes por defecto y pedido incremental', async () => {
  const capturas = [];
  class Captura extends FakeOAuth {
    generateAuthUrl(opts) { capturas.push(opts); return super.generateAuthUrl(opts); }
  }
  const g = createGoogle({
    mode: 'multi', encryptionKey: 'k'.repeat(32), sqlitePath: join(dir, 'inc.db'), apis,
    clientJson, createOAuthClient: () => new Captura(), logger: { error: () => {} },
  });
  try {
    await g.getAuthUrl({ redirectUri: 'http://x/cb', userId: 1 });
    assert.deepEqual(capturas[0].scope, [...DEFAULT_SCOPES]);
    assert.equal(capturas[0].include_granted_scopes, undefined);

    const extra = ['https://www.googleapis.com/auth/calendar.app.created'];
    await g.getAuthUrl({ redirectUri: 'http://x/cb', userId: 1, scopes: extra });
    assert.deepEqual(capturas[1].scope, extra);
    assert.equal(capturas[1].include_granted_scopes, true);

    for (const malo of [[], [''], [5], ['http://www.googleapis.com/auth/x'], ['https://evil.com/auth/x'], 'x']) {
      await assert.rejects(g.getAuthUrl({ redirectUri: 'http://x/cb', userId: 1, scopes: malo }), { code: 'SCOPES_INVALIDOS' });
    }
  } finally {
    await g.close();
  }
});
