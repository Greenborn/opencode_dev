// Marco del juego: pantalla + controles + pausa coordinada. No impone bucle ni escenas.
import { crearControles } from './controles.js';
import { crearPantalla } from './pantalla.js';
import { crearEmisor, crearEscuchas } from './util.js';

export function crearMarco({ contenedor, acciones, tactil, mouse, gamepad, pantalla: opcionesPantalla = {}, reanudarAlVolver = false }) {
  const pantalla = crearPantalla({ ...opcionesPantalla, contenedor });
  const controles = crearControles({ contenedor, acciones, tactil, mouse, gamepad });
  const emisor = crearEmisor();
  const escuchas = crearEscuchas();
  // El juego corre solo si no hay ningún motivo de pausa: 'manual', 'girar' u 'oculta'.
  const motivos = new Set();

  function fijar(motivo, si) {
    if (motivos.has(motivo) === si) return;
    const antes = motivos.size > 0;
    if (si) motivos.add(motivo); else motivos.delete(motivo);
    const pausado = motivos.size > 0;
    if (pausado !== antes) {
      controles.habilitar(!pausado);
      if (pausado) controles.liberarMouse();
    }
    emisor.emitir('pausa', { pausado, motivos: [...motivos] });
  }
  pantalla.on('girar', ({ girar }) => fijar('girar', girar));
  if (pantalla.girar) fijar('girar', true);
  escuchas.en(document, 'visibilitychange', () => {
    // Por defecto, al volver a la pestaña el juego espera a que lo reanuden.
    if (reanudarAlVolver) fijar('oculta', document.hidden);
    else if (document.hidden) fijar('manual', true);
  });

  return {
    pantalla,
    controles,
    get pausado() { return motivos.size > 0; },
    pausar() { fijar('manual', true); },
    reanudar() { fijar('manual', false); },
    alternarPausa() { fijar('manual', !motivos.has('manual')); },
    /** Evento: 'pausa' { pausado, motivos }. */
    on: emisor.on,
    destruir() { escuchas.quitarTodas(); controles.destruir(); pantalla.destruir(); emisor.limpiar(); },
  };
}
