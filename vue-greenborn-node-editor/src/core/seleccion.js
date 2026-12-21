// Selección pura de nodos y conexiones. Nunca muta la entrada.

const TIPOS = { nodo: 'nodos', conexion: 'conexiones' };

function claveTipo(tipo) {
  if (!Object.prototype.hasOwnProperty.call(TIPOS, tipo)) {
    throw new Error(`Tipo de selección inválido: ${String(tipo)} (use 'nodo' o 'conexion')`);
  }
  return TIPOS[tipo];
}

function copiar(sel) {
  return { nodos: new Set(sel.nodos), conexiones: new Set(sel.conexiones) };
}

export function seleccionVacia() {
  return { nodos: new Set(), conexiones: new Set() };
}

export function seleccionarUno(sel, tipo, id) {
  const clave = claveTipo(tipo);
  const nueva = seleccionVacia();
  nueva[clave].add(id);
  return nueva;
}

export function alternar(sel, tipo, id) {
  const clave = claveTipo(tipo);
  const nueva = copiar(sel);
  if (nueva[clave].has(id)) nueva[clave].delete(id);
  else nueva[clave].add(id);
  return nueva;
}

export function seleccionarVarios(sel, tipo, ids, { añadir = false } = {}) {
  const clave = claveTipo(tipo);
  if (!Array.isArray(ids)) throw new Error('ids debe ser un arreglo');
  const nueva = añadir ? copiar(sel) : seleccionVacia();
  for (const id of ids) nueva[clave].add(id);
  return nueva;
}

export function limpiar(sel) {
  return seleccionVacia();
}

export function depurar(sel, grafo) {
  if (!grafo) throw new Error('grafo es requerido');
  const nodos = new Set(grafo.listarNodos().map((n) => n.id));
  const conexiones = new Set(grafo.listarConexiones().map((c) => c.id));
  return {
    nodos: new Set([...sel.nodos].filter((id) => nodos.has(id))),
    conexiones: new Set([...sel.conexiones].filter((id) => conexiones.has(id))),
  };
}

export function estaSeleccionado(sel, tipo, id) {
  return sel[claveTipo(tipo)].has(id);
}

export function aListas(sel) {
  return { nodos: [...sel.nodos], conexiones: [...sel.conexiones] };
}
