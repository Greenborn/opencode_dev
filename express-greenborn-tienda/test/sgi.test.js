import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import request from 'supertest';
import sgiEventos from '@greenborn/express-greenborn-sgi-eventos';
import { createSsoAuth } from '@greenborn/express-greenborn-sso-back';
import { crearAvisosSgi, opcionesSsoTienda } from '../src/index.js';
import { crearKnex, migrar, crearEntorno, SILENCIO } from './util/app.js';
import * as f from './util/fabricas.js';

const API = '/api/tienda';
const pausa = (ms = 20) => new Promise((resolver) => setTimeout(resolver, ms));

/** Cliente real del paquete, con un `fetch` que guarda lo enviado (nunca sale a la red). */
function sgiDePrueba({ falla = false } = {}) {
  const enviados = [];
  const sgi = sgiEventos.crear({
    url: 'http://sgi.invalid/eventos',
    api_key: 'clave-de-prueba',
    logger: SILENCIO,
    fetch: async (_url, opciones) => {
      if (falla) throw new Error('SGI caído (simulado)');
      enviados.push(JSON.parse(opciones.body));
      return { ok: true, status: 200 };
    },
  });
  return { sgi, enviados, de: (tipo) => enviados.filter((x) => x.tipo === tipo) };
}

async function conTienda(fn, { falla } = {}) {
  const panel = sgiDePrueba({ falla });
  const avisos = crearAvisosSgi({ sgi: panel.sgi, logger: SILENCIO });
  const e = await crearEntorno();
  try {
    // Igual que un anfitrión que compone su `alEvento` con el del SGI.
    for (const evento of ['categoria.creada', 'categoria.actualizada', 'producto.creado', 'producto.actualizado',
      'precio.modificado', 'precios.lote_aplicado', 'precios.lote_revertido', 'importacion.aplicada', 'pedido.confirmado']) {
      e.ctx.eventos.en(evento, (datos) => avisos.alEvento(evento, datos));
    }
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const http = async (metodo, url, cuerpo, status) => {
      const r = await request(e.app)[metodo](`${API}${url}`).set(admin.cabeceras).send(cuerpo);
      assert.equal(r.status, status, `${metodo} ${url}: ${JSON.stringify(r.body)}`);
      return r.body;
    };
    await fn({ e, http, panel, avisos });
  } finally {
    await e.cerrar();
  }
}

test('categorías, productos y precios se registran con los campos permitidos', () => conTienda(async ({ http, panel }) => {
  const categoria = (await http('post', '/admin/categorias', { nombre: 'Ropa', descripcion: 'texto privado' }, 201));
  const categoria_id = categoria.id ?? categoria.data.id;
  await http('put', `/admin/categorias/${categoria_id}`, { nombre: 'Ropa nueva' }, 200);
  assert.deepEqual(Object.keys(panel.de('categoria_creada')[0].datos).sort(), ['categoria_id', 'nombre', 'padre_id', 'slug']);
  assert.deepEqual(panel.de('categoria_actualizada')[0].datos, { categoria_id, nombre: 'Ropa nueva', slug: 'ropa', activa: true });

  const { data: producto } = await http('post', '/admin/productos', { nombre: 'Campera', sku: 'C-1', descripcion_md: 'secreta' }, 201);
  assert.deepEqual(panel.de('producto_creado')[0].datos, { producto_id: producto.id, nombre: 'Campera', slug: 'campera', estado: 'borrador', variantes: 1 });

  await http('put', `/admin/productos/${producto.id}`, { descripcion_md: 'otra secreta' }, 200);
  assert.deepEqual(panel.de('producto_actualizado')[0].datos, { producto_id: producto.id, nombre: 'Campera', estado: 'borrador', campos: ['descripcion_md'] });

  const variante_id = producto.variantes[0].id;
  await http('put', `/admin/precios/${variante_id}`, { precio_cent: 1000 }, 200);
  await http('put', `/admin/precios/${variante_id}`, { precio_cent: 1000 }, 200);
  await http('put', `/admin/precios/${variante_id}`, { precio_cent: 1500 }, 200);
  await http('delete', `/admin/precios/${variante_id}`, undefined, 200);
  assert.deepEqual(panel.de('precio_modificado').map((x) => [x.datos.anterior_cent, x.datos.nuevo_cent]),
    [[null, 1000], [1000, 1500], [1500, null]]);
  assert.equal(panel.de('precio_modificado')[0].datos.sku, 'C-1');
  assert.ok(!JSON.stringify(panel.enviados).includes('secreta'));
}));

test('cambio masivo, reversión e importación: un evento por operación', () => conTienda(async ({ e, http, panel }) => {
  const producto = await f.crearProducto(e.knex, { variantes: [{ sku: 'M-1', precio_cent: 1000 }] });
  const masivo = { filtro: { producto_ids: [producto.id] }, operacion: { tipo: 'porcentaje', valor: 1000 } };
  const { data: plan } = await http('post', '/admin/precios/masivo/previsualizar', masivo, 200);
  const { data: lote } = await http('post', '/admin/precios/masivo/aplicar', { ...masivo, huella: plan.huella }, 200);
  await http('post', `/admin/precios/masivo/lotes/${lote.lote_id}/revertir`, {}, 200);
  assert.deepEqual(panel.de('precios_masivos').map((x) => [x.datos.accion, x.datos.total]), [['aplicar', 1], ['revertir', 1]]);
  assert.equal(panel.de('precio_modificado').length, 0);

  const csv = 'sku,nombre,precio,stock\nI-1,Importado,10,3\nI-2,Otro,20,1';
  await http('post', '/admin/importaciones/productos/previsualizar', { csv }, 200);
  await pausa();
  assert.equal(panel.de('importacion_catalogo').length, 0);
  await http('post', '/admin/importaciones/productos/aplicar', { csv }, 200);
  assert.deepEqual(panel.de('importacion_catalogo')[0].datos, { filas: 2, altas: 2, variantes: 0, actualizaciones: 0 });
  assert.deepEqual(panel.de('precios_masivos')[2].datos, { accion: 'importacion', total: 2 });
  assert.equal(panel.de('producto_creado').length, 0);
}));

test('la compra se registra al confirmarse y solo después del commit, sin datos del comprador', () => conTienda(async ({ e, panel }) => {
  const { variantes: [variante] } = await f.crearProducto(e.knex);
  const pedido = await f.crearPedido(e.knex, { email: 'persona@example.com' });
  await e.ctx.servicios.stock.reservar({ pedido_id: pedido.id, items: [{ variante_id: variante.id, cantidad: 1 }] });
  await e.knex('tienda_pedido_items').insert({
    pedido_id: pedido.id, variante_id: variante.id, sku: variante.sku, nombre: 'x', cantidad: 2,
    precio_lista_cent: 1, precio_unitario_cent: 1, total_cent: 2, iva_bp: 0, iva_cent: 0, otros_impuestos_bp: 0, descuento_cent: 0, ajuste_cent: 0,
  });

  await e.knex.transaction(async (trx) => {
    await trx.transaction((punto) => e.ctx.servicios.pedidos.transicionar({ pedido_id: pedido.id, hacia: 'confirmado', actor: 'sistema' }, { trx: punto }));
    await pausa();
    assert.equal(panel.de('compra_efectuada').length, 0, 'se avisó antes del commit');
  });
  await pausa();
  const [compra] = panel.de('compra_efectuada');
  assert.equal(compra.datos.unidades, 2);
  assert.equal(compra.datos.total_cent, 100000);
  assert.ok(!JSON.stringify(compra).includes('persona@example.com'));
}));

test('con el SGI caído la operación se completa igual', () => conTienda(async ({ http }) => {
  await http('post', '/admin/productos', { nombre: 'Campera', sku: 'C-1' }, 201);
}, { falla: true }));

test('el arranque lleva solo versión, modo, entorno y puerto; lo desconocido se ignora', async () => {
  const panel = sgiDePrueba();
  const avisos = crearAvisosSgi({ sgi: panel.sgi, logger: SILENCIO });
  await avisos.servidorIniciado({ modo_venta: 'online', entorno: 'test', puerto: 3000, secreto: 'no' });
  assert.deepEqual(Object.keys(panel.enviados[0].datos).sort(), ['entorno', 'modo_venta', 'puerto', 'version']);
  assert.equal(await avisos.alEvento('catalogo.cambiado', {}), false);
  assert.equal(panel.enviados.length, 1);
  const roto = crearAvisosSgi({ sgi: { evento: async () => { throw new Error('x'); } }, logger: SILENCIO });
  assert.equal(await roto.alEvento('importacion.aplicada', { filas: 1 }), false);
});

test('ingresos inválidos: uno inmediato y un resumen por ventana, sin email ni contraseña', async () => {
  const panel = sgiDePrueba();
  const avisos = crearAvisosSgi({ sgi: panel.sgi, ventanaLoginMs: 400, logger: SILENCIO });
  const knex = crearKnex();
  try {
    await migrar(knex);
    const sso = createSsoAuth({ ...opcionesSsoTienda({ knex, tokenTtlMs: 60000 }), rateLimit: false, logger: SILENCIO });
    const app = express();
    app.use(express.json());
    app.post('/api/user/login', avisos.observarLogin);
    app.use('/api/user', sso.router);
    const servidor = app.listen(0);
    await once(servidor, 'listening');
    try {
      const ingresar = () => request(servidor).post('/api/user/login').send({ username: 'intruso@example.com', password: 'clave-mala' });
      for (let i = 0; i < 3; i += 1) assert.equal((await ingresar()).status, 401);
      await pausa();
      assert.equal(panel.de('login_invalido').length, 1);
      await pausa(500);
      const [primero, resumen] = panel.de('login_invalido');
      assert.equal(primero.datos.intentos, 1);
      assert.equal(resumen.datos.intentos, 3);
      assert.equal(resumen.datos.motivo, 'credenciales');
      assert.ok(!/intruso|clave-mala/.test(JSON.stringify(panel.enviados)));
    } finally {
      servidor.close();
    }
  } finally {
    await knex.destroy();
  }
});
