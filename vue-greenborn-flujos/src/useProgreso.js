import { ref } from 'vue';
import { EVENTOS_PROGRESO } from './api.js';
import { aplicarEvento, mezclarEnCurso } from './progreso.js';

/**
 * Progreso en vivo de las ejecuciones en curso.
 * @param {{ cliente: object, socket: { on: Function, off: Function } | null }} p
 */
export function crearProgreso({ cliente, socket }) {
  const ejecuciones = ref([]);
  const error = ref('');
  const handlers = new Map();

  async function cargar() {
    try {
      const respuesta = await cliente.enCurso();
      ejecuciones.value = mezclarEnCurso(ejecuciones.value, respuesta.data ?? []);
      error.value = '';
    } catch (err) {
      error.value = err.message;
    }
  }

  function escuchar() {
    if (!socket || handlers.size > 0) return;
    for (const evento of EVENTOS_PROGRESO) {
      const handler = (payload) => {
        ejecuciones.value = aplicarEvento(ejecuciones.value, evento, payload);
      };
      handlers.set(evento, handler);
      socket.on(evento, handler);
    }
  }

  function dejar() {
    if (!socket) return;
    for (const [evento, handler] of handlers) socket.off(evento, handler);
    handlers.clear();
  }

  return { ejecuciones, error, cargar, escuchar, dejar };
}
