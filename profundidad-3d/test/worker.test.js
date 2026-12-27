import test from 'node:test';
import assert from 'node:assert/strict';
import { procesarPar } from '@greenborn/profundidad-3d';
import { crearPar } from '@greenborn/profundidad-3d/sintetico';
import { crearProcesador } from '@greenborn/profundidad-3d/worker';

const par = crearPar({ escena: 'escalones', ancho: 320, alto: 240 });
const sinTiempos = ({ tiempos, ...resto }) => resto;
const codigo = c => e => e.name === 'ErrorProfundidad' && e.codigo === c;

// Worker simulado: carga el módulo real con un `self` propio y pasa los mensajes con structuredClone, que copia y
// transfiere como postMessage.
let instancias = 0;
class WorkerSimulado {
  constructor() {
    this.terminado = false;
    this.onmessage = null;
    this.onerror = null;
    this.onmessageerror = null;
    this.alcance = {
      onmessage: null,
      postMessage: (mensaje, transfer = []) => {
        const data = structuredClone(mensaje, { transfer });
        setImmediate(() => { if (!this.terminado && this.onmessage !== null) this.onmessage({ data }); });
      },
    };
    const numero = ++instancias;
    // `self` solo existe mientras se evalúa el módulo; las cargas van en serie para que no se pisen.
    this.listo = WorkerSimulado.cola = WorkerSimulado.cola.then(async () => {
      const previo = Object.getOwnPropertyDescriptor(globalThis, 'self');
      Object.defineProperty(globalThis, 'self', { value: this.alcance, configurable: true, writable: true });
      try {
        await import(`../src/worker/profundidad.worker.js?instancia=${numero}`);
      } finally {
        if (previo === undefined) delete globalThis.self;
        else Object.defineProperty(globalThis, 'self', previo);
      }
    });
  }
  postMessage(mensaje, transfer = []) {
    const data = structuredClone(mensaje, { transfer });
    this.listo.then(() => setImmediate(() => { if (!this.terminado) this.alcance.onmessage({ data }); }))
      .catch(error => { console.error(error); this.onerror(error); });
  }
  terminate() { this.terminado = true; }
}
WorkerSimulado.cola = Promise.resolve();

function crear() {
  const workers = [];
  const procesador = crearProcesador({ crearWorker: () => { const w = new WorkerSimulado(); workers.push(w); return w; } });
  return { procesador, workers };
}

test('resultado igual al de procesarPar, progreso y entradas intactas', async () => {
  const { procesador, workers } = crear();
  const copia = par.izquierda.datos.slice(), avances = [], directos = [];
  const directo = procesarPar(par.izquierda, par.derecha, {}, a => directos.push(a));
  const resultado = await procesador.procesar(par.izquierda, par.derecha, {}, { alProgresar: a => avances.push(a) });
  assert.deepStrictEqual(sinTiempos(resultado), sinTiempos(directo));
  assert.deepStrictEqual(avances, directos);
  assert.equal(avances.at(-1).fraccion, 1);
  assert.equal(par.izquierda.datos.length, 4 * 320 * 240);
  assert.equal(par.derecha.datos.length, 4 * 320 * 240);
  assert.deepStrictEqual(par.izquierda.datos, copia);
  // El worker se reutiliza.
  await procesador.procesar(par.izquierda, par.derecha);
  assert.equal(workers.length, 1);
  procesador.destruir();
  assert.equal(workers[0].terminado, true);
});

test('el error llega con su codigo y detalle, y el procesador sigue sirviendo', async () => {
  const { procesador, workers } = crear();
  const chica = crearPar({ escena: 'escalones', ancho: 160, alto: 120 });
  await assert.rejects(procesador.procesar(par.izquierda, chica.derecha), e => codigo('MEDIDAS_DISTINTAS')(e)
    && e.detalle.derecha.ancho === 160 && !e.message.includes('[profundidad-3d] [profundidad-3d]'));
  await assert.rejects(procesador.procesar(null, par.derecha), codigo('IMAGEN_INVALIDA'));
  assert.ok((await procesador.procesar(par.izquierda, par.derecha)).malla.indices.length > 0);
  assert.equal(workers.length, 1);
  procesador.destruir();
});

test('OCUPADO, cancelar y volver a procesar', async () => {
  const { procesador, workers } = crear();
  const control = new AbortController();
  const primera = procesador.procesar(par.izquierda, par.derecha, {}, { senal: control.signal });
  await assert.rejects(procesador.procesar(par.izquierda, par.derecha), codigo('OCUPADO'));
  control.abort();
  await assert.rejects(primera, codigo('CANCELADO'));
  assert.equal(workers[0].terminado, true);
  await assert.rejects(procesador.procesar(par.izquierda, par.derecha, {}, { senal: control.signal }), codigo('CANCELADO'));
  assert.equal(workers.length, 1);
  assert.ok((await procesador.procesar(par.izquierda, par.derecha)).malla.indices.length > 0);
  assert.equal(workers.length, 2);
  procesador.destruir();
});

test('destruir rechaza lo pendiente y lo posterior con CANCELADO', async () => {
  const { procesador, workers } = crear();
  const pendiente = procesador.procesar(par.izquierda, par.derecha);
  procesador.destruir();
  await assert.rejects(pendiente, codigo('CANCELADO'));
  assert.equal(workers[0].terminado, true);
  await assert.rejects(procesador.procesar(par.izquierda, par.derecha), codigo('CANCELADO'));
});

test('onerror, onmessageerror y fallos al crear o enviar: WORKER_FALLIDO registrado', async t => {
  const registro = t.mock.method(console, 'error', () => {});
  for (const manejador of ['onerror', 'onmessageerror']) {
    const workers = [];
    const procesador = crearProcesador({ crearWorker: () => {
      const w = { postMessage() {}, terminate() { this.terminado = true; } };
      workers.push(w);
      return w;
    } });
    const llamada = procesador.procesar(par.izquierda, par.derecha);
    workers[0][manejador]({ message: 'roto' });
    await assert.rejects(llamada, e => codigo('WORKER_FALLIDO')(e) && e.detalle === 'roto');
    assert.equal(workers[0].terminado, true);
    procesador.destruir();
  }
  const sinWorker = crearProcesador({ crearWorker: () => { throw new Error('sin workers'); } });
  await assert.rejects(sinWorker.procesar(par.izquierda, par.derecha), codigo('WORKER_FALLIDO'));
  const { procesador } = crear();
  assert.equal(registro.mock.callCount(), 3);
  procesador.destruir();
});

test('argumentos no clonables: OPCION_INVALIDA con la clave, registrado y sin descartar el worker', async t => {
  const registro = t.mock.method(console, 'error', () => {});
  const { procesador, workers } = crear();
  const invalida = clave => e => codigo('OPCION_INVALIDA')(e) && e.detalle.clave === clave;
  await assert.rejects(procesador.procesar(par.izquierda, par.derecha, new Proxy({}, {})), invalida('opciones'));
  await assert.rejects(procesador.procesar(par.izquierda, par.derecha, { funcion() {} }), invalida('opciones'));
  await assert.rejects(procesador.procesar({ funcion() {} }, par.derecha, {}), invalida('izquierda'));
  await assert.rejects(procesador.procesar(par.izquierda, new Proxy({}, {}), {}), invalida('derecha'));
  assert.equal(registro.mock.callCount(), 4);
  assert.ok((await procesador.procesar(par.izquierda, par.derecha)).malla.indices.length > 0);
  assert.equal(workers.length, 1);
  assert.equal(workers[0].terminado, false);
  procesador.destruir();
});
