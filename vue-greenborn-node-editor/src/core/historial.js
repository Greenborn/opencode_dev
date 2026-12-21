// Deshacer/rehacer por instantáneas del grafo (serializar/cargar).
// Cada operación de edición se ejecuta con `ejecutar`, que guarda el estado
// previo. Solo se guardan estados distintos del anterior.

/**
 * @param {ReturnType<import('./grafo.js').crearGrafo>} grafo
 * @param {{ limite?: number }} [opciones] cantidad máxima de pasos a deshacer (por defecto 50)
 */
export function crearHistorial(grafo, { limite = 50 } = {}) {
  if (!grafo || typeof grafo.serializar !== 'function') {
    throw new Error('grafo es requerido (resultado de crearGrafo)');
  }
  if (!Number.isInteger(limite) || limite < 1) {
    throw new Error('limite debe ser un entero mayor que 0');
  }

  const pasadas = [];
  const futuras = [];
  let actual = JSON.stringify(grafo.serializar());

  /**
   * Ejecuta una edición sobre el grafo. Si la operación lanza, el grafo
   * queda como estaba y el error se relanza.
   */
  function ejecutar(operacion) {
    if (typeof operacion !== 'function') {
      throw new Error('operacion es requerida y debe ser una función');
    }
    const antes = actual;
    try {
      operacion(grafo);
    } catch (error) {
      grafo.cargar(JSON.parse(antes));
      throw error;
    }
    const despues = JSON.stringify(grafo.serializar());
    if (despues !== antes) {
      pasadas.push(antes);
      if (pasadas.length > limite) {
        pasadas.shift();
      }
      futuras.length = 0;
      actual = despues;
    }
    return grafo;
  }

  function deshacer() {
    const previo = pasadas.pop();
    if (previo === undefined) {
      return false;
    }
    futuras.push(actual);
    grafo.cargar(JSON.parse(previo));
    actual = previo;
    return true;
  }

  function rehacer() {
    const siguiente = futuras.pop();
    if (siguiente === undefined) {
      return false;
    }
    pasadas.push(actual);
    grafo.cargar(JSON.parse(siguiente));
    actual = siguiente;
    return true;
  }

  return {
    ejecutar,
    deshacer,
    rehacer,
    puedeDeshacer: () => pasadas.length > 0,
    puedeRehacer: () => futuras.length > 0,
    // Devuelve el JSON del estado actual ya serializado, para evitar volver a serializar el grafo.
    estadoJSON: () => actual,
  };
}
