import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { createImagenes } from '@greenborn/express-greenborn-imagenes';
import { etiquetasPwa } from '../src/index.js';
import { validarConfig } from '../src/config/validar.js';
import { configBase, crearEntorno, SILENCIO } from './util/app.js';

const sharp = createRequire(import.meta.resolve('@greenborn/express-greenborn-imagenes'))('sharp');
const png = (ancho = 64, alto = 48) => sharp({ create: { width: ancho, height: alto, channels: 3, background: '#cc3300' } }).png().toBuffer();
const SW = '/* sw del proyecto */';
const enviarEmail = async () => {};

async function montar(t, { config, conImagenes = true } = {}) {
  const directorio = await mkdtemp(join(tmpdir(), 'tienda-pwa-'));
  // El gestor solo necesita `sso` para aceptar accesos restringidos; su router no se monta acá.
  const sso = { authMiddleware() {}, requirePermission() {} };
  const imagenes = conImagenes ? createImagenes({ directorio: join(directorio, 'img'), guardado: { ancho: 1200, alto: 1200 }, sso, logger: SILENCIO }) : null;
  const swFile = join(directorio, 'sw.js');
  await writeFile(swFile, SW);
  const e = await crearEntorno({ config, imagenes });
  const app = express();
  app.use(e.tienda.pwa({ swFile }));
  app.use(e.app);
  const admin = await e.crearUsuario({ roles: ['TIENDA_ADMIN'] });
  t.after(async () => {
    await e.cerrar();
    await rm(directorio, { recursive: true, force: true });
  });
  const get = (url) => request(app).get(url);
  const guardar = (clave, valor) => request(app).put(`/api/tienda/admin/configuracion/${clave}`).set(admin.cabeceras).send({ valor });
  const subir = (url, cuerpo) => request(app).post(`/api/tienda${url}`).set(admin.cabeceras).set('Content-Type', 'image/png').send(cuerpo);
  const publica = async () => (await get('/api/tienda/config')).body.data;
  const panel = async () => (await get('/api/tienda/admin/configuracion/pwa').set(admin.cabeceras)).body.data;
  return { e, app, admin, imagenes, get, guardar, subir, publica, panel };
}

async function exigirInactiva({ get, publica }) {
  for (const url of ['/manifest.webmanifest', '/offline.html', '/pwa/icono-192.png']) assert.equal((await get(url)).status, 404, url);
  const sw = await get('/sw.js');
  assert.equal(sw.status, 200);
  assert.equal(sw.headers['cache-control'], 'no-cache');
  assert.match(sw.text, /unregister/);
  assert.match(sw.text, /tienda-/);
  const { pwa } = await publica();
  assert.equal(pwa.activa, false);
}

test('apagada por defecto; se enciende con logo y refleja la marca sin reiniciar', async (t) => {
  const m = await montar(t);
  await exigirInactiva(m);
  assert.equal((await m.panel()).motivo, 'apagada');
  assert.equal((await m.guardar('pwa.activa', true)).status, 200);
  assert.equal((await m.panel()).motivo, 'sin_icono');
  await exigirInactiva(m);

  const subida = await m.subir('/admin/configuracion/imagen', await png());
  assert.equal(subida.status, 201, JSON.stringify(subida.body));
  assert.equal((await m.guardar('marca.logoImagenId', subida.body.data.imagen_id)).status, 200);
  assert.deepEqual((await m.publica()).pwa, { activa: true, ofrecerInstalacion: true, diasSinReofrecer: 30, push: false });
  assert.equal((await m.panel()).motivo, null);

  const manifest = await m.get('/manifest.webmanifest');
  assert.equal(manifest.status, 200);
  assert.match(manifest.headers['content-type'], /application\/manifest\+json/);
  const datos = JSON.parse(manifest.text ?? manifest.body.toString());
  assert.deepEqual(
    [datos.name, datos.short_name, datos.theme_color, datos.background_color, datos.lang, datos.start_url, datos.display],
    ['Tienda de prueba', 'Tienda de prueba', '#0d6efd', '#ffffff', 'es-AR', '/?origen=pwa', 'standalone'],
  );
  assert.equal(datos.icons.length, 4);
  for (const { src, sizes } of [...datos.icons, { src: etiquetasPwa(await m.e.tienda.servicios.pwa.estado())[2].match(/href="([^"]+)"/)[1], sizes: '180x180' }]) {
    const icono = await m.get(src).buffer(true);
    assert.equal(icono.status, 200, src);
    assert.match(icono.headers['cache-control'], /immutable/);
    const meta = await sharp(icono.body).metadata();
    assert.equal(`${meta.width}x${meta.height}`, sizes);
  }
  assert.equal((await m.get('/pwa/icono-999.png')).status, 404);
  assert.equal((await m.get('/sw.js')).text, SW);
  const offline = await m.get('/offline.html');
  assert.equal(offline.status, 200);
  assert.doesNotMatch(offline.text, /<script/);

  await m.guardar('marca.nombre', 'Otra <"marca">');
  await m.guardar('pwa.colorFondo', '#000000');
  const nuevo = JSON.parse((await m.get('/manifest.webmanifest')).text ?? (await m.get('/manifest.webmanifest')).body.toString());
  assert.equal(nuevo.name, 'Otra <"marca">');
  assert.equal(nuevo.background_color, '#000000');
  assert.notEqual(nuevo.icons[0].src, datos.icons[0].src);
  assert.match((await m.get('/offline.html')).text, /Otra &lt;&quot;marca&quot;&gt;/);
  assert.match(etiquetasPwa(await m.e.tienda.servicios.pwa.estado())[1], /Otra &lt;&quot;marca&quot;&gt;/);

  assert.equal((await m.guardar('pwa.activa', false)).status, 200);
  await exigirInactiva(m);
  assert.deepEqual(etiquetasPwa(await m.e.tienda.servicios.pwa.estado()), []);
});

test('módulo deshabilitado: sin claves pwa en el panel y sin PWA', async (t) => {
  const m = await montar(t, { config: { modulos: { pwa: false }, pwa: { activa: true } } });
  await exigirInactiva(m);
  assert.equal((await m.guardar('pwa.activa', true)).status, 400);
  const { claves } = (await m.get('/api/tienda/admin/configuracion').set(m.admin.cabeceras)).body.data;
  assert.ok(!claves.some((c) => c.clave.startsWith('pwa.')));
  assert.equal((await m.panel()).disponible, false);
});

test('sin gestor de imágenes no se activa y la subida responde 501', async (t) => {
  const m = await montar(t, { config: { pwa: { activa: true } }, conImagenes: false });
  assert.equal((await m.panel()).motivo, 'sin_imagenes');
  await exigirInactiva(m);
  assert.equal((await m.subir('/admin/configuracion/imagen', await png())).status, 501);
});

test('una imagen restringida o inexistente no sirve de ícono', async (t) => {
  const m = await montar(t, { config: { pwa: { activa: true } } });
  const privada = await m.imagenes.guardar(await png(), { acceso: { permisos: ['x.y'] } });
  for (const id of [privada.id, '00000000-0000-0000-0000-000000000000']) {
    await m.guardar('pwa.iconoImagenId', id);
    assert.equal((await m.panel()).motivo, 'icono_no_disponible');
    await exigirInactiva(m);
  }
});

test('pwa.activa exige HTTPS o localhost', async (t) => {
  assert.throws(() => validarConfig(configBase({ marca: { urlPublica: 'http://tienda.example' }, pwa: { activa: true } }), { enviarEmail }), { codigo: 'CONFIG_INVALIDA' });
  validarConfig(configBase({ marca: { urlPublica: 'http://localhost:5175' }, pwa: { activa: true } }), { enviarEmail });
  const m = await montar(t, { config: { marca: { urlPublica: 'http://tienda.example' } } });
  assert.equal((await m.guardar('pwa.activa', true)).status, 400);
});

test('las rutas de PWA del panel exigen permiso', async (t) => {
  const m = await montar(t);
  const cliente = await m.e.crearUsuario({ roles: ['CLIENTE'] });
  assert.equal((await m.get('/api/tienda/admin/configuracion/pwa')).status, 401);
  assert.equal((await m.get('/api/tienda/admin/configuracion/pwa').set(cliente.cabeceras)).status, 403);
  const subida = () => request(m.app).post('/api/tienda/admin/configuracion/imagen').set('Content-Type', 'image/png');
  assert.equal((await subida().send(await png())).status, 401);
  assert.equal((await subida().set(cliente.cabeceras).send(await png())).status, 403);
});

test('todas las subidas aceptan recorte, completo o nada', async (t) => {
  const m = await montar(t);
  const producto = (await request(m.app).post('/api/tienda/admin/productos').set(m.admin.cabeceras).send({ nombre: 'Foto' })).body.data;
  const imagen = await png(64, 48);
  // Marcas y categorías suben por /admin/imagenes.
  for (const url of ['/admin/imagenes', `/admin/productos/${producto.id}/imagenes`, '/admin/banners/imagen', '/admin/configuracion/imagen']) {
    const bien = await m.subir(`${url}?x=4&y=8&ancho=20&alto=10`, imagen);
    assert.equal(bien.status, 201, `${url} ${JSON.stringify(bien.body)}`);
    const guardada = await m.imagenes.obtener(bien.body.data.imagen_id);
    assert.deepEqual([guardada.ancho, guardada.alto], [20, 10], url);
    const entera = await m.subir(url, imagen);
    assert.equal((await m.imagenes.obtener(entera.body.data.imagen_id)).ancho, 64, url);
    const parcial = await m.subir(`${url}?x=4&y=8`, imagen);
    assert.equal(parcial.status, 400, url);
    assert.ok(parcial.body.errors.recorte, url);
    const fuera = await m.subir(`${url}?x=60&y=0&ancho=20&alto=10`, imagen);
    assert.equal(fuera.status, 400, url);
    assert.equal(fuera.body.codigo, 'RECORTE_INVALIDO', url);
    assert.equal((await m.subir(`${url}?x=a&y=0&ancho=20&alto=10`, imagen)).status, 400, url);
    assert.equal((await m.subir(url, Buffer.from('no es imagen'))).status, 415, url);
  }
});
