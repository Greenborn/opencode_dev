/** Filtros del listado <-> query de la URL. Los precios van en centavos, como en la API. */
export const ORDENES = [
  ['relevancia', 'Relevancia'],
  ['destacados', 'Destacados'],
  ['nuevos', 'Más nuevos'],
  ['nombre', 'Nombre'],
  ['precio_asc', 'Menor precio'],
  ['precio_desc', 'Mayor precio'],
]
export const POR_PAGINA = 24

const uno = (v) => (Array.isArray(v) ? v[0] : v)
const texto = (v) => {
  const t = uno(v)
  return typeof t === 'string' ? t.trim() : ''
}
const lista = (v) => texto(v).split(',').filter((x) => x !== '')
const entero = (v) => {
  const t = texto(v)
  if (!/^\d+$/.test(t)) return null
  const n = Number(t)
  return Number.isSafeInteger(n) ? n : null
}

/** Los valores inválidos de la URL se ignoran (el back los rechazaría con 400). */
export function filtrosDeRuta(route) {
  const q = route.query
  const orden = texto(q.orden)
  const pagina = entero(q.pagina)
  return {
    q: texto(q.q).slice(0, 100),
    categoria: route.name === 'categoria' ? texto(route.params.slug) : '',
    marca: lista(q.marca),
    atributos: lista(q.atributos).map(Number).filter((n) => Number.isSafeInteger(n) && n > 0),
    precio_min: entero(q.precio_min),
    precio_max: entero(q.precio_max),
    oferta: texto(q.oferta) === 'true',
    disponible: texto(q.disponible) === 'true',
    orden: ORDENES.some(([v]) => v === orden) ? orden : '',
    pagina: pagina === null || pagina < 1 ? 1 : pagina,
  }
}

function comunes(f) {
  const salida = {}
  if (f.q) salida.q = f.q
  if (f.marca.length) salida.marca = f.marca.join(',')
  if (f.atributos.length) salida.atributos = f.atributos.join(',')
  if (f.precio_min !== null) salida.precio_min = String(f.precio_min)
  if (f.precio_max !== null) salida.precio_max = String(f.precio_max)
  if (f.oferta) salida.oferta = 'true'
  if (f.disponible) salida.disponible = 'true'
  if (f.orden) salida.orden = f.orden
  return salida
}

/** Destino del router: la categoría va en la ruta y el resto en la query. */
export function rutaDeFiltros(f) {
  const query = comunes(f)
  if (f.pagina > 1) query.pagina = String(f.pagina)
  if (f.categoria) return { name: 'categoria', params: { slug: f.categoria }, query }
  return { name: f.q ? 'buscar' : 'productos', query }
}

/** Parámetros de GET /productos. Sin precios visibles no se puede filtrar ni ordenar por precio. */
export function parametrosApi(f, conPrecios) {
  const salida = { ...comunes(f), pagina: f.pagina, por_pagina: POR_PAGINA }
  if (f.categoria) salida.categoria = f.categoria
  if (!conPrecios) {
    delete salida.precio_min
    delete salida.precio_max
    delete salida.oferta
    if (f.orden.startsWith('precio_')) delete salida.orden
  }
  return salida
}

/** Árbol de categorías aplanado con su nivel. */
export const aplanar = (categorias, nivel = 0) =>
  categorias.flatMap((c) => [{ ...c, nivel }, ...aplanar(Array.isArray(c.hijas) ? c.hijas : [], nivel + 1)])
