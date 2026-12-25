import test from 'node:test';
import assert from 'node:assert/strict';
import { crearRanuras } from '../src/webgl2/ranuras.js';
import { crearAzar } from './ayudas/azar.js';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

const entradaDe = (capa, cx, cy) => (capa * 64 + (cy & 63)) * 64 + (cx & 63);
const clave = (capa, cx, cy) => `${capa},${cx},${cy}`;

/** Ranuras más una GPU simulada: qué hay subido en cada ranura y la copia del directorio por filas sucias. */
function crearBanco(cantidad, capas) {
  const r = crearRanuras({ cantidad, capas });
  const celdas = new Array(cantidad).fill(null);
  const directorio = new Uint16Array(r.directorio.length);
  return {
    r, celdas, directorio,
    /** Sube y confirma las primeras `n` subidas; `chunks` es indice → { capa, cx, cy, version }. */
    subir(chunks, n = r.cantidadSubidas) {
      for (let k = 0; k < n; k++) {
        celdas[r.subidas[k * 2]] = { ...chunks.get(r.subidas[k * 2 + 1]) };
        r.confirmar(k);
      }
      if (r.filaSuciaDesde < r.filaSuciaHasta) {
        directorio.set(r.directorio.subarray(r.filaSuciaDesde * 64, r.filaSuciaHasta * 64), r.filaSuciaDesde * 64);
      }
      r.limpiarSucias();
    },
    /** Lo que vería el shader en una posición: el contenido de la ranura señalada, o null. */
    ver(capa, cx, cy) {
      const v = directorio[entradaDe(capa, cx, cy)];
      return v === 0 ? null : celdas[v - 1];
    },
  };
}

const chunk = (capa, cx, cy, version) => ({ capa, cx, cy, version });

test('valida cantidad y capas', () => {
  for (const opciones of [{ cantidad: 512, capas: 1 }, { cantidad: 256, capas: 0 }, { cantidad: 256, capas: 17 }, { cantidad: 256, capas: 1.5 }]) {
    assert.throws(() => crearRanuras(opciones), e => e.codigo === 'OPCION_INVALIDA');
  }
  for (const cantidad of [256, 1024, 4096]) assert.equal(crearRanuras({ cantidad, capas: 16 }).directorio.length, 16 * 4096);
});

test('un chunk nuevo no se publica hasta confirmarse y después queda listo', () => {
  const b = crearBanco(256, 2), chunks = new Map([[0, chunk(1, -3, -70, 5)]]);
  b.r.iniciarCuadro();
  assert.equal(b.r.pedir(1, -3, -70, 0, 5), 1);
  assert.equal(b.r.cantidadSubidas, 1);
  assert.equal(b.r.directorio[entradaDe(1, -3, -70)], 0);
  b.subir(chunks);
  assert.deepEqual(b.ver(1, -3, -70), chunks.get(0));
  b.r.iniciarCuadro();
  assert.equal(b.r.pedir(1, -3, -70, 0, 5), 0);
  assert.equal(b.r.cantidadSubidas, 0);
  assert.equal(b.r.usadas, 1);
});

test('con versión nueva se sigue viendo la anterior hasta confirmar', () => {
  const b = crearBanco(256, 1), chunks = new Map([[0, chunk(0, 0, 0, 1)]]);
  b.r.iniciarCuadro();
  b.r.pedir(0, 0, 0, 0, 1);
  b.subir(chunks);
  chunks.set(0, chunk(0, 0, 0, 2));
  b.r.iniciarCuadro();
  assert.equal(b.r.pedir(0, 0, 0, 0, 2), 1);
  b.subir(chunks, 0);
  assert.equal(b.ver(0, 0, 0).version, 1);
  b.r.iniciarCuadro();
  assert.equal(b.r.pedir(0, 0, 0, 0, 2), 1);
  b.subir(chunks);
  assert.equal(b.ver(0, 0, 0).version, 2);
});

test('dos chunks a 64 de distancia nunca se muestran uno en lugar del otro', () => {
  const b = crearBanco(256, 1), chunks = new Map([[0, chunk(0, 1, 2, 1)], [1, chunk(0, 65, 2, 2)]]);
  b.r.iniciarCuadro();
  b.r.pedir(0, 1, 2, 0, 1);
  b.subir(chunks);
  // Posición a 64 sin chunk: entrada en 0.
  b.r.iniciarCuadro();
  assert.equal(b.r.pedir(0, 65, 2, -1, 0), 0);
  b.subir(chunks);
  assert.equal(b.ver(0, 65, 2), null);
  // El primero sigue residente: se republica sin subir.
  b.r.iniciarCuadro();
  assert.equal(b.r.pedir(0, 1, 2, 0, 1), 0);
  assert.equal(b.r.cantidadSubidas, 0);
  b.subir(chunks);
  assert.equal(b.ver(0, 1, 2).cx, 1);
  // El de 65 existe pero todavía no se subió: no se ve el de 1.
  b.r.iniciarCuadro();
  assert.equal(b.r.pedir(0, 65, 2, 1, 2), 1);
  b.subir(chunks, 0);
  assert.equal(b.ver(0, 65, 2), null);
});

test('un chunk quitado deja de verse en su posición', () => {
  const b = crearBanco(256, 1), chunks = new Map([[0, chunk(0, 4, 4, 1)]]);
  b.r.iniciarCuadro();
  b.r.pedir(0, 4, 4, 0, 1);
  b.subir(chunks);
  b.r.iniciarCuadro();
  b.r.pedir(0, 4, 4, -1, 0);
  b.subir(chunks);
  assert.equal(b.ver(0, 4, 4), null);
});

test('un índice reciclado con otras coordenadas reutiliza la ranura y borra la entrada vieja', () => {
  const b = crearBanco(256, 2), chunks = new Map([[0, chunk(0, 4, 4, 1)]]);
  b.r.iniciarCuadro();
  b.r.pedir(0, 4, 4, 0, 1);
  b.subir(chunks);
  chunks.set(0, chunk(1, 9, 9, 2));
  b.r.iniciarCuadro();
  assert.equal(b.r.pedir(1, 9, 9, 0, 2), 1);
  assert.equal(b.r.usadas, 1);
  assert.equal(b.r.directorio[entradaDe(0, 4, 4)], 0);
  assert.equal(b.r.directorio[entradaDe(1, 9, 9)], 0);
  b.subir(chunks);
  assert.equal(b.ver(0, 4, 4), null);
  assert.deepEqual(b.ver(1, 9, 9), chunks.get(0));
});

test('más chunks visibles que ranuras: los que sobran dan -1 y entran dos cuadros después de liberarse', () => {
  const b = crearBanco(256, 1), chunks = new Map();
  for (let i = 0; i < 300; i++) chunks.set(i, chunk(0, i % 20, Math.floor(i / 20), i + 1));
  const pedirTodos = (desde, hasta) => {
    b.r.iniciarCuadro();
    const resultados = [];
    for (let i = desde; i < hasta; i++) {
      const c = chunks.get(i);
      resultados.push(b.r.pedir(c.capa, c.cx, c.cy, i, c.version));
    }
    return resultados;
  };
  let res = pedirTodos(0, 300);
  assert.equal(res.filter(v => v === 1).length, 256);
  assert.equal(res.filter(v => v === -1).length, 44);
  b.subir(chunks);
  res = pedirTodos(0, 300);
  assert.equal(res.filter(v => v === 0).length, 256);
  assert.equal(res.filter(v => v === -1).length, 44);
  b.subir(chunks);
  // Cuadro siguiente: lo usado en el anterior todavía no se puede desalojar.
  assert.ok(pedirTodos(256, 300).every(v => v === -1));
  assert.ok(pedirTodos(256, 300).every(v => v === 1));
  assert.equal(b.r.usadas, 256);
  b.subir(chunks);
  for (let i = 256; i < 300; i++) assert.deepEqual(b.ver(0, chunks.get(i).cx, chunks.get(i).cy), chunks.get(i));
});

test('confirmar solo una parte: lo demás se vuelve a pedir', () => {
  const b = crearBanco(256, 1), chunks = new Map();
  for (let i = 0; i < 10; i++) chunks.set(i, chunk(0, i, 0, i + 1));
  const pedirTodos = () => {
    b.r.iniciarCuadro();
    for (let i = 0; i < 10; i++) b.r.pedir(0, i, 0, i, i + 1);
  };
  pedirTodos();
  assert.equal(b.r.cantidadSubidas, 10);
  b.subir(chunks, 4);
  pedirTodos();
  assert.equal(b.r.cantidadSubidas, 6);
  for (let i = 0; i < 10; i++) assert.equal(b.ver(0, i, 0) !== null, i < 4);
});

test('pedir dos veces la misma posición en un cuadro encola una sola vez', () => {
  const r = crearRanuras({ cantidad: 256, capas: 1 });
  r.iniciarCuadro();
  assert.equal(r.pedir(0, 0, 0, 0, 1), 1);
  assert.equal(r.pedir(0, 0, 0, 0, 1), 1);
  assert.equal(r.cantidadSubidas, 1);
});

test('vaciar olvida todo y marca el directorio entero para subir', () => {
  const b = crearBanco(256, 2), chunks = new Map([[0, chunk(0, 0, 0, 1)]]);
  b.r.iniciarCuadro();
  b.r.pedir(0, 0, 0, 0, 1);
  b.subir(chunks);
  b.r.vaciar();
  assert.equal(b.r.usadas, 0);
  assert.equal(b.r.cantidadSubidas, 0);
  assert.ok(b.r.directorio.every(v => v === 0));
  assert.deepEqual([b.r.filaSuciaDesde, b.r.filaSuciaHasta], [0, 128]);
  b.r.iniciarCuadro();
  assert.equal(b.r.pedir(0, 0, 0, 0, 1), 1);
});

test('el índice de chunk puede superar la capacidad inicial', () => {
  const b = crearBanco(256, 1), chunks = new Map([[100000, chunk(0, 7, 7, 3)]]);
  b.r.iniciarCuadro();
  assert.equal(b.r.pedir(0, 7, 7, 100000, 3), 1);
  b.subir(chunks);
  b.r.iniciarCuadro();
  assert.equal(b.r.pedir(0, 7, 7, 100000, 3), 0);
});

for (const [semilla, cantidad] of [[1, 256], [2, 256], [3, 1024]]) {
  test(`simulación de 5.000 cuadros (semilla ${semilla}, ${cantidad} ranuras)`, () => {
    const capas = 3, b = crearBanco(cantidad, capas), azar = crearAzar(semilla);
    const entero = n => Math.floor(azar() * n);
    const mundo = new Map();      // coordenadas → índice
    const chunks = new Map();     // índice → chunk
    const libres = [];
    let siguiente = 0, version = 0, x = 0, y = 0;
    const totales = { listas: 0, encoladas: 0, sinLugar: 0, vacias: 0, recicladas: 0 };

    const crear = (capa, cx, cy) => {
      let i;
      if (libres.length > 0) {
        i = libres.splice(entero(libres.length), 1)[0];
        totales.recicladas++;
      } else i = siguiente++;
      mundo.set(clave(capa, cx, cy), i);
      chunks.set(i, chunk(capa, cx, cy, ++version));
    };
    const quitar = i => {
      const c = chunks.get(i);
      mundo.delete(clave(c.capa, c.cx, c.cy));
      chunks.delete(i);
      libres.push(i);
    };

    for (let cuadro = 0; cuadro < 5000; cuadro++) {
      // Cámara: casi siempre se mueve poco; a veces salta 64 chunks justos o a cualquier lado.
      const salto = azar();
      if (salto < 0.02) x += azar() < 0.5 ? 64 : -64;
      else if (salto < 0.04) y += azar() < 0.5 ? 64 : -64;
      else if (salto < 0.06) { x = entero(200) - 100; y = entero(200) - 100; }
      else if (salto < 0.5) { x += entero(3) - 1; y += entero(3) - 1; }
      // A veces una vista enorme y poblada: más chunks que ranuras.
      const enorme = azar() < 0.02;
      const ancho = enorme ? 20 : 1 + entero(8), alto = enorme ? 12 : 1 + entero(6);
      const visibles = [];
      for (let capa = 0; capa < capas; capa++) {
        for (let cy = y; cy < y + alto; cy++) for (let cx = x; cx < x + ancho; cx++) visibles.push([capa, cx, cy]);
      }

      for (const [capa, cx, cy] of visibles) {
        const i = mundo.get(clave(capa, cx, cy)), al = azar();
        if (i === undefined) { if (al < (enorme ? 0.8 : 0.15)) crear(capa, cx, cy); }
        else if (al < 0.02) quitar(i);
        else if (al < 0.05) chunks.get(i).version = ++version;
      }
      // Cambios fuera de la vista: liberan índices que después se reciclan en otras coordenadas.
      if (chunks.size > 0) for (let n = 0; n < 5; n++) { const i = entero(siguiente); if (chunks.has(i)) quitar(i); }

      b.r.iniciarCuadro();
      const resultados = visibles.map(([capa, cx, cy]) => {
        const i = mundo.get(clave(capa, cx, cy));
        return i === undefined ? b.r.pedir(capa, cx, cy, -1, 0) : b.r.pedir(capa, cx, cy, i, chunks.get(i).version);
      });
      const encolados = new Set();
      for (let k = 0; k < b.r.cantidadSubidas; k++) encolados.add(b.r.subidas[k * 2 + 1]);
      b.subir(chunks, azar() < 0.5 ? b.r.cantidadSubidas : entero(b.r.cantidadSubidas + 1));

      visibles.forEach(([capa, cx, cy], n) => {
        const donde = `cuadro ${cuadro}, ${clave(capa, cx, cy)}`;
        const i = mundo.get(clave(capa, cx, cy)), visto = b.ver(capa, cx, cy), res = resultados[n];
        if (i === undefined) {
          totales.vacias++;
          assert.equal(b.directorio[entradaDe(capa, cx, cy)], 0, donde);
          return;
        }
        // Se vea lo que se vea, es de estas coordenadas (posiblemente una versión anterior).
        if (visto !== null) assert.equal(clave(visto.capa, visto.cx, visto.cy), clave(capa, cx, cy), donde);
        if (res === 0) {
          totales.listas++;
          assert.deepEqual(visto, chunks.get(i), donde);
        } else if (res === 1) {
          totales.encoladas++;
          assert.ok(encolados.has(i), donde);
        } else {
          totales.sinLugar++;
          assert.equal(res, -1, donde);
        }
      });

      assert.deepEqual(b.directorio, b.r.directorio, `cuadro ${cuadro}: filas sucias incompletas`);
      // Invariante global, también fuera de la vista: cada entrada señala contenido de su posición toroidal.
      if (cuadro % 50 === 0) {
        b.directorio.forEach((v, entrada) => {
          if (v === 0) return;
          const c = b.celdas[v - 1];
          assert.equal(entradaDe(c.capa, c.cx, c.cy), entrada, `cuadro ${cuadro}`);
        });
      }
    }
    for (const [nombre, total] of Object.entries(totales)) {
      if (nombre !== 'sinLugar' || cantidad === 256) assert.ok(total > 0, `la simulación no ejercitó "${nombre}"`);
    }
  });
}

test('un cuadro no asigna memoria', () => {
  const r = crearRanuras({ cantidad: 256, capas: 4 });
  const cuadro = i => {
    r.iniciarCuadro();
    for (let capa = 0; capa < 4; capa++) {
      for (let c = 0; c < 24; c++) r.pedir(capa, ((i >> 6) & 1023) + (c & 3), c >> 2, c === 0 ? -1 : c + capa * 24, 1);
    }
    for (let k = 0; k < r.cantidadSubidas; k++) r.confirmar(k);
    r.limpiarSucias();
  };
  assert.ok(bytesPorLlamada(cuadro) < SIN_ASIGNACIONES);
  // Con desalojo y sin lugar: más chunks que ranuras.
  const lleno = i => {
    r.iniciarCuadro();
    for (let c = 0; c < 400; c++) r.pedir(0, c & 31, c >> 5, ((i & 3) * 100 + c) % 600, 1);
  };
  assert.ok(bytesPorLlamada(lleno, { vueltas: 2000 }) < SIN_ASIGNACIONES);
});
