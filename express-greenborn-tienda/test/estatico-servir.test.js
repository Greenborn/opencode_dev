import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import express from 'express';
import request from 'supertest';
import { tiendaEstatico } from '../src/estatico/vite.js';
import { rutasPrivadas } from '../src/estatico/rutas.js';
import { catalogo, montar } from './util/estatico.js';

/** Lista para comparar también contra nginx (manual): URL → código y archivo que se sirve. */
const URLS = [
  ['/', 200, 'index.html'], ['/productos', 200, 'productos.html'], ['/productos?orden=precio_asc', 200, 'productos.html'],
  ['/producto/campera', 200, 'producto/campera.html'], ['/categoria/abrigos', 200, 'categoria/abrigos.html'],
  ['/paginas/envios', 200, 'paginas/envios.html'], ['/buscar?q=x', 200, 'buscar.html'],
  ['/carrito', 200, '_app.html'], ['/checkout', 200, '_app.html'], ['/pedido/P1', 200, '_app.html'], ['/cuenta/pedidos', 200, '_app.html'],
  ['/login', 200, '_app.html'], ['/login-redirect?x=1', 200, '_app.html'], ['/registro', 200, '_app.html'], ['/admin/productos', 200, '_app.html'],
  ['/robots.txt', 200, 'robots.txt'], ['/sitemap.xml', 200, 'sitemap.xml'], ['/llms.txt', 200, 'llms.txt'], ['/assets/app-1.js', 200, 'assets/app-1.js'],
  ['/producto/no-existe', 404, '404.html'], ['/categoria/no-existe', 404, '404.html'], ['/paginas/no-existe', 404, '404.html'],
  ['/no-existe', 404, '404.html'], ['/index.html', 404, '404.html'], ['/producto', 404, '404.html'], ['/assets/no.js', 404, '404.html'],
  ['/.tienda-estatico', 404, '404.html'], ['/..%2f..%2fetc%2fpasswd', 404, '404.html'], ['/%E0%A4%A', 404, '404.html'],
  ['/producto/%00', 404, '404.html'],
];

async function armado(t, opciones) {
  const m = await montar(t, { opciones });
  await catalogo(m);
  await m.estatico.regenerar();
  const app = express();
  app.use(m.estatico.middleware);
  app.use((req, res) => res.status(299).send('del back'));
  const get = (url, cabeceras = {}) => request(app).get(url).set({ 'Accept-Encoding': 'identity', ...cabeceras }).buffer(true)
    .parse((res, listo) => {
      let texto = '';
      res.on('data', (d) => { texto += d; });
      res.on('end', () => listo(null, texto));
    });
  return { m, app, get };
}

test('cada URL responde con su código y su archivo, como nginx (M3)', async (t) => {
  const { m, get } = await armado(t);
  for (const [url, http, archivo] of URLS) {
    const r = await get(url);
    assert.equal(r.status, http, url);
    assert.equal(r.body, await m.leer(archivo), url);
  }
  const barra = await get('/producto/campera/?a=1');
  assert.deepEqual([barra.status, barra.headers.location], [301, '/producto/campera?a=1']);
  assert.equal((await get('//otro.example/')).headers.location, '/otro.example');
  for (const url of ['/api/tienda/config', '/sw.js', '/manifest.webmanifest', '/offline.html', '/pwa/icono-192.png']) {
    assert.equal((await get(url)).status, 299, url);
  }
});

test('con otra base del panel, esa es la ruta privada y la que bloquea robots.txt', async (t) => {
  const { m, get } = await armado(t, { basePanel: '/gestion' });
  const r = await get('/gestion/productos');
  assert.deepEqual([r.status, r.body], [200, await m.leer('_app.html')]);
  assert.equal((await get('/admin')).status, 404);
  const robots = await m.leer('robots.txt');
  assert.match(robots, /^Disallow: \/gestion$/m);
  assert.doesNotMatch(robots, /^Disallow: \/admin$/m);
});

test('caché, revalidación, HEAD y copias precomprimidas', async (t) => {
  const { app, get } = await armado(t);
  const inicio = await get('/');
  assert.equal(inicio.headers['cache-control'], 'no-cache');
  assert.equal(inicio.headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(inicio.headers['x-content-type-options'], 'nosniff');
  assert.equal((await get('/', { 'If-None-Match': inicio.headers.etag })).status, 304);
  assert.equal((await get('/', { 'If-Modified-Since': inicio.headers['last-modified'] })).status, 304);
  assert.match((await get('/assets/app-1.js')).headers['cache-control'], /immutable/);
  for (const codificacion of ['br', 'gzip']) {
    const r = await request(app).head('/').set('Accept-Encoding', codificacion);
    assert.equal(r.headers['content-encoding'], codificacion);
    assert.equal(r.headers.vary, 'Accept-Encoding');
  }
  assert.equal((await request(app).head('/').set('Accept-Encoding', 'br;q=0, identity')).headers['content-encoding'], undefined);
});

test('el ejemplo de nginx usa la misma lista de rutas privadas y repite las cabeceras', async () => {
  const leer = (nombre) => readFile(new URL(`../nginx/${nombre}`, import.meta.url), 'utf8');
  const conf = await leer('tienda.conf');
  assert.ok(conf.includes(`^/(${rutasPrivadas().join('|')})(/|$)`));
  assert.match(conf, /gzip_static on/);
  assert.match(conf, /error_page 404 \/404\.html/);
  assert.match(await leer('snippets/tienda-html.conf'), /include snippets\/tienda-seguridad\.conf/);
  assert.match(await leer('snippets/tienda-seguridad.conf'), /Content-Security-Policy.*always/);
});

test('complemento de Vite: transforma el HTML y deja pasar los módulos fuente', async (t) => {
  const { m } = await armado(t);
  const complemento = tiendaEstatico({ directorio: 'publico' });
  assert.equal(complemento.apply, 'serve');
  let middleware;
  complemento.configureServer({
    config: { root: resolve(m.raiz) },
    middlewares: { use: (fn) => { middleware = fn; } },
    transformIndexHtml: async (_url, html) => html.replace('</head>', '<script src="/@vite/client"></script></head>'),
  });
  const app = express();
  app.use(middleware);
  app.use((req, res) => res.status(299).send('vite'));
  const pagina = await request(app).get('/producto/campera').set('Accept', 'text/html');
  assert.equal(pagina.status, 200);
  assert.match(pagina.text, /@vite\/client/);
  assert.match(pagina.text, /Campera/);
  assert.equal((await request(app).get('/no-existe').set('Accept', 'text/html')).status, 404);
  for (const url of ['/src/main.js', '/@vite/client', '/node_modules/x.js']) assert.equal((await request(app).get(url)).status, 299, url);
  assert.throws(() => tiendaEstatico(), /directorio/);
});
