import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { crearEntorno, mercadoPagoFalso, SECRETO } from './util/app.js';
import * as f from './util/fabricas.js';

test('un secreto no puede guardarse por la API de configuración', async () => {
  const mercadoPago = mercadoPagoFalso();
  const e = await crearEntorno({ mercadoPago });
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const guardar = (clave, cuerpo) => request(e.app).put(`/api/tienda/admin/configuracion/${clave}`).set(admin.cabeceras).send(cuerpo);
    for (const clave of ['mercadoPago.secretoWebhook', 'mercadoPago.accessToken', 'secretoPedidos', 'MERCADOPAGO_ACCESS_TOKEN', '__proto__', 'constructor', 'marca.urlPublica', 'venta.modo']) {
      const r = await guardar(clave, { valor: 'APP_USR-secreto' });
      assert.equal(r.status, 400, clave);
    }
    assert.equal((await guardar('textos.aviso', { valor: { token: 'x' } })).status, 400);
    assert.equal((await guardar('textos.aviso', { valor: 'hola', secreto: 'x' })).status, 400);
    assert.equal((await e.knex('tienda_configuracion')).length, 0);
    const publica = JSON.stringify((await request(e.app).get('/api/tienda/config')).body);
    assert.ok(!publica.includes(mercadoPago.secretoWebhook) && !publica.includes(SECRETO));
  } finally {
    await e.cerrar();
  }
});

test('configuración editable: versión, caché, auditoría y evento', async () => {
  const e = await crearEntorno();
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    await f.crearMedioPago(e.knex, { codigo: 'transf', ajuste_bp: -500, instrucciones_md: 'CBU' });
    const config = async () => (await request(e.app).get('/api/tienda/config')).body.data;
    const antes = await config();
    assert.equal(antes.marca.nombre, 'Tienda de prueba');
    assert.deepEqual(antes.medios_pago, [{ codigo: 'transf', proveedor: 'manual', nombre: antes.medios_pago[0].nombre, ajuste_bp: -500, texto_cuotas: null }]);

    const url = '/api/tienda/admin/configuracion/marca.nombre';
    const uno = await request(e.app).put(url).set(admin.cabeceras).send({ valor: 'Nueva' });
    assert.deepEqual(uno.body.data, { clave: 'marca.nombre', valor: 'Nueva', guardado: true, version: 1 });
    assert.equal((await request(e.app).put(url).set(admin.cabeceras).send({ valor: 'Otra' })).body.data.version, 2);
    assert.equal((await config()).marca.nombre, 'Otra');
    assert.equal((await request(e.app).put('/api/tienda/admin/configuracion/tema.colorPrimario').set(admin.cabeceras).send({ valor: 'red;}' })).status, 400);
    const panel = (await request(e.app).get('/api/tienda/admin/configuracion').set(admin.cabeceras)).body.data.claves;
    assert.equal(panel.find((c) => c.clave === 'marca.nombre').valor, 'Otra');
    assert.ok(e.eventos.some((x) => x.evento === 'configuracion.cambiada'));
    assert.equal((await e.knex('tienda_auditoria')).length, 2);
  } finally {
    await e.cerrar();
  }
});

test('páginas, banners y solicitudes', async () => {
  const e = await crearEntorno();
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const crear = (ruta, cuerpo) => request(e.app).post(`/api/tienda/admin${ruta}`).set(admin.cabeceras).send(cuerpo);
    const leer = (ruta) => request(e.app).get(`/api/tienda${ruta}`);

    const pagina = await crear('/paginas', { slug: 'terminos', titulo: 'Términos', contenido_md: '# Hola', tipo: 'legal' });
    assert.equal(pagina.status, 201, JSON.stringify(pagina.body));
    assert.equal((await leer('/paginas/terminos')).status, 404);
    await request(e.app).put(`/api/tienda/admin/paginas/${pagina.body.data.id}`).set(admin.cabeceras).send({ publicada: true });
    assert.equal((await leer('/paginas/terminos')).body.data.contenido_md, '# Hola');
    assert.equal((await leer('/paginas')).body.data.length, 1);

    assert.equal((await crear('/banners', { titulo: 'X', enlace: 'javascript:alert(1)' })).status, 400);
    assert.equal((await crear('/banners', { titulo: 'Viejo', hasta: '2000-01-01' })).status, 201);
    assert.equal((await crear('/banners', { titulo: 'Vigente', enlace: '/productos', desde: '2000-01-01' })).status, 201);
    assert.deepEqual((await leer('/banners')).body.data.map((b) => b.titulo), ['Vigente']);

    const alta = await request(e.app).post('/api/tienda/solicitudes').send({ tipo: 'arrepentimiento', nombre: 'Ana', email: 'ana@example.com', pedido_codigo: 'T1' });
    assert.equal(alta.status, 201, JSON.stringify(alta.body));
    assert.match(alta.body.data.codigo, /^S[0-9A-F]{10}$/);
    assert.ok(e.eventos.some((x) => x.evento === 'solicitud.creada'));
    const lista = (await request(e.app).get('/api/tienda/admin/solicitudes?estado=en_verificacion').set(admin.cabeceras)).body.data;
    assert.equal(lista.total, 1);
    const editada = await request(e.app).put(`/api/tienda/admin/solicitudes/${lista.items[0].id}`).set(admin.cabeceras).send({ estado: 'en_proceso' });
    // Sin verificar el email no se avanza (ver solicitudes.test.js).
    assert.equal(editada.status, 409, JSON.stringify(editada.body));
  } finally {
    await e.cerrar();
  }
});
