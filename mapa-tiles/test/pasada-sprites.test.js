import test from 'node:test';
import assert from 'node:assert/strict';
import { crearCamara, crearMapa } from '@greenborn/mapa-tiles';
import { isometrica, ortogonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearAtlas, planificarAtlas } from '@greenborn/mapa-tiles/atlas';
import { crearAnimador } from '@greenborn/mapa-tiles/animaciones';
import { crearLoteSprites, pasadaSprites } from '@greenborn/mapa-tiles/sprites';
import { crearRenderizadorWebGL2 } from '@greenborn/mapa-tiles/webgl2';
import { VOLTEO_D, VOLTEO_H } from '../src/nucleo/constantes.js';
import { crearGLFalso } from './ayudas/gl-falso.js';
import { bytesPorLlamada, SIN_ASIGNACIONES } from './ayudas/memoria.js';

const codigo = c => e => e.codigo === c;
const SPRITE = 9;   // primer marco después de los 8 tiles

/** 8 tiles de 64 x 64 y un sprite de 20 x 40 con el apoyo en el centro de la base. */
function atlasDePrueba({ animaciones = [] } = {}) {
  const plan = planificarAtlas({ anchoTile: 64, altoTile: 64, cantidad: 8 });
  const marcos = new Float32Array(10 * 8);
  for (let id = 1; id <= 8; id++) marcos.set([0, 0, 64, 64, 0, 0, -64, 0], id * 8);
  marcos.set([0, 0, 20, 40, 0, -10, -40, 0], SPRITE * 8);
  return crearAtlas({
    plan, paginas: [{ width: plan.anchoPagina, height: plan.altoPagina }], cantidad: 8,
    anchoTile: 64, altoTile: 64, animaciones, marcos, opacos: new Uint8Array(8192),
  });
}

/** Lienzo de 320 x 240 con la vista en (-160, -120). */
function armar({ proyeccion = isometrica({ anchoTile: 64, altoTile: 32 }), capaOrdenada = true, capacidad = 8, atlas = atlasDePrueba(), animador = null, preparar = () => {} } = {}) {
  const falso = crearGLFalso();
  falso.gl.drawingBufferWidth = 320;
  falso.gl.drawingBufferHeight = 240;
  const oyentes = new Map();
  const lienzo = {
    width: 320, height: 240, getContext: () => falso.gl,
    addEventListener: (n, f) => oyentes.set(n, f), removeEventListener: n => oyentes.delete(n),
    emitir: n => oyentes.get(n)?.({ preventDefault() {} }),
  };
  const mapa = crearMapa({ proyeccion });
  const capa = mapa.agregarCapa({ nombre: 'altos', ordenada: true });
  const camara = crearCamara({ x: 0, y: 0 });
  camara.fijarMedidas(320, 240, 1);
  const lote = crearLoteSprites({ capacidad });
  preparar({ mapa, capa, lote });
  const pasada = pasadaSprites({ lote, atlas, orden: 0.5, capaOrdenada: capaOrdenada ? capa : null });
  const r = crearRenderizadorWebGL2({ lienzo, mapa, camara, atlas, animador, pasadas: [pasada] });
  return { falso, lienzo, mapa, capa, camara, lote, pasada, r, atlas };
}

/** Registros del último bufferSubData. */
function instancias(falso) {
  const [, desplazamiento, datos, desde, largo] = falso.de('bufferSubData').at(-1);
  assert.deepEqual([desplazamiento, desde], [0, 0]);
  const vista = new DataView(datos.buffer, 0, largo);
  return Array.from({ length: largo / 24 }, (_, i) => {
    const b = i * 24;
    return {
      x: vista.getFloat32(b, true), y: vista.getFloat32(b + 4, true),
      marco: vista.getUint16(b + 8, true), banderas: vista.getUint16(b + 10, true),
      escala: vista.getFloat32(b + 12, true), rotacion: vista.getFloat32(b + 16, true),
      tinte: vista.getUint32(b + 20, true),
    };
  });
}

const registro = (x, y, marco, { banderas = 0, escala = 1, rotacion = 0, tinte = 0xffffffff } = {}) =>
  ({ x, y, marco, banderas, escala, rotacion, tinte });

const casoIsometrico = ({ mapa, lote }) => {
  mapa.fijarCelda(0, 0, 0, 1);                        // base de la celda en y = 32
  mapa.fijarCelda(0, 1, 0, 2 | VOLTEO_H | VOLTEO_D);  // base 48
  mapa.fijarCelda(0, 1, 1, 3);                        // base 64
  lote.agregar(SPRITE, 0, 100);                       // delante de todo
  lote.agregar(SPRITE, 5, 10);                        // detrás de todo
  lote.agregar(SPRITE, -5, 48);                       // empata con el tile 2: va después
};

// Va primero: después de usar varias proyecciones en el mismo proceso las llamadas a `proyeccion` dejan de ser
// monomórficas y V8 reserva los números que se pasan por argumento. Un juego usa una sola.
test('no asigna memoria por cuadro, con sprites en movimiento y capa ordenada', () => {
  // GL sin registro de llamadas: el falso asigna memoria en cada una.
  const nada = () => {};
  const gl = new Proxy({}, { get: (_, nombre) => nombre });
  const funciones = ['uniform1i', 'uniform1f', 'uniform2f', 'enableVertexAttribArray', 'vertexAttribDivisor', 'vertexAttribPointer',
    'vertexAttribIPointer', 'bufferData', 'bufferSubData', 'drawArraysInstanced'];
  const liso = Object.fromEntries(funciones.map(n => [n, nada]));
  Object.assign(liso, {
    createBuffer: () => ({}), createVertexArray: () => ({}), ARRAY_BUFFER: gl.ARRAY_BUFFER, TEXTURE_2D: gl.TEXTURE_2D,
    TEXTURE_2D_ARRAY: gl.TEXTURE_2D_ARRAY,
  });
  const estado = { usar: nada, vao: nada, buffer: nada, enlazar: nada, mezcla: nada };
  const atlas = atlasDePrueba(), gpu = { textura: {}, texturaMarcos: {} };
  const motor = {
    gl: liso, estado, atlasGpu: () => gpu,
    programas: { registrar: nada, obtener: () => ({ programa: {}, u: {} }) },
  };
  const mapa = crearMapa({ proyeccion: isometrica({ anchoTile: 64, altoTile: 32 }) });
  const capa = mapa.agregarCapa({ nombre: 'altos', ordenada: true });
  mapa.rellenar(0, -16, -16, 32, 32, 1);
  const camara = crearCamara({});
  camara.fijarMedidas(320, 240, 1);
  const lote = crearLoteSprites({ capacidad: 1000 });
  for (let i = 0; i < 1000; i++) lote.agregar(SPRITE, (i * 37) % 320 - 160, (i * 53) % 240 - 120);
  const pasada = pasadaSprites({ lote, atlas, orden: 0, capaOrdenada: capa });
  pasada.iniciar(motor);
  const cuadro = { motor, mapa, camara, atlas, animador: null, ahora: 0, ancho: 320, alto: 240, escala: 1, metricas: { dibujos: 0, instancias: 0 } };
  const bytes = bytesPorLlamada(i => {
    const id = i % 1000;
    lote.y[id] = lote.claveY[id] = (i % 200) - 100;
    lote.version++;
    pasada.dibujar(cuadro);
  }, { vueltas: 3000 });
  assert.ok(bytes < SIN_ASIGNACIONES, `${bytes} bytes por cuadro`);
});

test('isométrico: 3 tiles y 3 sprites intercalados por profundidad, contenido exacto y un solo draw', () => {
  const { falso, r } = armar({ preparar: casoIsometrico });
  falso.vaciar();
  r.dibujar(0);
  // Celda (tx, ty): esquina ((tx - ty - 1) * 32, (tx + ty) * 16); imagen de 64 x 64 apoyada en la base (y - 32).
  // El apoyo de un tile es la esquina inferior izquierda; el origen de la vista es (-160, -120).
  assert.deepEqual(instancias(falso), [
    registro(165, 130, SPRITE),
    registro(128, 152, 1),
    registro(160, 168, 2, { banderas: 4 | 16 }),
    registro(155, 168, SPRITE),
    registro(128, 184, 3),
    registro(160, 220, SPRITE),
  ]);
  assert.equal(falso.contar('drawArraysInstanced'), 1);
  assert.deepEqual(falso.de('drawArraysInstanced')[0], ['TRIANGLE_STRIP', 0, 4, 6]);
  assert.equal(falso.contar('bufferSubData'), 1);
  assert.equal(r.metricas.dibujos, 1);
  assert.equal(r.metricas.instancias, 6);
});

test('el atributo de cada campo sigue el registro de 24 bytes, en tres VAO', () => {
  const { falso } = armar();
  assert.equal(falso.contar('createBuffer'), 3);
  const flotantes = falso.de('vertexAttribPointer').slice(0, 4).map(a => [a[0], a[1], a[2], a[4], a[5]]);
  assert.deepEqual(flotantes, [[0, 2, 'FLOAT', 24, 0], [2, 1, 'FLOAT', 24, 12], [3, 1, 'FLOAT', 24, 16], [4, 4, 'UNSIGNED_BYTE', 24, 20]]);
  assert.deepEqual(falso.de('vertexAttribIPointer')[0], [1, 2, 'UNSIGNED_SHORT', 24, 8]);
});

test('sin cambios no hay subidas; cada cambio arma de nuevo y rota de buffer', () => {
  const { falso, r, mapa, camara, lote } = armar({ preparar: casoIsometrico });
  r.dibujar(0);
  falso.vaciar();
  r.dibujar(16);
  assert.equal(falso.contar('bufferSubData'), 0);
  assert.equal(falso.contar('drawArraysInstanced'), 1);
  const usados = [];
  const cambios = [
    () => { lote.x[0] += 1; lote.version++; },
    () => camara.mover(4, 0),
    () => mapa.fijarCelda(0, 0, 0, 4),
  ];
  for (const cambiar of cambios) {
    cambiar();
    falso.vaciar();
    r.dibujar(32);
    assert.equal(falso.contar('bufferSubData'), 1);
    usados.push(falso.de('bindBuffer').filter(a => a[0] === 'ARRAY_BUFFER').at(-1)[1].serie);
  }
  assert.equal(new Set(usados).size, 3);
});

test('un sprite parcialmente afuera se dibuja; fuera del todo u oculto, no', () => {
  const { falso, r, lote } = armar({
    capaOrdenada: false,
    preparar: ({ lote }) => {
      lote.agregar(SPRITE, -169, 0);    // asoma 1 px por la izquierda
      lote.agregar(SPRITE, -170, 0);    // toca el borde: afuera
      lote.agregar(SPRITE, 0, -120);    // apoyado en el borde superior: afuera
      lote.agregar(SPRITE, 0, 159);     // asoma 1 px por abajo
      lote.agregar(SPRITE, 0, 0);       // oculto
      lote.banderas[4] |= 2;
      lote.agregar(0, 0, 0);            // marco vacío
    },
  });
  falso.vaciar();
  r.dibujar(0);
  assert.deepEqual(instancias(falso).map(i => [i.x, i.y]), [[-9, 120], [160, 279]]);
  lote.vaciar();
  falso.vaciar();
  r.dibujar(16);
  assert.equal(falso.contar('drawArraysInstanced'), 0);
  assert.equal(falso.contar('bufferSubData'), 0);
});

test('con rotación o escala el recorte usa el tamaño girado o escalado', () => {
  const { falso, r } = armar({
    capaOrdenada: false,
    preparar: ({ lote }) => {
      const girado = lote.agregar(SPRITE, -200, 0);   // derecho quedaría afuera; el radio es de unos 41 px
      lote.rotacion[girado] = Math.PI / 2;
      const escalado = lote.agregar(SPRITE, -175, 0);
      lote.escala[escalado] = 2;
      lote.tinte[escalado] = 0x80ff0000;
      lote.banderas[escalado] |= 4 | 8;
    },
  });
  falso.vaciar();
  r.dibujar(0);
  const [girado, escalado] = instancias(falso);
  assert.equal(girado.rotacion, Math.fround(Math.PI / 2));
  assert.deepEqual(escalado, registro(-15, 120, SPRITE, { banderas: 12, escala: 2, tinte: 0x80ff0000 }));
});

test('capacidad llena: entran todos los sprites más los tiles y el buffer crece', () => {
  const { falso, r, lote } = armar({
    capacidad: 2,
    preparar: ({ mapa, lote }) => {
      mapa.rellenar(0, -8, -8, 16, 16, 1);
      lote.agregar(SPRITE, 0, 0);
      lote.agregar(SPRITE, 10, 10);
      assert.equal(lote.agregar(SPRITE, 0, 0), -1);
    },
  });
  falso.vaciar();
  r.dibujar(0);
  const salida = instancias(falso);
  assert.equal(salida.filter(i => i.marco === SPRITE).length, 2);
  assert.ok(salida.length > 30);
  const [, bytes] = falso.de('bufferData')[0];
  assert.ok(bytes >= salida.length * 24);
  assert.equal(bytes % (2 * 24), 0);
});

test('capa ordenada: tinte y opacidad de la capa, animación y visibilidad', () => {
  const atlas = atlasDePrueba({ animaciones: [{ id: 1, cuadros: [{ id: 1, ms: 100 }, { id: 5, ms: 100 }] }] });
  const animador = crearAnimador({ atlas });
  const { falso, r, mapa, capa } = armar({
    atlas, animador, proyeccion: ortogonal({ anchoTile: 64, altoTile: 64 }),
    preparar: ({ mapa, capa }) => {
      mapa.fijarCelda(0, 0, 0, 1);
      capa.opacidad = 0.5;
      capa.tinte = 0x102030;
    },
  });
  falso.vaciar();
  r.dibujar(0);
  assert.deepEqual(instancias(falso), [registro(160, 184, 1, { tinte: 0x80302010 })]);
  falso.vaciar();
  r.dibujar(150);
  assert.equal(instancias(falso)[0].marco, 5);
  capa.visible = false;
  mapa.version++;
  falso.vaciar();
  r.dibujar(150);
  assert.equal(falso.contar('drawArraysInstanced'), 0);
});

test('perder el contexto recrea los recursos y destruir los libera', () => {
  const { falso, lienzo, r } = armar({ preparar: casoIsometrico });
  r.dibujar(0);
  lienzo.emitir('webglcontextlost');
  falso.vaciar();
  lienzo.emitir('webglcontextrestored');
  r.dibujar(16);
  assert.equal(falso.contar('createBuffer'), 3);
  assert.equal(instancias(falso).length, 6);
  falso.vaciar();
  r.destruir();
  assert.equal(falso.contar('deleteBuffer'), 3);
  assert.ok(falso.contar('deleteVertexArray') >= 3);
});

test('rechaza opciones inválidas', () => {
  const atlas = atlasDePrueba(), lote = crearLoteSprites({ capacidad: 1 });
  const mapa = crearMapa({ proyeccion: ortogonal({ anchoTile: 64, altoTile: 64 }) });
  const comun = mapa.agregarCapa({ nombre: 'a' });
  const ajena = mapa.agregarCapa({ nombre: 'b', ordenada: true, atlas: atlasDePrueba() });
  for (const opciones of [
    { atlas, orden: 0 }, { lote, orden: 0 }, { lote, atlas }, { lote, atlas, orden: 0, capaOrdenada: comun },
    { lote, atlas, orden: 0, capaOrdenada: ajena },
  ]) assert.throws(() => pasadaSprites(opciones), codigo('OPCION_INVALIDA'));
});
