// Pantalla adaptable: tamaño del contenedor, densidad de píxeles, orientación, pantalla completa y aviso de giro.
import { crearEmisor, crearEscuchas, esEditable, limitar, registrar } from './util.js';
import { instalarEstilos } from './estilos.js';

export const ORIENTACIONES = ['apaisado', 'vertical', 'libre'];

/** Puntero principal grueso, o táctil sin ningún puntero fino. Una notebook con pantalla táctil es escritorio. */
export function esTactil() {
  if (matchMedia('(pointer: coarse)').matches) return true;
  return navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches;
}

/** Escala de la interfaz táctil: 0.8 con 320 px de lado corto, 1 desde 540 px. Puro. */
export function escalaInterfaz(ancho, alto) {
  return limitar(0.8 + (Math.min(ancho, alto) - 320) * (0.2 / 220), 0.8, 1);
}

/** ¿Hay que pedir que giren el dispositivo? Puro. */
export function hayQueGirar({ orientacion, tactil, ancho, alto }) {
  if (!tactil || orientacion === 'libre') return false;
  return orientacion === 'apaisado' ? alto > ancho * 1.05 : ancho > alto * 1.05;
}

export function crearPantalla({ contenedor, orientacion = 'libre', dprMaximo = 2, textoGirar = 'Girá el dispositivo para jugar', elementoCompleto = contenedor }) {
  if (!(contenedor instanceof HTMLElement)) throw new TypeError('crearPantalla: "contenedor" tiene que ser un elemento del DOM');
  if (!ORIENTACIONES.includes(orientacion)) throw new Error(`orientacion inválida: "${orientacion}"`);
  instalarEstilos();
  const emisor = crearEmisor();
  const escuchas = crearEscuchas();
  let medidas = null;
  let girar = false;

  const aviso = document.createElement('div');
  aviso.className = 'cj-girar';
  aviso.setAttribute('role', 'alert');
  aviso.hidden = true;
  aviso.textContent = textoGirar;
  contenedor.append(aviso);

  function medir() {
    const ancho = Math.max(1, contenedor.clientWidth), alto = Math.max(1, contenedor.clientHeight);
    const nuevas = { ancho, alto, dpr: Math.min(dprMaximo, window.devicePixelRatio), tactil: esTactil() };
    // El teclado en pantalla achica el alto y haría parecer que giraron el teléfono.
    if (!esEditable(document.activeElement)) {
      const g = hayQueGirar({ orientacion, tactil: nuevas.tactil, ancho: innerWidth, alto: innerHeight });
      if (g !== girar) {
        girar = g;
        aviso.hidden = !g;
        emisor.emitir('girar', { girar });
      }
    }
    if (medidas && Object.keys(nuevas).every(k => nuevas[k] === medidas[k])) return;
    medidas = nuevas;
    contenedor.style.setProperty('--cj-escala', escalaInterfaz(ancho, alto).toFixed(3));
    emisor.emitir('cambio', medidas);
  }
  const observador = new ResizeObserver(medir);
  observador.observe(contenedor);
  escuchas.en(window, 'resize', medir);
  escuchas.en(matchMedia('(pointer: coarse)'), 'change', medir);

  // ---------- Pantalla completa (Safari viejo usa el prefijo webkit; en iPhone no existe) ----------
  const elementoActual = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;
  const pedir = elementoCompleto.requestFullscreen ?? elementoCompleto.webkitRequestFullscreen;

  async function entrar() {
    if (!pedir) { registrar('pantalla completa', 'no soportada'); return false; }
    try {
      await pedir.call(elementoCompleto, { navigationUI: 'hide' });
    } catch (e) { registrar('pantalla completa rechazada', e); return false; }
    if (orientacion !== 'libre' && screen.orientation?.lock) {
      try {
        await screen.orientation.lock(orientacion === 'apaisado' ? 'landscape' : 'portrait');
      } catch (e) {
        // Esperable en escritorio y iPad: el aviso de giro cubre el caso.
        registrar('bloqueo de orientación no disponible', e);
      }
    }
    return true;
  }
  async function salir() {
    if (!elementoActual()) return;
    try {
      await (document.exitFullscreen ?? document.webkitExitFullscreen).call(document);
    } catch (e) { registrar('salir de pantalla completa', e); }
  }
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) {
    escuchas.en(document, ev, () => { medir(); emisor.emitir('completa', { completa: !!elementoActual() }); });
  }
  medir();

  return {
    get medidas() { return { ...medidas }; },
    get girar() { return girar; },
    get completa() { return !!elementoActual(); },
    soportaCompleta: !!pedir,
    /** Tiene que llamarse dentro de un gesto del usuario (clic o toque). */
    entrarCompleta: entrar,
    salirCompleta: salir,
    alternarCompleta: () => (elementoActual() ? salir() : entrar()),
    /** Eventos: 'cambio' { ancho, alto, dpr, tactil }, 'girar' { girar }, 'completa' { completa }. */
    on: emisor.on,
    destruir() { observador.disconnect(); escuchas.quitarTodas(); emisor.limpiar(); aviso.remove(); },
  };
}
