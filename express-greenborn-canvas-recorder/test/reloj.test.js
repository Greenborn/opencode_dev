import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { instalarReloj } from '../src/reloj.js';
import { cerca, navegador, verificarEntorno } from './ayuda.js';

const ORIGEN = 'https://animacion.invalid';
const EPOCA = Date.UTC(2020, 0, 1);
let chrome;

before(async () => {
  await verificarEntorno();
  chrome = await chromium.launch(navegador);
});
after(() => chrome.close());

/** Abre una página con el reloj inyectado y `guion` como script de la animación. */
async function abrir(guion, opciones = { porPasos: true, epoca: EPOCA }) {
  const contexto = await chrome.newContext();
  const errores = [];
  await contexto.route('**/*', async (ruta) => {
    const { pathname } = new URL(ruta.request().url());
    if (pathname === '/dato.json') {
      // Demora real: sin `pendiente`, los pasos seguirían sin el dato.
      await new Promise((resolver) => setTimeout(resolver, 300));
      return ruta.fulfill({ json: { valor: 7 } });
    }
    if (pathname === '/colgado') return undefined;
    return ruta.fulfill({ contentType: 'text/html', body: `<!doctype html><canvas></canvas><script>${guion}</script>` });
  });
  const pagina = await contexto.newPage();
  pagina.on('pageerror', (error) => errores.push(error.message));
  await pagina.addInitScript(instalarReloj, { refresco: 60, ...opciones });
  await pagina.goto(`${ORIGEN}/index.html`);
  return { pagina, errores, cerrar: () => contexto.close() };
}

const comenzar = (pagina) => pagina.evaluate(() => window.__grabadorCanvasControl.comenzarPorPasos());
const avanzar = (pagina, instante, opciones) =>
  pagina.evaluate(([i, o]) => window.__grabadorCanvasControl.avanzarA(i, o), [instante, opciones]);

const GUION_TICKS = `
  window.registro = [];
  const anotar = (que) => registro.push(que + '@' + performance.now().toFixed(3) + '/' + (Date.now() - ${EPOCA}));
  const bloquear = () => {
    const reloj = window.__grabadorReloj;
    const fin = reloj.ahoraReal() + (window.bloqueo || 0);
    while (reloj.ahoraReal() < fin);
  };
  function cuadro(t) { bloquear(); anotar('raf'); requestAnimationFrame(cuadro); }
  requestAnimationFrame(cuadro);
  setInterval(() => anotar('intervalo'), 25);
  setTimeout(async () => { for (let i = 0; i < 100; i++) await null; anotar('cadena'); }, 40);
  requestIdleCallback((plazo) => anotar('ocio ' + plazo.didTimeout));
  document.timeline && setTimeout(() => anotar('linea ' + document.timeline.currentTime), 50);
`;

test('por pasos: con bloqueos de 200 ms la secuencia es idéntica', async () => {
  const correr = async (bloqueo) => {
    const { pagina, errores, cerrar } = await abrir(GUION_TICKS);
    await pagina.evaluate((ms) => { window.bloqueo = ms; }, bloqueo);
    const inicio = await comenzar(pagina);
    let r;
    let llamadas = 0;
    do {
      r = await avanzar(pagina, inicio + 250, { maximoRealMs: 300 });
      llamadas += 1;
    } while (r.instante < inicio + 250);
    const registro = await pagina.evaluate(() => window.registro);
    await cerrar();
    assert.deepEqual(errores, []);
    return { registro, llamadas, r };
  };
  const rapida = await correr(0);
  const lenta = await correr(200);
  assert.deepEqual(lenta.registro, rapida.registro);
  assert.ok(lenta.llamadas > 1, 'avanzarA tenía que volver antes de llegar');
  assert.equal(rapida.r.terminada, false);
  assert.equal(rapida.registro.filter((linea) => linea.startsWith('raf')).length, 16);
  assert.ok(rapida.registro.includes('linea 50@50.000/50'), rapida.registro.join());
});

test('por pasos: un fetch del instante cero se resuelve antes del tick siguiente', async () => {
  const { pagina, errores, cerrar } = await abrir(`
    window.registro = [];
    fetch('dato.json').then((r) => r.json()).then((d) => registro.push('dato ' + d.valor + '@' + performance.now()));
    requestAnimationFrame(function cuadro(t) { registro.push('raf@' + Math.round(t)); requestAnimationFrame(cuadro); });
  `);
  const inicio = await comenzar(pagina);
  await avanzar(pagina, inicio + 20);
  assert.deepEqual(await pagina.evaluate(() => window.registro), ['dato 7@0', 'raf@0', 'raf@17']);
  assert.deepEqual(errores, []);
  await cerrar();
});

test('por pasos: enganches en orden, errores aislados y cargas colgadas con tope', async () => {
  const { pagina, errores, cerrar } = await abrir(`
    window.registro = [];
    const reloj = window.__grabadorReloj;
    const anotar = (que) => registro.push(que + '@' + Math.round(reloj.ahora()));
    reloj.alAvanzar(async () => { await null; anotar('avance'); });
    reloj.alAvanzar(() => { throw new Error('enganche roto'); });
    reloj.antesDeCuadro(() => anotar('antes'));
    reloj.despuesDeCuadro(() => anotar('despues'));
    reloj.alComenzar(() => anotar('comienzo'));
    setTimeout(() => anotar('timer'), 10);
    requestAnimationFrame(function cuadro() { anotar('raf'); requestAnimationFrame(cuadro); });
    setTimeout(() => reloj.pendiente(new Promise(() => {})), 20);
  `);
  assert.equal(await comenzar(pagina), 0);
  const antes = Date.now();
  await avanzar(pagina, 40);
  const real = Date.now() - antes;
  assert.ok(real >= 4900 && real < 9000, `esperó ${real} ms`);
  const registro = await pagina.evaluate(() => window.registro);
  assert.deepEqual(registro.slice(0, 11), [
    'avance@0', 'antes@0', 'raf@0', 'despues@0', 'despues@0', 'comienzo@0',
    'avance@10', 'timer@10', 'avance@17', 'antes@17', 'raf@17',
  ]);
  assert.equal(registro.at(-1), 'despues@40');
  assert.equal(errores.filter((e) => e.includes('tardó más')).length, 1);
  assert.ok(errores.some((e) => e.includes('enganche roto')));
  await cerrar();
});

test('sin porPasos no hay enganches; epoca fija Date', async () => {
  const { pagina, cerrar } = await abrir('window.ahora = Date.now();', { epoca: EPOCA });
  assert.deepEqual(
    await pagina.evaluate(() => [window.ahora, '__grabadorReloj' in window, document.timeline.currentTime > 0]),
    [EPOCA, false, true]
  );
  await pagina.evaluate(() => window.__grabadorCanvasControl.avanzarUnTick());
  cerca(await pagina.evaluate(() => Date.now()), EPOCA, 1);
  await cerrar();
});
