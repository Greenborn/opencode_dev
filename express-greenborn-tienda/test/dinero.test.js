import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dividirRedondeando, porcentaje, repartir, desglosarImpuestos, agregarImpuestos, desdeDecimal, multiplicar, sumar, formatear } from '../src/dominio/dinero.js';

test('el medio centavo redondea hacia arriba en magnitud', () => {
  assert.equal(dividirRedondeando(5, 2), 3);
  assert.equal(dividirRedondeando(-5, 2), -3);
  assert.equal(dividirRedondeando(249, 100), 2);
  assert.equal(dividirRedondeando(250, 100), 3);
  assert.equal(dividirRedondeando(-249, 100), -2);
  assert.equal(porcentaje(5, 5000), 3);
  assert.equal(porcentaje(-5, 5000), -3);
  assert.equal(porcentaje(10005, 1000), 1001);
  assert.equal(porcentaje(999999999999, 2100), 210000000000);
  assert.equal(porcentaje(0, 2100), 0);
});

test('rechaza importes no enteros y resultados fuera de rango', () => {
  assert.throws(() => porcentaje(10.5, 100), TypeError);
  assert.throws(() => porcentaje('10', 100), TypeError);
  assert.throws(() => multiplicar(10, 1.5), TypeError);
  assert.throws(() => sumar(Number.MAX_SAFE_INTEGER, 1), TypeError);
  assert.throws(() => dividirRedondeando(1, 0), RangeError);
});

test('repartir suma exacto en casos aleatorios', () => {
  assert.deepEqual(repartir(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(repartir(-100, [1, 1, 1]), [-34, -33, -33]);
  assert.deepEqual(repartir(10, [0, 5, 5]), [0, 5, 5]);
  assert.deepEqual(repartir(0, [0, 0]), [0, 0]);
  assert.throws(() => repartir(1, [0]), RangeError);
  assert.throws(() => repartir(1, [-1, 2]), TypeError);
  for (let caso = 0; caso < 500; caso += 1) {
    const pesos = Array.from({ length: 1 + (caso % 7) }, (_, i) => ((caso * 7919 + i * 104729) % 100000) + 1);
    const monto = ((caso * 15485863) % 2000001) - 1000000;
    const partes = repartir(monto, pesos);
    assert.equal(partes.reduce((a, b) => a + b, 0), monto);
  }
});

test('el desglose de impuestos suma el total', () => {
  assert.deepEqual(desglosarImpuestos(12100, 2100), { sin_impuestos_cent: 10000, iva_cent: 2100, otros_impuestos_cent: 0 });
  for (let total = 0; total < 2000; total += 7) {
    const d = desglosarImpuestos(total, 1050, 300);
    assert.equal(d.sin_impuestos_cent + d.iva_cent + d.otros_impuestos_cent, total);
  }
  assert.equal(agregarImpuestos(10000, 2100, 0), 12100);
});

test('conversión y formato', () => {
  assert.equal(desdeDecimal('1234'), 123400);
  assert.equal(desdeDecimal('1234,5'), 123450);
  assert.equal(desdeDecimal('-0.05'), -5);
  assert.equal(desdeDecimal('1.234,50'), null);
  assert.equal(desdeDecimal(''), null);
  assert.equal(desdeDecimal('1,234'), null);
  assert.match(formatear(123450, { locale: 'es-AR', moneda: 'ARS' }), /1\.234,50/);
});
