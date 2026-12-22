// Catálogo de nodos del editor de flujos. Para sumar un tipo, agregar una entrada acá.
// Debe coincidir con TIPOS_NODO de express-greenborn-flujos (validador).
export const TIPOS_NODO = [
  {
    tipo: 'comando',
    titulo: 'Comando',
    entradas: [{ id: 'entrada', nombre: 'Entrada' }],
    salidas: [{ id: 'salida', nombre: 'Salida' }],
    datosIniciales: () => ({ titulo: 'Comando', ejecutable: '', argumentos: [] }),
  },
  {
    tipo: 'espera',
    titulo: 'Espera',
    entradas: [{ id: 'entrada', nombre: 'Entrada' }],
    salidas: [{ id: 'salida', nombre: 'Salida' }],
    datosIniciales: () => ({ titulo: 'Espera', segundos: 1 }),
  },
];

export function tipoNodoPorNombre(tipo) {
  return TIPOS_NODO.find((t) => t.tipo === tipo) ?? null;
}
