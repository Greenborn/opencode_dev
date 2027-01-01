import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { instalarEstilos } from '../src/estilos.js';
import { instalarReloj } from '../src/reloj.js';
import { navegador, verificarEntorno } from './ayuda.js';

const ORIGEN = 'https://animacion.invalid';
let chrome;

before(async () => {
  await verificarEntorno();
  chrome = await chromium.launch(navegador);
});
after(() => chrome.close());

const dormir = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

async function abrir(html) {
  const contexto = await chrome.newContext({ viewport: { width: 220, height: 300 } });
  const errores = [];
  await contexto.route('**/*', (ruta) => ruta.fulfill({ contentType: 'text/html', body: `<!doctype html>${html}` }));
  const pagina = await contexto.newPage();
  pagina.on('pageerror', (error) => errores.push(error.message));
  await pagina.addInitScript(instalarReloj, { refresco: 60, porPasos: true, epoca: 0 });
  await pagina.addInitScript(instalarEstilos);
  await pagina.goto(`${ORIGEN}/index.html`);
  return { pagina, errores, cerrar: () => contexto.close() };
}

const comenzar = (pagina) => pagina.evaluate(() => window.__grabadorCanvasControl.comenzarPorPasos());
const avanzar = (pagina, instante) =>
  pagina.evaluate((i) => window.__grabadorCanvasControl.avanzarA(i), instante);

const BASE = `<style>
  body { margin: 0; background: #fff }
  div, span { display: block; width: 20px; height: 16px; background: #c00 }
  @keyframes correr { from { transform: translateX(0) } to { transform: translateX(180px) } }
</style>
<script>
  window.eventos = [];
  const anotar = (que) => eventos.push(que + '@' + Math.round(window.__grabadorReloj.ahora()));
  for (const tipo of ['animationend', 'animationiteration', 'transitionend']) {
    addEventListener(tipo, (e) => anotar(tipo + ':' + (e.target.id || e.target.host?.id)), true);
  }
</script>`;

const VARIADA = `${BASE}<style>
  #finita { animation: correr .3s linear forwards }
  #infinita { animation: correr .4s linear infinite }
  #pseudo { background: none }
  #pseudo::after { content: ''; display: block; width: 20px; height: 16px; background: #06c; animation: correr .7s linear forwards }
  #transicion { transition: margin-left .3s linear }
  #transicion.x { margin-left: 150px }
</style>
<div id="finita"></div><div id="infinita"></div><div id="pseudo"></div><div id="transicion"></div>
<div id="waapi"></div><div id="cerrado"></div>
<svg width="200" height="20"><rect width="20" height="16" fill="#090">
  <animate id="smil" attributeName="x" from="0" to="180" dur="0.8s" fill="freeze"/>
</rect></svg>
<script>
  const raiz = document.getElementById('cerrado').attachShadow({ mode: 'closed' });
  raiz.innerHTML = '<style>@keyframes m { to { transform: translateX(160px) } } span { display:block; width:20px; height:16px; background:#909; animation: m .5s linear forwards }</style><span></span>';
  raiz.querySelector('span').addEventListener('animationend', () => anotar('sombra'));
  setTimeout(() => document.getElementById('transicion').classList.add('x'), 200);
  setTimeout(() => {
    const a = document.getElementById('waapi').animate([{ marginLeft: '0px' }, { marginLeft: '170px' }], { duration: 250, fill: 'forwards' });
    a.onfinish = () => anotar('finish');
    a.finished.then(() => anotar('finished'));
  }, 100);
  document.getElementById('smil').addEventListener('endEvent', () => anotar('smil'));
</script>`;

const INSTANTES = [0, 50, 150, 250, 350, 450, 600, 900];

test('dos corridas con demoras distintas dan capturas idénticas y eventos en su tick', async () => {
  const correr = async (demora) => {
    const { pagina, errores, cerrar } = await abrir(VARIADA);
    await dormir(demora * 3);
    const inicio = await comenzar(pagina);
    const capturas = [];
    for (const instante of INSTANTES) {
      await dormir(demora);
      if (instante) await avanzar(pagina, inicio + instante);
      capturas.push(await pagina.screenshot());
    }
    const eventos = await pagina.evaluate(() => window.eventos);
    await cerrar();
    assert.deepEqual(errores, []);
    return { capturas, eventos };
  };
  const rapida = await correr(0);
  const lenta = await correr(250);
  const distintas = INSTANTES.filter((_, i) => !rapida.capturas[i].equals(lenta.capturas[i]));
  assert.deepEqual(distintas, [], 'capturas distintas entre corridas');
  for (let i = 1; i < INSTANTES.length; i += 1) {
    assert.ok(!rapida.capturas[i].equals(rapida.capturas[i - 1]), `nada se movió antes de ${INSTANTES[i]}`);
  }
  assert.deepEqual(lenta.eventos, rapida.eventos);
  for (const esperado of [
    'animationend:finita@300', 'finish@350', 'finished@350', 'animationiteration:infinita@400',
    'transitionend:transicion@500', 'sombra@500', 'animationend:pseudo@700', 'smil@800',
  ]) {
    assert.ok(rapida.eventos.includes(esperado), `falta ${esperado} en ${rapida.eventos.join(' ')}`);
  }
  assert.equal(rapida.eventos.filter((e) => e.startsWith('animationend:finita')).length, 1);
  assert.equal(rapida.eventos.filter((e) => e.startsWith('finish@')).length, 1);
});

test('respeta las pausas, reanudaciones y saltos que pide la página', async () => {
  const { pagina, errores, cerrar } = await abrir(`${BASE}<style>
    #css { animation: correr 1s linear forwards; animation-play-state: paused }
  </style>
  <div id="css"></div><div id="api"></div><div id="salto"></div><div id="vuelta"></div>
  <svg width="200" height="20"><rect width="20" height="16"><animate attributeName="x" from="0" to="180" dur="1s"/></rect></svg>
  <script>
    const animar = (id) => document.getElementById(id).animate(
      [{ transform: 'translateX(0px)' }, { transform: 'translateX(100px)' }], { duration: 1000, fill: 'both' });
    const api = animar('api');
    api.pause();
    const salto = animar('salto');
    salto.pause();
    salto.currentTime = 400;
    const vuelta = animar('vuelta');
    const svg = document.querySelector('svg');
    svg.pauseAnimations();
    setTimeout(() => { api.play(); document.getElementById('css').style.animationPlayState = 'running'; svg.unpauseAnimations(); }, 300);
    setTimeout(() => vuelta.reverse(), 400);
    window.leer = () => ({
      css: document.getElementById('css').getBoundingClientRect().x,
      api: api.currentTime,
      salto: salto.currentTime,
      vuelta: vuelta.currentTime,
      svg: svg.getCurrentTime(),
    });
  </script>`);
  const inicio = await comenzar(pagina);
  const leer = async (instante) => {
    await avanzar(pagina, inicio + instante);
    return pagina.evaluate(() => window.leer());
  };
  const quieto = await leer(250);
  assert.equal(quieto.css, 0);
  assert.equal(quieto.api, 0);
  assert.equal(quieto.salto, 400);
  assert.equal(quieto.svg, 0);
  const despues = await leer(600);
  const cerca = (valor, esperado, margen) =>
    assert.ok(Math.abs(valor - esperado) <= margen, `${valor} no está a ±${margen} de ${esperado}`);
  cerca(despues.css, 54, 4);
  cerca(despues.api, 300, 17);
  cerca(despues.svg, 0.3, 0.017);
  assert.equal(despues.salto, 400);
  cerca(despues.vuelta, 200, 17);
  const final = await leer(1500);
  assert.equal(final.css, 180);
  assert.equal(final.vuelta, 0);
  assert.deepEqual(errores, []);
  await cerrar();
});

test('una animación corta anterior al instante cero arranca en cero', async () => {
  const { pagina, errores, cerrar } = await abrir(`${BASE}<style>#corta { animation: correr .05s linear forwards }</style><div id="corta"></div>`);
  await dormir(200);
  const inicio = await comenzar(pagina);
  const x = () => pagina.evaluate(() => document.getElementById('corta').getBoundingClientRect().x);
  assert.equal(await x(), 0);
  await avanzar(pagina, inicio + 100);
  assert.equal(await x(), 180);
  assert.deepEqual(await pagina.evaluate(() => window.eventos), ['animationend:corta@50']);
  assert.deepEqual(errores, []);
  await cerrar();
});

test('una animación SMIL más corta que la carga no termina antes del instante cero', async () => {
  const { pagina, errores, cerrar } = await abrir(`${BASE}
  <svg width="200" height="20"><rect width="20" height="16">
    <animate id="corta" attributeName="x" from="0" to="180" dur="0.1s" fill="freeze"/>
  </rect></svg>
  <script>document.getElementById('corta').addEventListener('endEvent', () => anotar('smil'));</script>`);
  await dormir(500);
  const inicio = await comenzar(pagina);
  assert.deepEqual(await pagina.evaluate(() => window.eventos), []);
  await avanzar(pagina, inicio + 150);
  assert.deepEqual(await pagina.evaluate(() => window.eventos), ['smil@100']);
  assert.deepEqual(errores, []);
  await cerrar();
});
