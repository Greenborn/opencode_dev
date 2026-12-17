// Tests del lector de intentos SSH con ejecutor inyectado (sin depender del journal del host).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsearLineaSsh, crearLectorSsh } from '../src/ssh.js';
import { iniciarServidor } from '../src/index.js';

const apiKey = 'k'.repeat(40);
const AHORA = Date.parse('2026-12-17T12:00:30.000Z');
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', '+00:00');

test('parsearLineaSsh reconoce Failed password con usuario válido e inválido', () => {
  const valido = parsearLineaSsh('2026-12-17T11:59:10+00:00 host sshd[123]: Failed password for lucho from 10.0.0.5 port 4242 ssh2');
  assert.deepEqual(valido, { ms: Date.parse('2026-12-17T11:59:10Z'), tipo: 'fallido', usuario: 'lucho', ip: '10.0.0.5' });
  const invalido = parsearLineaSsh('2026-12-17T11:59:11+00:00 host sshd-session[9]: Failed password for invalid user admin from 1.2.3.4 port 5 ssh2');
  assert.equal(invalido.usuario, 'admin');
  assert.equal(invalido.ip, '1.2.3.4');
  assert.equal(invalido.tipo, 'fallido');
});

test('parsearLineaSsh no cuenta la línea Invalid user (el intento lo cuenta la línea Failed)', () => {
  assert.equal(parsearLineaSsh('2026-12-17T11:59:12+00:00 host sshd[1]: Invalid user test from 8.8.8.8 port 22'), null);
  const ev = parsearLineaSsh('2026-12-17T11:59:13+00:00 host sshd-session[1]: Failed password for invalid user test from 8.8.8.8 port 22 ssh2');
  assert.deepEqual({ tipo: ev.tipo, usuario: ev.usuario, ip: ev.ip }, { tipo: 'fallido', usuario: 'test', ip: '8.8.8.8' });
});

test('parsearLineaSsh reconoce Accepted publickey como aceptado', () => {
  const ev = parsearLineaSsh('2026-12-17T11:58:00+00:00 host sshd[2]: Accepted publickey for deploy from 10.0.0.9 port 1111 ssh2: ED25519 SHA256:abc');
  assert.deepEqual({ tipo: ev.tipo, usuario: ev.usuario, ip: ev.ip }, { tipo: 'aceptado', usuario: 'deploy', ip: '10.0.0.9' });
});

test('parsearLineaSsh devuelve null para líneas no relevantes', () => {
  assert.equal(parsearLineaSsh('2026-12-17T11:58:00+00:00 host sshd[2]: Server listening on 0.0.0.0 port 22.'), null);
  assert.equal(parsearLineaSsh('linea sin fecha valida'), null);
  assert.equal(parsearLineaSsh(''), null);
});

test('intentosPorMinuto devuelve todos los minutos con ceros y cuenta en el minuto correcto', async () => {
  const lineas = [
    `${iso(AHORA - 30_000)} h sshd[1]: Failed password for a from 1.1.1.1 port 1 ssh2`, // minuto actual
    `${iso(AHORA - 90_000)} h sshd[1]: Failed password for a from 1.1.1.1 port 1 ssh2`, // hace 2 min aprox
    `${iso(AHORA - 95_000)} h sshd[1]: Accepted password for a from 2.2.2.2 port 1 ssh2`,
    `${iso(AHORA - 3 * 60 * 60_000)} h sshd[1]: Failed password for a from 3.3.3.3 port 1 ssh2`, // fuera de la ventana
  ].join('\n');
  const lector = crearLectorSsh({ ejecutar: async () => lineas, ahora: () => AHORA });
  const r = await lector.intentosPorMinuto(5);
  assert.equal(r.minutos, 5);
  assert.equal(r.puntos.length, 5);
  assert.equal(r.total_fallidos, 2);
  assert.equal(r.total_aceptados, 1);
  assert.equal(r.puntos.reduce((s, p) => s + p.fallidos + p.aceptados, 0), 3);
  assert.equal(r.puntos[4].fallidos, 1); // último punto = minuto actual
  assert.equal(r.puntos[4].minuto, new Date(Math.floor(AHORA / 60_000) * 60_000).toISOString());
  assert.equal(r.puntos[2].aceptados, 1); // minuto 11:58 (aceptado a las 11:58:55)
  assert.equal(r.puntos[3].fallidos, 1); // minuto 11:59
  assert.equal(r.puntos[0].fallidos + r.puntos[0].aceptados, 0);
});

test('eventos ordena de más reciente a más antiguo y trunca al límite', async () => {
  const lineas = [0, 1, 2, 3, 4].map((i) => `${iso(AHORA - (i + 1) * 60_000)} h sshd[1]: Failed password for u${i} from 9.9.9.${i} port 1 ssh2`).join('\n');
  const lector = crearLectorSsh({ ejecutar: async () => lineas, ahora: () => AHORA });
  const r = await lector.eventos(10, 3);
  assert.equal(r.truncado, true);
  assert.deepEqual(r.eventos.map((e) => e.usuario), ['u0', 'u1', 'u2']);
  const completo = await lector.eventos(10, 500);
  assert.equal(completo.truncado, false);
  assert.equal(completo.eventos.length, 5);
  for (let i = 1; i < completo.eventos.length; i++) {
    assert.ok(completo.eventos[i - 1].fecha > completo.eventos[i].fecha);
  }
});

test('app expone /v1/ssh con API key y devuelve la forma esperada', async (t) => {
  const lectorSsh = crearLectorSsh({
    ejecutar: async () => `${iso(AHORA - 60_000)} h sshd[1]: Failed password for x from 4.4.4.4 port 1 ssh2`,
    ahora: () => AHORA,
  });
  const server = await iniciarServidor({ apiKey, port: 0, lectorSsh });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const sinKey = await fetch(`${base}/v1/ssh/intentos?minutos=5`);
  assert.equal(sinKey.status, 401);
  const headers = { 'x-api-key': apiKey };
  const intentos = (await (await fetch(`${base}/v1/ssh/intentos?minutos=5`, { headers })).json());
  assert.equal(intentos.status, true);
  assert.equal(intentos.data.minutos, 5);
  assert.equal(intentos.data.puntos.length, 5);
  assert.equal(intentos.data.total_fallidos, 1);
  const eventos = (await (await fetch(`${base}/v1/ssh/eventos?minutos=5&limite=10`, { headers })).json());
  assert.equal(eventos.status, true);
  assert.deepEqual(Object.keys(eventos.data).sort(), ['eventos', 'minutos', 'truncado']);
  assert.deepEqual(eventos.data.eventos[0].ip, '4.4.4.4');
});
