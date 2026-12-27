import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { crearVisor } from '@greenborn/profundidad-3d/visor';
import { encuadre } from '@greenborn/profundidad-3d/three';

// ---------- Dobles del DOM ----------
class Elemento extends EventTarget {
  constructor() {
    super();
    this.hijos = [];
    this.padre = null;
    this.style = { setProperty() {} };
    this.clientWidth = 800;
    this.clientHeight = 600;
    const clases = new Set();
    this.classList = {
      add: c => clases.add(c),
      remove: (...c) => c.forEach(x => clases.delete(x)),
      toggle: (c, si) => (si ? clases.add(c) : clases.delete(c)),
      contains: c => clases.has(c),
    };
  }
  append(...n) { for (const h of n) { h.padre = this; this.hijos.push(h); } }
  prepend(...n) { this.append(...n); }
  remove() { if (this.padre) this.padre.hijos.splice(this.padre.hijos.indexOf(this), 1); this.padre = null; }
  setAttribute() {}
  closest() { return null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight }; }
}

const cuadros = new Map();
let idCuadro = 0;
let ahora = 0;
const observadores = new Set();
const documento = Object.assign(new EventTarget(), {
  head: new Elemento(), hidden: false, createElement: () => new Elemento(), getElementById: () => null,
});
Object.assign(globalThis, {
  HTMLElement: Elemento,
  window: Object.assign(new EventTarget(), { devicePixelRatio: 3 }),
  document: documento,
  matchMedia: () => ({ matches: false }),
  requestAnimationFrame: f => { cuadros.set(++idCuadro, f); return idCuadro; },
  cancelAnimationFrame: id => { cuadros.delete(id); },
  ResizeObserver: class {
    constructor(f) { this.f = f; }
    observe() { observadores.add(this); }
    disconnect() { observadores.delete(this); }
  },
});

function avanzar(veces = 1) {
  for (let i = 0; i < veces; i++) {
    ahora += 16;
    const pendientes = [...cuadros.values()];
    cuadros.clear();
    for (const f of pendientes) f(ahora);
  }
}
const evento = (destino, tipo, datos = {}) => {
  const e = new Event(tipo, { cancelable: true });
  for (const [k, v] of Object.entries(datos)) Object.defineProperty(e, k, { value: v });
  destino.dispatchEvent(e);
};

// ---------- Doble de THREE: el real, salvo el renderer ----------
function crearTHREE() {
  const registro = { dibujos: [], liberado: 0, perdido: 0, densidad: null, renderer: null };
  class WebGLRenderer {
    constructor() {
      this.domElement = new Elemento();
      this.domElement.toBlob = f => f(new Blob(['png']));
      registro.renderer = this;
    }
    setPixelRatio(d) { registro.densidad = d; }
    setSize() {}
    render(escena, camara) {
      camara.updateMatrixWorld();
      registro.dibujos.push({ hijos: [...escena.children], posicion: camara.position.clone(), camara: camara.clone() });
    }
    dispose() { registro.liberado++; }
    forceContextLoss() { registro.perdido++; }
  }
  return { THREE: { ...THREE, WebGLRenderer }, registro };
}

const malla = () => ({
  posiciones: new Float32Array([-1, -1, -3, 1, -1, -3, -1, 1, -3, 1, 1, -3]),
  normales: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
  uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
  colores: new Uint8Array(12).fill(128),
  indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  caja: { min: [-1, -1, -3], max: [1, 1, -3] },
});

function montar({ ancho = 800, alto = 600 } = {}) {
  const { THREE: doble, registro } = crearTHREE();
  const contenedor = Object.assign(new Elemento(), { clientWidth: ancho, clientHeight: alto });
  const fallos = [];
  const visor = crearVisor({ THREE: doble, contenedor, alFallar: e => fallos.push(e) });
  return { visor, registro, contenedor, fallos };
}
const marco = aspecto => encuadre(malla().caja, { posiciones: malla().posiciones, aspecto, giro: 0.25, elevacion: 0.12 });
const distanciaAlCentro = (registro, aspecto = 4 / 3) =>
  registro.dibujos.at(-1).posicion.distanceTo(new THREE.Vector3().copy(marco(aspecto).objetivo));
const enEncuadre = marco(4 / 3).distancia;
/** Extremos de los vértices proyectados en el último dibujo, en coordenadas de -1 a 1. */
function extremos(registro, posiciones) {
  const { camara } = registro.dibujos.at(-1);
  const caja = new THREE.Box2();
  for (let i = 0; i < posiciones.length; i += 3) {
    const v = new THREE.Vector3(posiciones[i], posiciones[i + 1], posiciones[i + 2]).project(camara);
    caja.expandByPoint(new THREE.Vector2(v.x, v.y));
  }
  return caja;
}
const cerca = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('parámetros obligatorios', () => {
  const codigo = e => e.codigo === 'OPCION_INVALIDA';
  assert.throws(() => crearVisor({ THREE, contenedor: new Elemento() }), codigo);
  assert.throws(() => crearVisor({ contenedor: new Elemento(), alFallar() {} }), codigo);
  assert.throws(() => crearVisor({ THREE, alFallar() {} }), codigo);
});

test('dibuja solo cuando algo cambia', () => {
  const { visor, registro } = montar();
  assert.equal(registro.densidad, 2);
  avanzar(5);
  assert.equal(registro.dibujos.length, 1, 'solo el fondo');
  visor.mostrar(malla());
  avanzar(10);
  assert.equal(registro.dibujos.length, 2);
  assert.ok(registro.dibujos[1].hijos[0].isMesh);
  const p = registro.dibujos[1].posicion;
  assert.ok(p.x > 0 && p.y > 0 && p.z > -3, 'vista de la cámara de referencia con giro leve');
  cerca(distanciaAlCentro(registro), enEncuadre);
  visor.destruir();
});

test('arrastre, rueda, reiniciar y cambio de modo', () => {
  const { visor, registro, contenedor } = montar();
  visor.mostrar(malla());
  avanzar(2);
  const inicial = registro.dibujos.at(-1).posicion;
  let n = registro.dibujos.length;

  evento(contenedor, 'pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 0, clientY: 0 });
  evento(window, 'mousemove', { movementX: 40, movementY: 2000 });
  avanzar(5);
  evento(window, 'mouseup', { button: 0 });
  assert.equal(registro.dibujos.length, n + 1, 'un solo dibujo por movimiento');
  cerca(registro.dibujos.at(-1).posicion.y - marco(4 / 3).objetivo.y, Math.sin(1.4) * enEncuadre); // tope de elevación

  evento(contenedor, 'wheel', { deltaY: -1 });
  avanzar(3);
  cerca(distanciaAlCentro(registro), enEncuadre / 1.12);

  n = registro.dibujos.length;
  visor.cambiarModo('puntos');
  avanzar(2);
  assert.equal(registro.dibujos.length, n + 1);
  assert.ok(registro.dibujos.at(-1).hijos[0].isPoints);
  assert.equal(registro.dibujos.at(-1).hijos.length, 1);
  cerca(distanciaAlCentro(registro), enEncuadre / 1.12); // conserva la vista

  visor.reiniciarVista();
  avanzar(2);
  assert.ok(registro.dibujos.at(-1).posicion.distanceTo(inicial) < 1e-9);
  assert.throws(() => visor.cambiarModo('otro'), e => e.codigo === 'OPCION_INVALIDA');
  visor.destruir();
});

test('nube sin modo, contenedor vertical y contenedor oculto', () => {
  const { visor, registro, contenedor } = montar({ ancho: 0, alto: 0 });
  const { posiciones, colores, caja } = malla();
  visor.mostrar({ posiciones, colores, caja });
  avanzar(3);
  assert.equal(registro.dibujos.length, 0);
  Object.assign(contenedor, { clientWidth: 400, clientHeight: 800 });
  for (const o of observadores) o.f();
  avanzar(3);
  assert.ok(registro.dibujos.at(-1).hijos[0].isPoints);
  cerca(distanciaAlCentro(registro, 0.5), marco(0.5).distancia);
  visor.destruir();
});

test('cambio de tamaño redibuja; sin cambio no', () => {
  const { visor, registro, contenedor } = montar();
  avanzar();
  for (const o of observadores) o.f();
  assert.equal(registro.dibujos.length, 1);
  contenedor.clientWidth = 500;
  for (const o of observadores) o.f();
  assert.equal(registro.dibujos.length, 2);
  visor.destruir();
});

test('capturar, pérdida de contexto y destruir dos veces', async () => {
  const { visor, registro, contenedor, fallos } = montar();
  let liberados = 0;
  visor.mostrar(malla());
  avanzar(2);
  const objeto = registro.dibujos.at(-1).hijos[0];
  objeto.geometry.addEventListener('dispose', () => { liberados++; });
  const n = registro.dibujos.length;
  assert.ok((await visor.capturar()) instanceof Blob);
  assert.equal(registro.dibujos.length, n + 1);

  evento(registro.renderer.domElement, 'webglcontextlost');
  assert.equal(fallos[0].codigo, 'SIN_WEBGL');

  visor.destruir();
  visor.destruir();
  assert.equal(liberados, 1);
  assert.equal(registro.liberado, 1);
  assert.equal(registro.perdido, 1);
  assert.equal(contenedor.hijos.length, 0, 'sin lienzo ni capa táctil');
  assert.equal(contenedor.classList.contains('cj-contenedor'), false);
  assert.equal(observadores.size, 0);
  assert.equal(cuadros.size, 0);
  assert.throws(() => visor.mostrar(malla()), e => e.codigo === 'OPCION_INVALIDA');
  await assert.rejects(visor.capturar(), e => e.codigo === 'OPCION_INVALIDA');
});

test('sin WebGL: SIN_WEBGL a alFallar y visor inerte', async () => {
  const fallos = [];
  const doble = { ...THREE, WebGLRenderer: class { constructor() { throw new Error('sin contexto'); } } };
  const contenedor = new Elemento();
  const visor = crearVisor({ THREE: doble, contenedor, alFallar: e => fallos.push(e) });
  assert.equal(fallos.length, 1);
  assert.equal(fallos[0].codigo, 'SIN_WEBGL');
  visor.mostrar(malla());
  visor.cambiarModo('puntos');
  visor.reiniciarVista();
  await assert.rejects(visor.capturar(), e => e.codigo === 'SIN_WEBGL');
  visor.destruir();
  assert.equal(contenedor.hijos.length, 0);
});

test('la vista inicial llena el lienzo, apaisado o vertical', () => {
  for (const [ancho, alto] of [[800, 400], [800, 600], [360, 640]]) {
    const { visor, registro } = montar({ ancho, alto });
    visor.mostrar(malla());
    avanzar(2);
    const { min, max } = extremos(registro, malla().posiciones);
    const ocupado = Math.max(max.x - min.x, max.y - min.y) / 2;
    assert.ok(ocupado > 0.93 && ocupado < 0.97, `${ancho}x${alto}: ocupa ${ocupado}`);
    assert.ok(Math.abs(min.x + max.x) < 1e-4 && Math.abs(min.y + max.y) < 1e-4, `${ancho}x${alto}: descentrado`);
    visor.destruir();
  }
});

test('conservarVista mantiene giro y zoom relativos; sin ella vuelve al inicio', () => {
  const { visor, registro, contenedor } = montar();
  const doble = () => {
    const m = malla();
    return { ...m, posiciones: m.posiciones.map(v => 2 * v), caja: { min: [-2, -2, -6], max: [2, 2, -6] } };
  };
  visor.mostrar(malla(), { conservarVista: true }); // sin vista previa: la inicial
  avanzar(2);
  const inicial = extremos(registro, malla().posiciones);
  evento(contenedor, 'wheel', { deltaY: -1 });
  evento(contenedor, 'pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 0, clientY: 0 });
  evento(window, 'mousemove', { movementX: 60, movementY: 20 });
  avanzar(3);
  evento(window, 'mouseup', { button: 0 });
  const antes = extremos(registro, malla().posiciones);

  visor.mostrar(doble(), { conservarVista: true });
  avanzar(3);
  const despues = extremos(registro, doble().posiciones);
  assert.ok(antes.min.distanceTo(despues.min) < 1e-6 && antes.max.distanceTo(despues.max) < 1e-6);

  visor.mostrar(doble());
  avanzar(3);
  assert.ok(extremos(registro, doble().posiciones).min.distanceTo(inicial.min) < 1e-6);
  visor.destruir();
});

/** Cámara del último dibujo tras capturar, sin que haya corrido ningún cuadro desde el cambio. */
const camaraDe = registro => registro.dibujos.at(-1).camara;
const mismaCamara = (a, b) => {
  assert.ok(a.position.distanceTo(b.position) < 1e-9, `${a.position.toArray()} != ${b.position.toArray()}`);
  assert.ok(a.quaternion.angleTo(b.quaternion) < 1e-6);
  cerca(a.near, b.near);
  cerca(a.far, b.far);
};

test('capturar antes del primer cuadro usa la misma cámara que el cuadro', async () => {
  const { visor, registro, contenedor } = montar();
  visor.mostrar(malla());
  await visor.capturar();
  const temprana = camaraDe(registro);
  avanzar(2);
  mismaCamara(temprana, camaraDe(registro));
  cerca(distanciaAlCentro(registro), enEncuadre);

  evento(contenedor, 'wheel', { deltaY: -1 });
  avanzar(2);
  visor.reiniciarVista();
  await visor.capturar();
  mismaCamara(temprana, camaraDe(registro));
  visor.destruir();
});

test('capturar no repite ni pierde la entrada de mouse', async () => {
  const { visor, registro, contenedor } = montar();
  visor.mostrar(malla());
  avanzar(2);
  evento(contenedor, 'wheel', { deltaY: -1 });
  avanzar(); // cuadro que ya aplicó el zoom
  await visor.capturar();
  cerca(distanciaAlCentro(registro), enEncuadre / 1.12);
  evento(contenedor, 'wheel', { deltaY: -1 }); // todavía sin cuadro
  await visor.capturar();
  cerca(distanciaAlCentro(registro), enEncuadre / 1.12 ** 2);
  const n = registro.dibujos.length;
  avanzar(3);
  assert.equal(registro.dibujos.length, n, 'nada nuevo que dibujar');
  visor.destruir();
});

test('OPCION_INVALIDA lleva detalle { clave }', () => {
  const de = clave => e => {
    assert.equal(e.codigo, 'OPCION_INVALIDA');
    assert.deepEqual(e.detalle, { clave });
    return true;
  };
  assert.throws(() => crearVisor({ THREE, contenedor: new Elemento() }), de('alFallar'));
  assert.throws(() => crearVisor({ contenedor: new Elemento(), alFallar() {} }), de('THREE'));
  assert.throws(() => crearVisor({ THREE, alFallar() {} }), de('contenedor'));
  const { visor } = montar();
  assert.throws(() => visor.cambiarModo('puntos'), de('modo'));
  visor.destruir();
  assert.throws(() => visor.reiniciarVista(), de('visor'));
});
