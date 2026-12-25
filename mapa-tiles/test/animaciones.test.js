import test from 'node:test';
import assert from 'node:assert/strict';
import { crearAnimador } from '@greenborn/mapa-tiles/animaciones';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

const crear = animaciones => crearAnimador({ atlas: { animaciones } });
const cuadro = (id, ms) => ({ id, ms });
// Cuadros de distinta duración: 1 durante [0,100), 2 durante [100,400), 3 durante [400,450).
const DESPAREJA = [{ id: 1, cuadros: [cuadro(1, 100), cuadro(2, 300), cuadro(3, 50)] }];

test('la tabla es la identidad salvo los animados, que nacen en su primer cuadro', () => {
  const a = crear([{ id: 5, cuadros: [cuadro(9, 100), cuadro(5, 100)] }]);
  assert.ok(a.tabla instanceof Uint16Array);
  assert.equal(a.tabla.length, 8192);
  for (let id = 0; id < 8192; id++) assert.equal(a.tabla[id], id === 5 ? 9 : id);
  assert.equal(a.version, 1);
  assert.deepEqual([a.filaDesde, a.filaHasta], [0, 0]);
  assert.equal(a.proximoCambio, 100);
});

test('cuadros de distinta duración y repetición del ciclo', () => {
  const a = crear(DESPAREJA);
  const casos = [[0, 1, 100], [99, 1, 100], [100, 2, 400], [399, 2, 400], [400, 3, 450], [449, 3, 450], [450, 1, 550], [1000, 2, 1300]];
  for (const [ms, id, proximo] of casos) {
    a.actualizar(ms);
    assert.equal(a.tabla[1], id, `ms ${ms}`);
    assert.equal(a.proximoCambio, proximo, `ms ${ms}`);
  }
});

test('version y filas solo cambian cuando cambia el id visible', () => {
  const a = crear(DESPAREJA);
  a.limpiarFilas();
  assert.ok(a.filaHasta < a.filaDesde);
  const version = a.version;
  assert.equal(a.actualizar(50), false);
  assert.equal(a.version, version);
  assert.ok(a.filaHasta < a.filaDesde);
  assert.equal(a.actualizar(100), true);
  assert.equal(a.version, version + 1);
  assert.deepEqual([a.filaDesde, a.filaHasta], [0, 0]);
});

test('las filas sucias abarcan todas las pendientes hasta limpiarlas', () => {
  const a = crear([
    { id: 700, cuadros: [cuadro(700, 100), cuadro(701, 100)] },
    { id: 8191, cuadros: [cuadro(8191, 300), cuadro(8190, 300)] },
  ]);
  a.limpiarFilas();
  a.actualizar(100);
  assert.deepEqual([a.filaDesde, a.filaHasta], [2, 2]);
  a.actualizar(300);
  assert.deepEqual([a.filaDesde, a.filaHasta], [2, 31]);
  a.limpiarFilas();
  assert.ok(a.filaHasta < a.filaDesde);
});

test('un solo cuadro: sustituye el id y nunca vuelve a cambiar', () => {
  const a = crear([{ id: 3, cuadros: [cuadro(4, 100)] }]);
  assert.equal(a.tabla[3], 4);
  assert.equal(a.proximoCambio, Infinity);
  assert.equal(a.actualizar(123456), false);
  assert.equal(a.actualizar(-5), false);
  assert.equal(a.tabla[3], 4);
});

test('ms que retrocede y ms negativo', () => {
  const a = crear(DESPAREJA);
  a.actualizar(420);
  assert.equal(a.tabla[1], 3);
  assert.equal(a.actualizar(150), true);
  assert.equal(a.tabla[1], 2);
  assert.equal(a.proximoCambio, 400);
  a.actualizar(0);
  assert.equal(a.tabla[1], 1);
  a.actualizar(-10);
  assert.equal(a.tabla[1], 3);
  assert.equal(a.proximoCambio, 0);
});

test('la posición sale del tiempo absoluto: un salto largo no desfasa', () => {
  const continuo = crear(DESPAREJA), saltado = crear(DESPAREJA);
  for (let ms = 0; ms <= 100000; ms += 16) continuo.actualizar(ms);
  saltado.actualizar(100000);
  assert.equal(saltado.tabla[1], continuo.tabla[1]);
  assert.equal(saltado.proximoCambio, continuo.proximoCambio);
});

test('atlas sin animaciones', () => {
  const a = crear([]);
  assert.equal(a.proximoCambio, Infinity);
  assert.equal(a.version, 0);
  assert.ok(a.filaHasta < a.filaDesde);
  assert.equal(a.actualizar(1e9), false);
  assert.equal(a.version, 0);
});

test('opciones inválidas', () => {
  const invalida = e => e.codigo === 'OPCION_INVALIDA';
  assert.throws(() => crearAnimador({}), invalida);
  assert.throws(() => crear([{ id: 0, cuadros: [cuadro(1, 10)] }]), invalida);
  assert.throws(() => crear([{ id: 8192, cuadros: [cuadro(1, 10)] }]), invalida);
  assert.throws(() => crear([{ id: 1, cuadros: [] }]), invalida);
  assert.throws(() => crear([{ id: 1, cuadros: [cuadro(8192, 10)] }]), invalida);
  assert.throws(() => crear([{ id: 1, cuadros: [cuadro(1, 0)] }]), invalida);
  assert.throws(() => crear([{ id: 1, cuadros: [cuadro(1, NaN)] }]), invalida);
  assert.throws(() => crear([{ id: 1, cuadros: [cuadro(1, 10)] }, { id: 1, cuadros: [cuadro(2, 10)] }]), invalida);
});

test('actualizar no asigna memoria, con y sin cambio de cuadro', () => {
  const animaciones = Array.from({ length: 64 }, (_, i) => (
    { id: 1 + i * 100, cuadros: [cuadro(1 + i, 50 + i), cuadro(2 + i, 70), cuadro(3 + i, 90)] }
  ));
  const conCambios = crear(animaciones), quieto = crear(animaciones);
  // Reloj precalculado: la medición no debe contar los números que arma el propio test.
  const reloj = Array.from({ length: 1024 }, (_, i) => i * 16.7);
  const alternar = i => { conCambios.actualizar(reloj[i & 1023]); conCambios.limpiarFilas(); };
  const bytes = bytesPorLlamada(alternar);
  assert.ok(bytes < SIN_ASIGNACIONES, `${bytes} B por llamada`);
  assert.ok(bytesPorLlamada(() => quieto.actualizar(10)) < SIN_ASIGNACIONES);
});
