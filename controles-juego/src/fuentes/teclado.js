// Teclado: usa KeyboardEvent.code, así WASD queda en el mismo lugar físico con cualquier distribución.
import { crearEscuchas, esEditable } from '../util.js';

const DIRECCIONES = { arriba: [0, -1], abajo: [0, 1], izquierda: [-1, 0], derecha: [1, 0] };
export const WASD = { arriba: ['KeyW'], abajo: ['KeyS'], izquierda: ['KeyA'], derecha: ['KeyD'] };
export const FLECHAS = { arriba: ['ArrowUp'], abajo: ['ArrowDown'], izquierda: ['ArrowLeft'], derecha: ['ArrowRight'] };
export const WASD_Y_FLECHAS = Object.fromEntries(Object.keys(WASD).map(d => [d, [...WASD[d], ...FLECHAS[d]]]));

/** Traduce las acciones a `code -> [{ accion, dir }]`. Puro. */
export function mapaTeclas(acciones) {
  const mapa = new Map();
  const agregar = (code, uso) => { if (!mapa.has(code)) mapa.set(code, []); mapa.get(code).push(uso); };
  for (const [accion, def] of Object.entries(acciones)) {
    if (!def.teclas) continue;
    if (def.tipo === 'boton') def.teclas.forEach(c => agregar(c, { accion, dir: null }));
    else if (def.tipo === 'vector') {
      for (const [nombre, codes] of Object.entries(def.teclas)) {
        if (!DIRECCIONES[nombre]) throw new Error(`Acción "${accion}": dirección desconocida "${nombre}"`);
        codes.forEach(c => agregar(c, { accion, dir: DIRECCIONES[nombre] }));
      }
    } else throw new Error(`Acción "${accion}": "teclas" solo se admite en acciones vector y boton`);
  }
  return mapa;
}

/** Vector de cada acción según las teclas apretadas. Dos teclas de la misma dirección no suman doble. Puro. */
export function vectorTeclas(mapa, apretadas) {
  const dirs = new Map();
  for (const [code, usos] of mapa) {
    for (const { accion, dir } of usos) {
      if (!dir) continue;
      if (!dirs.has(accion)) dirs.set(accion, new Set());
      if (apretadas.has(code)) dirs.get(accion).add(dir);
    }
  }
  return new Map([...dirs].map(([accion, set]) => {
    const suma = { x: 0, y: 0 };
    for (const [x, y] of set) { suma.x += x; suma.y += y; }
    return [accion, suma];
  }));
}

export function crearTeclado({ acciones, entrada, habilitado, alUsar }) {
  const mapa = mapaTeclas(acciones);
  const escuchas = crearEscuchas();
  const apretadas = new Set();

  function recalcularVectores() {
    for (const [accion, v] of vectorTeclas(mapa, apretadas)) entrada.fijarVector('teclado', accion, v.x, v.y);
  }

  escuchas.en(window, 'keydown', e => {
    const usos = (mapa.get(e.code) ?? []).filter(u => habilitado(u.accion));
    if (!usos.length || esEditable(e.target)) return;
    // Atajos del navegador (Ctrl+R, Cmd+D): no son del juego, salvo que el modificador sea una tecla del juego.
    const deJuego = (...codes) => codes.some(c => mapa.has(c));
    if (e.metaKey || (e.ctrlKey && !deJuego('ControlLeft', 'ControlRight')) || (e.altKey && !deJuego('AltLeft', 'AltRight'))) return;
    e.preventDefault();
    if (e.repeat) return;
    alUsar();
    apretadas.add(e.code);
    for (const { accion, dir } of usos) if (!dir) entrada.fijarBoton('tecla:' + e.code, accion, true);
    recalcularVectores();
  });
  escuchas.en(window, 'keyup', e => {
    // macOS no avisa el keyup de las teclas soltadas mientras Cmd está apretada.
    if (e.code === 'MetaLeft' || e.code === 'MetaRight') {
      for (const code of [...apretadas]) soltar(code);
      return;
    }
    soltar(e.code);
  });
  function soltar(code) {
    if (!apretadas.delete(code)) return;
    for (const { accion, dir } of mapa.get(code)) if (!dir) entrada.fijarBoton('tecla:' + code, accion, false);
    recalcularVectores();
  }

  return {
    soltarTodo() { apretadas.clear(); },
    destruir() { escuchas.quitarTodas(); },
  };
}
