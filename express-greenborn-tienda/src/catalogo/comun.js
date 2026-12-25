import { slugificar } from '../util/comun.js';

/** Con este disponible o menos (o el `stock_minimo`, si es mayor) se informan "últimas unidades". */
export const UMBRAL_ULTIMAS = 3;
/** Slugs que chocarían con rutas fijas. */
const SLUGS_RESERVADOS = ['sugerencias'];
const ORDEN_DISPONIBILIDAD = ['sin_stock', 'ultimas_unidades', 'disponible'];

/** Disponibilidad pública de una variante: nunca el stock exacto. */
export function disponibilidad({ controla_stock, permite_sin_stock, stock_fisico, stock_reservado, stock_minimo }) {
  if (!controla_stock || permite_sin_stock) return 'disponible';
  const libre = stock_fisico - stock_reservado;
  if (libre <= 0) return 'sin_stock';
  return libre <= Math.max(stock_minimo, UMBRAL_ULTIMAS) ? 'ultimas_unidades' : 'disponible';
}

/** La mejor de una lista de disponibilidades. */
export const mejorDisponibilidad = (lista) =>
  ORDEN_DISPONIBILIDAD[Math.max(0, ...lista.map((d) => ORDEN_DISPONIBILIDAD.indexOf(d)))];

/** Slug libre en `tabla`: agrega -2, -3... si hace falta. */
export async function slugLibre(db, tabla, texto, { columna = 'slug', excluirId = null } = {}) {
  const base = slugificar(texto);
  for (let n = 1; ; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (SLUGS_RESERVADOS.includes(slug)) continue;
    const consulta = db(tabla).where({ [columna]: slug });
    if (excluirId !== null) consulta.whereNot({ id: excluirId });
    if (!(await consulta.first('id'))) return slug;
  }
}

/** Ids de `id` y todas sus ancestras. `padres` es Map<id, padre_id>. */
export function conAncestras(padres, id) {
  const salida = [];
  for (let actual = id; actual !== null && actual !== undefined && !salida.includes(actual); actual = padres.get(actual)) {
    salida.push(actual);
  }
  return salida;
}

export const mapaPadres = (categorias) => new Map(categorias.map((c) => [c.id, c.padre_id]));

/** Arma el árbol a partir de filas planas ordenadas. Una fila cuyo padre no está queda fuera. */
export function armarArbol(filas) {
  const nodos = new Map(filas.map((f) => [f.id, { ...f, hijas: [] }]));
  const raices = [];
  for (const nodo of nodos.values()) {
    if (nodo.padre_id === null) raices.push(nodo);
    else if (nodos.has(nodo.padre_id)) nodos.get(nodo.padre_id).hijas.push(nodo);
  }
  return raices;
}

export function agrupar(filas, clave) {
  const grupos = new Map();
  for (const fila of filas) {
    if (!grupos.has(fila[clave])) grupos.set(fila[clave], []);
    grupos.get(fila[clave]).push(fila);
  }
  return grupos;
}

export const claveCombinacion = (pares) => [...pares]
  .sort((a, b) => a.atributo_id - b.atributo_id)
  .map((p) => `${p.atributo_id}:${p.valor_id}`)
  .join(';');
