import test from 'node:test';
import assert from 'node:assert/strict';
import { crearAzar, parDesplazado, puntosProyectados, VARIANTES_PRUEBA } from './ayudas/pares.js';

test('crearAzar es determinista y queda en [0, 1)', () => {
  const a = crearAzar(5), b = crearAzar(5);
  for (let i = 0; i < 100; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
});

test('parDesplazado: verdad exacta, oclusiones y disparidad negativa', () => {
  for (const disparidadDe of [x => (x > 40 && x < 70 ? 12 : 4), () => -5]) {
    const { izquierda, derecha, disparidad, visible } = parDesplazado({ ancho: 100, alto: 20, disparidadDe });
    let vistos = 0;
    for (let i = 0; i < 2000; i++) {
      if (!visible.datos[i]) continue;
      vistos++;
      assert.equal(derecha.datos[i - disparidad.datos[i]], izquierda.datos[i]);
    }
    assert.ok(vistos > 1600 && vistos < 2000);
  }
  assert.throws(() => parDesplazado({ ancho: 10, alto: 10, disparidadDe: () => 1.5 }), TypeError);
});

test('puntosProyectados: alineado sin error vertical y d = f·B/Z', () => {
  const { limpios, profundidad, focalPx, lineaBase } = puntosProyectados({ cantidad: 50 });
  for (let i = 0; i < 50; i++) {
    assert.ok(Math.abs(limpios[4 * i + 1] - limpios[4 * i + 3]) < 1e-9);
    assert.ok(Math.abs(limpios[4 * i] - limpios[4 * i + 2] - focalPx * lineaBase / profundidad[i]) < 1e-9);
  }
});

test('puntosProyectados: variantes dentro del cuadro, falsos y ruido', () => {
  for (const variante of Object.values(VARIANTES_PRUEBA)) {
    const r = puntosProyectados({ ...variante, cantidad: 300, ruido: 0.3, falsos: 0.2 });
    assert.equal(r.pares.length, 1200);
    const falsos = r.esFalso.reduce((s, v) => s + v, 0);
    assert.ok(falsos > 30 && falsos < 90);
  }
});
