// Catálogo de nodos del editor de flujos. Para sumar un tipo, agregar una entrada acá.
// Debe coincidir con TIPOS_NODO de express-greenborn-flujos (validador).
export const TIPOS_NODO = [
  {
    tipo: 'comando',
    titulo: 'Comando',
    descripcion: 'Ejecuta un programa en el servidor.',
    entradas: [{ id: 'entrada', nombre: 'Entrada' }],
    salidas: [{ id: 'salida', nombre: 'Salida' }],
    datosIniciales: () => ({ titulo: 'Comando', ejecutable: '', argumentos: [] }),
  },
  {
    tipo: 'espera',
    titulo: 'Espera',
    descripcion: 'Pausa el flujo los segundos indicados.',
    entradas: [{ id: 'entrada', nombre: 'Entrada' }],
    salidas: [{ id: 'salida', nombre: 'Salida' }],
    datosIniciales: () => ({ titulo: 'Espera', segundos: 1 }),
  },
  {
    tipo: 'disparo',
    titulo: 'Disparo',
    descripcion: 'Botón para iniciar la ejecución desde este punto.',
    entradas: [],
    salidas: [{ id: 'salida', nombre: 'Salida' }],
    datosIniciales: () => ({ titulo: 'Disparo' }),
  },
  {
    tipo: 'agente-claude',
    titulo: 'Agente Claude',
    descripcion: 'Envía un prompt a Claude Code.',
    entradas: [{ id: 'entrada', nombre: 'Entrada' }],
    salidas: [{ id: 'salida', nombre: 'Salida' }],
    datosIniciales: () => ({ titulo: 'Agente Claude', prompt: '', modelo: '' }),
  },
  {
    tipo: 'agente-opencode',
    titulo: 'Agente opencode',
    descripcion: 'Envía un prompt a opencode.',
    entradas: [{ id: 'entrada', nombre: 'Entrada' }],
    salidas: [{ id: 'salida', nombre: 'Salida' }],
    datosIniciales: () => ({ titulo: 'Agente opencode', prompt: '', modelo: '' }),
  },
];

// Proveedor de cada tipo de agente (para pedir su lista de modelos a la CLI correspondiente).
export const PROVEEDOR_AGENTE = { 'agente-claude': 'claude', 'agente-opencode': 'opencode' };

export function tipoNodoPorNombre(tipo) {
  return TIPOS_NODO.find((t) => t.tipo === tipo) ?? null;
}
