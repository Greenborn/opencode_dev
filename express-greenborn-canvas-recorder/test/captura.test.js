import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createCanvasRecorder } from '../src/index.js';

const navegador = {
  chromiumSandbox: true,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
};
const logger = { warn() {}, error() {} };
let tmp;
let grabador;

before(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'canvas-recorder-captura-'));
  grabador = createCanvasRecorder({ directorio: join(import.meta.dirname, 'animaciones'), navegador, logger });
});
after(async () => {
  await grabador.cerrar();
  await rm(tmp, { recursive: true, force: true });
});

/** Volumen máximo en dB de un tramo. */
const volumen = (archivo, desde, duracion) => Number(spawnSync('ffmpeg', [
  '-hide_banner', '-ss', String(desde), '-t', String(duracion), '-i', archivo, '-vn', '-af', 'volumedetect', '-f', 'null', '-',
]).stderr.toString().match(/max_volume: (-?[\d.]+) dB/)[1]);

const pixel = (archivo, segundo, x, y) => [...execFileSync('ffmpeg', [
  '-v', 'error', '-ss', String(segundo), '-i', archivo, '-vf', `crop=2:2:${x}:${y}`,
  '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
]).subarray(0, 3)];

test('captura: HTML superpuesto, sonido sincronizado y animación desde cero', async () => {
  const archivo = join(tmp, 'sonido.mp4');
  const r = await grabador.grabar(
    { path: 'sonido.html', duracion: 2, modo: 'captura', ancho: 320, alto: 180 }, { archivo }
  );
  assert.deepEqual([r.ancho, r.alto, r.avisos], [320, 180, []]);
  assert.ok(r.fps > 15 && r.fps <= 61, `fps ${r.fps}`);

  const pistas = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-show_streams', '-show_format', '-of', 'json', archivo,
  ]));
  assert.deepEqual(pistas.streams.map((s) => s.codec_name).sort(), ['aac', 'h264']);
  assert.ok(Math.abs(Number(pistas.format.duration) - 2) < 0.3, pistas.format.duration);

  assert.ok(volumen(archivo, 0, 0.7) < -60, 'el tono empieza recién al segundo 1');
  assert.ok(volumen(archivo, 1.3, 0.5) > -20, 'falta el sonido');

  const [, , azul] = pixel(archivo, 0.5, 10, 10);
  assert.ok(azul > 150, 'falta el HTML superpuesto');
  // A los 0,4 s la barra va por 64 px; a los 1,6 s, por 256.
  assert.ok(pixel(archivo, 0.4, 150, 100)[0] < 100, 'la animación no empezó en cero');
  assert.ok(pixel(archivo, 1.6, 150, 100)[0] > 150, 'la animación no avanzó');
  assert.deepEqual(await readdir(tmp), ['sonido.mp4']);
});

test('captura: no admite gif', async () => {
  await assert.rejects(
    grabador.grabar({ path: 'sonido.html', duracion: 1, modo: 'captura', formato: 'gif' }, { archivo: join(tmp, 'a.gif') }),
    { codigo: 'OPCION_INVALIDA' }
  );
});
