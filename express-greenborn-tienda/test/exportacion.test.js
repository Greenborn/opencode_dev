import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { crearEntorno } from './util/app.js';
import * as f from './util/fabricas.js';
import { desneutralizar, escribirCsv, leerCsv, neutralizar } from '../src/catalogo/csv.js';

const API = '/api/tienda/admin';

async function conEntorno(fn) {
  const e = await crearEntorno({ config: { venta: { modo: 'online' } } });
  try {
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const bajar = (ruta, usuario = admin) => request(e.app).get(`${API}/exportaciones/${ruta}`).set(usuario.cabeceras);
    const enviar = (ruta, body) => request(e.app).post(`${API}${ruta}`).set(admin.cabeceras).send(body);
    await fn({ e, admin, bajar, enviar });
  } finally {
    await e.cerrar();
  }
}

/** Filas como objetos, ya sin la neutralización. */
function objetos(texto) {
  const [encabezado, ...filas] = leerCsv(texto);
  return filas.map((c) => Object.fromEntries(encabezado.map((n, i) => [n, desneutralizar(c[i])])));
}

test('CSV: neutraliza fórmulas, escapa y se puede revertir', () => {
  for (const peligroso of ['=1+1', '+54 11', '-2', '@SUM(A1)', '\t=x', '\r=x', "'=ya", "''-x"]) {
    assert.equal(neutralizar(peligroso), `'${peligroso}`);
    assert.equal(desneutralizar(neutralizar(peligroso)), peligroso);
  }
  for (const inocuo of ['hola', "O'Neil", "'comillas'", 'a=b']) {
    assert.equal(neutralizar(inocuo), inocuo);
    assert.equal(desneutralizar(inocuo), inocuo);
  }
  const csv = escribirCsv(['a', 'b', 'c'], [{ a: 'x;"y",\nz', b: '=HYPERLINK("u")', c: -3 }, { a: null }]);
  assert.equal(csv, '\uFEFFa;b;c\r\n"x;""y"",\nz";"\'=HYPERLINK(""u"")";-3\r\n;;\r\n');
});

test('exportación de pedidos y clientes: filtros, permisos, fórmulas y sin secretos', () => conEntorno(async ({ e, bajar }) => {
  await f.crearPedido(e.knex, { nombre: '=cmd|calc', email: 'uno@example.com', total_cent: 123450 });
  await f.crearPedido(e.knex, { nombre: 'Otro', email: 'dos@example.com', estado: 'cancelado' });
  const comprador = await e.crearUsuario({ email: 'cliente@example.com' });
  await f.crearCliente(e.knex, comprador.id, { nombre: '@Ana', telefono: '+54 249', notas_internas: 'reservado' });

  const r = await bajar('pedidos?estado=pendiente_pago');
  assert.equal(r.status, 200, r.text);
  assert.match(r.headers['content-type'], /text\/csv; charset=utf-8/);
  assert.match(r.headers['content-disposition'], /attachment; filename="pedidos\.csv"/);
  assert.ok(r.text.startsWith('\uFEFF'));
  assert.ok(r.text.includes('"\'=cmd|calc"'));
  assert.ok(!r.text.includes('x'.repeat(64)));
  assert.deepEqual(objetos(r.text).map((p) => [p.email, p.total]), [['uno@example.com', '1234,50']]);

  const c = await bajar('clientes?q=cliente');
  assert.equal(c.status, 200, c.text);
  assert.ok(c.text.includes('"\'@Ana"') && c.text.includes('"\'+54 249"'));
  assert.ok(!c.text.includes('reservado') && !c.text.includes('password') && !c.text.includes(comprador.token));
  assert.equal(objetos(c.text).length, 1);
  assert.equal(objetos((await bajar('clientes?q=nadie')).text).length, 0);

  const catalogo = await e.crearUsuario({ roles: ['TIENDA_CATALOGO'] });
  const pedidos = await e.crearUsuario({ roles: ['TIENDA_PEDIDOS'] });
  assert.equal((await bajar('pedidos', catalogo)).status, 403);
  assert.equal((await bajar('clientes', catalogo)).status, 403);
  assert.equal((await bajar('productos', pedidos)).status, 403);
  assert.equal((await bajar('productos', catalogo)).status, 200);
  assert.equal((await request(e.app).get(`${API}/exportaciones/pedidos`)).status, 401);
  const auditoria = await e.knex('tienda_auditoria').where({ accion: 'exportar' });
  assert.ok(auditoria.length > 0 && !JSON.stringify(auditoria).includes('nadie'));
}));

test('exportación del catálogo: se reimporta sin errores ni cambios y sirve en una tienda vacía', () => conEntorno(async ({ e, bajar, enviar }) => {
  const csv = [
    'sku;slug;nombre;descripcion;categoria;marca;atributos;precio;precio_tachado;stock;estado',
    'R-S;remera;"=Remera ""lisa""; roja";"- algodón\nsuave";Ropa > Remeras;+Acme;Talle=S;1234,50;1500;5;publicado',
    'R-M;remera;;;;;Talle=M;1300;;2;',
    '@TAZA;;Taza;;;;;500;;0;',
  ].join('\n');
  assert.equal((await enviar('/importaciones/productos/aplicar', { csv })).status, 200);

  const exportado = await bajar('productos');
  assert.equal(exportado.status, 200, exportado.text);
  const filas = objetos(exportado.text);
  assert.equal(filas.length, 3);
  const remera = filas.find((x) => x.sku === 'R-S');
  assert.deepEqual(
    [remera.nombre, remera.descripcion, remera.marca, remera.categoria, remera.atributos, remera.precio, remera.precio_tachado, remera.stock],
    ['=Remera "lisa"; roja', '- algodón\nsuave', '+Acme', 'Ropa > Remeras', 'Talle=S', '1234,50', '1500,00', '5'],
  );
  assert.deepEqual(objetos((await bajar('productos?q=TAZA')).text).map((x) => x.sku), ['@TAZA']);

  const otra = await enviar('/importaciones/productos/aplicar', { csv: exportado.text });
  assert.equal(otra.status, 200, JSON.stringify(otra.body));
  assert.deepEqual(otra.body.data.resumen, { total: 3, crear: 0, variante: 0, actualizar: 3, errores: 0 });
  assert.equal((await bajar('productos')).text, exportado.text);

  await conEntorno(async (nueva) => {
    const r = await nueva.enviar('/importaciones/productos/aplicar', { csv: exportado.text });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const ordenadas = (texto) => objetos(texto).sort((a, b) => a.sku.localeCompare(b.sku));
    assert.deepEqual(ordenadas((await nueva.bajar('productos')).text), ordenadas(exportado.text));
  });
}));
