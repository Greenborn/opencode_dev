import test from 'node:test';
import assert from 'node:assert/strict';
import { crearMapa, empaquetarCelda, VOLTEO_H } from '@greenborn/mapa-tiles';
import { crearBuscador, crearBuscadorEnWorker, crearCampoFlujo, crearRejilla } from '@greenborn/mapa-tiles/caminos';
import { hexagonal, ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearAzar } from './ayudas/azar.js';
import { SIN_ASIGNACIONES, bytesPorLlamada } from './ayudas/memoria.js';

// ----- Referencia: los vecinos salen de las proyecciones, que caminos no importa -----

const recta = ortogonal({ anchoTile: 32, altoTile: 32 });
const TOPOLOGIAS = [
  { topologia: 'recta8', proyeccion: recta },
  { topologia: 'recta4', proyeccion: recta },
];
for (const [lado, familia] of [[16, 'hex'], [0, 'esc']]) {
  for (const eje of ['x', 'y']) {
    for (const indice of ['par', 'impar']) {
      const proyeccion = hexagonal({ anchoTile: 32, altoTile: 32, lado, eje, indice });
      TOPOLOGIAS.push({ topologia: `${familia}${eje.toUpperCase()}-${indice}`, proyeccion });
    }
  }
}

const tampon = new Int32Array(16);

/** Costo de ir de (ax, ay) al vecino (bx, by), o Infinity si el paso no existe. */
function costoDePaso(r, proyeccion, ax, ay, bx, by) {
  const costo = (x, y) => (x >= r.x && y >= r.y && x < r.x + r.ancho && y < r.y + r.alto ? r.costos[(y - r.y) * r.ancho + x - r.x] : 0);
  const n = proyeccion.vecinos(ax, ay, tampon);
  let esVecino = false;
  for (let k = 0; k < n; k++) if (tampon[2 * k] === bx && tampon[2 * k + 1] === by) esVecino = true;
  const diagonal = ax !== bx && ay !== by && (r.topologia === 'recta8' || r.topologia === 'recta4');
  if (!esVecino || costo(bx, by) === 0 || (diagonal && r.topologia === 'recta4')) return Infinity;
  if (!diagonal) return costo(bx, by);
  return costo(ax, by) === 0 || costo(bx, ay) === 0 ? Infinity : costo(bx, by) * Math.SQRT2;
}

/** Dijkstra por fuerza bruta, sin montículo. */
function dijkstra(r, proyeccion, ox, oy) {
  const total = r.ancho * r.alto, d = new Array(total).fill(Infinity), visto = new Array(total).fill(false);
  if (r.costos[(oy - r.y) * r.ancho + ox - r.x] !== 0) d[(oy - r.y) * r.ancho + ox - r.x] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < total; i++) if (!visto[i] && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i;
    if (u < 0) return d;
    visto[u] = true;
    const ux = r.x + u % r.ancho, uy = r.y + Math.floor(u / r.ancho);
    const n = proyeccion.vecinos(ux, uy, tampon), vecinos = Array.from(tampon.slice(0, 2 * n));
    for (let k = 0; k < n; k++) {
      const vx = vecinos[2 * k], vy = vecinos[2 * k + 1];
      const paso = costoDePaso(r, proyeccion, ux, uy, vx, vy);
      if (paso === Infinity) continue;
      const v = (vy - r.y) * r.ancho + vx - r.x;
      if (d[u] + paso < d[v]) d[v] = d[u] + paso;
    }
  }
}

function rejillaAlAzar(azar, topologia) {
  const entero = (desde, hasta) => desde + Math.floor(azar() * (hasta - desde + 1));
  const r = crearRejilla({ x: entero(-40, 40), y: entero(-40, 40), ancho: entero(1, 12), alto: entero(1, 12), topologia });
  const bloqueo = azar() * 0.5, maximo = azar() < 0.5 ? 1 : azar() < 0.5 ? 5 : 255;
  for (let i = 0; i < r.costos.length; i++) r.costos[i] = azar() < bloqueo ? 0 : entero(1, maximo);
  const punto = () => [r.x + entero(0, r.ancho - 1), r.y + entero(0, r.alto - 1)];
  return { r, punto };
}

const cerca = (a, b) => Math.abs(a - b) <= 1e-5 * Math.max(1, b);

for (const { topologia, proyeccion } of TOPOLOGIAS) {
  test(`A* ${topologia}: mismo costo que Dijkstra en 300 rejillas`, () => {
    const azar = crearAzar(11);
    for (let caso = 0; caso < 300; caso++) {
      const { r, punto } = rejillaAlAzar(azar, topologia);
      const [ox, oy] = punto(), [dx, dy] = punto();
      const salida = new Int32Array(2 * r.ancho * r.alto);
      const largo = crearBuscador({ rejilla: r }).buscar(ox, oy, dx, dy, salida);
      const libre = r.costos[(dy - r.y) * r.ancho + dx - r.x] !== 0;
      const optimo = libre ? dijkstra(r, proyeccion, ox, oy)[(dy - r.y) * r.ancho + dx - r.x] : Infinity;
      if (optimo === Infinity) {
        assert.equal(largo, 0, `caso ${caso}`);
        continue;
      }
      assert.deepEqual([salida[0], salida[1], salida[2 * largo - 2], salida[2 * largo - 1]], [ox, oy, dx, dy], `caso ${caso}`);
      let costo = 0;
      for (let i = 1; i < largo; i++) costo += costoDePaso(r, proyeccion, salida[2 * i - 2], salida[2 * i - 1], salida[2 * i], salida[2 * i + 1]);
      assert.ok(cerca(costo, optimo), `caso ${caso}: ${costo} contra ${optimo}`);
    }
  });

  test(`campo de flujo ${topologia}: seguirlo llega con el costo óptimo`, () => {
    const azar = crearAzar(23);
    for (let caso = 0; caso < 100; caso++) {
      const { r, punto } = rejillaAlAzar(azar, topologia);
      const destinos = Int32Array.from([...punto(), ...punto()]);
      const campo = crearCampoFlujo({ rejilla: r });
      campo.calcular(destinos, 2);
      const buscador = crearBuscador({ rejilla: r }), salida = new Int32Array(2 * r.ancho * r.alto);
      const [ox, oy] = punto(), paso = new Int32Array(2);
      // Óptimo desde el origen: el menor entre los dos destinos, por A* (comprobado arriba).
      let optimo = Infinity;
      for (let d = 0; d < 2; d++) {
        const largo = buscador.buscar(ox, oy, destinos[2 * d], destinos[2 * d + 1], salida);
        if (largo === 0) continue;
        let costo = 0;
        for (let i = 1; i < largo; i++) costo += costoDePaso(r, proyeccion, salida[2 * i - 2], salida[2 * i - 1], salida[2 * i], salida[2 * i + 1]);
        optimo = Math.min(optimo, costo);
      }
      const esDestino = (x, y) => (x === destinos[0] && y === destinos[1]) || (x === destinos[2] && y === destinos[3]);
      let x = ox, y = oy, costo = 0, pasos = 0;
      while (campo.direccion(x, y, paso)) {
        costo += costoDePaso(r, proyeccion, x, y, x + paso[0], y + paso[1]);
        x += paso[0];
        y += paso[1];
        assert.ok(++pasos <= r.ancho * r.alto, `caso ${caso}: ciclo`);
      }
      if (optimo === Infinity) assert.equal(pasos, 0, `caso ${caso}`);
      else {
        assert.ok(esDestino(x, y), `caso ${caso}: terminó en ${x}, ${y}`);
        assert.ok(cerca(costo, optimo), `caso ${caso}: ${costo} contra ${optimo}`);
      }
    }
  });
}

test('no corta esquinas', () => {
  const r = crearRejilla({ x: 0, y: 0, ancho: 2, alto: 2, topologia: 'recta8' }), salida = new Int32Array(8);
  const b = crearBuscador({ rejilla: r });
  assert.equal(b.buscar(0, 0, 1, 1, salida), 2);
  r.fijarCosto(1, 0, 0);
  assert.equal(b.buscar(0, 0, 1, 1, salida), 3);
  assert.deepEqual(Array.from(salida.subarray(0, 6)), [0, 0, 0, 1, 1, 1]);
  r.fijarCosto(0, 1, 0);
  assert.equal(b.buscar(0, 0, 1, 1, salida), 0);
});

test('extremos bloqueados o fuera de la ventana, mismo tile, salida chica y maximoNodos', () => {
  const r = crearRejilla({ x: -2, y: -2, ancho: 8, alto: 1, topologia: 'recta4' }), salida = new Int32Array(16);
  const b = crearBuscador({ rejilla: r });
  assert.equal(b.buscar(-2, -2, -2, -2, salida), 1);
  assert.deepEqual(Array.from(salida.subarray(0, 2)), [-2, -2]);
  assert.equal(b.buscar(-2, -2, 6, -2, salida), 0);
  assert.equal(b.buscar(-3, -2, 0, -2, salida), 0);
  assert.equal(b.buscar(-2, -2, 5, -2, salida), 8);
  assert.equal(b.buscar(-2, -2, 5, -2, salida, 3), 0);
  assert.throws(() => b.buscar(-2, -2, 5, -2, new Int32Array(14)), e => e.codigo === 'OPCION_INVALIDA');
  r.fijarCosto(5, -2, 0);
  assert.equal(b.buscar(-2, -2, 5, -2, salida), 0);
  assert.equal(b.buscar(5, -2, -2, -2, salida), 0);
});

test('la rejilla valida opciones, cuenta versiones y carga desde un mapa', () => {
  const base = { x: 0, y: 0, ancho: 4, alto: 4, topologia: 'recta8' };
  for (const mala of [{ ancho: 0 }, { alto: 1.5 }, { x: undefined }, { ancho: 1 << 20, alto: 1 << 20 }, { topologia: 'hexY' }]) {
    assert.throws(() => crearRejilla({ ...base, ...mala }), e => e.codigo === 'OPCION_INVALIDA');
  }
  const r = crearRejilla(base), v = r.version;
  assert.equal(r.fijarCosto(1, 1, 7), true);
  assert.equal(r.fijarCosto(1, 1, 7), false);
  assert.equal(r.fijarCosto(4, 0, 7), false);
  assert.equal(r.version, v + 1);
  assert.throws(() => r.fijarCosto(0, 0, 256), e => e.codigo === 'OPCION_INVALIDA');

  const mapa = crearMapa({ proyeccion: recta }), capa = mapa.agregarCapa({ nombre: 'suelo' }).indice;
  const costoDeId = new Uint8Array(8192).fill(1);
  costoDeId[0] = 9;
  costoDeId[5] = 0;
  const grande = crearRejilla({ x: -40, y: -3, ancho: 80, alto: 40, topologia: 'recta8' });
  mapa.fijarCelda(capa, -1, -1, empaquetarCelda(5, VOLTEO_H));
  mapa.fijarCelda(capa, 33, 33, empaquetarCelda(2));
  grande.cargarDeMapa(mapa, capa, costoDeId);
  for (let ty = -3; ty < 37; ty++) {
    for (let tx = -40; tx < 40; tx++) {
      assert.equal(grande.costos[(ty + 3) * 80 + tx + 40], costoDeId[mapa.obtenerCelda(capa, tx, ty) & 0x1fff], `${tx}, ${ty}`);
    }
  }
  assert.throws(() => grande.cargarDeMapa(mapa, 3, costoDeId), e => e.codigo === 'CAPA_DESCONOCIDA');
  assert.throws(() => grande.cargarDeMapa(mapa, capa, new Uint8Array(4)), e => e.codigo === 'OPCION_INVALIDA');
});

test('buscar y direccion no asignan', () => {
  for (const topologia of ['recta8', 'hexY-impar', 'escX-par']) {
    const r = crearRejilla({ x: -8, y: -8, ancho: 32, alto: 32, topologia }), salida = new Int32Array(2048), paso = new Int32Array(2);
    const azar = crearAzar(5);
    for (let i = 0; i < r.costos.length; i++) r.costos[i] = azar() < 0.2 ? 0 : 1 + (i & 3);
    r.fijarCosto(-8, -8, 1);
    r.fijarCosto(23, 23, 1);
    const b = crearBuscador({ rejilla: r }), campo = crearCampoFlujo({ rejilla: r });
    campo.calcular(Int32Array.of(23, 23), 1);
    const bytes = bytesPorLlamada(() => { b.buscar(-8, -8, 23, 23, salida); campo.direccion(-8, -8, paso); }, { vueltas: 2000 });
    assert.ok(bytes <= SIN_ASIGNACIONES, `${topologia}: ${bytes} B`);
  }
});

// ----- Protocolo del worker -----

/** Carga el módulo real del worker contra un `self` falso y devuelve `crearWorker`, con mensajes asíncronos y clonados. */
let instancia = 0;
async function entornoWorker() {
  const enviados = [], recibidos = [];
  let terminado = false, worker = null;
  const ambito = {
    postMessage(datos, transferir = []) {
      const copia = structuredClone(datos, { transfer: transferir });
      recibidos.push(copia);
      queueMicrotask(() => { if (!terminado) worker.onmessage({ data: copia }); });
    },
  };
  const anterior = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: ambito, configurable: true, writable: true });
  try {
    await import(`../src/caminos/caminos.worker.js?${++instancia}`);
  } finally {
    if (anterior) Object.defineProperty(globalThis, 'self', anterior);
    else delete globalThis.self;
  }
  // El worker responde con self.postMessage: tiene que seguir apuntando al ámbito falso mientras atiende.
  const conAmbito = fn => {
    const previo = Object.getOwnPropertyDescriptor(globalThis, 'self');
    Object.defineProperty(globalThis, 'self', { value: ambito, configurable: true, writable: true });
    try { fn(); } finally {
      if (previo) Object.defineProperty(globalThis, 'self', previo);
      else delete globalThis.self;
    }
  };
  Object.defineProperty(globalThis, 'self', { value: ambito, configurable: true, writable: true });
  const crearWorker = () => {
    worker = {
      postMessage(datos, transferir = []) {
        const copia = structuredClone(datos, { transfer: transferir });
        enviados.push(copia);
        queueMicrotask(() => { if (!terminado) conAmbito(() => ambito.onmessage({ data: copia })); });
      },
      terminate() { terminado = true; },
    };
    return worker;
  };
  return { crearWorker, enviados, recibidos, ambito, estado: () => ({ worker, terminado }) };
}

test('worker: camino, rejilla solo si cambia la versión y errores', async t => {
  t.mock.method(console, 'error', () => {});
  const { crearWorker, enviados } = await entornoWorker();
  t.after(() => { delete globalThis.self; });
  const rejilla = crearRejilla({ x: -1, y: -1, ancho: 4, alto: 3, topologia: 'recta4' });
  const enWorker = crearBuscadorEnWorker({ crearWorker, rejilla });
  const a = await enWorker.buscar(-1, -1, 2, -1);
  assert.deepEqual(Array.from(a), [-1, -1, 0, -1, 1, -1, 2, -1]);
  await enWorker.buscar(-1, -1, 0, -1);
  assert.equal(enviados.filter(m => m.tipo === 'rejilla').length, 1);
  assert.equal(rejilla.costos.length, 12, 'se transfiere una copia');
  rejilla.fijarCosto(2, -1, 0);
  enWorker.actualizar();
  assert.equal((await enWorker.buscar(-1, -1, 2, -1)).length, 0);
  assert.equal(enviados.filter(m => m.tipo === 'rejilla').length, 2);
  enWorker.destruir();
  await assert.rejects(enWorker.buscar(-1, -1, 0, -1), e => e.codigo === 'OPCION_INVALIDA');
});

test('worker: cancelar, fallo y destrucción rechazan lo pendiente', async t => {
  t.mock.method(console, 'error', () => {});
  const entorno = await entornoWorker();
  t.after(() => { delete globalThis.self; });
  const rejilla = crearRejilla({ x: 0, y: 0, ancho: 8, alto: 8, topologia: 'recta8' });
  const enWorker = crearBuscadorEnWorker({ crearWorker: entorno.crearWorker, rejilla });

  const control = new AbortController();
  const cancelada = enWorker.buscar(0, 0, 7, 7, { senal: control.signal });
  const otra = enWorker.buscar(0, 0, 1, 1);
  control.abort();
  await assert.rejects(cancelada, e => e.name === 'AbortError');
  assert.equal((await otra).length, 4);
  assert.ok(entorno.enviados.some(m => m.tipo === 'cancelar'));
  assert.equal(entorno.recibidos.filter(m => m.tipo === 'camino').length, 1, 'el worker no calcula la cancelada');
  await assert.rejects(enWorker.buscar(0, 0, 1, 1, { senal: control.signal }), e => e.name === 'AbortError');

  const pendiente = enWorker.buscar(0, 0, 7, 7);
  entorno.estado().worker.onerror({ message: 'boom' });
  await assert.rejects(pendiente, e => e.message.includes('boom'));
  assert.equal(entorno.estado().terminado, true);
  await assert.rejects(enWorker.buscar(0, 0, 1, 1), e => e.message.includes('boom'));
});

test('worker: responde error sin rejilla y ante mensajes desconocidos', async t => {
  t.mock.method(console, 'error', () => {});
  const entorno = await entornoWorker();
  t.after(() => { delete globalThis.self; });
  const worker = entorno.crearWorker();
  const respuesta = mensaje => new Promise(resolver => {
    worker.onmessage = ({ data }) => resolver(data);
    worker.postMessage(mensaje);
  });
  const sinRejilla = await respuesta({ tipo: 'buscar', id: 1, ox: 0, oy: 0, dx: 0, dy: 0 });
  assert.deepEqual([sinRejilla.tipo, sinRejilla.id, sinRejilla.codigo], ['error', 1, 'OPCION_INVALIDA']);
  const desconocido = await respuesta({ tipo: 'otra', id: 2 });
  assert.deepEqual([desconocido.tipo, desconocido.id], ['error', 2]);
  const mala = await respuesta({ tipo: 'rejilla', x: 0, y: 0, ancho: 2, alto: 2, topologia: 'recta8', costos: new Uint8Array(3) });
  assert.deepEqual([mala.tipo, mala.id], ['error', null]);
});
