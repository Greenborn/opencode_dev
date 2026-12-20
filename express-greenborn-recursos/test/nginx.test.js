// Tests del lector de errores de nginx con lectura inyectada (sin depender del error_log del host).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsearLineaNginx, crearLectorNginx } from '../src/nginx.js';
import { iniciarServidor } from '../src/index.js';

const apiKey = 'k'.repeat(40);
const AHORA = new Date(2026, 11, 20, 12, 0, 30).getTime();
const linea = (hora, nivel, resto) => `2026/12/20 ${hora} [${nivel}] 123#0: *45 ${resto}`;

test('parsearLineaNginx extrae nivel, mensaje e IP del cliente', () => {
  const ev = parsearLineaNginx(linea('11:59:10', 'error', 'open() "/var/www/x" failed (2: No such file), client: 10.0.0.5, server: a.com, request: "GET /x?token=secreto HTTP/1.1", host: "a.com"'));
  assert.deepEqual(ev, {
    ms: new Date(2026, 11, 20, 11, 59, 10).getTime(),
    nivel: 'error',
    mensaje: 'open() "/var/www/x" failed (2: No such file)',
    ip: '10.0.0.5',
    linea: ev.linea,
  });
  assert.ok(ev.linea.includes('request: "GET /x?token=secreto HTTP/1.1"'), 'conserva la línea completa');
});

test('parsearLineaNginx ignora niveles que no son error y líneas basura', () => {
  assert.equal(parsearLineaNginx(linea('11:00:00', 'warn', 'algo raro')), null);
  assert.equal(parsearLineaNginx(linea('11:00:00', 'notice', 'signal process started')), null);
  assert.equal(parsearLineaNginx('no es una línea de log'), null);
  assert.equal(parsearLineaNginx(''), null);
});

test('parsearLineaNginx acepta crit y emerg, sin IP cuando no hay cliente', () => {
  const ev = parsearLineaNginx(linea('10:00:00', 'crit', 'SSL_do_handshake() failed'));
  assert.equal(ev.nivel, 'crit');
  assert.equal(ev.ip, null);
});

test('errores cuenta solo la ventana, agrupa por mensaje y arma la serie por minuto', async () => {
  const lineas = [
    linea('12:00:10', 'error', 'upstream timed out, client: 1.1.1.1, server: a'),
    linea('12:00:20', 'error', 'upstream timed out, client: 2.2.2.2, server: a'),
    linea('11:58:00', 'crit', 'otro problema'),
    linea('08:00:00', 'error', 'demasiado viejo'),
    linea('11:30:00', 'warn', 'ignorado'),
  ].join('\n');
  const lector = crearLectorNginx({ ruta: '/x', ahora: () => AHORA, leer: async () => ({ texto: lineas, truncado: false }) });
  const r = await lector.errores(10, { limite: 10, top: 5 });
  assert.equal(r.disponible, true);
  assert.equal(r.total_errores, 3);
  assert.deepEqual(r.por_nivel, { emerg: 0, alert: 0, crit: 1, error: 2 });
  assert.deepEqual(r.top_mensajes[0], { mensaje: 'upstream timed out', total: 2 });
  assert.equal(r.puntos.length, 10);
  assert.equal(r.puntos.reduce((a, p) => a + p.errores, 0), 3);
  assert.equal(r.eventos[0].mensaje, 'upstream timed out');
  assert.equal(r.eventos[0].ip, '2.2.2.2');
});

test('errores informa cuando el archivo no existe o no hay permiso', async () => {
  const noExiste = crearLectorNginx({ ahora: () => AHORA, leer: async () => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); } });
  assert.deepEqual(await noExiste.errores(5), { disponible: false, motivo: 'no_existe', minutos: 5 });
  const sinPermiso = crearLectorNginx({ ahora: () => AHORA, leer: async () => { throw Object.assign(new Error('x'), { code: 'EACCES' }); } });
  assert.equal((await sinPermiso.errores(5)).motivo, 'sin_permiso');
});

test('la ruta /v1/nginx/errores responde con el lector inyectado', async (t) => {
  const lectorNginx = { errores: async (minutos, opts) => ({ disponible: true, minutos, opts }) };
  const server = await iniciarServidor({ apiKey, port: 0, lectorNginx });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const res = await fetch(`http://127.0.0.1:${server.address().port}/v1/nginx/errores?minutos=30&limite=7&top=3`, { headers: { 'x-api-key': apiKey } });
  const body = await res.json();
  assert.equal(body.data.minutos, 30);
  assert.deepEqual(body.data.opts, { limite: 7, top: 3 });
});
