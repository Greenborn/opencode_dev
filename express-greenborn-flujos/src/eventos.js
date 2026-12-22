// Emisor de progreso por socket. Solo emite a una sala de permiso (nunca broadcast).
export const EVENTOS = {
  inicio: 'flujos:ejecucion:inicio',
  paso: 'flujos:ejecucion:paso',
  salida: 'flujos:ejecucion:salida',
  fin: 'flujos:ejecucion:fin',
};

/**
 * @param {object} p
 * @param {{ emitToRoom: (sala: string, evento: string, payload: object) => void } | null} p.socket null = sin emisión
 * @param {number} p.intervaloSalidaMs throttle de la salida en vivo
 * @param {string} p.sala sala de permiso destino (por defecto perm:flujos.ver)
 */
export function crearEmisorProgreso({ socket, intervaloSalidaMs, sala }) {
  const buffers = new Map();

  function emitir(evento, payload) {
    if (socket === null) return;
    socket.emitToRoom(sala, evento, payload);
  }

  function vaciar(ejecucionId) {
    const buffer = buffers.get(ejecucionId);
    if (!buffer) return;
    clearTimeout(buffer.timer);
    buffers.delete(ejecucionId);
    if (buffer.fragmento.length > 0) {
      emitir(EVENTOS.salida, {
        ejecucion_id: ejecucionId, nodo_id: buffer.nodo_id, orden: buffer.orden, fragmento: buffer.fragmento,
      });
    }
  }

  return {
    inicio(payload) {
      emitir(EVENTOS.inicio, payload);
    },
    paso(payload) {
      emitir(EVENTOS.paso, payload);
    },
    /** Acumula la salida y emite como máximo una vez por intervalo. */
    salida(ejecucionId, nodoId, orden, fragmento) {
      if (socket === null) return;
      let buffer = buffers.get(ejecucionId);
      if (buffer && (buffer.nodo_id !== nodoId)) {
        vaciar(ejecucionId);
        buffer = undefined;
      }
      if (!buffer) {
        buffer = { nodo_id: nodoId, orden, fragmento: '', timer: null };
        buffers.set(ejecucionId, buffer);
      }
      buffer.fragmento += fragmento;
      if (buffer.timer === null) {
        buffer.timer = setTimeout(() => vaciar(ejecucionId), intervaloSalidaMs);
      }
    },
    fin(ejecucionId, payload) {
      vaciar(ejecucionId);
      emitir(EVENTOS.fin, payload);
    },
  };
}
