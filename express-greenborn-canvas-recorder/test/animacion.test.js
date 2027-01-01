// Tiempo total, fuentes, fondo y errores de la animación.
import assert from 'node:assert/strict';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { createCanvasRecorder } from '../src/index.js';
import { escribirEjecutable, fila, lienzo, logger, navegador, usarTemporal } from './ayuda.js';
import { crearFuente } from './fuente.js';

const tmp = usarTemporal();

async function preparar(nombre, html, config = {}) {
  const carpeta = join(tmp.ruta, nombre);
  const salida = join(carpeta, 'salida');
  await mkdir(salida, { recursive: true });
  await writeFile(join(carpeta, 'a.html'), html);
  const grabador = createCanvasRecorder({ directorio: carpeta, navegador, logger, ...config });
  return {
    carpeta, salida, archivo: join(salida, 'v.mp4'),
    grabar: (opciones = {}) => grabador.grabar({ path: 'a.html', duracion: 0.5, ...opciones }, { archivo: join(salida, 'v.mp4') }),
  };
}

test('tiempo total: corta la captura de cuadros, ffmpeg colgado y el modo captura', async () => {
  const colgado = await escribirEjecutable(join(tmp.ruta, 'ffmpeg-colgado'), '#!/bin/sh\nexec sleep 60\n');
  const casos = [
    ['largo', {}, { duracion: 60, selector: '#c' }],
    ['colgado', { ffmpegPath: colgado }, { duracion: 0.2 }],
    ['captura', {}, { duracion: 20, modo: 'captura' }],
    ['conversion', { ffmpegPath: colgado }, { duracion: 0.5, modo: 'captura' }],
  ];
  for (const [nombre, config, opciones] of casos) {
    // El canvas grande asegura que los 60 s no se terminen de grabar dentro del plazo.
    const t = await preparar(nombre, lienzo('<canvas id="c" width="1920" height="1080"></canvas>'), { ...config, limites: { tiempoTotalMs: 4000 } });
    const inicio = Date.now();
    await assert.rejects(t.grabar(opciones), { codigo: 'TIEMPO_AGOTADO' }, nombre);
    assert.ok(Date.now() - inicio < 12_000, nombre);
    assert.deepEqual(await readdir(t.salida), [], nombre);
  }
});

test('las fuentes @font-face se usan desde el primer cuadro', async () => {
  const t = await preparar('fuente', `<!doctype html><body style="margin:0;background:#fff">
    <style>@font-face{font-family:Bloque;src:url(bloque.ttf)}</style><canvas width="64" height="64"></canvas>
    <script>const g = document.querySelector('canvas').getContext('2d')
    ;(function f() { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#000'; g.font = '40px Bloque, serif'
      g.fillText('A', 4, 44); requestAnimationFrame(f) })()</script>`);
  await writeFile(join(t.carpeta, 'bloque.ttf'), crearFuente());
  await t.grabar();
  assert.deepEqual(fila(t.archivo, 0, 64, 30), fila(t.archivo, 10, 64, 30));
  assert.ok(fila(t.archivo, 0, 64, 30)[20][0] < 60, 'no se dibujó con la fuente (un bloque negro)');
});

test('un fondo semitransparente no deja estela', async () => {
  const t = await preparar('fondo', `<!doctype html><body><canvas width="100" height="60"></canvas><script>
    const g = document.querySelector('canvas').getContext('2d'); let n = 0
    ;(function f() { g.clearRect(0, 0, 100, 60); g.fillStyle = '#000'; g.fillRect(n++ * 2, 0, 10, 60); requestAnimationFrame(f) })()</script>`);
  await t.grabar({ fondo: 'rgba(255,255,255,0.1)' });
  assert.ok(fila(t.archivo, 14, 100)[4].every((c) => c > 230), 'quedó rastro');
});

test('selector, fondo y canvas inválidos dan OPCION_INVALIDA sin traza', async () => {
  const t = await preparar('invalidas', lienzo('<p></p>'));
  for (const opciones of [{ selector: '##' }, { selector: 'p' }, { fondo: 'no-es-color' }, { selector: '##', modo: 'captura' }]) {
    await assert.rejects(t.grabar(opciones),
      (e) => e.codigo === 'OPCION_INVALIDA' && e.http === 400 && !/evaluate|\n/.test(e.message), JSON.stringify(opciones));
  }
});

test('navegar a otra página da ANIMACION_NAVEGO; hash y pushState no', async () => {
  const navega = await preparar('navega', lienzo(`<script>setTimeout(() => { location.href = 'otra.html' }, 200)</script>`));
  await writeFile(join(navega.carpeta, 'otra.html'), lienzo(''));
  await assert.rejects(navega.grabar({ duracion: 2 }), { codigo: 'ANIMACION_NAVEGO' });
  await assert.rejects(navega.grabar({ duracion: 5, modo: 'captura' }), { codigo: 'ANIMACION_NAVEGO' });
  const hash = await preparar('hash', lienzo(`<script>setTimeout(() => { location.hash = 'x'; history.pushState({}, '', 'b.html') }, 100)</script>`));
  await hash.grabar();
});
