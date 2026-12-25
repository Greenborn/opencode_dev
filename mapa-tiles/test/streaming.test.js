import test from 'node:test';
import assert from 'node:assert/strict';
import { crearCamara } from '../src/nucleo/camara.js';
import { crearMapa } from '../src/nucleo/mapa.js';
import { isometrica, ortogonal } from '../src/proyecciones/index.js';
import { crearGestorChunks } from '../src/streaming/index.js';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

// Tiles de 16 px: un chunk mide 512 px. La vista de 400 x 400 centrada en (256, 256) ve solo el chunk (0, 0).
const tic = () => new Promise(resolver => setImmediate(resolver));
const chunk = valor => new Uint16Array(1024).fill(valor);

function preparar({ capas = 1, x = 256, y = 256, ancho = 400, alto = 400, limites = null, proyeccion, ...opciones } = {}) {
  const mapa = crearMapa({ proyeccion: proyeccion ?? ortogonal({ anchoTile: 16, altoTile: 16 }), limites });
  for (let c = 0; c < capas; c++) mapa.agregarCapa({ nombre: `c${c}` });
  const camara = crearCamara({ x, y });
  camara.fijarMedidas(ancho, alto, 1);
  const pedidos = [];
  const reloj = { ms: 0 };
  const gestor = crearGestorChunks({
    mapa, camara, capas: mapa.capas.map(c => c.indice), reloj: () => reloj.ms,
    cargar: (cx, cy, senal) => new Promise((resolver, rechazar) => {
      pedidos.push({ cx, cy, senal, rechazar, hecho: false, resolver(datos = mapa.capas.map(() => chunk(1))) { this.hecho = true; resolver(datos); } });
    }),
    ...opciones,
  });
  const pendientes = () => pedidos.filter(p => !p.hecho && !p.senal.aborted);
  /** Resuelve y avanza cuadros hasta que no quede nada por cargar. */
  async function completar() {
    for (let vuelta = 0; vuelta < 1000; vuelta++) {
      gestor.actualizar();
      const { cargando, pendientes: p } = gestor.estado;
      if (cargando === 0 && p === 0) return;
      for (const pedido of pendientes()) pedido.resolver();
      await tic();
    }
    assert.fail('no terminó de cargar');
  }
  return { mapa, camara, gestor, pedidos, pendientes, reloj, completar };
}

const coords = pedidos => pedidos.map(p => `${p.cx},${p.cy}`);

test('valida las opciones', () => {
  const { mapa, camara } = preparar();
  const base = { mapa, camara, capas: [0], cargar: async () => [null] };
  for (const mal of [{ capas: [] }, { capas: [1] }, { capas: [0, 0] }, { cargar: undefined }, { margen: -1 },
    { concurrencia: 0 }, { maximoChunks: 0 }, { margen: 2, maximoChunks: 24 }]) {
    assert.throws(() => crearGestorChunks({ ...base, ...mal }), { codigo: 'OPCION_INVALIDA' }, JSON.stringify(mal));
  }
});

test('margen y maximoChunks incompatibles con la vista lanzan un error claro', async () => {
  const { gestor, pedidos } = preparar({ ancho: 3000, alto: 3000, maximoChunks: 20 });
  assert.throws(() => gestor.actualizar(), /maximoChunks/);
  assert.throws(() => gestor.actualizar(), /maximoChunks/);
  await assert.rejects(gestor.precargar(), /maximoChunks/);
  assert.equal(pedidos.length, 0);
});

test('pide la vista más el margen, del centro hacia afuera y con concurrencia acotada', async () => {
  const { gestor, pedidos, completar } = preparar({ margen: 1, concurrencia: 3 });
  gestor.actualizar();
  assert.equal(pedidos.length, 3);
  assert.equal(coords(pedidos)[0], '0,0');
  assert.deepEqual(gestor.estado, { cargando: 3, pendientes: 6, cargados: 0, fallidos: 0 });
  gestor.actualizar();
  assert.equal(pedidos.length, 3);
  await completar();
  assert.equal(pedidos.length, 9);
  assert.equal(new Set(coords(pedidos)).size, 9);
  // Primero el centro, después los 4 lados y al final las 4 esquinas.
  assert.deepEqual(pedidos.map(p => Math.abs(p.cx) + Math.abs(p.cy)), [0, 1, 1, 1, 1, 2, 2, 2, 2]);
  assert.deepEqual(gestor.estado, { cargando: 0, pendientes: 0, cargados: 9, fallidos: 0 });
});

test('sesga el orden hacia el sentido del movimiento', async () => {
  const { gestor, camara, pedidos, completar } = preparar({ concurrencia: 1 });
  await completar();
  const antes = pedidos.length;
  camara.irA(256 + 512, 256);
  gestor.actualizar();
  assert.equal(pedidos[antes].cx, 2);
  assert.equal(pedidos[antes].cy, 0);
});

test('entrega como máximo 2 chunks por cuadro por capa', async () => {
  const { mapa, gestor, pendientes } = preparar({ capas: 2, concurrencia: 9 });
  gestor.actualizar();
  for (const p of pendientes()) p.resolver();
  await tic();
  assert.equal(mapa.almacen.cantidad, 0);
  for (const total of [4, 8, 12, 16, 18]) {
    gestor.actualizar();
    assert.equal(mapa.almacen.cantidad, total);
  }
});

test('null deja la capa vacía y respeta los límites del mapa', async () => {
  const { mapa, gestor, pedidos, pendientes } = preparar({ capas: 2, limites: { x: 0, y: 0, ancho: 40, alto: 32 } });
  gestor.actualizar();
  assert.deepEqual(coords(pedidos).sort(), ['0,0', '1,0']);
  for (const p of pendientes()) p.resolver([chunk(3), null]);
  await tic();
  gestor.actualizar();
  assert.equal(mapa.obtenerCelda(0, 0, 0), 3);
  assert.equal(mapa.indiceChunk(1, 0, 0), -1);
});

test('cancela lo que quedó a más de margen + 2 y descarta lo que llega tarde', async t => {
  const registro = t.mock.method(console, 'log', () => {});
  const { mapa, camara, gestor, pedidos } = preparar({ concurrencia: 9 });
  gestor.actualizar();
  const viejos = pedidos.slice();
  // 3 chunks a la derecha: la columna 1 queda a 2 (se conserva); las columnas -1 y 0 a 4 y 3 con margen 1.
  camara.irA(256 + 3 * 512, 256);
  gestor.actualizar();
  assert.deepEqual(viejos.map(p => p.senal.aborted), viejos.map(p => p.cx < 0));
  camara.irA(256 + 20 * 512, 256);
  gestor.actualizar();
  assert.ok(viejos.every(p => p.senal.aborted));
  assert.equal(gestor.estado.cargando, 9);
  viejos[0].resolver();
  viejos[1].rechazar(new Error('abortada'));
  await tic();
  gestor.actualizar();
  assert.equal(mapa.almacen.cantidad, 0);
  assert.equal(gestor.estado.fallidos, 0);
  assert.equal(registro.mock.callCount(), 1);
});

test('reintenta a los 1, 4 y 16 segundos y después abandona', async () => {
  const errores = [];
  const { gestor, pedidos, reloj } = preparar({ margen: 0, alErrar: (error, cx, cy) => errores.push([error.message, cx, cy]) });
  gestor.actualizar();
  for (const [intento, espera] of [1000, 4000, 16000].entries()) {
    pedidos[intento].rechazar(new Error('sin red'));
    await tic();
    assert.equal(gestor.estado.fallidos, 1);
    reloj.ms += espera - 1;
    gestor.actualizar();
    assert.equal(pedidos.length, intento + 1);
    reloj.ms += 1;
    gestor.actualizar();
    assert.equal(pedidos.length, intento + 2);
  }
  pedidos[3].rechazar(new Error('sin red'));
  await tic();
  reloj.ms += 1e9;
  gestor.actualizar();
  assert.equal(pedidos.length, 4);
  assert.deepEqual(errores, Array(4).fill(['sin red', 0, 0]));
  await assert.rejects(gestor.precargar(), /sin red/);
});

test('sin alErrar usa console.error; un resultado mal formado y una excepción síncrona son errores', async t => {
  const registro = t.mock.method(console, 'error', () => {});
  const uno = preparar({ margen: 0 });
  uno.gestor.actualizar();
  uno.pedidos[0].resolver([new Uint16Array(3)]);
  await tic();
  assert.equal(uno.gestor.estado.fallidos, 1);
  assert.equal(registro.mock.calls[0].arguments[1].codigo, 'CHUNK_INVALIDO');
  const dos = preparar({ margen: 0, cargar: () => { throw new Error('rota'); } });
  dos.gestor.actualizar();
  await tic();
  assert.equal(dos.gestor.estado.fallidos, 1);
  assert.equal(registro.mock.callCount(), 2);
});

test('precargar termina cuando lo visible está cargado, sin llamar actualizar', async () => {
  const { mapa, gestor, pendientes } = preparar({ ancho: 1000, alto: 1000, concurrencia: 2 });
  let listo = false;
  const promesa = gestor.precargar().then(() => { listo = true; });
  while (!listo) {
    assert.ok(pendientes().length > 0, 'quedó trabado');
    pendientes()[0].resolver();
    await tic();
  }
  await promesa;
  // Vista de -244 a 756: chunks -1, 0 y 1 en cada eje.
  for (let cy = -1; cy <= 1; cy++) for (let cx = -1; cx <= 1; cx++) assert.notEqual(mapa.indiceChunk(0, cx, cy), -1);
});

test('precargar sigue tras un reintento y destruir la rechaza y cancela', async () => {
  const { gestor, pedidos, reloj } = preparar({ margen: 0, alErrar: () => {} });
  const promesa = gestor.precargar();
  pedidos[0].rechazar(new Error('sin red'));
  await tic();
  reloj.ms = 1000;
  gestor.actualizar();
  pedidos[1].resolver();
  await promesa;

  const otro = preparar();
  const rechazada = assert.rejects(otro.gestor.precargar(), /destruido/);
  otro.gestor.destruir();
  await rechazada;
  assert.ok(otro.pedidos.every(p => p.senal.aborted));
  otro.gestor.actualizar();
  assert.deepEqual(otro.gestor.estado, { cargando: 0, pendientes: 0, cargados: 0, fallidos: 0 });
});

test('entrega a alDescartar solo los chunks editados, antes de sacarlos', async () => {
  const descartados = [];
  const { mapa, camara, completar } = preparar({
    capas: 2, margen: 0, maximoChunks: 2, alDescartar: (cx, cy, datos) => descartados.push({ cx, cy, datos }),
  });
  await completar();
  mapa.fijarCelda(1, 0, 0, 7);
  for (let i = 1; i <= 4; i++) {
    camara.irA(256 + i * 512, 256);
    await completar();
  }
  assert.equal(mapa.indiceChunk(0, 0, 0), -1);
  assert.equal(descartados.length, 1);
  const [{ cx, cy, datos }] = descartados;
  assert.deepEqual([cx, cy, datos[0][0], datos[1][0], datos[1][1]], [0, 0, 1, 7, 1]);
});

test('si alDescartar lanza, el chunk editado no se pierde', async () => {
  const { mapa, camara, completar } = preparar({ margen: 0, maximoChunks: 1, alDescartar: () => { throw new Error('disco lleno'); } });
  await completar();
  mapa.fijarCelda(0, 0, 0, 7);
  camara.irA(256 + 512, 256);
  await assert.rejects(completar(), /disco lleno/);
  assert.equal(mapa.obtenerCelda(0, 0, 0), 7);
});

test('la memoria queda acotada en un recorrido de 10.000 tiles', async t => {
  t.mock.method(console, 'log', () => {});
  const { mapa, camara, gestor, pendientes, completar } = preparar({ maximoChunks: 24, concurrencia: 4 });
  let maximo = 0;
  for (let tx = 0; tx <= 10000; tx += 8) {
    camara.irA(256 + tx * 16, 256);
    gestor.actualizar();
    for (const p of pendientes()) p.resolver();
    await tic();
    maximo = Math.max(maximo, mapa.almacen.cantidad);
    assert.ok(gestor.estado.cargando <= 4);
  }
  await completar();
  assert.ok(maximo <= 24, `quedaron ${maximo} chunks`);
  assert.ok(gestor.estado.cargados <= 24);
  assert.notEqual(mapa.indiceChunk(0, (10000 >> 5), 0), -1);
});

test('en isométrica pide los chunks que cortan la vista y no toda su caja', async () => {
  const { mapa, gestor, pedidos, completar } = preparar({
    proyeccion: isometrica({ anchoTile: 32, altoTile: 16 }), x: 0, y: 256, margen: 0, ancho: 1600, alto: 300,
  });
  await completar();
  const salida = new Float64Array(4);
  assert.ok(pedidos.length > 0);
  for (let cy = -4; cy <= 4; cy++) {
    for (let cx = -4; cx <= 4; cx++) {
      mapa.proyeccion.cajaDeChunk(cx, cy, salida);
      const corta = salida[0] < 800 && salida[2] > -800 && salida[1] < 406 && salida[3] > 106;
      assert.equal(coords(pedidos).includes(`${cx},${cy}`), corta, `chunk ${cx},${cy}`);
    }
  }
  assert.equal(gestor.estado.cargados, pedidos.length);
});

test('sin cambios de chunk, actualizar no asigna memoria', async () => {
  const { camara, gestor, completar } = preparar();
  await completar();
  assert.ok(bytesPorLlamada(() => gestor.actualizar()) < SIN_ASIGNACIONES);
  assert.ok(bytesPorLlamada(i => { camara.irA(200 + (i & 63), 256); gestor.actualizar(); }) < SIN_ASIGNACIONES);
});
