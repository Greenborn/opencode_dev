import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { createSsoAuth } from '@greenborn/express-greenborn-sso-back';
import { crearTienda, opcionesSsoTienda, crearAdministrador } from '../src/index.js';
import { cuitValido } from '../src/dominio/fiscal.js';
import { crearKnex, migrar, configBase, SILENCIO, SECRETO } from './util/app.js';
import * as f from './util/fabricas.js';

const CLAVE = 'clave-segura-1';

/** Montaje como en producción: sso-back con `opcionesSsoTienda`. */
async function entorno({ config = {} } = {}) {
  const knex = crearKnex();
  await migrar(knex);
  const emails = [];
  const eventos = [];
  const deSso = new Map(); // token SSO -> usuario que devuelve el SSO simulado
  const sso = createSsoAuth({
    ...opcionesSsoTienda({ knex, tokenTtlMs: 60000 }),
    rateLimit: false,
    logger: SILENCIO,
    ssoClient: {
      verifyToken: async (token) => ({ data: { success: deSso.has(token), data: { valid: deSso.has(token), user: deSso.get(token) } } }),
      extendSession: async (token) => ({ data: { success: deSso.has(token), data: { bearer_token: token, user: deSso.get(token) } } }),
      logout: async () => ({ data: { success: true } }),
    },
  });
  const tienda = crearTienda({
    knex, sso, secretoPedidos: SECRETO, logger: SILENCIO,
    config: configBase({ limites: { registro: { maximo: 1000 }, recuperacion: { maximo: 1000 } }, ...config }),
    enviarEmail: async (e) => { emails.push(e); },
    alEvento: async (evento, datos) => { eventos.push({ evento, datos }); },
  });
  await tienda.listo;
  const app = express();
  app.use(express.json());
  app.use('/api/user', sso.router);
  app.use('/api/tienda', tienda.router);

  const api = (metodo, url, token) => {
    const r = request(app)[metodo](url);
    return token ? r.set('Authorization', `Bearer ${token}`) : r;
  };
  const post = (ruta, cuerpo, token) => api('post', `/api/tienda${ruta}`, token).send(cuerpo);
  const ingresar = (username, password) => api('post', '/api/user/login').send({ username, password });
  const tokenDeEmail = (email) => /#t=([\w-]+)/.exec(emails.filter((e) => e.para === email).at(-1).texto)[1];
  async function cuenta(email, password = CLAVE) {
    await post('/cuenta/registro', { email, password, nombre: 'Ana' });
    await post('/cuenta/verificar', { token: tokenDeEmail(email), password });
    return (await ingresar(email, password)).body.data.token;
  }
  return {
    knex, sso, tienda, app, emails, eventos, deSso, api, post, ingresar, tokenDeEmail, cuenta,
    async cerrar() { tienda.cerrar(); await knex.destroy(); },
  };
}

test('registro, verificación, ingreso y asociación de pedidos solo al verificar', async () => {
  const e = await entorno();
  try {
    const pedido = await f.crearPedido(e.knex, { email: 'Ana@Example.com' });
    const alta = await e.post('/cuenta/registro', { email: 'ana@example.com', password: CLAVE, nombre: 'Ana' });
    assert.equal(alta.status, 200);
    assert.equal((await e.ingresar('ana@example.com', CLAVE)).status, 401);
    const leer = () => e.knex('tienda_pedidos').where({ id: pedido.id }).first();
    assert.equal((await leer()).usuario_id, null);

    const token = e.tokenDeEmail('ana@example.com');
    assert.equal((await e.post('/cuenta/verificar', { token, password: 'otra-clave-99' })).body.codigo, 'PASSWORD_INCORRECTA');
    assert.equal((await e.post('/cuenta/verificar', { token, password: CLAVE })).status, 200);
    assert.equal((await e.post('/cuenta/verificar', { token, password: CLAVE })).body.codigo, 'TOKEN_INVALIDO');
    assert.ok((await leer()).usuario_id);

    const ingreso = await e.ingresar('ANA@example.com', CLAVE);
    assert.equal(ingreso.status, 200);
    assert.deepEqual(ingreso.body.data.user.roles, ['CLIENTE']);
    assert.equal(ingreso.body.data.user.password_hash, undefined);
    assert.ok((await e.api('get', '/api/tienda/mi/perfil', ingreso.body.data.token)).body.data.email_verificado);
    assert.deepEqual(e.eventos.map((x) => x.evento), ['cuenta.registrada', 'cuenta.verificada']);
  } finally {
    await e.cerrar();
  }
});

test('registro y recuperación responden igual exista o no la cuenta', async () => {
  const e = await entorno();
  try {
    await e.cuenta('ana@example.com');
    const registrar = (email) => e.post('/cuenta/registro', { email, password: 'otra-clave-99', nombre: 'X' });
    const [nueva, existente] = [await registrar('nueva@example.com'), await registrar('ana@example.com')];
    assert.deepEqual([nueva.status, nueva.body], [existente.status, existente.body]);
    assert.equal((await registrar('nueva@example.com')).status, 200);
    // La cuenta verificada no se modifica.
    assert.equal((await e.ingresar('ana@example.com', CLAVE)).status, 200);
    assert.equal((await e.ingresar('ana@example.com', 'otra-clave-99')).status, 401);
    assert.ok(!e.emails.at(-2).texto.includes('#t='));

    const si = await e.post('/cuenta/recuperar', { email: 'ana@example.com' });
    const antes = e.emails.length;
    const no = await e.post('/cuenta/recuperar', { email: 'nadie@example.com' });
    assert.deepEqual([si.status, si.body], [no.status, no.body]);
    assert.equal(e.emails.length, antes);
    assert.deepEqual((await e.ingresar('nadie@example.com', CLAVE)).body, (await e.ingresar('ana@example.com', 'mala-clave-1')).body);
  } finally {
    await e.cerrar();
  }
});

test('restablecer: un solo uso, vence y cierra las demás sesiones', async () => {
  const e = await entorno();
  try {
    const sesion = await e.cuenta('ana@example.com');
    await e.post('/cuenta/recuperar', { email: 'ana@example.com' });
    const vencido = e.tokenDeEmail('ana@example.com');
    await e.knex('tienda_tokens_cuenta').where({ tipo: 'recuperar' }).update({ vence_en: '2000-01-01T00:00:00.000Z' });
    assert.equal((await e.post('/cuenta/restablecer', { token: vencido, password: 'nueva-clave-22' })).body.codigo, 'TOKEN_INVALIDO');

    await e.post('/cuenta/recuperar', { email: 'ana@example.com' });
    const token = e.tokenDeEmail('ana@example.com');
    assert.equal((await e.post('/cuenta/restablecer', { token, password: 'nueva-clave-22' })).status, 200);
    assert.equal((await e.post('/cuenta/restablecer', { token, password: 'nueva-clave-33' })).status, 400);
    assert.equal((await e.api('get', '/api/tienda/mi/perfil', sesion)).status, 400); // token local revocado sin unique_id: sso-back responde 400
    assert.equal((await e.ingresar('ana@example.com', CLAVE)).status, 401);
    assert.equal((await e.ingresar('ana@example.com', 'nueva-clave-22')).status, 200);
  } finally {
    await e.cerrar();
  }
});

test('toma de cuenta: el dueño entra con Google y se anula la cuenta sin verificar', async () => {
  const e = await entorno();
  try {
    // El atacante registra un email ajeno.
    await e.post('/cuenta/registro', { email: 'victima@example.com', password: CLAVE, nombre: 'Atacante' });
    const enlace = e.tokenDeEmail('victima@example.com');
    const usuario = await e.knex('user').where({ email: 'victima@example.com' }).first();
    await e.knex('user_tokens').insert({ token: 'sesion-previa', user_id: usuario.id, is_active: true });

    e.deSso.set('google-1', { id: 9, email: 'Victima@example.com', name: 'Víctima' });
    const yo = await e.api('get', '/api/user/me?unique_id=u1', 'google-1');
    assert.equal(yo.status, 200);
    assert.equal(yo.body.user.id, usuario.id);
    assert.equal((await e.api('get', '/api/tienda/mi/perfil?unique_id=u1', 'google-1')).body.data.nombre, null);

    assert.equal((await e.ingresar('victima@example.com', CLAVE)).status, 401);
    assert.equal((await e.api('get', '/api/tienda/mi/perfil', 'sesion-previa')).status, 400); // token local revocado sin unique_id: sso-back responde 400
    assert.equal((await e.post('/cuenta/verificar', { token: enlace, password: CLAVE })).status, 400);

    // Idempotente: en una cuenta ya verificada no toca la contraseña.
    await e.knex('user').where({ id: usuario.id }).update({ password_hash: 'x' });
    await e.api('get', '/api/user/me?unique_id=u1', 'google-1');
    assert.equal((await e.knex('user').where({ id: usuario.id }).first()).password_hash, 'x');
  } finally {
    await e.cerrar();
  }
});

test('Google crea la cuenta con rol CLIENTE por nombre y no toca cuentas del proyecto', async () => {
  const e = await entorno();
  try {
    e.deSso.set('g2', { id: 1, email: 'nuevo@example.com', name: 'Nuevo' });
    const nuevo = await e.api('get', '/api/user/me?unique_id=u', 'g2');
    assert.deepEqual(nuevo.body.user.roles, ['CLIENTE']);

    const [{ id }] = await e.knex('user').insert({ email: 'propia@example.com', password_hash: 'h', status: 1 }).returning('id');
    e.deSso.set('g3', { id: 2, email: 'propia@example.com' });
    assert.equal((await e.api('get', '/api/user/me?unique_id=u', 'g3')).status, 200);
    assert.equal((await e.knex('user').where({ id }).first()).password_hash, 'h');
    // Registrar ese email tampoco cambia su contraseña.
    await e.post('/cuenta/registro', { email: 'propia@example.com', password: CLAVE, nombre: 'X' });
    assert.equal((await e.knex('user').where({ id }).first()).password_hash, 'h');
  } finally {
    await e.cerrar();
  }
});

test('opciones obligatorias y primer administrador', async () => {
  const e = await entorno();
  try {
    assert.throws(() => opcionesSsoTienda({ knex: e.knex }), /tokenTtlMs/);
    await assert.rejects(crearAdministrador({ knex: e.knex, email: 'a@example.com', password: 'corta' }));
    await crearAdministrador({ knex: e.knex, email: 'jefe@example.com', password: 'clave-de-admin-1' });
    const ingreso = await e.ingresar('jefe@example.com', 'clave-de-admin-1');
    assert.deepEqual(ingreso.body.data.user.roles, ['TIENDA_ADMIN']);
    const token = ingreso.body.data.token;
    assert.equal((await e.api('get', '/api/tienda/admin/clientes', token)).body.data.total, 1);
    assert.equal((await e.post('/mi/baja', { confirmar: true }, token)).body.codigo, 'BAJA_NO_PERMITIDA');
  } finally {
    await e.cerrar();
  }
});

test('domicilios y facturación: propios, lo ajeno 404, predeterminado y baja', async () => {
  const e = await entorno();
  try {
    const ana = await e.cuenta('ana@example.com');
    const beto = await e.cuenta('beto@example.com');
    const domicilio = { destinatario: 'Ana', calle: 'San Martín', numero: '1', codigo_postal: 'b7000abc', localidad: 'Tandil', provincia: 'Buenos Aires' };
    const uno = (await e.post('/mi/domicilios', domicilio, ana)).body.data;
    assert.equal(uno.codigo_postal, '7000');
    assert.equal(uno.predeterminado, true);
    const dos = (await e.post('/mi/domicilios', { ...domicilio, predeterminado: true }, ana)).body.data;
    const lista = (await e.api('get', '/api/tienda/mi/domicilios', ana)).body.data;
    assert.deepEqual(lista.map((d) => [d.id, d.predeterminado]), [[dos.id, true], [uno.id, false]]);
    assert.equal((await e.post('/mi/domicilios', { ...domicilio, codigo_postal: 'x' }, ana)).status, 400);
    for (const metodo of ['get', 'delete']) {
      assert.equal((await e.api(metodo, `/api/tienda/mi/domicilios/${uno.id}`, beto)).status, 404);
    }
    assert.equal((await e.api('put', `/api/tienda/mi/domicilios/${uno.id}`, beto).send(domicilio)).status, 404);

    const perfil = { tipo_persona: 'juridica', razon_social: 'ACME SA', tipo_documento: 'CUIT', numero_documento: '30-50001091-2', condicion_iva: 'responsable_inscripto', domicilio_fiscal: 'Calle 1' };
    const alta = await e.post('/mi/facturacion', perfil, ana);
    assert.equal(alta.status, 201, JSON.stringify(alta.body));
    assert.equal(alta.body.data.numero_documento, '30500010912');
    assert.ok((await e.post('/mi/facturacion', { ...perfil, numero_documento: '30500010913' }, ana)).body.errors.numero_documento);

    const usuario = await e.knex('user').where({ email: 'ana@example.com' }).first();
    const { facturacion, clientes } = e.tienda.servicios;
    const fila = await clientes.obtenerPerfilFacturacion({ usuario_id: usuario.id, id: alta.body.data.id });
    assert.equal((await facturacion.validar({ datos: fila, total_cent: 100 })).razon_social, 'ACME SA');
    await assert.rejects(facturacion.validar({ total_cent: 100 }), { codigo: 'VALIDACION' });

    assert.equal((await e.post('/mi/baja', { confirmar: true }, ana)).status, 200);
    assert.equal((await e.api('get', '/api/tienda/mi/perfil', ana)).status, 400); // token local revocado sin unique_id: sso-back responde 400
    assert.equal((await e.ingresar('ana@example.com', CLAVE)).status, 401);
    assert.equal((await e.knex('user').where({ id: usuario.id }).first()).email, null);
    assert.equal((await e.knex('tienda_domicilios')).length, 0);
  } finally {
    await e.cerrar();
  }
});

test('reglas fiscales configurables y lista de precios del cliente', async () => {
  assert.equal(cuitValido('20111111112'), true);
  assert.equal(cuitValido('20111111113'), false);
  const e = await entorno({ config: { facturacion: { solicitar: 'opcional', exigirDocumentoDesdeCent: 1000 } } });
  try {
    const { facturacion, clientes } = e.tienda.servicios;
    const datos = { tipo_persona: 'fisica', razon_social: 'Ana', condicion_iva: 'consumidor_final' };
    assert.equal(await facturacion.validar({ total_cent: 999 }), null);
    await assert.rejects(facturacion.validar({ total_cent: 1000 }), { codigo: 'VALIDACION' });
    assert.equal((await facturacion.validar({ datos, total_cent: 999 })).numero_documento, null);
    await assert.rejects(facturacion.validar({ datos, total_cent: 1000 }), { codigo: 'VALIDACION' });
    await assert.rejects(facturacion.validar({ datos: { ...datos, condicion_iva: 'monotributo', tipo_documento: 'DNI', numero_documento: '30111222' }, total_cent: 1 }), { codigo: 'VALIDACION' });

    assert.equal(await clientes.listaPrecioDe({}), null);
    const lista = await f.listaPredeterminada(e.knex);
    await f.crearCliente(e.knex, 50, { lista_precio_id: lista.id });
    assert.equal(await clientes.listaPrecioDe({ usuario_id: 50 }), lista.id);
  } finally {
    await e.cerrar();
  }
});

test('cambio de contraseña: exige la actual, cierra las demás sesiones y avisa', async () => {
  const e = await entorno();
  try {
    const actual = await e.cuenta('ana@example.com');
    const otra = (await e.ingresar('ana@example.com', CLAVE)).body.data.token;
    assert.equal((await e.api('get', '/api/tienda/mi/perfil', actual)).body.data.tiene_password, true);
    await e.post('/cuenta/recuperar', { email: 'ana@example.com' });
    const recuperacion = e.tokenDeEmail('ana@example.com');
    const cambiar = (body, token = actual) => e.post('/mi/password', body, token);

    assert.equal((await e.post('/mi/password', { password_actual: CLAVE, password: 'nueva-clave-22' })).status, 401);
    const mala = await cambiar({ password_actual: 'no-es-esta', password: 'nueva-clave-22' });
    assert.deepEqual([mala.status, mala.body.codigo], [400, 'PASSWORD_INCORRECTA']);
    assert.equal((await cambiar({ password_actual: CLAVE, password: 'corta' })).body.codigo, 'VALIDACION');
    assert.equal((await cambiar({ password_actual: CLAVE, password: CLAVE })).body.codigo, 'VALIDACION');
    assert.equal((await cambiar({ password_actual: CLAVE, password: 'nueva-clave-22' })).status, 200);

    assert.equal((await e.api('get', '/api/tienda/mi/perfil', actual)).status, 200);
    assert.equal((await e.api('get', '/api/tienda/mi/perfil', otra)).status, 400); // token local revocado sin unique_id
    assert.equal((await e.ingresar('ana@example.com', CLAVE)).status, 401);
    assert.equal((await e.ingresar('ana@example.com', 'nueva-clave-22')).status, 200);
    assert.equal((await e.post('/cuenta/restablecer', { token: recuperacion, password: 'otra-clave-33' })).body.codigo, 'TOKEN_INVALIDO');
    // El envío no se espera en la petición.
    await new Promise((resolver) => setTimeout(resolver, 50));
    assert.ok(e.emails.some((m) => m.para === 'ana@example.com' && m.asunto === 'Cambiaste tu contraseña - Tienda de prueba'));
  } finally {
    await e.cerrar();
  }
});

test('cambio de contraseña: cuenta de Google sin contraseña y límite por usuario', async () => {
  const e = await entorno({ config: { limites: { cambioPassword: { maximo: 2 } } } });
  try {
    e.deSso.set('g1', { id: 1, email: 'gus@example.com', name: 'Gus' });
    assert.equal((await e.api('get', '/api/tienda/mi/perfil?unique_id=u', 'g1')).body.data.tiene_password, false);
    const sin = await e.api('post', '/api/tienda/mi/password?unique_id=u', 'g1').send({ password_actual: 'cualquiera', password: 'nueva-clave-22' });
    assert.deepEqual([sin.status, sin.body.codigo], [409, 'SIN_PASSWORD']);

    const ana = await e.cuenta('ana@example.com');
    const intentar = () => e.post('/mi/password', { password_actual: 'no-es-esta', password: 'nueva-clave-22' }, ana);
    assert.equal((await intentar()).status, 400);
    assert.equal((await intentar()).status, 400);
    assert.equal((await intentar()).status, 429);
  } finally {
    await e.cerrar();
  }
});
