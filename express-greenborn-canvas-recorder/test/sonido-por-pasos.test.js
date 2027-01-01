import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { instalarReloj } from '../src/reloj.js';
import { instalarSonidoPorPasos, recibirSonido } from '../src/sonidoPorPasos.js';
import { cerca, navegador, usarTemporal } from './ayuda.js';

const ORIGEN = 'https://animacion.invalid';
const temporal = usarTemporal();
let chrome;
let numero = 0;

before(async () => {
  chrome = await chromium.launch(navegador);
});
after(() => chrome.close());

/** WAV mono de 16 bits con un nivel constante. */
function wav(segundos, nivel = 0.5, frecuencia = 48000) {
  const muestras = Math.round(segundos * frecuencia);
  const datos = Buffer.alloc(44 + muestras * 2);
  datos.write('RIFF', 0);
  datos.writeUInt32LE(36 + muestras * 2, 4);
  datos.write('WAVEfmt ', 8);
  datos.writeUInt32LE(16, 16);
  datos.writeUInt16LE(1, 20);
  datos.writeUInt16LE(1, 22);
  datos.writeUInt32LE(frecuencia, 24);
  datos.writeUInt32LE(frecuencia * 2, 28);
  datos.writeUInt16LE(2, 32);
  datos.writeUInt16LE(16, 34);
  datos.write('data', 36);
  datos.writeUInt32LE(muestras * 2, 40);
  for (let i = 0; i < muestras; i += 1) datos.writeInt16LE(Math.round(nivel * 32767), 44 + i * 2);
  return datos;
}

/** `pip(contexto)` suena 20 ms a nivel constante desde el instante en que se pide. */
const PIP = `
  window.registro = [];
  const reloj = window.__grabadorReloj;
  const anotar = (que) => registro.push([que, reloj.ahora()]);
  function pip(ctx, destino = ctx.destination) {
    const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.02), ctx.sampleRate);
    buffer.getChannelData(0).fill(0.5);
    const fuente = ctx.createBufferSource();
    fuente.buffer = buffer;
    fuente.connect(destino);
    fuente.start();
    return fuente;
  }
`;

/** Carga `guion`, avanza `duracionMs` y devuelve el registro y el PCM extraído. */
async function grabar(guion, { duracionMs, dibujar = false, html = '', espera = 0, bloqueo = 0 }) {
  const contexto = await chrome.newContext();
  const errores = [];
  await contexto.route('**/*', (ruta) => {
    const { pathname } = new URL(ruta.request().url());
    const audio = /^\/tono-(\d+)\.wav$/.exec(pathname);
    if (audio) return ruta.fulfill({ contentType: 'audio/wav', body: wav(audio[1] / 1000) });
    if (pathname === '/roto.wav') return ruta.fulfill({ contentType: 'audio/wav', body: 'no es audio' });
    return ruta.fulfill({ contentType: 'text/html', body: `<!doctype html><canvas></canvas>${html}<script>${PIP}${guion}</script>` });
  });
  const pagina = await contexto.newPage();
  pagina.on('pageerror', (error) => errores.push(error.message));
  await pagina.addInitScript(instalarReloj, { refresco: 60, porPasos: true, audio: false });
  await pagina.addInitScript(instalarSonidoPorPasos, { duracionMs, dibujar });
  numero += 1;
  const archivo = join(temporal.ruta, `${numero}.pcm`);
  const destino = await recibirSonido(pagina, archivo, duracionMs);
  await pagina.goto(`${ORIGEN}/index.html`);
  // Como al esperar el canvas: el reloj corre antes del instante cero.
  for (let i = 0; i < espera; i += 1) {
    await pagina.evaluate(() => window.__grabadorCanvasControl.avanzarUnTick());
  }
  const inicio = await pagina.evaluate(() => window.__grabadorCanvasControl.comenzarPorPasos());
  if (bloqueo) {
    await pagina.evaluate((ms) => window.__grabadorReloj.antesDeCuadro(() => {
      const fin = window.__grabadorReloj.ahoraReal() + ms;
      while (window.__grabadorReloj.ahoraReal() < fin);
    }), bloqueo);
  }
  let r;
  do {
    r = await pagina.evaluate((i) => window.__grabadorCanvasControl.avanzarA(i, { maximoRealMs: 500 }), inicio + duracionMs);
  } while (r.instante < inicio + duracionMs);
  const salida = await pagina.evaluate(() => window.__grabadorSonido.extraer());
  await destino.close();
  const registro = await pagina.evaluate(() => window.registro);
  await contexto.close();

  const pcm = await readFile(archivo);
  assert.equal(pcm.length, salida.muestras * 4);
  const izquierdo = Float32Array.from({ length: salida.muestras }, (_, i) => pcm.readInt16LE(i * 4) / 32767);
  // Tramos con sonido, en ms desde el instante cero.
  const tramos = [];
  let desde = null;
  for (let i = 0; i <= izquierdo.length; i += 1) {
    const suena = i < izquierdo.length && Math.abs(izquierdo[i]) > 0.02;
    if (suena && desde === null) desde = i;
    if (!suena && desde !== null) {
      tramos.push({ desde: desde / 48, hasta: i / 48, nivel: izquierdo[Math.floor((desde + i) / 2)] });
      desde = null;
    }
  }
  return { ...salida, registro, tramos, errores, inicio, pcm };
}

const pedidos = (r, nombre) => r.registro.filter(([que]) => que === nombre).map(([, t]) => t - r.inicio);

function alineados(tramos, esperados) {
  assert.equal(tramos.length, esperados.length, JSON.stringify(tramos));
  tramos.forEach((tramo, i) => cerca(tramo.desde, esperados[i], 3));
}

const GUION_ORIGENES = `
  const ctx = new AudioContext();
  const suelto = new Audio('tono-100.wav');
  suelto.addEventListener('ended', () => anotar('fin audio'));
  let cuadros = 0;
  requestAnimationFrame(function cuadro() {
    cuadros += 1;
    if (cuadros === 13) { anotar('pedido'); pip(ctx).onended = () => anotar('fin pip'); }
    requestAnimationFrame(cuadro);
  });
  setTimeout(() => { anotar('pedido'); pip(ctx); }, 405);
  setTimeout(() => { const nuevo = new AudioContext({ sampleRate: 44100 }); anotar('pedido'); pip(nuevo); }, 707);
  setTimeout(() => { anotar('pedido'); suelto.play().then(() => anotar('jugando')); }, 1001);
`;

for (const bloqueo of [0, 100]) {
  test(`cada origen suena en su instante (bloqueo de ${bloqueo} ms por tick)`, async () => {
    const r = await grabar(GUION_ORIGENES, { duracionMs: 1500, bloqueo });
    assert.deepEqual(r.errores, []);
    assert.deepEqual(r.avisos, []);
    assert.equal(r.muestras, 72000);
    assert.equal(r.hubo, true);
    alineados(r.tramos, pedidos(r, 'pedido'));
    cerca(r.tramos[3].hasta - r.tramos[3].desde, 100, 3);
    // `ended` llega en el primer tick en el que el sonido ya terminó.
    const [pip] = pedidos(r, 'pedido');
    cerca(pedidos(r, 'fin pip')[0], pip + 20 + 1000 / 120, 1000 / 120 + 3);
    cerca(pedidos(r, 'fin audio')[0], 1101 + 1000 / 120, 1000 / 120 + 0.5);
    assert.equal(pedidos(r, 'jugando').length, 1);
  });
}

test('el instante cero puede no ser 0', async () => {
  const r = await grabar(`
    const ctx = new AudioContext();
    setTimeout(() => { anotar('pedido'); pip(ctx); }, 500);
  `, { duracionMs: 600, espera: 12 });
  assert.ok(r.inicio > 150);
  alineados(r.tramos, pedidos(r, 'pedido'));
  assert.equal(r.muestras, 28800);
});

test('suspend, resume y close se comportan como en un AudioContext', async () => {
  const r = await grabar(`
    const ctx = new AudioContext();
    ctx.onstatechange = () => anotar(ctx.state);
    setTimeout(async () => {
      await ctx.suspend();
      window.detenido = ctx.currentTime;
      anotar('pedido mudo'); pip(ctx);
    }, 200);
    setTimeout(async () => {
      if (ctx.currentTime !== window.detenido) anotar('avanzó suspendido');
      anotar('pedido'); await ctx.resume();
    }, 500);
    setTimeout(() => { anotar('pedido'); pip(ctx); }, 700);
    setTimeout(async () => { await ctx.close(); pip(ctx); }, 800);
  `, { duracionMs: 1000 });
  assert.deepEqual(r.errores, []);
  // El pip pedido con el contexto suspendido suena al reanudarlo.
  alineados(r.tramos, pedidos(r, 'pedido'));
  assert.deepEqual(r.registro.map(([que]) => que).filter((que) => !que.startsWith('pedido')),
    ['running', 'suspended', 'running', 'closed']);
});

test('<audio>: autoplay, pausa, volumen, loop, posición y createMediaElementSource', async () => {
  const r = await grabar(`
    const marcado = document.getElementById('marcado');
    marcado.addEventListener('ended', () => anotar('fin marcado'));
    const b = new Audio('tono-100.wav');
    b.volume = 0.5;
    setTimeout(() => { anotar('b'); b.play(); }, 300);
    setTimeout(() => { b.pause(); anotar('pos ' + Math.round(b.currentTime * 1000) + ' ' + b.paused); }, 340);
    setTimeout(() => { anotar('b'); b.play(); }, 500);
    setTimeout(() => anotar('fin ' + b.ended + ' ' + b.duration), 650);
    const c = new Audio('tono-100.wav');
    c.loop = true;
    setTimeout(() => { anotar('c'); c.play(); }, 800);
    setTimeout(() => c.pause(), 1050);
    const ctx = new AudioContext();
    const d = new Audio('tono-100.wav');
    const mitad = ctx.createGain();
    mitad.gain.value = 0.5;
    ctx.createMediaElementSource(d).connect(mitad).connect(ctx.destination);
    setTimeout(() => { anotar('d'); d.currentTime = 0.06; d.play(); }, 1200);
  `, { duracionMs: 1400, html: '<audio id="marcado" src="tono-50.wav" autoplay></audio>' });
  assert.deepEqual(r.errores, []);
  assert.deepEqual(r.avisos, []);
  alineados(r.tramos, [0, ...pedidos(r, 'b'), ...pedidos(r, 'c'), ...pedidos(r, 'd')]);
  const largos = r.tramos.map((t) => t.hasta - t.desde);
  [50, 40, 60, 250, 40].forEach((largo, i) => cerca(largos[i], largo, 3));
  cerca(r.tramos[0].nivel, 0.5, 0.01);
  cerca(r.tramos[1].nivel, 0.25, 0.01);
  cerca(r.tramos[4].nivel, 0.25, 0.01);
  assert.ok(r.registro.some(([que]) => que === 'pos 40 true'), JSON.stringify(r.registro));
  assert.ok(r.registro.some(([que]) => que === 'fin true 0.1'), JSON.stringify(r.registro));
  cerca(pedidos(r, 'fin marcado')[0], 50, 17);
});

test('un visualizador recibe los mismos datos en dos corridas', async () => {
  const guion = `
    const ctx = new AudioContext();
    const tono = ctx.createOscillator();
    tono.frequency.value = 440;
    const analizador = ctx.createAnalyser();
    tono.connect(analizador).connect(ctx.destination);
    tono.start();
    const datos = new Uint8Array(analizador.frequencyBinCount);
    requestAnimationFrame(function cuadro() {
      analizador.getByteFrequencyData(datos);
      anotar(datos.slice(0, 40).join(','));
      requestAnimationFrame(cuadro);
    });
  `;
  const rapida = await grabar(guion, { duracionMs: 300 });
  const lenta = await grabar(guion, { duracionMs: 300, bloqueo: 40 });
  assert.deepEqual(lenta.registro, rapida.registro);
  assert.deepEqual(lenta.pcm, rapida.pcm);
  assert.ok(rapida.registro.at(-1)[0].split(',').some((v) => Number(v) > 100));
});

test('límite de contextos, fuentes no admitidas y audio roto avisan; el silencio no cuenta', async () => {
  const r = await grabar(`
    const todos = Array.from({ length: 17 }, () => new AudioContext());
    setTimeout(() => anotar('tiempo ' + todos[16].currentTime.toFixed(1)), 200);
    todos[0].createMediaStreamDestination();
    new Audio('roto.wav').play().catch((error) => anotar(error.name));
  `, { duracionMs: 300, html: '<video></video>' });
  assert.deepEqual(r.errores, []);
  assert.equal(r.hubo, false);
  assert.equal(r.muestras, 14400);
  for (const parte of ['hasta 16', 'createMediaStreamDestination', 'roto.wav', '<video>']) {
    assert.ok(r.avisos.some((a) => a.includes(parte)), `falta "${parte}": ${r.avisos.join(' | ')}`);
  }
  assert.ok(r.registro.some(([que]) => que === 'tiempo 0.2'), JSON.stringify(r.registro));
  assert.ok(r.registro.some(([que]) => que === 'NotSupportedError'), JSON.stringify(r.registro));
});

test('dibujar: false anula los dibujos WebGL y dibujar: true no', async () => {
  const guion = `
    const gl = document.querySelector('canvas').getContext('webgl');
    gl.clearColor(1, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const pixel = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    anotar('rojo ' + pixel[0]);
  `;
  assert.equal((await grabar(guion, { duracionMs: 100 })).registro[0][0], 'rojo 0');
  assert.equal((await grabar(guion, { duracionMs: 100, dibujar: true })).registro[0][0], 'rojo 255');
});
