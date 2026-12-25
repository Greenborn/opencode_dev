import test from 'node:test';
import assert from 'node:assert/strict';
import { crearLoteSprites, ordenarPorClave } from '@greenborn/mapa-tiles/sprites';
import { crearAzar } from './ayudas/azar.js';
import { SIN_ASIGNACIONES, bytesPorLlamada } from './ayudas/memoria.js';

/** Referencia: `sort` estable, con NaN tratado como Infinity. */
function esperado(indices, claves) {
  const k = i => (Number.isNaN(claves[i]) ? Infinity : claves[i]);
  return Array.from(indices).sort((a, b) => (k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0));
}

/** Índices mezclados, para que la estabilidad no coincida con el orden numérico. */
function permutacion(n, azar) {
  const indices = Uint16Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    const t = indices[i]; indices[i] = indices[j]; indices[j] = t;
  }
  return indices;
}

function comprobar(claves, indices) {
  const n = indices.length, referencia = esperado(indices, claves);
  const movimientos = ordenarPorClave(indices, claves, n, new Uint16Array(n));
  assert.deepEqual(Array.from(indices), referencia);
  return movimientos;
}

const casos = {
  'al azar': (n, azar) => Float32Array.from({ length: n }, () => azar() * 4000 - 2000),
  'ya ordenados': n => Float32Array.from({ length: n }, (_, i) => i),
  'invertidos': n => Float32Array.from({ length: n }, (_, i) => n - i),
  'con repetidos': (n, azar) => Float32Array.from({ length: n }, () => Math.floor(azar() * 5)),
  'todos iguales': n => new Float32Array(n).fill(7),
  'con NaN e infinitos': (n, azar) => Float32Array.from({ length: n }, () => {
    const r = azar();
    return r < 0.1 ? NaN : r < 0.15 ? Infinity : r < 0.2 ? -Infinity : Math.floor(azar() * 50);
  }),
};

for (const [nombre, generar] of Object.entries(casos)) {
  test(`ordenarPorClave: ${nombre}, igual que sort estable`, () => {
    const azar = crearAzar(11);
    for (const n of [0, 1, 2, 3, 17, 64, 100, 1023, 1025, 5000]) {
      const claves = generar(n, azar);
      comprobar(claves, permutacion(n, azar));
      comprobar(claves, Uint16Array.from({ length: n }, (_, i) => i));
    }
  });
}

test('ordenarPorClave: casi ordenado se resuelve por inserción; invertido pasa a mezcla', () => {
  const n = 2000, ascendentes = Float32Array.from({ length: n }, (_, i) => i);
  const identidad = () => Uint16Array.from({ length: n }, (_, i) => i);
  assert.equal(comprobar(ascendentes, identidad()), 0);

  const casi = ascendentes.slice();
  for (let i = 0; i + 1 < n; i += 10) { casi[i] = i + 1; casi[i + 1] = i; }
  assert.equal(comprobar(casi, identidad()), n / 10);

  const invertidos = Float32Array.from({ length: n }, (_, i) => n - i);
  // Inserción directa sola haría n²/2 (unos 2 millones).
  assert.ok(comprobar(invertidos, identidad()) < n * 30);
});

test('ordenarPorClave: solo toca indices[0..n) y exige auxiliar suficiente', () => {
  const claves = Float32Array.of(5, 4, 3, 2, 1), indices = Uint16Array.of(0, 1, 2, 3, 4);
  ordenarPorClave(indices, claves, 3, new Uint16Array(3));
  assert.deepEqual(Array.from(indices), [2, 1, 0, 3, 4]);
  assert.throws(() => ordenarPorClave(indices, claves, 5, new Uint16Array(4)), e => e.codigo === 'ARGUMENTO_INVALIDO');
});

const visibles = lote => { const n = lote.ordenar(); return Array.from(lote.orden.subarray(0, n)); };

test('lote: valida la capacidad', () => {
  for (const capacidad of [0, -1, 1.5, 65536, NaN, '10', undefined]) {
    assert.throws(() => crearLoteSprites({ capacidad }), e => e.codigo === 'ARGUMENTO_INVALIDO', `${capacidad}`);
  }
  const lote = crearLoteSprites({ capacidad: 65535 });
  for (let i = 0; i < 65535; i++) assert.equal(lote.agregar(0, 0, 65535 - i), i);
  assert.equal(lote.agregar(0, 0, 0), -1);
  const ids = visibles(lote);
  assert.equal(ids.length, 65535);
  assert.equal(ids[0], 65534);
  assert.equal(ids[65534], 0);
});

test('lote: valores iniciales, claveY por defecto y lote lleno', () => {
  const lote = crearLoteSprites({ capacidad: 2 });
  const a = lote.agregar(3, 10, 20), b = lote.agregar(4, 1, 2, 99);
  assert.deepEqual([a, b], [0, 1]);
  assert.deepEqual([lote.marco[a], lote.x[a], lote.y[a], lote.claveY[a], lote.escala[a], lote.rotacion[a], lote.tinte[a], lote.banderas[a]],
    [3, 10, 20, 20, 1, 0, 0xffffffff, 1]);
  assert.equal(lote.claveY[b], 99);
  const version = lote.version;
  assert.equal(lote.agregar(0, 0, 0), -1);
  assert.equal(lote.version, version);
  assert.equal(lote.cantidad, 2);
});

test('lote: el id reutilizado no hereda valores; quitar dos veces no duplica el id', () => {
  const lote = crearLoteSprites({ capacidad: 4 });
  const id = lote.agregar(9, 1, 2, 3);
  lote.escala[id] = 5; lote.rotacion[id] = 2; lote.tinte[id] = 0x11223344; lote.banderas[id] = 1 | 2 | 4 | 8;
  assert.equal(lote.quitar(id), true);
  assert.equal(lote.quitar(id), false);
  assert.equal(lote.quitar(-1), false);
  assert.equal(lote.quitar(100), false);
  assert.equal(lote.cantidad, 0);
  assert.equal(lote.agregar(1, 7, 8), id);
  assert.deepEqual([lote.marco[id], lote.x[id], lote.y[id], lote.claveY[id], lote.escala[id], lote.rotacion[id], lote.tinte[id], lote.banderas[id]],
    [1, 7, 8, 8, 1, 0, 0xffffffff, 1]);
  assert.notEqual(lote.agregar(0, 0, 0), id);
});

test('lote: limite, cantidad y version siguen las altas y bajas', () => {
  const lote = crearLoteSprites({ capacidad: 8 });
  for (let i = 0; i < 5; i++) lote.agregar(0, 0, i);
  assert.equal(lote.limite, 5);
  lote.quitar(2);
  assert.equal(lote.limite, 5);
  lote.quitar(4);
  assert.equal(lote.limite, 4);
  lote.quitar(3);
  assert.equal(lote.limite, 2);
  assert.equal(lote.cantidad, 2);
  assert.equal(lote.version, 8);
  lote.ordenar();
  assert.equal(lote.version, 8);
  lote.vaciar();
  assert.deepEqual([lote.cantidad, lote.limite, lote.version], [0, 0, 9]);
  assert.deepEqual(visibles(lote), []);
  assert.equal(lote.agregar(0, 0, 0), 0);
  assert.deepEqual(visibles(lote), [0]);
});

test('lote: ordenar omite ocultos e inactivos y con claves iguales no parpadea', () => {
  const lote = crearLoteSprites({ capacidad: 8 });
  for (let i = 0; i < 4; i++) lote.agregar(0, 0, 10);
  assert.deepEqual(visibles(lote), [0, 1, 2, 3]);
  lote.banderas[1] |= 2;
  lote.banderas[2] = 0;
  assert.deepEqual(visibles(lote), [0, 3]);
  // Los que vuelven se agregan al final del orden anterior.
  lote.banderas[1] = 1;
  lote.banderas[2] = 1;
  assert.deepEqual(visibles(lote), [0, 3, 1, 2]);
  assert.deepEqual(visibles(lote), [0, 3, 1, 2]);
  // Un id quitado y reutilizado antes de ordenar cuenta como nuevo.
  lote.quitar(0);
  assert.equal(lote.agregar(0, 0, 10), 0);
  assert.deepEqual(visibles(lote), [3, 1, 2, 0]);
});

test('lote: altas, bajas, ocultados y cambios de clave mezclados', () => {
  const capacidad = 300, lote = crearLoteSprites({ capacidad }), azar = crearAzar(5), vivos = new Set();
  let anterior = [];
  const visible = id => vivos.has(id) && (lote.banderas[id] & 3) === 1;
  for (let cuadro = 0; cuadro < 400; cuadro++) {
    const nuevos = new Set();
    for (let k = 0; k < 20; k++) {
      const r = azar(), id = Math.floor(azar() * capacidad);
      if (r < 0.35) {
        const alta = lote.agregar(0, 0, Math.floor(azar() * 30));
        if (alta === -1) assert.equal(vivos.size, capacidad);
        else { assert.ok(!vivos.has(alta)); vivos.add(alta); nuevos.add(alta); }
      } else if (r < 0.55) {
        assert.equal(lote.quitar(id), vivos.delete(id));
        nuevos.add(id);
      } else if (r < 0.7) {
        if (vivos.has(id)) lote.banderas[id] ^= 2;
      } else if (vivos.has(id)) lote.claveY[id] = Math.floor(azar() * 30);
    }
    const conservados = anterior.filter(id => visible(id) && !nuevos.has(id));
    const resto = [];
    for (let id = 0; id < capacidad; id++) if (visible(id) && !conservados.includes(id)) resto.push(id);
    const referencia = esperado([...conservados, ...resto], lote.claveY);
    anterior = visibles(lote);
    assert.deepEqual(anterior, referencia, `cuadro ${cuadro}`);
    assert.equal(lote.cantidad, vivos.size);
    assert.equal(lote.limite, vivos.size ? Math.max(...vivos) + 1 : 0);
  }
});

test('sin asignaciones por cuadro: ordenarPorClave (inserción y mezcla) y lote.ordenar', () => {
  const n = 2000, lote = crearLoteSprites({ capacidad: n }), azar = crearAzar(8);
  for (let i = 0; i < n; i++) lote.agregar(0, 0, azar() * 2000);
  lote.ordenar();
  const coherente = i => {
    for (let k = i % 10; k < n; k += 10) lote.claveY[k] += ((k * 7 + i) % 5) - 2;
    lote.ordenar();
  };
  // El medidor tiene un piso de ruido fijo de unos 3 KB por ronda (una función vacía da 16 B con 200 vueltas):
  // hacen falta miles de vueltas para que no tape el umbral.
  const medir = (nombre, fn) => {
    const bytes = bytesPorLlamada(fn, { vueltas: 5000 });
    assert.ok(bytes <= SIN_ASIGNACIONES, `${nombre}: ${bytes} bytes por llamada`);
  };
  medir('coherente', coherente);
  // Invertir el signo de las claves en cada vuelta obliga a pasar por la mezcla.
  const invertido = () => {
    for (let k = 0; k < n; k++) lote.claveY[k] = -lote.claveY[k];
    lote.ordenar();
  };
  medir('invertido', invertido);
});
