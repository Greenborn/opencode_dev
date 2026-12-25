import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import sgiEventos from '@greenborn/express-greenborn-sgi-eventos';
import { crearAvisosSgi } from '../src/index.js';
import { crearEntorno, crearKnex, migrar, SILENCIO } from './util/app.js';
import * as f from './util/fabricas.js';

const API = '/api/tienda';
const ARCO = ['acceso', 'rectificacion', 'cancelacion', 'oposicion'];
const PERSONALES = ['Nombre Secreto', 'titular@example.com', 'mensaje-reservado'];
const sinLimite = { limites: { solicitud: { maximo: 1000 }, consultaSolicitud: { maximo: 1000 } } };
const pausa = (ms = 20) => new Promise((resolver) => setTimeout(resolver, ms));

async function preparar({ config = {}, ...opciones } = {}) {
  let ahora = Date.parse('2026-12-21T15:00:00.000Z'); // lunes
  const reloj = () => new Date(ahora);
  const e = await crearEntorno({ config: { ...sinLimite, ...config }, reloj, ...opciones });
  const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
  const alta = (cambios = {}) => request(e.app).post(`${API}/solicitudes`)
    .send({ tipo: 'acceso', nombre: 'Nombre Secreto', email: 'titular@example.com', mensaje: 'mensaje-reservado', ...cambios });
  const ver = (codigo, email = 'titular@example.com') => request(e.app).get(`${API}/solicitudes/${codigo}`).set('X-Solicitud-Email', email);
  const verificar = (codigo, codigo_verificacion, email = 'titular@example.com') => request(e.app)
    .post(`${API}/solicitudes/${codigo}/verificar`).send({ email, codigo_verificacion });
  const fila = (codigo) => e.knex('tienda_solicitudes').where({ codigo }).first();
  const codigoDe = async (codigo) => e.ctx.tokens.codigoVerificacion(codigo, (await fila(codigo)).verificacion_emitida_en);
  const cambiar = async (codigo, cuerpo) => request(e.app).put(`${API}/admin/solicitudes/${(await fila(codigo)).id}`).set(admin.cabeceras).send(cuerpo);
  const panel = (ruta = '') => request(e.app).get(`${API}/admin/solicitudes${ruta}`).set(admin.cabeceras);
  const enviar = async () => {
    e.emails.length = 0;
    await e.ctx.servicios.notificaciones.procesar();
    return e.emails.slice();
  };
  return { e, admin, alta, ver, verificar, fila, codigoDe, cambiar, panel, enviar, avanzar: (ms) => { ahora += ms; } };
}

const cerrando = (fn, opciones) => async () => {
  const p = await preparar(opciones);
  try {
    await fn(p);
  } finally {
    await p.e.cerrar();
  }
};

const sinPersonales = (texto) => {
  for (const dato of PERSONALES) assert.ok(!texto.includes(dato), `${dato} en ${texto}`);
};

test('cada tipo ARCO: código, plazo, avisos a ambos y evento sin datos personales', cerrando(async (p) => {
  for (const tipo of ARCO) {
    p.e.eventos.length = 0;
    const r = await p.alta({ tipo });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const { codigo, estado, vence_en, verificacion_requerida } = r.body.data;
    assert.match(codigo, /^S[0-9A-F]{10}$/);
    assert.equal(estado, 'en_verificacion');
    assert.equal(verificacion_requerida, true);
    // Lunes 21/12: 10 corridos -> 31/12; 5 hábiles -> lunes 28/12 (hora argentina).
    assert.equal(vence_en, tipo === 'acceso' ? '2027-01-01T02:59:59.000Z' : '2026-12-29T02:59:59.000Z');
    const fila = await p.fila(codigo);
    assert.deepEqual([fila.tipo, fila.derecho, fila.version_politica], ['arco', tipo, '1']);

    const correos = await p.enviar();
    assert.deepEqual(correos.map((c) => c.para), ['titular@example.com', 'ventas@tienda.example']);
    assert.ok(correos[0].texto.includes(codigo) && correos[0].texto.includes(await p.codigoDe(codigo)));
    assert.ok(correos[0].texto.includes(`https://tienda.example/solicitudes/${codigo}`));
    assert.ok(correos[1].texto.includes(codigo) && correos[1].texto.includes('Fecha límite'));
    assert.ok(!correos[1].texto.includes(await p.codigoDe(codigo)));
    for (const c of correos) sinPersonales(`${c.asunto} ${c.texto}`);
    const bandeja = await p.e.knex('tienda_avisos').select('datos_json');
    for (const a of bandeja) {
      sinPersonales(a.datos_json);
      assert.ok(!a.datos_json.includes(await p.codigoDe(codigo)), 'el código de verificación no se guarda');
    }

    const arco = p.e.eventos.filter((x) => x.evento === 'solicitud.arco');
    assert.equal(arco.length, 1);
    assert.deepEqual(Object.keys(arco[0].datos), ['solicitud_id', 'codigo', 'derecho', 'creado_en', 'vence_en']);
    sinPersonales(JSON.stringify(p.e.eventos));
  }
}));

test('contacto no pide verificación ni tiene plazo; datos de más se rechazan', cerrando(async (p) => {
  const r = await p.alta({ tipo: 'contacto' });
  assert.deepEqual([r.body.data.estado, r.body.data.vence_en, r.body.data.verificacion_requerida], ['recibida', null, false]);
  assert.equal((await p.enviar()).length, 2);
  assert.ok(!p.e.eventos.some((x) => x.evento === 'solicitud.arco'));
  for (const extra of [{ documento: '30111222' }, { domicilio: 'Calle 1' }, { derecho: 'acceso' }]) {
    assert.equal((await p.alta(extra)).status, 400);
  }
  assert.equal((await p.alta({ tipo: 'borrado' })).status, 400);
  assert.equal((await p.cambiar(r.body.data.codigo, { estado: 'en_proceso' })).status, 200);
}));

test('seguimiento: exige código y email, y no expone datos personales', cerrando(async (p) => {
  const { codigo } = (await p.alta()).body.data;
  const bien = await p.ver(codigo, ' TITULAR@example.com ');
  assert.equal(bien.status, 200);
  assert.equal(bien.headers['cache-control'], 'no-store');
  assert.deepEqual(Object.keys(bien.body.data).sort(), ['cerrada_en', 'codigo', 'creado_en', 'derecho', 'estado', 'respuesta_resumen', 'tipo', 'vence_en', 'verificada']);
  sinPersonales(JSON.stringify(bien.body));
  const otro = await p.ver(codigo, 'otro@example.com');
  const inexistente = await p.ver('S0000000000');
  assert.deepEqual([otro.status, otro.body], [404, inexistente.body]);
  assert.equal((await request(p.e.app).get(`${API}/solicitudes/${codigo}`)).status, 400);
  assert.equal((await p.verificar(codigo, await p.codigoDe(codigo), 'otro@example.com')).status, 404);
}));

test('verificación: código erróneo, bloqueo, reenvío, vencimiento y paso a en_proceso', cerrando(async (p) => {
  const { codigo } = (await p.alta()).body.data;
  const bueno = await p.codigoDe(codigo);
  const malo = bueno === '000000' ? '000001' : '000000';
  for (let i = 0; i < 5; i += 1) assert.equal((await p.verificar(codigo, malo)).body.codigo, 'CODIGO_INVALIDO');
  assert.equal((await p.verificar(codigo, bueno)).body.codigo, 'CODIGO_BLOQUEADO');

  p.avanzar(60 * 1000);
  await p.enviar();
  assert.equal((await request(p.e.app).post(`${API}/solicitudes/${codigo}/reenviar`).send({ email: 'titular@example.com' })).status, 200);
  const reenviado = await p.enviar();
  assert.deepEqual(reenviado.map((c) => c.para), ['titular@example.com']);
  const nuevo = await p.codigoDe(codigo);
  assert.ok(reenviado[0].texto.includes(nuevo));

  p.avanzar(25 * 60 * 60 * 1000);
  assert.equal((await p.verificar(codigo, nuevo)).body.codigo, 'CODIGO_VENCIDO');
  await request(p.e.app).post(`${API}/solicitudes/${codigo}/reenviar`).send({ email: 'titular@example.com' });
  await p.enviar();
  const r = await p.verificar(codigo, await p.codigoDe(codigo));
  assert.deepEqual([r.status, r.body.data.estado, r.body.data.verificada], [200, 'en_proceso', true]);
  const avisos = await p.enviar();
  assert.deepEqual(avisos.map((c) => c.para), ['titular@example.com', 'ventas@tienda.example']);
  assert.ok(avisos.every((c) => c.texto.includes('en proceso')));
  const otra = await request(p.e.app).post(`${API}/solicitudes/${codigo}/reenviar`).send({ email: 'titular@example.com' });
  assert.equal(otra.body.codigo, 'SOLICITUD_NO_ADMITE_VERIFICACION');
}));

test('panel: estados, avisos por cada cambio, auditoría y permisos', cerrando(async (p) => {
  const { codigo } = (await p.alta()).body.data;
  for (const estado of ['en_proceso', 'rechazada']) {
    assert.equal((await p.cambiar(codigo, { estado })).body.codigo, 'SOLICITUD_SIN_VERIFICAR');
  }
  assert.equal((await p.cambiar(codigo, { estado: 'respondida' })).body.codigo, 'TRANSICION_INVALIDA');
  assert.equal((await p.cambiar(codigo, { estado: 'en_proceso', verificada_manualmente: true })).status, 400);
  await p.verificar(codigo, await p.codigoDe(codigo));
  await p.enviar();

  const r = await p.cambiar(codigo, { estado: 'respondida', respuesta_resumen: 'Se envió el detalle' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.data.estado, r.body.data.dias_restantes, r.body.data.transiciones], ['respondida', null, []]);
  assert.ok(r.body.data.cerrada_en);
  assert.ok(!('verificacion_emitida_en' in r.body.data));
  const correos = await p.enviar();
  assert.deepEqual(correos.map((c) => c.para), ['titular@example.com', 'ventas@tienda.example']);
  for (const c of correos) {
    assert.ok(c.texto.includes('respondida') && !c.texto.includes('Se envió el detalle'));
    sinPersonales(c.texto);
  }
  assert.equal((await p.ver(codigo)).body.data.respuesta_resumen, 'Se envió el detalle');

  const rechazo = (await p.alta({ tipo: 'oposicion' })).body.data.codigo;
  await p.verificar(rechazo, await p.codigoDe(rechazo));
  assert.equal((await p.cambiar(rechazo, { estado: 'rechazada' })).body.data.estado, 'rechazada');

  const auditoria = await p.e.knex('tienda_auditoria').where({ recurso: 'solicitudes', recurso_id: String((await p.fila(codigo)).id) });
  assert.deepEqual(auditoria.map((a) => a.accion), ['crear', 'estado', 'estado']);
  assert.equal(auditoria[2].usuario_id, p.admin.id);

  const lista = (await p.panel('?tipo=arco&estado=respondida&derecho=acceso')).body.data;
  assert.deepEqual([lista.total, lista.email_disponible, lista.items[0].codigo], [1, true, codigo]);
  const sinPermiso = await p.e.crearUsuario({ roles: ['TIENDA_CATALOGO'] });
  assert.equal((await request(p.e.app).get(`${API}/admin/solicitudes`).set(sinPermiso.cabeceras)).status, 403);
}));

test('vencimiento: pasa a vencida con aviso a ambos y admite respuesta tardía', cerrando(async (p) => {
  const { codigo } = (await p.alta({ tipo: 'rectificacion' })).body.data;
  await p.verificar(codigo, await p.codigoDe(codigo));
  const contacto = (await p.alta({ tipo: 'contacto' })).body.data.codigo;
  await p.enviar();
  assert.equal((await p.panel(`/${(await p.fila(codigo)).id}`)).body.data.dias_restantes, 7);
  await p.e.tienda.tareas.ejecutar('vencerSolicitudes');
  assert.equal((await p.fila(codigo)).estado, 'en_proceso');

  p.avanzar(8 * 24 * 60 * 60 * 1000);
  await p.e.tienda.tareas.ejecutar('vencerSolicitudes');
  assert.equal((await p.fila(codigo)).estado, 'vencida');
  assert.equal((await p.fila(contacto)).estado, 'recibida');
  const correos = await p.enviar();
  assert.deepEqual(correos.map((c) => c.para), ['titular@example.com', 'ventas@tienda.example']);
  assert.equal((await p.panel(`/${(await p.fila(codigo)).id}`)).body.data.dias_restantes, -1);
  assert.equal((await p.cambiar(codigo, { estado: 'respondida' })).status, 200);
}));

test('arrepentimiento: exige pedido, lo vincula solo si el email coincide y calcula el plazo', cerrando(async (p) => {
  const pedido = await f.crearPedido(p.e.knex, { email: 'titular@example.com', estado: 'entregado', total_cent: 5000 });
  await p.e.knex('tienda_pedido_eventos').insert({
    pedido_id: pedido.id, tipo: 'estado', estado_nuevo: 'entregado', actor: 'admin', visible_cliente: true, creado_en: '2026-12-10T12:00:00.000Z',
  });
  const falta = await p.alta({ tipo: 'arrepentimiento' });
  assert.deepEqual([falta.status, Object.keys(falta.body.errors)], [400, ['pedido_codigo']]);

  const propio = await p.alta({ tipo: 'arrepentimiento', pedido_codigo: pedido.codigo.toLowerCase() });
  const ajeno = await p.alta({ tipo: 'arrepentimiento', pedido_codigo: pedido.codigo, email: 'otro@example.com' });
  const inexistente = await p.alta({ tipo: 'arrepentimiento', pedido_codigo: 'NOEXISTE' });
  // Las tres respuestas tienen la misma forma: no delatan qué pedidos existen.
  for (const r of [propio, ajeno, inexistente]) assert.deepEqual([r.status, r.body.data.estado], [201, 'en_verificacion']);

  const eventos = p.e.eventos.filter((x) => x.evento === 'solicitud.arrepentimiento').map((x) => x.datos);
  assert.deepEqual(Object.keys(eventos[0]), ['solicitud_id', 'codigo', 'pedido_id', 'total_cent', 'moneda', 'creado_en']);
  assert.deepEqual([eventos[0].pedido_id, eventos[0].total_cent, eventos[0].moneda], [pedido.id, 5000, 'ARS']);
  assert.deepEqual([eventos[1].pedido_id, eventos[1].total_cent], [null, null]);

  const detalle = async (r) => (await p.panel(`/${(await p.fila(r.body.data.codigo)).id}`)).body.data.arrepentimiento;
  // Entregado el 10/12, pedido el 21/12: venció el 20/12.
  assert.deepEqual(await detalle(propio), { pedido_coincide: true, plazo_hasta: '2026-12-21T02:59:59.000Z', dentro_de_plazo: false });
  assert.deepEqual(await detalle(ajeno), { pedido_coincide: false, plazo_hasta: null, dentro_de_plazo: null });
}));

test('límite de altas por email normalizado y por IP', async () => {
  const config = { limites: { solicitud: { maximo: 2 } } };
  const porEmail = await preparar({ config });
  try {
    porEmail.e.app.set('trust proxy', true);
    const desde = (ip, email) => porEmail.alta({ email }).set('X-Forwarded-For', ip);
    assert.equal((await desde('10.0.0.1', 'a@example.com')).status, 201);
    assert.equal((await desde('10.0.0.2', 'A+x@Example.com')).status, 201);
    assert.equal((await desde('10.0.0.3', 'a@example.com')).status, 429);
    assert.equal((await desde('10.0.0.3', 'b@example.com')).status, 201);
    assert.equal((await desde('10.0.0.3', 'c@example.com')).status, 429);
    assert.equal(porEmail.e.eventos.filter((x) => x.evento === 'solicitud.arco').length, 3);
  } finally {
    await porEmail.e.cerrar();
  }
});

test('sin enviarEmail la solicitud se crea igual y el panel puede verificarla a mano', cerrando(async (p) => {
  p.e.ctx.enviarEmail = null;
  const r = await p.alta();
  assert.deepEqual([r.status, r.body.data.estado, r.body.data.verificacion_requerida], [201, 'recibida', false]);
  assert.equal((await p.e.knex('tienda_avisos')).length, 0);
  assert.equal((await p.panel()).body.data.email_disponible, false);
  const { codigo } = r.body.data;
  assert.equal((await p.cambiar(codigo, { estado: 'en_proceso' })).body.codigo, 'SOLICITUD_SIN_VERIFICAR');
  assert.equal((await p.cambiar(codigo, { estado: 'en_proceso', verificada_manualmente: true })).status, 200);
  const reenvio = await request(p.e.app).post(`${API}/solicitudes/${codigo}/reenviar`).send({ email: 'titular@example.com' });
  assert.equal(reenvio.body.codigo, 'EMAIL_NO_DISPONIBLE');
}));

test('SGI: un evento por solicitud con campos exactos; caído, lento o sin configurar no rompe', cerrando(async (p) => {
  const enviados = [];
  let modo = 'bien';
  const sgi = sgiEventos.crear({
    url: 'http://sgi.invalid/eventos',
    api_key: 'clave-de-prueba',
    logger: SILENCIO,
    fetch: async (_url, opciones) => {
      if (modo === 'caido') throw new Error('SGI caído (simulado)');
      if (modo === 'lento') await pausa(200);
      enviados.push(JSON.parse(opciones.body));
      return { ok: true, status: 200 };
    },
  });
  let destino = crearAvisosSgi({ sgi, logger: SILENCIO });
  for (const evento of ['solicitud.creada', 'solicitud.arco', 'solicitud.arrepentimiento', 'solicitud.cambiada']) {
    p.e.ctx.eventos.en(evento, (datos) => { destino.alEvento(evento, datos); });
  }
  const { codigo } = (await p.alta()).body.data;
  await p.alta({ tipo: 'arrepentimiento', pedido_codigo: 'X1' });
  await p.alta({ tipo: 'contacto' });
  await p.verificar(codigo, await p.codigoDe(codigo));
  await pausa();
  assert.deepEqual(enviados.map((x) => x.tipo), ['solicitud_arco', 'solicitud_arrepentimiento']);
  assert.deepEqual(Object.keys(enviados[0].datos), ['solicitud_id', 'codigo', 'derecho', 'creado_en', 'vence_en']);
  assert.deepEqual(Object.keys(enviados[1].datos), ['solicitud_id', 'codigo', 'pedido_id', 'total_cent', 'moneda', 'creado_en']);
  sinPersonales(JSON.stringify(enviados));

  modo = 'caido';
  assert.equal((await p.alta()).status, 201);
  modo = 'lento';
  const antes = enviados.length;
  assert.equal((await p.alta()).status, 201);
  assert.equal(enviados.length, antes, 'la respuesta no espera al SGI');
  await pausa(250);
  destino = crearAvisosSgi({ sgi: sgiEventos.crear({ url: '', api_key: '', logger: SILENCIO }), logger: SILENCIO });
  assert.equal((await p.alta()).status, 201);
}));

test('la migración conserva las solicitudes anteriores', async () => {
  const knex = crearKnex();
  try {
    await migrar(knex);
    const { up, down } = await import('../migrations/20270101000009_tienda_legal.js');
    process.env.TIENDA_CONFIRM_DROP = 'si-borrar-datos';
    try {
      await down(knex);
    } finally {
      delete process.env.TIENDA_CONFIRM_DROP;
    }
    const fecha = '2026-12-01T00:00:00.000Z';
    const vieja = (codigo, estado) => ({ codigo, tipo: 'arrepentimiento', nombre: 'A', email: 'a@example.com', estado, creado_en: fecha, actualizado_en: fecha });
    await knex('tienda_solicitudes').insert([vieja('S1', 'nueva'), vieja('S2', 'resuelta')]);
    await up(knex);
    const filas = await knex('tienda_solicitudes').orderBy('id');
    assert.deepEqual(filas.map((x) => [x.estado, x.derecho, x.verificada_en, x.cerrada_en]), [
      ['recibida', 'arrepentimiento', fecha, null], ['respondida', 'arrepentimiento', fecha, fecha],
    ]);
  } finally {
    await knex.destroy();
  }
});
