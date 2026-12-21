// Textos accesibles por defecto (español). Se sobrescriben con la prop `etiquetas`.
export const ETIQUETAS_DEFECTO = {
  lienzo: 'Lienzo de grafo',
  nodo: 'Nodo {tipo} {titulo}',
  puertoEntrada: 'Entrada {nombre} del nodo {id}',
  puertoSalida: 'Salida {nombre} del nodo {id}',
  conexion: 'Conexión de {origenNodo}.{origenPuerto} a {destinoNodo}.{destinoPuerto}',
  nodoMovido: 'Nodo {id} movido a {x}, {y}',
  conexionCreada: 'Conexión creada de {origenNodo}.{origenPuerto} a {destinoNodo}.{destinoPuerto}',
  conexionEliminada: 'Conexión eliminada',
  conexionIniciada: 'Modo conexión: elija una entrada y pulse Enter. Escape cancela',
  conexionCancelada: 'Conexión cancelada',
  seleccion: 'Selección: {nodos} nodos, {conexiones} conexiones',
  seleccionVacia: 'Sin selección',
  nodosEliminados: 'Nodos eliminados: {cantidad}',
  deshacer: 'Deshacer',
  rehacer: 'Rehacer',
  error: 'Error: {mensaje}',
}

/** Sustituye {clave} por los valores indicados. */
export function formatear(plantilla, valores) {
  return String(plantilla).replace(/\{(\w+)\}/g, (m, k) => (valores[k] === undefined ? m : String(valores[k])))
}
