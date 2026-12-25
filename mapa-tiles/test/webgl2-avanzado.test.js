import test from 'node:test';
import assert from 'node:assert/strict';
import { crearCamara, crearMapa } from '@greenborn/mapa-tiles';
import { ortogonal, isometrica, hexagonal } from '@greenborn/mapa-tiles/proyecciones';
import { crearAtlas, planificarAtlas } from '@greenborn/mapa-tiles/atlas';
import { crearAnimador } from '@greenborn/mapa-tiles/animaciones';
import { crearRenderizadorWebGL2, pasadaImagen } from '@greenborn/mapa-tiles/webgl2';
import { crearGLFalso } from './ayudas/gl-falso.js';

const codigo = c => e => e.codigo === c;
const chunksSubidos = falso => falso.de('texSubImage2D').filter(a => a[4] === 32 && a[5] === 32);
const uniforms = (falso, tipo, nombre) => falso.de(tipo).filter(a => a[0].uniform === nombre).map(a => a.slice(1));

/** Tile 1 opaco, tile 2 transparente. */
function atlasDePrueba({ animaciones = [], altoTile = 32 } = {}) {
  const plan = planificarAtlas({ anchoTile: 32, altoTile, cantidad: 8, nivelesMip: 0 });
  const opacos = new Uint8Array(8192);
  opacos[1] = 1;
  return crearAtlas({
    plan, paginas: [{ width: plan.anchoPagina, height: plan.altoPagina }], cantidad: 8, anchoTile: 32, altoTile, animaciones, opacos,
  });
}

function armar({ capas = 2, proyeccion = ortogonal({ anchoTile: 32, altoTile: 32 }), atlas = atlasDePrueba(), opciones = {}, zoom = 1, dpr = 1 } = {}) {
  const falso = crearGLFalso();
  falso.gl.drawingBufferWidth = 320;
  falso.gl.drawingBufferHeight = 240;
  const mapa = crearMapa({ proyeccion });
  for (let c = 0; c < capas; c++) {
    mapa.agregarCapa({ nombre: `capa${c}` });
    mapa.rellenar(c, 0, 0, 32, 32, 1);
  }
  const camara = crearCamara({ x: 512, y: 512 });
  camara.fijarMedidas(320 / dpr, 240 / dpr, dpr);
  camara.zoom = zoom;
  const r = crearRenderizadorWebGL2({ gl: falso.gl, lienzo: { width: 320, height: 240 }, mapa, camara, atlas, ...opciones });
  return { falso, mapa, camara, r };
}

/** Dibuja un cuadro y devuelve la ruta: cuántas llamadas de cada tipo. */
function cuadro({ falso, r }) {
  falso.vaciar();
  r.dibujar(0);
  return { instancias: falso.contar('drawArraysInstanced'), campo: falso.contar('drawArrays'), ruta: r.metricas.ruta };
}

/** Entradas del directorio distintas de cero, por capa, según las subidas hechas hasta ahora. */
function espiarDirectorio(falso) {
  const copia = new Uint16Array(64 * 64 * 16);
  let leidas = 0;
  return capa => {
    for (const { nombre, args } of falso.llamadas.slice(leidas)) {
      if (nombre === 'texSubImage2D' && args[4] === 64) copia.set(args[8].subarray(args[9], args[9] + args[5] * 64), args[3] * 64);
    }
    leidas = falso.llamadas.length;
    return copia.subarray(capa * 4096, (capa + 1) * 4096).reduce((n, v) => n + (v !== 0), 0);
  };
}

test('auto: usa el campo solo si el tile mide menos de 12 px de dispositivo', () => {
  assert.deepEqual(cuadro(armar({ zoom: 12 / 32 })), { instancias: 2, campo: 0, ruta: 'instancias' });
  assert.deepEqual(cuadro(armar({ zoom: 11.9 / 32 })), { instancias: 0, campo: 2, ruta: 'campo' });
  // El dpr cuenta: 8 px CSS son 16 px de dispositivo.
  assert.deepEqual(cuadro(armar({ zoom: 0.25, dpr: 2 })), { instancias: 2, campo: 0, ruta: 'instancias' });
});

test('al cambiar el zoom cambia de ruta sin subir chunks y con el mismo origen', () => {
  const escena = armar({ capas: 1, zoom: 0.25 });
  cuadro(escena);
  const d = uniforms(escena.falso, 'uniform4f', 'uCampo')[0];
  const otra = armar({ capas: 1, zoom: 0.25, opciones: { ruta: 'instancias' } });
  cuadro(otra);
  assert.deepEqual(uniforms(otra.falso, 'uniform4f', 'uVista')[0].slice(0, 2), d.slice(0, 2));
  assert.deepEqual(d.slice(2), [4, 240]);
});

test('ruta forzada: instancias nunca usa campo; campo lo usa con cualquier tamaño', () => {
  assert.deepEqual(cuadro(armar({ zoom: 0.1, opciones: { ruta: 'instancias' } })), { instancias: 2, campo: 0, ruta: 'instancias' });
  const escena = armar({ zoom: 2, opciones: { ruta: 'campo' } });
  assert.deepEqual(cuadro(escena), { instancias: 0, campo: 2, ruta: 'campo' });
  assert.deepEqual(escena.falso.de('drawArrays')[0], ['TRIANGLES', 0, 3]);
});

test('el campo no sirve para proyecciones no rectas ni imágenes distintas de la celda', () => {
  for (const proyeccion of [isometrica({ anchoTile: 64, altoTile: 32 }), hexagonal({ anchoTile: 32, altoTile: 32, lado: 16, eje: 'y' })]) {
    assert.throws(() => armar({ proyeccion, opciones: { ruta: 'campo' } }), codigo('OPCION_INVALIDA'));
    assert.equal(cuadro(armar({ proyeccion, zoom: 0.1, capas: 1 })).campo, 0);
  }
  assert.deepEqual(cuadro(armar({ atlas: atlasDePrueba({ altoTile: 64 }), zoom: 0.25 })), { instancias: 2, campo: 0, ruta: 'instancias' });
});

test('campo: usa la variante animada y compila cada variante una sola vez', () => {
  const atlas = atlasDePrueba({ animaciones: [{ id: 2, cuadros: [{ id: 2, ms: 100 }, { id: 3, ms: 100 }] }] });
  const escena = armar({ capas: 1, atlas, zoom: 0.25, opciones: { animador: crearAnimador({ atlas }) } });
  cuadro(escena);
  assert.equal(escena.falso.contar('createProgram'), 1);
  assert.equal(cuadro(escena).campo, 1);
  assert.equal(escena.falso.contar('createProgram'), 0);
  escena.mapa.fijarCelda(0, 12, 13, 2);
  cuadro(escena);
  assert.equal(escena.falso.contar('createProgram'), 1);
  assert.ok(escena.falso.de('shaderSource')[1][1].includes('#define ANIMADA\n'));
});

test('campo: la capa opaca se dibuja sin mezcla', () => {
  const escena = armar({ capas: 1, zoom: 0.25 });
  escena.mapa.capas[0].opaca = true;
  cuadro(escena);
  assert.ok(escena.falso.de('disable').some(a => a[0] === 'BLEND'));
});

test('oclusión: la capa inferior no pide el chunk que la superior tapa', () => {
  const escena = armar();
  const directorio = espiarDirectorio(escena.falso);
  escena.r.dibujar(0);
  assert.equal(chunksSubidos(escena.falso).length, 1);
  assert.equal(directorio(0), 0);
  assert.equal(directorio(1), 1);
});

test('oclusión: se desactiva y se reactiva al editar un tile', () => {
  const escena = armar();
  const directorio = espiarDirectorio(escena.falso);
  escena.r.dibujar(0);
  directorio(0);
  escena.mapa.fijarCelda(1, 3, 3, 2);   // transparente
  escena.r.dibujar(1);
  assert.equal(directorio(0), 1);
  assert.equal(directorio(1), 1);
  escena.mapa.fijarCelda(1, 3, 3, 1);
  escena.r.dibujar(2);
  assert.equal(directorio(0), 0);
  // La capa inferior sigue residente: al destaparse no vuelve a subirse.
  escena.mapa.fijarCelda(1, 3, 3, 0);
  escena.falso.vaciar();
  escena.r.dibujar(3);
  assert.equal(chunksSubidos(escena.falso).length, 1);
});

test('oclusión: depende de opacidad, visibilidad, tinte, parallax y desplazamiento', () => {
  for (const [campo, valor] of [['opacidad', 0.5], ['visible', false], ['tinte', 0xff0000], ['parallaxX', 0.5], ['desplazamientoY', 4]]) {
    const escena = armar();
    const directorio = espiarDirectorio(escena.falso);
    escena.r.dibujar(0);
    assert.equal(directorio(0), 0, campo);
    const original = escena.mapa.capas[1][campo];
    escena.mapa.capas[1][campo] = valor;
    escena.r.dibujar(1);
    assert.ok(directorio(0) > 0, campo);
    escena.mapa.capas[1][campo] = original;
    escena.r.dibujar(2);
    assert.equal(directorio(0), 0, campo);
  }
});

test('oclusión: respeta el orden de dibujo y no el índice de las capas', () => {
  const escena = armar();
  const directorio = espiarDirectorio(escena.falso);
  escena.mapa.capas[0].orden = 5;
  escena.r.dibujar(0);
  assert.equal(directorio(0), 1);
  assert.equal(directorio(1), 0);
});

test('oclusión: no tapa mientras el chunk opaco espera su subida', () => {
  const escena = armar({ opciones: { subidasPorCuadro: 1 } });
  const directorio = espiarDirectorio(escena.falso);
  escena.r.dibujar(0);
  escena.mapa.fijarCelda(1, 3, 3, 2);
  escena.r.dibujar(1);   // sube la superior; la inferior queda pendiente
  escena.r.dibujar(2);
  assert.equal(directorio(0), 1);
  escena.mapa.rellenar(0, 0, 0, 1, 1, 2);
  escena.mapa.fijarCelda(1, 3, 3, 1);
  escena.r.dibujar(3);
  assert.equal(directorio(0), 0);
});

test('oclusión: no oculta imágenes que sobresalen de la celda', () => {
  const escena = armar({ atlas: atlasDePrueba({ altoTile: 64 }) });
  const directorio = espiarDirectorio(escena.falso);
  escena.r.dibujar(0);
  assert.ok(directorio(0) > 0);
});

/** Pasada de imagen dentro de un renderizador; cámara con la vista empezando en (352, 392). */
function conFondo(opciones) {
  const pasada = pasadaImagen({ imagen: { width: 100, height: 50 }, orden: -1, ...opciones });
  const escena = armar({ capas: 1, opciones: { pasadas: [pasada] } });
  escena.pasada = pasada;
  return escena;
}

test('pasadaImagen: valida las opciones', () => {
  const imagen = { width: 4, height: 4 };
  assert.throws(() => pasadaImagen({ orden: 0 }), codigo('OPCION_INVALIDA'));
  assert.throws(() => pasadaImagen({ imagen: { width: 0, height: 0 }, orden: 0 }), codigo('IMAGEN_NO_CARGADA'));
  assert.throws(() => pasadaImagen({ imagen }), codigo('OPCION_INVALIDA'));
  assert.throws(() => pasadaImagen({ imagen, orden: 0, opacidad: 2 }), codigo('OPCION_INVALIDA'));
  assert.throws(() => pasadaImagen({ imagen, orden: 0, filtro: 'otro' }), codigo('OPCION_INVALIDA'));
  assert.throws(() => armar({ opciones: { pasadas: [pasadaImagen({ imagen: { width: 4096, height: 4 }, orden: 0 })] } }), codigo('OPCION_INVALIDA'));
});

test('pasadaImagen: un quad recortado al área visible, dibujado en su orden', () => {
  const { falso, r } = conFondo({ x: 340, y: 400, opacidad: 0.5 });
  falso.vaciar();
  r.dibujar(0);
  const dibujos = falso.llamadas.filter(l => l.nombre.startsWith('drawArrays')).map(l => l.nombre);
  assert.deepEqual(dibujos, ['drawArrays', 'drawArraysInstanced']);
  assert.equal(r.metricas.dibujos, 2);
  // En pantalla: de x = -12 a 88 y de y = 8 a 58.
  assert.deepEqual(uniforms(falso, 'uniform4f', 'uRect')[0], [-1, 1 - 16 / 240, 2 * 88 / 320 - 1, 1 - 116 / 240]);
  assert.deepEqual(uniforms(falso, 'uniform4f', 'uCoordenadas')[0], [0.12, 0, 1, 1]);
  assert.deepEqual(uniforms(falso, 'uniform1f', 'uOpacidad')[0], [0.5]);
});

test('pasadaImagen: repetida cubre la pantalla; fuera de la vista no dibuja', () => {
  const repetida = conFondo({ repetirX: true, repetirY: true, parallaxX: 0.5 });
  assert.ok(repetida.falso.de('texParameteri').some(a => a[2] === 'REPEAT'));
  repetida.falso.vaciar();
  repetida.r.dibujar(0);
  assert.deepEqual(uniforms(repetida.falso, 'uniform4f', 'uRect')[0], [-1, 1, 1, -1]);
  const [u0, v0, u1, v1] = uniforms(repetida.falso, 'uniform4f', 'uCoordenadas')[0];
  assert.ok(u0 >= 0 && u0 < 1 && v0 >= 0 && v0 < 1);
  assert.ok(Math.abs(u1 - u0 - 3.2) < 1e-9 && Math.abs(v1 - v0 - 4.8) < 1e-9);
  const lejos = conFondo({ x: 5000 });
  lejos.falso.vaciar();
  lejos.r.dibujar(0);
  assert.equal(lejos.falso.contar('drawArrays'), 0);
});

test('pasadaImagen: se sube una vez, se recrea tras perder el contexto y libera sus recursos', () => {
  const { falso, r, pasada } = conFondo({});
  r.dibujar(0);
  falso.vaciar();
  r.dibujar(1);
  assert.equal(falso.contar('texSubImage2D'), 0);
  r.destruir();
  assert.equal(falso.contar('deleteVertexArray'), 2);
  const motor = { gl: falso.gl, estado: { usar() {}, textura() {} }, programas: { obtener: () => ({ programa: {}, u: {} }) } };
  pasada.iniciar(motor);
  pasada.perder();
  falso.vaciar();
  pasada.destruir();
  assert.deepEqual(falso.llamadas, []);
});
