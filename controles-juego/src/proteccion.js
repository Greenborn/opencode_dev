// Evita perder la partida por un atajo del navegador.
import { crearEscuchas, registrar } from './util.js';

// Escape queda afuera a propósito: es lo que suelta el mouse y la pantalla completa.
const SECUESTRADAS = ['KeyW', 'KeyT', 'KeyN', 'KeyQ', 'KeyR', 'Tab'];

/**
 * Mientras `enPartida()` sea true: cerrar o recargar pide confirmación y, en pantalla completa,
 * Ctrl+W/T/N/R llegan al juego donde exista la Keyboard Lock API (Chrome y Edge, con HTTPS).
 * Devuelve la función para quitarla.
 */
export function protegerPartida({ enPartida }) {
  if (typeof enPartida !== 'function') throw new TypeError('protegerPartida: falta la función "enPartida"');
  const escuchas = crearEscuchas();
  escuchas.en(window, 'beforeunload', e => {
    if (!enPartida()) return;
    e.preventDefault();
    e.returnValue = '';
  });
  escuchas.en(window, 'keydown', e => {
    if (enPartida() && e.ctrlKey && SECUESTRADAS.includes(e.code)) e.preventDefault();
  }, { capture: true });
  if (navigator.keyboard?.lock) {
    escuchas.en(document, 'fullscreenchange', () => {
      if (document.fullscreenElement) navigator.keyboard.lock(SECUESTRADAS).catch(e => registrar('captura del teclado rechazada', e));
      else navigator.keyboard.unlock();
    });
  }
  return () => { escuchas.quitarTodas(); navigator.keyboard?.unlock?.(); };
}
