import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { crearEntorno, SILENCIO } from './util/app.js';
import { manejadorErrores, envolver } from '../src/middlewares/errores.js';
import { validar } from '../src/middlewares/validar.js';
import { ErrorTienda } from '../src/errores.js';
import { hashPassword, verificarPassword } from '../src/util/password.js';

function app(rutas) {
  const a = express();
  a.use(express.json({ limit: '1kb' }));
  rutas(a);
  a.use(manejadorErrores(SILENCIO));
  return a;
}

test('errores y formato de respuesta', async () => {
  const a = app((x) => {
    x.get('/tienda', envolver(async () => { throw new ErrorTienda('ALGO', 'mensaje', { http: 409, datos: { a: 1 } }); }));
    x.get('/otro', envolver(async () => { throw new Error('detalle interno'); }));
    x.post('/q', validar({ body: { n: { tipo: 'entero', requerido: true } }, query: { activo: { tipo: 'booleano', porDefecto: false } } }), (req, res) => res.json(req.datos));
  });
  assert.deepEqual((await request(a).get('/tienda')).body, { status: false, codigo: 'ALGO', message: 'mensaje', data: { a: 1 } });
  const interno = await request(a).get('/otro');
  assert.equal(interno.status, 500);
  assert.ok(!JSON.stringify(interno.body).includes('detalle interno'));
  assert.equal((await request(a).post('/q').set('Content-Type', 'application/json').send('{mal')).status, 400);
  assert.deepEqual((await request(a).post('/q?activo=1').send({ n: 2 })).body, { query: { activo: true }, body: { n: 2 } });
  assert.equal((await request(a).post('/q').send({ n: '2' })).status, 400);
});

test('límite de uso', async () => {
  let ahora = new Date('2027-01-01T00:00:00Z');
  const e = await crearEntorno({ config: { limites: { checkout: { maximo: 2, ventanaMs: 1000 } } }, reloj: () => ahora });
  try {
    const a = app((x) => x.get('/l', e.ctx.limite('checkout'), (req, res) => res.json({})));
    assert.equal((await request(a).get('/l')).status, 200);
    assert.equal((await request(a).get('/l')).status, 200);
    const bloqueada = await request(a).get('/l');
    assert.equal(bloqueada.status, 429);
    assert.equal(bloqueada.headers['retry-after'], '1');
    ahora = new Date(ahora.getTime() + 1000);
    assert.equal((await request(a).get('/l')).status, 200);
    assert.throws(() => e.ctx.limite('inexistente'));
  } finally {
    await e.cerrar();
  }
});

test('idempotencia', async () => {
  const e = await crearEntorno();
  try {
    let ejecuciones = 0;
    let fallar = false;
    let esperar = null;
    const idem = e.ctx.idempotencia('prueba', {
      paraGuardar: (body) => ({ ...body, data: { ...body.data, token: undefined } }),
      restaurar: (body) => ({ ...body, data: { ...body.data, token: 'regenerado' } }),
    });
    const a = app((x) => x.post('/i', idem, envolver(async (req, res) => {
      ejecuciones += 1;
      if (esperar) await esperar;
      if (fallar) throw new ErrorTienda('FALLO', 'x', { http: 409 });
      res.status(201).json({ status: true, data: { n: ejecuciones, token: 'secreto' } });
    })));
    const pedir = (clave, cuerpo = { a: 1 }) => request(a).post('/i').set('Idempotency-Key', clave).send(cuerpo);

    assert.equal((await request(a).post('/i').send({})).body.codigo, 'IDEMPOTENCIA_REQUERIDA');
    const primera = await pedir('clave-0001');
    assert.equal(primera.body.data.token, 'secreto');
    const repetida = await pedir('clave-0001');
    assert.equal(repetida.status, 201);
    assert.deepEqual(repetida.body.data, { n: 1, token: 'regenerado' });
    assert.ok(!(await e.knex('tienda_idempotencia').first()).respuesta_json.includes('secreto'));
    assert.equal((await pedir('clave-0001', { a: 2 })).body.codigo, 'IDEMPOTENCIA_CONFLICTO');

    fallar = true;
    assert.equal((await pedir('clave-0002')).status, 409);
    fallar = false;
    assert.equal((await pedir('clave-0002')).status, 201);
    assert.equal(ejecuciones, 3);

    let soltar;
    esperar = new Promise((resolve) => { soltar = resolve; });
    const lenta = pedir('clave-0003').then((r) => r);
    while (ejecuciones < 4) await new Promise((resolve) => setTimeout(resolve, 5));
    const enCurso = await pedir('clave-0003');
    assert.equal(enCurso.body.codigo, 'IDEMPOTENCIA_EN_CURSO');
    assert.ok(enCurso.headers['retry-after']);
    soltar();
    assert.equal((await lenta).status, 201);
  } finally {
    await e.cerrar();
  }
});

test('contraseñas con scrypt', async () => {
  const hash = await hashPassword('una clave larga');
  assert.ok(hash.startsWith('scrypt$16384$8$1$'));
  assert.ok(await verificarPassword('una clave larga', hash));
  assert.ok(!(await verificarPassword('otra', hash)));
  assert.ok(!(await verificarPassword('otra', null)));
});
