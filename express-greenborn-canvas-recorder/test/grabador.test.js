import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm, symlink, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import express from 'express';
import { createCanvasRecorder } from '../src/index.js';
import { resolverArchivo } from '../src/archivos.js';

// Requiere ffmpeg en el PATH y Chromium (CHROMIUM_PATH o el de Playwright).
const navegador = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
const directorio = join(import.meta.dirname, 'animaciones');
const logger = { warn() {}, error() {} };
let tmp;
let grabador;

before(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'canvas-recorder-test-'));
  grabador = createCanvasRecorder({ directorio, navegador, logger });
});
after(async () => {
  await grabador.cerrar();
  await rm(tmp, { recursive: true, force: true });
});

const sondear = (archivo) =>
  JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-count_frames', '-show_streams', '-of', 'json', archivo,
  ])).streams[0];

/** Fila central de un cuadro, como arreglo de [r, g, b]. */
function fila(archivo, cuadro, ancho, y = 20) {
  const datos = execFileSync('ffmpeg', [
    '-v', 'error', '-i', archivo, '-vf', `select=eq(n\\,${cuadro}),crop=${ancho}:2:0:${y}`,
    '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
  ]);
  return Array.from({ length: ancho }, (_, i) => [...datos.subarray(i * 3, i * 3 + 3)]);
}
const anchoRojo = (pixeles) => pixeles.filter(([r, g, b]) => r > 150 && g < 100 && b < 100).length;
const cerca = (valor, esperado, margen) =>
  assert.ok(Math.abs(valor - esperado) <= margen, `${valor} no está a ±${margen} de ${esperado}`);

test('mp4: cuadros exactos, tiempo virtual preciso y fondo de la página', async () => {
  const archivo = join(tmp, 'barra.mp4');
  const progreso = [];
  const r = await grabador.grabar({ path: 'barra.html', duracion: 1 }, { archivo, alProgresar: (p) => progreso.push(p) });
  assert.deepEqual([r.cuadros, r.ancho, r.alto, r.duracion], [30, 200, r.alto, 1]);
  assert.equal(r.alto % 2, 0);

  const v = sondear(archivo);
  assert.equal(v.codec_name, 'h264');
  assert.equal(v.pix_fmt, 'yuv420p');
  assert.equal(Number(v.nb_read_frames), 30);
  assert.equal(v.r_frame_rate, '30/1');

  assert.equal(anchoRojo(fila(archivo, 0, 200)), 0);
  cerca(anchoRojo(fila(archivo, 15, 200)), 50, 2);
  cerca(anchoRojo(fila(archivo, 27, 200)), 90, 2);
  const [red, green, blue] = fila(archivo, 15, 200)[180];
  assert.ok(blue > 230 && red < 25 && green < 25, 'la zona transparente toma el fondo de la página');
  assert.equal(progreso.at(-1), 1);
});

test('una animación por cuadro mantiene su velocidad de 60 Hz al grabar a 30 fps', async () => {
  const archivo = join(tmp, 'por-cuadro.mp4');
  await grabador.grabar({ path: 'por-cuadro.html', duracion: 1, fps: 30 }, { archivo });
  cerca(anchoRojo(fila(archivo, 25, 200)), 50, 2);
});

test('webm y gif', async () => {
  for (const [formato, codec] of [['webm', 'vp9'], ['gif', 'gif']]) {
    const archivo = join(tmp, `barra.${formato}`);
    await grabador.grabar({ path: 'barra.html', duracion: 0.5, fps: 20, formato }, { archivo });
    const v = sondear(archivo);
    assert.equal(v.codec_name, codec);
    assert.equal(Number(v.nb_read_frames), 10);
    cerca(anchoRojo(fila(archivo, 8, 200)), 40, 2);
  }
});

test('espera listo(), termina con terminar() y carga módulos ES', async () => {
  const archivo = join(tmp, 'senales.mp4');
  const r = await grabador.grabar({ path: 'senales.html', duracion: 10, esperarSenal: true }, { archivo });
  cerca(r.duracion, 0.5, 0.05);
  const [red, green] = fila(archivo, 0, 64)[10];
  assert.ok(green > 200 && red < 60, 'el primer cuadro es posterior a listo()');
});

test('WebGL conserva el contenido entre cuadros', async () => {
  const archivo = join(tmp, 'webgl.mp4');
  const r = await grabador.grabar({ path: 'webgl.html', duracion: 0.5 }, { archivo });
  assert.deepEqual(r.avisos, []);
  const [red, green] = fila(archivo, 10, 64)[10];
  assert.ok(green > 200 && red < 60);
});

test('reduce el video a ladoMaximo', async () => {
  const chico = createCanvasRecorder({ directorio, navegador, logger, limites: { ladoMaximo: 100 } });
  const r = await chico.grabar({ path: 'barra.html', duracion: 0.1 }, { archivo: join(tmp, 'chico.mp4') });
  assert.deepEqual([r.ancho, r.alto], [100, 50]);
});

test('bloquea hosts externos y lo informa', async () => {
  const r = await grabador.grabar({ path: 'externo.html', duracion: 0.1 }, { archivo: join(tmp, 'ext.mp4') });
  assert.ok(r.avisos.some((a) => a.includes('127.0.0.1:9')), JSON.stringify(r.avisos));
});

test('las reglas de resolución impiden WebSockets a IPs no permitidas', async () => {
  let conexiones = 0;
  const { createServer } = await import('node:net');
  const servidor = createServer((s) => { conexiones += 1; s.destroy(); });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const dir = await mkdtemp(join(tmp, 'ws-'));
  await writeFile(join(dir, 'a.html'),
    `<canvas width=64 height=64></canvas><script>new WebSocket('ws://127.0.0.1:${servidor.address().port}/')</script>`);
  const g = createCanvasRecorder({ directorio: dir, navegador, logger });
  await g.grabar({ path: 'a.html', duracion: 0.2 }, { archivo: join(tmp, 'ws.mp4') });
  assert.equal(conexiones, 0);
  // Control: con el host permitido la misma animación sí conecta.
  const abierto = createCanvasRecorder({ directorio: dir, navegador, logger, hostsPermitidos: ['127.0.0.1'] });
  await abierto.grabar({ path: 'a.html', duracion: 0.2 }, { archivo: join(tmp, 'ws.mp4') });
  servidor.close();
  assert.equal(conexiones, 1);
});

test('errores: sin canvas, animación colgada, ffmpeg ausente y cancelación', async () => {
  const rapido = createCanvasRecorder({ directorio, navegador, logger, limites: { tiempoCargaMs: 3000, tiempoCuadroMs: 1500 } });
  const archivo = join(tmp, 'error.mp4');
  await assert.rejects(rapido.grabar({ path: 'sin-canvas.html', duracion: 1 }, { archivo }),
    (e) => e.codigo === 'CANVAS_NO_ENCONTRADO' && e.message.includes('falla a proposito'));
  await assert.rejects(rapido.grabar({ path: 'colgada.html', duracion: 1 }, { archivo }), { codigo: 'CUADRO_AGOTADO' });
  assert.equal(existsSync(archivo), false, 'no deja un video parcial');

  const sinFfmpeg = createCanvasRecorder({ directorio, navegador, logger, ffmpegPath: '/no/existe' });
  await assert.rejects(sinFfmpeg.grabar({ path: 'barra.html', duracion: 1 }, { archivo }), { codigo: 'FFMPEG_NO_DISPONIBLE' });

  const control = new AbortController();
  await assert.rejects(
    grabador.grabar({ path: 'barra.html', duracion: 60 }, {
      archivo, signal: control.signal, alProgresar: () => control.abort(),
    }), { codigo: 'CANCELADA' });
  assert.equal(existsSync(archivo), false);
});

test('valida las opciones', async () => {
  const casos = [
    {}, { path: 'barra.html' }, { path: 'barra.html', duracion: '5' }, { path: 'barra.html', duracion: 61 },
    { path: 'https://x.com/a.html', duracion: 1 }, { path: '//x.com/a.html', duracion: 1 },
    { path: 'modulo.js', duracion: 1 }, { path: 'barra.html', duracion: 1, formato: 'avi' },
    { path: 'barra.html', duracion: 1, fps: 60, formato: 'gif' }, { path: 'barra.html', duracion: 1, fps: 29.97 },
  ];
  for (const caso of casos) {
    await assert.rejects(grabador.grabar(caso, { archivo: join(tmp, 'x.mp4') }), { codigo: 'OPCION_INVALIDA' }, JSON.stringify(caso));
  }
  assert.throws(() => createCanvasRecorder({}), /directorio/);
});

test('resolverArchivo no sale de la raíz', async () => {
  const raiz = join(tmp, 'raiz');
  await mkdir(raiz);
  await writeFile(join(tmp, 'secreto.html'), 'x');
  await writeFile(join(raiz, 'a.html'), 'x');
  await writeFile(join(raiz, '.env'), 'x');
  await symlink(join(tmp, 'secreto.html'), join(raiz, 'enlace.html'));
  assert.ok(await resolverArchivo(raiz, '/a.html'));
  for (const ruta of ['../secreto.html', '..\\secreto.html', 'enlace.html', '.env', '', '/', 'no.html', 'a.html/b', 'a\0.html']) {
    assert.equal(await resolverArchivo(raiz, ruta), null, ruta);
  }
});

test('router: flujo completo, aislamiento por usuario, cancelación y limpieza', async () => {
  const directorioSalida = join(tmp, 'salida');
  const g = createCanvasRecorder({
    directorio, navegador, logger, directorioSalida, maximoEnCola: 1,
    authMiddleware: (req, res, next) => (req.get('x-usuario') ? next() : res.status(401).json({ status: false })),
    obtenerUsuarioId: (req) => req.get('x-usuario'),
  });
  const app = express().use('/api', g.router);
  const servidor = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });
  const base = `http://127.0.0.1:${servidor.address().port}/api`;
  const pedir = async (ruta, { usuario = 'ana', ...init } = {}) => {
    const r = await fetch(base + ruta, { ...init, headers: { 'content-type': 'application/json', ...(usuario && { 'x-usuario': usuario }) } });
    return r;
  };
  const crear = (body, extra) => pedir('/grabaciones', { method: 'POST', body: JSON.stringify(body), ...extra });

  try {
    assert.equal((await crear({ path: 'barra.html', duracion: 1 }, { usuario: null })).status, 401);
    assert.equal((await crear({ path: 'barra.html' })).status, 400);

    const creada = await crear({ path: 'barra.html', duracion: 0.5 });
    assert.equal(creada.status, 202);
    const { data } = await creada.json();
    assert.equal((await pedir(`/grabaciones/${data.id}/archivo`)).status, 409);
    assert.equal((await pedir(`/grabaciones/${data.id}`, { usuario: 'beto' })).status, 404);

    let estado;
    do {
      await new Promise((ok) => setTimeout(ok, 100));
      estado = (await (await pedir(`/grabaciones/${data.id}`)).json()).data;
    } while (['en_cola', 'grabando'].includes(estado.estado));
    assert.equal(estado.estado, 'lista', JSON.stringify(estado));
    assert.equal(estado.cuadros, 15);

    const descarga = await pedir(`/grabaciones/${data.id}/archivo`);
    assert.equal(descarga.headers.get('content-type'), 'video/mp4');
    assert.match(descarga.headers.get('content-disposition'), /barra\.mp4/);
    assert.ok((await descarga.arrayBuffer()).byteLength > 500);
    assert.equal((await pedir(`/grabaciones/${data.id}/archivo`, { usuario: 'beto' })).status, 404);

    assert.equal((await pedir(`/grabaciones/${data.id}`, { method: 'DELETE' })).status, 200);
    assert.equal((await pedir(`/grabaciones/${data.id}`)).status, 404);
    assert.deepEqual(await readdir(directorioSalida), []);

    // Una en curso, una en espera y la tercera rechazada.
    const larga = (await (await crear({ path: 'barra.html', duracion: 60 })).json()).data;
    assert.equal((await crear({ path: 'barra.html', duracion: 60 })).status, 202);
    assert.equal((await crear({ path: 'barra.html', duracion: 60 })).status, 429);
    assert.equal((await pedir(`/grabaciones/${larga.id}`, { method: 'DELETE' })).status, 200);

    const vista = await pedir('/animaciones/barra.html', { usuario: null });
    assert.equal(vista.status, 200);
    assert.equal(vista.headers.get('content-security-policy'), 'sandbox allow-scripts');
    assert.equal((await pedir('/animaciones/..%2fgrabador.test.js', { usuario: null })).status, 404);
  } finally {
    await g.cerrar();
    servidor.close();
    servidor.closeAllConnections();
  }
  assert.deepEqual(await readdir(directorioSalida), [], 'cerrar() borra los videos');
});
