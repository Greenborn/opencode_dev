import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdir, readdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import request from 'supertest';
import { crearEstatico } from '../src/estatico/generador.js';
import * as f from './util/fabricas.js';
import { catalogo, medidas, meta, montar, nodo, png } from './util/estatico.js';

const INDEXABLES = ['index.html', 'productos.html', 'arrepentimiento.html', 'categoria/ropa.html', 'categoria/abrigos.html',
  'producto/campera.html', 'paginas/envios.html', 'terminos-de-uso-de-datos.html'];
const OBLIGATORIAS = ['description', 'og:title', 'og:description', 'og:url', 'og:type', 'og:site_name', 'og:locale', 'og:image',
  'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'theme-color'];

async function armado(t, opciones) {
  const m = await montar(t, opciones);
  const c = await catalogo(m);
  await m.estatico.regenerar();
  return { m, ...c };
}

test('con la configuración mínima, toda página indexable lleva las etiquetas obligatorias (M5)', async (t) => {
  const { m, imagen_id } = await armado(t);
  for (const archivo of INDEXABLES) {
    const html = await m.leer(archivo);
    for (const nombre of OBLIGATORIAS) assert.ok(meta(html, nombre), `${archivo}: ${nombre}`);
    const ruta = archivo === 'index.html' ? '/' : `/${archivo.replace(/\.html$/, '')}`;
    assert.ok(html.includes(`<link rel="canonical" href="https://tienda.example${ruta}">`), archivo);
    assert.equal(meta(html, 'og:url'), `https://tienda.example${ruta}`);
    assert.equal(meta(html, 'og:locale'), 'es_AR');
    assert.match(meta(html, 'og:image'), /^https:\/\/tienda\.example\/compartir\/[\w-]+\.jpg$/);
    const imagen = meta(html, 'og:image').replace('https://tienda.example/', '');
    assert.deepEqual(await medidas(m.ruta(imagen)), { width: 1200, height: 630, format: 'jpeg' });
  }
  const ficha = await m.leer('producto/campera.html');
  assert.equal(meta(ficha, 'og:type'), 'product');
  assert.equal(meta(ficha, 'og:image'), `https://tienda.example/compartir/${imagen_id}.jpg`);
  assert.equal(meta(ficha, 'og:image:alt'), 'Campera roja');
  assert.equal(meta(ficha, 'product:price:amount'), '1234.56');
  assert.equal(meta(ficha, 'product:price:currency'), 'ARS');
  assert.equal(meta(ficha, 'product:availability'), 'in stock');
  assert.equal(meta(ficha, 'product:brand'), 'Andes');
  assert.match(ficha, /<title>Campera \| Tienda de prueba<\/title>/);
  assert.match(ficha, /<h1>Campera<\/h1>/);
  assert.match(ficha, /srcset="\/api\/imagenes\//);
  assert.equal(nodo(ficha, 'Product').offers.price, '1234.56');
  assert.deepEqual(nodo(ficha, 'BreadcrumbList').itemListElement.map((i) => i.name), ['Inicio', 'Ropa', 'Abrigos', 'Campera']);
  assert.ok(nodo(await m.leer('index.html'), 'Organization'));
  assert.match(await m.leer('categoria/ropa.html'), /href="\/producto\/campera"/);
  const { ultima } = await m.estatico.estado();
  assert.deepEqual(ultima.errores, []);
  assert.ok(ultima.avisos.includes('imagen_predeterminada'));
});

test('privadas, búsqueda y 404 llevan noindex, sin canónica (M4)', async (t) => {
  const { m } = await armado(t);
  for (const archivo of ['_app.html', 'buscar.html', '404.html']) {
    const html = await m.leer(archivo);
    assert.equal(meta(html, 'robots'), 'noindex', archivo);
    assert.doesNotMatch(html, /rel="canonical"|og:url|ld\+json/, archivo);
  }
});

test('el título y la descripción SEO llegan al HTML y no a las respuestas públicas (M1, M2)', async (t) => {
  const { m, producto } = await armado(t);
  await m.http('put', `/admin/productos/${producto.id}`, { seo_titulo: 'Campera de invierno', seo_descripcion: 'Texto para buscadores' });
  await m.estatico.esperar();
  const html = await m.leer('producto/campera.html');
  assert.match(html, /<title>Campera de invierno \| Tienda de prueba<\/title>/);
  assert.equal(meta(html, 'description'), 'Texto para buscadores');
  await m.guardar('seo.titulo', 'Titulo general reservado');
  for (const url of ['/config', '/productos', '/productos/campera']) {
    const r = await request(m.e.app).get(`/api/tienda${url}`);
    assert.doesNotMatch(r.text, /seo|Texto para buscadores|Titulo general reservado/, url);
  }
});

test('las claves editables se reflejan sin reiniciar y los valores raros salen escapados', async (t) => {
  const { m } = await armado(t);
  const { id } = await m.imagenes.guardar(await png(600, 900), { acceso: 'publico' });
  const raro = 'Mi "tienda" <script>x</script> & $& 🧥';
  for (const [clave, valor] of [['marca.nombre', raro], ['seo.descripcion', raro], ['seo.twitter', '@tienda'], ['seo.imagenId', id]]) {
    await m.guardar(clave, valor);
  }
  const inicio = await m.leer('index.html');
  assert.doesNotMatch(inicio, /<script>x/);
  assert.match(meta(inicio, 'og:site_name'), /Mi &quot;tienda&quot; &lt;script&gt;x&lt;\/script&gt; &amp; \$&amp; 🧥/);
  assert.equal(meta(inicio, 'twitter:site'), '@tienda');
  assert.equal(meta(inicio, 'og:image'), `https://tienda.example/compartir/${id}.jpg`);
  assert.equal(nodo(inicio, 'Organization').name, raro);
  assert.ok(!(await m.estatico.estado()).ultima.avisos.includes('imagen_predeterminada'));
});

test('el panel exige permiso y rechaza claves fuera de la lista; no espera a la generación', async (t) => {
  const { m } = await armado(t);
  const cliente = await m.e.crearUsuario({ roles: ['CLIENTE'] });
  const url = '/api/tienda/admin/estatico';
  assert.equal((await request(m.e.app).get(url)).status, 401);
  assert.equal((await request(m.e.app).get(url).set(cliente.cabeceras)).status, 403);
  assert.equal((await request(m.e.app).post(`${url}/regenerar`).set(cliente.cabeceras)).status, 403);
  await m.http('put', '/admin/configuracion/seo.otra', { valor: 'x' }, 400);
  await m.http('put', '/admin/configuracion/seo.twitter', { valor: 'sin arroba' }, 400);

  await m.http('put', '/admin/configuracion/marca.nombre', { valor: 'Sin espera' });
  assert.ok((await m.http('get', '/admin/estatico')).pendientes, 'quedó encolado');
  assert.doesNotMatch(await m.leer('index.html'), /Sin espera/);
  assert.deepEqual(await m.http('post', '/admin/estatico/regenerar', {}, 202), { encolado: true });
  await m.estatico.esperar();
  assert.match(await m.leer('index.html'), /Sin espera/);
  const estado = await m.http('get', '/admin/estatico');
  assert.deepEqual([estado.disponible, estado.publicado, estado.pendientes, estado.ultima.errores], [true, true, null, []]);
});

test('producto: edición, cambio de slug, despublicación y baja', async (t) => {
  const { m, producto } = await armado(t);
  const url = `/admin/productos/${producto.id}`;
  const cambiar = async (cuerpo) => {
    await m.http('put', url, cuerpo);
    return m.estatico.esperar();
  };
  await cambiar({ nombre: 'Parka' });
  for (const archivo of ['producto/campera.html', 'productos.html', 'index.html', 'categoria/ropa.html']) {
    assert.match(await m.leer(archivo), /Parka/, archivo);
  }
  await cambiar({ slug: 'parka' });
  for (const sufijo of ['', '.gz', '.br']) assert.equal(await m.existe(`producto/campera.html${sufijo}`), false, sufijo);
  assert.equal(await m.existe('producto/parka.html'), true);
  await cambiar({ estado: 'borrador' });
  assert.equal(await m.existe('producto/parka.html'), false);
  assert.equal(await m.existe('sitemap-productos.xml'), false);
  assert.doesNotMatch(await m.leer('productos.html'), /Parka/);
  await cambiar({ estado: 'publicado' });
  assert.equal(await m.existe('producto/parka.html'), true);
  await m.http('delete', url);
  await m.estatico.esperar();
  assert.equal(await m.existe('producto/parka.html'), false);
});

test('categoría y marca: pasada completa', async (t) => {
  const { m, ropa, marca } = await armado(t);
  await m.http('put', `/admin/categorias/${ropa.id}`, { nombre: 'Indumentaria' });
  await m.estatico.esperar();
  assert.equal((await m.estatico.estado()).ultima.completa, true);
  assert.ok(nodo(await m.leer('producto/campera.html'), 'BreadcrumbList').itemListElement.some((i) => i.name === 'Indumentaria'));
  await m.http('put', `/admin/marcas/${marca.id}`, { nombre: 'Cordillera' });
  await m.estatico.esperar();
  assert.equal(meta(await m.leer('producto/campera.html'), 'product:brand'), 'Cordillera');
  await m.http('put', `/admin/categorias/${ropa.id}`, { activa: false });
  await m.estatico.esperar();
  assert.equal(await m.existe('categoria/ropa.html'), false);
  assert.equal(await m.existe('categoria/abrigos.html'), false);
});

test('precio individual, lista y stock; sin cambios no se toca el archivo', async (t) => {
  const { m, variante } = await armado(t);
  const ficha = 'producto/campera.html';
  await m.http('put', `/admin/precios/${variante.id}`, { precio_cent: 200000 });
  await m.estatico.esperar();
  assert.equal(meta(await m.leer(ficha), 'product:price:amount'), '2000.00');
  assert.equal((await m.estatico.estado()).ultima.completa, false);

  const antes = await m.fecha(ficha);
  await m.e.ctx.servicios.stock.ajustar({ variante_id: variante.id, nuevo_fisico: 3 });
  assert.equal((await m.estatico.esperar()).escritos, 0);
  assert.equal(await m.fecha(ficha), antes);
  await m.e.ctx.servicios.stock.ajustar({ variante_id: variante.id, nuevo_fisico: 0 });
  await m.estatico.esperar();
  assert.equal(meta(await m.leer(ficha), 'product:availability'), 'out of stock');

  await m.http('post', '/admin/listas-precios', { codigo: 'nueva', nombre: 'Nueva', es_predeterminada: true });
  await m.estatico.esperar();
  assert.equal(meta(await m.leer(ficha), 'product:price:amount'), null);
});

test('promoción: su inicio y su fin regeneran sin reiniciar', async (t) => {
  let ahora = new Date('2027-01-01T00:00:00.000Z');
  const { m } = await armado(t, { reloj: () => ahora });
  await f.crearPromocion(m.e.knex, { desde: '2027-01-02T00:00:00.000Z', hasta: '2027-01-03T00:00:00.000Z', valor: 1000 });
  const paso = async (instante) => {
    ahora = new Date(instante);
    await m.e.tienda.tareas.ejecutar('vigencias');
    await m.estatico.esperar();
    return meta(await m.leer('producto/campera.html'), 'product:price:amount');
  };
  assert.equal(await paso('2027-01-01T12:00:00.000Z'), '1234.56');
  assert.equal(await paso('2027-01-02T00:01:00.000Z'), '1111.10');
  assert.equal(nodo(await m.leer('producto/campera.html'), 'Product').offers.priceValidUntil, '2027-01-03T00:00:00.000Z');
  assert.equal(await paso('2027-01-03T00:01:00.000Z'), '1234.56');
});

test('página de contenido: alta, edición y despublicación', async (t) => {
  const { m } = await armado(t);
  const pagina = await m.http('post', '/admin/paginas', { slug: 'cambios', titulo: 'Cambios', contenido_md: '## Plazo\n\nTreinta días.', publicada: true });
  await m.estatico.esperar();
  assert.match(await m.leer('paginas/cambios.html'), /<h2>Plazo<\/h2><p>Treinta días\.<\/p>/);
  assert.match(await m.leer('sitemap-paginas.xml'), /paginas\/cambios/);
  await m.http('put', `/admin/paginas/${pagina.id}`, { publicada: false });
  await m.estatico.esperar();
  assert.equal(await m.existe('paginas/cambios.html'), false);
  assert.doesNotMatch(await m.leer('sitemap-paginas.xml'), /paginas\/cambios/);
});

test("con mostrarPrecios 'registrados' no aparece ningún precio", async (t) => {
  const { m } = await armado(t, { config: { venta: { mostrarPrecios: 'registrados' } } });
  for (const archivo of INDEXABLES) {
    assert.doesNotMatch(await m.leer(archivo), /1\.234,56|1234\.56|product:price|"offers"/, archivo);
  }
});

test('slug malicioso, enlace simbólico e imagen restringida no escriben fuera ni publican', async (t) => {
  const { m, producto } = await armado(t);
  const privada = await m.imagenes.guardar(await png(), { acceso: { permisos: ['x.y'] } });
  await m.e.knex('tienda_producto_imagenes').where({ producto_id: producto.id }).update({ imagen_id: privada.id });
  await f.crearProducto(m.e.knex, { nombre: 'Malo', slug: '../../fuera' });
  await m.estatico.regenerar();
  assert.deepEqual((await readdir(m.raiz)).filter((n) => n.startsWith('fuera')), []);
  assert.equal(await m.existe('fuera.html'), false);
  assert.equal((await readdir(m.ruta('compartir'))).some((n) => n.includes(privada.id)), false);
  const ficha = await m.leer('producto/campera.html');
  assert.doesNotMatch(ficha, new RegExp(privada.id));
  assert.match(meta(ficha, 'og:image'), /predeterminada\.jpg$/);

  const ajena = join(m.raiz, 'ajena');
  await mkdir(ajena);
  await symlink(ajena, m.ruta('producto/enlazado.html'));
  await f.crearProducto(m.e.knex, { nombre: 'Enlazado', slug: 'enlazado' });
  const resultado = await m.estatico.regenerar();
  assert.ok(resultado.errores.length > 0);
  assert.deepEqual(await readdir(ajena), []);
});

test('una carpeta ajena no se toca y las opciones inválidas se rechazan', async (t) => {
  const m = await montar(t, { publicar: false });
  await mkdir(m.publico);
  await writeFile(m.ruta('importante.txt'), 'no borrar');
  await assert.rejects(() => m.publicar(), /no es una carpeta generada/);
  assert.deepEqual(await readdir(m.publico), ['importante.txt']);
  assert.throws(() => crearEstatico(m.e.ctx, { directorio: m.publico, trabajo: join(m.publico, 'x') }), /trabajo/);
  assert.throws(() => crearEstatico(m.e.ctx, { ...m.parametros, imagenesBase: 'http://otro.example/img' }), /imagenesBase/);
  for (const basePanel of ['admin', '/', '/producto', '/A b', '/x/']) {
    assert.throws(() => crearEstatico(m.e.ctx, { ...m.parametros, basePanel }), /basePanel/, basePanel);
  }
});

test('si falla la escritura queda la versión anterior, se ve en el panel y en el log', async (t) => {
  const { m, producto } = await armado(t);
  const antes = await m.leer('producto/campera.html');
  await chmod(m.ruta('producto'), 0o500);
  try {
    await m.http('put', `/admin/productos/${producto.id}`, { nombre: 'Nuevo nombre' });
    await m.estatico.esperar();
    assert.equal(await m.leer('producto/campera.html'), antes);
    assert.match(await m.leer('productos.html'), /Nuevo nombre/, 'un producto con error no frena a los demás');
    const { ultima } = await m.http('get', '/admin/estatico');
    assert.ok(ultima.errores.some((e) => e.archivo === 'producto/campera.html'));
    assert.ok(m.logger.errores.some((e) => e.includes('producto/campera.html')));
  } finally {
    await chmod(m.ruta('producto'), 0o700);
  }
});

test('si falla la lectura no se borra nada y se reintenta', async (t) => {
  const { m } = await armado(t, { opciones: { reintentoMs: 20, agrupacionMs: 5 } });
  const original = m.e.ctx.servicios.precios.precioParaMostrar;
  m.e.ctx.servicios.precios.precioParaMostrar = async () => { throw new Error('base caída (simulada)'); };
  const antes = await m.leer('producto/campera.html');
  const resultado = await m.estatico.regenerar();
  assert.match(resultado.errores[0].mensaje, /base caída/);
  assert.equal(await m.leer('producto/campera.html'), antes);
  m.e.ctx.servicios.precios.precioParaMostrar = original;
  for (let i = 0; i < 200 && (await m.estatico.estado()).ultima.errores.length > 0; i += 1) {
    await new Promise((seguir) => { setTimeout(seguir, 20); });
  }
  assert.deepEqual((await m.estatico.estado()).ultima.errores, []);
});

test('una imagen que no se puede convertir se informa en el panel', async (t) => {
  const { m } = await armado(t);
  const { id } = await m.imagenes.guardar(await png(), { acceso: 'publico' });
  m.imagenes.guardada = async () => { throw new Error('archivo dañado (simulado)'); };
  await m.guardar('seo.imagenId', id);
  const { ultima } = await m.estatico.estado();
  assert.ok(ultima.errores.some((e) => e.archivo === `compartir/${id}.jpg`));
  assert.match(meta(await m.leer('index.html'), 'og:image'), /predeterminada\.jpg$/);
});

test('dos pasadas simultáneas, una caída y un bloqueo huérfano', async (t) => {
  const { m, producto } = await armado(t);
  const otro = crearEstatico(m.e.ctx, m.parametros);
  t.after(() => otro.detener());
  const [a, b] = await Promise.all([m.estatico.regenerar(), otro.regenerar()]);
  assert.deepEqual([a.errores, b.errores], [[], []]);

  // Caída entre el commit y la generación: el cambio queda en la base y no hubo aviso.
  await m.e.knex('tienda_productos').where({ id: producto.id }).update({ nombre: 'Tras la caída' });
  await writeFile(join(m.trabajo, 'bloqueo'), '2147483646');
  await writeFile(m.ruta('producto/.resto.tmp'), 'x');
  const nuevo = crearEstatico(m.e.ctx, m.parametros);
  t.after(() => nuevo.detener());
  await nuevo.iniciar();
  await nuevo.esperar();
  assert.match(await m.leer('producto/campera.html'), /Tras la caída/);
  assert.equal(await m.existe('producto/.resto.tmp'), false);
});

test('las copias precomprimidas son idénticas y la compilación se publica sin lo del back', async (t) => {
  const { m } = await armado(t);
  const archivos = (await readdir(m.publico, { recursive: true })).filter((a) => /\.(html|xml|txt|js|json)$/.test(a));
  assert.ok(archivos.includes('assets/app-1.js') && archivos.includes('version.json') && archivos.includes('robots.txt'));
  assert.ok(!archivos.includes('sw.js'));
  for (const archivo of archivos) {
    const plano = await readFile(m.ruta(archivo));
    assert.ok(gunzipSync(await readFile(m.ruta(`${archivo}.gz`))).equals(plano), archivo);
    assert.ok(brotliDecompressSync(await readFile(m.ruta(`${archivo}.br`))).equals(plano), archivo);
  }
});

test('encender y apagar la PWA cambia las etiquetas', async (t) => {
  const { m } = await armado(t);
  const { id } = await m.imagenes.guardar(await png(512, 512), { acceso: 'publico' });
  await m.guardar('marca.logoImagenId', id);
  await m.guardar('pwa.activa', true);
  assert.match(await m.leer('index.html'), /rel="manifest"/);
  await m.guardar('pwa.activa', false);
  assert.doesNotMatch(await m.leer('index.html'), /rel="manifest"/);
});

test('las tareas lanzan la pasada de arranque', async (t) => {
  const { m, producto } = await armado(t, { opciones: { agrupacionMs: 5 } });
  await m.e.knex('tienda_productos').where({ id: producto.id }).update({ nombre: 'Al arrancar' });
  m.e.tienda.tareas.iniciar();
  for (let i = 0; i < 200 && !(await m.leer('producto/campera.html')).includes('Al arrancar'); i += 1) {
    await new Promise((seguir) => { setTimeout(seguir, 20); });
  }
  assert.match(await m.leer('producto/campera.html'), /Al arrancar/);
});
