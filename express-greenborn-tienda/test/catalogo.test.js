import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createImagenes } from '@greenborn/express-greenborn-imagenes';
import { crearEntorno, SILENCIO } from './util/app.js';
import * as f from './util/fabricas.js';

const API = '/api/tienda';
// PNG de 1x1 píxel.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** Precios leídos directo de la base: no depende del dominio de precios. */
function preciosDePrueba(e) {
  e.ctx.servicios.precios.precioParaMostrar = async ({ variante_ids }) => {
    const filas = await e.knex('tienda_precios').whereIn('variante_id', variante_ids);
    return new Map(filas.map((p) => [p.variante_id, {
      precio_cent: p.precio_cent, precio_lista_cent: p.precio_cent, precio_tachado_cent: p.precio_tachado_cent,
      promocion_nombre: null, sin_impuestos_cent: null, por_medio: [],
    }]));
  };
  e.ctx.servicios.precios.fijarPrecio = async ({ variante_id, precio_cent }, { trx }) => {
    const lista = await f.listaPredeterminada(trx);
    const ahora = new Date().toISOString();
    await trx('tienda_precios').insert({ lista_id: lista.id, variante_id, precio_cent, creado_en: ahora, actualizado_en: ahora })
      .onConflict(['lista_id', 'variante_id']).merge(['precio_cent', 'actualizado_en']);
    return { precio_cent, anterior_cent: null };
  };
}

async function conEntorno(fn, opciones) {
  const e = await crearEntorno(opciones);
  try {
    preciosDePrueba(e);
    const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
    const http = (metodo, url, cuerpo) => {
      const r = request(e.app)[metodo](`${API}${url}`).set(admin.cabeceras);
      return cuerpo === undefined ? r : r.send(cuerpo);
    };
    const publico = (url) => request(e.app).get(`${API}${url}`);
    await fn({ e, http, publico });
  } finally {
    await e.cerrar();
  }
}

async function atributo(http, nombre, valores) {
  const a = (await http('post', '/admin/atributos', { nombre })).body.data;
  const creados = [];
  for (const valor of valores) creados.push((await http('post', `/admin/atributos/${a.id}/valores`, { valor })).body.data);
  return { ...a, valores: creados };
}

test('no se pueden crear combinaciones ni SKU repetidos', () => conEntorno(async ({ http }) => {
  const talle = await atributo(http, 'Talle', ['S', 'M']);
  const color = await atributo(http, 'Color', ['Rojo']);
  const [s, m] = talle.valores;
  const [rojo] = color.valores;
  const base = { nombre: 'Remera', atributo_ids: [talle.id, color.id] };

  const repetidas = await http('post', '/admin/productos', { ...base, variantes: [{ sku: 'A', valor_ids: [s.id, rojo.id] }, { sku: 'B', valor_ids: [rojo.id, s.id] }] });
  assert.equal(repetidas.status, 409);
  assert.equal(repetidas.body.codigo, 'COMBINACION_REPETIDA');
  assert.equal((await http('get', '/admin/productos')).body.data.total, 0, 'la transacción se revirtió');

  const creado = await http('post', '/admin/productos', { ...base, variantes: [{ sku: 'A', valor_ids: [s.id, rojo.id] }] });
  assert.equal(creado.status, 201, JSON.stringify(creado.body));
  const url = `/admin/productos/${creado.body.data.id}/variantes`;
  assert.equal((await http('post', url, { sku: 'C', valor_ids: [s.id, rojo.id] })).body.codigo, 'COMBINACION_REPETIDA');
  assert.equal((await http('post', url, { sku: 'A', valor_ids: [m.id, rojo.id] })).body.codigo, 'SKU_REPETIDO');
  assert.equal((await http('post', url, { sku: 'C', valor_ids: [m.id] })).status, 400);
  const segunda = await http('post', url, { sku: 'C', valor_ids: [m.id, rojo.id] });
  assert.equal(segunda.status, 201);
  assert.equal((await http('put', `${url}/${segunda.body.data.id}`, { valor_ids: [s.id, rojo.id] })).body.codigo, 'COMBINACION_REPETIDA');
  assert.equal((await http('delete', `/admin/atributos/${talle.id}/valores/${s.id}`)).body.codigo, 'VALOR_EN_USO');
  assert.equal((await http('put', `/admin/productos/${creado.body.data.id}`, { atributo_ids: [talle.id] })).body.codigo, 'ATRIBUTOS_EN_USO');
  assert.equal((await http('delete', `/admin/atributos/${talle.id}`)).status, 409);
  assert.equal((await http('delete', `${url}/${segunda.body.data.id}`)).status, 200);
  assert.equal((await http('delete', `${url}/${creado.body.data.variantes[0].id}`)).body.codigo, 'ULTIMA_VARIANTE');

  const simple = (await http('post', '/admin/productos', { nombre: 'Taza' })).body.data;
  assert.equal(simple.variantes.length, 1);
  assert.equal((await http('post', `/admin/productos/${simple.id}/variantes`, { sku: 'TAZA-2' })).body.codigo, 'COMBINACION_REPETIDA');
}));

test('un borrador o archivado no aparece en ninguna ruta pública', () => conEntorno(async ({ e, http, publico }) => {
  const color = await atributo(http, 'Color', ['Azul']);
  const marca = (await http('post', '/admin/marcas', { nombre: 'Acme' })).body.data;
  const creado = (await http('post', '/admin/productos', {
    nombre: 'Secreto Azul', marca_id: marca.id, atributo_ids: [color.id], variantes: [{ sku: 'SEC', valor_ids: [color.valores[0].id] }],
  })).body.data;
  assert.equal(creado.estado, 'borrador');

  const raiz = await mkdtemp(join(tmpdir(), 'tienda-borrador-'));
  const publicado = join(raiz, 'publico');
  const plantilla = join(raiz, 'index.html');
  await writeFile(plantilla, '<!doctype html><html><head><!--tienda:head--></head><body><div id="app"><!--tienda:cuerpo--></div></body></html>');
  const estatico = e.tienda.estatico({ directorio: publicado, trabajo: join(raiz, 'trabajo') });
  await estatico.publicar({ plantilla });

  const comprobar = async () => {
    for (const url of ['/productos', '/productos?q=secreto', '/productos?q=SEC', '/productos?marca=acme']) {
      const r = await publico(url);
      assert.equal(r.status, 200, url);
      assert.equal(r.body.data.total, 0, url);
    }
    assert.deepEqual((await publico('/productos/sugerencias?q=secreto')).body.data, []);
    assert.equal((await publico(`/productos/${creado.slug}`)).status, 404);
    assert.deepEqual((await publico('/atributos')).body.data, []);
    // Tampoco en los archivos que sirve nginx: ni ficha, ni listados, ni sitemap, ni llms.
    await estatico.regenerar();
    for (const archivo of await readdir(publicado, { recursive: true, withFileTypes: true })) {
      if (!archivo.isFile()) continue;
      const ruta = join(archivo.parentPath, archivo.name);
      assert.ok(!ruta.includes(creado.slug), ruta);
      if (/\.(html|xml|txt)$/.test(ruta)) assert.doesNotMatch(await readFile(ruta, 'utf8'), /secreto/i, ruta);
    }
  };
  await comprobar();

  await http('put', `/admin/productos/${creado.id}`, { estado: 'publicado' });
  assert.equal((await publico('/productos?q=secreto')).body.data.total, 1);
  assert.equal((await publico(`/productos/${creado.slug}`)).status, 200);
  await estatico.regenerar();
  assert.match(await readFile(join(publicado, 'producto', `${creado.slug}.html`), 'utf8'), /Secreto Azul/);
  await http('put', `/admin/productos/${creado.id}`, { estado: 'archivado' });
  await comprobar();
  await estatico.detener();
  await rm(raiz, { recursive: true, force: true });
}));

test('búsqueda sin tildes, filtros, orden y sin stock exacto', () => conEntorno(async ({ e, publico, http }) => {
  const ropa = await f.crearCategoria(e.knex, { nombre: 'Ropa', slug: 'ropa' });
  const abrigos = await f.crearCategoria(e.knex, { nombre: 'Abrigos', slug: 'abrigos', padre_id: ropa.id });
  const marca = await f.crearMarca(e.knex, { nombre: 'Andes', slug: 'andes' });
  await f.crearProducto(e.knex, { nombre: 'Campera algodón', slug: 'campera', marca_id: marca.id, categorias: [abrigos.id], variantes: [{ precio_cent: 500000, stock_fisico: 877 }] });
  await f.crearProducto(e.knex, { nombre: 'Pantalón clásico', slug: 'pantalon', categorias: [ropa.id], variantes: [{ precio_cent: 200000, stock_fisico: 2 }] });
  await f.crearProducto(e.knex, { nombre: 'Gorra', slug: 'gorra', variantes: [{ precio_cent: 90000, stock_fisico: 0 }] });
  const slugs = async (query) => {
    const r = await publico(`/productos${query}`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return r.body.data.items.map((p) => p.slug);
  };

  assert.deepEqual(await slugs('?q=algodon'), ['campera']);
  assert.deepEqual(await slugs('?q=PANTALON%20clasico'), ['pantalon']);
  assert.deepEqual(await slugs('?q=andes'), ['campera']);
  assert.deepEqual((await slugs('?categoria=ropa')).sort(), ['campera', 'pantalon']);
  assert.deepEqual(await slugs('?categoria=abrigos'), ['campera']);
  assert.deepEqual(await slugs('?categoria=nada'), []);
  assert.deepEqual(await slugs('?orden=precio_asc'), ['gorra', 'pantalon', 'campera']);
  assert.deepEqual(await slugs('?orden=precio_desc'), ['campera', 'pantalon', 'gorra']);
  assert.deepEqual(await slugs('?precio_min=100000&precio_max=300000'), ['pantalon']);
  assert.deepEqual((await slugs('?disponible=true')).sort(), ['campera', 'pantalon']);
  assert.equal((await publico('/productos?por_pagina=61')).status, 400);
  assert.equal((await publico('/productos?orden=stock')).status, 400);
  assert.deepEqual((await publico('/productos/sugerencias?q=cam')).body.data.map((s) => s.slug), ['campera']);

  const lista = (await publico('/productos?orden=nombre&por_pagina=2')).body.data;
  assert.equal(lista.total, 3);
  assert.deepEqual(lista.items.map((p) => p.disponibilidad), ['disponible', 'sin_stock']);
  assert.equal((await publico('/productos/pantalon')).body.data.disponibilidad, 'ultimas_unidades');
  const ficha = (await publico('/productos/campera')).body.data;
  assert.deepEqual(ficha.migas.map((c) => c.slug), ['ropa', 'abrigos']);
  for (const cuerpo of [ficha, lista, (await publico('/productos?q=campera')).body.data]) {
    assert.doesNotMatch(JSON.stringify(cuerpo), /stock_fisico|stock_reservado|stock_minimo|controla_stock|877/);
  }

  const arbol = (await publico('/categorias')).body.data;
  assert.equal(arbol[0].hijas[0].slug, 'abrigos');
  const desactivada = await http('put', `/admin/categorias/${ropa.id}`, { nombre: 'Ropa', activa: false });
  assert.equal(desactivada.status, 200, JSON.stringify(desactivada.body));
  assert.deepEqual((await publico('/categorias')).body.data, []);

  const { variantes: [v] } = await f.crearProducto(e.knex, { categorias: [abrigos.id] });
  const [datos] = await e.ctx.servicios.catalogo.obtenerVariantes({ ids: [v.id, 99999] });
  assert.equal(datos.vendible, true);
  assert.deepEqual(datos.categoria_ids.sort(), [ropa.id, abrigos.id].sort());
  assert.equal((await e.ctx.servicios.catalogo.buscarVariantes({ categoria_id: ropa.id })).length, 3);
}));

test('precios solo para registrados', () => conEntorno(async ({ e, publico }) => {
  await f.crearProducto(e.knex);
  const r = await publico('/productos');
  assert.equal(r.body.data.items[0].precio, null);
  assert.equal((await publico('/productos?orden=precio_asc')).status, 400);
}, { config: { venta: { mostrarPrecios: 'registrados' } } }));

test('ABM de marcas y categorías: slug, ciclos y borrado con hijas', () => conEntorno(async ({ e, http }) => {
  const a = await http('post', '/admin/categorias', { nombre: 'Niños y niñas' });
  assert.equal(a.status, 201, JSON.stringify(a.body));
  assert.equal(a.body.data.slug, 'ninos-y-ninas');
  const b = (await http('post', '/admin/categorias', { nombre: 'Niños y niñas', padre_id: a.body.data.id })).body.data;
  assert.equal(b.slug, 'ninos-y-ninas-2');
  const ciclo = await http('put', `/admin/categorias/${a.body.data.id}`, { padre_id: b.id });
  assert.equal(ciclo.status, 400, JSON.stringify(ciclo.body));
  assert.equal((await http('put', `/admin/categorias/${a.body.data.id}`, { padre_id: a.body.data.id })).status, 400);
  assert.equal((await http('delete', `/admin/categorias/${a.body.data.id}`)).status, 409);
  assert.equal((await http('get', '/admin/categorias/arbol')).body.data[0].hijas.length, 1);
  assert.ok((await e.knex('tienda_auditoria').where({ recurso: 'categorias' })).length >= 2);
  assert.ok(e.eventos.some((x) => x.evento === 'catalogo.cambiado'));
}));

test('importación CSV: vista previa sin escribir, todo o nada, alta y actualización', () => conEntorno(async ({ e, http }) => {
  const url = '/admin/importaciones/productos';
  const csv = [
    'sku;slug;nombre;categoria;marca;atributos;precio;stock;estado',
    'R-S;remera;Remera "lisa";Ropa > Remeras;Acme;Talle=S;1234,50;5;publicado',
    'R-M;remera;;;;Talle=M;1300;2;',
    'TAZA;;"Taza; grande";;;;500;0;',
  ].join('\n');
  const contar = async (tabla) => Number((await e.knex(tabla).count({ n: '*' }))[0].n);

  const previa = await http('post', `${url}/previsualizar`, { csv });
  assert.equal(previa.status, 200, JSON.stringify(previa.body));
  assert.deepEqual(previa.body.data.resumen, { total: 3, crear: 2, variante: 1, actualizar: 0, errores: 0 }, JSON.stringify(previa.body.data.detalle));
  assert.equal(await contar('tienda_productos'), 0);

  const mala = await http('post', `${url}/aplicar`, { csv: `${csv}\nX;;Otro;;;;abc;1;` });
  assert.equal(mala.status, 400);
  assert.equal(mala.body.codigo, 'IMPORTACION_CON_ERRORES');
  assert.equal(mala.body.data.detalle[3].fila, 5);
  assert.equal(await contar('tienda_productos'), 0);

  const bien = await http('post', `${url}/aplicar`, { csv });
  assert.equal(bien.status, 200, JSON.stringify(bien.body));
  assert.equal(await contar('tienda_productos'), 2);
  const remera = (await request(e.app).get(`${API}/productos/remera`)).body.data;
  assert.equal(remera.variantes.length, 2);
  assert.equal(remera.precio.precio_cent, 123450);

  const texto = await request(e.app).post(`${API}${url}/aplicar`).set('Authorization', (await e.crearUsuario({ roles: ['TIENDA_ADMIN'] })).cabeceras.Authorization)
    .set('Content-Type', 'text/csv').send('sku,stock,precio\nR-S,9,2000\n');
  assert.equal(texto.status, 200, JSON.stringify(texto.body));
  assert.equal(texto.body.data.resumen.actualizar, 1);
  const fila = await e.knex('tienda_variantes').where({ sku: 'R-S' }).first();
  assert.equal(fila.stock_fisico, 9);
  assert.equal((await e.knex('tienda_stock_movimientos').where({ variante_id: fila.id, tipo: 'importacion' })).length, 2);
  assert.equal((await http('post', `${url}/previsualizar`, { csv: 'sku;xx\n1;2' })).status, 400);
}));

test('imágenes con el paquete real', async () => {
  const directorio = await mkdtemp(join(tmpdir(), 'tienda-imagenes-'));
  const imagenes = createImagenes({ directorio, guardado: { ancho: 1200, alto: 1200 }, logger: SILENCIO });
  try {
    await conEntorno(async ({ e, http, publico }) => {
      const p = (await http('post', '/admin/productos', { nombre: 'Con foto', estado: 'publicado' })).body.data;
      const subir = await http('post', `/admin/productos/${p.id}/imagenes?alt=Frente`).set('Content-Type', 'image/png').send(PNG);
      assert.equal(subir.status, 201, JSON.stringify(subir.body));
      const { imagen_id } = subir.body.data;
      assert.equal((await imagenes.obtener(imagen_id)).publica, true);
      assert.equal((await publico(`/productos/${p.slug}`)).body.data.imagenes[0].imagen_id, imagen_id);
      assert.equal((await publico('/productos')).body.data.items[0].imagen_id, imagen_id);
      const mala = await http('post', `/admin/productos/${p.id}/imagenes`).set('Content-Type', 'image/png').send(Buffer.from('no es imagen'));
      assert.equal(mala.status, 415);
      assert.equal((await http('delete', `/admin/productos/${p.id}/imagenes/${subir.body.data.id}`)).status, 200);
      await assert.rejects(imagenes.obtener(imagen_id), { codigo: 'IMAGEN_NO_ENCONTRADA' });
      assert.equal((await http('delete', `/admin/productos/${p.id}`)).body.data.archivado, false);
    }, { imagenes });
    await conEntorno(async ({ http }) => {
      const r = await http('post', '/admin/imagenes').set('Content-Type', 'image/png').send(PNG);
      assert.equal(r.status, 501);
    });
  } finally {
    await rm(directorio, { recursive: true, force: true });
  }
});
