// Worker de búsqueda de caminos. Protocolo en PLAN_MAPA_TILES.md, tarea T10.
// Mientras no esté implementado responde con un error explícito a cada pedido.
if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = e => {
    self.postMessage({ tipo: 'error', id: e.data?.id ?? null, codigo: 'NO_IMPLEMENTADO', mensaje: 'caminos.worker no está implementado todavía (tarea T10 de PLAN_MAPA_TILES.md)' });
  };
}
