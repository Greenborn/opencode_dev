import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { createImagenes } from '../src/index.js';
import { optimizarImagen } from '../src/optimizar.js';

const raiz = await mkdtemp(join(tmpdir(), 'gb-optimizar-'));
after(() => rm(raiz, { recursive: true, force: true }));
const silencioso = { warn() {}, error() {} };

const liso = (width, height, background = '#3377aa') =>
  sharp({ create: { width, height, channels: 3, background } });
/** Ruido determinista: cualquier compresión con pérdida lo altera. */
function ruido(width, height) {
  const data = Buffer.alloc(width * height * 3);
  for (let i = 0; i < data.length; i += 1) data[i] = (i * 7919 + (i >> 3) * 104729) % 251;
  return { data, png: () => sharp(data, { raw: { width, height, channels: 3 } }).png().toBuffer() };
}
const pixeles = (buffer) => sharp(buffer).removeAlpha().raw().toBuffer();
/** Mitad izquierda roja, derecha azul. */
const dosColores = async () => liso(200, 100, '#ff0000')
  .composite([{ input: await liso(100, 100, '#0000ff').png().toBuffer(), left: 100, top: 0 }])
  .png().toBuffer();

test('PNG sale sin pérdida: píxeles idénticos, también con recorte', async () => {
  const origen = ruido(64, 48);
  const png = await origen.png();
  const { data, info } = await optimizarImagen(png);
  assert.equal(info.sinPerdida, true);
  assert.ok((await pixeles(data)).equals(origen.data));
  const parte = await optimizarImagen(png, { recorte: { x: 10, y: 5, ancho: 20, alto: 8 } });
  const esperado = await sharp(png).extract({ left: 10, top: 5, width: 20, height: 8 }).raw().toBuffer();
  assert.ok((await pixeles(parte.data)).equals(esperado));
  // Volver a optimizar un WebP sin pérdida lo sigue siendo.
  assert.equal((await optimizarImagen(data)).info.sinPerdida, true);
});

test('las fotos salen con pérdida y calidad alta; sinPerdida lo fuerza', async () => {
  const jpeg = await liso(80, 60).jpeg().toBuffer();
  assert.equal((await optimizarImagen(jpeg)).info.sinPerdida, false);
  assert.equal((await optimizarImagen(jpeg, { sinPerdida: true })).info.sinPerdida, true);
  const png = await liso(80, 60).png().toBuffer();
  assert.equal((await optimizarImagen(png, { formato: 'jpeg' })).info.sinPerdida, false);
});

test('el recorte se mide sobre la imagen orientada según EXIF', async () => {
  // Orientación 6: se ve girada 90° a la derecha, con el rojo arriba.
  const girada = await sharp(await dosColores()).jpeg({ quality: 100 }).withMetadata({ orientation: 6 }).toBuffer();
  const { data, info } = await optimizarImagen(girada, { recorte: { x: 0, y: 100, ancho: 100, alto: 100 } });
  assert.deepEqual([info.original.ancho, info.original.alto, info.ancho, info.alto], [100, 200, 100, 100]);
  const [r, , b] = await pixeles(data);
  assert.ok(b > 200 && r < 60, `se esperaba azul, fue ${r},${b}`);
});

test('convierte el perfil de color a sRGB', async () => {
  const p3 = await liso(10, 10, '#c83232').withIccProfile('p3').png().toBuffer();
  const [r, g, b] = await pixeles((await optimizarImagen(p3)).data);
  assert.ok(Math.abs(r - 200) <= 3 && Math.abs(g - 50) <= 3 && Math.abs(b - 50) <= 3, `${r},${g},${b}`);
});

test('no agranda salvo que se pida; recortar mantiene la proporción', async () => {
  const chica = await liso(300, 200).png().toBuffer();
  const medidas = async (opciones) => {
    const { info } = await optimizarImagen(chica, opciones);
    return [info.ancho, info.alto];
  };
  assert.deepEqual(await medidas({ ancho: 1000, alto: 1000 }), [300, 200]);
  assert.deepEqual(await medidas({ ancho: 150 }), [150, 100]);
  assert.deepEqual(await medidas({ ancho: 1000, alto: 1000, ajuste: 'recortar' }), [200, 200]);
  assert.deepEqual(await medidas({ ancho: 500, alto: 500, ajuste: 'recortar', ampliar: true }), [500, 500]);
});

test('rechaza recortes y opciones inválidas', async () => {
  const png = await liso(30, 20).png().toBuffer();
  for (const recorte of [{ x: 20, y: 0, ancho: 11, alto: 5 }, { x: -1, y: 0, ancho: 5, alto: 5 },
    { x: 0.5, y: 0, ancho: 5, alto: 5 }, { x: 0, y: 0, ancho: 0, alto: 5 }, 'todo']) {
    await assert.rejects(optimizarImagen(png, { recorte }), { codigo: 'RECORTE_INVALIDO' });
  }
  await assert.rejects(optimizarImagen(png, { formato: 'bmp' }), { codigo: 'OPCION_INVALIDA' });
  await assert.rejects(optimizarImagen(png, { ajuste: 'recortar', ancho: 5 }), { codigo: 'OPCION_INVALIDA' });
  await assert.rejects(optimizarImagen(png, { formato: 'jpeg', sinPerdida: true }), { codigo: 'OPCION_INVALIDA' });
  await assert.rejects(optimizarImagen(Buffer.from('no'), { logger: silencioso }), { codigo: 'IMAGEN_ILEGIBLE' });
});

test('guardar aplica el recorte, conserva el original si se pide y sus miniaturas respetan sin pérdida', async () => {
  const imagenes = createImagenes({
    directorio: join(raiz, 'gestor'), guardado: { ancho: 1000, alto: 1000 }, acceso: 'publico', logger: silencioso,
  });
  const png = await ruido(800, 600).png();
  const ruta = join(raiz, 'entrada.png');
  await writeFile(ruta, png);
  const recorte = { x: 100, y: 50, ancho: 500, alto: 400 };
  const imagen = await imagenes.guardar(ruta, { recorte, conservarOriginal: true });
  assert.deepEqual([imagen.ancho, imagen.alto, imagen.recorte], [500, 400, recorte]);
  const original = await imagenes.original(imagen.id);
  assert.ok((await readFile(original.archivo)).equals(png));
  const mini = await imagenes.miniatura(imagen.id, 360);
  assert.ok((await readFile(mini.archivo)).includes('VP8L'));

  const sin = await imagenes.guardar(png);
  assert.deepEqual([sin.recorte, sin.original], [null, null]);
  await assert.rejects(imagenes.original(sin.id), { codigo: 'ORIGINAL_NO_CONSERVADO' });
});

test('rellenar entrega la medida exacta, con la imagen entera sobre el fondo', async () => {
  for (const [w, h] of [[400, 400], [300, 900], [2000, 500], [40, 40]]) {
    const png = await liso(w, h, '#ff0000').png().toBuffer();
    const { data, info } = await optimizarImagen(png, { ancho: 1200, alto: 630, ajuste: 'rellenar', fondo: '#00ff00', ampliar: true });
    assert.deepEqual([info.ancho, info.alto], [1200, 630]);
    const crudo = await pixeles(data);
    const color = (x, y) => [...crudo.subarray((y * 1200 + x) * 3, (y * 1200 + x) * 3 + 3)];
    assert.deepEqual(color(600, 315), [255, 0, 0]);
    // Proporción conservada: una de las dos direcciones tiene borde del color de fondo.
    assert.deepEqual(w / h > 1200 / 630 ? color(600, 0) : color(0, 315), [0, 255, 0]);
  }
});

test('rellenar no amplía por defecto, valida el fondo y sirve al guardar', async () => {
  const png = await liso(40, 20, '#ff0000').png().toBuffer();
  const { info } = await optimizarImagen(png, { ancho: 120, alto: 63, ajuste: 'rellenar' });
  assert.deepEqual([info.ancho, info.alto], [120, 63]);
  await assert.rejects(optimizarImagen(png, { ancho: 10, alto: 10, ajuste: 'rellenar', fondo: 'rojo' }), { codigo: 'OPCION_INVALIDA' });
  await assert.rejects(optimizarImagen(png, { ancho: 10, ajuste: 'rellenar' }), { codigo: 'OPCION_INVALIDA' });
  const imagenes = createImagenes({
    directorio: join(raiz, 'relleno'), guardado: { ancho: 120, alto: 63, ajuste: 'rellenar' }, acceso: 'publico', logger: silencioso,
  });
  const imagen = await imagenes.guardar(png);
  assert.deepEqual([imagen.ancho, imagen.alto], [120, 63]);
});
