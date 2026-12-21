// Modelo del grafo: nodos con puertos de entrada y salida, y conexiones
// que van de un puerto de salida a un puerto de entrada.
// Sin dependencias de UI. Las operaciones validan sus argumentos y lanzan
// Error con mensaje claro cuando la operación no es válida.

const VERSION_FORMATO = 1;

function exigirTexto(valor, nombre) {
  if (typeof valor !== 'string' || valor.trim() === '') {
    throw new Error(`${nombre} es requerido y debe ser un texto no vacío`);
  }
  return valor;
}

function exigirNumero(valor, nombre) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new Error(`${nombre} es requerido y debe ser un número finito`);
  }
  return valor;
}

function exigirLista(valor, nombre) {
  if (!Array.isArray(valor)) {
    throw new Error(`${nombre} es requerido y debe ser un array`);
  }
  return valor;
}

function copiarPuertos(puertos, nombreLista) {
  exigirLista(puertos, nombreLista);
  const ids = new Set();
  return puertos.map((puerto) => {
    const id = exigirTexto(puerto?.id, `${nombreLista}[].id`);
    if (ids.has(id)) {
      throw new Error(`Puerto duplicado "${id}" en ${nombreLista}`);
    }
    ids.add(id);
    const nombre = exigirTexto(puerto.nombre, `${nombreLista}[].nombre`);
    return { id, nombre };
  });
}

function copiarNodo(nodo) {
  return {
    id: nodo.id,
    tipo: nodo.tipo,
    x: nodo.x,
    y: nodo.y,
    entradas: nodo.entradas.map((p) => ({ ...p })),
    salidas: nodo.salidas.map((p) => ({ ...p })),
    datos: structuredClone(nodo.datos),
  };
}

/**
 * Crea un grafo vacío.
 * Reglas:
 * - Un nodo tiene id único, tipo, posición (x, y), puertos y datos libres.
 * - Una conexión une una salida de un nodo con una entrada de otro nodo.
 * - Una entrada admite como máximo una conexión entrante (como en n8n).
 * - Una salida admite varias conexiones salientes.
 * - No se permiten conexiones de un nodo consigo mismo ni duplicadas.
 */
export function crearGrafo() {
  const nodos = new Map();
  const conexiones = new Map();

  function obtenerNodo(id) {
    const nodo = nodos.get(exigirTexto(id, 'nodo id'));
    if (!nodo) {
      throw new Error(`No existe el nodo "${id}"`);
    }
    return nodo;
  }

  function validarExtremo(extremo, nombre, lado) {
    if (!extremo || typeof extremo !== 'object') {
      throw new Error(`${nombre} es requerido y debe ser { nodo, puerto }`);
    }
    const nodo = obtenerNodo(extremo.nodo);
    const puerto = exigirTexto(extremo.puerto, `${nombre}.puerto`);
    const lista = lado === 'salida' ? nodo.salidas : nodo.entradas;
    if (!lista.some((p) => p.id === puerto)) {
      throw new Error(
        `El nodo "${nodo.id}" no tiene ${lado === 'salida' ? 'salida' : 'entrada'} "${puerto}"`,
      );
    }
    return { nodo: nodo.id, puerto };
  }

  function agregarNodo({ id, tipo, x, y, entradas = [], salidas = [], datos = {} }) {
    exigirTexto(id, 'id');
    exigirTexto(tipo, 'tipo');
    exigirNumero(x, 'x');
    exigirNumero(y, 'y');
    if (nodos.has(id)) {
      throw new Error(`Ya existe un nodo con id "${id}"`);
    }
    if (typeof datos !== 'object' || datos === null || Array.isArray(datos)) {
      throw new Error('datos debe ser un objeto');
    }
    const nodo = {
      id,
      tipo,
      x,
      y,
      entradas: copiarPuertos(entradas, 'entradas'),
      salidas: copiarPuertos(salidas, 'salidas'),
      datos: structuredClone(datos),
    };
    nodos.set(id, nodo);
    return copiarNodo(nodo);
  }

  function moverNodo(id, x, y) {
    const nodo = obtenerNodo(id);
    nodo.x = exigirNumero(x, 'x');
    nodo.y = exigirNumero(y, 'y');
    return copiarNodo(nodo);
  }

  function actualizarDatos(id, datos) {
    const nodo = obtenerNodo(id);
    if (typeof datos !== 'object' || datos === null || Array.isArray(datos)) {
      throw new Error('datos debe ser un objeto');
    }
    nodo.datos = structuredClone(datos);
    return copiarNodo(nodo);
  }

  function eliminarNodo(id) {
    obtenerNodo(id);
    nodos.delete(id);
    for (const [idConexion, conexion] of conexiones) {
      if (conexion.origen.nodo === id || conexion.destino.nodo === id) {
        conexiones.delete(idConexion);
      }
    }
  }

  function conectar({ id, origen, destino }) {
    exigirTexto(id, 'id');
    if (conexiones.has(id)) {
      throw new Error(`Ya existe una conexión con id "${id}"`);
    }
    const o = validarExtremo(origen, 'origen', 'salida');
    const d = validarExtremo(destino, 'destino', 'entrada');
    if (o.nodo === d.nodo) {
      throw new Error('Un nodo no puede conectarse consigo mismo');
    }
    for (const c of conexiones.values()) {
      if (c.destino.nodo === d.nodo && c.destino.puerto === d.puerto) {
        throw new Error(`La entrada "${d.puerto}" del nodo "${d.nodo}" ya está conectada`);
      }
      if (
        c.origen.nodo === o.nodo &&
        c.origen.puerto === o.puerto &&
        c.destino.nodo === d.nodo &&
        c.destino.puerto === d.puerto
      ) {
        throw new Error('La conexión ya existe');
      }
    }
    conexiones.set(id, { id, origen: o, destino: d });
    return { id, origen: { ...o }, destino: { ...d } };
  }

  function desconectar(id) {
    exigirTexto(id, 'id');
    if (!conexiones.has(id)) {
      throw new Error(`No existe la conexión "${id}"`);
    }
    conexiones.delete(id);
  }

  function obtener(id) {
    const nodo = nodos.get(id);
    return nodo ? copiarNodo(nodo) : null;
  }

  function listarNodos() {
    return [...nodos.values()].map(copiarNodo);
  }

  function listarConexiones() {
    return [...conexiones.values()].map((c) => ({
      id: c.id,
      origen: { ...c.origen },
      destino: { ...c.destino },
    }));
  }

  /** Devuelve una copia plana, apta para JSON, del grafo completo. */
  function serializar() {
    return {
      version: VERSION_FORMATO,
      nodos: listarNodos(),
      conexiones: listarConexiones(),
    };
  }

  /** Reemplaza el contenido del grafo por el de un objeto producido por `serializar`. */
  function cargar(datos) {
    if (!datos || typeof datos !== 'object') {
      throw new Error('datos del grafo son requeridos');
    }
    if (datos.version !== VERSION_FORMATO) {
      throw new Error(`Versión de formato no soportada: ${datos.version}`);
    }
    const listaNodos = exigirLista(datos.nodos, 'nodos');
    const listaConexiones = exigirLista(datos.conexiones, 'conexiones');
    const copia = crearGrafo();
    for (const nodo of listaNodos) {
      copia.agregarNodo(nodo);
    }
    for (const conexion of listaConexiones) {
      copia.conectar(conexion);
    }
    nodos.clear();
    conexiones.clear();
    for (const nodo of copia.listarNodos()) {
      nodos.set(nodo.id, nodo);
    }
    for (const conexion of copia.listarConexiones()) {
      conexiones.set(conexion.id, conexion);
    }
  }

  return {
    agregarNodo,
    moverNodo,
    actualizarDatos,
    eliminarNodo,
    conectar,
    desconectar,
    obtener,
    listarNodos,
    listarConexiones,
    serializar,
    cargar,
  };
}
