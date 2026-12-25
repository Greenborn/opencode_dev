import test from 'node:test';
import assert from 'node:assert/strict';
import { crearCamara, crearMapa } from '@greenborn/mapa-tiles';
import { ortogonal, isometrica, hexagonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearAtlas, planificarAtlas } from '@greenborn/mapa-tiles/atlas';
import { crearCampoLuz, pasadaLuz } from '@greenborn/mapa-tiles/luz';
import { crearRenderizadorWebGL2 } from '@greenborn/mapa-tiles/webgl2';
import { crearEstadoGL } from '../src/webgl2/estado.js';
import { crearProgramas } from '../src/webgl2/programas.js';
import { crearGLFalso } from './ayudas/gl-falso.js';

const codigo = c => e => e.codigo === c;
const ORTO = ortogonal({ anchoTile: 32, altoTile: 32 });
const ISO = isometrica({ anchoTile: 64, altoTile: 32 });
const HEX = hexagonal({ anchoTile: 32, altoTile: 32, lado: 16 });

function atlasDePrueba() {
  const plan = planificarAtlas({ anchoTile: 32, altoTile: 32, cantidad: 8, nivelesMip: 0 });
  return crearAtlas({
    plan, paginas: [{ width: plan.anchoPagina, height: plan.altoPagina }], cantidad: 8, anchoTile: 32, altoTile: 32,
    animaciones: [], opacos: new Uint8Array(8192), recomponer: null,
  });
}

/** Pasada iniciada con un motor mínimo sobre el GL falso. */
function armar({ proyeccion = ORTO, camara: opciones = {}, lado = 64, ...resto } = {}) {
  const falso = crearGLFalso();
  const { gl } = falso;
  const estado = crearEstadoGL(gl);
  const atlas = atlasDePrueba();
  const motor = { gl, estado, programas: crearProgramas(gl), atlasGpu: a => ({ atlas: a, textura: 'ATLAS' }) };
  const camara = crearCamara({ x: 0, y: 0, ...opciones });
  camara.fijarMedidas(320, 240, 1);
  const campo = crearCampoLuz({ lado });
  const pasada = pasadaLuz({ campo, orden: 10, ...resto });
  const metricas = { dibujos: 0, instancias: 0, bytesGpu: 0 };
  const cuadro = { motor, mapa: { proyeccion }, camara, atlas, ancho: 320, alto: 240, escala: camara.zoom, metricas };
  pasada.iniciar(motor);
  return { falso, pasada, campo, camara, cuadro, metricas, motor };
}

const uniforme = (falso, funcion, nombre) => falso.de(funcion).findLast(a => a[0].uniform === nombre).slice(1);

test('rechaza opciones inválidas', () => {
  const campo = crearCampoLuz({ lado: 64 });
  for (const opciones of [
    { orden: 1 }, { campo }, { campo, orden: 1, modo: 'otro' }, { campo, orden: 1, color: -1 },
    { campo, orden: 1, luzExplorado: 2 }, { campo, orden: 1, modo: 'tile' }, { campo, orden: 1, modo: 'tile', idForma: 0 },
  ]) assert.throws(() => pasadaLuz(opciones), codigo('OPCION_INVALIDA'));
});

test('textura RG8 de lado x lado, LINEAR y REPEAT', () => {
  const { falso } = armar();
  assert.deepEqual(falso.de('texStorage2D'), [['TEXTURE_2D', 1, 'RG8', 64, 64]]);
  const parametros = falso.de('texParameteri').map(a => a[2]);
  assert.deepEqual(parametros, ['LINEAR', 'LINEAR', 'REPEAT', 'REPEAT']);
});

test('suave: un draw call, mezcla y salida sin lecturas repetidas', () => {
  const { falso, pasada, cuadro, metricas } = armar();
  pasada.dibujar(cuadro);
  assert.deepEqual(falso.de('drawArrays'), [['TRIANGLES', 0, 3]]);
  assert.equal(falso.contar('drawArraysInstanced'), 0);
  assert.equal(metricas.dibujos, 1);
  assert.equal(metricas.bytesGpu, 64 * 64 * 2);
  assert.deepEqual(falso.de('blendFunc'), [['ONE', 'ONE_MINUS_SRC_ALPHA']]);
  const fragmento = falso.de('shaderSource')[1][1];
  assert.equal(fragmento.match(/texture\(/g).length, 1);
});

test('solo se suben las filas sucias, y nada si no cambió', () => {
  const { falso, pasada, cuadro, campo } = armar();
  pasada.dibujar(cuadro);
  let subida = falso.de('texSubImage2D')[0];
  assert.deepEqual(subida.slice(2, 6), [0, 0, 64, 64]);
  assert.ok(campo.filaDesde >= campo.filaHasta);
  falso.vaciar();
  pasada.dibujar(cuadro);
  assert.equal(falso.contar('texSubImage2D'), 0);
  assert.equal(cuadro.metricas.bytesGpu, 64 * 64 * 2);
  campo.sumar(3, 5, 200);
  falso.vaciar();
  pasada.dibujar(cuadro);
  subida = falso.de('texSubImage2D')[0];
  assert.deepEqual(subida.slice(2, 8), [0, 5, 64, 1, 'RG', 'UNSIGNED_BYTE']);
  assert.equal(subida[9], 5 * 64 * 2);
});

/** Repite la cuenta del vertex shader: tile continuo que le toca al píxel (px, py). */
function tileDelPixel(falso, campo, px, py) {
  const [ox, oy] = uniforme(falso, 'uniform2f', 'uOrigen');
  const [ax, ay, bx, by] = uniforme(falso, 'uniform4f', 'uEjes');
  const u = px / 320, v = py / 240;
  return [ox + u * ax + v * bx + campo.x0 + campo.lado / 2, oy + u * ay + v * by + campo.y0 + campo.lado / 2];
}

test('suave: la transformación afín coincide con la proyección, también lejos del origen', () => {
  for (const proyeccion of [ORTO, ISO]) {
    const x = 40_000_123, y = 7_000_051;
    const { falso, pasada, cuadro, campo, camara } = armar({ proyeccion, camara: { x, y, zoom: 2, pixelPerfecto: false } });
    const tile = new Int32Array(2), mundo = new Float64Array(2);
    proyeccion.mundoATile(x, y, tile);
    campo.centrar(tile[0], tile[1]);
    pasada.dibujar(cuadro);
    for (const [px, py] of [[1, 1], [319, 1], [160, 121], [77, 201]]) {
      camara.pantallaAMundo(px, py, mundo);
      proyeccion.mundoATile(mundo[0], mundo[1], tile);
      const [tx, ty] = tileDelPixel(falso, campo, px, py);
      assert.deepEqual([Math.floor(tx), Math.floor(ty)], [...tile], `${proyeccion.nombre} ${px},${py}`);
    }
    // Valores chicos: caben en float sin perder precisión.
    for (const v of uniforme(falso, 'uniform2f', 'uOrigen')) assert.ok(Math.abs(v) < 1000);
    const [cx, cy] = uniforme(falso, 'uniform4f', 'uVentana');
    assert.deepEqual([cx, cy], [(campo.x0 + 32) & 63, (campo.y0 + 32) & 63]);
  }
});

test('suave con una proyección no afín lanza OPCION_INVALIDA', () => {
  const { pasada, cuadro } = armar({ proyeccion: HEX });
  assert.throws(() => pasada.dibujar(cuadro), codigo('OPCION_INVALIDA'));
});

test('tile: un draw instanciado con el recorrido de la proyección, sin leer celdas', () => {
  for (const proyeccion of [ORTO, ISO, HEX]) {
    const { falso, pasada, cuadro, metricas } = armar({ proyeccion, modo: 'tile', idForma: 6 });
    pasada.dibujar(cuadro);
    const [dibujo] = falso.de('drawArraysInstanced');
    assert.equal(falso.contar('drawArraysInstanced'), 1);
    assert.equal(falso.contar('drawArrays'), 0);
    const [ox, oy, columnas] = uniforme(falso, 'uniform3i', 'uRecorrido');
    assert.ok(Number.isInteger(ox) && Number.isInteger(oy) && columnas > 0);
    assert.equal(dibujo[3] % columnas, 0);
    assert.equal(metricas.instancias, dibujo[3]);
    const vertice = falso.de('shaderSource')[0][1];
    assert.match(vertice, new RegExp(`#define RECORRIDO ${proyeccion.recorrido}\n`));
    assert.doesNotMatch(vertice, /usampler2D|uCeldas/);
    // id 6: columna y fila del plan del atlas.
    const plan = cuadro.atlas.plan, n = 5;
    const forma = uniforme(falso, 'uniform4f', 'uForma');
    assert.equal(forma[0], (n % (1 << plan.bitsColumnas)) * plan.pasoX);
    assert.equal(forma[1], ((n >> plan.bitsColumnas) % (1 << plan.bitsFilas)) * plan.pasoY);
  }
});

test('tile: idForma fuera del atlas', () => {
  const { pasada, cuadro } = armar({ modo: 'tile', idForma: 9 });
  assert.throws(() => pasada.dibujar(cuadro), codigo('OPCION_INVALIDA'));
});

test('perder no llama a gl; al reiniciar sube todo; destruir borra los recursos', () => {
  const { falso, pasada, cuadro, motor } = armar();
  pasada.dibujar(cuadro);
  falso.vaciar();
  pasada.perder();
  pasada.dibujar(cuadro);
  assert.equal(falso.llamadas.length, 0);
  motor.estado.reiniciar();
  motor.programas.olvidar();
  pasada.iniciar(motor);
  pasada.dibujar(cuadro);
  assert.deepEqual(falso.de('texSubImage2D')[0].slice(2, 6), [0, 0, 64, 64]);
  pasada.destruir();
  assert.equal(falso.contar('deleteTexture'), 1);
  assert.equal(falso.contar('deleteVertexArray'), 1);
});

test('con el renderizador: la luz va después de las capas y no sube nada en un cuadro quieto', () => {
  const falso = crearGLFalso();
  falso.gl.drawingBufferWidth = 320;
  falso.gl.drawingBufferHeight = 240;
  const mapa = crearMapa({ proyeccion: ORTO });
  mapa.agregarCapa({ nombre: 'suelo' });
  mapa.rellenar(0, 0, 0, 32, 32, 1);
  const camara = crearCamara({ x: 160, y: 120 });
  camara.fijarMedidas(320, 240, 1);
  const campo = crearCampoLuz({ lado: 64 });
  const lienzo = { getContext: () => falso.gl };
  const r = crearRenderizadorWebGL2({ lienzo, mapa, camara, atlas: atlasDePrueba(), pasadas: [pasadaLuz({ campo, orden: 100 })] });
  falso.vaciar();
  r.dibujar(0);
  const dibujos = falso.llamadas.filter(l => l.nombre.startsWith('drawArrays')).map(l => l.nombre);
  assert.deepEqual(dibujos, ['drawArraysInstanced', 'drawArrays']);
  assert.equal(r.metricas.dibujos, 2);
  falso.vaciar();
  r.dibujar(16);
  assert.equal(falso.llamadas.filter(l => /^texSubImage|^bufferData/.test(l.nombre)).length, 0);
  r.destruir();
});
