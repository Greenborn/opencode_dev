// Codificación con escalado y tope de tasa, y unión del video con el sonido. Solo requiere ffmpeg.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { abrirCodificador, ajustarPcm, unir } from '../src/ffmpeg.js';

const ffmpegPath = 'ffmpeg';
const FPS = 30;
const CUADROS = 75; // 2,5 s
const HZ = 48000;
let carpeta;
let cuadros;

const ruta = (nombre) => join(carpeta, nombre);

const sondear = (archivo) =>
  JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', archivo])).streams;

/** Muestras por canal que entrega el decodificador (ya sin el relleno inicial del códec). */
const muestrasDecodificadas = (archivo) =>
  execFileSync('ffmpeg', ['-v', 'error', '-i', archivo, '-map', '0:a:0', '-f', 's16le', '-ar', String(HZ), '-ac', '2', '-'], {
    maxBuffer: 64 * 1024 * 1024,
  }).length / 4;

async function codificar(nombre, formato, opciones = {}, lista = cuadros) {
  const archivo = ruta(nombre);
  const codificador = abrirCodificador({ ffmpegPath, formato, fps: FPS, archivo, ...opciones });
  try {
    for (const cuadro of lista) await codificador.escribir(cuadro);
    await codificador.finalizar();
  } finally {
    await codificador.abortar();
  }
  return archivo;
}

function generarPng(filtro, cantidad) {
  const datos = execFileSync('ffmpeg', [
    '-v', 'error', '-f', 'lavfi', '-i', filtro, '-frames:v', String(cantidad), '-c:v', 'png', '-f', 'image2pipe', '-',
  ], { maxBuffer: 256 * 1024 * 1024 });
  const FIN = Buffer.from('49454e44ae426082', 'hex');
  const lista = [];
  for (let inicio = 0; inicio < datos.length;) {
    const fin = datos.indexOf(FIN, inicio) + FIN.length;
    lista.push(datos.subarray(inicio, fin));
    inicio = fin;
  }
  return lista;
}

before(async () => {
  carpeta = await mkdtemp(join(tmpdir(), 'canvas-recorder-union-'));
  cuadros = generarPng(`testsrc2=size=128x72:rate=${FPS}`, CUADROS);
  assert.equal(cuadros.length, CUADROS);
});
after(async () => {
  if (carpeta) await rm(carpeta, { recursive: true, force: true });
});

test('ajustarPcm recorta, completa con ceros y crea el archivo si falta', async () => {
  const pcm = ruta('ajuste.pcm');
  await writeFile(pcm, Buffer.alloc(100, 7));
  await ajustarPcm(pcm, 10);
  assert.deepEqual(await readFile(pcm), Buffer.alloc(40, 7));
  await ajustarPcm(pcm, 20);
  assert.deepEqual(await readFile(pcm), Buffer.concat([Buffer.alloc(40, 7), Buffer.alloc(40)]));
  await ajustarPcm(ruta('nuevo.pcm'), 5);
  assert.deepEqual(await readFile(ruta('nuevo.pcm')), Buffer.alloc(20));
});

test('el codificador escala los cuadros y sin opciones conserva el tamaño', async () => {
  for (const formato of ['mp4', 'webm', 'gif']) {
    const [original] = sondear(await codificar(`original.${formato}`, formato));
    assert.deepEqual([original.width, original.height], [128, 72]);
    const [escalado] = sondear(await codificar(`escalado.${formato}`, formato, { tamano: { ancho: 64, alto: 36 } }));
    assert.deepEqual([escalado.width, escalado.height], [64, 36]);
    assert.equal(Number(escalado.nb_read_frames), CUADROS);
  }
});

test('tasaMaxima limita la tasa del video', async () => {
  const ruido = generarPng(`nullsrc=size=320x180:rate=${FPS},geq=random(1)*255:128:128`, CUADROS);
  const tasaMaxima = 500_000;
  for (const formato of ['mp4', 'webm']) {
    const libre = (await stat(await codificar(`libre.${formato}`, formato, {}, ruido))).size;
    const limitado = (await stat(await codificar(`limitado.${formato}`, formato, { tasaMaxima }, ruido))).size;
    const tasa = (limitado * 8 * FPS) / CUADROS;
    // El búfer de dos segundos permite pasarse en un video tan corto.
    assert.ok(tasa < tasaMaxima * 2.5, `${formato}: ${tasa} b/s`);
    assert.ok(limitado < libre / 2, `${formato}: ${limitado} frente a ${libre}`);
  }
});

for (const [formato, codecVideo, codecAudio] of [['mp4', 'h264', 'aac'], ['webm', 'vp9', 'opus']]) {
  test(`unir en ${formato} conserva los cuadros y deja las dos pistas alineadas`, async () => {
    const video = await codificar(`video.${formato}`, formato);
    const muestras = (CUADROS / FPS) * HZ;
    // Sonido más corto y más largo que el video: ajustarPcm lo deja exacto.
    for (const [nombre, largo] of [['corto', HZ], ['largo', HZ * 4]]) {
      const pcm = ruta(`${nombre}.pcm`);
      await writeFile(pcm, Buffer.alloc(largo * 4, 1));
      await ajustarPcm(pcm, muestras);
      const archivo = ruta(`unido-${nombre}.${formato}`);
      await unir({ ffmpegPath, formato, video, pcm, archivo });

      const pistas = sondear(archivo);
      assert.deepEqual(pistas.map((pista) => pista.codec_name), [codecVideo, codecAudio]);
      assert.equal(Number(pistas[0].nb_read_frames), CUADROS);
      for (const pista of pistas) assert.ok(Math.abs(Number(pista.start_time)) <= 0.025, `inicio ${pista.start_time}`);
      const diferencia = muestrasDecodificadas(archivo) / HZ - CUADROS / FPS;
      assert.ok(Math.abs(diferencia) <= 0.025, `${formato}: las pistas difieren ${diferencia} s`);
      if (formato === 'mp4') {
        const datos = await readFile(archivo);
        assert.ok(datos.indexOf('moov') < datos.indexOf('mdat'), 'falta faststart');
      }
    }
  });
}

test('unir usa los códigos de error de siempre y respeta la cancelación', async () => {
  const video = await codificar('errores.mp4', 'mp4');
  const pcm = ruta('errores.pcm');
  await ajustarPcm(pcm, HZ);
  const base = { ffmpegPath, formato: 'mp4', video, pcm, archivo: ruta('salida.mp4') };
  await assert.rejects(unir({ ...base, ffmpegPath: ruta('no-existe') }), { codigo: 'FFMPEG_NO_DISPONIBLE' });
  await assert.rejects(unir({ ...base, video: pcm }), { codigo: 'FFMPEG_ERROR' });
  await assert.rejects(unir({ ...base, signal: AbortSignal.abort() }), { codigo: 'FFMPEG_ERROR' });
});
