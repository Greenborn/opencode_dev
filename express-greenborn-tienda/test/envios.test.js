import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { normalizarCodigoPostal } from '../src/dominio/envios.js';
import { crearEntorno, mercadoPagoFalso } from './util/app.js';
import * as f from './util/fabricas.js';

test('código postal', () => {
  assert.equal(normalizarCodigoPostal('b7000abc'), '7000');
  assert.equal(normalizarCodigoPostal(' 7000 '), '7000');
  for (const malo of ['700', '70000', 'BB7000', '', null]) assert.equal(normalizarCodigoPostal(malo), null);
});

test('zonas: orden, peso, envío gratis y módulos de entrega', async () => {
  const e = await crearEntorno({ config: { envios: { convenir: false } } });
  try {
    const { envios } = e.tienda.servicios;
    const { metodo } = await f.crearEnvio(e.knex, { metodo: { codigo: 'moto' }, zona: { nombre: 'Local', costo_cent: 100, orden: 1, peso_maximo_g: 1000, gratis_desde_cent: 5000 }, rangos: [['7000', '7000']] });
    const [{ id }] = await e.knex('tienda_envio_zonas').insert({ metodo_id: metodo.id, nombre: 'Resto', costo_cent: 900, orden: 2, creado_en: 'x', actualizado_en: 'x' }).returning('id');
    await e.knex('tienda_envio_zona_cp').insert({ zona_id: id, cp_desde: '1000', cp_hasta: '9999' });
    await f.crearEnvio(e.knex, { metodo: { codigo: 'local', tipo: 'retiro', orden: 5 } });
    await f.crearEnvio(e.knex, { metodo: { codigo: 'charlar', tipo: 'convenir' } });

    const ver = async (datos) => (await envios.cotizar({ codigo_postal: '7000', subtotal_cent: 100, peso_g: 100, ...datos })).map((o) => [o.metodo_codigo, o.zona_nombre, o.costo_cent]);
    assert.deepEqual(await ver({}), [['moto', 'Local', 100], ['local', null, 0]]);
    assert.deepEqual(await ver({ subtotal_cent: 5000 }), [['moto', 'Local', 0], ['local', null, 0]]);
    assert.deepEqual(await ver({ peso_g: 2000 }), [['moto', 'Resto', 900], ['local', null, 0]]);
    assert.deepEqual(await ver({ codigo_postal: undefined }), [['local', null, 0]]);
    await assert.rejects(ver({ codigo_postal: 'abc' }), { codigo: 'VALIDACION' });
    assert.equal((await envios.resolver({ metodo_codigo: 'local', subtotal_cent: 0, peso_g: 0 })).costo_cent, 0);
    await assert.rejects(envios.resolver({ metodo_codigo: 'charlar', subtotal_cent: 0, peso_g: 0 }), { codigo: 'ENVIO_NO_DISPONIBLE' });
  } finally {
    await e.cerrar();
  }
});

test('cotizar por API ignora importes del cliente y usa el servidor', async () => {
  const e = await crearEntorno();
  try {
    await f.crearEnvio(e.knex, { metodo: { codigo: 'moto' }, zona: { costo_cent: 100, gratis_desde_cent: 1000, peso_maximo_g: 500 } });
    e.ctx.servicios.precios.cotizar = async () => ({ lineas: [{ variante_id: 1, cantidad: 2, total_cent: 1200 }] });
    e.ctx.servicios.catalogo.obtenerVariantes = async () => [{ variante_id: 1, peso_g: 200 }];
    const url = '/api/tienda/envios/cotizar';
    const bien = await request(e.app).post(url).send({ codigo_postal: '7000', items: [{ variante_id: 1, cantidad: 2 }] });
    assert.equal(bien.body.data[0].costo_cent, 0, JSON.stringify(bien.body));
    assert.equal((await request(e.app).post(url).send({ codigo_postal: '7000' })).body.data[0].costo_cent, 100);
    assert.equal((await request(e.app).post(url).send({ codigo_postal: '7000', subtotal_cent: 99999 })).status, 400);
  } finally {
    await e.cerrar();
  }
});

test('panel de métodos, zonas y medios de pago', async () => {
  const e = await crearEntorno();
  try {
    const { cabeceras } = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const enviar = (metodo, ruta, cuerpo) => request(e.app)[metodo](`/api/tienda/admin${ruta}`).set(cabeceras).send(cuerpo);
    const metodo = await enviar('post', '/envios/metodos', { codigo: 'moto', nombre: 'Moto', tipo: 'zona' });
    assert.equal(metodo.status, 201, JSON.stringify(metodo.body));
    assert.equal((await enviar('post', '/envios/metodos', { codigo: 'ret', nombre: 'Retiro', tipo: 'retiro' })).status, 400);

    const zona = { metodo_id: metodo.body.data.id, nombre: 'Centro', costo_cent: 500, rangos: [{ cp_desde: 'B7000', cp_hasta: '7005' }] };
    const alta = await enviar('post', '/envios/zonas', zona);
    assert.equal(alta.status, 201, JSON.stringify(alta.body));
    assert.deepEqual(alta.body.data.rangos, [{ cp_desde: '7000', cp_hasta: '7005' }]);
    assert.equal((await enviar('post', '/envios/zonas', { ...zona, rangos: [{ cp_desde: '8000', cp_hasta: '7000' }] })).status, 400);
    const editada = await enviar('put', `/envios/zonas/${alta.body.data.id}`, { ...zona, costo_cent: 700 });
    assert.equal(editada.body.data.costo_cent, 700);
    assert.equal((await enviar('get', '/envios/zonas')).body.data.length, 1);
    assert.equal((await enviar('delete', `/envios/zonas/${alta.body.data.id}`)).status, 200);
    assert.equal((await e.knex('tienda_envio_zona_cp')).length, 0);

    const mp = { codigo: 'mp', proveedor: 'mercado_pago', nombre: 'MP', requiere_pago_previo: true };
    assert.ok((await enviar('post', '/medios-pago', mp)).body.errors.proveedor);
    assert.ok((await enviar('post', '/medios-pago', { ...mp, codigo: 'wa', proveedor: 'whatsapp' })).body.errors.requiere_pago_previo);
    const efectivo = await enviar('post', '/medios-pago', { codigo: 'efectivo', proveedor: 'manual', nombre: 'Efectivo', requiere_pago_previo: false, maximo_cent: 1000 });
    assert.equal(efectivo.status, 201, JSON.stringify(efectivo.body));
    assert.equal((await enviar('put', `/medios-pago/${efectivo.body.data.id}`, { minimo_cent: 2000 })).status, 400);

    const { mediosPago } = e.tienda.servicios;
    await f.crearMedioPago(e.knex, { codigo: 'mp', proveedor: 'mercado_pago' });
    assert.deepEqual((await mediosPago.listarActivos({})).map((m) => m.codigo), ['efectivo']);
    assert.deepEqual(await mediosPago.listarActivos({ total_cent: 2000 }), []);
    await assert.rejects(mediosPago.obtenerActivo({ codigo: 'mp' }), { codigo: 'MEDIO_PAGO_INVALIDO' });
    assert.ok((await e.knex('tienda_auditoria')).length >= 4);
  } finally {
    await e.cerrar();
  }
});

test('con Mercado Pago configurado, el medio se ofrece', async () => {
  const e = await crearEntorno({ mercadoPago: mercadoPagoFalso() });
  try {
    await f.crearMedioPago(e.knex, { codigo: 'mp', proveedor: 'mercado_pago' });
    assert.equal((await e.tienda.servicios.mediosPago.obtenerActivo({ codigo: 'mp', total_cent: 1 })).codigo, 'mp');
  } finally {
    await e.cerrar();
  }
});
