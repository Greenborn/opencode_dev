// Validación pura del grafo (formato version 1 de vue-greenborn-node-editor).
// No lanza: devuelve { ok, errores }.

export const TIPOS_NODO = ['comando', 'espera'];
export const MAX_NODOS = 500;
export const MAX_CONEXIONES = 1000;
export const MAX_ESPERA_SEGUNDOS = 3600;

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const esTextoNoVacio = (v) => typeof v === 'string' && v.trim().length > 0;

/**
 * Orden topológico de los nodos (algoritmo de Kahn). Devuelve null si hay ciclos.
 * Asume que el grafo tiene forma válida.
 */
export function ordenTopologico(grafo) {
  const nodos = grafo.nodos;
  const porId = new Map(nodos.map((n) => [n.id, n]));
  const grado = new Map(nodos.map((n) => [n.id, 0]));
  const salientes = new Map(nodos.map((n) => [n.id, []]));
  for (const c of grafo.conexiones) {
    salientes.get(c.origen.nodo).push(c.destino.nodo);
    grado.set(c.destino.nodo, grado.get(c.destino.nodo) + 1);
  }
  const cola = nodos.filter((n) => grado.get(n.id) === 0).map((n) => n.id);
  const orden = [];
  for (let i = 0; i < cola.length; i += 1) {
    const id = cola[i];
    orden.push(porId.get(id));
    for (const destino of salientes.get(id)) {
      grado.set(destino, grado.get(destino) - 1);
      if (grado.get(destino) === 0) cola.push(destino);
    }
  }
  return orden.length === nodos.length ? orden : null;
}

/**
 * Valida un nodo individual.
 * @param {object} nodo
 * @param {{ comandosPermitidos?: string[] | null }} opciones null = sin lista blanca
 * @returns {string[]} errores (vacío si es válido)
 */
export function validarNodo(nodo, { comandosPermitidos = null } = {}) {
  const errores = [];
  if (!esObjeto(nodo)) return ['El nodo debe ser un objeto'];
  if (!esTextoNoVacio(nodo.id)) errores.push('Cada nodo necesita un id de texto');
  if (!TIPOS_NODO.includes(nodo.tipo)) {
    errores.push(`Tipo de nodo no soportado: ${nodo.tipo}`);
    return errores;
  }
  const datos = nodo.datos;
  if (!esObjeto(datos)) {
    errores.push(`El nodo "${nodo.id}" necesita datos`);
    return errores;
  }
  if (nodo.tipo === 'comando') {
    const { ejecutable, argumentos } = datos;
    if (!esTextoNoVacio(ejecutable)) {
      errores.push(`El nodo "${nodo.id}" necesita un ejecutable`);
    } else if (ejecutable.includes('\0')) {
      errores.push(`El ejecutable del nodo "${nodo.id}" contiene caracteres no permitidos`);
    } else if (comandosPermitidos !== null && !comandosPermitidos.includes(ejecutable)) {
      errores.push(`El ejecutable "${ejecutable}" no está en la lista blanca`);
    }
    if (!Array.isArray(argumentos) || argumentos.some((a) => typeof a !== 'string')) {
      errores.push(`Los argumentos del nodo "${nodo.id}" deben ser una lista de textos`);
    }
  }
  if (nodo.tipo === 'espera') {
    const { segundos } = datos;
    if (typeof segundos !== 'number' || !Number.isFinite(segundos) || segundos < 0 || segundos > MAX_ESPERA_SEGUNDOS) {
      errores.push(`La espera del nodo "${nodo.id}" debe estar entre 0 y ${MAX_ESPERA_SEGUNDOS} segundos`);
    }
  }
  return errores;
}

/**
 * Valida el grafo completo.
 * @param {object} grafo
 * @param {{ comandosPermitidos?: string[] | null }} opciones
 * @returns {{ ok: boolean, errores: string[] }}
 */
export function validarGrafo(grafo, opciones = {}) {
  const errores = [];
  if (!esObjeto(grafo)) return { ok: false, errores: ['El grafo debe ser un objeto'] };
  if (grafo.version !== 1) errores.push('Versión de grafo no soportada');
  if (!Array.isArray(grafo.nodos) || !Array.isArray(grafo.conexiones)) {
    return { ok: false, errores: [...errores, 'El grafo debe tener listas de nodos y conexiones'] };
  }
  if (grafo.nodos.length > MAX_NODOS) errores.push(`El flujo admite hasta ${MAX_NODOS} nodos`);
  if (grafo.conexiones.length > MAX_CONEXIONES) errores.push(`El flujo admite hasta ${MAX_CONEXIONES} conexiones`);
  if (errores.length > 0) return { ok: false, errores };

  const ids = new Set();
  for (const nodo of grafo.nodos) {
    errores.push(...validarNodo(nodo, opciones));
    if (esObjeto(nodo) && esTextoNoVacio(nodo.id)) {
      if (ids.has(nodo.id)) errores.push(`El id de nodo "${nodo.id}" está repetido`);
      ids.add(nodo.id);
    }
  }

  for (const c of grafo.conexiones) {
    const origen = esObjeto(c) ? c.origen : null;
    const destino = esObjeto(c) ? c.destino : null;
    if (!esObjeto(origen) || !esObjeto(destino)) {
      errores.push('Cada conexión necesita origen y destino');
      continue;
    }
    if (!ids.has(origen.nodo) || !ids.has(destino.nodo)) {
      errores.push('Hay una conexión que apunta a un nodo inexistente');
    } else if (origen.nodo === destino.nodo) {
      errores.push(`El nodo "${origen.nodo}" no puede conectarse consigo mismo`);
    }
  }

  if (errores.length === 0 && ordenTopologico(grafo) === null) {
    errores.push('El grafo tiene ciclos');
  }
  return { ok: errores.length === 0, errores };
}
