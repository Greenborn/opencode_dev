import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import express from 'express';
import sharp from 'sharp';
import { createImagenes } from '../src/index.js';
import { anchosDisponibles, elegirAncho } from '../src/anchos.js';

const raiz = await mkdtemp(join(tmpdir(), 'gb-imagenes-'));
after(() => rm(raiz, { recursive: true, force: true }));

const silencioso = { warn() {}, error() {} };
let numero = 0;
const crear = (extra = {}) => createImagenes({
  directorio: join(raiz, String(numero++)),
  guardado: { ancho: 2000, alto: 2000, ppp: 150 },
  acceso: 'publico',
  logger: silencioso,
  ...extra,
});
const foto = (width, height) =>
  sharp({ create: { width, height, channels: 3, background: '#3377aa' } });

async function servir(t, imagenes) {
  const servidor = express().use('/img', imagenes.router).listen(0);
  await new Promise((listo) => servidor.once('listening', listo));
  t.after(() => servidor.close());
  return `http://127.0.0.1:${servidor.address().port}/img`;
}

test('anchos: elige el menor que cubre y nunca amplía', () => {
  assert.deepEqual(anchosDisponibles([360, 768, 1024], 800), [360, 768, 800]);
  assert.deepEqual(anchosDisponibles([360, 768], 4000), [360, 768]);
  assert.deepEqual(anchosDisponibles([360, 768], 768), [360, 768]);
  assert.deepEqual(anchosDisponibles([360, 768], 100), [100]);
  assert.equal(elegirAncho([360, 768, 1024], 361), 768);
  assert.equal(elegirAncho([360, 768, 1024], 768), 768);
  assert.equal(elegirAncho([360, 768, 1024], 9999), 1024);
});

test('exige directorio, ancho y alto', () => {
  assert.throws(() => createImagenes({ guardado: { ancho: 1, alto: 1 } }), /directorio/);
  assert.throws(() => createImagenes({ directorio: raiz }), /guardado/);
  assert.throws(() => createImagenes({ directorio: raiz, guardado: { ancho: 10 } }), /guardado\.alto/);
});

for (const formato of ['webp', 'jpeg', 'png']) {
  test(`guarda en el tamaño y la resolución definidos (${formato})`, async () => {
    const imagenes = crear({ guardado: { ancho: 2000, alto: 2000, ppp: 150, formato } });
    const imagen = await imagenes.guardar(await foto(4000, 3000).png().toBuffer());
    assert.deepEqual([imagen.ancho, imagen.alto, imagen.ppp], [2000, 1500, 150]);
    const real = await sharp((await imagenes.guardada(imagen.id)).archivo).metadata();
    assert.deepEqual([real.width, real.height, real.format], [2000, 1500, formato]);
    // sharp no informa la densidad de WebP: se busca XResolution (150000/1000) en el EXIF.
    if (formato === 'webp') assert.ok(real.exif.includes(Buffer.from('f0490200e8030000', 'hex')));
    else assert.equal(Math.round(real.density), 150);
  });
}

test('contener no amplía; recortar da la medida exacta', async () => {
  const imagenes = crear();
  const chica = await foto(300, 200).png().toBuffer();
  const igual = await imagenes.guardar(chica);
  assert.deepEqual([igual.ancho, igual.alto, igual.anchos], [300, 200, [300]]);
  const exacta = await imagenes.guardar(chica, { medidas: { ancho: 500, alto: 500, ajuste: 'recortar' } });
  assert.deepEqual([exacta.ancho, exacta.alto], [500, 500]);
});

test('aplica la orientación EXIF y descarta los metadatos', async () => {
  const imagenes = crear();
  const entrada = await foto(400, 200).jpeg()
    .withExif({ IFD0: { Copyright: 'SECRETO' }, IFD3: { GPSLatitudeRef: 'S' } })
    .withMetadata({ orientation: 6 }).toBuffer();
  const imagen = await imagenes.guardar(entrada);
  assert.deepEqual([imagen.ancho, imagen.alto], [200, 400]);
  const { exif, orientation } = await sharp((await imagenes.guardada(imagen.id)).archivo).metadata();
  assert.ok(!orientation || orientation === 1);
  assert.ok(!exif || !exif.includes('SECRETO'));
});

test('conserva la transparencia', async () => {
  const imagenes = crear();
  const entrada = await sharp({ create: { width: 800, height: 800, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  const { id } = await imagenes.guardar(entrada);
  assert.equal((await sharp((await imagenes.miniatura(id, 300)).archivo).metadata()).hasAlpha, true);
});

test('genera una sola miniatura por ancho de pantalla, aun con pedidos simultáneos', async () => {
  const imagenes = crear();
  const { id } = await imagenes.guardar(await foto(2000, 1000).png().toBuffer());
  const pedidos = await Promise.all([361, 400, 480, 450].map((ancho) => imagenes.miniatura(id, ancho)));
  assert.deepEqual([...new Set(pedidos.map(({ ancho }) => ancho))], [480]);
  const real = await sharp(pedidos[0].archivo).metadata();
  assert.deepEqual([real.width, real.height], [480, 240]);
  assert.deepEqual((await readdir(join(pedidos[0].archivo, '..'))).sort(), ['480.webp', 'datos.json', 'guardada.webp']);
  assert.match((await imagenes.miniatura(id, 5000)).archivo, /guardada\.webp$/);
  await assert.rejects(imagenes.miniatura(id, NaN), { codigo: 'ANCHO_INVALIDO' });
});

test('pregenerar crea todas las miniaturas al guardar', async () => {
  const imagenes = crear({ anchos: [768, 360], miniaturas: { pregenerar: true } });
  const { id } = await imagenes.guardar(await foto(1000, 500).png().toBuffer());
  const { archivo } = await imagenes.guardada(id);
  assert.deepEqual((await readdir(join(archivo, '..'))).sort(), ['360.webp', '768.webp', 'datos.json', 'guardada.webp']);
});

test('rechaza SVG, archivos que no son imágenes y exceso de píxeles', async () => {
  const imagenes = crear({ maxPixeles: 10_000 });
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
  await assert.rejects(imagenes.guardar(svg), { codigo: 'FORMATO_NO_PERMITIDO' });
  await assert.rejects(imagenes.guardar(Buffer.from('hola')), { codigo: 'IMAGEN_ILEGIBLE' });
  await assert.rejects(imagenes.guardar(await foto(200, 200).png().toBuffer()), { codigo: 'IMAGEN_DEMASIADO_GRANDE' });
});

test('eliminar borra todo, también con una miniatura en curso', async () => {
  const imagenes = crear();
  const { id } = await imagenes.guardar(await foto(2000, 1000).png().toBuffer());
  const { archivo } = await imagenes.guardada(id);
  const enCurso = imagenes.miniatura(id, 1000).catch(() => {});
  await imagenes.eliminar(id);
  await enCurso;
  assert.deepEqual(await readdir(join(archivo, '..', '..')), []);
  await assert.rejects(imagenes.obtener(id), { codigo: 'IMAGEN_NO_ENCONTRADA' });
});

// Mismo contrato que createSsoAuth: 401 sin sesión, 403 si falta algún permiso.
const USUARIOS = { ana: ['fotos.ver', 'legajos.ver'], beto: ['fotos.ver'] };
const sso = {
  async authMiddleware(req, res, next) {
    const usuario = req.headers.authorization?.replace('Bearer ', '');
    if (!USUARIOS[usuario]) return res.status(401).json({ success: false });
    req.user = { id: usuario };
    return next();
  },
  requirePermission: (...permisos) => async (req, res, next) =>
    (permisos.every((permiso) => USUARIOS[req.user.id].includes(permiso)) ? next() : res.status(403).json({ success: false })),
};
const pedir = (url, usuario) => fetch(url, usuario ? { headers: { Authorization: `Bearer ${usuario}` } } : {});

test('router: consulta pública de datos, imagen y miniatura', async (t) => {
  const imagenes = crear();
  const url = await servir(t, imagenes);
  const { permisos, ...datos } = await imagenes.guardar(await foto(2000, 1000).png().toBuffer(), { nombre: 'ñandú.png' });
  assert.deepEqual(permisos, []);
  assert.deepEqual((await (await fetch(`${url}/${datos.id}`)).json()).data, datos);

  const miniatura = await fetch(`${url}/${datos.id}/miniatura?ancho=700`);
  assert.equal(miniatura.headers.get('content-type'), 'image/webp');
  assert.equal(miniatura.headers.get('cache-control'), 'public, max-age=86400');
  assert.equal((await sharp(Buffer.from(await miniatura.arrayBuffer())).metadata()).width, 768);

  assert.equal((await fetch(`${url}/${datos.id}/miniatura`)).status, 400);
  assert.equal((await fetch(`${url}/..%2F..%2Fetc/guardada`)).status, 404);
  assert.equal((await fetch(url, { method: 'POST' })).status, 404);
  assert.equal((await fetch(`${url}/${datos.id}`, { method: 'DELETE' })).status, 404);
  await imagenes.eliminar(datos.id);
  assert.equal((await fetch(`${url}/${datos.id}/guardada`)).status, 404);
});

test('router: las imágenes restringidas exigen sesión y todos sus permisos', async (t) => {
  const imagenes = crear({ sso });
  const url = await servir(t, imagenes);
  const entrada = await foto(500, 500).png().toBuffer();
  const { id } = await imagenes.guardar(entrada, { acceso: { permisos: ['fotos.ver', 'legajos.ver'] } });
  for (const ruta of ['', '/guardada', '/miniatura?ancho=300']) {
    assert.equal((await pedir(`${url}/${id}${ruta}`)).status, 401);
    assert.equal((await pedir(`${url}/${id}${ruta}`, 'beto')).status, 403);
    const respuesta = await pedir(`${url}/${id}${ruta}`, 'ana');
    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.get('cache-control'), 'private, no-cache');
  }
  assert.equal((await (await pedir(`${url}/${id}`, 'ana')).json()).data.permisos, undefined);

  await imagenes.cambiarAcceso(id, { permisos: [] });
  assert.equal((await pedir(`${url}/${id}`)).status, 401);
  assert.equal((await pedir(`${url}/${id}`, 'beto')).status, 200);
  await imagenes.cambiarAcceso(id, 'publico');
  assert.equal((await pedir(`${url}/${id}`)).status, 200);
});

test('router: una falla del SSO responde 500 y no entrega la imagen', async (t) => {
  const imagenes = crear({ sso: { ...sso, requirePermission: () => async () => { throw new Error('sin base'); } } });
  const url = await servir(t, imagenes);
  const { id } = await imagenes.guardar(await foto(50, 50).png().toBuffer(), { acceso: { permisos: ['fotos.ver'] } });
  assert.equal((await pedir(`${url}/${id}/guardada`, 'ana')).status, 500);
});

test('el acceso debe decidirse y restringir exige SSO', async () => {
  const entrada = await foto(50, 50).png().toBuffer();
  await assert.rejects(crear({ acceso: null }).guardar(entrada), /acceso/);
  await assert.rejects(crear().guardar(entrada, { acceso: { permisos: ['x'] } }), /sso/);
  assert.throws(() => crear({ sso: {} }), /authMiddleware/);
});
