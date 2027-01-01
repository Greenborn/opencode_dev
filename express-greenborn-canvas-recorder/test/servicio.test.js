// Configuración, cola y router, sin abrir Chromium salvo donde se graba.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm, utimes, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import express from 'express';
import { createCanvasRecorder, ErrorGrabacion } from '../src/index.js';
import { crearRouter } from '../src/router.js';
import { crearTrabajos, serializarTrabajo } from '../src/trabajos.js';
import { directorio, logger, navegador, usarTemporal } from './ayuda.js';

const tmp = usarTemporal();

async function conServidor(router, usar) {
  const servidor = await new Promise((ok) => { const s = express().use(router).listen(0, '127.0.0.1', () => ok(s)); });
  const base = `http://127.0.0.1:${servidor.address().port}`;
  try {
    await usar(async (ruta, init) => {
      const r = await fetch(base + ruta, { ...init, headers: { 'content-type': 'application/json' } });
      return { status: r.status, cuerpo: await r.json() };
    });
  } finally {
    servidor.close();
    servidor.closeAllConnections();
  }
}

async function esperar(condicion) {
  for (let i = 0; i < 300 && !(await condicion()); i += 1) await new Promise((ok) => setTimeout(ok, 50));
  assert.ok(await condicion(), 'no se cumplió a tiempo');
}

const cola = (extra) => crearTrabajos({
  ejecutar: () => new Promise(() => {}), obtenerDirectorioSalida: async () => tmp.ruta,
  concurrencia: 1, maximoEnCola: 20, retencionMs: 1000, logger, ...extra,
});

test('rechaza configuraciones que anularían un límite', () => {
  const casos = [
    [{ concurrencia: 0 }, /concurrencia/], [{ maximoEnCola: -1 }, /maximoEnCola/], [{ retencionMs: 2 ** 31 }, /retencionMs/],
    [{ limites: { duracionMaxima: 0 } }, /duracionMaxima/], [{ limites: { tiempoTotalMs: Infinity } }, /tiempoTotalMs/],
    [{ limites: { otra: 1 } }, /otra/], [{ maximoPorUsuario: 1 }, /obtenerUsuarioId/],
    [{ maximoPorUsuario: 0, obtenerUsuarioId: () => 1 }, /maximoPorUsuario/],
  ];
  for (const [config, mensaje] of casos) {
    assert.throws(() => createCanvasRecorder({ directorio, ...config }), (e) => e instanceof TypeError && mensaje.test(e.message));
  }
});

test('un límite en undefined usa el valor por defecto', async () => {
  const g = createCanvasRecorder({ directorio, logger, limites: { duracionMaxima: undefined } });
  await assert.rejects(g.grabar({ path: 'barra.html', duracion: 61 }, { archivo: join(tmp.ruta, 'x.mp4') }), { codigo: 'OPCION_INVALIDA' });
});

test('máximo por usuario', () => {
  const trabajos = cola({ maximoPorUsuario: 2 });
  const opciones = { formato: 'mp4' };
  trabajos.crear(opciones, 'ana');
  trabajos.crear(opciones, 'ana');
  assert.throws(() => trabajos.crear(opciones, 'ana'), { codigo: 'COLA_LLENA', http: 429 });
  trabajos.crear(opciones, 'beto');
});

test('la API no expone detalles del servidor', async () => {
  const errores = [new ErrorGrabacion('FFMPEG_ERROR', 'fallo en /srv/secreto'), new Error('/srv/secreto')];
  for (const error of errores) {
    const trabajos = cola({ ejecutar: async () => { throw error; } });
    const t = trabajos.crear({ formato: 'mp4', path: 'a.html' }, null);
    await esperar(() => t.estado === 'error');
    assert.doesNotMatch(JSON.stringify(serializarTrabajo(t)), /secreto/);
    await trabajos.cerrar();
  }
  const router = crearRouter({ directorio, logger, authMiddleware: (_q, _s, next) => next() }, {
    trabajos: { crear: () => { throw new ErrorGrabacion('NAVEGADOR_NO_DISPONIBLE', 'en /srv/secreto'); } },
    normalizar: (o) => o,
  });
  await conServidor(router, async (pedir) => {
    const r = await pedir('/grabaciones', { method: 'POST', body: '{}' });
    assert.equal(r.cuerpo.codigo, 'NAVEGADOR_NO_DISPONIBLE');
    assert.doesNotMatch(r.cuerpo.error, /secreto/);
    const malo = await pedir('/grabaciones', { method: 'POST', body: '{mal' });
    assert.deepEqual([malo.status, malo.cuerpo.status, malo.cuerpo.codigo], [400, false, 'OPCION_INVALIDA']);
    const grande = await pedir('/grabaciones', { method: 'POST', body: JSON.stringify({ x: 'a'.repeat(20_000) }) });
    assert.deepEqual([grande.status, grande.cuerpo.codigo], [413, 'OPCION_INVALIDA']);
  });
});

async function grabacion(pedir) {
  const { cuerpo } = await pedir('/grabaciones', { method: 'POST', body: JSON.stringify({ path: 'barra.html', duracion: 0.1 }) });
  let estado;
  await esperar(async () => {
    estado = (await pedir(`/grabaciones/${cuerpo.data.id}`)).cuerpo.data.estado;
    return !['en_cola', 'grabando'].includes(estado);
  });
  assert.equal(estado, 'lista');
}

test('recrea la carpeta de salida borrada y limpia huérfanos propios', async () => {
  const salida = join(tmp.ruta, 'salida');
  await mkdir(salida);
  const id = '12345678-1234-1234-1234-123456789abc';
  const viejos = [`${id}.mp4`, `.${id}.parcial.webm`, `.${id}.captura.webm`, 'ajeno.mp4', `${id}.txt`];
  for (const nombre of viejos) {
    await writeFile(join(salida, nombre), 'x');
    await utimes(join(salida, nombre), new Date(0), new Date(0));
  }
  const g = createCanvasRecorder({
    directorio, navegador, logger, directorioSalida: salida, hostsPermitidos: ['Ejemplo.COM'], authMiddleware: (_q, _s, n) => n(),
  });
  try {
    await conServidor(g.router, async (pedir) => {
      await grabacion(pedir);
      const nombres = await readdir(salida);
      assert.deepEqual(nombres.filter((n) => viejos.includes(n)).sort(), [`${id}.txt`, 'ajeno.mp4']);
      await rm(salida, { recursive: true });
      await grabacion(pedir);
      assert.ok(existsSync(salida));
    });
  } finally {
    await g.cerrar();
  }
});

test('recrea la carpeta temporal borrada y cerrar() no falla sin haberla creado', async () => {
  await createCanvasRecorder({ directorio, logger }).cerrar();
  const propio = await mkdtemp(join(tmpdir(), 'canvas-recorder-tmpdir-'));
  const anterior = process.env.TMPDIR;
  process.env.TMPDIR = propio;
  const g = createCanvasRecorder({ directorio, navegador, logger, authMiddleware: (_q, _s, n) => n() });
  try {
    await conServidor(g.router, async (pedir) => {
      await grabacion(pedir);
      const [carpeta] = (await readdir(propio)).filter((n) => n.startsWith('canvas-recorder-'));
      await rm(join(propio, carpeta), { recursive: true });
      await grabacion(pedir);
    });
  } finally {
    await g.cerrar();
    if (anterior === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = anterior;
    await rm(propio, { recursive: true, force: true });
  }
});

test('hostsPermitidos no distingue mayúsculas', async () => {
  const carpeta = join(tmp.ruta, 'hosts');
  await mkdir(carpeta);
  await writeFile(join(carpeta, 'a.html'), '<canvas width=64 height=64></canvas><img src="http://LOCALHOST:9/a.png">');
  const g = createCanvasRecorder({ directorio: carpeta, navegador, logger, hostsPermitidos: ['LocalHost'] });
  const r = await g.grabar({ path: 'a.html', duracion: 0.1 }, { archivo: join(tmp.ruta, 'h.mp4') });
  assert.ok(!r.avisos.some((a) => a.includes('bloqueado')), JSON.stringify(r.avisos));
});
