// Variables de una ejecución: plantillas {{nombre.campo}} y condiciones de los ciclos.
export const NOMBRE_VARIABLE_REGEX = /^[A-Za-z_]\w{0,49}$/;
export const OPERADORES = ['igual', 'distinto', 'mayor', 'menor', 'mayor_igual', 'menor_igual', 'contiene', 'vacio', 'no_vacio'];
export const OPERADORES_UNARIOS = ['vacio', 'no_vacio'];

const PLANTILLA = /\{\{\s*([A-Za-z_]\w*(?:\.\w+)*)\s*\}\}/g;

function aTexto(valor) {
  if (valor === undefined || valor === null) return '';
  if (valor instanceof Date) return valor.toISOString();
  return typeof valor === 'object' ? JSON.stringify(valor) : String(valor);
}

function leer(variables, ruta) {
  return ruta.split('.').reduce(
    (actual, clave) => (actual !== null && actual !== undefined && Object.hasOwn(Object(actual), clave) ? actual[clave] : undefined),
    variables,
  );
}

/**
 * Reemplaza {{ruta}} por el valor de la variable. Si la variable no existe se deja el texto como está
 * (hay comandos que usan llaves dobles, ej. `docker inspect -f`), salvo que se pida vaciarla.
 */
export function interpolar(texto, variables, { vaciarDesconocidas = false } = {}) {
  return String(texto ?? '').replace(PLANTILLA, (original, ruta) => {
    if (!Object.hasOwn(variables, ruta.split('.')[0])) return vaciarDesconocidas ? '' : original;
    return aTexto(leer(variables, ruta));
  });
}

/** Evalúa la condición { izquierda, operador, derecha } de un nodo mientras. */
export function evaluarCondicion({ izquierda, operador, derecha }, variables) {
  const a = interpolar(izquierda, variables, { vaciarDesconocidas: true }).trim();
  const b = interpolar(derecha, variables, { vaciarDesconocidas: true }).trim();
  const vacio = a === '' || a === '[]';
  if (operador === 'vacio') return vacio;
  if (operador === 'no_vacio') return !vacio;
  if (operador === 'contiene') return a.includes(b);
  const numericos = a !== '' && b !== '' && Number.isFinite(Number(a)) && Number.isFinite(Number(b));
  const [x, y] = numericos ? [Number(a), Number(b)] : [a, b];
  if (operador === 'igual') return x === y;
  if (operador === 'distinto') return x !== y;
  if (operador === 'mayor') return x > y;
  if (operador === 'menor') return x < y;
  if (operador === 'mayor_igual') return x >= y;
  return x <= y;
}
