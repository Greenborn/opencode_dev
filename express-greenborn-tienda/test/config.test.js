import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarConfig } from '../src/config/validar.js';
import { validarEditable, CLAVES_EDITABLES, reglaEditable } from '../src/config/editable.js';
import { configPublica } from '../src/config/publica.js';
import { configBase, mercadoPagoFalso } from './util/app.js';

const enviarEmail = async () => {};
const validar = (config, dependencias = { enviarEmail }) => validarConfig(config, dependencias);

test('completa los valores por defecto y congela', () => {
  const c = validar(configBase());
  assert.equal(c.venta.reservaMinutos, 60);
  assert.equal(c.precios.ivaPredeterminadoBp, 2100);
  assert.equal(c.marca.redes.instagram, null);
  assert.equal(c.limites.checkout.maximo, 10);
  assert.ok(Object.isFrozen(c.venta));
});

test('cada configuración inválida falla con su ruta', () => {
  const sinEmail = configBase();
  delete sinEmail.marca.contacto.email;
  const casos = [
    [undefined, 'config'],
    [{}, 'marca'],
    [sinEmail, 'marca.contacto.email'],
    [configBase({ marca: { nombre: '' } }), 'marca.nombre'],
    [configBase({ marca: { urlPublica: 'tienda' } }), 'marca.urlPublica'],
    [configBase({ marca: { contacto: { whatsapp: '+54 249' } } }), 'marca.contacto.whatsapp'],
    [configBase({ tema: { colorPrimario: 'red' } }), 'tema.colorPrimario'],
    [configBase({ tema: { fuente: 'a; } body {' } }), 'tema.fuente'],
    [configBase({ region: { moneda: 'USD' } }), 'region.moneda'],
    [configBase({ region: { zonaHoraria: 'Marte/Olimpo' } }), 'region.zonaHoraria'],
    [configBase({ venta: { reservaMinutos: '60' } }), 'venta.reservaMinutos'],
    [configBase({ venta: { reservaMinutos: 0 } }), 'venta.reservaMinutos'],
    [configBase({ venta: { modo: 'otro' } }), 'venta.modo'],
    [configBase({ venta: { desconocida: 1 } }), 'venta.desconocida'],
    [configBase({ otra: {} }), 'otra'],
    [configBase({ modulos: { resenas: true } }), 'modulos.resenas'],
    [configBase({ modulos: { blog: true } }), 'modulos.blog'],
    [configBase({ venta: { modo: 'whatsapp' }, marca: { contacto: { whatsapp: null } } }), 'marca.contacto.whatsapp'],
    [configBase({ envios: { zona: false, retiro: false, convenir: false } }), 'envios'],
    [configBase({ limites: { checkout: { maximo: 0 } } }), 'limites.checkout.maximo'],
  ];
  for (const [config, ruta] of casos) {
    assert.throws(() => validar(config), (error) => error.codigo === 'CONFIG_INVALIDA' && Object.keys(error.errores)[0] === ruta, ruta);
  }
});

test('dependencias inyectadas', () => {
  const falla = (config, dependencias, ruta) => assert.throws(() => validarConfig(config, dependencias), (e) => Object.keys(e.errores)[0] === ruta, ruta);
  falla(configBase(), {}, 'enviarEmail');
  assert.doesNotThrow(() => validarConfig(configBase({ clientes: { registroLocal: false } }), {}));
  const mp = mercadoPagoFalso();
  assert.doesNotThrow(() => validar(configBase(), { enviarEmail, mercadoPago: mp }));
  falla(configBase(), { enviarEmail, mercadoPago: { secretoWebhook: 'x' } }, 'mercadoPago.cliente');
  falla(configBase(), { enviarEmail, mercadoPago: { cliente: mp.cliente } }, 'mercadoPago.secretoWebhook');
  falla(configBase({ marca: { urlPublica: 'http://tienda.example' } }), { enviarEmail, mercadoPago: mp }, 'marca.urlPublica');
});

test('claves editables', () => {
  const config = validar(configBase({ venta: { modo: 'whatsapp' } }));
  for (const clave of CLAVES_EDITABLES) assert.ok(reglaEditable(clave)?.tipo, clave);
  assert.equal(validarEditable('tema.colorPrimario', '#112233', config), '#112233');
  assert.throws(() => validarEditable('venta.modo', 'online', config), { codigo: 'VALIDACION' });
  assert.throws(() => validarEditable('mercadoPago.secretoWebhook', 'x', config), { codigo: 'VALIDACION' });
  assert.throws(() => validarEditable('tema.colorPrimario', 'rojo', config), { codigo: 'VALIDACION' });
  assert.throws(() => validarEditable('marca.contacto.whatsapp', null, config), { codigo: 'VALIDACION' });
});

test('la configuración pública no incluye límites ni secretos', () => {
  const publica = configPublica(validar(configBase()));
  assert.equal(publica.limites, undefined);
  assert.equal(publica.marca.nombre, 'Tienda de prueba');
});
