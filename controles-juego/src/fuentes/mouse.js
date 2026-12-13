// Mouse: botones, rueda (zoom) y mirada, por captura del puntero ("bloqueo") o arrastrando ("arrastre").
import { crearEscuchas, registrar } from '../util.js';
import { esControlPropio } from './tactil.js';

export const MODOS_MOUSE = ['bloqueo', 'arrastre', 'ninguno'];

export function crearMouse({ acciones, entrada, contenedor, opciones, habilitado, alUsar, emitir }) {
  const { modo = 'ninguno', sensibilidad = modo === 'bloqueo' ? 0.002 : 0.005, botonArrastre = 0, pasoRueda = 1.12 } = opciones;
  if (!MODOS_MOUSE.includes(modo)) throw new Error(`mouse.modo inválido: "${modo}"`);
  const escuchas = crearEscuchas();
  const porTipo = tipo => Object.keys(acciones).filter(a => acciones[a].tipo === tipo && acciones[a].mouse);
  const miradas = porTipo('delta'), zooms = porTipo('escala');
  const botones = porTipo('boton').map(accion => ({ accion, indices: acciones[accion].mouse }));
  let arrastra = false;
  const esEmulado = e => !!(e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents);

  const bloqueado = () => document.pointerLockElement === contenedor;
  function pedirBloqueo() {
    if (!contenedor.requestPointerLock) { registrar('captura del mouse', 'no soportada'); return; }
    // Según el navegador devuelve una promesa o nada.
    const p = contenedor.requestPointerLock();
    if (p && p.catch) p.catch(e => registrar('captura del mouse rechazada', e));
  }

  escuchas.en(contenedor, 'pointerdown', e => {
    if (e.pointerType !== 'mouse' || !habilitado() || esControlPropio(e.target)) return;
    alUsar();
    // El clic que captura el mouse no dispara acciones.
    if (modo === 'bloqueo' && !bloqueado()) { pedirBloqueo(); return; }
    if (modo === 'arrastre' && e.button === botonArrastre) arrastra = true;
  });
  // mousedown/mouseup y no pointer*: con un botón ya apretado, los pointer events no avisan del segundo.
  escuchas.en(contenedor, 'mousedown', e => {
    // Tras un toque el navegador emula eventos de mouse: esos no cuentan.
    if (esControlPropio(e.target) || esEmulado(e)) return;
    if (modo === 'bloqueo' && !bloqueado()) return;
    for (const { accion, indices } of botones) {
      if (indices.includes(e.button) && habilitado(accion)) entrada.fijarBoton('mouse:' + e.button, accion, true);
    }
  });
  escuchas.en(window, 'mouseup', e => {
    if (e.button === botonArrastre) arrastra = false;
    for (const { accion, indices } of botones) if (indices.includes(e.button)) entrada.fijarBoton('mouse:' + e.button, accion, false);
  });
  escuchas.en(window, 'mousemove', e => {
    if (!habilitado() || esEmulado(e) || !(modo === 'bloqueo' ? bloqueado() : arrastra)) return;
    for (const a of miradas) entrada.sumarDelta(a, e.movementX * sensibilidad, e.movementY * sensibilidad);
  });
  if (zooms.length) {
    escuchas.en(contenedor, 'wheel', e => {
      if (!habilitado() || esControlPropio(e.target)) return;
      e.preventDefault();
      for (const a of zooms) entrada.multiplicarEscala(a, e.deltaY < 0 ? pasoRueda : 1 / pasoRueda);
    }, { passive: false });
  }
  escuchas.en(document, 'pointerlockchange', () => {
    if (modo === 'bloqueo') emitir('bloqueo', { bloqueado: bloqueado() });
  });
  escuchas.en(contenedor, 'contextmenu', e => { if (!esControlPropio(e.target)) e.preventDefault(); });

  return {
    bloqueado,
    pedirBloqueo,
    liberar() { if (bloqueado()) document.exitPointerLock(); },
    soltarTodo() { arrastra = false; },
    destruir() { if (bloqueado()) document.exitPointerLock(); escuchas.quitarTodas(); },
  };
}
