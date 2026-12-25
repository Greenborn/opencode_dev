import test from 'node:test';
import assert from 'node:assert/strict';
import { crearBucle, crearCalidadAdaptativa } from '@greenborn/mapa-tiles/bucle';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

/** Reloj y cola de cuadros falsos: `avanzar(ms)` entrega el cuadro pedido. */
function relojFalso() {
  let pendiente = null, id = 0, ahora = 1000;
  return {
    cancelados: [],
    get hayPedido() { return pendiente !== null; },
    pedirCuadro(fn) { pendiente = fn; return ++id; },
    cancelarCuadro(cancelado) { this.cancelados.push(cancelado); pendiente = null; },
    avanzar(ms) {
      ahora += ms;
      const fn = pendiente;
      pendiente = null;
      if (fn) fn(ahora);
    },
  };
}

function armar(opciones = {}) {
  const reloj = relojFalso();
  const cuenta = { pasos: 0, dibujos: 0, alfa: -1 };
  const bucle = crearBucle({
    actualizar: () => { cuenta.pasos++; },
    dibujar: (_, alfa) => { cuenta.dibujos++; cuenta.alfa = alfa; },
    pedirCuadro: fn => reloj.pedirCuadro(fn),
    cancelarCuadro: n => reloj.cancelarCuadro(n),
    ...opciones,
  });
  bucle.iniciar();
  reloj.avanzar(0);   // primer cuadro: solo fija el punto de partida
  return { reloj, cuenta, bucle };
}

// Va primero: con un solo bucle en el proceso, como en un juego, V8 integra las llamadas. Si antes se crearon
// otros con funciones distintas, `alfa` se empaqueta al pasarla a `dibujar` (16 bytes por cuadro).
test('el bucle no asigna memoria por cuadro', () => {
  let fn = null, ahora = 0, suma = 0;
  const bucle = crearBucle({
    actualizar: paso => { suma += paso > 0 ? 1 : 0; },
    dibujar: (_, alfa) => { suma += alfa < 1 ? 1 : 0; },
    hayCambios: () => true,
    pedirCuadro: f => { fn = f; return 1; },
    cancelarCuadro: () => {},
  });
  bucle.iniciar();
  const bytes = bytesPorLlamada(() => { ahora += 7; fn(ahora); }, { vueltas: 50000 });   // con menos se mide el calentamiento del JIT
  assert.ok(bytes < SIN_ASIGNACIONES, `${bytes} bytes`);
});

for (const hz of [30, 60, 144]) {
  test(`10 s a ${hz} Hz dan 600 pasos de 1/60`, () => {
    const { reloj, cuenta } = armar();
    let alfaMaxima = 0;
    for (let i = 0; i < hz * 10; i++) {
      reloj.avanzar(1000 / hz);
      assert.ok(cuenta.alfa >= 0 && cuenta.alfa < 1, `alfa ${cuenta.alfa}`);
      alfaMaxima = Math.max(alfaMaxima, cuenta.alfa);
    }
    assert.ok(Math.abs(cuenta.pasos - 600) <= 1, `${cuenta.pasos} pasos`);
    assert.equal(cuenta.dibujos, hz * 10 + 1);
    if (hz === 144) assert.ok(alfaMaxima > 0.5);
  });
}

test('espiral: tope de pasos por cuadro y el resto se descarta', () => {
  const { reloj, cuenta } = armar({ pasosMaximos: 5 });
  reloj.avanzar(200);
  assert.equal(cuenta.pasos, 5);
  assert.equal(cuenta.alfa, 0);
  reloj.avanzar(1000 / 60);
  assert.equal(cuenta.pasos, 6);
});

test('un salto de más de 250 ms cuenta como un paso y no se mide', () => {
  const { reloj, cuenta, bucle } = armar();
  reloj.avanzar(1000 / 60);
  reloj.avanzar(5000);
  assert.equal(cuenta.pasos, 2);
  assert.equal(bucle.medidorCuadro.cantidad, 1);
  assert.equal(bucle.medidorCpu.cantidad, 1);
});

test('hayCambios en false no dibuja, pero sigue actualizando', () => {
  let cambios = false;
  const { reloj, cuenta } = armar({ hayCambios: () => cambios });
  for (let i = 0; i < 10; i++) reloj.avanzar(1000 / 60);
  assert.equal(cuenta.dibujos, 0);
  assert.equal(cuenta.pasos, 10);
  cambios = true;
  reloj.avanzar(1000 / 60);
  assert.equal(cuenta.dibujos, 1);
});

test('detener cancela el cuadro pedido y reiniciar no arrastra atraso', () => {
  const { reloj, cuenta, bucle } = armar();
  reloj.avanzar(1000 / 60);
  assert.equal(bucle.activo, true);
  bucle.detener();
  assert.equal(bucle.activo, false);
  assert.equal(reloj.cancelados.length, 1);
  assert.equal(reloj.hayPedido, false);
  bucle.iniciar();
  bucle.iniciar();
  reloj.avanzar(100000);
  assert.equal(cuenta.pasos, 1);
});

test('detener dentro de actualizar corta el cuadro', () => {
  let bucle, pasos = 0, dibujosDespues = 0;
  const armado = armar({
    actualizar: () => { pasos++; bucle.detener(); },
    dibujar: () => { if (pasos > 0) dibujosDespues++; },
  });
  bucle = armado.bucle;
  armado.reloj.avanzar(100);
  assert.equal(pasos, 1);
  assert.equal(dibujosDespues, 0);
  assert.equal(armado.reloj.hayPedido, false);
});

test('valida las opciones del bucle', () => {
  const nada = () => {};
  const base = { actualizar: nada, dibujar: nada, pedirCuadro: nada, cancelarCuadro: nada };
  for (const mal of [{ actualizar: undefined }, { dibujar: 1 }, { hayCambios: true }, { pasoFijo: 0 }, { pasosMaximos: 0.5 }]) {
    assert.throws(() => crearBucle({ ...base, ...mal }), e => e.codigo === 'OPCION_INVALIDA');
  }
  assert.throws(() => crearBucle({ actualizar: nada, dibujar: nada }), e => e.codigo === 'OPCION_INVALIDA');
});

/** Simula `segundos` en los que la duración del cuadro depende de la densidad actual. */
function simular(calidad, segundos, duracion) {
  for (let t = 0, i = 0; t < segundos * 1000; i++) {
    const ms = duracion(calidad.dpr, i);
    calidad.registrar(ms);
    t += ms;
  }
}

function armarCalidad(opciones = {}) {
  const cambios = [];
  const calidad = crearCalidadAdaptativa({ alCambiar: dpr => cambios.push(dpr), ...opciones });
  return { calidad, cambios };
}

test('baja de a un escalón hasta el mínimo si los cuadros son lentos', () => {
  const { calidad, cambios } = armarCalidad();
  simular(calidad, 0.9, () => 33);
  assert.deepEqual(cambios, []);
  simular(calidad, 20, () => 33);
  assert.deepEqual(cambios, [1.75, 1.5, 1.25, 1]);
  assert.equal(calidad.dpr, 1);
});

test('sube tras 5 s de cuadros rápidos, sin pasar del máximo', () => {
  const { calidad, cambios } = armarCalidad();
  simular(calidad, 1.1, () => 33);
  assert.deepEqual(cambios, [1.75]);
  simular(calidad, 4.5, () => 16.7);
  assert.deepEqual(cambios, [1.75]);
  simular(calidad, 30, () => 16.7);
  assert.deepEqual(cambios, [1.75, 2]);
});

test('si al subir vuelve a caer, no reintenta por 60 s', () => {
  const { calidad, cambios } = armarCalidad();
  const equipo = dpr => (dpr > 1.75 ? 25 : 16.7);   // solo aguanta hasta 1,75
  simular(calidad, 15, equipo);
  assert.deepEqual(cambios, [1.75, 2, 1.75]);
  simular(calidad, 50, equipo);
  assert.equal(cambios.length, 3);
  simular(calidad, 20, equipo);
  assert.deepEqual(cambios, [1.75, 2, 1.75, 2, 1.75]);
});

test('no oscila con una señal que ronda el umbral', () => {
  for (const centro of [16.7 * 1.05, 16.7 * 1.1, 16.7 * 1.15]) {
    const { calidad, cambios } = armarCalidad();
    simular(calidad, 120, (_, i) => centro + (i % 2 ? 0.4 : -0.4));
    // Puede bajar si queda por encima, pero nunca ir y volver.
    for (let k = 1; k < cambios.length; k++) assert.ok(cambios[k] < cambios[k - 1], `${centro}: ${cambios}`);
  }
});

test('con pantallas de 120 Hz el objetivo sigue siendo el configurado', () => {
  const { calidad, cambios } = armarCalidad();
  simular(calidad, 30, () => 8.3);
  assert.deepEqual(cambios, []);
  assert.equal(calidad.dpr, 2);
});

test('ignora saltos y valores inválidos', () => {
  const { calidad, cambios } = armarCalidad();
  for (let i = 0; i < 1000; i++) for (const ms of [5000, -1, 0, NaN, Infinity]) calidad.registrar(ms);
  assert.deepEqual(cambios, []);
});

test('valida las opciones de calidad', () => {
  const alCambiar = () => {};
  for (const mal of [{}, { alCambiar, dprMinimo: 3 }, { alCambiar, dprMinimo: 0 }, { alCambiar, objetivoMs: 0 }]) {
    assert.throws(() => crearCalidadAdaptativa(mal), e => e.codigo === 'OPCION_INVALIDA');
  }
});

test('registrar no asigna memoria', () => {
  const { calidad } = armarCalidad();
  const bytes = bytesPorLlamada(i => calidad.registrar(16 + (i & 3)), { vueltas: 50000 });
  assert.ok(bytes < SIN_ASIGNACIONES, `${bytes} bytes`);
});
