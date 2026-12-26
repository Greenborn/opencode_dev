/** Los correos y textos legales usan la marca vigente (lo guardado desde el panel). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { crearEntorno } from './util/app.js';

const API = '/api/tienda';
const NOMBRE = 'Almacén Nuevo';
const EMAIL = 'nuevas-ventas@tienda.example';

async function conMarcaGuardada(fn) {
  const e = await crearEntorno({ config: { limites: { solicitud: { maximo: 100 } } } });
  try {
    const guardar = async () => {
      await e.ctx.servicios.configuracion.guardar({ clave: 'marca.nombre', valor: NOMBRE, usuario_id: null });
      await e.ctx.servicios.configuracion.guardar({ clave: 'marca.contacto.email', valor: EMAIL, usuario_id: null });
    };
    await fn(e, guardar);
  } finally {
    await e.cerrar();
  }
}

const enviar = async (e) => {
  e.emails.length = 0;
  await e.ctx.servicios.notificaciones.procesar();
  return e.emails;
};

test('avisos de pedido: destino del comercio y nombre vigentes, dentro de una transacción', () => conMarcaGuardada(async (e, guardar) => {
  await guardar();
  const pedido = { codigo: 'P1', total_cent: 1000, moneda: 'ARS', email: 'comprador@example.com' };
  await e.knex.transaction((trx) => e.ctx.servicios.notificaciones.encolarPedido({ evento: 'pedido.creado', pedido }, { trx }));
  const correos = await enviar(e);
  assert.deepEqual(correos.map((c) => c.para), ['comprador@example.com', EMAIL]);
  for (const c of correos) assert.ok(c.asunto.endsWith(NOMBRE), c.asunto);
}));

test('avisos de solicitud: destino y nombre vigentes', () => conMarcaGuardada(async (e, guardar) => {
  await guardar();
  const r = await request(e.app).post(`${API}/solicitudes`)
    .send({ tipo: 'contacto', nombre: 'Ana', email: 'ana@example.com', mensaje: 'Hola' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const correos = await enviar(e);
  assert.deepEqual(correos.map((c) => c.para), ['ana@example.com', EMAIL]);
  for (const c of correos) assert.ok(c.asunto.endsWith(NOMBRE), c.asunto);
}));

test('email de cuenta: nombre vigente', () => conMarcaGuardada(async (e, guardar) => {
  await guardar();
  const r = await request(e.app).post(`${API}/cuenta/registro`)
    .send({ email: 'ana@example.com', password: 'clave-larga-de-prueba-123', nombre: 'Ana' });
  assert.ok(r.status < 300, JSON.stringify(r.body));
  for (let i = 0; i < 50 && e.emails.length === 0; i += 1) await new Promise((ok) => setTimeout(ok, 10));
  assert.ok(e.emails[0].asunto.endsWith(NOMBRE), e.emails[0].asunto);
}));

test('textos legales por plantilla: marca vigente y la versión avanza', () => conMarcaGuardada(async (e, guardar) => {
  const { legal } = e.ctx.servicios;
  const antes = await legal.documento({ documento: 'privacidad' });
  await guardar();
  const despues = await e.knex.transaction((trx) => legal.documento({ documento: 'privacidad' }, { trx }));
  assert.ok(despues.contenido_md.includes(NOMBRE) && despues.contenido_md.includes(EMAIL));
  assert.ok(!despues.contenido_md.includes('Tienda de prueba'));
  assert.ok(despues.version > antes.version);
}));
