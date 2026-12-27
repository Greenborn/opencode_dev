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

const ENTRADA = [{ id: 'entrada', nombre: 'Entrada' }];
const SALIDAS_CICLO = [{ id: 'cuerpo', nombre: 'Cuerpo' }, { id: 'salida', nombre: 'Salida' }];

const OPERADORES = [
  ['igual', 'es igual a'], ['distinto', 'es distinto de'], ['mayor', 'es mayor que'], ['menor', 'es menor que'],
  ['mayor_igual', 'es mayor o igual que'], ['menor_igual', 'es menor o igual que'], ['contiene', 'contiene'],
  ['vacio', 'está vacío'], ['no_vacio', 'no está vacío'],
].map(([valor, etiqueta]) => ({ valor, etiqueta }));

// Los ciclos describen sus datos con `campos`, igual que los nodos que suma el proyecto anfitrión.
TIPOS_NODO.push(
  {
    tipo: 'para',
    titulo: 'Para (for)',
    descripcion: 'Repite la salida "Cuerpo" por cada elemento de una lista o una cantidad de veces.',
    entradas: ENTRADA,
    salidas: SALIDAS_CICLO,
    datosIniciales: () => ({ titulo: 'Para (for)', modo: 'lista', lista: '', veces: 1, variable: 'item' }),
    campos: [
      { clave: 'modo', etiqueta: 'Recorrer', tipo: 'select', opciones: [{ valor: 'lista', etiqueta: 'Una lista' }, { valor: 'veces', etiqueta: 'Una cantidad de veces' }] },
      { clave: 'lista', etiqueta: 'Nombre de la variable con la lista', tipo: 'texto', visible: (d) => d.modo === 'lista' },
      { clave: 'veces', etiqueta: 'Repeticiones (0 a 1000)', tipo: 'numero', visible: (d) => d.modo === 'veces' },
      { clave: 'variable', etiqueta: 'Variable del elemento actual', tipo: 'texto', ayuda: 'En el cuerpo usala como {{item}} o {{item.campo}}.' },
    ],
  },
  {
    tipo: 'mientras',
    titulo: 'Mientras (while)',
    descripcion: 'Repite la salida "Cuerpo" mientras se cumpla la condición.',
    entradas: ENTRADA,
    salidas: SALIDAS_CICLO,
    datosIniciales: () => ({ titulo: 'Mientras (while)', izquierda: '', operador: 'no_vacio', derecha: '', maxIteraciones: 100, variable: '' }),
    campos: [
      { clave: 'izquierda', etiqueta: 'Valor a evaluar', tipo: 'texto', ayuda: 'Admite variables, ej. {{notas.length}}.' },
      { clave: 'operador', etiqueta: 'Condición', tipo: 'select', opciones: OPERADORES },
      { clave: 'derecha', etiqueta: 'Comparar con', tipo: 'texto', visible: (d) => !['vacio', 'no_vacio'].includes(d.operador) },
      { clave: 'maxIteraciones', etiqueta: 'Máximo de iteraciones (1 a 1000)', tipo: 'numero' },
      { clave: 'variable', etiqueta: 'Variable con el número de iteración (opcional)', tipo: 'texto' },
    ],
  },
);

// Proveedor de cada tipo de agente (para pedir su lista de modelos a la CLI correspondiente).
export const PROVEEDOR_AGENTE = { 'agente-claude': 'claude', 'agente-opencode': 'opencode' };

export function tipoNodoPorNombre(tipo, lista = TIPOS_NODO) {
  return lista.find((t) => t.tipo === tipo) ?? null;
}
