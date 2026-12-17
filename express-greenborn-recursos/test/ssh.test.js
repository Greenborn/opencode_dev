// Tests del lector de intentos SSH con ejecutor inyectado (sin depender del journal del host).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsearLineaSsh, parsearRuidoSsh, crearLectorSsh } from '../src/ssh.js';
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

test('parsearRuidoSsh reconoce Connection closed y Disconnected de usuario inválido', () => {
  const cerrada = parsearRuidoSsh('2026-12-17T11:59:20+00:00 host sshd-session[7]: Connection closed by invalid user admin 5.5.5.5 port 4001 [preauth]');
  assert.deepEqual(cerrada, { ms: Date.parse('2026-12-17T11:59:20Z'), tipo: 'escaneo', motivo: 'usuario_invalido', usuario: 'admin', ip: '5.5.5.5' });
  const desconectada = parsearRuidoSsh('2026-12-17T11:59:21+00:00 host sshd[7]: Disconnected from invalid user test 5.5.5.6 port 4002 [preauth]');
  assert.deepEqual({ tipo: desconectada.tipo, motivo: desconectada.motivo, usuario: desconectada.usuario, ip: desconectada.ip }, { tipo: 'escaneo', motivo: 'usuario_invalido', usuario: 'test', ip: '5.5.5.6' });
});

test('parsearRuidoSsh reconoce escáneres sin identificación y protocolo inválido (sin usuario)', () => {
  const sinId = parsearRuidoSsh('2026-12-17T11:59:22+00:00 host sshd-session[8]: Did not receive identification string from 6.6.6.6 port 5555');
  assert.deepEqual({ tipo: sinId.tipo, motivo: sinId.motivo, usuario: sinId.usuario, ip: sinId.ip }, { tipo: 'escaneo', motivo: 'sin_identificacion', usuario: null, ip: '6.6.6.6' });
  const proto = parsearRuidoSsh("2026-12-17T11:59:23+00:00 host sshd-session[9]: Bad protocol version identification 'GET / HTTP/1.1' from 7.7.7.7 port 6666");
  assert.deepEqual({ tipo: proto.tipo, motivo: proto.motivo, usuario: proto.usuario, ip: proto.ip }, { tipo: 'escaneo', motivo: 'protocolo_invalido', usuario: null, ip: '7.7.7.7' });
});

test('parsearRuidoSsh reconoce Too many authentication failures con y sin "invalid user"', () => {
  const valido = parsearRuidoSsh('2026-12-17T11:59:24+00:00 host sshd-session[10]: Too many authentication failures for root from 8.8.8.1 port 7777 ssh2');
  assert.deepEqual({ tipo: valido.tipo, motivo: valido.motivo, usuario: valido.usuario, ip: valido.ip }, { tipo: 'escaneo', motivo: 'demasiados_intentos', usuario: 'root', ip: '8.8.8.1' });
  const inv = parsearRuidoSsh('2026-12-17T11:59:25+00:00 host sshd-session[11]: Too many authentication failures for invalid user guest from 8.8.8.2 port 7778 ssh2');
  assert.deepEqual({ usuario: inv.usuario, ip: inv.ip, motivo: inv.motivo }, { usuario: 'guest', ip: '8.8.8.2', motivo: 'demasiados_intentos' });
});

test('el ruido no se mezcla con fallido/aceptado y las líneas de fallo/aceptado no son ruido', () => {
  const ruido = '2026-12-17T11:59:20+00:00 host sshd[1]: Connection closed by invalid user x 1.1.1.1 port 1';
  const fallo = '2026-12-17T11:59:10+00:00 host sshd[123]: Failed password for lucho from 10.0.0.5 port 4242 ssh2';
  const aceptado = '2026-12-17T11:58:00+00:00 host sshd[2]: Accepted publickey for deploy from 10.0.0.9 port 1111 ssh2: ED25519 SHA256:abc';
  assert.equal(parsearLineaSsh(ruido), null);
  assert.equal(parsearRuidoSsh(fallo), null);
  assert.equal(parsearRuidoSsh(aceptado), null);
  assert.equal(parsearRuidoSsh('2026-12-17T11:58:00+00:00 host sshd[2]: Server listening on 0.0.0.0 port 22.'), null);
  assert.equal(parsearRuidoSsh('linea sin fecha valida'), null);
  assert.equal(parsearLineaSsh(fallo).tipo, 'fallido');
  assert.equal(parsearLineaSsh(aceptado).tipo, 'aceptado');
});

test('intentosPorMinuto y eventos no cuentan el ruido de escáneres', async () => {
  const lineas = [
    `${iso(AHORA - 30_000)} h sshd[1]: Failed password for a from 1.1.1.1 port 1 ssh2`,
    `${iso(AHORA - 40_000)} h sshd[1]: Connection closed by invalid user b 2.2.2.2 port 1 [preauth]`,
    `${iso(AHORA - 50_000)} h sshd[1]: Did not receive identification string from 3.3.3.3 port 1`,
  ].join('\n');
  const lector = crearLectorSsh({ ejecutar: async () => lineas, ahora: () => AHORA });
  const r = await lector.intentosPorMinuto(5);
  assert.equal(r.total_fallidos, 1);
  assert.equal(r.total_aceptados, 0);
  const ev = await lector.eventos(5, 10);
  assert.deepEqual(ev.eventos.map((e) => e.ip), ['1.1.1.1']);
});

test('escaneos resume por motivo, IPs distintas y top de IPs por ventana', async () => {
  const lineas = [
    `${iso(AHORA - 10_000)} h sshd[1]: Did not receive identification string from 9.9.9.9 port 1`,
    `${iso(AHORA - 20_000)} h sshd[1]: Did not receive identification string from 9.9.9.9 port 2`,
    `${iso(AHORA - 30_000)} h sshd[1]: Connection closed by invalid user root 9.9.9.8 port 3 [preauth]`,
    `${iso(AHORA - 40_000)} h sshd[1]: Too many authentication failures for root from 9.9.9.7 port 4 ssh2`,
    `${iso(AHORA - 3 * 60 * 60_000)} h sshd[1]: Did not receive identification string from 5.5.5.5 port 1`, // fuera de la ventana
    `${iso(AHORA - 45_000)} h sshd[1]: Failed password for a from 1.1.1.1 port 1 ssh2`, // no es ruido
  ].join('\n');
  const lector = crearLectorSsh({ ejecutar: async () => lineas, ahora: () => AHORA });
  const r = await lector.escaneos(5, 2);
  assert.equal(r.minutos, 5);
  assert.equal(r.total, 4);
  assert.deepEqual(r.por_motivo, { usuario_invalido: 1, sin_identificacion: 2, protocolo_invalido: 0, demasiados_intentos: 1 });
  assert.equal(r.ips_distintas, 3);
  assert.deepEqual(r.top_ips, [{ ip: '9.9.9.9', total: 2 }, { ip: '9.9.9.8', total: 1 }]);
});

test('app expone /v1/ssh/escaneos con la forma esperada y sin cambiar /v1/ssh/intentos', async (t) => {
  const lectorSsh = crearLectorSsh({
    ejecutar: async () => `${iso(AHORA - 60_000)} h sshd[1]: Did not receive identification string from 4.4.4.4 port 1`,
    ahora: () => AHORA,
  });
  const server = await iniciarServidor({ apiKey, port: 0, lectorSsh });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = { 'x-api-key': apiKey };
  const esc = await (await fetch(`${base}/v1/ssh/escaneos?minutos=5&top=3`, { headers })).json();
  assert.equal(esc.status, true);
  assert.deepEqual(Object.keys(esc.data).sort(), ['ips_distintas', 'minutos', 'por_motivo', 'top_ips', 'total']);
  assert.equal(esc.data.total, 1);
  assert.deepEqual(esc.data.top_ips, [{ ip: '4.4.4.4', total: 1 }]);
  const intentos = await (await fetch(`${base}/v1/ssh/intentos?minutos=5`, { headers })).json();
  assert.deepEqual(Object.keys(intentos.data).sort(), ['minutos', 'puntos', 'total_aceptados', 'total_fallidos']);
  assert.equal(intentos.data.total_fallidos, 0);
});
