// Validación pura del grafo (formato version 1 de vue-greenborn-node-editor).
// No lanza: devuelve { ok, errores }.
import { NOMBRE_VARIABLE_REGEX, OPERADORES, OPERADORES_UNARIOS } from './variables.js';

export const TIPOS_NODO = ['comando', 'espera', 'disparo', 'agente-claude', 'agente-opencode', 'para', 'mientras'];
export const TIPOS_CICLO = ['para', 'mientras'];
export const PUERTO_CUERPO = 'cuerpo';
export const MAX_ITERACIONES = 1000;
export const TIPOS_AGENTE = ['agente-claude', 'agente-opencode'];
export const MAX_NODOS = 500;
export const MAX_CONEXIONES = 1000;
export const MAX_ESPERA_SEGUNDOS = 3600;
export const MAX_PROMPT_BYTES = 65536;
// Nombres de modelo (ej. "sonnet", "opencode/big-pickle"). Se pasan como argumento sin shell.
export const MODELO_REGEX = /^[A-Za-z0-9][A-Za-z0-9._/:-]{0,99}$/;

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
 * Cuerpo de cada ciclo: lo alcanzable desde su salida "cuerpo". Devuelve Map<idCiclo, Set<idNodo>>.
 */
export function cuerposDeCiclos(grafo) {
  const salientes = new Map(grafo.nodos.map((n) => [n.id, []]));
  for (const c of grafo.conexiones) salientes.get(c.origen.nodo).push(c);
  const cuerpos = new Map();
  for (const ciclo of grafo.nodos.filter((n) => TIPOS_CICLO.includes(n.tipo))) {
    const cuerpo = new Set();
    const pendientes = salientes.get(ciclo.id).filter((c) => c.origen.puerto === PUERTO_CUERPO).map((c) => c.destino.nodo);
    while (pendientes.length > 0) {
      const id = pendientes.pop();
      if (cuerpo.has(id)) continue;
      cuerpo.add(id);
      pendientes.push(...salientes.get(id).map((c) => c.destino.nodo));
    }
    cuerpos.set(ciclo.id, cuerpo);
  }
  return cuerpos;
}

// El cuerpo de un ciclo tiene que ser cerrado: nada entra desde afuera ni se comparte con la salida.
function erroresDeCiclos(grafo) {
  const errores = [];
  for (const [ciclo, cuerpo] of cuerposDeCiclos(grafo)) {
    const mezclado = grafo.conexiones.some((c) => {
      if (!cuerpo.has(c.destino.nodo) || cuerpo.has(c.origen.nodo)) return false;
      return c.origen.nodo !== ciclo || c.origen.puerto !== PUERTO_CUERPO;
    });
    if (mezclado) errores.push(`El cuerpo del ciclo "${ciclo}" no puede recibir conexiones desde fuera del ciclo`);
  }
  return errores;
}

/**
 * Subgrafo alcanzable desde un nodo (el nodo y todo lo que sigue por sus conexiones).
 * Las conexiones se conservan solo si ambos extremos quedan en el subgrafo.
 */
export function subgrafoDesde(grafo, nodoId) {
  const salientes = new Map(grafo.nodos.map((n) => [n.id, []]));
  for (const c of grafo.conexiones) salientes.get(c.origen.nodo).push(c.destino.nodo);
  const alcanzables = new Set([nodoId]);
  const pendientes = [nodoId];
  while (pendientes.length > 0) {
    for (const destino of salientes.get(pendientes.pop())) {
      if (!alcanzables.has(destino)) {
        alcanzables.add(destino);
        pendientes.push(destino);
      }
    }
  }
  return {
    ...grafo,
    nodos: grafo.nodos.filter((n) => alcanzables.has(n.id)),
    conexiones: grafo.conexiones.filter((c) => alcanzables.has(c.origen.nodo) && alcanzables.has(c.destino.nodo)),
  };
}

/**
 * Valida un nodo individual.
 * @param {object} nodo
 * @param {{ comandosPermitidos?: string[] | null }} opciones null = sin lista blanca
 * @returns {string[]} errores (vacío si es válido)
 */
export function validarNodo(nodo, { comandosPermitidos = null, nodosPersonalizados = {} } = {}) {
  const errores = [];
  if (!esObjeto(nodo)) return ['El nodo debe ser un objeto'];
  if (!esTextoNoVacio(nodo.id)) errores.push('Cada nodo necesita un id de texto');
  const personalizado = Object.hasOwn(nodosPersonalizados, nodo.tipo) ? nodosPersonalizados[nodo.tipo] : null;
  if (!TIPOS_NODO.includes(nodo.tipo) && !personalizado) {
    errores.push(`Tipo de nodo no soportado: ${nodo.tipo}`);
    return errores;
  }
  const datos = nodo.datos;
  if (!esObjeto(datos)) {
    errores.push(`El nodo "${nodo.id}" necesita datos`);
    return errores;
  }
  const nombreValido = (v) => typeof v === 'string' && NOMBRE_VARIABLE_REGEX.test(v);
  if (datos.variable !== undefined && datos.variable !== '' && !nombreValido(datos.variable)) {
    errores.push(`El nombre de variable del nodo "${nodo.id}" no es válido (letras, números y _)`);
  }
  const esVeces = (v) => Number.isInteger(v) && v >= 0 && v <= MAX_ITERACIONES;
  if (nodo.tipo === 'para') {
    if (datos.modo === 'veces') {
      if (!esVeces(datos.veces)) errores.push(`Las repeticiones del nodo "${nodo.id}" deben estar entre 0 y ${MAX_ITERACIONES}`);
    } else if (datos.modo !== 'lista') {
      errores.push(`El modo del nodo "${nodo.id}" no es válido`);
    } else if (!nombreValido(datos.lista)) {
      errores.push(`El nodo "${nodo.id}" necesita el nombre de la lista a recorrer`);
    }
  }
  if (nodo.tipo === 'mientras') {
    if (!esTextoNoVacio(datos.izquierda)) errores.push(`El nodo "${nodo.id}" necesita el valor a evaluar`);
    if (!OPERADORES.includes(datos.operador)) errores.push(`El operador del nodo "${nodo.id}" no es válido`);
    else if (!OPERADORES_UNARIOS.includes(datos.operador) && typeof datos.derecha !== 'string') {
      errores.push(`El nodo "${nodo.id}" necesita el valor con el que comparar`);
    }
    if (!esVeces(datos.maxIteraciones) || datos.maxIteraciones < 1) {
      errores.push(`El máximo de iteraciones del nodo "${nodo.id}" debe estar entre 1 y ${MAX_ITERACIONES}`);
    }
  }
  if (personalizado?.validar) errores.push(...personalizado.validar(datos).map((e) => `Nodo "${nodo.id}": ${e}`));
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
  if (TIPOS_AGENTE.includes(nodo.tipo)) {
    const { prompt, modelo } = datos;
    if (!esTextoNoVacio(prompt)) {
      errores.push(`El nodo "${nodo.id}" necesita el texto del prompt`);
    } else if (Buffer.byteLength(prompt, 'utf8') > MAX_PROMPT_BYTES) {
      errores.push(`El prompt del nodo "${nodo.id}" supera los ${MAX_PROMPT_BYTES} bytes`);
    }
    if (typeof modelo !== 'string' || !MODELO_REGEX.test(modelo)) {
      errores.push(`El modelo del nodo "${nodo.id}" no es válido`);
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
  if (errores.length === 0) errores.push(...erroresDeCiclos(grafo));
  return { ok: errores.length === 0, errores };
}
