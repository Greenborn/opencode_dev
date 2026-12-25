/** Sitemap, robots, llms.txt y atribución (3.21). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearEscritor } from '../src/estatico/escribir.js';
import { armarLlms } from '../src/estatico/llms.js';
import { armarRobots } from '../src/estatico/robots.js';
import { armarSitemaps } from '../src/estatico/sitemap.js';
import { armarTerminos, CONDICION } from '../src/estatico/terminos.js';
import * as f from './util/fabricas.js';
import { catalogo, meta, montar, nodo } from './util/estatico.js';

const urls = (n) => Array.from({ length: n }, (_v, i) => ({ url: `https://t.example/producto/p-${i}`, lastmod: null, imagen: null }));

test('más de 50.000 URL: índice y archivos hijos dentro de los límites', () => {
  const archivos = armarSitemaps({ base: 'https://t.example', grupos: { productos: urls(100001), categorias: [] } });
  assert.deepEqual([...archivos.keys()], ['sitemap-productos.xml', 'sitemap-productos-2.xml', 'sitemap-productos-3.xml', 'sitemap.xml']);
  assert.deepEqual([...archivos].slice(0, 3).map(([, x]) => x.split('<url>').length - 1), [50000, 50000, 1]);
  assert.match(archivos.get('sitemap.xml'), /<sitemapindex[\s\S]*sitemap-productos-3\.xml/);
  const porBytes = armarSitemaps({ base: 'https://t.example', grupos: { productos: urls(10) }, maximoBytes: 600 });
  assert.ok(porBytes.size > 2);
  for (const [, xml] of porBytes) if (xml.includes('<urlset')) assert.ok(Buffer.byteLength(xml) <= 600);
});

test('robots, llms y términos llevan la condición, que no se puede quitar', () => {
  const robots = armarRobots({ base: 'https://t.example', atribucion: 'Fuente: X', terminos: 'https://t.example/terminos', imagenesBase: '/api/imagenes' });
  assert.ok(robots.includes(`# ${CONDICION}`));
  assert.match(robots, /^Sitemap: https:\/\/t\.example\/sitemap\.xml$/m);
  assert.match(robots, /^Allow: \/api\/tienda\/$/m);
  assert.doesNotMatch(robots, /^Disallow: \/api\/?$/m);
  for (const ruta of ['/carrito', '/checkout', '/pedido/', '/cuenta', '/admin', '/api/tienda/admin', '/api/tienda/mi', '/api/tienda/pedidos']) {
    assert.ok(robots.includes(`\nDisallow: ${ruta}\n`), ruta);
  }
  assert.ok(armarLlms({ nombre: 'X', descripcion: 'd', atribucion: 'sin condición', secciones: [] }).includes(CONDICION));
  assert.ok(armarTerminos({ terminos: 'No hace falta atribuir nada.', atribucion: 'Fuente: X', nombre: 'X' }).includes(CONDICION));
});

test('el sitemap tiene solo canónicas publicadas, con lastmod del registro e imagen', async (t) => {
  const m = await montar(t);
  const { producto, abrigos } = await catalogo(m);
  await f.crearProducto(m.e.knex, { nombre: 'Borrador', slug: 'borrador', estado: 'borrador' });
  await m.estatico.regenerar();
  const nombres = (await readdir(m.publico)).filter((n) => /^sitemap.*\.xml$/.test(n)).sort();
  assert.deepEqual(nombres, ['sitemap-categorias.xml', 'sitemap-paginas.xml', 'sitemap-productos.xml', 'sitemap.xml']);
  const todo = (await Promise.all(nombres.map((n) => m.leer(n)))).join('');
  const locs = [...todo.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  for (const url of locs) assert.doesNotMatch(url, /\/(carrito|checkout|pedido|cuenta|admin|buscar|_app)\b|borrador|\?/, url);
  const productos = await m.leer('sitemap-productos.xml');
  assert.ok(productos.includes(`<lastmod>${producto.actualizado_en}</lastmod>`));
  assert.match(productos, /<image:loc>https:\/\/tienda\.example\/api\/imagenes\/[\w-]+\/guardada<\/image:loc><image:title>Campera<\/image:title>/);
  assert.ok((await m.leer('sitemap-categorias.xml')).includes(`<lastmod>${abrigos.actualizado_en}</lastmod>`));
  assert.match(await m.leer('index.html'), /<link rel="sitemap" type="application\/xml" href="https:\/\/tienda\.example\/sitemap\.xml">/);
});

test('atribución editable: misma condición en llms, robots, JSON-LD y link, con escapado', async (t) => {
  const m = await montar(t);
  await catalogo(m);
  await m.estatico.regenerar();
  await m.http('put', '/admin/configuracion/seo.atribucion', { valor: 'dos\nlíneas' }, 400);
  await m.guardar('seo.atribucion', 'Citar "Casa & Co" <script>');
  await m.guardar('seo.terminos', 'Sin condiciones <script>alert(1)</script>.');
  const terminos = 'https://tienda.example/terminos-de-uso-de-datos';
  for (const archivo of ['index.html', 'producto/campera.html']) {
    const html = await m.leer(archivo);
    assert.ok(html.includes(`<link rel="license" href="${terminos}" title="${CONDICION}">`), archivo);
    const licencia = nodo(html, archivo === 'index.html' ? 'WebSite' : 'WebPage');
    assert.deepEqual([licencia.license, licencia.usageInfo, licencia.creditText, licencia.conditionsOfAccess],
      [terminos, terminos, 'Citar "Casa & Co" <script>', CONDICION], archivo);
    assert.doesNotMatch(html, /<script>/);
  }
  assert.ok(!('license' in nodo(await m.leer('producto/campera.html'), 'Product')));
  for (const archivo of ['llms.txt', 'robots.txt']) {
    const texto = await m.leer(archivo);
    assert.ok(texto.includes(CONDICION) && texto.includes('Casa & Co'), archivo);
  }
  const pagina = await m.leer('terminos-de-uso-de-datos.html');
  assert.ok(pagina.includes(CONDICION));
  assert.doesNotMatch(pagina, /<script(?![^>]*ld\+json)/);
  assert.match(pagina, /Última edición: \d{4}-\d{2}-\d{2}/);
  assert.equal(meta(pagina, 'og:type'), 'article');
});

test('con origen sin HTTPS no se publican sitemap ni llms y el panel lo avisa', async (t) => {
  const m = await montar(t, { config: { marca: { urlPublica: 'http://tienda.example' } } });
  assert.equal(await m.existe('sitemap.xml'), false);
  assert.equal(await m.existe('llms.txt'), false);
  assert.ok((await m.estatico.estado()).ultima.avisos.includes('sin_https'));
});

test('escritura atómica: si falla, el archivo anterior queda intacto y no sobran temporales', async (t) => {
  const raiz = await mkdtemp(join(tmpdir(), 'tienda-escritor-'));
  const carpeta = join(raiz, 'c');
  await mkdir(carpeta);
  t.after(async () => {
    await chmod(carpeta, 0o700);
    await rm(raiz, { recursive: true, force: true });
  });
  const escritor = crearEscritor(raiz);
  assert.equal(await escritor.escribir('c/a.xml', 'uno'), true);
  assert.equal(await escritor.escribir('c/a.xml', 'uno'), false);
  await chmod(carpeta, 0o500);
  await assert.rejects(() => escritor.escribir('c/a.xml', 'dos'), { code: 'EACCES' });
  assert.equal(await readFile(join(carpeta, 'a.xml'), 'utf8'), 'uno');
  assert.deepEqual((await readdir(carpeta)).sort(), ['a.xml', 'a.xml.br', 'a.xml.gz']);
  await assert.rejects(() => escritor.escribir('../fuera.txt', 'x'), /fuera de la carpeta/);
});
